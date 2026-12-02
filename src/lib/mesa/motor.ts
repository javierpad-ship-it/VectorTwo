import type { CodigoAvisoMesa, ParametrosMotorMesa, Temporada, Tratamiento, ValorTienda } from "./tipos-api";

/**
 * Motor «Claudio» por tienda (ficha 07j, §5.1). Puro: sin reloj ni base. El corte es SIEMPRE el último día del último mes publicado `k'` [D3]
 * (peso del mes del corte `α = 1`, sin carga parcial). Toda constante del método está en `PARAMETROS_MOTOR_DEFECTO`; ningún año ni mes va en duro
 * (prueba estática). Cambiar una fórmula, una ventana, una variante o el redondeo sube `VERSION_MOTOR` (entra en la huella de la corrida).
 *
 * Nombres (spec §4.1 entre paréntesis): `A` = venta de `Y` de enero a `k'` (`f26`); `I25` = mismo periodo de `Y−1` (`l25`); `W25`/`W26` = ventana de
 * ritmo de `mes_inicio_ritmo` a `k'`; `R25` = resto de `Y−1` (`k'+1` a diciembre); `H25`/`H26` = verano; `C25`/`C26` = ventana corta de la tienda
 * nueva; `y23`, `y24`, `y25` = años completos.
 */

export const VERSION_MOTOR = 1;

const MESES_DEL_ANIO = 12;

export const PARAMETROS_MOTOR_DEFECTO: ParametrosMotorMesa = {
  K: 500,
  k: 150,
  K_resto: 300,
  ritmo_min: 0.25,
  ritmo_max: 6,
  mes_inicio_ritmo: 7,
  ts_ambito: "red",
  umbral_anualizar: 100,
  ventana_anualizar: "temporada",
  peso_anualizar: "red_gml",
  anualizar_cierre: false,
  meses_verano: [1, 6],
  corr_inv: { fuente: "motor" },
  corr_inv_en_cierre: false,
  meses_ventana_corta: 2,
  ritmo_nueva: "resto_red",
  redondeo: "mitad_arriba",
  umbral_otras: { adultos: 300, infantil: 500 },
};

export const NOMBRES_CUBETAS = ["y23", "y24", "y25", "H25", "W25", "R25", "I25", "C25", "H26", "W26", "C26", "A"] as const;
export type NombreCubeta = (typeof NOMBRES_CUBETAS)[number];
/** Una cubeta de `mesa_venta_motor`: meses `desde` a `hasta` (`aaaa-mm-01`, ambos incluidos). */
export type Cubeta = { c: NombreCubeta; desde: string; hasta: string };

/** Venta de un GML en una tienda: unidades por cubeta (lo que falta = 0), soles y costo de `Y` al corte y stock de tiendas en `k'`. */
export type VentaTiendaMotor = { u: Partial<Record<NombreCubeta, number>>; soles: number; costo: number; stock: number };
/** `gml_id → tienda_id → venta`. */
export type VentaCubetas = ReadonlyMap<string, ReadonlyMap<string, VentaTiendaMotor>>;

/** Una tienda que entra al motor (las aperturas de `Y+1`, el CD y lo que está fuera de los bloques NO entran). */
export type TiendaMotor = {
  id: string;
  codigo: string;
  tratamiento: Tratamiento;
  /** Cierra en `Y` (`C(Y)`): su cierre es su real y no tiene `Y+1`. No suma en la red. */
  cierra_en_y: boolean;
  fecha_apertura: string | null;
  fecha_cierre: string | null;
};
export type BloquesMotor = { tiendas: readonly TiendaMotor[] };

export type TemporadaGml = { temporada: Temporada | null; pct_minoritaria: number; genero_id: string | null };

export type ResultadoMotor = {
  valores: ValorTienda[];
  corrInv: { valor: number; fuente: "motor" | "m6" | "manual" };
  /** Avisos por GML (temporada). */
  avisos: Map<string, CodigoAvisoMesa[]>;
};

const pad = (m: number): string => String(m).padStart(2, "0");
const mesDe = (anio: number, mes: number): string => `${anio}-${pad(mes)}-01`;

/**
 * ¿Faltan meses para las ventanas? `k' ≥ mes_inicio_ritmo` y `k' ≥` último mes de verano (`409 ventana_incompleta`).
 */
export function ventanaIncompleta(kPrima: number, p: ParametrosMotorMesa): boolean {
  return kPrima < p.mes_inicio_ritmo || kPrima < p.meses_verano[1];
}

