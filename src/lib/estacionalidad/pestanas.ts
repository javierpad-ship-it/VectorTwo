/**
 * Pestañas de /maestros/estacionalidad. Desde UX 6 (§3.5.2) la pestaña vive en la URL (`?pestana=`) y la lee el panel con `usePestanaUrl`
 * (normalizada contra esta lista).
 */
export type PestanaEstacionalidad = "mapa" | "agrupaciones" | "asignacion" | "faltantes" | "importar";

export const PESTANAS_ESTACIONALIDAD: readonly PestanaEstacionalidad[] = [
  "mapa",
  "agrupaciones",
  "asignacion",
  "faltantes",
  "importar",
];
