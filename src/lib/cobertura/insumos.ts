import type { EstadoCompra } from "@/lib/compras/tipos";
import { ESTADOS_COMPRA_POSIBLES } from "@/lib/flujo/tipos";
import { formatearDecimal } from "@/lib/formato";
import { mesCorto } from "@/lib/mesa/avisos";
import { mezclaMundos } from "@/lib/mesa/laminas";
import { sumarMesMesa } from "@/lib/mesa/stock";
import type { EstadoLamina } from "@/lib/mesa/tipos-api";
import { COLUMNAS_SI_SE_RECORTA, TOPE_COLUMNAS, VERSION_METODO_COBERTURA } from "./parametros";
import {
  acumularMeses,
  aDispersas,
  fuenteVacia,
  ordenarAgrupaciones,
  PASOS_DE_GRUPO,
  repartirVenta,
  sumarFuente,
  type AgrupacionMaestro,
  type FuentePeso,
} from "./reparto";
import type {
  AgrupacionCoberturaApi,
  AvisoCoberturaApi,
  CodigoAvisoLinea,
  CoberturaApi,
  FuenteSiguiente,
  GmlLineaApi,
  GrupoCobertura,
  InfantilCoberturaApi,
  LineaCoberturaApi,
  ParametrosCoberturaApi,
  ParteAgrupacionApi,
  Serie,
} from "./tipos-api";

/**
 * Insumos de la cobertura de líneas (ficha 16 §5.1 a §5.5 y §5.9). PURO (sin base ni reloj): el servicio lee y entrega aquí lo leído; esto arma, por
 * lámina, el stock de `k'`, las llegadas por serie y mes, la venta por mes, la curva, el ajuste de Infantil, los avisos y los cuadres. `end`, `avg` e
 * IMI NO se calculan aquí: son de `calculo.ts` (la misma función en el servidor y en el navegador).
 *
 * «Posible» se decide con `ESTADOS_COMPRA_POSIBLES` del Flujo sobre el estado de la COMPRA (`estado_compra`), nunca con el estado logístico.
 */

/**
 * La venta por mes viaja redondeada a una décima (QA de 0.33.0: con 300 láminas la respuesta pasaba de 400 KB por los decimales largos). Una
 * diferencia es de a lo sumo 0.05 u por mes; los cálculos internos (orden, cuadres, ajuste de Infantil) usan el valor sin redondear.
 */
export const aDecima = (x: number): number => Math.round(x * 10) / 10;

// ─── §5.1 Corte, año de la mesa y horizonte (R-1) ───

export type AnioMesa = { anio: number; origen: CoberturaApi["anio_origen"] };

/**
 * `Y`: el parámetro si lo hay; si no, `año(k')` SOLO si la mesa de ese año tiene corrida de Claudio (la de referencia de la mesa: la vigente o, en un
 * mes nuevo, la última motor del año) y al menos una aprobación vigente; si no, el anterior. Una corrida exploratoria al publicar enero no mueve el
 * tablero al año siguiente con todo «sin plan». Desvío de la ficha (T1): la ficha pide corrida VIGENTE (`k'` de hoy), pero entonces, al publicar
 * diciembre y hasta recalcular Claudio, Inicio saltaría al año anterior con la grilla vacía; con la de referencia sigue en el año, con el aviso
 * `corrida_desactualizada`.
 */
export function anioDeMesa(e: { kPrima: string; anioParametro: number | null; corridaDelAnio: boolean; aprobacionesVigentes: number }): AnioMesa {
  if (e.anioParametro !== null) return { anio: e.anioParametro, origen: "parametro" };
  const a = Number(e.kPrima.slice(0, 4));
  if (e.corridaDelAnio && e.aprobacionesVigentes > 0) return { anio: a, origen: "derivado" };
  return { anio: a - 1, origen: "anterior" };
}

export type Horizonte = { meses: string[]; recortada: boolean };

/** `k'+1 … dic(Y+1)`; si pasa de 15 meses, los 13 siguientes al corte (`recortada`). Vacío si `k' ≥ dic(Y+1)`. */
export function horizonteCobertura(kPrima: string, anio: number): Horizonte {
  const hasta = `${anio + 1}-12`;
  const meses: string[] = [];
  for (let m = sumarMesMesa(kPrima, 1); m <= hasta; m = sumarMesMesa(m, 1)) meses.push(m);
  if (meses.length > TOPE_COLUMNAS) return { meses: meses.slice(0, COLUMNAS_SI_SE_RECORTA), recortada: true };
  return { meses, recortada: false };
}

// ─── §5.3 Curva de Y+1 (R-3) ───

/** Doce pesos que suman 1, o `null` si el total no es positivo. */
export function curvaNormalizada(meses12: readonly number[]): number[] | null {
  const total = meses12.reduce((s, x) => s + (Number.isFinite(x) ? x : 0), 0);
  if (!(total > 0)) return null;
  return Array.from({ length: 12 }, (_, i) => (Number.isFinite(meses12[i]) ? meses12[i] : 0) / total);
}

export const CURVA_PLANA: readonly number[] = Array.from({ length: 12 }, () => 1 / 12);

/** Σ mes a mes de los registros de unos GML (de `porGml`, doce valores por GML). */
export function sumarMeses(porGml: ReadonlyMap<string, readonly number[]> | null, gmlIds: readonly string[]): number[] {
  const s = Array.from({ length: 12 }, () => 0);
  if (!porGml) return s;
  for (const g of gmlIds) {
    const m = porGml.get(g);
    if (!m) continue;
    for (let i = 0; i < 12; i++) s[i] += Number(m[i] ?? 0) || 0;
  }
  return s;
}

// ─── §5.2 Venta por mes (R-2) ───

const calendario = (mes: string): number => Number(mes.slice(5, 7)) - 1;

/**
 * Venta de la grilla y `venta_extra`:
 *   - meses de `Y`: `resto_Y = max(0, cierre − vendido)` repartido con los meses de `Y` de la proyección (normalizados sobre esos meses); si suman 0,
 *     con la curva de `Y+1` de esos meses de calendario; si también, en partes iguales. Sin cierre, 0.
 *   - meses de `Y+1`: `total_siguiente × curva[mes de calendario]`. Sin total, 0.
 *   - `venta_extra`: los `mesesPromedio` meses posteriores al último, con la venta del mismo mes de calendario de `Y+1`.
 * Nada se redondea.
 */
