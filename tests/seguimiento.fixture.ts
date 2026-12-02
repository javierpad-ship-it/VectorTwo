import type { BloquesAnioApi, TiendaBloqueApi } from "@/lib/proyeccion/tipos-api";
import { UMBRAL_AVANCE } from "@/lib/proyeccion/tipos-api";
import type { CatalogoNodos, FilaPlan, ReferenciaPlan, TiendaMaestra, TiendaPlan, VentaSeguimiento } from "@/lib/seguimiento/tipos-api";

/**
 * Fixture SINTÉTICO del seguimiento mensual (ficha 07i, §6). Marcas, líneas, tiendas, fechas y unidades inventadas; nada de Lukers.
 *
 * Caso SG-A (§6.1): referencia «Cierre sep 2026» (`k = 9`), publicados hasta noviembre → `W = {oct, nov}`. GML H · Urbano · Polos con tres filas
 * (A1 y A2 de las mismas, A3 de R511, tienda nueva desde el 15-10-2025 con rampa plana y no comparable), H · Urbano · Casacas (poco volumen),
 * M · Urbano · Jeans (plan corto con alerta) y M · Urbano · Shorts (plan corto bajo el mínimo de u). T09 vende fuera del plan.
 *
 * La venta se guarda como hechos por tienda × mes y `ventaDe` la agrupa como lo hace `venta_seguimiento` (modo lista con el grupo "m" o modo detalle).
 */

