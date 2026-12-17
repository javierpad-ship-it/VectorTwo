import { etiquetaImi } from "@/lib/cobertura/calculo";
import { ESTADOS_LLEGADA_POSIBLES, type LlegadaApi } from "@/lib/flujo/tipos-api";
import { formatearDecimal, formatearNumero, MESES_CORTOS } from "@/lib/formato";
import type { Imi, ResultadoNecesidad } from "./calculo";
import { enRango, mesDeColumna, type RangoTemporadaNecesidad } from "./temporada";
import type { BaseVenta, CatalogoNecesidadesApi, DecisionAnioApi, FilaEntradaApi, Mes, TemporadasConfig } from "./tipos-api";
import {
  AVISO_HORIZONTE_CORTO_TEMPORADA,
  bandaNecesidad,
  cantidadR5,
  decimal1,
  estadoTemporadaMes,
  ETIQUETA_TEMPORADA,
  expandir,
  GLIFO_BANDA_NECESIDAD,
  motivoDeFila,
  NOMBRE_BANDA_NECESIDAD,
  nombreMesCorto,
  nombreMesNumero,
  parDelMes,
  reposicionFuera,
  textoMesesFuera,
  textoMezcla,
  textoPorcentajesMezcla,
  TEXTO_SIN_AGOTAR,
  type BandaNecesidad,
  type Calculada,
  type EstadoTemporadaMes,
  type ParametrosTemporadaVista,
  type ValoresTemporada,
} from "./vista";

/**
 * Vista del panel del flujo de una GMLam (ficha 08l, §4.6). PURO: sin React, sin red y sin reloj; lo usan `panel-flujo.tsx`,
 * `grafico-flujo.tsx` y sus pruebas. El cálculo no vive aquí: el panel recibe el `ResultadoNecesidad` ya calculado (con los ajustes) por
 * `calcularNecesidad`.
 *
 * Lo que comparte con la tabla vive UNA vez en `vista.ts` y se importa de ahí: las bandas (`bandasDe`, `bandaNecesidad`, nombres, glifos y
 * `CLASE_BANDA_NECESIDAD`), `expandir`, `nombresDeFila` (la ruta), `decisionDe`, `ETIQUETA_DECISION` / `TONO_DECISION` y `sinDecidirEn`.
 */

// ─── Textos ───

export const TEXTO_PIE_PANEL = "Huecos y el Flujo sugieren con otra regla (IMI 4 a 12 meses); esta cuenta usa reposición y objetivo a 3 meses.";
export const TEXTO_SOLO_DECIDIDAS = "(la cuenta usa solo lo decidido)";
export const TEXTO_ANTES_VENTANA = "antes de la ventana";
export const TEXTO_DESPUES_VENTANA = "después";
export const TEXTO_SIN_DECIDIR = "sin decidir";
export const TEXTO_SIN_CUBRIR = "venta del mes sin cubrir";
export const TEXTO_QUITAR_AJUSTES = "Quitar ajustes";
export const TEXTO_LLEGADAS_ERROR = "No se pudo leer el detalle de las compras.";
/** 08l2 (§4.6): cabecera gris de las columnas fuera de temporada, la marca del mes de fin y las filas nuevas. */
export const TEXTO_FUERA_TEMPORADA = "fuera de temporada";
export const TEXTO_FIN_TEMPORADA = "fin de temporada";
export const ROTULO_FALTA_FIN = "Falta hasta el fin";
export const ROTULO_VENTA_BAJA = "Venta baja prom. 3 m";
export const TEXTO_MARCA_EN_MAESTROS = "La marca se cambia en Maestros › Agrupaciones de estacionalidad y se ve aquí cuando la proyección se recalcula.";
/** «Tratar como» (decisión 555): la opción vacía es «Según la marca». */
export const TEXTO_SEGUN_LA_MARCA = "Según la marca";

// ─── Números y meses ───

const MAYUSCULA = (t: string): string => (t ? t[0].toUpperCase() + t.slice(1) : t);

/** Unidades enteras con coma de miles: «1,840 u». */
export const textoUnidades = (n: number): string => `${formatearNumero(Math.round(n))} u`;
/** Cifra entera con coma de miles, sin unidad (celdas de la tabla). */
export const cifra = (n: number): string => formatearNumero(Math.round(n));

/** «feb-27». */
export const mesCorto = (m: Mes): string => `${MESES_CORTOS[Number(m.slice(5, 7)) - 1] ?? m}-${m.slice(2, 4)}`;

