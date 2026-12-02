import { describe, expect, it } from "vitest";
import { agregarNodos, porAgrupacion, porMes, porTienda, resumenDe, sensibilidadDe, type ContextoArbol } from "@/lib/seguimiento/arbol";
import { armarFilas, rangosDeVentana, segmentoDeTienda, tiendasComparables, tiendasPropias } from "@/lib/seguimiento/filas";
import { ventanaSeguimiento } from "@/lib/seguimiento/reglas";
import type { NodoSeguimientoApi, ReferenciaPlan, TiendaMaestra } from "@/lib/seguimiento/tipos-api";
import {
  ALFA,
  BETA,
  BLOQUES,
  CASACAS,
  CATALOGO,
  GAMMA,
  GEN_H,
  GEN_M,
  hechosSGA,
  JEANS,
  K,
  K_PRIMA,
  POLOS,
  publicadosHasta,
  R511,
  referenciaSGA,
  SHORTS,
  T01,
  T02,
  T09,
  TIENDAS,
  URB,
  ventaDe,
  fila,
  Y,
  type Hecho,
} from "./seguimiento.fixture";

/**
 * Ficha 07i · filas y árbol con el caso SG-A (§6.1) y las variantes de §6.3: SG1, SG2, SG15, SG16, SG20 y SG22; orden, resumen, sensibilidad y las
 * columnas por segmento [P2]. Sintético.
 */

const ventana = ventanaSeguimiento({ anio: Y, k: K, kPrima: K_PRIMA, publicados: publicadosHasta(K_PRIMA) });
const rangos = rangosDeVentana(Y, ventana.mesesIdx) as NonNullable<ReturnType<typeof rangosDeVentana>>;
const CTX: ContextoArbol = { esPorDefecto: true, anioTerminado: false, segmentos: [{ clave: "mismas", nombre: "Mismas tiendas" }, { clave: R511, nombre: "R511 · nueva" }] };

function caso(o: { referencia?: ReferenciaPlan; hechos?: Hecho[]; tiendas?: TiendaMaestra[]; detalle?: boolean } = {}) {
  const referencia = o.referencia ?? referenciaSGA();
  const comparables = tiendasComparables(o.tiendas ?? TIENDAS, { desdeAnt: rangos.desdeAnt, hasta: rangos.ultimoDia });
  const mismasComparables = referencia.bloques.mismas.map((t) => t.tienda_id).filter((t) => comparables.has(t));
  const venta = ventaDe(o.hechos ?? hechosSGA(), o.detalle ? { tiendasMismas: null, porMes: true } : { tiendasMismas: mismasComparables });
  const armado = armarFilas({ referencia, venta, ventana, comparables });
  return { ...armado, comparables, venta, referencia, nodos: (segmento = "red", ctx = CTX) => agregarNodos(armado.filas, CATALOGO, segmento, ctx) };
}

const nodo = (nodos: readonly NodoSeguimientoApi[], ambito: NodoSeguimientoApi["ambito"], clave: string) => nodos.find((n) => n.ambito === ambito && n.clave === clave) as NodoSeguimientoApi;
const GM_H = `${GEN_H}.${URB}`;
const GM_M = `${GEN_M}.${URB}`;

