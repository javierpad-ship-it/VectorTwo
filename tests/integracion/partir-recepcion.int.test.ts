import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HAY_BASE,
  abrir,
  abrirConTransaccion,
  actor,
  asignarEntrega,
  cerrarConRollback,
  comprasDelPlan,
  contar,
  escalar,
  esperarBloqueo,
  filas,
  pendiente,
  pidDe,
  plan,
  revisionCompra,
  revisionEmbarque,
  rpc,
  rpcEnTransaccion,
  sembrarBase,
  sembrarCompra,
  sembrarEmbarque,
  type Base,
  type CompraSembrada,
  type Json,
} from "./ayudas";
import { conexion } from "./cliente-pg";

/**
 * 08m · seguridad: registrar una recepción y partir el MISMO origen (Postgres real con la 0062). Lo que se quiere ver: que nunca se parte
 * más de lo pendiente ni queda stock negativo (recibido > entrega o > línea, asignado > entrega), y que el que pierde la carrera recibe un
 * rechazo (409) sin dejar nada a medias.
 *
 * Por qué se frena: `registrar_recepciones` toma la compra `for update`, compara su `revision` y la sube; `embarque_partir` (vía
 * `aplicar_movimiento_agrupador`) también bloquea las compras del plan y compara su `revision`. Así:
 *
 *   1. Recepción confirmada ENTRE la lectura del plan y la escritura: la función de Partir ve otra `revision` y devuelve `compra_cambio`.
 *   2. Recepción abierta (A) y Partir (B) a la vez: B espera la compra y, al confirmar A, recibe `compra_cambio`.
 *   3. Partir abierto (A) y recepción (B) con la revisión leída antes: B espera la compra y recibe `compra_cambio`; no inserta nada.
 *   4. Por el SERVICIO (lo que hace la API): vista previa, recepción y después aplicar con la huella. El servicio vuelve a leer al aplicar:
 *      si lo pedido ya pasa de lo pendiente, `409 excede_pendiente` sin escribir; si todavía cabe, la huella es la misma y aplica sin
 *      partir lo recibido.
 *
 * 1 a 3 CONFIRMAN datos (meses de 2032, que ninguna otra prueba usa, así no cambian los correlativos aamm## de `partir.int.test.ts`) en el
 * clon que `global-setup.ts` borra al terminar; 4 corre en la transacción de la prueba, que se revierte. Datos inventados.
 */

vi.mock("@/lib/supabase/admin", async () => {
  const m = await import("./cliente-pg");
  return { supabaseAdmin: () => m.clienteSupabasePg() };
});
vi.mock("@/lib/compras/servicio", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/compras/servicio")>();
  const base = await import("@/lib/proyeccion/servicio-base");
  return {
    ...real,
    kPrimaDe: async () => base.listo("2030-12"),
    nombresDeCatalogo: async () => base.listo({ marcas: new Map(), agrupaciones: new Map(), equivalencias: new Map(), nodos: new Map() } as unknown as Awaited<ReturnType<typeof real.nombresDeCatalogo>>["data"]),
  };
});
vi.mock("@/lib/compras/agrupadores/consultas", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/compras/agrupadores/consultas")>();
  return { ...real, leerResumenHitos: async () => ({ data: [], error: null }) };
});

const { partirEmbarque } = await import("@/lib/compras/agrupadores/servicio");
const { partirSchema } = await import("@/lib/compras/agrupadores/esquemas");
const { clienteSupabasePg } = await import("./cliente-pg");

const TIPOS_C = ["jsonb", "jsonb"];
const TIPOS_RECEPCION = ["uuid", "integer", "jsonb", "jsonb", "text"];

type Escenario = { b: Base; embarque: string; s: CompraSembrada; asignacion: string; mes: string };

/** Una recepción dirigida de `unidades` a la asignación del escenario, en el mes de la entrega (posterior a `k'`). */
const recepcion = (e: Escenario, unidades: number): Json => [
  { linea_id: e.s.linea, entrega_id: e.s.entrega, asignacion_id: e.asignacion, recibida_periodo: `${e.mes}-01`, unidades, fecha_recepcion: "2026-12-10", nota: "prueba de integracion" },
];

