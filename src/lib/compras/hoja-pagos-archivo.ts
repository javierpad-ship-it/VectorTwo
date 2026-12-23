import type { CellObject, WorkSheet } from "xlsx";
import { esFormatoFecha, serieAFechaIso } from "@/lib/arbol/leer-archivo";
import { aCodigo } from "@/lib/arbol/normalizar";
import type { FilaPagoImportacion } from "./esquemas";
import { redondear2 } from "./pagos";
import { MAX_FILAS_PAGOS } from "./tipos";

/**
 * La hoja `PAGOS` del archivo de compras (ficha 08p §3.7 y §4.4, E2): sus columnas, sus filas de ejemplo y su lectura en el navegador. PURO
 * (recibe la hoja de SheetJS ya leída). La comparten la plantilla, el lector del importador, el archivo corregido y la hoja
 * `SIN_FORMA_DE_PAGO` del Excel de «Pagos comprometidos», que usa las mismas dos columnas de clave para copiarlas y pegarlas aquí.
 *
 *  - La posición de una fila en `filas` es su fila de Excel menos uno: la cabecera y las filas vacías viajan vacías (la API las ignora), así el
 *    número de fila de cada aviso es el que la persona ve en Excel.
 *  - `MONTO` sale del número CRUDO de la celda, nunca de su texto con formato («S/ 9,440.00»). `FECHA` y `PAGADO_EL`, de la serie de Excel a
 *    `aaaa-mm-dd` sin pasar por la zona horaria. Lo que la persona escribió como texto viaja tal cual y lo juzga la API.
 */

export const HOJA_PAGOS_ARCHIVO = "PAGOS";

export type CampoPagoArchivo = keyof FilaPagoImportacion;

export const COLUMNAS_PAGOS_ARCHIVO: readonly { campo: CampoPagoArchivo; columna: string; alias: readonly string[]; obligatoria: boolean }[] = [
  { campo: "proveedor", columna: "PROVEEDOR", alias: ["NOMBRE_PROVEEDOR"], obligatoria: true },
  { campo: "referencia", columna: "REFERENCIA", alias: ["REF", "PO"], obligatoria: true },
  { campo: "con_igv", columna: "CON_IGV", alias: ["IGV", "PAGOS_CON_IGV"], obligatoria: false },
  { campo: "tipo", columna: "TIPO", alias: [], obligatoria: true },
  { campo: "fecha", columna: "FECHA", alias: ["FECHA_PROBABLE"], obligatoria: true },
  { campo: "monto", columna: "MONTO", alias: [], obligatoria: true },
  { campo: "nota", columna: "NOTA", alias: ["NOTAS"], obligatoria: false },
  { campo: "pagado_el", columna: "PAGADO_EL", alias: ["PAGADO"], obligatoria: false },
];
export const ENCABEZADOS_PAGOS_ARCHIVO: readonly string[] = COLUMNAS_PAGOS_ARCHIVO.map((c) => c.columna);

const VACIA: FilaPagoImportacion = { proveedor: "", referencia: "", con_igv: "", tipo: "", fecha: "", monto: "", nota: "", pagado_el: "" };

/** Las dos filas de ejemplo de la plantilla: la misma compra del ejemplo de COMPRAS (500 × 38 = 19,000 sin IGV), 30 % de adelanto y el saldo a crédito. */
export const FILAS_EJEMPLO_PAGOS: readonly FilaPagoImportacion[] = [
  { ...VACIA, proveedor: "Proveedor Norte", referencia: "PO-2211", con_igv: "NO", tipo: "ADELANTO", fecha: "2026-11-15", monto: "5700", nota: "Fila de ejemplo: bórrala o reemplázala" },
  { ...VACIA, proveedor: "Proveedor Norte", referencia: "PO-2211", con_igv: "NO", tipo: "CREDITO", fecha: "2027-02-15", monto: "13300", nota: "Fila de ejemplo: bórrala o reemplázala" },
];

