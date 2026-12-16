import type { Mes } from "@/lib/compras/tipos";
import { claveDeFila, demandaDeFila, filasFlujo, type FilaCerradaFlujo } from "@/lib/flujo/filas";
import { extenderDemanda } from "@/lib/flujo/imi";
import { MESES_VPM } from "@/lib/flujo/tipos";
import type { BaseVenta, DecisionAnioApi, Dispersa, EstadoDecisionNecesidades, GrupoNecesidades, OrigenDecisionNecesidades } from "./tipos-api";

/**
 * Las entradas de Necesidades de compra por GMLam (ficha 08l, §2.1, §2.2 y R14 a R19). Puro: parte de lo que ya calculó el Flujo
 * (`FlujoCalculado`: sus filas, su cerrada y sus partes sin fila) y NO relee stock, compras ni proyección (regla de oro: «las entradas cuadran
 * con `/api/flujo`», que aquí se comprueba con `cuadreConFlujo`).
 *
 *   - R14: una GMLam = todas las filas del Flujo con el mismo `gml_id` y la misma agrupación, cualquiera sea la equivalencia. Por mes se suman
 *     `stock_k.total`, `ingresos`, `posibles_por_mes`, `reposicion` y `demanda` (las filas sin curva traen demanda 0).
 *   - R2: la venta de los 3 meses posteriores a `H` sale de `extenderDemanda(venta, true)`.
 *   - R16: estado de decisión por año con el sello `sin_decidir` de los registros de cadena (el «Sin decidir» del Flujo).
 *   - R17: con «Solo decididas», cada registro (fila × año) aporta venta solo si está resuelto; las filas de tienda siguen a su cadena.
 *   - R19: la GMLam toda en cero se omite (`gmlam_vacias`).
 */

// ─── Entrada ───

/** Un mes proyectado de una fila del Flujo: lo que se suma (`MesProyectado` lo cumple). */
export type MesFlujoParaInsumos = { demanda: number; ingresos: number; reposicion: number };

/** Una fila del Flujo: lo que se suma (`FilaCalculada` lo cumple). */
export type FilaFlujoParaInsumos = {
  clave: string;
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  sin_curva: boolean;
  stock_k: { total: number };
  posibles_por_mes: readonly number[];
  proyeccion: { meses: readonly MesFlujoParaInsumos[] };
};

/** Un registro de la proyección (fila × año) con el sello del Flujo (`FilaCerradaApi` lo cumple). */
export type RegistroProyeccion = FilaCerradaFlujo & { sin_decidir?: boolean };

/** Origen, autor y fecha de un registro de cadena (la lectura liviana de `src/lib/proyeccion/servicio.ts`). Solo para quien ve autores. */
export type OrigenRegistroCadena = {
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  anio: number;
  origen: string | null;
  decidido_at: string | null;
  decidido_por_nombre: string | null;
};

export type EntradaInsumos = {
  /** `k'+1 … H`. */
  periodos: readonly Mes[];
  filas: readonly FilaFlujoParaInsumos[];
  /** Los registros de la proyección que usó el Flujo (cadena y tiendas, todos los años leídos). */
  registros: readonly RegistroProyeccion[];
  /** `conSellosDeViva(fuente)`: sin sellos (la cerrada antes del paso), todo cuenta como resuelto. */
  con_sellos: boolean;
  base: BaseVenta;
  /** `gml_id → grupo` (R23); lo que no esté, «otros». */
  grupo_de: (gmlId: string) => GrupoNecesidades;
  /** Partes pendientes sin fila en el Flujo (`ResultadoFlujo.sin_fila`). */
  sin_fila: readonly { unidades: number }[];
  /** Unidades recibidas después de `H` (`ResultadoFlujo.fuera_de_horizonte`). */
  fuera_de_horizonte: number;
  /** Fuente de la proyección: con otra que la viva, aviso `proyeccion_no_viva`. */
  es_viva: boolean;
};

// ─── Salida ───

export type DecisionAnio = { estado: EstadoDecisionNecesidades; venta_anio: number };