/** Las cubetas que el servidor pide a `mesa_venta_motor` (§5.1.1). Con `k'` en diciembre no hay resto (`R25` no se pide: vale 0). */
export function cubetasDe(anio: number, kPrima: number, p: ParametrosMotorMesa): Cubeta[] {
  const ant = anio - 1;
  const m = kPrima;
  const i = p.mes_inicio_ritmo;
  const [v0, v1] = p.meses_verano;
  const corta = Math.max(1, m - p.meses_ventana_corta + 1);
  const salida: Cubeta[] = [
    { c: "y23", desde: mesDe(anio - 3, 1), hasta: mesDe(anio - 3, MESES_DEL_ANIO) },
    { c: "y24", desde: mesDe(anio - 2, 1), hasta: mesDe(anio - 2, MESES_DEL_ANIO) },
    { c: "y25", desde: mesDe(ant, 1), hasta: mesDe(ant, MESES_DEL_ANIO) },
    { c: "H25", desde: mesDe(ant, v0), hasta: mesDe(ant, v1) },
    { c: "W25", desde: mesDe(ant, i), hasta: mesDe(ant, m) },
  ];
  if (m < MESES_DEL_ANIO) salida.push({ c: "R25", desde: mesDe(ant, m + 1), hasta: mesDe(ant, MESES_DEL_ANIO) });
  salida.push(
    { c: "I25", desde: mesDe(ant, 1), hasta: mesDe(ant, m) },
    { c: "C25", desde: mesDe(ant, corta), hasta: mesDe(ant, m) },
    { c: "H26", desde: mesDe(anio, v0), hasta: mesDe(anio, v1) },
    { c: "W26", desde: mesDe(anio, i), hasta: mesDe(anio, m) },
    { c: "C26", desde: mesDe(anio, corta), hasta: mesDe(anio, m) },
    { c: "A", desde: mesDe(anio, 1), hasta: mesDe(anio, m) }
  );
  return salida;
}

/** `T = (propio26 + k·red) ÷ (propio25 + k)`, acotado a `[min, max]`. Sin venta propia es `red` (R2). */
export function ritmoEncogido(a: { propio26: number; propio25: number; red: number; k: number; min: number; max: number }): { ritmo: number; acotado: boolean } {
  const bruto = (a.propio26 + a.k * a.red) / (a.propio25 + a.k);
  const valor = Number.isFinite(bruto) ? bruto : a.red;
  if (valor < a.min) return { ritmo: a.min, acotado: true };
  if (valor > a.max) return { ritmo: a.max, acotado: true };
  return { ritmo: valor, acotado: false };
}

/** Redondeo una sola vez por GML × tienda × año (R9). `mitad_arriba`: 0,5 → 1; `banquero`: a par. */
export function redondear(x: number, modo: ParametrosMotorMesa["redondeo"]): number {
  const e = 1e-9;
  if (modo === "banquero") {
    const piso = Math.floor(x);
    const frac = x - piso;
    if (Math.abs(frac - 0.5) < e) return piso % 2 === 0 ? piso : piso + 1;
    return Math.round(x);
  }
  return Math.floor(x + 0.5 + e);
}

const cociente = (num: number, den: number, defecto: number): number => (den > 0 && Number.isFinite(num / den) ? num / den : defecto);
const r4 = (x: number): number => Math.round(x * 10_000) / 10_000;

/** ¿La tienda estuvo abierta algún día del año? (`historia` nula = «—», R9). */
export function abiertaEnAnio(t: Pick<TiendaMotor, "fecha_apertura" | "fecha_cierre">, anio: number): boolean {
  const ap = t.fecha_apertura?.slice(0, 10) ?? null;
  const ci = t.fecha_cierre?.slice(0, 10) ?? null;
  if (ap === null || ap > `${anio}-${MESES_DEL_ANIO}-31`) return false;
  return ci === null || ci >= `${anio}-01-01`;
}

type Ventanas = { u25: number; u26: number };
const ventanaTemporada = (temp: Temporada | null): { a25: NombreCubeta; a26: NombreCubeta } =>
  temp === "verano" ? { a25: "H25", a26: "H26" } : temp === "invierno" ? { a25: "I25", a26: "A" } : { a25: "W25", a26: "W26" };

