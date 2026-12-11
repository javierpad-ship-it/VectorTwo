import type { CoberturaApi, LineaCoberturaApi, ResponsableCoberturaApi } from "./tipos-api";

/**
 * Compradores de la cobertura de líneas (indicador «Por comprador», pedido de Javier del 2026-12-11). PURO: lo aplica el servidor DESPUÉS de la
 * caché con las asignaciones leídas en cada petición (unas 40 filas de `responsables_genero_mundo`), así un cambio de responsable se ve al
 * instante sin tocar la clave del resultado. La regla es la de `mia` (`esMia` de `flujo/mio.ts`): una línea es de un comprador si alguno de sus
 * GML propios cae en una combinación género × mundo ACTIVA de la que es responsable. El índice único `(genero_id, mundo_id)` deja un solo
 * responsable por combinación; una línea que cruza combinaciones de dos responsables (Infantil por subgénero) es de los dos.
 */

export type AsignacionCobertura = { genero_id: string; mundo_id: string; perfil_id: string; activo: boolean };
export type PerfilCobertura = { id: string; nombre: string | null };

const clave = (genero: string, mundo: string): string => `${genero}|${mundo}`;

/** Nombre que se muestra: el del perfil; sin nombre, «Sin nombre». Nunca el correo: la lista llega a los cuatro roles y al Excel (seguridad, 0.33.4). */
export const nombrePerfil = (p: PerfilCobertura | undefined): string => p?.nombre?.trim() || "Sin nombre";

/** Ids de los responsables de la línea, sin repetir y en orden estable (por id). */
export function responsablesDeLinea(l: { gml: readonly Pick<LineaCoberturaApi["gml"][number], "genero_id" | "mundo_id">[] }, porCombinacion: ReadonlyMap<string, string>): string[] {
  const ids = new Set<string>();
  for (const g of l.gml) {
    const p = porCombinacion.get(clave(g.genero_id, g.mundo_id));
    if (p !== undefined) ids.add(p);
  }
  return [...ids].sort();
}

/** `lineas[].responsables` y `responsables` (los que tienen alguna línea, por nombre). No muta lo cacheado. */
export function aplicarResponsables(api: CoberturaApi, asignaciones: readonly AsignacionCobertura[], perfiles: readonly PerfilCobertura[]): CoberturaApi {
  const porCombinacion = new Map<string, string>();
  for (const a of asignaciones) if (a.activo) porCombinacion.set(clave(a.genero_id, a.mundo_id), a.perfil_id);
  const lineas = api.lineas.map((l) => ({ ...l, responsables: responsablesDeLinea(l, porCombinacion) }));
  const perfil = new Map(perfiles.map((p) => [p.id, { id: p.id, nombre: p.nombre }]));
  const usados = new Set(lineas.flatMap((l) => l.responsables));
  const responsables: ResponsableCoberturaApi[] = [...usados]
    .map((id) => ({ id, nombre: nombrePerfil(perfil.get(id)) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || a.id.localeCompare(b.id));
  return { ...api, lineas, responsables };
}
