/**
 * Casilla con los tokens del kit; `indeterminado` para la cabecera de una selección parcial.
 *
 * Objetivo de toque (informe UX · M11): en el celular y en pantallas táctiles (`tactil:`) la casilla se ve un poco mayor (20 px) y la envuelve
 * un área de 44 × 44 px (relleno con margen negativo del mismo tamaño, así que no mueve nada alrededor) que también marca y desmarca. Con
 * ratón en escritorio el área no existe y la casilla mide 16 px, como siempre. El envoltorio es un `<span>` y no un `<label>` porque muchas
 * casillas ya van dentro de una etiqueta: al tocar el área se cancela el clic para que esa etiqueta no la vuelva a alternar.
 *
 * `areaTactil={false}` (QA de UX 9): sin esa área, para casillas dentro de un `<label>` que ya mide 44 px y hace de objetivo de toque. En una
 * fila de casillas con rótulo, el área de 44 px sobresale del `<label>` hacia el hueco con la vecina y el ajuste de toque del navegador puede
 * desviar el toque a la otra etiqueta.
 */
export function Checkbox({
  checked,
  indeterminado = false,
  disabled,
  onChange,
  label,
  areaTactil = true,
  className = "",
}: {
  checked: boolean;
  indeterminado?: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  /** Texto accesible (la casilla no lleva etiqueta visible). */
  label: string;
  /** El área de 44 × 44 px en táctil (por defecto). `false` cuando el `<label>` que la envuelve ya es el objetivo de toque. */
  areaTactil?: boolean;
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
      className={["inline-flex shrink-0 items-center justify-center", areaTactil ? "tactil:-m-3 tactil:p-3" : "", disabled ? "" : "tactil:cursor-pointer"].filter(Boolean).join(" ")}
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
