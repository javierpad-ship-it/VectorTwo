/**
 * Casilla con los tokens del kit; `indeterminado` para la cabecera de una selección parcial.
 *
 * Objetivo de toque (informe UX · M11): en el celular y en pantallas táctiles (`tactil:`) la casilla se ve un poco mayor (20 px) y la envuelve
 * un área de 44 × 44 px (relleno con margen negativo del mismo tamaño, así que no mueve nada alrededor) que también marca y desmarca. Con
 * ratón en escritorio el área no existe y la casilla mide 16 px, como siempre. El envoltorio es un `<span>` y no un `<label>` porque muchas
 * casillas ya van dentro de una etiqueta: al tocar el área se cancela el clic para que esa etiqueta no la vuelva a alternar.
 */
export function Checkbox({
  checked,
  indeterminado = false,
  disabled,
  onChange,
  label,
  className = "",
}: {
  checked: boolean;
  indeterminado?: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  /** Texto accesible (la casilla no lleva etiqueta visible). */
  label: string;
  className?: string;
}) {
  return (
    <span
      data-area-casilla
      onClick={(e) => {
        // Solo el área de alrededor: el clic en la propia casilla lo maneja el navegador.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!disabled) onChange(!checked);
      }}
      className={`inline-flex shrink-0 items-center justify-center tactil:-m-3 tactil:p-3 ${disabled ? "" : "tactil:cursor-pointer"}`}
    >
      <input
        type="checkbox"
        ref={(el) => {
          if (el) el.indeterminate = indeterminado && !checked;
        }}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={label}
        className={`h-4 w-4 rounded border-borde accent-marca disabled:cursor-not-allowed disabled:opacity-50 tactil:h-5 tactil:w-5 ${className}`}
      />
    </span>
  );
}