/** Una GMLam con sus entradas, sin redondear ni indexar (el servicio la serializa). */
export type GmlamEntradas = {
  clave: string;
  gml_id: string;
  agrupacion_marca_id: string;
  /** Equivalencias de sus filas (sin repetir, en orden). */
  equivalencias: string[];
  /** Alguna de sus filas no tiene equivalencia. */
  con_fila_gml: boolean;
  grupo: GrupoNecesidades;
  decision: Map<number, DecisionAnio>;
  stock_ini: number;
  venta: number[];
  venta_extra: [number, number, number];
  con_oc: number[];
  posibles: number[];
  reposicion_ic: number[];
  /** Con «Solo decididas»: índices (horizonte y extra) con venta excluida por pendiente. */
  sin_decidir: number[];
  /** Alguna de sus filas no tiene curva (venta 0 por eso). */
  sin_curva: boolean;
};

export type CuadreFlujo = {
  cuadra: boolean;
  /** Diferencia absoluta mayor de cada renglón (0 = cuadra). `venta` es `null` con «Solo decididas» (no aplica). */
  stock: number;
  con_oc: number;
  posibles: number;
  venta: number | null;
  reposicion_ic: number;
};

export type AvisoInsumos =
  | { codigo: "descuadre_flujo" }
  | { codigo: "proyeccion_no_viva" }
  | { codigo: "horizonte_corto" }
  | { codigo: "sin_fila"; n: number }
  | { codigo: "fuera_de_horizonte"; n: number }
  | { codigo: "sin_curva"; n: number }
  | { codigo: "gmlam_vacias"; n: number };

export type ResultadoInsumos = {
  /** Sin las vacías (R19), en el orden de la primera fila del Flujo de cada GMLam. */
  filas: GmlamEntradas[];
  /** Todas, también las vacías (para el cuadre y las pruebas). */
  todas: GmlamEntradas[];
  cuadre: CuadreFlujo;
  avisos: AvisoInsumos[];
  horizonte_corto: boolean;
};

/** Tolerancia del cuadre con el Flujo (R18). */
export const TOLERANCIA_CUADRE = 1e-6;
const CASI_CERO = 1e-9;

// ─── Piezas ───

/** La clave de una GMLam: `${gml_id}|${agrupacion_marca_id}`. */
export const claveGmlam = (gmlId: string, agrupacionId: string): string => `${gmlId}|${agrupacionId}`;

/** R2: la venta de los 3 meses posteriores a `H` con `extenderDemanda`, y si cicla (menos de 12 meses: `horizonte_corto`). */
export function ventaExtraDe(venta: readonly number[]): { venta_extra: [number, number, number]; cicla: boolean } {
  const ext = extenderDemanda(venta, true);
  const n = venta.length;
  return { venta_extra: [ext[n] ?? 0, ext[n + 1] ?? 0, ext[n + 2] ?? 0], cicla: n < MESES_VPM };
}

/** Los años de los meses, sin repetir y en orden. */
export const aniosDe = (periodos: readonly Mes[]): number[] => [...new Set(periodos.map((m) => Number(m.slice(0, 4))))].sort((a, b) => a - b);

/** Clave del registro de cadena de un registro (las filas de tienda miran la de su cadena) y su año. */
const claveRegistro = (r: Pick<RegistroProyeccion, "gml_id" | "equivalencia_id" | "agrupacion_marca_id" | "anio">) => `${claveDeFila(r)}#${r.anio}`;

/**
 * R17: qué registros de cadena están resueltos. Resuelto = sin el sello `sin_decidir` (un registro sin decidir que no bloquea el cierre cuenta
 * como resuelto, igual que en el cierre). Sin sellos, todos.
 */
export function pendientesDeCadena(registros: readonly RegistroProyeccion[], conSellos: boolean): Set<string> {
  const pendientes = new Set<string>();
  if (!conSellos) return pendientes;
  for (const r of registros) if (r.tienda_id === null && r.sin_decidir === true) pendientes.add(claveRegistro(r));
  return pendientes;
}

/** R17: los registros que aportan venta con «Solo decididas»: los de cadena resueltos y las tiendas cuya cadena está resuelta. */
export function registrosDecididos(registros: readonly RegistroProyeccion[], conSellos: boolean): RegistroProyeccion[] {
  const pendientes = pendientesDeCadena(registros, conSellos);
  return registros.filter((r) => !pendientes.has(claveRegistro(r)));
}

