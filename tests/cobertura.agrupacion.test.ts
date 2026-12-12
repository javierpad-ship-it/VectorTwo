import { describe, expect, it } from "vitest";
import {
  calcularLinea,
  conteoAgrupaciones,
  expandirLlegadas,
  filaDeLineas,
  indicador,
  indicadorPorAgrupacion,
  nombreAgrupacion,
  partesDeLineas,
  pctVentaAgrupacion,
  redondearImi,
  type CruceAgrupacion,
  type FilaIndicador,
  type ParteCalculada,
} from "@/lib/cobertura/calculo";
import { armarCobertura, parteConAlgo, redondearParte, type EntradaCobertura } from "@/lib/cobertura/insumos";
import { COBERTURA_POR_DEFECTO } from "@/lib/cobertura/parametros";
import { aDispersas, ordenarAgrupaciones, pesoDelMes, repartirVenta, fuenteVacia, acumularMeses, type CadenaPeso } from "@/lib/cobertura/reparto";
import type { CoberturaApi, LineaCoberturaApi } from "@/lib/cobertura/tipos-api";
import { AG, ANA, BETO, conCompradores, entradaAg, GML, LAM, OPCIONES_GHJ, plano, RESPONSABLES } from "./cobertura.agrupacion.fixture";
import { cand, entrada, GEN, lamina, MESES, MUNDO, Y } from "./cobertura.fixture";

/**
 * M16 · ficha 16c §6.1 y §12.7: A-1 a A-6 (partes por agrupación de marca: partición, cadena de pesos, filas, qué partes viajan, orden y sin
 * proyección) y A-13 a A-15 (cruces por género y por comprador). Cifras inventadas; agrupaciones «AG-1» y «AG-2».
 */

const P = COBERTURA_POR_DEFECTO;
const DIC = 0; // dic-26 en la grilla

const armar = (e: EntradaCobertura) => armarCobertura(e);
const linea = (api: CoberturaApi, id: string): LineaCoberturaApi => {
  const l = api.lineas.find((x) => x.lamina_id === id);
  if (!l) throw new Error(`falta la línea ${id}`);
  return l;
};
const partes = (api: CoberturaApi, incluirPosibles = true, lineas = api.lineas): ParteCalculada[] => partesDeLineas(lineas, api.meses, api.anio, P, incluirPosibles);
const suma = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);
/** Venta de la parte de `ag` de una línea (de la tupla). */
const parteDe = (api: CoberturaApi, laminaId: string, ag: string) => {
  const i = (api.agrupaciones ?? []).findIndex((a) => a.id === ag);
  return linea(api, laminaId).por_agrupacion?.find((p) => p[0] === i);
};
const finitos = (api: CoberturaApi) => {
  for (const l of api.lineas) for (const p of l.por_agrupacion ?? []) for (const x of [p[1], ...p[4], ...p[5], ...(p[2] ?? []).flat(), ...(p[3] ?? []).flat()]) expect(Number.isFinite(x)).toBe(true);
};
/** Σ de las partes = la línea, en la respuesta (± redondeo de la venta a una décima por parte y por línea). */
function cuadraEnRespuesta(api: CoberturaApi) {
  const n = api.meses.length;
  for (const l of api.lineas) {
    const ps = l.por_agrupacion ?? [];
    const tol = 0.05 * (ps.length + 1) + 1e-9;
    expect(suma(ps.map((p) => p[1])), `${l.lamina_id} stock`).toBeCloseTo(l.stock_ini, 6);
    for (let i = 0; i < n; i++) {
      expect(Math.abs(suma(ps.map((p) => expandirLlegadas(p[2], n)[i])) - l.llegadas.firmes[i]), `${l.lamina_id} firmes ${i}`).toBeLessThan(1e-6);
      expect(Math.abs(suma(ps.map((p) => expandirLlegadas(p[3], n)[i])) - l.llegadas.posibles[i]), `${l.lamina_id} posibles ${i}`).toBeLessThan(1e-6);
      expect(Math.abs(suma(ps.map((p) => p[4][i])) - l.venta[i]), `${l.lamina_id} venta ${i}`).toBeLessThanOrEqual(tol);
    }
    l.venta_extra.forEach((x, j) => expect(Math.abs(suma(ps.map((p) => p[5][j])) - x)).toBeLessThanOrEqual(tol));
  }
}

