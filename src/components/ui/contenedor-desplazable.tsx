"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CLASE_FOCO_DESPLAZABLE, propsDesplazable } from "./tabla-fija";

/** Clases del contenedor de `DataTable` sin encabezado fijo: las de siempre (el marcado del servidor no cambia). */
export const CLASE_CONTENEDOR_DESPLAZABLE = "overflow-x-auto rounded-lg border border-borde";

/** Lo que `vigilarDesborde` lee del contenedor (un `HTMLElement` en la app; un objeto simulado en las pruebas). */
export type ContenedorMedible = Pick<HTMLElement, "scrollWidth" | "clientWidth" | "querySelector">;

/** El constructor de `ResizeObserver` (o uno simulado). */
export type ConstructorObservador = new (alCambiar: ResizeObserverCallback) => Pick<ResizeObserver, "observe" | "disconnect">;

/**
 * Vigila si el contenido del contenedor desborda en horizontal y avisa con `alCambiar(desborda)` en cada medida. Observa el contenedor **y su
 * primera `<table>`** (patrón `observar()` + `WeakSet` de `useContenedorFijo`): el contenedor es `w-full`, así que cuando llegan las filas o
 * cambian los filtros la tabla se ensancha sin que el contenedor cambie de tamaño. Una tabla nueva se suma en la medida siguiente.
 * Sin `ResizeObserver` no hace nada (devuelve `null`) y quien llama mide por su cuenta. Devuelve la función que deja de observar.
 * 08l (QA 5): también un `<svg>` (el gráfico de Necesidades a 375 px), que se ensancha con los meses de la ventana igual que una tabla.
 */
export function vigilarDesborde(
  contenedor: ContenedorMedible,
  alCambiar: (desborda: boolean) => void,
  Observador: ConstructorObservador | undefined = typeof ResizeObserver === "function" ? ResizeObserver : undefined,
): (() => void) | null {
  if (!Observador) return null;
  const observador = new Observador(() => medir());
  // Volver a observar un elemento ya observado dispara otra notificación: se lleva la cuenta para no entrar en bucle.
  const observados = new WeakSet<Element>();
  const observar = (el: Element | null) => {
    if (!el || observados.has(el)) return;
    observados.add(el);
    observador.observe(el);
  };
  function medir() {
    observar(contenedor.querySelector("table, svg"));
    alCambiar(contenedor.scrollWidth > contenedor.clientWidth);
  }
  observar(contenedor as Element);
  observar(contenedor.querySelector("table, svg"));
  return () => observador.disconnect();
}

/**
 * UX 10 · B5 (decisión 503): el contenedor de `DataTable` **sin** encabezado fijo, hermano de `ContenedorFijo` para que `DataTable` siga sin
 * `"use client"`. Solo si la tabla desborda se vuelve una región con nombre que recibe el foco (para desplazarla con las flechas) y suma las
 * clases de foco. Antes de hidratar (y sin desborde) el marcado es el de siempre, sin `tabIndex`: una tabla que cabe no añade una parada.
 */
export function ContenedorDesplazable({
  etiqueta,
  clase = CLASE_CONTENEDOR_DESPLAZABLE,
  children,
}: {
  etiqueta?: string;
  /** Clases del contenedor (por defecto, las de la tabla: con borde). Un gráfico dentro de una tarjeta lo usa sin borde. */
  clase?: string;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [desborda, setDesborda] = useState(false);

  useEffect(() => {
    const contenedor = ref.current;
    if (!contenedor || typeof window === "undefined") return;
    const dejar = vigilarDesborde(contenedor, setDesborda);
    if (dejar) return dejar;
    // Sin `ResizeObserver`: se mide en un cuadro aparte (no dentro del cuerpo del efecto) y al cambiar el tamaño de la ventana.
    const medir = () => setDesborda(contenedor.scrollWidth > contenedor.clientWidth);
    const id = requestAnimationFrame(medir);
    window.addEventListener("resize", medir);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("resize", medir);
    };
  }, []);

  return (
    <div ref={ref} className={desborda ? `${clase} ${CLASE_FOCO_DESPLAZABLE}` : clase} {...propsDesplazable(desborda, etiqueta)}>
      {children}
    </div>
  );
}
