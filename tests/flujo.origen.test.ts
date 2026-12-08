import { describe, expect, it } from "vitest";
import type { Mes } from "@/lib/compras/tipos";
import { cambiosVsFotoPorClave, cambioVsFotoPorAnio, clavesSinDecidir, demandaDelHorizontePorClave, saludBarata, type FilaParaSellos } from "@/lib/flujo/origen";

/** 07k §3.3 y §4.4: los sellos del Flujo sobre la viva (Δ frente a la foto, sin decidir y la salud barata), con lo ya leído. */

const doce = (v: number) => Array.from({ length: 12 }, () => v);
const fila = (o: Partial<FilaParaSellos> = {}): FilaParaSellos => ({
  gml_id: "g1",
  equivalencia_id: null,
  agrupacion_marca_id: "a1",
  tienda_id: null,
  anio: 2026,
  total: 120,
  meses: doce(10),
  ...o,
});
const HORIZONTE: Mes[] = ["2026-11", "2026-12", "2027-01"];

describe("demandaDelHorizontePorClave", () => {
  it("suma los meses del horizonte por clave (base y tiendas de la misma clave juntas); sin curva, 0", () => {
    const m = demandaDelHorizontePorClave(
      [fila(), fila({ tienda_id: "t1", meses: doce(1) }), fila({ anio: 2027, meses: doce(5) }), fila({ gml_id: "g2", meses: null })],
      new Set(HORIZONTE)
    );
    expect(m.get("g1||a1")).toBe(10 * 2 + 1 * 2 + 5);
    expect(m.get("g2||a1")).toBe(0);
  });
});

describe("cambiosVsFotoPorClave", () => {
  it("solo las claves con diferencia, redondeado; sin foto, vacío (R6)", () => {
    const vivaF = [fila({ meses: doce(12.4) }), fila({ gml_id: "g2" }), fila({ gml_id: "g3" })];
    const fotoF = [fila(), fila({ gml_id: "g2" }), fila({ gml_id: "g4" })];
    const d = cambiosVsFotoPorClave(vivaF, fotoF, HORIZONTE);
    expect(Object.fromEntries(d)).toEqual({ "g1||a1": 5, "g3||a1": 20, "g4||a1": -20 });
    expect(cambiosVsFotoPorClave(vivaF, null, HORIZONTE).size).toBe(0);
  });
});

describe("cambioVsFotoPorAnio", () => {
  it("Δ de Σ total por año, en orden; sin foto, vacío", () => {
    expect(cambioVsFotoPorAnio([fila({ total: 150 }), fila({ anio: 2027, total: 90 })], [fila({ total: 100 }), fila({ anio: 2027, total: 100.4 })])).toEqual([
      { anio: 2026, delta_u: 50 },
      { anio: 2027, delta_u: -10 },
    ]);
    expect(cambioVsFotoPorAnio([fila()], null)).toEqual([]);
  });
});

describe("clavesSinDecidir y saludBarata", () => {
  const filas = [fila({ sin_decidir: true }), fila({ gml_id: "g2", tienda_id: "t1", sin_decidir: true }), fila({ gml_id: "g3", descuadrada: true }), fila({ gml_id: "g4" })];

  it("solo las filas base sin decidir marcan su clave", () => {
    expect([...clavesSinDecidir(filas, "viva")]).toEqual(["g1||a1"]);
    expect([...clavesSinDecidir(filas, "foto_referencia")]).toEqual(["g1||a1"]);
  });

  it("antes del paso (cerrada_transicion) no hay sellos ni salud barata: el Flujo se ve como siempre", () => {
    expect([...clavesSinDecidir(filas, "cerrada_transicion")]).toEqual([]);
    expect(saludBarata(filas, "2026-09", "2026-11", "cerrada_transicion")).toEqual({ meses_descuadrados: 0, sin_decidir: 0, corte_atrasado: false });
  });

  it("cuenta descuadradas y sin decidir (base) y dice si k' pasó el corte", () => {
    expect(saludBarata(filas, "2026-09", "2026-11", "viva")).toEqual({ meses_descuadrados: 1, sin_decidir: 1, corte_atrasado: true });
    expect(saludBarata(filas, "2026-11", "2026-11", "viva").corte_atrasado).toBe(false);
    expect(saludBarata([], "2026-11", null, "viva")).toEqual({ meses_descuadrados: 0, sin_decidir: 0, corte_atrasado: false });
  });
});