/** IMI con dos decimales para la nota de cálculo («2.94»); «sin venta» o «—» sin venta. */
export function imiDosDecimales(imi: Imi): string {
  if (imi === null) return "—";
  if (imi === "inf") return "sin venta";
  return formatearDecimal(Math.round(imi * 100 + (imi >= 0 ? 1e-9 : -1e-9)) / 100, 2);
}

// ─── Columnas del panel ───

export type TramoColumna = "antes" | "ventana" | "despues";

/** Una columna de la tabla del panel. `extra`: un mes posterior al horizonte del Flujo (solo lleva venta, la que usa la venta a 3 meses). */
export type ColumnaPanel = { j: number; mes: Mes; tramo: TramoColumna; extra: boolean };

/**
 * Las columnas: de `k'+1` hasta `hasta + 3`. Las que caen dentro del horizonte son meses del Flujo (`j < n`); las que pasan de `H`, los meses
 * `extra`, que solo muestran la venta extendida (R2). Así se ve la venta con que se calcula la venta a 3 meses del último mes de la ventana.
 */
export function columnasPanel(meses: readonly Mes[], extra: readonly Mes[], ix: { iDesde: number; iHasta: number }): ColumnaPanel[] {
  const n = meses.length;
  const ultimo = Math.min(ix.iHasta + 3, n + extra.length - 1);
  const salida: ColumnaPanel[] = [];
  for (let j = 0; j <= ultimo; j++) {
    const mes = j < n ? meses[j] : extra[j - n];
    if (mes === undefined) break;
    salida.push({ j, mes, tramo: j < ix.iDesde ? "antes" : j > ix.iHasta ? "despues" : "ventana", extra: j >= n });
  }
  return salida;
}

/** 08l2 (§4.6): ¿la columna `j` está fuera de temporada? (también en los meses extra). Sin rango (todo el año o sin agotar), nunca. */
export const columnaFueraDeTemporada = (rango: RangoTemporadaNecesidad | null, mes0: number, j: number): boolean => rango !== null && !enRango(mesDeColumna(mes0, j), rango);

/** 08l2 (§4.6): ¿la columna `j` es el mes de fin de su temporada? (la fila «Stock final» lleva «fin de temporada»). */
export const columnaFinDeTemporada = (rango: RangoTemporadaNecesidad | null, mes0: number, j: number): boolean => rango !== null && mesDeColumna(mes0, j) === rango.fin;

/** Los tramos seguidos de las columnas, para la fila de cabecera agrupada («antes de la ventana», la ventana, «después»). */
export function tramosDe(cols: readonly ColumnaPanel[]): { tramo: TramoColumna; desde: number; span: number }[] {
  const salida: { tramo: TramoColumna; desde: number; span: number }[] = [];
  cols.forEach((c, i) => {
    const ultimo = salida[salida.length - 1];
    if (ultimo && ultimo.tramo === c.tramo) ultimo.span += 1;
    else salida.push({ tramo: c.tramo, desde: i, span: 1 });
  });
  return salida;
}

// ─── Encabezado ───

/** Los nombres de las equivalencias (componentes) de un GMLE, en el orden de la fila. */
export const equivalenciasDeFila = (f: Pick<FilaEntradaApi, "eqs">, c: CatalogoNecesidadesApi): { id: string; nombre: string }[] =>
  (f.eqs ?? []).map((i) => c.equivalencias[i]).filter((e): e is { id: string; nombre: string } => e !== undefined);

/** Origen, autor y fecha («manual · Ana Planner · 02-dic-26»), solo con lo que llegó (al comprador no le llegan). `null` si no hay nada. */
export function detalleDecision(d: DecisionAnioApi, fecha: (iso: string) => string): string | null {
  const partes = [d.origen, d.por, d.fecha ? fecha(d.fecha) : undefined].filter((x): x is string => Boolean(x));
  return partes.length > 0 ? partes.join(" · ") : null;
}

/**
 * «Venta 2027: 12,000 u (decidida)»: la venta vigente del año. Pendiente es lo propuesto; sin proyección, «sin proyección». Con «Solo
 * decididas» agrega «(la cuenta usa solo lo decidido)».
 */
export function textoVentaAnio(d: DecisionAnioApi, anio: number, base: BaseVenta): string {
  const tipo = d.estado === "decidida" ? "decidida" : d.estado === "pendiente" ? "propuesta" : "sin proyección";
  const texto = `Venta ${anio}: ${textoUnidades(d.venta_anio)} (${tipo})`;
  return base === "solo_decididas" ? `${texto} ${TEXTO_SOLO_DECIDIDAS}` : texto;
}

// ─── Temporada de la GMLam (08l2, §4.6) ───

