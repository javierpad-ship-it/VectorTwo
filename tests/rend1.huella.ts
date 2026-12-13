/**
 * REND 1 · P5: la huella de un valor cacheado, con lo que hay dentro de los `Map` y los `Set` (que `JSON.stringify` deja vacíos), para comparar el
 * valor antes y después de servirlo a todas las rutas.
 */
export function huellaProfunda(valor: unknown): string {
  return JSON.stringify(valor, (_clave, v: unknown) => {
    if (v instanceof Map) return { __map: [...v.entries()] };
    if (v instanceof Set) return { __set: [...v.values()] };
    return v;
  });
}

/** `true` si el valor y todo lo que cuelga de él (incluidos los valores de un `Map` y los elementos de un `Set`) está congelado. */
export function congeladoEnProfundidad(valor: unknown, vistos = new Set<unknown>()): boolean {
  if (valor === null || typeof valor !== "object" || vistos.has(valor)) return true;
  vistos.add(valor);
  if (!Object.isFrozen(valor)) return false;
  const hijos: unknown[] = valor instanceof Map ? [...valor.values()] : valor instanceof Set ? [...valor.values()] : Object.values(valor as Record<string, unknown>);
  return hijos.every((h) => congeladoEnProfundidad(h, vistos));
}
