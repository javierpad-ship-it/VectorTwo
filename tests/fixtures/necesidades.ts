import type { CompraRegistro, EntregaRegistro, LineaRegistro } from "@/lib/compras/tipos";
import { claveDeFila } from "@/lib/flujo/filas";
import { calcularFlujo, type EntradaCalculoFlujo, type NombresFlujo, type RegistrosCompras } from "@/lib/flujo/modelo";
import type { FlujoCalculado } from "@/lib/flujo/servicio";
import type { EntradaNecesidad, ParametrosNecesidad } from "@/lib/necesidades/calculo";
import { extenderDemanda } from "@/lib/flujo/imi";
import { TEMPORADAS_DEFECTO } from "@/lib/marcas-barrer/tipos-api";
import type { RegistroProyeccion } from "@/lib/necesidades/insumos";
import type { FuenteCompras } from "@/lib/proyeccion/viva-reglas";
import { AGR_M8, EQ, NODO_M8, cerradaDeFila, entrada, mapaDeStock, stockMes } from "../flujo.soporte";
import { GEN, LIN, MUN } from "../intercompany.fixture";
import { LIN_M8 } from "../compras.fixture";
import { VERSION_METODO_MIN_M8 } from "@/lib/proyeccion/tipos-api";

/**
 * Fixtures sintéticos de Necesidades de compra (ficha 08l, §5.3). Números redondos inventados: ninguno es un dato de Lukers. Salvo que se diga
 * otra cosa, la reposición es 3, el objetivo 6, la ventana va de j0 a la última columna, `iPrimer = 0` y no hay llegadas.
 */

// ─── Cálculo (F-A … F-I, F-7) ───

/** `n` meses con el mismo valor. */
export const constante = (n: number, v: number): number[] => Array.from({ length: n }, () => v);

/** Una entrada de `calcularNecesidad` con la venta dada (la extra repite el último valor salvo que se pase) y sin llegadas. */
export function entradaCalc(p: { stock: number; venta: readonly number[]; extra?: [number, number, number]; llegadas?: number[]; reposicion_ic?: number[]; ajuste?: number[] }): EntradaNecesidad {
  const ultimo = p.venta[p.venta.length - 1] ?? 0;
  return {
    stock_ini: p.stock,
    llegadas: p.llegadas ?? [],
    reposicion_ic: p.reposicion_ic ?? [],
    venta: p.venta,
    venta_extra: p.extra ?? [ultimo, ultimo, ultimo],
    ...(p.ajuste ? { ajuste: p.ajuste } : {}),
  };
}

/** Parámetros por defecto de §5.3 sobre `n` columnas. */
export const parametrosCalc = (n: number, op: Partial<ParametrosNecesidad> = {}): ParametrosNecesidad => ({ objetivo: 6, reposicion: 3, iDesde: 0, iHasta: n - 1, iPrimer: 0, ...op });

/** F-A: stock 1,000; venta 400 en j0 y 300 desde j1; 9 columnas. */
export const F_A = entradaCalc({ stock: 1000, venta: [400, ...constante(8, 300)] });
/** F-H: stock 1,175; venta 300 constante. */
export const F_H = entradaCalc({ stock: 1175, venta: constante(9, 300) });
/** F-B: stock 100; venta 500 en j0 y 200 después; 6 columnas. */
export const F_B = entradaCalc({ stock: 100, venta: [500, ...constante(5, 200)] });
/** F-C: stock 300; venta 100 constante (con `iPrimer = 2`). */
export const F_C = entradaCalc({ stock: 300, venta: constante(9, 100) });
/** F-D: stock 50; venta 0 en todo. */
export const F_D = entradaCalc({ stock: 50, venta: constante(9, 0) });
/** F-L: stock 100; venta 300 en j0 y 0 después. */
export const F_L = entradaCalc({ stock: 100, venta: [300, ...constante(8, 0)] });
/** F-G: stock 0; venta 0 en j0 y 1 después (con objetivo 6.5). */
export const F_G = entradaCalc({ stock: 0, venta: [0, ...constante(8, 1)] });
/** F-I: F-A con ajuste +600 en j0. */
export const F_I = { ...F_A, ajuste: [600] };
/** F-7: 13 columnas de dic a dic, con venta distinta por mes (diciembre 1, enero 2, …). */
export const F_7_VENTA = Array.from({ length: 13 }, (_, i) => (i + 1) * 10);

