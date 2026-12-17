import type { CellObject, WorkBook, WorkSheet } from "xlsx";
import { ETIQUETA_ESTADO_LLEGADA, type LlegadaApi, type LlegadasApi } from "@/lib/flujo/tipos-api";
import { celdaSegura } from "@/lib/mesa/excel";
import type { Imi, ResultadoNecesidad } from "./calculo";
import { MARCADORES, parchearLibro, type CfbMinimo } from "./excel-estilos";
import type { BaseVenta, CatalogoNecesidadesApi, FilaEntradaApi, GrupoNecesidades, Mes } from "./tipos-api";
import { columnaDeLlegada, equivalenciasDeFila, esSinOc, mesCorto, textoEmbarquePaquete } from "./vista-panel";
import { enRango, mesDeColumna, mod12 } from "./temporada";
import { decisionDe, ETIQUETA_DECISION, expandir, MESES_VENTA_EXTENDIDA, ventaExtendida } from "./vista";
import { ETIQUETA_ETAPA } from "@/lib/compras/etapas";

/**
 * Excel de Necesidades de compra (ficha 08l, §4.7; decisión 523). PURO salvo `descargarExcelNecesidades`: arma el libro (un objeto
 * `WorkBook` de SheetJS, sin importar `xlsx`) con lo que ya tiene la pantalla. Cuatro hojas:
 *
 *   - **Resumen**: `Objetivo` y `Reposicion` editables (amarillas) y los valores fijos `iDesde`, `iHasta`, `iPrimer` y `SinOcOn`, todos como
 *     nombres definidos; la base, la fecha y los filtros; una fila por GMLam con la sugerida de cada mes de la ventana como fórmula a la hoja
 *     Flujo; totales ARRIBA con `SUBTOTAL(9, …)` y autofiltro.
 *   - **Flujo**: un bloque por GMLam con Stock inicial, Con OC, Sin OC, Reposición IC (si hay), Ajuste (amarilla), Venta (más 12 columnas de
 *     venta extendida), Base, Venta prom. 3 m, las filas de temporada (08l2), Sugerida, Stock final, IMI, Estado y Quiebre. Las filas 2 y 3
 *     (ocultas) llevan el índice `i` y el mes calendario de cada columna.
 *   - **Llegadas**: una fila por compra y mes, como valores. Lo que el detalle no explica (para el comprador, las compras de otras líneas) va
 *     como «Otras líneas» con el total del mes.
 *   - **Por agrupación**: sugerida por mes y total por agrupación con `SUMIFS` a Resumen (por un número de agrupación, nunca por el texto),
 *     con totales arriba.
 *
 * Fórmulas (B1 del revisor): el `AND` de Excel no corta, así que NINGUNA condición divide; el `IF` externo (`VP3 > 0`) protege la rama. Con
 * `VP3 = 0` no hay `#DIV/0!`. Cada fórmula lleva además su valor en caché (`v`), calculado por `calcularNecesidad`: el libro se ve bien
 * aunque el programa no recalcule al abrir. Ningún texto de datos va dentro de una `f`, y todo texto de datos pasa por `celdaSegura`.
 *
 * Líneas de temporada (ficha 08l2, §4.7 y R43): `AgotarOn`, `FinVerano`, `FinInvierno` y `ObjetivoFuera` editables, `InicioVerano` e
 * `InicioInvierno` fijos; en cada bloque, el código `T` (0 todo el año, 1 verano, 2 invierno, amarillo) y las filas En temporada, Meses al fin,
 * Neto acumulado y Mín. neto al fin (ocultas, el mínimo de DERECHA A IZQUIERDA para no usar rangos dinámicos), Falta hasta el fin, Venta baja
 * prom. 3 m (oculta) y Estado. Con `$D = 0` (todo el año o `AgotarOn = 0`) la Sugerida, el IMI y el Quiebre dan lo mismo que en la 08l (R39).
 */

// ─── Entrada ───

/**
 * Una GMLam exportada: su fila, su resultado (calculado con los mismos parámetros y los ajustes de la sesión) y su ajuste por mes. 08l2:
 * `temporada` es la de la línea con la corrección de sesión incluida (el código `T`); ausente = todo el año.
 */
export type GmlamExcel = { fila: FilaEntradaApi; resultado: ResultadoNecesidad; ajuste?: readonly number[]; temporada?: "verano" | "invierno" };

