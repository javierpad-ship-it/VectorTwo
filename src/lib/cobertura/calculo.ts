import type { BandaImi, GrupoCobertura, Imi, LineaCoberturaApi, ParametrosCoberturaApi, ResponsableCoberturaApi, Serie } from "./tipos-api";

/**
 * Cálculo de la cobertura de líneas (ficha 16 §5.6 y §5.8). PURO y sin imports de servidor: la MISMA función corre en el servidor (pruebas) y en el
 * navegador (filtros, «Mis GM», el interruptor de llegadas y el Excel, sin volver a pedir nada). Nada se redondea salvo para mostrar (un decimal y
 * «99+», decisión 306); la banda se decide con el valor REAL (Javier, 2026-12-11, decisión 480).
 */

/** Las cuatro bandas en el orden de la pantalla y del Excel (de menos a más cobertura). */
export const BANDAS_IMI: readonly BandaImi[] = ["quiebre", "bajo", "sano", "exceso"];

export type Banda = Pick<ParametrosCoberturaApi, "banda_quiebre" | "banda_min" | "banda_max">;

// ─── Redondeo y banda (§5.6, R-6) ───

/** Un decimal, mitad hacia arriba, con tolerancia 1e-9 (8,05 → 8,1 aunque el binario diga 8,0499…). */
export function redondearImi(x: number): number {
  return Math.floor(x * 10 + 0.5 + 1e-9) / 10;
}

/**
 * Una sola escala para el indicador, la grilla, la leyenda y el Excel (ajuste de Javier, 2026-12-11), sobre el valor REAL, sin redondear
 * («según el real por más que redondees para mostrar», decisión 480; reemplaza a la regla de la 306 para la banda): `quiebre` < `banda_quiebre`;
 * `bajo` desde `banda_quiebre` (incluido) hasta < `banda_min`; `sano` de `banda_min` a `banda_max`, ambos incluidos; `exceso` > `banda_max` o
 * «sin venta» (∞). `null` sin dato. Con 2/4/8: 1,99 (se ve 2,0) quiebre; 2 bajo; 3,99 (se ve 4,0) bajo; 4 y 8 sano; 8,01 (se ve 8,0) exceso.
 */
const EPS_BANDA = 1e-9;

export function bandaDe(imi: Imi, p: Banda): BandaImi | null {
  if (imi === null) return null;
  if (imi === "inf") return "exceso";
  // Tolerancia de coma flotante (1e-9), no de redondeo: 0,6 ÷ 0,3 da 1,9999999999999998 y es 2 exacto.
  if (imi < p.banda_quiebre - EPS_BANDA) return "quiebre";
  if (imi < p.banda_min - EPS_BANDA) return "bajo";
  if (imi <= p.banda_max + EPS_BANDA) return "sano";
  return "exceso";
}

/** Texto de la celda: un decimal con coma; «99+» si el redondeado es ≥ 99; «sin venta» si es ∞; «—» si es nulo. */
export function etiquetaImi(imi: Imi): string {
  if (imi === null) return "—";
  if (imi === "inf") return "sin venta";
  const r = redondearImi(imi);
  if (r >= 99) return "99+";
  return r.toFixed(1).replace(".", ",");
}

// ─── Una línea (§5.6) ───

/** Llegadas que suman: firmes y, con el interruptor encendido, también las posibles (compras sin OC). */
export function sumarLlegadas(serie: Serie, incluirPosibles: boolean): number[] {
  return serie.firmes.map((f, i) => f + (incluirPosibles ? (serie.posibles[i] ?? 0) : 0));
}

const imiDe = (end: number, avg: number): Imi => (avg > 0 ? end / avg : end > 0 ? "inf" : null);

export type ImiLinea = { end: number[]; avg: number[]; imi: Imi[] };

/**
 * Stock fin de mes, venta promedio de los `mesesPromedio` meses SIGUIENTES (con `venta_extra` después del último) e IMI = end ÷ avg. El stock no baja
 * de 0: sin stock, el mes siguiente parte de 0.
 */
export function imiDeLinea(e: { stock_ini: number; llegadas: readonly number[]; venta: readonly number[]; venta_extra: readonly number[] }, mesesPromedio: number): ImiLinea {
  const n = e.venta.length;
  const futura = [...e.venta, ...e.venta_extra];
  const end: number[] = [];
  const avg: number[] = [];
  const imi: Imi[] = [];
  let st = e.stock_ini;
  for (let i = 0; i < n; i++) {
    st = Math.max(0, st + (e.llegadas[i] ?? 0) - (e.venta[i] ?? 0));
    let s = 0;
    for (let j = i + 1; j <= i + mesesPromedio; j++) s += futura[j] ?? 0;
    const a = mesesPromedio > 0 ? s / mesesPromedio : 0;
    end.push(st);
    avg.push(a);
    imi.push(imiDe(st, a));
  }
  return { end, avg, imi };
}