export function ventaPorMes(e: {
  meses: readonly string[];
  anio: number;
  cierre: number | null;
  vendido: number;
  totalSiguiente: number | null;
  /** Σ de los meses de `Y` de la proyección para la lámina (doce valores). */
  mesesY: readonly number[];
  curva: readonly number[];
  mesesPromedio: number;
}): { venta: number[]; venta_extra: number[] } {
  const y = String(e.anio);
  const y1 = String(e.anio + 1);
  const venta = e.meses.map(() => 0);
  const enY = e.meses.map((m, i) => (m.startsWith(y) ? i : -1)).filter((i) => i >= 0);
  if (enY.length > 0 && e.cierre !== null) {
    const resto = Math.max(0, e.cierre - e.vendido);
    let pesos = enY.map((i) => Math.max(0, Number(e.mesesY[calendario(e.meses[i])] ?? 0) || 0));
    if (pesos.reduce((s, x) => s + x, 0) <= 0) pesos = enY.map((i) => e.curva[calendario(e.meses[i])] ?? 0);
    if (pesos.reduce((s, x) => s + x, 0) <= 0) pesos = enY.map(() => 1);
    const suma = pesos.reduce((s, x) => s + x, 0);
    enY.forEach((i, j) => (venta[i] = (resto * pesos[j]) / suma));
  }
  const total = e.totalSiguiente ?? 0;
  e.meses.forEach((m, i) => {
    if (m.startsWith(y1)) venta[i] = total * (e.curva[calendario(m)] ?? 0);
  });
  const ultimo = e.meses[e.meses.length - 1];
  const venta_extra: number[] = [];
  for (let j = 1; j <= e.mesesPromedio; j++) venta_extra.push(ultimo ? total * (e.curva[calendario(sumarMesMesa(ultimo, j))] ?? 0) : 0);
  return { venta, venta_extra };
}

// ─── §5.4 Llegadas (R-4) ───

/**
 * Lo que Inicio lee de una entrega pendiente del contexto de stock de la mesa (`CandidataLlegada`). `agrupacion_marca_id` (16c): opcional; solo lo
 * usan las partes por agrupación (sin él, una candidata va a la agrupación «» y sale como «Sin nombre»).
 */
export type CandidataCobertura = {
  gml_id: string;
  periodo: string;
  vencida: boolean;
  pendiente: number;
  estado_compra: EstadoCompra;
  agrupacion_marca_id?: string;
  /**
   * 08o (§5.4): la parte del pendiente asignada a embarques activos (Σ asignaciones de la entrega, en proporción y con tope el pendiente; exacta
   * en los borradores, que no tienen recepciones). Ausente = 0. Solo parte el aviso de posibles vencidas: lo de un embarque se reprograma en
   * «Por cerrar» y lo suelto en Registro.
   */
  en_embarque?: number;
};
/** Una recepción registrada (por mes de recepción). Siempre firme. `agrupacion_marca_id`, como en `CandidataCobertura`. */
export type RecepcionCobertura = { gml_id: string; periodo: string; unidades: number; agrupacion_marca_id?: string };

export const esPosible = (estado: EstadoCompra): boolean => ESTADOS_COMPRA_POSIBLES.includes(estado);

export type LlegadasLamina = {
  serie: Serie;
  vencidas: { firmes: number; posibles: number };
  /** 08o: la parte de `vencidas.posibles` asignada a embarques (`en_embarque`): su aviso enlaza a «Por cerrar»; el resto, a Registro. */
  vencidas_posibles_en_embarque: number;
  fuera: { firmes: number; posibles: number };
};

/**
 * Llegadas de unos GML en la grilla, por serie: la entrega pendiente vencida (`periodo ≤ k'`) suma en el PRIMER mes (y en `vencidas` de su serie);
 * dentro del horizonte, en su mes; después, en `fuera`. Una recepción con `periodo > k'` suma en su mes como firme (el stock publicado aún no la
 * trae); con `≤ k'`, nada (ya está en el stock; así queda también el cierre de 08e). Posible = `ESTADOS_COMPRA_POSIBLES` sobre `estado_compra`.
 */
export function llegadasDeLamina(e: {
  meses: readonly string[];
  kPrima: string;
  gmlIds: ReadonlySet<string> | null;
  candidatas: readonly CandidataCobertura[];
  recepciones: readonly RecepcionCobertura[];
}): LlegadasLamina {
  const n = e.meses.length;
  const indice = new Map(e.meses.map((m, i) => [m, i]));
  const serie: Serie = { firmes: Array.from({ length: n }, () => 0), posibles: Array.from({ length: n }, () => 0) };
  const vencidas = { firmes: 0, posibles: 0 };
  let posiblesEnEmbarque = 0;
  const fuera = { firmes: 0, posibles: 0 };
  const entra = (g: string) => e.gmlIds === null || e.gmlIds.has(g);
  for (const c of e.candidatas) {
    if (!entra(c.gml_id) || !(c.pendiente > 0)) continue;
    const s = esPosible(c.estado_compra) ? "posibles" : "firmes";
    const vencida = c.vencida || c.periodo <= e.kPrima;
    const i = vencida ? (n > 0 ? 0 : -1) : (indice.get(c.periodo) ?? -1);
    if (i < 0) {
      fuera[s] += c.pendiente;
      continue;
    }
    serie[s][i] += c.pendiente;
    if (vencida) vencidas[s] += c.pendiente;
    if (vencida && s === "posibles") posiblesEnEmbarque += Math.min(c.pendiente, Math.max(0, c.en_embarque ?? 0));
  }
  for (const r of e.recepciones) {
    if (!entra(r.gml_id) || r.periodo <= e.kPrima || !(r.unidades > 0)) continue;
    const i = indice.get(r.periodo);
    if (i === undefined) fuera.firmes += r.unidades;
    else serie.firmes[i] += r.unidades;
  }
  return { serie, vencidas, vencidas_posibles_en_embarque: posiblesEnEmbarque, fuera };
}

// ─── §5.5 Ajuste de Infantil (R-5) ───

export type LaminaParaInfantil = { aprobada: boolean; valorAprobado: number | null; claudioConAperturas: number | null };

export type AjusteInfantil = InfantilCoberturaApi & { extremo: boolean };