/**
 * Corre el motor (§5.1.3). `kPrima` = mes del corte (1 a 12). Devuelve los valores por GML × tienda en orden determinista (GML, código de tienda).
 * `corrInvM6`: el factor de invierno de M6 de `Y` (si `corr_inv.fuente = 'm6'` y es nulo, se usa el del motor y lo dice `corrInv.fuente`).
 * `aniosSinHistoria`: años de `Y−3`/`Y−2` con meses sin publicar (su historia sale «—» en todas las tiendas, aviso global `historia_incompleta`).
 */
export function correrMotor(
  e: {
    anio: number;
    kPrima: number;
    cubetas: VentaCubetas;
    bloques: BloquesMotor;
    temporadas: ReadonlyMap<string, TemporadaGml>;
    corrInvM6: number | null;
    aniosSinHistoria?: readonly number[];
  },
  p: ParametrosMotorMesa
): ResultadoMotor {
  const m = e.kPrima;
  const tiendas = new Map(e.bloques.tiendas.map((t) => [t.id, t]));
  const enRed = (id: string): boolean => {
    const t = tiendas.get(id);
    return t !== undefined && t.tratamiento === "antigua" && !t.cierra_en_y;
  };
  const sinHistoria = new Set(e.aniosSinHistoria ?? []);
  const u = (v: VentaTiendaMotor | undefined, c: NombreCubeta): number => v?.u[c] ?? 0;

  const tempDe = (g: string): Temporada | null => e.temporadas.get(g)?.temporada ?? null;
  const claveTemp = (g: string): string => {
    const t = tempDe(g) ?? "todo_el_ano";
    return p.ts_ambito === "genero" ? `${t}|${e.temporadas.get(g)?.genero_id ?? ""}` : t;
  };

  // Sumas de red (solo antiguas) por GML y por ámbito de temporada.
  const porGml = new Map<string, Partial<Record<NombreCubeta, number>>>();
  const porTemp = new Map<string, Partial<Record<NombreCubeta, number>>>();
  const sumar = (destino: Partial<Record<NombreCubeta, number>>, v: VentaTiendaMotor): void => {
    for (const c of NOMBRES_CUBETAS) destino[c] = (destino[c] ?? 0) + u(v, c);
  };
  const gmls = [...e.cubetas.keys()].sort();
  for (const g of gmls) {
    const sg: Partial<Record<NombreCubeta, number>> = {};
    const clave = claveTemp(g);
    const st = porTemp.get(clave) ?? {};
    for (const [t, v] of e.cubetas.get(g) ?? []) {
      if (!enRed(t)) continue;
      sumar(sg, v);
      sumar(st, v);
    }
    porGml.set(g, sg);
    porTemp.set(clave, st);
  }
  const s = (o: Partial<Record<NombreCubeta, number>> | undefined, c: NombreCubeta): number => o?.[c] ?? 0;

  // Corrección de invierno (spec «÷ NL_inv»): ritmo de red de invierno ÷ ritmo de red de todo el año, de enero al corte.
  let corrInv: ResultadoMotor["corrInv"];
  if (p.corr_inv.fuente === "manual") corrInv = { valor: p.corr_inv.valor, fuente: "manual" };
  else if (p.corr_inv.fuente === "m6" && e.corrInvM6 !== null && e.corrInvM6 > 0) corrInv = { valor: e.corrInvM6, fuente: "m6" };
  else {
    let inv26 = 0;
    let inv25 = 0;
    let tea26 = 0;
    let tea25 = 0;
    for (const g of gmls) {
      const sg = porGml.get(g);
      const t = tempDe(g);
      if (t === "invierno") {
        inv26 += s(sg, "A");
        inv25 += s(sg, "I25");
      } else if (t === "todo_el_ano" || t === null) {
        tea26 += s(sg, "A");
        tea25 += s(sg, "I25");
      }
    }
    const v = cociente(cociente(inv26, inv25, 1), cociente(tea26, tea25, 1), 1);
    corrInv = { valor: r4(v > 0 ? v : 1), fuente: "motor" };
  }

  const valores: ValorTienda[] = [];
  const avisosGml = new Map<string, CodigoAvisoMesa[]>();
  const ordenTiendas = (a: string, b: string): number => (tiendas.get(a)?.codigo ?? a).localeCompare(tiendas.get(b)?.codigo ?? b, "es") || a.localeCompare(b);

  for (const g of gmls) {
    const temp = tempDe(g);
    const info = e.temporadas.get(g);
    const ag: CodigoAvisoMesa[] = [];
    if (temp === null) ag.push("sin_temporada");
    if ((info?.pct_minoritaria ?? 0) > 20) ag.push("temporadas_mezcladas");
    if (ag.length > 0) avisosGml.set(g, ag);

    const sg = porGml.get(g);
    const st = porTemp.get(claveTemp(g));
    const ven = ventanaTemporada(temp);
    const invierno = temp === "invierno";
    const divInv = invierno ? corrInv.valor : 1;

    const tTempW = cociente(s(st, "W26"), s(st, "W25"), 1);
    const tG = (s(sg, "W26") + p.K * tTempW) / (s(sg, "W25") + p.K);
    const tTempB = cociente(s(st, ven.a26), s(st, ven.a25), 1);
    const tGB = (s(sg, ven.a26) + p.K * tTempB) / (s(sg, ven.a25) + p.K);
    const pesoGml = cociente(s(sg, ven.a25), s(sg, "y25"), 0);
    const pesoTemp = cociente(s(st, ven.a25), s(st, "y25"), 0);
    const peso = p.peso_anualizar === "red_temporada" ? pesoTemp : pesoGml;
    const rTemp = cociente(s(st, "R25"), s(st, "C25"), 1);
    const rG = (s(sg, "R25") + p.K_resto * rTemp) / (s(sg, "C25") + p.K_resto);

    const porTienda = e.cubetas.get(g) ?? new Map<string, VentaTiendaMotor>();
    for (const tId of [...porTienda.keys()].filter((t) => tiendas.has(t)).sort(ordenTiendas)) {
      const tienda = tiendas.get(tId) as TiendaMotor;
      const v = porTienda.get(tId);
      const avisos: CodigoAvisoMesa[] = [...ag];
      const A = u(v, "A");
      const W: Ventanas = { u25: u(v, "W25"), u26: u(v, "W26") };
      const B: Ventanas = { u25: u(v, ven.a25), u26: u(v, ven.a26) };
      const y25 = u(v, "y25");
      let cierre: number;
      let siguiente: number | null;
      let ritmo: number | null;
      let ritmoSig: number | null = null;

      if (tienda.tratamiento === "nueva") {
        avisos.push("tienda_nueva");
        const restoMeses = MESES_DEL_ANIO - m;
        if (p.ritmo_nueva === "ritmo_red") {
          ritmo = tG;
          cierre = A + u(v, "C26") * tG * (restoMeses / p.meses_ventana_corta);
        } else {
          ritmo = rG;
          cierre = A + (restoMeses > 0 ? u(v, "C26") * rG : 0);
        }
        if (peso > 0) siguiente = B.u26 / peso / divInv;
        else {
          siguiente = null;
          avisos.push("sin_dato");
        }
      } else {
        const w = ritmoEncogido({ propio26: W.u26, propio25: W.u25, red: tG, k: p.k, min: p.ritmo_min, max: p.ritmo_max });
        ritmo = w.ritmo;
        if (w.acotado) avisos.push("ritmo_acotado");
        const resto = u(v, "R25") * w.ritmo;
        cierre = A + (invierno && p.corr_inv_en_cierre ? resto / corrInv.valor : resto);
        const enVentana = p.ventana_anualizar === "anual" ? y25 : B.u25;
        if (enVentana < p.umbral_anualizar) {
          avisos.push("anualizada");
          if (peso > 0) {
            siguiente = B.u26 / peso / divInv;
            if (p.anualizar_cierre) cierre = Math.max(A, B.u26 / peso);
          } else {
            siguiente = null;
            avisos.push("sin_dato");
          }
        } else {
          const b = temp === "todo_el_ano" || temp === null ? w : ritmoEncogido({ propio26: B.u26, propio25: B.u25, red: tGB, k: p.k, min: p.ritmo_min, max: p.ritmo_max });
          if (b.acotado && !avisos.includes("ritmo_acotado")) avisos.push("ritmo_acotado");
          ritmoSig = b.ritmo;
          siguiente = (y25 * b.ritmo) / divInv;
        }
        if (y25 === 0 && W.u25 === 0 && W.u26 === 0 && A === 0 && !avisos.includes("sin_dato")) avisos.push("sin_dato");
      }

      if (tienda.cierra_en_y) {
        // Cierra en Y: no venderá el resto del año ni existe en Y+1 (§5.1.2).
        cierre = A;
        siguiente = null;
        ritmoSig = null;
      }

      const mesesW = m - p.mes_inicio_ritmo + 1;
      if (v && W.u26 > 0 && mesesW > 0 && v.stock < W.u26 / mesesW && tG < 0.9) avisos.push("posible_quiebre");

      const cierreEntero = Math.max(redondear(cierre, p.redondeo), A, 0);
      const historia = [u(v, "y23"), u(v, "y24"), y25, A].map((x, idx) => {
        const anio = e.anio - 3 + idx;
        return sinHistoria.has(anio) || !abiertaEnAnio(tienda, anio) ? null : x;
      });
      valores.push({
        gml_id: g,
        tienda_id: tId,
        tratamiento: tienda.tratamiento,
        temporada: temp,
        historia,
        real_corte: A,
        mismo_periodo_ant: u(v, "I25"),
        ritmo: ritmo === null ? null : r4(ritmo),
        ritmo_siguiente: ritmoSig === null ? null : r4(ritmoSig),
        cierre: cierreEntero,
        siguiente: siguiente === null ? null : Math.max(redondear(siguiente, p.redondeo), 0),
        venta_soles: v ? Math.round(v.soles * 100) / 100 : null,
        costo: v ? Math.round(v.costo * 100) / 100 : null,
        avisos,
      });
    }
  }
  return { valores, corrInv, avisos: avisosGml };
}

