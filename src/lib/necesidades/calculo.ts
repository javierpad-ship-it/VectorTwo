import { mod12, promedio3 } from "./temporada";

/**
 * `calcularNecesidad`: cuánto conviene que llegue a una GMLam en cada mes para no bajar del punto de reposición (ficha 08l, §5, R1 a R13).
 * Puro, determinista, sin E/S ni reloj. Corre en el navegador (decisión 514) para la tabla, el panel y los valores en caché del Excel, y en
 * las pruebas. Todo en flotante; se redondea al mostrar.
 *
 *   v(j)        = venta(j) para j < n; venta_extra(j − n) para n ≤ j (3 a 12 meses; lo que falta cuenta 0)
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
 *
 * Líneas de temporada (ficha 08l2, R32 a R38). Con `temporada = { inicio, fin }` (meses 1–12) y `mes0` (el mes calendario de la columna 0):
 *
 *   mes(t)        = mod12(mes0 − 1 + t) + 1                     (también para t ≥ n: la venta extendida llega a 12 meses después de H)
 *   en_temp(t)    ⇔ mod12(mes(t) − inicio) ≤ mod12(fin − inicio);  d(t) = mod12(fin − mes(t));  F(j) = j + d(j)       R32
 *   e(t)          = llegadas(t) + reposicion_ic(t) + ajuste(t) para t < n; 0 después
 *   N(t)          = Σ_{u ≤ t} (e(u) − v(u))                       (neto acumulado SIN sugeridas)
 *   M(t)          = N(t) si d(t) = 0; si no, min(N(t), M(t+1));  M(n+11) = N(n+11)   (de derecha a izquierda)
 *   tope(j)       = ⌊max(0, N(j) − M(j) − base(j)) + 0.5 + EPS⌋, solo en temporada                                R33
 *   en temporada:  dispara ⇔ iPrimerEf ≤ j ≤ iHasta ∧ (bajo(j) ∨ (venta3(j) ≤ 0 ∧ base(j) < 0))                      R34
 *                  sugerida = min(cantidad de R5, tope);  recortada ⇔ 0 < tope < cantidad de R5                         R35
 *   fuera:         vb(t) = v(t) fuera de temporada, 0 en temporada;  vb3(j) = promedio3(vb(j+1), vb(j+2), vb(j+3))
 *                  repf = min(reposicion, objetivo_fuera)
 *                  dispara ⇔ iPrimerEf ≤ j ≤ iHasta ∧ ((vb3 > 0 ∧ base < (repf − EPS) × vb3) ∨ (vb3 ≤ 0 ∧ base < 0))
 *                  sugerida = max(0, ⌊objetivo_fuera × vb3 − base + 0.5 + EPS⌋);  IMI con vb3                         R36
 *   quiebre (R37): en temporada, el disparo de R34 con tope > 0; fuera, el de R36; sin temporada, R12
 *   cubre_fin (R38): en temporada, sugerida = 0, IMI de cierre bajo la reposición, base(j) ≥ 0 y tope(j) = 0 (N(j) − M(j) − base(j) < 0.5);
 *                 nunca a la vez que el quiebre de R37 (que exige tope > 0)
 *
 * Sin `temporada` (todo el año, «Agotar» apagado u horizonte corto) el resultado es EXACTAMENTE el de la 08l (R39).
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
  /** Venta de los meses posteriores a `H` (`extenderDemanda`): la API manda 3; la vista pasa 12 para el tope y la venta baja (08l2, R2). */
  venta_extra: readonly number[];
  /** Ajuste manual por mes (entero, puede ser negativo; R13). */
  ajuste?: readonly number[];
  /** 08l2: el rango de una línea de temporada (meses 1–12, R32). Ausente o `null` = todo el año (o «Agotar» apagado, u horizonte corto). */
  temporada?: { inicio: number; fin: number } | null;
};

