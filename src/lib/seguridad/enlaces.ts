/**
 * ¿Es una ruta interna de verdad? Un enlace que llega del servidor (o de un cuerpo de error) se pinta en un `<Link>` solo si lo es. Puro, sin nada de la
 * app: lo usan el tablero de Dirección (alertas) y la Proyección (lotes del Historial y del Deshacer).
 *
 * Empieza por «/» y lo siguiente no es otra «/» ni «\» (el navegador abre `//otro.sitio` y `/\otro.sitio` como otro sitio), ni su forma codificada
 * (`%2F`, `%5C`, que algunos servidores y redirecciones decodifican). Tampoco lleva «\», espacios ni caracteres de control en ningún sitio: el
 * analizador de URL del navegador quita tabuladores y saltos de línea (`/\t/otro.sitio` acaba siendo `//otro.sitio`).
 */
export const esEnlaceInterno = (enlace: string | null | undefined): enlace is string =>
  typeof enlace === "string" && /^\/(?![/\\]|%2f|%5c)/i.test(enlace) && !/[\\\s\u0000-\u001f\u007f]/.test(enlace);
