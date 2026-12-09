import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HAY_BASE, abrir, errorDe, escalar, esperarBloqueo, filas, pidDe, rpcEnTransaccion, sembrarBase, uid, type Json } from "./ayudas";
import { iso } from "./fixture-proyeccion";

/**
 * 07k E3 (0056): el cambio de año con DOS conexiones contra el Postgres real (la carrera de PV005 que el humo, de una sola sesión, no puede
 * mostrar). `pasar_viva` bloquea primero las dos proyecciones (`for no key update`) y después las cuatro tablas hijas (`share row exclusive`),
 * el orden de los demás escritores (D4):
 *   0. un lote (`aplicar_lote_proyeccion`) que ya tiene la fila de la saliente y todavía no escribió hace esperar al pase EN LA FILA; el lote
 *      escribe sin interbloqueo (con el orden anterior, hijas → fila, era un 40P01) y el pase, al seguir, responde PV005;
 *   1. una decisión sobre la saliente en curso hace ESPERAR al pase, que después ve la revisión cambiada y responde PV005 (nada cambia);
 *   2. un pase en curso hace esperar a una decisión sobre la saliente, que después choca con la foto `cierre_anio` (23001, foto_inmutable);
 *   3. el reintento del pase confirmado devuelve lo mismo con `repetida`.
 * Los datos se CONFIRMAN (concurrencia de verdad) en la base clonada de `global-setup.ts`; al final se borran con los triggers apagados
 * (`session_replication_role = replica`, solo el dueño en la base local) para no dejar una viva que choque con `proyecciones_viva_uniq` en
 * otras pruebas. Los años salen del `k'` real (el mes anterior al de hoy en Lima): la nueva es la del año de `k'` y la saliente, la del
 * anterior. Cifras inventadas.
 */

const NS = 9756;
const clave = (k: number) => `IT${NS}-CA${k}`;

