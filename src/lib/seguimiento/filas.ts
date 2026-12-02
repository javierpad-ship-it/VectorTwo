import { diasDelMes } from "@/lib/proyeccion/calendario";
import type { BloquesAnioApi } from "@/lib/proyeccion/tipos-api";
import { cuantizar, mesTexto, type ventanaSeguimiento } from "./reglas";
import { conRitmo, rampaDeFila, ritmoFila } from "./ritmo";
import type { FilaPlan, ReferenciaPlan, TiendaPlan, VentaSeguimiento } from "./tipos-api";

/**
 * De la referencia y la venta a filas comparables (ficha 07i, §5.2). Puro.
 *
 * Cada fila activa de la referencia con su registro de `Y` da una `FilaSeguimiento` con su plan de la ventana, su ritmo (la cuenta de M7) y su real (la
 * venta de las tiendas de su segmento: las mismas para una fila base, la tienda para una fila de tienda). La venta de una tienda de las mismas o con
 * filas propias cuya clave no tiene fila en la referencia sale como fila `sin_fila` con plan 0, ritmo = real y resto 0 (I5). La de una tienda fuera del
 * plan va a `fueraDelPlan` y no entra al desvío.
 */

export type FilaSeguimiento = {
  clave: string;
  gml_id: string;
  eq_nodo: string | null;
  agrupacion_marca_id: string;
  /** `"mismas"` (filas base y su venta sin fila) o el id de la tienda. */
  segmento: "mismas" | string;
  bloque: "mismas" | "nuevas" | "cierres" | "sin_fila";
  subbloque: "nuevas_anterior" | "aperturas" | null;
  metodo: string | null;
  vendidoK: number;
  planAnual: number;
  anualVigente: number;
  plan: number;
  /** Σ meses después de `max(W)`: el resto de una fila sin ritmo. */
  restoPlan: number;
  /** `null` = fila sin ritmo (aporta su plan como ritmo y `restoPlan` como resto). En la rejilla de `cuantizar`. */
  ritmo: number | null;
  resto: number | null;
  real: number;
  /** `null` si la fila no tiene ninguna tienda comparable. */
  realComparable: number | null;
  realAnterior: number | null;
  /** Ids de las tiendas comparables del segmento de la fila (para contar tiendas distintas por nodo). */
  tiendasComparables: readonly string[];
  /** Doce meses del plan (para el detalle por mes); `null` en la venta sin fila. */
  meses: readonly number[] | null;
  /** Solo con venta por mes (detalle): real, real comparable y año anterior comparable de cada mes (índice 0 = enero). */
  porMes: { real: number[]; comparable: number[]; anterior: number[] } | null;
};

/** El segmento de una tienda según los bloques de `Y` de la referencia: `mismas`, `propia` (nuevas o cierres) o `fuera` (en «fuera» o sin bloque). */
export function segmentoDeTienda(tiendaId: string, bloques: BloquesAnioApi): "mismas" | "propia" | "fuera" {
  if (bloques.mismas.some((t) => t.tienda_id === tiendaId)) return "mismas";
  if (bloques.nuevas.some((t) => t.tienda_id === tiendaId) || bloques.cierres.some((t) => t.tienda_id === tiendaId)) return "propia";
  return "fuera";
}

/** Último día (`aaaa-mm-dd`) de un mes `aaaa-mm`. */
export function ultimoDiaDe(mes: string): string {
  const anio = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7));
  return `${mes.slice(0, 7)}-${String(diasDelMes(anio, m)).padStart(2, "0")}`;
}

/**
 * §5.2 (I2). Tiendas comparables: abiertas todo el periodo en `Y−1` y en `Y`, con las fechas de HOY de `tiendas` (es la venta real lo que se compara):
 * `fecha_apertura` nula o `≤ desdeAnt` (primer día de `min(W)` en `Y−1`) y `fecha_cierre` (último día que vende) nula o `≥ hasta` (último día de
 * `max(W)` en `Y`). Solo se pasan tiendas tipo Tienda.
 */
export function tiendasComparables(tiendas: readonly { id: string; fecha_apertura: string | null; fecha_cierre: string | null }[], ventana: { desdeAnt: string; hasta: string }): Set<string> {
  const salida = new Set<string>();
  for (const t of tiendas) {
    const abre = t.fecha_apertura?.slice(0, 10) ?? null;
    const cierra = t.fecha_cierre?.slice(0, 10) ?? null;
    if ((abre === null || abre <= ventana.desdeAnt) && (cierra === null || cierra >= ventana.hasta)) salida.add(t.id);
  }
  return salida;
}

