import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HAY_BASE, abrir, errorDe, escalar, esperarBloqueo, filas, pidDe, rpcEnTransaccion, sembrarBase, uid, type Json } from "./ayudas";
import { iso } from "./fixture-proyeccion";

/**
 * 07k E2b (0057): `deshacer_evento_proyeccion` con DOS conexiones contra el Postgres real (§12.2.2). Lo que el humo, de una sola sesión
 * y con un solo `now()`, no puede mostrar:
 *   * R18: dos deshacer simultáneos del mismo evento se ordenan en la fila de `proyecciones`; el segundo sale `repetida` (mismo perfil y
 *     huella) o DE005 (otro perfil);
 *   * R25: frente a `aplicar_lote_proyeccion` sobre los mismos registros no hay 40P01 (los dos toman primero la fila); con
 *     `calculando_desde` puesto, DE003;
 *   * R24: una escritura confirmada entre el plan y la función → DE006, nada escrito y ningún evento; una fila G de la tienda fijada entre
 *     el plan y la función → DE006 (I6);
 *   * M2 con transacciones de verdad (A → B → A → DE006) y el hallazgo 425 (`evento_id` pisado sin cambio de valor: se restaura);
 *   * M1: deshacer frente a una sentencia de varias filas sobre la misma tienda, como la de `decidirTienda` (se anota quién aborta);
 *   * frente a `pasar_viva`: se ordenan por la fila; si gana el deshacer el pase responde PV005, si gana el pase el deshacer DE002.
 * Los datos se CONFIRMAN en la base clonada de `global-setup.ts`; al final se borran con los triggers apagados (como
 * cambio-de-anio.int.test.ts). La viva es del año anterior al de `k'` (para poder probar el pase). Cifras inventadas.
 */

const NS = 9758;
const J = ["jsonb"];

const mesesDe = (total: number) => Array.from({ length: 12 }, (_, i) => (i < 11 ? Math.floor(total / 12) : total - 11 * Math.floor(total / 12)));

