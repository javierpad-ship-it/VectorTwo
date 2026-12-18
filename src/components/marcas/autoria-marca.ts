import { instantePantalla } from "@/lib/formato";
import type { MarcaFila } from "@/lib/marcas/tipos-api";

/**
 * Maestros › Marcas: lo creado al importar (ficha 08n §4.6). El chip «Creadas al importar» deja las de `origen = importador_compras`, de la más
 * nueva a la más vieja, y cada marca dice de dónde salió. Puro: lo prueba `tests/compras.pantalla.importar-correcciones.test.ts`.
 */

export const FILTRO_CREADAS_AL_IMPORTAR = "creadas_al_importar";
export const ETIQUETA_CREADAS_AL_IMPORTAR = "Creadas al importar";

export const esCreadaAlImportar = (m: Pick<MarcaFila, "origen">): boolean => m.origen === "importador_compras";

/** «Creada al importar compras · C1 · 16-dic-26», «Creada en Maestros», «Creada al cargar la venta»; sin origen (anteriores a la 0064), nada. */
export function textoAutoriaMarca(m: Pick<MarcaFila, "origen" | "creada_por" | "creada_at">): string | null {
  switch (m.origen) {
    case "importador_compras":
      return ["Creada al importar compras", m.creada_por, m.creada_at ? instantePantalla(m.creada_at, false) : null].filter((x) => x !== null && x !== "").join(" · ");
    case "maestros":
      return "Creada en Maestros";
    case "carga_venta":
      return "Creada al cargar la venta";
    default:
      return null;
  }
}

/** Las creadas al importar, de la más nueva a la más vieja (a igual fecha, por nombre). */
export function creadasAlImportarPrimeroNuevas<M extends Pick<MarcaFila, "origen" | "creada_at" | "nombre">>(marcas: readonly M[]): M[] {
  return marcas.filter(esCreadaAlImportar).sort((a, b) => (b.creada_at ?? "").localeCompare(a.creada_at ?? "") || a.nombre.localeCompare(b.nombre, "es"));
}
