import { descargarLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import type { Celda, Hoja } from "@/lib/proyeccion/excel";
import { ORIGENES } from "@/lib/precios-objetivo/origenes";
import type { ParametrosTeoricosApi } from "@/lib/precios-objetivo/tipos-api";
import type { EstadoFila, FilaVista } from "./vista";

/**
 * Excel de precios objetivo (ficha 15 §4.2), generado en el navegador: SheetJS se carga bajo demanda con `import()` dentro de
 * `descargarLibro` (patrón de M7, M8 y M13). Las hojas se arman con lo que la pantalla ya leyó; no hay ruta nueva.
 *
 * - `PRECIOS`: las ocho columnas de importación, `ESTADO`, `EN_PLAN` y las diez columnas calculadas (cinco orígenes × máximo y mínimo).
 *   Trae las combinaciones del filtro vigente; las sin definir y las quitadas van con los tres valores vacíos, así el mismo archivo se
 *   reimporta sin cambios (R11) y sirve de plantilla para llenar de golpe.
 * - `PARAMETROS`: la versión, los ocho valores, quién y cuándo, y la moneda de cada origen.
 */

export const NOMBRE_ARCHIVO_PRECIOS = "precios-objetivo.xlsx";

/** Las columnas que el importador lee, en el orden del archivo. */
export const COLUMNAS_IMPORTACION = ["GENERO", "MUNDO", "LINEA", "AGRUPACION_MARCA", "PVP_MAXIMO", "PVP_MINIMO", "MARCAJE", "NOTA"] as const;

/** Las diez columnas calculadas: `PERU_PEN_MAX`, `PERU_PEN_MIN`, …, `ASIA_USD_MIN`. */
export const COLUMNAS_CALCULADAS = ORIGENES.flatMap((o) => [`${o.prefijoExcel}_MAX`, `${o.prefijoExcel}_MIN`]);

export const CABECERA_PRECIOS = [...COLUMNAS_IMPORTACION, "ESTADO", "EN_PLAN", ...COLUMNAS_CALCULADAS];

export const ESTADO_EXCEL: Record<EstadoFila, string> = {
  definida: "DEFINIDA",
  sin_definir: "SIN_DEFINIR",
  quitada: "QUITADA",
  fuera_de_vigencia: "FUERA_DE_VIGENCIA",
};

/** Una fila de la hoja `PRECIOS`. Los valores solo van si la definición está activa (definida o fuera de vigencia). */
export function filaExcel(x: FilaVista): Celda[] {
  const d = x.fila.definicion && x.fila.definicion.activo ? x.fila.definicion : null;
  const calculadas: Celda[] = x.objetivos ? x.objetivos.flatMap((o) => [o.max, o.min]) : COLUMNAS_CALCULADAS.map(() => null);
  return [
    x.genero,
    x.mundo,
    x.linea,
    x.agrupacion,
    d ? d.pvp_maximo : null,
    d ? d.pvp_minimo : null,
    d ? d.marcaje : null,
    d ? (d.nota ?? null) : null,
    ESTADO_EXCEL[x.estado],
    x.fila.en_plan ? "SI" : "NO",
    ...calculadas,
  ];
}

export function hojaParametros(p: ParametrosTeoricosApi): Hoja {
  return [
    ["PARAMETRO", "VALOR"],
    ["VERSION", p.version],
    ...ORIGENES.map((o): Celda[] => [o.columnaFactor.toUpperCase(), p[o.columnaFactor]]),
    ["TIPO_CAMBIO_USD", p.tipo_cambio_usd],
    ["TIPO_CAMBIO_EUR", p.tipo_cambio_eur],
    ["IGV_PCT", p.igv_pct],
    ["NOTA", p.nota],
    ["GUARDADO_POR", p.usuario_nombre],
    ["GUARDADO_EL", p.created_at],
    ...ORIGENES.map((o): Celda[] => [`MONEDA_${o.clave.toUpperCase()}`, o.moneda]),
  ];
}

/** Las dos hojas del libro. Pura: se prueba sin navegador. */
export function hojasPrecios(filas: readonly FilaVista[], parametros: ParametrosTeoricosApi): Record<"PRECIOS" | "PARAMETROS", Hoja> {
  return { PRECIOS: [CABECERA_PRECIOS, ...filas.map(filaExcel)], PARAMETROS: hojaParametros(parametros) };
}

export async function descargarPrecios(filas: readonly FilaVista[], parametros: ParametrosTeoricosApi): Promise<void> {
  await descargarLibro(hojasPrecios(filas, parametros), NOMBRE_ARCHIVO_PRECIOS);
}
