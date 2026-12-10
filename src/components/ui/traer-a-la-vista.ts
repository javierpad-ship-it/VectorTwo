/**
 * Lleva un elemento a la vista dentro de su contenedor con scroll (p. ej. el cuerpo de un modal en el celular, donde la vista previa o un
 * error quedan fuera de la pantalla). Respeta «reducir movimiento» y no hace nada sin DOM (los renders de prueba en node).
 */
export function traerALaVista(el: Element | null | undefined): void {
  if (!el || typeof el.scrollIntoView !== "function") return;
  const reducir =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({
    block: "nearest",
    behavior: reducir ? "auto" : "smooth",
  });
}
