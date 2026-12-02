import type { EstadoCompra } from "@/lib/compras/tipos";
import type { HitoConfirmable } from "@/lib/compras/agrupadores/tipos";
import type { EstadoLogistico, LineaLlegadaApi } from "./tipos-api";

/**
 * Stock y llegadas de la mesa de decisión (ficha 07j §5.6, decisión 188; spec §6). PURO: sin base ni reloj (`hoy` entra como parámetro, en hora
 * de Lima). El servidor (`servicio-stock.ts`) lee el stock publicado con el reparto del flujo de M8 (`stockPorFila`), las compras con
 * `leerRegistrosCompras` y `ingresosPorFila` (los dos con `estados`, B4), la venta de los meses puente con `mesa_vector2` (meses de `Y`) y `leerMesesDeAnio` (meses de `Y+1`) y los embarques; aquí
 * solo se suma y se clasifica.
 *
 *  - Stock hoy (est.) = `max(0, stock(k') + recepciones de (k', mes(hoy)] − venta proyectada de los meses puente k'+1 … mes(hoy)−1)`, por
 *    GML × agrupación (el piso en 0 va por GML × agrupación) y sumado a la lámina.
 *  - Por llegar = entregas PENDIENTES (`pendientesPorEntrega`: lo recibido ya no está pendiente, así que ninguna unidad cuenta a la vez en
 *    stock y en llegadas, R19) de compras borrador («estimado»), confirmada y recibida. «A dic» = periodo ≤ diciembre de `Y`, incluidas las
 *    vencidas («por ingresar»); «después» = el resto.
 *  - Cobertura = (stock hoy + por llegar a dic + por llegar después) ÷ (unidades de `Y+1` ÷ 12), un decimal; `"inf"` si `Y+1` = 0 y hay algo;
 *    `null` («—») si todo es 0.
 */

// ─── Meses ───

const mesDe = (fecha: string): string => fecha.slice(0, 7);

/** `aaaa-mm` desplazado `n` meses. */
export function sumarMesMesa(mes: string, n: number): string {
  const i = Number(mes.slice(0, 4)) * 12 + (Number(mes.slice(5, 7)) - 1) + n;
  const a = Math.floor(i / 12);
  const m = i - a * 12 + 1;
  return `${a}-${String(m).padStart(2, "0")}`;
}

/** Meses puente: los terminados sin publicar, `k'+1 … mes(hoy)−1` (vacío si `k'` es el mes anterior al de hoy o posterior). `hoy` = `aaaa-mm[-dd]`. */
export function mesesPuente(kPrima: string, hoy: string): string[] {
  const salida: string[] = [];
  const tope = mesDe(hoy);
  for (let m = sumarMesMesa(kPrima, 1); m < tope; m = sumarMesMesa(m, 1)) salida.push(m);
  return salida;
}

/**
 * Reparte los meses puente según de dónde sale su venta proyectada en la proyección del año `anio`:
 *  - `dentro` (meses de `Y`): `mesa_vector2` los suma; `rango` es lo que se le pide (primer día de cada mes).
 *  - `siguiente` (meses de `Y+1`, p. ej. enero cuando `k'` = diciembre): la MISMA proyección trae las filas de `Y+1` con sus `meses`; el servidor
 *    los suma en TypeScript (`ventaDeMeses`), porque `mesa_vector2` solo suma `Y`.
 *  - `fuera`: ningún registro de la proyección los trae (otro año): su venta no se descuenta y la pantalla lo dice.
 */
export function rangoPuente(
  meses: readonly string[],
  anio: number
): { rango: { desde: string; hasta: string } | null; dentro: string[]; siguiente: string[]; fuera: string[] } {
  const anioDe = (m: string) => Number(m.slice(0, 4));
  const dentro = meses.filter((m) => anioDe(m) === anio);
  const siguiente = meses.filter((m) => anioDe(m) === anio + 1);
  const fuera = meses.filter((m) => anioDe(m) !== anio && anioDe(m) !== anio + 1);
  return { rango: dentro.length ? { desde: `${dentro[0]}-01`, hasta: `${dentro[dentro.length - 1]}-01` } : null, dentro, siguiente, fuera };
}

/** Registro de un año de una fila de la proyección con su reparto mensual (12 enteros; `null` si no lo tiene). */
export type MesesFila = { gml_id: string; agrupacion_marca_id: string; meses: readonly (number | null)[] | null };

/**
 * Venta proyectada de unos meses (`aaaa-mm`, todos del año de los registros) por GML × agrupación: Σ `meses[mes − 1]` de cada registro, sin
 * tuplas en cero (lo mismo que hace `mesa_vector2` con los meses de `Y`).
 */
