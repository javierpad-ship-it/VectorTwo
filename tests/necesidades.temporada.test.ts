import { describe, expect, it } from "vitest";
import { calcularFlujo } from "@/lib/flujo/modelo";
import { TEMPORADAS_DEFECTO } from "@/lib/marcas-barrer/tipos-api";
import {
  enRango,
  marcaDe,
  mesDeColumna,
  mesesFuera,
  mod12,
  rangoNecesidades,
  temporadasPorGmlam,
  type FilaFlujoTemporada,
  type RegistroTemporada,
} from "@/lib/necesidades/temporada";
import { EQ, NODO_M8 } from "./flujo.soporte";
import { GMLAM, T1, entradaFJ } from "./fixtures/necesidades";

/**
 * Ficha 08l2, R30 (temporada de la GMLam por la marca, con mayoría de venta) y R32 (rango de Necesidades), sobre `temporada.ts` (puro).
 * D-1 a D-8 con filas sintéticas; N-7 con F-J (un `FlujoCalculado` real de `calcularFlujo`). Cifras inventadas.
 */

const GML = "00000000-0000-4000-8000-00000000a001";
const AGR = "00000000-0000-4000-8000-00000000b001";
const EQS = ["00000000-0000-4000-8000-00000000c001", "00000000-0000-4000-8000-00000000c002", "00000000-0000-4000-8000-00000000c003"];
const CLAVE = `${GML}|${AGR}`;

/** Una fila del Flujo con la demanda repartida en 12 meses (el peso es la suma). */
const fila = (eq: string | null, peso: number): FilaFlujoTemporada => ({
  gml_id: GML,
  equivalencia_id: eq,
  agrupacion_marca_id: AGR,
  proyeccion: { meses: Array.from({ length: 12 }, () => ({ demanda: peso / 12 })) },
});
const registro = (eq: string | null, temporada: string | null, tienda: string | null = null): RegistroTemporada => ({ gml_id: GML, equivalencia_id: eq, agrupacion_marca_id: AGR, temporada, tienda_id: tienda });

/** Las filas y sus registros a partir de pares `[marca, peso]`. */
function caso(pares: readonly [string | null, number][]) {
  const filas = pares.map(([, peso], i) => fila(EQS[i], peso));
  const registros = pares.map(([t], i) => registro(EQS[i], t));
  return temporadasPorGmlam(filas, registros).get(CLAVE);
}

describe("D · R30: temporada por la marca de la agrupación de estacionalidad, con mayoría de venta", () => {
  it("D-1 · una fila de verano: verano por la marca, sin mezcla", () => {
    expect(caso([["verano", 1200]])).toEqual({ temporada: "verano", motivo: "marca", mezcla: null });
  });

  it("D-2 · verano 700 y todo el año 300: verano por mayoría, mezcla 70/0/30", () => {
    expect(caso([["verano", 700], ["todo_el_ano", 300]])).toEqual({ temporada: "verano", motivo: "mayoria", mezcla: { verano: 70, invierno: 0, todo: 30 } });
  });

  it("D-3 · verano 500 e invierno 500: la mitad exacta no basta, todo el año sin mayoría", () => {
    expect(caso([["verano", 500], ["invierno", 500]])).toEqual({ temporada: "todo", motivo: "sin_mayoria", mezcla: { verano: 50, invierno: 50, todo: 0 } });
  });

  it("D-4 · verano 501 e invierno 499: verano", () => {
    const r = caso([["verano", 501], ["invierno", 499]]);
    expect(r?.temporada).toBe("verano");
    expect(r?.motivo).toBe("mayoria");
    expect((r?.mezcla?.verano ?? 0) + (r?.mezcla?.invierno ?? 0) + (r?.mezcla?.todo ?? 0)).toBe(100);
  });

  it("D-5 · tres marcas 45/40/15: todo el año, con la mezcla para explicarlo", () => {
    expect(caso([["verano", 450], ["invierno", 400], [null, 150]])).toEqual({ temporada: "todo", motivo: "sin_mayoria", mezcla: { verano: 45, invierno: 40, todo: 15 } });
  });

  it("D-6 · todas sin peso y con la misma marca: esa marca", () => {
    expect(caso([["invierno", 0], ["invierno", 0]])).toEqual({ temporada: "invierno", motivo: "marca", mezcla: null });
  });

  it("D-7 · sin peso y con marcas distintas: todo el año, sin mezcla", () => {
    expect(caso([["verano", 0], ["invierno", 0]])).toEqual({ temporada: "todo", motivo: "sin_mayoria", mezcla: null });
  });

  it("D-8 · un registro con temporada nula y una fila sin registro cuentan como todo el año", () => {
    expect(caso([[null, 800]])).toEqual({ temporada: "todo", motivo: "marca", mezcla: null });
    const sinRegistro = temporadasPorGmlam([fila(EQS[0], 800)], []).get(CLAVE);
    expect(sinRegistro).toEqual({ temporada: "todo", motivo: "marca", mezcla: null });
    // Con otra de verano más chica, la fila sin registro pesa como todo el año.
    const mixta = temporadasPorGmlam([fila(EQS[0], 800), fila(EQS[1], 200)], [registro(EQS[1], "verano")]).get(CLAVE);
    expect(mixta).toEqual({ temporada: "todo", motivo: "mayoria", mezcla: { verano: 20, invierno: 0, todo: 80 } });
    expect(marcaDe("todo_el_ano")).toBe("todo");
    expect(marcaDe("otra")).toBe("todo");
  });

  it("la demanda negativa no pesa y el redondeo de la mezcla lo absorbe la mayor (suma 100)", () => {
    const r = caso([["verano", 1000], ["invierno", 1000], [null, 1000], ["verano", -500]]);
    expect(r?.mezcla).toEqual({ verano: 34, invierno: 33, todo: 33 });
    expect(r?.temporada).toBe("todo");
  });
});