export type ParametrosNecesidad = {
  objetivo: number;
  reposicion: number;
  /** Índices de columna (0 = `k'+1`). */
  iDesde: number;
  iHasta: number;
  iPrimer: number;
  /** 08l2: el mes calendario (1–12) de la columna 0. Obligatorio con temporada (sin él, la fila se calcula como de todo el año). */
  mes0?: number;
  /** 08l2: IMI objetivo fuera de temporada (R36). Obligatorio con temporada (sin él, la fila se calcula como de todo el año). */
  objetivo_fuera?: number;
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
  /** 08l2 (R32): el mes es de la temporada de la línea. Todo `true` sin temporada. */
  en_temporada: boolean[];
  /** 08l2 (R36): la venta baja promedio de los 3 meses siguientes en los meses fuera de temporada; `null` en temporada o sin temporada. */
  venta3_baja: (number | null)[];
  /** 08l2 (R33): lo que falta hasta el fin, en temporada; `null` fuera de temporada o sin temporada. */
  tope: (number | null)[];
  /** 08l2 (R35): índices con sugerida recortada al tope (`0 < tope < cantidad de R5`), en orden. */
  recortada: number[];
  /** 08l2 (R38): en temporada, sin sugerida y bajo la reposición, pero el stock y las llegadas alcanzan hasta el fin. */
  cubre_fin: boolean[];
  /** 08l2 (R32): el índice del mes de fin de su tramo, solo en temporada; `null` en lo demás. */
  fin: (number | null)[];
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
  const t = e.temporada && p.mes0 !== undefined && p.objetivo_fuera !== undefined ? e.temporada : null;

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
    en_temporada: new Array<boolean>(n).fill(true),
    venta3_baja: new Array<number | null>(n).fill(null),
    tope: new Array<number | null>(n).fill(null),
    recortada: [],
    cubre_fin: new Array<boolean>(n).fill(false),
    fin: new Array<number | null>(n).fill(null),
  };

  // R32 y R33: meses de temporada, meses al fin y el mínimo del neto acumulado hasta el fin (de derecha a izquierda), sobre n + 12 columnas.
  const largo = n + 12;
  const enTemp = t ? new Array<boolean>(largo) : null;
  const alFin = t ? new Array<number>(largo) : null;
  const neto = t ? new Array<number>(largo) : null;
  const minNeto = t ? new Array<number>(largo) : null;
  if (t && enTemp && alFin && neto && minNeto) {
    const mes0 = p.mes0 ?? 1;
    const ancho = mod12(t.fin - t.inicio);
    let acumulado = 0;
    for (let k = 0; k < largo; k++) {
      const mes = mod12(mes0 - 1 + k) + 1;
      enTemp[k] = mod12(mes - t.inicio) <= ancho;
      alFin[k] = mod12(t.fin - mes);
      acumulado += (k < n ? val(e.llegadas, k) + val(e.reposicion_ic, k) + val(e.ajuste, k) : 0) - v(k);
      neto[k] = acumulado;
    }
    minNeto[largo - 1] = neto[largo - 1];
    for (let k = largo - 2; k >= 0; k--) minNeto[k] = alFin[k] === 0 ? neto[k] : Math.min(neto[k], minNeto[k + 1]);
  }
  const objetivoFuera = p.objetivo_fuera ?? p.objetivo;
  const repf = Math.min(p.reposicion, objetivoFuera);
  const vb = (k: number): number => (enTemp && !enTemp[k] ? v(k) : 0);

  let stock = Number.isFinite(e.stock_ini) ? e.stock_ini : 0;
  for (let j = 0; j < n; j++) {
    const venta3 = (v(j + 1) + v(j + 2) + v(j + 3)) / 3;
    const base = stock + val(e.llegadas, j) + val(e.reposicion_ic, j) + val(e.ajuste, j) - v(j);
    const bajo = bajoReposicion(base, venta3, p.reposicion);
    const enVentana = j >= iPrimerEf && j <= p.iHasta;
    const deTemporada = enTemp ? enTemp[j] : true;
    let sugerida: number;
    let dispara: boolean;
    let decide = venta3;
    if (!t) {
      dispara = bajo;
      sugerida = enVentana && dispara ? Math.max(0, Math.floor(p.objetivo * venta3 - base + 0.5 + EPS)) : 0;
    } else if (deTemporada && neto && minNeto && alFin) {
      // R33 a R35: el disparo de R4 más la venta del mes de fin sin cubrir; la cantidad, la menor entre la del IMI y lo que falta hasta el fin.
      const tope = Math.floor(Math.max(0, neto[j] - minNeto[j] - base) + 0.5 + EPS);
      dispara = bajo || (!(venta3 > 0) && base < 0);
      const cantidad = Math.max(0, Math.floor(p.objetivo * venta3 - base + 0.5 + EPS));
      sugerida = enVentana && dispara ? Math.min(cantidad, tope) : 0;
      if (enVentana && dispara && tope > 0 && tope < cantidad) r.recortada.push(j);
      r.tope[j] = tope;
      r.fin[j] = j + alFin[j];
      if (dispara && !(tope > 0)) dispara = false;
    } else {
      // R36: fuera de temporada, el mismo diente de sierra con el objetivo propio sobre la venta baja (la de la temporada siguiente cuenta 0).
      const vb3 = promedio3(vb(j + 1), vb(j + 2), vb(j + 3));
      decide = vb3;
      dispara = vb3 > 0 ? base < (repf - EPS) * vb3 : base < 0;
      sugerida = enVentana && dispara ? Math.max(0, Math.floor(objetivoFuera * vb3 - base + 0.5 + EPS)) : 0;
      r.venta3_baja[j] = vb3;
      r.en_temporada[j] = false;
    }
    const fin = Math.max(0, base + sugerida);

    r.stock_ini[j] = stock;
    r.base[j] = base;
    r.venta3[j] = venta3;
    r.imi_base[j] = imiDe(base, decide);
    r.sugerida[j] = sugerida;
    r.stock_fin[j] = fin;
    r.imi[j] = imiDe(fin, decide);
    if (j >= p.iDesde && j < iPrimerEf && dispara) r.quiebre.push(j);
    if (!(decide > 0) && base < 0 && sugerida === 0) r.sin_cubrir.push(j);
    if (t && deTemporada && neto && minNeto) {
      // R38: con la base (no con el stock final, que tiene piso en 0): si la base es negativa, al mes le falta venta y no «cubre» nada.
      // `tope = 0` es `N − M − base < 0.5` (menos la tolerancia), la misma condición que apaga el quiebre de R37: nunca los dos a la vez.
      const bajoCierre = venta3 > 0 ? fin < (p.reposicion - EPS) * venta3 : fin <= 0;
      r.cubre_fin[j] = sugerida === 0 && bajoCierre && base >= 0 && r.tope[j] === 0;
    }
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
