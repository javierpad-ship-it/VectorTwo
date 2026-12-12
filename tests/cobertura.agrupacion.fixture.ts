import type { CandidataCobertura, EntradaCobertura, LaminaInsumo, RecepcionCobertura } from "@/lib/cobertura/insumos";
import type { AgrupacionMaestro } from "@/lib/cobertura/reparto";
import type { CoberturaApi, GmlLineaApi } from "@/lib/cobertura/tipos-api";
import { entrada, GEN, K, lamina, MUNDO, NODOS } from "./cobertura.fixture";

/**
 * Casos sintéticos de la ficha 16c §6.1 y §12.7 (cifras inventadas, agrupaciones «AG-1» y «AG-2», sin datos reales). Grilla dic-26 … dic-27 (13
 * meses), `meses_promedio` 3, bandas 2 / 4 / 8.
 *
 *   G (Hombre · URBANO, compradora Ana): stock AG-1 3 000 y AG-2 0; venta 500 por mes (dic-26 = cierre − vendido = 500), proyección 50 % / 50 %.
 *   H (Infantil · NIÑAS · URBANO, Ana y Beto; dos GML): stock AG-1 1 500 y AG-2 1 500; venta 500 por mes, 50 % / 50 %.
 *   J (Mujer · FEMENINO, sin comprador): stock 0; venta 100 por mes; proyección 100 % AG-1.
 */

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const AG = { A1: id(701), A2: id(702), A3: id(703), DESCONOCIDA: id(799) };
export const MAESTRO_AG: AgrupacionMaestro[] = [
  { id: AG.A1, nombre: "AG-1", orden: 10, activa: true },
  { id: AG.A2, nombre: "AG-2", orden: 20, activa: true },
  { id: AG.A3, nombre: "AG-3", orden: 30, activa: false },
];
export const ANA = id(601);
export const BETO = id(602);
export const RESPONSABLES = [
  { id: ANA, nombre: "Ana" },
  { id: BETO, nombre: "Beto" },
];

export const GML = { G: id(201), H1: id(202), H2: id(203), J: id(204), L1: id(205), L2: id(206), L3: id(207) };
const nodo = (gml: string, genero: string, mundo: string, nombre: string): GmlLineaApi => ({ id: gml, genero_id: genero, mundo_id: mundo, linea_id: `l-${gml}`, nombre, activo: true });
export const NODOS_AG: GmlLineaApi[] = [
  ...NODOS,
  nodo(GML.G, GEN.H, MUNDO.URBANO, "Polos G"),
  nodo(GML.H1, GEN.NINAS, MUNDO.URBANO, "Vestidos H"),
  nodo(GML.H2, GEN.NINAS, MUNDO.URBANO, "Tops H"),
  nodo(GML.J, GEN.M, MUNDO.FEMENINO, "Blusas J"),
  nodo(GML.L1, GEN.H, MUNDO.CASUAL, "Shorts L"),
  nodo(GML.L2, GEN.H, MUNDO.CASUAL, "Casacas L"),
  nodo(GML.L3, GEN.M, MUNDO.CASUAL, "Faldas L"),
];

export const plano = (u: number): number[] => Array.from({ length: 12 }, () => u);

export const LAM = {
  G: lamina({ id: "g", titulo: "Polos G", genero_id: GEN.H, gml: [GML.G], estado: "pendiente", aprobacion: null, claudio: { cierre: 1500, siguiente: 6000 } }),
  H: lamina({ id: "h", titulo: "Niñas H", genero_id: GEN.NINAS, gml: [GML.H1, GML.H2], estado: "pendiente", aprobacion: null, claudio: { cierre: 1500, siguiente: 6000 } }),
  J: lamina({ id: "j", titulo: "Blusas J", genero_id: GEN.M, mundo_id: MUNDO.FEMENINO, gml: [GML.J], estado: "pendiente", aprobacion: null, claudio: { cierre: 1100, siguiente: 1200 } }),
};

/** `{ gml: { ag: valor } }` → las dos formas de la entrada (suma por GML y abierta por agrupación). */
export function stockDe(x: Record<string, Record<string, number>>): { porGml: Map<string, number>; porGmlAgrupacion: Map<string, Map<string, number>> } {
  const porGml = new Map<string, number>();
  const porGmlAgrupacion = new Map<string, Map<string, number>>();
  for (const [g, ags] of Object.entries(x)) {
    porGml.set(g, Object.values(ags).reduce((s, u) => s + u, 0));
    porGmlAgrupacion.set(g, new Map(Object.entries(ags)));
  }
  return { porGml, porGmlAgrupacion };
}