/**
 * `k = max(0, objetivo − aprobado) ÷ Claudio sin decisión`, solo si el objetivo es del año `Y+1`. «Aprobado» = Σ `d_siguiente.valor` de las láminas
 * con aprobación vigente y estado aprobada o aprobada con cambios (una desactualizada va con las de Claudio). Sin tope; `extremo` si `k` < 0,5, > 2 o 0.
 */
export function ajusteInfantil(e: { objetivo: number | null; objetivoAnio: number | null; anioSiguiente: number; laminas: readonly LaminaParaInfantil[] }): AjusteInfantil {
  let aprobado = 0;
  let claudio = 0;
  for (const l of e.laminas) {
    if (l.aprobada) aprobado += l.valorAprobado ?? 0;
    else claudio += l.claudioConAperturas ?? 0;
  }
  const base = { objetivo: e.objetivo ?? 0, anio: e.objetivoAnio ?? e.anioSiguiente, aprobado, claudio_sin_decision: claudio };
  if (e.objetivo === null) return { ...base, k: null, aplicado: false, motivo: "sin_objetivo", extremo: false };
  if (e.objetivoAnio !== e.anioSiguiente) return { ...base, k: null, aplicado: false, motivo: "otro_anio", extremo: false };
  if (!(claudio > 0)) return { ...base, k: null, aplicado: false, motivo: "sin_claudio", extremo: false };
  const k = Math.max(0, e.objetivo - aprobado) / claudio;
  return { ...base, k, aplicado: true, motivo: null, extremo: k === 0 || k < 0.5 || k > 2 };
}

// ─── §0.3 Mundo y subgénero ───

export const MUNDO_VARIOS = "VARIOS";

/** El mundo de la lámina; VARIOS en «Otras» o si sus GML propios activos son de más de un mundo (los mal clasificados no cuentan). */
export function mundoDeLinea(
  l: { es_otras: boolean; mundo_id: string | null },
  gml: readonly { rol: "propio" | "mal_clasificado"; mundo_id: string; activo: boolean }[],
  nombreMundo: (id: string) => string | null
): { mundo: string; mundo_id: string | null } {
  if (l.es_otras || l.mundo_id === null || mezclaMundos(l.es_otras, gml)) return { mundo: MUNDO_VARIOS, mundo_id: null };
  return { mundo: nombreMundo(l.mundo_id) ?? MUNDO_VARIOS, mundo_id: l.mundo_id };
}

// ─── Armado (§5.9, R-9) ───

export type GeneroCobertura = { id: string; nombre: string; grupo: GrupoCobertura | null; orden: number };

/** Lo que el servicio sabe de una lámina (de `resumenesDeLaminas` con `soloCifras`). */
export type LaminaInsumo = {
  id: string;
  titulo: string;
  genero_id: string;
  mundo_id: string | null;
  es_otras: boolean;
  /** Todos los vínculos activos (propios y mal clasificados): todos suman stock, llegadas y venta. */
  vinculos: readonly { gml_id: string; rol: "propio" | "mal_clasificado" }[];
  estado: EstadoLamina;
  /** De la aprobación vigente (si la hay y tiene sus dos años). */
  aprobacion: { cierre: number; siguiente: number; siguiente_aperturas: number } | null;
  /** Claudio de tiendas actuales con los ajustes guardados (sin aperturas), de la corrida de referencia. */
  claudio: { cierre: number | null; siguiente: number | null };
  /** `final` de cada apertura (ajuste ?? Vector2 de la mesa). */
  aperturas: readonly (number | null)[];
};

export type EntradaCobertura = {
  kPrima: string;
  anio: AnioMesa;
  parametros: ParametrosCoberturaApi;
  generos: readonly GeneroCobertura[];
  mundos: readonly { id: string; nombre: string }[];
  nodos: readonly GmlLineaApi[];
  laminas: readonly LaminaInsumo[];
  /** Venta ene–`k'` por GML en las tiendas del cierre (`real_corte` de la referencia, o el respaldo de 07i). */
  vendidoPorGml: ReadonlyMap<string, number>;
  stock: {
    porGml: ReadonlyMap<string, number>;
    candidatas: readonly CandidataCobertura[];
    recepciones: readonly RecepcionCobertura[];
    sinReparto: { lineas: number; unidades: number };
    sinClave: { lineas: number; unidades: number; stock: number };
    /**
     * 16c: el stock de `k'` por GML × agrupación de marca (Σ por GML = `porGml`). Opcional: SIN él no se arman las partes por agrupación y la
     * respuesta es la de la 0.33.6 (sin `agrupaciones`, `reparto_de_grupo` ni `por_agrupacion`). El servicio siempre lo pasa.
     */
    porGmlAgrupacion?: ReadonlyMap<string, ReadonlyMap<string, number>>;
  };
  /** Meses de la proyección del Flujo por GML (doce valores); `null` = sin proyección. */
  proyeccion: {
    mesesY: ReadonlyMap<string, readonly number[]>;
    mesesSiguiente: ReadonlyMap<string, readonly number[]>;
    /**
     * 16c: los mismos meses abiertos por GML × agrupación de marca, con cada `meses[i]` de cada fila en `max(0, ·)` (el peso del reparto de la venta,
     * R-A2). Opcional; con `stock.porGmlAgrupacion` y sin esto, ningún peso sale de la proyección (pasos 6 y 7 de la cadena).
     */
    porAgrupacion?: { mesesY: ReadonlyMap<string, ReadonlyMap<string, readonly number[]>>; mesesSiguiente: ReadonlyMap<string, ReadonlyMap<string, readonly number[]>> };
  } | null;
  /** 16c: el maestro de agrupaciones de marca; `null` o ausente = no se pudo leer (respaldo «Sin nombre», R-A6). Solo cuenta con `stock.porGmlAgrupacion`. */
  agrupacionesMaestro?: readonly AgrupacionMaestro[] | null;
  hayCorrida: boolean;
  /** La corrida de referencia es de un `k'` anterior al último publicado (en el año en curso de la mesa): hay que recalcular Claudio. */
  corridaDesactualizada: boolean;
  /** Lo vendido salió del respaldo de 07i (venta de seguimiento, a nivel GML y de todas las tiendas). */
  vendidoDeSeguimiento: boolean;
  corrida: CoberturaApi["corrida"];
  proyeccionApi: CoberturaApi["proyeccion"];
  calculadoAt: string;
};

