import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  HAY_BASE,
  abrir,
  actor,
  asignarEntrega,
  comprasDelPlan,
  contar,
  escalar,
  esperarBloqueo,
  movimientoAsignar,
  pendiente,
  pidDe,
  plan,
  revisionEmbarque,
  rpcEnTransaccion,
  sembrarBase,
  sembrarCompra,
  sembrarEmbarque,
  type Base,
  type CompraSembrada,
  type Json,
} from "./ayudas";

/**
 * 08m E2 (0063, marcador `08M1`; número provisional) · `embarque_partir` con DOS conexiones contra Postgres (lo que el humo
 * `scripts/humo-0063.sql`, de una sola transacción, no puede probar; ficha §6.1 y R-22). Patrón de `concurrencia.int.test.ts`: A toma
 * sus candados y deja la transacción ABIERTA; B arranca y se comprueba en `pg_stat_activity` que espera un candado; se confirma A y se
 * mira qué recibe B y que nada quedó a medias.
 *
 *   1. Dos Partir (a) de embarques distintos con Ingreso CD en el MISMO mes: el candado consultivo del correlativo de paquetes los pone en
 *      fila y reciben correlativos seguidos (aamm01 y aamm02).
 *   2. Dos Partir (a) de meses DISTINTOS también se ponen en fila (el candado es global por tipo, no por mes) y cada uno recibe el 01 de su mes.
 *   3. Partir contra un movimiento simultáneo del mismo origen, en los dos órdenes: el segundo espera el embarque y recibe
 *      `agrupador_cambio`; el Partir que pierde no deja paquete, evento `crear` ni `partir_ingreso`.
 *   4. P15 (I-4 de la revisión): `importar_agrupadores` (un paquete para el origen y un embarque nuevo sin código) en paralelo con un
 *      Partir (b) desde ese origen, en los dos órdenes: ninguna transacción aborta por interbloqueo (40P01); una espera a la otra.
 *
 * Los meses son de 2031 (ninguna otra prueba crea agrupadores ahí), así los códigos aamm## son predecibles. Estas pruebas CONFIRMAN datos
 * (cada una con su `ns`) en el clon que `global-setup.ts` borra al terminar. Datos inventados.
 */

const TIPOS_C = ["jsonb", "jsonb"];

type Escenario = { b: Base; embarque: string; s: CompraSembrada; asignacion: string; mes: string };