describe("SG1 · plan de la ventana", () => {
  it("plan_f = Σ meses de oct y nov del registro de Y: A1 393, A2 105, A3 20; vendido, plan anual y resto del plan", () => {
    const { filas } = caso();
    const a1 = filas.find((f) => f.gml_id === POLOS && f.agrupacion_marca_id === ALFA && f.segmento === "mismas");
    expect(a1).toMatchObject({ plan: 393, vendidoK: 900, planAnual: 1500, anualVigente: 1500, restoPlan: 207, real: 245, realComparable: 245, realAnterior: 230 });
    expect(a1?.ritmo).toBeCloseTo(240.845, 2);
    expect(filas.find((f) => f.agrupacion_marca_id === BETA && f.gml_id === POLOS)?.plan).toBe(105);
    const a3 = filas.find((f) => f.segmento === R511);
    expect(a3).toMatchObject({ plan: 20, real: 26, realComparable: null, realAnterior: null, tiendasComparables: [] });
    expect(a3?.ritmo).toBeCloseTo(16.06, 2);
  });

  it("un registro sin meses (sin curva) o con un mes de la ventana que no es proyectado queda excluido con su anual, y su venta con él (contada en `real`)", () => {
    const base = referenciaSGA();
    const sinMeses = fila({ n: 9, gml: CASACAS, am: BETA, meses: Array.from({ length: 12 }, () => 0), decidido: 70 });
    sinMeses.registro.meses = null;
    const realEnOct = fila({ n: 10, gml: JEANS, am: BETA, meses: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] });
    (realEnOct.registro.origen_meses as string[])[9] = "real";
    const { excluidas, filas } = caso({ referencia: { ...base, filas: [...base.filas, sinMeses, realEnOct] }, hechos: [
        ...hechosSGA(),
        { tienda: T01, gml: CASACAS, am: BETA, mes: 10, u: 9, ant: 0 },
        { tienda: T02, gml: JEANS, am: BETA, mes: 11, u: 4, ant: 1 },
        // De una tienda fuera del plan: va a «fuera del plan», no a las excluidas.
        { tienda: T09, gml: CASACAS, am: BETA, mes: 10, u: 5, ant: 0 },
      ],
    });
    // La venta de la ventana con la identidad de las filas excluidas (9 + 4 u) no entra al real, pero se cuenta para avisarlo.
    expect(excluidas).toEqual({ filas: 2, anual: 70 + 12, real: 9 + 4 });
    expect(filas.some((f) => f.gml_id === CASACAS && f.agrupacion_marca_id === BETA)).toBe(false);
    expect(filas.some((f) => f.gml_id === JEANS && f.agrupacion_marca_id === BETA)).toBe(false);
  });
});

