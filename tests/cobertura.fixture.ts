import type { EntradaCobertura, LaminaInsumo, CandidataCobertura, RecepcionCobertura, GeneroCobertura } from "@/lib/cobertura/insumos";
import { COBERTURA_POR_DEFECTO } from "@/lib/cobertura/parametros";
import type { GmlLineaApi, ParametrosCoberturaApi } from "@/lib/cobertura/tipos-api";

/**
 * Casos sintéticos de la ficha 16 §6.1 (cifras inventadas, sin datos reales). Banda 4–8, promedio 3, `k' = 2026-11`, `Y = 2026`, grilla dic-26 …
 * dic-27 (13 meses).
 *
 *   A (Hombre · URBANO, aprobada): stock 1 000; cierre 5 000, vendido 4 600 ⇒ dic-26 400; 6 000 plano; llega dic-26 300 (100 vencidas de oct) y
 *     mar-27 2 000.
 *   B (Hombre · URBANO): stock 3 000; cierre 2 000, vendido 2 100 ⇒ 0 y `cierre_menor_que_vendido`; 2027 = 0.
 *   C (Mujer · FEMENINO): stock 0; cierre = vendido; 2027 = 0.
 *   D (Hombre · URBANO): stock 1 200; 1 200 con ene 0,25 · feb 0,25 · mar a dic 0,05.
 *   E (Mujer · FEMENINO): stock 10 000; dic-26 100; 1 200 plano.
 *   F (Infantil · NIÑAS · URBANO, desactualizada): aprobada con 9 000 y dos GML; se le agregó un tercero; Claudio con ajustes + aperturas = 10 000.
 */

export const K = "2026-11";
export const Y = 2026;
export const MESES = ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06", "2027-07", "2027-08", "2027-09", "2027-10", "2027-11", "2027-12"];

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const GEN = { H: id(901), M: id(902), NINAS: id(903), NINOS: id(904), OTROS: id(905) };
export const MUNDO = { URBANO: id(801), FEMENINO: id(802), CASUAL: id(803) };
export const GENEROS: GeneroCobertura[] = [
  { id: GEN.H, nombre: "HOMBRE", grupo: "hombre", orden: 0 },
  { id: GEN.M, nombre: "MUJER", grupo: "mujer", orden: 1 },
  { id: GEN.NINAS, nombre: "NIÑAS", grupo: "infantil", orden: 2 },
  { id: GEN.NINOS, nombre: "NIÑOS", grupo: "infantil", orden: 3 },
  { id: GEN.OTROS, nombre: "OTROS", grupo: null, orden: 4 },
];
export const MUNDOS = [
  { id: MUNDO.URBANO, nombre: "URBANO" },
  { id: MUNDO.FEMENINO, nombre: "FEMENINO" },
  { id: MUNDO.CASUAL, nombre: "CASUAL" },
];

/** GML: `gA`, `gB`… uno por lámina; F tiene tres. */
export const G = {
  A: id(101),
  B: id(102),
  C: id(103),
  D: id(104),
  E: id(105),
  F1: id(106),
  F2: id(107),
  F3: id(108),
  OTROS: id(109),
  SUELTO: id(110),
};
const nodo = (gml: string, genero: string, mundo: string, nombre: string, activo = true): GmlLineaApi => ({ id: gml, genero_id: genero, mundo_id: mundo, linea_id: `l-${gml}`, nombre, activo });
export const NODOS: GmlLineaApi[] = [
  nodo(G.A, GEN.H, MUNDO.URBANO, "Polos"),
  nodo(G.B, GEN.H, MUNDO.URBANO, "Casacas"),
  nodo(G.C, GEN.M, MUNDO.FEMENINO, "Blusas"),
  nodo(G.D, GEN.H, MUNDO.URBANO, "Shorts"),
  nodo(G.E, GEN.M, MUNDO.FEMENINO, "Faldas"),
  nodo(G.F1, GEN.NINAS, MUNDO.URBANO, "Vestidos"),
  nodo(G.F2, GEN.NINAS, MUNDO.URBANO, "Leggings"),
  nodo(G.F3, GEN.NINAS, MUNDO.URBANO, "Tops"),
  nodo(G.OTROS, GEN.OTROS, MUNDO.URBANO, "Varios otros"),
  nodo(G.SUELTO, GEN.H, MUNDO.CASUAL, "Bermudas"),
];

const plano = (total: number) => Array.from({ length: 12 }, () => total / 12);
/** Curva de D: ene 0,25 · feb 0,25 · mar a dic 0,05 (de 1 200). */
const estacional = [300, 300, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60];

type Lam = Omit<LaminaInsumo, "vinculos" | "aperturas" | "es_otras" | "mundo_id"> & {
  gml: string[];
  mundo_id?: string | null;
  es_otras?: boolean;
  aperturas?: (number | null)[];
  vinculos?: LaminaInsumo["vinculos"];
};
export const lamina = (l: Lam): LaminaInsumo => ({
  id: l.id,
  titulo: l.titulo,
  genero_id: l.genero_id,
  mundo_id: l.mundo_id === undefined ? MUNDO.URBANO : l.mundo_id,
  es_otras: l.es_otras ?? false,
  vinculos: l.vinculos ?? l.gml.map((g) => ({ gml_id: g, rol: "propio" as const })),
  estado: l.estado,
  aprobacion: l.aprobacion,
  claudio: l.claudio,
  aperturas: l.aperturas ?? [],
});