describe("A-1 · R-A1: las partes suman la línea, antes de redondear", () => {
  it("lámina G: stock 3 000 + 0, venta 250 + 250 por mes; el cuadre interno sin redondear es exacto", () => {
    const { api, cuadres } = armar(entradaAg(OPCIONES_GHJ));
    expect(cuadres.agrupacion).toEqual({ diferencia: expect.any(Number), sin_peso: 0, cuadra: true });
    expect(cuadres.agrupacion?.diferencia).toBeLessThan(1e-6);
    const g1 = parteDe(api, "g", AG.A1);
    const g2 = parteDe(api, "g", AG.A2);
    expect([g1?.[1], g2?.[1]]).toEqual([3000, 0]);
    expect(g1?.[4]).toEqual(Array.from({ length: 13 }, () => 250));
    expect(g2?.[5]).toEqual([250, 250, 250]);
    cuadraEnRespuesta(api);
  });

  it("dos GML (uno mal clasificado), llegadas firmes, posibles y vencidas y recepciones: partición exacta mes a mes", () => {
    const L = lamina({
      id: "l",
      titulo: "Shorts L",
      genero_id: GEN.H,
      mundo_id: MUNDO.CASUAL,
      gml: [],
      vinculos: [
        { gml_id: GML.L1, rol: "propio" },
        { gml_id: GML.L2, rol: "mal_clasificado" },
      ],
      estado: "pendiente",
      aprobacion: null,
      claudio: { cierre: 2000, siguiente: 3700 },
    });
    const c = (gml: string, periodo: string, u: number, ag: string, estado: "confirmada" | "borrador" = "confirmada") => ({ ...cand(gml, periodo, u, estado), agrupacion_marca_id: ag });
    const e = entradaAg({
      laminas: [L],
      stock: { [GML.L1]: { [AG.A1]: 700, [AG.A2]: 133 }, [GML.L2]: { [AG.A2]: 41, [AG.A3]: 9 } },
      y1: { [GML.L1]: { [AG.A1]: [70, 50, 30, 30, 20, 20, 20, 20, 20, 30, 40, 70], [AG.A2]: [10, 30, 30, 10, 10, 10, 30, 30, 10, 10, 10, 10] }, [GML.L2]: { [AG.A2]: plano(7) } },
      vendido: { [GML.L1]: 1313, [GML.L2]: 11 },
      candidatas: [
        c(GML.L1, "2026-09", 33, AG.A1), // vencida (al primer mes)
        c(GML.L1, "2027-02", 120, AG.A1),
        c(GML.L1, "2027-02", 17, AG.A2, "borrador"), // posible
        c(GML.L2, "2027-05", 61, AG.A2),
        c(GML.L2, "2026-11", 5, AG.A3, "borrador"), // posible y vencida
        c(GML.L2, "2028-06", 999, AG.A2), // fuera de la grilla: no está en la línea ni en las partes
      ],
      recepciones: [
        { gml_id: GML.L1, periodo: "2027-01", unidades: 44, agrupacion_marca_id: AG.A2 },
        { gml_id: GML.L1, periodo: "2026-10", unidades: 1000, agrupacion_marca_id: AG.A1 }, // ≤ k': ya está en el stock
      ],
    });
    const { api, cuadres } = armar(e);
    expect(cuadres.agrupacion?.cuadra).toBe(true);
    expect(cuadres.agrupacion?.diferencia).toBeLessThan(1e-6);
    const l = linea(api, "l");
    expect(l.llegadas.firmes[0]).toBe(33);
    expect(l.llegadas.posibles[0]).toBe(5);
    expect(l.stock_ini).toBe(883);
    cuadraEnRespuesta(api);
    // AG-3 es inactiva y tiene stock y llegadas: tiene su parte (ninguna unidad se pierde).
    expect(parteDe(api, "l", AG.A3)?.[1]).toBe(9);
    expect(parteDe(api, "l", AG.A3)?.[3]).toEqual([[0, 5]]);
  });
});