describe("SG-A · el GML Polos en la red (§6.1)", () => {
  const nodos = caso().nodos();
  const polos = nodo(nodos, "gml", POLOS);

  it("plan 518, real 366, ritmo 363,94; rojo; −29,3 %; partición −154,06 por el plan y +2,06 por la venta; plan inalcanzable con alerta", () => {
    expect(polos).toMatchObject({ plan_ventana: 518, real_ventana: 366, desvio_u: -152, semaforo: "rojo", diagnostico: "plan_inalcanzable", alerta: true, bajo_minimo_u: false, nombre: "H · Urbano · Polos", padre: GM_H });
    expect(polos.ritmo_ventana).toBeCloseTo(363.94, 2);
    expect(polos.desvio_plan_pct).toBeCloseTo(-29.34, 2);
    expect(polos.desvio_por_plan_u).toBeCloseTo(-154.06, 2);
    expect(polos.desvio_por_venta_u).toBeCloseTo(2.06, 2);
    expect(polos.desvio_ritmo_pct).toBeCloseTo(0.57, 2);
    expect(polos.brecha_plan_pct).toBeCloseTo(42.33, 1);
    expect(polos.filas_sin_ritmo).toBe(0);
  });

  it("vs año anterior con la red comparable (mismas tiendas): 340 frente a 330 → +3,0 %; R511 no entra ni arriba ni abajo", () => {
    expect(polos).toMatchObject({ real_comparable: 340, real_anterior: 330, tiendas_comparables: 2 });
    expect(polos.vs_anterior_pct).toBeCloseTo(3.03, 2);
  });

  it("cierre estimado 1 919 frente al plan anual 2 150 → −10,7 %", () => {
    expect(polos).toMatchObject({ vendido_hasta_k: 1360, plan_anual: 2150, anual_vigente: 2150, descuadre_u: 0, cierre_estimado: 1919 });
    expect(polos.cierre_vs_plan_pct).toBeCloseTo(-10.74, 2);
  });

  it("[P2] lado a lado: Δ % mismas −31,7 % (plan inalcanzable) y R511 +30,0 % (venta fuerte)", () => {
    expect(polos.por_segmento.map((s) => s.segmento)).toEqual(["mismas", R511]);
    expect(polos.por_segmento[0].desvio_plan_pct).toBeCloseTo(-31.73, 2);
    expect(polos.por_segmento[0].diagnostico).toBe("plan_inalcanzable");
    expect(polos.por_segmento[1].desvio_plan_pct).toBeCloseTo(30, 6);
    expect(polos.por_segmento[1].diagnostico).toBe("venta_fuerte");
  });

  it("segmentos: «Mismas tiendas» plan 498, real 340, ritmo 347,89, sin alerta; R511 plan 20, real 26; nada de por_segmento fuera de la red", () => {
    const mismas = nodo(caso().nodos("mismas"), "gml", POLOS);
    expect(mismas).toMatchObject({ plan_ventana: 498, real_ventana: 340, diagnostico: "plan_inalcanzable", alerta: false, por_segmento: [] });
    expect(mismas.ritmo_ventana).toBeCloseTo(347.89, 2);
    expect(mismas.desvio_ritmo_pct).toBeCloseTo(-2.27, 2);
    const r511 = nodo(caso().nodos(R511), "gml", POLOS);
    expect(r511).toMatchObject({ plan_ventana: 20, real_ventana: 26, real_comparable: null, real_anterior: null, vs_anterior_pct: null, tiendas_comparables: 0, alerta: false });
  });

  it("Casacas: poco volumen sin alerta; el GM H · Urbano (plan 800, real 666) es plan inalcanzable con alerta, sin mínimos", () => {
    expect(nodo(nodos, "gml", CASACAS)).toMatchObject({ plan_ventana: 282, real_ventana: 300, diagnostico: "poco_volumen", alerta: false });
    const gm = nodo(nodos, "genero_mundo", GM_H);
    expect(gm).toMatchObject({ plan_ventana: 800, real_ventana: 666, semaforo: "rojo", diagnostico: "plan_inalcanzable", alerta: true, nombre: "H · Urbano", padre: GEN_H });
    expect(gm.desvio_plan_pct).toBeCloseTo(-16.75, 2);
  });

  it("§6.3: Jeans plan corto con alerta (+9,0 %, ámbar, +150 por el plan y +30 por la venta); Shorts plan corto bajo el mínimo de u", () => {
    const jeans = nodo(nodos, "gml", JEANS);
    expect(jeans).toMatchObject({ plan_ventana: 2000, real_ventana: 2180, desvio_u: 180, semaforo: "ambar", diagnostico: "plan_corto", alerta: true });
    expect(jeans.desvio_por_plan_u).toBeCloseTo(150, 0);
    expect(jeans.desvio_por_venta_u).toBeCloseTo(30, 0);
    expect(nodo(nodos, "gml", SHORTS)).toMatchObject({ plan_ventana: 1000, real_ventana: 1080, desvio_u: 80, diagnostico: "plan_corto", alerta: false, bajo_minimo_u: true });
  });

  it("con otra referencia o con el año terminado nadie alerta; `bajo_minimo_u` se mantiene", () => {
    for (const ctx of [{ ...CTX, esPorDefecto: false }, { ...CTX, anioTerminado: true }]) {
      const n = caso().nodos("red", ctx);
      expect(n.some((x) => x.alerta)).toBe(false);
      expect(nodo(n, "gml", SHORTS).bajo_minimo_u).toBe(true);
    }
  });
});

