import type { CellObject, WorkBook, WorkSheet } from "xlsx";
import { ETIQUETA_ESTADO_LLEGADA, type LlegadaApi, type LlegadasApi } from "@/lib/flujo/tipos-api";
import { celdaSegura } from "@/lib/mesa/excel";
import type { Imi, ResultadoNecesidad } from "./calculo";
import { MARCADORES, parchearLibro, type CfbMinimo } from "./excel-estilos";
import type { BaseVenta, CatalogoNecesidadesApi, FilaEntradaApi, GrupoNecesidades, Mes } from "./tipos-api";
import { columnaDeLlegada, decisionDelAnio, ETIQUETA_ESTADO_DECISION, equivalenciasDeFila, esSinOc, expandirDispersa, mesCorto, textoEmbarquePaquete } from "./vista-panel";
import { ETIQUETA_ETAPA } from "@/lib/compras/etapas";

/**
 * Excel de Necesidades de compra (ficha 08l, §4.7; decisión 523). PURO salvo `descargarExcelNecesidades`: arma el libro (un objeto
 * `WorkBook` de SheetJS, sin importar `xlsx`) con lo que ya tiene la pantalla. Cuatro hojas:
 *
 *   - **Resumen**: `Objetivo` y `Reposicion` editables (amarillas) y los valores fijos `iDesde`, `iHasta`, `iPrimer` y `SinOcOn`, todos como
 *     nombres definidos; la base, la fecha y los filtros; una fila por GMLam con la sugerida de cada mes de la ventana como fórmula a la hoja
 *     Flujo; totales ARRIBA con `SUBTOTAL(9, …)` y autofiltro.
 *   - **Flujo**: un bloque por GMLam con Stock inicial, Con OC, Sin OC, Reposición IC (si hay), Ajuste (amarilla), Venta (más 3 columnas de
 *     venta extendida), Base, Venta prom. 3 m, Sugerida, Stock final, IMI y Quiebre. La fila 2 (oculta) lleva el índice `i` de cada columna.
 *   - **Llegadas**: una fila por compra y mes, como valores. Lo que el detalle no explica (para el comprador, las compras de otras líneas) va
 *     como «Otras líneas» con el total del mes.
 *   - **Por agrupación**: sugerida por mes y total por agrupación con `SUMIFS` a Resumen (por un número de agrupación, nunca por el texto),
 *     con totales arriba.
 *
 * Fórmulas (B1 del revisor): el `AND` de Excel no corta, así que NINGUNA condición divide; el `IF` externo (`VP3 > 0`) protege la rama. Con
 * `VP3 = 0` no hay `#DIV/0!`. Cada fórmula lleva además su valor en caché (`v`), calculado por `calcularNecesidad`: el libro se ve bien
 * aunque el programa no recalcule al abrir. Ningún texto de datos va dentro de una `f`, y todo texto de datos pasa por `celdaSegura`.
 */

// ─── Entrada ───

/** Una GMLam exportada: su fila, su resultado (calculado con los mismos parámetros y los ajustes de la sesión) y su ajuste por mes. */
export type GmlamExcel = { fila: FilaEntradaApi; resultado: ResultadoNecesidad; ajuste?: readonly number[] };

export type ParametrosExcel = { objetivo: number; reposicion: number; iDesde: number; iHasta: number; iPrimer: number; incluyeSinOc: boolean; base: BaseVenta };

export type EntradaLibroNecesidades = {
  /** Las GMLam que pasan los filtros y la búsqueda (sin «Solo las que piden» ni «Mínimo por llegada»), en el orden de la pantalla. */
  gmlams: readonly GmlamExcel[];
  catalogo: CatalogoNecesidadesApi;
  /** `NecesidadesApi.meses` (`k'+1 … H`). */
  meses: readonly Mes[];
  /** `NecesidadesApi.extra` (3 meses). */
  extra: readonly Mes[];
  parametros: ParametrosExcel;
  /** Día de la descarga (`aaaa-mm-dd`, de Lima), para el nombre del archivo y la hoja Resumen. */
  fecha: string;
  /** Los filtros y la búsqueda en palabras («Género: Hombre · búsqueda: denim»); «Sin filtros» si no hay. */
  filtros: string;
  /** El detalle de `GET /api/flujo/llegadas` (una lectura con los filtros compartidos), o `null` si no se pudo leer. */
  llegadas: Pick<LlegadasApi, "llegadas" | "filas_ocultas"> | null;
};