/** Texto canónico de los parámetros (claves ordenadas) para la huella (R7). */
export function parametrosCanonicosMotor(p: ParametrosMotorMesa): string {
  const ordenar = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(ordenar);
    if (v !== null && typeof v === "object") return Object.fromEntries(Object.keys(v as Record<string, unknown>).sort().map((k) => [k, ordenar((v as Record<string, unknown>)[k])]));
    return v;
  };
  return JSON.stringify(ordenar(p));
}

/** Lo que entra en la huella de una corrida (§2.1 e): misma huella ⇒ mismos valores. Quien llama le aplica md5. */
export function textoHuellaCorrida(a: { versionMotor: number; parametros: ParametrosMotorMesa; huellaCargas: string; huellaMaestros: string }): string {
  return [`v${a.versionMotor}`, parametrosCanonicosMotor(a.parametros), a.huellaCargas, a.huellaMaestros].join("|");
}

/** ¿Dos juegos de parámetros son iguales? (`403 parametros_solo_admin` si el planner pide otros [D8]). */
export const mismosParametros = (a: ParametrosMotorMesa, b: ParametrosMotorMesa): boolean => parametrosCanonicosMotor(a) === parametrosCanonicosMotor(b);

/** Fusiona los parámetros pedidos sobre los vigentes. */
export function fusionarParametros(vigentes: ParametrosMotorMesa, pedidos: Partial<ParametrosMotorMesa> | undefined): ParametrosMotorMesa {
  return { ...vigentes, ...(pedidos ?? {}) };
}

