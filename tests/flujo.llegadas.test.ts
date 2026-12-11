import { describe, expect, it } from "vitest";
import type { CompraRegistro, EntregaRegistro, LineaRegistro, RecepcionRegistro, RepartoRegistro } from "@/lib/compras/tipos";
import { claveDeFila } from "@/lib/flujo/filas";
import {
  armarLlegadas,
  compararLlegadas,
  estadoLlegada,
  filasVisiblesPorRol,
  llegadasVacias,
  partesDeLinea,
  sinFilaEnAlcance,
  repartirEnPartes,
  type AgrupadoresParaLlegadas,
  type AsignacionParaLlegadas,
  type EmbarqueParaLlegadas,
  type EntradaLlegadas,
  type NombresLlegadas,
  type PaqueteParaLlegadas,
} from "@/lib/flujo/llegadas";
import { aFilaDetalleApi, aTotalesApi, calcularFlujo, filaParaLlegadas, type FilaCalculada, type RegistrosCompras, type ResultadoFlujo } from "@/lib/flujo/modelo";
import { ESTADOS_LLEGADA, ESTADOS_LLEGADA_POSIBLES, ORDEN_ESTADO_LLEGADA, type EstadoLlegada, type LlegadaApi } from "@/lib/flujo/tipos-api";
import { VERSION_METODO_FLUJO } from "@/lib/flujo/tipos";
import { AGR_M8, DEMANDA_CASO1, K_PRIMA, MARCA_M8, NODO_M8, cerradaDeFila, claveDenim, entrada, mapaDeStock, stockMes, unirCompras } from "./flujo.soporte";
import { GEN, MUN } from "./intercompany.fixture";
import { registrosC09 } from "./compras.fixture";

/**
 * 08h T3b · Llegadas de mercadería del Flujo (§2.10, R-19 a R-25), con un caso sintético (todo inventado: «Proveedor Norte», «Taller Lima
 * Centro», marcas ALFA y BETA). `k' = 2026-09`, horizonte `2026-10 … 2027-12`, hoy = 2026-10-15.
 */