/** Las fechas de la ventana que usan `tiendasComparables` y `venta_seguimiento`; `null` con la ventana vacía. */
export function rangosDeVentana(anio: number, mesesIdx: readonly number[]): { desde: string; hasta: string; desdeAnt: string; hastaAnt: string; ultimoDia: string } | null {
  if (mesesIdx.length === 0) return null;
  const min = Math.min(...mesesIdx);
  const max = Math.max(...mesesIdx);
  return { desde: `${mesTexto(anio, min)}-01`, hasta: `${mesTexto(anio, max)}-01`, desdeAnt: `${mesTexto(anio - 1, min)}-01`, hastaAnt: `${mesTexto(anio - 1, max)}-01`, ultimoDia: ultimoDiaDe(mesTexto(anio, max)) };
}

type Ventana = ReturnType<typeof ventanaSeguimiento>;

const claveIdentidad = (gml: string, eq: string | null, am: string, tienda: string | null) => `${gml}|${eq ?? ""}|${am}|${tienda ?? ""}`;

const suma = (v: readonly number[], desde: number, hasta: number) => {
  let s = 0;
  for (let m = desde; m < hasta && m < 12; m++) s += v[m] ?? 0;
  return s;
};

const doceCeros = () => Array.from({ length: 12 }, () => 0);

/** Las tiendas con filas propias: las de nuevas y cierres de los bloques y las que tienen alguna fila de tienda en la referencia. */
export function tiendasPropias(referencia: Pick<ReferenciaPlan, "bloques" | "filas">): Set<string> {
  const s = new Set<string>([...referencia.bloques.nuevas, ...referencia.bloques.cierres].map((t) => t.tienda_id));
  for (const f of referencia.filas) if (f.tienda_id !== null) s.add(f.tienda_id);
  for (const t of referencia.bloques.mismas) s.delete(t.tienda_id);
  return s;
}

function filaDePlan(f: FilaPlan, referencia: ReferenciaPlan, ventana: Ventana, tiendas: ReadonlyMap<string, TiendaPlan>, comparables: readonly string[] | null): FilaSeguimiento | null {
  const r = f.registro;
  const meses = r.meses;
  if (meses === null || meses.length !== 12) return null;
  for (const m of ventana.mesesIdx) if ((r.origen_meses?.[m - 1] ?? "proyectado") !== "proyectado") return null;
  const k = referencia.k;
  const hasta = ventana.mesesIdx.length > 0 ? Math.max(...ventana.mesesIdx) : k;
  const planAnual = suma(meses, 0, 12);
  const tienda = f.tienda_id === null ? null : (tiendas.get(f.tienda_id) ?? null);
  const rampa = rampaDeFila(f, tienda, referencia.anio);
  const tiene = conRitmo({ tienda_id: f.tienda_id, bloque: r.bloque, curva: f.curva, k, umbralAvance: referencia.umbralAvance, fechaUsada: tienda?.fecha_usada ?? null, rampa, anio: referencia.anio });
  const calculado = tiene && f.curva !== null ? ritmoFila({ meses, k, curva: f.curva, rampa, phi: f.phi, mesesIdx: ventana.mesesIdx }) : null;
  const bloque = r.bloque === "nuevas" || r.bloque === "cierres" ? r.bloque : "mismas";
  return {
    clave: f.clave,
    gml_id: f.gml_id,
    eq_nodo: f.equivalencia_id,
    agrupacion_marca_id: f.agrupacion_marca_id,
    segmento: f.tienda_id ?? "mismas",
    bloque,
    subbloque: r.subbloque === "nuevas_anterior" || r.subbloque === "aperturas" ? r.subbloque : null,
    metodo: r.metodo,
    vendidoK: suma(meses, 0, k),
    planAnual,
    anualVigente: r.decidido ?? r.propuesto ?? planAnual,
    plan: suma(meses, k, hasta),
    restoPlan: suma(meses, hasta, 12),
    ritmo: calculado ? cuantizar(calculado.ritmo) : null,
    resto: calculado ? cuantizar(calculado.resto) : null,
    real: 0,
    realComparable: comparables && comparables.length > 0 ? 0 : null,
    realAnterior: comparables && comparables.length > 0 ? 0 : null,
    tiendasComparables: comparables ?? [],
    meses,
    porMes: null,
  };
}

/**
 * Arma las filas comparables. `comparables` son las tiendas comparables de la ventana (I2). Con `gmlIds`, solo las filas de esos GML (el detalle). La
 * venta llega en modo lista (las mismas comparables sumadas en el grupo `"m"`) o en modo detalle (cada tienda sola, por mes): las dos dan las mismas
 * filas. La venta de una fila excluida (sin `meses`, o con un mes de la ventana no «proyectado») queda fuera con ella y se cuenta en
 * `excluidas.real` (u de la ventana) para avisarlo.
 */
