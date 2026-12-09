/**
 * Puros del orden de las listas en tarjetas del celular (UX 5 §3.9, UX 6 §3.4.0). Van aparte del componente (`orden-tarjetas.tsx`) para que
 * las pruebas y las vistas los usen sin React.
 */

/** Una opción del selector «Ordenar por». */
export type OpcionOrden<C extends string> = { clave: C; titulo: string };

/** El orden vigente de una lista: la columna y el sentido. */
export type OrdenLista<C extends string> = { clave: C; dir: "asc" | "desc" };

/**
 * Las opciones de «Ordenar por», sacadas de **las mismas definiciones de columna** que pinta la tabla: las ordenables, en el orden de la
 * tabla. Con `claves`, solo las que son clave de orden válida, así el selector y los encabezados no se pueden desalinear.
 */
export function opcionesOrden<C extends string>(
  columnas: readonly { clave: string; titulo: string; ordenable?: boolean }[],
  claves?: readonly C[],
): OpcionOrden<C>[] {
  return columnas
    .filter((c) => c.ordenable && (claves === undefined || (claves as readonly string[]).includes(c.clave)))
    .map((c) => ({ clave: c.clave as C, titulo: c.titulo }));
}

/** Texto del botón que invierte el orden: el sentido vigente («▲ Ascendente» / «▼ Descendente»); sin orden, «▲ Ascendente». */
export const textoSentidoOrden = (orden: OrdenLista<string> | null): string => (orden?.dir === "desc" ? "▼ Descendente" : "▲ Ascendente");

/** La clave elegida en el selector: la del orden si está entre las opciones; si no, "" («Orden de la lista»). */
export function claveVigenteOrden<C extends string>(opciones: readonly OpcionOrden<C>[], orden: OrdenLista<C> | null): C | "" {
  return orden && opciones.some((o) => o.clave === orden.clave) ? orden.clave : "";
}