/**
 * R16: el estado de decisión de cada GMLam en cada año, más la venta vigente del año (`Σ total` de base y tiendas). Sin registros de cadena
 * del año: «Sin proyección»; alguno pendiente: «Pendiente»; si no, «Decidida».
 */
export function decisionesPorGmlam(registros: readonly RegistroProyeccion[], anios: readonly number[], conSellos: boolean): Map<string, Map<number, DecisionAnio>> {
  const acum = new Map<string, Map<number, { cadena: number; pendientes: number; venta: number }>>();
  const dentro = new Set(anios);
  for (const r of registros) {
    if (!dentro.has(r.anio)) continue;
    const clave = claveGmlam(r.gml_id, r.agrupacion_marca_id);
    let porAnio = acum.get(clave);
    if (!porAnio) {
      porAnio = new Map();
      acum.set(clave, porAnio);
    }
    const a = porAnio.get(r.anio) ?? { cadena: 0, pendientes: 0, venta: 0 };
    a.venta += Number.isFinite(r.total) ? r.total : 0;
    if (r.tienda_id === null) {
      a.cadena += 1;
      if (conSellos && r.sin_decidir === true) a.pendientes += 1;
    }
    porAnio.set(r.anio, a);
  }
  const salida = new Map<string, Map<number, DecisionAnio>>();
  for (const [clave, porAnio] of acum) {
    const m = new Map<number, DecisionAnio>();
    for (const [anio, a] of porAnio) m.set(anio, { estado: a.cadena === 0 ? "sin_proyeccion" : a.pendientes > 0 ? "pendiente" : "decidida", venta_anio: a.venta });
    salida.set(clave, m);
  }
  return salida;
}

/** La decisión de una GMLam en todos los años: los que no tienen registros, «Sin proyección» con venta 0. */
function decisionCompleta(m: Map<number, DecisionAnio> | undefined, anios: readonly number[]): Map<number, DecisionAnio> {
  return new Map(anios.map((anio) => [anio, m?.get(anio) ?? { estado: "sin_proyeccion" as const, venta_anio: 0 }]));
}

/**
 * R16: origen, autor y fecha de la decisión por GMLam y año, de los registros de cadena: el origen común o `mixto`; autor y fecha del decidido
 * más reciente. Solo para admin, planner y gerente de compras (al comprador no le viajan).
 */
export function origenesPorGmlam(registros: readonly OrigenRegistroCadena[]): Map<string, Map<number, Pick<DecisionAnioApi, "origen" | "por" | "fecha">>> {
  const acum = new Map<string, Map<number, { origenes: Set<string>; fecha: string | null; por: string | null }>>();
  for (const r of registros) {
    const clave = claveGmlam(r.gml_id, r.agrupacion_marca_id);
    let porAnio = acum.get(clave);
    if (!porAnio) {
      porAnio = new Map();
      acum.set(clave, porAnio);
    }
    const a = porAnio.get(r.anio) ?? { origenes: new Set<string>(), fecha: null, por: null };
    if (r.origen) a.origenes.add(r.origen);
    if (r.decidido_at && (a.fecha === null || r.decidido_at > a.fecha)) {
      a.fecha = r.decidido_at;
      a.por = r.decidido_por_nombre;
    }
    porAnio.set(r.anio, a);
  }
  const salida = new Map<string, Map<number, Pick<DecisionAnioApi, "origen" | "por" | "fecha">>>();
  for (const [clave, porAnio] of acum) {
    const m = new Map<number, Pick<DecisionAnioApi, "origen" | "por" | "fecha">>();
    for (const [anio, a] of porAnio) {
      const origenes = [...a.origenes];
      const origen: OrigenDecisionNecesidades | undefined =
        origenes.length === 0 ? undefined : origenes.length > 1 ? "mixto" : (origenes[0] as OrigenDecisionNecesidades);
      m.set(anio, { ...(origen ? { origen } : {}), ...(a.por ? { por: a.por } : {}), ...(a.fecha ? { fecha: a.fecha } : {}) });
    }
    salida.set(clave, m);
  }
  return salida;
}

/**
 * R17: la demanda de cada fila del Flujo (por clave) con solo los registros decididos, con las funciones puras del Flujo (`filasFlujo` y
 * `demandaDeFila`). Una clave que se queda sin registros decididos no aparece (demanda 0).
 */
