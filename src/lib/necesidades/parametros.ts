import type { Mes } from "@/lib/compras/tipos";
import { diferenciaMeses, sumarMes } from "@/lib/flujo/filas";
import type { BaseVenta } from "./tipos-api";

/**
 * Predeterminados y ventana de Necesidades de compra (ficha 08l, §2.3, §3.2 y R24). Puro y sin reloj: el mes actual de Lima entra como
 * parámetro (`NecesidadesApi.mes_actual`). Lo usan el servidor (la semilla) y el navegador (offsets → meses, ajuste al horizonte e índices).
 */

/** Los valores de un predeterminado que dan forma al cálculo (sin versión ni autor). */
export type ValoresPredeterminados = {
  objetivo: number;
  reposicion: number;
  desde_offset: number;
  hasta_offset: number;
  lead_meses: number;
  base_venta: BaseVenta;
  /** 08l2: fines de temporada (meses 1–12) e IMI objetivo fuera de temporada. */
  fin_verano: number;
  fin_invierno: number;
  objetivo_fuera: number;
};

/**
 * La semilla de la 0061 (versión 1, «Sistema»): objetivo 6, reposición 3 y offsets 1, 7 y 2; con la 0063, fines 4 y 9 y objetivo fuera 5. En diciembre da enero a julio del año siguiente
 * con primer mes febrero; en enero, febrero a agosto con marzo (Q8). El servidor la usa solo si la tabla todavía no tiene filas.
 */
export const SEMILLA_PREDETERMINADOS: ValoresPredeterminados = {
  objetivo: 6,
  reposicion: 3,
  desde_offset: 1,
  hasta_offset: 7,
  lead_meses: 2,
  base_venta: "decidido_o_propuesto",
  // 08l2 (0063): el default de las columnas nuevas, que toman también las versiones ya guardadas.
  fin_verano: 4,
  fin_invierno: 9,
  objetivo_fuera: 5,
};

/** La ventana en meses absolutos: primer y último mes, y el primer mes en que se puede sugerir. */
export type Ventana = { desde: Mes; hasta: Mes; primer_mes: Mes };

/** Offsets → meses, contados desde el mes actual de Lima (R24). */
export function ventanaDeOffsets(mesActual: Mes, p: Pick<ValoresPredeterminados, "desde_offset" | "hasta_offset" | "lead_meses">): Ventana {
  return { desde: sumarMes(mesActual, p.desde_offset), hasta: sumarMes(mesActual, p.hasta_offset), primer_mes: sumarMes(mesActual, p.lead_meses) };
}

const maxMes = (a: Mes, b: Mes): Mes => (a > b ? a : b);
const minMes = (a: Mes, b: Mes): Mes => (a < b ? a : b);

/**
 * Ajusta una ventana al horizonte del Flujo `[k'+1, H]` (§3.2): recorta «desde» y «hasta» y lleva el primer mes dentro de `[k'+1, hasta]`.
 * `null` si la ventana queda vacía (toda fuera del horizonte o con «desde» posterior a «hasta»). `ajustada` dice si algo cambió.
 */
export function ajustarVentana(v: Ventana, horizonte: { desde: Mes; hasta: Mes }): { ventana: Ventana | null; ajustada: boolean } {
  const desde = maxMes(v.desde, horizonte.desde);
  const hasta = minMes(v.hasta, horizonte.hasta);
  if (desde > hasta) return { ventana: null, ajustada: true };
  const primer = minMes(maxMes(v.primer_mes, horizonte.desde), hasta);
  const ventana = { desde, hasta, primer_mes: primer };
  return { ventana, ajustada: desde !== v.desde || hasta !== v.hasta || primer !== v.primer_mes };
}

export type VentanaResuelta = {
  ventana: Ventana;
  /** La ventana pedida se recortó al horizonte (aviso «Ajustamos la ventana a los meses del Flujo»). */
  ajustada: boolean;
  /** La pedida quedó vacía y se usaron los predeterminados ajustados. */
  predeterminada: boolean;
};

/**
 * La ventana con que se calcula (§3.2 y R24): la pedida (la de la URL) ajustada al horizonte; si no hay pedida o queda vacía, la de los
 * predeterminados convertida con `mesActual` y ajustada. Si hasta la predeterminada queda vacía (un horizonte muy atrasado), todo el horizonte
 * con primer mes en su primer mes.
 */
export function resolverVentana(
  pedida: Ventana | null,
  mesActual: Mes,
  predeterminados: Pick<ValoresPredeterminados, "desde_offset" | "hasta_offset" | "lead_meses">,
  horizonte: { desde: Mes; hasta: Mes },
): VentanaResuelta {
  if (pedida !== null) {
    const a = ajustarVentana(pedida, horizonte);
    if (a.ventana) return { ventana: a.ventana, ajustada: a.ajustada, predeterminada: false };
  }
  const d = ajustarVentana(ventanaDeOffsets(mesActual, predeterminados), horizonte);
  if (d.ventana) return { ventana: d.ventana, ajustada: pedida !== null || d.ajustada, predeterminada: pedida !== null };
  return { ventana: { desde: horizonte.desde, hasta: horizonte.hasta, primer_mes: horizonte.desde }, ajustada: true, predeterminada: pedida !== null };
}

/**
 * Los índices de `calcularNecesidad` para una ventana sobre `meses` (`k'+1 … H`; índice 0 = `k'+1`). Los meses no tienen por qué estar dentro
 * de `meses`: el índice sale de la diferencia en meses con el primero.
 */
export function indicesDeVentana(v: Ventana, meses: readonly Mes[]): { iDesde: number; iHasta: number; iPrimer: number } {
  const primero = meses[0] ?? v.desde;
  return { iDesde: diferenciaMeses(primero, v.desde), iHasta: diferenciaMeses(primero, v.hasta), iPrimer: diferenciaMeses(primero, v.primer_mes) };
}
