import type { BandaImi, ClaseSemaforo, GrupoCobertura, Imi, LineaCoberturaApi, ParametrosCoberturaApi, Serie } from "./tipos-api";

/**
 * Cálculo de la cobertura de líneas (ficha 16 §5.6 y §5.8). PURO y sin imports de servidor: la MISMA función corre en el servidor (pruebas) y en el
 * navegador (filtros, «Mis GM», el interruptor de llegadas y el Excel, sin volver a pedir nada). Nada se redondea salvo para decidir banda, semáforo
 * y «99+», que van sobre el valor redondeado a un decimal (decisión 306).
 */

type Banda = Pick<ParametrosCoberturaApi, "banda_min" | "banda_max">;

// ─── Redondeo, banda y semáforo (§5.6, R-6) ───

/** Un decimal, mitad hacia arriba, con tolerancia 1e-9 (8,05 → 8,1 aunque el binario diga 8,0499…). */
export function redondearImi(x: number): number {
  return Math.floor(x * 10 + 0.5 + 1e-9) / 10;
}

/** `corto` < mínimo; `sano` entre mínimo y máximo, incluidos; `sobrestock` > máximo o «sin venta». `null` sin dato. */
export function bandaDe(imi: Imi, p: Banda): BandaImi | null {
  if (imi === null) return null;
  if (imi === "inf") return "sobrestock";
  const r = redondearImi(imi);
  if (r < p.banda_min) return "corto";
  if (r <= p.banda_max) return "sano";
  return "sobrestock";
}

/** `i0` < 1 (fijo, spec §6); `i1` de 1 a < mínimo; `i2` sano; `i3` sobrestock o «sin venta». `null` sin dato (sin color). */
export function claseSemaforo(imi: Imi, p: Banda): ClaseSemaforo | null {
  if (imi === null) return null;
  if (imi === "inf") return "i3";
  const r = redondearImi(imi);
  if (r < 1) return "i0";
  if (r < p.banda_min) return "i1";
  if (r <= p.banda_max) return "i2";
  return "i3";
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

export type FilaIndicador = {
  /** Líneas con IMI no nulo en el mes. */
  lineas: number;
  /**
   * Líneas del grupo SIN IMI en el mes («—»: sin stock al cierre ni venta en los meses siguientes). No cuentan en `lineas` ni en los %, pero la
   * grilla sí las cuenta en «Total (N)»: `lineas + sin_imi` = las líneas de la grilla (recorrido de Cowork, Inicio: «210 líneas» frente a «212»).
   */
  sin_imi: number;
  corto: number;
  sano: number;
  sobrestock: number;
  /** Porcentajes de líneas (0 a 100), sin redondear; `null` si no hay líneas. */
  pct: { corto: number | null; sano: number | null; sobrestock: number | null };
  /** Ponderados por la venta de `Y+1` de las líneas con IMI; `null` si esa venta suma 0. */
  pct_venta: { corto: number | null; sano: number | null; sobrestock: number | null };
  /** Líneas con venta de `Y+1` > 0 y stock en todos los meses ÷ líneas con venta de `Y+1` > 0 (y lo mismo ponderado). `null` si el divisor es 0. */
  completa: { pct_lineas: number | null; pct_venta: number | null };
  /** Sumas crudas (para que el Total sea Hombre + Mujer + Infantil en líneas, no en porcentajes). */
  sumas: { venta: number; venta_banda: Record<BandaImi, number>; con_venta: number; completas: number; venta_con_venta: number; venta_completas: number };
};

const pct = (a: number, b: number): number | null => (b > 0 ? (100 * a) / b : null);

function fila(s: FilaIndicador["sumas"], c: Record<BandaImi, number>, sinImi: number): FilaIndicador {
  const lineas = c.corto + c.sano + c.sobrestock;
  return {
    lineas,
    sin_imi: sinImi,
    corto: c.corto,
    sano: c.sano,
    sobrestock: c.sobrestock,
    pct: { corto: pct(c.corto, lineas), sano: pct(c.sano, lineas), sobrestock: pct(c.sobrestock, lineas) },
    pct_venta: { corto: pct(s.venta_banda.corto, s.venta), sano: pct(s.venta_banda.sano, s.venta), sobrestock: pct(s.venta_banda.sobrestock, s.venta) },
    completa: { pct_lineas: pct(s.completas, s.con_venta), pct_venta: pct(s.venta_completas, s.venta_con_venta) },
    sumas: s,
  };
}

export type Indicador = Record<"total" | GrupoCobertura, FilaIndicador>;

/** Indicador del mes `i` (Total, Hombre, Mujer, Infantil) sobre las líneas ya calculadas (respeta lo que la pantalla filtró antes de llamar). */
export function indicador(lineas: readonly LineaCalculada[], i: number, p: Banda): Indicador {
  const vacia = () => ({ venta: 0, venta_banda: { corto: 0, sano: 0, sobrestock: 0 }, con_venta: 0, completas: 0, venta_con_venta: 0, venta_completas: 0 });
  const grupos: GrupoCobertura[] = ["hombre", "mujer", "infantil"];
  const sumas = Object.fromEntries(grupos.map((g) => [g, vacia()])) as Record<GrupoCobertura, FilaIndicador["sumas"]>;
  const conteos = Object.fromEntries(grupos.map((g) => [g, { corto: 0, sano: 0, sobrestock: 0 }])) as Record<GrupoCobertura, Record<BandaImi, number>>;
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
  const cTotal = { corto: 0, sano: 0, sobrestock: 0 };
  for (const g of grupos) {
    const s = sumas[g];
    total.venta += s.venta;
    total.con_venta += s.con_venta;
    total.completas += s.completas;
    total.venta_con_venta += s.venta_con_venta;
    total.venta_completas += s.venta_completas;
    for (const b of ["corto", "sano", "sobrestock"] as const) {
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
