import type { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  HAY_BASE,
  abrir,
  actor,
  asignarEntrega,
  comprasDelPlan,
  contar,
  escalar,
  esperarBloqueo,
  pendiente,
  pidDe,
  revisionCompra,
  revisionEmbarque,
  rpc,
  rpcEnTransaccion,
  sembrarBase,
  sembrarCompra,
  sembrarEmbarque,
  uid,
  type Base,
  type CompraSembrada,
  type Json,
} from "./ayudas";

/**
 * 08e (0050) · concurrencia REAL de `cerrar_llegadas` con dos conexiones contra Postgres (lo que el humo, en una sola transacción, no
 * puede probar). Mismo patrón que `concurrencia.int.test.ts`: A toma los candados y deja su transacción ABIERTA; B arranca, se comprueba
 * en `pg_stat_activity` que B espera un candado, se confirma A y se mira qué recibe B y que no quedó nada duplicado ni a medias.
 *
 *   1. Dos `cerrar_llegadas` del MISMO embarque: gana uno; el otro espera el candado del embarque y recibe `agrupador_cambio` (su vista
 *      previa era vieja: en la API es el 409 que obliga a recargar). Un solo cierre, una sola recepción, un solo evento.
 *   2. `cerrar_llegadas` contra `deshacer_cierre_llegada` sobre la misma compra (embarques distintos), en los dos órdenes.
 *   3. `cerrar_llegadas` contra `reprogramar_compra_suelta` (compra sin embarque) y contra reprogramar el embarque
 *      (`aplicar_movimiento_agrupador` con `cambiar_fecha`), en los dos órdenes.
 *
 * `cerrar_llegadas` compara con `flujo_k_prima()` (mira HOY): el archivo publica la carga de k' = el mes anterior al de hoy en Lima si no
 * existe y la deja `retirada` al terminar (sin borrar), para no cambiar el k' de los demás archivos que comparten la base clonada. Estas
 * pruebas CONFIRMAN datos (cada una con su `ns`), en el clon que `global-setup.ts` borra al terminar. Datos inventados.
 */

const TIPOS_C = ["jsonb", "jsonb"];

