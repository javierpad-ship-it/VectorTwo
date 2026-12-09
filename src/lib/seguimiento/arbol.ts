import { variacionPct } from "@/lib/direccion/textos";
import { filasDelSegmento, type FilaSeguimiento } from "./filas";
import { alertaDe, cierreEstimado, desvioPct, diagnosticoDe, generaAlerta, mesTexto, SENSIBILIDAD_VOLUMEN, semaforoDe, UMBRALES_DEFECTO } from "./reglas";
import { DIAGNOSTICOS, type Ambito, type CatalogoNodos, type CifrasSeguimiento, type Diagnostico, type NodoSeguimientoApi, type PorAgrupacionApi, type PorMesApi, type PorSegmentoApi, type PorTiendaApi, type SeguimientoApi, type TiendaMaestra, type UmbralesSeguimiento, type VentaSeguimiento } from "./tipos-api";

/**
 * Agregación y orden del seguimiento (ficha 07i, §5.7). Puro. Una fila suma en su GML; el GML en su género × mundo; el GM en su género; el género en
 * el total. Plan, real, real comparable, real anterior, ritmo, vendido, plan anual, anual vigente, descuadre, resto, filas sin ritmo y venta sin fila son
 * SUMAS exactas (las cifras decimales vienen en la rejilla de `cuantizar`); las tiendas comparables se CUENTAN (tiendas distintas). Los porcentajes, el
 * diagnóstico, el semáforo y el cierre estimado se calculan en cada nivel con sus propias sumas (el cierre no es aditivo).
 */

type Acumulado = {
  plan: number;
  real: number;
  ritmo: number;
  resto: number;
  vendidoK: number;
  planAnual: number;
  anualVigente: number;
  descuadre: number;
  filasSinRitmo: number;
  sinFilaU: number;
  realComparable: number;
  realAnterior: number;
  comparables: Set<string>;
};

const vacio = (): Acumulado => ({ plan: 0, real: 0, ritmo: 0, resto: 0, vendidoK: 0, planAnual: 0, anualVigente: 0, descuadre: 0, filasSinRitmo: 0, sinFilaU: 0, realComparable: 0, realAnterior: 0, comparables: new Set() });

function acumular(acc: Acumulado, f: FilaSeguimiento): void {
  acc.plan += f.plan;
  acc.real += f.real;
  acc.ritmo += f.ritmo ?? f.plan;
  acc.resto += f.resto ?? f.restoPlan;
  acc.vendidoK += f.vendidoK;
  acc.planAnual += f.planAnual;
  acc.anualVigente += f.anualVigente;
  acc.descuadre += Math.abs(f.anualVigente - f.planAnual);
  if (f.ritmo === null) acc.filasSinRitmo += 1;
  if (f.bloque === "sin_fila") acc.sinFilaU += f.real;
  acc.realComparable += f.realComparable ?? 0;
  acc.realAnterior += f.realAnterior ?? 0;
  for (const t of f.tiendasComparables) acc.comparables.add(t);
}

/** Las cifras de un nivel con sus propias sumas. */
export function cifrasDe(acc: Acumulado, p: UmbralesSeguimiento = UMBRALES_DEFECTO): CifrasSeguimiento {
  const hayComparables = acc.comparables.size > 0;
  const realComparable = hayComparables ? acc.realComparable : null;
  const realAnterior = hayComparables ? acc.realAnterior : null;
  const cierre = cierreEstimado({ vendidoK: acc.vendidoK, real: acc.real, ritmo: acc.ritmo, resto: acc.resto }, p);
  const desvioPorPlan = acc.ritmo - acc.plan;
  return {
    plan_ventana: acc.plan,
    real_ventana: acc.real,
    ritmo_ventana: acc.ritmo,
    filas_sin_ritmo: acc.filasSinRitmo,
    desvio_u: acc.real - acc.plan,
    desvio_por_plan_u: desvioPorPlan,
    desvio_por_venta_u: acc.real - acc.ritmo,
    desvio_plan_pct: desvioPct(acc.real, acc.plan),
    desvio_ritmo_pct: desvioPct(acc.real, acc.ritmo),
    brecha_plan_pct: desvioPct(acc.plan, acc.ritmo),
    real_comparable: realComparable,
    real_anterior: realAnterior,
    tiendas_comparables: acc.comparables.size,
    vs_anterior_pct: variacionPct(realComparable, realAnterior),
    vendido_hasta_k: acc.vendidoK,
    plan_anual: acc.planAnual,
    anual_vigente: acc.anualVigente,
    descuadre_u: acc.descuadre,
    cierre_estimado: cierre,
    cierre_vs_plan_pct: desvioPct(cierre, acc.planAnual),
    sin_fila_en_plan_u: acc.sinFilaU,
  };
}

