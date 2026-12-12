import type { AgrupacionCoberturaApi, LlegadasDispersas } from "./tipos-api";

/**
 * Reparto de una línea (lámina) en sus agrupaciones de marca (ficha 16c §2.2 y §2.4, decisiones 483 a 486). PURO (sin base ni reloj): lo usa
 * `armarCobertura` (`insumos.ts`). Stock y llegadas no se reparten: ya vienen por GML × agrupación. Solo la VENTA de la lámina necesita un peso, y
 * sale de la proyección del Flujo por GML × agrupación, mes a mes, con una cadena de respaldos que nunca deja un mes con venta sin peso (B1):
 *
 *   1. año de `m` (Y o Y+1), en el mes de calendario de `m`, de la lámina;
 *   2. anual de `Y+1` de la lámina;
 *   3. anual de `Y` de la lámina, solo si se leyó (la grilla tiene meses de `Y`);
 *   4. el subtotal (mismo género o subgénero y mundo), con el mismo orden 1 → 2 → 3;
 *   5. el grupo de pantalla (Hombre, Mujer, Infantil), con el mismo orden;
 *   6. el stock de `k'` más las llegadas (firmes y posibles, de toda la grilla) de la lámina, por agrupación;
 *   7. partes iguales entre las agrupaciones activas del maestro.
 *
 * Los pasos 4 a 7 dejan la lámina en `CoberturaApi.reparto_de_grupo` (no en sus `avisos`, R-A10). Cada valor entra con `max(0, ·)` y uno no
 * numérico cuenta 0: los pesos son ≥ 0, finitos y suman 1, sin `NaN` ni división por 0.
 */