export type Cuadres = {
  stock: { lineas: number; sin_lamina: number; sin_clave: number; total: number; cuadra: boolean };
  llegadas: Record<"firmes" | "posibles", { grilla: number; sin_lamina: number; fuera: number; total: number; cuadra: boolean }>;
  /**
   * 16c, R-A1: Σ de las partes de cada línea = la línea, ANTES de redondear (stock, cada mes de firmes, posibles, venta y venta_extra). `diferencia` es
   * la mayor diferencia absoluta; `sin_peso`, las láminas cuya venta no se pudo repartir (sin ninguna agrupación conocida). Solo con las partes.
   */
  agrupacion?: { diferencia: number; sin_peso: number; cuadra: boolean };
};

const ORDEN_GRUPO: Record<GrupoCobertura, number> = { hombre: 0, mujer: 1, infantil: 2 };
const u = (n: number): string => `${Math.round(n).toLocaleString("es-PE")} u`;
const suma = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);
const cerca = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
const ESTADOS_APROBADA: readonly EstadoLamina[] = ["aprobada", "aprobada_con_cambios"];

/** 08o (§5.4): «N u de compras sin OC emitida en embarques tenían que llegar en meses ya cerrados: reprográmalas en Por cerrar». */
export const textoPosiblesEnEmbarques = (unidades: number): string =>
  `${u(unidades)} de compras sin OC emitida en embarques tenían que llegar en meses ya cerrados: reprográmalas en Por cerrar.`;

/**
 * 08o (QA H4): parte `total` en `[parte, total − parte]` en ENTEROS por el método del resto mayor, para que las dos cifras sumen exactamente
 * `Math.round(total)`. `en_embarque` es proporcional y puede traer decimales: redondear cada aviso por su lado podía dar 1 u de más (50,5 y
 * 49,5 → 51 + 50 = 101 de 100). Primero el piso de cada una; las unidades que faltan van a la de mayor parte decimal (al empatar, a `parte`).
 */
export function repartirEnteros(total: number, parte: number): [number, number] {
  const t = Math.max(0, Math.round(total));
  const a = Math.min(Math.max(0, parte), Math.max(0, total));
  const b = Math.max(0, total - a);
  let ea = Math.floor(a);
  let eb = Math.floor(b);
  let faltan = t - ea - eb;
  const porResto = a - ea >= b - eb ? ["a", "b"] : ["b", "a"];
  for (const k of porResto) {
    if (faltan <= 0) break;
    if (k === "a") ea += 1;
    else eb += 1;
    faltan -= 1;
  }
  return [ea, eb];
}

/** Enlace de las vencidas con OC: Viajes y embarques › Por cerrar (la pantalla lo muestra solo a quien puede cerrar). */
export const ENLACE_POR_CERRAR = "/compras/agrupadores?pestana=por-cerrar";
/** Enlace de las vencidas sin OC: el Registro de compras, donde se mueve la fecha esperada. */
export const ENLACE_REGISTRO = "/compras/registro";

