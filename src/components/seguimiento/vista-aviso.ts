import { rangoMeses } from "@/components/direccion/formato";
import { formatearNumero } from "@/lib/formato";
import type { ResumenSeguimientoApi } from "@/lib/seguimiento/tipos-api";

/**
 * Aviso «N desvíos del plan sin revisar» fuera de la página del seguimiento (ficha 07i, §4.3): en la cabecera de Proyección de unidades y en Inicio.
 * Puro. Solo se pinta con alertas sin revisar; en cualquier otro estado (todo revisado, sin referencia, ventana vacía, año terminado, no disponible o
 * error de lectura) no pinta nada: nunca rompe la pantalla que lo aloja. Solo lo ven admin y planner (la ruta va con `requirePlanner`).
 */

export const URL_RESUMEN_SEGUIMIENTO = "/api/seguimiento/resumen";
export const ENLACE_SEGUIMIENTO = "/planificacion/seguimiento";

export type VistaAvisoSeguimiento = { tipo: "nada" } | { tipo: "aviso"; texto: string; enlace: string };

/** «oct–nov 2026» (los meses de la ventana son consecutivos y del mismo año). */
export function mesesAviso(meses: readonly string[]): string {
  if (meses.length === 0) return "";
  const a = meses[0].slice(0, 4);
  const b = meses[meses.length - 1].slice(0, 4);
  const desde = Number(meses[0].slice(5, 7));
  const hasta = Number(meses[meses.length - 1].slice(5, 7));
  return a === b ? `${rangoMeses(desde, hasta)} ${a}` : `${rangoMeses(desde, desde)} ${a} a ${rangoMeses(hasta, hasta)} ${b}`;
}

/** «Seguimiento mensual: 3 desvíos del plan sin revisar (1 en rojo) con la venta de oct–nov 2026.» */
export function vistaAvisoSeguimiento(r: ResumenSeguimientoApi | null | undefined): VistaAvisoSeguimiento {
  if (!r || r.estado !== "ok" || !(r.sin_revisar > 0)) return { tipo: "nada" };
  const n = r.sin_revisar;
  const desvios = n === 1 ? "1 desvío del plan sin revisar" : `${formatearNumero(n)} desvíos del plan sin revisar`;
  const meses = mesesAviso(r.meses);
  return {
    tipo: "aviso",
    texto: `Seguimiento mensual: ${desvios} (${formatearNumero(r.rojas_sin_revisar)} en rojo)${meses ? ` con la venta de ${meses}` : ""}.`,
    enlace: ENLACE_SEGUIMIENTO,
  };
}
