import type { Client } from "pg";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { HAY_BASE, abrirConTransaccion, asignarEntrega, cerrarConRollback, sembrarBase, sembrarCompra, sembrarEmbarque, type Base } from "./ayudas";
import { clienteSupabasePg, conexion } from "./cliente-pg";
import { ESTADOS_LECTURA_FLUJO_CON_POSIBLES, leerAgrupadoresParaLlegadas, leerCanceladasParaLlegadas, leerMarcaAgrupadores, leerRegistrosCompras } from "@/lib/flujo/consultas";
import { estadoLlegada, partesDeLinea, type AsignacionParaLlegadas } from "@/lib/flujo/llegadas";

/**
 * 08h T3b · las LECTURAS de la tabla de llegadas contra el Postgres real (columnas y filtros que el fake no puede validar): las compras en
 * borrador solo entran cuando se piden (posibles; el flujo firme sigue leyendo confirmada + recibida), `numero_oc` existe, y los
 * embarques / asignaciones activas llegan con su mes de ingreso (la columna generada `periodo_llegada`) y parten la entrega en
 * «en el embarque» + «resto suelto». Transacción con rollback al final. Datos inventados.
 */

const NS = 163;
const db = () => clienteSupabasePg() as unknown as SupabaseClient<Database>;

describe.skipIf(!HAY_BASE)("08h T3b · lecturas de llegadas contra Postgres", () => {
  let c: Client;
  let b: Base;

  beforeEach(async () => {
    c = await abrirConTransaccion();
    conexion.c = c;
    b = await sembrarBase(c, NS);
  });
  afterEach(async () => {
    conexion.c = null;
    await cerrarConRollback(c);
  });

  it("el borrador entra solo como posible; el embarque y su asignación parten la entrega", async () => {
    const borrador = await sembrarCompra(c, b, { n: 1, referencia: "IT-LLEG-B", estado: "borrador", perfil: b.comprador1, unidades: 70 });
    const firme = await sembrarCompra(c, b, { n: 2, referencia: "IT-LLEG-F", unidades: 100 });
    const embarque = await sembrarEmbarque(c, b, "IT LLEGADAS", "2026-11-15");
    const asignacion = await asignarEntrega(c, firme.entrega, embarque, 60);

    const firmes = await leerRegistrosCompras(db());
    expect(firmes.error).toBeNull();
    const idsFirmes = new Set(firmes.data?.compras.map((x) => x.id));
    expect(idsFirmes.has(firme.compra)).toBe(true);
    expect(idsFirmes.has(borrador.compra)).toBe(false);

    const conPosibles = await leerRegistrosCompras(db(), { estados: ESTADOS_LECTURA_FLUJO_CON_POSIBLES });
    expect(conPosibles.error).toBeNull();
    const compraB = conPosibles.data?.compras.find((x) => x.id === borrador.compra);
    expect(compraB).toMatchObject({ estado: "borrador", numero_oc: null, etapa: "negociacion" });
    expect(conPosibles.data?.entregas.some((e) => e.linea_id === borrador.linea)).toBe(true);

    const ag = await leerAgrupadoresParaLlegadas(db());
    expect(ag.error).toBeNull();
    const emb = ag.data?.embarques.find((e) => e.id === embarque);
    expect(emb).toMatchObject({ mes_ingreso: "2026-11", fecha_llegada_estimada: "2026-11-15" });
    const asig = ag.data?.asignaciones.filter((a) => a.entrega_id === firme.entrega) ?? [];
    expect(asig).toEqual([{ id: asignacion, entrega_id: firme.entrega, embarque_id: embarque, paquete_id: null, unidades: 60 }]);

    // la entrega de 100 queda en 60 «en el embarque» + 40 sueltas
    const registros = conPosibles.data;
    if (!registros || !ag.data || !emb) throw new Error("faltan datos");
    const linea = registros.lineas.find((l) => l.id === firme.linea);
    if (!linea) throw new Error("falta la línea");
    const porEntrega = new Map<string, AsignacionParaLlegadas[]>([[firme.entrega, asig]]);
    const partes = partesDeLinea(
      linea,
      registros.entregas.filter((e) => e.linea_id === firme.linea),
      registros.recepciones.filter((r) => r.linea_id === firme.linea),
      porEntrega,
      { embarque: new Map(ag.data.embarques.map((e) => [e.id, e])), paquete: new Map(ag.data.paquetes.map((p) => [p.id, p])) },
    ).get(firme.entrega);
    expect(partes?.map((p) => [p.embarque_id, p.pendiente])).toEqual([
      [embarque, 60],
      [null, 40],
    ]);
    expect(estadoLlegada({ estado_compra: "confirmada", pendiente: 60, vencida: false, embarque: emb, hoy: "2026-11-01" })).toBe(emb.estado === "planificado" ? "embarque_planificado" : "en_transito");
    expect(estadoLlegada({ estado_compra: "confirmada", pendiente: 60, vencida: false, embarque: emb, hoy: "2026-11-16" })).toBe("retrasado");
    expect(estadoLlegada({ estado_compra: "borrador", etapa: compraB?.etapa === "propuesta" ? "propuesta" : null, pendiente: 70, vencida: false, embarque: null, hoy: "2026-11-01" })).toBe("negociacion");
  });

  it("las canceladas se leen acotadas al GML y al horizonte; el marcador de agrupadores cambia con un embarque nuevo", async () => {
    const marcaAntes = await leerMarcaAgrupadores(db());
    expect(marcaAntes.error).toBeNull();
    const cancelada = await sembrarCompra(c, b, { n: 3, referencia: "IT-LLEG-C", estado: "cancelada", canceladaAt: true, unidades: 40, periodo: "2026-11-01" });
    const fuera = await sembrarCompra(c, b, { n: 4, referencia: "IT-LLEG-C2", estado: "cancelada", canceladaAt: true, unidades: 30, periodo: "2031-01-01" });
    const r = await leerCanceladasParaLlegadas(db(), { desde: "2026-10", hasta: "2027-09", gml_ids: [b.gml] });
    expect(r.error).toBeNull();
    const ids = new Set(r.data?.registros.compras.map((x) => x.id));
    expect(ids.has(cancelada.compra)).toBe(true);
    expect(ids.has(fuera.compra)).toBe(false);
    expect(r.data?.registros.entregas.filter((e) => e.linea_id === cancelada.linea).map((e) => [e.periodo, e.unidades])).toEqual([["2026-11", 40]]);
    expect(r.data?.registros.recepciones).toEqual([]);
    const otroGml = await leerCanceladasParaLlegadas(db(), { desde: "2026-10", hasta: "2027-09", gml_ids: ["00000000-0000-4000-8000-0000000000aa"] });
    expect(otroGml.data?.registros.compras.some((x) => x.id === cancelada.compra)).toBe(false);

    await sembrarEmbarque(c, b, "IT LLEGADAS MARCA", "2026-12-01");
    const marcaDespues = await leerMarcaAgrupadores(db());
    expect(marcaDespues.data).not.toBe(marcaAntes.data);
  });
});