/**
 * 08l2: los parámetros de las líneas de temporada. `agotar` es el interruptor tal como se calculó la pantalla (apagado también con horizonte
 * corto, R31); los inicios son los de las temporadas del Flujo.
 */
export type TemporadaExcel = { agotar: boolean; fin_verano: number; fin_invierno: number; objetivo_fuera: number; inicio_verano: number; inicio_invierno: number };

/** Sin `temporada`: «Agotar» apagado con los valores por defecto (todas las líneas como de todo el año). */
export const TEMPORADA_EXCEL_APAGADA: TemporadaExcel = { agotar: false, fin_verano: 4, fin_invierno: 9, objetivo_fuera: 5, inicio_verano: 10, inicio_invierno: 4 };

export type ParametrosExcel = { objetivo: number; reposicion: number; iDesde: number; iHasta: number; iPrimer: number; incluyeSinOc: boolean; base: BaseVenta; temporada?: TemporadaExcel };

export type EntradaLibroNecesidades = {
  /** Las GMLam que pasan los filtros y la búsqueda (sin «Solo las que piden» ni «Mínimo por llegada»), en el orden de la pantalla. */
  gmlams: readonly GmlamExcel[];
  catalogo: CatalogoNecesidadesApi;
  /** `NecesidadesApi.meses` (`k'+1 … H`). */
  meses: readonly Mes[];
  /** `NecesidadesApi.extra` (3 meses; el libro extiende la venta a 12 con `sumarMes`). */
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
export const NOMBRES_DEFINIDOS = ["Objetivo", "Reposicion", "iDesde", "iHasta", "iPrimer", "SinOcOn", "AgotarOn", "FinVerano", "FinInvierno", "ObjetivoFuera", "InicioVerano", "InicioInvierno"] as const;
export const AVISO_SIN_COLORES = "El Excel salió sin colores: no se pudo aplicar el formato, pero las cifras y las fórmulas están completas.";
export const NOTA_REDONDEO =
  "Las fórmulas dan lo mismo que la pantalla. Puede haber una diferencia de ±1 u en algún empate exacto, porque Excel y el navegador redondean el .5 de forma distinta.";
export const TEXTO_LLEGADAS_SIN_DETALLE = "No se pudo leer el detalle de las compras: las cifras de las otras hojas no cambian.";
export const NOTA_TEMPORADA =
  "La temporada de cada línea es la marca de su agrupación de estacionalidad. En temporada se agota en FinVerano o FinInvierno; fuera de temporada se repone hasta ObjetivoFuera meses de su venta baja. Para tratar una línea de otra forma, cambia su código en la hoja Flujo (0 todo el año, 1 verano, 2 invierno).";
/** Los textos de la columna Temporada de Resumen y del Estado: constantes del sistema, no datos. */
const TEXTO_TEMPORADA_EXCEL = { verano: "Verano", invierno: "Invierno", todo: "Todo el año", fuera: "fuera de temporada", cubre: "cubre hasta el fin" } as const;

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
  temporada: number;
  enTemp: number;
  alFin: number;
  neto: number;
  minNeto: number;
  falta: number;
  vb3: number;
  sugerida: number;
  stockFin: number;
  imi: number;
  estado: number;
  quiebre: number;
};

const COL_MES0_FLUJO = 2;
/** Fila (desde 0) del índice `i` oculto. */
export const FILA_INDICE_FLUJO = 1;
/** 08l2: fila (desde 0) del mes calendario oculto (1–12), debajo de la del índice. */
export const FILA_MES_FLUJO = 2;

function bloqueDe(inicio: number, conIc: boolean): BloqueFlujo {
  let k = inicio;
  const sig = () => k++;
  return {
    inicio,
    stockIni: sig(),
    conOc: sig(),
    sinOc: sig(),
    reposIc: conIc ? sig() : null,
    ajuste: sig(),
    venta: sig(),
    base: sig(),
    vp3: sig(),
    temporada: sig(),
    enTemp: sig(),
    alFin: sig(),
    neto: sig(),
    minNeto: sig(),
    falta: sig(),
    vb3: sig(),
    sugerida: sig(),
    stockFin: sig(),
    imi: sig(),
    estado: sig(),
    quiebre: sig(),
  };
}

