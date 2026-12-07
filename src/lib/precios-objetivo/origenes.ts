/**
 * Los cinco orígenes de compra de M15 (docs/modulos/15-precios-objetivo.md, §2.4; decisión 268).
 *
 * La moneda de cada origen es FIJA y vive aquí, no en `parametros_teoricos`: cambiarla cambiaría el significado de los objetivos
 * ya citados en el historial. Perú en soles (compra local); Panamá, USA y Asia en dólares; solo Europa en euros.
 *
 * Constante pura: la usan el servidor, la pantalla y el Excel, en este orden. Un origen nuevo pide columna y migración (§7).
 */

/** Monedas de los orígenes. `PEN` no se convierte (tipo de cambio 1). */
export const MONEDAS_ORIGEN = ["PEN", "USD", "EUR"] as const;
export type MonedaOrigen = (typeof MONEDAS_ORIGEN)[number];

/** Columnas de factor de `parametros_teoricos`, una por origen. */
export type ColumnaFactor = "factor_peru" | "factor_panama" | "factor_usa" | "factor_europa" | "factor_asia";

export type Origen = {
  /** Clave estable (la del mapa `paises_origen` de la E2). */
  clave: "peru" | "panama" | "usa" | "europa" | "asia";
  /** Nombre en pantalla. */
  nombre: string;
  moneda: MonedaOrigen;
  /** Columna de `parametros_teoricos` con el factor de importación del origen. */
  columnaFactor: ColumnaFactor;
  /** Prefijo de las columnas calculadas del Excel: `<prefijo>_MAX` y `<prefijo>_MIN` (§4.2). */
  prefijoExcel: string;
};

export const ORIGENES = [
  { clave: "peru", nombre: "Perú", moneda: "PEN", columnaFactor: "factor_peru", prefijoExcel: "PERU_PEN" },
  { clave: "panama", nombre: "Panamá", moneda: "USD", columnaFactor: "factor_panama", prefijoExcel: "PANAMA_USD" },
  { clave: "usa", nombre: "USA", moneda: "USD", columnaFactor: "factor_usa", prefijoExcel: "USA_USD" },
  { clave: "europa", nombre: "Europa", moneda: "EUR", columnaFactor: "factor_europa", prefijoExcel: "EUROPA_EUR" },
  { clave: "asia", nombre: "Asia", moneda: "USD", columnaFactor: "factor_asia", prefijoExcel: "ASIA_USD" },
] as const satisfies readonly Origen[];

export type ClaveOrigen = Origen["clave"];

/** Las cinco claves, en el orden de `ORIGENES`. */
export const CLAVES_ORIGEN: readonly ClaveOrigen[] = ORIGENES.map((o) => o.clave);

/** Símbolo de cada moneda en pantalla (`S/ 33.86`, `US$ 7.74`, `€ 6.35`). */
export const SIMBOLO_MONEDA: Record<MonedaOrigen, string> = { PEN: "S/", USD: "US$", EUR: "€" };

export function esClaveOrigen(valor: unknown): valor is ClaveOrigen {
  return typeof valor === "string" && (CLAVES_ORIGEN as readonly string[]).includes(valor);
}

export function origenPorClave(clave: ClaveOrigen): Origen {
  const o = ORIGENES.find((x) => x.clave === clave);
  if (!o) throw new Error(`Origen desconocido: ${clave}`);
  return o;
}
