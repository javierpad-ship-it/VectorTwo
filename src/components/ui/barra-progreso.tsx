/**
 * Barra de avance accesible del kit (`role="progressbar"`).
 *
 * - Con `porcentaje` (0–100) es determinada: `aria-valuenow` con el valor redondeado y el ancho proporcional.
 * - Con `porcentaje = null` es indeterminada (todavía no se sabe cuánto falta): sin `aria-valuenow`, como pide ARIA, y un tramo que se
 *   desliza. Con movimiento reducido (`prefers-reduced-motion`) no se desliza: queda la barra entera en tono suave.
 * - `tono = "claro"` para ponerla sobre un fondo de color (p. ej. `bg-marca-suave`): el riel es blanco en vez de gris.
 *
 * Solo tokens del tema (`bg-marca`, `bg-neutro-suave`, `bg-superficie`). La animación `barra-indeterminada` está en `globals.css`.
 */
export function BarraProgreso({
  porcentaje,
  etiqueta,
  textoValor,
  tono = "normal",
  className = "",
}: {
  porcentaje: number | null;
  etiqueta: string;
  /** `aria-valuetext`: el avance dicho en palabras (p. ej. «Leyendo la venta: 7 de 20»). Solo con barra determinada. */
  textoValor?: string;
  tono?: "normal" | "claro";
  className?: string;
}) {
  const riel = tono === "claro" ? "bg-superficie" : "bg-neutro-suave";
  if (porcentaje === null) {
    return (
      <div role="progressbar" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={100} aria-busy="true" className={`relative h-2.5 w-full overflow-hidden rounded-full ${riel} ${className}`}>
        <div
          data-indeterminada=""
          className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-marca motion-safe:animate-barra-indeterminada motion-reduce:w-full motion-reduce:opacity-40"
        />
      </div>
    );
  }
  const pct = Math.max(0, Math.min(100, Math.round(porcentaje)));
  return (
    <div
      role="progressbar"
      aria-label={etiqueta}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={textoValor}
      className={`h-2.5 w-full overflow-hidden rounded-full ${riel} ${className}`}
    >
      <div className="h-full rounded-full bg-marca motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}