const vacia = (f: FilaPagoImportacion): boolean => Object.values(f).every((v) => v === "");
const esEjemplo = (f: FilaPagoImportacion): boolean => FILAS_EJEMPLO_PAGOS.some((e) => COLUMNAS_PAGOS_ARCHIVO.every(({ campo }) => e[campo] === f[campo]));

// ─── Textos que empiezan como una fórmula ───

/**
 * El texto de una celda de clave (o de cualquier texto que se vuelva a importar) sin riesgo de fórmula: igual que `celdaSegura` (un apóstrofo
 * delante de `=`, `+`, `-`, `@`, tabulador o salto), y además reversible: `textoDeCelda` lo deshace, también si el texto original ya
 * empezaba con apóstrofo.
 */
export const celdaReversible = (texto: string): string => (/^'*[=+\-@\t\r\n]/.test(texto) ? `'${texto}` : texto);

/** Deshace `celdaReversible` (y `celdaSegura`): «'=Proveedor» vuelve a ser «=Proveedor». */
export const textoDeCelda = (texto: string): string => (/^'+[=+\-@\t\r\n]/.test(texto) ? texto.slice(1) : texto);

// ─── Lectura ───

export type HojaPagosLeida = {
  /** El nombre de la hoja en el libro. */
  hoja: string;
  /**
   * `filas[i]` es la fila `i + 1` de Excel; las vacías (y la cabecera) van con todo en blanco. Vacío si faltan columnas. Nunca pasa de
   * `MAX_FILAS_PAGOS`: con `ultimaFila` más abajo, está cortada y el archivo se rechaza (`errorDeArchivoCompras`).
   */
  filas: FilaPagoImportacion[];
  /** La fila de Excel del último pago (0 sin ninguno), aunque no quepa en `filas`. */
  ultimaFila: number;
  /** Filas con algo escrito, sin contar las de ejemplo de la plantilla. */
  conDatos: number;
  /** Filas de ejemplo de la plantilla que nadie tocó: no se envían. */
  ejemplos: number;
  /** Columnas obligatorias que no están: la hoja no se puede leer. */
  faltan: string[];
};

/** El texto de una celda como lo muestra Excel, salvo un número largo en notación científica («4.5E+11»), que va entero. */
function textoVisible(c: CellObject): string {
  const w = typeof c.w === "string" ? c.w : String(c.v ?? "");
  return c.t === "n" && /E[+-]?\d+$/i.test(w) ? String(c.v) : w;
}

const esFecha = (c: CellObject): c is CellObject & { v: number } => c.t === "n" && typeof c.v === "number" && typeof c.z === "string" && esFormatoFecha(c.z);

/** Una fecha de Excel a `aaaa-mm-dd` (libros con el origen de 1904: 1462 días más); lo demás, tal como se ve. */
function fechaDeCelda(c: CellObject, date1904: boolean): string {
  if (esFecha(c)) return serieAFechaIso(c.v + (date1904 ? 1462 : 0)) ?? textoVisible(c);
  return c.t === "n" ? String(c.v) : textoVisible(c);
}

/**
 * El monto: el número crudo con dos decimales (una fórmula puede dejar 3703.701). Con formato de porcentaje o de fecha NO es un monto («30%» se
 * guarda como 0.3; «5/11», como una fecha): va como se ve y la API lo rechaza con su motivo, en vez de importar S/ 0.30.
 */
function montoDeCelda(c: CellObject, date1904: boolean): string {
  if (c.t !== "n" || typeof c.v !== "number") return textoVisible(c);
  if (typeof c.z === "string" && c.z.includes("%")) return textoVisible(c);
  if (esFecha(c)) return fechaDeCelda(c, date1904);
  return String(redondear2(c.v));
}

function leerCampo(campo: CampoPagoArchivo, c: CellObject, date1904: boolean): string {
  if (campo === "monto") return montoDeCelda(c, date1904).trim();
  if (campo === "fecha" || campo === "pagado_el") return fechaDeCelda(c, date1904).trim();
  // La referencia «3-14» que Excel volvió fecha se lee como en COMPRAS (`aaaa-mm-dd`), para que las dos hojas sigan coincidiendo.
  return textoDeCelda((esFecha(c) ? fechaDeCelda(c, date1904) : textoVisible(c)).trim()).trim();
}

type FilaCeldas = Map<number, CellObject>;

/** Las celdas con algo, por fila (0 = fila 1 de Excel). Recorre solo las que existen: el rango de una hoja con formato llega al millón de filas. */
function celdasPorFila(utils: Pick<typeof import("xlsx").utils, "decode_cell">, hoja: WorkSheet): Map<number, FilaCeldas> {
  const filas = new Map<number, FilaCeldas>();
  for (const ref of Object.keys(hoja)) {
    if (ref.startsWith("!")) continue;
    const celda = hoja[ref] as CellObject;
    if (celda.t === "z" || celda.v === undefined || String(celda.v).trim() === "") continue;
    const { r, c } = utils.decode_cell(ref);
    const fila = filas.get(r) ?? new Map<number, CellObject>();
    fila.set(c, celda);
    filas.set(r, fila);
  }
  return filas;
}

/** Campo → columna de una fila que podría ser la cabecera. */
function columnasDeCabecera(fila: FilaCeldas): Map<CampoPagoArchivo, number> {
  const codigos = [...fila].sort((a, b) => a[0] - b[0]).map(([c, celda]) => ({ c, codigo: aCodigo(textoVisible(celda)) }));
  const mapa = new Map<CampoPagoArchivo, number>();
  for (const { campo, columna, alias } of COLUMNAS_PAGOS_ARCHIVO) {
    const usada = new Set(mapa.values());
    const encontrada = [columna, ...alias].map((n) => codigos.find((x) => x.codigo === n && !usada.has(x.c))).find((x) => x !== undefined);
    if (encontrada) mapa.set(campo, encontrada.c);
  }
  return mapa;
}

/** Cuántas filas se miran buscando la cabecera (puede haber un título encima). */
const FILAS_CABECERA = 10;

export function leerHojaPagos(utils: Pick<typeof import("xlsx").utils, "decode_cell">, hoja: WorkSheet, nombre: string, opciones: { date1904?: boolean } = {}): HojaPagosLeida {
  const date1904 = opciones.date1904 === true;
  const celdas = celdasPorFila(utils, hoja);
  const orden = [...celdas.keys()].sort((a, b) => a - b);
  const leida: HojaPagosLeida = { hoja: nombre, filas: [], ultimaFila: 0, conDatos: 0, ejemplos: 0, faltan: [] };
  if (orden.length === 0) return leida;

  // La cabecera es la fila (de las primeras) con más columnas conocidas.
  let cabecera = { r: orden[0], mapa: columnasDeCabecera(celdas.get(orden[0])!) };
  for (const r of orden.slice(1, FILAS_CABECERA)) {
    const mapa = columnasDeCabecera(celdas.get(r)!);
    if (mapa.size > cabecera.mapa.size) cabecera = { r, mapa };
  }
  leida.faltan = COLUMNAS_PAGOS_ARCHIVO.filter((c) => c.obligatoria && !cabecera.mapa.has(c.campo)).map((c) => c.columna);
  if (leida.faltan.length > 0) return leida;

  for (const r of orden) {
    if (r <= cabecera.r) continue;
    const fila: FilaPagoImportacion = { ...VACIA };
    for (const [campo, c] of cabecera.mapa) {
      const celda = celdas.get(r)!.get(c);
      if (celda) fila[campo] = leerCampo(campo, celda, date1904);
    }
    if (vacia(fila)) continue;
    if (esEjemplo(fila)) {
      leida.ejemplos += 1;
      continue;
    }
    leida.conDatos += 1;
    leida.ultimaFila = r + 1;
    // Una sola celda en la fila 1 048 576 obligaría a rellenar un millón de filas de un archivo que se va a rechazar.
    if (leida.ultimaFila > MAX_FILAS_PAGOS) continue;
    while (leida.filas.length < r) leida.filas.push({ ...VACIA });
    leida.filas.push(fila);
  }
  return leida;
}
