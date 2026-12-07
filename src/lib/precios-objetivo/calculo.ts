import { ORIGENES, type ClaveOrigen, type MonedaOrigen } from "./origenes";
import type { ParametrosTeoricosApi } from "./tipos-api";

/**
 * Cálculo de los precios objetivo de compra de M15 (docs/modulos/15-precios-objetivo.md, §2.4; decisión 264). Lógica pura,
 * compartida por el servidor, la pantalla (vista previa y tabla) y el Excel. Los objetivos NUNCA se guardan (decisión 265).
 *
 *   objetivo_o = PVP ÷ g ÷ marcaje ÷ factor_o ÷ TC(moneda_o),   g = 1 + igv_pct / 100,   TC(PEN) = 1
 *
 * Ningún paso intermedio se redondea; cada resultado se redondea a 2 decimales, mitad hacia arriba, al final.
 */

/** Decimales con que se muestran, exportan y comparan los objetivos. */
export const DECIMALES_OBJETIVO = 2;

/** Lo que el cálculo necesita de una versión de parámetros. */
export type ParametrosCalculo = Pick<
  ParametrosTeoricosApi,
  "factor_peru" | "factor_panama" | "factor_usa" | "factor_europa" | "factor_asia" | "tipo_cambio_usd" | "tipo_cambio_eur" | "igv_pct"
>;

/** Lo que el cálculo necesita de una definición (PVP con IGV, en soles). */
export type DefinicionCalculo = { pvp_maximo: number; pvp_minimo: number; marcaje: number };

/** Objetivo de un origen. `max_con_igv` y `min_con_igv` solo tienen valor en Perú (compra local; el IGV es crédito fiscal). */
export type ObjetivoOrigen = {
  clave: ClaveOrigen;
  nombre: string;
  moneda: MonedaOrigen;
  max: number;
  min: number;
  max_con_igv: number | null;
  min_con_igv: number | null;
};

/** Desplaza la coma decimal `e` posiciones sobre la representación exacta del número (sin multiplicar en coma flotante). */
function desplazarComa(n: number, e: number): number {
  const [mantisa, exponente] = String(n).split("e");
  return Number(`${mantisa}e${Number(exponente ?? 0) + e}`);
}

/**
 * Redondeo a `decimales` posiciones, mitad hacia arriba (en valor absoluto: los negativos, simétricos), sin el error de coma flotante
 * de `Math.round(n × 100) ÷ 100`: `redondearMitadArriba(1.005, 2)` = 1.01 y `redondearMitadArriba(2.4999999, 3)` = 2.5.
 * Trabaja sobre la representación decimal más corta del número (la de `String(n)`), en notación exponencial.
 * Un valor no finito se devuelve tal cual.
 */
export function redondearMitadArriba(n: number, decimales: number): number {
  if (!Number.isInteger(decimales) || decimales < 0 || decimales > 15) throw new RangeError("Los decimales deben ser un entero entre 0 y 15.");
  if (!Number.isFinite(n)) return n;
  const absoluto = desplazarComa(Math.round(desplazarComa(Math.abs(n), decimales)), -decimales);
  if (absoluto === 0) return 0;
  return n < 0 ? -absoluto : absoluto;
}

/** Soles por unidad de la moneda del origen: 1 para PEN; `tipo_cambio_usd` o `tipo_cambio_eur` para el resto (R2). */
export function tipoCambioDe(moneda: MonedaOrigen, p: Pick<ParametrosCalculo, "tipo_cambio_usd" | "tipo_cambio_eur">): number {
  switch (moneda) {
    case "PEN":
      return 1;
    case "USD":
      return p.tipo_cambio_usd;
    case "EUR":
      return p.tipo_cambio_eur;
  }
}

/** `g = 1 + igv_pct / 100` (el IGV se guarda como 18, no 0,18). */
export function factorIgv(igvPct: number): number {
  return 1 + igvPct / 100;
}

/** Objetivo SIN redondear de un PVP en un origen: PVP ÷ g ÷ marcaje ÷ factor ÷ TC. */
export function objetivoSinRedondear(pvp: number, marcaje: number, factor: number, tipoCambio: number, igvPct: number): number {
  return pvp / factorIgv(igvPct) / marcaje / factor / tipoCambio;
}

/** Objetivo de un PVP en un origen, redondeado a 2 decimales al final. Sirve también para la alerta de la E2 y para casos a mano. */
export function objetivoUnitario(pvp: number, marcaje: number, factor: number, tipoCambio: number, igvPct: number): number {
  return redondearMitadArriba(objetivoSinRedondear(pvp, marcaje, factor, tipoCambio, igvPct), DECIMALES_OBJETIVO);
}

/**
 * Los objetivos máximo (con `pvp_maximo`) y mínimo (con `pvp_minimo`) de una definición en los cinco orígenes, en el orden de
 * `ORIGENES` (R1). En Perú, además, el objetivo con IGV (el objetivo sin redondear × g, redondeado al final), como referencia para
 * la factura del proveedor local.
 */
export function calcularObjetivos(def: DefinicionCalculo, p: ParametrosCalculo): ObjetivoOrigen[] {
  const g = factorIgv(p.igv_pct);
  return ORIGENES.map((o) => {
    const factor = p[o.columnaFactor];
    const tc = tipoCambioDe(o.moneda, p);
    const max = objetivoSinRedondear(def.pvp_maximo, def.marcaje, factor, tc, p.igv_pct);
    const min = objetivoSinRedondear(def.pvp_minimo, def.marcaje, factor, tc, p.igv_pct);
    const local = o.moneda === "PEN";
    return {
      clave: o.clave,
      nombre: o.nombre,
      moneda: o.moneda,
      max: redondearMitadArriba(max, DECIMALES_OBJETIVO),
      min: redondearMitadArriba(min, DECIMALES_OBJETIVO),
      max_con_igv: local ? redondearMitadArriba(max * g, DECIMALES_OBJETIVO) : null,
      min_con_igv: local ? redondearMitadArriba(min * g, DECIMALES_OBJETIVO) : null,
    };
  });
}

/** CV esperado en % (1 ÷ marcaje × 100), sin redondear: con marcaje 2,5 es 40. Es el inverso del marcaje, como el CV de COTV y 08c R19. */
export function cvEsperadoPct(marcaje: number): number {
  return 100 / marcaje;
}

/** Aviso que nunca bloquea (R5): con marcaje < 1, el PVP sin IGV no cubre el costo puesto. */
export const MENSAJE_MARCAJE_BAJO = "El marcaje es menor que 1: el PVP sin IGV no cubre el costo puesto.";

export function marcajeBajo(marcaje: number): boolean {
  return marcaje < 1;
}
