import { bandaDe, etiquetaImi, type Banda } from "@/lib/cobertura/calculo";
import type { BandaImi } from "@/lib/cobertura/tipos-api";
import { diferenciaMeses, sumarMes } from "@/lib/flujo/filas";
import { extenderDemanda } from "@/lib/flujo/imi";
import { formatearDecimal, formatearNumero } from "@/lib/formato";
import {
  escribirFiltrosCompartidos,
  escribirIncluyeSinOc,
  leerFiltrosCompartidos,
  leerIncluyeSinOc,
  type CatalogoFiltros,
  type FiltrosCompartidos,
} from "@/components/compras/filtros-compartidos";
import { calcularNecesidad, EPS, imiDe, type EntradaNecesidad, type Imi, type ResultadoNecesidad } from "./calculo";
import { camposCalculoSchema, LIMITES_NECESIDADES, parametrosCalculoSchema } from "./esquemas";
import { indicesDeVentana, resolverVentana, SEMILLA_PREDETERMINADOS, type Ventana } from "./parametros";
import { mesesFuera, rangoNecesidades, TEMPORADAS_NECESIDADES, type MezclaTemporada, type RangoTemporadaNecesidad, type TemporadaNecesidades } from "./temporada";
import {
  BASES_VENTA,
  ESTADOS_DECISION,
  GRUPOS_NECESIDADES,
  type BaseVenta,
  type CatalogoNecesidadesApi,
  type DecisionAnioApi,
  type Dispersa,
  type EstadoDecisionNecesidades,
  type FilaEntradaApi,
  type GrupoNecesidades,
  type Mes,
  type NecesidadesApi,
  type OrigenDecisionNecesidades,
  type TemporadasConfig,
} from "./tipos-api";

/**
 * Vista de Necesidades de compra (ficha 08l, §4 y R20 a R24): todo lo que la pantalla calcula en el navegador, PURO (sin React, sin red, sin
 * reloj). La cuenta de cada GMLam es `calcularNecesidad` (`calculo.ts`) tal cual; aquí solo se arman sus entradas, se filtra, se agrupa, se
 * suman subtotales y KPIs (una sola fórmula para la tabla, las tarjetas y el gráfico) y se escriben los textos y la geometría del gráfico.
 *
 * Las fechas de pantalla (`instantePantalla`) NO van aquí: las pinta la pantalla (UX 7, R-3).
 */

// ─── Textos fijos ───

export const TITULO_NECESIDADES = "Necesidades de compra";
export const AYUDA_IMI_3 =
  "Stock al final del mes dividido por el promedio de venta de los tres meses siguientes. No es el IMI del Flujo, que usa 12 meses. Inicio también usa 3 meses, pero por lámina y con su propia venta: las cifras no tienen por qué coincidir.";
export const AYUDA_REPOSICION =
  "Si el IMI del mes queda por debajo de este valor (estrictamente menor), se sugiere una llegada en ese mes para volver al objetivo. Entre una llegada y la siguiente no se pide nada: el IMI baja desde el objetivo hasta este punto y recién ahí se vuelve a comprar. Puede ser igual al objetivo: entonces se repone cada vez que baja.";
/** 08l2 (§4.2): lo que la ayuda de la reposición agrega para las líneas de temporada. */
export const AYUDA_REPOSICION_TEMPORADA =
  "Las líneas de temporada siguen la misma regla: en temporada, en el último tramo solo se pide lo que falta hasta el fin; fuera de temporada, con el IMI objetivo fuera de temporada y su venta baja.";
/** 08l2 (R31): con horizonte corto la venta extendida cicla y no corresponde a su mes calendario. */
export const AVISO_HORIZONTE_CORTO_TEMPORADA = "Con menos de 12 meses de horizonte, las líneas de temporada se calculan como de todo el año.";
/** 08l2 (§4.1): el resumen del bloque con «Agotar» encendido y el horizonte corto de R31. */
export const RESUMEN_TEMPORADA_HORIZONTE_CORTO = "Líneas de temporada: no se agotan (horizonte de menos de 12 meses)";
/** 08l2 (§4.1): con «Agotar» apagado. */
export const TEXTO_SIN_AGOTAR = "Las líneas de temporada se calculan como las de todo el año.";
export const AYUDA_PRIMER_MES =
  "Antes de este mes ya no llega una compra nueva. Si una línea cae por debajo de la reposición dentro de la ventana y antes de este mes, queda marcada como quiebre sin solución.";
export const AYUDA_OBJETIVO = "Cuando una línea repone, la llegada sugerida la deja con este IMI a 3 meses al cierre del mes.";
export const AVISO_VENTANA_AJUSTADA = "Ajustamos la ventana a los meses del Flujo.";
export const AVISO_VENTANA_PREDETERMINADA = "La ventana del enlace quedaba fuera de los meses del Flujo: se usan los predeterminados.";
export const TEXTO_RECALCULANDO = "Recalculando…";
export const TEXTO_SIN_SUGERIDO = "Con estos parámetros no hay nada que sugerir";

export const ETIQUETA_BASE: Record<BaseVenta, string> = {
  decidido_o_propuesto: "Decidido, o si no hay, propuesto",
  solo_decididas: "Solo decididas",
};

export const ETIQUETA_DECISION: Record<EstadoDecisionNecesidades, string> = { decidida: "Decidida", pendiente: "Pendiente", sin_proyeccion: "Sin proyección" };
export const TONO_DECISION: Record<EstadoDecisionNecesidades, "exito" | "aviso" | "neutro"> = { decidida: "exito", pendiente: "aviso", sin_proyeccion: "neutro" };
export const ETIQUETA_ORIGEN: Record<OrigenDecisionNecesidades, string> = { manual: "manual", propuesta: "propuesta", escalada: "escalada", mixto: "mixto" };

/** Los grupos en el orden de la pantalla (R23: lo que no es Hombre, Mujer ni Infantil es «Otros»). */
export const GRUPOS_VISTA: readonly { id: GrupoNecesidades; label: string }[] = [
  { id: "hombre", label: "Hombre" },
  { id: "mujer", label: "Mujer" },
  { id: "infantil", label: "Infantil" },
  { id: "otros", label: "Otros" },
];
export const etiquetaGrupo = (g: GrupoNecesidades): string => GRUPOS_VISTA.find((x) => x.id === g)?.label ?? "Otros";

/** 08l2: las temporadas en el orden de la pantalla (filtro, agrupación y chip). */
export const ETIQUETA_TEMPORADA: Record<TemporadaNecesidades, string> = { verano: "Verano", invierno: "Invierno", todo: "Todo el año" };
/** 08l2: el tono del chip de temporada (el texto siempre dice cuál es: el color nunca va solo). */
export const TONO_TEMPORADA: Record<TemporadaNecesidades, "aviso" | "marca" | "neutro"> = { verano: "aviso", invierno: "marca", todo: "neutro" };
export const TEMPORADAS_VISTA: readonly { id: TemporadaNecesidades; label: string }[] = TEMPORADAS_NECESIDADES.map((id) => ({ id, label: ETIQUETA_TEMPORADA[id] }));

// ─── Formato ───

const unidades = (n: number): string => formatearNumero(Math.round(n) || 0);
/** `1,200 u`. */
export const unidadesU = (n: number): string => `${unidades(n)} u`;
/** Un parámetro con un decimal: `6.0`. */
export const decimal1 = (n: number): string => formatearDecimal(n, 1);
/** El IMI de una celda: un decimal, «sin venta», «—» o «99+» (`etiquetaImi` de cobertura, la misma regla que Inicio). */
export const textoImi = (imi: Imi): string => etiquetaImi(imi);

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"] as const;
/** Un mes del año (1–12) → `abr`. */
export const nombreMesNumero = (m: number): string => MESES[m - 1] ?? String(m);
/** Los doce meses para los selectores de fin de temporada. */
export const OPCIONES_MES_ANIO: readonly { valor: number; nombre: string }[] = MESES.map((nombre, i) => ({ valor: i + 1, nombre }));
/** `2027-02` → `feb`. */
export const nombreMesCorto = (m: Mes): string => MESES[Number(m.slice(5, 7)) - 1] ?? m;
/** `2027-02` → `feb-27`. */
export const mesCortoAnio = (m: Mes): string => `${nombreMesCorto(m)}-${m.slice(2, 4)}`;
/** `2027-02` → `feb-2027`. */
export const mesLargoAnio = (m: Mes): string => `${nombreMesCorto(m)}-${m.slice(0, 4)}`;
/** «ene–jul» si los dos meses son del mismo año; «dic-26–jul-27» si no. */
export function textoRangoMeses(desde: Mes, hasta: Mes): string {
  if (desde.slice(0, 4) === hasta.slice(0, 4)) return desde === hasta ? nombreMesCorto(desde) : `${nombreMesCorto(desde)}–${nombreMesCorto(hasta)}`;
  return `${mesCortoAnio(desde)}–${mesCortoAnio(hasta)}`;
}

/** Texto sin tildes ni mayúsculas, para buscar. */
export const normalizarBusqueda = (t: string): string =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es")
    .trim();

// ─── Estado en la URL (§4.2) ───

export const NIVELES_AGRUPACION = ["grupo", "genero", "mundo", "linea", "agrupacion", "temporada"] as const;
export type NivelAgrupacion = (typeof NIVELES_AGRUPACION)[number];
export const ETIQUETA_NIVEL: Record<NivelAgrupacion, string> = { grupo: "Grupo", genero: "Género", mundo: "Mundo", linea: "Línea", agrupacion: "Agrupación", temporada: "Temporada" };
/** Por defecto, Grupo → Mundo (§4.5). */
export const AGRUPAR_POR_DEFECTO: readonly NivelAgrupacion[] = ["grupo", "mundo"];

export type ClaveOrden = "total" | "llegadas" | "gmlam";
export type OrdenNecesidades = { clave: ClaveOrden; dir: "asc" | "desc" };
/** Orden por defecto: total sugerido de mayor a menor (§4.5). */
export const ORDEN_POR_DEFECTO: OrdenNecesidades = { clave: "total", dir: "desc" };
const CLAVES_ORDEN: readonly ClaveOrden[] = ["total", "llegadas", "gmlam"];
/** El sentido con que arranca cada columna al elegirla: las cantidades de mayor a menor, el nombre de la A a la Z. */
const DIR_INICIAL: Record<ClaveOrden, "asc" | "desc"> = { total: "desc", llegadas: "desc", gmlam: "asc" };

/** Los campos de cálculo de la barra. */
export type CampoCalculo = "objetivo" | "reposicion" | "desde" | "hasta" | "primer_mes" | "fin_ver" | "fin_inv" | "obj_fuera";
export const ETIQUETA_CAMPO: Record<CampoCalculo, string> = {
  objetivo: "IMI objetivo",
  reposicion: "Punto de reposición",
  desde: "Desde",
  hasta: "Hasta",
  primer_mes: "Primer mes en que se puede sugerir",
  fin_ver: "El verano se agota en",
  fin_inv: "El invierno se agota en",
  obj_fuera: "IMI objetivo fuera de temporada",
};

/** Lo que la pantalla guarda en la URL. `null` en un parámetro de cálculo = el predeterminado. */
export type UrlNecesidades = FiltrosCompartidos & {
  objetivo: number | null;
  reposicion: number | null;
  desde: Mes | null;
  hasta: Mes | null;
  primer_mes: Mes | null;
  /** «Incluir compras sin OC»: solo `sin_oc=0` lo apaga (decisión 469). */
  incluyeSinOc: boolean;
  /** 08l2: «Agotar las líneas de temporada»: solo `agotar=0` lo apaga; no se guarda. */
  agotar: boolean;
  /** 08l2: los fines de temporada y el IMI objetivo fuera de temporada (`null` = el predeterminado). */
  fin_ver: number | null;
  fin_inv: number | null;
  obj_fuera: number | null;
  /** `null` = la base de los predeterminados. */
  base: BaseVenta | null;
  grupos: GrupoNecesidades[];
  decisiones: EstadoDecisionNecesidades[];
  /** 08l2: filtro de vista por temporada (`temp`); respeta la corrección de sesión. */
  temporadas: TemporadaNecesidades[];
  q: string;
  /** «Solo las que piden», encendido por defecto (`solo_piden=0` lo apaga). */
  soloPiden: boolean;
  /** «Mínimo por llegada» (Q4): solo vista. */
  minLlegada: number | null;
  agrupar: NivelAgrupacion[];
  orden: OrdenNecesidades;
  /** La GMLam cuyo panel del flujo está abierto (`nl=<gml_id>|<agrupacion_marca_id>`, §4.6); `null` = cerrado. */
  nl: string | null;
};

export type LecturaUrlNecesidades = { valores: UrlNecesidades; invalidos: CampoCalculo[] };

const MAX_Q = 100;
const MAX_MIN_LLEGADA = 10_000_000;

function lista<T extends string>(crudo: string | null, permitidos: readonly T[]): T[] {
  if (crudo === null) return [];
  const vistos: T[] = [];
  for (const parte of crudo.split(",")) {
    const v = parte.trim() as T;
    if (permitidos.includes(v) && !vistos.includes(v)) vistos.push(v);
  }
  return vistos;
}

