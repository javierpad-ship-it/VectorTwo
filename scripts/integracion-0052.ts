/**
 * Prueba de integración de la 0052 (M15 · E1, precios objetivo): CONCURRENCIA REAL con dos conexiones contra Postgres, lo que el humo
 * (`scripts/humo-0052.sql`, una sola transacción) no puede probar (R8, R10 h, I9 de docs/modulos/15-precios-objetivo.md).
 *
 * Patrón de `tests/integracion/concurrencia.int.test.ts`: la conexión A llama la función y deja su transacción ABIERTA; B llama lo mismo (o
 * algo que choca), se comprueba en `pg_stat_activity` que B está esperando un candado (no que terminó antes de tiempo), se confirma A y se
 * mira qué recibe B y que no quedó nada duplicado ni a medias. Casos:
 *   1. dos `guardar_precio_objetivo` crean el MISMO par a la vez: gana uno; el otro espera el índice único y recibe `precio_cambio` con la
 *      revisión de la fila ganadora (el `unique_violation` se atrapa). Una fila, un evento;
 *   2. dos ediciones con la misma revisión: la segunda espera el `for update` y recibe `precio_cambio`;
 *   3. quitar contra guardar con la misma revisión: el segundo recibe `precio_cambio`;
 *   4. importar contra un guardado que crea un par de la importación entre la vista previa y el candado (I9): la importación espera, choca
 *      con el índice único, responde `precios_cambiaron` y NO deja escrita ninguna de sus filas (tampoco la que editó antes);
 *   5. dos importaciones que crean el mismo par nuevo: la segunda responde `precios_cambiaron`;
 *   6. dos importaciones sobre las mismas filas con el arreglo en orden inverso: la función bloquea en orden (gml, agrupación), así que la
 *      segunda ESPERA (no hay interbloqueo 40P01) y responde `precios_cambiaron`;
 *   7. dos `guardar_parametros_teoricos` con la misma base: el segundo espera el candado consultivo y recibe `parametros_cambiaron`; queda
 *      una sola versión nueva.
 *
 * Estas pruebas CONFIRMAN datos (y los eventos no se pueden borrar), así que corren en un CLON de la base migrada
 * (`create database … template …`) que se borra al terminar (VT_INTEGRACION_CONSERVAR_BASE=1 lo deja, para depurar). Datos inventados.
 *
 * CÓMO CORRERLO (solo contra un Postgres LOCAL ya migrado; se niega a correr contra otro host salvo VT_PERMITIR_HOST_REMOTO=1):
 *   VT_DB=vector_two_m15 bash scripts/validar-migraciones-local.sh
 *   DATABASE_URL=postgres://vt_test:vt_test@localhost:5432/vector_two_m15 node --no-warnings scripts/integracion-0052.ts
 * (Node 22.18 o posterior ejecuta TypeScript directamente.) Sale con código 1 si algún caso falla y 2 si no puede preparar la base.
 */
import { Client } from "pg";

type Respuesta = { ok?: boolean; motivo?: string; [clave: string]: unknown };
type Resultado = { data: Respuesta | null; error: { codigo: string; mensaje: string } | null };
type Json = null | boolean | number | string | Json[] | { [clave: string]: Json };

const HOSTS_LOCALES = new Set(["localhost", "127.0.0.1", "::1", "[::1]", ""]);

function conBase(url: URL, base: string): string {
  const copia = new URL(url.toString());
  copia.pathname = `/${base}`;
  return copia.toString();
}

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function abrir(url: string): Promise<Client> {
  const c = new Client({ connectionString: url });
  await c.connect();
  // Una prueba que se cuelga esperando un candado debe fallar con un mensaje, no quedarse colgada.
  await c.query("set statement_timeout = '30s'; set lock_timeout = '25s'");
  return c;
}

function errorDe(e: unknown): { codigo: string; mensaje: string } {
  const x = e as { code?: string; message?: string };
  return { codigo: x.code ?? "?", mensaje: x.message ?? String(e) };
}

/** Llama `public.<funcion>(...)` como service_role en una transacción PROPIA; con `confirmar = false` la deja abierta. */
async function rpc(c: Client, funcion: string, args: unknown[], tipos: string[], confirmar = true): Promise<Resultado> {
  const marcadores = tipos.map((t, i) => `$${i + 1}::${t}`).join(", ");
  const params = args.map((a, i) => (tipos[i] === "jsonb" && a !== null ? JSON.stringify(a) : a));
  await c.query("begin");
  try {
    await c.query("set local role service_role");
    const r = await c.query<{ r: Respuesta }>(`select public.${funcion}(${marcadores}) as r`, params);
    if (confirmar) await c.query("commit");
    return { data: r.rows[0].r, error: null };
  } catch (e) {
    await c.query("rollback");
    return { data: null, error: errorDe(e) };
  }
}

