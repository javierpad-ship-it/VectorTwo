/**
 * Ayuda de pruebas del Registro de compras (UX 5 §3.9, R-10 y R-11). `ListaCompras` pinta la tabla (desde 768 px) y las tarjetas (en el
 * celular) **las dos** en el HTML, y una se oculta con CSS: cada número, enlace y cifra aparece dos veces. Las pruebas que cuentan
 * apariciones o leen lo que pinta la tabla miran dentro de una sola vista con estas funciones.
 */

const INICIO_TABLA = '<div class="hidden md:block">';
const INICIO_TARJETAS = '<div class="space-y-2 md:hidden">';

/** El HTML de la vista de tabla de `ListaCompras` (vacío si no hay, p. ej. con «Cargando…» o la lista vacía). */
export function vistaTabla(html: string): string {
  const i = html.indexOf(INICIO_TABLA);
  if (i < 0) return "";
  const f = html.indexOf(INICIO_TARJETAS, i);
  return html.slice(i, f < 0 ? undefined : f);
}

/** El HTML de la vista de tarjetas de `ListaCompras` (selector de orden, línea de totales y la lista); vacío si no hay. */
export function vistaTarjetas(html: string): string {
  const i = html.indexOf(INICIO_TARJETAS);
  return i < 0 ? "" : html.slice(i);
}
