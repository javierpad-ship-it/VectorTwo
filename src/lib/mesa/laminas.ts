import type { GrupoPantalla, LaminaResumenApi } from "./tipos-api";

/**
 * Reglas puras de las láminas (ficha 07j, §5.4 y S2). Sin base ni reloj.
 */

/** Códigos de género del maestro por grupo de pantalla (Q10, 2026-12-02). `OTROS` no entra a la mesa. */
export const CODIGOS_HOMBRE: readonly string[] = ["H"];
export const CODIGOS_MUJER: readonly string[] = ["M"];
export const CODIGOS_INFANTIL: readonly string[] = ["JOVENCITOS", "JOVENCITAS", "NINOS", "NINAS", "BEBE"];

export const NOMBRES_GRUPO: Record<GrupoPantalla, string> = { hombre: "Hombre", mujer: "Mujer", infantil: "Infantil" };

/** H → hombre, M → mujer, subgéneros infantiles → infantil; `OTROS` (o desconocido) → `null`. */
export function grupoPantallaDe(codigoGenero: string): GrupoPantalla | null {
  const c = codigoGenero.trim().toUpperCase();
  if (CODIGOS_HOMBRE.includes(c)) return "hombre";
  if (CODIGOS_MUJER.includes(c)) return "mujer";
  if (CODIGOS_INFANTIL.includes(c)) return "infantil";
  return null;
}

/**
 * Cobertura (R10): los GML con venta que no están en ninguna lámina activa (`sinLamina`) y los que están en dos láminas activas a la vez (`enDos`,
 * que el índice único impide; se comprueba igual por si un dato viejo lo trae). Orden por id.
 */
export function coberturaLaminas(
  vinculos: readonly { lamina_id: string; gml_id: string; activo: boolean }[],
  gmlConVenta: ReadonlySet<string>
): { sinLamina: string[]; enDos: string[] } {
  const laminasDe = new Map<string, Set<string>>();
  for (const v of vinculos) {
    if (!v.activo) continue;
    const s = laminasDe.get(v.gml_id) ?? new Set<string>();
    s.add(v.lamina_id);
    laminasDe.set(v.gml_id, s);
  }
  const sinLamina = [...gmlConVenta].filter((g) => !laminasDe.has(g)).sort();
  const enDos = [...laminasDe].filter(([, s]) => s.size > 1).map(([g]) => g).sort();
  return { sinLamina, enDos };
}

/** Orden de la lista (§4.3): volumen de `Y+1` de mayor a menor, «Otras» al final, luego título y id. */
export function ordenarLista(l: readonly LaminaResumenApi[]): LaminaResumenApi[] {
  return [...l].sort(
    (a, b) =>
      Number(a.es_otras) - Number(b.es_otras) ||
      b.orden_volumen - a.orden_volumen ||
      a.titulo.localeCompare(b.titulo, "es") ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * ¿Mezcla mundos? (§5.4.4): una lámina que no es «Otras» con GML propios de más de un mundo. Un GML `mal_clasificado` no cuenta (el mundo de la
 * lámina es el de su destino).
 */
export function mezclaMundos(esOtras: boolean, gml: readonly { rol: "propio" | "mal_clasificado"; mundo_id: string; activo: boolean }[]): boolean {
  if (esOtras) return false;
  return new Set(gml.filter((g) => g.activo && g.rol === "propio").map((g) => g.mundo_id)).size > 1;
}

/** Umbral de los avisos de «Otras» según el grupo (§5.4.2). */
export const umbralOtras = (grupo: GrupoPantalla, u: { adultos: number; infantil: number }): number => (grupo === "infantil" ? u.infantil : u.adultos);

/**
 * Avisos de tamaño (§5.4.2): en una «Otras», los GML que vendieron ≥ umbral en `Y−1` (`otras_gml_grande`); en una lámina propia de un GML, si
 * vendió menos (`lamina_chica`). `ventaAnterior`: venta de tiendas de `Y−1` por GML.
 */
export function avisosTamano(a: { esOtras: boolean; gml: readonly string[]; ventaAnterior: ReadonlyMap<string, number>; umbral: number }): {
  otras_gml_grande: string[];
  lamina_chica: boolean;
} {
  if (a.esOtras) return { otras_gml_grande: a.gml.filter((g) => (a.ventaAnterior.get(g) ?? 0) >= a.umbral).sort(), lamina_chica: false };
  return { otras_gml_grande: [], lamina_chica: a.gml.length === 1 && (a.ventaAnterior.get(a.gml[0]) ?? 0) < a.umbral };
}

/** Filtro de texto (§4.3): título, mundo y nombres de GML, sin mayúsculas ni acentos. */
export function coincideBusqueda(l: Pick<LaminaResumenApi, "titulo" | "mundo" | "gml_nombres">, q: string | undefined): boolean {
  if (!q) return true;
  const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const aguja = n(q.trim());
  if (!aguja) return true;
  return [l.titulo, l.mundo ?? "", ...l.gml_nombres].some((t) => n(t).includes(aguja));
}