const id = (g: string, n: number) => `${g}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const HOY = "2026-10-15";
const HASTA = "2027-12";
const MARCA_SIN_AGRUPACION = id("f", 99);

// ─── Constructores ───

const compra = (n: number, estado: CompraRegistro["estado"], extra: Partial<CompraRegistro> = {}): CompraRegistro => ({
  id: id("4", 100 + n),
  numero: `C-${String(100 + n).padStart(6, "0")}`,
  proveedor_id: id("5", 1),
  proveedor_nombre: n % 2 === 0 ? "Taller Lima Centro" : "Proveedor Norte",
  origen: "comprador",
  estado,
  fecha_compra: "2026-07-01",
  moneda: "PEN",
  cancelada_at: null,
  revision: 1,
  numero_oc: estado === "borrador" ? null : `OC-${n}`,
  ...extra,
});

const linea = (n: number, unidades: number, extra: Partial<LineaRegistro> = {}): LineaRegistro => ({
  id: id("3", 100 + n),
  compra_id: id("4", 100 + n),
  tipo: "especifica",
  genero_mundo_linea_id: NODO_M8.urbano,
  equivalencia_id: null,
  marca_id: MARCA_M8.alfa,
  agrupacion_marca_id: null,
  tallas: "ambas",
  unidades,
  unidades_recibidas: 0,
  unidades_canceladas: 0,
  costo_unitario: 10,
  destino: "cd",
  tienda_id: null,
  alcance: {},
  activo: true,
  ...extra,
});

const entregaDe = (n: number, periodo: string, unidades: number, k = 0): EntregaRegistro => ({ id: id("e", 100 + n * 10 + k), linea_id: id("3", 100 + n), periodo, unidades, origen: "manual" });

const recepcionDe = (n: number, k: number, recibida: string, unidades: number, extra: Partial<RecepcionRegistro> = {}): RecepcionRegistro => ({
  id: id("a", 100 + n * 10 + k),
  linea_id: id("3", 100 + n),
  recibida_periodo: recibida,
  unidades,
  fecha_recepcion: `${recibida}-12`,
  origen: "manual",
  ...extra,
});

type Partes = { compras: CompraRegistro[]; lineas: LineaRegistro[]; entregas: EntregaRegistro[]; repartos: RepartoRegistro[]; recepciones: RecepcionRegistro[] };
const parte = (p: Partial<Partes>): Partes => ({ compras: [], lineas: [], entregas: [], repartos: [], recepciones: [], ...p });

// ─── El caso ───

const E1: EmbarqueParaLlegadas = { id: id("8", 1), codigo: "EMB-NOV", estado: "planificado", mes_ingreso: "2026-11", fecha_llegada_estimada: "2026-11-20", fecha_ingreso_estimada: null, fecha_llegada_real: null };
const E2: EmbarqueParaLlegadas = { id: id("8", 2), codigo: "EMB-DIC", estado: "en_transito", mes_ingreso: "2026-12", fecha_llegada_estimada: "2026-10-01", fecha_ingreso_estimada: "2026-12-03", fecha_llegada_real: null };
const P1: PaqueteParaLlegadas = { id: id("9", 1), codigo: "PAQ-1", embarque_id: E2.id, mes_ingreso: "2026-12", fecha_ingreso_estimada: "2026-12-05" };
const A1: AsignacionParaLlegadas = { id: id("7", 1), entrega_id: entregaDe(1, "2026-11", 500).id, embarque_id: E1.id, paquete_id: null, unidades: 300 };
const A5: AsignacionParaLlegadas = { id: id("7", 5), entrega_id: entregaDe(5, "2026-12", 120).id, embarque_id: E2.id, paquete_id: P1.id, unidades: 120 };
const AGRUPADORES: AgrupadoresParaLlegadas = { embarques: [E1, E2], paquetes: [P1], asignaciones: [A1, A5] };

/** Las compras firmes del caso (DENIM × RECONOCIDO salvo el lote, que reparte entre DENIM y una marca sin agrupación). */
function firmes(): Partes[] {
  return [
    // C1: 500 en nov; 300 en el embarque EMB-NOV (planificado) y 200 sueltas.
    parte({ compras: [compra(1, "confirmada")], lineas: [linea(1, 500)], entregas: [entregaDe(1, "2026-11", 500)] }),
    // C2: 100 de set (≤ k'): vencida por cerrar.
    parte({ compras: [compra(2, "confirmada")], lineas: [linea(2, 100)], entregas: [entregaDe(2, "2026-09", 100)] }),
    // C3: 50 en mar-2028: después del horizonte.
    parte({ compras: [compra(3, "confirmada")], lineas: [linea(3, 50)], entregas: [entregaDe(3, "2028-03", 50)] }),
    // C4: 80 en oct, 30 ya recibidas en oct (mes sin publicar: suman en «En camino»), 50 pendientes.
    parte({ compras: [compra(4, "confirmada")], lineas: [linea(4, 80, { unidades_recibidas: 30 })], entregas: [entregaDe(4, "2026-10", 80)], recepciones: [recepcionDe(4, 1, "2026-10", 30)] }),
    // C5: 120 en dic, enteras en el paquete PAQ-1 del embarque EMB-DIC (Ingreso CD 01-oct ya pasó: retrasado).
    parte({ compras: [compra(5, "confirmada")], lineas: [linea(5, 120)], entregas: [entregaDe(5, "2026-12", 120)] }),
    // C7: 40 de ago recibidas en ago (mes publicado: ya está en el stock; oculta por defecto).
    parte({ compras: [compra(7, "recibida")], lineas: [linea(7, 40, { unidades_recibidas: 40 })], entregas: [entregaDe(7, "2026-08", 40)], recepciones: [recepcionDe(7, 1, "2026-08", 40)] }),
    // C8: lote de 100 en ene-2027: 60 de ALFA (DENIM × RECONOCIDO) y 40 de una marca sin agrupación (sin fila).
    parte({
      compras: [compra(8, "confirmada")],
      lineas: [linea(8, 100, { tipo: "barrer_marca", genero_mundo_linea_id: null, marca_id: null })],
      entregas: [entregaDe(8, "2027-01", 100)],
      repartos: [
        { linea_id: id("3", 108), entrega_id: entregaDe(8, "2027-01", 100).id, marca_id: MARCA_M8.alfa, genero_mundo_linea_id: NODO_M8.urbano, equivalencia_id: null, unidades: 60, reparto_id: null, reparto_version: null, temporada: null, error_reparto_pp: null },
        { linea_id: id("3", 108), entrega_id: entregaDe(8, "2027-01", 100).id, marca_id: MARCA_SIN_AGRUPACION, genero_mundo_linea_id: NODO_M8.urbano, equivalencia_id: null, unidades: 40, reparto_id: null, reparto_version: null, temporada: null, error_reparto_pp: null },
      ],
    }),
    // C10: 25 de set cerradas en set por un cierre de 08e (recepción dirigida, mes publicado).
    parte({
      compras: [compra(10, "recibida")],
      lineas: [linea(10, 25, { unidades_recibidas: 25 })],
      entregas: [entregaDe(10, "2026-09", 25)],
      recepciones: [recepcionDe(10, 1, "2026-09", 25, { entrega_id: entregaDe(10, "2026-09", 25).id, cierre_id: id("c", 1) })],
    }),
    // POLO × PREMIUM: C-000009, 500 vencidas de set.
    registrosC09(),
  ];
}

/** Las compras POSIBLES del caso (borradores). */
function posibles(): Partes[] {
  return [
    // C6: 70 en ene-2027 en DENIM × RECONOCIDO.
    parte({ compras: [compra(6, "borrador")], lineas: [linea(6, 70)], entregas: [entregaDe(6, "2027-01", 70)] }),
    // C11: 30 en abr-2028 (posible fuera del horizonte).
    parte({ compras: [compra(11, "borrador")], lineas: [linea(11, 30)], entregas: [entregaDe(11, "2028-04", 30)] }),
    // C12: lote borrador sin reparto guardado (sin fila).
    parte({ compras: [compra(12, "borrador")], lineas: [linea(12, 45, { tipo: "barrer_marca", genero_mundo_linea_id: null, marca_id: MARCA_M8.alfa })], entregas: [entregaDe(12, "2027-02", 45)] }),
    // C13: borrador en SANDALIA × VALOR, una fila que el flujo no tiene (sin fila en el flujo).
    parte({ compras: [compra(13, "borrador")], lineas: [linea(13, 15, { genero_mundo_linea_id: NODO_M8.sandalia, marca_id: MARCA_M8.delta })], entregas: [entregaDe(13, "2027-03", 15)] }),
  ];
}

const registros = (conPosibles = true): RegistrosCompras => unirCompras(...firmes(), ...(conPosibles ? posibles() : []));

function flujo(conPosibles = true, incluyeSinOc = true): ResultadoFlujo {
  return calcularFlujo(
    entrada({
      incluye_sin_oc: incluyeSinOc,
      compras: registros(conPosibles),
      cerrada: { filas: cerradaDeFila({ gml: NODO_M8.urbano, agr: AGR_M8.reconocido, demanda: DEMANDA_CASO1 }), version_metodo: 5, huella_flujo: "h", periodo_referencia: { desde: "2025-10", hasta: "2026-09" } },
      stock: mapaDeStock(stockMes(K_PRIMA, [{ gml: NODO_M8.urbano, agr: AGR_M8.reconocido, cd: 400, tiendas: 300, venta: 1410 }])),
    }),
  );
}

const NOMBRES: NombresLlegadas = {
  marca: (m) => (m === MARCA_M8.alfa ? "ALFA" : m === null ? null : "OTRA"),
  agrupacion: (a) => (a === AGR_M8.reconocido ? "RECONOCIDO" : a === AGR_M8.premium ? "PREMIUM" : "—"),
  gml: (f) => (f.gml_id === NODO_M8.urbano ? "HOMBRE · URBANO · DENIM" : "HOMBRE · CASUAL · POLO"),
  equivalencia: () => null,
  numeroOc: (c) => `OC-${c.slice(-3)}`,
};

function llegadasDe(res: ResultadoFlujo, filas: readonly FilaCalculada[], extra: Partial<EntradaLlegadas> = {}) {
  const r = registros();
  return armarLlegadas({
    k_prima: res.k_prima,
    hasta: res.horizonte.hasta,
    hoy: HOY,
    filas: filas.map((f) => filaParaLlegadas(f)),
    registros: r,
    agrupadores: AGRUPADORES,
    sin_fila: res.sin_fila,
    incluir: { recibidas: false, canceladas: false },
    nombres: NOMBRES,
    ...extra,
  });
}

const filaDe = (res: ResultadoFlujo, clave: string): FilaCalculada => {
  const f = res.filas.find((x) => x.clave === clave);
  if (!f) throw new Error(`no existe la fila ${clave}`);
  return f;
};
const clavePolo = claveDeFila({ gml_id: NODO_M8.polo, equivalencia_id: null, agrupacion_marca_id: AGR_M8.premium });
const deCompra = (l: readonly LlegadaApi[], n: number) => l.filter((x) => x.compra_id === id("4", 100 + n));

// ─── Estados y su precedencia (R-22) ───

describe("estadoLlegada: un caso por estado y la precedencia de §2.10 (R-22)", () => {
  const base = { estado_compra: "confirmada" as const, pendiente: 10, vencida: false, embarque: null, hoy: HOY };
  const planificado = { estado: "planificado", fecha_llegada_estimada: "2026-11-20" };
  const enTransito = { estado: "en_transito", fecha_llegada_estimada: "2026-11-20" };
  const pasado = { estado: "en_transito", fecha_llegada_estimada: "2026-10-01" };

  it("cada estado", () => {
    expect(estadoLlegada({ ...base, estado_compra: "borrador" })).toBe("negociacion");
    expect(estadoLlegada({ ...base, estado_compra: "borrador", etapa: "negociacion" })).toBe("negociacion");
    expect(estadoLlegada({ ...base, estado_compra: "borrador", etapa: "propuesta" })).toBe("propuesta");
    expect(estadoLlegada({ ...base, estado_compra: "borrador", etapa: "aprobacion_jpa" })).toBe("aprobacion_jpa");
    expect(estadoLlegada({ ...base, estado_compra: "borrador", etapa: "aprobacion_sa" })).toBe("aprobacion_sa");
    expect(estadoLlegada({ ...base, estado_compra: "cancelada", etapa: "desestimada" })).toBe("desestimada");
    expect(estadoLlegada({ ...base, estado_compra: "cancelada", etapa: "oc_emitida" })).toBe("cancelada");
    expect(estadoLlegada(base)).toBe("oc_sin_embarque");
    expect(estadoLlegada({ ...base, embarque: planificado })).toBe("embarque_planificado");
    expect(estadoLlegada({ ...base, embarque: enTransito })).toBe("en_transito");
    expect(estadoLlegada({ ...base, embarque: pasado })).toBe("retrasado");
    expect(estadoLlegada({ ...base, vencida: true })).toBe("vencida_por_cerrar");
    expect(estadoLlegada({ ...base, pendiente: 0 })).toBe("recibida");
    expect(estadoLlegada({ ...base, estado_compra: "cancelada" })).toBe("cancelada");
  });

  it("precedencia: cancelada > posible > recibida > vencida > embarque (retrasado > planificado / en tránsito) > sin embarque", () => {
    expect(estadoLlegada({ ...base, estado_compra: "cancelada", vencida: true, embarque: pasado, pendiente: 0 })).toBe("cancelada");
    expect(estadoLlegada({ ...base, estado_compra: "borrador", vencida: true, embarque: pasado })).toBe("negociacion");
    expect(estadoLlegada({ ...base, estado_compra: "borrador", etapa: "aprobacion_sa", vencida: true, embarque: pasado, pendiente: 0 })).toBe("aprobacion_sa");
    expect(estadoLlegada({ ...base, estado_compra: "cancelada", etapa: "desestimada", vencida: true, embarque: pasado })).toBe("desestimada");
    expect(estadoLlegada({ ...base, pendiente: 0, vencida: true, embarque: pasado })).toBe("recibida");
    expect(estadoLlegada({ ...base, vencida: true, embarque: pasado })).toBe("vencida_por_cerrar");
    expect(estadoLlegada({ ...base, embarque: { estado: "planificado", fecha_llegada_estimada: "2026-10-14" } })).toBe("retrasado");
    expect(estadoLlegada({ ...base, embarque: { estado: "cancelado", fecha_llegada_estimada: "2026-10-01" } })).toBe("oc_sin_embarque");
    // la confirmada recibida al 100 % (`recibida`) con pendiente es firme: sigue la precedencia normal
    expect(estadoLlegada({ ...base, estado_compra: "recibida", embarque: enTransito })).toBe("en_transito");
  });

  it("el catálogo está en el orden del recorrido y lo posible son las cuatro etapas previas a la OC (08h)", () => {
    expect([...ESTADOS_LLEGADA]).toEqual([
      "negociacion",
      "propuesta",
      "aprobacion_jpa",
      "aprobacion_sa",
      "oc_sin_embarque",
      "embarque_planificado",
      "en_transito",
      "retrasado",
      "vencida_por_cerrar",
      "recibida",
      "cancelada",
      "desestimada",
    ]);
    expect([...ESTADOS_LLEGADA_POSIBLES]).toEqual(["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa"]);
    const orden = [...ESTADOS_LLEGADA].sort((a, b) => ORDEN_ESTADO_LLEGADA[a] - ORDEN_ESTADO_LLEGADA[b]);
    expect(orden).toEqual([...ESTADOS_LLEGADA]);
  });
});

// ─── Partes por embarque y paquete ───

describe("partes de una entrega: lo asignado a cada embarque o paquete más el resto suelto", () => {
  const ix = { embarque: new Map([E1, E2].map((e) => [e.id, e])), paquete: new Map([[P1.id, P1]]) };
  const L = linea(1, 500);
  const E = [entregaDe(1, "2026-11", 500)];
  const asig = (a: AsignacionParaLlegadas[]) => new Map([[E[0].id, a]]);

  it("sin asignaciones: una sola parte suelta con todo", () => {
    const p = partesDeLinea(L, E, [], new Map(), ix).get(E[0].id) ?? [];
    expect(p).toHaveLength(1);
    expect(p[0].asignacion_id).toBeNull();
    expect(repartirEnPartes(500, p)).toEqual([{ parte: p[0], unidades: 500 }]);
  });

  it("300 en un embarque y 200 sueltas, sin recepciones: el pendiente de cada parte es lo suyo", () => {
    const p = partesDeLinea(L, E, [], asig([A1]), ix).get(E[0].id) ?? [];
    expect(p.map((x) => [x.embarque_id, x.pendiente])).toEqual([
      [E1.id, 300],
      [null, 200],
    ]);
    expect(repartirEnPartes(500, p).map((x) => x.unidades)).toEqual([300, 200]);
  });

  it("un cierre de la parte asignada (recepción dirigida a la asignación) deja todo el pendiente en el resto suelto", () => {
    const cierre = recepcionDe(1, 1, "2026-09", 300, { entrega_id: E[0].id, asignacion_id: A1.id, cierre_id: id("c", 2) });
    const p = partesDeLinea(L, E, [cierre], asig([A1]), ix).get(E[0].id) ?? [];
    expect(p.map((x) => x.pendiente)).toEqual([0, 200]);
    expect(repartirEnPartes(200, p).map((x) => [x.parte.asignacion_id, x.unidades])).toEqual([[null, 200]]);
  });

  it("una recepción heredada (FIFO) cubre primero las asignaciones en el orden de 08b-1, después lo suelto", () => {
    const heredada = recepcionDe(1, 2, "2026-10", 350);
    const p = partesDeLinea(L, E, [heredada], asig([A1]), ix).get(E[0].id) ?? [];
    expect(p.map((x) => x.pendiente)).toEqual([0, 150]);
  });

  it("dos asignaciones (una con paquete) y el resto: el orden es mes de ingreso del embarque, código y paquete", () => {
    const a2: AsignacionParaLlegadas = { id: id("7", 2), entrega_id: E[0].id, embarque_id: E2.id, paquete_id: P1.id, unidades: 100 };
    const p = partesDeLinea(L, E, [], asig([a2, A1]), ix).get(E[0].id) ?? [];
    expect(p.map((x) => [x.embarque_id, x.paquete_id, x.pendiente])).toEqual([
      [E1.id, null, 300],
      [E2.id, P1.id, 100],
      [null, null, 100],
    ]);
    // un lote: la parte de la fila (p. ej. 250 de 500) se reparte con esos pesos y la suma es exacta
    const r = repartirEnPartes(250, p);
    expect(r.map((x) => x.unidades)).toEqual([150, 50, 50]);
    expect(r.reduce((a, x) => a + x.unidades, 0)).toBe(250);
  });

  it("sin pendiente en ninguna parte (datos incoherentes): todo a la parte suelta, sin inventar un reparto plano", () => {
    const p = [
      { asignacion_id: "x", embarque_id: E1.id, paquete_id: null, pendiente: 0 },
      { asignacion_id: null, embarque_id: null, paquete_id: null, pendiente: 0 },
    ];
    expect(repartirEnPartes(7, p).map((x) => [x.parte.asignacion_id, x.unidades])).toEqual([[null, 7]]);
  });

  it("en el caso: C1 sale en dos llegadas (embarque planificado 300 y OC sin embarque 200) y C5 en el paquete PAQ-1, retrasada", () => {
    const res = flujo();
    const { llegadas } = llegadasDe(res, [filaDe(res, claveDenim)]);
    const c1 = deCompra(llegadas, 1);
    expect(c1.map((x) => [x.estado, x.unidades, x.embarque?.codigo ?? null, x.fecha_llegada, x.fecha_llegada_dia])).toEqual([
      ["oc_sin_embarque", 200, null, "2026-11", null],
      ["embarque_planificado", 300, "EMB-NOV", "2026-11", "2026-11-20"],
    ]);
    const c5 = deCompra(llegadas, 5);
    expect(c5).toHaveLength(1);
    expect(c5[0]).toMatchObject({ estado: "retrasado", unidades: 120, embarque: { codigo: "EMB-DIC", estado: "en_transito" }, paquete: { codigo: "PAQ-1" }, fecha_llegada: "2026-12", fecha_llegada_dia: "2026-12-05" });
  });
});

// ─── Cuadre R-21 ───

describe("cuadre R-21: dentro del horizonte y sobre las mismas filas; fuera del horizonte y sin fila, aparte", () => {
  const res = flujo();
  const denim = filaDe(res, claveDenim);

  it("una fila: firmes pendientes + recibidas en mes sin publicar = «En camino»; vencidas por cerrar = «Por confirmar»; posibles = Σ posibles_por_mes", () => {
    const r = llegadasDe(res, [denim]);
    // C1 500 + C2 100 + C4 50 + C5 120 + C8 60 (la parte de ALFA del lote) = 830 firmes; + 30 recibidas en oct (sin publicar)
    expect(r.totales.firme_pendiente).toBe(830);
    expect(r.totales.recibidas_sin_publicar).toBe(30);
    expect(r.totales.en_camino).toBe(860);
    expect(r.cuadre.en_camino_totales).toBe(860);
    expect(r.totales.por_confirmar).toBe(100);
    expect(r.cuadre.por_confirmar_totales).toBe(100);
    expect(r.totales.posibles).toBe(70);
    expect(r.cuadre.posibles_totales).toBe(70);
    expect(r.cuadre.cuadra).toBe(true);
  });

  it("varias filas (el género HOMBRE): el cuadre usa la suma de las mismas filas", () => {
    const r = llegadasDe(res, [denim, filaDe(res, clavePolo)]);
    expect(r.cuadre.en_camino_totales).toBe(860 + 500);
    expect(r.cuadre.por_confirmar_totales).toBe(100 + 500);
    expect(r.totales.en_camino).toBe(r.cuadre.en_camino_totales);
    expect(r.totales.por_confirmar).toBe(r.cuadre.por_confirmar_totales);
    expect(r.cuadre.cuadra).toBe(true);
  });

  it("fuera del horizonte: la firme de mar-2028 y la posible de abr-2028 van al chip y no entran en ninguna igualdad", () => {
    const r = llegadasDe(res, [denim]);
    expect(r.totales.fuera_horizonte).toEqual({ firmes: 50, posibles: 30 });
    const c3 = deCompra(r.llegadas, 3)[0];
    expect(c3).toMatchObject({ fuera_horizonte: true, estado: "oc_sin_embarque", unidades: 50 });
    expect(deCompra(r.llegadas, 11)[0]).toMatchObject({ fuera_horizonte: true, estado: "negociacion", firme: false });
  });

  it("sin fila: la parte del lote con una marca sin agrupación (firme), el lote borrador sin reparto y el posible de una fila que el flujo no tiene", () => {
    const r = llegadasDe(res, [denim]);
    expect(r.totales.sin_fila).toEqual({ firmes: 40, posibles: 45 + 15, lotes: 3 });
    expect(res.sin_fila.map((p) => [p.compra_numero, p.motivo, p.unidades, p.firme]).sort()).toEqual(
      [
        ["C-000108", "sin_agrupacion", 40, true],
        ["C-000112", "sin_reparto", 45, false],
        ["C-000113", "sin_fila_en_flujo", 15, false],
      ].sort(),
    );
    // la fila de SANDALIA × VALOR no aparece en el flujo por un borrador
    expect(res.filas.some((f) => f.gml_id === NODO_M8.sandalia)).toBe(false);
  });

  it("recepciones: la de un mes sin publicar se ve siempre (suma en «En camino»); las de meses publicados, incluida la de un cierre de 08e, solo con `incluir`", () => {
    const porDefecto = llegadasDe(res, [denim]);
    expect(deCompra(porDefecto.llegadas, 4).map((x) => [x.estado, x.unidades, x.recibida?.mes_sin_publicar ?? null])).toEqual([
      ["oc_sin_embarque", 50, null],
      ["recibida", 30, true],
    ]);
    expect(deCompra(porDefecto.llegadas, 7)).toEqual([]);
    expect(deCompra(porDefecto.llegadas, 10)).toEqual([]);
    const conRecibidas = llegadasDe(res, [denim], { incluir: { recibidas: true, canceladas: false } });
    expect(deCompra(conRecibidas.llegadas, 7)[0]).toMatchObject({ estado: "recibida", unidades: 40, recibida: { periodo: "2026-08", cerrada: false, mes_sin_publicar: false } });
    expect(deCompra(conRecibidas.llegadas, 10)[0]).toMatchObject({ estado: "recibida", unidades: 25, pendiente: 0, recibida: { periodo: "2026-09", cerrada: true, mes_sin_publicar: false } });
    // el cuadre no depende de `incluir`
    expect(conRecibidas.totales.en_camino).toBe(porDefecto.totales.en_camino);
    expect(conRecibidas.cuadre).toEqual(porDefecto.cuadre);
    // por_estado suma lo devuelto
    expect(conRecibidas.totales.por_estado.recibida).toBe(30 + 40 + 25);
    expect(porDefecto.totales.por_estado.recibida).toBe(30);
  });

  it("canceladas: ocultas por defecto; con `incluir` se ven con lo programado y nunca suman", () => {
    const fila = filaParaLlegadas(denim);
    const candidata = { ...denim.entregas.find((c) => c.compra_id === id("4", 101))!, compra_id: id("4", 199), compra_numero: "C-000199", estado: "cancelada" as const, entrega_id: id("e", 1990), linea_id: id("3", 199) };
    const r = armarLlegadas({ k_prima: res.k_prima, hasta: HASTA, hoy: HOY, filas: [{ ...fila, canceladas: [candidata] }], registros: registros(), agrupadores: AGRUPADORES, sin_fila: [], incluir: { recibidas: false, canceladas: true }, nombres: NOMBRES });
    const c = r.llegadas.filter((x) => x.estado === "cancelada");
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ firme: false, pendiente: 0, unidades: 500, vencida: false });
    expect(r.cuadre.cuadra).toBe(true);
    const sin = armarLlegadas({ k_prima: res.k_prima, hasta: HASTA, hoy: HOY, filas: [{ ...fila, canceladas: [candidata] }], registros: registros(), agrupadores: AGRUPADORES, sin_fila: [], incluir: { recibidas: false, canceladas: false }, nombres: NOMBRES });
    expect(sin.llegadas.some((x) => x.estado === "cancelada")).toBe(false);
  });

  it("vencida: la firme de set sale «Vencida · por cerrar» con su mes y la marca vencida", () => {
    const c2 = deCompra(llegadasDe(res, [denim]).llegadas, 2)[0];
    expect(c2).toMatchObject({ estado: "vencida_por_cerrar", vencida: true, fecha_llegada: "2026-09", llegada_esperada: "2026-09", unidades: 100, firme: true });
  });

  it("LlegadaApi no trae costos y `etapa` va en null hasta 08h", () => {
    const l = llegadasDe(res, [denim]).llegadas;
    for (const x of l) {
      expect(x.etapa).toBeNull();
      expect(Object.keys(x).some((k) => /costo|precio|soles|monto/.test(k))).toBe(false);
    }
  });
});

// ─── R-20: lo posible no suma (desde 08j, solo con el interruptor «Incluir compras sin OC» apagado; P-1 en flujo.sin-oc) ───

describe("R-20 con el interruptor apagado (08j): los posibles no cambian ninguna cifra firme", () => {
  const sinPosibles = (f: FilaCalculada) => {
    const { posibles_por_mes, posibles, ...resto } = f;
    void posibles_por_mes;
    void posibles;
    return resto;
  };

  it("con y sin borradores: mismas filas, misma proyección (S_m, imi_m, C_m, X_m, señales), «En camino», «Por confirmar» y totales", () => {
    const con = flujo(true, false);
    const sin = flujo(false, false);
    expect(con.filas.map(sinPosibles)).toEqual(sin.filas.map(sinPosibles));
    const { posibles: p1, ...totalesCon } = con.totales;
    const { posibles: p2, ...totalesSin } = sin.totales;
    expect(totalesCon).toEqual(totalesSin);
    expect(p2.every((x) => x === 0)).toBe(true);
    expect(p1.reduce((a, x) => a + x, 0)).toBe(70);
    expect(con.por_confirmar).toEqual(sin.por_confirmar);
    expect(con.fuera_de_horizonte).toBe(sin.fuera_de_horizonte);
    const { posibles: s1, ...serieCon } = aTotalesApi(con.totales);
    const { posibles: s2, ...serieSin } = aTotalesApi(sin.totales);
    expect(serieCon).toEqual(serieSin);
    expect(s1?.[4]).toBe(70); // ene-2027 = periodos[4] (k' = set-2026)
    expect(s2?.every((x) => x === 0)).toBe(true);
  });

  it("los posibles se ven aparte: `posibles_por_mes` y `resumen.posibles` de la fila, y la serie del detalle", () => {
    const res = flujo();
    const denim = filaDe(res, claveDenim);
    expect(denim.posibles_por_mes[res.periodos.indexOf("2027-01") - 1]).toBe(70);
    const detalle = aFilaDetalleApi(denim, res, { nodos: {}, agrupaciones: {}, responsables: {}, marcas: {} });
    expect(detalle.resumen.posibles).toBe(70);
    expect(detalle.posibles_por_mes.find((m) => m.periodo === "2027-01")?.unidades).toBe(70);
    expect(detalle.posibles_por_mes).toHaveLength(res.periodos.length - 1);
    // sin llegadas armadas, el detalle las trae vacías y el alias `entregas` intacto
    expect(detalle.llegadas).toEqual([]);
    expect(detalle.entregas.length).toBe(denim.entregas.length);
    // sin borradores, `posibles` no viaja en el resumen (compacto)
    expect("posibles" in aFilaDetalleApi(filaDe(flujo(false), claveDenim), flujo(false), { nodos: {}, agrupaciones: {}, responsables: {}, marcas: {} }).resumen).toBe(false);
  });

  it("emitir la OC (borrador → confirmada) lo pasa de posible a firme y entonces sí cambia «En camino»", () => {
    const r = registros();
    const confirmado: RegistrosCompras = { ...r, compras: r.compras.map((c) => (c.id === id("4", 106) ? { ...c, estado: "confirmada" as const } : c)) };
    const antes = filaDe(flujo(), claveDenim);
    const despues = filaDe(calcularFlujo(entrada({ compras: confirmado, cerrada: { filas: cerradaDeFila({ gml: NODO_M8.urbano, agr: AGR_M8.reconocido, demanda: DEMANDA_CASO1 }), version_metodo: 5, huella_flujo: "h", periodo_referencia: { desde: "2025-10", hasta: "2026-09" } }, stock: mapaDeStock(stockMes(K_PRIMA, [{ gml: NODO_M8.urbano, agr: AGR_M8.reconocido, cd: 400, tiendas: 300, venta: 1410 }])) })), claveDenim);
    const enCamino = (f: FilaCalculada) => f.proyeccion.meses.reduce((a, m) => a + m.ingresos, 0);
    expect(enCamino(despues) - enCamino(antes)).toBe(70);
    expect(despues.posibles_por_mes.reduce((a, x) => a + x, 0)).toBe(0);
  });

  it("VERSION_METODO_FLUJO subió a 8 (6 = 07k: la demanda sale de la proyección viva y las filas llevan sellos; 7 = 08h: la entrada guardada gana `compras[].etapa`; 8 = 08j: las compras sin OC suman según `incluye_sin_oc`)", () => {
    expect(VERSION_METODO_FLUJO).toBe(8);
  });
});

// ─── R-25: quién ve qué ───

describe("R-25: el comprador ve solo las filas de sus GM; gerente de compras, planner y admin, todas (regla de presentación)", () => {
  const filas = [
    { clave: "denim", genero_id: GEN.hombre, mundo_id: MUN.urbano },
    { clave: "polo", genero_id: GEN.hombre, mundo_id: MUN.casual },
    { clave: "sandalia", genero_id: GEN.mujer, mundo_id: MUN.casual },
  ];
  const mias = new Set([`${GEN.hombre}|${MUN.urbano}`]);
  const esMia = (f: (typeof filas)[number]) => mias.has(`${f.genero_id}|${f.mundo_id}`);

  it("comprador con GM: solo las suyas y cuántas quedan ocultas", () => {
    const r = filasVisiblesPorRol(filas, { rol: "comprador", tiene_gm: true }, esMia);
    expect(r.visibles.map((f) => f.clave)).toEqual(["denim"]);
    expect(r.ocultas).toBe(2);
    expect(r.sin_gm).toBe(false);
  });

  it("comprador sin GM: ninguna, con `sin_gm`", () => {
    const r = filasVisiblesPorRol(filas, { rol: "comprador", tiene_gm: false }, esMia);
    expect(r).toEqual({ visibles: [], ocultas: 3, sin_gm: true });
  });

  it.each(["gerente_compras", "planner", "admin"] as const)("%s: todas, sin ocultas (tenga o no GM)", (rol) => {
    for (const tiene_gm of [true, false]) {
      const r = filasVisiblesPorRol(filas, { rol, tiene_gm }, esMia);
      expect(r.visibles.map((f) => f.clave)).toEqual(["denim", "polo", "sandalia"]);
      expect(r.ocultas).toBe(0);
      expect(r.sin_gm).toBe(false);
    }
  });

  it("el cuadre del comprador se hace con SUS filas: cuadra igual", () => {
    const res = flujo();
    const visibles = filasVisiblesPorRol([filaDe(res, claveDenim), filaDe(res, clavePolo)], { rol: "comprador", tiene_gm: true }, (f) => f.gml_id === NODO_M8.urbano).visibles;
    const r = llegadasDe(res, visibles);
    expect(r.llegadas.every((x) => x.gml_id === NODO_M8.urbano)).toBe(true);
    expect(r.cuadre).toMatchObject({ en_camino_totales: 860, por_confirmar_totales: 100, cuadra: true });
  });

  it("el detalle de una fila oculta trae `entregas` vacío, igual que `llegadas` (decisión 297)", () => {
    const res = flujo();
    const denim = filaDe(res, claveDenim);
    const nombres = { nodos: {}, agrupaciones: {}, responsables: {}, marcas: {} };
    const oculta = aFilaDetalleApi(denim, res, nombres, { llegadas: [], totales: llegadasDe(res, []).totales, cuadre: llegadasDe(res, []).cuadre, ocultas: true });
    expect(oculta.llegadas_ocultas).toBe(true);
    expect(oculta.entregas).toEqual([]);
    expect(oculta.llegadas).toEqual([]);
    // la matriz se sigue viendo igual
    expect(oculta.meses).toEqual(aFilaDetalleApi(denim, res, nombres).meses);
  });
});

// ─── Orden por defecto ───

describe("orden por defecto: fecha de llegada ascendente, luego el orden del recorrido, luego la compra", () => {
  const ll = (fecha: string, estado: EstadoLlegada, numero: string, sufijo = ""): LlegadaApi =>
    ({ id: `${numero}${sufijo}`, fecha_llegada: fecha, estado, numero }) as LlegadaApi;

  it("compararLlegadas", () => {
    const desordenadas = [
      ll("2026-12", "oc_sin_embarque", "C-2"),
      ll("2026-11", "en_transito", "C-9"),
      ll("2026-11", "negociacion", "C-5"),
      ll("2026-11", "en_transito", "C-1"),
      ll("2026-10", "recibida", "C-3"),
      ll("2026-11", "en_transito", "C-1", "b"),
    ];
    expect([...desordenadas].sort(compararLlegadas).map((x) => x.id)).toEqual(["C-3", "C-5", "C-1", "C-1b", "C-9", "C-2"]);
  });

  it("armarLlegadas devuelve las llegadas ya ordenadas", () => {
    const res = flujo();
    const { llegadas } = llegadasDe(res, [filaDe(res, claveDenim), filaDe(res, clavePolo)]);
    const ordenadas = [...llegadas].sort(compararLlegadas);
    expect(llegadas.map((x) => x.id)).toEqual(ordenadas.map((x) => x.id));
    expect(llegadas[0].fecha_llegada <= llegadas[llegadas.length - 1].fecha_llegada).toBe(true);
    // ids únicos
    expect(new Set(llegadas.map((x) => x.id)).size).toBe(llegadas.length);
  });
});

describe("sin fila: lotes sin GML según quién pregunta y qué filtró (hallazgos de qa y seguridad)", () => {
  const G = "g-1";
  const M = "m-1";
  const L = "l-1";

  it("quien ve solo sus GM (comprador) nunca recibe un lote sin GML, con o sin filtro y con cualquier alcance", () => {
    for (const filtro of [{}, { genero_id: G }, { genero_id: G, mundo_id: M, linea_id: L }]) {
      for (const alcance of [null, {}, { generos: [G] }]) expect(sinFilaEnAlcance(alcance, filtro, true)).toBeNull();
    }
  });

  it("sin filtro de nodo entra sin rótulo; con filtro, el alcance decide: excluye, lo nombra o no se sabe («de toda la red»)", () => {
    expect(sinFilaEnAlcance(null, {}, false)).toEqual({ de_toda_la_red: false });
    expect(sinFilaEnAlcance({ generos: ["otro"] }, { genero_id: G }, false)).toBeNull();
    expect(sinFilaEnAlcance({ generos: [G], mundos: ["otro"] }, { genero_id: G, mundo_id: M }, false)).toBeNull();
    expect(sinFilaEnAlcance({ generos: [G, "otro"] }, { genero_id: G }, false)).toEqual({ de_toda_la_red: false });
    expect(sinFilaEnAlcance({ generos: [G], mundos: [M] }, { genero_id: G, mundo_id: M }, false)).toEqual({ de_toda_la_red: false });
    // el alcance admite el filtro pero no lo nombra en todos los niveles: no se sabe si cae en el grupo
    expect(sinFilaEnAlcance(null, { genero_id: G }, false)).toEqual({ de_toda_la_red: true });
    expect(sinFilaEnAlcance({ generos: [G] }, { genero_id: G, mundo_id: M }, false)).toEqual({ de_toda_la_red: true });
  });

  it("los totales separan lo «de toda la red» (incluido en firmes, posibles y lotes) y no lo emiten si no hay", () => {
    const parte = (linea: string, unidades: number, firme: boolean, red: boolean) => ({
      compra_id: "c",
      compra_numero: "C-1",
      linea_id: linea,
      entrega_id: `e-${linea}`,
      periodo: "2026-11",
      unidades,
      motivo: "sin_reparto" as const,
      gml_id: null,
      firme,
      de_toda_la_red: red,
    });
    const base = { k_prima: K_PRIMA, hasta: "2027-03", hoy: "2026-10-15", filas: [], registros: { lineas: [], entregas: [], recepciones: [] }, agrupadores: { embarques: [], paquetes: [], asignaciones: [] }, incluir: { recibidas: false, canceladas: false }, nombres: NOMBRES };
    const con = armarLlegadas({ ...base, sin_fila: [parte("a", 40, true, true), parte("b", 25, false, true), parte("c", 10, true, false)] });
    expect(con.totales.sin_fila).toEqual({ firmes: 50, posibles: 25, lotes: 3, de_toda_la_red: { firmes: 40, posibles: 25, lotes: 2 } });
    const sin = armarLlegadas({ ...base, sin_fila: [parte("c", 10, true, false)] });
    expect(sin.totales.sin_fila).toEqual({ firmes: 10, posibles: 0, lotes: 1 });
  });
});

describe("llegadasVacias: un objeto nuevo en cada llamada (hallazgo de qa: el vacío compartido se podía mutar)", () => {
  it("mutar uno no cambia el siguiente", () => {
    const a = llegadasVacias();
    a.totales.por_estado.negociacion = 99;
    a.totales.sin_fila.firmes = 5;
    a.llegadas.push({} as LlegadaApi);
    const b = llegadasVacias();
    expect(b.llegadas).toEqual([]);
    expect(b.totales.por_estado.negociacion).toBe(0);
    expect(b.totales.sin_fila).toEqual({ firmes: 0, posibles: 0, lotes: 0 });
    expect(b.cuadre).toEqual({ en_camino_totales: 0, por_confirmar_totales: 0, posibles_totales: 0, cuadra: true });
  });
});