/**
 * Las líneas del encabezado sobre la temporada: por qué la tiene, cuándo se agota y qué hace fuera de temporada, y dónde se cambia la marca.
 * `t` = los parámetros de la barra; `horizonteCorto` = el aviso de R31.
 */
export function textoTemporadaPanel(
  c: Pick<Calculada, "fila" | "temporada" | "cambiada" | "rango">,
  t: ParametrosTemporadaVista | undefined,
  temporadas: TemporadasConfig | undefined,
  horizonteCorto = false,
): string[] {
  const etq = ETIQUETA_TEMPORADA[c.temporada];
  const m = c.fila.temporada_mezcla;
  const marca = c.fila.temporada ?? "todo";
  const motivo = motivoDeFila(c.fila);
  let primera: string;
  if (c.cambiada) primera = `Temporada: ${etq} (corrección de esta sesión; la marca dice ${ETIQUETA_TEMPORADA[marca]}).`;
  else if (m && motivo === "sin_mayoria") primera = `Temporada: Todo el año: ninguna marca llega a la mitad de su venta ${textoPorcentajesMezcla(m)}.`;
  else if (m) primera = `Temporada: ${etq} por mayoría: ${textoMezcla(m, c.temporada)}.`;
  else primera = c.temporada === "todo" ? "Temporada: Todo el año (marca de su agrupación)." : `Temporada: ${etq} (marca de su agrupación de estacionalidad).`;
  const lineas = [primera];
  if (c.temporada !== "todo") {
    if (c.rango && t) {
      const fuera = textoMesesFuera(c.rango);
      const inicio = temporadas ? nombreMesNumero(temporadas[c.temporada].desde_mes) : nombreMesNumero(c.rango.inicio);
      lineas.push(
        fuera
          ? `Se agota en ${nombreMesNumero(c.rango.fin)}; fuera de temporada (${fuera}) se repone hasta IMI ${decimal1(t.objetivo_fuera)} de su venta baja; vuelve a la regla de temporada en ${inicio}.`
          : `Se agota en ${nombreMesNumero(c.rango.fin)}; no tiene meses fuera de temporada.`,
      );
    } else lineas.push(horizonteCorto && t?.agotar ? AVISO_HORIZONTE_CORTO_TEMPORADA : TEXTO_SIN_AGOTAR);
  }
  lineas.push(TEXTO_MARCA_EN_MAESTROS);
  return lineas;
}

// ─── Bandas del IMI a 3 meses (§4.5.1) ───

/**
 * La celda del IMI de un mes del panel: texto visible («2.9 → 6.0» si repone), banda y lectura para el lector de pantalla. 08l2: con
 * `meses` (línea calculada con temporada), el estado de R38 manda como en la tabla y `nota` trae el texto chico.
 */
export type CeldaImiPanel = { texto: string; banda: BandaNecesidad | null; glifo: string; lectura: string; sinDecidir: boolean; estado?: EstadoTemporadaMes; nota?: string };

export function celdaImiPanel(
  r: ResultadoNecesidad,
  j: number,
  p: { objetivo: number; reposicion: number; temporada?: Pick<ValoresTemporada, "objetivo_fuera"> },
  sinDecidir: boolean,
  meses?: readonly Mes[],
): CeldaImiPanel {
  if (sinDecidir) return { texto: TEXTO_SIN_DECIDIR, banda: null, glifo: "", lectura: "sin decidir: la venta de los meses siguientes tiene registros pendientes", sinDecidir: true };
  const imi = r.imi[j] ?? null;
  const estado = meses ? estadoTemporadaMes(r, j) : null;
  const par = meses ? parDelMes(r, j, p) : p;
  const banda = bandaNecesidad(imi, par, false, estado);
  const repone = (r.sugerida[j] ?? 0) > 0;
  const texto = repone ? `${etiquetaImi(r.imi_base[j] ?? null)} → ${etiquetaImi(imi)}` : etiquetaImi(imi);
  const indiceFin = r.fin?.[j];
  const fin = meses && typeof indiceFin === "number" && meses.length > 0 ? nombreMesCorto(sumarMesPanel(meses[0], indiceFin)) : null;
  let lectura0: string;
  if (estado === "fuera") lectura0 = `Fuera de temporada: IMI ${etiquetaImi(imi)} sobre su venta baja (objetivo ${decimal1(par.objetivo)})${repone ? `, llegan ${textoUnidades(r.sugerida[j])}` : ""}`;
  else if (estado === "cubre" && fin) lectura0 = `IMI ${etiquetaImi(imi)}, pero el stock alcanza hasta ${fin}: no se pide`;
  else if (estado === "recortada" && fin) lectura0 = `Llegan ${textoUnidades(r.sugerida[j])}, lo que falta hasta ${fin} (para volver a ${decimal1(p.objetivo)} harían falta ${textoUnidades(cantidadR5(r, j, p.objetivo))})`;
  else lectura0 = repone ? `IMI base ${etiquetaImi(r.imi_base[j] ?? null)}, llegan ${textoUnidades(r.sugerida[j])}, cierra en ${etiquetaImi(imi)}` : imi === null ? "sin IMI" : `IMI ${etiquetaImi(imi)}`;
  const partes = [lectura0];
  if (banda && banda !== "cubre") partes.push(NOMBRE_BANDA_NECESIDAD[banda]);
  if (r.quiebre.includes(j)) partes.push("quiebre sin solución");
  const nota = estado === "fuera" ? "fuera de temp." : estado === "cubre" && fin ? `cubre hasta ${fin}` : estado === "recortada" && fin ? `hasta ${fin}` : null;
  return { texto, banda, glifo: banda ? GLIFO_BANDA_NECESIDAD[banda] : "", lectura: partes.join(", "), sinDecidir: false, ...(estado ? { estado } : {}), ...(nota ? { nota } : {}) };
}

