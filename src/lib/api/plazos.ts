import type { PostgrestError } from "@supabase/supabase-js";

/**
 * Plazos de las lecturas pesadas de la base (informe de rendimiento de venta/stock, §4).
 *
 * PostgREST corta toda sentencia a los 8 s (`statement_timeout` del rol `authenticator`, que hereda `service_role`). Una lectura que
 * se acerca a ese corte se cancela ANTES desde el cliente (`AbortSignal.timeout`) para que la pantalla reciba un mensaje claro
 * (`503 lectura_lenta`) en vez de colgarse o de caer en un 500 genérico. Cortar el fetch NO cancela la consulta en el servidor
 * (inferencia sobre PostgREST): se gana el mensaje, no los recursos.
 *
 * SOLO para lecturas. NUNCA en escrituras (`registrar_*`, `aplicar_lote_proyeccion`, `guardar_*`, `importar_*`,
 * `publicar_carga_venta_stock`): el resultado quedaría ambiguo (¿se guardó o no?).
 */

/** Plazo de una lectura pesada: por debajo de los 8 s del corte del servidor, para que el mensaje lo dé la aplicación. */
export const PLAZO_LECTURA_MS = 7_500;

/** Un `AbortSignal` nuevo con el plazo de lectura. Cada llamada necesita el suyo (el plazo corre desde que se crea). */
export function plazoLectura(): AbortSignal {
  return AbortSignal.timeout(PLAZO_LECTURA_MS);
}

/**
 * 0058: plazo de UNA escritura del avance del cálculo (`escribirAvanceCalculo`, la barra de «Recalcular»). Es la única escritura con plazo, y a propósito:
 * es condicional al candado del cálculo y perder una no importa (la siguiente lleva el valor más nuevo; al soltar el candado se borra), así que la
 * ambigüedad de «¿se guardó o no?» no hace daño. Sin plazo, un `update` colgado retrasaría el cálculo, que espera los cambios de etapa.
 */
export const PLAZO_AVANCE_MS = 3_000;

/** Un `AbortSignal` nuevo con el plazo de una escritura de avance. */
export function plazoAvanceCalculo(): AbortSignal {
  return AbortSignal.timeout(PLAZO_AVANCE_MS);
}

/** SQLSTATE `query_canceled`: `statement_timeout` o cancelación. */
export const CODIGO_CONSULTA_CANCELADA = "57014";
/** Código estable de la respuesta `503` (`{ error, codigo }`) para que la pantalla distinga una lectura lenta de un fallo. */
export const CODIGO_LECTURA_LENTA = "lectura_lenta";
export const MENSAJE_LECTURA_LENTA = "La consulta tardó demasiado y se canceló. No se guardó ningún cambio; inténtalo de nuevo en un minuto.";

/** Mensajes específicos por lectura (informe §4). Se pasan a `conMensajeLecturaLenta`. */
export const MENSAJES_LECTURA_LENTA = {
  ventaProyeccion:
    "Leer la venta para el cálculo tardó demasiado y se canceló. No se guardó ningún cambio: vuelve a calcular en un minuto. Si se repite, avisa al administrador.",
  ventaTienda:
    "La venta por tienda de este conjunto tardó demasiado. Vuelve a intentarlo; si se repite, prueba con un género y mundo concreto.",
  ventaGeneroMundo: "La venta por género y mundo tardó demasiado en leerse. Vuelve a intentarlo en un minuto (la segunda vez suele salir de la caché).",
  ventaMensualTienda: "No se pudo leer la venta por tienda a tiempo. Recarga la página.",
  ventaAgrupacion: "La venta de la agrupación tardó demasiado. Recarga la página.",
  composicionAgrupacion: "La composición de la agrupación tardó demasiado. Recarga la página.",
  ventaLineasIa: "La venta para la propuesta con IA tardó demasiado. No se llamó a la IA ni se guardó nada: vuelve a intentarlo.",
  marcasBarrer: "El análisis de marcas tardó demasiado. Prueba con una ventana más corta o vuelve a intentarlo.",
  reporte: "El reporte tardó demasiado. Recarga la página.",
} as const;

/** Marca de `details` que lleva el mensaje específico hasta `describirErrorDb` (la pantalla nunca ve el prefijo). */
const PREFIJO_MENSAJE = "lectura_lenta: ";

/**
 * ¿La base cortó la consulta por tiempo (`57014`) o el cliente abortó el fetch (`AbortError` / `TimeoutError`, que supabase-js devuelve
 * con `code` vacío y el nombre del error al inicio del `message`)? Pura.
 */
export function esLecturaLenta(code: string | null | undefined, message: string | null | undefined): boolean {
  if (code === CODIGO_CONSULTA_CANCELADA) return true;
  return /^(AbortError|TimeoutError)\b/.test(message ?? "");
}

/**
 * Si el error es de lectura lenta, le pone el mensaje específico de esa lectura (en `details`; el mismo objeto). Cualquier otro error
 * (y `null`) pasa sin tocar. La traducción a `503` la hace `describirErrorDb`.
 */
export function conMensajeLecturaLenta<E extends PostgrestError | null>(error: E, mensaje: string): E {
  if (error && esLecturaLenta(error.code, error.message)) error.details = `${PREFIJO_MENSAJE}${mensaje}`;
  return error;
}

/**
 * Pausa antes de repetir una lectura cortada por tiempo: la diferencia entre el corte del servidor (8 s) y el del cliente (7,5 s). Abortar el fetch
 * no cancela la consulta en el servidor, que sigue hasta su propio `statement_timeout`; esperando ese medio segundo, el reintento no compite con ella.
 */
export const PAUSA_REINTENTO_MS = 500;

const dormir = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

/**
 * Ejecuta una LECTURA y, si falla por tiempo (`esLecturaLenta`: `57014` o el fetch abortado por `plazoLectura()`), la repite UNA sola vez tras
 * `PAUSA_REINTENTO_MS` (la segunda suele salir de la caché caliente). Cualquier otro error, o un segundo corte, se devuelve tal cual: no hay tercer
 * intento. `leer` debe crear su propio `plazoLectura()` en cada llamada (cada intento con su plazo completo).
 *
 * SOLO para lecturas puras (`stable`, sin efectos): NUNCA envuelve una escritura, porque tras un corte no se sabe si se guardó.
 */
export async function conReintentoLecturaLenta<R extends { error: { code?: string | null; message?: string | null } | null }>(
  leer: () => Promise<R>,
  opciones: { pausaMs?: number; esperar?: (ms: number) => Promise<void> } = {}
): Promise<R> {
  const primera = await leer();
  if (!primera.error || !esLecturaLenta(primera.error.code, primera.error.message)) return primera;
  await (opciones.esperar ?? dormir)(opciones.pausaMs ?? PAUSA_REINTENTO_MS);
  return leer();
}

/** El mensaje específico que dejó `conMensajeLecturaLenta`, o el común. */
export function mensajeLecturaLenta(details: string | null | undefined): string {
  return details?.startsWith(PREFIJO_MENSAJE) ? details.slice(PREFIJO_MENSAJE.length) : MENSAJE_LECTURA_LENTA;
}
