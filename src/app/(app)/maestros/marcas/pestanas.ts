/**
 * Pestañas de /maestros/marcas. Desde UX 6 (§3.5.2) la pestaña vive en la URL (`?pestana=`) y la lee el panel con `usePestanaUrl`; aquí
 * quedan el tipo, la lista, la por defecto y los parámetros propios de cada pestaña (el foco con el que se entra).
 */
export type PestanaMarcas = "agrupaciones" | "marcas" | "conjuntos" | "gml" | "importar";

export const PESTANAS_MARCAS: readonly PestanaMarcas[] = ["agrupaciones", "marcas", "conjuntos", "gml", "importar"];

/** La que se abre sin `?pestana=` (no se escribe en la URL). */
export const PESTANA_MARCAS_POR_DEFECTO: PestanaMarcas = "marcas";

/** Pestañas que solo ve quien edita maestros (en las demás, `?pestana=` cae en la por defecto). */
export const PESTANAS_MARCAS_EDICION: readonly PestanaMarcas[] = ["conjuntos", "gml"];

/** Parámetros del foco de cada pestaña: cambiar de pestaña borra los de las otras. */
export const PROPIOS_MARCAS = { gml: ["marca", "nodo"], conjuntos: ["cabeza"] } as const;

/** Las pestañas que ve el rol, en el orden de la barra. */
export function pestanasMarcasVisibles(puedeEditar: boolean): readonly PestanaMarcas[] {
  return puedeEditar ? PESTANAS_MARCAS : PESTANAS_MARCAS.filter((p) => !PESTANAS_MARCAS_EDICION.includes(p));
}