async function escalar<T>(c: Client, sql: string, params: unknown[] = []): Promise<T> {
  const r = await c.query(sql, params);
  return Object.values(r.rows[0] ?? {})[0] as T;
}

async function pidDe(c: Client): Promise<number> {
  return Number(await escalar<number>(c, "select pg_backend_pid()"));
}

async function esperarBloqueo(monitor: Client, pid: number, ms = 8000): Promise<void> {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    const r = await monitor.query<{ espera: string | null }>("select wait_event_type as espera from pg_stat_activity where pid = $1", [pid]);
    if (r.rows[0]?.espera === "Lock") return;
    await dormir(25);
  }
  throw new Error(`La sesion ${pid} no quedo esperando un candado en ${ms} ms (el candado no se tomo o el orden cambio).`);
}

/** `true` mientras la promesa no se haya resuelto. */
function pendiente<T>(p: Promise<T>): () => boolean {
  let listo = false;
  void p.then(
    () => {
      listo = true;
    },
    () => {
      listo = true;
    }
  );
  return () => !listo;
}

const uid = (n: number): string => `00000000-0000-4000-8152-${String(n).padStart(12, "0")}`;
const actor = (n: number): Json => ({ perfil_id: uid(n), usuario_nombre: `IT 52 ${n}`, rol: "planner" });
const valores = (mx: number, mn: number, mc: number, nota: string | null = null): Json => ({ pvp_maximo: mx, pvp_minimo: mn, marcaje: mc, nota });
const fila = (g: string, a: string, rev: number | null, mx: number, mn: number, mc: number): Json => ({
  gml_id: g,
  agrupacion_marca_id: a,
  revision_esperada: rev,
  pvp_maximo: mx,
  pvp_minimo: mn,
  marcaje: mc,
  nota: null,
});

const G = ["uuid", "uuid", "int", "jsonb", "jsonb"];
const Q = ["uuid", "int", "jsonb"];
const I = ["jsonb", "text", "jsonb"];
const P = ["int", "jsonb", "jsonb"];

const casos: { nombre: string; ok: boolean; detalle: string }[] = [];
function comprobar(nombre: string, ok: boolean, detalle: unknown): void {
  casos.push({ nombre, ok, detalle: ok ? "" : JSON.stringify(detalle) });
}

