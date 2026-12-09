/**
 * UX 6 (§3.2.4, decisión 453): cuándo precarga una entrada del menú. Con los `loading.tsx`, Next precarga toda ruta dinámica cuyo enlace entra
 * en la vista; el menú tiene unas 26 entradas para el admin y cada precarga pasa por el proxy y por `perfilActual()`. Por eso una entrada no
 * precarga (`false`) hasta que hay intención (puntero encima, toque o foco) **sostenida** al menos `MS_INTENCION_MENU`; entonces vuelve a lo
 * automático de Next (`null`: del layout al primer `loading`). Un paso rápido del puntero por el menú no precarga nada.
 */
export const MS_INTENCION_MENU = 100;

/** El `prefetch` de un enlace del menú: `false` sin intención o con menos de `MS_INTENCION_MENU` ms; `null` (automático) desde ahí. */
export function prefetchDeEnlace(intencion: boolean, msDesdeIntencion: number): false | null {
  return intencion && msDesdeIntencion >= MS_INTENCION_MENU ? null : false;
}
