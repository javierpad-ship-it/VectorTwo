/**
 * UX 10 · B10 (decisión 503): el comportamiento del desplazamiento por programa. `"auto"` (salto) con «reducir movimiento» y `"smooth"` si no.
 * Sin `window` (render de servidor o prueba en node) da `"smooth"`, que no se usa porque sin DOM no hay nada que desplazar.
 */
export function comportamientoDesplazamiento(): ScrollBehavior {
  const reducir =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return reducir ? "auto" : "smooth";
}

/**
 * Lleva un elemento a la vista dentro de su contenedor con scroll (p. ej. el cuerpo de un modal en el celular, donde la vista previa o un
 * error quedan fuera de la pantalla). Respeta «reducir movimiento» y no hace nada sin DOM (los renders de prueba en node). `bloque` es el
 * `block` de `scrollIntoView` (por defecto `"nearest"`).
 */
export function traerALaVista(el: Element | null | undefined, { bloque = "nearest" }: { bloque?: ScrollLogicalPosition } = {}): void {
  if (!el || typeof el.scrollIntoView !== "function") return;
  el.scrollIntoView({ block: bloque, behavior: comportamientoDesplazamiento() });
}