export const ROTULOS_FLUJO: Record<Exclude<keyof BloqueFlujo, "inicio">, string> = {
  stockIni: "Stock inicial",
  conOc: "Con OC",
  sinOc: "Sin OC",
  reposIc: "Reposición IC",
  ajuste: "Ajuste",
  venta: "Venta",
  base: "Base",
  vp3: "Venta prom. 3 m",
  temporada: "Temporada: código (0 todo el año, 1 verano, 2 invierno) · se agota · fin · inicio",
  enTemp: "En temporada",
  alFin: "Meses al fin",
  neto: "Neto acumulado",
  minNeto: "Mín. neto al fin",
  falta: "Falta hasta el fin",
  vb3: "Venta baja prom. 3 m",
  sugerida: "Sugerida",
  stockFin: "Stock final",
  imi: "IMI",
  estado: "Estado",
  quiebre: "Quiebre",
};

/** Las filas de cálculo intermedio que van ocultas (§4.7). */
const FILAS_OCULTAS = ["enTemp", "alFin", "neto", "minNeto", "vb3"] as const;

const CODIGO_TEMPORADA = { verano: 1, invierno: 2 } as const;

/** `2027-01` + k meses (local, para los rótulos de la venta extendida). */
function sumarMesExcel(m: Mes, k: number): Mes {
  const total = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + k;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

function hojaFlujo(e: EntradaLibroNecesidades, rutas: readonly string[]): { ws: WorkSheet; bloques: BloqueFlujo[] } {
  const h = nuevaHoja();
  const n = e.meses.length;
  const nx = e.extra.length > 0 ? MESES_VENTA_EXTENDIDA : 0;
  const t = e.parametros.temporada ?? TEMPORADA_EXCEL_APAGADA;
  const mes0 = Number((e.meses[0] ?? "0000-01").slice(5, 7)) || 1;
  poner(h, 0, 0, texto("GMLam", MARCADORES.negrita));
  poner(h, 0, 1, texto("Fila", MARCADORES.negrita));
  poner(h, FILA_INDICE_FLUJO, 0, texto("i"));
  poner(h, FILA_INDICE_FLUJO, 1, texto("Índice de columna (lo usan las fórmulas)"));
  // La columna B de la fila del mes queda vacía: los bloques se reconocen por su rótulo en B.
  poner(h, FILA_MES_FLUJO, 0, texto("Mes del año (lo usan las fórmulas)"));
  for (let j = 0; j < n + nx; j++) {
    const mes = j < n ? e.meses[j] : j - n < e.extra.length ? e.extra[j - n] : sumarMesExcel(e.extra[0], j - n);
    poner(h, 0, COL_MES0_FLUJO + j, texto(j < n ? mesCorto(mes) : `${mesCorto(mes)} (venta extendida)`, MARCADORES.negrita));
    poner(h, FILA_INDICE_FLUJO, COL_MES0_FLUJO + j, numero(j, "0"));
    poner(h, FILA_MES_FLUJO, COL_MES0_FLUJO + j, numero(mesDeColumna(mes0, j), "0"));
  }

  const bloques: BloqueFlujo[] = [];
  const ocultas: number[] = [];
  let fila = FILA_MES_FLUJO + 1;
  e.gmlams.forEach((g, ig) => {
    const reposIc = expandir(g.fila.reposicion_ic, n);
    const b = bloqueDe(fila, reposIc.some((x) => x !== 0));
    bloques.push(b);
    for (const k of FILAS_OCULTAS) ocultas.push(b[k]);
    const conOc = expandir(g.fila.con_oc, n);
    const sinOc = expandir(g.fila.posibles, n);
    const ventaExt = ventaExtendida(g.fila);
    const venta = (j: number) => (j < n ? (g.fila.venta[j] ?? 0) : (ventaExt[j - n] ?? 0));
    const r = g.resultado;
    for (const [clave, rotulo] of Object.entries(ROTULOS_FLUJO) as [Exclude<keyof BloqueFlujo, "inicio">, string][]) {
      const rr = b[clave];
      if (rr === null) continue;
      poner(h, rr, 0, texto(rutas[ig]));
      poner(h, rr, 1, texto(rotulo, clave === "sugerida" ? MARCADORES.negrita : undefined));
    }

    // Temporada (celdas sueltas C, D, E y F de su fila) y sus valores en caché (los de la pantalla).
    const codigo = g.temporada ? CODIGO_TEMPORADA[g.temporada] : 0;
    const est = t.agotar && codigo > 0 ? 1 : 0;
    const finT = codigo === 2 ? t.fin_invierno : t.fin_verano;
    const iniT = codigo === 2 ? t.inicio_invierno : t.inicio_verano;
    const rT = b.temporada + 1;
    const T = `$C$${rT}`;
    const D = `$D$${rT}`;
    const E = `$E$${rT}`;
    const Fi = `$F$${rT}`;
    poner(h, b.temporada, COL_MES0_FLUJO, numero(codigo, MARCADORES.amarilloEntero));
    poner(h, b.temporada, COL_MES0_FLUJO + 1, formula(`IF(AND(AgotarOn=1,OR(${T}=1,${T}=2)),1,0)`, est, "0"));
    poner(h, b.temporada, COL_MES0_FLUJO + 2, formula(`IF(${T}=2,FinInvierno,FinVerano)`, finT, "0"));
    poner(h, b.temporada, COL_MES0_FLUJO + 3, formula(`IF(${T}=2,InicioInvierno,InicioVerano)`, iniT, "0"));

    // Cachés de las filas nuevas, con la misma aritmética que las fórmulas.
    const largo = n + nx;
    const enTemp = Array.from({ length: largo }, (_, j) => (est === 0 ? 1 : enRango(mesDeColumna(mes0, j), { inicio: iniT, fin: finT }) ? 1 : 0));
    const alFin = Array.from({ length: largo }, (_, j) => mod12(finT - mesDeColumna(mes0, j)));
    const neto: number[] = [];
    for (let j = 0; j < largo; j++) {
      const entrada = j < n ? conOc[j] + sinOc[j] * (e.parametros.incluyeSinOc ? 1 : 0) + reposIc[j] + (g.ajuste?.[j] ?? 0) : 0;
      neto.push((j > 0 ? neto[j - 1] : 0) + entrada - venta(j));
    }
    const minNeto = new Array<number>(largo);
    for (let j = largo - 1; j >= 0; j--) minNeto[j] = j === largo - 1 || alFin[j] === 0 ? neto[j] : Math.min(neto[j], minNeto[j + 1]);

    for (let j = 0; j < n + nx; j++) {
      const c = COL_MES0_FLUJO + j;
      const L = letra(c);
      const P = letra(c - 1);
      const S = (k: number) => letra(c + k);
      const ref = (rr: number) => `${L}${rr + 1}`;
      const mesRef = `${L}$${FILA_MES_FLUJO + 1}`;
      // Filas que llegan a la venta extendida: venta, meses al fin, neto y mínimo (12 columnas), y en temporada (3 columnas).
      if (j < n + 3) poner(h, b.enTemp, c, formula(`IF(${D}=0,1,IF(MOD(${mesRef}-${Fi},12)<=MOD(${E}-${Fi},12),1,0))`, enTemp[j], "0"));
      poner(h, b.alFin, c, formula(`MOD(${E}-${mesRef},12)`, alFin[j], "0"));
      poner(h, b.minNeto, c, formula(j === largo - 1 ? ref(b.neto) : `IF(${ref(b.alFin)}=0,${ref(b.neto)},MIN(${ref(b.neto)},${S(1)}${b.minNeto + 1}))`, minNeto[j], FMT_DECIMAL));
      if (j >= n) {
        poner(h, b.venta, c, numero(venta(j)));
        poner(h, b.neto, c, formula(`${P}${b.neto + 1}-${ref(b.venta)}`, neto[j], FMT_DECIMAL));
        continue;
      }
      const i = `${L}$${FILA_INDICE_FLUJO + 1}`;
      // Entradas
      poner(h, b.stockIni, c, j === 0 ? numero(g.fila.stock_ini) : formula(`${P}${b.stockFin + 1}`, r.stock_ini[j]));
      poner(h, b.conOc, c, numero(conOc[j]));
      poner(h, b.sinOc, c, numero(sinOc[j]));
      if (b.reposIc !== null) poner(h, b.reposIc, c, numero(reposIc[j]));
      poner(h, b.ajuste, c, numero(g.ajuste?.[j] ?? 0, MARCADORES.amarilloEntero));
      poner(h, b.venta, c, numero(venta(j)));
      // Cálculo (R3 a R12 y, con temporada, R32 a R38)
      const ic = b.reposIc !== null ? `+${ref(b.reposIc)}` : "";
      const entradas = `${ref(b.conOc)}+${ref(b.sinOc)}*SinOcOn${ic}+${ref(b.ajuste)}-${ref(b.venta)}`;
      poner(h, b.base, c, formula(`${ref(b.stockIni)}+${entradas}`, r.base[j], FMT_DECIMAL));
      poner(h, b.vp3, c, formula(`AVERAGE(${S(1)}${b.venta + 1}:${S(3)}${b.venta + 1})`, r.venta3[j], FMT_DECIMAL));
      poner(h, b.neto, c, formula(j === 0 ? entradas : `${P}${b.neto + 1}+${entradas}`, neto[j], FMT_DECIMAL));
      const vp3 = ref(b.vp3);
      const base = ref(b.base);
      const enT = ref(b.enTemp);
      const falta = ref(b.falta);
      const vb3 = ref(b.vb3);
      const sf = ref(b.stockFin);
      const faltaV = est === 1 && enTemp[j] === 1 ? Math.max(0, neto[j] - minNeto[j] - r.base[j]) : 0;
      poner(h, b.falta, c, formula(`IF(AND(${D}=1,${enT}=1),MAX(0,${ref(b.neto)}-${ref(b.minNeto)}-${base}),0)`, faltaV, FMT_DECIMAL));
      const vb3V = [1, 2, 3].reduce((s, k) => s + venta(j + k) * (1 - enTemp[j + k]), 0) / 3;
      poner(
        h,
        b.vb3,
        c,
        formula(`(${S(1)}${b.venta + 1}*(1-${S(1)}${b.enTemp + 1})+${S(2)}${b.venta + 1}*(1-${S(2)}${b.enTemp + 1})+${S(3)}${b.venta + 1}*(1-${S(3)}${b.enTemp + 1}))/3`, vb3V, FMT_DECIMAL),
      );
      const disparoTemp = `OR(AND(${vp3}>0,${base}<(Reposicion-1E-9)*${vp3}),AND(${D}=1,${vp3}<=0,${base}<0))`;
      const disparoFuera = `OR(AND(${vb3}>0,${base}<(MIN(Reposicion,ObjetivoFuera)-1E-9)*${vb3}),AND(${vb3}<=0,${base}<0))`;
      const cantidad = `MAX(0,ROUND(Objetivo*${vp3}-${base}+1E-9,0))`;
      poner(
        h,
        b.sugerida,
        c,
        formula(
          `IF(AND(${i}>=iPrimer,${i}>=iDesde,${i}<=iHasta),IF(${enT}=1,IF(${disparoTemp},IF(${D}=1,MIN(${cantidad},ROUND(${falta}+1E-9,0)),${cantidad}),0),IF(${disparoFuera},MAX(0,ROUND(ObjetivoFuera*${vb3}-${base}+1E-9,0)),0)),0)`,
          r.sugerida[j],
          MARCADORES.negrita,
        ),
      );
      poner(h, b.stockFin, c, formula(`MAX(0,${base}+${ref(b.sugerida)})`, r.stock_fin[j]));
      const imi08l = `IF(${vp3}>0,${sf}/${vp3},IF(${sf}>0,"sin venta","—"))`;
      poner(h, b.imi, c, formula(`IF(${enT}=1,${imi08l},IF(${vb3}>0,${sf}/${vb3},IF(${sf}>0,"sin venta","—")))`, imiExcel(r.imi[j]), FMT_IMI));
      const v3 = r.venta3[j];
      const bajoCierre = v3 > 0 ? r.stock_fin[j] < (e.parametros.reposicion - 1e-9) * v3 : r.stock_fin[j] <= 0;
      // R38: con la base, no con el stock final (piso en 0); `ROUND(falta) = 0` es la condición que apaga el quiebre (nunca los dos a la vez).
      const cubreV = r.sugerida[j] === 0 && r.base[j] >= 0 && Math.floor(faltaV + 0.5 + 1e-9) === 0 && bajoCierre;
      const estadoV = est === 0 ? "" : enTemp[j] === 0 ? TEXTO_TEMPORADA_EXCEL.fuera : cubreV ? TEXTO_TEMPORADA_EXCEL.cubre : "";
      poner(
        h,
        b.estado,
        c,
        formula(
          `IF(${D}=0,"",IF(${enT}=0,"${TEXTO_TEMPORADA_EXCEL.fuera}",IF(AND(${ref(b.sugerida)}=0,${base}>=0,ROUND(${falta}+1E-9,0)=0,OR(AND(${vp3}>0,${sf}<(Reposicion-1E-9)*${vp3}),AND(${vp3}<=0,${sf}<=0))),"${TEXTO_TEMPORADA_EXCEL.cubre}","")))`,
          estadoV,
        ),
      );
      poner(
        h,
        b.quiebre,
        c,
        formula(
          `IF(AND(${i}>=iDesde,${i}<iPrimer,IF(${enT}=1,AND(${disparoTemp},OR(${D}=0,ROUND(${falta}+1E-9,0)>0)),${disparoFuera})),"Quiebre","")`,
          r.quiebre.includes(j) ? "Quiebre" : "",
        ),
      );
    }
    fila = b.quiebre + 2;
  });

  const ws = cerrar(h);
  ws["!rows"] = [];
  ws["!rows"][FILA_INDICE_FLUJO] = { hidden: true };
  ws["!rows"][FILA_MES_FLUJO] = { hidden: true };
  for (const r of ocultas) ws["!rows"][r] = { hidden: true };
  ws["!cols"] = [{ wch: 40 }, { wch: 16 }, ...Array.from({ length: n + nx }, () => ({ wch: 10 }))];
  return { ws, bloques };
}

// ─── Hoja Resumen ───

/**
 * Filas (desde 0) de la hoja Resumen. Los 12 nombres definidos van en la columna B de las filas 0 a 11 (B1:B12), uno por fila; la fila 12
 * queda solo para los totales, la 13 para la cabecera y la tabla sigue empezando en la fila 15 (las letras y filas que leen las fórmulas de
 * la 08l no se mueven: las fórmulas usan los nombres, no las direcciones). El título, la base, la fecha, los filtros y las notas van a la
 * derecha (columna `COL_INFO_RESUMEN`).
 */
export const FILAS_RESUMEN = {
  objetivo: 0,
  reposicion: 1,
  iDesde: 2,
  iHasta: 3,
  iPrimer: 4,
  sinOc: 5,
  agotar: 6,
  finVerano: 7,
  finInvierno: 8,
  objetivoFuera: 9,
  inicioVerano: 10,
  inicioInvierno: 11,
  titulo: 0,
  base: 1,
  fecha: 2,
  filtros: 3,
  nota: 4,
  notaTemporada: 5,
  totales: 12,
  cabecera: 13,
  datos: 14,
} as const;
/** Columna (desde 0) de la base, la fecha, los filtros y las notas de Resumen. */
export const COL_INFO_RESUMEN = 9;

/** Columnas fijas de la tabla de Resumen; después, un mes por columna (desde … hasta) y tres columnas de cierre. */
export const COLUMNAS_RESUMEN = ["Grupo", "Género", "Mundo", "Línea", "Agrupación", "Componentes", "Decisión", "N.º de agrupación", "Stock hoy", "Stock al inicio de la ventana", "Llegadas registradas", "Venta"] as const;
const COL_CLAVE_RESUMEN = 7;
const COL_MES0_RESUMEN = COLUMNAS_RESUMEN.length;

function hojaResumen(e: EntradaLibroNecesidades, bloques: readonly BloqueFlujo[]): { ws: WorkSheet; colMeses: number[]; ultimaFila: number } {
  const h = nuevaHoja();
  const p = e.parametros;
  const F = FILAS_RESUMEN;
  const mesDe = (j: number) => (e.meses[j] ? mesCorto(e.meses[j]) : "—");
  poner(h, F.titulo, COL_INFO_RESUMEN, texto("Necesidades de compra por IMI", MARCADORES.negrita));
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
  const t = p.temporada ?? TEMPORADA_EXCEL_APAGADA;
  parametro(F.agotar, "AgotarOn", numero(t.agotar ? 1 : 0, MARCADORES.amarilloEntero), "Agotar las líneas de temporada: 1 sí, 0 no (se calculan como las de todo el año).");
  parametro(F.finVerano, "FinVerano", numero(t.fin_verano, MARCADORES.amarilloEntero), "Mes (1 a 12) en que se agotan las líneas de verano.");
  parametro(F.finInvierno, "FinInvierno", numero(t.fin_invierno, MARCADORES.amarilloEntero), "Mes (1 a 12) en que se agotan las líneas de invierno.");
  parametro(F.objetivoFuera, "ObjetivoFuera", numero(t.objetivo_fuera, MARCADORES.amarilloDecimal), "IMI objetivo fuera de temporada, sobre la venta baja.");
  parametro(F.inicioVerano, "InicioVerano", numero(t.inicio_verano, "0"), "Mes de inicio del verano: se cambia en Parámetros del Flujo.");
  parametro(F.inicioInvierno, "InicioInvierno", numero(t.inicio_invierno, "0"), "Mes de inicio del invierno: se cambia en Parámetros del Flujo.");
  const info = (r: number, nombre: string, valor: string) => {
    poner(h, r, COL_INFO_RESUMEN, texto(nombre, MARCADORES.negrita));
    poner(h, r, COL_INFO_RESUMEN + 1, texto(valor));
  };
  info(F.base, "Base de venta", ETIQUETA_BASE[p.base]);
  info(F.fecha, "Fecha", e.fecha);
  info(F.filtros, "Filtros", `${e.filtros} (las líneas que pasan los filtros y la búsqueda, también las que no piden)`);
  info(F.nota, "Nota", NOTA_REDONDEO);
  info(F.notaTemporada, "Temporada", NOTA_TEMPORADA);

  const anio = Number((e.meses[p.iDesde] ?? e.meses[0] ?? "0000").slice(0, 4));
  const ventana = Array.from({ length: Math.max(0, p.iHasta - p.iDesde + 1) }, (_, k) => p.iDesde + k).filter((j) => j < e.meses.length);
  const colMeses = ventana.map((_, k) => COL_MES0_RESUMEN + k);
  const colTotal = COL_MES0_RESUMEN + ventana.length;
  const colLlegadas = colTotal + 1;
  const colQuiebre = colTotal + 2;
  // 08l2: «Temporada» va al final, para no mover las letras que leen las fórmulas de «Por agrupación».
  const colTemporada = colTotal + 3;

  const cabeceras: string[] = [
    ...COLUMNAS_RESUMEN.map((c) => (c === "Decisión" ? `Decisión ${anio}` : c)),
    ...ventana.map((j) => mesCorto(e.meses[j])),
    "Total sugerido",
    "N.º de llegadas",
    "Meses en quiebre",
    "Temporada",
  ];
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
    poner(h, r, 6, texto(ETIQUETA_DECISION[decisionDe(f, anio).estado]));
    poner(h, r, COL_CLAVE_RESUMEN, numero(f.a + 1, "0"));
    poner(h, r, 8, numero(f.stock_ini));
    const desde = fl(p.iDesde);
    const hasta = fl(p.iHasta);
    const sumaVentana = (xs: readonly number[]) => ventana.reduce((s, j) => s + (xs[j] ?? 0), 0);
    const conOc = expandir(f.con_oc, e.meses.length);
    const sinOc = expandir(f.posibles, e.meses.length);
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
    const codigoT = `Flujo!$C$${b.temporada + 1}`;
    const X = TEXTO_TEMPORADA_EXCEL;
    poner(h, r, colTemporada, formula(`IF(${codigoT}=1,"${X.verano}",IF(${codigoT}=2,"${X.invierno}","${X.todo}"))`, g.temporada ? X[g.temporada] : X.todo));
  });

  const ultimaFila = F.datos + Math.max(e.gmlams.length, 1) - 1;
  // La fila de totales es solo de los totales (ningún nombre definido la comparte): el rótulo vuelve a la columna A, como en la 08l.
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
  ws["!autofilter"] = { ref: `${dir(F.cabecera, 0)}:${dir(ultimaFila, colTemporada)}` };
  ws["!cols"] = [{ wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 20 }, { wch: 14 }, { wch: 8, hidden: true }, ...Array.from({ length: colTemporada - 7 }, () => ({ wch: 11 }))];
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
    const conOc = expandir(g.fila.con_oc, n);
    const sinOc = expandir(g.fila.posibles, n);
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
      Names: [
        nombre("Objetivo", F.objetivo),
        nombre("Reposicion", F.reposicion),
        nombre("iDesde", F.iDesde),
        nombre("iHasta", F.iHasta),
        nombre("iPrimer", F.iPrimer),
        nombre("SinOcOn", F.sinOc),
        nombre("AgotarOn", F.agotar),
        nombre("FinVerano", F.finVerano),
        nombre("FinInvierno", F.finInvierno),
        nombre("ObjetivoFuera", F.objetivoFuera),
        nombre("InicioVerano", F.inicioVerano),
        nombre("InicioInvierno", F.inicioInvierno),
      ],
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