/** Subtotales y totales: `IMI[i] = imi(Σ end[i], Σ avg[i])`. Nunca se promedian IMI. */
export function agregar(lineas: readonly Pick<ImiLinea, "end" | "avg">[], n: number): ImiLinea {
  const end = Array.from({ length: n }, () => 0);
  const avg = Array.from({ length: n }, () => 0);
  for (const l of lineas) {
    for (let i = 0; i < n; i++) {
      end[i] += l.end[i] ?? 0;
      avg[i] += l.avg[i] ?? 0;
    }
  }
  return { end, avg, imi: end.map((e, i) => imiDe(e, avg[i])) };
}

/** Cobertura completa: hay stock al cierre de TODOS los meses de la grilla. */
export const coberturaCompleta = (end: readonly number[]): boolean => end.length > 0 && end.every((x) => x > 0);

/** Venta de `Y+1` de la línea: Σ de su venta en los meses de la grilla que son de `Y+1` (peso del indicador). */
export function ventaSiguiente(venta: readonly number[], meses: readonly string[], anio: number): number {
  const y1 = String(anio + 1);
  let s = 0;
  meses.forEach((m, i) => {
    if (m.startsWith(y1)) s += venta[i] ?? 0;
  });
  return s;
}

export type LineaCalculada = ImiLinea & { lamina_id: string; grupo: GrupoCobertura; venta_siguiente: number; completa: boolean; llega: number[] };

/** Todo lo que la pantalla necesita de una línea con el interruptor de llegadas dado. */
export function calcularLinea(
  l: Pick<LineaCoberturaApi, "lamina_id" | "grupo" | "stock_ini" | "llegadas" | "venta" | "venta_extra">,
  meses: readonly string[],
  anio: number,
  p: Pick<ParametrosCoberturaApi, "meses_promedio">,
  incluirPosibles: boolean
): LineaCalculada {
  const llega = sumarLlegadas(l.llegadas, incluirPosibles);
  const r = imiDeLinea({ stock_ini: l.stock_ini, llegadas: llega, venta: l.venta, venta_extra: l.venta_extra }, p.meses_promedio);
  return { ...r, lamina_id: l.lamina_id, grupo: l.grupo, venta_siguiente: ventaSiguiente(l.venta, meses, anio), completa: coberturaCompleta(r.end), llega };
}

// ─── Indicador (§5.8, R-8) ───

type PorBanda<T> = Record<BandaImi, T>;

export type FilaIndicador = {
  /** Líneas con IMI no nulo en el mes. */
  lineas: number;
  /**
   * Líneas del grupo SIN IMI en el mes («—»: sin stock al cierre ni venta en los meses siguientes). No cuentan en `lineas` ni en los %, pero la
   * grilla sí las cuenta en «Total (N)»: `lineas + sin_imi` = las líneas de la grilla (recorrido de Cowork, Inicio: «210 líneas» frente a «212»).
   */
  sin_imi: number;
  /** Líneas por banda (suman `lineas`). */
  conteo: PorBanda<number>;
  /** Porcentajes de líneas por banda (0 a 100, suman 100), sin redondear; `null` si no hay líneas. */
  pct: PorBanda<number | null>;
  /** Ponderados por la venta de `Y+1` de las líneas con IMI (suman 100); `null` si esa venta suma 0. */
  pct_venta: PorBanda<number | null>;
  /** Líneas con venta de `Y+1` > 0 y stock en todos los meses ÷ líneas con venta de `Y+1` > 0 (y lo mismo ponderado). `null` si el divisor es 0. */
  completa: { pct_lineas: number | null; pct_venta: number | null };
  /** Sumas crudas (para que el Total sea Hombre + Mujer + Infantil en líneas, no en porcentajes). */
  sumas: { venta: number; venta_banda: PorBanda<number>; con_venta: number; completas: number; venta_con_venta: number; venta_completas: number };
};

const pct = (a: number, b: number): number | null => (b > 0 ? (100 * a) / b : null);
const porBanda = <T>(f: (b: BandaImi) => T): PorBanda<T> => ({ quiebre: f("quiebre"), bajo: f("bajo"), sano: f("sano"), exceso: f("exceso") });
const ceros = (): PorBanda<number> => porBanda(() => 0);

function fila(s: FilaIndicador["sumas"], c: PorBanda<number>, sinImi: number): FilaIndicador {
  const lineas = BANDAS_IMI.reduce((t, b) => t + c[b], 0);
  return {
    lineas,
    sin_imi: sinImi,
    conteo: { ...c },
    pct: porBanda((b) => pct(c[b], lineas)),
    pct_venta: porBanda((b) => pct(s.venta_banda[b], s.venta)),
    completa: { pct_lineas: pct(s.completas, s.con_venta), pct_venta: pct(s.venta_completas, s.venta_con_venta) },
    sumas: s,
  };
}

export type Indicador = Record<"total" | GrupoCobertura, FilaIndicador>;

