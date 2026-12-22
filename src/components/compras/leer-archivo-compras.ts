import { esExcel, exigirExcelLiviano, hojaATabla, leerArchivoTabular, OPCIONES_LECTURA_EXCEL, type TablaLeida } from "@/lib/arbol/leer-archivo";
import { aCodigo } from "@/lib/arbol/normalizar";
import { COLUMNAS_PAGOS_ARCHIVO, HOJA_PAGOS_ARCHIVO, leerHojaPagos, textoDeCelda, type HojaPagosLeida } from "@/lib/compras/hoja-pagos-archivo";
import { MAX_FILAS_IMPORTACION, MAX_FILAS_PAGOS } from "@/lib/compras/tipos";
import type { ImportarComprasPeticion } from "@/lib/compras/use-compras";
import { formatearNumero } from "@/lib/formato";
import { detectarMapeo, filasMapeadas, mapeoCompleto } from "@/components/importador/mapeo";
import type { ArchivoImportacion, Mapeo, ModoImportacion } from "@/components/importador/tipos";
import { CAMPOS_COMPRAS, plantillaCompras } from "./plantilla-compras";
import type { CampoCompra } from "./use-importar-compras";
import { cuerpoImportar, type CorreccionImportacion } from "./vista-correcciones";

/**
 * Lectura del archivo de «Importar compras» (ficha 08p §4.4, E2): la hoja de compras, como siempre, y la hoja `PAGOS` si el libro la trae. Puro
 * salvo `leerArchivoCompras` (lee el `File`). El uso más común es completar la forma de pago de compras que YA existen: un libro solo con la
 * hoja `PAGOS`, o con `COMPRAS` vacía (o con su fila de ejemplo sin tocar), es un archivo válido (`soloPagos`).
 */

/** El valor del selector de hoja cuando no se lee ninguna hoja de compras. */
export const SIN_HOJA_COMPRAS = "";

export type ArchivoCompras = ArchivoImportacion & {
  /** La hoja `PAGOS`; `null` si el libro no la trae. */
  pagos: HojaPagosLeida | null;
  /** No trae compras, solo formas de pago: no hay columnas que mapear. */
  soloPagos: boolean;
};

type Leido = Omit<ArchivoCompras, "nombre" | "tamano">;

const mapeaCompras = (columnas: string[]): boolean => mapeoCompleto(detectarMapeo(columnas, CAMPOS_COMPRAS), CAMPOS_COMPRAS);

/** ¿Es la fila de ejemplo de la plantilla, sin tocar? Se compara columna por columna, así da igual si trae RECIBIDAS. */
function esEjemploCompras(fila: Record<string, string>): boolean {
  const { columnas, fila: ejemplo } = plantillaCompras(true);
  return Object.entries(fila).every(([col, valor]) => {
    const i = columnas.indexOf(col);
    return i < 0 ? valor === "" : valor === ejemplo[i];
  });
}

/** Con la hoja `PAGOS` llena, la fila de ejemplo de COMPRAS que quedó sin borrar no es una compra. */
const sinEjemplo = (filas: Record<string, string>[]): Record<string, string>[] => (filas.every(esEjemploCompras) ? [] : filas);

/**
 * El libro: qué hoja es la de compras y qué dice `PAGOS`. Sin `PAGOS`, la primera hoja, como siempre. Con ella: la que se llame COMPRAS; si no,
 * la primera que tenga las columnas de compras; si no, ninguna. Un libro sin hoja `PAGOS` cuya primera hoja tiene justo esas columnas (alguien
 * las pegó en un libro nuevo) se lee como `PAGOS`.
 */
export function leerLibroCompras(utils: typeof import("xlsx").utils, libro: import("xlsx").WorkBook, pedida?: string): Leido {
  const opciones = { date1904: libro.Workbook?.WBProps?.date1904 === true };
  const leerPagos = (hoja: string): HojaPagosLeida => leerHojaPagos(utils, libro.Sheets[hoja], hoja, opciones);
  // `PAGOS` se lee ANTES que las de compras: `hojaATabla` reescribe el texto de las celdas de fecha.
  let hojaPagos = libro.SheetNames.find((h) => aCodigo(h) === HOJA_PAGOS_ARCHIVO) ?? null;
  let pagos = hojaPagos === null ? null : leerPagos(hojaPagos);
  const tablas = new Map<string, Pick<TablaLeida, "columnas" | "filas">>();
  const tabla = (hoja: string) => {
    const t = tablas.get(hoja) ?? hojaATabla(utils, libro.Sheets[hoja]);
    tablas.set(hoja, t);
    return t;
  };
  if (pagos === null && libro.SheetNames.length > 0 && !mapeaCompras(tabla(libro.SheetNames[0]).columnas)) {
    const primera = leerPagos(libro.SheetNames[0]);
    if (primera.faltan.length === 0 && primera.conDatos > 0) {
      hojaPagos = libro.SheetNames[0];
      pagos = primera;
    }
  }

  const hojas = libro.SheetNames.filter((h) => h !== hojaPagos);
  const hayPagos = pagos !== null && pagos.conDatos > 0;
  const porDefecto = (): string | null => {
    if (pagos === null) return hojas[0] ?? null;
    return hojas.find((h) => aCodigo(h) === "COMPRAS") ?? hojas.find((h) => mapeaCompras(tabla(h).columnas)) ?? (hayPagos ? null : (hojas[0] ?? null));
  };
  const hoja = pedida === SIN_HOJA_COMPRAS && hayPagos ? null : pedida !== undefined && hojas.includes(pedida) ? pedida : porDefecto();
  const leida = hoja === null ? { columnas: [], filas: [] } : tabla(hoja);
  const filas = hayPagos ? sinEjemplo(leida.filas) : leida.filas;
  return { columnas: leida.columnas, filas, hojas, hoja, pagos, soloPagos: hayPagos && filas.length === 0 };
}