describe.skipIf(!HAY_BASE)("07k E3: cambio de año con dos conexiones (Postgres real)", () => {
  let admin: Client;
  const conexiones: Client[] = [];
  let saliente = "";
  let nueva = "";
  let anioNuevo = 0;
  let cargaInsertada: string | null = null;
  let herencia = "";
  let planner = "";
  let adminPerfil = "";

  const revision = async (id: string) => Number(await escalar(admin, "select coalesce((select revision from public.proyeccion_revision where proyeccion_id = $1), 0)", [id]));
  const pHerencia = async () => ({ saliente_id: saliente, nueva_id: nueva, revision_saliente: await revision(saliente), perfil_id: planner, usuario_nombre: "IT Planner", rol: "planner" });
  const pPase = () => ({ saliente_id: saliente, nueva_id: nueva, herencia_evento_id: herencia, perfil_id: planner, usuario_nombre: "IT Planner", rol: "planner" });
  const nueva_conexion = async () => {
    const c = await abrir();
    conexiones.push(c);
    return c;
  };
  const registrarHerencia = async () => {
    const r = await rpcEnTransaccion(admin, "registrar_herencia_anio", [await pHerencia()], ["jsonb"]);
    if (r.error) throw new Error(`registrar_herencia_anio falló: ${JSON.stringify(r.error)}`);
    herencia = r.data?.herencia_evento_id as string;
    return r.data;
  };

  beforeAll(async () => {
    admin = await abrir();
    const b = await sembrarBase(admin, NS);
    planner = b.planner;
    adminPerfil = b.admin;
    const otraViva = await escalar<number>(admin, "select count(*) from public.proyecciones where es_viva");
    if (Number(otraViva) > 0) throw new Error("La base clonada ya tiene una proyección viva: esta prueba necesita crear la suya.");

    const kEsperado = await escalar<string>(admin, "select to_char(date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month', 'YYYY-MM-DD')");
    const hay = Number(await escalar(admin, "select count(*) from public.cargas_venta_stock where periodo = $1::date and estado = 'publicada'", [kEsperado]));
    if (hay === 0) {
      cargaInsertada = await escalar<string>(admin, "insert into public.cargas_venta_stock (periodo, estado, publicada_at) values ($1::date, 'publicada', now()) returning id::text", [kEsperado]);
    }
    const kPrima = await escalar<string>(admin, "select to_char(public.flujo_k_prima(), 'YYYY-MM-DD')");
    anioNuevo = Number(kPrima.slice(0, 4));
    const anioSal = anioNuevo - 1;

    const ag = await escalar<string>(admin, "insert into public.agrupaciones_marca (codigo, nombre) values ($1, $2) returning id::text", [`AGCA${NS}`, `AGRUPACION CA ${NS}`]);
    saliente = uid(NS, 401);
    nueva = uid(NS, 402);
    await admin.query(
      "insert into public.proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, resumen, calculado_at) values ($1, $2, $3, $4::date, '{}'::jsonb, '{}'::jsonb, now())",
      [saliente, anioSal, `IT Saliente ${NS}`, `${anioSal}-12-01`]
    );
    await admin.query(
      "insert into public.proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, resumen, calculado_at, copiada_de_id) values ($1, $2, $3, $4::date, '{}'::jsonb, '{}'::jsonb, now(), $5)",
      [nueva, anioNuevo, `IT Nueva ${NS}`, kPrima, saliente]
    );
    // Tres filas en las dos. La saliente decidió F1 = 500 y F2 = 600 en el año nuevo; la nueva los trae (lo que deja su cálculo con copiar_de).
    for (let k = 1; k <= 3; k++) {
      for (const [proy, anios] of [
        [saliente, [anioSal, anioNuevo]],
        [nueva, [anioNuevo, anioNuevo + 1]],
      ] as const) {
        const f = await admin.query<{ id: string }>(
          "insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico) values ($1, $2, $3, $4, 'GML', '{}'::jsonb) returning id",
          [proy, b.gml, ag, clave(k)]
        );
        for (const anio of anios) {
          const decidido = anio === anioNuevo && k < 3 ? k * 100 + 400 : null;
          await admin.query(
            "insert into public.proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, decidido, origen, propuesta_al_decidir) values ($1, $2, 'mismas', 0, 450, 'avance', $3, $4, $5)",
            [f.rows[0].id, anio, decidido, decidido === null ? null : "manual", decidido === null ? null : 450]
          );
        }
      }
    }
    await admin.query("update public.proyecciones set es_viva = true where id = $1", [saliente]);
    const h = await registrarHerencia();
    expect(h).toMatchObject({ heredadas: 2, no_heredadas: [] });
  });

  afterAll(async () => {
    for (const c of conexiones) {
      try {
        await c.query("rollback");
      } catch {
        // sin transacción
      }
      await c.end();
    }
    if (!admin) return;
    // Limpieza con los triggers apagados (las fotos son inmutables por trigger): solo lo de esta prueba.
    const ids = (await filas<{ id: string }>(admin, "select id from public.proyecciones where id = any($1::uuid[]) or foto_de_id = any($1::uuid[])", [[saliente, nueva].filter(Boolean)])).map((x) => x.id);
    await admin.query("set session_replication_role = replica");
    try {
      await admin.query("delete from public.proyeccion_fotos_referencia where foto_id = any($1::uuid[])", [ids]);
      await admin.query("delete from public.proyeccion_cambios where proyeccion_id = any($1::uuid[])", [ids]);
      await admin.query("delete from public.proyeccion_fila_anios where fila_id in (select id from public.proyeccion_filas where proyeccion_id = any($1::uuid[]))", [ids]);
      await admin.query("delete from public.proyeccion_filas where proyeccion_id = any($1::uuid[])", [ids]);
      await admin.query("delete from public.proyeccion_tiendas where proyeccion_id = any($1::uuid[])", [ids]);
      await admin.query("delete from public.proyeccion_crecimientos where proyeccion_id = any($1::uuid[])", [ids]);
      await admin.query("delete from public.proyeccion_revision where proyeccion_id = any($1::uuid[])", [ids]);
      await admin.query("delete from public.proyeccion_eventos where proyeccion_id = any($1::uuid[])", [ids]);
      await admin.query("delete from public.proyecciones where id = any($1::uuid[])", [ids]);
      if (cargaInsertada) await admin.query("delete from public.cargas_venta_stock where id = $1::uuid", [cargaInsertada]);
    } finally {
      await admin.query("set session_replication_role = origin");
      await admin.end();
    }
  });

  it("D4, lote ↔ pase: el lote con la fila de la saliente tomada hace esperar al pase en la fila; escribe sin 40P01 y el pase responde PV005", async () => {
    const cA = await nueva_conexion();
    const cB = await nueva_conexion();
    const monitor = await nueva_conexion();
    const anioSal = anioNuevo - 1;
    // El registro de F3 en el año que se cierra (sin decidir): aprobarlo no toca la herencia (las decisiones de anioNuevo).
    const [reg] = await filas<{ id: string; fila_id: string; iso: string }>(
      admin,
      `select a.id, a.fila_id, ${iso("a.updated_at")} as iso from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id where f.proyeccion_id = $1 and f.clave = $2 and a.anio = $3`,
      [saliente, clave(3), anioSal]
    );
    const calculado = await escalar<string>(admin, `select ${iso("calculado_at")} from public.proyecciones where id = $1`, [saliente]);
    const loteId = randomUUID();
    const lote: Json = {
      lote: {
        id: loteId, confirmacion_id: randomUUID(), proyeccion_id: saliente, tipo: "aprobar", anio: anioSal, huella_cuerpo: "c".repeat(64),
        calculado_at_esperado: calculado, filtro: {}, efecto_gm_previsto: [], revision_confirmada: true, propuestas_gm: [], nota: "it 07k E3",
        perfil_id: adminPerfil, usuario_nombre: "IT Admin",
      },
      grupos: [
        {
          tipo: "metodo", gm_clave: "GM-UNO", registros_lectura: [],
          filas: [
            {
              fila_id: reg.fila_id, fila_clave: clave(3), anio: anioSal, fuente: "metodo", valor: 450, valor_esperado: 450,
              registros: [
                {
                  id: reg.id, updated_at_esperado: reg.iso, objetivo: true,
                  set: {
                    decidido: 450, origen: "propuesta", propuesta_al_decidir: 450, nota: null, decidido_at: new Date().toISOString(),
                    decidido_por_id: adminPerfil, decidido_por_nombre: "IT Admin", decision_ia_fila_id: null, decision_lote_id: loteId,
                  },
                },
              ],
            },
          ],
        },
      ],
    };
    const revAntes = await revision(saliente);

    // A: el primer paso del lote (la fila de la saliente, `for no key update`) y la pausa antes de escribir en las hijas.
    await cA.query("begin");
    await cA.query("set local role service_role");
    await cA.query("select 1 from public.proyecciones where id = $1 for no key update", [saliente]);
    // B: el pase. Con el orden común espera la fila sin haber tomado las hijas.
    const pidB = await pidDe(cB);
    const paseB = rpcEnTransaccion(cB, "pasar_viva", [pPase()], ["jsonb"]);
    await esperarBloqueo(monitor, pidB);
    const [espera] = await filas<{ locktype: string; relacion: string | null }>(
      monitor,
      "select l.locktype, l.relation::regclass::text as relacion from pg_locks l where l.pid = $1 and not l.granted",
      [pidB]
    );
    expect(espera.locktype).not.toBe("relation");
    // A: el lote escribe (fila → hijas). Con el orden anterior (hijas → fila) esto era el ciclo: A esperaba las hijas de B y B la fila de A.
    const rA = await cA.query<{ r: Record<string, unknown> }>("select public.aplicar_lote_proyeccion($1::jsonb) as r", [lote]).then(
      (x) => ({ data: x.rows[0].r, error: null }),
      (e: unknown) => ({ data: null, error: errorDe(e) })
    );
    expect(rA.error).toBeNull();
    expect(rA.data).toMatchObject({ repetido: false });
    await cA.query("commit");

    const r = await paseB;
    expect(r.error?.codigo).not.toBe("40P01");
    expect(r.error?.codigo).toBe("PV005");
    expect(await revision(saliente)).toBeGreaterThan(revAntes);
    const [s] = await filas<{ es_viva: boolean; foto_motivo: string | null }>(admin, "select es_viva, foto_motivo from public.proyecciones where id = $1", [saliente]);
    expect(s).toEqual({ es_viva: true, foto_motivo: null });
    expect(Number(await escalar(admin, "select a.decidido from public.proyeccion_fila_anios a where a.id = $1", [reg.id]))).toBe(450);
  });

  it("PV005: una decisión sobre la saliente en curso hace esperar al pase; al confirmarse, el pase se niega y nada cambia", async () => {
    const cA = await nueva_conexion();
    const cB = await nueva_conexion();
    const monitor = await nueva_conexion();
    await cA.query("begin");
    await cA.query("set local role service_role");
    await cA.query(
      "update public.proyeccion_fila_anios a set decidido = 700, origen = 'manual', propuesta_al_decidir = a.propuesto from public.proyeccion_filas f where f.id = a.fila_id and f.proyeccion_id = $1 and f.clave = $2 and a.anio = $3",
      [saliente, clave(3), anioNuevo]
    );
    const pidB = await pidDe(cB);
    const paseB = rpcEnTransaccion(cB, "pasar_viva", [pPase()], ["jsonb"]);
    await esperarBloqueo(monitor, pidB);
    await cA.query("commit");
    const r = await paseB;
    expect(r.data).toBeNull();
    expect(r.error?.codigo).toBe("PV005");
    expect(r.error?.mensaje).toMatch(/^viva_cambio/);
    const [s] = await filas<{ es_viva: boolean; foto_motivo: string | null }>(admin, "select es_viva, foto_motivo from public.proyecciones where id = $1", [saliente]);
    expect(s).toEqual({ es_viva: true, foto_motivo: null });
    expect(Number(await escalar(admin, "select count(*) from public.proyeccion_eventos where proyeccion_id = $1 and resumen ->> 'accion' = 'pasar'", [nueva]))).toBe(0);
  });

  it("se repite la herencia; el pase en curso hace esperar a una decisión sobre la saliente, que al confirmarse el pase choca con la foto cierre_anio", async () => {
    const h = await registrarHerencia();
    // La saliente decidió F3 = 700 después de la primera herencia y la nueva no lo trae: queda como no heredada (sin_decidir).
    expect(h).toMatchObject({ heredadas: 2, por_motivo: { sin_decidir: 1 } });
    const cA = await nueva_conexion();
    const cB = await nueva_conexion();
    const monitor = await nueva_conexion();
    const r = await rpcEnTransaccion(cB, "pasar_viva", [pPase()], ["jsonb"], false);
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ viva_id: nueva, foto_cierre_id: saliente, anio_nuevo: anioNuevo, repetida: false });

    await cA.query("begin");
    await cA.query("set local role service_role");
    const pidA = await pidDe(cA);
    const decisionA = cA
      .query(
        "update public.proyeccion_fila_anios a set decidido = 999 from public.proyeccion_filas f where f.id = a.fila_id and f.proyeccion_id = $1 and f.clave = $2 and a.anio = $3",
        [saliente, clave(1), anioNuevo]
      )
      .then(
        () => null,
        (e: { code?: string; message?: string }) => e
      );
    await esperarBloqueo(monitor, pidA);
    await cB.query("commit");
    const e = await decisionA;
    expect(e?.code).toBe("23001");
    expect(e?.message).toMatch(/foto_inmutable/);
    await cA.query("rollback");

    const ps = await filas<{ id: string; es_viva: boolean; estado: string; foto_motivo: string | null }>(
      admin,
      "select id, es_viva, estado, foto_motivo from public.proyecciones where id = any($1::uuid[]) order by anio_en_curso",
      [[saliente, nueva]]
    );
    expect(ps).toEqual([
      { id: saliente, es_viva: false, estado: "archivada", foto_motivo: "cierre_anio" },
      { id: nueva, es_viva: true, estado: "en_trabajo", foto_motivo: null },
    ]);
    // La decisión rechazada no llegó a la foto.
    expect(
      Number(await escalar(admin, "select a.decidido from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id where f.proyeccion_id = $1 and f.clave = $2 and a.anio = $3", [saliente, clave(1), anioNuevo]))
    ).toBe(500);
  });

  it("reintento del pase confirmado: la misma respuesta con repetida = true", async () => {
    const r = await rpcEnTransaccion(admin, "pasar_viva", [pPase()], ["jsonb"]);
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ viva_id: nueva, foto_cierre_id: saliente, repetida: true });
  });
});