describe("SG2 · aditividad exacta", () => {
  const SUMAS = ["plan_ventana", "real_ventana", "ritmo_ventana", "vendido_hasta_k", "plan_anual", "anual_vigente", "descuadre_u", "filas_sin_ritmo", "sin_fila_en_plan_u"] as const;
  const sumar = (ns: readonly NodoSeguimientoApi[], c: (typeof SUMAS)[number]) => ns.reduce((s, n) => s + n[c], 0);

  it("total = Σ géneros = Σ GM = Σ GML, bit a bit (también real comparable y año anterior)", () => {
    const nodos = caso({ hechos: [...hechosSGA(), { tienda: T01, gml: POLOS, am: GAMMA, mes: 10, u: 20, ant: 3 }] }).nodos();
    const total = nodo(nodos, "total", "total");
    for (const ambito of ["genero", "genero_mundo", "gml"] as const) {
      const nivel = nodos.filter((n) => n.ambito === ambito);
      for (const c of SUMAS) expect(sumar(nivel, c), `${ambito} ${c}`).toBe(total[c]);
      expect(nivel.reduce((s, n) => s + (n.real_comparable ?? 0), 0)).toBe(total.real_comparable);
      expect(nivel.reduce((s, n) => s + (n.real_anterior ?? 0), 0)).toBe(total.real_anterior);
    }
    // Las tiendas comparables se cuentan (tiendas distintas), no se suman.
    expect(total.tiendas_comparables).toBe(2);
  });

  it("red = mismas + Σ tiendas con filas propias, con la venta sin fila en el segmento de su tienda; fuera del plan no entra en ninguno", () => {
    const c = caso({ hechos: [...hechosSGA(), { tienda: R511, gml: JEANS, am: BETA, mes: 11, u: 7, ant: 0 }, { tienda: T02, gml: POLOS, am: GAMMA, mes: 10, u: 5, ant: 0 }] });
    const red = nodo(c.nodos("red"), "total", "total");
    const mismas = nodo(c.nodos("mismas"), "total", "total");
    const r511 = nodo(c.nodos(R511), "total", "total");
    for (const k of SUMAS) expect(mismas[k] + r511[k], k).toBe(red[k]);
    expect(r511.sin_fila_en_plan_u).toBe(7);
    expect(mismas.sin_fila_en_plan_u).toBe(5);
    expect(c.fueraDelPlan).toEqual({ real: 12, tiendas: 1 });
    expect(red.real_ventana).toBe(366 + 300 + 2180 + 1080 + 7 + 5);
  });
});

describe("SG15 · vs año anterior solo con tiendas comparables", () => {
  it("una tienda de las mismas que cierra dentro de la ventana va sola (no en el grupo «m») y no entra ni arriba ni abajo", () => {
    const tiendas = TIENDAS.map((t) => (t.id === T02 ? { ...t, fecha_cierre: "2026-11-15" } : t));
    const c = caso({ tiendas });
    expect(c.comparables.has(T02)).toBe(false);
    expect(c.venta.grupos).toContain(T02);
    const polos = nodo(c.nodos(), "gml", POLOS);
    // Real: sigue siendo de las mismas (366); comparable: solo T01 (145 + 50) contra 130 + 55.
    expect(polos).toMatchObject({ real_ventana: 366, real_comparable: 195, real_anterior: 185, tiendas_comparables: 1 });
  });

  it("comparables: abierta el primer día de min(W) de Y−1 o antes, y sin cierre o con cierre el último día de max(W) o después", () => {
    const t = (fecha_apertura: string | null, fecha_cierre: string | null) => ({ id: `${fecha_apertura}|${fecha_cierre}`, fecha_apertura, fecha_cierre });
    const s = tiendasComparables([t("2025-10-01", null), t("2025-10-02", null), t(null, "2026-11-30"), t(null, "2026-11-29")], { desdeAnt: "2025-10-01", hasta: "2026-11-30" });
    expect([...s].sort()).toEqual(["2025-10-01|null", "null|2026-11-30"]);
    expect(rangos).toEqual({ desde: "2026-10-01", hasta: "2026-11-01", desdeAnt: "2025-10-01", hastaAnt: "2025-11-01", ultimoDia: "2026-11-30" });
  });

  it("segmentoDeTienda y tiendasPropias con los bloques de la referencia", () => {
    expect([T01, R511, T09, "otra"].map((x) => segmentoDeTienda(x, BLOQUES))).toEqual(["mismas", "propia", "fuera", "fuera"]);
    expect([...tiendasPropias(referenciaSGA())]).toEqual([R511]);
  });
});

describe("SG16 · determinismo; lista y detalle dan lo mismo", () => {
  it("mismo estado de datos, misma respuesta", () => {
    expect(JSON.stringify(caso().nodos())).toBe(JSON.stringify(caso().nodos()));
  });

  it("la venta en modo detalle (cada tienda sola, por mes) da los mismos nodos que en modo lista (grupo «m»)", () => {
    const lista = caso().nodos();
    const detalle = caso({ detalle: true }).nodos();
    expect(detalle).toEqual(lista);
  });
});