/**
 * Nada negativo en la línea del escenario: por entrega, lo recibido y lo asignado no pasan de sus unidades; por asignación, lo recibido no
 * pasa de lo asignado; y lo recibido de la línea no pasa de la línea. Devuelve las filas que lo violan (vacío = bien).
 */
async function negativos(c: Client, linea: string): Promise<Record<string, unknown>[]> {
  return filas(
    c,
    `select 'entrega' as que, e.id::text as id
       from public.compra_linea_entregas e
      where e.linea_id = $1
        and (coalesce((select sum(r.unidades) from public.compra_linea_recepciones r where r.entrega_id = e.id), 0) > e.unidades
             or coalesce((select sum(a.unidades) from public.compra_entrega_asignaciones a where a.entrega_id = e.id), 0) > e.unidades)
     union all
     select 'asignacion', a.id::text
       from public.compra_entrega_asignaciones a
       join public.compra_linea_entregas e on e.id = a.entrega_id
      where e.linea_id = $1
        and coalesce((select sum(r.unidades) from public.compra_linea_recepciones r where r.asignacion_id = a.id), 0) > a.unidades
     union all
     select 'linea', l.id::text
       from public.compra_lineas l
      where l.id = $1
        and (l.unidades_recibidas > l.unidades
             or coalesce((select sum(r.unidades) from public.compra_linea_recepciones r where r.linea_id = l.id), 0) > l.unidades)`,
    [linea]
  );
}

const recibidas = async (c: Client, linea: string) => Number(await escalar(c, "select coalesce(sum(unidades), 0) from public.compra_linea_recepciones where linea_id = $1", [linea]));
const entregas = (c: Client, linea: string) =>
  filas<{ periodo: string; unidades: number }>(c, "select to_char(periodo, 'YYYY-MM') as periodo, unidades from public.compra_linea_entregas where linea_id = $1 order by periodo", [linea]);