async function main(): Promise<number> {
  const crudo = process.env.DATABASE_URL;
  if (!crudo) {
    console.error("Falta DATABASE_URL (la base local ya migrada), p. ej. postgres://vt_test:vt_test@localhost:5432/vector_two_m15");
    return 2;
  }
  const url = new URL(crudo);
  const host = url.searchParams.get("host") ?? url.hostname;
  if (!(HOSTS_LOCALES.has(host) || host.startsWith("/")) && process.env.VT_PERMITIR_HOST_REMOTO !== "1") {
    console.error(`El host '${host}' no es local: esta prueba confirma datos y no se corre contra un servidor remoto (jamas contra Supabase).`);
    return 2;
  }
  const baseMigrada = decodeURIComponent(url.pathname.replace(/^\//, ""));
  const clon = `vt_int0052_${process.pid}_${Date.now().toString(36)}`;
  const admin = await abrir(conBase(url, "postgres"));
  try {
    // La plantilla no puede tener conexiones abiertas; se reintenta un poco (p. ej. si un humo acaba de terminar).
    for (let intento = 0; ; intento++) {
      try {
        await admin.query(`create database "${clon}" template "${baseMigrada}"`);
        break;
      } catch (e) {
        if (intento >= 20 || errorDe(e).codigo !== "55006") throw e;
        await dormir(500);
      }
    }
  } catch (e) {
    console.error(`No se pudo clonar la base '${baseMigrada}': ${errorDe(e).mensaje}`);
    await admin.end();
    return 2;
  }

  const urlClon = conBase(url, clon);
  const S = await abrir(urlClon);
  const A = await abrir(urlClon);
  const B = await abrir(urlClon);
  const M = await abrir(urlClon);
  try {
    if ((await escalar<number>(S, "select count(*)::int from public.migraciones_aplicadas where nombre = '0052_precios_objetivo'")) !== 1) {
      throw new Error(`La base '${baseMigrada}' no tiene la 0052 aplicada (corre antes scripts/validar-migraciones-local.sh).`);
    }

    // ---- Siembra (confirmada, en el clon) ----
    await S.query("begin");
    await S.query("insert into auth.users (id, email) values ($1, 'it52a@example.invalid'), ($2, 'it52b@example.invalid')", [uid(1), uid(2)]);
    await S.query(
      "insert into public.perfiles (id, email, nombre, rol, activo) values ($1, 'it52a@example.invalid', 'IT 52 1', 'planner', true), ($2, 'it52b@example.invalid', 'IT 52 2', 'admin', true)",
      [uid(1), uid(2)]
    );
    await S.query("insert into public.generos (id, codigo, nombre) values ($1, 'IT52H', 'HOMBRE IT52')", [uid(11)]);
    await S.query("insert into public.mundos (id, codigo, nombre) values ($1, 'IT52U', 'URBANO IT52')", [uid(21)]);
    await S.query(
      "insert into public.lineas (id, codigo, nombre, temporada) values ($1, 'IT52A', 'DENIM IT52', 'Todo el año'), ($2, 'IT52B', 'POLOS IT52', 'Todo el año'), ($3, 'IT52C', 'CAMISAS IT52', 'Todo el año'), ($4, 'IT52D', 'SHORTS IT52', 'Todo el año')",
      [uid(31), uid(32), uid(33), uid(34)]
    );
    await S.query(
      "insert into public.genero_mundo_linea (id, genero_id, mundo_id, linea_id, nivel_planificacion) values ($1, $5, $6, $7, 'GML'), ($2, $5, $6, $8, 'GML'), ($3, $5, $6, $9, 'GML'), ($4, $5, $6, $10, 'GML')",
      [uid(101), uid(102), uid(103), uid(104), uid(11), uid(21), uid(31), uid(32), uid(33), uid(34)]
    );
    await S.query("commit");
    const agr = async (codigo: string) => escalar<string>(S, "select id from public.agrupaciones_marca where upper(codigo) = $1", [codigo]);
    const UL = await agr("ULTRA_LOW");
    const REC = await agr("RECONOCIDO");
    const [G1, G2, G3, G4] = [uid(101), uid(102), uid(103), uid(104)];
    const filaDe = async (g: string, a: string) =>
      (await S.query<{ id: string; revision: number; activo: boolean }>(
        "select id, revision, activo from public.precios_objetivo where genero_mundo_linea_id = $1 and agrupacion_marca_id = $2",
        [g, a]
      )).rows;
    const eventos = async (g: string, a: string) =>
      escalar<number>(
        S,
        "select count(*)::int from public.precio_objetivo_eventos e join public.precios_objetivo p on p.id = e.precio_objetivo_id where p.genero_mundo_linea_id = $1 and p.agrupacion_marca_id = $2",
        [g, a]
      );
    const pidB = await pidDe(B);

    /** A deja abierta su llamada; B choca; se espera el candado de B; se confirma A; devuelve lo de A y lo de B. */
    async function chocar(a: () => Promise<Resultado>, b: () => Promise<Resultado>): Promise<{ ra: Resultado; rb: Resultado; esperaba: boolean }> {
      const ra = await a();
      const pb = b();
      const sigue = pendiente(pb);
      let esperaba = false;
      try {
        await esperarBloqueo(M, pidB);
        esperaba = sigue();
      } finally {
        await A.query("commit");
      }
      return { ra, rb: await pb, esperaba };
    }

    // ---- 1. Creación simultánea del mismo par ----
    {
      const { ra, rb, esperaba } = await chocar(
        () => rpc(A, "guardar_precio_objetivo", [G1, UL, null, valores(99.9, 49.9, 2.5), actor(1)], G, false),
        () => rpc(B, "guardar_precio_objetivo", [G1, UL, null, valores(89.9, 39.9, 2.4), actor(2)], G)
      );
      const filas = await filaDe(G1, UL);
      comprobar("1. creacion simultanea del mismo par: A crea; B espera el indice unico", ra.data?.accion === "crear" && esperaba, { ra, esperaba });
      comprobar(
        "1. B recibe precio_cambio con la revision de la fila ganadora (1), sin error de Postgres",
        rb.error === null && rb.data?.ok === false && rb.data?.motivo === "precio_cambio" && rb.data?.revision === 1,
        rb
      );
      comprobar("1. queda UNA fila (la de A, 99.90) y UN evento", filas.length === 1 && filas[0].revision === 1 && (await eventos(G1, UL)) === 1, filas);
    }

    // ---- 2. Dos ediciones con la misma revisión ----
    {
      const { ra, rb, esperaba } = await chocar(
        () => rpc(A, "guardar_precio_objetivo", [G1, UL, 1, valores(109.9, 49.9, 2.5), actor(1)], G, false),
        () => rpc(B, "guardar_precio_objetivo", [G1, UL, 1, valores(119.9, 49.9, 2.5), actor(2)], G)
      );
      comprobar("2. dos ediciones con revision 1: A edita, B espera el for update", ra.data?.accion === "editar" && esperaba, { ra, esperaba });
      comprobar("2. B recibe precio_cambio con revision 2", rb.data?.motivo === "precio_cambio" && rb.data?.revision === 2, rb);
      const filas = await filaDe(G1, UL);
      const pvp = await escalar<string>(S, "select pvp_maximo::text from public.precios_objetivo where id = $1", [filas[0].id]);
      comprobar("2. revision 2, el valor de A (109.90) y 2 eventos", filas[0].revision === 2 && pvp === "109.90" && (await eventos(G1, UL)) === 2, { filas, pvp });
    }

    // ---- 3. Quitar contra guardar con la misma revisión ----
    {
      const id = (await filaDe(G1, UL))[0].id;
      const { ra, rb, esperaba } = await chocar(
        () => rpc(A, "quitar_precio_objetivo", [id, 2, actor(1)], Q, false),
        () => rpc(B, "guardar_precio_objetivo", [G1, UL, 2, valores(129.9, 49.9, 2.5), actor(2)], G)
      );
      comprobar("3. quitar (A) contra guardar (B) con revision 2: A quita, B espera", ra.data?.ok === true && esperaba, { ra, esperaba });
      comprobar("3. B recibe precio_cambio con revision 3 y la fila queda quitada", rb.data?.motivo === "precio_cambio" && rb.data?.revision === 3, rb);
      const filas = await filaDe(G1, UL);
      comprobar("3. fila inactiva, revision 3, 3 eventos", !filas[0].activo && filas[0].revision === 3 && (await eventos(G1, UL)) === 3, filas);
    }

    // ---- 4. Importar contra un guardado que crea un par de la importación (I9) ----
    {
      const base = await rpc(S, "guardar_precio_objetivo", [G2, UL, null, valores(59.9, 29.9, 2.5), actor(1)], G);
      const { ra, rb, esperaba } = await chocar(
        () => rpc(A, "guardar_precio_objetivo", [G2, REC, null, valores(79.9, 39.9, 2.5), actor(1)], G, false),
        () => rpc(B, "importar_precios_objetivo", [[fila(G2, UL, 1, 69.9, 29.9, 2.5), fila(G2, REC, null, 89.9, 39.9, 2.5)], "it52.xlsx", actor(2)], I)
      );
      comprobar("4. preparacion: G2 x UL creada (rev 1)", base.data?.accion === "crear", base);
      comprobar("4. A crea G2 x REC; la importacion (B) espera el indice unico", ra.data?.accion === "crear" && esperaba, { ra, esperaba });
      comprobar(
        "4. B recibe precios_cambiaron con la clave a crear, sin error de Postgres",
        rb.error === null &&
          rb.data?.motivo === "precios_cambiaron" &&
          JSON.stringify(rb.data?.claves) === JSON.stringify([{ gml_id: G2, agrupacion_marca_id: REC }]),
        rb
      );
      const ul = await filaDe(G2, UL);
      const lotes = await escalar<number>(S, "select count(*)::int from public.precio_objetivo_eventos where archivo_nombre = 'it52.xlsx'");
      comprobar(
        "4. todo o nada: G2 x UL sigue en revision 1 con 1 evento, G2 x REC con el evento de A, ningun evento de importacion",
        ul[0].revision === 1 && (await eventos(G2, UL)) === 1 && (await eventos(G2, REC)) === 1 && lotes === 0,
        { ul, lotes }
      );
    }

    // ---- 5. Dos importaciones que crean el mismo par nuevo ----
    {
      const { ra, rb, esperaba } = await chocar(
        () => rpc(A, "importar_precios_objetivo", [[fila(G4, UL, null, 49.9, 19.9, 2.5)], "a.xlsx", actor(1)], I, false),
        () => rpc(B, "importar_precios_objetivo", [[fila(G4, UL, null, 59.9, 19.9, 2.5)], "b.xlsx", actor(2)], I)
      );
      comprobar("5. dos importaciones crean G4 x UL: A crea, B espera", ra.data?.ok === true && esperaba, { ra, esperaba });
      comprobar("5. B recibe precios_cambiaron; una fila y un evento (de a.xlsx)", rb.data?.motivo === "precios_cambiaron" && (await filaDe(G4, UL)).length === 1 && (await eventos(G4, UL)) === 1, rb);
    }

    // ---- 6. Dos importaciones sobre las mismas filas, en orden inverso: espera, no interbloqueo ----
    {
      const c1 = await rpc(S, "guardar_precio_objetivo", [G3, UL, null, valores(39.9, 19.9, 2.5), actor(1)], G);
      const c2 = await rpc(S, "guardar_precio_objetivo", [G3, REC, null, valores(49.9, 29.9, 2.5), actor(1)], G);
      const { ra, rb, esperaba } = await chocar(
        () => rpc(A, "importar_precios_objetivo", [[fila(G3, UL, 1, 41.9, 19.9, 2.5), fila(G3, REC, 1, 51.9, 29.9, 2.5)], "a6.xlsx", actor(1)], I, false),
        () => rpc(B, "importar_precios_objetivo", [[fila(G3, REC, 1, 52.9, 29.9, 2.5), fila(G3, UL, 1, 42.9, 19.9, 2.5)], "b6.xlsx", actor(2)], I)
      );
      comprobar("6. preparacion: G3 x UL y G3 x REC creadas", c1.data?.accion === "crear" && c2.data?.accion === "crear", { c1, c2 });
      comprobar("6. A importa las dos (editar 2); B, con el arreglo al reves, espera", (ra.data?.conteos as { editar?: number } | undefined)?.editar === 2 && esperaba, { ra, esperaba });
      comprobar(
        "6. B NO se interbloquea (sin 40P01) y recibe precios_cambiaron con las 2 claves",
        rb.error === null && rb.data?.motivo === "precios_cambiaron" && Array.isArray(rb.data?.claves) && (rb.data?.claves as unknown[]).length === 2,
        rb
      );
      const lotesB = await escalar<number>(S, "select count(*)::int from public.precio_objetivo_eventos where archivo_nombre = 'b6.xlsx'");
      comprobar("6. revisiones 2 y 2, ningun evento de b6.xlsx", (await filaDe(G3, UL))[0].revision === 2 && (await filaDe(G3, REC))[0].revision === 2 && lotesB === 0, lotesB);
    }

    // ---- 7. Dos guardados de parámetros con la misma base ----
    {
      const v0 = await escalar<number>(S, "select max(version)::int from public.parametros_teoricos");
      const par = (usd: number): Json => ({
        factor_peru: 1,
        factor_panama: 1.25,
        factor_usa: 1.35,
        factor_europa: 1.3,
        factor_asia: 1.3,
        tipo_cambio_usd: usd,
        tipo_cambio_eur: 4.1,
        igv_pct: 18,
        nota: null,
      });
      const { ra, rb, esperaba } = await chocar(
        () => rpc(A, "guardar_parametros_teoricos", [v0, par(3.6), actor(1)], P, false),
        () => rpc(B, "guardar_parametros_teoricos", [v0, par(3.7), actor(2)], P)
      );
      comprobar("7. A guarda la version siguiente; B espera el candado consultivo", ra.data?.accion === "guardada" && esperaba, { ra, esperaba });
      comprobar("7. B recibe parametros_cambiaron con la version de A", rb.data?.motivo === "parametros_cambiaron" && rb.data?.version === v0 + 1, rb);
      const n = await escalar<number>(S, "select count(*)::int from public.parametros_teoricos where version > $1", [v0]);
      const usd = await escalar<string>(S, "select tipo_cambio_usd::text from public.parametros_teoricos order by version desc limit 1");
      comprobar("7. queda UNA version nueva, la de A (3.6000)", n === 1 && usd === "3.6000", { n, usd });
    }
  } catch (e) {
    comprobar("la prueba corrio entera", false, errorDe(e));
  } finally {
    for (const x of [A, B]) await x.query("rollback").catch(() => undefined);
    for (const x of [S, A, B, M]) await x.end().catch(() => undefined);
    if (process.env.VT_INTEGRACION_CONSERVAR_BASE === "1") {
      console.log(`(base conservada: ${clon})`);
    } else {
      await admin.query(`drop database if exists "${clon}" with (force)`).catch((e) => console.error(`No se pudo borrar ${clon}: ${errorDe(e).mensaje}`));
    }
    await admin.end();
  }

  for (const c of casos) console.log(`${c.ok ? "OK   " : "FALLA"}  ${c.nombre}${c.ok ? "" : `\n         ${c.detalle}`}`);
  const fallos = casos.filter((c) => !c.ok).length;
  console.log(`\nIntegracion 0052: ${casos.length} comprobaciones, ${fallos} fallos.`);
  return fallos === 0 ? 0 : 1;
}

main().then(
  (codigo) => process.exit(codigo),
  (e) => {
    console.error(e);
    process.exit(2);
  }
);