/** «aaaa-mm» desplazado `o` meses. */
function mes(base: string, o: number): string {
  const [a, m] = base.split("-").map(Number);
  const t = a * 12 + (m - 1) + o;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

type Rec = { compra: string; linea_id: string; entrega_id: string; asignacion_id?: string | null; unidades: number };

describe.skipIf(!HAY_BASE)("08e cierre de llegadas: concurrencia (Postgres real, dos conexiones)", () => {
  let kp = ""; // k' vigente, «aaaa-mm»
  let cargaPropia: string | null = null;
  let S: Client; // siembra y consulta (autocommit)
  let A: Client;
  let B: Client;
  let M: Client; // monitor de pg_stat_activity

  beforeAll(async () => {
    const c = await abrir();
    try {
      const kEsperado = await escalar<string>(c, "select to_char(date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month', 'YYYY-MM-DD')");
      if ((await contar(c, "cargas_venta_stock", "periodo = $1::date and estado = 'publicada'", [kEsperado])) === 0) {
        const r = await c.query<{ id: string }>("insert into public.cargas_venta_stock (periodo, estado, publicada_at) values ($1::date, 'publicada', now()) returning id", [kEsperado]);
        cargaPropia = r.rows[0].id;
      }
      kp = await escalar<string>(c, "select to_char(public.flujo_k_prima(), 'YYYY-MM')");
    } finally {
      await c.end();
    }
  });
  afterAll(async () => {
    if (!cargaPropia) return;
    const c = await abrir();
    try {
      await c.query("update public.cargas_venta_stock set estado = 'retirada' where id = $1", [cargaPropia]);
    } finally {
      await c.end();
    }
  });

  beforeEach(async () => {
    S = await abrir();
    A = await abrir();
    B = await abrir();
    M = await abrir();
  });
  afterEach(async () => {
    for (const x of [A, B]) {
      try {
        await x.query("rollback");
      } catch {
        // sin transaccion abierta
      }
    }
    for (const x of [S, A, B, M]) await x.end();
  });

  async function sembrar<T>(fn: () => Promise<T>): Promise<T> {
    await S.query("begin");
    try {
      const r = await fn();
      await S.query("commit");
      return r;
    } catch (e) {
      await S.query("rollback");
      throw e;
    }
  }

  const planner = (b: Base): Json => actor(b.planner, "IT Planner");
  const admin = (b: Base): Json => actor(b.admin, "IT Admin");

  /** Plan de `cerrar_llegadas` de UN embarque como lo arma `planCerrar`: trae TODAS las compras activas del embarque con su revisión. */
  async function planEmbarque(embarque: string, recs: Rec[], despues: string | null): Promise<Json> {
    const compras = await comprasDelPlan(S, [embarque]);
    return {
      k_prima: kp,
      grupos: [
        {
          tipo: "embarque",
          embarque_id: embarque,
          revision_embarque: await revisionEmbarque(S, embarque),
          unidades: recs.reduce((s, r) => s + r.unidades, 0),
          ...(despues ? { estado_embarque_despues: despues } : {}),
        },
      ],
      compras: compras.map((c) => ({
        id: c.id,
        revision: c.revision,
        recepciones: recs
          .filter((r) => r.compra === c.id)
          .map((r) => ({ linea_id: r.linea_id, entrega_id: r.entrega_id, asignacion_id: r.asignacion_id ?? null, unidades: r.unidades, grupo: 0 })),
      })),
    } as Json;
  }

  /** Plan de `cerrar_llegadas` de una compra sin embarque (todas sus partes sueltas vencidas). */
  async function planCompra(s: CompraSembrada, unidades: number): Promise<Json> {
    return {
      k_prima: kp,
      grupos: [{ tipo: "compra", compra_id: s.compra, unidades }],
      compras: [{ id: s.compra, revision: await revisionCompra(S, s.compra), recepciones: [{ linea_id: s.linea, entrega_id: s.entrega, unidades, grupo: 0 }] }],
    } as Json;
  }

  /** Embarque con Ingreso CD el 15 de k' y una compra confirmada de `u` u en k', toda asignada. */
  async function embarqueVencido(ns: number, n = 1, b?: Base): Promise<{ b: Base; embarque: string; s: CompraSembrada; asignacion: string }> {
    const base = b ?? (await sembrarBase(S, ns));
    const embarque = await sembrarEmbarque(S, base, `Embarque vencido ${n} ns${ns}`, `${kp}-15`);
    const s = await sembrarCompra(S, base, { n, referencia: `CIE-${n}`, periodo: `${kp}-01`, unidades: 100 });
    const asignacion = await asignarEntrega(S, s.entrega, embarque, 100);
    return { b: base, embarque, s, asignacion };
  }

  const cierresDe = (embarque: string) => contar(S, "compra_cierres_llegada", "embarque_id = $1", [embarque]);
  const recepcionesDe = (linea: string) => contar(S, "compra_linea_recepciones", "linea_id = $1", [linea]);
  const periodosDe = async (linea: string) =>
    escalar<string>(S, "select coalesce(string_agg(to_char(periodo, 'YYYY-MM') || ':' || unidades, ',' order by periodo), '') from public.compra_linea_entregas where linea_id = $1", [linea]);
  const estadoEmbarque = (embarque: string) => escalar<string>(S, "select estado from public.compra_embarques where id = $1", [embarque]);
  const estadoCompra = (compra: string) => escalar<string>(S, "select estado from public.compras where id = $1", [compra]);

  it("k' vigente: la base tiene un mes publicado anterior al de hoy (si no, nada de lo siguiente se puede cerrar)", () => {
    expect(kp).toMatch(/^\d{4}-\d{2}$/);
  });

  it("dos cerrar_llegadas del MISMO embarque: B espera el candado del embarque y recibe agrupador_cambio; un solo cierre, una sola recepcion, un solo evento", async () => {
    const { b, embarque, s, asignacion } = await sembrar(() => embarqueVencido(140));
    const recs: Rec[] = [{ compra: s.compra, linea_id: s.linea, entrega_id: s.entrega, asignacion_id: asignacion, unidades: 100 }];
    const p1 = await planEmbarque(embarque, recs, "recibido");
    const p2 = await planEmbarque(embarque, recs, "recibido");
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "cerrar_llegadas", [p1, planner(b)], TIPOS_C, false);
    expect(rA.error).toBeNull();
    expect(rA.data?.ok).toBe(true);
    const pB = rpcEnTransaccion(B, "cerrar_llegadas", [p2, admin(b)], TIPOS_C);
    const estadoB = pendiente(pB);
    await esperarBloqueo(M, pidB);
    expect(estadoB.esPendiente()).toBe(true);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error).toBeNull();
    expect(rB.data).toEqual({ ok: false, motivo: "agrupador_cambio" });

    expect(await cierresDe(embarque)).toBe(1);
    expect(await recepcionesDe(s.linea)).toBe(1);
    expect(await escalar<string>(S, "select sum(unidades)::text from public.compra_linea_recepciones where linea_id = $1", [s.linea])).toBe("100");
    expect(await contar(S, "compra_eventos", "compra_id = $1 and accion = 'cerrar_llegada'", [s.compra])).toBe(1);
    expect(await contar(S, "compra_agrupador_eventos", "embarque_id = $1 and accion = 'cerrar_llegada'", [embarque])).toBe(1);
    expect(await estadoEmbarque(embarque)).toBe("recibido");
    expect(await estadoCompra(s.compra)).toBe("recibida");
  });

  it("dos cerrar_llegadas del mismo embarque lanzados A LA VEZ, 5 rondas: exactamente uno gana, el otro recibe agrupador_cambio o compra_cambio, nunca un error de Postgres ni un cierre doble", async () => {
    const escenarios = await sembrar(async () => {
      const b = await sembrarBase(S, 141);
      const lista = [];
      for (let n = 1; n <= 5; n++) lista.push(await embarqueVencido(141, n, b));
      return lista;
    });
    for (const [ronda, { b, embarque, s, asignacion }] of escenarios.entries()) {
      const recs: Rec[] = [{ compra: s.compra, linea_id: s.linea, entrega_id: s.entrega, asignacion_id: asignacion, unidades: 100 }];
      const [p1, p2] = [await planEmbarque(embarque, recs, "recibido"), await planEmbarque(embarque, recs, "recibido")];
      const [r1, r2] = await Promise.all([
        rpcEnTransaccion(A, "cerrar_llegadas", [p1, planner(b)], TIPOS_C),
        rpcEnTransaccion(B, "cerrar_llegadas", [p2, admin(b)], TIPOS_C),
      ]);
      for (const r of [r1, r2]) expect(r.error, `ronda ${ronda}: ${JSON.stringify(r)}`).toBeNull();
      expect([r1, r2].filter((r) => r.data?.ok === true).length, `ronda ${ronda}`).toBe(1);
      expect(["agrupador_cambio", "compra_cambio"]).toContain([r1, r2].find((r) => r.data?.ok !== true)?.data?.motivo);
      expect(await cierresDe(embarque)).toBe(1);
      expect(await recepcionesDe(s.linea)).toBe(1);
    }
  });

  /**
   * Una compra con dos líneas: la 1 (100 u en k') en el embarque E1, ya cerrado (cierre K1, confirmado al sembrar), y la 2 (100 u en k'-1)
   * en el embarque E2, vencida y sin cerrar. Deshacer K1 y cerrar E2 se cruzan en el candado de la compra.
   */
  async function escenarioDeshacer(ns: number) {
    return sembrar(async () => {
      const b = await sembrarBase(S, ns);
      const e1 = await sembrarEmbarque(S, b, `E1 ns${ns}`, `${kp}-15`);
      const e2 = await sembrarEmbarque(S, b, `E2 ns${ns}`, `${mes(kp, -1)}-15`);
      const s1 = await sembrarCompra(S, b, { n: 1, referencia: "DES-1", periodo: `${kp}-01`, unidades: 100 });
      const a1 = await asignarEntrega(S, s1.entrega, e1, 100);
      const linea2 = uid(ns, 31000);
      await S.query(
        "insert into public.compra_lineas (id, compra_id, tipo, genero_mundo_linea_id, unidades, llegada_periodo, costo_unitario) values ($1, $2, 'especifica', $3, 100, $4::date, 10)",
        [linea2, s1.compra, b.gml, `${mes(kp, -1)}-01`]
      );
      const en2 = await S.query<{ id: string }>("insert into public.compra_linea_entregas (linea_id, periodo, unidades, origen) values ($1, $2::date, 100, 'manual') returning id", [
        linea2,
        `${mes(kp, -1)}-01`,
      ]);
      const s2: CompraSembrada = { compra: s1.compra, linea: linea2, entrega: en2.rows[0].id };
      const a2 = await asignarEntrega(S, s2.entrega, e2, 100);
      const k1 = await rpc(S, "cerrar_llegadas", [await planEmbarque(e1, [{ compra: s1.compra, linea_id: s1.linea, entrega_id: s1.entrega, asignacion_id: a1, unidades: 100 }], "recibido"), planner(b)], TIPOS_C);
      if (!k1.data?.ok) throw new Error(`cerrar E1 fallo: ${JSON.stringify(k1)}`);
      const cierre = (k1.data.cierres as { id: string }[])[0].id;
      return { b, e1, e2, s1, s2, a2, cierre };
    });
  }

  it("deshacer_cierre_llegada (A) contra cerrar_llegadas de otro embarque de la MISMA compra (B): B espera la compra y recibe compra_cambio; K1 queda deshecho y E2 sin cerrar", async () => {
    const { b, e1, e2, s1, s2, a2, cierre } = await escenarioDeshacer(142);
    expect(await estadoEmbarque(e1)).toBe("recibido");
    const planE2 = await planEmbarque(e2, [{ compra: s2.compra, linea_id: s2.linea, entrega_id: s2.entrega, asignacion_id: a2, unidades: 100 }], "recibido");
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "deshacer_cierre_llegada", [cierre, "No habia llegado", planner(b)], ["uuid", "text", "jsonb"], false);
    expect(rA.data?.ok).toBe(true);
    const pB = rpcEnTransaccion(B, "cerrar_llegadas", [planE2, admin(b)], TIPOS_C);
    await esperarBloqueo(M, pidB);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error).toBeNull();
    expect(rB.data).toEqual({ ok: false, motivo: "compra_cambio" });

    expect(await escalar<boolean>(S, "select revertido_at is not null from public.compra_cierres_llegada where id = $1", [cierre])).toBe(true);
    expect(await recepcionesDe(s1.linea)).toBe(0);
    expect(await recepcionesDe(s2.linea)).toBe(0);
    expect(await cierresDe(e2)).toBe(0);
    expect(await estadoEmbarque(e1)).toBe("planificado");
    expect(await estadoEmbarque(e2)).toBe("planificado");
    expect(await estadoCompra(s1.compra)).toBe("confirmada");
  });

  it("cerrar_llegadas (A) contra deshacer_cierre_llegada de un cierre anterior de la MISMA compra (B): B espera la compra y despues deshace bien; quedan K1 deshecho y el cierre nuevo vigente, sin recepciones huerfanas", async () => {
    const { b, e1, e2, s1, s2, a2, cierre } = await escenarioDeshacer(143);
    const planE2 = await planEmbarque(e2, [{ compra: s2.compra, linea_id: s2.linea, entrega_id: s2.entrega, asignacion_id: a2, unidades: 100 }], "recibido");
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "cerrar_llegadas", [planE2, admin(b)], TIPOS_C, false);
    expect(rA.data?.ok).toBe(true);
    const pB = rpcEnTransaccion(B, "deshacer_cierre_llegada", [cierre, "No habia llegado", planner(b)], ["uuid", "text", "jsonb"]);
    await esperarBloqueo(M, pidB);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error).toBeNull();
    expect(rB.data?.ok).toBe(true);

    expect(await escalar<boolean>(S, "select revertido_at is not null from public.compra_cierres_llegada where id = $1", [cierre])).toBe(true);
    expect(await contar(S, "compra_cierres_llegada", "embarque_id = $1 and revertido_at is null", [e2])).toBe(1);
    expect(await recepcionesDe(s1.linea)).toBe(0);
    expect(await contar(S, "compra_linea_recepciones", "linea_id = $1 and cierre_id is not null and unidades = 100", [s2.linea])).toBe(1);
    expect(await estadoEmbarque(e1)).toBe("planificado");
    expect(await estadoEmbarque(e2)).toBe("recibido");
    // La linea 1 vuelve a tener pendiente: la compra no puede quedar recibida.
    expect(await estadoCompra(s1.compra)).toBe("confirmada");
    expect(
      await contar(S, "compra_linea_recepciones r", "r.cierre_id is not null and not exists (select 1 from public.compra_cierres_llegada k where k.id = r.cierre_id and k.revertido_at is null) and r.linea_id in ($1, $2)", [s1.linea, s2.linea])
    ).toBe(0);
  });

  /** Plan de `reprogramar_compra_suelta` de la compra entera a k'+2 (lo arma `planReprogramarSuelta`). */
  async function planReprogramar(s: CompraSembrada): Promise<Json> {
    return {
      compra_id: s.compra,
      revision: await revisionCompra(S, s.compra),
      periodo: mes(kp, 2),
      k_prima: kp,
      motivo: "El proveedor no despacho",
      causa: "produccion",
      movimientos: [{ linea_id: s.linea, entrega_id: s.entrega, unidades: 100 }],
      repartos: [],
      entregas: [{ linea_id: s.linea, periodo: mes(kp, 2), unidades: 100 }],
    } as Json;
  }

  it("cerrar_llegadas (A) contra reprogramar_compra_suelta (B) de la MISMA compra sin embarque: B espera la compra y recibe compra_cambio; la entrega no se mueve", async () => {
    const { b, s } = await sembrar(async () => {
      const base = await sembrarBase(S, 144);
      return { b: base, s: await sembrarCompra(S, base, { n: 1, referencia: "SUE-1", periodo: `${kp}-01`, unidades: 100 }) };
    });
    const pCerrar = await planCompra(s, 100);
    const pRepro = await planReprogramar(s);
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "cerrar_llegadas", [pCerrar, planner(b)], TIPOS_C, false);
    expect(rA.data?.ok).toBe(true);
    const pB = rpcEnTransaccion(B, "reprogramar_compra_suelta", [pRepro, actor(b.comprador1, "IT Comprador 1")], TIPOS_C);
    await esperarBloqueo(M, pidB);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error).toBeNull();
    expect(rB.data).toEqual({ ok: false, motivo: "compra_cambio" });

    expect(await periodosDe(s.linea)).toBe(`${kp}:100`);
    expect(await contar(S, "compra_cierres_llegada", "compra_id = $1", [s.compra])).toBe(1);
    expect(await recepcionesDe(s.linea)).toBe(1);
    expect(await contar(S, "compra_eventos", "compra_id = $1 and accion = 'reprogramar_suelta'", [s.compra])).toBe(0);
    expect(await estadoCompra(s.compra)).toBe("recibida");
  });

  it("reprogramar_compra_suelta (A) contra cerrar_llegadas (B) de la MISMA compra: B espera la compra y recibe compra_cambio; no queda cierre ni recepcion y la entrega quedo en k'+2", async () => {
    const { b, s } = await sembrar(async () => {
      const base = await sembrarBase(S, 145);
      return { b: base, s: await sembrarCompra(S, base, { n: 1, referencia: "SUE-2", periodo: `${kp}-01`, unidades: 100 }) };
    });
    const pCerrar = await planCompra(s, 100);
    const pRepro = await planReprogramar(s);
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "reprogramar_compra_suelta", [pRepro, actor(b.comprador1, "IT Comprador 1")], TIPOS_C, false);
    expect(rA.error).toBeNull();
    expect(rA.data?.ok).toBe(true);
    const pB = rpcEnTransaccion(B, "cerrar_llegadas", [pCerrar, planner(b)], TIPOS_C);
    await esperarBloqueo(M, pidB);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error).toBeNull();
    expect(rB.data).toEqual({ ok: false, motivo: "compra_cambio" });

    expect(await periodosDe(s.linea)).toBe(`${mes(kp, 2)}:100`);
    expect(await contar(S, "compra_cierres_llegada", "compra_id = $1", [s.compra])).toBe(0);
    expect(await recepcionesDe(s.linea)).toBe(0);
    expect(await estadoCompra(s.compra)).toBe("confirmada");
  });

  /** Plan de `aplicar_movimiento_agrupador` `cambiar_fecha`: el embarque entra al stock el 5 de k'+1 y su asignación pasa a k'+1. */
  async function planReprogramarEmbarque(embarque: string, s: CompraSembrada, asignacion: string): Promise<Json> {
    return {
      operacion: "cambiar_fecha",
      accion: "cambiar_fecha",
      motivo: "No llego: se reprograma",
      causa: "naviera",
      embarques: [{ id: embarque, revision: await revisionEmbarque(S, embarque), fecha_ingreso_estimada: `${mes(kp, 1)}-05` }],
      compras: (await comprasDelPlan(S, [embarque])).map((c) => ({ id: c.id, revision: c.revision })),
      movimientos: [
        { asignacion_id: asignacion, entrega_id: s.entrega, linea_id: s.linea, compra_id: s.compra, unidades: 100, destino: { periodo: mes(kp, 1), embarque_id: embarque, paquete_id: null } },
      ],
      entregas: [{ linea_id: s.linea, periodo: mes(kp, 1), unidades: 100 }],
      repartos: [],
    } as Json;
  }

  it("cerrar_llegadas (A) contra reprogramar el MISMO embarque (B, cambiar_fecha): B espera el embarque y recibe agrupador_cambio; la asignacion no se mueve y el embarque queda recibido", async () => {
    const { b, embarque, s, asignacion } = await sembrar(() => embarqueVencido(146));
    const pCerrar = await planEmbarque(embarque, [{ compra: s.compra, linea_id: s.linea, entrega_id: s.entrega, asignacion_id: asignacion, unidades: 100 }], "recibido");
    const pFechas = await planReprogramarEmbarque(embarque, s, asignacion);
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "cerrar_llegadas", [pCerrar, planner(b)], TIPOS_C, false);
    expect(rA.data?.ok).toBe(true);
    const pB = rpcEnTransaccion(B, "aplicar_movimiento_agrupador", [pFechas, actor(b.comprador1, "IT Comprador 1")], TIPOS_C);
    await esperarBloqueo(M, pidB);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error).toBeNull();
    expect(rB.data).toEqual({ ok: false, motivo: "agrupador_cambio" });

    expect(await periodosDe(s.linea)).toBe(`${kp}:100`);
    expect(await cierresDe(embarque)).toBe(1);
    expect(await estadoEmbarque(embarque)).toBe("recibido");
    expect(await escalar<string | null>(S, "select fecha_ingreso_estimada::text from public.compra_embarques where id = $1", [embarque])).toBeNull();
  });

  it("reprogramar el embarque (A, cambiar_fecha) contra cerrar_llegadas del MISMO embarque (B): B espera el embarque y recibe agrupador_cambio; sin cierre ni recepcion y lo pendiente quedo en k'+1", async () => {
    const { b, embarque, s, asignacion } = await sembrar(() => embarqueVencido(147));
    const pCerrar = await planEmbarque(embarque, [{ compra: s.compra, linea_id: s.linea, entrega_id: s.entrega, asignacion_id: asignacion, unidades: 100 }], "recibido");
    const pFechas = await planReprogramarEmbarque(embarque, s, asignacion);
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "aplicar_movimiento_agrupador", [pFechas, actor(b.comprador1, "IT Comprador 1")], TIPOS_C, false);
    expect(rA.error).toBeNull();
    expect(rA.data?.ok).toBe(true);
    const pB = rpcEnTransaccion(B, "cerrar_llegadas", [pCerrar, planner(b)], TIPOS_C);
    await esperarBloqueo(M, pidB);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error).toBeNull();
    expect(rB.data).toEqual({ ok: false, motivo: "agrupador_cambio" });

    expect(await periodosDe(s.linea)).toBe(`${mes(kp, 1)}:100`);
    expect(await cierresDe(embarque)).toBe(0);
    expect(await recepcionesDe(s.linea)).toBe(0);
    expect(await estadoEmbarque(embarque)).not.toBe("recibido");
  });
});