/** Acumula unas filas en uno solo (para una agrupación de marca, una tienda o un mes del detalle). */
export function acumularFilas(filas: readonly FilaSeguimiento[]): Acumulado {
  const acc = vacio();
  for (const f of filas) acumular(acc, f);
  return acc;
}

// ─── Árbol ───

type Identidad = { ambito: Ambito; clave: string; nombre: string; padre: string | null; genero_id: string | null; mundo_id: string | null; gml_id: string | null };

const llave = (ambito: Ambito, clave: string) => `${ambito}|${clave}`;

/** Los cuatro nodos de una fila (GML, GM, género y total); `null` si su GML no está en el catálogo. */
function identidadesDe(gmlId: string, catalogo: CatalogoNodos): Identidad[] | null {
  const n = catalogo.gml.get(gmlId);
  if (!n) return null;
  const g = catalogo.genero.get(n.genero_id) ?? "—";
  const m = catalogo.mundo.get(n.mundo_id) ?? "—";
  const gm = `${n.genero_id}.${n.mundo_id}`;
  return [
    { ambito: "gml", clave: gmlId, nombre: `${g} · ${m} · ${n.linea}`, padre: gm, genero_id: n.genero_id, mundo_id: n.mundo_id, gml_id: gmlId },
    { ambito: "genero_mundo", clave: gm, nombre: `${g} · ${m}`, padre: n.genero_id, genero_id: n.genero_id, mundo_id: n.mundo_id, gml_id: null },
    { ambito: "genero", clave: n.genero_id, nombre: g, padre: "total", genero_id: n.genero_id, mundo_id: null, gml_id: null },
    { ambito: "total", clave: "total", nombre: "Total", padre: null, genero_id: null, mundo_id: null, gml_id: null },
  ];
}

function acumularArbol(filas: readonly FilaSeguimiento[], catalogo: CatalogoNodos): Map<string, { id: Identidad; acc: Acumulado }> {
  const nodos = new Map<string, { id: Identidad; acc: Acumulado }>();
  for (const f of filas) {
    const ids = identidadesDe(f.gml_id, catalogo);
    if (!ids) continue;
    for (const id of ids) {
      const k = llave(id.ambito, id.clave);
      let n = nodos.get(k);
      if (!n) {
        n = { id, acc: vacio() };
        nodos.set(k, n);
      }
      acumular(n.acc, f);
    }
  }
  return nodos;
}

/**
 * §6.1: en el segmento de una sola tienda (una nueva o una que cierra) el GML se diagnostica como el detalle por tienda, sin volumen mínimo (R511 · Polos,
 * plan 20 y real 26 → «Venta fuerte»). Ese segmento nunca alerta [P2]; `bajo_minimo_u` sigue mirando el ámbito real.
 */
function ambitoDelDiagnostico(segmento: string, ambito: Ambito): Ambito {
  return segmento !== "red" && segmento !== "mismas" && ambito === "gml" ? "genero_mundo" : ambito;
}

/** Contexto de la evaluación: de él dependen `alerta` y las columnas `por_segmento` [P2]. */
export type ContextoArbol = {
  esPorDefecto: boolean;
  anioTerminado: boolean;
  /** Los segmentos que van lado a lado en «red»: «Mismas tiendas» y cada tienda con filas propias. */
  segmentos: readonly { clave: "mismas" | string; nombre: string }[];
};

/**
 * Los nodos del segmento (total, géneros, GM y GML), sin revisiones (`revision = null`: se unen después, nunca se cachean) y ordenados (§5.7). En «red»,
 * `por_segmento` lleva el Δ % y el diagnóstico del mismo nodo en cada segmento donde existe.
 */
