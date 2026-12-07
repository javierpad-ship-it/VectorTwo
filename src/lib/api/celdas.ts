import { z } from "zod";
import { redondearMitadArriba } from "@/lib/precios-objetivo/calculo";

/**
 * Topes de longitud por celda para los importadores masivos. El cliente manda
 * hasta 10 000 filas; sin tope por celda, una sola celda de varios megabytes
 * cabe dentro del límite del cuerpo y se la comen las funciones de parseo.
 * 300 caracteres sobra para cualquier nombre legítimo (los de dominio son más
 * cortos y las reglas de cada importador los siguen validando por fila); las
 * notas y descripciones admiten 1 000.
 */
export const MAX_CELDA = 300;
export const MAX_CELDA_NOTA = 1_000;

/** Celda de texto con tope: el mensaje de tipo es el de siempre, más el de longitud. */
export function celdaTexto(campo: string, max: number = MAX_CELDA) {
  return z.string(`${campo} debe ser texto.`).max(max, `${campo} no puede superar los ${max} caracteres.`);
}

/** Celda numérica que no se pudo leer (ver `leerDecimalCelda`). */
export const CELDA_INVALIDA = "invalido" as const;

/** Símbolos de moneda que se quitan antes de leer el número (el más largo primero: `S/.` antes que `S/`, `US$` antes que `$`). */
const SIMBOLOS_MONEDA = /S\/\.?|US\$|\$|€/giu;

/**
 * Lector de celdas decimales ≥ 0 de los importadores de M15 (docs/modulos/15-precios-objetivo.md, §3.3 e I6). Devuelve el número
 * redondeado mitad hacia arriba a `decimales`, `null` si la celda está vacía o `"invalido"`:
 *
 *   - quita `S/`, `S/.`, `US$`, `$`, `€` y todos los espacios: `S/ 99.90` → 99.9;
 *   - un número de Excel tal cual (`2.4999999` → 2.5 con 3 decimales; también un `number`);
 *   - una sola coma, sin punto, seguida de 1 o 2 dígitos es decimal: `99,90` → 99.9;
 *   - con punto y comas, las comas son de miles bien agrupadas: `1,299.90` → 1299.9;
 *   - negativo, signo suelto, símbolo sin número, texto o comas ambiguas (`1,2,3`, `2,569`) → `"invalido"`.
 *
 * `leerCosto` del importador de compras es otro lector y no cambia.
 */
export function leerDecimalCelda(valor: string | number | null | undefined, decimales: number): number | null | typeof CELDA_INVALIDA {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "number") {
    return Number.isFinite(valor) && valor >= 0 ? redondearMitadArriba(valor, decimales) : CELDA_INVALIDA;
  }
  const n = leerDecimalTexto(valor);
  return n === null || n === CELDA_INVALIDA ? n : redondearMitadArriba(n, decimales);
}

/**
 * El mismo lector que `leerDecimalCelda` para un texto, SIN redondear (lo usa también el formulario de M15, que redondea en su
 * esquema): vacío → `null`; ilegible, negativo o con comas ambiguas (`1,299`) → `"invalido"`.
 */
export function leerDecimalTexto(valor: string): number | null | typeof CELDA_INVALIDA {
  if (valor.trim() === "") return null;
  const t = valor.replace(SIMBOLOS_MONEDA, "").replace(/\s+/gu, "");
  let limpio: string;
  if (/^\d+(?:\.\d+)?$/.test(t)) limpio = t;
  else if (/^\d+,\d{1,2}$/.test(t)) limpio = t.replace(",", ".");
  else if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(t)) limpio = t.replace(/,/g, "");
  else return CELDA_INVALIDA;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : CELDA_INVALIDA;
}