export function armarFilas(a: {
  referencia: ReferenciaPlan;
  venta: VentaSeguimiento;
  ventana: Ventana;
  comparables: ReadonlySet<string>;
  gmlIds?: ReadonlySet<string>;
}): { filas: FilaSeguimiento[]; fueraDelPlan: { real: number; tiendas: number }; excluidas: { filas: number; anual: number; real: number } } {
  const { referencia, venta, ventana, comparables } = a;
  const tiendas = new Map(referencia.tiendas.map((t) => [t.tienda_id, t]));
  const mismas = new Set(referencia.bloques.mismas.map((t) => t.tienda_id));
  const propias = tiendasPropias(referencia);
  const mismasComparables = [...mismas].filter((t) => comparables.has(t)).sort();

  const porIdentidad = new Map<string, FilaSeguimiento>();
  const excluidasIdentidad = new Set<string>();
  const filas: FilaSeguimiento[] = [];
  let excluidas = 0;
  let anualExcluido = 0;
  for (const f of referencia.filas) {
    if (a.gmlIds && !a.gmlIds.has(f.gml_id)) continue;
    const comparablesFila = f.tienda_id === null ? mismasComparables : comparables.has(f.tienda_id) ? [f.tienda_id] : null;
    const fila = filaDePlan(f, referencia, ventana, tiendas, comparablesFila);
    const id = claveIdentidad(f.gml_id, f.equivalencia_id, f.agrupacion_marca_id, f.tienda_id);
    if (fila === null) {
      excluidas += 1;
      anualExcluido += f.registro.decidido ?? f.registro.propuesto ?? 0;
      excluidasIdentidad.add(id);
      continue;
    }
    porIdentidad.set(id, fila);
    filas.push(fila);
  }

  const sinFila = new Map<string, FilaSeguimiento>();
  const fueraTiendas = new Set<string>();
  let fueraReal = 0;
  let realExcluido = 0;
  for (const [ic, ig, mes, ua, uant] of venta.u) {
    const clave = venta.claves[ic];
    const g = venta.grupos[ig];
    if (!clave || g === undefined) continue;
    const [gml, eq, am] = clave;
    if (a.gmlIds && !a.gmlIds.has(gml)) continue;
    const enM = g === "m";
    const seg: "mismas" | "propia" | "fuera" = enM || mismas.has(g) ? "mismas" : propias.has(g) ? "propia" : "fuera";
    if (seg === "fuera") {
      fueraReal += ua;
      if (ua !== 0) fueraTiendas.add(g);
      continue;
    }
    const tiendaFila = seg === "mismas" ? null : g;
    const id = claveIdentidad(gml, eq, am, tiendaFila);
    if (excluidasIdentidad.has(id)) {
      realExcluido += ua;
      continue;
    }
    const comparable = enM || comparables.has(g);
    let fila = porIdentidad.get(id);
    if (!fila) {
      const segmento = tiendaFila ?? "mismas";
      const claveSinFila = `sin_fila|${id}`;
      fila = sinFila.get(claveSinFila);
      if (!fila) {
        fila = {
          clave: claveSinFila,
          gml_id: gml,
          eq_nodo: eq,
          agrupacion_marca_id: am,
          segmento,
          bloque: "sin_fila",
          subbloque: null,
          metodo: null,
          vendidoK: 0,
          planAnual: 0,
          anualVigente: 0,
          plan: 0,
          restoPlan: 0,
          ritmo: 0,
          resto: 0,
          real: 0,
          realComparable: null,
          realAnterior: null,
          tiendasComparables: [],
          meses: null,
          porMes: null,
        };
        sinFila.set(claveSinFila, fila);
      }
      if (comparable) {
        const nuevas = enM ? mismasComparables : [g];
        const union = new Set([...fila.tiendasComparables, ...nuevas]);
        if (union.size !== fila.tiendasComparables.length) fila.tiendasComparables = [...union].sort();
      }
    }
    fila.real += ua;
    if (fila.bloque === "sin_fila") fila.ritmo = fila.real;
    if (comparable) {
      fila.realComparable = (fila.realComparable ?? 0) + ua;
      fila.realAnterior = (fila.realAnterior ?? 0) + uant;
    }
    if (mes >= 1 && mes <= 12) {
      fila.porMes ??= { real: doceCeros(), comparable: doceCeros(), anterior: doceCeros() };
      fila.porMes.real[mes - 1] += ua;
      if (comparable) {
        fila.porMes.comparable[mes - 1] += ua;
        fila.porMes.anterior[mes - 1] += uant;
      }
    }
  }
  filas.push(...[...sinFila.values()].sort((x, y) => (x.clave < y.clave ? -1 : x.clave > y.clave ? 1 : 0)));
  return { filas, fueraDelPlan: { real: fueraReal, tiendas: fueraTiendas.size }, excluidas: { filas: excluidas, anual: anualExcluido, real: realExcluido } };
}

/** El segmento pedido: `red` = todas; `mismas` = filas base y su venta sin fila; una tienda = sus filas y su venta sin fila. */
export function filasDelSegmento(filas: readonly FilaSeguimiento[], segmento: "red" | "mismas" | string): FilaSeguimiento[] {
  return segmento === "red" ? [...filas] : filas.filter((f) => f.segmento === segmento);
}