export function agregarNodos(filas: readonly FilaSeguimiento[], catalogo: CatalogoNodos, segmento: "red" | "mismas" | string, ctx: ContextoArbol, p: UmbralesSeguimiento = UMBRALES_DEFECTO): NodoSeguimientoApi[] {
  const diagnostico = (s: string, ambito: Ambito, c: CifrasSeguimiento) => diagnosticoDe({ ambito: ambitoDelDiagnostico(s, ambito), plan: c.plan_ventana, real: c.real_ventana, ritmo: c.ritmo_ventana }, p);
  const nodos = acumularArbol(filasDelSegmento(filas, segmento), catalogo);
  const porSegmento = new Map<string, PorSegmentoApi[]>();
  if (segmento === "red") {
    for (const s of ctx.segmentos) {
      for (const [k, n] of acumularArbol(filasDelSegmento(filas, s.clave), catalogo)) {
        const c = cifrasDe(n.acc, p);
        const lista = porSegmento.get(k) ?? [];
        lista.push({ segmento: s.clave, nombre: s.nombre, desvio_plan_pct: c.desvio_plan_pct, diagnostico: diagnostico(s.clave, n.id.ambito, c) });
        porSegmento.set(k, lista);
      }
    }
  }
  const salida: NodoSeguimientoApi[] = [];
  for (const [k, n] of nodos) {
    const c = cifrasDe(n.acc, p);
    const d = diagnostico(segmento, n.id.ambito, c);
    const { alerta, bajoMinimoU } = alertaDe({ ambito: n.id.ambito, diagnostico: d, desvioU: c.desvio_u, esPorDefecto: ctx.esPorDefecto, segmento, anioTerminado: ctx.anioTerminado }, p);
    salida.push({
      ...c,
      ...n.id,
      diagnostico: d,
      semaforo: semaforoDe(c.real_ventana, c.plan_ventana, p),
      alerta,
      bajo_minimo_u: bajoMinimoU,
      por_segmento: porSegmento.get(k) ?? [],
      revision: null,
      // 07k E2a: el plan vivo se une después (`conPlanVivo`), fuera de la caché del árbol.
      plan_vivo: null,
      delta_vivo_u: null,
    });
  }
  return ordenarNodos(salida);
}

// ─── 07k E2a: plan vivo (§12.3.6) ───

/** Una fila de la viva para el plan vivo: su GML, su segmento (`tienda_id ?? "mismas"`) y Σ `meses[1..12]` de su registro activo del año. */
export type FilaVivo = { gml_id: string; segmento: "mismas" | string; anual: number };

/**
 * `ambito|clave` → Σ del plan vivo de las filas del segmento en ese nodo (GML, GM, género y total), con la misma identidad que el árbol del plan. Las filas
 * cuyo GML no está en el catálogo no suman (como en el plan).
 */
export function planVivoPorNodo(filas: readonly FilaVivo[], catalogo: CatalogoNodos, segmento: "red" | "mismas" | string): Map<string, number> {
  const salida = new Map<string, number>();
  for (const f of filas) {
    if (segmento !== "red" && f.segmento !== segmento) continue;
    const ids = identidadesDe(f.gml_id, catalogo);
    if (!ids) continue;
    for (const id of ids) {
      const k = llave(id.ambito, id.clave);
      salida.set(k, (salida.get(k) ?? 0) + f.anual);
    }
  }
  return salida;
}

/** Une el plan vivo a los nodos (copias: los del árbol están congelados en la caché). Sin `vivo` (no aplica), los deja en `null`. */
export function conPlanVivo(nodos: readonly NodoSeguimientoApi[], vivo: ReadonlyMap<string, number> | null): NodoSeguimientoApi[] {
  if (vivo === null) return nodos.map((n) => ({ ...n, plan_vivo: null, delta_vivo_u: null }));
  return nodos.map((n) => {
    const plan = vivo.get(llave(n.ambito, n.clave)) ?? 0;
    return { ...n, plan_vivo: plan, delta_vivo_u: plan - n.plan_anual };
  });
}

/** §5.7: `|desvio_u|` de mayor a menor, luego nombre (`es`), luego clave. Determinista. */
export function ordenarNodos(nodos: readonly NodoSeguimientoApi[]): NodoSeguimientoApi[] {
  return [...nodos].sort((a, b) => Math.abs(b.desvio_u) - Math.abs(a.desvio_u) || a.nombre.localeCompare(b.nombre, "es") || (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0));
}