const id = (prefijo: string, n: number) => `${prefijo}-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const Y = 2026;
export const K = 9;
export const K_PRIMA = "2026-11";
export const REF = id("60000000", 1);
export const REF_ARCHIVADA = id("60000000", 2);
export const EN_TRABAJO = id("60000000", 3);

export const GEN_H = id("10000000", 1);
export const GEN_M = id("10000000", 2);
export const URB = id("20000000", 1);
export const POLOS = id("30000000", 1);
export const CASACAS = id("30000000", 2);
export const JEANS = id("30000000", 3);
export const SHORTS = id("30000000", 4);
/** Líneas del catálogo (`genero_mundo_linea.linea_id`, lo que lee Proyección en `linea=`): distintas del id del GML. */
export const LINEA_POLOS = id("31000000", 1);
export const LINEA_CASACAS = id("31000000", 2);
export const LINEA_JEANS = id("31000000", 3);
export const LINEA_SHORTS = id("31000000", 4);
export const LINEA_DE_GML: ReadonlyMap<string, string> = new Map([
  [POLOS, LINEA_POLOS],
  [CASACAS, LINEA_CASACAS],
  [JEANS, LINEA_JEANS],
  [SHORTS, LINEA_SHORTS],
]);
export const ALFA = id("40000000", 1);
export const BETA = id("40000000", 2);
export const GAMMA = id("40000000", 3);
export const T01 = id("50000000", 1);
export const T02 = id("50000000", 2);
export const T09 = id("50000000", 9);
export const R511 = id("50000000", 11);
export const TB = id("50000000", 12);

/** §6.1: la misma curva para todas las filas (suma 1). */
export const CURVA = [0.06, 0.06, 0.07, 0.07, 0.08, 0.08, 0.09, 0.1, 0.1, 0.1, 0.09, 0.1];
export const UNOS = Array.from({ length: 12 }, () => 1);

export const CATALOGO: CatalogoNodos = {
  gml: new Map([
    [POLOS, { genero_id: GEN_H, mundo_id: URB, linea: "Polos" }],
    [CASACAS, { genero_id: GEN_H, mundo_id: URB, linea: "Casacas" }],
    [JEANS, { genero_id: GEN_M, mundo_id: URB, linea: "Jeans" }],
    [SHORTS, { genero_id: GEN_M, mundo_id: URB, linea: "Shorts" }],
  ]),
  genero: new Map([
    [GEN_H, "H"],
    [GEN_M, "M"],
  ]),
  mundo: new Map([[URB, "Urbano"]]),
  agrupacionMarca: new Map([
    [ALFA, "AM Alfa"],
    [BETA, "AM Beta"],
    [GAMMA, "AM Gamma"],
  ]),
};

export const TIENDAS: TiendaMaestra[] = [
  { id: T01, codigo: "T01", nombre: "Tienda Uno", fecha_apertura: "2015-03-01", fecha_cierre: null },
  { id: T02, codigo: "T02", nombre: "Tienda Dos", fecha_apertura: "2016-05-01", fecha_cierre: null },
  { id: T09, codigo: "T09", nombre: "Tienda Nueve", fecha_apertura: "2014-01-01", fecha_cierre: null },
  { id: R511, codigo: "R511", nombre: "Tienda Nueva", fecha_apertura: "2025-10-15", fecha_cierre: null },
];

const bloque = (t: TiendaMaestra, subbloque?: "nuevas_anterior" | "aperturas"): TiendaBloqueApi => ({
  tienda_id: t.id,
  codigo: t.codigo,
  nombre: t.nombre,
  fecha_apertura: t.fecha_apertura,
  fecha_cierre: t.fecha_cierre,
  motivo: "sintético",
  clave: t.codigo,
  ...(subbloque ? { subbloque } : {}),
});
const tienda = (x: string) => TIENDAS.find((t) => t.id === x) as TiendaMaestra;

export const BLOQUES: BloquesAnioApi = { mismas: [bloque(tienda(T01)), bloque(tienda(T02))], nuevas: [bloque(tienda(R511), "nuevas_anterior")], cierres: [], fuera: [bloque(tienda(T09))] };

/** Doce meses: los nueve reales de enero a septiembre y el reparto de M7 de octubre a diciembre. */
const meses = (eneSep: number[], octNovDic: [number, number, number]) => [...eneSep, ...octNovDic];

export function fila(a: { n: number; gml: string; am: string; tienda?: string | null; meses: number[]; decidido?: number | null; propuesto?: number; bloque?: string; subbloque?: string | null; metodo?: string; curva?: number[] | null; phi?: number[] }): FilaPlan {
  const total = a.meses.reduce((s, x) => s + x, 0);
  const tiendaId = a.tienda ?? null;
  return {
    id: id("70000000", a.n),
    clave: `${tiendaId ? `t|${tiendaId}` : "b"}|${a.gml}||${a.am}`,
    tienda_id: tiendaId,
    gml_id: a.gml,
    equivalencia_id: null,
    agrupacion_marca_id: a.am,
    curva: a.curva === undefined ? CURVA : a.curva,
    phi: a.phi ?? UNOS,
    registro: {
      bloque: a.bloque ?? (tiendaId ? "nuevas" : "mismas"),
      subbloque: a.subbloque ?? (tiendaId ? "nuevas_anterior" : null),
      vendido: a.meses.slice(0, K).reduce((s, x) => s + x, 0),
      propuesto: a.propuesto ?? total,
      decidido: a.decidido === undefined ? total : a.decidido,
      metodo: a.metodo ?? (tiendaId ? "avance_propio" : "avance"),
      meses: a.meses,
      origen_meses: a.meses.map((_, i) => (i < K ? "real" : "proyectado")),
    },
  };
}

/** Las filas del caso SG-A (§6.1) y de las variantes de §6.3 que van en el caso base (Jeans y Shorts). */
export function filasSGA(): FilaPlan[] {
  return [
    fila({ n: 1, gml: POLOS, am: ALFA, meses: meses([76, 76, 89, 89, 101, 101, 114, 127, 127], [207, 186, 207]) }),
    fila({ n: 2, gml: POLOS, am: BETA, meses: meses([34, 34, 39, 39, 45, 45, 51, 56, 57], [55, 50, 55]) }),
    fila({ n: 3, gml: POLOS, am: ALFA, tienda: R511, meses: meses([5, 5, 6, 6, 7, 7, 8, 8, 8], [11, 9, 10]) }),
    fila({ n: 4, gml: CASACAS, am: ALFA, meses: meses([90, 90, 106, 106, 121, 121, 136, 152, 162], [150, 132, 150]) }),
    fila({ n: 5, gml: JEANS, am: ALFA, meses: meses([670, 670, 780, 780, 890, 890, 1000, 1100, 1254], [1050, 950, 1000]) }),
    fila({ n: 6, gml: SHORTS, am: BETA, meses: meses([330, 330, 385, 385, 440, 440, 495, 550, 606], [520, 480, 500]) }),
  ];
}

export const TIENDAS_PLAN: TiendaPlan[] = [{ tienda_id: R511, bloque: "nuevas", subbloque: "nuevas_anterior", fecha_usada: "2025-10-15", rampa: [1, 1, 1] }];

export function referenciaSGA(cambios: Partial<ReferenciaPlan> = {}): ReferenciaPlan {
  return { id: REF, anio: Y, k: K, umbralAvance: UMBRAL_AVANCE, bloques: BLOQUES, filas: filasSGA(), tiendas: TIENDAS_PLAN, ...cambios };
}

/** Un hecho de venta publicada: tienda × mes (de la ventana) × clave, con lo vendido ese mes en `Y` y en `Y−1`. */
export type Hecho = { tienda: string; gml: string; eq?: string | null; am: string; mes: number; u: number; ant: number };

export function hechosSGA(): Hecho[] {
  const h = (tienda: string, gml: string, am: string, oct: [number, number], nov: [number, number]): Hecho[] => [
    { tienda, gml, am, mes: 10, u: oct[0], ant: oct[1] },
    { tienda, gml, am, mes: 11, u: nov[0], ant: nov[1] },
  ];
  return [
    // Polos: A1 = 245 (230), A2 = 95 (100), A3 en R511 = 26 (15, no comparable), T09 fuera del plan = 12.
    ...h(T01, POLOS, ALFA, [75, 70], [70, 60]),
    ...h(T02, POLOS, ALFA, [50, 50], [50, 50]),
    ...h(T01, POLOS, BETA, [25, 30], [25, 25]),
    ...h(T02, POLOS, BETA, [20, 20], [25, 25]),
    ...h(R511, POLOS, ALFA, [12, 5], [14, 10]),
    ...h(T09, POLOS, ALFA, [6, 5], [6, 5]),
    // Casacas = 300 (280).
    ...h(T01, CASACAS, ALFA, [80, 75], [80, 75]),
    ...h(T02, CASACAS, ALFA, [70, 65], [70, 65]),
    // Jeans = 2 180 (2 000).
    ...h(T01, JEANS, ALFA, [600, 550], [600, 550]),
    ...h(T02, JEANS, ALFA, [490, 450], [490, 450]),
    // Shorts = 1 080 (1 000).
    ...h(T01, SHORTS, BETA, [300, 280], [300, 280]),
    ...h(T02, SHORTS, BETA, [240, 220], [240, 220]),
  ];
}

/**
 * Lo que devolvería `venta_seguimiento` con estos hechos: con `tiendasMismas` (lista) esas tiendas se suman en el grupo "m"; sin ellas (detalle) cada
 * tienda va sola. `porMes` = un valor por mes (detalle). Orden y diccionarios como la función SQL.
 */
export function ventaDe(hechos: readonly Hecho[], o: { tiendasMismas: readonly string[] | null; gmlIds?: readonly string[] | null; porMes?: boolean; cargas?: Record<string, string> }): VentaSeguimiento {
  const mismas = new Set(o.tiendasMismas ?? []);
  const sumas = new Map<string, { clave: [string, string | null, string]; g: string; mes: number; u: number; ant: number }>();
  for (const x of hechos) {
    if (o.gmlIds && !o.gmlIds.includes(x.gml)) continue;
    const g = mismas.has(x.tienda) ? "m" : x.tienda;
    const mes = o.porMes ? x.mes : 0;
    const k = `${x.gml}|${x.eq ?? ""}|${x.am}|${g}|${mes}`;
    const s = sumas.get(k) ?? { clave: [x.gml, x.eq ?? null, x.am] as [string, string | null, string], g, mes, u: 0, ant: 0 };
    s.u += x.u;
    s.ant += x.ant;
    sumas.set(k, s);
  }
  const filas = [...sumas.values()].filter((s) => s.u !== 0 || s.ant !== 0);
  const claves = [...new Map(filas.map((s) => [s.clave.join("|"), s.clave])).values()].sort((a, b) => a.join("|").localeCompare(b.join("|")));
  const grupos = [...new Set(filas.map((s) => s.g))].sort((a, b) => (a === "m" ? -1 : b === "m" ? 1 : a < b ? -1 : a > b ? 1 : 0));
  const ic = new Map(claves.map((c, i) => [c.join("|"), i]));
  const ig = new Map(grupos.map((g, i) => [g, i]));
  const u = filas
    .map((s) => [ic.get(s.clave.join("|")) as number, ig.get(s.g) as number, s.mes, s.u, s.ant] as [number, number, number, number, number])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return { cargas: o.cargas ?? { "2025-10": "c-2510", "2025-11": "c-2511", "2026-10": "c-2610", "2026-11": "c-2611" }, claves, grupos, u };
}

/** Publicados de enero de 2025 a `hasta` (`aaaa-mm`). */
export function publicadosHasta(hasta: string): Set<string> {
  const s = new Set<string>();
  for (let a = 2025; a <= Number(hasta.slice(0, 4)); a++) for (let m = 1; m <= 12; m++) {
    const p = `${a}-${String(m).padStart(2, "0")}`;
    if (p <= hasta) s.add(p);
  }
  return s;
}

/** Caso SG-B (§6.2): curva de §6.1, `φ = 0,8` en junio, julio y agosto. */
export const PHI_INVIERNO = [1, 1, 1, 1, 1, 0.8, 0.8, 0.8, 1, 1, 1, 1];
export const SERIE_B1 = [60, 60, 70, 70, 80, 80, 90, 100, 100, 0, 0, 0];
/** B2: tienda «T-B», apertura 01-02-2026, subbloque `aperturas`, rampa 2 · 1,5 · 1,2, `φ = 1`. */
export const SERIE_B2 = [0, 130, 100, 80, 80, 80, 90, 100, 100, 0, 0, 0];
export const APERTURA_B2 = "2026-02-01";
export const RAMPA_B2 = [2, 1.5, 1.2];