describe("A-2 · R-A2: la cadena de pesos, paso a paso", () => {
  const cadena = (o: Partial<CadenaPeso> = {}): CadenaPeso => ({
    lamina: fuenteVacia(),
    subtotal: fuenteVacia(),
    grupo: fuenteVacia(),
    stockYLlegadas: new Map(),
    activas: [AG.A1, AG.A2],
    leidoY: true,
    ...o,
  });
  const fuente = (y1: Record<string, number[]>, y: Record<string, number[]> = {}) => {
    const f = fuenteVacia();
    for (const [ag, m] of Object.entries(y1)) acumularMeses(f.y1, ag, m);
    for (const [ag, m] of Object.entries(y)) acumularMeses(f.y, ag, m);
    return f;
  };
  const sumaUno = (w: Map<string, number>) => {
    expect([...w.values()].every((x) => Number.isFinite(x) && x >= 0)).toBe(true);
    expect(suma([...w.values()])).toBeCloseTo(1, 12);
  };

  it("(1) AG-1 ene 100 · feb 0 y AG-2 ene 0 · feb 100 ⇒ la venta de ene va toda a AG-1 y la de feb a AG-2", () => {
    const f = fuente({ [AG.A1]: [100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [AG.A2]: [0, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
    const ene = pesoDelMes(cadena({ lamina: f }), false, 0);
    const feb = pesoDelMes(cadena({ lamina: f }), false, 1);
    expect([ene?.paso, Object.fromEntries(ene?.pesos ?? [])]).toEqual([1, { [AG.A1]: 1 }]);
    expect([feb?.paso, Object.fromEntries(feb?.pesos ?? [])]).toEqual([1, { [AG.A2]: 1 }]);
    // De punta a punta: la lámina G con esa proyección.
    const { api } = armar(entradaAg({ ...OPCIONES_GHJ, laminas: [LAM.G], y1: { [GML.G]: { [AG.A1]: [100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [AG.A2]: [0, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } } }));
    const g = linea(api, "g");
    expect(parteDe(api, "g", AG.A1)?.[4][1]).toBe(g.venta[1]);
    expect(parteDe(api, "g", AG.A2)?.[4][1]).toBe(0);
    expect(parteDe(api, "g", AG.A2)?.[4][2]).toBe(g.venta[2]);
    expect(parteDe(api, "g", AG.A1)?.[4][2]).toBe(0);
    expect(api.reparto_de_grupo).toEqual([]);
  });

  it("(2) un mes con las dos en 0 usa el anual de Y+1", () => {
    const f = fuente({ [AG.A1]: [30, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [AG.A2]: [0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
    const mar = pesoDelMes(cadena({ lamina: f }), false, 2);
    expect(mar?.paso).toBe(2);
    expect(mar?.pesos.get(AG.A1)).toBeCloseTo(0.75);
    sumaUno(mar!.pesos);
  });

  it("(3) sin filas de Y+1 y con meses de Y en la grilla ⇒ anual de Y, sin reparto_de_grupo (el caso de V5); sin meses de Y, ese paso se salta", () => {
    const f = fuente({}, { [AG.A1]: plano(20), [AG.A2]: plano(60) });
    const w = pesoDelMes(cadena({ lamina: f }), false, 4);
    expect(w?.paso).toBe(3);
    expect(w?.pesos.get(AG.A2)).toBeCloseTo(0.75);
    expect(pesoDelMes(cadena({ lamina: f, leidoY: false, activas: [AG.A1] }), false, 4)?.paso).toBe(7);
    // De punta a punta: G con solo meses de 2026 por agrupación (sin filas de 2027, su curva es plana): el peso de 2027 es el anual de 2026.
    const { api } = armar(entradaAg({ ...OPCIONES_GHJ, laminas: [LAM.G], y1: {}, y: { [GML.G]: { [AG.A1]: plano(20), [AG.A2]: plano(60) } } }));
    const g = linea(api, "g");
    expect(g.venta[3]).toBeGreaterThan(0);
    expect(parteDe(api, "g", AG.A2)?.[4][3]).toBeCloseTo(0.75 * g.venta[3], 1);
    expect(api.reparto_de_grupo).toEqual([]);
  });

  it("(4–5) lámina sin filas ⇒ el subtotal (mismo género y mundo) y, sin subtotal, el grupo; la lámina queda en reparto_de_grupo", () => {
    const sinFilas = lamina({ id: "s", titulo: "Sin filas", genero_id: GEN.H, gml: [GML.L1], mundo_id: MUNDO.URBANO, estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 1200 } });
    const otroMundo = lamina({ id: "o", titulo: "Otro mundo", genero_id: GEN.H, gml: [GML.L2], mundo_id: MUNDO.CASUAL, estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 1200 } });
    const { api } = armar(entradaAg({ ...OPCIONES_GHJ, laminas: [LAM.G, sinFilas, otroMundo], stock: { [GML.G]: { [AG.A1]: 1 } }, y1: { [GML.G]: { [AG.A1]: plano(300), [AG.A2]: plano(100) } } }));
    // «s» comparte subtotal con G (Hombre · URBANO): 75 / 25.
    const s = linea(api, "s");
    expect(parteDe(api, "s", AG.A1)?.[4][5]).toBeCloseTo(0.75 * s.venta[5], 1);
    // «o» está sola en Hombre · CASUAL: toma el grupo Hombre (que es G): 75 / 25.
    const o = linea(api, "o");
    expect(parteDe(api, "o", AG.A2)?.[4][5]).toBeCloseTo(0.25 * o.venta[5], 1);
    // En el orden de las líneas (por mundo: CASUAL antes que URBANO); G usa sus propias filas y no entra.
    expect(api.reparto_de_grupo).toEqual(["o", "s"]);
    expect(pesoDelMes(cadena({ subtotal: fuente({ [AG.A1]: plano(1) }) }), false, 0)?.paso).toBe(4);
    expect(pesoDelMes(cadena({ grupo: fuente({ [AG.A2]: plano(1) }) }), false, 0)?.paso).toBe(5);
  });

  it("(6) proyección sin filas de Y+1 en ninguna lámina y k' = diciembre (sin meses de Y) ⇒ stock más llegadas", () => {
    const e = entradaAg({
      ...OPCIONES_GHJ,
      laminas: [LAM.G],
      stock: { [GML.G]: { [AG.A1]: 600, [AG.A2]: 200 } },
      candidatas: [{ ...cand(GML.G, "2027-03", 200, "borrador"), vencida: false, agrupacion_marca_id: AG.A2 }],
      y1: {},
      y: {},
      extra: { kPrima: "2026-12" },
    });
    const { api, cuadres } = armar(e);
    expect(api.meses[0]).toBe("2027-01");
    const g = linea(api, "g");
    expect(g.venta[0]).toBeCloseTo(500);
    // 600 / (200 + 200): 60 % y 40 %.
    expect(parteDe(api, "g", AG.A1)?.[4][0]).toBeCloseTo(300, 1);
    expect(parteDe(api, "g", AG.A2)?.[4][0]).toBeCloseTo(200, 1);
    expect(api.reparto_de_grupo).toEqual(["g"]);
    expect(cuadres.agrupacion?.cuadra).toBe(true);
    finitos(api);
  });

  it("(7) lo mismo con stock y llegadas en 0 ⇒ partes iguales entre las ACTIVAS del maestro (AG-3 inactiva no recibe)", () => {
    const { api, cuadres } = armar(entradaAg({ ...OPCIONES_GHJ, laminas: [LAM.G], stock: {}, y1: {}, y: {}, extra: { kPrima: "2026-12" } }));
    expect(parteDe(api, "g", AG.A1)?.[4][0]).toBeCloseTo(250, 1);
    expect(parteDe(api, "g", AG.A2)?.[4][0]).toBeCloseTo(250, 1);
    expect(parteDe(api, "g", AG.A3)).toBeUndefined();
    expect(api.reparto_de_grupo).toEqual(["g"]);
    expect(cuadres.agrupacion?.cuadra).toBe(true);
    finitos(api);
  });

  it("un meses[i] negativo o no numérico cuenta 0; los pesos son finitos y suman 1", () => {
    const f = fuente({ [AG.A1]: [-500, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [AG.A2]: [Number.NaN, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
    // ene: los dos cuentan 0 ⇒ anual de Y+1 (10 y 10).
    const ene = pesoDelMes(cadena({ lamina: f }), false, 0);
    expect(ene?.paso).toBe(2);
    expect(Object.fromEntries(ene?.pesos ?? [])).toEqual({ [AG.A1]: 0.5, [AG.A2]: 0.5 });
    const raro = fuenteVacia();
    acumularMeses(raro.y1, AG.A1, ["x", null, undefined, Infinity, 5] as unknown[]);
    expect(raro.y1.get(AG.A1)?.slice(0, 5)).toEqual([0, 0, 0, 0, 5]);
  });

  it("repartirVenta: Σ por agrupación = la venta de la lámina, sin redondear, en todos los meses y en venta_extra", () => {
    const f = fuente({ [AG.A1]: [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8], [AG.A2]: [2, 7, 1, 8, 2, 8, 1, 8, 2, 8, 4, 5] });
    const venta = MESES.map((_, i) => 123.456 * (i + 1));
    const r = repartirVenta({ meses: MESES, anio: Y, venta, venta_extra: [7.7, 8.8, 9.9], cadena: cadena({ lamina: f }) });
    MESES.forEach((_, i) => expect(Math.abs(suma([...r.porAgrupacion.values()].map((x) => x.venta[i])) - venta[i])).toBeLessThan(1e-9));
    [7.7, 8.8, 9.9].forEach((x, j) => expect(Math.abs(suma([...r.porAgrupacion.values()].map((v) => v.venta_extra[j])) - x)).toBeLessThan(1e-9));
    expect(r.sinPeso).toBe(false);
  });

  it("R-A10: la línea no suma avisos ni cambia; con las partes, cada línea es la de la 0.33.6 más `por_agrupacion`", () => {
    const con = armar(entradaAg({ ...OPCIONES_GHJ, y1: {}, y: {}, extra: { kPrima: "2026-12" } })).api;
    const e = entradaAg({ ...OPCIONES_GHJ, y1: {}, y: {}, extra: { kPrima: "2026-12" } });
    const sin = armar({ ...e, stock: { ...e.stock, porGmlAgrupacion: undefined }, agrupacionesMaestro: undefined }).api;
    expect(con.lineas.map(({ por_agrupacion, ...l }) => (void por_agrupacion, l))).toEqual(sin.lineas);
    expect(con.lineas.flatMap((l) => l.avisos)).toEqual(sin.lineas.flatMap((l) => l.avisos));
  });
});

describe("A-3 · R-A3 y R-A4: la tabla de G y los cuadres de las filas", () => {
  const api = armar(entradaAg({ ...OPCIONES_GHJ, laminas: [LAM.G] })).api;
  const ps = partes(api);
  const tabla = indicadorPorAgrupacion(ps, api.agrupaciones ?? [], DIC, P);

  it("dic-26: G Total 2 500 / 500 = 5,0 Sano; G · AG-1 2 750 / 250 = 11,0 Exceso; G · AG-2 0 / 250 = 0,0 Quiebre", () => {
    const total = calcularLinea(linea(api, "g"), api.meses, api.anio, P, true);
    expect([total.end[DIC], total.avg[DIC], redondearImi(total.imi[DIC] as number)]).toEqual([2500, 500, 5]);
    const [a1, a2] = ps;
    expect([a1.agrupacion, a1.end[DIC], a1.avg[DIC], a1.imi[DIC]]).toEqual([0, 2750, 250, 11]);
    expect([a2.agrupacion, a2.end[DIC], a2.avg[DIC], a2.imi[DIC]]).toEqual([1, 0, 250, 0]);
  });

  it("Total: 1 línea, Sano 100 %; «Todas»: 2 líneas, Quiebre 50 % y Exceso 50 %, en líneas y en venta (3 000 cada una)", () => {
    const total = indicador([calcularLinea(linea(api, "g"), api.meses, api.anio, P, true)], DIC, P).total;
    expect([total.lineas, total.pct.sano]).toEqual([1, 100]);
    expect(tabla.todas.lineas).toBe(2);
    expect(tabla.todas.pct).toEqual({ quiebre: 50, bajo: 0, sano: 0, exceso: 50 });
    expect(tabla.todas.pct_venta).toEqual({ quiebre: 50, bajo: 0, sano: 0, exceso: 50 });
    expect(tabla.todas.sumas.venta_banda.quiebre).toBeCloseTo(3000);
    // «Todas» ≠ Total en conteo y en bandas.
    expect(tabla.todas.lineas).not.toBe(total.lineas);
    expect(tabla.todas.pct).not.toEqual(total.pct);
  });

  it("Σ conteo, Σ sin_imi y Σ sumas.venta de las filas = «Todas»; el «% de la venta» suma 100", () => {
    const g = armar(entradaAg(OPCIONES_GHJ)).api;
    const t = indicadorPorAgrupacion(partes(g), g.agrupaciones ?? [], DIC, P);
    for (const b of ["quiebre", "bajo", "sano", "exceso"] as const) expect(suma(t.filas.map((f) => f.f.conteo[b]))).toBe(t.todas.conteo[b]);
    expect(suma(t.filas.map((f) => f.f.sin_imi))).toBe(t.todas.sin_imi);
    expect(suma(t.filas.map((f) => f.f.sumas.venta))).toBeCloseTo(t.todas.sumas.venta, 6);
    expect(suma(t.filas.map((f) => pctVentaAgrupacion(f.f, t.todas) ?? 0))).toBeCloseTo(100, 9);
  });
});

describe("A-4 · R-A5: qué partes viajan; llegadas dispersas", () => {
  it("una parte con 0,04 u por mes y nada más no viaja (redondea a 0,0); la otra sí", () => {
    const L = lamina({ id: "l", titulo: "Chica", genero_id: GEN.H, gml: [GML.L1], mundo_id: MUNDO.CASUAL, estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 12 * 1000.04 } });
    // AG-2 pesa 0,04 / 1 000,04 de la venta: 0,04 u por mes.
    const { api, cuadres } = armar(entradaAg({ laminas: [L], stock: { [GML.L1]: { [AG.A1]: 10 } }, y1: { [GML.L1]: { [AG.A1]: plano(1000), [AG.A2]: plano(0.04) } } }));
    expect(cuadres.agrupacion?.cuadra).toBe(true);
    expect(linea(api, "l").por_agrupacion?.map((p) => p[0])).toEqual([0]);
    expect(api.agrupaciones?.map((a) => a.id)).toEqual([AG.A1]);
    expect(parteConAlgo(redondearParte({ agrupacion: AG.A2, stock_ini: 0, firmes: [0], posibles: [0], venta: [0.04], venta_extra: [0.049] }))).toBe(false);
    expect(parteConAlgo(redondearParte({ agrupacion: AG.A2, stock_ini: 0, firmes: [0], posibles: [0], venta: [0], venta_extra: [0.05] }))).toBe(true);
  });

  it("llegadas: pares [i, u] solo con los meses > 0, null si no hay; partesDeLinea las expande con ceros", () => {
    expect(aDispersas([0, 0, 120, 0, 7])).toEqual([
      [2, 120],
      [4, 7],
    ]);
    expect(aDispersas([0, 0, 0])).toBeNull();
    expect(expandirLlegadas([[1, 5]], 4)).toEqual([0, 5, 0, 0]);
    expect(expandirLlegadas(null, 3)).toEqual([0, 0, 0]);
    const { api } = armar(entradaAg({ ...OPCIONES_GHJ, laminas: [LAM.G], candidatas: [{ ...cand(GML.G, "2027-02", 90), agrupacion_marca_id: AG.A2 }] }));
    expect(parteDe(api, "g", AG.A2)?.[2]).toEqual([[2, 90]]);
    expect(parteDe(api, "g", AG.A2)?.[3]).toBeNull();
    expect(parteDe(api, "g", AG.A1)?.[2]).toBeNull();
    const p = partesDeLineas([linea(api, "g")], api.meses, api.anio, P, true);
    expect(p[1].llega).toEqual([0, 0, 90, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("la venta de las partes viaja a una décima", () => {
    const { api } = armar(entradaAg({ ...OPCIONES_GHJ, y1: { ...OPCIONES_GHJ.y1, [GML.G]: { [AG.A1]: plano(100), [AG.A2]: plano(200) } } }));
    for (const l of api.lineas) for (const p of l.por_agrupacion ?? []) for (const x of [...p[4], ...p[5]]) expect(String(x)).toMatch(/^\d+(\.\d)?$/);
  });
});

describe("A-5 · R-A6: orden, inactivas y desconocidas", () => {
  it("activas → orden (nulos al final) → nombre; inactiva con stock detrás de las activas; id ausente del maestro al final, inactivo y «Sin nombre»", () => {
    const maestro = [
      { id: AG.A1, nombre: "ZETA", orden: 20, activa: true },
      { id: AG.A2, nombre: "ALFA", orden: 20, activa: true },
      { id: AG.A3, nombre: "VIEJA", orden: 1, activa: false },
      { id: "sin-orden", nombre: "BETA", orden: null, activa: true },
    ];
    const lista = ordenarAgrupaciones(maestro, [AG.DESCONOCIDA, AG.A3, AG.A1, "sin-orden", AG.A2]);
    expect(lista.map((a) => a.nombre)).toEqual(["ALFA", "ZETA", "BETA", "VIEJA", "Sin nombre"]);
    expect(lista.at(-1)).toEqual({ id: AG.DESCONOCIDA, nombre: "Sin nombre", orden: null, activa: false });
    expect(lista.map(nombreAgrupacion)).toEqual(["ALFA", "ZETA", "BETA", "VIEJA (inactiva)", "Sin nombre"]);
    // Sin maestro (falló la lectura): todas «Sin nombre», activas y por id.
    expect(ordenarAgrupaciones(null, ["b", "a"])).toEqual([
      { id: "a", nombre: "Sin nombre", orden: null, activa: true },
      { id: "b", nombre: "Sin nombre", orden: null, activa: true },
    ]);
  });

  it("de punta a punta: AG-3 inactiva con stock y un id desconocido salen con sus unidades, al final, y la fila «(inactiva)»", () => {
    const { api } = armar(entradaAg({ ...OPCIONES_GHJ, stock: { ...OPCIONES_GHJ.stock, [GML.J]: { [AG.A3]: 40, [AG.DESCONOCIDA]: 7 } } }));
    expect(api.agrupaciones?.map((a) => a.nombre)).toEqual(["AG-1", "AG-2", "AG-3", "Sin nombre"]);
    const t = indicadorPorAgrupacion(partes(api), api.agrupaciones ?? [], DIC, P);
    expect(t.filas.map((f) => f.nombre)).toEqual(["AG-1", "AG-2", "AG-3 (inactiva)", "Sin nombre"]);
    expect(parteDe(api, "j", AG.DESCONOCIDA)?.[1]).toBe(7);
  });
});

describe("A-6 · R-A7: sin proyección del Flujo, y sin los campos opcionales de la entrada", () => {
  it("sin proyección: agrupaciones = [], reparto_de_grupo = [], por_agrupacion = [] y las líneas iguales a las de la 0.33.6", () => {
    const e = entradaAg({ ...OPCIONES_GHJ, sinProyeccion: true });
    const { api } = armar(e);
    expect(api.agrupaciones).toEqual([]);
    expect(api.reparto_de_grupo).toEqual([]);
    expect(api.lineas.every((l) => Array.isArray(l.por_agrupacion) && l.por_agrupacion.length === 0)).toBe(true);
    const viejo = armar({ ...e, stock: { ...e.stock, porGmlAgrupacion: undefined } }).api;
    expect(api.lineas.map(({ por_agrupacion, ...l }) => (void por_agrupacion, l))).toEqual(viejo.lineas);
  });

  it("sin los campos opcionales (I4), la respuesta no trae los tres campos y es la de hoy", () => {
    const { api } = armar(entrada());
    expect(api).not.toHaveProperty("agrupaciones");
    expect(api).not.toHaveProperty("reparto_de_grupo");
    expect(api.lineas.some((l) => "por_agrupacion" in l)).toBe(false);
  });
});

// ─── Cruces (§12.7) ───

const r1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);
const bandas = (f: FilaIndicador) => [f.lineas, r1(f.pct.quiebre), r1(f.pct.bajo), r1(f.pct.sano), r1(f.pct.exceso), r1(f.pct_venta.quiebre), r1(f.pct_venta.bajo), r1(f.pct_venta.sano), r1(f.pct_venta.exceso)];

describe("A-13 · R-A12: cruce por género", () => {
  const api = conCompradores(armar(entradaAg(OPCIONES_GHJ)).api);
  const ps = partes(api);
  const t = indicadorPorAgrupacion(ps, api.agrupaciones ?? [], DIC, P, { tipo: "genero" });

  it("la tabla de §12.7: Todas, AG-1 › Hombre / Mujer / Infantil, AG-2 › Hombre / Infantil (sin «AG-2 › Mujer»)", () => {
    expect(bandas(t.todas)).toEqual([5, 40, 0, 40, 20, 31.8, 0, 45.5, 22.7]);
    const [a1, a2] = t.filas;
    expect([a1.nombre, ...bandas(a1.f)]).toEqual(["AG-1", 3, 33.3, 0, 33.3, 33.3, 16.7, 0, 41.7, 41.7]);
    expect(a1.sub.map((s) => [s.nombre, ...bandas(s.f)])).toEqual([
      ["Hombre", 1, 0, 0, 0, 100, 0, 0, 0, 100],
      ["Mujer", 1, 100, 0, 0, 0, 100, 0, 0, 0],
      ["Infantil", 1, 0, 0, 100, 0, 0, 0, 100, 0],
    ]);
    expect([a2.nombre, ...bandas(a2.f)]).toEqual(["AG-2", 2, 50, 0, 50, 0, 50, 0, 50, 0]);
    expect(a2.sub.map((s) => [s.nombre, ...bandas(s.f)])).toEqual([
      ["Hombre", 1, 100, 0, 0, 0, 100, 0, 0, 0],
      ["Infantil", 1, 0, 0, 100, 0, 0, 0, 100, 0],
    ]);
    expect(a1.sub.map((s) => s.clave)).toEqual([`a:${AG.A1}|g:hombre`, `a:${AG.A1}|g:mujer`, `a:${AG.A1}|g:infantil`]);
    expect(a2.sub.every((s) => s.padre === `a:${AG.A2}`)).toBe(true);
  });

  it("cuadres: Σ subfilas = su agrupación; Σ por agrupaciones de (a, g) = indicador(todas las partes)[g], en conteo, sin_imi y venta", () => {
    for (const f of t.filas) {
      for (const b of ["quiebre", "bajo", "sano", "exceso"] as const) {
        expect(suma(f.sub.map((s) => s.f.conteo[b]))).toBe(f.f.conteo[b]);
        expect(suma(f.sub.map((s) => s.f.sumas.venta_banda[b]))).toBeCloseTo(f.f.sumas.venta_banda[b], 6);
      }
      expect(suma(f.sub.map((s) => s.f.sin_imi))).toBe(f.f.sin_imi);
      expect(suma(f.sub.map((s) => s.f.sumas.venta))).toBeCloseTo(f.f.sumas.venta, 6);
    }
    const ind = indicador(ps, DIC, P);
    for (const g of ["hombre", "mujer", "infantil"] as const) {
      const subs = t.filas.flatMap((f) => f.sub.filter((s) => s.sub === `g:${g}`));
      expect(suma(subs.map((s) => s.f.lineas))).toBe(ind[g].lineas);
      expect(suma(subs.map((s) => s.f.sin_imi))).toBe(ind[g].sin_imi);
      expect(suma(subs.map((s) => s.f.sumas.venta))).toBeCloseTo(ind[g].sumas.venta, 6);
    }
    expect(conteoAgrupaciones(t.filas)).toEqual({ agrupaciones: 2, generos: 3, compradores: 0 });
  });
});

describe("A-14 · R-A13: cruce por comprador", () => {
  const api = conCompradores(armar(entradaAg(OPCIONES_GHJ)).api);
  const de = new Map(api.lineas.map((l) => [l.lamina_id, l.responsables]));
  const cruce: CruceAgrupacion = { tipo: "comprador", responsablesDe: (id) => de.get(id) ?? [], responsables: RESPONSABLES };
  const t = indicadorPorAgrupacion(partes(api), api.agrupaciones ?? [], DIC, P, cruce);

  it("orden por nombre, «Sin responsable» solo en AG-1, Σ 4 > 3 y el cuadre «sin responsable + partes con comprador = agrupación»", () => {
    const [a1, a2] = t.filas;
    expect(a1.sub.map((s) => [s.nombre, ...bandas(s.f)])).toEqual([
      ["Ana", 2, 0, 0, 50, 50, 0, 0, 50, 50],
      ["Beto", 1, 0, 0, 100, 0, 0, 0, 100, 0],
      ["Sin responsable", 1, 100, 0, 0, 0, 100, 0, 0, 0],
    ]);
    expect(a2.sub.map((s) => [s.nombre, ...bandas(s.f)])).toEqual([
      ["Ana", 2, 50, 0, 50, 0, 50, 0, 50, 0],
      ["Beto", 1, 0, 0, 100, 0, 0, 0, 100, 0],
    ]);
    expect(a1.sub.map((s) => s.sub)).toEqual([`c:${ANA}`, `c:${BETO}`, "c:sin"]);
    expect(suma(a1.sub.map((s) => s.f.lineas))).toBe(4);
    expect(a1.f.lineas).toBe(3);
    // 1 (sin responsable) + 2 partes con algún comprador (G y H en AG-1) = 3, banda por banda.
    const conComprador = partes(api).filter((p) => p.agrupacion === 0 && (de.get(p.lamina_id) ?? []).length > 0);
    const fc = filaDeLineas(conComprador, DIC, P);
    for (const b of ["quiebre", "bajo", "sano", "exceso"] as const) expect(a1.sub.find((s) => s.sub === "c:sin")!.f.conteo[b] + fc.conteo[b]).toBe(a1.f.conteo[b]);
    for (const f of t.filas) for (const s of f.sub) expect(s.f.lineas).toBeLessThanOrEqual(f.f.lineas);
    // El mismo comprador bajo dos agrupaciones no repite clave.
    const claves = t.filas.flatMap((f) => [f.clave, ...f.sub.map((s) => s.clave)]);
    expect(new Set(claves).size).toBe(claves.length);
    expect(conteoAgrupaciones(t.filas)).toEqual({ agrupaciones: 2, generos: 0, compradores: 2 });
  });

  it("una agrupación con partes y ninguna con comprador ⇒ única subfila «Sin responsable»; un id que no está en `responsables` va detrás", () => {
    const sinNadie = indicadorPorAgrupacion(partes(api), api.agrupaciones ?? [], DIC, P, { tipo: "comprador", responsablesDe: () => [], responsables: RESPONSABLES });
    for (const f of sinNadie.filas) {
      expect(f.sub.map((s) => s.nombre)).toEqual(["Sin responsable"]);
      expect(f.sub[0].f).toEqual(f.f);
    }
    const raro = indicadorPorAgrupacion(partes(api), api.agrupaciones ?? [], DIC, P, {
      tipo: "comprador",
      responsablesDe: (id) => (id === "g" ? ["zz-desconocido", ANA] : (de.get(id) ?? [])),
      responsables: RESPONSABLES,
    });
    expect(raro.filas[0].sub.map((s) => s.nombre)).toEqual(["Ana", "Beto", "Sin nombre", "Sin responsable"]);
  });
});

describe("A-15 · R-A14 y R-A16: el cruce no cambia nada más", () => {
  it("`todas` y cada fila son iguales con ninguno, género y comprador; sin cruce, sub = []", () => {
    const api = conCompradores(armar(entradaAg(OPCIONES_GHJ)).api);
    const ps = partes(api);
    const de = new Map(api.lineas.map((l) => [l.lamina_id, l.responsables]));
    const ninguno = indicadorPorAgrupacion(ps, api.agrupaciones ?? [], DIC, P);
    const genero = indicadorPorAgrupacion(ps, api.agrupaciones ?? [], DIC, P, { tipo: "genero" });
    const comprador = indicadorPorAgrupacion(ps, api.agrupaciones ?? [], DIC, P, { tipo: "comprador", responsablesDe: (id) => de.get(id) ?? [], responsables: RESPONSABLES });
    expect(ninguno.filas.every((f) => f.sub.length === 0)).toBe(true);
    for (const otro of [genero, comprador]) {
      expect(otro.todas).toEqual(ninguno.todas);
      expect(otro.filas.map(({ sub, ...f }) => (void sub, f))).toEqual(ninguno.filas.map(({ sub, ...f }) => (void sub, f)));
    }
    // «Todas» no tiene subfilas: el resultado no trae ninguna fila con su clave como padre.
    expect([...genero.filas, ...comprador.filas].flatMap((f) => f.sub).some((s) => s.padre === "a:todas")).toBe(false);
  });
});
