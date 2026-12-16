import type { ReactNode } from "react";

export type ChipItem<T extends string> = {
  id: T;
  label: ReactNode;
  /** Conteo opcional que se pinta junto a la etiqueta. */
  conteo?: number;
  /** Nota corta detrás del conteo, dentro de la misma píldora: «7, de todas» (UX 3 §4.2, «Por aprobar por mí»). */
  notaConteo?: string;
};

/**
 * Fila de chips excluyentes (un filtro activo a la vez), controlada desde
 * fuera. Mismo contrato que `Tabs`, pero en forma de píldoras: sirve para
 * filtrar una lista por categoría mostrando cuántos hay en cada una. En el celular y en pantallas táctiles cada chip mide 44 px de alto (`tactil:`).
 */
export function Chips<T extends string>({
  items,
  activo,
  onCambiar,
  etiqueta,
  className = "",
}: {
  items: ChipItem<T>[];
  activo: T;
  onCambiar: (id: T) => void;
  /** Texto accesible del grupo (p. ej. "Filtrar por motivo"). */
  etiqueta?: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={etiqueta} className={`flex flex-wrap gap-1.5 ${className}`}>
      {items.map((c) => {
        const seleccionado = c.id === activo;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={seleccionado}
            onClick={() => onCambiar(c.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11 tactil:px-3.5 ${
              seleccionado
                ? "border-marca bg-marca text-white"
                : "border-borde bg-superficie text-tinta-suave hover:bg-neutro-suave hover:text-tinta"
            }`}
          >
            {c.label}
            {c.conteo !== undefined && (
              <span className={`rounded-full px-1.5 num text-xs ${seleccionado ? "bg-marca-oscura text-white" : "bg-neutro-suave text-tinta"}`}>
                {c.conteo}
                {c.notaConteo && <span className="font-sans">, {c.notaConteo}</span>}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