/** Un entero positivo de unidades, o `null` (vacío o inválido). */
export function leerMinimoLlegada(crudo: string | null): number | null {
  if (crudo === null) return null;
  const t = crudo.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n <= MAX_MIN_LLEGADA ? n : null;
}

const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const CLAVE_GMLAM = new RegExp(`^${UUID}\\|${UUID}$`);

/** La clave de una GMLam (`<gml_id>|<agrupacion_marca_id>`, dos UUID) o `null`: un `nl` con otra forma no abre nada. */
export function leerClaveGmlam(crudo: string | null): string | null {
  if (crudo === null) return null;
  const t = crudo.trim().toLowerCase();
  return CLAVE_GMLAM.test(t) ? t : null;
}

function leerAgrupar(crudo: string | null): NivelAgrupacion[] {
  if (crudo === null) return [...AGRUPAR_POR_DEFECTO];
  if (crudo === "ninguna") return [];
  const niveles = lista(crudo, NIVELES_AGRUPACION).slice(0, 2);
  return niveles.length > 0 ? niveles : [...AGRUPAR_POR_DEFECTO];
}

/**
 * Lee la URL campo a campo (§3.2): un parámetro de cálculo inválido cae al predeterminado y se informa en `invalidos`, sin tirar los demás. Los
 * compartidos se leen con `leerFiltrosCompartidos` (solo UUID, M-12).
 */
export function leerUrlNecesidades(get: (clave: string) => string | null): LecturaUrlNecesidades {
  const invalidos: CampoCalculo[] = [];
  const campo = <T>(clave: CampoCalculo, esquema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } }): T | null => {
    const crudo = get(clave);
    if (crudo === null) return null;
    const r = esquema.safeParse(crudo);
    if (r.success) return r.data;
    invalidos.push(clave);
    return null;
  };
  const objetivo = campo<number>("objetivo", camposCalculoSchema.objetivo);
  const reposicion = campo<number>("reposicion", camposCalculoSchema.reposicion);
  const desde = campo<string>("desde", camposCalculoSchema.desde);
  const hasta = campo<string>("hasta", camposCalculoSchema.hasta);
  const primer_mes = campo<string>("primer_mes", camposCalculoSchema.primer_mes);
  const fin_ver = campo<number>("fin_ver", camposCalculoSchema.fin_ver);
  const fin_inv = campo<number>("fin_inv", camposCalculoSchema.fin_inv);
  const obj_fuera = campo<number>("obj_fuera", camposCalculoSchema.obj_fuera);
  const compartidos = leerFiltrosCompartidos(get, "necesidades");
  const base = get("base");
  const clave = get("orden") as ClaveOrden | null;
  const ordenClave: ClaveOrden = clave !== null && CLAVES_ORDEN.includes(clave) ? clave : ORDEN_POR_DEFECTO.clave;
  const dir = get("dir");
  return {
    valores: {
      mio: compartidos.mio,
      genero: compartidos.genero,
      mundo: compartidos.mundo,
      linea: compartidos.linea,
      agrupacion: compartidos.agrupacion,
      objetivo,
      reposicion,
      desde,
      hasta,
      primer_mes,
      incluyeSinOc: leerIncluyeSinOc(get),
      agotar: get("agotar") !== "0",
      fin_ver,
      fin_inv,
      obj_fuera,
      base: base !== null && (BASES_VENTA as readonly string[]).includes(base) ? (base as BaseVenta) : null,
      grupos: lista(get("grupo"), GRUPOS_NECESIDADES),
      decisiones: lista(get("decision"), ESTADOS_DECISION),
      temporadas: lista(get("temp"), TEMPORADAS_NECESIDADES),
      q: (get("q") ?? "").slice(0, MAX_Q),
      soloPiden: get("solo_piden") !== "0",
      minLlegada: leerMinimoLlegada(get("min_llegada")),
      agrupar: leerAgrupar(get("agrupar")),
      orden: { clave: ordenClave, dir: dir === "asc" || dir === "desc" ? dir : DIR_INICIAL[ordenClave] },
      nl: leerClaveGmlam(get("nl")),
    },
    invalidos,
  };
}

const mismaLista = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * La consulta (sin `?`) en el orden del contrato: compartidos, `sin_oc`, los parámetros de cálculo que se apartan del predeterminado (quien
 * llama los pone en `null` si coinciden: `sinLosPredeterminados`) y la vista. Lo que está en su valor por defecto no se escribe.
 */
export function consultaNecesidades(v: UrlNecesidades, opciones: { ofreceAlcance: boolean }): string {
  const q = new URLSearchParams();
  escribirFiltrosCompartidos(q, v, opciones);
  escribirIncluyeSinOc(q, v.incluyeSinOc);
  if (v.objetivo !== null) q.set("objetivo", String(v.objetivo));
  if (v.reposicion !== null) q.set("reposicion", String(v.reposicion));
  if (v.desde !== null) q.set("desde", v.desde);
  if (v.hasta !== null) q.set("hasta", v.hasta);
  if (v.primer_mes !== null) q.set("primer_mes", v.primer_mes);
  if (!v.agotar) q.set("agotar", "0");
  if (v.fin_ver !== null) q.set("fin_ver", String(v.fin_ver));
  if (v.fin_inv !== null) q.set("fin_inv", String(v.fin_inv));
  if (v.obj_fuera !== null) q.set("obj_fuera", String(v.obj_fuera));
  if (v.base !== null) q.set("base", v.base);
  if (v.grupos.length > 0) q.set("grupo", v.grupos.join(","));
  if (v.decisiones.length > 0) q.set("decision", v.decisiones.join(","));
  if (v.temporadas.length > 0) q.set("temp", v.temporadas.join(","));
  if (v.q.trim() !== "") q.set("q", v.q.trim());
  if (!v.soloPiden) q.set("solo_piden", "0");
  if (v.minLlegada !== null) q.set("min_llegada", String(v.minLlegada));
  if (!mismaLista(v.agrupar, AGRUPAR_POR_DEFECTO)) q.set("agrupar", v.agrupar.length === 0 ? "ninguna" : v.agrupar.join(","));
  if (v.orden.clave !== ORDEN_POR_DEFECTO.clave || v.orden.dir !== ORDEN_POR_DEFECTO.dir) {
    q.set("orden", v.orden.clave);
    q.set("dir", v.orden.dir);
  }
  if (v.nl !== null) q.set("nl", v.nl);
  return q.toString();
}

/** El siguiente orden al pulsar una columna: la misma columna invierte el sentido; otra arranca con su sentido inicial. */
export function siguienteOrden(actual: OrdenNecesidades, clave: ClaveOrden): OrdenNecesidades {
  if (actual.clave === clave) return { clave, dir: actual.dir === "asc" ? "desc" : "asc" };
  return { clave, dir: DIR_INICIAL[clave] };
}

// ─── Parámetros de cálculo: predeterminados, validación y último cálculo válido (§3.2, §4.2 y R24) ───

/** 08l2: los valores de las líneas de temporada que se guardan como predeterminados (§3.4). */
export type ValoresTemporada = { fin_verano: number; fin_invierno: number; objetivo_fuera: number };
/** 08l2: lo que la barra aplica a las líneas de temporada (el interruptor no se guarda). */
export type ParametrosTemporadaVista = ValoresTemporada & { agotar: boolean };
/** `temporada` ausente = sin temporada (como «Agotar» apagado): así el resto de la 08l no cambia. */
export type ParametrosCalculoVista = { objetivo: number; reposicion: number; ventana: Ventana; incluyeSinOc: boolean; temporada?: ParametrosTemporadaVista };
export type ValoresCalculo = { objetivo: number; reposicion: number; ventana: Ventana; base: BaseVenta };
export type ErroresCalculo = Partial<Record<CampoCalculo, string>>;

/** El horizonte del Flujo: `[k'+1, H]`. */
export const horizonteDe = (api: Pick<NecesidadesApi, "meses" | "k_prima">): { desde: Mes; hasta: Mes } => ({
  desde: api.meses[0] ?? api.k_prima,
  hasta: api.meses[api.meses.length - 1] ?? api.k_prima,
});

/** Los predeterminados vigentes en meses absolutos, con la ventana ajustada al horizonte (R24). */
export function predeterminadosResueltos(api: Pick<NecesidadesApi, "predeterminados" | "mes_actual" | "meses" | "k_prima">): ValoresCalculo {
  const p = api.predeterminados;
  return { objetivo: p.objetivo, reposicion: p.reposicion, ventana: resolverVentana(null, api.mes_actual, p, horizonteDe(api)).ventana, base: p.base_venta };
}

/** 08l2: los predeterminados de las líneas de temporada (con la semilla si la respuesta no los trae). */
export function temporadaPredeterminada(api: Pick<NecesidadesApi, "predeterminados">): ValoresTemporada {
  const p = api.predeterminados;
  return {
    fin_verano: p.fin_verano ?? SEMILLA_PREDETERMINADOS.fin_verano,
    fin_invierno: p.fin_invierno ?? SEMILLA_PREDETERMINADOS.fin_invierno,
    objetivo_fuera: p.objetivo_fuera ?? SEMILLA_PREDETERMINADOS.objetivo_fuera,
  };
}

/** Errores de la barra con los textos de §3.2 (`parametrosCalculoSchema`; P0: la igualdad vale). Uno por campo, el primero. */
export function validarCalculo(v: { objetivo: number; reposicion: number; ventana: Ventana; temporada?: ValoresTemporada }): ErroresCalculo {
  const t = v.temporada ? { fin_ver: v.temporada.fin_verano, fin_inv: v.temporada.fin_invierno, obj_fuera: v.temporada.objetivo_fuera } : {};
  const r = parametrosCalculoSchema.safeParse({ objetivo: v.objetivo, reposicion: v.reposicion, desde: v.ventana.desde, hasta: v.ventana.hasta, primer_mes: v.ventana.primer_mes, ...t });
  const errores: ErroresCalculo = {};
  if (r.success) return errores;
  for (const issue of r.error.issues) {
    const campo = issue.path[0];
    if (typeof campo === "string" && campo in ETIQUETA_CAMPO && errores[campo as CampoCalculo] === undefined) errores[campo as CampoCalculo] = issue.message;
  }
  return errores;
}

export type ResolucionParametros = {
  /** Lo que muestra la barra: lo pedido (con lo que falta del predeterminado), con la ventana ya ajustada si es válida. */
  pedidos: { objetivo: number; reposicion: number; ventana: Ventana };
  errores: ErroresCalculo;
  /** `null` si hay errores: la pantalla sigue con el último cálculo válido. */
  vigentes: ParametrosCalculoVista | null;
  porDefecto: ValoresCalculo;
  /** 08l2: lo que muestra el bloque «Líneas de temporada» (lo pedido, con lo que falta del predeterminado). */
  temporada: ParametrosTemporadaVista;
  temporadaPorDefecto: ValoresTemporada;
  /** La URL traía una ventana que se recortó al horizonte (o quedó vacía y se usaron los predeterminados). */
  ajustada: boolean;
  predeterminada: boolean;
};

export function resolverParametros(v: UrlNecesidades, api: Pick<NecesidadesApi, "predeterminados" | "mes_actual" | "meses" | "k_prima">): ResolucionParametros {
  const porDefecto = predeterminadosResueltos(api);
  const temporadaPorDefecto = temporadaPredeterminada(api);
  const objetivo = v.objetivo ?? porDefecto.objetivo;
  const reposicion = v.reposicion ?? porDefecto.reposicion;
  const temporada: ParametrosTemporadaVista = {
    agotar: v.agotar,
    fin_verano: v.fin_ver ?? temporadaPorDefecto.fin_verano,
    fin_invierno: v.fin_inv ?? temporadaPorDefecto.fin_invierno,
    objetivo_fuera: v.obj_fuera ?? temporadaPorDefecto.objetivo_fuera,
  };
  const hayVentana = v.desde !== null || v.hasta !== null || v.primer_mes !== null;
  const pedida: Ventana = hayVentana
    ? { desde: v.desde ?? porDefecto.ventana.desde, hasta: v.hasta ?? porDefecto.ventana.hasta, primer_mes: v.primer_mes ?? porDefecto.ventana.primer_mes }
    : porDefecto.ventana;
  // §3.2: una ventana con algún mes fuera del horizonte (un enlace viejo) no es un error: se ajusta (o, si queda vacía, se usan los
  // predeterminados ajustados) y sale el aviso. Solo una ventana dentro del horizonte (la que se arma con los select) se valida tal cual.
  const h = horizonteDe(api);
  const fuera = hayVentana && [pedida.desde, pedida.hasta, pedida.primer_mes].some((m) => m < h.desde || m > h.hasta);
  const ajuste = fuera ? resolverVentana(pedida, api.mes_actual, api.predeterminados, h) : null;
  const errores = validarCalculo({ objetivo, reposicion, ventana: ajuste ? ajuste.ventana : pedida, temporada });
  if (Object.keys(errores).length > 0) {
    const ventana = ajuste ? ajuste.ventana : pedida;
    return {
      pedidos: { objetivo, reposicion, ventana },
      errores,
      vigentes: null,
      porDefecto,
      temporada,
      temporadaPorDefecto,
      ajustada: ajuste?.ajustada ?? false,
      predeterminada: ajuste?.predeterminada ?? false,
    };
  }
  const r = ajuste ?? resolverVentana(hayVentana ? pedida : null, api.mes_actual, api.predeterminados, h);
  return {
    pedidos: { objetivo, reposicion, ventana: r.ventana },
    errores,
    vigentes: { objetivo, reposicion, ventana: r.ventana, incluyeSinOc: v.incluyeSinOc, temporada },
    porDefecto,
    temporada,
    temporadaPorDefecto,
    ajustada: hayVentana && r.ajustada,
    predeterminada: hayVentana && r.predeterminada,
  };
}