/** `2027-01` + 3 → `2027-04` (local: evita importar el Flujo aquí). */
function sumarMesPanel(m: Mes, k: number): Mes {
  const total = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + k;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

// ─── Nota de cálculo ───

/**
 * Una línea por mes con sugerida, quiebre sin solución o venta sin cubrir, en orden de mes. El IMI base va con dos decimales:
 * «Feb-27: IMI 2.94 < 3.0 → se sugieren 1,840 u para volver a 6.0».
 * «Ene-27: IMI 1.40 < 3.0, antes del primer mes en que se puede sugerir (feb-27): quiebre sin solución».
 */
export function notaDeCalculo(
  r: Pick<ResultadoNecesidad, "sugerida" | "imi_base" | "quiebre" | "sin_cubrir"> & Partial<ResultadoNecesidad>,
  meses: readonly Mes[],
  p: { objetivo: number; reposicion: number; iDesde: number; iPrimer: number },
  t?: NotaTemporada,
): string[] {
  const rep = formatearDecimal(p.reposicion, 1);
  const primerMes = meses[Math.max(p.iPrimer, p.iDesde)];
  const salida: string[] = [];
  for (let j = 0; j < meses.length; j++) {
    const mes = MAYUSCULA(mesCorto(meses[j]));
    const imi = imiDosDecimales(r.imi_base[j] ?? null);
    const deTemporada = t ? notaTemporadaMes(r, j, meses, p, t) : null;
    if (deTemporada !== null) {
      if (deTemporada !== "") salida.push(deTemporada);
      continue;
    }
    if ((r.sugerida[j] ?? 0) > 0) salida.push(`${mes}: IMI ${imi} < ${rep} → se sugieren ${textoUnidades(r.sugerida[j])} para volver a ${formatearDecimal(p.objetivo, 1)}`);
    else if (r.quiebre.includes(j))
      salida.push(`${mes}: IMI ${imi} < ${rep}, antes del primer mes en que se puede sugerir${primerMes ? ` (${mesCorto(primerMes)})` : ""}: quiebre sin solución`);
    else if (r.sin_cubrir.includes(j)) salida.push(`${mes}: ${TEXTO_SIN_CUBRIR} (no hay venta en los tres meses siguientes y no se sugiere nada)`);
  }
  return salida;
}

/** 08l2: lo que la nota de cálculo necesita de una línea calculada con temporada. */
export type NotaTemporada = { temporada: "verano" | "invierno"; objetivo_fuera: number; /** La última columna del panel (índice); por defecto, H. */ ultimaColumna?: number };

/**
 * 08l2 (§4.6): la nota de un mes de una línea con temporada. `null` = el mes sigue con la nota de la 08l (sugerida sin recorte con venta,
 * quiebre de temporada o nada); `""` = el mes no tiene nada que decir.
 */
function notaTemporadaMes(
  r: Pick<ResultadoNecesidad, "sugerida" | "imi_base" | "quiebre" | "sin_cubrir"> & Partial<ResultadoNecesidad>,
  j: number,
  meses: readonly Mes[],
  p: { objetivo: number; reposicion: number },
  t: NotaTemporada,
): string | null {
  if (!r.en_temporada || !r.venta3 || !r.base) return null;
  const mes = MAYUSCULA(mesCorto(meses[j]));
  const nombreMes = nombreMesCorto(meses[j]);
  const imi = imiDosDecimales(r.imi_base[j] ?? null);
  const sugerida = r.sugerida[j] ?? 0;
  if (r.en_temporada[j] === false) {
    const vb3 = r.venta3_baja?.[j] ?? 0;
    const repf = formatearDecimal(Math.min(p.reposicion, t.objetivo_fuera), 1);
    if (sugerida > 0 && vb3 > 0)
      return `${mes}: fuera de temporada. IMI ${imi} sobre su venta baja (${textoUnidades(vb3).replace(/ u$/, " u por mes")}) < ${repf} → se repone hasta ${formatearDecimal(t.objetivo_fuera, 1)}: ${textoUnidades(sugerida)}.`;
    if (sugerida > 0) return `${mes}: fuera de temporada y no queda venta baja por delante, pero la venta de ${nombreMes} no estaba cubierta: se sugieren ${textoUnidades(sugerida)}.`;
    if (r.quiebre.includes(j)) return `${mes}: fuera de temporada. IMI ${imi} sobre su venta baja < ${repf}, antes del primer mes en que se puede sugerir: quiebre sin solución.`;
    if (j + 1 < meses.length && r.en_temporada[j + 1] === true) return `${mes}: fuera de temporada y los meses siguientes ya son de temporada: no se pide por IMI.`;
    return "";
  }
  const indiceFin = r.fin?.[j];
  const fin = typeof indiceFin === "number" && meses.length > 0 ? sumarMesPanel(meses[0], indiceFin) : null;
  const ultima = t.ultimaColumna ?? meses.length - 1;
  const finFuera = fin !== null && typeof indiceFin === "number" && indiceFin > ultima ? ` (el fin, ${mesCorto(fin)}, queda fuera de las columnas del panel; la cuenta usa la venta extendida)` : "";
  const rep = formatearDecimal(p.reposicion, 1);
  if (sugerida > 0 && (r.recortada ?? []).includes(j) && fin)
    return `${mes}: IMI ${imi} < ${rep} → para volver a ${formatearDecimal(p.objetivo, 1)} harían falta ${textoUnidades(cantidadR5(r as Pick<ResultadoNecesidad, "venta3" | "base">, j, p.objetivo))}, pero la línea es de ${t.temporada} y se agota en ${nombreMesCorto(fin)}: se sugieren ${textoUnidades(sugerida)}, lo que falta hasta el fin.${finFuera}`;
  if (sugerida > 0 && (r.venta3[j] ?? 0) <= 0) return `${mes}: no queda venta después del fin, pero la venta de ${nombreMes} no estaba cubierta: se sugieren ${textoUnidades(sugerida)}.`;
  if (sugerida === 0 && r.cubre_fin?.[j] && fin) return `${mes}: IMI ${imi} < ${rep}, pero el stock y las llegadas alcanzan hasta ${nombreMesCorto(fin)}: no se pide.${finFuera}`;
  return null;
}

// ─── Detalle de llegadas (GET /api/flujo/llegadas) ───

/** La consulta del detalle de una GMLam: el nodo y la agrupación traen todas sus filas del Flujo, equivalencias incluidas (§2.2, punto 4). */
export const urlLlegadasGmlam = (f: Pick<FilaEntradaApi, "gml_id" | "agrupacion_marca_id">): string =>
  `/api/flujo/llegadas?${new URLSearchParams({ grupo: `linea:${f.gml_id}`, agrupacion_marca_id: f.agrupacion_marca_id }).toString()}`;

/** `true` si la llegada es una compra sin OC (borrador antes de la OC): suma solo con «Incluir compras sin OC». */
export const esSinOc = (l: Pick<LlegadaApi, "estado" | "firme">): boolean => !l.firme && ESTADOS_LLEGADA_POSIBLES.includes(l.estado);

/**
 * Columna (índice en `meses`) en que la llegada suma en el Flujo, o `null` si no suma: el mes de la entrega, con lo vencido en la primera columna;
 * una recibida, en el mes de su recepción si todavía no está publicado. Canceladas, desestimadas, recibidas ya publicadas y las de fuera del
 * horizonte no suman.
 */
export function columnaDeLlegada(l: LlegadaApi, meses: readonly Mes[]): number | null {
  if (l.fuera_horizonte || l.estado === "cancelada" || l.estado === "desestimada") return null;
  const n = meses.length;
  if (n === 0) return null;
  let mes: Mes;
  if (l.estado === "recibida") {
    if (!l.recibida || l.recibida.periodo < meses[0]) return null;
    mes = l.recibida.periodo;
  } else mes = l.llegada_esperada < meses[0] ? meses[0] : l.llegada_esperada;
  const j = meses.indexOf(mes);
  return j >= 0 ? j : null;
}

export type DetalleMes = { conOc: LlegadaApi[]; sinOc: LlegadaApi[]; otrasConOc: number; otrasSinOc: number };

/**
 * Las llegadas de la GMLam por mes, separadas en con OC y sin OC, y lo que el detalle no explica: la diferencia entre la entrada del mes y lo
 * visible (para el comprador, las compras de otras líneas, decisión 297). Se descartan las llegadas de otra GMLam por si la lectura trajera de más.
 */
export function detallePorMes(llegadas: readonly LlegadaApi[], f: Pick<FilaEntradaApi, "gml_id" | "agrupacion_marca_id" | "con_oc" | "posibles">, meses: readonly Mes[]): DetalleMes[] {
  const n = meses.length;
  const salida: DetalleMes[] = Array.from({ length: n }, () => ({ conOc: [], sinOc: [], otrasConOc: 0, otrasSinOc: 0 }));
  for (const l of llegadas) {
    if (l.gml_id !== f.gml_id || l.agrupacion_marca_id !== f.agrupacion_marca_id) continue;
    const j = columnaDeLlegada(l, meses);
    if (j === null) continue;
    (esSinOc(l) ? salida[j].sinOc : salida[j].conOc).push(l);
  }
  const conOc = expandir(f.con_oc, n);
  const posibles = expandir(f.posibles, n);
  const suma = (xs: readonly LlegadaApi[]) => xs.reduce((s, l) => s + l.unidades, 0);
  salida.forEach((d, j) => {
    const otrasCon = conOc[j] - suma(d.conOc);
    const otrasSin = posibles[j] - suma(d.sinOc);
    d.otrasConOc = otrasCon >= 0.5 ? otrasCon : 0;
    d.otrasSinOc = otrasSin >= 0.5 ? otrasSin : 0;
  });
  return salida;
}

/** «Embarque E-12 / paquete P-3», «Embarque E-12» o «—». */
export function textoEmbarquePaquete(l: Pick<LlegadaApi, "embarque" | "paquete">): string {
  if (!l.embarque && !l.paquete) return "—";
  return [l.embarque ? `Embarque ${l.embarque.codigo}` : null, l.paquete ? `paquete ${l.paquete.codigo}` : null].filter(Boolean).join(" / ");
}

/** Lo que el detalle no explica, para la fila del panel: «de otras líneas» si quien mira no ve todas las filas (comprador); si no, «sin detalle». */
export const textoOtrasLineas = (u: number, filasOcultas: number): string => `${textoUnidades(u)} ${filasOcultas > 0 ? "de otras líneas" : "sin detalle"}`;

// ─── Ajustes manuales (R13) ───

/** Tope de un ajuste (el mismo orden de magnitud que el que tolera la lectura de la sesión). */
export const MAX_AJUSTE_PANEL = 100_000_000;

/**
 * Lee el texto de un campo de ajuste: vacío es 0; un entero (con signo, con o sin comas de miles) es el ajuste. Un decimal, un texto o un
 * número fuera de rango dan error, con un mensaje para el campo.
 */
export function leerAjuste(texto: string): { valor: number } | { error: string } {
  const t = texto.trim().replace(/,/g, "");
  if (t === "" || t === "-" || t === "+") return { valor: 0 };
  if (!/^[+-]?\d+$/.test(t)) return { error: "Escribe un número entero de unidades (puede ser negativo)." };
  const n = Number(t);
  if (!Number.isSafeInteger(n) || Math.abs(n) > MAX_AJUSTE_PANEL) return { error: "El ajuste es demasiado grande." };
  return { valor: n };
}

// ─── Gráfico del flujo (geometría pura) ───

export type OpcionesGraficoFlujo = { alto: number; anchoColumna: number; anchoBarra: number; margenIzq: number; margenDer: number; margenSup: number; margenInf: number };
export const GRAFICO_FLUJO_POR_DEFECTO: OpcionesGraficoFlujo = { alto: 220, anchoColumna: 56, anchoBarra: 28, margenIzq: 56, margenDer: 40, margenSup: 16, margenInf: 28 };

/** Escala «redonda» para un máximo: tope y paso de 1, 2 o 5 por potencia de 10, con 4 a 5 marcas. */
export function escalaRedondaFlujo(maximo: number): { tope: number; paso: number } {
  if (!(maximo > 0)) return { tope: 1, paso: 1 };
  const bruto = maximo / 4;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 5, 10].map((k) => k * pot).find((x) => x >= bruto) ?? 10 * pot;
  return { tope: Math.ceil(maximo / paso - 1e-9) * paso, paso };
}