// ─── Textos y nombres ───

export const HOJAS_NECESIDADES = ["Resumen", "Flujo", "Llegadas", "Por agrupación"] as const;
/** Los nombres definidos del libro (las fórmulas los citan). */
export const NOMBRES_DEFINIDOS = ["Objetivo", "Reposicion", "iDesde", "iHasta", "iPrimer", "SinOcOn"] as const;
export const AVISO_SIN_COLORES = "El Excel salió sin colores: no se pudo aplicar el formato, pero las cifras y las fórmulas están completas.";
export const NOTA_REDONDEO =
  "Las fórmulas dan lo mismo que la pantalla. Puede haber una diferencia de ±1 u en algún empate exacto, porque Excel y el navegador redondean el .5 de forma distinta.";
export const TEXTO_LLEGADAS_SIN_DETALLE = "No se pudo leer el detalle de las compras: las cifras de las otras hojas no cambian.";

const ETIQUETA_GRUPO: Record<GrupoNecesidades, string> = { hombre: "Hombre", mujer: "Mujer", infantil: "Infantil", otros: "Otros" };
const ETIQUETA_BASE: Record<BaseVenta, string> = { decidido_o_propuesto: "Decidido, o si no hay, propuesto", solo_decididas: "Solo decididas" };

/** `necesidades-imi-6.0-3.0-20261216.xlsx`, con punto decimal. */
export const nombreArchivoNecesidades = (objetivo: number, reposicion: number, fecha: string): string =>
  `necesidades-imi-${objetivo.toFixed(1)}-${reposicion.toFixed(1)}-${fecha.replace(/-/g, "").slice(0, 8)}.xlsx`;

// ─── Celdas ───

