import { avanceAcumulado } from "@/lib/proyeccion/cierre";
import { avancePropio, mesesCompletos, RAMPA_PLANA, rampaMensual, sumaCurva } from "@/lib/proyeccion/tiendas-nuevas";
import { MESES_MIN_AVANCE } from "@/lib/proyeccion/tipos-api";

/**
 * Ritmo por estacionalidad (ficha 07i, §5.2, B1, [P1]): EXACTAMENTE la cuenta con que M7 propuso el cierre, reutilizando sus funciones puras (nada se
 * copia de M7):
 *
 *   A_f     = [Σ_{m≤k} max(0, meses_f[m]) / φ_m] ÷ [Σ_{m≤k} c_m · r_m]     (`avancePropio`; con r = 1 es T' = V'/C_k de la regla 8)
 *   ritmo_f = A_f × Σ_{m∈W} c_m · r_m · φ_m                              (`sumaCurva`)
 *   resto_f = A_f × Σ_{m>max(W)} c_m · r_m · φ_m
 *
 * `r = 1` en las filas base y la rampa de la tienda (`rampaMensual` con la `fecha_usada` y la `rampa` de `proyeccion_tiendas` de la referencia) en las
 * de tienda. Puro.
 */

/** Filas base: `RAMPA_PLANA`; filas de tienda: `rampaMensual(fecha_usada, rampa, anio)` de la referencia (sin fecha, plana). */
export function rampaDeFila(f: { tienda_id: string | null }, tienda: { fecha_usada: string | null; rampa: readonly number[] } | null, anio: number): readonly number[] {
  if (f.tienda_id === null || tienda === null || !tienda.fecha_usada) return RAMPA_PLANA;
  return rampaMensual(tienda.fecha_usada, tienda.rampa.length > 0 ? tienda.rampa : [1], anio);
}

/**
 * §5.2 (M2, M3): ¿la fila tiene ritmo? No lo tiene (y aporta su plan como ritmo):
 *   - curva nula, o `Σ_{m≤k} c_m · r_m = 0`;
 *   - fila base con `C_k = avanceAcumulado(c, k) < umbral_avance` de la referencia (donde M7 dejó de usar el avance);
 *   - fila de tienda del bloque `cierres`;
 *   - fila de tienda del bloque `nuevas` con `mesesCompletos(fecha_usada, Y, k) < MESES_MIN_AVANCE` (la condición con que M7 elige `avance_propio` o
 *     `apertura`), sea `nuevas_anterior` o `aperturas`; sin `fecha_usada`, tampoco.
 */
export function conRitmo(a: {
  tienda_id: string | null;
  bloque: string;
  curva: readonly number[] | null;
  k: number;
  umbralAvance: number;
  fechaUsada: string | null;
  rampa: readonly number[];
  anio: number;
}): boolean {
  if (a.curva === null || a.k < 1) return false;
  if (!(sumaCurva(a.curva, a.rampa, null, 0, a.k) > 0)) return false;
  if (a.tienda_id === null) return avanceAcumulado(a.curva, a.k) >= a.umbralAvance;
  if (a.bloque === "cierres") return false;
  if (a.bloque === "nuevas") return a.fechaUsada !== null && mesesCompletos(a.fechaUsada, a.anio, a.k) >= MESES_MIN_AVANCE;
  return true;
}

/**
 * El ritmo de la ventana y el resto del año (después de `max(W)`) de una fila con ritmo. `mesesIdx` son los meses de la ventana (consecutivos desde
 * `k+1`); vacía → ritmo 0 y el resto es todo lo que queda después de `k`.
 */
export function ritmoFila(a: {
  meses: readonly number[];
  k: number;
  curva: readonly number[];
  rampa: readonly number[];
  phi: readonly number[];
  mesesIdx: readonly number[];
}): { ritmo: number; resto: number } {
  const propio = avancePropio({ serie: a.meses, k: a.k, curva: a.curva, rampa: a.rampa, factoresMes: a.phi });
  if (propio.A === null) return { ritmo: 0, resto: 0 };
  const hasta = a.mesesIdx.length > 0 ? Math.max(...a.mesesIdx) : a.k;
  return { ritmo: propio.A * sumaCurva(a.curva, a.rampa, a.phi, a.k, hasta), resto: propio.A * sumaCurva(a.curva, a.rampa, a.phi, hasta, 12) };
}