export function demandaDecididaPorFila(registros: readonly RegistroProyeccion[], conSellos: boolean, periodos: readonly Mes[]): Map<string, number[]> {
  const anioBase = Number((periodos[0] ?? "0000-01").slice(0, 4));
  const filas = filasFlujo(registrosDecididos(registros, conSellos), [], anioBase);
  return new Map(filas.map((f) => [f.clave, demandaDeFila(f, periodos)]));
}

/** Pares `[índice, unidades]` con valor ≠ 0. */
export function dispersa(serie: readonly number[], redondear: (x: number) => number = (x) => x): Dispersa {
  const salida: Dispersa = [];
  serie.forEach((x, i) => {
    const v = redondear(x);
    if (v !== 0) salida.push([i, v]);
  });
  return salida;
}

const esVacia = (g: GmlamEntradas): boolean => {
  const cero = (xs: readonly number[]) => xs.every((x) => Math.abs(x) < CASI_CERO);
  return Math.abs(g.stock_ini) < CASI_CERO && cero(g.venta) && cero(g.venta_extra) && cero(g.con_oc) && cero(g.posibles) && cero(g.reposicion_ic);
};

/**
 * R18: Σ de las filas del Flujo frente a Σ de las GMLam (todas, también las vacías), con tolerancia `1e-6`. Con «Solo decididas» la venta no
 * aplica. Por construcción cuadra: es la red que ataja una fila perdida o sumada dos veces.
 */
export function cuadreConFlujo(filas: readonly FilaFlujoParaInsumos[], gmlam: readonly GmlamEntradas[], n: number, base: BaseVenta): CuadreFlujo {
  const ceros = () => new Array<number>(n).fill(0);
  const flujo = { stock: 0, con_oc: ceros(), posibles: ceros(), venta: ceros(), reposicion_ic: ceros() };
  for (const f of filas) {
    flujo.stock += f.stock_k.total;
    for (let i = 0; i < n; i++) {
      const m = f.proyeccion.meses[i];
      flujo.con_oc[i] += m?.ingresos ?? 0;
      flujo.posibles[i] += f.posibles_por_mes[i] ?? 0;
      flujo.venta[i] += m?.demanda ?? 0;
      flujo.reposicion_ic[i] += m?.reposicion ?? 0;
    }
  }
  const nuestro = { stock: 0, con_oc: ceros(), posibles: ceros(), venta: ceros(), reposicion_ic: ceros() };
  for (const g of gmlam) {
    nuestro.stock += g.stock_ini;
    for (let i = 0; i < n; i++) {
      nuestro.con_oc[i] += g.con_oc[i] ?? 0;
      nuestro.posibles[i] += g.posibles[i] ?? 0;
      nuestro.venta[i] += g.venta[i] ?? 0;
      nuestro.reposicion_ic[i] += g.reposicion_ic[i] ?? 0;
    }
  }
  const dif = (a: readonly number[], b: readonly number[]) => a.reduce((mx, x, i) => Math.max(mx, Math.abs(x - (b[i] ?? 0))), 0);
  const c = {
    stock: Math.abs(flujo.stock - nuestro.stock),
    con_oc: dif(flujo.con_oc, nuestro.con_oc),
    posibles: dif(flujo.posibles, nuestro.posibles),
    venta: base === "decidido_o_propuesto" ? dif(flujo.venta, nuestro.venta) : null,
    reposicion_ic: dif(flujo.reposicion_ic, nuestro.reposicion_ic),
  };
  const cuadra = [c.stock, c.con_oc, c.posibles, c.venta ?? 0, c.reposicion_ic].every((x) => x <= TOLERANCIA_CUADRE);
  return { cuadra, ...c };
}

// ─── Armado ───

