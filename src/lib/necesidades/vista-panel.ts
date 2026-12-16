import { bandaDe, etiquetaImi, type Banda } from "@/lib/cobertura/calculo";
import type { BandaImi } from "@/lib/cobertura/tipos-api";
import { ESTADOS_LLEGADA_POSIBLES, type LlegadaApi } from "@/lib/flujo/tipos-api";
import { formatearDecimal, formatearNumero, MESES_CORTOS } from "@/lib/formato";
import type { Imi, ResultadoNecesidad } from "./calculo";
import type { BaseVenta, CatalogoNecesidadesApi, DecisionAnioApi, Dispersa, FilaEntradaApi, Mes } from "./tipos-api";

/**
 * Vista del panel del flujo de una GMLam (ficha 08l, §4.6). PURO: sin React, sin red y sin reloj; lo usan `panel-flujo.tsx`,
 * `grafico-flujo.tsx` y sus pruebas. El cálculo no vive aquí: el panel recibe el `ResultadoNecesidad` ya calculado (con los ajustes) por
 * `calcularNecesidad`.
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

/** Una serie dispersa a un arreglo de `n` meses (los índices fuera de rango se ignoran). */
export function expandirDispersa(d: Dispersa | undefined, n: number): number[] {
  const x = Array.from({ length: n }, () => 0);
  for (const [i, u] of d ?? []) if (i >= 0 && i < n && Number.isFinite(u)) x[i] += u;
  return x;
}

// ─── Encabezado ───

/** «género · mundo · línea · agrupación» de la fila, con los nombres del catálogo. */
export function rutaDeFila(f: Pick<FilaEntradaApi, "g" | "m" | "l" | "a">, c: CatalogoNecesidadesApi): string {
  return [c.generos[f.g]?.nombre, c.mundos[f.m]?.nombre, c.lineas[f.l]?.nombre, c.agrupaciones[f.a]?.nombre].map((x) => x ?? "—").join(" · ");
}

/** Los nombres de las equivalencias (componentes) de un GMLE, en el orden de la fila. */
export const equivalenciasDeFila = (f: Pick<FilaEntradaApi, "eqs">, c: CatalogoNecesidadesApi): { id: string; nombre: string }[] =>
  (f.eqs ?? []).map((i) => c.equivalencias[i]).filter((e): e is { id: string; nombre: string } => e !== undefined);

export const ETIQUETA_ESTADO_DECISION: Record<DecisionAnioApi["estado"], string> = { decidida: "Decidida", pendiente: "Pendiente", sin_proyeccion: "Sin proyección" };
export const TONO_ESTADO_DECISION: Record<DecisionAnioApi["estado"], "exito" | "aviso" | "neutro"> = { decidida: "exito", pendiente: "aviso", sin_proyeccion: "neutro" };

/** La decisión de un año (sin registro, «Sin proyección» con venta 0). */
export const decisionDelAnio = (f: Pick<FilaEntradaApi, "decision">, anio: number): DecisionAnioApi => f.decision[anio] ?? { estado: "sin_proyeccion", venta_anio: 0 };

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

// ─── Bandas del IMI a 3 meses (§4.5.1) ───

/** R21: rojo bajo la reposición, ámbar hasta 4, verde hasta máx(8, objetivo), azul por encima. */
export const bandasPanel = (p: { objetivo: number; reposicion: number }): Banda => ({ banda_quiebre: p.reposicion, banda_min: 4, banda_max: Math.max(8, p.objetivo) });

/** No se usa «Quiebre» para la banda roja: aquí «quiebre sin solución» es otra cosa (§4.5.1). */
export const NOMBRE_BANDA_PANEL: Record<BandaImi, string> = { quiebre: "Bajo el punto de reposición", bajo: "Bajo", sano: "Sano", exceso: "Exceso" };
export const GLIFO_BANDA_PANEL: Record<BandaImi, "" | "▼" | "▼▼" | "▲"> = { quiebre: "▼▼", bajo: "▼", sano: "", exceso: "▲" };

/**
 * Solo tokens del tema. El exceso va en AZUL índigo (`exceso-azul`), distinto del azul de la marca y del mes 4 de UX 12, con la franja a la
 * izquierda y el ▲: el color nunca va solo.
 */
export const CLASE_BANDA_PANEL: Record<BandaImi, string> = {
  quiebre: "bg-quiebre-suave text-quiebre",
  bajo: "bg-aviso-suave text-aviso",
  sano: "bg-exito-suave text-exito",
  exceso: "bg-exceso-azul-suave text-exceso-azul shadow-[inset_3px_0_0_var(--color-exceso-azul)]",
};

/** R17: venta a 3 meses en 0 porque alguno de los tres meses siguientes tiene venta excluida por registros pendientes. */
export function sinDecidirEnMes(f: Pick<FilaEntradaApi, "sin_decidir">, venta3: number | undefined, j: number): boolean {
  if (!f.sin_decidir || f.sin_decidir.length === 0 || (venta3 ?? 0) > 0) return false;
  return f.sin_decidir.some((k) => k > j && k <= j + 3);
}