export const LAMINAS: Record<"A" | "B" | "C" | "D" | "E" | "F", LaminaInsumo> = {
  A: lamina({ id: "a", titulo: "Polos", genero_id: GEN.H, gml: [G.A], estado: "aprobada", aprobacion: { cierre: 5000, siguiente: 6000, siguiente_aperturas: 0 }, claudio: { cierre: 4900, siguiente: 5800 } }),
  B: lamina({ id: "b", titulo: "Casacas", genero_id: GEN.H, gml: [G.B], estado: "pendiente", aprobacion: null, claudio: { cierre: 2000, siguiente: 0 } }),
  C: lamina({ id: "c", titulo: "Blusas", genero_id: GEN.M, mundo_id: MUNDO.FEMENINO, gml: [G.C], estado: "pendiente", aprobacion: null, claudio: { cierre: 1000, siguiente: 0 } }),
  D: lamina({ id: "d", titulo: "Shorts", genero_id: GEN.H, gml: [G.D], estado: "con_ajustes", aprobacion: null, claudio: { cierre: 800, siguiente: 1200 } }),
  E: lamina({ id: "e", titulo: "Faldas", genero_id: GEN.M, mundo_id: MUNDO.FEMENINO, gml: [G.E], estado: "pendiente", aprobacion: null, claudio: { cierre: 1100, siguiente: 1200 } }),
  F: lamina({
    id: "f",
    titulo: "Niñas urbano",
    genero_id: GEN.NINAS,
    gml: [G.F1, G.F2, G.F3],
    estado: "desactualizada",
    aprobacion: { cierre: 7000, siguiente: 9000, siguiente_aperturas: 400 },
    claudio: { cierre: 7500, siguiente: 9500 },
    aperturas: [500],
  }),
};

export const VENDIDO = new Map<string, number>([
  [G.A, 4600],
  [G.B, 2100],
  [G.C, 1000],
  [G.D, 800],
  [G.E, 1000],
  [G.F1, 2500],
  [G.F2, 2500],
  [G.F3, 2500],
]);

export const STOCK = new Map<string, number>([
  [G.A, 1000],
  [G.B, 3000],
  [G.C, 0],
  [G.D, 1200],
  [G.E, 10000],
  [G.F1, 100],
  [G.OTROS, 70],
  [G.SUELTO, 30],
]);

export const cand = (gml: string, periodo: string, pendiente: number, estado: CandidataCobertura["estado_compra"] = "confirmada"): CandidataCobertura => ({
  gml_id: gml,
  periodo,
  vencida: periodo <= K,
  pendiente,
  estado_compra: estado,
});

export const CANDIDATAS: CandidataCobertura[] = [cand(G.A, "2026-10", 100), cand(G.A, "2026-12", 200), cand(G.A, "2027-03", 2000)];
export const RECEPCIONES: RecepcionCobertura[] = [];

/** Meses de 2027 de la proyección del Flujo por GML (A, E planos; D estacional; B y C sin venta). */
export const MESES_SIGUIENTE = new Map<string, number[]>([
  [G.A, plano(6000)],
  [G.D, estacional],
  [G.E, plano(1200)],
  [G.F1, plano(1200)],
]);
/** Meses de 2026: solo importa que diciembre tenga peso. */
export const MESES_Y = new Map<string, number[]>([...STOCK.keys()].map((g) => [g, plano(1200)]));

export function entrada(o: Partial<EntradaCobertura> & { laminas?: LaminaInsumo[]; parametros?: ParametrosCoberturaApi } = {}): EntradaCobertura {
  return {
    kPrima: K,
    anio: { anio: Y, origen: "derivado" },
    parametros: { ...COBERTURA_POR_DEFECTO, objetivo_infantil: null, objetivo_infantil_anio: null },
    generos: GENEROS,
    mundos: MUNDOS,
    nodos: NODOS,
    laminas: Object.values(LAMINAS),
    vendidoPorGml: VENDIDO,
    stock: { porGml: STOCK, candidatas: CANDIDATAS, recepciones: RECEPCIONES, sinReparto: { lineas: 0, unidades: 0 }, sinClave: { lineas: 0, unidades: 0, stock: 0 } },
    proyeccion: { mesesY: MESES_Y, mesesSiguiente: MESES_SIGUIENTE },
    hayCorrida: true,
    corridaDesactualizada: false,
    vendidoDeSeguimiento: false,
    corrida: { id: "corrida", k_prima: K, vigente: true },
    proyeccionApi: { id: "proy", nombre: "Proyección 2026–2027" },
    calculadoAt: "2026-12-11T15:00:00.000Z",
    ...o,
  };
}