/**
 * Junta errores de varias fuentes (los de la URL y los locales del campo «Otro»), en orden: el último que TIENE mensaje gana. Una clave sin
 * mensaje (`undefined` o vacía) no pisa a otra: así soltar un error local no borra el de la URL (QA 3).
 */
export function combinarErrores(...fuentes: readonly Partial<Record<CampoCalculo, string | undefined>>[]): ErroresCalculo {
  const salida: ErroresCalculo = {};
  for (const f of fuentes) for (const [k, m] of Object.entries(f)) if (typeof m === "string" && m.trim() !== "") salida[k as CampoCalculo] = m;
  return salida;
}

/** ¿Hay algún error con mensaje? (las claves sin mensaje no cuentan). */
export const hayErrores = (e: Partial<Record<string, string | undefined>>): boolean => Object.values(e).some((m) => typeof m === "string" && m.trim() !== "");

/** Quita la clave (no la deja en `undefined`). */
export function sinError<K extends string>(e: Partial<Record<K, string>>, campo: K): Partial<Record<K, string>> {
  return Object.fromEntries(Object.entries(e).filter(([k]) => k !== campo)) as Partial<Record<K, string>>;
}

/** Los avisos de la URL que se muestran (`textos`) y los que hoy se cumplen (`vigentes`). */
export type AvisosAcumulados = { textos: readonly string[]; vigentes: readonly string[] };
export const SIN_AVISOS: AvisosAcumulados = { textos: [], vigentes: [] };

/**
 * Suma a lo que se muestra los avisos de la URL que acaban de cumplirse (QA 7): los que dependen de los datos (ventana ajustada, `nl` perdida,
 * cascada) llegan después que los de los parámetros inválidos, y antes se perdían si la URL traía además otro inválido. Uno ya mostrado (o
 * cerrado) no se repite mientras siga cumpliéndose; si deja de cumplirse (la URL se reescribió) queda en pantalla, y si vuelve a cumplirse
 * (otro enlace) reaparece. Devuelve el MISMO objeto si no cambia nada (para usarlo como estado derivado durante el render).
 */
export function acumularAvisos(a: AvisosAcumulados, ahora: readonly string[]): AvisosAcumulados {
  const nuevos = ahora.filter((t, i) => !a.vigentes.includes(t) && ahora.indexOf(t) === i);
  const siguen = a.vigentes.filter((t) => ahora.includes(t));
  if (nuevos.length === 0 && siguen.length === a.vigentes.length) return a;
  return { textos: [...a.textos.filter((t) => !nuevos.includes(t)), ...nuevos], vigentes: [...siguen, ...nuevos] };
}

/** Los parámetros de cálculo que coinciden con el predeterminado van en `null` (no se escriben en la URL). 08l2: también los de temporada. */
export function sinLosPredeterminados(v: UrlNecesidades, d: ValoresCalculo, dt?: ValoresTemporada): UrlNecesidades {
  return {
    ...v,
    ...(dt
      ? {
          fin_ver: v.fin_ver === dt.fin_verano ? null : v.fin_ver,
          fin_inv: v.fin_inv === dt.fin_invierno ? null : v.fin_inv,
          obj_fuera: v.obj_fuera === dt.objetivo_fuera ? null : v.obj_fuera,
        }
      : {}),
    objetivo: v.objetivo === d.objetivo ? null : v.objetivo,
    reposicion: v.reposicion === d.reposicion ? null : v.reposicion,
    desde: v.desde === d.ventana.desde ? null : v.desde,
    hasta: v.hasta === d.ventana.hasta ? null : v.hasta,
    primer_mes: v.primer_mes === d.ventana.primer_mes ? null : v.primer_mes,
    base: v.base === d.base ? null : v.base,
  };
}

/** ¿Lo vigente se aparta de los predeterminados? (habilita «Volver a los predeterminados»). 08l2: con `dt`, también los de temporada. */
export function difiereDePredeterminados(
  p: { objetivo: number; reposicion: number; ventana: Ventana; base: BaseVenta; temporada?: ValoresTemporada },
  d: ValoresCalculo,
  dt?: ValoresTemporada,
): boolean {
  const t = p.temporada;
  return (
    (t !== undefined && dt !== undefined && (t.fin_verano !== dt.fin_verano || t.fin_invierno !== dt.fin_invierno || t.objetivo_fuera !== dt.objetivo_fuera)) ||
    p.objetivo !== d.objetivo ||
    p.reposicion !== d.reposicion ||
    p.ventana.desde !== d.ventana.desde ||
    p.ventana.hasta !== d.ventana.hasta ||
    p.ventana.primer_mes !== d.ventana.primer_mes ||
    p.base !== d.base
  );
}

export const mismosParametros = (a: ParametrosCalculoVista | null, b: ParametrosCalculoVista | null): boolean =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.objetivo === b.objetivo &&
    a.reposicion === b.reposicion &&
    a.incluyeSinOc === b.incluyeSinOc &&
    a.ventana.desde === b.ventana.desde &&
    a.ventana.hasta === b.ventana.hasta &&
    a.ventana.primer_mes === b.ventana.primer_mes &&
    mismaTemporada(a.temporada, b.temporada));

const mismaTemporada = (a: ParametrosTemporadaVista | undefined, b: ParametrosTemporadaVista | undefined): boolean =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    a.agotar === b.agotar &&
    a.fin_verano === b.fin_verano &&
    a.fin_invierno === b.fin_invierno &&
    a.objetivo_fuera === b.objetivo_fuera);

/** «Mostrando el último cálculo válido (objetivo 6.0, reposición 3.0)» (§4.2). */
export const textoUltimoValido = (p: Pick<ParametrosCalculoVista, "objetivo" | "reposicion">): string =>
  `Mostrando el último cálculo válido (objetivo ${decimal1(p.objetivo)}, reposición ${decimal1(p.reposicion)}).`;

/** «El valor de «IMI objetivo» del enlace no era válido: se usa el predeterminado.» */
export const textoCampoInvalido = (c: CampoCalculo): string => `El valor de «${ETIQUETA_CAMPO[c]}» del enlace no era válido: se usa el predeterminado.`;

/** El resumen plegado de la barra en el celular (§4.8): «objetivo 6.0 · reposición 3.0 · ene–jul». */
export const resumenParametros = (p: { objetivo: number; reposicion: number; ventana: Ventana }): string =>
  `objetivo ${decimal1(p.objetivo)} · reposición ${decimal1(p.reposicion)} · ${textoRangoMeses(p.ventana.desde, p.ventana.hasta)}`;

/**
 * R40 (§4.2): el diente de sierra con venta pareja. Período `p = ⌊objetivo − reposición + EPS⌋ + 1`; la cadena muestra `objetivo − k` para
 * `k = 0 … p − 1`, con un decimal si el objetivo no es entero. «… pide cada 4 meses: 6 → 5 → 4 → 3 → se pide → 6».
 */
export function textoCiclo(objetivo: number, reposicion: number): string {
  const p = Math.floor(objetivo - reposicion + EPS) + 1;
  if (p <= 1) return "Con venta pareja, una línea pide todos los meses";
  const entero = Math.abs(objetivo - Math.round(objetivo)) < EPS;
  const f = (x: number) => (entero ? formatearNumero(Math.round(x)) : decimal1(x));
  const cadena = Array.from({ length: p }, (_, k) => f(objetivo - k));
  return `Con venta pareja, una línea pide cada ${p} meses: ${cadena.join(" → ")} → se pide → ${f(objetivo)}`;
}

/**
 * 08l2 (§4.1): el `summary` del bloque «Líneas de temporada». Con el horizonte corto de R31 (`avisoTemporada` no nulo) las líneas se
 * calculan como de todo el año aunque «Agotar» esté encendido: el resumen lo dice, para que se lea sin abrir el bloque.
 */
export function resumenTemporada(t: ParametrosTemporadaVista, horizonteCorto = false): string {
  if (!t.agotar) return "Líneas de temporada: sin agotar";
  if (horizonteCorto) return RESUMEN_TEMPORADA_HORIZONTE_CORTO;
  return `Líneas de temporada: se agotan (verano en ${nombreMesNumero(t.fin_verano)}, invierno en ${nombreMesNumero(t.fin_invierno)}); fuera de temporada, IMI ${decimal1(t.objetivo_fuera)}`;
}

/** 08l2: «may a set», los meses fuera de temporada de un rango; `null` si no hay (fin = inicio − 1). */
export function textoMesesFuera(r: RangoTemporadaNecesidad): string | null {
  const m = mesesFuera(r);
  if (m.length === 0) return null;
  return m.length === 1 ? nombreMesNumero(m[0]) : `${nombreMesNumero(m[0])} a ${nombreMesNumero(m[m.length - 1])}`;
}

/** 08l2: el punto de reposición fuera de temporada (R36): `min(reposición, objetivo fuera)`. */
export const reposicionFuera = (reposicion: number, objetivoFuera: number): number => Math.min(reposicion, objetivoFuera);

/** 08l2 (§4.1): el texto gris fijo del bloque «Líneas de temporada». Los meses de inicio salen de las temporadas del Flujo. */
export function textoAyudaTemporada(t: ValoresTemporada, reposicion: number, temporadas: TemporadasConfig): string {
  return (
    "La temporada de cada línea es la marca de su agrupación de estacionalidad (Maestros). En temporada se pide solo lo que falta hasta el fin. " +
    `Fuera de temporada se repone al bajar de ${decimal1(reposicionFuera(reposicion, t.objetivo_fuera))} hasta ${decimal1(t.objetivo_fuera)} meses de su venta baja. ` +
    `Vuelven a la regla de temporada desde su inicio: verano en ${nombreMesNumero(temporadas.verano.desde_mes)}, invierno en ${nombreMesNumero(temporadas.invierno.desde_mes)} (Parámetros del Flujo).`
  );
}

/**
 * Un valor del campo «Otro» (objetivo o reposición): número con punto o coma, un decimal como máximo y en rango. Devuelve el número o el
 * mensaje de §3.2 / `esquemas.ts`.
 */
const VACIO_DECIMAL: Record<"objetivo" | "reposicion" | "obj_fuera", string> = {
  objetivo: "Escribe el IMI objetivo.",
  reposicion: "Escribe el punto de reposición.",
  obj_fuera: "Escribe el IMI objetivo fuera de temporada.",
};

export function leerCampoDecimal(texto: string, campo: "objetivo" | "reposicion" | "obj_fuera"): { valor: number } | { error: string } {
  const t = texto.trim().replace(",", ".");
  if (t === "") return { error: VACIO_DECIMAL[campo] };
  const r = camposCalculoSchema[campo].safeParse(t);
  if (r.success) return { valor: r.data };
  return { error: r.error.issues[0]?.message ?? "El valor no es válido." };
}

/** Los meses que ofrecen los selectores: `k'+1 … H`. */
export const mesesDelHorizonte = (api: Pick<NecesidadesApi, "meses">): Mes[] => [...api.meses];

// ─── Entradas y cálculo (R3, R15) ───

/** Una serie dispersa a un arreglo de `n` meses (los índices fuera de rango se ignoran). */
export function expandir(d: Dispersa | undefined, n: number): number[] {
  const x = Array.from({ length: n }, () => 0);
  for (const [i, u] of d ?? []) if (i >= 0 && i < n && Number.isFinite(u)) x[i] += u;
  return x;
}

/** Los meses de venta extendida que usa el navegador (R2 de la 08l2): hasta 11 meses después de H llega el fin de una temporada. */
export const MESES_VENTA_EXTENDIDA = 12;

/**
 * 08l2 (R2, §5.1): la venta de los 12 meses posteriores a H. Los primeros son EXACTAMENTE los de la API (`venta_extra`, la misma
 * `extenderDemanda` que usó el servidor); el resto se completa con `extenderDemanda(venta, true)` (V-9).
 */
export function ventaExtendida(f: Pick<FilaEntradaApi, "venta" | "venta_extra">): number[] {
  const n = f.venta.length;
  const ext = extenderDemanda(f.venta, true);
  const salida = f.venta_extra.slice(0, MESES_VENTA_EXTENDIDA);
  for (let k = salida.length; k < MESES_VENTA_EXTENDIDA; k++) salida.push(ext[n + k] ?? 0);
  return salida;
}

