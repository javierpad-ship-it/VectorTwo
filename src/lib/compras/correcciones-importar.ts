import { aCodigo, esEquivalenciaGenerica, esEquivalenciaIgualALinea, normalizarNombre } from "@/lib/arbol/normalizar";
import { buscarEnCatalogo, resolverCatalogo } from "@/lib/arbol/importar";
import { resolverGml } from "@/lib/arbol/nivel/resolver";
import { buscarMarcasParecidas } from "@/lib/marcas/parecidas";
import { FECHA_INVALIDA, aIso, leerFecha } from "@/lib/tiendas/fechas";
import { crearSugeridor, similitud } from "@/lib/ventas/sugerir-mapeo";
import { esCodigoAamm, esCodigoValido, normalizarCodigo } from "./agrupadores/codigos";
import { fallaEmbarqueDeFila, fallaViajeDeFila, type CatalogoAgrupadoresCompra } from "./agrupadores/importar";
import { mesDeDestino } from "./agrupadores/movimiento";
import { claveCorreccion, claveDondeCorreccion, lugarDeCorreccion, type CorreccionImportar, type FilaImportacionCompra } from "./esquemas";
import type { EstadoImportacionCompras } from "./importar";
import { claveProveedor } from "./proveedores";
import { fundirEntregas, resolverUnidadDeMarca, type MarcaCompra } from "./reglas";
import { MAX_ENTREGAS, MAX_UNIDADES_LINEA, TIPOS_LINEA_DISPONIBLES, type Mes, type TipoLinea } from "./tipos";
import type {
  AvisoImportacionCompra,
  CampoArchivoCompra,
  CampoCorregible,
  CeldaCorregidaApi,
  CorreccionAplicadaApi,
  CorreccionDescartadaApi,
  FilaOmitidaCompra,
  LineaImportacionApi,
  MotivoOmisionCompra,
  PorCorregirApi,
  ReporteImportacionComprasApi,
} from "./tipos-api";

/**
 * 08n · El importador de compras corrige en pantalla (docs/modulos/08n-importador-corrige-en-pantalla.md). PURO: sin base, sin reloj, sin
 * azar. Lo usan `importar.ts` (lectura tolerante de LLEGADA y ENTREGAS y los pasos de marca, GML y entregas, extraídos para que no haya dos
 * reglas) y el servicio (`corregirFilas` antes de previsualizar y `completarReporteCorrecciones` al final).
 *
 *  - CORREGIR ES REESCRIBIR LA CELDA con su valor canónico (§3.4): el resto del importador (clave, huella, motivos, agrupadores, avisos) no
 *    cambia, y el archivo corregido que se descarga (`celdas_corregidas`) produce lo mismo al reimportarlo (R9).
 *  - Una corrección por valor solo toca las filas con ese texto QUE FALLAN por ese campo (B1). La de la fila manda sobre la del lote.
 *  - Una corrección que no vale con el estado fresco no se aplica: la fila se evalúa con lo que dice el archivo y, si falla, sale con
 *    `correccion_invalida` (§3.4, R6).
 */

// ─── Tipos de dominio ───

/** Una fila del archivo de compras con las tres columnas de agrupador (opcionales: M8 no las trae). */
export type FilaCorregible = FilaImportacionCompra & { viaje?: string; embarque?: string; paquete?: string };

/** Lo que hace falta para diagnosticar y corregir: el estado del importador y, si alguna fila trae VIAJE, EMBARQUE o PAQUETE, los agrupadores. */
export type CatalogoCorrecciones = {
  estado: EstadoImportacionCompras;
  /** `null` si ninguna fila trae columnas de agrupador (el servicio no los carga, I1). */
  agrupadores: CatalogoAgrupadoresCompra | null;
  /** Por defecto `TIPOS_LINEA_DISPONIBLES` (como `previsualizarImportacionCompras`). */
  tipos_disponibles?: readonly TipoLinea[];
};

/** Una familia corregible que falla en una fila: con el motivo y el detalle que daría `procesarFila` (o el gancho de agrupadores). */
export type FallaCorregible = { campo: CampoCorregible; motivo: MotivoOmisionCompra; detalle: string };

export type DiagnosticoFila = {
  /** Una por familia, en el orden marca, GML, llegada o entregas, viaje y embarque. */
  fallas: FallaCorregible[];
  /** El mes de la única entrega de la fila (de ENTREGAS o de LLEGADA, aunque no sumen); `null` si no se pudo leer o si hay varias. */
  mes: Mes | null;
};

// ─── Lectores de celdas (los usa también `importar.ts`) ───

/** Entero ≥ 0 (acepta `500`, `500.0`, `500,00` y espacios; `1,000` NO: es ambiguo y se rechaza). */
export function leerEntero(texto: string): number | null {
  const t = texto.trim().replace(/\s+/g, "");
  if (!/^\d+(?:[.,]0{1,2})?$/.test(t)) return null;
  const n = Number(t.replace(/[.,]0{1,2}$/, ""));
  return Number.isSafeInteger(n) ? n : null;
}

/** `ESPECIFICA` (o vacío), `UNA_MARCA` o `VARIAS_MARCAS`. */
export function leerTipo(texto: string): TipoLinea | "invalido" {
  const c = aCodigo(texto);
  if (c === "" || c === "ESPECIFICA") return "especifica";
  if (c === "UNA_MARCA" || c === "UNAMARCA") return "barrer_marca";
  if (c === "VARIAS_MARCAS" || c === "VARIASMARCAS") return "barrer_mezcla";
  return "invalido";
}

const ANIO_MIN = 2000;
const ANIO_MAX = 2100;
const dos = (n: number) => String(n).padStart(2, "0");
const mesDePartes = (anio: number, mes: number): Mes | null => (anio >= ANIO_MIN && anio <= ANIO_MAX && mes >= 1 && mes <= 12 ? `${anio}-${dos(mes)}` : null);

/** Nombres y abreviaturas de los meses en castellano e inglés (sin tildes, en mayúsculas). `SET` y `SEP` valen igual. */
const NOMBRES_MES: Record<string, number> = {
  ENE: 1, ENERO: 1, JAN: 1, JANUARY: 1,
  FEB: 2, FEBRERO: 2, FEBRUARY: 2,
  MAR: 3, MARZO: 3, MARCH: 3,
  ABR: 4, ABRIL: 4, APR: 4, APRIL: 4,
  MAY: 5, MAYO: 5,
  JUN: 6, JUNIO: 6, JUNE: 6,
  JUL: 7, JULIO: 7, JULY: 7,
  AGO: 8, AGOSTO: 8, AUG: 8, AUGUST: 8,
  SET: 9, SEP: 9, SEPT: 9, SETIEMBRE: 9, SEPTIEMBRE: 9, SEPTEMBER: 9,
  OCT: 10, OCTUBRE: 10, OCTOBER: 10,
  NOV: 11, NOVIEMBRE: 11, NOVEMBER: 11,
  DIC: 12, DICIEMBRE: 12, DEC: 12, DECEMBER: 12,
};

const sinTildesMayusculas = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/** El número de mes de un nombre o abreviatura (`dic`, `Diciembre`, `Sept.`); `null` si no lo es. */
function numeroDeNombreMes(texto: string): number | null {
  const t = sinTildesMayusculas(texto.trim()).replace(/\.$/, "");
  return NOMBRES_MES[t] ?? null;
}

const ORIGEN_EXCEL_MS = Date.UTC(1899, 11, 30);
const MS_POR_DIA = 86_400_000;

// Las mismas dos formas de `leerFecha` (tiendas, regla 7): solo para saber por cuál entró una fecha con día.
const ANIO_PRIMERO = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/;

/**
 * §3.1 (decisión 543): el mes de una celda de LLEGADA o de una parte de ENTREGAS. `tolerado` = la forma admitía otra lectura y lleva el aviso
 * `fecha_leida_como_mes`. Las formas con día pasan por `leerFecha` (una sola regla de día primero en todo el importador): lo que entra por
 * día primero es `tolerado`; lo que entra por año primero, no. El número de serie de Excel (cinco cifras) solo con `admiteSerie` (LLEGADA).
 * `null` si es ambiguo (`12/26`, `11/12`), no es un mes (`2026`, `12`) o no existe (`31/02/2026`).
 */