describe("N-7 · R30 sobre un FlujoCalculado real (F-J)", () => {
  /** F-J con marcas: la MANGA LARGA de verano (100/mes, con una fila de tienda marcada invierno), la CORTA de todo el año (50/mes), el DENIM de invierno. */
  function conMarcas() {
    const e = entradaFJ();
    const res = calcularFlujo(e);
    const registros = e.cerrada.filas.map((r) => {
      let temporada: string | null = null;
      if (r.gml_id === NODO_M8.camisa && r.equivalencia_id === EQ.larga) temporada = r.tienda_id === T1 ? "invierno" : "verano";
      else if (r.gml_id === NODO_M8.camisa && r.equivalencia_id === EQ.corta) temporada = "todo_el_ano";
      else if (r.gml_id === NODO_M8.urbano) temporada = "invierno";
      else if (r.gml_id === NODO_M8.polo) temporada = "verano";
      return { ...r, temporada };
    });
    return { res, registros };
  }

  it("el GMLE con equivalencias de distinta marca sale por mayoría con su mezcla; la fila de tienda no cambia la marca de su fila", () => {
    const { res, registros } = conMarcas();
    const t = temporadasPorGmlam(res.filas, registros);
    const camisa = t.get(GMLAM.camisa);
    expect(camisa?.temporada).toBe("verano");
    expect(camisa?.motivo).toBe("mayoria");
    expect(camisa?.mezcla?.invierno).toBe(0);
    expect((camisa?.mezcla?.verano ?? 0) + (camisa?.mezcla?.todo ?? 0)).toBe(100);
    expect(camisa?.mezcla?.verano).toBeGreaterThan(50);
    expect(t.get(GMLAM.denim)).toEqual({ temporada: "invierno", motivo: "marca", mezcla: null });
  });

  it("una GMLam sin proyección (peso 0) toma la marca de sus filas; la que no tiene registros, todo el año", () => {
    const { res, registros } = conMarcas();
    const t = temporadasPorGmlam(res.filas, registros);
    expect(t.get(GMLAM.polo)).toEqual({ temporada: "verano", motivo: "marca", mezcla: null });
    expect(t.get(GMLAM.sandalia)?.temporada).toBe("todo");
    const sinRegistros = temporadasPorGmlam(res.filas, []);
    expect([...sinRegistros.values()].every((x) => x.temporada === "todo")).toBe(true);
  });

  it("no depende de la base: usa la demanda por defecto del Flujo (la misma con «Solo decididas»)", () => {
    const { res, registros } = conMarcas();
    const a = temporadasPorGmlam(res.filas, registros);
    const b = temporadasPorGmlam(res.filas, registros.map((r) => ({ ...r, sin_decidir: true })));
    expect([...b.entries()]).toEqual([...a.entries()]);
  });
});

describe("R32 · el rango de Necesidades de una temporada", () => {
  it("inicio global (Parámetros del Flujo) y fin propio; verano de oct a abr e invierno de abr a sep por defecto", () => {
    const fines = { fin_verano: 4, fin_invierno: 9 };
    const verano = rangoNecesidades("verano", TEMPORADAS_DEFECTO, fines);
    const invierno = rangoNecesidades("invierno", TEMPORADAS_DEFECTO, fines);
    expect(verano).toEqual({ inicio: 10, fin: 4 });
    expect(invierno).toEqual({ inicio: 4, fin: 9 });
    expect([1, 2, 3, 4, 10, 11, 12].every((m) => enRango(m, verano))).toBe(true);
    expect([5, 6, 7, 8, 9].some((m) => enRango(m, verano))).toBe(false);
    expect(mesesFuera(verano)).toEqual([5, 6, 7, 8, 9]);
    expect(mesesFuera(invierno)).toEqual([10, 11, 12, 1, 2, 3]);
  });

  it("fin = inicio − 1: todo el año en temporada, sin meses fuera", () => {
    const r = rangoNecesidades("verano", TEMPORADAS_DEFECTO, { fin_verano: 9, fin_invierno: 9 });
    expect(mesesFuera(r)).toEqual([]);
    expect(Array.from({ length: 12 }, (_, i) => enRango(i + 1, r)).every(Boolean)).toBe(true);
  });

  it("mod12 con el signo de Excel y el mes calendario de cada columna (también más allá de H)", () => {
    expect(mod12(-3)).toBe(9);
    expect(mod12(12)).toBe(0);
    expect(mod12(25)).toBe(1);
    expect(mesDeColumna(12, 0)).toBe(12);
    expect(mesDeColumna(12, 1)).toBe(1);
    expect(mesDeColumna(3, 22)).toBe(1);
  });
});