/** `parametros` guardados → `ParametrosMotorMesa` (lo que falte toma el defecto; una corrida vieja sigue leyéndose). */
export function parametrosMotorDe(json: unknown): ParametrosMotorMesa {
  const o = json !== null && typeof json === "object" && !Array.isArray(json) ? (json as Partial<ParametrosMotorMesa>) : {};
  return { ...PARAMETROS_MOTOR_DEFECTO, ...o };
}

/** Meses publicados que faltan entre enero de `Y−1` y `k'` (`409 mes_faltante`, R32). `publicados`: `aaaa-mm`. */
export function mesesFaltantes(anio: number, kPrima: number, publicados: ReadonlySet<string>): string[] {
  const faltan: string[] = [];
  for (let y = anio - 1; y <= anio; y++) {
    const hasta = y === anio ? kPrima : MESES_DEL_ANIO;
    for (let mm = 1; mm <= hasta; mm++) {
      const clave = `${y}-${pad(mm)}`;
      if (!publicados.has(clave)) faltan.push(clave);
    }
  }
  return faltan;
}

/** Años de la historia (`Y−3`, `Y−2`) con algún mes sin publicar (aviso global `historia_incompleta`, no error). */
export function aniosSinHistoria(anio: number, publicados: ReadonlySet<string>): number[] {
  const salida: number[] = [];
  for (const y of [anio - 3, anio - 2]) {
    for (let mm = 1; mm <= MESES_DEL_ANIO; mm++) {
      if (!publicados.has(`${y}-${pad(mm)}`)) {
        salida.push(y);
        break;
      }
    }
  }
  return salida;
}