/** Indicador del mes `i` (Total, Hombre, Mujer, Infantil) sobre las líneas ya calculadas (respeta lo que la pantalla filtró antes de llamar). */
export function indicador(lineas: readonly LineaCalculada[], i: number, p: Banda): Indicador {
  const vacia = (): FilaIndicador["sumas"] => ({ venta: 0, venta_banda: ceros(), con_venta: 0, completas: 0, venta_con_venta: 0, venta_completas: 0 });
  const grupos: GrupoCobertura[] = ["hombre", "mujer", "infantil"];
  const sumas = Object.fromEntries(grupos.map((g) => [g, vacia()])) as Record<GrupoCobertura, FilaIndicador["sumas"]>;
  const conteos = Object.fromEntries(grupos.map((g) => [g, ceros()])) as Record<GrupoCobertura, PorBanda<number>>;
  const sinImi: Record<GrupoCobertura, number> = { hombre: 0, mujer: 0, infantil: 0 };
  for (const l of lineas) {
    const s = sumas[l.grupo];
    const b = bandaDe(l.imi[i] ?? null, p);
    if (b === null) sinImi[l.grupo] += 1;
    if (b !== null) {
      conteos[l.grupo][b] += 1;
      s.venta += l.venta_siguiente;
      s.venta_banda[b] += l.venta_siguiente;
    }
    if (l.venta_siguiente > 0) {
      s.con_venta += 1;
      s.venta_con_venta += l.venta_siguiente;
      if (l.completa) {
        s.completas += 1;
        s.venta_completas += l.venta_siguiente;
      }
    }
  }
  const total = vacia();
  const cTotal = ceros();
  for (const g of grupos) {
    const s = sumas[g];
    total.venta += s.venta;
    total.con_venta += s.con_venta;
    total.completas += s.completas;
    total.venta_con_venta += s.venta_con_venta;
    total.venta_completas += s.venta_completas;
    for (const b of BANDAS_IMI) {
      total.venta_banda[b] += s.venta_banda[b];
      cTotal[b] += conteos[g][b];
    }
  }
  return {
    total: fila(total, cTotal, sinImi.hombre + sinImi.mujer + sinImi.infantil),
    hombre: fila(sumas.hombre, conteos.hombre, sinImi.hombre),
    mujer: fila(sumas.mujer, conteos.mujer, sinImi.mujer),
    infantil: fila(sumas.infantil, conteos.infantil, sinImi.infantil),
  };
}

// ─── Por comprador (pedido de Javier, 2026-12-11) ───

/** Una fila del bloque «Por comprador»: el responsable (`id` `null` = «Sin responsable») y su fila con las mismas columnas que Total. */
export type FilaComprador = { id: string | null; nombre: string; f: FilaIndicador };

export const SIN_RESPONSABLE = "Sin responsable";

/**
 * El mismo indicador del mes `i`, una fila por comprador, sobre las líneas ya calculadas (respeta «Mis GM» y el interruptor, como `indicador`).
 * Una línea con dos responsables cuenta en las dos filas (por eso las filas no suman el Total, que la cuenta una vez); las que no tienen ninguno
 * van a «Sin responsable», al final y solo si hay alguna; si ningún comprador tiene líneas en el alcance, no hay filas. Solo salen los
 * compradores con alguna línea en el alcance, en el orden de `responsables` (por nombre). `responsablesDe` da los ids de perfil de una lámina.
 */
export function indicadorPorComprador(
  lineas: readonly LineaCalculada[],
  responsablesDe: (laminaId: string) => readonly string[],
  responsables: readonly ResponsableCoberturaApi[],
  i: number,
  p: Banda
): FilaComprador[] {
  const porId = new Map<string, LineaCalculada[]>();
  const sin: LineaCalculada[] = [];
  for (const l of lineas) {
    const ids = new Set(responsablesDe(l.lamina_id));
    if (ids.size === 0) sin.push(l);
    for (const id of ids) {
      const lista = porId.get(id);
      if (lista) lista.push(l);
      else porId.set(id, [l]);
    }
  }
  // Sin ningún comprador en el alcance (nadie tiene combinaciones, o ninguna línea es de nadie), no hay bloque: sería una copia del Total.
  if (porId.size === 0) return [];
  const nombre = new Map(responsables.map((r) => [r.id, r.nombre]));
  const conocidos = responsables.map((r) => r.id).filter((id) => porId.has(id));
  // Un id que no vino en `responsables` (no debería pasar) va igual, detrás de los conocidos, para no perder líneas.
  const otros = [...porId.keys()].filter((id) => !nombre.has(id)).sort();
  const filas: FilaComprador[] = [...conocidos, ...otros].map((id) => ({ id, nombre: nombre.get(id) ?? id, f: filaDeLineas(porId.get(id) ?? [], i, p) }));
  if (sin.length > 0) filas.push({ id: null, nombre: SIN_RESPONSABLE, f: filaDeLineas(sin, i, p) });
  return filas;
}

/** Una fila del indicador sobre un conjunto cualquiera de líneas (las de un comprador): la misma aritmética que el Total. */
export function filaDeLineas(lineas: readonly LineaCalculada[], i: number, p: Banda): FilaIndicador {
  return indicador(lineas, i, p).total;
}