/**
 * Las entradas de `calcularNecesidad` para una fila: con OC más, si el interruptor está encendido, sin OC (R15). 08l2: la venta extendida a 12
 * meses y, si corresponde (R31), el rango de su temporada.
 */
export function entradaDeFila(f: FilaEntradaApi, incluyeSinOc: boolean, n: number, ajuste?: readonly number[], temporada?: RangoTemporadaNecesidad | null): EntradaNecesidad {
  const conOc = expandir(f.con_oc, n);
  const llegadas = incluyeSinOc ? expandir(f.posibles, n).map((x, i) => x + conOc[i]) : conOc;
  return {
    stock_ini: f.stock_ini,
    llegadas,
    reposicion_ic: expandir(f.reposicion_ic, n),
    venta: f.venta,
    venta_extra: ventaExtendida(f),
    ...(ajuste ? { ajuste } : {}),
    ...(temporada ? { temporada } : {}),
  };
}

/** Una GMLam calculada. `llegadas` es lo que entró al cálculo (con o sin las compras sin OC). */
export type Calculada = {
  fila: FilaEntradaApi;
  r: ResultadoNecesidad;
  llegadas: readonly number[];
  conAjustes: boolean;
  /** 08l2: la temporada de la línea (la corrección de sesión o, si no, la marca), aunque «Agotar» esté apagado. Filtra y agrupa. */
  temporada: TemporadaNecesidades;
  /** 08l2: tiene corrección de sesión (R41): la fila muestra «cambiada». */
  cambiada: boolean;
  /** 08l2: el rango con que se calculó (R31); `null` = se calculó como de todo el año. */
  rango: RangoTemporadaNecesidad | null;
};

/** 08l2 (R41): `clave GMLam → temporada` elegida en el panel («Tratar como»). Vive en `sessionStorage`; nunca viaja al servidor. */
export type CorreccionesTemporada = Readonly<Record<string, TemporadaNecesidades>>;

/** Lo que R31 necesita de la respuesta. `temporadas` ausente = las de la semilla del Flujo no aplican: sin temporada. */
export type ApiTemporada = Pick<NecesidadesApi, "meses"> & Partial<Pick<NecesidadesApi, "temporadas" | "horizonte_corto">>;

/** ¿Se pueden agotar las líneas de temporada? (R31: con «Agotar» encendido y 12 meses o más de horizonte). */
export const seAgotan = (api: ApiTemporada, t: ParametrosTemporadaVista | undefined): boolean =>
  t !== undefined && t.agotar && api.temporadas !== undefined && !api.horizonte_corto && api.meses.length >= MESES_VENTA_EXTENDIDA;

/** El aviso de R31 si «Agotar» está encendido pero el horizonte es corto (si no, `null`). */
export const avisoTemporada = (api: ApiTemporada, t: ParametrosTemporadaVista | undefined): string | null =>
  t !== undefined && t.agotar && (api.horizonte_corto === true || api.meses.length < MESES_VENTA_EXTENDIDA) ? AVISO_HORIZONTE_CORTO_TEMPORADA : null;

/**
 * R31: la temporada efectiva de una GMLam. La de la línea es la corrección de sesión (R41) o la marca (R30); se calcula con ella solo si
 * «Agotar» está encendido y el horizonte tiene 12 meses o más.
 */
export function temporadaDeFila(
  fila: Pick<FilaEntradaApi, "clave" | "temporada">,
  api: ApiTemporada,
  t: ParametrosTemporadaVista | undefined,
  correcciones: CorreccionesTemporada = {},
): { temporada: TemporadaNecesidades; cambiada: boolean; rango: RangoTemporadaNecesidad | null } {
  const corregida = correccionDe(correcciones, fila.clave);
  const temporada: TemporadaNecesidades = corregida ?? fila.temporada ?? "todo";
  const rango = temporada !== "todo" && seAgotan(api, t) && api.temporadas && t ? rangoNecesidades(temporada, api.temporadas, t) : null;
  return { temporada, cambiada: corregida !== undefined, rango };
}

/** El mes calendario (1–12) de la columna 0 (`k'+1`). */
export const mesCeroDe = (meses: readonly Mes[]): number => Number((meses[0] ?? "").slice(5, 7)) || 1;

export type Indices = { iDesde: number; iHasta: number; iPrimer: number };
export const indicesDe = (p: Pick<ParametrosCalculoVista, "ventana">, meses: readonly Mes[]): Indices => indicesDeVentana(p.ventana, meses);

/**
 * Corre `calcularNecesidad` sobre todas las filas (decisión 514), con los ajustes de la sesión (R13). 08l2: con la temporada efectiva de cada
 * fila (R31) y sus correcciones de sesión (R41).
 */
export function calcularFilas(
  api: Pick<NecesidadesApi, "filas" | "meses"> & Partial<Pick<NecesidadesApi, "temporadas" | "horizonte_corto">>,
  p: ParametrosCalculoVista,
  ajustes: AjustesSesion = {},
  correcciones: CorreccionesTemporada = {},
): Calculada[] {
  const n = api.meses.length;
  const ix = indicesDe(p, api.meses);
  const mes0 = mesCeroDe(api.meses);
  const objetivoFuera = p.temporada?.objetivo_fuera;
  return api.filas.map((fila) => {
    const ajuste = ajusteDeFila(ajustes, fila.clave, api.meses);
    const t = temporadaDeFila(fila, api, p.temporada, correcciones);
    const e = entradaDeFila(fila, p.incluyeSinOc, n, ajuste, t.rango);
    const parametros = t.rango && objetivoFuera !== undefined ? { objetivo: p.objetivo, reposicion: p.reposicion, ...ix, mes0, objetivo_fuera: objetivoFuera } : { objetivo: p.objetivo, reposicion: p.reposicion, ...ix };
    return { fila, r: calcularNecesidad(e, parametros), llegadas: e.llegadas, conAjustes: ajuste !== undefined, temporada: t.temporada, cambiada: t.cambiada, rango: t.rango };
  });
}

/**
 * R44: el total sugerido de las mismas filas con «Agotar» apagado. Solo se recalculan las que se calcularon con temporada; las demás dan lo
 * mismo (R39).
 */
export function totalSinAgotar(cs: readonly Calculada[], meses: readonly Mes[], p: ParametrosCalculoVista, ajustes: AjustesSesion = {}): number {
  const n = meses.length;
  const ix = indicesDe(p, meses);
  let total = 0;
  for (const c of cs) {
    if (c.rango === null) {
      total += c.r.total_sugerido;
      continue;
    }
    const e = entradaDeFila(c.fila, p.incluyeSinOc, n, ajusteDeFila(ajustes, c.fila.clave, meses));
    total += calcularNecesidad(e, { objetivo: p.objetivo, reposicion: p.reposicion, ...ix }).total_sugerido;
  }
  return total;
}

/** R44 (§4.3): «Sin agotar las líneas de temporada serían 1,350 u más» / «… 200 u menos»; `null` si la diferencia es 0. */
export function textoContrafactual(diferencia: number): string | null {
  const d = Math.round(diferencia);
  if (d === 0) return null;
  return d > 0 ? `Sin agotar las líneas de temporada serían ${unidadesU(d)} más` : `Sin agotar las líneas de temporada serían ${unidadesU(-d)} menos`;
}

// ─── Nombres de la fila ───

export type NombresFila = { genero: string; mundo: string; linea: string; agrupacion: string; ruta: string; equivalencias: string[] };

export function nombresDeFila(f: Pick<FilaEntradaApi, "g" | "m" | "l" | "a" | "eqs">, c: CatalogoNecesidadesApi): NombresFila {
  const genero = c.generos[f.g]?.nombre ?? "—";
  const mundo = c.mundos[f.m]?.nombre ?? "—";
  const linea = c.lineas[f.l]?.nombre ?? "—";
  const agrupacion = c.agrupaciones[f.a]?.nombre ?? "—";
  return { genero, mundo, linea, agrupacion, ruta: `${genero} · ${mundo} · ${linea} · ${agrupacion}`, equivalencias: (f.eqs ?? []).map((i) => c.equivalencias[i]?.nombre ?? "—") };
}

/**
 * El catálogo de la respuesta en la forma de `normalizarCascada` (filtros compartidos): las entradas con id y las ternas género → mundo → línea
 * que aparecen en las filas. Los «—» (id `null`) nunca coinciden con un filtro.
 */