describe.skipIf(!HAY_BASE)("07k E2b: deshacer_evento_proyeccion con dos conexiones (Postgres real)", () => {
  let admin: Client;
  const conexiones: Client[] = [];
  let viva = "";
  let nueva = "";
  let anioSal = 0;
  let anioNuevo = 0;
  let planner = "";
  let plannerQ = "";
  let gml = "";
  let ag = "";
  let cargaInsertada: string | null = null;
  let tiendaN = 0;
  let filaN = 0;

  const nuevaConexion = async () => {
    const c = await abrir();
    conexiones.push(c);
    return c;
  };
  const revision = async (id: string) => Number(await escalar(admin, "select coalesce((select revision from public.proyeccion_revision where proyeccion_id = $1), 0)", [id]));

  /** Un evento como lo inserta TypeScript (confirmado: cada sentencia de `admin` es su propia transacción). */
  const evento = async (tipo: string, resumen: Json = {}) =>
    escalar<string>(
      admin,
      "insert into public.proyeccion_eventos (proyeccion_id, tipo, resumen, perfil_id, usuario_nombre, rol) values ($1, $2, $3::jsonb, $4, 'IT Planner Q', 'planner') returning id::text",
      [viva, tipo, JSON.stringify(resumen), plannerQ]
    );

  const idRegistro = async (clave: string) =>
    escalar<string>(
      admin,
      "select a.id::text from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id where f.proyeccion_id = $1 and f.clave = $2 and a.anio = $3",
      [viva, clave, anioSal]
    );
  const registro = async (clave: string) =>
    (
      await filas<{ id: string; decidido: number | null; origen: string | null; evento_id: string | null; iso: string; decidido_por_id: string | null }>(
        admin,
        `select a.id, a.decidido, a.origen, a.evento_id, a.decidido_por_id, ${iso("a.updated_at")} as iso from public.proyeccion_fila_anios a where a.id = $1`,
        [await idRegistro(clave)]
      )
    )[0];
  const total = async (tienda: string) =>
    (
      await filas<{ id: string; decidido: number | null; evento_id: string | null; iso: string }>(
        admin,
        `select t.id, t.decidido, t.evento_id, ${iso("t.updated_at")} as iso from public.proyeccion_tiendas t where t.proyeccion_id = $1 and t.tienda_id = $2 and t.anio = $3`,
        [viva, tienda, anioSal]
      )
    )[0];

  /** Una decisión de TypeScript sobre un registro (una sentencia, su transacción). */
  const decidir = async (clave: string, valor: number | null, ev: string | null, origen = "manual", por = plannerQ) =>
    admin.query(
      `update public.proyeccion_fila_anios a
          set decidido = $2::int, origen = case when $2::int is null then null else $3::text end,
              propuesta_al_decidir = case when $2::int is null then null else a.propuesto end,
              decidido_at = case when $2::int is null then null else now() end,
              decidido_por_id = case when $2::int is null or $3::text = 'escalada' then null else $5::uuid end,
              decidido_por_nombre = case when $2::int is null or $3::text = 'escalada' then null else 'IT Planner Q' end,
              meses = $6::int[], evento_id = $4::uuid
        where a.id = $1::uuid`,
      [await idRegistro(clave), valor, origen, ev, por, mesesDe(valor ?? 400)]
    );
  const decidirTotal = async (tienda: string, valor: number, ev: string) =>
    admin.query(
      "update public.proyeccion_tiendas t set decidido = $2, origen = 'manual', propuesta_al_decidir = t.propuesto, decidido_at = now(), decidido_por_id = $4, decidido_por_nombre = 'IT Planner Q', evento_id = $3 where t.proyeccion_id = $1 and t.tienda_id = $5 and t.anio = $6",
      [viva, valor, ev, plannerQ, tienda, anioSal]
    );

  const sembrarFila = async (clave: string, tienda: string | null, decidido: number | null, origen: string | null, propuesto = 400) => {
    const f = await escalar<string>(
      admin,
      "insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, tienda_id, clave, nivel_proyectado, historico) values ($1, $2, $3, $4, $5, 'GML', '{}'::jsonb) returning id::text",
      [viva, gml, ag, tienda, clave]
    );
    await admin.query(
      `insert into public.proyeccion_fila_anios (fila_id, anio, bloque, subbloque, vendido, propuesto, metodo, meses, decidido, origen, propuesta_al_decidir, decidido_at, decidido_por_id, decidido_por_nombre)
       values ($1, $2::int, $3::text, $4::text, 0, $5::int, 'avance', $6::int[], $7::int, $8::text, case when $7::int is null then null else $5::int end,
               case when $7::int is null then null else now() end,
               case when $7::int is null or $8::text = 'escalada' then null else $9::uuid end,
               case when $7::int is null or $8::text = 'escalada' then null else 'IT Planner' end)`,
      [f, anioSal, tienda ? "nuevas" : "mismas", tienda ? "aperturas" : null, propuesto, mesesDe(decidido ?? propuesto), decidido, origen, planner]
    );
  };
  const filaBase = async () => {
    filaN += 1;
    const clave = `IT${NS}-B${filaN}`;
    await sembrarFila(clave, null, null, null);
    return clave;
  };

  /**
   * Tienda con T-1 fijada (300), T-2 y T-3 escaladas (250 y 350) y total 900; el evento `decision_tienda` la lleva a 1200 / 400 / 320 / 480.
   * `resumen` es el del evento (por defecto sin rampa).
   */
  const tiendaConEvento = async (resumen: Json = { rampa: false }) => {
    tiendaN += 1;
    const tienda = uid(NS, 300 + tiendaN);
    await admin.query("insert into public.tiendas (id, codigo, nombre, tipo, fecha_apertura) values ($1, $2, $3, 'Tienda', $4::date)", [
      tienda,
      `IT${NS}T${tiendaN}`,
      `TIENDA IT ${NS} ${tiendaN}`,
      `${anioSal}-03-15`,
    ]);
    const n = tiendaN;
    const c = (k: number) => `IT${NS}-T${n}-${k}`;
    await sembrarFila(c(1), tienda, 300, "manual", 280);
    await sembrarFila(c(2), tienda, 250, "escalada", 240);
    await sembrarFila(c(3), tienda, 350, "escalada", 330);
    await admin.query(
      "insert into public.proyeccion_tiendas (proyeccion_id, tienda_id, anio, bloque, subbloque, fecha_usada, vendido, propuesto, metodo, decidido, origen, propuesta_al_decidir, decidido_at, decidido_por_id, decidido_por_nombre) values ($1, $2, $3, 'nuevas', 'aperturas', $4::date, 0, 950, 'apertura', 900, 'manual', 950, now(), $5, 'IT Planner')",
      [viva, tienda, anioSal, `${anioSal}-03-15`, planner]
    );
    const ev = await evento("decision_tienda", resumen);
    await decidirTotal(tienda, 1200, ev);
    await decidir(c(1), 400, ev);
    await decidir(c(2), 320, ev, "escalada");
    await decidir(c(3), 480, ev, "escalada");
    return { tienda, c, ev };
  };

  /** Pieza del payload como la arma `planDeshacer` (B2): `updated_at` leído ahora; si restaura, el `despues` del último cambio del evento. */
  const pieza = async (tabla: "registro" | "tienda", id: string, restaura: boolean, set: Record<string, unknown>, ev: string | null) => {
    const col = tabla === "registro" ? "fila_anio_id" : "proyeccion_tienda_id";
    const tablaSql = tabla === "registro" ? "public.proyeccion_fila_anios" : "public.proyeccion_tiendas";
    const updated = await escalar<string>(admin, `select ${iso("updated_at")} from ${tablaSql} where id = $1`, [id]);
    const esperado: Record<string, unknown> = { updated_at: updated };
    if (restaura) {
      const [c] = await filas<{ despues: Record<string, unknown> }>(
        admin,
        `select despues from public.proyeccion_cambios where ${col} = $1 and evento_id = $2 order by created_at desc, id desc limit 1`,
        [id, ev]
      );
      const d = c.despues;
      const decision: Record<string, unknown> = {
        decidido: d.decidido,
        origen: d.origen,
        nota: d.nota,
        compara_decidido: d.origen === "manual" || d.origen === "propuesta",
      };
      if (tabla === "registro") decision.crecimiento_pct = d.crecimiento_pct;
      esperado.decision = decision;
    }
    return { id, restaura, esperado, set };
  };
  const setDecision = (decidido: number | null, por: string | null, nombre: string | null, propuesta: number | null, meses?: number) => {
    const s: Record<string, unknown> = {
      decidido,
      origen: decidido === null ? null : "manual",
      propuesta_al_decidir: decidido === null ? null : propuesta,
      nota: null,
      decidido_at: decidido === null ? null : new Date().toISOString(),
      decidido_por_id: decidido === null ? null : por,
      decidido_por_nombre: decidido === null ? null : nombre,
    };
    if (meses !== undefined) Object.assign(s, { decision_ia_fila_id: null, decision_lote_id: null, meses: mesesDe(meses) });
    return s;
  };
  const payload = async (ev: string, registros: unknown[], tiendas: unknown[] = [], finales: unknown[] = [], o: { perfil?: string; huella?: string; forma?: string } = {}) => {
    const [p] = await filas<{ calculado_at: string; hasta: string }>(admin, `select ${iso("calculado_at")} as calculado_at, to_char(hasta_periodo, 'YYYY-MM-DD') as hasta from public.proyecciones where id = $1`, [viva]);
    return {
      evento: {
        proyeccion_id: viva,
        deshace_evento_id: ev,
        perfil_id: o.perfil ?? planner,
        nota: "it 0057",
        resumen: { huella: o.huella ?? "a".repeat(64), unidades: [{ forma: o.forma ?? "base" }] },
      },
      esperado_proyeccion: { calculado_at: p.calculado_at, hasta_periodo: p.hasta },
      registros,
      tiendas,
      finales,
    } as unknown as Json;
  };
  /** El plan de deshacer una decisión base (de «sin decidir» a una cifra): vuelve a «sin decidir». */
  const planBase = async (clave: string, ev: string, o: { perfil?: string; huella?: string } = {}) =>
    payload(ev, [await pieza("registro", await idRegistro(clave), true, setDecision(null, null, null, null, 400), ev)], [], [], o);
  /** El plan «reescalar» de una tienda de `tiendaConEvento`. */
  const planTienda = async (t: { tienda: string; c: (k: number) => string; ev: string }) =>
    payload(
      t.ev,
      [
        await pieza("registro", await idRegistro(t.c(1)), true, setDecision(300, planner, "IT Planner", 280, 300), t.ev),
        await pieza("registro", await idRegistro(t.c(2)), false, { decidido: 250, meses: mesesDe(250) }, null),
        await pieza("registro", await idRegistro(t.c(3)), false, { decidido: 350, meses: mesesDe(350) }, null),
      ],
      [await pieza("tienda", (await total(t.tienda)).id, true, setDecision(900, planner, "IT Planner", 950), t.ev)],
      [{ tienda_id: t.tienda, anio: anioSal, forma: "reescalar", decidido: 900, suma_fijadas: 300, suma_vigente: 900 }],
      { forma: "reescalar", huella: "c".repeat(64) }
    );
  const deshechos = async (ev: string) => Number(await escalar(admin, "select count(*) from public.proyeccion_eventos where deshace_evento_id = $1", [ev]));

  beforeAll(async () => {
    admin = await abrir();
    const b = await sembrarBase(admin, NS);
    planner = b.planner;
    gml = b.gml;
    plannerQ = uid(NS, 9);
    await admin.query("insert into auth.users (id, email) values ($1, $2)", [plannerQ, `it${NS}q@example.invalid`]);
    await admin.query("insert into public.perfiles (id, email, nombre, rol, activo) values ($1, $2, 'IT Planner Q', 'planner', true)", [plannerQ, `it${NS}q@example.invalid`]);
    if (Number(await escalar(admin, "select count(*) from public.proyecciones where es_viva")) > 0) {
      throw new Error("La base clonada ya tiene una proyección viva: esta prueba necesita crear la suya.");
    }
    const kEsperado = await escalar<string>(admin, "select to_char(date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month', 'YYYY-MM-DD')");
    if (Number(await escalar(admin, "select count(*) from public.cargas_venta_stock where periodo = $1::date and estado = 'publicada'", [kEsperado])) === 0) {
      cargaInsertada = await escalar<string>(admin, "insert into public.cargas_venta_stock (periodo, estado, publicada_at) values ($1::date, 'publicada', now()) returning id::text", [kEsperado]);
    }
    const kPrima = await escalar<string>(admin, "select to_char(public.flujo_k_prima(), 'YYYY-MM-DD')");
    anioNuevo = Number(kPrima.slice(0, 4));
    anioSal = anioNuevo - 1;
    ag = await escalar<string>(admin, "insert into public.agrupaciones_marca (codigo, nombre) values ($1, $2) returning id::text", [`AGDE${NS}`, `AGRUPACION DE ${NS}`]);
    viva = uid(NS, 401);
    nueva = uid(NS, 402);
    await admin.query(
      "insert into public.proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, resumen, calculado_at) values ($1, $2, $3, $4::date, '{}'::jsonb, '{}'::jsonb, now())",
      [viva, anioSal, `IT Viva ${NS}`, `${anioSal}-12-01`]
    );
    await admin.query("update public.proyecciones set es_viva = true where id = $1", [viva]);
    // Lo que hace el servidor antes de llamar a la función (`asegurarFotoReferencia`): la referencia de (año, k') ya existe, así que la
    // guardia no toma ninguna foto durante las pruebas.
    const f = await rpcEnTransaccion(admin, "tomar_foto_proyeccion", [{ proyeccion_id: viva, motivo: "mensual", usuario_nombre: "Automática", rol: "sistema" }], J);
    expect(f.error).toBeNull();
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
    const ids = (await filas<{ id: string }>(admin, "select id from public.proyecciones where id = any($1::uuid[]) or foto_de_id = any($1::uuid[])", [[viva, nueva].filter(Boolean)])).map((x) => x.id);
    await admin.query("set session_replication_role = replica");
    try {
      await admin.query("delete from public.proyeccion_fotos_referencia where foto_id = any($1::uuid[])", [ids]);
      await admin.query("delete from public.proyeccion_cambios where proyeccion_id = any($1::uuid[])", [ids]);
      await admin.query("delete from public.proyeccion_lote_filas where lote_id in (select id from public.proyeccion_lotes where proyeccion_id = any($1::uuid[]))", [ids]);
      await admin.query("delete from public.proyeccion_lotes where proyeccion_id = any($1::uuid[])", [ids]);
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

  it("R18: dos deshacer simultáneos del mismo evento y el mismo perfil y huella: el segundo espera en la fila y sale repetida", async () => {
    const clave = await filaBase();
    const ev = await evento("decision");
    await decidir(clave, 500, ev);
    const p = await planBase(clave, ev);
    const cA = await nuevaConexion();
    const cB = await nuevaConexion();
    const monitor = await nuevaConexion();
    const rA = await rpcEnTransaccion(cA, "deshacer_evento_proyeccion", [p], J, false);
    expect(rA.error).toBeNull();
    const pidB = await pidDe(cB);
    const rBp = rpcEnTransaccion(cB, "deshacer_evento_proyeccion", [p], J);
    await esperarBloqueo(monitor, pidB);
    await cA.query("commit");
    const rB = await rBp;
    expect(rB.error).toBeNull();
    expect(rB.data).toMatchObject({ evento_id: rA.data?.evento_id, repetida: true, registros: 0, tiendas: 0 });
    expect(await deshechos(ev)).toBe(1);
    expect((await registro(clave)).decidido).toBeNull();
  });

  it("R18: con otro perfil, el segundo sale DE005 ya_deshecho", async () => {
    const clave = await filaBase();
    const ev = await evento("decision");
    await decidir(clave, 510, ev);
    const pA = await planBase(clave, ev);
    const pB = await planBase(clave, ev, { perfil: plannerQ });
    const cA = await nuevaConexion();
    const cB = await nuevaConexion();
    const monitor = await nuevaConexion();
    const rA = await rpcEnTransaccion(cA, "deshacer_evento_proyeccion", [pA], J, false);
    expect(rA.error).toBeNull();
    const pidB = await pidDe(cB);
    const rBp = rpcEnTransaccion(cB, "deshacer_evento_proyeccion", [pB], J);
    await esperarBloqueo(monitor, pidB);
    await cA.query("commit");
    const rB = await rBp;
    expect(rB.error?.codigo).toBe("DE005");
    expect(await deshechos(ev)).toBe(1);
  });

  it("R25: frente a aplicar_lote_proyeccion sobre el mismo registro no hay 40P01 (los dos toman primero la fila), en los dos órdenes", async () => {
    const clave = await filaBase();
    const ev = await evento("decision");
    await decidir(clave, 520, ev);
    const loteDe = async () => {
      const r = await registro(clave);
      const calculado = await escalar<string>(admin, `select ${iso("calculado_at")} from public.proyecciones where id = $1`, [viva]);
      const filaId = await escalar<string>(admin, "select fila_id::text from public.proyeccion_fila_anios where id = $1", [r.id]);
      const loteId = randomUUID();
      return {
        lote: {
          id: loteId, confirmacion_id: randomUUID(), proyeccion_id: viva, tipo: "aprobar", anio: anioSal, huella_cuerpo: "c".repeat(64),
          calculado_at_esperado: calculado, filtro: {}, efecto_gm_previsto: [], revision_confirmada: true, propuestas_gm: [], nota: "it 0057",
          perfil_id: planner, usuario_nombre: "IT Planner",
        },
        grupos: [
          {
            tipo: "metodo", gm_clave: "GM-UNO", registros_lectura: [],
            filas: [
              {
                fila_id: filaId, fila_clave: clave, anio: anioSal, fuente: "metodo", valor: 400, valor_esperado: 400,
                registros: [
                  {
                    id: r.id, updated_at_esperado: r.iso, objetivo: true,
                    set: {
                      decidido: 400, origen: "propuesta", propuesta_al_decidir: 400, nota: null, decidido_at: new Date().toISOString(),
                      decidido_por_id: planner, decidido_por_nombre: "IT Planner", decision_ia_fila_id: null, decision_lote_id: loteId,
                    },
                  },
                ],
              },
            ],
          },
        ],
      } as unknown as Json;
    };

    // Orden 1: el lote tiene la fila (su primer paso) y el deshacer espera en ella; el lote escribe y confirma.
    const p = await planBase(clave, ev);
    const lote1 = await loteDe();
    const cA = await nuevaConexion();
    const cB = await nuevaConexion();
    const monitor = await nuevaConexion();
    await cA.query("begin");
    await cA.query("set local role service_role");
    await cA.query("select 1 from public.proyecciones where id = $1 for no key update", [viva]);
    const pidB = await pidDe(cB);
    const desB = rpcEnTransaccion(cB, "deshacer_evento_proyeccion", [p], J);
    await esperarBloqueo(monitor, pidB);
    const rLote = await cA.query<{ r: Record<string, unknown> }>("select public.aplicar_lote_proyeccion($1::jsonb) as r", [lote1]).then(
      (x) => ({ data: x.rows[0].r, error: null }),
      (e: unknown) => ({ data: null, error: errorDe(e) })
    );
    expect(rLote.error?.codigo).not.toBe("40P01");
    await cA.query(rLote.error ? "rollback" : "commit");
    const rDes = await desB;
    expect(rDes.error?.codigo ?? "ok").not.toBe("40P01");
    // Si el lote escribió el registro, el plan del deshacer quedó viejo (DE006); si lo rechazó, el deshacer pasa.
    expect(["ok", "DE006"]).toContain(rDes.error?.codigo ?? "ok");

    // Orden 2: un deshacer en curso (sin confirmar) hace esperar al lote, que después sigue sin 40P01.
    const clave2 = await filaBase();
    const ev2 = await evento("decision");
    await decidir(clave2, 530, ev2);
    const p2 = await planBase(clave2, ev2);
    const cC = await nuevaConexion();
    const cD = await nuevaConexion();
    const rC = await rpcEnTransaccion(cC, "deshacer_evento_proyeccion", [p2], J, false);
    expect(rC.error).toBeNull();
    const lote2 = await loteDe();
    const pidD = await pidDe(cD);
    const loteD = rpcEnTransaccion(cD, "aplicar_lote_proyeccion", [lote2], J);
    await esperarBloqueo(monitor, pidD);
    await cC.query("commit");
    const rD = await loteD;
    expect(rD.error?.codigo ?? "ok").not.toBe("40P01");
    expect((await registro(clave2)).decidido).not.toBe(530);
  });

  it("DE004 con el criterio de rampa de la E2a: la rampa reenviada igual (rampa_despues null) se deshace; cambiada, o de E1 con rampa true, DE004", async () => {
    const antes = [0.2, 0.5, 0.8];
    const igual = await tiendaConEvento({ rampa: true, rampa_antes: antes, rampa_despues: null });
    const r = await rpcEnTransaccion(admin, "deshacer_evento_proyeccion", [await planTienda(igual)], J);
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ repetida: false, registros: 3, tiendas: 1 });
    expect((await total(igual.tienda)).decidido).toBe(900);
    expect((await registro(igual.c(1))).decidido).toBe(300);

    for (const resumen of [{ rampa: true, rampa_antes: antes, rampa_despues: [0.3, 0.6, 0.9] }, { rampa: true }] as Json[]) {
      const t = await tiendaConEvento(resumen);
      const rr = await rpcEnTransaccion(admin, "deshacer_evento_proyeccion", [await planTienda(t)], J);
      expect(rr.error?.codigo).toBe("DE004");
      expect(await deshechos(t.ev)).toBe(0);
      expect((await total(t.tienda)).decidido).toBe(1200);
    }
  });

  it("DE003: con calculando_desde puesto (cálculo en curso) responde calculo_en_curso y no escribe", async () => {
    const clave = await filaBase();
    const ev = await evento("decision");
    await decidir(clave, 540, ev);
    const p = await planBase(clave, ev);
    await admin.query("update public.proyecciones set calculando_desde = now() where id = $1", [viva]);
    try {
      const r = await rpcEnTransaccion(admin, "deshacer_evento_proyeccion", [p], J);
      expect(r.error?.codigo).toBe("DE003");
    } finally {
      await admin.query("update public.proyecciones set calculando_desde = null where id = $1", [viva]);
    }
    expect(await deshechos(ev)).toBe(0);
    expect((await registro(clave)).decidido).toBe(540);
  });

  it("R24: una escritura confirmada entre el plan y la función → DE006, nada escrito y ningún evento", async () => {
    const clave = await filaBase();
    const ev = await evento("decision");
    await decidir(clave, 550, ev);
    const p = await planBase(clave, ev);
    // «Aplicar curva» en otra transacción: reescribe meses sin cambiar la decisión (el historial no lo ve; el updated_at sí).
    await admin.query("update public.proyeccion_fila_anios set curva_origen_usada = '[\"curva\"]'::jsonb where id = $1", [await idRegistro(clave)]);
    const antes = await registro(clave);
    const revAntes = await revision(viva);
    const r = await rpcEnTransaccion(admin, "deshacer_evento_proyeccion", [p], J);
    expect(r.error?.codigo).toBe("DE006");
    expect(r.error?.mensaje).toMatch(/reescribio desde el plan/);
    expect(await deshechos(ev)).toBe(0);
    expect(await registro(clave)).toEqual(antes);
    expect(await revision(viva)).toBe(revAntes);
  });

  it("R24 (I6): una fila G de la tienda fijada entre el plan y la función → DE006 por su updated_at; sin esa escritura, el plan se aplica", async () => {
    const t = await tiendaConEvento();
    const p = await planTienda(t);
    await admin.query("update public.proyeccion_fila_anios set decidido = 330, origen = 'manual', propuesta_al_decidir = propuesto, meses = $2::int[] where id = $1", [
      await idRegistro(t.c(2)),
      mesesDe(330),
    ]);
    const r = await rpcEnTransaccion(admin, "deshacer_evento_proyeccion", [p], J);
    expect(r.error?.codigo).toBe("DE006");
    expect(await deshechos(t.ev)).toBe(0);
    expect((await total(t.tienda)).decidido).toBe(1200);

    const t2 = await tiendaConEvento();
    const r2 = await rpcEnTransaccion(admin, "deshacer_evento_proyeccion", [await planTienda(t2)], J);
    expect(r2.error).toBeNull();
    expect(r2.data).toMatchObject({ repetida: false, registros: 3, tiendas: 1 });
    expect((await total(t2.tienda)).decidido).toBe(900);
    expect((await registro(t2.c(1))).decidido).toBe(300);
    expect((await registro(t2.c(2))).decidido).toBe(250);
    expect((await registro(t2.c(3))).decidido).toBe(350);
  });

  it("M2 con transacciones de verdad: A → B → A se rechaza (DE006); el evento_id pisado por otro evento SIN cambio de valor (hallazgo 425) sí se restaura", async () => {
    const clave = await filaBase();
    const ev = await evento("decision");
    await decidir(clave, 560, ev);
    const otro = await evento("decision");
    await decidir(clave, 570, otro);
    const vuelta = await evento("decision");
    await decidir(clave, 560, vuelta);
    // El plan se rearma con el updated_at de hoy: la decisión de hoy es la del evento (560), pero hubo cambios posteriores de otros eventos.
    const pHoy = await planBase(clave, ev);
    const r = await rpcEnTransaccion(admin, "deshacer_evento_proyeccion", [pHoy], J);
    expect(r.error?.codigo).toBe("DE006");
    expect(r.error?.mensaje).toMatch(/cambio despues del evento/);

    const clave2 = await filaBase();
    const ev2 = await evento("decision");
    await decidir(clave2, 580, ev2);
    const pisa = await evento("decision_tienda", { rampa: false });
    // `propagarTienda` reescribe el evento_id sin cambiar la decisión: el trigger de historial no se dispara y la guardia no lo anula.
    await admin.query("update public.proyeccion_fila_anios set evento_id = $2 where id = $1", [await idRegistro(clave2), pisa]);
    const r2 = await rpcEnTransaccion(admin, "deshacer_evento_proyeccion", [await planBase(clave2, ev2)], J);
    expect(r2.error).toBeNull();
    expect((await registro(clave2)).decidido).toBeNull();
  });

  it("M1: deshacer frente a una sentencia de varias filas sobre la misma tienda (como decidirTienda): Postgres aborta a uno con 40P01 y nada queda a medias", async () => {
    const t = await tiendaConEvento();
    const otraTienda = await tiendaConEvento();
    const p = await planTienda(t);
    const antesT = await total(t.tienda);
    const cB = await nuevaConexion();
    const cA = await nuevaConexion();
    const monitor = await nuevaConexion();
    // B, la sentencia de TypeScript: su primera fila (de otra tienda) ya está escrita y con ella la guardia tomó proyeccion_revision.
    await cB.query("begin");
    await cB.query("set local role service_role");
    await cB.query("update public.proyeccion_fila_anios set decidido = 251, meses = $2::int[] where id = $1", [await idRegistro(otraTienda.c(2)), mesesDe(251)]);
    // A, el deshacer: bloquea la fila y los registros de la tienda, inserta el evento y espera la revisión en su pasada 2.
    const pidA = await pidDe(cA);
    const desA = rpcEnTransaccion(cA, "deshacer_evento_proyeccion", [p], J);
    await esperarBloqueo(monitor, pidA);
    // B sigue con la siguiente fila de su sentencia, que es de la tienda del deshacer: el ciclo.
    const sigueB = cB
      .query("update public.proyeccion_fila_anios set decidido = 321, meses = $2::int[] where id = $1", [await idRegistro(t.c(2)), mesesDe(321)])
      .then(
        () => null,
        (e: unknown) => errorDe(e)
      );
    const [rA, eB] = await Promise.all([desA, sigueB]);
    const abortados = [rA.error?.codigo === "40P01" ? "deshacer" : null, eB?.codigo === "40P01" ? "sentencia" : null].filter(Boolean);
    // Se anota quién abortó (el detector elige a la sesión que lleva más tiempo esperando cuando corre su revisión: normalmente el deshacer).
    console.info(`[M1] 40P01 en: ${abortados.join(", ") || "ninguno"} (deshacer: ${rA.error?.codigo ?? "ok"}, sentencia: ${eB?.codigo ?? "ok"})`);
    expect(abortados).toHaveLength(1);
    if (eB) await cB.query("rollback");
    else await cB.query("commit");
    if (abortados[0] === "deshacer") {
      // Nada a medias: ni evento, ni total, ni filas del deshacer; la sentencia de B quedó entera.
      expect(await deshechos(t.ev)).toBe(0);
      expect(await total(t.tienda)).toEqual(antesT);
      expect((await registro(t.c(1))).decidido).toBe(400);
      expect((await registro(t.c(2))).decidido).toBe(321);
    } else {
      expect(rA.error).toBeNull();
      expect(await deshechos(t.ev)).toBe(1);
      expect((await total(t.tienda)).decidido).toBe(900);
      expect((await registro(otraTienda.c(2))).decidido).toBe(320);
    }
  });

  it("M1 sin ciclo: una sentencia de varias filas de la tienda que llega antes hace esperar al deshacer, que después responde DE006", async () => {
    const t = await tiendaConEvento();
    const p = await planTienda(t);
    const cB = await nuevaConexion();
    const cA = await nuevaConexion();
    const monitor = await nuevaConexion();
    await cB.query("begin");
    await cB.query("set local role service_role");
    await cB.query(
      "update public.proyeccion_fila_anios a set decidido = a.decidido + 1, meses = null from public.proyeccion_filas f where f.id = a.fila_id and f.proyeccion_id = $1 and f.tienda_id = $2 and a.origen = 'escalada'",
      [viva, t.tienda]
    );
    const pidA = await pidDe(cA);
    const desA = rpcEnTransaccion(cA, "deshacer_evento_proyeccion", [p], J);
    await esperarBloqueo(monitor, pidA);
    await cB.query("commit");
    const rA = await desA;
    expect(rA.error?.codigo).toBe("DE006");
    expect(await deshechos(t.ev)).toBe(0);
  });

  it("frente a pasar_viva: si gana el deshacer, el pase responde PV005; si gana el pase, el deshacer responde DE002", async () => {
    const kPrima = await escalar<string>(admin, "select to_char(public.flujo_k_prima(), 'YYYY-MM-DD')");
    await admin.query(
      "insert into public.proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, resumen, calculado_at, copiada_de_id) values ($1, $2, $3, $4::date, '{}'::jsonb, '{}'::jsonb, now(), $5)",
      [nueva, anioNuevo, `IT Nueva ${NS}`, kPrima, viva]
    );
    const herencia = async () => {
      const r = await rpcEnTransaccion(admin, "registrar_herencia_anio", [{ saliente_id: viva, nueva_id: nueva, revision_saliente: await revision(viva), perfil_id: planner, usuario_nombre: "IT Planner", rol: "planner" }], J);
      if (r.error) throw new Error(`registrar_herencia_anio falló: ${JSON.stringify(r.error)}`);
      return r.data?.herencia_evento_id as string;
    };
    const pase = (her: string) => ({ saliente_id: viva, nueva_id: nueva, herencia_evento_id: her, perfil_id: planner, usuario_nombre: "IT Planner", rol: "planner" });

    // Gana el deshacer: tiene la fila; el pase espera en ella y, al seguir, ve la revisión cambiada.
    const clave = await filaBase();
    const ev = await evento("decision");
    await decidir(clave, 590, ev);
    const her1 = await herencia();
    const cA = await nuevaConexion();
    const cB = await nuevaConexion();
    const monitor = await nuevaConexion();
    const rA = await rpcEnTransaccion(cA, "deshacer_evento_proyeccion", [await planBase(clave, ev)], J, false);
    expect(rA.error).toBeNull();
    const pidB = await pidDe(cB);
    const paseB = rpcEnTransaccion(cB, "pasar_viva", [pase(her1)], J);
    await esperarBloqueo(monitor, pidB);
    await cA.query("commit");
    const rB = await paseB;
    expect(rB.error?.codigo).toBe("PV005");

    // Gana el pase: tiene la fila; el deshacer espera en ella y, al seguir, la viva ya es la foto cierre_anio.
    const clave2 = await filaBase();
    const ev2 = await evento("decision");
    await decidir(clave2, 600, ev2);
    const p2 = await planBase(clave2, ev2);
    const her2 = await herencia();
    const cC = await nuevaConexion();
    const cD = await nuevaConexion();
    const rC = await rpcEnTransaccion(cC, "pasar_viva", [pase(her2)], J, false);
    expect(rC.error).toBeNull();
    const pidD = await pidDe(cD);
    const desD = rpcEnTransaccion(cD, "deshacer_evento_proyeccion", [p2], J);
    await esperarBloqueo(monitor, pidD);
    await cC.query("commit");
    const rD = await desD;
    expect(rD.error?.codigo).toBe("DE002");
    expect(await deshechos(ev2)).toBe(0);
    const [s] = await filas<{ es_viva: boolean; foto_motivo: string | null }>(admin, "select es_viva, foto_motivo from public.proyecciones where id = $1", [viva]);
    expect(s).toEqual({ es_viva: false, foto_motivo: "cierre_anio" });
  });
});
