import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HAY_BASE, abrirConTransaccion, asignarEntrega, cerrarConRollback, escalar, filas, sembrarBase, sembrarCompra, sembrarEmbarque, type Base, type CompraSembrada } from "./ayudas";
import { conexion } from "./cliente-pg";

/**
 * 08m (§3.6) por el SERVICIO contra el Postgres real con la 0062: `moverOc` y `partirEmbarque` leen con el cliente con forma de Supabase
 * (`cliente-pg.ts`), planifican con `mover-partir.ts` y escriben con `aplicar_movimiento_agrupador` y `embarque_partir` DE VERDAD (no los
 * espejos de la base falsa). Comprueba que el plan que arma TypeScript cumple el contrato de la función (forma, marcador `"nuevo"`, acción y
 * operación por modo: sin `AG002`) y que la respuesta trae el id y el código reales del agrupador creado (R-21). El catálogo y `k'` se fijan a
 * lo mínimo. Todo en la transacción de la prueba, que se revierte. Meses de 2031 (ninguna otra prueba los usa). Datos inventados.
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
// `agrupador_hitos_resumen(uuid[])` solo lo lee el detalle que se devuelve al final; el cliente de pruebas no pasa arreglos de `uuid` a una
// `rpc` (los manda como JSON), así que se lee vacío: no es parte de lo que se prueba aquí.
vi.mock("@/lib/compras/agrupadores/consultas", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/compras/agrupadores/consultas")>();
  return { ...real, leerResumenHitos: async () => ({ data: [], error: null }) };
});

const { moverOc, partirEmbarque } = await import("@/lib/compras/agrupadores/servicio");
const { partirSchema } = await import("@/lib/compras/agrupadores/esquemas");
const { clienteSupabasePg } = await import("./cliente-pg");

type Db = Parameters<typeof moverOc>[0];
const db = (): Db => clienteSupabasePg() as unknown as Db;
const NS = 9781;

describe.skipIf(!HAY_BASE)("08m: Mover OC y Partir ingreso por el servicio con las funciones SQL reales", () => {
  let c: Client;
  let b: Base;
  let origen = "";
  let destino = "";
  let oc1: CompraSembrada;
  let oc2: CompraSembrada;
  let asig1 = "";
  let asig2 = "";
  const usuario = () => ({ id: b.comprador1, nombre: "IT Comprador 1", rol: "comprador" as const });
  const revision = (id: string) => escalar<number>(c, "select revision from public.compra_embarques where id = $1", [id]).then(Number);

  beforeEach(async () => {
    c = await abrirConTransaccion();
    conexion.c = c;
    b = await sembrarBase(c, NS);
    origen = await sembrarEmbarque(c, b, `Contenedor Norte ns${NS}`, "2031-03-15");
    destino = await sembrarEmbarque(c, b, `Contenedor Sur ns${NS}`, "2031-04-12");
    oc1 = await sembrarCompra(c, b, { n: 1, referencia: `MOVER-${NS}-1`, periodo: "2031-03-01", unidades: 100 });
    oc2 = await sembrarCompra(c, b, { n: 2, referencia: `MOVER-${NS}-2`, periodo: "2031-03-01", unidades: 60 });
    await c.query("update public.compras set numero_oc = $2 where id = $1", [oc1.compra, `45${NS}`]);
    asig1 = await asignarEntrega(c, oc1.entrega, origen, 100);
    asig2 = await asignarEntrega(c, oc2.entrega, origen, 60);
  });
  afterEach(async () => {
    conexion.c = null;
    await cerrarConRollback(c);
  });

  it("mover-oc: la vista previa no escribe; aplicar con la huella mueve la OC entera a abr-31 con el evento `mover_oc`", async () => {
    const cuerpo = { revision: await revision(origen), compras: [oc1.compra], embarque_destino_id: destino, revision_destino: await revision(destino), paquete_destino_id: null, causa: "naviera" as const, motivo: "Cambió el buque" };
    const vista = await moverOc(db(), usuario(), origen, cuerpo, { previsualizar: true });
    expect(vista.respuesta, JSON.stringify(await vista.respuesta?.json())).toBeNull();
    const v = vista.data as { huella_plan: string; unidades_movidas: number; ocs: { rotulo: string }[] };
    expect(v.unidades_movidas).toBe(100);
    expect(v.ocs.map((o) => o.rotulo)).toEqual([`OC 45${NS}`]);

    const r = await moverOc(db(), usuario(), origen, { ...cuerpo, huella_plan: v.huella_plan }, { previsualizar: false });
    expect(r.respuesta, JSON.stringify(await r.respuesta?.json())).toBeNull();
    const data = r.data as { embarques_tocados: { id: string; revision: number }[] };
    expect(data.embarques_tocados.map((e) => e.id)).toEqual([destino]);
    const entregas = await filas<{ periodo: string; unidades: number }>(c, "select to_char(periodo, 'YYYY-MM') as periodo, unidades from public.compra_linea_entregas where linea_id = $1 order by periodo", [oc1.linea]);
    expect(entregas).toEqual([{ periodo: "2031-04", unidades: 100 }]);
    const eventos = await filas<{ embarque_id: string; causa: string }>(c, "select embarque_id::text, causa from public.compra_agrupador_eventos where accion = 'mover_oc' order by embarque_id", []);
    expect(eventos.map((e) => [e.embarque_id, e.causa]).sort()).toEqual([[origen, "naviera"], [destino, "naviera"]].sort());
    // La otra OC no se movió.
    expect(Number(await escalar(c, "select count(*) from public.compra_entrega_asignaciones where id = $1 and embarque_id = $2", [asig2, origen]))).toBe(1);
  });

  it("mover-oc sin huella: 409 `plan_cambio` sin escribir", async () => {
    const cuerpo = { revision: await revision(origen), compras: [oc1.compra], embarque_destino_id: destino, revision_destino: await revision(destino), paquete_destino_id: null, causa: "naviera" as const, motivo: "x" };
    const r = await moverOc(db(), usuario(), origen, cuerpo, { previsualizar: false });
    expect(r.respuesta?.status).toBe(409);
    expect(Number(await escalar(c, "select count(*) from public.compra_agrupador_eventos where accion = 'mover_oc'", []))).toBe(0);
  });

  it("partir (mismo contenedor): `embarque_partir` acepta el plan, crea el paquete con su ingreso y la respuesta trae su id y código", async () => {
    const cuerpo = partirSchema.parse({
      modo: "paquete" as const,
      revision: await revision(origen),
      items: [{ asignacion_id: asig1, unidades: 40 }],
      paquete: { nombre: "Tanda 2", responsable_id: null, fecha_ingreso_stock: "2031-05-10" },
      causa: "cola_conteo" as const,
      motivo: "El CD procesa en dos tandas",
    });
    const vista = await partirEmbarque(db(), usuario(), origen, cuerpo, { previsualizar: true });
    expect(vista.respuesta, JSON.stringify(await vista.respuesta?.json())).toBeNull();
    expect(Number(await escalar(c, "select count(*) from public.compra_paquetes where embarque_id = $1", [origen]))).toBe(0);
    const huella = (vista.data as { huella_plan: string }).huella_plan;

    const r = await partirEmbarque(db(), usuario(), origen, partirSchema.parse({ ...cuerpo, huella_plan: huella }), { previsualizar: false });
    expect(r.respuesta, JSON.stringify(await r.respuesta?.json())).toBeNull();
    const data = r.data as { creado: { tipo: string; id: string; codigo: string }; embarques_tocados: unknown[] };
    expect(data.creado.tipo).toBe("paquete");
    expect(data.embarques_tocados).toEqual([]);
    const paquete = await filas<{ codigo: string; fecha: string }>(c, "select codigo, to_char(fecha_ingreso_estimada, 'YYYY-MM-DD') as fecha from public.compra_paquetes where id = $1", [data.creado.id]);
    expect(paquete).toEqual([{ codigo: data.creado.codigo, fecha: "2031-05-10" }]);
    const entregas = await filas<{ periodo: string; unidades: number }>(c, "select to_char(periodo, 'YYYY-MM') as periodo, unidades from public.compra_linea_entregas where linea_id = $1 order by periodo", [oc1.linea]);
    expect(entregas).toEqual([
      { periodo: "2031-03", unidades: 60 },
      { periodo: "2031-05", unidades: 40 },
    ]);
    const evento = await filas<{ causa: string; resumen: string }>(c, "select causa, resumen from public.compra_agrupador_eventos where accion = 'partir_ingreso' and embarque_id = $1", [origen]);
    expect(evento).toEqual([{ causa: "cola_conteo", resumen: "Ingreso partido: 40 u de 1 OC al paquete nuevo «Tanda 2», entra el 10-may-31" }]);
  });

  it("partir (otro contenedor): crea el embarque con el tipo y el viaje del origen; `embarques_tocados` y `creado` traen el id real (R-21)", async () => {
    const cuerpo = partirSchema.parse({
      modo: "embarque" as const,
      revision: await revision(origen),
      items: [
        { asignacion_id: asig1, unidades: 100 },
        { asignacion_id: asig2, unidades: 10 },
      ],
      embarque: { nombre: "Contenedor Norte · parte 2", responsable_id: null, fecha_llegada_estimada: "2031-06-05" },
      causa: "aduana" as const,
      motivo: "Aduana liberó una parte",
    });
    const vista = await partirEmbarque(db(), usuario(), origen, cuerpo, { previsualizar: true });
    expect(vista.respuesta, JSON.stringify(await vista.respuesta?.json())).toBeNull();
    const r = await partirEmbarque(db(), usuario(), origen, partirSchema.parse({ ...cuerpo, huella_plan: (vista.data as { huella_plan: string }).huella_plan }), { previsualizar: false });
    expect(r.respuesta, JSON.stringify(await r.respuesta?.json())).toBeNull();
    const data = r.data as { creado: { tipo: string; id: string; codigo: string }; embarques_tocados: { id: string; codigo: string; revision: number }[] };
    const nuevo = await filas<{ id: string; codigo: string; estado: string; tipo: string; revision: number }>(c, "select id::text, codigo, estado, tipo, revision from public.compra_embarques where nombre = 'Contenedor Norte · parte 2'", []);
    expect(nuevo).toHaveLength(1);
    expect(nuevo[0]).toMatchObject({ estado: "planificado", tipo: "importacion" });
    expect(nuevo[0].codigo.startsWith("3106")).toBe(true);
    expect(data.creado).toEqual({ tipo: "embarque", id: nuevo[0].id, codigo: nuevo[0].codigo });
    expect(data.embarques_tocados).toEqual([{ id: nuevo[0].id, codigo: nuevo[0].codigo, revision: Number(nuevo[0].revision) }]);
    expect(JSON.stringify(data)).not.toMatch(/"nuevo"/);
  });

  it("partir con más de lo pendiente: 409 `excede_pendiente` de TypeScript, antes de llegar a la base", async () => {
    const cuerpo = partirSchema.parse({
      modo: "embarque" as const,
      revision: await revision(origen),
      items: [{ asignacion_id: asig2, unidades: 61 }],
      embarque: { nombre: "x", responsable_id: null, fecha_llegada_estimada: "2031-06-05" },
      causa: "aduana" as const,
      motivo: "x",
    });
    const r = await partirEmbarque(db(), usuario(), origen, cuerpo, { previsualizar: true });
    expect(r.respuesta?.status).toBe(409);
    expect(((await r.respuesta?.json()) as { codigo: string }).codigo).toBe("excede_pendiente");
  });
});