describe("SG20 · venta sin fila (I5)", () => {
  it("40 u de una agrupación sin fila en las mismas: real +40, plan 0, ritmo +40; baja 40 u «por el plan» y «por la venta» no se mueve", () => {
    const antes = nodo(caso().nodos(), "gml", POLOS);
    const hechos = [...hechosSGA(), { tienda: T01, gml: POLOS, am: GAMMA, mes: 10, u: 25, ant: 0 }, { tienda: T02, gml: POLOS, am: GAMMA, mes: 11, u: 15, ant: 0 }];
    const c = caso({ hechos });
    const despues = nodo(c.nodos(), "gml", POLOS);
    expect(despues.real_ventana - antes.real_ventana).toBe(40);
    expect(despues.plan_ventana).toBe(antes.plan_ventana);
    expect(despues.ritmo_ventana - antes.ritmo_ventana).toBe(40);
    expect(despues.desvio_por_plan_u - antes.desvio_por_plan_u).toBe(40);
    expect(despues.desvio_por_venta_u).toBe(antes.desvio_por_venta_u);
    expect(despues.sin_fila_en_plan_u).toBe(40);
    const sinFila = c.filas.find((f) => f.bloque === "sin_fila");
    expect(sinFila).toMatchObject({ segmento: "mismas", plan: 0, ritmo: 40, resto: 0, real: 40 });
  });
});

describe("SG22 · plan anual = Σ meses y descuadre", () => {
  it("una fila de tienda con anual vigente 120 y Σ meses 110: plan anual 110, descuadre 10 (aditivo y ≥ 0)", () => {
    const base = referenciaSGA();
    const descuadrada = fila({ n: 8, gml: SHORTS, am: ALFA, tienda: R511, meses: [5, 5, 5, 10, 10, 10, 10, 10, 10, 12, 12, 11], decidido: 120 });
    const antes = nodo(caso().nodos(), "gml", SHORTS);
    const nodos = caso({ referencia: { ...base, filas: [...base.filas, descuadrada] } }).nodos();
    const shorts = nodo(nodos, "gml", SHORTS);
    expect(antes.descuadre_u).toBe(0);
    expect(shorts.plan_anual - antes.plan_anual).toBe(110);
    expect(shorts.anual_vigente - antes.anual_vigente).toBe(120);
    expect(shorts.descuadre_u).toBe(10);
    expect(nodo(nodos, "total", "total").descuadre_u).toBe(10);
  });
});

describe("orden, resumen y sensibilidad", () => {
  const nodos = caso().nodos();

  it("§5.7: |Δ u| de mayor a menor, luego nombre, luego clave", () => {
    for (let i = 1; i < nodos.length; i++) expect(Math.abs(nodos[i - 1].desvio_u)).toBeGreaterThanOrEqual(Math.abs(nodos[i].desvio_u));
    expect(nodos.map((n) => n.ambito).filter((a) => a === "total")).toHaveLength(1);
  });

  it("resumen: seis alertas (Polos, Jeans, H · Urbano, H, M · Urbano y M), tres en rojo; por diagnóstico cuenta todos los nodos", () => {
    const r = resumenDe(nodos);
    expect(r).toMatchObject({ alertas: 6, sin_revisar: 6, rojas_sin_revisar: 3 });
    expect(Object.values(r.por_diagnostico).reduce((s, n) => s + n, 0)).toBe(nodos.length);
    const conRevision = nodos.map((n) => (n.clave === POLOS ? { ...n, revision: { id: "r", accion: "confirmar" as const, usuario_nombre: "P", created_at: "x", heredada_de: null } } : n));
    expect(resumenDe(conRevision)).toMatchObject({ alertas: 6, sin_revisar: 5, rojas_sin_revisar: 2 });
    expect(nodo(nodos, "genero_mundo", GM_M)).toMatchObject({ diagnostico: "plan_corto", alerta: true, semaforo: "ambar" });
  });

  it("sensibilidad (I6): con 300 u salen 2 alertas de línea (Polos y Jeans); con 600 y 1 000 u, 1 (Jeans)", () => {
    expect(sensibilidadDe(nodos)).toEqual([
      { volumen_min_gml: 300, alertas_gml: 2 },
      { volumen_min_gml: 600, alertas_gml: 1 },
      { volumen_min_gml: 1000, alertas_gml: 1 },
    ]);
    expect(sensibilidadDe(nodos)[0].alertas_gml).toBe(nodos.filter((n) => n.ambito === "gml" && n.alerta).length);
  });
});