/** Doce valores por agrupación (los meses de un año de la proyección, ya sumados sobre los GML de la lámina, del subtotal o del grupo). */
export type MesesPorAgrupacion = Map<string, number[]>;
/** Lo que pesa una fuente de la cadena: sus meses de `Y` (solo si se leyeron) y de `Y+1`. */
export type FuentePeso = { y: MesesPorAgrupacion; y1: MesesPorAgrupacion };
export type PasoReparto = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** `max(0, x)`; un valor no numérico (o `NaN`, `Infinity`) cuenta 0. */
export const noNegativo = (x: unknown): number => {
  const n = typeof x === "number" ? x : Number(x);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export const docesCeros = (): number[] => Array.from({ length: 12 }, () => 0);

/** Suma `meses` (doce valores, con `max(0, ·)`) en `destino[ag]`. */
export function acumularMeses(destino: MesesPorAgrupacion, ag: string, meses: readonly unknown[]): void {
  let d = destino.get(ag);
  if (!d) {
    d = docesCeros();
    destino.set(ag, d);
  }
  for (let i = 0; i < 12; i++) d[i] += noNegativo(meses[i]);
}

/** Suma una fuente en otra (para armar subtotales y grupos). */
export function sumarFuente(destino: FuentePeso, f: FuentePeso): void {
  for (const [ag, m] of f.y) acumularMeses(destino.y, ag, m);
  for (const [ag, m] of f.y1) acumularMeses(destino.y1, ag, m);
}

export const fuenteVacia = (): FuentePeso => ({ y: new Map(), y1: new Map() });

/** Los pesos de un mapa si suman > 0; si no, `null`. */
function siSuma(pesos: Map<string, number>): Map<string, number> | null {
  let s = 0;
  for (const x of pesos.values()) s += x;
  return s > 0 && Number.isFinite(s) ? pesos : null;
}

/** Pasos 1 a 3 sobre una fuente: el mes de calendario `cal` del año de `m` (`enY`), el anual de `Y+1` y el anual de `Y` (si se leyó). */
function pesoDeFuente(f: FuentePeso, enY: boolean, cal: number, leidoY: boolean): { pesos: Map<string, number>; paso: 1 | 2 | 3 } | null {
  const mes = new Map<string, number>();
  for (const [ag, m] of enY ? f.y : f.y1) mes.set(ag, noNegativo(m[cal]));
  const p1 = siSuma(mes);
  if (p1) return { pesos: p1, paso: 1 };
  const anual = (fuente: MesesPorAgrupacion) => new Map([...fuente].map(([ag, m]) => [ag, m.reduce((s, x) => s + noNegativo(x), 0)]));
  const p2 = siSuma(anual(f.y1));
  if (p2) return { pesos: p2, paso: 2 };
  if (leidoY) {
    const p3 = siSuma(anual(f.y));
    if (p3) return { pesos: p3, paso: 3 };
  }
  return null;
}

export type CadenaPeso = {
  lamina: FuentePeso;
  subtotal: FuentePeso;
  grupo: FuentePeso;
  /** Paso 6: stock de `k'` más llegadas (firmes y posibles, de toda la grilla) de la lámina, por agrupación. */
  stockYLlegadas: ReadonlyMap<string, number>;
  /** Paso 7: las agrupaciones activas del maestro (en un orden estable). */
  activas: readonly string[];
  /** La grilla tiene meses de `Y` (y por eso se leyeron): sin eso, el paso 3 se salta. */
  leidoY: boolean;
};

/**
 * El peso de cada agrupación para un mes: `enY` dice si el mes es de `Y` (si no, de `Y+1`; `venta_extra` siempre es de `Y+1`) y `cal` es su mes de
 * calendario (0 = enero). Devuelve pesos ≥ 0 que suman 1 y el paso de la cadena que los dio; `null` solo si no hay ninguna agrupación activa (sin
 * maestro ni datos), y entonces la venta no se puede repartir.
 */
export function pesoDelMes(c: CadenaPeso, enY: boolean, cal: number): { pesos: Map<string, number>; paso: PasoReparto } | null {
  const normalizar = (p: Map<string, number>): Map<string, number> => {
    let s = 0;
    for (const x of p.values()) s += x;
    const r = new Map<string, number>();
    for (const [ag, x] of p) if (x > 0) r.set(ag, x / s);
    return r;
  };
  const propia = pesoDeFuente(c.lamina, enY, cal, c.leidoY);
  if (propia) return { pesos: normalizar(propia.pesos), paso: propia.paso };
  const sub = pesoDeFuente(c.subtotal, enY, cal, c.leidoY);
  if (sub) return { pesos: normalizar(sub.pesos), paso: 4 };
  const gr = pesoDeFuente(c.grupo, enY, cal, c.leidoY);
  if (gr) return { pesos: normalizar(gr.pesos), paso: 5 };
  const st = siSuma(new Map([...c.stockYLlegadas].map(([ag, x]) => [ag, noNegativo(x)])));
  if (st) return { pesos: normalizar(st), paso: 6 };
  if (c.activas.length === 0) return null;
  return { pesos: new Map(c.activas.map((ag) => [ag, 1 / c.activas.length])), paso: 7 };
}

const calendario = (mes: string): number => Number(mes.slice(5, 7)) - 1;

/** Suma `n` meses a `aaaa-mm` (sin depender de la mesa: este archivo es puro y lo prueba `cobertura.agrupacion.test.ts`). */
export function sumarMes(mes: string, n: number): string {
  const total = Number(mes.slice(0, 4)) * 12 + (Number(mes.slice(5, 7)) - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/**
 * La venta de la lámina repartida por agrupación, SIN redondear: `venta_a[i] = venta[i] × w[a][i]`, `venta_extra_a[j] = venta_extra[j] × w[a][j]`.
 * Solo los meses con venta piden peso. `pasos` dice qué pasos de la cadena se usaron (para `reparto_de_grupo`). Σ_a = la lámina (R-A1).
 */
export function repartirVenta(e: {
  meses: readonly string[];
  anio: number;
  venta: readonly number[];
  venta_extra: readonly number[];
  cadena: CadenaPeso;
}): { porAgrupacion: Map<string, { venta: number[]; venta_extra: number[] }>; pasos: Set<PasoReparto>; sinPeso: boolean } {
  const y = String(e.anio);
  const n = e.meses.length;
  const porAgrupacion = new Map<string, { venta: number[]; venta_extra: number[] }>();
  const de = (ag: string) => {
    let x = porAgrupacion.get(ag);
    if (!x) {
      x = { venta: Array.from({ length: n }, () => 0), venta_extra: e.venta_extra.map(() => 0) };
      porAgrupacion.set(ag, x);
    }
    return x;
  };
  const pasos = new Set<PasoReparto>();
  let sinPeso = false;
  const repartir = (total: number, enY: boolean, cal: number, poner: (ag: string, v: number) => void) => {
    if (!(total !== 0 && Number.isFinite(total))) return;
    const w = pesoDelMes(e.cadena, enY, cal);
    if (!w) {
      sinPeso = true;
      return;
    }
    pasos.add(w.paso);
    for (const [ag, p] of w.pesos) poner(ag, total * p);
  };
  e.meses.forEach((m, i) => repartir(e.venta[i] ?? 0, m.startsWith(y), calendario(m), (ag, v) => (de(ag).venta[i] = v)));
  const ultimo = e.meses[n - 1];
  e.venta_extra.forEach((x, j) => {
    if (ultimo) repartir(x, false, calendario(sumarMes(ultimo, j + 1)), (ag, v) => (de(ag).venta_extra[j] = v));
  });
  return { porAgrupacion, pasos, sinPeso };
}

/** Pasos que mandan la lámina a `reparto_de_grupo`. */
export const PASOS_DE_GRUPO: readonly PasoReparto[] = [4, 5, 6, 7];

/** Serie densa → pares `[i, u]` con los meses > 0; `null` si no hay ninguno. */
export function aDispersas(serie: readonly number[]): LlegadasDispersas {
  const pares: [number, number][] = [];
  serie.forEach((u, i) => {
    if (u > 0) pares.push([i, u]);
  });
  return pares.length > 0 ? pares : null;
}

/** El maestro de agrupaciones de marca, tal como lo lee el servicio (`orden` `null` si no lo trae). */
export type AgrupacionMaestro = { id: string; nombre: string; orden: number | null; activa: boolean };

export const SIN_NOMBRE_AGRUPACION = "Sin nombre";

/**
 * `CoberturaApi.agrupaciones` (R-A6): las agrupaciones `usadas` (las que tienen alguna parte), activas primero, después por `orden` (nulos al final),
 * por nombre y por id. Un id que no está en el maestro va como inactivo, «Sin nombre» y `orden` `null` (al final). Sin maestro (`null`: la lectura
 * falló), todas «Sin nombre», activas y por id.
 */
export function ordenarAgrupaciones(maestro: readonly AgrupacionMaestro[] | null, usadas: Iterable<string>): AgrupacionCoberturaApi[] {
  const ids = [...new Set(usadas)];
  if (maestro === null) return ids.sort().map((id) => ({ id, nombre: SIN_NOMBRE_AGRUPACION, orden: null, activa: true }));
  const porId = new Map(maestro.map((a) => [a.id, a]));
  const lista = ids.map((id): AgrupacionCoberturaApi => {
    const a = porId.get(id);
    return a ? { id, nombre: a.nombre, orden: a.orden, activa: a.activa } : { id, nombre: SIN_NOMBRE_AGRUPACION, orden: null, activa: false };
  });
  return lista.sort(
    (a, b) =>
      Number(b.activa) - Number(a.activa) ||
      (a.orden === null ? 1 : 0) - (b.orden === null ? 1 : 0) ||
      (a.orden ?? 0) - (b.orden ?? 0) ||
      a.nombre.localeCompare(b.nombre, "es") ||
      a.id.localeCompare(b.id)
  );
}
