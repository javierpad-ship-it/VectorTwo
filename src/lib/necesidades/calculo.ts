/**
 * `calcularNecesidad`: cuánto conviene que llegue a una GMLam en cada mes para no bajar del punto de reposición (ficha 08l, §5, R1 a R13).
 * Puro, determinista, sin E/S ni reloj. Corre en el navegador (decisión 514) para la tabla, el panel y los valores en caché del Excel, y en
 * las pruebas. Todo en flotante; se redondea al mostrar.
 *
 *   v(j)        = venta(j) para j < n; venta_extra(j − n) para n ≤ j < n + 3
 *   venta3(j)   = (v[j+1] + v[j+2] + v[j+3]) / 3                                                   R1 (siempre ÷ 3)
 *   base(j)     = stock_ini(j) + llegadas(j) + reposicion_ic(j) + ajuste(j) − venta(j)             R3 (puede ser negativa)
 *   dispara(j)  ⇔ iPrimerEf ≤ j ≤ iHasta ∧ venta3(j) > 0 ∧ base(j) < (reposicion − EPS) × venta3(j)  R4 (sin dividir)
 *   sugerida(j) = max(0, ⌊objetivo × venta3(j) − base(j) + 0.5 + EPS⌋) si dispara; si no, 0           R5
 *   stock_fin(j)= max(0, base(j) + sugerida(j));  stock_ini(j+1) = stock_fin(j)                       R6
 *   imi(j)      = stock_fin(j) / venta3(j); sin venta: "inf" con stock, null sin stock                R7
 *   quiebre(j)  ⇔ iDesde ≤ j < iPrimerEf ∧ venta3(j) > 0 ∧ base(j) < (reposicion − EPS) × venta3(j)   R12
 *
 * Con `iPrimerEf = max(iPrimer, iDesde)`. Las dos condiciones (disparo y quiebre) son productos, nunca divisiones: con `venta3 = 0` no hay
 * `NaN` ni `Infinity` (y la fórmula del Excel, que es la misma, no da `#DIV/0!`, §4.7). La única división es la del IMI, protegida.
 */

/** Tolerancia de coma flotante (la de `bandaDe`), no de redondeo. */
export const EPS = 1e-9;

/** IMI a 3 meses: un número; `"inf"` sin venta y con stock («sin venta»); `null` sin venta ni stock («—»). */
export type Imi = number | "inf" | null;

export type EntradaNecesidad = {
  /** Stock al cierre de `k'`. */
  stock_ini: number;
  /** Llegadas registradas por mes: con OC más, si el interruptor está encendido, sin OC (`entradaDeFila` de la vista). */
  llegadas: readonly number[];
  reposicion_ic: readonly number[];
  /** Venta por mes; su largo `n` es el de las columnas. */
  venta: readonly number[];
  venta_extra: readonly [number, number, number];
  /** Ajuste manual por mes (entero, puede ser negativo; R13). */
  ajuste?: readonly number[];
};

export type ParametrosNecesidad = {
  objetivo: number;
  reposicion: number;
  /** Índices de columna (0 = `k'+1`). */
  iDesde: number;
  iHasta: number;
  iPrimer: number;
};

export type ResultadoNecesidad = {
  /** Stock al inicio de cada mes: el de `k'` en el 0 y después el `stock_fin` anterior (piso en 0). */
  stock_ini: number[];
  base: number[];
  venta3: number[];
  imi_base: Imi[];
  sugerida: number[];
  stock_fin: number[];
  imi: Imi[];
  /** Índices de los meses en quiebre sin solución (R12), en orden. */
  quiebre: number[];
  /** Índices de los meses con venta del mes sin cubrir: `venta3 = 0` y base negativa (punto ciego de R11). */
  sin_cubrir: number[];
  total_sugerido: number;
  n_llegadas: number;
  meses_quiebre: number;
  /** `venta3 = 0` en todos los meses de la ventana `[iDesde, iHasta]`. */
  sin_venta: boolean;
};

const val = (xs: readonly number[] | undefined, j: number): number => {
  const x = xs?.[j];
  return typeof x === "number" && Number.isFinite(x) ? x : 0;
};

/** R7: el IMI de un stock con su venta a 3 meses. */
export function imiDe(stock: number, venta3: number): Imi {
  if (venta3 > 0) return stock / venta3;
  return stock > 0 ? "inf" : null;
}

/** R4 / R12: ¿el mes está bajo la reposición? Sin dividir: `base < (reposicion − EPS) × venta3`, solo con venta. */
export const bajoReposicion = (base: number, venta3: number, reposicion: number): boolean => venta3 > 0 && base < (reposicion - EPS) * venta3;

export function calcularNecesidad(e: EntradaNecesidad, p: ParametrosNecesidad): ResultadoNecesidad {
  const n = e.venta.length;
  const v = (j: number): number => (j < n ? val(e.venta, j) : val(e.venta_extra, j - n));
  const iPrimerEf = Math.max(p.iPrimer, p.iDesde);

  const r: ResultadoNecesidad = {
    stock_ini: new Array<number>(n),
    base: new Array<number>(n),
    venta3: new Array<number>(n),
    imi_base: new Array<Imi>(n),
    sugerida: new Array<number>(n),
    stock_fin: new Array<number>(n),
    imi: new Array<Imi>(n),
    quiebre: [],
    sin_cubrir: [],
    total_sugerido: 0,
    n_llegadas: 0,
    meses_quiebre: 0,
    sin_venta: true,
  };

  let stock = Number.isFinite(e.stock_ini) ? e.stock_ini : 0;
  for (let j = 0; j < n; j++) {
    const venta3 = (v(j + 1) + v(j + 2) + v(j + 3)) / 3;
    const base = stock + val(e.llegadas, j) + val(e.reposicion_ic, j) + val(e.ajuste, j) - v(j);
    const bajo = bajoReposicion(base, venta3, p.reposicion);
    const enVentana = j >= iPrimerEf && j <= p.iHasta;
    const sugerida = enVentana && bajo ? Math.max(0, Math.floor(p.objetivo * venta3 - base + 0.5 + EPS)) : 0;
    const fin = Math.max(0, base + sugerida);

    r.stock_ini[j] = stock;
    r.base[j] = base;
    r.venta3[j] = venta3;
    r.imi_base[j] = imiDe(base, venta3);
    r.sugerida[j] = sugerida;
    r.stock_fin[j] = fin;
    r.imi[j] = imiDe(fin, venta3);
    if (j >= p.iDesde && j < iPrimerEf && bajo) r.quiebre.push(j);
    if (!(venta3 > 0) && base < 0) r.sin_cubrir.push(j);
    if (sugerida > 0) {
      r.total_sugerido += sugerida;
      r.n_llegadas += 1;
    }
    if (j >= p.iDesde && j <= p.iHasta && venta3 > 0) r.sin_venta = false;
    stock = fin;
  }
  r.meses_quiebre = r.quiebre.length;
  return r;
}