describe("detalle de un GML (puro)", () => {
  const c = caso({ detalle: true });
  const delPolos = c.filas.filter((f) => f.gml_id === POLOS);

  it("por agrupación de marca: AM Alfa (A1 + A3) y AM Beta, con diagnóstico informativo", () => {
    const am = porAgrupacion(delPolos, CATALOGO.agrupacionMarca);
    expect(am.map((x) => [x.nombre, x.plan_ventana, x.real_ventana])).toEqual([
      ["AM Alfa", 413, 271],
      ["AM Beta", 105, 95],
    ]);
    expect(am[1].diagnostico).toBe("venta_floja");
  });

  it("por mes: plan, real, real comparable y año anterior de oct y nov", () => {
    expect(porMes(delPolos, Y, ventana.mesesIdx)).toEqual([
      { mes: "2026-10", plan: 207 + 55 + 11, real: 75 + 50 + 25 + 20 + 12, real_comparable: 75 + 50 + 25 + 20, real_anterior: 70 + 50 + 30 + 20 },
      { mes: "2026-11", plan: 186 + 50 + 9, real: 70 + 50 + 25 + 25 + 14, real_comparable: 70 + 50 + 25 + 25, real_anterior: 60 + 50 + 25 + 25 },
    ]);
  });

  it("por tienda: T01 y T02 comparables con participación; R511 nueva sin año anterior, con plan y ritmo; T09 fuera del plan sin participación", () => {
    const pt = porTienda({
      venta: c.venta,
      gmlId: POLOS,
      segmento: "red",
      tiendas: new Map(TIENDAS.map((t) => [t.id, t])),
      mismas: new Set([T01, T02]),
      propias: new Map([[R511, "nueva" as const]]),
      comparables: c.comparables,
      filas: c.filas,
    });
    expect(pt.map((t) => [t.codigo, t.tipo, t.comparable, t.real_ventana, t.real_anterior])).toEqual([
      ["T01", "mismas", true, 195, 185],
      ["T02", "mismas", true, 145, 145],
      ["R511", "nueva", false, 26, null],
      ["T09", "fuera", true, 12, 10],
    ]);
    expect(pt[0].participacion_pct).toBeCloseTo((195 / 366) * 100, 6);
    expect(pt[2]).toMatchObject({ vs_anterior_pct: null, plan_ventana: 20 });
    expect(pt[2].ritmo_ventana).toBeCloseTo(16.06, 2);
    expect(pt[3].participacion_pct).toBeNull();
    // §4.1: las fechas de `tiendas` para «no comparable: abrió el {fecha}» / «cerró el {fecha}».
    expect(pt[2]).toMatchObject({ fecha_apertura: "2025-10-15", fecha_cierre: null });
    expect(pt[0]).toMatchObject({ fecha_apertura: "2015-03-01", fecha_cierre: null });
  });

  it("por tienda: fecha de cierre en aaaa-mm-dd (aunque llegue con hora) y null para una tienda que no está en los maestros", () => {
    const c = caso({ detalle: true });
    const tiendas = new Map(TIENDAS.filter((t) => t.id !== T09).map((t) => [t.id, t.id === T02 ? { ...t, fecha_cierre: "2026-10-20T00:00:00+00:00" } : t]));
    const pt = porTienda({ venta: c.venta, gmlId: POLOS, segmento: "red", tiendas, mismas: new Set([T01, T02]), propias: new Map([[R511, "nueva" as const]]), comparables: c.comparables, filas: c.filas });
    expect(pt.find((t) => t.tienda_id === T02)).toMatchObject({ fecha_apertura: "2016-05-01", fecha_cierre: "2026-10-20" });
    expect(pt.find((t) => t.tienda_id === T09)).toMatchObject({ fecha_apertura: null, fecha_cierre: null });
  });
});
