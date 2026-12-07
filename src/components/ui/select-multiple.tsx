"use client";

import { useEffect, useId, useRef } from "react";
import { clasesControl } from "./form";

export type OpcionSelectMultiple = { id: string; nombre: string; title?: string };

/**
 * Selector de varias opciones con el aspecto de un `Select` (para ir en una grilla de filtros junto a los `Select` de un solo valor): el
 * botón resume lo elegido («Todos», «Borrador, Confirmada» o «3 elegidos») y abre una lista de casillas. Controlado desde fuera; sin nada
 * elegido equivale a «todos». Cierra al pulsar fuera o con Escape. Lleva su propia etiqueta (no va dentro de `Field`: un `<label>` que
 * envuelve casillas las marcaría al pulsar el resumen). Hermano de `ChipsMultiples`, que muestra todas las opciones a la vista.
 */
export function SelectMultiple({
  label,
  opciones,
  valor,
  onCambiar,
  textoTodos = "Todos",
  textoElegidos = (n: number) => `${n} elegidos`,
  className = "",
}: {
  label: string;
  opciones: readonly OpcionSelectMultiple[];
  valor: readonly string[];
  onCambiar: (ids: string[]) => void;
  /** Lo que dice el resumen sin nada elegido. */
  textoTodos?: string;
  /** Resumen con más de dos elegidos. */
  textoElegidos?: (n: number) => string;
  className?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const cerrarFuera = (e: PointerEvent) => {
      const d = ref.current;
      if (d?.open && e.target instanceof Node && !d.contains(e.target)) d.open = false;
    };
    const cerrarConEscape = (e: KeyboardEvent) => {
      const d = ref.current;
      if (!d?.open || e.key !== "Escape") return;
      d.open = false;
      d.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", cerrarFuera);
    document.addEventListener("keydown", cerrarConEscape);
    return () => {
      document.removeEventListener("pointerdown", cerrarFuera);
      document.removeEventListener("keydown", cerrarConEscape);
    };
  }, []);

  const elegidas = opciones.filter((o) => valor.includes(o.id));
  const resumen = elegidas.length === 0 ? textoTodos : elegidas.length <= 2 ? elegidas.map((o) => o.nombre).join(", ") : textoElegidos(elegidas.length);
  const idEtiqueta = `${id}-etiqueta`;
  const idResumen = `${id}-resumen`;

  return (
    <div className={`block ${className}`}>
      <span id={idEtiqueta} className="mb-1 block text-sm font-medium text-tinta">
        {label}
      </span>
      <details ref={ref} className="relative">
        <summary
          aria-labelledby={`${idEtiqueta} ${idResumen}`}
          className={clasesControl("flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden")}
        >
          <span id={idResumen} className={`truncate ${elegidas.length === 0 ? "text-tinta-suave" : ""}`}>
            {resumen}
          </span>
          <span aria-hidden className="text-xs text-tinta-suave">
            ▾
          </span>
        </summary>
        <div role="group" aria-labelledby={idEtiqueta} className="absolute left-0 z-30 mt-1 max-h-72 w-full min-w-48 overflow-y-auto rounded-md border border-borde bg-superficie p-1 shadow-lg">
          {opciones.map((o) => (
            <label key={o.id} title={o.title} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-tinta hover:bg-neutro-suave">
              <input
                type="checkbox"
                checked={valor.includes(o.id)}
                onChange={(e) => onCambiar(e.target.checked ? [...valor, o.id] : valor.filter((v) => v !== o.id))}
                className="h-4 w-4 rounded border-borde accent-marca"
              />
              {o.nombre}
            </label>
          ))}
          {valor.length > 0 && (
            <button type="button" onClick={() => onCambiar([])} className="mt-1 w-full rounded border-t border-borde px-2 py-1.5 text-left text-xs font-medium text-marca-oscura hover:bg-neutro-suave">
              Limpiar selección ({textoTodos.toLowerCase()})
            </button>
          )}
        </div>
      </details>
    </div>
  );
}