/** Letra de una columna (0 = A). */
export function letra(c: number): string {
  let s = "";
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
/** Dirección `A1` (fila y columna desde 0). */
export const dir = (r: number, c: number): string => `${letra(c)}${r + 1}`;

const FMT_ENTERO = "#,##0";
const FMT_DECIMAL = "#,##0.0";
const FMT_IMI = "0.00";

type Hoja = { ws: WorkSheet; filas: number; columnas: number };
const nuevaHoja = (): Hoja => ({ ws: {}, filas: 0, columnas: 0 });

function poner(h: Hoja, r: number, c: number, celda: CellObject): void {
  h.ws[dir(r, c)] = celda;
  if (r + 1 > h.filas) h.filas = r + 1;
  if (c + 1 > h.columnas) h.columnas = c + 1;
}
/** Texto de datos (siempre por `celdaSegura`). */
const texto = (v: string, z?: string): CellObject => ({ t: "s", v: String(celdaSegura(v)), ...(z ? { z } : {}) });
const numero = (v: number, z = FMT_ENTERO): CellObject => ({ t: "n", v: Number.isFinite(v) ? v : 0, z });
/** Fórmula propia con su valor en caché. */
function formula(f: string, v: number | string, z?: string): CellObject {
  return typeof v === "number" ? { t: "n", v: Number.isFinite(v) ? v : 0, f, ...(z ? { z } : {}) } : { t: "s", v, f, ...(z ? { z } : {}) };
}
const cerrar = (h: Hoja): WorkSheet => {
  h.ws["!ref"] = `A1:${dir(Math.max(h.filas, 1) - 1, Math.max(h.columnas, 1) - 1)}`;
  return h.ws;
};

/** El IMI como lo deja la fórmula: número, «sin venta» o «—». */
const imiExcel = (imi: Imi): number | string => (imi === null ? "—" : imi === "inf" ? "sin venta" : imi);

// ─── Hoja Flujo ───

/** Filas de un bloque (desplazamientos desde su primera fila). Reposición IC solo si la GMLam tiene. */
export type BloqueFlujo = {
  inicio: number;
  stockIni: number;
  conOc: number;
  sinOc: number;
  reposIc: number | null;
  ajuste: number;
  venta: number;
  base: number;
  vp3: number;
  sugerida: number;
  stockFin: number;
  imi: number;
  quiebre: number;
};

const COL_MES0_FLUJO = 2;
/** Fila (desde 0) del índice `i` oculto. */
export const FILA_INDICE_FLUJO = 1;

function bloqueDe(inicio: number, conIc: boolean): BloqueFlujo {
  let k = inicio;
  const sig = () => k++;
  const b = { inicio, stockIni: sig(), conOc: sig(), sinOc: sig(), reposIc: conIc ? sig() : null, ajuste: sig(), venta: sig(), base: sig(), vp3: sig(), sugerida: sig(), stockFin: sig(), imi: sig(), quiebre: sig() };
  return b;
}

const ROTULOS_FLUJO: Record<Exclude<keyof BloqueFlujo, "inicio">, string> = {
  stockIni: "Stock inicial",
  conOc: "Con OC",
  sinOc: "Sin OC",
  reposIc: "Reposición IC",
  ajuste: "Ajuste",
  venta: "Venta",
  base: "Base",
  vp3: "Venta prom. 3 m",
  sugerida: "Sugerida",
  stockFin: "Stock final",
  imi: "IMI",
  quiebre: "Quiebre",
};

function hojaFlujo(e: EntradaLibroNecesidades, rutas: readonly string[]): { ws: WorkSheet; bloques: BloqueFlujo[] } {
  const h = nuevaHoja();
  const n = e.meses.length;
  const nx = e.extra.length;
  poner(h, 0, 0, texto("GMLam", MARCADORES.negrita));
  poner(h, 0, 1, texto("Fila", MARCADORES.negrita));
  poner(h, FILA_INDICE_FLUJO, 0, texto("i"));
  poner(h, FILA_INDICE_FLUJO, 1, texto("Índice de columna (lo usan las fórmulas)"));
  for (let j = 0; j < n + nx; j++) {
    const mes = j < n ? e.meses[j] : e.extra[j - n];
    poner(h, 0, COL_MES0_FLUJO + j, texto(j < n ? mesCorto(mes) : `${mesCorto(mes)} (venta extendida)`, MARCADORES.negrita));
    poner(h, FILA_INDICE_FLUJO, COL_MES0_FLUJO + j, numero(j, "0"));
  }

  const bloques: BloqueFlujo[] = [];
  let fila = FILA_INDICE_FLUJO + 1;
  e.gmlams.forEach((g, ig) => {
    const reposIc = expandirDispersa(g.fila.reposicion_ic, n);
    const b = bloqueDe(fila, reposIc.some((x) => x !== 0));
    bloques.push(b);
    const conOc = expandirDispersa(g.fila.con_oc, n);
    const sinOc = expandirDispersa(g.fila.posibles, n);
    const r = g.resultado;
    for (const [clave, rotulo] of Object.entries(ROTULOS_FLUJO) as [Exclude<keyof BloqueFlujo, "inicio">, string][]) {
      const rr = b[clave];
      if (rr === null) continue;
      poner(h, rr, 0, texto(rutas[ig]));
      poner(h, rr, 1, texto(rotulo, clave === "sugerida" ? MARCADORES.negrita : undefined));
    }
    for (let j = 0; j < n + nx; j++) {
      const c = COL_MES0_FLUJO + j;
      const L = letra(c);
      if (j >= n) {
        poner(h, b.venta, c, numero(g.fila.venta_extra[j - n] ?? 0));
        continue;
      }
      const P = letra(c - 1);
      const i = `${L}$${FILA_INDICE_FLUJO + 1}`;
      const ref = (rr: number) => `${L}${rr + 1}`;
      // Entradas
      poner(h, b.stockIni, c, j === 0 ? numero(g.fila.stock_ini) : formula(`${P}${b.stockFin + 1}`, r.stock_ini[j]));
      poner(h, b.conOc, c, numero(conOc[j]));
      poner(h, b.sinOc, c, numero(sinOc[j]));
      if (b.reposIc !== null) poner(h, b.reposIc, c, numero(reposIc[j]));
      poner(h, b.ajuste, c, numero(g.ajuste?.[j] ?? 0, MARCADORES.amarilloEntero));
      poner(h, b.venta, c, numero(g.fila.venta[j] ?? 0));
      // Cálculo (R3 a R12)
      const ic = b.reposIc !== null ? `+${ref(b.reposIc)}` : "";
      poner(h, b.base, c, formula(`${ref(b.stockIni)}+${ref(b.conOc)}+${ref(b.sinOc)}*SinOcOn${ic}+${ref(b.ajuste)}-${ref(b.venta)}`, r.base[j], FMT_DECIMAL));
      poner(h, b.vp3, c, formula(`AVERAGE(${letra(c + 1)}${b.venta + 1}:${letra(c + 3)}${b.venta + 1})`, r.venta3[j], FMT_DECIMAL));
      const vp3 = ref(b.vp3);
      const base = ref(b.base);
      poner(
        h,
        b.sugerida,
        c,
        formula(`IF(${vp3}>0,IF(AND(${i}>=iPrimer,${i}>=iDesde,${i}<=iHasta,${base}<(Reposicion-1E-9)*${vp3}),MAX(0,ROUND(Objetivo*${vp3}-${base}+1E-9,0)),0),0)`, r.sugerida[j], MARCADORES.negrita),
      );
      poner(h, b.stockFin, c, formula(`MAX(0,${base}+${ref(b.sugerida)})`, r.stock_fin[j]));
      poner(h, b.imi, c, formula(`IF(${vp3}>0,${ref(b.stockFin)}/${vp3},IF(${ref(b.stockFin)}>0,"sin venta","—"))`, imiExcel(r.imi[j]), FMT_IMI));
      poner(h, b.quiebre, c, formula(`IF(${vp3}>0,IF(AND(${i}>=iDesde,${i}<iPrimer,${base}<(Reposicion-1E-9)*${vp3}),"Quiebre",""),"")`, r.quiebre.includes(j) ? "Quiebre" : ""));
    }
    fila = b.quiebre + 2;
  });

  const ws = cerrar(h);
  ws["!rows"] = [];
  ws["!rows"][FILA_INDICE_FLUJO] = { hidden: true };
  ws["!cols"] = [{ wch: 40 }, { wch: 16 }, ...Array.from({ length: n + nx }, () => ({ wch: 10 }))];
  return { ws, bloques };
}

// ─── Hoja Resumen ───

/** Filas (desde 0) de la hoja Resumen. */
export const FILAS_RESUMEN = { objetivo: 1, reposicion: 2, iDesde: 3, iHasta: 4, iPrimer: 5, sinOc: 6, base: 7, fecha: 8, filtros: 9, nota: 10, totales: 12, cabecera: 13, datos: 14 } as const;

/** Columnas fijas de la tabla de Resumen; después, un mes por columna (desde … hasta) y tres columnas de cierre. */
export const COLUMNAS_RESUMEN = ["Grupo", "Género", "Mundo", "Línea", "Agrupación", "Componentes", "Decisión", "N.º de agrupación", "Stock hoy", "Stock al inicio de la ventana", "Llegadas registradas", "Venta"] as const;
const COL_CLAVE_RESUMEN = 7;
const COL_MES0_RESUMEN = COLUMNAS_RESUMEN.length;

function hojaResumen(e: EntradaLibroNecesidades, bloques: readonly BloqueFlujo[]): { ws: WorkSheet; colMeses: number[]; ultimaFila: number } {
  const h = nuevaHoja();
  const p = e.parametros;
  const F = FILAS_RESUMEN;
  const mesDe = (j: number) => (e.meses[j] ? mesCorto(e.meses[j]) : "—");
  poner(h, 0, 0, texto("Necesidades de compra por IMI", MARCADORES.negrita));
  const parametro = (r: number, nombre: string, valor: CellObject, explicacion: string) => {
    poner(h, r, 0, texto(nombre, MARCADORES.negrita));
    poner(h, r, 1, valor);
    poner(h, r, 2, texto(explicacion));
  };
  parametro(F.objetivo, "Objetivo", numero(p.objetivo, MARCADORES.amarilloDecimal), "IMI objetivo a 3 meses. Se puede cambiar: el libro se recalcula.");
  parametro(F.reposicion, "Reposicion", numero(p.reposicion, MARCADORES.amarilloDecimal), "Punto de reposición. Se puede cambiar: el libro se recalcula.");
  parametro(F.iDesde, "iDesde", numero(p.iDesde, "0"), `Columna del primer mes de la ventana (desde): ${mesDe(p.iDesde)}`);
  parametro(F.iHasta, "iHasta", numero(p.iHasta, "0"), `Columna del último mes de la ventana (hasta): ${mesDe(p.iHasta)}`);
  parametro(F.iPrimer, "iPrimer", numero(p.iPrimer, "0"), `Columna del primer mes en que se puede sugerir: ${mesDe(Math.max(p.iPrimer, p.iDesde))}`);
  parametro(F.sinOc, "SinOcOn", numero(p.incluyeSinOc ? 1 : 0, "0"), `Incluir compras sin OC: ${p.incluyeSinOc ? "sí (1)" : "no (0)"}`);
  parametro(F.base, "Base de venta", texto(ETIQUETA_BASE[p.base]), "");
  parametro(F.fecha, "Fecha", texto(e.fecha), "");
  parametro(F.filtros, "Filtros", texto(e.filtros), "Las líneas que pasan los filtros y la búsqueda, también las que no piden.");
  parametro(F.nota, "Nota", texto(NOTA_REDONDEO), "");

  const anio = Number((e.meses[p.iDesde] ?? e.meses[0] ?? "0000").slice(0, 4));
  const ventana = Array.from({ length: Math.max(0, p.iHasta - p.iDesde + 1) }, (_, k) => p.iDesde + k).filter((j) => j < e.meses.length);
  const colMeses = ventana.map((_, k) => COL_MES0_RESUMEN + k);
  const colTotal = COL_MES0_RESUMEN + ventana.length;
  const colLlegadas = colTotal + 1;
  const colQuiebre = colTotal + 2;

  const cabeceras: string[] = [...COLUMNAS_RESUMEN.map((c) => (c === "Decisión" ? `Decisión ${anio}` : c)), ...ventana.map((j) => mesCorto(e.meses[j])), "Total sugerido", "N.º de llegadas", "Meses en quiebre"];
  cabeceras.forEach((t, c) => poner(h, F.cabecera, c, texto(t, MARCADORES.negrita)));

  const fl = (c: number) => letra(COL_MES0_FLUJO + c);
  e.gmlams.forEach((g, k) => {
    const r = F.datos + k;
    const b = bloques[k];
    const f = g.fila;
    const res = g.resultado;
    const nombres = [e.catalogo.generos[f.g]?.nombre, e.catalogo.mundos[f.m]?.nombre, e.catalogo.lineas[f.l]?.nombre, e.catalogo.agrupaciones[f.a]?.nombre].map((x) => x ?? "—");
    poner(h, r, 0, texto(ETIQUETA_GRUPO[f.grupo] ?? "Otros"));
    nombres.forEach((x, i) => poner(h, r, 1 + i, texto(x)));
    poner(h, r, 5, texto(equivalenciasDeFila(f, e.catalogo).map((x) => x.nombre).join(", ")));
    poner(h, r, 6, texto(ETIQUETA_ESTADO_DECISION[decisionDelAnio(f, anio).estado]));
    poner(h, r, COL_CLAVE_RESUMEN, numero(f.a + 1, "0"));
    poner(h, r, 8, numero(f.stock_ini));
    const desde = fl(p.iDesde);
    const hasta = fl(p.iHasta);
    const sumaVentana = (xs: readonly number[]) => ventana.reduce((s, j) => s + (xs[j] ?? 0), 0);
    const conOc = expandirDispersa(f.con_oc, e.meses.length);
    const sinOc = expandirDispersa(f.posibles, e.meses.length);
    poner(h, r, 9, formula(`Flujo!${desde}${b.stockIni + 1}`, res.stock_ini[p.iDesde] ?? 0));
    poner(
      h,
      r,
      10,
      formula(`SUM(Flujo!${desde}${b.conOc + 1}:${hasta}${b.conOc + 1})+SinOcOn*SUM(Flujo!${desde}${b.sinOc + 1}:${hasta}${b.sinOc + 1})`, sumaVentana(conOc) + (p.incluyeSinOc ? sumaVentana(sinOc) : 0)),
    );
    poner(h, r, 11, formula(`SUM(Flujo!${desde}${b.venta + 1}:${hasta}${b.venta + 1})`, sumaVentana(f.venta)));
    ventana.forEach((j, kk) => poner(h, r, colMeses[kk], formula(`Flujo!${fl(j)}${b.sugerida + 1}`, res.sugerida[j] ?? 0, MARCADORES.negrita)));
    const rangoMeses = colMeses.length > 0 ? `${dir(r, colMeses[0])}:${dir(r, colMeses[colMeses.length - 1])}` : null;
    const total = sumaVentana(res.sugerida);
    poner(h, r, colTotal, formula(rangoMeses ? `SUM(${rangoMeses})` : "0", total, MARCADORES.negrita));
    poner(h, r, colLlegadas, formula(rangoMeses ? `COUNTIF(${rangoMeses},">0")` : "0", ventana.filter((j) => (res.sugerida[j] ?? 0) > 0).length));
    poner(h, r, colQuiebre, formula(`COUNTIF(Flujo!${desde}${b.quiebre + 1}:${hasta}${b.quiebre + 1},"Quiebre")`, ventana.filter((j) => res.quiebre.includes(j)).length));
  });

  const ultimaFila = F.datos + Math.max(e.gmlams.length, 1) - 1;
  poner(h, F.totales, 0, texto("Total de las filas visibles", MARCADORES.negrita));
  const columnasCifra = [8, 9, 10, 11, ...colMeses, colTotal, colLlegadas, colQuiebre];
  for (const c of columnasCifra) {
    const valor = e.gmlams.reduce((s, _, k) => {
      const celda = h.ws[dir(F.datos + k, c)];
      return s + (typeof celda?.v === "number" ? celda.v : 0);
    }, 0);
    poner(h, F.totales, c, formula(`SUBTOTAL(9,${dir(F.datos, c)}:${dir(ultimaFila, c)})`, valor, MARCADORES.negrita));
  }

  const ws = cerrar(h);
  ws["!autofilter"] = { ref: `${dir(F.cabecera, 0)}:${dir(ultimaFila, colQuiebre)}` };
  ws["!cols"] = [{ wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 20 }, { wch: 14 }, { wch: 8, hidden: true }, ...Array.from({ length: colQuiebre - 7 }, () => ({ wch: 11 }))];
  return { ws, colMeses, ultimaFila };
}

// ─── Hoja Llegadas ───

export const COLUMNAS_LLEGADAS = ["GMLam", "Mes", "Compra", "OC", "Proveedor", "Marca", "Embarque / paquete", "Estado", "Etapa", "Tipo", "Suma al cálculo", "Unidades"] as const;

function hojaLlegadas(e: EntradaLibroNecesidades, rutas: readonly string[]): WorkSheet {
  const h = nuevaHoja();
  COLUMNAS_LLEGADAS.forEach((t, c) => poner(h, 0, c, texto(t, MARCADORES.negrita)));
  if (!e.llegadas) {
    poner(h, 1, 0, texto(TEXTO_LLEGADAS_SIN_DETALLE));
    return cerrar(h);
  }
  const n = e.meses.length;
  const porClave = new Map<string, LlegadaApi[]>();
  for (const l of e.llegadas.llegadas) {
    const k = `${l.gml_id}|${l.agrupacion_marca_id}`;
    const lista = porClave.get(k) ?? [];
    lista.push(l);
    porClave.set(k, lista);
  }
  const rotuloOtras = e.llegadas.filas_ocultas > 0 ? "Otras líneas" : "Sin detalle";
  let r = 1;
  e.gmlams.forEach((g, ig) => {
    const propias = porClave.get(`${g.fila.gml_id}|${g.fila.agrupacion_marca_id}`) ?? [];
    const conOc = expandirDispersa(g.fila.con_oc, n);
    const sinOc = expandirDispersa(g.fila.posibles, n);
    const vistas = Array.from({ length: n }, () => ({ con: 0, sin: 0 }));
    const filas: { j: number; l: LlegadaApi }[] = [];
    for (const l of propias) {
      const j = columnaDeLlegada(l, e.meses);
      if (j === null) continue;
      filas.push({ j, l });
      if (esSinOc(l)) vistas[j].sin += l.unidades;
      else vistas[j].con += l.unidades;
    }
    filas.sort((a, b) => a.j - b.j || a.l.numero.localeCompare(b.l.numero));
    for (let j = 0; j < n; j++) {
      for (const { l } of filas.filter((x) => x.j === j)) {
        const sin = esSinOc(l);
        const valores: CellObject[] = [
          texto(rutas[ig]),
          texto(mesCorto(e.meses[j])),
          texto(l.numero),
          texto(l.numero_oc ?? ""),
          texto(l.proveedor),
          texto(l.marca ?? l.agrupacion_marca),
          texto(textoEmbarquePaquete(l)),
          texto(ETIQUETA_ESTADO_LLEGADA[l.estado]),
          texto(l.etapa ? ETIQUETA_ETAPA[l.etapa] : ""),
          texto(sin ? "Sin OC" : "Con OC"),
          texto(!sin || e.parametros.incluyeSinOc ? "Sí" : "No"),
          numero(l.unidades),
        ];
        valores.forEach((v, c) => poner(h, r, c, v));
        r++;
      }
      for (const [tipo, entrada, visto] of [
        ["Con OC", conOc[j], vistas[j].con],
        ["Sin OC", sinOc[j], vistas[j].sin],
      ] as const) {
        const resto = entrada - visto;
        if (resto < 0.5) continue;
        const sin = tipo === "Sin OC";
        const valores: CellObject[] = [texto(rutas[ig]), texto(mesCorto(e.meses[j])), texto(rotuloOtras), texto(""), texto(""), texto(""), texto(""), texto(""), texto(""), texto(tipo), texto(!sin || e.parametros.incluyeSinOc ? "Sí" : "No"), numero(resto)];
        valores.forEach((v, c) => poner(h, r, c, v));
        r++;
      }
    }
  });
  const ws = cerrar(h);
  if (r > 1) ws["!autofilter"] = { ref: `A1:${dir(r - 1, COLUMNAS_LLEGADAS.length - 1)}` };
  ws["!cols"] = [{ wch: 40 }, { wch: 8 }, { wch: 14 }, { wch: 12 }, { wch: 22 }, { wch: 16 }, { wch: 22 }, { wch: 20 }, { wch: 18 }, { wch: 8 }, { wch: 10 }, { wch: 10 }];
  return ws;
}

// ─── Hoja Por agrupación ───

function hojaPorAgrupacion(e: EntradaLibroNecesidades, colMeses: readonly number[], ultimaFilaResumen: number): WorkSheet {
  const h = nuevaHoja();
  const p = e.parametros;
  const ventana = colMeses.map((_, k) => p.iDesde + k);
  const FT = 0;
  const FC = 1;
  const F0 = 2;
  // Agrupaciones de las GMLam exportadas, en el orden del catálogo.
  const indices = [...new Set(e.gmlams.map((g) => g.fila.a))].sort((x, y) => (e.catalogo.agrupaciones[x]?.nombre ?? "").localeCompare(e.catalogo.agrupaciones[y]?.nombre ?? "", "es") || x - y);
  const cab = ["Agrupación", "N.º de agrupación", ...ventana.map((j) => mesCorto(e.meses[j])), "Total sugerido"];
  cab.forEach((t, c) => poner(h, FC, c, texto(t, MARCADORES.negrita)));
  const colTotal = 2 + ventana.length;
  const desde = FILAS_RESUMEN.datos + 1;
  const hasta = ultimaFilaResumen + 1;
  const clave = letra(COL_CLAVE_RESUMEN);
  indices.forEach((a, k) => {
    const r = F0 + k;
    poner(h, r, 0, texto(e.catalogo.agrupaciones[a]?.nombre ?? "—"));
    poner(h, r, 1, numero(a + 1, "0"));
    let total = 0;
    ventana.forEach((j, kk) => {
      const L = letra(colMeses[kk]);
      const v = e.gmlams.reduce((s, g) => s + (g.fila.a === a ? (g.resultado.sugerida[j] ?? 0) : 0), 0);
      total += v;
      poner(h, r, 2 + kk, formula(`SUMIFS(Resumen!$${L}$${desde}:$${L}$${hasta},Resumen!$${clave}$${desde}:$${clave}$${hasta},$B${r + 1})`, v, MARCADORES.negrita));
    });
    poner(h, r, colTotal, formula(ventana.length > 0 ? `SUM(${dir(r, 2)}:${dir(r, colTotal - 1)})` : "0", total, MARCADORES.negrita));
  });
  const ultima = F0 + Math.max(indices.length, 1) - 1;
  poner(h, FT, 0, texto("Total de las filas visibles", MARCADORES.negrita));
  for (let c = 2; c <= colTotal; c++) {
    const valor = indices.reduce((s, _, k) => {
      const celda = h.ws[dir(F0 + k, c)];
      return s + (typeof celda?.v === "number" ? celda.v : 0);
    }, 0);
    poner(h, FT, c, formula(`SUBTOTAL(9,${dir(F0, c)}:${dir(ultima, c)})`, valor, MARCADORES.negrita));
  }
  const ws = cerrar(h);
  ws["!autofilter"] = { ref: `${dir(FC, 0)}:${dir(ultima, colTotal)}` };
  ws["!cols"] = [{ wch: 24 }, { wch: 8, hidden: true }, ...Array.from({ length: ventana.length + 1 }, () => ({ wch: 11 }))];
  return ws;
}

// ─── Libro ───

/** El libro completo (PURO). `rutas` de cada GMLam: «género · mundo · línea · agrupación», con los componentes si es GMLE. */
export function construirLibroNecesidades(e: EntradaLibroNecesidades): WorkBook {
  const rutas = e.gmlams.map((g) => {
    const f = g.fila;
    const base = [e.catalogo.generos[f.g]?.nombre, e.catalogo.mundos[f.m]?.nombre, e.catalogo.lineas[f.l]?.nombre, e.catalogo.agrupaciones[f.a]?.nombre].map((x) => x ?? "—").join(" · ");
    const eqs = equivalenciasDeFila(f, e.catalogo);
    return eqs.length > 0 ? `${base} (${eqs.map((x) => x.nombre).join(", ")})` : base;
  });
  const flujo = hojaFlujo(e, rutas);
  const resumen = hojaResumen(e, flujo.bloques);
  const llegadas = hojaLlegadas(e, rutas);
  const porAgrupacion = hojaPorAgrupacion(e, resumen.colMeses, resumen.ultimaFila);
  const F = FILAS_RESUMEN;
  const nombre = (Name: (typeof NOMBRES_DEFINIDOS)[number], fila: number) => ({ Name, Ref: `Resumen!$B$${fila + 1}` });
  return {
    SheetNames: [...HOJAS_NECESIDADES],
    Sheets: { Resumen: resumen.ws, Flujo: flujo.ws, Llegadas: llegadas, "Por agrupación": porAgrupacion },
    Workbook: {
      Names: [nombre("Objetivo", F.objetivo), nombre("Reposicion", F.reposicion), nombre("iDesde", F.iDesde), nombre("iHasta", F.iHasta), nombre("iPrimer", F.iPrimer), nombre("SinOcOn", F.sinOc)],
    },
  };
}

/** Lo que se usa de SheetJS al descargar (la importación dinámica de `xlsx`). */
export type XlsxMinimo = { write: (wb: WorkBook, o: { bookType: "xlsx"; type: "array" }) => unknown; CFB: CfbMinimo };

/**
 * Escribe el libro y le aplica el parche de estilos. Si el parche falla, devuelve el libro sin parchar con `sinColores: true` (la pantalla
 * muestra `AVISO_SIN_COLORES`). PURO salvo SheetJS, que entra por argumento.
 */
export function bytesLibroNecesidades(XLSX: XlsxMinimo, e: EntradaLibroNecesidades): { bytes: Uint8Array; sinColores: boolean } {
  const crudo = XLSX.write(construirLibroNecesidades(e), { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  try {
    return { bytes: parchearLibro(crudo, XLSX.CFB), sinColores: false };
  } catch {
    return { bytes: new Uint8Array(crudo), sinColores: true };
  }
}

/** Descarga el Excel en el navegador (importación dinámica de `xlsx`, como `descarga-libro.ts`). */
export async function descargarExcelNecesidades(e: EntradaLibroNecesidades): Promise<{ sinColores: boolean }> {
  const XLSX = await import("xlsx");
  const { bytes, sinColores } = bytesLibroNecesidades(XLSX as unknown as XlsxMinimo, e);
  const copia = new Uint8Array(bytes.byteLength);
  copia.set(bytes);
  const blob = new Blob([copia.buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivoNecesidades(e.parametros.objetivo, e.parametros.reposicion, e.fecha);
  enlace.click();
  URL.revokeObjectURL(url);
  return { sinColores };
}