export function ventaDeMeses(filas: readonly MesesFila[], meses: readonly string[]): HechoAgrupacion[] {
  const indices = meses.map((m) => Number(m.slice(5, 7)) - 1).filter((i) => i >= 0 && i < 12);
  const suma = new Map<string, HechoAgrupacion>();
  for (const f of filas) {
    if (!f.meses) continue;
    let u = 0;
    for (const i of indices) u += Number(f.meses[i] ?? 0) || 0;
    if (u === 0) continue;
    const k = `${f.gml_id}|${f.agrupacion_marca_id}`;
    const hay = suma.get(k);
    if (hay) hay.unidades += u;
    else suma.set(k, { gml_id: f.gml_id, agrupacion_marca_id: f.agrupacion_marca_id, unidades: u });
  }
  return [...suma.values()].filter((h) => h.unidades !== 0).sort((a, b) => a.gml_id.localeCompare(b.gml_id) || a.agrupacion_marca_id.localeCompare(b.agrupacion_marca_id));
}

/**
 * Meses puente cuya venta NO se descuenta: todos si no hay proyección en trabajo; con proyección, solo los que ningún registro trae (`fuera`).
 */
export const puenteSinVentaDe = (pu: Pick<ReturnType<typeof rangoPuente>, "dentro" | "siguiente" | "fuera">, hayProyeccion: boolean): string[] =>
  hayProyeccion ? [...pu.fuera] : [...pu.dentro, ...pu.siguiente, ...pu.fuera];

/** Recepción que entra al puente: registrada DESPUÉS de `k'` (la de `k'` o antes ya está en el stock publicado) y hasta el mes de hoy. */
export const esRecepcionPuente = (periodo: string, kPrima: string, hoy: string): boolean => periodo > kPrima && periodo <= mesDe(hoy);

// ─── Reglas ───

/** `max(0, stock(k') + recepciones del puente − venta del puente)`, entero. */
export function stockHoy(a: { stockKPrima: number; recepcionesPuente: number; ventaPuente: number }): number {
  return Math.max(0, Math.round(a.stockKPrima + a.recepcionesPuente - a.ventaPuente));
}

/** Rango de avance de un embarque: 0 sin zarpe confirmado, 1 zarpe, 2 arribo, 3 ingreso al CD (o inicio operativo, o recibido). */
const RANGO: Record<HitoConfirmable, number> = { zarpe: 1, arribo: 2, ingreso_cd: 3, inicio_operativo: 3 };

/**
 * Estado logístico de una entrega pendiente (08b-1b): borrador → `estimado`; sin embarque (o con unidades sin asignar a ninguno) o sin zarpe
 * confirmado → `por_embarcar`; zarpe sin arribo → `transito`; arribo sin ingreso al CD → `aduana`; ingreso al CD sin ingreso al stock →
 * `almacen_sin_ingresar`. Con varios embarques manda el MENOS avanzado (lo pendiente puede estar en cualquiera). Un embarque `local` no tiene
 * arribo: del zarpe pasa al CD.
 */
export function estadoLogistico(a: {
  estadoCompra: EstadoCompra;
  embarques: readonly { hito_confirmado: HitoConfirmable | null; recibido: boolean }[];
  sinAsignar: boolean;
}): EstadoLogistico {
  if (a.estadoCompra === "borrador") return "estimado";
  if (a.sinAsignar || a.embarques.length === 0) return "por_embarcar";
  const rango = Math.min(...a.embarques.map((e) => (e.recibido ? 3 : e.hito_confirmado ? RANGO[e.hito_confirmado] : 0)));
  if (rango >= 3) return "almacen_sin_ingresar";
  if (rango === 2) return "aduana";
  if (rango === 1) return "transito";
  return "por_embarcar";
}

/** Cobertura en meses de venta de `Y+1`, con un decimal; `"inf"` si `Y+1` = 0 y hay stock o llegadas; `null` si todo es 0. */
export function cobertura(stock: number, llegadas: number, unidadesSiguiente: number): number | "inf" | null {
  const disponible = Math.max(0, stock) + Math.max(0, llegadas);
  if (unidadesSiguiente <= 0) return disponible > 0 ? "inf" : null;
  return Math.round((disponible / (unidadesSiguiente / 12)) * 10) / 10;
}

// ─── Llegadas ───

/** Una entrega pendiente que cae en un GML × agrupación (de `ingresosPorFila` con `estados`), con lo que muestra la ventana flotante. */
export type CandidataLlegada = {
  gml_id: string;
  agrupacion_marca_id: string;
  /** `aaaa-mm` de la entrega. */
  periodo: string;
  /** Periodo ≤ `k'` y aún pendiente («por ingresar»). */
  vencida: boolean;
  pendiente: number;
  compra_numero: string;
  numero_oc: string | null;
  embarque: string | null;
  marca: string | null;
  gml: string | null;
  estado: EstadoLogistico;
};