/** `{ gml: { ag: doce meses } }` → la suma por GML (cruda, como el servicio) y la abierta por agrupación. */
export function mesesDe(x: Record<string, Record<string, number[]>>): { porGml: Map<string, number[]>; porAgrupacion: Map<string, Map<string, number[]>> } {
  const porGml = new Map<string, number[]>();
  const porAgrupacion = new Map<string, Map<string, number[]>>();
  for (const [g, ags] of Object.entries(x)) {
    const s = plano(0);
    for (const m of Object.values(ags)) for (let i = 0; i < 12; i++) s[i] += Number(m[i] ?? 0) || 0;
    porGml.set(g, s);
    porAgrupacion.set(g, new Map(Object.entries(ags)));
  }
  return { porGml, porAgrupacion };
}

export type OpcionesAg = {
  laminas: LaminaInsumo[];
  stock: Record<string, Record<string, number>>;
  /** Meses de `Y+1` por GML × agrupación. */
  y1: Record<string, Record<string, number[]>>;
  /** Meses de `Y` por GML × agrupación (por defecto, los mismos de `y1`). */
  y?: Record<string, Record<string, number[]>>;
  vendido?: Record<string, number>;
  candidatas?: CandidataCobertura[];
  recepciones?: RecepcionCobertura[];
  maestro?: AgrupacionMaestro[] | null;
  /** `null` = sin proyección del Flujo. */
  sinProyeccion?: boolean;
  extra?: Partial<Omit<EntradaCobertura, "laminas">>;
};

/** Una entrada con las partes por agrupación (los campos opcionales de la 16c) sobre `entrada()` de la ficha 16. */
export function entradaAg(o: OpcionesAg): EntradaCobertura {
  const st = stockDe(o.stock);
  const y1 = mesesDe(o.y1);
  const y = mesesDe(o.y ?? o.y1);
  const base = entrada();
  return entrada({
    nodos: NODOS_AG,
    laminas: o.laminas,
    vendidoPorGml: new Map(Object.entries(o.vendido ?? {})),
    stock: { ...base.stock, porGml: st.porGml, porGmlAgrupacion: st.porGmlAgrupacion, candidatas: o.candidatas ?? [], recepciones: o.recepciones ?? [] },
    proyeccion: o.sinProyeccion ? null : { mesesY: y.porGml, mesesSiguiente: y1.porGml, porAgrupacion: { mesesY: y.porAgrupacion, mesesSiguiente: y1.porAgrupacion } },
    agrupacionesMaestro: o.maestro === undefined ? MAESTRO_AG : o.maestro,
    ...o.extra,
  });
}

/** El escenario G, H, J de §12.7. */
export const OPCIONES_GHJ: OpcionesAg = {
  laminas: [LAM.G, LAM.H, LAM.J],
  stock: { [GML.G]: { [AG.A1]: 3000, [AG.A2]: 0 }, [GML.H1]: { [AG.A1]: 1500 }, [GML.H2]: { [AG.A2]: 1500 }, [GML.J]: { [AG.A1]: 0 } },
  y1: { [GML.G]: { [AG.A1]: plano(250), [AG.A2]: plano(250) }, [GML.H1]: { [AG.A1]: plano(250) }, [GML.H2]: { [AG.A2]: plano(250) }, [GML.J]: { [AG.A1]: plano(100) } },
  // dic-26 = cierre − vendido: G 1 500 − 1 000, H 1 500 − 1 000, J 1 100 − 1 000.
  vendido: { [GML.G]: 1000, [GML.H1]: 500, [GML.H2]: 500, [GML.J]: 1000 },
};

/** Los compradores de §12.7 aplicados como lo haría `aplicarResponsables` (G: Ana; H: Ana y Beto; J: ninguno). */
export function conCompradores(api: CoberturaApi): CoberturaApi {
  const de: Record<string, string[]> = { g: [ANA], h: [ANA, BETO], j: [] };
  return { ...api, responsables: RESPONSABLES, lineas: api.lineas.map((l) => ({ ...l, responsables: de[l.lamina_id] ?? [] })) };
}

export { K };
