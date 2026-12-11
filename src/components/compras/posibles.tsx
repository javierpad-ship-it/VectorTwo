/**
 * Ayuda de la columna «Posibles» (ficha 08h §4.5; 08j §5.1): las compras antes de la OC. Con «Incluir compras sin OC» encendido (el defecto) suman
 * al stock y al IMI, pero nunca a «En camino»; apagado, se muestran en gris y no entran en ninguna cifra. Desde UX 7 (§3.4.2) va en la `ayuda` de
 * la columna de `DataTable` (lista del Flujo y Totales por grupo), que la abre con clic o toque.
 */
export const ayudaPosibles = (incluye: boolean): string =>
  incluye ? "compras antes de la OC: suman al stock y al IMI, no a «En camino»" : "compras antes de la OC: no suman al stock ni al IMI";
