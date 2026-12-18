import type { ReactNode } from "react";

/**
 * `aviso`: ámbar (advertencia que no es un error), con los tokens `aviso` y `aviso-suave` de `Alert`; texto en tinta para que se lea.
 * `mes-claro` (08o): el tono claro del mes de la tarjeta donde va (`--mes-claro`, por `data-color-mes`; fuera de una tarjeta, el de la
 * marca), con texto en tinta (≥ 10,8:1) y el borde en el color del mes: la insignia «Sin OC emitida».
 */
export type TonoBadge = "marca" | "exito" | "alerta" | "aviso" | "neutro" | "mes-claro";

const tonos: Record<TonoBadge, string> = {
  marca: "bg-marca-suave text-marca-oscura",
  exito: "bg-exito-suave text-exito",
  alerta: "bg-alerta-suave text-alerta",
  aviso: "bg-aviso-suave text-tinta ring-1 ring-inset ring-aviso/50",
  neutro: "bg-neutro-suave text-tinta-suave",
  "mes-claro": "bg-mes-claro text-tinta ring-1 ring-inset ring-mes/50",
};

/** Fondo y texto arbitrarios (p. ej. el color de una agrupación); sustituye al `tono`. */
export type ColorBadge = { fondo: string; texto: string };

export function Badge({ tono = "neutro", color, children }: { tono?: TonoBadge; color?: ColorBadge | null; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${color ? "" : tonos[tono]}`}
      style={color ? { backgroundColor: color.fondo, color: color.texto } : undefined}
    >
      {children}
    </span>
  );
}