const claveLinea = (c: CandidataLlegada) => [c.periodo, c.vencida ? 1 : 0, c.compra_numero, c.numero_oc ?? "", c.embarque ?? "", c.marca ?? "", c.gml ?? "", c.estado].join("|");
const compararLineas = (a: LineaLlegadaApi, b: LineaLlegadaApi): number =>
  a.periodo.localeCompare(b.periodo) || a.compra_numero.localeCompare(b.compra_numero, "es") || (a.marca ?? "").localeCompare(b.marca ?? "", "es") || (a.gml ?? "").localeCompare(b.gml ?? "", "es") || a.estado.localeCompare(b.estado);

/**
 * Parte las candidatas en «a dic» (periodo ≤ diciembre de `anio`, incluidas las vencidas) y «después», juntando las líneas que se verían iguales
 * (un lote reparte una entrega en varias equivalencias de un mismo GML). Los totales salen de la MISMA lista que el detalle (R18).
 */
export function llegadasDe(candidatas: readonly CandidataLlegada[], anio: number): { dic: LineaLlegadaApi[]; siguiente: LineaLlegadaApi[]; totalDic: number; totalSiguiente: number } {
  const tope = `${anio}-12`;
  const juntas = new Map<string, LineaLlegadaApi>();
  for (const c of candidatas) {
    if (c.pendiente <= 0) continue;
    const k = claveLinea(c);
    const hay = juntas.get(k);
    if (hay) hay.unidades += c.pendiente;
    else juntas.set(k, { periodo: c.periodo, por_ingresar: c.vencida, compra_numero: c.compra_numero, numero_oc: c.numero_oc, embarque: c.embarque, marca: c.marca, gml: c.gml, estado: c.estado, unidades: c.pendiente });
  }
  const dic: LineaLlegadaApi[] = [];
  const siguiente: LineaLlegadaApi[] = [];
  for (const l of juntas.values()) (l.por_ingresar || l.periodo <= tope ? dic : siguiente).push(l);
  dic.sort(compararLineas);
  siguiente.sort(compararLineas);
  return { dic, siguiente, totalDic: dic.reduce((s, l) => s + l.unidades, 0), totalSiguiente: siguiente.reduce((s, l) => s + l.unidades, 0) };
}

// ─── La lámina ───

/** Unidades de un GML × agrupación (stock de `k'`, venta del puente). */
export type HechoAgrupacion = { gml_id: string; agrupacion_marca_id: string; unidades: number };

export type EntradaStockLamina = {
  /** `Y`: «a dic» es diciembre de este año. */
  anio: number;
  /** Último mes publicado (`aaaa-mm`). */
  kPrima: string;
  /** `aaaa-mm-dd` en hora de Lima. */
  hoy: string;
  gmlIds: ReadonlySet<string>;
  /** Agrupaciones activas, en orden (todas aparecen, aunque estén en 0). */
  agrupaciones: readonly string[];
  /** Stock de CD + tiendas activas del cierre de `k'` (reparto de M8). */
  stock: readonly HechoAgrupacion[];
  /** Recepciones registradas por mes de recepción (de cualquier mes: aquí se filtra el puente). */
  recepciones: readonly (HechoAgrupacion & { periodo: string })[];
  /** Venta proyectada de los meses puente (Σ `meses`). */
  ventaPuente: readonly HechoAgrupacion[];
  candidatas: readonly CandidataLlegada[];
  /** Unidades de `Y+1` por agrupación (la columna «{Y+1} u»): base de la cobertura. */
  unidadesSiguiente: ReadonlyMap<string, number>;
  /** Aviso infantil (§5.6): las llegadas se muestran como aviso y no como 0. */
  avisoInfantil: boolean;
};

export type StockAgrupacion = {
  stock_hoy: number;
  llegadas_dic: number | null;
  llegadas_siguiente: number | null;
  cobertura: number | "inf" | null;
  detalle: { dic: LineaLlegadaApi[]; siguiente: LineaLlegadaApi[] } | null;
};

export type StockLamina = {
  porAgrupacion: Map<string, StockAgrupacion>;
  total: { stock_hoy: number; llegadas_dic: number | null; llegadas_siguiente: number | null; cobertura: number | "inf" | null };
  /** Unidades de agrupaciones que no están activas (no tienen fila en la tabla): se informan en la nota. */
  fuera_de_tabla: { stock_hoy: number; llegadas: number };
};