describe.skipIf(!HAY_BASE)("08m embarque_partir: concurrencia (Postgres real, dos conexiones)", () => {
  let S: Client; // siembra y consulta (autocommit)
  let A: Client;
  let B: Client;
  let M: Client; // monitor de pg_stat_activity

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

  /** Embarque planificado con Ingreso CD el 15 de `mes` («aaaa-mm») y una compra confirmada de 100 u en ese mes, toda asignada. */
  async function escenario(b: Base, n: number, mes: string): Promise<Escenario> {
    const embarque = await sembrarEmbarque(S, b, `Origen ${n} ns${b.ns}`, `${mes}-15`);
    const s = await sembrarCompra(S, b, { n, referencia: `PART-${b.ns}-${n}`, periodo: `${mes}-01`, unidades: 100 });
    const asignacion = await asignarEntrega(S, s.entrega, embarque, 100);
    return { b, embarque, s, asignacion, mes };
  }

  const c1 = (b: Base): Json => actor(b.comprador1, "IT Comprador 1");
  const c2 = (b: Base): Json => actor(b.comprador2, "IT Comprador 2");

  /** Plan de `embarque_partir` como lo arma `planPartir`: el marcador "nuevo" en el destino y las revisiones leídas ahora. */
  async function planPartir(e: Escenario, modo: "paquete" | "embarque", fecha: string, unidades: number, nombre: string): Promise<Json> {
    const revision = await revisionEmbarque(S, e.embarque);
    const periodo = fecha.slice(0, 7);
    return {
      modo,
      embarque_origen: { id: e.embarque, revision },
      nuevo: modo === "paquete" ? { nombre, fecha_ingreso_estimada: fecha } : { nombre, fecha_llegada_estimada: fecha },
      movimiento: plan(
        modo === "paquete" ? "mover_a_paquete" : "pasar_pendientes",
        [{ id: e.embarque, revision }, ...(modo === "embarque" ? [{ id: "nuevo", revision: 0 }] : [])],
        await comprasDelPlan(S, [e.embarque]),
        [
          {
            asignacion_id: e.asignacion,
            entrega_id: e.s.entrega,
            linea_id: e.s.linea,
            compra_id: e.s.compra,
            unidades,
            destino: { periodo, embarque_id: modo === "paquete" ? e.embarque : "nuevo", paquete_id: modo === "paquete" ? "nuevo" : null },
          },
        ],
        [],
        { accion: "partir_ingreso", causa: "cola_conteo", resumen: `Ingreso partido: ${unidades} u (it)` }
      ),
    } as Json;
  }

  const paquetesDe = (embarque: string) => contar(S, "compra_paquetes", "embarque_id = $1", [embarque]);
  const eventos = (embarque: string, accion: string) => contar(S, "compra_agrupador_eventos", "embarque_id = $1 and accion = $2", [embarque, accion]);
  const codigoPaquete = (id: string) => escalar<string>(S, "select codigo from public.compra_paquetes where id = $1", [id]);
  const creado = (r: { data: { [k: string]: unknown } | null }) => (r.data?.creado ?? {}) as { id?: string; codigo?: string; tipo?: string };

  it("dos Partir (a) de embarques distintos con Ingreso CD en el mismo mes: B espera el candado consultivo del correlativo y recibe el siguiente (aamm01 y aamm02)", async () => {
    const { e1, e2 } = await sembrar(async () => {
      const b = await sembrarBase(S, 630);
      return { e1: await escenario(b, 1, "2031-03"), e2: await escenario(b, 2, "2031-03") };
    });
    const p1 = await planPartir(e1, "paquete", "2031-05-10", 40, "Tanda 2");
    const p2 = await planPartir(e2, "paquete", "2031-05-12", 30, "Tanda 2");
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "embarque_partir", [p1, c1(e1.b)], TIPOS_C, false);
    expect(rA.error, JSON.stringify(rA)).toBeNull();
    expect(rA.data?.ok).toBe(true);
    const pB = rpcEnTransaccion(B, "embarque_partir", [p2, c2(e2.b)], TIPOS_C);
    const estadoB = pendiente(pB);
    await esperarBloqueo(M, pidB);
    expect(estadoB.esPendiente()).toBe(true);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error, JSON.stringify(rB)).toBeNull();
    expect(rB.data?.ok).toBe(true);

    expect(creado(rA).codigo).toBe("310301");
    expect(creado(rB).codigo).toBe("310302");
    expect(await codigoPaquete(creado(rA).id!)).toBe("310301");
    expect(await codigoPaquete(creado(rB).id!)).toBe("310302");
    expect(await eventos(e1.embarque, "partir_ingreso")).toBe(1);
    expect(await eventos(e2.embarque, "partir_ingreso")).toBe(1);
  });

  it("dos Partir (a) de meses distintos también se ponen en fila (el candado es global por tipo, no por mes); cada uno recibe el 01 de su mes", async () => {
    const { e1, e2 } = await sembrar(async () => {
      const b = await sembrarBase(S, 631);
      return { e1: await escenario(b, 1, "2031-04"), e2: await escenario(b, 2, "2031-06") };
    });
    const p1 = await planPartir(e1, "paquete", "2031-05-10", 40, "Tanda abril");
    const p2 = await planPartir(e2, "paquete", "2031-07-10", 30, "Tanda junio");
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "embarque_partir", [p1, c1(e1.b)], TIPOS_C, false);
    expect(rA.data?.ok, JSON.stringify(rA)).toBe(true);
    const pB = rpcEnTransaccion(B, "embarque_partir", [p2, c2(e2.b)], TIPOS_C);
    const estadoB = pendiente(pB);
    await esperarBloqueo(M, pidB);
    expect(estadoB.esPendiente()).toBe(true);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error, JSON.stringify(rB)).toBeNull();
    expect(rB.data?.ok).toBe(true);
    expect(creado(rA).codigo).toBe("310401");
    expect(creado(rB).codigo).toBe("310601");
  });

  it("un movimiento del origen (A, abierto) y un Partir (B) con la vista previa de antes: B espera el embarque y recibe agrupador_cambio; no queda paquete, crear ni partir_ingreso", async () => {
    const { e, s2 } = await sembrar(async () => {
      const b = await sembrarBase(S, 632);
      const e = await escenario(b, 1, "2031-08");
      const s2 = await sembrarCompra(S, b, { n: 2, referencia: "PART-632-2", periodo: "2031-08-01", unidades: 50 });
      return { e, s2 };
    });
    const pPartir = await planPartir(e, "paquete", "2031-09-10", 40, "Tanda 2");
    const pMover = plan("asignar", [{ id: e.embarque, revision: await revisionEmbarque(S, e.embarque) }], await comprasDelPlan(S, [e.embarque], [s2.compra]), [
      movimientoAsignar(s2, e.embarque, 50, "2031-08"),
    ]);
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "aplicar_movimiento_agrupador", [pMover, c1(e.b)], TIPOS_C, false);
    expect(rA.data?.ok, JSON.stringify(rA)).toBe(true);
    const pB = rpcEnTransaccion(B, "embarque_partir", [pPartir, c2(e.b)], TIPOS_C);
    const estadoB = pendiente(pB);
    await esperarBloqueo(M, pidB);
    expect(estadoB.esPendiente()).toBe(true);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error, JSON.stringify(rB)).toBeNull();
    expect(rB.data).toEqual({ ok: false, motivo: "agrupador_cambio" });

    expect(await paquetesDe(e.embarque)).toBe(0);
    expect(await contar(S, "compra_agrupador_eventos", "embarque_id = $1 and accion = 'crear' and paquete_id is not null", [e.embarque])).toBe(0);
    expect(await eventos(e.embarque, "partir_ingreso")).toBe(0);
    expect(await eventos(e.embarque, "asignar")).toBe(1);
  });

  it("un Partir (A, abierto) y un movimiento del origen (B) con la revisión de antes: B espera el embarque y recibe agrupador_cambio; el Partir queda entero", async () => {
    const { e, s2 } = await sembrar(async () => {
      const b = await sembrarBase(S, 633);
      const e = await escenario(b, 1, "2031-10");
      const s2 = await sembrarCompra(S, b, { n: 2, referencia: "PART-633-2", periodo: "2031-10-01", unidades: 50 });
      return { e, s2 };
    });
    const pPartir = await planPartir(e, "embarque", "2031-11-20", 40, "Origen 1 · parte 2");
    const pMover = plan("asignar", [{ id: e.embarque, revision: await revisionEmbarque(S, e.embarque) }], await comprasDelPlan(S, [e.embarque], [s2.compra]), [
      movimientoAsignar(s2, e.embarque, 50, "2031-10"),
    ]);
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "embarque_partir", [pPartir, c1(e.b)], TIPOS_C, false);
    expect(rA.data?.ok, JSON.stringify(rA)).toBe(true);
    const pB = rpcEnTransaccion(B, "aplicar_movimiento_agrupador", [pMover, c2(e.b)], TIPOS_C);
    const estadoB = pendiente(pB);
    await esperarBloqueo(M, pidB);
    expect(estadoB.esPendiente()).toBe(true);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error, JSON.stringify(rB)).toBeNull();
    expect(rB.data).toEqual({ ok: false, motivo: "agrupador_cambio" });

    const nuevo = creado(rA);
    expect(nuevo.tipo).toBe("embarque");
    expect(nuevo.codigo).toBe("311101");
    expect(await eventos(e.embarque, "partir_ingreso")).toBe(1);
    expect(await eventos(nuevo.id!, "partir_ingreso")).toBe(1);
    expect(await eventos(nuevo.id!, "crear")).toBe(1);
    expect(await contar(S, "compra_entrega_asignaciones", "embarque_id = $1 and unidades = 40", [nuevo.id!])).toBe(1);
    expect(await contar(S, "compra_entrega_asignaciones", "embarque_id = $1", [e.embarque])).toBe(1);
  });

  /** Lote de `importar_agrupadores`: un embarque nuevo sin código (Ingreso CD en `cd`) y un paquete para el origen. */
  function lote(ns: number, cd: string, paquete: { embarque_id: string | null; embarque_codigo: string | null }): Json {
    return {
      archivo_nombre: `it-${ns}.csv`,
      viajes: [],
      embarques: [
        {
          fila: 1, codigo: null, nombre: `Embarque importado ns${ns}`, tipo: "importacion", viaje_id: null, viaje_codigo: null, responsable_id: null,
          referencia_logistica: null, puerto_embarque: null, fecha_salida_estimada: null, fecha_llegada_estimada: cd, nota: null,
        },
      ],
      paquetes: [{ fila: 2, codigo: null, nombre: `Paquete importado ns${ns}`, ...paquete, responsable_id: null, nota: null }],
    } as Json;
  }

  it("P15: Partir (b) desde el origen (A, abierto: origen y candado del correlativo de embarques) e importar_agrupadores con un paquete para ese origen (por id) y un embarque nuevo sin código (B): SIN interbloqueo; B espera y los dos terminan bien", async () => {
    const e = await sembrar(async () => escenario(await sembrarBase(S, 634), 1, "2031-01"));
    const pPartir = await planPartir(e, "embarque", "2031-02-10", 60, "Origen 1 · parte 2");
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "embarque_partir", [pPartir, c1(e.b)], TIPOS_C, false);
    expect(rA.data?.ok, JSON.stringify(rA)).toBe(true);
    const pB = rpcEnTransaccion(B, "importar_agrupadores", [lote(634, "2031-02-20", { embarque_id: e.embarque, embarque_codigo: null }), c2(e.b)], TIPOS_C);
    const estadoB = pendiente(pB);
    await esperarBloqueo(M, pidB);
    expect(estadoB.esPendiente()).toBe(true);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error, `B: ${JSON.stringify(rB)}`).toBeNull();
    expect(rB.data?.ok, JSON.stringify(rB)).toBe(true);

    expect(creado(rA).codigo).toBe("310201");
    const creados = (rB.data?.creados ?? []) as { tipo: string; codigo: string }[];
    expect(creados.find((x) => x.tipo === "embarque")?.codigo).toBe("310202");
    expect(await paquetesDe(e.embarque)).toBe(1);
    expect(await eventos(e.embarque, "partir_ingreso")).toBe(1);
  });

  it("P15 al revés: importar_agrupadores (A, detenido en el alta del paquete por una compuerta, con el candado del correlativo de embarques) y Partir (b) desde el origen (B, toma el origen y espera ese candado): SIN interbloqueo; los dos terminan bien", async () => {
    const e = await sembrar(async () => escenario(await sembrarBase(S, 635), 1, "2031-12"));
    const codigoOrigen = await escalar<string>(S, "select codigo from public.compra_embarques where id = $1", [e.embarque]);
    const pPartir = await planPartir(e, "embarque", "2031-12-28", 60, "Origen 1 · parte 2");
    // Compuerta: un candado SHARE sobre compra_paquetes frena solo los inserts de paquetes; A queda parado DESPUÉS de crear su embarque
    // (y de tomar el candado consultivo del correlativo de embarques) y ANTES de crear el paquete.
    const P = await abrir();
    await P.query("begin");
    await P.query("lock table public.compra_paquetes in share mode");
    try {
      const pidA = await pidDe(A);
      const pidB = await pidDe(B);
      const pA = rpcEnTransaccion(A, "importar_agrupadores", [lote(635, "2031-12-20", { embarque_id: null, embarque_codigo: codigoOrigen }), c2(e.b)], TIPOS_C);
      await esperarBloqueo(M, pidA);
      const pB = rpcEnTransaccion(B, "embarque_partir", [pPartir, c1(e.b)], TIPOS_C);
      await esperarBloqueo(M, pidB);
      await P.query("rollback");
      const [rA, rB] = await Promise.all([pA, pB]);
      expect(rA.error, `A: ${JSON.stringify(rA)}`).toBeNull();
      expect(rB.error, `B: ${JSON.stringify(rB)}`).toBeNull();
      expect(rA.data?.ok, JSON.stringify(rA)).toBe(true);
      expect(rB.data?.ok, JSON.stringify(rB)).toBe(true);
      const creados = (rA.data?.creados ?? []) as { tipo: string; codigo: string }[];
      const codigoImportado = creados.find((x) => x.tipo === "embarque")?.codigo;
      expect(new Set([codigoOrigen, codigoImportado, creado(rB).codigo]).size).toBe(3);
      expect(await paquetesDe(e.embarque)).toBe(1);
      expect(await eventos(e.embarque, "partir_ingreso")).toBe(1);
    } finally {
      try {
        await P.query("rollback");
      } catch {
        // ya cerrada
      }
      await P.end().catch(() => undefined);
    }
  });
});