export type BarraFlujo = { j: number; mes: Mes; x: number; y: number; ancho: number; alto: number; stock: number };
export type PuntoImi = { j: number; x: number; y: number; imi: number; recortado: boolean };
export type MarcaSugerida = { j: number; x: number; y: number; unidades: number };

export type GeometriaFlujo = {
  ancho: number;
  alto: number;
  /** Área del gráfico (sin márgenes). */
  area: { x: number; y: number; ancho: number; alto: number };
  barras: BarraFlujo[];
  /** Tramos de la línea del IMI: se corta en los meses sin IMI numérico (sin venta). */
  lineas: PuntoImi[][];
  /** Banda sombreada entre la reposición y el objetivo (eje derecho), la de temporada (o la de todo el año). */
  banda: { y: number; alto: number };
  /**
   * 08l2 (R36): la banda por tramos de meses seguidos con el mismo par. Fuera de temporada, entre la reposición y el objetivo de fuera de
   * temporada (sobre la venta baja, la misma base que el IMI de esos meses). Sin temporada, un solo tramo igual a `banda`.
   */
  bandas: { x: number; ancho: number; y: number; alto: number; fuera: boolean }[];
  /** 08l2: hay meses fuera de temporada en el gráfico (la leyenda explica su banda). */
  hayFuera: boolean;
  sugeridas: MarcaSugerida[];
  marcasIzq: { valor: number; y: number }[];
  marcasDer: { valor: number; y: number }[];
  /** Escala del eje derecho (IMI): de 0 a `topeImi`. */
  topeImi: number;
};