/** El resultado sin nada del usuario (`mia` = `false`, `mis_gm` = `false`): lo que se cachea. */
export function armarCobertura(e: EntradaCobertura): { api: CoberturaApi; cuadres: Cuadres } {
  const p = e.parametros;
  const Y = e.anio.anio;
  const hz = horizonteCobertura(e.kPrima, Y);
  const meses = hz.meses;
  const nodos = new Map(e.nodos.map((x) => [x.id, x]));
  const generos = new Map(e.generos.map((g) => [g.id, g]));
  const nombreMundo = (id: string) => e.mundos.find((m) => m.id === id)?.nombre ?? null;

  // Universo: láminas activas con grupo de pantalla y al menos un GML.
  const laminas = e.laminas.filter((l) => generos.get(l.genero_id)?.grupo && l.vinculos.length > 0);
  const enLaminas = new Set(laminas.flatMap((l) => l.vinculos.map((v) => v.gml_id)));

  type Base = {
    l: LaminaInsumo;
    grupo: GrupoCobertura;
    genero: GeneroCobertura;
    gmlIds: string[];
    mundo: { mundo: string; mundo_id: string | null };
    subtotal: string;
    aprobada: boolean;
    cierre: number | null;
    base: number | null;
    aperturas: number;
    mesesSig: number[];
    /** 16c: la proyección de la lámina por agrupación (Σ de sus GML, cada valor con `max(0, ·)`). */
    fuente: FuentePeso;
  };
  const bases: Base[] = laminas.map((l) => {
    const genero = generos.get(l.genero_id) as GeneroCobertura;
    const grupo = genero.grupo as GrupoCobertura;
    const gmlIds = [...new Set(l.vinculos.map((v) => v.gml_id))].sort();
    const mundo = mundoDeLinea(
      l,
      // Como `armarResumen` de la mesa: los vínculos leídos son los activos.
      l.vinculos.map((v) => ({ rol: v.rol, mundo_id: nodos.get(v.gml_id)?.mundo_id ?? "", activo: true })),
      nombreMundo
    );
    const aprobada = ESTADOS_APROBADA.includes(l.estado) && l.aprobacion !== null;
    const sumaAperturas = l.aperturas.reduce<number>((s, x) => s + (x ?? 0), 0);
    return {
      l,
      grupo,
      genero,
      gmlIds,
      mundo,
      subtotal: [grupo, grupo === "infantil" ? l.genero_id : "", mundo.mundo_id ?? MUNDO_VARIOS].join("|"),
      aprobada,
      cierre: aprobada ? (l.aprobacion?.cierre ?? null) : l.claudio.cierre,
      base: aprobada ? (l.aprobacion?.siguiente ?? null) : l.claudio.siguiente === null ? null : l.claudio.siguiente + sumaAperturas,
      aperturas: aprobada ? (l.aprobacion?.siguiente_aperturas ?? 0) : sumaAperturas,
      mesesSig: sumarMeses(e.proyeccion?.mesesSiguiente ?? null, gmlIds),
      fuente: fuenteDeGml(e.proyeccion?.porAgrupacion ?? null, gmlIds),
    };
  });

  // Ajuste de Infantil.
  const aj = ajusteInfantil({
    objetivo: p.objetivo_infantil,
    objetivoAnio: p.objetivo_infantil_anio,
    anioSiguiente: Y + 1,
    laminas: bases.filter((b) => b.grupo === "infantil").map((b) => ({ aprobada: b.aprobada, valorAprobado: b.aprobada ? b.base : null, claudioConAperturas: b.aprobada ? null : b.base })),
  });

  // Curva de respaldo por subtotal (mismo género o subgénero y mundo).
  const curvaSubtotal = new Map<string, number[] | null>();
  const crudoSubtotal = new Map<string, number[]>();
  for (const b of bases) {
    const c = crudoSubtotal.get(b.subtotal) ?? Array.from({ length: 12 }, () => 0);
    b.mesesSig.forEach((x, i) => (c[i] += x));
    crudoSubtotal.set(b.subtotal, c);
  }
  for (const [k, c] of crudoSubtotal) curvaSubtotal.set(k, curvaNormalizada(c));

  // 16c: partes por agrupación de marca (solo si el servicio pasó el stock por GML × agrupación; sin proyección, todo vacío, R-A7).
  const conPartes = e.stock.porGmlAgrupacion !== undefined;
  const armaPartes = conPartes && e.proyeccion !== null;
  const partes = armaPartes ? prepararPartes(e, bases) : null;
  const partesCrudas = new Map<string, ParteCruda[]>();
  const repartoDeGrupo = new Set<string>();
  let diferenciaPartes = 0;
  let sinPeso = 0;

  const lineas: (LineaCoberturaApi & { _orden: [number, number, string, number, string] })[] = [];
  let sumaFirmes = 0;
  let sumaPosibles = 0;
  let fueraLineas = { firmes: 0, posibles: 0 };
  let stockLineas = 0;
  let vencidasFirmes = 0;
  let vencidasPosibles = 0;
  let vencidasPosiblesEnEmbarque = 0;

  for (const b of bases) {
    const avisos: CodigoAvisoLinea[] = [];
    const propios = b.l.vinculos.filter((v) => v.rol === "propio").map((v) => v.gml_id);
    const gml: GmlLineaApi[] = [...new Set(propios)].sort().map((g) => nodos.get(g) ?? { id: g, genero_id: b.l.genero_id, mundo_id: "", linea_id: "", nombre: g, activo: false });
    if (b.gmlIds.some((g) => nodos.get(g)?.activo === false)) avisos.push("gml_inactivo");
    if (b.l.estado === "desactualizada") avisos.push("aprobacion_desactualizada");

    // Curva.
    let curva: readonly number[];
    let curvaOrigen: LineaCoberturaApi["curva_origen"];
    const propia = e.proyeccion ? curvaNormalizada(b.mesesSig) : null;
    if (propia) {
      curva = propia;
      curvaOrigen = "proyeccion";
    } else if (e.proyeccion && curvaSubtotal.get(b.subtotal)) {
      curva = curvaSubtotal.get(b.subtotal) as number[];
      curvaOrigen = "grupo";
      avisos.push("curva_de_grupo");
    } else {
      curva = CURVA_PLANA;
      curvaOrigen = "plana";
      if (e.proyeccion) avisos.push("curva_plana");
    }

    // Plan.
    let total = b.base;
    let fuenteSig: FuenteSiguiente = b.base === null ? null : b.aprobada ? "aprobado" : "claudio";
    if (b.grupo === "infantil" && !b.aprobada && aj.aplicado && aj.k !== null && total !== null) {
      total = total * aj.k;
      fuenteSig = "claudio_escalado";
    }
    if (!b.aprobada && b.l.claudio.siguiente !== null && b.l.aperturas.some((x) => x === null)) avisos.push("apertura_sin_valor");
    const vendido = b.gmlIds.reduce((s, g) => s + (e.vendidoPorGml.get(g) ?? 0), 0);
    const hayMesesY = meses.some((m) => m.startsWith(String(Y)));
    if ((hayMesesY && b.cierre === null) || total === null) avisos.push("sin_plan");
    if (hayMesesY && b.cierre !== null && b.cierre < vendido) avisos.push("cierre_menor_que_vendido");
    const v = ventaPorMes({ meses, anio: Y, cierre: b.cierre, vendido, totalSiguiente: total, mesesY: sumarMeses(e.proyeccion?.mesesY ?? null, b.gmlIds), curva, mesesPromedio: p.meses_promedio });

    // Stock y llegadas.
    const stock = b.gmlIds.reduce((s, g) => s + (e.stock.porGml.get(g) ?? 0), 0);
    const ll = llegadasDeLamina({ meses, kPrima: e.kPrima, gmlIds: new Set(b.gmlIds), candidatas: e.stock.candidatas, recepciones: e.stock.recepciones });
    stockLineas += stock;
    sumaFirmes += suma(ll.serie.firmes);
    sumaPosibles += suma(ll.serie.posibles);
    fueraLineas = { firmes: fueraLineas.firmes + ll.fuera.firmes, posibles: fueraLineas.posibles + ll.fuera.posibles };
    vencidasFirmes += ll.vencidas.firmes;
    vencidasPosibles += ll.vencidas.posibles;
    vencidasPosiblesEnEmbarque += ll.vencidas_posibles_en_embarque;

    if (partes) {
      const r = partes.deLamina({ b, meses, Y, venta: v.venta, venta_extra: v.venta_extra });
      if (r.deGrupo) repartoDeGrupo.add(b.l.id);
      if (r.sinPeso) sinPeso += 1;
      diferenciaPartes = Math.max(diferenciaPartes, diferenciaParticion(r.partes, { stock, serie: ll.serie, venta: v.venta, venta_extra: v.venta_extra }));
      partesCrudas.set(b.l.id, r.partes);
    }

    lineas.push({
      lamina_id: b.l.id,
      titulo: b.l.titulo,
      grupo: b.grupo,
      subgenero: b.grupo === "infantil" ? b.genero.nombre : null,
      subgenero_orden: b.grupo === "infantil" ? b.genero.orden : null,
      mundo: b.mundo.mundo,
      mundo_id: b.mundo.mundo_id,
      es_otras: b.l.es_otras,
      gml,
      mia: false,
      responsables: [],
      stock_ini: stock,
      llegadas: ll.serie,
      llegadas_vencidas: ll.vencidas,
      avisos: [...new Set(avisos)],
      aprobada: b.aprobada,
      estado: b.l.estado,
      fuente: { cierre: b.cierre === null ? null : b.aprobada ? "aprobado" : "claudio", siguiente: fuenteSig },
      cierre: b.cierre,
      vendido,
      total_siguiente: total,
      aperturas: b.aperturas,
      venta: v.venta.map(aDecima),
      venta_extra: v.venta_extra.map(aDecima),
      curva_origen: curvaOrigen,
      _orden: [ORDEN_GRUPO[b.grupo], b.grupo === "infantil" ? b.genero.orden : 0, b.mundo.mundo, -suma(v.venta), b.l.titulo],
    });
  }
  lineas.sort((a, b) => {
    const x = a._orden;
    const y = b._orden;
    return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2], "es") || x[3] - y[3] || x[4].localeCompare(y[4], "es") || a.lamina_id.localeCompare(b.lamina_id);
  });

  // Sin lámina (GML de `OTROS` o fuera de toda lámina activa): aparte, sin sumar a ninguna línea (§0.3, pregunta 10).
  let stockSinLamina = 0;
  for (const [g, x] of e.stock.porGml) if (!enLaminas.has(g)) stockSinLamina += x;
  const sinLamina = llegadasDeLamina({
    meses,
    kPrima: e.kPrima,
    gmlIds: null,
    candidatas: e.stock.candidatas.filter((c) => !enLaminas.has(c.gml_id)),
    recepciones: e.stock.recepciones.filter((r) => !enLaminas.has(r.gml_id)),
  });

  // Cuadres (§5.9).
  const totalStock = suma([...e.stock.porGml.values()]) + e.stock.sinClave.stock;
  const total = (s: "firmes" | "posibles") =>
    e.stock.candidatas.filter((c) => c.pendiente > 0 && (s === "posibles") === esPosible(c.estado_compra)).reduce((x, c) => x + c.pendiente, 0) +
    (s === "firmes" ? e.stock.recepciones.filter((r) => r.periodo > e.kPrima && r.unidades > 0).reduce((x, r) => x + r.unidades, 0) : 0);
  const cuadreSerie = (s: "firmes" | "posibles", grilla: number) => {
    const sl = suma(sinLamina.serie[s]);
    const fuera = fueraLineas[s] + sinLamina.fuera[s];
    const t = total(s);
    return { grilla, sin_lamina: sl, fuera, total: t, cuadra: cerca(grilla + sl + fuera, t) };
  };
  const cuadres: Cuadres = {
    stock: { lineas: stockLineas, sin_lamina: stockSinLamina, sin_clave: e.stock.sinClave.stock, total: totalStock, cuadra: cerca(stockLineas + stockSinLamina + e.stock.sinClave.stock, totalStock) },
    llegadas: { firmes: cuadreSerie("firmes", sumaFirmes), posibles: cuadreSerie("posibles", sumaPosibles) },
  };
  if (partes) cuadres.agrupacion = { diferencia: diferenciaPartes, sin_peso: sinPeso, cuadra: diferenciaPartes < 1e-6 && sinPeso === 0 };

  // 16c: las partes viajan redondeadas (R-A5 decide con lo redondeado) y apuntan a `agrupaciones` por índice.
  const sinOrden = lineas.map(({ _orden, ...l }) => {
    void _orden;
    return l;
  });
  let agrupaciones: AgrupacionCoberturaApi[] = [];
  let lineasApi: LineaCoberturaApi[] = sinOrden;
  if (conPartes) {
    const redondeadas = new Map([...partesCrudas].map(([id, ps]) => [id, ps.map(redondearParte).filter(parteConAlgo)]));
    agrupaciones = ordenarAgrupaciones(e.agrupacionesMaestro ?? null, [...redondeadas.values()].flatMap((ps) => ps.map((p) => p.agrupacion)));
    const indice = new Map(agrupaciones.map((a, i) => [a.id, i]));
    lineasApi = sinOrden.map((l) => ({
      ...l,
      por_agrupacion: (redondeadas.get(l.lamina_id) ?? [])
        .map((p): ParteAgrupacionApi => [indice.get(p.agrupacion) ?? -1, p.stock_ini, aDispersas(p.firmes), aDispersas(p.posibles), p.venta, p.venta_extra])
        .sort((a, b) => a[0] - b[0]),
    }));
  }

  // Avisos generales.
  const primerMes = meses[0] ? mesCorto(meses[0]) : "";
  const avisos: AvisoCoberturaApi[] = [];
  if (!e.proyeccion) avisos.push({ codigo: "proyeccion_ausente", texto: "No hay proyección para Compras: la venta de cada mes se reparte en partes iguales." });
  if (e.anio.origen === "anterior") avisos.push({ codigo: "anio_anterior", texto: `La mesa de ${Y + 1} aún no tiene corrida vigente con aprobaciones: se muestra la de ${Y}.` });
  if (hz.recortada && meses.length > 0) avisos.push({ codigo: "grilla_recortada", texto: `La grilla muestra los ${meses.length} meses siguientes al corte, hasta ${mesCorto(meses[meses.length - 1])}.` });
  if (e.corridaDesactualizada) {
    const de = e.corrida ? ` (${mesCorto(e.corrida.k_prima)})` : "";
    const vendido = e.vendidoDeSeguimiento ? " Mientras, lo vendido del año sale de la venta de seguimiento." : "";
    avisos.push({ codigo: "corrida_desactualizada", texto: `La corrida del motor${de} es anterior al último mes publicado (${mesCorto(e.kPrima)}): recalcula el motor en la Mesa.${vendido}` });
  }
  if (vencidasFirmes > 0) avisos.push({ codigo: "vencidas_firmes_al_primer_mes", texto: `${u(vencidasFirmes)} de compras con OC tenían que llegar en meses ya cerrados y se cuentan en ${primerMes}: ciérralas o reprográmalas.`, unidades: vencidasFirmes, enlace: ENLACE_POR_CERRAR });
  // 08o (§5.4, R-12): un aviso por unidad. Lo sin OC emitida asignado a un embarque se reprograma en «Por cerrar»; lo suelto, en Registro.
  // QA H4: en enteros por el resto mayor, para que los dos avisos sumen exactamente el total (`en_embarque` puede traer decimales).
  const [posiblesEnEmbarque, posiblesSueltas] = repartirEnteros(vencidasPosibles, vencidasPosiblesEnEmbarque);
  if (posiblesEnEmbarque > 0)
    avisos.push({ codigo: "vencidas_posibles_en_embarques", texto: textoPosiblesEnEmbarques(posiblesEnEmbarque), unidades: posiblesEnEmbarque, enlace: ENLACE_POR_CERRAR });
  if (posiblesSueltas > 0) avisos.push({ codigo: "vencidas_posibles_al_primer_mes", texto: `${u(posiblesSueltas)} de compras sin OC tenían su llegada esperada en meses ya cerrados y se cuentan en ${primerMes}: mueve la fecha esperada de la compra.`, unidades: posiblesSueltas, enlace: ENLACE_REGISTRO });
  if (stockSinLamina > 0) avisos.push({ codigo: "stock_sin_lamina", texto: `${u(stockSinLamina)} de stock son de GML sin lámina en la mesa (incluido el género OTROS): no suman a ninguna línea.`, unidades: stockSinLamina });
  const porMesSinLamina = sinLamina.serie.firmes.map((f, i) => f + (sinLamina.serie.posibles[i] ?? 0));
  const llegaSinLamina = suma(porMesSinLamina);
  if (llegaSinLamina > 0) avisos.push({ codigo: "llegadas_sin_lamina", texto: `${u(llegaSinLamina)} por llegar son de GML sin lámina en la mesa (incluido el género OTROS): no suman a ninguna línea.`, unidades: llegaSinLamina, por_mes: porMesSinLamina });
  if (e.stock.sinReparto.lineas > 0) avisos.push({ codigo: "sin_reparto", texto: `${u(e.stock.sinReparto.unidades)} de lotes sin reparto guardado no se ubican en ninguna línea.`, unidades: e.stock.sinReparto.unidades });
  if (e.stock.sinClave.lineas > 0 || e.stock.sinClave.stock > 0)
    avisos.push({ codigo: "sin_clave", texto: `Unidades sin agrupación de marca resoluble: ${u(e.stock.sinClave.unidades)} por llegar y ${u(e.stock.sinClave.stock)} de stock, fuera de las líneas.`, unidades: e.stock.sinClave.unidades + e.stock.sinClave.stock });
  const fuera = fueraLineas.firmes + fueraLineas.posibles + sinLamina.fuera.firmes + sinLamina.fuera.posibles;
  if (fuera > 0 && meses.length > 0) avisos.push({ codigo: "llegadas_fuera", texto: `${u(fuera)} llegan después de ${mesCorto(meses[meses.length - 1])} y no entran en la grilla.`, unidades: fuera });
  if (aj.aplicado && aj.extremo && aj.k !== null) {
    const k = formatearDecimal(aj.k, 2); // con punto, como la pantalla (§13, punto 22)
    avisos.push({
      codigo: "k_infantil_extremo",
      texto:
        aj.k === 0
          ? `Lo aprobado en Infantil (${u(aj.aprobado)}) ya alcanza el objetivo de ${u(aj.objetivo)}: las líneas sin decisión quedan con venta 0 (factor ×0).`
          : `El factor de Infantil es ×${k}: objetivo ${u(aj.objetivo)}, aprobado ${u(aj.aprobado)}, motor sin decisión ${u(aj.claudio_sin_decision)}.`,
    });
  }

  const estado: CoberturaApi["estado"] = laminas.length === 0 ? "sin_laminas" : !e.hayCorrida || meses.length === 0 ? "sin_corrida" : "ok";
  const infantil: InfantilCoberturaApi = { objetivo: aj.objetivo, anio: aj.anio, aprobado: aj.aprobado, claudio_sin_decision: aj.claudio_sin_decision, k: aj.k, aplicado: aj.aplicado, motivo: aj.motivo };
  return {
    api: {
      version_metodo: VERSION_METODO_COBERTURA,
      estado,
      anio: Y,
      anio_origen: e.anio.origen,
      k_prima: e.kPrima,
      meses,
      cobertura_hasta: meses[meses.length - 1] ?? e.kPrima,
      parametros: p,
      corrida: e.corrida,
      proyeccion: e.proyeccionApi,
      mis_gm: false,
      responsables: [],
      infantil,
      lineas: lineasApi,
      avisos,
      calculado_at: e.calculadoAt,
      ...(conPartes ? { agrupaciones, reparto_de_grupo: sinOrden.map((l) => l.lamina_id).filter((id) => repartoDeGrupo.has(id)) } : {}),
    },
    cuadres,
  };
}

