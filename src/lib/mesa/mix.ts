/**
 * Mix por agrupación de marca (ficha 07j, §5.5). Puro: lo usan la pantalla (en vivo) y el servidor (al aprobar). Siempre sobre las agrupaciones
 * ACTIVAS que recibe (sin un número fijo). Los porcentajes se trabajan sin redondear; la pantalla los muestra con un decimal y el servidor redondea
 * a 0,1 solo lo FIJADO que guarda.
 *
 * Venta por agrupación: tupla `[Y−2, Y−1, Y ene–k']`.
 */

export type VentaTrienal = readonly [number, number, number];

/** Participación (%) de un año de la tupla; `null` si el total del año es 0. */
export function participacion(venta: ReadonlyMap<string, VentaTrienal>, agrupaciones: readonly string[], indice: 0 | 1 | 2): Map<string, number> | null {
  const total = agrupaciones.reduce((s, a) => s + Math.max(0, venta.get(a)?.[indice] ?? 0), 0);
  if (total <= 0) return null;
  return new Map(agrupaciones.map((a) => [a, (Math.max(0, venta.get(a)?.[indice] ?? 0) / total) * 100]));
}

/** Mix base = participación de `Y` ene–`k'`; si el total es 0, la de `Y−1`; si también, la de `Y−2`; si también, todo 0. */
export function mixBase(venta: ReadonlyMap<string, VentaTrienal>, agrupaciones: readonly string[]): Map<string, number> {
  return participacion(venta, agrupaciones, 2) ?? participacion(venta, agrupaciones, 1) ?? participacion(venta, agrupaciones, 0) ?? new Map(agrupaciones.map((a) => [a, 0]));
}

/** Redondeo a 0,1 de lo fijado. */
export const aDecima = (x: number): number => Math.round(x * 10) / 10;

/**
 * Regla de mix (§5.5): lo fijado queda; las libres se escalan a su base para completar `100 − Σ fijadas` (si `Σ fijadas > 100`, las libres quedan
 * en 0); las libres de base 0 quedan en 0 (S9). `valido` = suma 100 ± 0,05.
 */
export function mixEfectivo(base: ReadonlyMap<string, number>, fijadas: Readonly<Record<string, number>>): { mix: Map<string, number>; suma: number; valido: boolean } {
  const mix = new Map<string, number>();
  let sumaFijadas = 0;
  let baseLibres = 0;
  for (const [a, b] of base) {
    if (a in fijadas) sumaFijadas += fijadas[a];
    else baseLibres += b;
  }
  const resto = Math.max(0, 100 - sumaFijadas);
  for (const [a, b] of base) {
    if (a in fijadas) mix.set(a, fijadas[a]);
    else mix.set(a, baseLibres > 0 ? (b / baseLibres) * resto : 0);
  }
  const suma = [...mix.values()].reduce((s, x) => s + x, 0);
  return { mix, suma, valido: Math.abs(suma - 100) <= 0.05 };
}

/**
 * [D6, I15] Láminas de varios GML SIN ninguna fijada: cada GML con su propia base (un GML sin venta en tres años toma la base de la lámina). `null`
 * si hay alguna fijada o un solo GML (entonces vale el mix de la lámina para todos).
 */
export function mixPorGml(
  ventaPorGml: ReadonlyMap<string, ReadonlyMap<string, VentaTrienal>>,
  agrupaciones: readonly string[],
  fijadas: Readonly<Record<string, number>>
): Map<string, Map<string, number>> | null {
  if (Object.keys(fijadas).length > 0 || ventaPorGml.size <= 1) return null;
  const lamina = new Map<string, [number, number, number]>();
  for (const venta of ventaPorGml.values()) {
    for (const [a, v] of venta) {
      const t = lamina.get(a) ?? [0, 0, 0];
      lamina.set(a, [t[0] + v[0], t[1] + v[1], t[2] + v[2]]);
    }
  }
  const baseLamina = mixBase(lamina, agrupaciones);
  const salida = new Map<string, Map<string, number>>();
  for (const g of [...ventaPorGml.keys()].sort()) {
    const venta = ventaPorGml.get(g) as ReadonlyMap<string, VentaTrienal>;
    const conVenta = [0, 1, 2].some((i) => agrupaciones.some((a) => (venta.get(a)?.[i] ?? 0) > 0));
    salida.set(g, conVenta ? mixBase(venta, agrupaciones) : new Map(baseLamina));
  }
  return salida;
}