// ─── Temporada (ficha 08l2, §5.4: F-S, F-T1 … F-T8) ───

/** Verano con los valores por defecto: inicio oct (Parámetros del Flujo) y fin abr (fuera, de may a sep). */
export const VERANO = { inicio: 10, fin: 4 } as const;
/** Invierno con los valores por defecto: inicio abr y fin sep (fuera, de oct a mar). */
export const INVIERNO = { inicio: 4, fin: 9 } as const;

/**
 * Una entrada de `calcularNecesidad` con la venta extendida a 12 meses (`extenderDemanda`, como la vista) y, si se pasa, el rango de temporada.
 */
export function entradaTemp(p: {
  stock: number;
  venta: readonly number[];
  temporada?: { inicio: number; fin: number } | null;
  llegadas?: number[];
  reposicion_ic?: number[];
  ajuste?: number[];
}): EntradaNecesidad {
  return {
    stock_ini: p.stock,
    llegadas: p.llegadas ?? [],
    reposicion_ic: p.reposicion_ic ?? [],
    venta: p.venta,
    venta_extra: extenderDemanda(p.venta, true).slice(p.venta.length),
    ...(p.ajuste ? { ajuste: p.ajuste } : {}),
    ...(p.temporada !== undefined ? { temporada: p.temporada } : {}),
  };
}

/** Los supuestos de §5.4: objetivo 6, reposición 3, objetivo fuera de temporada 5, toda la ventana con `iPrimer = 0`. */
export const parametrosTemp = (n: number, mes0: number, op: Partial<ParametrosNecesidad> = {}): ParametrosNecesidad => ({ ...parametrosCalc(n), mes0, objetivo_fuera: 5, ...op });

/** F-S: todo el año; stock 1,800; venta 300 constante; 12 columnas (diente de sierra 6 → 3, R40). */
export const F_S = entradaTemp({ stock: 1800, venta: constante(12, 300) });
/** Venta de F-T1 de ene a dic (una línea de verano). */
export const VENTA_T1 = [600, 600, 450, 300, 60, 30, 30, 30, 60, 300, 450, 600];
/** F-T1: verano, `mes0 = 1`, stock 1,500. */
export const F_T1 = entradaTemp({ stock: 1500, venta: VENTA_T1, temporada: VERANO });
/** F-T2: verano, `mes0 = 1`, stock 600, llegada con OC de 1,500 en mar. */
export const F_T2 = entradaTemp({ stock: 600, venta: [500, 500, 500, 500, 50, 50, 50, 50, 50, 200, 300, 400], temporada: VERANO, llegadas: [0, 0, 1500] });
/** F-T3: verano, `mes0 = 3` (mar), stock 500 (con `iPrimer = 1`). */
export const F_T3 = entradaTemp({ stock: 500, venta: [300, 400, 0, 0, 0, 0, 0, 100, 200, 300, 300, 300], temporada: VERANO });
/** F-T4: invierno, `mes0 = 12` (dic), 14 columnas, stock 100 (ventana ene–jul, `iDesde = 1`, `iHasta = 7`, `iPrimer = 2`). */
export const F_T4 = entradaTemp({ stock: 100, venta: [40, 40, 40, 60, 300, 500, 600, 600, 450, 200, 60, 40, 40, 40], temporada: INVIERNO });
/** F-T5: F-T1 con ajuste −300 en feb y reposición intercompany +200 en mar. */
export const F_T5 = entradaTemp({ stock: 1500, venta: VENTA_T1, temporada: VERANO, ajuste: [0, -300], reposicion_ic: [0, 0, 200] });
/** F-T7: F-T1 con el verano agotado en marzo. */
export const F_T7 = entradaTemp({ stock: 1500, venta: VENTA_T1, temporada: { inicio: 10, fin: 3 } });