// ─── 16c: partes por agrupación de marca ───

/** Una parte SIN redondear (o ya redondeada, con `redondearParte`), con el id de su agrupación. */
export type ParteCruda = { agrupacion: string; stock_ini: number; firmes: number[]; posibles: number[]; venta: number[]; venta_extra: number[] };

/** La proyección de unos GML por agrupación, con cada valor en `max(0, ·)` (pasos 1 a 3 de la cadena). */
function fuenteDeGml(
  p: { mesesY: ReadonlyMap<string, ReadonlyMap<string, readonly number[]>>; mesesSiguiente: ReadonlyMap<string, ReadonlyMap<string, readonly number[]>> } | null,
  gmlIds: readonly string[]
): FuentePeso {
  const f = fuenteVacia();
  if (!p) return f;
  for (const g of gmlIds) {
    for (const [ag, m] of p.mesesY.get(g) ?? []) acumularMeses(f.y, ag, m);
    for (const [ag, m] of p.mesesSiguiente.get(g) ?? []) acumularMeses(f.y1, ag, m);
  }
  return f;
}

const agDe = (x: { agrupacion_marca_id?: string }): string => x.agrupacion_marca_id ?? "";

/**
 * Lo que se arma una vez por respuesta para repartir: los subtotales y grupos de pantalla (pasos 4 y 5), las agrupaciones activas (paso 7: las del
 * maestro; sin maestro, todas las que aparecen en los datos) y las candidatas y recepciones por GML. Devuelve la función que parte una lámina.
 */