describe.skipIf(!HAY_BASE)("08m: recepción y Partir del mismo origen (Postgres real, dos conexiones)", () => {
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

  /** Embarque planificado con Ingreso CD el 15 de `mes` y una compra confirmada de 100 u en ese mes, toda asignada (confirmado). */
  async function escenario(ns: number, mes: string): Promise<Escenario> {
    await S.query("begin");
    try {
      const b = await sembrarBase(S, ns);
      const embarque = await sembrarEmbarque(S, b, `Origen recepcion ns${ns}`, `${mes}-15`);
      const s = await sembrarCompra(S, b, { n: 1, referencia: `PART-REC-${ns}`, periodo: `${mes}-01`, unidades: 100 });
      const asignacion = await asignarEntrega(S, s.entrega, embarque, 100);
      await S.query("commit");
      return { b, embarque, s, asignacion, mes };
    } catch (e) {
      await S.query("rollback");
      throw e;
    }
  }

  /** Plan de `embarque_partir` como lo arma `planPartir`, con las revisiones leídas AHORA (la «lectura del plan»). */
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

  const comprador = (e: Escenario): Json => actor(e.b.comprador1, "IT Comprador 1");
  const planner = (e: Escenario): Json => actor(e.b.planner, "IT Planner");
  const nadaPartido = async (e: Escenario, nombreNuevo: string) => {
    expect(await contar(S, "compra_paquetes", "embarque_id = $1", [e.embarque])).toBe(0);
    expect(await contar(S, "compra_embarques", "nombre = $1", [nombreNuevo])).toBe(0);
    expect(await contar(S, "compra_agrupador_eventos", "embarque_id = $1 and accion = 'partir_ingreso'", [e.embarque])).toBe(0);
    expect(await filas(S, "select unidades from public.compra_entrega_asignaciones where id = $1", [e.asignacion])).toEqual([{ unidades: 100 }]);
  };

  it("recepción confirmada entre la lectura del plan y la escritura: Partir recibe `compra_cambio` y no parte nada; nada queda negativo", async () => {
    const e = await escenario(641, "2032-03");
    const p = await planPartir(e, "paquete", "2032-05-10", 100, "Tanda 2");

    const rec = await rpcEnTransaccion(A, "registrar_recepciones", [e.s.compra, await revisionCompra(S, e.s.compra), recepcion(e, 30), planner(e), null], TIPOS_RECEPCION);
    expect(rec.data?.ok, JSON.stringify(rec)).toBe(true);

    const r = await rpcEnTransaccion(B, "embarque_partir", [p, comprador(e)], TIPOS_C);
    expect(r.error, JSON.stringify(r)).toBeNull();
    expect(r.data).toEqual({ ok: false, motivo: "compra_cambio" });

    await nadaPartido(e, "Tanda 2");
    expect(await entregas(S, e.s.linea)).toEqual([{ periodo: "2032-03", unidades: 100 }]);
    expect(await recibidas(S, e.s.linea)).toBe(30);
    expect(await negativos(S, e.s.linea)).toEqual([]);
  });

  it("recepción (A, abierta) y Partir (B) a la vez: B espera la compra y recibe `compra_cambio`; la recepción queda, no se parte nada", async () => {
    const e = await escenario(642, "2032-04");
    const p = await planPartir(e, "embarque", "2032-06-05", 100, "Origen recepcion ns642 · parte 2");
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "registrar_recepciones", [e.s.compra, await revisionCompra(S, e.s.compra), recepcion(e, 30), planner(e), null], TIPOS_RECEPCION, false);
    expect(rA.data?.ok, JSON.stringify(rA)).toBe(true);
    const pB = rpcEnTransaccion(B, "embarque_partir", [p, comprador(e)], TIPOS_C);
    const estadoB = pendiente(pB);
    await esperarBloqueo(M, pidB);
    expect(estadoB.esPendiente()).toBe(true);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error, JSON.stringify(rB)).toBeNull();
    expect(rB.data).toEqual({ ok: false, motivo: "compra_cambio" });

    await nadaPartido(e, "Origen recepcion ns642 · parte 2");
    expect(await recibidas(S, e.s.linea)).toBe(30);
    expect(await negativos(S, e.s.linea)).toEqual([]);
  });

  it("Partir (A, abierto) y recepción (B) con la revisión de antes: B espera la compra y recibe `compra_cambio`; no inserta nada y el Partir queda entero", async () => {
    const e = await escenario(643, "2032-07");
    const revisionLeida = await revisionCompra(S, e.s.compra);
    const p = await planPartir(e, "paquete", "2032-09-10", 100, "Tanda 2");
    const pidB = await pidDe(B);

    const rA = await rpcEnTransaccion(A, "embarque_partir", [p, comprador(e)], TIPOS_C, false);
    expect(rA.data?.ok, JSON.stringify(rA)).toBe(true);
    const pB = rpcEnTransaccion(B, "registrar_recepciones", [e.s.compra, revisionLeida, recepcion(e, 30), planner(e), null], TIPOS_RECEPCION);
    const estadoB = pendiente(pB);
    await esperarBloqueo(M, pidB);
    expect(estadoB.esPendiente()).toBe(true);
    await A.query("commit");
    const rB = await pB;
    expect(rB.error, JSON.stringify(rB)).toBeNull();
    expect(rB.data).toEqual({ ok: false, motivo: "compra_cambio" });

    expect(await recibidas(S, e.s.linea)).toBe(0);
    expect(await contar(S, "compra_paquetes", "embarque_id = $1", [e.embarque])).toBe(1);
    expect(await entregas(S, e.s.linea)).toEqual([{ periodo: "2032-09", unidades: 100 }]);
    expect(await negativos(S, e.s.linea)).toEqual([]);
  });
});

