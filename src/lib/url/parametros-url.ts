/**
 * UX 6 (§3.5.1, decisión 459): funciones puras de las pestañas y los focos en la URL. Las usa `use-parametros-url.ts`, que solo lee con
 * `useSearchParams` y ejecuta el plan con la History API (sin viaje al servidor).
 *
 * Reglas: el parámetro de la pestaña se llama `pestana`; la pestaña por defecto **no se escribe**; un valor vacío o igual a su por defecto
 * tampoco; el resto de la búsqueda se conserva en su orden y lo nuevo va al final.
 */

/** Cambios sobre la búsqueda: un texto lo fija; `null`, `undefined` o `""` lo borran. */
export type CambiosUrl = Record<string, string | null | undefined>;

/**
 * Aplica `cambios` a la búsqueda `actual` (sin `?`) y devuelve la nueva (sin `?`, vacía si no queda nada). Borra la clave si el valor es
 * `null`, `undefined`, `""` o igual a su `porDefecto`; conserva el resto **en su orden** y suma las nuevas al final.
 */
export function consultaCon(actual: string, cambios: CambiosUrl, porDefecto: Record<string, string> = {}): string {
  const p = new URLSearchParams(actual.startsWith("?") ? actual.slice(1) : actual);
  for (const [clave, valor] of Object.entries(cambios)) {
    if (valor === null || valor === undefined || valor === "" || porDefecto[clave] === valor) p.delete(clave);
    else p.set(clave, valor);
  }
  return p.toString();
}

/** La opción pedida si está entre las visibles; si no, `porDefecto` si es visible; si no, la primera visible. */
export function normalizarOpcion<T extends string>(pedida: string | null, visibles: readonly T[], porDefecto: T): T {
  if (pedida !== null && (visibles as readonly string[]).includes(pedida)) return pedida as T;
  if (visibles.includes(porDefecto)) return porDefecto;
  return visibles[0] ?? porDefecto;
}

export type PlanCambioPestana = { consulta: string; modo: "push" | "replace" | null };

/**
 * Qué escribir al cambiar de pestaña (o de foco dentro de la misma): la consulta resultante, sin la pestaña si es la por defecto, sin los
 * parámetros `propios` de las otras pestañas y con `extra`; y el modo: `push` si la pestaña cambia (Atrás vuelve a la anterior), `replace`
 * si solo cambian los `extra`, `null` si no cambia nada. `vigente` es la pestaña que se ve (ya normalizada por rol); sin ella, la de la URL.
 */
export function planCambioPestana<T extends string>({
  actual,
  destino,
  porDefecto,
  propios = {},
  extra = {},
  vigente,
}: {
  actual: string;
  destino: T;
  porDefecto: T;
  propios?: Partial<Record<T, readonly string[]>>;
  extra?: CambiosUrl;
  vigente?: T;
}): PlanCambioPestana {
  const deLaUrl = new URLSearchParams(actual.startsWith("?") ? actual.slice(1) : actual).get("pestana");
  const desde = vigente ?? ((deLaUrl ?? porDefecto) as T);
  const delDestino = new Set(propios[destino] ?? []);
  const cambios: CambiosUrl = { pestana: destino };
  for (const [pestana, claves] of Object.entries(propios) as [T, readonly string[] | undefined][]) {
    if (pestana === destino) continue;
    for (const clave of claves ?? []) if (!delDestino.has(clave)) cambios[clave] = null;
  }
  Object.assign(cambios, extra);
  const consulta = consultaCon(actual, cambios, { pestana: porDefecto });
  if (desde !== destino) return { consulta, modo: "push" };
  return { consulta, modo: consulta === consultaCon(actual, {}) ? null : "replace" };
}