export function catalogoFiltrosDe(api: Pick<NecesidadesApi, "catalogo" | "filas">): CatalogoFiltros {
  const c = api.catalogo;
  const vistos = new Set<string>();
  const nodos: { genero: string | null; mundo: string | null; linea: string | null }[] = [];
  for (const f of api.filas) {
    const k = `${f.g}|${f.m}|${f.l}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    nodos.push({ genero: c.generos[f.g]?.id ?? null, mundo: c.mundos[f.m]?.id ?? null, linea: c.lineas[f.l]?.id ?? null });
  }
  return { generos: c.generos, mundos: c.mundos, lineas: c.lineas, agrupaciones: c.agrupaciones, nodos };
}

export type OpcionId = { id: string; nombre: string };

const porNombre = (a: OpcionId, b: OpcionId) => a.nombre.localeCompare(b.nombre, "es");

/** Opciones de los selectores en cascada (los mundos del género elegido; las líneas de ese género y mundo), sin los «—». */
export function opcionesFiltros(api: Pick<NecesidadesApi, "catalogo" | "filas">, f: Pick<FiltrosCompartidos, "genero" | "mundo">): { generos: OpcionId[]; mundos: OpcionId[]; lineas: OpcionId[]; agrupaciones: OpcionId[] } {
  const c = api.catalogo;
  const juntar = (lista: readonly { id: string | null; nombre: string }[], indices: Iterable<number>): OpcionId[] => {
    const salida = new Map<string, OpcionId>();
    for (const i of indices) {
      const e = lista[i];
      if (e && e.id !== null && !salida.has(e.id)) salida.set(e.id, { id: e.id, nombre: e.nombre });
    }
    return [...salida.values()].sort(porNombre);
  };
  const delGenero = api.filas.filter((x) => f.genero === null || c.generos[x.g]?.id === f.genero);
  const delMundo = delGenero.filter((x) => f.mundo === null || c.mundos[x.m]?.id === f.mundo);
  return {
    generos: juntar(c.generos, api.filas.map((x) => x.g)),
    mundos: juntar(c.mundos, delGenero.map((x) => x.m)),
    lineas: juntar(c.lineas, delMundo.map((x) => x.l)),
    agrupaciones: juntar(c.agrupaciones, api.filas.map((x) => x.a)),
  };
}

// ─── Decisión (R16) ───

/** La decisión de la fila en un año; sin registro del año, «Sin proyección». */
export function decisionDe(f: Pick<FilaEntradaApi, "decision">, anio: number): DecisionAnioApi {
  return f.decision[anio] ?? { estado: "sin_proyeccion", venta_anio: 0 };
}

/** El año de «desde»: el de la columna y el KPI de la decisión (R16). */
export const anioDecision = (v: Pick<Ventana, "desde">): number => Number(v.desde.slice(0, 4));

// ─── Filtros de vista (R22) ───

export type FiltrosVista = Pick<UrlNecesidades, "genero" | "mundo" | "linea" | "agrupacion" | "grupos" | "decisiones" | "q"> & {
  /** Las combinaciones `${genero_id}|${mundo_id}` de «Mis líneas», o `null` con «Todas». */
  mias: ReadonlySet<string> | null;
  anio: number;
  /** 08l2: filtro por temporada de la línea (con la corrección de sesión); vacío o ausente = todas. */
  temporadas?: readonly TemporadaNecesidades[];
};

/** Filtros compartidos, grupo, decisión del año de «desde», «Mis líneas» y búsqueda (línea, mundo, agrupación y género, sin tildes). */
export function filtrarFilas(cs: readonly Calculada[], f: FiltrosVista, catalogo: CatalogoNecesidadesApi): Calculada[] {
  const q = normalizarBusqueda(f.q);
  const id = (lista: readonly { id: string | null }[], i: number) => lista[i]?.id ?? null;
  const temporadas = f.temporadas ?? [];
  return cs.filter(({ fila, temporada }) => {
    if (temporadas.length > 0 && !temporadas.includes(temporada)) return false;
    if (f.genero !== null && id(catalogo.generos, fila.g) !== f.genero) return false;
    if (f.mundo !== null && id(catalogo.mundos, fila.m) !== f.mundo) return false;
    if (f.linea !== null && id(catalogo.lineas, fila.l) !== f.linea) return false;
    if (f.agrupacion !== null && id(catalogo.agrupaciones, fila.a) !== f.agrupacion) return false;
    if (f.grupos.length > 0 && !f.grupos.includes(fila.grupo)) return false;
    if (f.decisiones.length > 0 && !f.decisiones.includes(decisionDe(fila, f.anio).estado)) return false;
    if (f.mias !== null && !f.mias.has(`${id(catalogo.generos, fila.g)}|${id(catalogo.mundos, fila.m)}`)) return false;
    if (q !== "") {
      const n = nombresDeFila(fila, catalogo);
      const texto = normalizarBusqueda(`${n.linea} ${n.mundo} ${n.agrupacion} ${n.genero} ${n.equivalencias.join(" ")}`);
      if (!q.split(/\s+/).every((p) => texto.includes(p))) return false;
    }
    return true;
  });
}

/** ¿La sugerida del mes queda atenuada por «Mínimo por llegada»? (Q4: solo vista; la cifra no cambia). */
export const atenuada = (sugerida: number, min: number | null): boolean => min !== null && sugerida > 0 && sugerida < min;

/** ¿La GMLam «pide»? Alguna sugerida mayor que 0 y, con «Mínimo por llegada», no menor que el mínimo. */
export const pide = (c: Pick<Calculada, "r">, min: number | null): boolean => c.r.sugerida.some((s) => s > 0 && !atenuada(s, min));

/** «Solo las que piden» (§4.5): con el interruptor apagado, todas. */
export const soloLasQuePiden = (cs: readonly Calculada[], activo: boolean, min: number | null): Calculada[] => (activo ? cs.filter((c) => pide(c, min)) : [...cs]);

// ─── KPIs (§4.3): respetan filtros y búsqueda, no «Solo las que piden» ni «Mínimo por llegada» ───

export type KpisNecesidades = {
  total: number;
  llegadas: number;
  piden: number;
  enQuiebre: number;
  mesesQuiebre: number;
  /** De las que están en quiebre, cuántas oculta «Solo las que piden». */
  quiebreNoPiden: number;
  sugeridoPendientes: number;
  /** % del total en GMLam con decisión Pendiente o Sin proyección (año de «desde»); `null` si el total es 0. */
  pctPendientes: number | null;
  /** 08l2 (R44): total con «Agotar» apagado menos el total actual; 0 sin líneas de temporada visibles o sin el total contrafactual. */
  sinAgotar: number;
};

/** `o.totalSinAgotar` (R44): el total de las MISMAS filas con «Agotar» apagado (`totalSinAgotar`); sin él, la diferencia es 0. */
export function kpisDe(cs: readonly Calculada[], o: { anio: number; soloPiden: boolean; minLlegada: number | null; totalSinAgotar?: number }): KpisNecesidades {
  const k: KpisNecesidades = { total: 0, llegadas: 0, piden: 0, enQuiebre: 0, mesesQuiebre: 0, quiebreNoPiden: 0, sugeridoPendientes: 0, pctPendientes: null, sinAgotar: 0 };
  let conTemporada = false;
  for (const c of cs) {
    if (c.rango !== null) conTemporada = true;
    k.total += c.r.total_sugerido;
    k.llegadas += c.r.n_llegadas;
    if (c.r.total_sugerido > 0) k.piden += 1;
    if (c.r.meses_quiebre > 0) {
      k.enQuiebre += 1;
      k.mesesQuiebre += c.r.meses_quiebre;
      if (o.soloPiden && !pide(c, o.minLlegada)) k.quiebreNoPiden += 1;
    }
    if (decisionDe(c.fila, o.anio).estado !== "decidida") k.sugeridoPendientes += c.r.total_sugerido;
  }
  k.pctPendientes = k.total > 0 ? (k.sugeridoPendientes / k.total) * 100 : null;
  k.sinAgotar = conTemporada && o.totalSinAgotar !== undefined ? o.totalSinAgotar - k.total : 0;
  return k;
}

/** «12.3 %» o «—». */
export const textoPorcentaje = (x: number | null): string => (x === null ? "—" : `${formatearDecimal(x, 1)} %`);

// ─── Gráfico de lo sugerido por mes (§4.4) ───

export type ColumnaSugerido = { mes: Mes; valores: Record<GrupoNecesidades, number>; total: number };

const ceroPorGrupo = (): Record<GrupoNecesidades, number> => ({ hombre: 0, mujer: 0, infantil: 0, otros: 0 });

/** La sugerida por mes de la ventana y por grupo. */
export function sugeridoPorGrupo(cs: readonly Calculada[], meses: readonly Mes[], ix: Pick<Indices, "iDesde" | "iHasta">): ColumnaSugerido[] {
  const cols: ColumnaSugerido[] = [];
  for (let j = ix.iDesde; j <= ix.iHasta; j++) cols.push({ mes: meses[j] ?? "", valores: ceroPorGrupo(), total: 0 });
  for (const c of cs) {
    for (let j = ix.iDesde; j <= ix.iHasta; j++) {
      const s = c.r.sugerida[j] ?? 0;
      if (s <= 0) continue;
      const col = cols[j - ix.iDesde];
      col.valores[c.fila.grupo] += s;
      col.total += s;
    }
  }
  return cols;
}

/** Hombre, Mujer e Infantil siempre; Otros solo si tiene algo (§4.4). */
export function gruposDelGrafico(cols: readonly ColumnaSugerido[]): GrupoNecesidades[] {
  const conOtros = cols.some((c) => c.valores.otros > 0);
  return GRUPOS_NECESIDADES.filter((g) => g !== "otros" || conOtros);
}

/** Total de cada grupo en la ventana (la leyenda). */
export function totalesPorGrupo(cols: readonly ColumnaSugerido[]): Record<GrupoNecesidades, number> {
  const t = ceroPorGrupo();
  for (const c of cols) for (const g of GRUPOS_NECESIDADES) t[g] += c.valores[g];
  return t;
}

/** Un tope «redondo» para el eje (1, 2, 2.5 o 5 por una potencia de 10) y su paso en cuatro tramos. */
export function escalaRedonda(maximo: number): { tope: number; paso: number } {
  if (!(maximo > 0)) return { tope: 1, paso: 0.25 };
  const crudo = maximo / 4;
  const potencia = 10 ** Math.floor(Math.log10(crudo));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= crudo - 1e-9) ?? 10 * potencia;
  return { tope: paso * 4, paso };
}

export type GeometriaSugerido = {
  ancho: number;
  alto: number;
  /** Base de las barras (y del eje 0). */
  y0: number;
  tope: number;
  marcas: { valor: number; y: number }[];
  barras: { mes: Mes; x: number; ancho: number; total: number; yTotal: number; segmentos: { grupo: GrupoNecesidades; y: number; alto: number; valor: number }[] }[];
};

export type OpcionesGeometria = { alto: number; anchoColumna: number; anchoBarra: number; margenIzq: number; margenSup: number; margenInf: number; margenDer: number };
export const GEOMETRIA_POR_DEFECTO: OpcionesGeometria = { alto: 220, anchoColumna: 64, anchoBarra: 36, margenIzq: 56, margenSup: 20, margenInf: 28, margenDer: 8 };

/**
 * Barras apiladas por mes, de abajo hacia arriba en el orden de `grupos`; la altura es proporcional al valor sobre el tope redondo del eje.
 * Coordenadas SVG (y crece hacia abajo).
 */
export function geometriaSugerido(cols: readonly ColumnaSugerido[], grupos: readonly GrupoNecesidades[], o: OpcionesGeometria = GEOMETRIA_POR_DEFECTO): GeometriaSugerido {
  const maximo = Math.max(0, ...cols.map((c) => c.total));
  const { tope, paso } = escalaRedonda(maximo);
  const y0 = o.alto - o.margenInf;
  const util = y0 - o.margenSup;
  const escala = (v: number) => (v / tope) * util;
  const marcas: { valor: number; y: number }[] = [];
  for (let v = 0; v <= tope + 1e-9; v += paso) marcas.push({ valor: v, y: y0 - escala(v) });
  const barras = cols.map((c, i) => {
    const x = o.margenIzq + i * o.anchoColumna + (o.anchoColumna - o.anchoBarra) / 2;
    let base = y0;
    const segmentos: GeometriaSugerido["barras"][number]["segmentos"] = [];
    for (const g of grupos) {
      const v = c.valores[g];
      if (v <= 0) continue;
      const h = escala(v);
      base -= h;
      segmentos.push({ grupo: g, y: base, alto: h, valor: v });
    }
    return { mes: c.mes, x, ancho: o.anchoBarra, total: c.total, yTotal: y0 - escala(c.total), segmentos };
  });
  return { ancho: o.margenIzq + cols.length * o.anchoColumna + o.margenDer, alto: o.alto, y0, tope, marcas, barras };
}

/** Etiqueta corta de una marca del eje: `1.5 mil`, `12 mil`, `800`. */
export function etiquetaEje(v: number): string {
  if (v >= 1_000_000) return `${formatearDecimal(v / 1_000_000, v % 1_000_000 === 0 ? 0 : 1)} M`;
  if (v >= 1000) return `${formatearDecimal(v / 1000, v % 1000 === 0 ? 0 : 1)} mil`;
  return formatearNumero(Math.round(v));
}

/** El `aria-label` del gráfico: el rango, el total y el mes con más. */
export function resumenGrafico(cols: readonly ColumnaSugerido[]): string {
  if (cols.length === 0) return "Sugerido por mes: sin meses en la ventana.";
  const rango = `${mesCortoAnio(cols[0].mes)} a ${mesCortoAnio(cols[cols.length - 1].mes)}`;
  const total = cols.reduce((s, c) => s + c.total, 0);
  if (total <= 0) return `Sugerido por mes de ${rango}: ${TEXTO_SIN_SUGERIDO.toLowerCase()}.`;
  const mayor = cols.reduce((a, b) => (b.total > a.total ? b : a));
  return `Sugerido por mes de ${rango}: total ${unidadesU(total)}; el mes con más es ${mesCortoAnio(mayor.mes)}, con ${unidadesU(mayor.total)}.`;
}

// ─── Bandas del IMI a 3 meses (§4.5.1, R21) ───

/** 08l2 (R38): `cubre` = en temporada, bajo la reposición, pero el stock y las llegadas alcanzan hasta el fin (sin color de alerta, con ◆). */
export type BandaNecesidad = BandaImi | "sin_decidir" | "cubre";

/** 08l2 (R38): el estado de un mes de una línea calculada con temporada; `null` en las demás (manda la banda de la 08l). */
export type EstadoTemporadaMes = "fuera" | "cubre" | "recortada";

/** R21: rojo bajo la reposición, ámbar hasta 4, verde hasta máx(8, objetivo), azul por encima. */
export const bandasDe = (p: { objetivo: number; reposicion: number }): Banda => ({ banda_quiebre: p.reposicion, banda_min: 4, banda_max: Math.max(8, p.objetivo) });

/**
 * La banda de un IMI (valor real, decisión 480) o «sin decidir» (R17); `null` sin dato. 08l2 (R38): con `estado = "cubre"`, la variante
 * «cubre hasta el fin»; para un mes fuera de temporada, quien llama pasa el par de fuera de temporada (`parDelMes`).
 */
export function bandaNecesidad(imi: Imi, p: { objetivo: number; reposicion: number }, sinDecidir = false, estado: EstadoTemporadaMes | null = null): BandaNecesidad | null {
  if (sinDecidir) return "sin_decidir";
  if (estado === "cubre") return "cubre";
  return bandaDe(imi, bandasDe(p));
}

/** R38: el estado de temporada del mes `j`: fuera de temporada, «cubre hasta el fin», sugerida recortada o nada. */
export function estadoTemporadaMes(r: Pick<ResultadoNecesidad, "en_temporada" | "cubre_fin" | "recortada">, j: number): EstadoTemporadaMes | null {
  if (r.en_temporada[j] === false) return "fuera";
  if (r.cubre_fin[j] === true) return "cubre";
  if (r.recortada.includes(j)) return "recortada";
  return null;
}

/** El par `{ objetivo, reposicion }` del mes: fuera de temporada, el objetivo fuera de temporada y `min(reposición, objetivo fuera)` (R36). */
export function parDelMes(
  r: Pick<ResultadoNecesidad, "en_temporada">,
  j: number,
  p: { objetivo: number; reposicion: number; temporada?: Pick<ValoresTemporada, "objetivo_fuera"> },
): { objetivo: number; reposicion: number } {
  const of = p.temporada?.objetivo_fuera;
  if (r.en_temporada[j] === false && of !== undefined) return { objetivo: of, reposicion: reposicionFuera(p.reposicion, of) };
  return { objetivo: p.objetivo, reposicion: p.reposicion };
}

/** El mes de fin del tramo de temporada de `j` (`F(j)`, puede caer después de H), o `null` fuera de temporada o sin temporada. */
export function mesDeFin(r: Pick<ResultadoNecesidad, "fin">, j: number, meses: readonly Mes[]): Mes | null {
  const f = r.fin[j];
  if (f === null || f === undefined || meses.length === 0) return null;
  return sumarMes(meses[0], f);
}

/** La cantidad de R5 (la que devolvería al objetivo, sin tope): para explicar un recorte (R35). */
export const cantidadR5 = (r: Pick<ResultadoNecesidad, "venta3" | "base">, j: number, objetivo: number): number =>
  Math.max(0, Math.floor(objetivo * (r.venta3[j] ?? 0) - (r.base[j] ?? 0) + 0.5 + EPS));

/** No se usa «Quiebre» para la banda roja: aquí «quiebre sin solución» es otra cosa (§4.5.1). */
export const NOMBRE_BANDA_NECESIDAD: Record<BandaNecesidad, string> = {
  quiebre: "Bajo el punto de reposición",
  bajo: "Bajo",
  sano: "Sano",
  exceso: "Exceso",
  sin_decidir: "sin decidir",
  cubre: "Cubre hasta el fin",
};
export const GLIFO_BANDA_NECESIDAD: Record<BandaNecesidad, "" | "▼" | "▼▼" | "▲" | "◆"> = { quiebre: "▼▼", bajo: "▼", sano: "", exceso: "▲", sin_decidir: "", cubre: "◆" };

/**
 * Celda de cada banda, solo con tokens del tema. El exceso va en AZUL (`exceso-azul`, índigo #283593 sobre #e8eaf6, 8,7:1), distinto del azul
 * de la marca (y del mes 4 de UX 12), con la franja a la izquierda y el ▲: el color nunca va solo.
 */
export const CLASE_BANDA_NECESIDAD: Record<BandaNecesidad, string> = {
  quiebre: "bg-quiebre-suave text-quiebre",
  bajo: "bg-aviso-suave text-aviso",
  sano: "bg-exito-suave text-exito",
  exceso: "bg-exceso-azul-suave text-exceso-azul shadow-[inset_3px_0_0_var(--color-exceso-azul)]",
  sin_decidir: "text-tinta-suave",
  cubre: "text-tinta",
};

/** 08l2 (§4.4): lo que la leyenda suma si hay alguna línea de temporada visible. */
export const LEYENDA_TEMPORADA: readonly { clave: "fuera" | "cubre"; nombre: string; nota: string }[] = [
  { clave: "fuera", nombre: "fuera de temp.", nota: "IMI sobre la venta baja, con el objetivo fuera de temporada" },
  { clave: "cubre", nombre: "◆ cubre hasta el fin", nota: "bajo la reposición, pero el stock y las llegadas alcanzan hasta el fin de la temporada" },
];

/** La leyenda con los rangos efectivos; la banda «Bajo» se omite si queda vacía (reposición ≥ 4). */
export function leyendaBandas(p: { objetivo: number; reposicion: number }): { banda: BandaImi; nombre: string; rango: string }[] {
  const b = bandasDe(p);
  const filas: { banda: BandaImi; nombre: string; rango: string }[] = [{ banda: "quiebre", nombre: NOMBRE_BANDA_NECESIDAD.quiebre, rango: `menos de ${decimal1(b.banda_quiebre)}` }];
  if (b.banda_quiebre < b.banda_min) filas.push({ banda: "bajo", nombre: NOMBRE_BANDA_NECESIDAD.bajo, rango: `${decimal1(b.banda_quiebre)} a ${decimal1(b.banda_min)}` });
  filas.push({ banda: "sano", nombre: NOMBRE_BANDA_NECESIDAD.sano, rango: `${decimal1(Math.max(b.banda_min, b.banda_quiebre))} a ${decimal1(b.banda_max)}` });
  filas.push({ banda: "exceso", nombre: NOMBRE_BANDA_NECESIDAD.exceso, rango: `más de ${decimal1(b.banda_max)}, o sin venta con stock` });
  return filas;
}

/** R17: venta a 3 meses en 0 porque alguno de los tres meses siguientes tiene venta excluida por registros pendientes. */
export function sinDecidirEn(f: Pick<FilaEntradaApi, "sin_decidir">, r: Pick<ResultadoNecesidad, "venta3">, j: number): boolean {
  if (!f.sin_decidir || f.sin_decidir.length === 0 || (r.venta3[j] ?? 0) > 0) return false;
  return f.sin_decidir.some((k) => k > j && k <= j + 3);
}

// ─── Celdas de mes (§4.5) ───

export type CeldaMes = {
  j: number;
  mes: Mes;
  imi: Imi;
  imiBase: Imi;
  sugerida: number;
  repone: boolean;
  atenuada: boolean;
  quiebre: boolean;
  sinDecidir: boolean;
  sinCubrir: boolean;
  banda: BandaNecesidad | null;
  /** 08l2 (R38): el estado de temporada del mes (`null` en las líneas de todo el año y en los meses sin nada que decir). */
  estado: EstadoTemporadaMes | null;
  /** 08l2: el texto chico de debajo: «fuera de temp.», «cubre hasta abr» o «hasta abr»; `null` si no hay. */
  nota: string | null;
  /** Lo que se ve arriba: «4.5», «2.9 → 6.0» o «sin decidir». */
  texto: string;
  /** El texto para el lector de pantalla («IMI base 2.9, llegan 1,200 u, cierra en 6.0, Sano»). */
  lectura: string;
};

/**
 * Una celda de mes de la tabla. 08l2 (R38): en las líneas calculadas con temporada, el estado del mes manda sobre la banda: fuera de temporada
 * (banda con el par de fuera de temporada), «cubre hasta el fin» (sin color de alerta, ◆) y sugerida recortada («hasta abr»).
 */
export function celdaMes(
  c: Calculada,
  j: number,
  mes: Mes,
  p: { objetivo: number; reposicion: number; temporada?: Pick<ValoresTemporada, "objetivo_fuera"> },
  min: number | null,
): CeldaMes {
  const imi = c.r.imi[j] ?? null;
  const imiBase = c.r.imi_base[j] ?? null;
  const sugerida = c.r.sugerida[j] ?? 0;
  const repone = sugerida > 0;
  const quiebre = c.r.quiebre.includes(j);
  const sinDecidir = sinDecidirEn(c.fila, c.r, j);
  const estado = c.rango ? estadoTemporadaMes(c.r, j) : null;
  const par = parDelMes(c.r, j, p);
  const banda = bandaNecesidad(imi, par, sinDecidir, estado);
  const texto = sinDecidir ? "sin decidir" : repone ? `${textoImi(imiBase)} → ${textoImi(imi)}` : textoImi(imi);
  const indiceFin = c.r.fin[j];
  const fin = (estado === "cubre" || estado === "recortada") && typeof indiceFin === "number" ? sumarMes(mes, indiceFin - j) : null;
  const nota = estado === "fuera" ? "fuera de temp." : estado === "cubre" && fin ? `cubre hasta ${nombreMesCorto(fin)}` : estado === "recortada" && fin ? `hasta ${nombreMesCorto(fin)}` : null;
  const partes: string[] = [];
  if (sinDecidir) partes.push("sin decidir: la venta de los meses siguientes tiene registros pendientes");
  else if (estado === "fuera")
    partes.push(
      repone
        ? `Fuera de temporada: IMI base ${textoImi(imiBase)} sobre su venta baja, llegan ${unidadesU(sugerida)}, cierra en ${textoImi(imi)} (objetivo ${decimal1(par.objetivo)})`
        : `Fuera de temporada: IMI ${textoImi(imi)} sobre su venta baja (objetivo ${decimal1(par.objetivo)})`,
    );
  else if (estado === "cubre" && fin) partes.push(`IMI ${textoImi(imi)}, pero el stock alcanza hasta ${nombreMesCorto(fin)}: no se pide`);
  else if (estado === "recortada" && fin)
    partes.push(`Llegan ${unidadesU(sugerida)}, lo que falta hasta ${nombreMesCorto(fin)} (para volver a ${decimal1(p.objetivo)} harían falta ${unidadesU(cantidadR5(c.r, j, p.objetivo))})`);
  else if (repone) partes.push(`IMI base ${textoImi(imiBase)}, llegan ${unidadesU(sugerida)}, cierra en ${textoImi(imi)}`);
  else partes.push(imi === null ? "sin IMI" : `IMI ${textoImi(imi)}`);
  if (banda !== null && banda !== "sin_decidir" && banda !== "cubre") partes.push(NOMBRE_BANDA_NECESIDAD[banda]);
  if (quiebre) partes.push("quiebre sin solución");
  if (repone && atenuada(sugerida, min)) partes.push("bajo el mínimo por llegada");
  return {
    j,
    mes,
    imi,
    imiBase,
    sugerida,
    repone,
    atenuada: atenuada(sugerida, min),
    quiebre,
    sinDecidir,
    sinCubrir: c.r.sin_cubrir.includes(j),
    banda,
    estado,
    nota,
    texto,
    lectura: partes.join(", "),
  };
}

// ─── Resumen de una fila, subtotales y agrupación (§4.5, R20) ───

/** Las cifras de las columnas fijas de una GMLam. */
export type ResumenFila = { stockHoy: number; stockInicio: number; llegadas: number; venta: number };

export function resumenFila(c: Calculada, ix: Pick<Indices, "iDesde" | "iHasta">): ResumenFila {
  let llegadas = 0;
  let venta = 0;
  for (let j = ix.iDesde; j <= ix.iHasta; j++) {
    llegadas += c.llegadas[j] ?? 0;
    venta += c.fila.venta[j] ?? 0;
  }
  return { stockHoy: c.fila.stock_ini, stockInicio: c.r.stock_ini[ix.iDesde] ?? c.fila.stock_ini, llegadas, venta };
}

/** Un subtotal: suma cantidades; el IMI es Σ stock final ÷ Σ venta a 3 meses (R20), nunca un promedio. Los arreglos van sobre la ventana. */
export type Agregado = ResumenFila & {
  n: number;
  total: number;
  nLlegadas: number;
  sugerida: number[];
  stockFin: number[];
  venta3: number[];
  imi: Imi[];
  /** GMLam en quiebre sin solución en cada mes de la ventana. */
  quiebre: number[];
  /** GMLam con algún mes en quiebre sin solución. */
  enQuiebre: number;
};

export function agregarCalculadas(cs: readonly Calculada[], ix: Pick<Indices, "iDesde" | "iHasta">): Agregado {
  const m = Math.max(0, ix.iHasta - ix.iDesde + 1);
  const ceros = () => Array.from({ length: m }, () => 0);
  const a: Agregado = { n: cs.length, stockHoy: 0, stockInicio: 0, llegadas: 0, venta: 0, total: 0, nLlegadas: 0, sugerida: ceros(), stockFin: ceros(), venta3: ceros(), imi: [], quiebre: ceros(), enQuiebre: 0 };
  for (const c of cs) {
    const r = resumenFila(c, ix);
    a.stockHoy += r.stockHoy;
    a.stockInicio += r.stockInicio;
    a.llegadas += r.llegadas;
    a.venta += r.venta;
    a.total += c.r.total_sugerido;
    a.nLlegadas += c.r.n_llegadas;
    if (c.r.meses_quiebre > 0) a.enQuiebre += 1;
    for (let k = 0; k < m; k++) {
      const j = ix.iDesde + k;
      a.sugerida[k] += c.r.sugerida[j] ?? 0;
      a.stockFin[k] += c.r.stock_fin[j] ?? 0;
      a.venta3[k] += c.r.venta3[j] ?? 0;
    }
    for (const j of c.r.quiebre) if (j >= ix.iDesde && j <= ix.iHasta) a.quiebre[j - ix.iDesde] += 1;
  }
  a.imi = a.stockFin.map((s, k) => imiDe(s, a.venta3[k]));
  return a;
}

export type FilaTabla =
  | { tipo: "total"; clave: string; titulo: string; agg: Agregado }
  | { tipo: "grupo"; clave: string; nivel: 1 | 2; titulo: string; agg: Agregado; abierto: boolean }
  | { tipo: "gmlam"; clave: string; nivel: 0 | 1 | 2; c: Calculada; nombres: NombresFila; resumen: ResumenFila };

/** Por encima de estas filas visibles, los grupos de segundo nivel arrancan plegados (§4.5, como en Inicio). */
export const UMBRAL_PLEGAR = 300;

function valorDeNivel(nivel: NivelAgrupacion, c: Calculada, catalogo: CatalogoNecesidadesApi): { clave: string; titulo: string; orden: number } {
  const f = c.fila;
  switch (nivel) {
    case "grupo":
      return { clave: f.grupo, titulo: etiquetaGrupo(f.grupo), orden: GRUPOS_NECESIDADES.indexOf(f.grupo) };
    case "genero":
      return { clave: `g${f.g}`, titulo: catalogo.generos[f.g]?.nombre ?? "—", orden: 0 };
    case "mundo":
      return { clave: `m${f.m}`, titulo: catalogo.mundos[f.m]?.nombre ?? "—", orden: 0 };
    case "linea":
      return { clave: `l${f.l}`, titulo: catalogo.lineas[f.l]?.nombre ?? "—", orden: 0 };
    case "agrupacion":
      return { clave: `a${f.a}`, titulo: catalogo.agrupaciones[f.a]?.nombre ?? "—", orden: 0 };
    case "temporada":
      return { clave: `t${c.temporada}`, titulo: ETIQUETA_TEMPORADA[c.temporada], orden: TEMPORADAS_NECESIDADES.indexOf(c.temporada) };
  }
}

const signo = (dir: "asc" | "desc") => (dir === "asc" ? 1 : -1);

/** Orden de las GMLam: por total sugerido, por nº de llegadas o por nombre; a igualdad, por nombre y clave (estable). */
export function compararCalculadas(orden: OrdenNecesidades, catalogo: CatalogoNecesidadesApi): (a: Calculada, b: Calculada) => number {
  const nombre = (c: Calculada) => nombresDeFila(c.fila, catalogo).ruta;
  const porNombreYClave = (a: Calculada, b: Calculada) => nombre(a).localeCompare(nombre(b), "es") || (a.fila.clave < b.fila.clave ? -1 : a.fila.clave > b.fila.clave ? 1 : 0);
  return (a, b) => {
    const s = signo(orden.dir);
    if (orden.clave === "gmlam") return s * porNombreYClave(a, b);
    const d = orden.clave === "total" ? a.r.total_sugerido - b.r.total_sugerido : a.r.n_llegadas - b.r.n_llegadas;
    return s * d || porNombreYClave(a, b);
  };
}

export type OpcionesAgrupar = {
  niveles: readonly NivelAgrupacion[];
  catalogo: CatalogoNecesidadesApi;
  orden: OrdenNecesidades;
  ix: Pick<Indices, "iDesde" | "iHasta">;
  /** Si un grupo se ve abierto; `porDefecto` según el nivel y el umbral. Lo elegido a mano manda. */
  abierto?: (clave: string, porDefecto: boolean) => boolean;
  /**
   * Sin agrupación, cuántas GMLam pintar («Mostrar más»): se ORDENAN todas y después se corta, y el Total suma todas (QA 4). Con agrupación
   * no aplica (los grupos se pliegan).
   */
  limite?: number;
};

/**
 * Las filas de la tabla, en una sola lista: el total general arriba de todo; por cada grupo de primer nivel su subtotal y, si está abierto,
 * sus grupos de segundo nivel (o sus GMLam), con los subtotales ARRIBA de lo que suman (§4.5). El grupo «Grupo» sigue el orden fijo Hombre,
 * Mujer, Infantil, Otros; los demás, el mismo orden que las GMLam aplicado a sus sumas.
 */
export function agruparFilas(cs: readonly Calculada[], o: OpcionesAgrupar): FilaTabla[] {
  if (cs.length === 0) return [];
  const comparar = compararCalculadas(o.orden, o.catalogo);
  const abierto = o.abierto ?? ((_: string, d: boolean) => d);
  const niveles = o.niveles.slice(0, 2);
  const plegarSegundo = cs.length > UMBRAL_PLEGAR;
  const filas: FilaTabla[] = [{ tipo: "total", clave: "total", titulo: "Total", agg: agregarCalculadas(cs, o.ix) }];
  const gmlam = (c: Calculada, nivel: 0 | 1 | 2): FilaTabla => ({ tipo: "gmlam", clave: `f:${c.fila.clave}`, nivel, c, nombres: nombresDeFila(c.fila, o.catalogo), resumen: resumenFila(c, o.ix) });

  const nivelar = (lista: readonly Calculada[], k: number, padre: string) => {
    if (k >= niveles.length) {
      const ordenadas = [...lista].sort(comparar);
      const pintar = niveles.length === 0 && o.limite !== undefined ? ordenadas.slice(0, Math.max(0, o.limite)) : ordenadas;
      for (const c of pintar) filas.push(gmlam(c, k as 0 | 1 | 2));
      return;
    }
    const nivel = niveles[k];
    const grupos = new Map<string, { titulo: string; orden: number; cs: Calculada[] }>();
    for (const c of lista) {
      const v = valorDeNivel(nivel, c, o.catalogo);
      const g = grupos.get(v.clave);
      if (g) g.cs.push(c);
      else grupos.set(v.clave, { titulo: v.titulo, orden: v.orden, cs: [c] });
    }
    const conSuma = [...grupos.entries()].map(([clave, g]) => ({ clave, ...g, agg: agregarCalculadas(g.cs, o.ix) }));
    const s = signo(o.orden.dir);
    conSuma.sort((a, b) => {
      if (nivel === "grupo" || nivel === "temporada") return a.orden - b.orden;
      const d = o.orden.clave === "gmlam" ? 0 : o.orden.clave === "total" ? s * (a.agg.total - b.agg.total) : s * (a.agg.nLlegadas - b.agg.nLlegadas);
      return d || (o.orden.clave === "gmlam" ? s : 1) * a.titulo.localeCompare(b.titulo, "es") || (a.clave < b.clave ? -1 : 1);
    });
    for (const g of conSuma) {
      const clave = `${padre}/${nivel}:${g.clave}`;
      const porDefecto = k === 0 ? true : !plegarSegundo;
      const ab = abierto(clave, porDefecto);
      filas.push({ tipo: "grupo", clave, nivel: (k + 1) as 1 | 2, titulo: g.titulo, agg: g.agg, abierto: ab });
      if (ab) nivelar(g.cs, k + 1, clave);
    }
  };
  nivelar(cs, 0, "");
  return filas;
}

// ─── Tarjetas del celular (§4.8) ───

/** Los meses con sugerida: «feb 1,840 · may 1,200». */
/** 08l2 (§4.5): «fuera de temp.» o «hasta abr» (sugerida recortada) para un mes de una línea calculada con temporada; `null` si nada. */
export function notaMesTarjeta(c: Pick<Calculada, "r" | "rango">, j: number, meses: readonly Mes[]): string | null {
  if (!c.rango) return null;
  const e = estadoTemporadaMes(c.r, j);
  if (e === "fuera") return "fuera de temp.";
  const fin = e === "recortada" ? mesDeFin(c.r, j, meses) : null;
  return fin ? `hasta ${nombreMesCorto(fin)}` : null;
}

export function mesesConSugerida(c: Calculada, meses: readonly Mes[], ix: Pick<Indices, "iDesde" | "iHasta">, min: number | null): { mes: Mes; u: number; atenuada: boolean; nota?: string }[] {
  const salida: { mes: Mes; u: number; atenuada: boolean; nota?: string }[] = [];
  for (let j = ix.iDesde; j <= ix.iHasta; j++) {
    const u = c.r.sugerida[j] ?? 0;
    if (u <= 0) continue;
    const nota = notaMesTarjeta(c, j, meses);
    salida.push(nota ? { mes: meses[j] ?? "", u, atenuada: atenuada(u, min), nota } : { mes: meses[j] ?? "", u, atenuada: atenuada(u, min) });
  }
  return salida;
}

/** «ene 450 (hasta abr) · may 210 (fuera de temp.)». */
export const textoMesesConSugerida = (xs: readonly { mes: Mes; u: number; nota?: string }[]): string =>
  xs.map((x) => `${nombreMesCorto(x.mes)} ${unidades(x.u)}${x.nota ? ` (${x.nota})` : ""}`).join(" · ");

/** 08l2 (§4.5): «se agota en abr» de una línea calculada con temporada; `null` en las demás. */
export function textoSeAgota(c: Pick<Calculada, "temporada" | "rango">, fines: Pick<ValoresTemporada, "fin_verano" | "fin_invierno"> | undefined): string | null {
  if (!c.rango || !fines || c.temporada === "todo") return null;
  return `se agota en ${nombreMesNumero(c.temporada === "verano" ? fines.fin_verano : fines.fin_invierno)}`;
}

/**
 * El peor IMI de cierre de la ventana (la tarjeta del celular): el menor número; sin números, «sin venta» antes que «—». `null` si la ventana
 * está vacía. 08l2 (R36 y R38): con `p`, cada mes se mide contra su propio par (`parDelMes`: fuera de temporada, el objetivo y la reposición
 * de fuera de temporada sobre la venta baja), el orden es por `IMI / reposición` del mes y los meses «cubre hasta el fin» no cuentan (se agotan
 * a propósito); si todos los meses de la ventana son «cubre», sale el primero con la banda «cubre» (sin color de alerta). `banda` es la del
 * mes elegido con su par; `null` sin `p`. Sin temporada (el mismo par en todos los meses) el orden es el de la 08l.
 */
export function peorImi(
  c: Pick<Calculada, "r" | "rango">,
  ix: Pick<Indices, "iDesde" | "iHasta">,
  p?: { objetivo: number; reposicion: number; temporada?: Pick<ValoresTemporada, "objetivo_fuera"> },
): { j: number; imi: Imi; banda: BandaNecesidad | null } | null {
  let numero: { j: number; imi: number; clave: number } | null = null;
  let infinito: { j: number; imi: Imi } | null = null;
  let nulo: { j: number; imi: Imi } | null = null;
  let cubre: { j: number; imi: Imi } | null = null;
  for (let j = ix.iDesde; j <= ix.iHasta; j++) {
    const imi = c.r.imi[j] ?? null;
    if (c.rango && estadoTemporadaMes(c.r, j) === "cubre") {
      cubre ??= { j, imi };
      continue;
    }
    if (typeof imi === "number") {
      const reposicion = p ? parDelMes(c.r, j, p).reposicion : 0;
      const clave = reposicion > 0 ? imi / reposicion : imi;
      if (numero === null || clave < numero.clave) numero = { j, imi, clave };
    } else if (imi === "inf") infinito ??= { j, imi };
    else nulo ??= { j, imi };
  }
  const peor = numero ?? infinito ?? nulo ?? cubre;
  if (!peor) return null;
  const estado = c.rango ? estadoTemporadaMes(c.r, peor.j) : null;
  return { j: peor.j, imi: peor.imi, banda: p ? bandaNecesidad(peor.imi, parDelMes(c.r, peor.j, p), false, estado === "cubre" ? "cubre" : null) : null };
}

// ─── Ajustes manuales de la sesión (R13, decisión 524) ───

/** `clave GMLam → mes calendario → unidades` (entero, puede ser negativo). Vive en `sessionStorage`; nunca viaja al servidor. */
export type AjustesSesion = Readonly<Record<string, Readonly<Record<Mes, number>>>>;

export const claveAjustes = (perfilId: string): string => `necesidades:ajustes:${perfilId}`;

const MES_AJUSTE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_AJUSTE = 100_000_000;

/** Lectura tolerante: solo meses `aaaa-mm` con enteros distintos de 0 y acotados; lo demás se ignora. Nunca lanza. */
export function leerAjustes(texto: string | null | undefined): AjustesSesion {
  if (!texto) return {};
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return {};
  }
  if (typeof crudo !== "object" || crudo === null || Array.isArray(crudo)) return {};
  const salida: Record<string, Record<Mes, number>> = {};
  for (const [clave, meses] of Object.entries(crudo as Record<string, unknown>)) {
    if (typeof meses !== "object" || meses === null || Array.isArray(meses)) continue;
    const limpio: Record<Mes, number> = {};
    for (const [mes, u] of Object.entries(meses as Record<string, unknown>)) {
      if (MES_AJUSTE.test(mes) && typeof u === "number" && Number.isInteger(u) && u !== 0 && Math.abs(u) <= MAX_AJUSTE) limpio[mes] = u;
    }
    if (Object.keys(limpio).length > 0) salida[clave] = limpio;
  }
  return salida;
}

/** Cuando corre el mes, se descartan los ajustes de meses ≤ k′ (R13). */
export function descartarAjustesVencidos(a: AjustesSesion, kPrima: Mes): AjustesSesion {
  const salida: Record<string, Record<Mes, number>> = {};
  for (const [clave, meses] of Object.entries(a)) {
    const vigentes = Object.fromEntries(Object.entries(meses).filter(([mes]) => mes > kPrima));
    if (Object.keys(vigentes).length > 0) salida[clave] = vigentes;
  }
  return salida;
}

/** El ajuste de una GMLam como arreglo sobre `meses`, o `undefined` si no tiene ninguno en esos meses. */
export function ajusteDeFila(a: AjustesSesion, clave: string, meses: readonly Mes[]): number[] | undefined {
  const delaFila = a[clave];
  if (!delaFila) return undefined;
  let alguno = false;
  const x = meses.map((m) => {
    const u = delaFila[m] ?? 0;
    if (u !== 0) alguno = true;
    return u;
  });
  return alguno ? x : undefined;
}

/** Pone (o, con 0, quita) el ajuste de un mes. */
export function conAjuste(a: AjustesSesion, clave: string, mes: Mes, unidadesAjuste: number): AjustesSesion {
  const u = Math.trunc(unidadesAjuste);
  const meses = Object.fromEntries(Object.entries(a[clave] ?? {}).filter(([m]) => m !== mes));
  if (u !== 0 && Number.isFinite(u)) meses[mes] = u;
  const resto = Object.fromEntries(Object.entries(a).filter(([k]) => k !== clave));
  return Object.keys(meses).length > 0 ? { ...resto, [clave]: meses } : resto;
}

/** «Quitar ajustes»: los de una GMLam, o todos. */
export const sinAjustes = (a: AjustesSesion, clave?: string): AjustesSesion => (clave === undefined ? {} : Object.fromEntries(Object.entries(a).filter(([k]) => k !== clave)));

// ─── Corrección de temporada de la sesión (08l2, R41, decisión 555) ───

export const claveCorrecciones = (perfilId: string): string => `necesidades:temporadas:${perfilId}`;

const MAX_CLAVE_CORRECCION = 120;

/**
 * Un mapa de correcciones sin prototipo: una clave como `__proto__` o `constructor` (lo que venga de `sessionStorage` es del navegador y
 * puede estar manipulado) queda como dato propio y nunca toca ni lee `Object.prototype`.
 */
function mapaCorrecciones(entradas: Iterable<readonly [string, TemporadaNecesidades]> = []): Record<string, TemporadaNecesidades> {
  const salida = Object.create(null) as Record<string, TemporadaNecesidades>;
  for (const [clave, t] of entradas) salida[clave] = t;
  return salida;
}

/** La corrección de una GMLam, solo si es propia del mapa (nunca algo heredado como `constructor`). */
export const correccionDe = (c: CorreccionesTemporada, clave: string): TemporadaNecesidades | undefined => (Object.hasOwn(c, clave) ? c[clave] : undefined);

/** Lectura tolerante: solo `clave → "verano" | "invierno" | "todo"`; lo demás se ignora. Nunca lanza. Devuelve un mapa sin prototipo. */
export function leerCorrecciones(texto: string | null | undefined): CorreccionesTemporada {
  if (!texto) return mapaCorrecciones();
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return mapaCorrecciones();
  }
  if (typeof crudo !== "object" || crudo === null || Array.isArray(crudo)) return mapaCorrecciones();
  const salida = mapaCorrecciones();
  for (const [clave, t] of Object.entries(crudo as Record<string, unknown>)) {
    if (clave.length > 0 && clave.length <= MAX_CLAVE_CORRECCION && typeof t === "string" && (TEMPORADAS_NECESIDADES as readonly string[]).includes(t)) salida[clave] = t as TemporadaNecesidades;
  }
  return salida;
}

/** «Tratar como»: pone la corrección de una GMLam, o con `null` («Según la marca») la quita. */
export function conCorreccion(c: CorreccionesTemporada, clave: string, t: TemporadaNecesidades | null): CorreccionesTemporada {
  const resto = Object.entries(c).filter(([k]) => k !== clave);
  return mapaCorrecciones(t === null ? resto : [...resto, [clave, t] as const]);
}

/** «Quitar ajustes» borra también la corrección de esa GMLam (o todas, sin clave). */
export const sinCorreccion = (c: CorreccionesTemporada, clave?: string): CorreccionesTemporada =>
  mapaCorrecciones(clave === undefined ? [] : Object.entries(c).filter(([k]) => k !== clave));

// ─── Textos de la temporada de una fila (§4.4 y §4.6) ───

const DE_TEMPORADA: Record<TemporadaNecesidades, string> = { verano: "de verano", invierno: "de invierno", todo: "de todo el año" };

/** El motivo de la temporada que vino de la API (R30), reconstruido de la fila: marca única, mayoría o sin mayoría. */
export function motivoDeFila(f: Pick<FilaEntradaApi, "temporada" | "temporada_mezcla">): "marca" | "mayoria" | "sin_mayoria" {
  const m = f.temporada_mezcla;
  if (!m) return "marca";
  const marca: TemporadaNecesidades = f.temporada ?? "todo";
  return 2 * m[marca] > 100 ? "mayoria" : "sin_mayoria";
}

/** «el 80 % de su venta proyectada es de agrupaciones de verano y el 20 %, de todo el año». */
export function textoMezcla(m: MezclaTemporada, ganadora: TemporadaNecesidades): string {
  const otras = TEMPORADAS_NECESIDADES.filter((t) => t !== ganadora && m[t] > 0).map((t) => `el ${m[t]} %, ${DE_TEMPORADA[t]}`);
  const cola = otras.length === 0 ? "" : otras.length === 1 ? ` y ${otras[0]}` : `, ${otras.slice(0, -1).join(", ")} y ${otras[otras.length - 1]}`;
  return `el ${m[ganadora]} % de su venta proyectada es de agrupaciones ${DE_TEMPORADA[ganadora]}${cola}`;
}

/** «(verano 45 %, invierno 40 %, todo el año 15 %)». */
export const textoPorcentajesMezcla = (m: MezclaTemporada): string => `(verano ${m.verano} %, invierno ${m.invierno} %, todo el año ${m.todo} %)`;

/**
 * El `sr-only` del chip de temporada (§4.4): por qué tiene esa temporada y, si es de temporada, cuándo se agota. `fines` ausente = sin el
 * mes de fin (p. ej. con «Agotar» apagado).
 */
export function lecturaTemporada(c: Pick<Calculada, "fila" | "temporada" | "cambiada">, fines?: Pick<ValoresTemporada, "fin_verano" | "fin_invierno">): string {
  const t = c.temporada;
  const etq = ETIQUETA_TEMPORADA[t];
  const seAgota = t !== "todo" && fines ? `; se agota en ${nombreMesNumero(t === "verano" ? fines.fin_verano : fines.fin_invierno)}` : "";
  if (c.cambiada) return `${etq} por la corrección de esta sesión${seAgota}`;
  const m = c.fila.temporada_mezcla;
  const motivo = motivoDeFila(c.fila);
  if (m && motivo === "sin_mayoria") return `${etq}: ninguna marca llega a la mitad de su venta ${textoPorcentajesMezcla(m)}`;
  if (m) return `${etq}: ${textoMezcla(m, t)}${seAgota}`;
  return `${etq} por la marca de su agrupación de estacionalidad${seAgota}`;
}

// ─── Lectura (V-8: solo la base viaja al servidor) ───

export const URL_NECESIDADES = "/api/necesidades";
export const URL_PARAMETROS_NECESIDADES = "/api/necesidades/parametros";

/** La URL de las entradas: solo depende de la base (objetivo, ventana, interruptor y filtros se resuelven en el navegador). */
export const urlNecesidades = (base: BaseVenta | null): string => (base === null ? URL_NECESIDADES : `${URL_NECESIDADES}?base=${base}`);

// ─── Guardar como predeterminados (§3.4 y §4.2) ───

export type CuerpoPredeterminados = {
  base_version: number;
  objetivo: number;
  reposicion: number;
  desde_offset: number;
  hasta_offset: number;
  lead_meses: number;
  base_venta: BaseVenta;
  /** 08l2: los de temporada (opcionales en el `PUT`: sin ellos se conservan los vigentes). */
  fin_verano?: number;
  fin_invierno?: number;
  objetivo_fuera?: number;
  nota?: string;
};

/**
 * El cuerpo del `PUT` con la ventana en offsets desde el mes actual de Lima (R24). `error` si no se puede guardar: una ventana que empieza
 * antes del mes actual (p. ej. en enero con diciembre todavía sin cerrar) o que pasa de 23 meses.
 */
export function cuerpoPredeterminados(
  mesActual: Mes,
  baseVersion: number,
  v: ValoresCalculo,
  nota: string,
  temporada?: ValoresTemporada,
): { cuerpo: CuerpoPredeterminados; error: string | null } {
  const desde_offset = diferenciaMeses(mesActual, v.ventana.desde);
  const hasta_offset = diferenciaMeses(mesActual, v.ventana.hasta);
  const lead_meses = diferenciaMeses(mesActual, v.ventana.primer_mes);
  const t = nota.trim();
  const cuerpo: CuerpoPredeterminados = {
    base_version: baseVersion,
    objetivo: v.objetivo,
    reposicion: v.reposicion,
    desde_offset,
    hasta_offset,
    lead_meses,
    base_venta: v.base,
    ...(temporada ? { fin_verano: temporada.fin_verano, fin_invierno: temporada.fin_invierno, objetivo_fuera: temporada.objetivo_fuera } : {}),
    ...(t ? { nota: t } : {}),
  };
  const max = LIMITES_NECESIDADES.offsetMax;
  let error: string | null = null;
  if (desde_offset < 0 || lead_meses < 0) error = "La ventana o el primer mes en que se puede sugerir empiezan antes del mes actual: así no se pueden guardar como predeterminados.";
  else if (hasta_offset > max) error = `La ventana llega más allá de ${max} meses desde el actual: así no se puede guardar como predeterminado.`;
  else if (t.length > LIMITES_NECESIDADES.notaMax) error = `La nota no puede superar ${LIMITES_NECESIDADES.notaMax} caracteres.`;
  return { cuerpo, error };
}

/** «del mes +1 al +7, primer mes +2» (cómo se guardan: relativos al mes actual, Q8). */
export const textoOffsets = (p: { desde_offset: number; hasta_offset: number; lead_meses: number }): string =>
  `meses +${p.desde_offset} a +${p.hasta_offset} desde el actual; primer mes +${p.lead_meses}`;

// ─── Panel del flujo y Excel (§4.6 y §4.7) ───

/** Los parámetros con que se calculó la tabla, en la forma del panel del flujo y del Excel (índices de `meses`, 0 = `k'+1`). */
export type ParametrosConIndices = Indices & { objetivo: number; reposicion: number; incluyeSinOc: boolean; base: BaseVenta };

export const parametrosConIndices = (p: ParametrosCalculoVista, ix: Indices, base: BaseVenta): ParametrosConIndices => ({
  objetivo: p.objetivo,
  reposicion: p.reposicion,
  iDesde: ix.iDesde,
  iHasta: ix.iHasta,
  iPrimer: ix.iPrimer,
  incluyeSinOc: p.incluyeSinOc,
  base,
});

/** La GMLam del panel abierto (`nl`), entre TODAS las calculadas (el panel sigue abierto aunque un filtro la oculte); `null` si no está. */
export const calculadaDe = (cs: readonly Calculada[], nl: string | null): Calculada | null => (nl === null ? null : (cs.find((c) => c.fila.clave === nl) ?? null));

/**
 * Lo que exporta el Excel: cada GMLam filtrada con su resultado (ya con los ajustes de la sesión) y su ajuste por mes. 08l2: `temporada` es
 * la de la línea con la corrección de sesión incluida (el código `T` del bloque, R41); ausente = todo el año.
 */
export function gmlamsExcel(
  cs: readonly Calculada[],
  ajustes: AjustesSesion,
  meses: readonly Mes[],
): { fila: FilaEntradaApi; resultado: ResultadoNecesidad; ajuste?: number[]; temporada?: "verano" | "invierno" }[] {
  return cs.map((c) => {
    const ajuste = ajusteDeFila(ajustes, c.fila.clave, meses);
    const t = c.temporada !== "todo" ? { temporada: c.temporada } : {};
    return ajuste ? { fila: c.fila, resultado: c.r, ajuste, ...t } : { fila: c.fila, resultado: c.r, ...t };
  });
}

/**
 * `GET /api/flujo/llegadas` UNA vez para el Excel, con los filtros compartidos (y «Mis líneas»): la regla del comprador (decisión 297) la
 * aplica el servidor. El libro se queda con las llegadas de las GMLam exportadas.
 */
export function urlLlegadasExcel(f: Pick<FiltrosCompartidos, "genero" | "mundo" | "linea" | "agrupacion">, mias: boolean): string {
  const q = new URLSearchParams();
  if (f.genero) q.set("genero_id", f.genero);
  if (f.mundo) q.set("mundo_id", f.mundo);
  if (f.linea) q.set("linea_id", f.linea);
  if (f.agrupacion) q.set("agrupacion_marca_id", f.agrupacion);
  if (mias) q.set("mio", "1");
  const s = q.toString();
  return s === "" ? "/api/flujo/llegadas" : `/api/flujo/llegadas?${s}`;
}

/** Los filtros de la pantalla en palabras, para la hoja Resumen: «Género: HOMBRE · Grupo: Mujer, Otros · búsqueda: denim» o «Sin filtros». */
export function textoFiltrosExcel(
  f: Pick<UrlNecesidades, "genero" | "mundo" | "linea" | "agrupacion" | "grupos" | "decisiones" | "q"> & { temporadas?: readonly TemporadaNecesidades[] },
  o: { catalogo: CatalogoNecesidadesApi; mias: boolean; anio: number },
): string {
  const nombre = (lista: readonly { id: string | null; nombre: string }[], id: string | null) => (id === null ? null : (lista.find((x) => x.id === id)?.nombre ?? null));
  const partes = [
    o.mias ? "Mis líneas" : null,
    nombre(o.catalogo.generos, f.genero) ? `Género: ${nombre(o.catalogo.generos, f.genero)}` : null,
    nombre(o.catalogo.mundos, f.mundo) ? `Mundo: ${nombre(o.catalogo.mundos, f.mundo)}` : null,
    nombre(o.catalogo.lineas, f.linea) ? `Línea: ${nombre(o.catalogo.lineas, f.linea)}` : null,
    nombre(o.catalogo.agrupaciones, f.agrupacion) ? `Agrupación: ${nombre(o.catalogo.agrupaciones, f.agrupacion)}` : null,
    f.grupos.length > 0 ? `Grupo: ${f.grupos.map(etiquetaGrupo).join(", ")}` : null,
    f.decisiones.length > 0 ? `Decisión ${o.anio}: ${f.decisiones.map((d) => ETIQUETA_DECISION[d]).join(", ")}` : null,
    f.temporadas && f.temporadas.length > 0 ? `Temporada: ${f.temporadas.map((t) => ETIQUETA_TEMPORADA[t]).join(", ")}` : null,
    f.q.trim() !== "" ? `búsqueda: ${f.q.trim()}` : null,
  ].filter((x): x is string => x !== null);
  return partes.length > 0 ? partes.join(" · ") : "Sin filtros";
}