describe.skipIf(!HAY_BASE)("08m: recepción entre la vista previa y aplicar Partir, por el servicio", () => {
  type Db = Parameters<typeof partirEmbarque>[0];
  const db = (): Db => clienteSupabasePg() as unknown as Db;
  const NS = 9791;
  let c: Client;
  let e: Escenario;
  const usuario = () => ({ id: e.b.comprador1, nombre: "IT Comprador 1", rol: "comprador" as const });

  beforeEach(async () => {
    c = await abrirConTransaccion();
    conexion.c = c;
    const b = await sembrarBase(c, NS);
    const embarque = await sembrarEmbarque(c, b, `Contenedor Norte ns${NS}`, "2032-03-15");
    const s = await sembrarCompra(c, b, { n: 1, referencia: `PART-REC-${NS}`, periodo: "2032-03-01", unidades: 100 });
    const asignacion = await asignarEntrega(c, s.entrega, embarque, 100);
    e = { b, embarque, s, asignacion, mes: "2032-03" };
  });
  afterEach(async () => {
    conexion.c = null;
    await cerrarConRollback(c);
  });

  const cuerpo = async (unidades: number) =>
    partirSchema.parse({
      modo: "paquete" as const,
      revision: Number(await escalar(c, "select revision from public.compra_embarques where id = $1", [e.embarque])),
      items: [{ asignacion_id: e.asignacion, unidades }],
      paquete: { nombre: "Tanda 2", responsable_id: null, fecha_ingreso_stock: "2032-05-10" },
      causa: "cola_conteo" as const,
      motivo: "El CD procesa en dos tandas",
    });
  async function recibir(u: number) {
    const r = await rpc(c, "registrar_recepciones", [e.s.compra, await revisionCompra(c, e.s.compra), recepcion(e, u), actor(e.b.planner, "IT Planner"), null], TIPOS_RECEPCION);
    expect(r.data?.ok, JSON.stringify(r)).toBe(true);
  }

  it("se iba a partir todo (100) y entran 30: aplicar da 409 `excede_pendiente` sin escribir (no parte lo ya recibido)", async () => {
    const pedido = await cuerpo(100);
    const vista = await partirEmbarque(db(), usuario(), e.embarque, pedido, { previsualizar: true });
    expect(vista.respuesta, JSON.stringify(await vista.respuesta?.json())).toBeNull();
    await recibir(30);

    const r = await partirEmbarque(db(), usuario(), e.embarque, partirSchema.parse({ ...pedido, huella_plan: (vista.data as { huella_plan: string }).huella_plan }), { previsualizar: false });
    expect(r.respuesta?.status).toBe(409);
    const cuerpoError = (await r.respuesta?.json()) as { codigo: string; error: string };
    expect(cuerpoError.codigo).toBe("excede_pendiente");
    expect(cuerpoError.error).toContain("tiene 70 u por ingresar; pediste 100");
    expect(await contar(c, "compra_paquetes", "embarque_id = $1", [e.embarque])).toBe(0);
    expect(await entregas(c, e.s.linea)).toEqual([{ periodo: "2032-03", unidades: 100 }]);
    expect(await negativos(c, e.s.linea)).toEqual([]);
  });

  it("se iban a partir 40 y entran 30: todavía caben (70 pendientes), la huella es la misma y aplica; lo recibido se queda en el origen", async () => {
    const pedido = await cuerpo(40);
    const vista = await partirEmbarque(db(), usuario(), e.embarque, pedido, { previsualizar: true });
    expect(vista.respuesta, JSON.stringify(await vista.respuesta?.json())).toBeNull();
    await recibir(30);

    const r = await partirEmbarque(db(), usuario(), e.embarque, partirSchema.parse({ ...pedido, huella_plan: (vista.data as { huella_plan: string }).huella_plan }), { previsualizar: false });
    expect(r.respuesta, JSON.stringify(await r.respuesta?.json())).toBeNull();
    expect(await entregas(c, e.s.linea)).toEqual([
      { periodo: "2032-03", unidades: 60 },
      { periodo: "2032-05", unidades: 40 },
    ]);
    // Las 30 recibidas siguen dirigidas a la asignación del origen (60), que queda con 30 por ingresar; el paquete nuevo, con 40.
    expect(await filas(c, "select unidades from public.compra_entrega_asignaciones where id = $1", [e.asignacion])).toEqual([{ unidades: 60 }]);
    expect(await recibidas(c, e.s.linea)).toBe(30);
    expect(await negativos(c, e.s.linea)).toEqual([]);
  });
});