/** «Sin revisar» = alertas sin revisión vigente propia ni heredada (§5.5). `por_diagnostico` cuenta todos los nodos (los chips de filtro). */
export function resumenDe(nodos: readonly NodoSeguimientoApi[]): SeguimientoApi["resumen"] {
  const porDiagnostico = Object.fromEntries(DIAGNOSTICOS.map((d) => [d, 0])) as Record<Diagnostico, number>;
  let alertas = 0;
  let sinRevisar = 0;
  let rojas = 0;
  for (const n of nodos) {
    porDiagnostico[n.diagnostico] += 1;
    if (!n.alerta) continue;
    alertas += 1;
    if (n.revision === null) {
      sinRevisar += 1;
      if (n.semaforo === "rojo") rojas += 1;
    }
  }
  return { alertas, sin_revisar: sinRevisar, rojas_sin_revisar: rojas, por_diagnostico: porDiagnostico };
}

/**
 * I6: cuántas alertas de GML saldrían con 300, 600 y 1 000 u de volumen mínimo (y el mismo mínimo de u). Mira solo los umbrales, no la referencia ni el
 * segmento: con la por defecto en «red» y el año abierto, la de 300 u coincide con las alertas de GML de la tabla.
 */
export function sensibilidadDe(nodos: readonly NodoSeguimientoApi[], p: UmbralesSeguimiento = UMBRALES_DEFECTO): SeguimientoApi["sensibilidad"] {
  return SENSIBILIDAD_VOLUMEN.map((volumen) => {
    let n = 0;
    for (const x of nodos) {
      if (x.ambito !== "gml") continue;
      const d = diagnosticoDe({ ambito: "gml", plan: x.plan_ventana, real: x.real_ventana, ritmo: x.ritmo_ventana }, { ...p, volumen_min_gml: volumen });
      if (generaAlerta(d) && Math.abs(x.desvio_u) >= p.min_desvio_u_gml) n += 1;
    }
    return { volumen_min_gml: volumen, alertas_gml: n };
  });
}

// ─── Detalle de un GML ───

/** Diagnóstico y semáforo informativos (agrupación de marca, tienda, mes): sin volumen mínimo y nunca alertan. */
const informativo = (c: CifrasSeguimiento, p: UmbralesSeguimiento) => ({
  diagnostico: diagnosticoDe({ ambito: "genero_mundo", plan: c.plan_ventana, real: c.real_ventana, ritmo: c.ritmo_ventana }, p),
  semaforo: semaforoDe(c.real_ventana, c.plan_ventana, p),
});

/** «Por agrupación de marca» (y por equivalencia si el GML es GMLE), ordenado como la tabla. */
export function porAgrupacion(filas: readonly FilaSeguimiento[], nombres: ReadonlyMap<string, string>, p: UmbralesSeguimiento = UMBRALES_DEFECTO): PorAgrupacionApi[] {
  const grupos = new Map<string, FilaSeguimiento[]>();
  for (const f of filas) {
    const k = `${f.agrupacion_marca_id}|${f.eq_nodo ?? ""}`;
    grupos.set(k, [...(grupos.get(k) ?? []), f]);
  }
  const salida: PorAgrupacionApi[] = [];
  for (const lista of grupos.values()) {
    const c = cifrasDe(acumularFilas(lista), p);
    const f = lista[0];
    salida.push({ ...c, agrupacion_marca_id: f.agrupacion_marca_id, nombre: nombres.get(f.agrupacion_marca_id) ?? "—", equivalencia_id: f.eq_nodo, ...informativo(c, p) });
  }
  return salida.sort(
    (a, b) =>
      Math.abs(b.desvio_u) - Math.abs(a.desvio_u) ||
      a.nombre.localeCompare(b.nombre, "es") ||
      a.agrupacion_marca_id.localeCompare(b.agrupacion_marca_id) ||
      (a.equivalencia_id ?? "").localeCompare(b.equivalencia_id ?? "")
  );
}

