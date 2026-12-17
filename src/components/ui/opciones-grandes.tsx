import type { ReactNode } from "react";
import Link from "next/link";

const CLASES_OPCION =
  "flex w-full min-w-0 flex-col items-start gap-0.5 rounded-lg border border-borde bg-superficie px-4 py-3 text-left transition-colors hover:border-marca hover:bg-marca-suave/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-borde disabled:hover:bg-superficie tactil:min-h-11";

/**
 * Opciones grandes para elegir qué hacer o cómo hacerlo dentro de un diálogo (08m, decisión 536): el kit no tiene menú desplegable y, en
 * una tarjeta que es un enlace, un menú complica el foco, Escape y el lector de pantalla. Cada opción es un objetivo de toque ancho (mínimo
 * 44 px de alto), con su título y una línea que explica qué pasa.
 *
 *  - `OpcionGrande`: un botón. Deshabilitada, dice por qué (`razon`) debajo, a la vista (en el celular un `title` no se ve).
 *  - `OpcionGrandeEnlace`: lo mismo, pero lleva a otra pantalla (un enlace, no un botón).
 *  - `TarjetaRadio`: una tarjeta de radio de un grupo (`name`), para una pregunta obligatoria con pocas respuestas.
 */
export function OpcionGrande({
  titulo,
  descripcion,
  onClick,
  deshabilitada = false,
  razon,
}: {
  titulo: string;
  descripcion?: ReactNode;
  onClick: () => void;
  deshabilitada?: boolean;
  /** Por qué no se puede (solo con `deshabilitada`). */
  razon?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={deshabilitada}
      className={CLASES_OPCION}
    >
      <span className="text-sm font-semibold text-tinta">{titulo}</span>
      {descripcion && <span className="text-xs text-tinta-suave">{descripcion}</span>}
      {deshabilitada && razon && <span className="text-xs font-medium text-alerta">{razon}</span>}
    </button>
  );
}

export function OpcionGrandeEnlace({ titulo, descripcion, href }: { titulo: string; descripcion?: ReactNode; href: string }) {
  return (
    <Link href={href} className={CLASES_OPCION}>
      <span className="text-sm font-semibold text-tinta">{titulo}</span>
      {descripcion && <span className="text-xs text-tinta-suave">{descripcion}</span>}
    </Link>
  );
}

export function TarjetaRadio({
  name,
  valor,
  elegido,
  onElegir,
  titulo,
  descripcion,
  disabled = false,
}: {
  name: string;
  valor: string;
  elegido: boolean;
  onElegir: (valor: string) => void;
  titulo: string;
  descripcion?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-colors tactil:min-h-11 ${elegido ? "border-marca bg-marca-suave/60" : "border-borde bg-superficie hover:border-marca"} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
    >
      <input type="radio" name={name} value={valor} checked={elegido} onChange={() => onElegir(valor)} disabled={disabled} className="mt-0.5 h-4 w-4 shrink-0 accent-marca tactil:h-5 tactil:w-5" />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-tinta">{titulo}</span>
        {descripcion && <span className="block text-xs text-tinta-suave">{descripcion}</span>}
      </span>
    </label>
  );
}
