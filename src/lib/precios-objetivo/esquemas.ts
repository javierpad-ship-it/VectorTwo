import { z } from "zod";
import { celdaTexto, MAX_CELDA_NOTA } from "@/lib/api/celdas";
import { redondearMitadArriba } from "./calculo";

/**
 * Esquemas zod de M15 · Precios objetivo (docs/modulos/15-precios-objetivo.md, §3.3). Los mensajes van en castellano porque
 * `leerCuerpo` / `leerConsulta` los devuelven tal cual a la pantalla.
 *
 * Los rangos son LOS MISMOS que los `check` de la `0052` (R5): cada número se redondea primero a la precisión de su columna y el
 * rango se comprueba sobre el valor redondeado, que es el que guarda la base. Así, lo que pasa la API nunca choca con la base
 * (p. ej. un PVP de 0.004 redondea a 0.00 y se rechaza aquí, no en el `check`).
 *
 * Objetos estrictos: una clave desconocida da `400`.
 */

// ─── Límites compartidos (los usan también el importador y la pantalla) ───

export const LIMITES_PRECIO = {
  pvpMaximo: 99_999.99,
  decimalesPvp: 2,
  marcajeMaximo: 20,
  decimalesMarcaje: 3,
  notaMaxima: 200,
  factorMinimo: 0.5,
  factorMaximo: 5,
  decimalesFactor: 3,
  tipoCambioMinimo: 0.5,
  tipoCambioMaximo: 20,
  decimalesTipoCambio: 4,
  igvMinimo: 0,
  igvMaximo: 100,
  decimalesIgv: 2,
  filasImportacion: 5_000,
  historialPorPagina: 200,
} as const;

export const MENSAJES_PRECIO = {
  pvpNumero: "El PVP debe ser un número.",
  pvpPositivo: "El PVP debe ser mayor que 0.",
  pvpMaximo: "El PVP no puede superar 99,999.99.",
  marcajeNumero: "El marcaje debe ser un número.",
  marcajePositivo: "El marcaje debe ser mayor que 0.",
  marcajeMaximo: "El marcaje no puede superar 20.",
  notaLarga: "La nota no puede superar 200 caracteres.",
  minimoMayor: "El PVP mínimo no puede ser mayor que el máximo.",
  factor: "El factor debe estar entre 0.5 y 5.",
  tipoCambio: "El tipo de cambio debe estar entre 0.5 y 20.",
  igv: "El IGV debe estar entre 0 y 100.",
} as const;

/** Número que se redondea (mitad hacia arriba) a `decimales` y después se valida con `rango`. */
const redondeado = (mensajeTipo: string, decimales: number, rango: z.ZodNumber) =>
  z
    .number(mensajeTipo)
    .transform((v) => redondearMitadArriba(v, decimales))
    .pipe(rango);

const pvp = redondeado(
  MENSAJES_PRECIO.pvpNumero,
  LIMITES_PRECIO.decimalesPvp,
  z.number().positive(MENSAJES_PRECIO.pvpPositivo).max(LIMITES_PRECIO.pvpMaximo, MENSAJES_PRECIO.pvpMaximo),
);

const marcaje = redondeado(
  MENSAJES_PRECIO.marcajeNumero,
  LIMITES_PRECIO.decimalesMarcaje,
  z.number().positive(MENSAJES_PRECIO.marcajePositivo).max(LIMITES_PRECIO.marcajeMaximo, MENSAJES_PRECIO.marcajeMaximo),
);

/** Nota opcional: recortada; vacía, nula o ausente queda en `null`. */
const nota = z
  .string("La nota debe ser texto.")
  .trim()
  .max(LIMITES_PRECIO.notaMaxima, MENSAJES_PRECIO.notaLarga)
  .nullish()
  .transform((v) => (v === undefined || v === null || v === "" ? null : v));

const versionVista = z
  .number("La versión de parámetros debe ser un número.")
  .int("La versión de parámetros debe ser un entero.")
  .min(1, "La versión de parámetros debe ser 1 o mayor.");