/** «Por mes»: plan, real, real comparable y año anterior comparable de cada mes de la ventana (con la venta por mes del detalle). */
export function porMes(filas: readonly FilaSeguimiento[], anio: number, mesesIdx: readonly number[]): PorMesApi[] {
  const hayComparables = filas.some((f) => f.tiendasComparables.length > 0);
  return mesesIdx.map((m) => {
    let plan = 0;
    let real = 0;
    let comparable = 0;
    let anterior = 0;
    for (const f of filas) {
      plan += f.meses?.[m - 1] ?? 0;
      real += f.porMes?.real[m - 1] ?? 0;
      comparable += f.porMes?.comparable[m - 1] ?? 0;
      anterior += f.porMes?.anterior[m - 1] ?? 0;
    }
    return { mes: mesTexto(anio, m), plan, real, real_comparable: hayComparables ? comparable : null, real_anterior: hayComparables ? anterior : null };
  });
}

/**
 * «Por tienda» del detalle de un GML, con la venta en modo detalle (cada tienda sola). Tipo según los bloques de la referencia; real anterior y
 * «vs año anterior» solo en las comparables (I2); participación sobre las tiendas del segmento (las de fuera del plan se listan sin participación); plan
 * y ritmo solo en las tiendas con filas propias (una tienda de las mismas no tiene plan propio: el de las mismas es de la red).
 */
export function porTienda(a: {
  venta: VentaSeguimiento;
  gmlId: string;
  segmento: "red" | "mismas" | string;
  tiendas: ReadonlyMap<string, TiendaMaestra>;
  mismas: ReadonlySet<string>;
  /** `tienda_id → "nueva" | "cierre"` de las tiendas con filas propias. */
  propias: ReadonlyMap<string, "nueva" | "cierre">;
  comparables: ReadonlySet<string>;
  filas: readonly FilaSeguimiento[];
}): PorTiendaApi[] {
  const real = new Map<string, { u: number; ant: number }>();
  for (const [ic, ig, , ua, uant] of a.venta.u) {
    const clave = a.venta.claves[ic];
    const g = a.venta.grupos[ig];
    if (!clave || clave[0] !== a.gmlId || g === undefined || g === "m") continue;
    const x = real.get(g) ?? { u: 0, ant: 0 };
    x.u += ua;
    x.ant += uant;
    real.set(g, x);
  }
  for (const t of a.propias.keys()) if (a.filas.some((f) => f.segmento === t && f.gml_id === a.gmlId) && !real.has(t)) real.set(t, { u: 0, ant: 0 });
  const tipoDe = (id: string): PorTiendaApi["tipo"] => (a.mismas.has(id) ? "mismas" : (a.propias.get(id) ?? "fuera"));
  const entra = (id: string): boolean => (a.segmento === "red" ? true : a.segmento === "mismas" ? a.mismas.has(id) : id === a.segmento);
  const ids = [...real.keys()].filter(entra);
  let totalU = 0;
  let totalAnt = 0;
  for (const id of ids) {
    if (tipoDe(id) === "fuera") continue;
    totalU += real.get(id)?.u ?? 0;
    totalAnt += real.get(id)?.ant ?? 0;
  }
  const salida = ids.map((id): PorTiendaApi => {
    const x = real.get(id) ?? { u: 0, ant: 0 };
    const tipo = tipoDe(id);
    const comparable = a.comparables.has(id);
    const propias = tipo === "nueva" || tipo === "cierre" ? acumularFilas(a.filas.filter((f) => f.segmento === id && f.gml_id === a.gmlId)) : null;
    const t = a.tiendas.get(id);
    return {
      tienda_id: id,
      codigo: t?.codigo ?? id,
      nombre: t?.nombre ?? "",
      tipo,
      comparable,
      real_ventana: x.u,
      real_anterior: comparable ? x.ant : null,
      vs_anterior_pct: comparable ? variacionPct(x.u, x.ant) : null,
      participacion_pct: tipo === "fuera" || !(totalU > 0) ? null : (x.u / totalU) * 100,
      participacion_anterior_pct: tipo === "fuera" || !(totalAnt > 0) ? null : (x.ant / totalAnt) * 100,
      plan_ventana: propias ? propias.plan : null,
      ritmo_ventana: propias ? propias.ritmo : null,
      fecha_apertura: t?.fecha_apertura?.slice(0, 10) ?? null,
      fecha_cierre: t?.fecha_cierre?.slice(0, 10) ?? null,
    };
  });
  return salida.sort((x, y) => y.real_ventana - x.real_ventana || x.codigo.localeCompare(y.codigo, "es") || x.tienda_id.localeCompare(y.tienda_id));
}
