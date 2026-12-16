/**
 * Íconos de la tarjeta de embarque (UX 12). Como los del menú (`iconos-menu.tsx`): sin librería, trazos SVG en línea sobre una rejilla de 24,
 * trazo de 1,7 y `currentColor` (toman el color del mes o la tinta de donde estén). Siempre decorativos (`aria-hidden`): el texto de al lado
 * dice lo mismo.
 */
const TRAZOS = {
  // Caja: el embarque (encabezado).
  caja: ["M12 2.8 20.5 7.4v9.2L12 21.2 3.5 16.6V7.4z", "M3.5 7.4 12 12l8.5-4.6", "M12 12v9.2", "m7.8 5.1 8.4 4.6"],
  // Calendario: «Entra al stock» y «Por mes».
  calendario: ["M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z", "M8 3v4m8-4v4M3 10h18"],
  // Cubos apilados: «Por ingresar» (unidades).
  cubos: [
    "M12 3.5 15.5 5.5v4L12 11.5 8.5 9.5v-4z",
    "M7.5 12 11 14v4l-3.5 2L4 18v-4z",
    "M16.5 12 20 14v4l-3.5 2-3.5-2v-4z",
    "M8.5 5.5 12 7.5l3.5-2M12 7.5v4",
    "M4 14l3.5 2 3.5-2M7.5 16v4",
    "M13 14l3.5 2 3.5-2M16.5 16v4",
  ],
  // Etiqueta: «Por marca o agrupación».
  etiqueta: ["M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.4 7.4a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.4-7.4a1 1 0 0 1-.3-.7z", "M8 8h.01"],
  // Información: el pie con la validación.
  info: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 11v5", "M12 8h.01"],
} as const;

export type IconoTarjeta = keyof typeof TRAZOS;

export function Icono({ nombre, className = "h-5 w-5 shrink-0" }: { nombre: IconoTarjeta; className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} data-icono={nombre}>
      {TRAZOS[nombre].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