const unir = (xs: readonly string[]): string => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/** «A la hoja PAGOS le faltan las columnas…»; `null` si se pudo leer. */
export function textoFaltanColumnasPagos(pagos: HojaPagosLeida | null): string | null {
  if (pagos === null || pagos.faltan.length === 0) return null;
  const n = pagos.faltan.length;
  return `A la hoja ${pagos.hoja} le ${n === 1 ? "falta la columna" : "faltan las columnas"} ${unir(pagos.faltan)}: usa la hoja PAGOS de la plantilla, sin cambiar sus encabezados.`;
}

/** Por qué un archivo no se puede importar (sin nada que enviar o demasiado grande); `null` si se puede seguir. */
export function errorDeArchivoCompras(a: Leido): string | null {
  if (a.filas.length > MAX_FILAS_IMPORTACION) {
    return `El archivo tiene ${formatearNumero(a.filas.length)} filas; el máximo por importación es ${formatearNumero(MAX_FILAS_IMPORTACION)}.`;
  }
  if (a.pagos !== null && a.pagos.filas.length > MAX_FILAS_PAGOS) {
    return `La hoja ${a.pagos.hoja} llega hasta la fila ${formatearNumero(a.pagos.filas.length)}; el máximo por importación es ${formatearNumero(MAX_FILAS_PAGOS)}.`;
  }
  const faltan = textoFaltanColumnasPagos(a.pagos);
  // Un libro que no es la plantilla (p. ej. el Excel de Pagos comprometidos): ni su PAGOS ni ninguna otra hoja sirven.
  if (faltan !== null && a.filas.length > 0 && aCodigo(a.hoja ?? "") !== "COMPRAS" && !mapeaCompras(a.columnas)) return faltan;
  if (a.filas.length > 0 || a.soloPagos) return null;
  if (faltan !== null) return `${faltan} Tampoco hay compras que leer en el archivo.`;
  if (a.pagos !== null) return a.pagos.ejemplos > 0 ? "La hoja PAGOS solo trae las filas de ejemplo y no hay compras: escribe tus pagos y vuelve a subir el archivo." : "La hoja PAGOS está vacía y no hay compras que leer en el archivo.";
  return a.hojas.length > 1 ? `La hoja "${a.hoja}" no tiene cabecera o está vacía. Prueba con otra hoja.` : "El archivo no tiene cabecera o está vacío.";
}

/** Un CSV con las columnas de `PAGOS`: solo se puede leer esa hoja de un Excel. */
export const MENSAJE_PAGOS_CSV = "Este archivo trae pagos, no compras. La forma de pago se importa desde un Excel con la hoja PAGOS: descarga la plantilla y pega ahí tus filas.";
export function esCsvDePagos(columnas: readonly string[]): boolean {
  const codigos = new Set(columnas.map(aCodigo));
  return !mapeaCompras([...columnas]) && COLUMNAS_PAGOS_ARCHIVO.filter((c) => c.obligatoria).every((c) => [c.columna, ...c.alias].some((n) => codigos.has(n)));
}

/** Lee el archivo en el navegador (SheetJS se carga bajo demanda). Lanza con el motivo si no se puede importar nada. */
export async function leerArchivoCompras(f: File, hoja?: string): Promise<ArchivoCompras> {
  let leido: Leido;
  if (esExcel(f.name)) {
    exigirExcelLiviano(f);
    const XLSX = await import("xlsx");
    leido = leerLibroCompras(XLSX.utils, XLSX.read(await f.arrayBuffer(), OPCIONES_LECTURA_EXCEL), hoja);
  } else {
    leido = { ...(await leerArchivoTabular(f)), pagos: null, soloPagos: false };
    if (esCsvDePagos(leido.columnas)) throw new ErrorArchivoCompras(MENSAJE_PAGOS_CSV);
  }
  const error = errorDeArchivoCompras(leido);
  if (error !== null) throw new ErrorArchivoCompras(error);
  return { nombre: f.name, tamano: f.size, ...leido };
}

/** Un archivo que se leyó pero no sirve: su mensaje va tal cual (sin «No se pudo leer el archivo»). */
export class ErrorArchivoCompras extends Error {}

/**
 * El cuerpo de `POST /api/compras/importar`. PROVEEDOR y REFERENCIA sin el apóstrofo que protege de las fórmulas (los exporta así la app), en
 * las dos hojas igual: si no, la misma compra tendría dos claves. Solo con `PAGOS`, sin filas y sin carga inicial (no hay compras que crear).
 */
export function cuerpoImportarCompras({
  modo,
  archivo,
  mapeo,
  cargaInicial,
  motivo,
  correcciones = [],
}: {
  modo: ModoImportacion;
  archivo: ArchivoCompras;
  mapeo: Mapeo<CampoCompra>;
  cargaInicial: boolean;
  motivo: string;
  correcciones?: readonly CorreccionImportacion[];
}): ImportarComprasPeticion {
  const conCarga = cargaInicial && !archivo.soloPagos;
  const filas = archivo.soloPagos ? [] : filasMapeadas(archivo, mapeo, CAMPOS_COMPRAS).map((f) => ({ ...f, proveedor: textoDeCelda(f.proveedor), referencia: textoDeCelda(f.referencia) }));
  return {
    modo,
    carga_inicial: conCarga,
    filas,
    ...(archivo.pagos !== null && archivo.pagos.conDatos > 0 ? { pagos: archivo.pagos.filas } : {}),
    archivo_nombre: archivo.nombre.slice(0, 120),
    ...(conCarga ? { motivo } : {}),
    ...cuerpoImportar(correcciones),
  };
}