/** La celda del IMI de un mes del panel: texto visible («2.9 → 6.0» si repone), banda y lectura para el lector de pantalla. */
export type CeldaImiPanel = { texto: string; banda: BandaImi | null; glifo: string; lectura: string; sinDecidir: boolean };

export function celdaImiPanel(r: ResultadoNecesidad, j: number, p: { objetivo: number; reposicion: number }, sinDecidir: boolean): CeldaImiPanel {
  if (sinDecidir) return { texto: TEXTO_SIN_DECIDIR, banda: null, glifo: "", lectura: "sin decidir: la venta de los meses siguientes tiene registros pendientes", sinDecidir: true };
  const imi = r.imi[j] ?? null;
  const banda = bandaDe(imi, bandasPanel(p));
  const repone = (r.sugerida[j] ?? 0) > 0;
  const texto = repone ? `${etiquetaImi(r.imi_base[j] ?? null)} → ${etiquetaImi(imi)}` : etiquetaImi(imi);
  const partes = [repone ? `IMI base ${etiquetaImi(r.imi_base[j] ?? null)}, llegan ${textoUnidades(r.sugerida[j])}, cierra en ${etiquetaImi(imi)}` : imi === null ? "sin IMI" : `IMI ${etiquetaImi(imi)}`];
  if (banda) partes.push(NOMBRE_BANDA_PANEL[banda]);
  if (r.quiebre.includes(j)) partes.push("quiebre sin solución");
  return { texto, banda, glifo: banda ? GLIFO_BANDA_PANEL[banda] : "", lectura: partes.join(", "), sinDecidir: false };
}

// ─── Nota de cálculo ───

/**
 * Una línea por mes con sugerida, quiebre sin solución o venta sin cubrir, en orden de mes. El IMI base va con dos decimales:
 * «Feb-27: IMI 2.94 < 3.0 → se sugieren 1,840 u para volver a 6.0».
 * «Ene-27: IMI 1.40 < 3.0, antes del primer mes en que se puede sugerir (feb-27): quiebre sin solución».
 */
export function notaDeCalculo(
  r: Pick<ResultadoNecesidad, "sugerida" | "imi_base" | "quiebre" | "sin_cubrir">,
  meses: readonly Mes[],
  p: { objetivo: number; reposicion: number; iDesde: number; iPrimer: number },
): string[] {
  const rep = formatearDecimal(p.reposicion, 1);
  const primerMes = meses[Math.max(p.iPrimer, p.iDesde)];
  const salida: string[] = [];
  for (let j = 0; j < meses.length; j++) {
    const mes = MAYUSCULA(mesCorto(meses[j]));
    const imi = imiDosDecimales(r.imi_base[j] ?? null);
    if ((r.sugerida[j] ?? 0) > 0) salida.push(`${mes}: IMI ${imi} < ${rep} → se sugieren ${textoUnidades(r.sugerida[j])} para volver a ${formatearDecimal(p.objetivo, 1)}`);
    else if (r.quiebre.includes(j))
      salida.push(`${mes}: IMI ${imi} < ${rep}, antes del primer mes en que se puede sugerir${primerMes ? ` (${mesCorto(primerMes)})` : ""}: quiebre sin solución`);
    else if (r.sin_cubrir.includes(j)) salida.push(`${mes}: ${TEXTO_SIN_CUBRIR} (no hay venta en los tres meses siguientes y no se sugiere nada)`);
  }
  return salida;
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
  const conOc = expandirDispersa(f.con_oc, n);
  const posibles = expandirDispersa(f.posibles, n);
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
  /** Banda sombreada entre la reposición y el objetivo (eje derecho). */
  banda: { y: number; alto: number };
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
  r: Pick<ResultadoNecesidad, "stock_fin" | "imi" | "sugerida">,
  meses: readonly Mes[],
  p: { objetivo: number; reposicion: number },
  o: OpcionesGraficoFlujo = GRAFICO_FLUJO_POR_DEFECTO,
): GeometriaFlujo {
  const n = meses.length;
  const ancho = o.margenIzq + o.margenDer + Math.max(1, n) * o.anchoColumna;
  const area = { x: o.margenIzq, y: o.margenSup, ancho: Math.max(1, n) * o.anchoColumna, alto: o.alto - o.margenSup - o.margenInf };
  const izq = escalaRedondaFlujo(Math.max(0, ...r.stock_fin.slice(0, n)));
  const imisNumericos = r.imi.slice(0, n).filter((x): x is number => typeof x === "number");
  // Tope del IMI: el objetivo con holgura, o el IMI más alto si es menor que 2 × objetivo; más allá se recorta (y se marca).
  const topeImi = escalaRedondaFlujo(Math.min(Math.max(p.objetivo * 1.25, ...imisNumericos, 1), p.objetivo * 2)).tope;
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
  return { ancho, alto: o.alto, area, barras, lineas, banda: { y: Math.min(yObj, yRep), alto: Math.abs(yRep - yObj) }, sugeridas, marcasIzq, marcasDer, topeImi };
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
