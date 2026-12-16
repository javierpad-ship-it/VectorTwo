import type { ButtonHTMLAttributes } from "react";

export type Variante = "primario" | "secundario" | "peligro" | "fantasma" | "suave";
export type Tamano = "xs" | "sm" | "md";

/**
 * `tactil:min-h-11 tactil:min-w-11`: en el celular y en pantallas táctiles el botón mide al menos 44 px (objetivo de toque, informe UX · M11);
 * con ratón en escritorio se queda en su alto (`xs` 24 px, `sm` 32 px, `md` 40 px). Es `min-h`, no `h`: también sube los botones a los que quien
 * los usa les pone un alto menor. `xs` (24 px, el mínimo de WCAG 2.5.8) es para acciones secundarias en una línea de texto pequeño, como «Más
 * columnas» en el pie de la barra de filtros del Registro (UX 3 §4.3). 08k: con `aria-disabled="true"` (un botón bloqueado que sigue enfocable y
 * explica por qué con `aria-describedby`) se ve igual que deshabilitado.
 */
const base =
  "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11 tactil:min-w-11";

const variantes: Record<Variante, string> = {
  primario: "bg-marca text-white hover:bg-marca-oscura",
  secundario: "border border-borde bg-superficie text-tinta hover:bg-neutro-suave",
  peligro: "border border-alerta/30 bg-alerta-suave text-alerta hover:bg-alerta/15",
  fantasma: "text-tinta-suave hover:bg-neutro-suave hover:text-tinta",
  // UX 7 (§3.2.1, decisión 463): la acción de regreso destacada del recorrido hueco → compra («← Volver al hueco», 08i), con las clases que
  // ya tenía hecha a mano en el Registro.
  suave: "border border-marca/40 bg-marca-suave text-marca-oscura hover:bg-marca-suave/70",
};

const tamanos: Record<Tamano, string> = {
  xs: "h-6 px-2 text-xs",
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
};

/**
 * Las clases de un botón del kit, para un elemento que no es `<button>` pero se ve y se toca igual (p. ej. un enlace `mailto:` que tiene que
 * ser `<a>` para que el navegador abra el programa de correo).
 */
export function clasesBoton({ variante = "primario", tamano = "md", className = "" }: { variante?: Variante; tamano?: Tamano; className?: string } = {}): string {
  return `${base} ${variantes[variante]} ${tamanos[tamano]} ${className}`;
}

export function Button({
  variante = "primario",
  tamano = "md",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tamano?: Tamano }) {
  return <button type={type} className={clasesBoton({ variante, tamano, className })} {...props} />;
}