export function leerMesTolerante(texto: string, opciones: { admiteSerie: boolean }): { mes: Mes; tolerado: boolean } | null {
  const t = texto.trim();
  if (t === "") return null;

  // aaaa-mm · aaaa/mm: sin aviso.
  const am = /^(\d{4})[-/](\d{1,2})$/.exec(t);
  if (am) {
    const mes = mesDePartes(Number(am[1]), Number(am[2]));
    return mes ? { mes, tolerado: false } : null;
  }

  // Con día, mes y año: `leerFecha` (día primero o año primero).
  if (/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(t)) {
    const f = leerFecha(t);
    if (f === null || f === FECHA_INVALIDA) return null;
    const mes = mesDePartes(Number(f.slice(0, 4)), Number(f.slice(5, 7)));
    return mes ? { mes, tolerado: !ANIO_PRIMERO.test(t) } : null;
  }

  // mm/aaaa · mm-aaaa (año de cuatro cifras): con aviso.
  const ma = /^(\d{1,2})[-/](\d{4})$/.exec(t);
  if (ma) {
    const mes = mesDePartes(Number(ma[2]), Number(ma[1]));
    return mes ? { mes, tolerado: true } : null;
  }

  // Nombre del mes y año de dos o cuatro cifras: `dic-26`, `dic 2026`, `diciembre 2026`, `Dec-26`. Con aviso.
  const nm = /^([A-Za-zÀ-ÿ]+\.?)[\s\-/]*(\d{2}|\d{4})$/.exec(t);
  if (nm) {
    const n = numeroDeNombreMes(nm[1]);
    if (n === null) return null;
    const anio = nm[2].length === 2 ? 2000 + Number(nm[2]) : Number(nm[2]);
    const mes = mesDePartes(anio, n);
    return mes ? { mes, tolerado: true } : null;
  }

  // Número de serie de Excel (cinco cifras), solo en LLEGADA (I3: en ENTREGAS serían unidades sin `:`).
  if (opciones.admiteSerie && /^\d{5}(?:\.0+)?$/.test(t)) {
    const d = new Date(ORIGEN_EXCEL_MS + Math.floor(Number(t)) * MS_POR_DIA);
    const mes = mesDePartes(d.getUTCFullYear(), d.getUTCMonth() + 1);
    return mes ? { mes, tolerado: true } : null;
  }
  return null;
}

/**
 * La propuesta para una LLEGADA que no se pudo leer (§3.5; nunca se aplica sola): un nombre de mes sin año (`diciembre`) toma el año de
 * FECHA_COMPRA, o el siguiente si ese mes ya pasó; si no, lo que `leerMesTolerante` alcance a leer. `null` si nada.
 */
export function sugerirMes(texto: string, fechaCompra: string): Mes | null {
  const leido = leerMesTolerante(texto, { admiteSerie: true });
  if (leido) return leido.mes;
  const n = numeroDeNombreMes(texto);
  const f = /^(\d{4})-(\d{2})/.exec(fechaCompra.trim());
  if (n === null || !f) return null;
  const anio = Number(f[1]);
  return mesDePartes(n < Number(f[2]) ? anio + 1 : anio, n);
}

/** Lo que se leyó de LLEGADA o de ENTREGAS como un mes con aviso: el texto original y el mes. */
export type FechaLeidaComoMes = { texto: string; mes: Mes };

export type EntregasLeidas =
  | { ok: true; entregas: { periodo: Mes; unidades: number }[]; leidas: FechaLeidaComoMes[] }
  | { ok: false; detalle: string; sugerencia: { periodo: Mes; unidades: number | null }[] };

/** Detalle de §3.1 para varias fechas sin unidades (el editor se abre con esos meses y las unidades vacías). */
export const DETALLE_FALTAN_UNIDADES = "Faltan las unidades de cada mes: escribe mes:unidades (2026-11:300;2026-12:200) o corrígelo aquí.";

/**
 * §3.1: `ENTREGAS` tolerante. Las partes se separan con `;` o con un salto de línea (la coma no separa); cada parte se corta en su ÚLTIMO
 * `:`. Una celda con una sola fecha sin `:` es una entrega con todas las `unidades`; varias fechas sin unidades son un error con la propuesta
 * de los meses leídos. Los meses repetidos se funden y hasta `MAX_ENTREGAS`. La suma la comprueba `procesarFila`. `unidades` nulo = no se
 * pudieron leer (solo el diagnóstico): la entrega única queda con 0.
 */