const revision = z.number("La revisión debe ser un número.").int("La revisión debe ser un entero.").min(1, "La revisión debe ser 1 o mayor.");

const uuid = (que: string) => z.uuid(`El id ${que} no es válido.`);

// ─── POST /api/precios-objetivo ───

export const guardarPrecioObjetivoSchema = z
  .strictObject({
    genero_mundo_linea_id: uuid("del GML"),
    agrupacion_marca_id: uuid("de la agrupación de marca"),
    /** `null` solo si la combinación nunca tuvo fila; para reactivar, la revisión de la fila inactiva (I4). Obligatoria la clave. */
    revision: revision.nullable(),
    pvp_maximo: pvp,
    pvp_minimo: pvp,
    marcaje,
    nota,
    /** Versión con que la pantalla mostró los objetivos (I10). */
    parametros_version_vista: versionVista,
  })
  .refine((v) => v.pvp_minimo <= v.pvp_maximo, { message: MENSAJES_PRECIO.minimoMayor, path: ["pvp_minimo"] });
export type GuardarPrecioObjetivoCuerpo = z.infer<typeof guardarPrecioObjetivoSchema>;

// ─── POST /api/precios-objetivo/[id]/quitar ───

export const quitarPrecioObjetivoSchema = z.strictObject({ revision });
export type QuitarPrecioObjetivoCuerpo = z.infer<typeof quitarPrecioObjetivoSchema>;

// ─── POST /api/precios-objetivo/importar ───

/**
 * Una fila del Excel tal como la lee el navegador: todo texto (los números los lee el servidor con `leerDecimalCelda`).
 * La nota admite la celda larga de siempre: pasar de 200 es el error de fila `nota_larga`, no un `400` del archivo entero.
 */
export const filaImportacionPreciosSchema = z.strictObject({
  genero: celdaTexto("genero"),
  mundo: celdaTexto("mundo"),
  linea: celdaTexto("linea"),
  agrupacion_marca: celdaTexto("agrupacion_marca"),
  pvp_maximo: celdaTexto("pvp_maximo").default(""),
  pvp_minimo: celdaTexto("pvp_minimo").default(""),
  marcaje: celdaTexto("marcaje").default(""),
  nota: celdaTexto("nota", MAX_CELDA_NOTA).default(""),
});
export type FilaImportacionPrecios = z.infer<typeof filaImportacionPreciosSchema>;

const MENSAJE_PREVISUALIZA = "Previsualiza el archivo y revisa el reporte antes de aplicarlo.";

export const importarPreciosObjetivoSchema = z
  .strictObject({
    modo: z.enum(["previsualizar", "aplicar"], "El modo debe ser previsualizar o aplicar."),
    archivo_nombre: z
      .string("El nombre del archivo debe ser texto.")
      .trim()
      .min(1, "Falta el nombre del archivo.")
      .max(200, "El nombre del archivo no puede superar 200 caracteres."),
    /** md5 de la vista previa; obligatoria con `aplicar`. */
    huella_previa: z.string("La huella de la vista previa debe ser texto.").regex(/^[0-9a-f]{32}$/, `La huella de la vista previa no es válida. ${MENSAJE_PREVISUALIZA}`).optional(),
    /** Obligatoria con `aplicar` (I10). */
    parametros_version_vista: versionVista.optional(),
    filas: z
      .array(filaImportacionPreciosSchema, "Las filas deben ser una lista.")
      .min(1, "No hay filas que importar.")
      .max(LIMITES_PRECIO.filasImportacion, "Se admiten hasta 5 000 filas por importación."),
  })
  .superRefine((v, ctx) => {
    if (v.modo !== "aplicar") return;
    if (v.huella_previa === undefined) ctx.addIssue({ code: "custom", path: ["huella_previa"], message: MENSAJE_PREVISUALIZA });
    if (v.parametros_version_vista === undefined) ctx.addIssue({ code: "custom", path: ["parametros_version_vista"], message: MENSAJE_PREVISUALIZA });
  });
export type ImportarPreciosObjetivoCuerpo = z.infer<typeof importarPreciosObjetivoSchema>;