function prepararPartes(
  e: EntradaCobertura,
  bases: readonly { l: LaminaInsumo; grupo: GrupoCobertura; gmlIds: string[]; subtotal: string; fuente: FuentePeso }[]
) {
  const subtotales = new Map<string, FuentePeso>();
  const grupos = new Map<GrupoCobertura, FuentePeso>();
  for (const b of bases) {
    const s = subtotales.get(b.subtotal) ?? fuenteVacia();
    sumarFuente(s, b.fuente);
    subtotales.set(b.subtotal, s);
    const g = grupos.get(b.grupo) ?? fuenteVacia();
    sumarFuente(g, b.fuente);
    grupos.set(b.grupo, g);
  }
  const porGmlAg = e.stock.porGmlAgrupacion ?? new Map<string, ReadonlyMap<string, number>>();
  const porGml = <T extends { gml_id: string }>(xs: readonly T[]): Map<string, T[]> => {
    const m = new Map<string, T[]>();
    for (const x of xs) {
      const lista = m.get(x.gml_id);
      if (lista) lista.push(x);
      else m.set(x.gml_id, [x]);
    }
    return m;
  };
  const candidatasPorGml = porGml(e.stock.candidatas);
  const recepcionesPorGml = porGml(e.stock.recepciones);

  const enDatos = new Set<string>();
  for (const m of porGmlAg.values()) for (const ag of m.keys()) enDatos.add(ag);
  for (const c of e.stock.candidatas) enDatos.add(agDe(c));
  for (const r of e.stock.recepciones) enDatos.add(agDe(r));
  for (const b of bases) for (const ag of [...b.fuente.y.keys(), ...b.fuente.y1.keys()]) enDatos.add(ag);
  const maestro = e.agrupacionesMaestro ?? null;
  const delMaestro = maestro ? maestro.filter((a) => a.activa).map((a) => a.id) : [];
  // Sin maestro (o sin ninguna activa), partes iguales entre las que aparecen en los datos.
  const activas = (delMaestro.length > 0 ? delMaestro : [...enDatos].filter((ag) => ag !== "")).sort();
  const n = (meses: readonly string[]) => meses.length;

  return {
    deLamina(x: {
      b: { l: LaminaInsumo; grupo: GrupoCobertura; gmlIds: string[]; subtotal: string; fuente: FuentePeso };
      meses: readonly string[];
      Y: number;
      venta: readonly number[];
      venta_extra: readonly number[];
    }): { partes: ParteCruda[]; deGrupo: boolean; sinPeso: boolean } {
      const { b, meses } = x;
      const gml = new Set(b.gmlIds);
      // Stock por agrupación.
      const stock = new Map<string, number>();
      for (const g of b.gmlIds) for (const [ag, u] of porGmlAg.get(g) ?? []) stock.set(ag, (stock.get(ag) ?? 0) + u);
      // Llegadas por agrupación: las mismas candidatas y recepciones de la línea, separadas por su agrupación.
      const cands = b.gmlIds.flatMap((g) => candidatasPorGml.get(g) ?? []);
      const recs = b.gmlIds.flatMap((g) => recepcionesPorGml.get(g) ?? []);
      const agsLlegadas = new Set([...cands.map(agDe), ...recs.map(agDe)]);
      const llegadas = new Map<string, Serie>();
      for (const ag of agsLlegadas) {
        const ll = llegadasDeLamina({ meses, kPrima: e.kPrima, gmlIds: gml, candidatas: cands.filter((c) => agDe(c) === ag), recepciones: recs.filter((r) => agDe(r) === ag) });
        llegadas.set(ag, ll.serie);
      }
      // Paso 6: stock + llegadas (firmes y posibles) por agrupación.
      const stockYLlegadas = new Map<string, number>(stock);
      for (const [ag, s] of llegadas) stockYLlegadas.set(ag, (stockYLlegadas.get(ag) ?? 0) + suma(s.firmes) + suma(s.posibles));
      const v = repartirVenta({
        meses,
        anio: x.Y,
        venta: x.venta,
        venta_extra: x.venta_extra,
        cadena: {
          lamina: b.fuente,
          subtotal: subtotales.get(b.subtotal) ?? fuenteVacia(),
          grupo: grupos.get(b.grupo) ?? fuenteVacia(),
          stockYLlegadas,
          activas,
          leidoY: meses.some((m) => m.startsWith(String(x.Y))),
        },
      });
      const ags = [...new Set([...stock.keys(), ...llegadas.keys(), ...v.porAgrupacion.keys()])].sort();
      const ceros = () => Array.from({ length: n(meses) }, () => 0);
      const partes = ags.map((ag): ParteCruda => {
        const ll = llegadas.get(ag);
        const vv = v.porAgrupacion.get(ag);
        return {
          agrupacion: ag,
          stock_ini: stock.get(ag) ?? 0,
          firmes: ll ? ll.firmes : ceros(),
          posibles: ll ? ll.posibles : ceros(),
          venta: vv ? vv.venta : ceros(),
          venta_extra: vv ? vv.venta_extra : x.venta_extra.map(() => 0),
        };
      });
      return { partes, deGrupo: PASOS_DE_GRUPO.some((p) => v.pasos.has(p)), sinPeso: v.sinPeso };
    },
  };
}