/**
 * F-T9: verano, `mes0 = 4` (abr, el mes de fin), stock 100, venta abr 300 y may 30 (con `iPrimer = 1`). Abr empieza en la columna 0 con base
 * −200: quiebre (R37) y NO «cubre hasta el fin» (R38 mira la base, no el stock final con piso en 0).
 */
export const F_T9 = entradaTemp({ stock: 100, venta: [300, 30, 30, 30, 30, 30, 300, 450, 600, 600, 600, 450], temporada: VERANO });

/** Las temporadas globales por defecto (decisión 31), para los `FlujoCalculado` sintéticos. */
export const TEMPORADAS_FLUJO = TEMPORADAS_DEFECTO;

/** Generador congruencial con semilla fija (las propiedades I-1 a I-4 son reproducibles). */
export function aleatorio(semilla: number): () => number {
  let s = semilla >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

// ─── Flujo sintético (F-J, F-M) ───

export const T1 = "00000000-0000-4000-8000-00000000d101";
export const PROYECCION_ID = "00000000-0000-4000-8000-00000000d201";

/** Los nombres que el servicio usa del catálogo del Flujo. */
export const NOMBRES: NombresFlujo = {
  nodos: {
    [NODO_M8.camisa]: { genero_id: GEN.hombre, mundo_id: MUN.formal, linea_id: LIN.camisa, genero: "HOMBRE", mundo: "FORMAL", linea: "CAMISA", equivalencia: null, nivel: "GMLE" },
    [EQ.larga]: { genero_id: GEN.hombre, mundo_id: MUN.formal, linea_id: LIN.camisa, genero: "HOMBRE", mundo: "FORMAL", linea: "CAMISA", equivalencia: "MANGA LARGA", nivel: "GMLE" },
    [EQ.corta]: { genero_id: GEN.hombre, mundo_id: MUN.formal, linea_id: LIN.camisa, genero: "HOMBRE", mundo: "FORMAL", linea: "CAMISA", equivalencia: "MANGA CORTA", nivel: "GMLE" },
    [NODO_M8.urbano]: { genero_id: GEN.hombre, mundo_id: MUN.urbano, linea_id: LIN.denim, genero: "HOMBRE", mundo: "URBANO", linea: "DENIM", equivalencia: null, nivel: "GML" },
    [NODO_M8.polo]: { genero_id: GEN.hombre, mundo_id: MUN.casual, linea_id: LIN.polo, genero: "HOMBRE", mundo: "CASUAL", linea: "POLO", equivalencia: null, nivel: "GML" },
    [NODO_M8.sandalia]: { genero_id: GEN.mujer, mundo_id: MUN.casual, linea_id: LIN_M8.sandalia, genero: "MUJER", mundo: "CASUAL", linea: "SANDALIA", equivalencia: null, nivel: "GML" },
  },
  agrupaciones: { [AGR_M8.reconocido]: "RECONOCIDO", [AGR_M8.premium]: "PREMIUM", [AGR_M8.valor]: "VALOR" },
  responsables: {},
  marcas: {},
};

const compraBase = (id: string, numero: string, estado: CompraRegistro["estado"]): CompraRegistro => ({
  id,
  numero,
  proveedor_id: "00000000-0000-4000-8000-00000000d301",
  proveedor_nombre: "Proveedor Sintético",
  origen: "comprador",
  estado,
  fecha_compra: "2026-08-01",
  moneda: "PEN",
  cancelada_at: null,
  revision: 1,
});

const linea = (id: string, compraId: string, gml: string, eq: string | null, agr: string, unidades: number): LineaRegistro => ({
  id,
  compra_id: compraId,
  tipo: "especifica",
  genero_mundo_linea_id: gml,
  equivalencia_id: eq,
  marca_id: null,
  agrupacion_marca_id: agr,
  tallas: "ambas",
  unidades,
  unidades_recibidas: 0,
  unidades_canceladas: 0,
  costo_unitario: null,
  destino: "cd",
  tienda_id: null,
  alcance: {},
  activo: true,
});

const entregaDe = (id: string, lineaId: string, periodo: string, unidades: number): EntregaRegistro => ({ id, linea_id: lineaId, periodo, unidades, origen: "manual" });

/**
 * Compras de F-J: una vencida con OC para DENIM (ago-2026: cae en j0), un borrador para CAMISA › MANGA LARGA (dic-2026) y una con OC para
 * CAMISA › MANGA CORTA (feb-2027).
 */
export function comprasFJ(): RegistrosCompras {
  const c = { vencida: "00000000-0000-4000-8000-00000000e401", borrador: "00000000-0000-4000-8000-00000000e402", corta: "00000000-0000-4000-8000-00000000e403" };
  const l = { vencida: "00000000-0000-4000-8000-00000000e501", borrador: "00000000-0000-4000-8000-00000000e502", corta: "00000000-0000-4000-8000-00000000e503" };
  return {
    compras: [compraBase(c.vencida, "C-900001", "confirmada"), compraBase(c.borrador, "C-900002", "borrador"), compraBase(c.corta, "C-900003", "confirmada")],
    lineas: [
      linea(l.vencida, c.vencida, NODO_M8.urbano, null, AGR_M8.reconocido, 120),
      linea(l.borrador, c.borrador, NODO_M8.camisa, EQ.larga, AGR_M8.reconocido, 60),
      linea(l.corta, c.corta, NODO_M8.camisa, EQ.corta, AGR_M8.reconocido, 90),
    ],
    entregas: [entregaDe("00000000-0000-4000-8000-00000000e601", l.vencida, "2026-08", 120), entregaDe("00000000-0000-4000-8000-00000000e602", l.borrador, "2026-12", 60), entregaDe("00000000-0000-4000-8000-00000000e603", l.corta, "2027-02", 90)],
    repartos: [],
    recepciones: [],
  };
}

/** Meses del horizonte de `flujo.soporte` (oct-2026 a dic-2027): 15. */
export const N_HORIZONTE = 15;

/**
 * Registros de F-J y F-M (cadena y tienda, 2026 y 2027): CAMISA › MANGA LARGA 100/mes (y su tienda T1, 10/mes), CAMISA › MANGA CORTA 50/mes,
 * DENIM 200/mes, POLO × PREMIUM sin curva (1,200 sin meses) y SANDALIA × VALOR toda en cero (una GMLam vacía). Con `pendiente2027`, el
 * registro de cadena de MANGA LARGA de 2027 lleva el sello `sin_decidir`.
 */
export function registrosFJ(op: { pendiente2027?: boolean } = {}): RegistroProyeccion[] {
  const larga = cerradaDeFila({ gml: NODO_M8.camisa, eq: EQ.larga, agr: AGR_M8.reconocido, demanda: constante(N_HORIZONTE, 100) }).map((r) => ({
    ...r,
    sin_decidir: op.pendiente2027 === true && r.anio === 2027,
  }));
  return [
    ...larga,
    ...cerradaDeFila({ gml: NODO_M8.camisa, eq: EQ.larga, agr: AGR_M8.reconocido, tienda: T1, demanda: constante(N_HORIZONTE, 10) }),
    ...cerradaDeFila({ gml: NODO_M8.camisa, eq: EQ.corta, agr: AGR_M8.reconocido, demanda: constante(N_HORIZONTE, 50) }).map((r) => ({ ...r, sin_decidir: false })),
    ...cerradaDeFila({ gml: NODO_M8.urbano, agr: AGR_M8.reconocido, demanda: constante(N_HORIZONTE, 200) }).map((r) => ({ ...r, sin_decidir: false })),
    ...cerradaDeFila({ gml: NODO_M8.polo, agr: AGR_M8.premium, demanda: constante(N_HORIZONTE, 0), sinMeses: true, total: 1200 }).map((r) => ({ ...r, sin_decidir: false })),
    ...cerradaDeFila({ gml: NODO_M8.sandalia, agr: AGR_M8.valor, demanda: constante(N_HORIZONTE, 0) }).map((r) => ({ ...r, sin_decidir: false })),
  ];
}

/** Stock de `k'` (set-2026) de F-J: MANGA LARGA 300 en CD y 100 en tiendas, MANGA CORTA 150, DENIM 500 y POLO 80. */
export const stockFJ = () =>
  mapaDeStock(
    stockMes("2026-09", [
      { gml: NODO_M8.camisa, eq: EQ.larga, agr: AGR_M8.reconocido, cd: 300, tiendas: 100 },
      { gml: NODO_M8.camisa, eq: EQ.corta, agr: AGR_M8.reconocido, cd: 150 },
      { gml: NODO_M8.urbano, agr: AGR_M8.reconocido, cd: 500 },
      { gml: NODO_M8.polo, agr: AGR_M8.premium, cd: 80 },
    ]),
  );

/** La entrada de `calcularFlujo` de F-J. */
export function entradaFJ(op: { pendiente2027?: boolean; incluye_sin_oc?: boolean; extra?: Partial<EntradaCalculoFlujo> } = {}): EntradaCalculoFlujo {
  return entrada({
    cerrada: { filas: registrosFJ(op), version_metodo: VERSION_METODO_MIN_M8, huella_flujo: "h", periodo_referencia: { desde: "2025-10", hasta: "2026-09" } },
    stock: stockFJ(),
    compras: comprasFJ(),
    incluye_sin_oc: op.incluye_sin_oc ?? true,
    ...op.extra,
  });
}

/** Claves de las GMLam de F-J. */
export const GMLAM = {
  camisa: `${NODO_M8.camisa}|${AGR_M8.reconocido}`,
  denim: `${NODO_M8.urbano}|${AGR_M8.reconocido}`,
  polo: `${NODO_M8.polo}|${AGR_M8.premium}`,
  sandalia: `${NODO_M8.sandalia}|${AGR_M8.valor}`,
};

export const claveFila = (gml: string, eq: string | null, agr: string) => claveDeFila({ gml_id: gml, equivalencia_id: eq, agrupacion_marca_id: agr });

/**
 * Un `FlujoCalculado` sintético con lo que leen Necesidades y las llegadas: el resultado REAL de `calcularFlujo` sobre `e`, la cerrada (registros,
 * fuente y revisión), los nombres, el árbol con los códigos de género y las asignaciones. Lo demás no se usa.
 */
export function flujoSintetico(
  e: EntradaCalculoFlujo,
  op: { fuente?: FuenteCompras; revision?: number | null; asignaciones?: { genero_id: string; mundo_id: string; perfil_id: string }[]; huella?: string } = {},
): FlujoCalculado {
  const resultado = calcularFlujo(e);
  const generos = [
    { id: GEN.hombre, codigo: "H", nombre: "HOMBRE", activo: true },
    { id: GEN.mujer, codigo: "M", nombre: "MUJER", activo: true },
  ];
  const sintetico = {
    huella: op.huella ?? "huella-sintetica",
    k_prima: e.reloj.k_prima,
    plan: { horizonte: e.horizonte },
    cerrada: {
      proyeccion: { id: PROYECCION_ID, nombre: "Viva sintética", updated_at: "2026-10-01T00:00:00.000Z", hasta_periodo: "2026-09" },
      filas: e.cerrada.filas,
      fuente: op.fuente ?? "viva",
      revision: op.revision === undefined ? 7 : op.revision,
    },
    parametros: { meses_tarjeta: 6, temporadas: TEMPORADAS_DEFECTO },
    configuracion: {
      nodos: e.nodos,
      nombres: NOMBRES,
      gml: { arbol: { generos } },
      asignaciones: op.asignaciones ?? [],
      resolver: e.resolver,
    },
    entrada: e,
    resultado,
    por_clave: new Map(resultado.filas.map((f) => [f.clave, f])),
  };
  return sintetico as unknown as FlujoCalculado;
}
