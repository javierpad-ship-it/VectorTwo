import type { BloqueMenu } from "@/lib/nav";

/**
 * Iconos del menú lateral (UX 8). El proyecto no tiene librería de iconos y el rediseño no suma dependencias: son trazos SVG en línea, de 18 px,
 * con trazo de 1,7 y `currentColor`, así toman la tinta del bloque. Siempre decorativos (`aria-hidden`): el nombre lo da el texto de al lado.
 */
const TRAZOS: Record<BloqueMenu, string[]> = {
  // Inicio: casa.
  general: ["m3 10 9-7 9 7v10H3z", "M9 20v-7h6v7"],
  // Compras: bolsa de compras.
  compras: ["M6 7h12a1 1 0 0 1 1 1l-1 12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 8a1 1 0 0 1 1-1z", "M8 7V6a4 4 0 0 1 8 0v1"],
  // Planificación: calendario con visto.
  planificacion: ["M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z", "M7 3v4m10-4v4M3 10h18", "m9 15 2 2 4-4"],
  // Maestros: base de datos.
  maestros: ["M4 5c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z", "M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5", "M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"],
  // Administración: engranaje.
  administracion: [
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    "M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  ],
};

function Svg({ trazos, className }: { trazos: string[]; className: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {trazos.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Icono de un bloque del menú (General = Inicio). */
export function IconoBloque({ bloque, className = "h-[18px] w-[18px] shrink-0" }: { bloque: BloqueMenu; className?: string }) {
  return <Svg trazos={TRAZOS[bloque]} className={className} />;
}

/** SEG 1 (§4.1): «Mi cuenta», una persona (cabeza y hombros). Mismo tamaño y trazo que los iconos de los bloques; decorativo. */
export function IconoCuenta({ className = "h-[18px] w-[18px] shrink-0" }: { className?: string }) {
  return <Svg trazos={["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"]} className={className} />;
}

/** Chevrón de plegar y desplegar: apunta abajo abierto y gira a la derecha plegado. */
export function IconoChevron({ abierto }: { abierto: boolean }) {
  return (
    <Svg
      trazos={["m7 10 5 5 5-5"]}
      className={`ml-auto h-4 w-4 shrink-0 transition-transform duration-[230ms] ease-out motion-reduce:transition-none ${abierto ? "" : "-rotate-90"}`}
    />
  );
}