/** R-A1: la mayor diferencia absoluta entre Σ de las partes y la línea (stock y cada mes de firmes, posibles, venta y venta_extra), sin redondear. */
export function diferenciaParticion(partes: readonly ParteCruda[], l: { stock: number; serie: Serie; venta: readonly number[]; venta_extra: readonly number[] }): number {
  let d = Math.abs(partes.reduce((s, p) => s + p.stock_ini, 0) - l.stock);
  const serie = (k: "firmes" | "posibles" | "venta" | "venta_extra", linea: readonly number[]) =>
    linea.forEach((x, i) => (d = Math.max(d, Math.abs(partes.reduce((s, p) => s + (p[k][i] ?? 0), 0) - x))));
  serie("firmes", l.serie.firmes);
  serie("posibles", l.serie.posibles);
  serie("venta", l.venta);
  serie("venta_extra", l.venta_extra);
  return d;
}

/** La venta de la parte a una décima, como la de la línea (stock y llegadas, tal cual). */
export const redondearParte = (p: ParteCruda): ParteCruda => ({ ...p, venta: p.venta.map(aDecima), venta_extra: p.venta_extra.map(aDecima) });

/** R-A5, con los valores ya redondeados: viaja si tiene stock, alguna llegada o alguna venta (incluida `venta_extra`). */
export const parteConAlgo = (p: ParteCruda): boolean =>
  p.stock_ini > 0 || p.firmes.some((x) => x > 0) || p.posibles.some((x) => x > 0) || p.venta.some((x) => x > 0) || p.venta_extra.some((x) => x > 0);
