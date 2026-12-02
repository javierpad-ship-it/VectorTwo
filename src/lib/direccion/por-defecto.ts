import { hastaPorDefecto } from "@/lib/curvas/anios";
import { planHorizonte } from "@/lib/flujo/filas";

/**
 * La proyección cerrada que usa Compras, con la MISMA regla que M8 (`src/lib/flujo/servicio.ts`): `k' = hastaPorDefecto(publicados, hoy)` y
 * `planHorizonte(k', años con cerrada).anio_cerrada`; de ese año, la primera cerrada de la lista (la lista viene de la más reciente a la más antigua).
 * En enero, antes del primer cierre del año, es la cerrada del año anterior (R22). Pura: la comparten el tablero de dirección (M14) y el seguimiento
 * mensual (07i, D1), para que las dos pantallas abran siempre la misma.
 */
export function proyeccionQueUsaCompras<P extends { estado: string; anio_en_curso: number }>(
  proyecciones: readonly P[],
  publicados: Iterable<string>,
  hoy: string
): { ultimoPublicado: string | null; usaCompras: P | null } {
  const ultimoPublicado = hastaPorDefecto(publicados, hoy);
  const cerradas = proyecciones.filter((p) => p.estado === "cerrada");
  const plan = ultimoPublicado === null ? null : planHorizonte(ultimoPublicado, cerradas.map((p) => p.anio_en_curso));
  const usaCompras = plan ? (cerradas.find((p) => p.anio_en_curso === plan.anio_cerrada) ?? null) : null;
  return { ultimoPublicado, usaCompras };
}