/**
 * B1 [D5]: la regla del prototipo (`logica.js`) para las decisiones importadas. Base = `ag` del último de sus tres años con venta; las fijadas
 * quedan y las libres se escalan a esa base para completar `100 − Σ fijadas` (con base 0, en partes iguales, como hacía el prototipo); si las
 * fijadas pasan de 100, se normalizan ÷ suma (`normalizado`) y las libres quedan en 0. El resultado suma 100 (salvo que no haya agrupaciones).
 */
export function mixPrototipo(ag: ReadonlyMap<string, VentaTrienal>, fijadas: Readonly<Record<string, number>>): { mix: Map<string, number>; normalizado: boolean } {
  const claves = [...new Set([...ag.keys(), ...Object.keys(fijadas)])];
  const sumaFijadas = Object.values(fijadas).reduce((s, x) => s + x, 0);
  const mix = new Map<string, number>();
  if (sumaFijadas > 100) {
    for (const a of claves) mix.set(a, a in fijadas ? (fijadas[a] / sumaFijadas) * 100 : 0);
    return { mix, normalizado: true };
  }
  const libres = claves.filter((a) => !(a in fijadas));
  let indice: 0 | 1 | 2 | null = null;
  for (const i of [2, 1, 0] as const) {
    if (claves.some((a) => (ag.get(a)?.[i] ?? 0) > 0)) {
      indice = i;
      break;
    }
  }
  const baseDe = (a: string): number => (indice === null ? 0 : Math.max(0, ag.get(a)?.[indice] ?? 0));
  const baseLibres = libres.reduce((s, a) => s + baseDe(a), 0);
  const resto = Math.max(0, 100 - sumaFijadas);
  for (const a of claves) {
    if (a in fijadas) mix.set(a, fijadas[a]);
    else if (baseLibres > 0) mix.set(a, (baseDe(a) / baseLibres) * resto);
    else mix.set(a, libres.length > 0 ? resto / libres.length : 0);
  }
  return { mix, normalizado: false };
}

/**
 * Enteros por mayor resto (suman exactamente `total`): `total × mix ÷ Σ mix`. Desempate del resto por clave. Con `Σ mix = 0` o `total ≤ 0`, todo 0.
 */
export function unidadesPorMix(total: number, mix: ReadonlyMap<string, number>): Map<string, number> {
  const claves = [...mix.keys()].sort();
  const suma = claves.reduce((s, a) => s + Math.max(0, mix.get(a) ?? 0), 0);
  const salida = new Map<string, number>(claves.map((a) => [a, 0]));
  if (total <= 0 || suma <= 0) return salida;
  const partes = claves.map((a) => {
    const exacto = (total * Math.max(0, mix.get(a) ?? 0)) / suma;
    const piso = Math.floor(exacto + 1e-9);
    return { a, piso, resto: exacto - piso };
  });
  let falta = total - partes.reduce((s, x) => s + x.piso, 0);
  for (const x of partes) salida.set(x.a, x.piso);
  for (const x of [...partes].sort((p, q) => q.resto - p.resto || (p.a < q.a ? -1 : 1))) {
    if (falta <= 0) break;
    salida.set(x.a, (salida.get(x.a) ?? 0) + 1);
    falta -= 1;
  }
  return salida;
}

/** [D6] 2027 u de la lámina = Σ por GML de `unidadesPorMix(total del GML, mix del GML)`. */
export function unidadesPorMixLamina(totalesGml: ReadonlyMap<string, number>, mixes: ReadonlyMap<string, ReadonlyMap<string, number>>): Map<string, number> {
  const salida = new Map<string, number>();
  for (const [g, total] of totalesGml) {
    const mix = mixes.get(g);
    if (!mix) continue;
    for (const [a, n] of unidadesPorMix(total, mix)) salida.set(a, (salida.get(a) ?? 0) + n);
  }
  return salida;
}

/** Reparte un total entero entre claves por pesos (mayor resto, desempate por clave). Pesos todos 0 ⇒ partes iguales. */
export function repartirPorPesos(total: number, pesos: ReadonlyMap<string, number>): Map<string, number> {
  const suma = [...pesos.values()].reduce((s, x) => s + Math.max(0, x), 0);
  return unidadesPorMix(total, suma > 0 ? pesos : new Map([...pesos.keys()].map((k) => [k, 1])));
}

/** Map → objeto plano (para guardar en jsonb), redondeando a `decimales`. Omite los ceros si `sinCeros`. */
export function aObjeto(m: ReadonlyMap<string, number>, decimales = 4, sinCeros = false): Record<string, number> {
  const f = 10 ** decimales;
  const o: Record<string, number> = {};
  for (const k of [...m.keys()].sort()) {
    const v = Math.round((m.get(k) ?? 0) * f) / f;
    if (sinCeros && v === 0) continue;
    o[k] = v;
  }
  return o;
}