/** Stock hoy, llegadas y cobertura por agrupación y de la lámina (§5.6). */
export function stockLamina(e: EntradaStockLamina): StockLamina {
  const clave = (g: string, a: string) => `${g}|${a}`;
  const base = new Map<string, { a: string; s: number; r: number; v: number }>();
  const celda = (h: { gml_id: string; agrupacion_marca_id: string }) => {
    const k = clave(h.gml_id, h.agrupacion_marca_id);
    let c = base.get(k);
    if (!c) {
      c = { a: h.agrupacion_marca_id, s: 0, r: 0, v: 0 };
      base.set(k, c);
    }
    return c;
  };
  for (const h of e.stock) if (e.gmlIds.has(h.gml_id)) celda(h).s += h.unidades;
  for (const h of e.recepciones) if (e.gmlIds.has(h.gml_id) && esRecepcionPuente(h.periodo, e.kPrima, e.hoy)) celda(h).r += h.unidades;
  for (const h of e.ventaPuente) if (e.gmlIds.has(h.gml_id)) celda(h).v += h.unidades;

  const stockPorAg = new Map<string, number>();
  for (const c of base.values()) stockPorAg.set(c.a, (stockPorAg.get(c.a) ?? 0) + stockHoy({ stockKPrima: c.s, recepcionesPuente: c.r, ventaPuente: c.v }));

  const candPorAg = new Map<string, CandidataLlegada[]>();
  for (const c of e.candidatas) {
    if (!e.gmlIds.has(c.gml_id)) continue;
    const l = candPorAg.get(c.agrupacion_marca_id);
    if (l) l.push(c);
    else candPorAg.set(c.agrupacion_marca_id, [c]);
  }

  const activas = new Set(e.agrupaciones);
  const porAgrupacion = new Map<string, StockAgrupacion>();
  let tStock = 0;
  let tDic = 0;
  let tSig = 0;
  let tUnidades = 0;
  for (const a of e.agrupaciones) {
    const s = stockPorAg.get(a) ?? 0;
    const ll = llegadasDe(candPorAg.get(a) ?? [], e.anio);
    const u = e.unidadesSiguiente.get(a) ?? 0;
    tStock += s;
    tDic += ll.totalDic;
    tSig += ll.totalSiguiente;
    tUnidades += u;
    porAgrupacion.set(
      a,
      e.avisoInfantil
        ? { stock_hoy: s, llegadas_dic: null, llegadas_siguiente: null, cobertura: null, detalle: null }
        : { stock_hoy: s, llegadas_dic: ll.totalDic, llegadas_siguiente: ll.totalSiguiente, cobertura: cobertura(s, ll.totalDic + ll.totalSiguiente, u), detalle: { dic: ll.dic, siguiente: ll.siguiente } }
    );
  }
  let fueraStock = 0;
  let fueraLlegadas = 0;
  for (const [a, s] of stockPorAg) if (!activas.has(a)) fueraStock += s;
  for (const [a, l] of candPorAg) if (!activas.has(a)) fueraLlegadas += l.reduce((x, c) => x + Math.max(0, c.pendiente), 0);
  return {
    porAgrupacion,
    total: e.avisoInfantil
      ? { stock_hoy: tStock, llegadas_dic: null, llegadas_siguiente: null, cobertura: null }
      : { stock_hoy: tStock, llegadas_dic: tDic, llegadas_siguiente: tSig, cobertura: cobertura(tStock, tDic + tSig, tUnidades) },
    fuera_de_tabla: { stock_hoy: fueraStock, llegadas: fueraLlegadas },
  };
}

/**
 * Aviso infantil (§5.6, spec §6.2): la lámina es infantil, sus GML no tienen ninguna entrega pendiente y existen unidades pendientes de líneas
 * infantiles sin subgénero. Entonces la tabla muestra el aviso en las columnas de llegadas y no ceros.
 */
export const avisoInfantil = (a: { esInfantil: boolean; candidatasDeLaLamina: number; pendientesInfantilSinSubgenero: number }): boolean =>
  a.esInfantil && a.candidatasDeLaLamina === 0 && a.pendientesInfantilSinSubgenero > 0;

/**
 * Supuesto mientras no llegue la consulta Q4 (§12): una línea es «infantil sin subgénero» si su GML cuelga de un género cuyo código no es un
 * subgénero de la mesa (H, M ni los infantiles) y empieza por «INFANT» o «KIDS». Cambiar la regla es cambiar esta función.
 */
export function esGeneroInfantilSinSubgenero(codigo: string | null | undefined): boolean {
  if (!codigo) return false;
  const c = codigo.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();
  return c.startsWith("INFANT") || c.startsWith("KIDS");
}