// ─── POST /api/precios-objetivo/parametros ───

const factor = redondeado(
  "El factor debe ser un número.",
  LIMITES_PRECIO.decimalesFactor,
  z.number().min(LIMITES_PRECIO.factorMinimo, MENSAJES_PRECIO.factor).max(LIMITES_PRECIO.factorMaximo, MENSAJES_PRECIO.factor),
);

const tipoCambio = redondeado(
  "El tipo de cambio debe ser un número.",
  LIMITES_PRECIO.decimalesTipoCambio,
  z.number().min(LIMITES_PRECIO.tipoCambioMinimo, MENSAJES_PRECIO.tipoCambio).max(LIMITES_PRECIO.tipoCambioMaximo, MENSAJES_PRECIO.tipoCambio),
);

const igv = redondeado(
  "El IGV debe ser un número.",
  LIMITES_PRECIO.decimalesIgv,
  z.number().min(LIMITES_PRECIO.igvMinimo, MENSAJES_PRECIO.igv).max(LIMITES_PRECIO.igvMaximo, MENSAJES_PRECIO.igv),
);

export const guardarParametrosSchema = z.strictObject({
  base_version: z.number("La versión base debe ser un número.").int("La versión base debe ser un entero.").min(1, "La versión base debe ser 1 o mayor."),
  factor_peru: factor,
  factor_panama: factor,
  factor_usa: factor,
  factor_europa: factor,
  factor_asia: factor,
  tipo_cambio_usd: tipoCambio,
  tipo_cambio_eur: tipoCambio,
  igv_pct: igv,
  nota,
});
export type GuardarParametrosCuerpo = z.infer<typeof guardarParametrosSchema>;

// ─── GET /api/precios-objetivo/historial ───

/** Cursor del historial: `created_at` y `id` del último evento de la página (orden descendente por los dos). */
export type CursorHistorial = { created_at: string; id: string };

/**
 * `created_at` como lo devuelve PostgREST (`2026-12-07T15:04:05.123456+00:00`) o en ISO con `Z`. El formato es estricto porque
 * el valor termina dentro de un filtro de PostgREST: no admite comas, paréntesis ni espacios.
 */
const FECHA_CURSOR = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;
const UUID_CURSOR = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MENSAJE_CURSOR = "El cursor del historial no es válido: recarga la lista.";

/** Arma el cursor `<created_at>|<id>` de la página siguiente. */
export function armarCursorHistorial(evento: CursorHistorial): string {
  return `${evento.created_at}|${evento.id}`;
}

/** Lee un cursor `<created_at>|<id>`; `null` si está mal formado. */
export function leerCursorHistorial(valor: string): CursorHistorial | null {
  const partes = valor.split("|");
  if (partes.length !== 2) return null;
  const [created_at, id] = partes as [string, string];
  if (!FECHA_CURSOR.test(created_at) || Number.isNaN(Date.parse(created_at)) || !UUID_CURSOR.test(id)) return null;
  return { created_at, id: id.toLowerCase() };
}

const cursor = z.string("El cursor del historial debe ser texto.").transform((v, ctx) => {
  const c = leerCursorHistorial(v);
  if (c === null) {
    ctx.addIssue({ code: "custom", message: MENSAJE_CURSOR });
    return z.NEVER;
  }
  return c;
});

/** Query de `GET /api/precios-objetivo/historial` (valores como texto; `leerConsulta` descarta los vacíos). */
export const historialQuerySchema = z.strictObject({
  precio_objetivo_id: uuid("de la combinación").optional(),
  /** Filtro «Ver esta importación» (§4.4). */
  lote_id: uuid("de la importación").optional(),
  antes: cursor.optional(),
  limite: z.coerce
    .number("El límite debe ser un número.")
    .int("El límite debe ser un entero.")
    .min(1, "El límite debe estar entre 1 y 200.")
    .max(LIMITES_PRECIO.historialPorPagina, "El límite debe estar entre 1 y 200.")
    .default(LIMITES_PRECIO.historialPorPagina),
});
export type HistorialQuery = z.infer<typeof historialQuerySchema>;