/** R14 a R19: las entradas por GMLam desde las filas del Flujo. */
export function armarInsumos(e: EntradaInsumos): ResultadoInsumos {
  const n = e.periodos.length;
  const anios = aniosDe(e.periodos);
  const decisiones = decisionesPorGmlam(e.registros, anios, e.con_sellos);
  const decidida = e.base === "solo_decididas" ? demandaDecididaPorFila(e.registros, e.con_sellos, e.periodos) : null;

  const porClave = new Map<string, GmlamEntradas>();
  for (const f of e.filas) {
    const clave = claveGmlam(f.gml_id, f.agrupacion_marca_id);
    let g = porClave.get(clave);
    if (!g) {
      g = {
        clave,
        gml_id: f.gml_id,
        agrupacion_marca_id: f.agrupacion_marca_id,
        equivalencias: [],
        con_fila_gml: false,
        grupo: e.grupo_de(f.gml_id),
        decision: decisionCompleta(decisiones.get(clave), anios),
        stock_ini: 0,
        venta: new Array<number>(n).fill(0),
        venta_extra: [0, 0, 0],
        con_oc: new Array<number>(n).fill(0),
        posibles: new Array<number>(n).fill(0),
        reposicion_ic: new Array<number>(n).fill(0),
        sin_decidir: [],
        sin_curva: false,
      };
      porClave.set(clave, g);
    }
    if (f.equivalencia_id === null) g.con_fila_gml = true;
    else if (!g.equivalencias.includes(f.equivalencia_id)) g.equivalencias.push(f.equivalencia_id);
    if (f.sin_curva) g.sin_curva = true;
    g.stock_ini += f.stock_k.total;
    // Con «Solo decididas», la demanda de la fila con sus registros resueltos; una fila sin curva sigue en 0, como en el Flujo.
    const demandaDecidida = decidida && !f.sin_curva ? (decidida.get(f.clave) ?? null) : null;
    for (let i = 0; i < n; i++) {
      const m = f.proyeccion.meses[i];
      g.con_oc[i] += m?.ingresos ?? 0;
      g.posibles[i] += f.posibles_por_mes[i] ?? 0;
      g.reposicion_ic[i] += m?.reposicion ?? 0;
      g.venta[i] += decidida ? (demandaDecidida?.[i] ?? 0) : (m?.demanda ?? 0);
    }
  }

  // Venta extra (R2) y, con «Solo decididas», los meses con venta excluida (R17): la diferencia con la venta completa, también en los extra.
  const completa = decidida ? new Map<string, number[]>() : null;
  if (completa) {
    for (const f of e.filas) {
      const clave = claveGmlam(f.gml_id, f.agrupacion_marca_id);
      const serie = completa.get(clave) ?? new Array<number>(n).fill(0);
      for (let i = 0; i < n; i++) serie[i] += f.proyeccion.meses[i]?.demanda ?? 0;
      completa.set(clave, serie);
    }
  }
  const cicla = n < MESES_VPM;
  for (const g of porClave.values()) {
    g.venta_extra = ventaExtraDe(g.venta).venta_extra;
    const full = completa?.get(g.clave);
    if (full) {
      const extFull = extenderDemanda(full, true);
      const extNuestra = [...g.venta, ...g.venta_extra];
      for (let i = 0; i < n + 3; i++) if (Math.abs((extFull[i] ?? 0) - (extNuestra[i] ?? 0)) > CASI_CERO) g.sin_decidir.push(i);
    }
  }

  const todas = [...porClave.values()];
  const filas = todas.filter((g) => !esVacia(g));
  const cuadre = cuadreConFlujo(e.filas, todas, n, e.base);

  const avisos: AvisoInsumos[] = [];
  if (!cuadre.cuadra) avisos.push({ codigo: "descuadre_flujo" });
  if (!e.es_viva) avisos.push({ codigo: "proyeccion_no_viva" });
  if (cicla) avisos.push({ codigo: "horizonte_corto" });
  const sinFila = e.sin_fila.reduce((a, p) => a + p.unidades, 0);
  if (sinFila > 0) avisos.push({ codigo: "sin_fila", n: Math.round(sinFila) });
  if (e.fuera_de_horizonte > 0) avisos.push({ codigo: "fuera_de_horizonte", n: Math.round(e.fuera_de_horizonte) });
  const conSinCurva = filas.filter((g) => g.sin_curva).length;
  if (conSinCurva > 0) avisos.push({ codigo: "sin_curva", n: conSinCurva });
  if (todas.length > filas.length) avisos.push({ codigo: "gmlam_vacias", n: todas.length - filas.length });

  return { filas, todas, cuadre, avisos, horizonte_corto: cicla };
}
