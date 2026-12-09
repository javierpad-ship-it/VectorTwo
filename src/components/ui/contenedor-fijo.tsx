"use client";

import type { ReactNode } from "react";
import { propsContenedorFijo } from "./tabla-fija";
import { useContenedorFijo } from "./use-contenedor-fijo";

/**
 * Contenedor fijo de `DataTable` con `encabezadoFijo` (UX 5 §3.1.2 *(QA)*): la región con nombre que desplaza, con `useContenedorFijo`
 * (`scroll-padding` medido y desplazamiento al enfocar). Va aparte para que `DataTable` siga sin `"use client"` y la puedan pintar módulos
 * sin directiva; este componente solo recibe texto y los hijos.
 */
export function ContenedorFijo({ className, etiqueta, children }: { className: string; etiqueta: string; children?: ReactNode }) {
  const { ref, onFocus } = useContenedorFijo<HTMLDivElement>();
  return (
    <div ref={ref} onFocus={onFocus} className={className} {...propsContenedorFijo(etiqueta)}>
      {children}
    </div>
  );
}
