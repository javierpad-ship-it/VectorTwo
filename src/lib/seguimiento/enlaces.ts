import type { NodoSeguimientoApi } from "./tipos-api";

/**
 * Enlace «Ajustar» (ficha 07i, §5.8). Puro. Abre la línea en la proyección EN TRABAJO del año (la más reciente), pestaña «Por línea», con los filtros que
 * ya lee la página (`proyeccion-panel.tsx`, `leerFiltro` en `vista.ts`): `genero`, `mundo`, `linea` y, desde una agrupación, `agrupacion_marca`.
 * `linea` es el `linea_id` del catálogo de líneas (`genero_mundo_linea.linea_id`, el que filtra `filtrarFilas` de Proyección), NUNCA el id del GML.
 * Género × mundo omite `linea`; género omite `mundo` y `linea`; el total lleva solo `proyeccion` y `pestana`. Nunca `fila=` (el id de una fila cambia
 * de una proyección a otra; la clave es lo estable). Sin proyección en trabajo, o un GML sin `linea_id` conocido → `null` (el botón va deshabilitado
 * con el motivo de `motivoSinEnlaceAjustar`).
 */
export const RUTA_PROYECCION = "/planificacion/proyeccion";

type DatosEnlace = {
  proyeccionEnTrabajoId: string | null;
  nodo: Pick<NodoSeguimientoApi, "ambito" | "genero_id" | "mundo_id" | "gml_id">;
  /** `linea_id` del GML (solo cuenta en ámbito `gml`). */
  lineaId: string | null;
  agrupacionMarcaId?: string;
};

export const mensajeSinEnTrabajoEnlace = (anio: number): string => `No hay una proyección en trabajo de ${anio}: crea una copia de la cerrada en Proyección para ajustar el plan.`;
export const MENSAJE_SIN_LINEA_ENLACE = "No se encontró la línea de este nodo en el catálogo: búscala a mano en Proyección para ajustarla.";

/** Por qué no hay enlace (`null` si lo hay). La proyección en trabajo pesa más que la línea. */
export function motivoSinEnlaceAjustar(a: DatosEnlace & { anio: number }): string | null {
  if (a.proyeccionEnTrabajoId === null) return mensajeSinEnTrabajoEnlace(a.anio);
  if (a.nodo.ambito === "gml" && !a.lineaId) return MENSAJE_SIN_LINEA_ENLACE;
  return null;
}

export function enlaceAjustar(a: DatosEnlace): string | null {
  if (a.proyeccionEnTrabajoId === null) return null;
  const { ambito, genero_id, mundo_id } = a.nodo;
  // Un GML sin `linea_id` no lleva a otra línea por error: sin enlace.
  if (ambito === "gml" && !a.lineaId) return null;
  const q = new URLSearchParams({ proyeccion: a.proyeccionEnTrabajoId, pestana: "linea" });
  if (ambito !== "total" && genero_id) q.set("genero", genero_id);
  if ((ambito === "genero_mundo" || ambito === "gml") && mundo_id) q.set("mundo", mundo_id);
  if (ambito === "gml" && a.lineaId) q.set("linea", a.lineaId);
  if (ambito === "gml" && a.agrupacionMarcaId) q.set("agrupacion_marca", a.agrupacionMarcaId);
  return `${RUTA_PROYECCION}?${q.toString()}`;
}