/**
 * Barras del stock final (eje izquierdo), la línea del IMI a 3 meses (eje derecho, con un tope para que un IMI enorme no aplaste la banda),
 * la banda entre la reposición y el objetivo y un ▲ arriba de cada mes con sugerida. Solo los meses del Flujo (no los extra).
 */
export function geometriaFlujo(
  r: Pick<ResultadoNecesidad, "stock_fin" | "imi" | "sugerida"> & Partial<Pick<ResultadoNecesidad, "en_temporada">>,
  meses: readonly Mes[],
  p: { objetivo: number; reposicion: number; temporada?: Pick<ValoresTemporada, "objetivo_fuera"> },
  o: OpcionesGraficoFlujo = GRAFICO_FLUJO_POR_DEFECTO,
): GeometriaFlujo {
  const n = meses.length;
  const ancho = o.margenIzq + o.margenDer + Math.max(1, n) * o.anchoColumna;
  const area = { x: o.margenIzq, y: o.margenSup, ancho: Math.max(1, n) * o.anchoColumna, alto: o.alto - o.margenSup - o.margenInf };
  const izq = escalaRedondaFlujo(Math.max(0, ...r.stock_fin.slice(0, n)));
  const imisNumericos = r.imi.slice(0, n).filter((x): x is number => typeof x === "number");
  // Tope del IMI: el objetivo con holgura, o el IMI más alto si es menor que 2 × objetivo; más allá se recorta (y se marca).
  // 08l2: el par de cada mes (fuera de temporada, el de R36); el tope mira el objetivo mayor de los que se dibujan.
  const enTemporada = r.en_temporada ?? [];
  const pares = Array.from({ length: n }, (_, j) => parDelMes({ en_temporada: enTemporada }, j, p));
  const objetivoMax = Math.max(p.objetivo, ...pares.map((x) => x.objetivo));
  const topeImi = escalaRedondaFlujo(Math.min(Math.max(objetivoMax * 1.25, ...imisNumericos, 1), objetivoMax * 2)).tope;
  const yIzq = (v: number) => area.y + area.alto - (v / izq.tope) * area.alto;
  const yDer = (v: number) => area.y + area.alto - (Math.min(Math.max(v, 0), topeImi) / topeImi) * area.alto;
  const xCentro = (j: number) => area.x + j * o.anchoColumna + o.anchoColumna / 2;

  const barras: BarraFlujo[] = [];
  const lineas: PuntoImi[][] = [];
  let tramo: PuntoImi[] = [];
  const sugeridas: MarcaSugerida[] = [];
  for (let j = 0; j < n; j++) {
    const stock = Math.max(0, r.stock_fin[j] ?? 0);
    const y = yIzq(stock);
    barras.push({ j, mes: meses[j], x: xCentro(j) - o.anchoBarra / 2, y, ancho: o.anchoBarra, alto: area.y + area.alto - y, stock });
    const imi = r.imi[j];
    if (typeof imi === "number") tramo.push({ j, x: xCentro(j), y: yDer(imi), imi, recortado: imi > topeImi || imi < 0 });
    else if (tramo.length > 0) {
      lineas.push(tramo);
      tramo = [];
    }
    if ((r.sugerida[j] ?? 0) > 0) sugeridas.push({ j, x: xCentro(j), y: area.y, unidades: r.sugerida[j] });
  }
  if (tramo.length > 0) lineas.push(tramo);

  const yObj = yDer(p.objetivo);
  const yRep = yDer(p.reposicion);
  const marcasIzq: { valor: number; y: number }[] = [];
  for (let v = 0; v <= izq.tope + 1e-9; v += izq.paso) marcasIzq.push({ valor: v, y: yIzq(v) });
  const der = escalaRedondaFlujo(topeImi);
  const marcasDer: { valor: number; y: number }[] = [];
  for (let v = 0; v <= topeImi + 1e-9; v += der.paso) marcasDer.push({ valor: v, y: yDer(v) });
  const banda = { y: Math.min(yObj, yRep), alto: Math.abs(yRep - yObj) };
  const bandas: GeometriaFlujo["bandas"] = [];
  for (let j = 0; j < n; j++) {
    const par = pares[j];
    const fuera = enTemporada[j] === false && p.temporada !== undefined;
    const previa = bandas[bandas.length - 1];
    if (previa && previa.fuera === fuera) {
      previa.ancho += o.anchoColumna;
      continue;
    }
    const y1 = yDer(par.objetivo);
    const y2 = yDer(par.reposicion);
    bandas.push({ x: area.x + j * o.anchoColumna, ancho: o.anchoColumna, y: Math.min(y1, y2), alto: Math.abs(y2 - y1), fuera });
  }
  if (bandas.length === 0) bandas.push({ x: area.x, ancho: area.ancho, ...banda, fuera: false });
  return { ancho, alto: o.alto, area, barras, lineas, banda, bandas, hayFuera: bandas.some((b) => b.fuera), sugeridas, marcasIzq, marcasDer, topeImi };
}