export function leerEntregasTolerante(texto: string, unidades: number | null): EntregasLeidas {
  const partes = texto
    .split(/[;\r\n]+/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
  if (partes.length === 0) return { ok: false, detalle: "Las entregas están vacías.", sugerencia: [] };

  const leidas: FechaLeidaComoMes[] = [];
  const sugerencia: { periodo: Mes; unidades: number | null }[] = [];
  const anotar = (textoMes: string, m: { mes: Mes; tolerado: boolean }) => {
    if (m.tolerado) leidas.push({ texto: textoMes, mes: m.mes });
  };

  // Ninguna parte trae `:`.
  if (partes.every((p) => !p.includes(":"))) {
    const meses = partes.map((p) => ({ p, m: leerMesTolerante(p, { admiteSerie: false }) }));
    const malo = meses.find((x) => x.m === null);
    if (malo) return { ok: false, detalle: `«${malo.p}» no tiene la forma aaaa-mm:unidades.`, sugerencia: meses.flatMap((x) => (x.m ? [{ periodo: x.m.mes, unidades: null }] : [])) };
    if (partes.length === 1) {
      const m = meses[0].m as { mes: Mes; tolerado: boolean };
      anotar(partes[0], m);
      return { ok: true, entregas: [{ periodo: m.mes, unidades: unidades ?? 0 }], leidas };
    }
    return { ok: false, detalle: DETALLE_FALTAN_UNIDADES, sugerencia: fundirSugerencia(meses.map((x) => ({ periodo: (x.m as { mes: Mes }).mes, unidades: null }))) };
  }

  const salida: { periodo: Mes; unidades: number }[] = [];
  let falla: string | null = null;
  for (const p of partes) {
    const corte = p.lastIndexOf(":");
    if (corte < 0) {
      const m = leerMesTolerante(p, { admiteSerie: false });
      if (m) sugerencia.push({ periodo: m.mes, unidades: null });
      falla ??= `«${p}» no tiene la forma aaaa-mm:unidades.`;
      continue;
    }
    const mesTxt = p.slice(0, corte).trim();
    const uTxt = p.slice(corte + 1).trim();
    const m = leerMesTolerante(mesTxt, { admiteSerie: false });
    const u = leerEntero(uTxt);
    const uOk = u !== null && u > 0 ? u : null;
    if (m) sugerencia.push({ periodo: m.mes, unidades: uOk });
    if (!m) {
      falla ??= `«${mesTxt}» no es un mes válido (aaaa-mm).`;
      continue;
    }
    if (uOk === null) {
      falla ??= `«${uTxt}» no es una cantidad válida de unidades.`;
      continue;
    }
    anotar(mesTxt, m);
    salida.push({ periodo: m.mes, unidades: uOk });
  }
  if (falla !== null) return { ok: false, detalle: falla, sugerencia: fundirSugerencia(sugerencia) };
  const fundidas = fundirEntregas(salida);
  if (fundidas.length > MAX_ENTREGAS) return { ok: false, detalle: `Una línea admite hasta ${MAX_ENTREGAS} entregas.`, sugerencia: [] };
  return { ok: true, entregas: fundidas, leidas };
}

/** Funde los meses repetidos de una propuesta (sumando las unidades conocidas) y la ordena. */
function fundirSugerencia(lista: readonly { periodo: Mes; unidades: number | null }[]): { periodo: Mes; unidades: number | null }[] {
  const porMes = new Map<Mes, number | null>();
  for (const e of lista) {
    const previa = porMes.get(e.periodo);
    porMes.set(e.periodo, previa === undefined ? e.unidades : previa === null || e.unidades === null ? null : previa + e.unidades);
  }
  return [...porMes.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([periodo, u]) => ({ periodo, unidades: u }));
}

// ─── Pasos de `procesarFila` extraídos (los usan `procesarFila` y el diagnóstico: una sola regla por campo) ───

type FallaPaso = { ok: false; motivo: MotivoOmisionCompra; detalle?: string };

export type PasoMarca =
  | {
      ok: true;
      /** La unidad de marca (la cabeza si la escrita es miembro de un conjunto efectivo). `null` en una línea por agrupación. */
      unidad: MarcaCompra | null;
      miembro_resuelto: boolean;
      /** Solo en la línea por agrupación (sin marca). */
      agrupacion_id: string | null;
      /** §3.6: la columna vieja AGRUPACION_MARCA no es la de la marca (manda MARCA). */
      aviso: { aviso: "agrupacion_ignorada"; detalle: string } | null;
    }
  | FallaPaso;

/** La marca escrita en la fila, por nombre o por código (como siempre). */
export function buscarMarcaDeFila(texto: string, marcas: readonly MarcaCompra[]): MarcaCompra | undefined {
  const nombre = normalizarNombre(texto);
  if (nombre === "") return undefined;
  const codigo = aCodigo(texto);
  return marcas.find((m) => normalizarNombre(m.nombre) === nombre) ?? (codigo ? marcas.find((m) => m.codigo !== null && m.codigo.toUpperCase() === codigo) : undefined);
}

/**
 * Paso (4) de `procesarFila`: marca o agrupación. MANDA `MARCA` (§3.6, decisión 542): con las dos columnas llenas, la fila usa la agrupación
 * de la marca y, si la del archivo es otra, lleva el aviso `agrupacion_ignorada`; `marca_y_agrupacion` ya no se emite. Un `UNA_MARCA` sin
 * MARCA da `sin_marca_ni_agrupacion` (aunque traiga AGRUPACION_MARCA). La regla de las celdas de GML en un `UNA_MARCA` (`tipo_invalido`) la
 * mantiene `procesarFila`, que no es corregible.
 */
export function pasoMarca(cruda: Pick<FilaImportacionCompra, "marca" | "agrupacion_marca">, tipo: TipoLinea, estado: Pick<EstadoImportacionCompras, "marcas" | "agrupaciones">): PasoMarca {
  const marcaTxt = normalizarNombre(cruda.marca);
  const agrupTxt = normalizarNombre(cruda.agrupacion_marca);
  if (tipo === "barrer_marca" && marcaTxt === "") return { ok: false, motivo: "sin_marca_ni_agrupacion", detalle: "Un lote de una marca necesita la columna MARCA." };
  if (marcaTxt === "" && agrupTxt === "") return { ok: false, motivo: "sin_marca_ni_agrupacion", detalle: "Indica la marca o la agrupación de marcas." };

  if (marcaTxt !== "") {
    const marca = buscarMarcaDeFila(cruda.marca, estado.marcas);
    if (!marca) return { ok: false, motivo: "marca_desconocida", detalle: marcaTxt };
    if (!marca.activo) return { ok: false, motivo: "marca_inactiva", detalle: marca.nombre };
    const u = resolverUnidadDeMarca(marca, estado.marcas);
    let aviso: { aviso: "agrupacion_ignorada"; detalle: string } | null = null;
    if (agrupTxt !== "") {
      const delArchivo = buscarEnCatalogo(estado.agrupaciones, agrupTxt);
      if (!delArchivo || delArchivo.id !== marca.agrupacion_marca_id) {
        const deLaMarca = estado.agrupaciones.find((a) => a.id === marca.agrupacion_marca_id)?.nombre ?? "otra";
        aviso = { aviso: "agrupacion_ignorada", detalle: `La fila dice ${delArchivo?.nombre ?? agrupTxt}, pero ${marca.nombre} es ${deLaMarca}: se usa la de la marca.` };
      }
    }
    return { ok: true, unidad: u.unidad, miembro_resuelto: u.miembro_resuelto, agrupacion_id: null, aviso };
  }

  const a = buscarEnCatalogo(estado.agrupaciones, agrupTxt);
  if (!a) return { ok: false, motivo: "agrupacion_desconocida", detalle: agrupTxt };
  if (!a.activo) return { ok: false, motivo: "agrupacion_desconocida", detalle: `${a.nombre} está desactivada.` };
  return { ok: true, unidad: null, miembro_resuelto: false, agrupacion_id: a.id, aviso: null };
}

export type PasoGml = { ok: true; nodo_id: string; equivalencia_id: string | null } | FallaPaso;

/** Paso (5) de `procesarFila` para una línea `ESPECIFICA`: género, mundo y línea (con `resolverGml`) y equivalencia. */
export function pasoGml(
  cruda: Pick<FilaImportacionCompra, "genero" | "mundo" | "linea" | "equivalencia">,
  estado: Pick<EstadoImportacionCompras, "generos" | "mundos" | "lineas" | "nodos" | "equivalencias">,
): PasoGml {
  if ([cruda.genero, cruda.mundo, cruda.linea].every((v) => v.trim() === "")) return { ok: false, motivo: "gml_requerido", detalle: "Indica el género, el mundo y la línea." };
  const resuelto = resolverGml(cruda, estado);
  if (!resuelto.ok) return resuelto.detalle === undefined ? { ok: false, motivo: resuelto.motivo } : { ok: false, motivo: resuelto.motivo, detalle: resuelto.detalle };
  const nodoId = resuelto.nodo.id;
  const nodo = estado.nodos.find((n) => n.id === nodoId);
  const esGmle = nodo?.nivel_planificacion === "GMLE";
  const eqEscrita = cruda.equivalencia;

  if (esEquivalenciaGenerica(eqEscrita)) {
    if (!esGmle) return { ok: true, nodo_id: nodoId, equivalencia_id: null };
    const generica = estado.equivalencias.find((e) => e.genero_mundo_linea_id === nodoId && e.es_generica && e.activo);
    if (!generica) return { ok: false, motivo: "equivalencia_desconocida", detalle: `${resuelto.linea.nombre} se planifica por equivalencia: indica cuál.` };
    return { ok: true, nodo_id: nodoId, equivalencia_id: generica.id };
  }
  const nombreEq = esEquivalenciaIgualALinea(eqEscrita) ? resuelto.linea.nombre : eqEscrita;
  const delNodo = estado.equivalencias.filter((e) => e.genero_mundo_linea_id === nodoId);
  const hallada = buscarEnCatalogo(delNodo, nombreEq);
  if (!esGmle) return { ok: false, motivo: "equivalencia_requiere_gmle", detalle: `${resuelto.linea.nombre} se planifica como GML: no lleva equivalencia.` };
  if (hallada) {
    if (!hallada.activo) return { ok: false, motivo: "equivalencia_desconocida", detalle: `${hallada.nombre} está desactivada.` };
    return { ok: true, nodo_id: nodoId, equivalencia_id: hallada.id };
  }
  if (buscarEnCatalogo(estado.equivalencias, nombreEq)) return { ok: false, motivo: "equivalencia_de_otro_nodo", detalle: `«${normalizarNombre(nombreEq)}» es de otro nodo.` };
  return { ok: false, motivo: "equivalencia_desconocida", detalle: normalizarNombre(nombreEq) };
}

export type PasoEntregas =
  | { ok: true; entregas: { periodo: Mes; unidades: number }[]; leidas: FechaLeidaComoMes[] }
  | { ok: false; campo: "llegada" | "entregas"; motivo: "llegada_invalida" | "entregas_invalidas"; detalle: string; sugerencia: { periodo: Mes; unidades: number | null }[] };

/**
 * Paso (7) de `procesarFila`: ENTREGAS manda sobre LLEGADA, con la lectura tolerante de §3.1. `campo` dice qué control corrige la falla:
 * `llegada` solo para una LLEGADA con texto ilegible y ENTREGAS vacía (lote por texto); lo demás, el editor de entregas de la fila. `unidades`
 * nulo (no se pudieron leer: solo el diagnóstico) no comprueba la suma.
 */
export function pasoEntregas(cruda: Pick<FilaImportacionCompra, "llegada" | "entregas">, unidades: number | null): PasoEntregas {
  let entregas: { periodo: Mes; unidades: number }[];
  let leidas: FechaLeidaComoMes[];
  if (cruda.entregas.trim() !== "") {
    const e = leerEntregasTolerante(cruda.entregas, unidades);
    if (!e.ok) return { ok: false, campo: "entregas", motivo: "entregas_invalidas", detalle: e.detalle, sugerencia: e.sugerencia };
    entregas = e.entregas;
    leidas = e.leidas;
  } else {
    if (cruda.llegada.trim() === "") return { ok: false, campo: "entregas", motivo: "llegada_invalida", detalle: "Indica LLEGADA (aaaa-mm) o ENTREGAS (aaaa-mm:unidades;…).", sugerencia: [] };
    const m = leerMesTolerante(cruda.llegada, { admiteSerie: true });
    if (!m) return { ok: false, campo: "llegada", motivo: "llegada_invalida", detalle: `«${cruda.llegada.trim()}» no es un mes válido (aaaa-mm).`, sugerencia: [] };
    entregas = [{ periodo: m.mes, unidades: unidades ?? 0 }];
    leidas = m.tolerado ? [{ texto: cruda.llegada.trim(), mes: m.mes }] : [];
  }
  if (unidades !== null) {
    const suma = entregas.reduce((a, e) => a + e.unidades, 0);
    if (suma !== unidades) {
      return { ok: false, campo: "entregas", motivo: "entregas_invalidas", detalle: `Las entregas suman ${suma} y la línea es de ${unidades}.`, sugerencia: entregas.map((e) => ({ periodo: e.periodo, unidades: e.unidades })) };
    }
  }
  return { ok: true, entregas, leidas };
}

/** Texto del aviso `fecha_leida_como_mes` de una línea (§3.9): «"15/12/2026" se leyó como 2026-12.». */
export const detalleFechaLeidaComoMes = (leidas: readonly FechaLeidaComoMes[]): string => leidas.map((l) => `"${l.texto}" se leyó como ${l.mes}.`).join(" ");

/** Texto del aviso `llegada_antes_de_compra` (§3.1, I3). */
export const detalleLlegadaAntesDeCompra = (llegada: Mes, compra: Mes): string => `La llegada (${llegada}) es anterior al mes de la compra (${compra}): revisa la fecha.`;

/** Los avisos que solo informa el importador y no se guardan en la línea (`compra_lineas.avisos` es `AvisoLineaCompra`). */
export const AVISOS_SOLO_IMPORTADOR: readonly AvisoImportacionCompra[] = ["fecha_leida_como_mes", "llegada_antes_de_compra", "agrupacion_ignorada"];

/** Cuántas líneas llevan el aviso `fecha_leida_como_mes` (`resumen.fechas_leidas_como_mes`, §3.1). */
export const contarFechasLeidasComoMes = (lineas: readonly Pick<LineaImportacionApi, "avisos">[]): number => lineas.filter((l) => l.avisos.includes("fecha_leida_como_mes")).length;

// ─── Diagnóstico de una fila (§3.7) ───

const MOTIVOS_EMBARQUE: readonly MotivoOmisionCompra[] = ["embarque_desconocido", "embarque_no_editable", "llegada_distinta_del_embarque"];

/** Las unidades de la fila si se pueden leer (entero de 1 a `MAX_UNIDADES_LINEA`); si no, `null`. */
export function unidadesDeFila(texto: string): number | null {
  const u = leerEntero(texto);
  return u === null || u < 1 || u > MAX_UNIDADES_LINEA ? null : u;
}

/** El mes de la única entrega de la fila, leído como sea (aunque las entregas no sumen); `null` si no se pudo leer o si hay varias. */
export function mesDeFila(fila: Pick<FilaImportacionCompra, "llegada" | "entregas">): Mes | null {
  if (fila.entregas.trim() !== "") {
    const e = leerEntregasTolerante(fila.entregas, null);
    return e.ok && e.entregas.length === 1 ? e.entregas[0].periodo : null;
  }
  return leerMesTolerante(fila.llegada, { admiteSerie: true })?.mes ?? null;
}

const esFilaTotal = (f: Pick<FilaImportacionCompra, "proveedor" | "genero" | "marca">) => [f.proveedor, f.genero, f.marca].some((v) => normalizarNombre(v) === "TOTAL");

/**
 * §3.7: revisa CADA familia corregible por separado (marca, GML, llegada o entregas, viaje y embarque) con los mismos pasos que `procesarFila` y
 * que `evaluarAgrupadoresDeFilaCompra`. Si `procesarFila` falla por un motivo corregible, el diagnóstico lo encuentra (R11); una fila sin
 * fallas no tiene diagnóstico. `llegada_distinta_del_embarque` solo se dice con entregas válidas. Sin agrupadores (`null`), no mira VIAJE ni
 * EMBARQUE. La marca y el GML no se miran si el TIPO no se pudo leer (la fila falla antes, por el tipo).
 */
export function diagnosticarCorregibles(fila: FilaCorregible, estado: EstadoImportacionCompras, agrupadores: CatalogoAgrupadoresCompra | null, tiposDisponibles: readonly TipoLinea[] = TIPOS_LINEA_DISPONIBLES): DiagnosticoFila {
  const fallas: FallaCorregible[] = [];
  if (esFilaTotal(fila)) return { fallas, mes: null };
  const tipo = leerTipo(fila.tipo);
  const tipoOk = tipo !== "invalido" && tipo !== "barrer_mezcla" && tiposDisponibles.includes(tipo);

  if (tipoOk) {
    const m = pasoMarca(fila, tipo, estado);
    if (!m.ok) fallas.push({ campo: "marca", motivo: m.motivo, detalle: m.detalle ?? "" });
  }
  if (tipoOk && tipo === "especifica") {
    const g = pasoGml(fila, estado);
    if (!g.ok && g.motivo !== "fila_total") fallas.push({ campo: "gml", motivo: g.motivo, detalle: g.detalle ?? "" });
  }
  const ent = pasoEntregas(fila, unidadesDeFila(fila.unidades));
  if (!ent.ok) fallas.push({ campo: ent.campo, motivo: ent.motivo, detalle: ent.detalle });

  if (agrupadores) {
    const v = fallaViajeDeFila(fila.viaje ?? "", agrupadores);
    if (v) fallas.push({ campo: "viaje", motivo: v, detalle: normalizarCodigo(fila.viaje ?? "") });
    const e = fallaEmbarqueDeFila({ embarque: fila.embarque ?? "", paquete: fila.paquete ?? "", entregas: ent.ok ? ent.entregas : null }, agrupadores);
    if (e === "entregas_con_embarque" && ent.ok) {
      fallas.push({ campo: "entregas", motivo: e, detalle: "Con EMBARQUE, la fila lleva una sola entrega: deja un solo mes o quita el embarque." });
    } else if (e !== null && MOTIVOS_EMBARQUE.includes(e)) {
      fallas.push({ campo: "embarque", motivo: e, detalle: normalizarCodigo(fila.embarque ?? "") });
    }
  }
  return { fallas, mes: mesDeFila(fila) };
}

// ─── Claves de lote de una fila (las mismas que `claveDondeCorreccion`) ───

const textosGmlDe = (f: Pick<FilaImportacionCompra, "genero" | "mundo" | "linea" | "equivalencia">) => ({ genero: f.genero.trim(), mundo: f.mundo.trim(), linea: f.linea.trim(), equivalencia: f.equivalencia.trim() });

/** La clave por valor de una fila para un campo; `""` si la celda está vacía (un texto vacío nunca es lote) o si el campo solo va por fila. */
export function claveDeLoteDeFila(campo: CampoCorregible, fila: FilaCorregible, mes: Mes | null): string {
  switch (campo) {
    case "marca":
      return normalizarNombre(fila.marca);
    case "gml":
      return [fila.genero, fila.mundo, fila.linea].every((v) => v.trim() === "") ? "" : [fila.genero, fila.mundo, fila.linea, fila.equivalencia].map(normalizarNombre).join("|");
    case "llegada":
      return normalizarCodigo(fila.llegada);
    case "viaje":
      return normalizarCodigo(fila.viaje ?? "");
    case "embarque": {
      const c = normalizarCodigo(fila.embarque ?? "");
      return c === "" ? "" : `${c}|${mes ?? ""}`;
    }
    case "entregas":
      return "";
  }
}

// ─── Validez de una corrección con el estado fresco (§3.4) ───

type Reescritura = Partial<Record<CampoArchivoCompra, string>>;
type Validez = { ok: true; celdas: (fila: FilaCorregible) => Reescritura; despues: string } | { ok: false; detalle: string };

/** El campo que dice el `donde` en el texto de los mensajes: «"BRISA"», «la fila 12» o «"EMB-PRUEBA"». */
const lugar = (c: CorreccionImportar) => lugarDeCorreccion(c);

function validarCorreccion(c: CorreccionImportar, cat: CatalogoCorrecciones): Validez {
  const { estado } = cat;
  switch (c.campo) {
    case "marca": {
      const m = estado.marcas.find((x) => x.id === c.marca_id);
      if (!m) return { ok: false, detalle: `La marca elegida para ${lugar(c)} ya no existe: vuelve a elegirla.` };
      if (!m.activo) return { ok: false, detalle: `La marca elegida para ${lugar(c)} (${m.nombre}) se desactivó: vuelve a elegirla.` };
      return { ok: true, celdas: () => ({ marca: m.nombre, agrupacion_marca: "" }), despues: m.nombre };
    }
    case "gml": {
      const nodo = estado.nodos.find((n) => n.id === c.genero_mundo_linea_id);
      const g = nodo ? estado.generos.find((x) => x.id === nodo.genero_id) : undefined;
      const mu = nodo ? estado.mundos.find((x) => x.id === nodo.mundo_id) : undefined;
      const l = nodo ? estado.lineas.find((x) => x.id === nodo.linea_id) : undefined;
      if (!nodo || !nodo.activo || !g?.activo || !mu?.activo || !l?.activo) {
        return { ok: false, detalle: `El género, mundo y línea elegidos para ${lugar(c)} ya no están vigentes: vuelve a elegirlos.` };
      }
      const ruta = `${g.nombre} · ${mu.nombre} · ${l.nombre}`;
      if (c.equivalencia_id === null) {
        if (nodo.nivel_planificacion === "GMLE") return { ok: false, detalle: `${ruta} se planifica por equivalencia: elige la equivalencia para ${lugar(c)}.` };
        return { ok: true, celdas: () => ({ genero: g.nombre, mundo: mu.nombre, linea: l.nombre, equivalencia: "" }), despues: ruta };
      }
      const eq = estado.equivalencias.find((e) => e.id === c.equivalencia_id);
      if (!eq || !eq.activo || eq.genero_mundo_linea_id !== nodo.id) {
        return { ok: false, detalle: `La equivalencia elegida para ${lugar(c)} no es de ${ruta} o está desactivada: vuelve a elegirla.` };
      }
      if (nodo.nivel_planificacion !== "GMLE") return { ok: false, detalle: `${ruta} se planifica como GML: la corrección de ${lugar(c)} no lleva equivalencia.` };
      return {
        ok: true,
        celdas: () => ({ genero: g.nombre, mundo: mu.nombre, linea: l.nombre, equivalencia: eq.es_generica ? "" : eq.nombre }),
        despues: eq.es_generica ? ruta : `${ruta} › ${eq.nombre}`,
      };
    }
    case "llegada":
      return { ok: true, celdas: () => ({ llegada: c.periodo }), despues: c.periodo };
    case "entregas": {
      // Una entrega con todas las UNIDADES va en LLEGADA; si no (varias, o una que no las suma), en ENTREGAS: así la suma se comprueba igual.
      const fundidas = fundirEntregas(c.entregas);
      const texto = fundidas.map((e) => `${e.periodo}:${e.unidades}`).join(";");
      return {
        ok: true,
        celdas: (f) => (fundidas.length === 1 && fundidas[0].unidades === unidadesDeFila(f.unidades) ? { llegada: fundidas[0].periodo, entregas: "" } : { llegada: "", entregas: texto }),
        despues: texto,
      };
    }
    case "viaje": {
      if (c.viaje_id === null) return { ok: true, celdas: () => ({ viaje: "" }), despues: "Sin viaje" };
      const v = cat.agrupadores?.viajes.find((x) => x.id === c.viaje_id);
      if (!v) return { ok: false, detalle: `El viaje elegido para ${lugar(c)} ya no existe: elige otro.` };
      if (v.estado === "cancelado") return { ok: false, detalle: `El viaje elegido para ${lugar(c)} se canceló: elige otro.` };
      return { ok: true, celdas: () => ({ viaje: v.codigo }), despues: v.codigo };
    }
    case "embarque": {
      if (c.embarque_id === null) return { ok: true, celdas: () => ({ embarque: "", paquete: "" }), despues: "Sin embarque" };
      const e = cat.agrupadores?.embarques.find((x) => x.id === c.embarque_id);
      if (!e) return { ok: false, detalle: `El embarque elegido para ${lugar(c)} ya no existe: elige otro.` };
      if (e.estado === "cancelado") return { ok: false, detalle: `El embarque elegido para ${lugar(c)} se canceló: elige otro.` };
      if (e.estado === "recibido") return { ok: false, detalle: `El embarque elegido para ${lugar(c)} ya se recibió: elige otro.` };
      if (c.paquete_id === null) return { ok: true, celdas: () => ({ embarque: e.codigo, paquete: "" }), despues: e.codigo };
      const p = cat.agrupadores?.paquetes.find((x) => x.id === c.paquete_id);
      if (!p) return { ok: false, detalle: `El paquete elegido para ${lugar(c)} ya no existe: elige otro.` };
      if (p.embarque_id !== e.id) return { ok: false, detalle: `El paquete elegido para ${lugar(c)} es de otro embarque: elige otro.` };
      if (p.estado !== "abierto") return { ok: false, detalle: `El paquete elegido para ${lugar(c)} se cerró: elige otro.` };
      return { ok: true, celdas: () => ({ embarque: e.codigo, paquete: p.codigo }), despues: `${e.codigo} · ${p.codigo}` };
    }
  }
}

/** El texto «antes» de una corrección: el de la celda (o celdas) que reescribe, tal como vino en la primera fila que toca. */
function textoAntes(campo: CampoCorregible, f: FilaCorregible): string {
  switch (campo) {
    case "marca":
      return f.marca.trim();
    case "gml":
      return [f.genero, f.mundo, f.linea, f.equivalencia].map((x) => x.trim()).filter((x) => x !== "").join(" · ");
    case "llegada":
      return f.llegada.trim();
    case "entregas":
      return f.entregas.trim() !== "" ? f.entregas.trim() : f.llegada.trim();
    case "viaje":
      return (f.viaje ?? "").trim();
    case "embarque":
      return [(f.embarque ?? "").trim(), (f.paquete ?? "").trim()].filter((x) => x !== "").join(" · ");
  }
}

// ─── corregirFilas (§3.4) ───

export type CorreccionInvalidaDeFila = { campo: CampoCorregible; detalle: string };

export type ResultadoCorregirFilas<F extends FilaCorregible> = {
  /** Las filas con las celdas reescritas (mismo orden y largo; las que no se tocan son las mismas). */
  filas: F[];
  aplicadas: CorreccionAplicadaApi[];
  descartadas: CorreccionDescartadaApi[];
  /** Fila → campos que se le corrigieron (para `corregida` y para saber qué celdas mirar). */
  corregidas: ReadonlyMap<number, readonly CampoCorregible[]>;
  /** Fila → correcciones que no valían para ella (si con lo del archivo falla por ese campo, sale con `correccion_invalida`). */
  invalidas: ReadonlyMap<number, readonly CorreccionInvalidaDeFila[]>;
};

/** El «hueco» de una corrección en una fila: la de entregas por fila también manda sobre la de llegada por valor (las dos reescriben LLEGADA). */
const hueco = (campo: CampoCorregible): CampoCorregible => (campo === "llegada" ? "entregas" : campo);

const esPorFila = (c: CorreccionImportar): c is CorreccionImportar & { donde: { fila: number; referencia: string; linea_ordinal: string } } =>
  typeof (c.donde as { fila?: unknown }).fila === "number";

/** Texto del descarte de una corrección por fila que no coincide con la fila (§3.9). */
export const detalleFilaNoCoincide = (fila: number): string => `La corrección de la fila ${fila} no coincide con su referencia y su línea: vuelve a corregirla.`;

/**
 * §3.4: aplica las correcciones reescribiendo celdas. Orden: (1) las de fila (si coinciden REFERENCIA y LINEA_ORDINAL); (2) diagnóstico;
 * (3) las de valor de marca, GML, llegada y viaje, solo a las filas con ese texto que fallan por ese campo y sin corrección de fila en ese hueco;
 * (4) otro diagnóstico y las de embarque, por (código, mes de la fila), porque el mes puede venir de una corrección de llegada. Una corrección
 * que no vale se descarta (y sus filas quedan anotadas en `invalidas`); una válida que no toca ninguna fila se ignora sin ruido.
 */
export function corregirFilas<F extends FilaCorregible>(filas: readonly F[], correcciones: readonly CorreccionImportar[], catalogo: CatalogoCorrecciones): ResultadoCorregirFilas<F> {
  const salida: F[] = [...filas];
  const aplicadas: CorreccionAplicadaApi[] = [];
  const descartadas: CorreccionDescartadaApi[] = [];
  const corregidas = new Map<number, CampoCorregible[]>();
  const invalidas = new Map<number, CorreccionInvalidaDeFila[]>();
  const bloqueadas = new Set<string>(); // `${fila}|${hueco}`
  if (correcciones.length === 0) return { filas: salida, aplicadas, descartadas, corregidas, invalidas };

  const tipos = catalogo.tipos_disponibles ?? TIPOS_LINEA_DISPONIBLES;
  const anotarInvalida = (fila: number, campo: CampoCorregible, detalle: string) => {
    const lista = invalidas.get(fila) ?? [];
    if (!lista.some((x) => x.campo === campo)) lista.push({ campo, detalle });
    invalidas.set(fila, lista);
  };
  const reescribir = (i: number, campo: CampoCorregible, celdas: Reescritura) => {
    salida[i] = { ...salida[i], ...celdas };
    const lista = corregidas.get(i + 1) ?? [];
    if (!lista.includes(campo)) lista.push(campo);
    corregidas.set(i + 1, lista);
  };

  // (1) Por fila.
  for (const c of correcciones) {
    if (!esPorFila(c)) continue;
    const { fila, referencia, linea_ordinal } = c.donde;
    const i = fila - 1;
    const actual = salida[i];
    const clave = claveCorreccion(c);
    if (!actual || actual.referencia.trim() !== referencia.trim() || actual.linea_ordinal.trim() !== linea_ordinal.trim()) {
      descartadas.push({ clave, campo: c.campo, detalle: detalleFilaNoCoincide(fila) });
      if (actual) anotarInvalida(fila, c.campo, detalleFilaNoCoincide(fila));
      continue;
    }
    const v = validarCorreccion(c, catalogo);
    if (!v.ok) {
      descartadas.push({ clave, campo: c.campo, detalle: v.detalle });
      anotarInvalida(fila, c.campo, v.detalle);
      continue;
    }
    bloqueadas.add(`${fila}|${hueco(c.campo)}`);
    const antes = textoAntes(c.campo, actual);
    reescribir(i, c.campo, v.celdas(actual));
    aplicadas.push({ clave, campo: c.campo, antes, despues: v.despues, filas: 1 });
  }

  // (2)–(4) Por valor, en dos fases.
  const porValor = correcciones.filter((c) => !esPorFila(c));
  const fase = (campos: readonly CampoCorregible[]) => {
    const deFase = porValor.filter((c) => campos.includes(c.campo));
    if (deFase.length === 0) return;
    const diagnosticos = salida.map((f) => diagnosticarCorregibles(f, catalogo.estado, catalogo.agrupadores, tipos));
    for (const c of deFase) {
      const claveDonde = claveDondeCorreccion(c);
      const clave = claveCorreccion(c);
      const objetivo: number[] = [];
      salida.forEach((f, i) => {
        const d = diagnosticos[i];
        if (bloqueadas.has(`${i + 1}|${hueco(c.campo)}`)) return;
        if (!d.fallas.some((x) => x.campo === c.campo)) return;
        const k = claveDeLoteDeFila(c.campo, f, d.mes);
        if (k !== "" && k === claveDonde) objetivo.push(i);
      });
      const v = validarCorreccion(c, catalogo);
      if (!v.ok) {
        descartadas.push({ clave, campo: c.campo, detalle: v.detalle });
        for (const i of objetivo) anotarInvalida(i + 1, c.campo, v.detalle);
        continue;
      }
      if (objetivo.length === 0) continue;
      const antes = textoAntes(c.campo, salida[objetivo[0]]);
      for (const i of objetivo) reescribir(i, c.campo, v.celdas(salida[i]));
      aplicadas.push({ clave, campo: c.campo, antes, despues: v.despues, filas: objetivo.length });
    }
  };
  fase(["marca", "gml", "llegada", "viaje"]);
  fase(["embarque"]);

  return { filas: salida, aplicadas, descartadas, corregidas, invalidas };
}

// ─── Celdas corregidas (I7) ───

const CELDAS_CORREGIBLES: readonly CampoArchivoCompra[] = ["marca", "agrupacion_marca", "genero", "mundo", "linea", "equivalencia", "llegada", "entregas", "viaje", "embarque", "paquete"];

/**
 * Lo que el servidor reescribió, para armar el archivo corregido (§3.5, I7): las celdas que cambiaron entre las filas originales y las
 * corregidas, más el PROVEEDOR de las filas con una resolución de la 08k que vale (el nombre del proveedor elegido, R22 de la 08k).
 */
export function celdasCorregidas(
  originales: readonly FilaCorregible[],
  corregidas: readonly FilaCorregible[],
  resoluciones: readonly { nombre: string; proveedor_id: string }[],
  proveedores: readonly { id: string; nombre: string; activo: boolean }[],
): CeldaCorregidaApi[] {
  const celdas: CeldaCorregidaApi[] = [];
  const elegido = new Map(resoluciones.map((r) => [claveProveedor(r.nombre), r.proveedor_id]));
  originales.forEach((o, i) => {
    const fila = i + 1;
    if (elegido.size > 0) {
      const id = elegido.get(claveProveedor(o.proveedor));
      const p = id === undefined ? undefined : proveedores.find((x) => x.id === id && x.activo);
      if (p && p.nombre !== o.proveedor.trim()) celdas.push({ fila, campo: "proveedor", valor: p.nombre });
    }
    const c = corregidas[i] as Partial<Record<CampoArchivoCompra, string>> | undefined;
    if (!c || c === (o as unknown)) return;
    const orig = o as Partial<Record<CampoArchivoCompra, string>>;
    for (const k of CELDAS_CORREGIBLES) {
      const antes = orig[k] ?? "";
      const despues = c[k] ?? "";
      if (antes !== despues) celdas.push({ fila, campo: k, valor: despues });
    }
  });
  return celdas;
}

// ─── «Por corregir» (§3.5) ───

/** Las ayudas que se calculan una vez por grupo; inyectables para contar llamadas en las pruebas (R21). */
export type AyudasPorCorregir = {
  parecidas: typeof buscarMarcasParecidas;
};

const AYUDAS: AyudasPorCorregir = { parecidas: buscarMarcasParecidas };
const MAX_PARECIDOS = 5;
const UMBRAL_VIAJE_PARECIDO = 0.5;

const ETIQUETA_PIEZA: Record<string, { nombre: string; articulo: "el" | "la"; genero: "o" | "a" }> = {
  genero: { nombre: "género", articulo: "el", genero: "o" },
  mundo: { nombre: "mundo", articulo: "el", genero: "o" },
  linea: { nombre: "línea", articulo: "la", genero: "a" },
};

/** El texto de la tarjeta de un grupo (en castellano llano; el de la omisión de cada fila no cambia). */
function detalleDeGrupo(campo: CampoCorregible, motivo: MotivoOmisionCompra, detalle: string, f: FilaCorregible, mes: Mes | null, cat: CatalogoCorrecciones): string {
  const marca = normalizarNombre(f.marca);
  switch (motivo) {
    case "marca_desconocida":
      return `«${marca}» no está en Marcas: elige la marca correcta o créala.`;
    case "marca_inactiva":
      return `«${detalle || marca}» está desactivada: elige otra marca.`;
    case "sin_marca_ni_agrupacion":
      return "La fila no dice la marca: elígela.";
    case "agrupacion_desconocida":
      return `La fila es por agrupación y «${normalizarNombre(f.agrupacion_marca)}» no es una agrupación activa: elige la marca (la fila pasará a ser de esa marca).`;
    case "gml_requerido":
      return "La fila no dice el género, el mundo ni la línea: elígelos.";
    case "llegada_invalida":
      return campo === "llegada" ? `«${f.llegada.trim()}» no es un mes que se pueda leer: elige el mes de llegada.` : "La fila no dice cuándo llega: indica las entregas.";
    case "viaje_desconocido":
      return `El viaje «${normalizarCodigo(f.viaje ?? "")}» no existe: elige uno, créalo o importa sin viaje.`;
    case "viaje_cancelado":
      return `El viaje «${normalizarCodigo(f.viaje ?? "")}» está cancelado: elige otro o importa sin viaje.`;
    case "embarque_desconocido":
      return `El embarque «${normalizarCodigo(f.embarque ?? "")}» no existe: elige uno, créalo o importa sin embarque.`;
    case "embarque_no_editable":
      return `El embarque «${normalizarCodigo(f.embarque ?? "")}» está cancelado o recibido: elige otro o importa sin embarque.`;
    case "llegada_distinta_del_embarque": {
      const cod = normalizarCodigo(f.embarque ?? "");
      const e = cat.agrupadores?.embarques.find((x) => normalizarCodigo(x.codigo) === cod);
      const p = cat.agrupadores?.paquetes.find((x) => normalizarCodigo(x.codigo) === normalizarCodigo(f.paquete ?? ""));
      const destino = e ? mesDeDestino(e, p ? { periodo_ingreso: p.periodo_ingreso ?? null } : null) : null;
      return destino && mes
        ? `El embarque «${cod}» entra al stock en ${destino} y la fila llega en ${mes}: elige un embarque de ${mes} o importa sin embarque.`
        : `La llegada de la fila no es la del embarque «${cod}»: elige otro embarque o importa sin embarque.`;
    }
    default:
      break;
  }
  if (campo === "gml") {
    const pieza = /^(genero|mundo|linea)_(vacio|vacia|desconocido|desconocida|inactivo|inactiva)$/.exec(motivo);
    if (pieza) {
      const e = ETIQUETA_PIEZA[pieza[1]];
      if (pieza[2].startsWith("vaci")) return `Falta ${e.articulo} ${e.nombre}: elige el género, el mundo y la línea.`;
      if (pieza[2].startsWith("desconocid")) return `«${detalle}» no es ${e.articulo === "el" ? "un" : "una"} ${e.nombre} conocid${e.genero}: elige el correcto.`;
      return `${e.articulo === "el" ? "El" : "La"} ${e.nombre} «${detalle}» está desactivad${e.genero}: elige otr${e.genero}.`;
    }
    return detalle ? `${detalle.replace(/\.$/, "")}: elige el género, el mundo, la línea y la equivalencia correctos.` : "Elige el género, el mundo, la línea y la equivalencia correctos.";
  }
  return detalle;
}

type GrupoEnArmado = {
  clave: string;
  campo: CampoCorregible;
  donde: PorCorregirApi["donde"];
  filas: number[];
  motivo: MotivoOmisionCompra;
  detalle: string;
  mes: Mes | null;
};

/** La agrupación de marca activa que trae una fila vieja en AGRUPACION_MARCA (prellena el alta de la marca nueva). */
function agrupacionDelArchivo(texto: string, cat: CatalogoCorrecciones): { id: string; nombre: string } | null {
  if (texto.trim() === "") return null;
  const a = buscarEnCatalogo(cat.estado.agrupaciones, texto);
  return a && a.activo ? { id: a.id, nombre: a.nombre } : null;
}

/**
 * §3.5: arma los grupos de «por corregir» de las filas omitidas: uno por (campo, clave normalizada) para los lotes y uno por fila para lo que va
 * por fila (celdas vacías y entregas). Un grupo junta solo filas que fallan por ese campo; el embarque agrupa por (código, mes). Las ayudas
 * (parecidas, sugerencias, candidatos) se calculan una vez por grupo.
 */
export function armarPorCorregir(
  entrada: {
    omitidas: readonly Pick<FilaOmitidaCompra, "fila" | "motivo">[];
    /** Filas ya corregidas (con lo que se reescribió). */
    filas: readonly FilaCorregible[];
    /** Las originales: de ellas salen la REFERENCIA y la LINEA_ORDINAL de los grupos por fila. */
    originales: readonly FilaCorregible[];
    invalidas: ReadonlyMap<number, readonly CorreccionInvalidaDeFila[]>;
    /** Diagnóstico por fila (opcional: si no viene, se calcula). */
    diagnosticos?: ReadonlyMap<number, DiagnosticoFila>;
  },
  cat: CatalogoCorrecciones,
  ayudas: AyudasPorCorregir = AYUDAS,
): PorCorregirApi[] {
  const tipos = cat.tipos_disponibles ?? TIPOS_LINEA_DISPONIBLES;
  const grupos = new Map<string, GrupoEnArmado>();
  for (const o of [...entrada.omitidas].sort((a, b) => a.fila - b.fila)) {
    if (o.motivo === "cambiada_requiere_edicion" || o.motivo === "fila_total") continue;
    const f = entrada.filas[o.fila - 1];
    const orig = entrada.originales[o.fila - 1] ?? f;
    if (!f) continue;
    const d = entrada.diagnosticos?.get(o.fila) ?? diagnosticarCorregibles(f, cat.estado, cat.agrupadores, tipos);
    const vistos = new Set<CampoCorregible>();
    for (const falla of d.fallas) {
      if (vistos.has(falla.campo)) continue;
      vistos.add(falla.campo);
      const claveLote = claveDeLoteDeFila(falla.campo, f, d.mes);
      let donde: PorCorregirApi["donde"];
      if (claveLote === "") donde = { fila: o.fila, referencia: orig.referencia.trim(), linea_ordinal: orig.linea_ordinal.trim() };
      else if (falla.campo === "gml") donde = { valor: textosGmlDe(f) };
      else if (falla.campo === "embarque") donde = { valor: (f.embarque ?? "").trim(), mes: d.mes };
      else if (falla.campo === "viaje") donde = { valor: (f.viaje ?? "").trim() };
      else if (falla.campo === "llegada") donde = { valor: f.llegada.trim() };
      else donde = { valor: f.marca.trim() };
      const clave = claveCorreccion({ campo: falla.campo, donde } as Pick<CorreccionImportar, "campo" | "donde">);
      const previo = grupos.get(clave);
      if (previo) {
        previo.filas.push(o.fila);
        continue;
      }
      const invalida = entrada.invalidas.get(o.fila)?.find((x) => x.campo === falla.campo);
      grupos.set(clave, {
        clave,
        campo: falla.campo,
        donde,
        filas: [o.fila],
        motivo: invalida ? "correccion_invalida" : falla.motivo,
        detalle: invalida ? invalida.detalle : detalleDeGrupo(falla.campo, falla.motivo, falla.detalle, f, d.mes, cat),
        mes: d.mes,
      });
    }
  }

  let sugeridor: ReturnType<typeof crearSugeridor> | null = null;
  const sugerir = (t: { genero: string; mundo: string; linea: string; equivalencia: string }) => {
    sugeridor ??= crearSugeridor(cat.estado);
    return sugeridor(t);
  };

  const salida: PorCorregirApi[] = [];
  for (const g of grupos.values()) {
    const filasDelGrupo = g.filas.map((n) => entrada.filas[n - 1]);
    const f0 = filasDelGrupo[0];
    const base = { clave: g.clave, donde: g.donde, filas: [...g.filas].sort((a, b) => a - b), motivo: g.motivo, detalle: g.detalle };
    switch (g.campo) {
      case "marca": {
        const tiposFilas = new Set(filasDelGrupo.map((f) => leerTipo(f.tipo)).filter((t): t is "especifica" | "barrer_marca" => t === "especifica" || t === "barrer_marca"));
        const texto = f0.marca.trim();
        const escrita = texto === "" ? undefined : buscarMarcaDeFila(texto, cat.estado.marcas);
        const conAgrupacion = filasDelGrupo.find((f) => f.agrupacion_marca.trim() !== "");
        salida.push({
          ...base,
          campo: "marca",
          tipo_linea: tiposFilas.size === 1 ? [...tiposFilas][0] : tiposFilas.size === 0 ? "especifica" : "mixto",
          agrupacion_del_archivo: conAgrupacion ? agrupacionDelArchivo(conAgrupacion.agrupacion_marca, cat) : null,
          parecidas: texto === "" ? [] : ayudas.parecidas(texto, cat.estado.marcas, cat.estado.agrupaciones),
          existente_inactiva: escrita && !escrita.activo ? { id: escrita.id, nombre: escrita.nombre } : null,
        });
        break;
      }
      case "gml": {
        const t = textosGmlDe(f0);
        const g1 = t.genero === "" ? undefined : resolverCatalogo(cat.estado.generos, t.genero);
        const m1 = t.mundo === "" ? undefined : resolverCatalogo(cat.estado.mundos, t.mundo);
        const l1 = t.linea === "" ? undefined : resolverCatalogo(cat.estado.lineas, t.linea);
        salida.push({
          ...base,
          campo: "gml",
          reconocido: { genero_id: g1?.id ?? null, mundo_id: m1?.id ?? null, linea_id: l1?.id ?? null },
          sugerencias: sugerenciasGml(sugerir(t), cat, t, { genero: g1?.id ?? null, mundo: m1?.id ?? null, linea: l1?.id ?? null }),
        });
        break;
      }
      case "llegada":
        salida.push({ ...base, campo: "llegada", sugerencia: sugerirMes(f0.llegada, f0.fecha_compra) });
        break;
      case "entregas": {
        const unidades = unidadesDeFila(f0.unidades);
        const ent = pasoEntregas(f0, unidades);
        const sugerencia = ent.ok
          ? ent.entregas.map((e) => ({ periodo: e.periodo, unidades: unidades === null ? null : e.unidades }))
          : ent.sugerencia.length > 0
            ? ent.sugerencia
            : f0.entregas.trim() === "" && mesDeFila(f0)
              ? [{ periodo: mesDeFila(f0) as Mes, unidades }]
              : [];
        salida.push({
          ...base,
          campo: "entregas",
          unidades,
          texto: { llegada: f0.llegada, entregas: f0.entregas },
          sugerencia,
          con_embarque: (f0.embarque ?? "").trim() !== "",
        });
        break;
      }
      case "viaje":
        salida.push({ ...base, campo: "viaje", parecidos: viajesParecidos(f0.viaje ?? "", cat), crear: { codigo: codigoPropuesto(f0.viaje ?? ""), fecha_inicio: fechaInicioPropuesta(f0.viaje ?? "", filasDelGrupo) } });
        break;
      case "embarque": {
        const viajes = new Set(filasDelGrupo.map((f) => normalizarCodigo(f.viaje ?? "")));
        const viajeTxt = viajes.size === 1 ? [...viajes][0] : "";
        const viaje = viajeTxt === "" ? undefined : cat.agrupadores?.viajes.find((v) => normalizarCodigo(v.codigo) === viajeTxt && v.estado !== "cancelado");
        salida.push({
          ...base,
          campo: "embarque",
          mes: g.mes,
          candidatos: candidatosEmbarque(g.mes, cat),
          crear: { codigo: codigoPropuesto(f0.embarque ?? ""), fecha_ingreso_cd: g.mes ? `${g.mes}-15` : null, viaje_id: viaje?.id ?? null },
          con_paquete: filasDelGrupo.some((f) => (f.paquete ?? "").trim() !== ""),
        });
        break;
      }
    }
  }
  return salida;
}

/**
 * Las sugerencias de M5 (`crearSugeridor`) traducidas a nodos de compras: en un nodo GML la equivalencia va nula (la línea no lleva). Si M5 no
 * propone nada (sus sustitutos piden similitud ≥ 0,8), los nodos vigentes que respetan lo reconocido, por la similitud media de lo no
 * reconocido (≥ 0,5), hasta `MAX_SUGERENCIAS` (3).
 */
function sugerenciasGml(
  sugerencias: readonly { equivalencia_id: string; puntuacion: number }[],
  cat: CatalogoCorrecciones,
  textos: { genero: string; mundo: string; linea: string },
  reconocido: { genero: string | null; mundo: string | null; linea: string | null },
): Extract<PorCorregirApi, { campo: "gml" }>["sugerencias"] {
  const salida: Extract<PorCorregirApi, { campo: "gml" }>["sugerencias"] = [];
  const vistos = new Set<string>();
  if (sugerencias.length === 0) return nodosParecidos(cat, textos, reconocido);
  for (const s of sugerencias) {
    const eq = cat.estado.equivalencias.find((e) => e.id === s.equivalencia_id);
    const nodo = eq ? cat.estado.nodos.find((n) => n.id === eq.genero_mundo_linea_id) : undefined;
    if (!eq || !nodo) continue;
    const gmle = nodo.nivel_planificacion === "GMLE";
    const equivalenciaId = gmle ? eq.id : null;
    const k = `${nodo.id}|${equivalenciaId ?? ""}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    const g = cat.estado.generos.find((x) => x.id === nodo.genero_id)?.nombre ?? "?";
    const m = cat.estado.mundos.find((x) => x.id === nodo.mundo_id)?.nombre ?? "?";
    const l = cat.estado.lineas.find((x) => x.id === nodo.linea_id)?.nombre ?? "?";
    salida.push({ genero_mundo_linea_id: nodo.id, equivalencia_id: equivalenciaId, ruta: `${g} · ${m} · ${l}${gmle && !eq.es_generica ? ` › ${eq.nombre}` : ""}`, similitud: s.puntuacion });
  }
  return salida;
}

const MAX_SUGERENCIAS_GML = 3;
const UMBRAL_GML_PARECIDO = 0.5;

function nodosParecidos(
  cat: CatalogoCorrecciones,
  textos: { genero: string; mundo: string; linea: string },
  reconocido: { genero: string | null; mundo: string | null; linea: string | null },
): Extract<PorCorregirApi, { campo: "gml" }>["sugerencias"] {
  const { estado } = cat;
  const piezas = [
    { clave: "genero_id", texto: textos.genero, id: reconocido.genero, catalogo: estado.generos },
    { clave: "mundo_id", texto: textos.mundo, id: reconocido.mundo, catalogo: estado.mundos },
    { clave: "linea_id", texto: textos.linea, id: reconocido.linea, catalogo: estado.lineas },
  ] as const;
  if (piezas.every((p) => p.texto.trim() === "")) return [];
  const candidatos: { nodo: (typeof estado.nodos)[number]; s: number; ruta: string }[] = [];
  for (const n of estado.nodos) {
    if (!n.activo) continue;
    const nombres = piezas.map((p) => p.catalogo.find((x) => x.id === n[p.clave] && x.activo)?.nombre ?? null);
    if (nombres.some((x) => x === null)) continue;
    if (piezas.some((p) => p.id !== null && p.id !== n[p.clave])) continue;
    const libres = piezas.map((p, i) => ({ p, nombre: nombres[i] as string })).filter((x) => x.p.id === null);
    if (libres.length === 0) continue;
    const s = Math.round((libres.reduce((a, x) => a + (x.p.texto.trim() === "" ? 0 : similitud(x.p.texto, x.nombre)), 0) / libres.length) * 100) / 100;
    if (s < UMBRAL_GML_PARECIDO) continue;
    candidatos.push({ nodo: n, s, ruta: (nombres as string[]).join(" · ") });
  }
  return candidatos
    .sort((a, b) => b.s - a.s || (a.ruta < b.ruta ? -1 : a.ruta > b.ruta ? 1 : 0))
    .slice(0, MAX_SUGERENCIAS_GML)
    .map((c) => {
      const generica = c.nodo.nivel_planificacion === "GMLE" ? estado.equivalencias.find((e) => e.genero_mundo_linea_id === c.nodo.id && e.es_generica && e.activo) : undefined;
      return { genero_mundo_linea_id: c.nodo.id, equivalencia_id: generica?.id ?? null, ruta: c.ruta, similitud: c.s };
    });
}

/** Hasta 5 viajes no cancelados con un código parecido (similitud ≥ 0,5), de mayor a menor parecido. */
function viajesParecidos(texto: string, cat: CatalogoCorrecciones): Extract<PorCorregirApi, { campo: "viaje" }>["parecidos"] {
  const t = normalizarCodigo(texto);
  if (t === "" || !cat.agrupadores) return [];
  return cat.agrupadores.viajes
    .filter((v) => v.estado !== "cancelado")
    .map((v) => ({ v, s: similitud(t, v.codigo) }))
    .filter((x) => x.s >= UMBRAL_VIAJE_PARECIDO)
    .sort((a, b) => b.s - a.s || (a.v.codigo < b.v.codigo ? -1 : a.v.codigo > b.v.codigo ? 1 : 0))
    .slice(0, MAX_PARECIDOS)
    .map(({ v }) => ({ id: v.id, codigo: v.codigo, nombre: v.nombre ?? "", estado: v.estado }));
}

/** El código del archivo si es un código admitido (`^[A-Z0-9-]{1,30}$`); si no, `null` (se numera solo). */
const codigoPropuesto = (texto: string): string | null => (esCodigoValido(texto) ? normalizarCodigo(texto) : null);

/** Fecha de inicio propuesta de un viaje nuevo: el día 1 del mes del código `aamm##`; si no, la menor FECHA_COMPRA de las filas. */
function fechaInicioPropuesta(texto: string, filas: readonly FilaCorregible[]): string | null {
  const c = normalizarCodigo(texto);
  if (esCodigoAamm(c)) return aIso(2000 + Number(c.slice(0, 2)), Number(c.slice(2, 4)), 1);
  let menor: string | null = null;
  for (const f of filas) {
    const fecha = leerFecha(f.fecha_compra);
    if (fecha === null || fecha === FECHA_INVALIDA) continue;
    if (menor === null || fecha < menor) menor = fecha;
  }
  return menor;
}

/**
 * Hasta 5 pares (embarque, paquete abierto o ninguno) cuyo mes de destino (`mesDeDestino`) es el de las filas (I8): un embarque vigente
 * (ni cancelado ni recibido) que entra al stock ese mes, y los paquetes abiertos con ingreso propio en ese mes.
 */
function candidatosEmbarque(mes: Mes | null, cat: CatalogoCorrecciones): Extract<PorCorregirApi, { campo: "embarque" }>["candidatos"] {
  if (mes === null || !cat.agrupadores) return [];
  const ag = cat.agrupadores;
  const salida: Extract<PorCorregirApi, { campo: "embarque" }>["candidatos"] = [];
  const ordenados = [...ag.embarques].filter((e) => e.estado !== "cancelado" && e.estado !== "recibido").sort((a, b) => (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0));
  for (const e of ordenados) {
    const viajeE = e.viaje_id ? ag.viajes.find((v) => v.id === e.viaje_id) : undefined;
    const viaje = viajeE ? { id: viajeE.id, codigo: viajeE.codigo } : null;
    if (mesDeDestino(e, null) === mes) salida.push({ id: e.id, codigo: e.codigo, nombre: e.nombre ?? "", mes_destino: mes, viaje, paquete: null });
    const paquetes = ag.paquetes
      .filter((p) => p.embarque_id === e.id && p.estado === "abierto" && (p.periodo_ingreso ?? null) !== null)
      .sort((a, b) => (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0));
    for (const p of paquetes) {
      if (mesDeDestino(e, { periodo_ingreso: p.periodo_ingreso ?? null }) === mes) salida.push({ id: e.id, codigo: e.codigo, nombre: e.nombre ?? "", mes_destino: mes, viaje, paquete: { id: p.id, codigo: p.codigo } });
    }
  }
  return salida.slice(0, MAX_PARECIDOS);
}

// ─── El reporte completo (lo llama el servicio al final de la vista previa y de aplicar) ───

/**
 * Completa el reporte de la importación con lo de 08n: `tambien` y `correccion_invalida` en las omitidas, `corregida` en las líneas,
 * `por_corregir`, `correcciones`, `celdas_corregidas` y `resumen`. Puro: recibe el reporte ya final (con las omisiones de agrupador).
 */
export function completarReporteCorrecciones<F extends FilaCorregible>(
  reporte: ReporteImportacionComprasApi,
  entrada: {
    originales: readonly F[];
    correccion: ResultadoCorregirFilas<F>;
    resoluciones?: readonly { nombre: string; proveedor_id: string }[];
  },
  cat: CatalogoCorrecciones,
  ayudas: AyudasPorCorregir = AYUDAS,
): ReporteImportacionComprasApi {
  const tipos = cat.tipos_disponibles ?? TIPOS_LINEA_DISPONIBLES;
  const { correccion, originales } = entrada;
  const diagnosticos = new Map<number, DiagnosticoFila>();
  const omitidas: FilaOmitidaCompra[] = reporte.omitidas.map((o) => {
    if (o.motivo === "cambiada_requiere_edicion" || o.motivo === "fila_total") return o;
    const f = correccion.filas[o.fila - 1];
    if (!f) return o;
    const d = diagnosticarCorregibles(f, cat.estado, cat.agrupadores, tipos);
    diagnosticos.set(o.fila, d);
    const principal = d.fallas.find((x) => x.motivo === o.motivo)?.campo ?? null;
    const invalida = principal ? correccion.invalidas.get(o.fila)?.find((x) => x.campo === principal) : undefined;
    const tambien = [...new Set(d.fallas.map((x) => x.campo))].filter((c) => c !== principal);
    const base: FilaOmitidaCompra = invalida ? { ...o, motivo: "correccion_invalida", detalle: invalida.detalle } : o;
    return tambien.length > 0 ? { ...base, tambien } : base;
  });
  const lineas = reporte.lineas.map((l) => {
    const c = correccion.corregidas.get(l.fila);
    return c && c.length > 0 ? { ...l, corregida: [...c] } : l;
  });
  const por_corregir = armarPorCorregir({ omitidas: reporte.omitidas, filas: correccion.filas, originales, invalidas: correccion.invalidas, diagnosticos }, cat, ayudas);
  return {
    ...reporte,
    omitidas,
    lineas,
    por_corregir,
    correcciones: { aplicadas: correccion.aplicadas, descartadas: correccion.descartadas },
    celdas_corregidas: celdasCorregidas(originales, correccion.filas, entrada.resoluciones ?? [], cat.estado.proveedores),
    resumen: { fechas_leidas_como_mes: contarFechasLeidasComoMes(lineas) },
  };
}