/**
 * La leyenda de la banda del gráfico: «Banda: entre el punto de reposición (3.0) y el objetivo (6.0)». 08l2 (R36): si hay meses fuera de
 * temporada en el gráfico, suma su par: «; fuera de temporada, entre 3.0 y 5.0 sobre la venta baja».
 */
export function textoBandaFlujo(objetivo: number, reposicion: number, objetivoFuera?: number): string {
  const base = `Banda: entre el punto de reposición (${formatearDecimal(reposicion, 1)}) y el objetivo (${formatearDecimal(objetivo, 1)})`;
  if (objetivoFuera === undefined) return base;
  const rf = reposicionFuera(reposicion, objetivoFuera);
  return `${base}; fuera de temporada, entre ${formatearDecimal(rf, 1)} y ${formatearDecimal(objetivoFuera, 1)} sobre la venta baja`;
}

/** Eje izquierdo: «1.2k» desde mil, el número tal cual por debajo. */
export function etiquetaEjeFlujo(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `${formatearDecimal(v / 1_000_000, 1)}M`;
  if (Math.abs(v) >= 1000) return `${formatearDecimal(v / 1000, 1)}k`;
  return formatearNumero(v);
}

/** El resumen del gráfico para `aria-label`: empieza por el título visible. */
export function resumenGraficoFlujo(titulo: string, r: Pick<ResultadoNecesidad, "sugerida" | "total_sugerido" | "n_llegadas" | "meses_quiebre">, meses: readonly Mes[]): string {
  const meseSug = meses.flatMap((m, j) => ((r.sugerida[j] ?? 0) > 0 ? [`${mesCorto(m)} ${textoUnidades(r.sugerida[j])}`] : []));
  const sug = r.n_llegadas > 0 ? `${r.n_llegadas} ${r.n_llegadas === 1 ? "llegada sugerida" : "llegadas sugeridas"} (${meseSug.join(", ")}), en total ${textoUnidades(r.total_sugerido)}` : "sin llegadas sugeridas";
  const quiebre = r.meses_quiebre > 0 ? `; ${r.meses_quiebre} ${r.meses_quiebre === 1 ? "mes" : "meses"} en quiebre sin solución` : "";
  return `${titulo}: ${sug}${quiebre}. La tabla de arriba tiene las cifras de cada mes.`;
}
