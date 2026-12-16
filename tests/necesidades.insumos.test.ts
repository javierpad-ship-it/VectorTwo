import { describe, expect, it } from "vitest";
import { calcularFlujo } from "@/lib/flujo/modelo";
import {
  armarInsumos,
  cuadreConFlujo,
  decisionesPorGmlam,
  origenesPorGmlam,
  registrosDecididos,
  type EntradaInsumos,
  type GmlamEntradas,
} from "@/lib/necesidades/insumos";
import { AGR_M8, EQ, NODO_M8 } from "./flujo.soporte";
import { GMLAM, N_HORIZONTE, T1, comprasFJ, constante, entradaFJ, registrosFJ } from "./fixtures/necesidades";

/**
 * Ficha 08l, R14 a R19 sobre `armarInsumos` (`src/lib/necesidades/insumos.ts`) con F-J (un `FlujoCalculado` real de `calcularFlujo`: un GMLE con
 * dos equivalencias, una fila de tienda, una entrega vencida, un borrador, una fila sin curva y una GMLam vacía) y F-M (dos años con el
 * segundo pendiente). Cifras inventadas.
 */

function insumosFJ(op: { pendiente2027?: boolean; base?: EntradaInsumos["base"]; incluye_sin_oc?: boolean; con_sellos?: boolean } = {}) {
  const e = entradaFJ(op);
  const res = calcularFlujo(e);
  const r = armarInsumos({
    periodos: res.periodos.slice(1),
    filas: res.filas,
    registros: e.cerrada.filas,
    con_sellos: op.con_sellos ?? true,
    base: op.base ?? "decidido_o_propuesto",
    grupo_de: (gml) => (gml === NODO_M8.sandalia ? "mujer" : "hombre"),
    sin_fila: res.sin_fila,
    fuera_de_horizonte: res.fuera_de_horizonte,
    es_viva: true,
  });
  const por = (clave: string) => r.todas.find((g) => g.clave === clave) as GmlamEntradas;
  return { e, res, r, por };
}

describe("N-1 · R14: una GMLam suma las filas del Flujo de su GML y agrupación", () => {
  it("el GMLE suma sus dos equivalencias y la fila de tienda; el stock es CD + tiendas", () => {
    const { r, por, res } = insumosFJ();
    const camisa = por(GMLAM.camisa);
    expect(res.filas.filter((f) => f.gml_id === NODO_M8.camisa).length).toBe(2);
    expect(camisa.equivalencias.sort()).toEqual([EQ.larga, EQ.corta].sort());
    expect(camisa.con_fila_gml).toBe(false);
    expect(camisa.stock_ini).toBe(300 + 100 + 150);
    expect(camisa.venta).toEqual(constante(N_HORIZONTE, 100 + 10 + 50));
    expect(camisa.grupo).toBe("hombre");
    expect(r.filas.map((g) => g.clave)).toContain(GMLAM.camisa);
  });
  it("una fila sin curva aporta su stock y su venta 0, con el aviso sin_curva", () => {
    const { r, por } = insumosFJ();
    const polo = por(GMLAM.polo);
    expect(polo.sin_curva).toBe(true);
    expect(polo.stock_ini).toBe(80);
    expect(polo.venta.every((x) => x === 0)).toBe(true);
    expect(r.avisos).toContainEqual({ codigo: "sin_curva", n: 1 });
  });
  it("la venta extra sale de extenderDemanda (15 meses: repite el mismo mes calendario)", () => {
    const { por } = insumosFJ();
    expect(por(GMLAM.denim).venta_extra).toEqual([200, 200, 200]);
  });
});

describe("N-2 · R15: llegadas con OC y sin OC", () => {
  it("la entrega vencida cae en j0; el borrador va solo a posibles; la de feb-2027 en su mes", () => {
    const { por } = insumosFJ();
    const denim = por(GMLAM.denim);
    expect(denim.con_oc[0]).toBe(120);
    expect(denim.con_oc.slice(1).every((x) => x === 0)).toBe(true);
    const camisa = por(GMLAM.camisa);
    // dic-2026 = j2; feb-2027 = j4
    expect(camisa.posibles[2]).toBe(60);
    expect(camisa.con_oc[2]).toBe(0);
    expect(camisa.con_oc[4]).toBe(90);
    expect(camisa.posibles.reduce((a, x) => a + x, 0)).toBe(60);
  });
  it("las dos series vienen igual con el Flujo en cualquier modo: el interruptor lo resuelve el navegador", () => {
    const con = insumosFJ({ incluye_sin_oc: true }).r.todas;
    const sin = insumosFJ({ incluye_sin_oc: false }).r.todas;
    expect(sin).toEqual(con);
  });
});

describe("N-3 · R16: estado de decisión por año", () => {
  it("F-M: el primer año decidido y el segundo pendiente; la venta del año suma base y tiendas", () => {
    const { por } = insumosFJ({ pendiente2027: true });
    const camisa = por(GMLAM.camisa);
    expect(camisa.decision.get(2026)?.estado).toBe("decidida");
    expect(camisa.decision.get(2027)?.estado).toBe("pendiente");
    // 2027: 12 meses × (100 + 10 + 50)
    expect(camisa.decision.get(2027)?.venta_anio).toBe(12 * 160);
    expect(camisa.decision.get(2026)?.venta_anio).toBe(3 * 160);
  });
  it("sin registros de cadena del año: Sin proyección; sin sellos (la cerrada antes del paso), todo resuelto", () => {
    const anios = [2026, 2027];
    const soloTienda = registrosFJ().filter((r) => r.tienda_id !== null);
    const m = decisionesPorGmlam(soloTienda, anios, true).get(GMLAM.camisa);
    expect(m?.get(2026)?.estado).toBe("sin_proyeccion");
    const sinSellos = decisionesPorGmlam(registrosFJ({ pendiente2027: true }), anios, false).get(GMLAM.camisa);
    expect(sinSellos?.get(2027)?.estado).toBe("decidida");
  });
  it("origen común o mixto; autor y fecha del decidido más reciente", () => {
    const base = { gml_id: NODO_M8.camisa, agrupacion_marca_id: AGR_M8.reconocido, anio: 2026 };
    const o = origenesPorGmlam([
      { ...base, equivalencia_id: EQ.larga, origen: "manual", decidido_at: "2026-10-02T10:00:00Z", decidido_por_nombre: "Planner Uno" },
      { ...base, equivalencia_id: EQ.corta, origen: "propuesta", decidido_at: "2026-10-05T10:00:00Z", decidido_por_nombre: "Planner Dos" },
      { ...base, anio: 2027, equivalencia_id: EQ.larga, origen: "manual", decidido_at: "2026-11-01T10:00:00Z", decidido_por_nombre: "Planner Uno" },
      { ...base, anio: 2027, equivalencia_id: EQ.corta, origen: null, decidido_at: null, decidido_por_nombre: null },
    ]).get(GMLAM.camisa);
    expect(o?.get(2026)).toEqual({ origen: "mixto", por: "Planner Dos", fecha: "2026-10-05T10:00:00Z" });
    expect(o?.get(2027)).toEqual({ origen: "manual", por: "Planner Uno", fecha: "2026-11-01T10:00:00Z" });
  });
});

describe("N-4 · R17: «Solo decididas», por registro y por año", () => {
  it("F-M: los meses de 2027 pierden la venta de la cadena pendiente y de su tienda; 2026 no cambia; stock y llegadas tampoco", () => {
    const todo = insumosFJ({ pendiente2027: true });
    const solo = insumosFJ({ pendiente2027: true, base: "solo_decididas" });
    const a = todo.por(GMLAM.camisa);
    const b = solo.por(GMLAM.camisa);
    // oct a dic 2026 (j0..j2): 160; 2027 (j3..j14): solo MANGA CORTA (50)
    expect(b.venta.slice(0, 3)).toEqual([160, 160, 160]);
    expect(b.venta.slice(3)).toEqual(constante(12, 50));
    expect(b.venta_extra).toEqual([50, 50, 50]);
    expect(b.sin_decidir).toEqual([...Array.from({ length: 12 }, (_, i) => i + 3), 15, 16, 17]);
    expect(b.stock_ini).toBe(a.stock_ini);
    expect(b.con_oc).toEqual(a.con_oc);
    expect(b.posibles).toEqual(a.posibles);
    expect(a.sin_decidir).toEqual([]);
    // las demás GMLam no cambian
    expect(solo.por(GMLAM.denim).venta).toEqual(todo.por(GMLAM.denim).venta);
    expect(solo.por(GMLAM.denim).sin_decidir).toEqual([]);
    // con «Solo decididas» la venta no entra al cuadre (no aplica) y lo demás cuadra
    expect(solo.r.cuadre.venta).toBeNull();
    expect(solo.r.cuadre.cuadra).toBe(true);
  });
  it("las filas de tienda siguen a su cadena", () => {
    const decididos = registrosDecididos(registrosFJ({ pendiente2027: true }), true);
    expect(decididos.some((r) => r.tienda_id === T1 && r.anio === 2027)).toBe(false);
    expect(decididos.some((r) => r.tienda_id === T1 && r.anio === 2026)).toBe(true);
    // sin sellos, nada se excluye
    expect(registrosDecididos(registrosFJ({ pendiente2027: true }), false).length).toBe(registrosFJ().length);
  });
});

describe("N-5 · R18: cuadre con el Flujo (regla de oro)", () => {
  it("F-J: cada renglón da 0 y no hay aviso descuadre_flujo", () => {
    const { r } = insumosFJ();
    expect(r.cuadre).toEqual({ cuadra: true, stock: 0, con_oc: 0, posibles: 0, venta: 0, reposicion_ic: 0 });
    expect(r.avisos.map((a) => a.codigo)).not.toContain("descuadre_flujo");
  });
  it("si una GMLam se perdiera, el cuadre lo detecta", () => {
    const { r, res } = insumosFJ();
    const sinDenim = r.todas.filter((g) => g.clave !== GMLAM.denim);
    const c = cuadreConFlujo(res.filas, sinDenim, N_HORIZONTE, "decidido_o_propuesto");
    expect(c.cuadra).toBe(false);
    expect(c.stock).toBe(500);
    expect(c.venta).toBe(200);
  });
});

describe("N-6 · R19: GMLam vacía", () => {
  it("sin stock, llegadas ni venta se omite y se cuenta en gmlam_vacias (y sigue en el cuadre)", () => {
    const { r, por } = insumosFJ();
    expect(por(GMLAM.sandalia)).toBeDefined();
    expect(r.filas.map((g) => g.clave)).not.toContain(GMLAM.sandalia);
    expect(r.avisos).toContainEqual({ codigo: "gmlam_vacias", n: 1 });
    expect(r.filas.length).toBe(r.todas.length - 1);
  });
  it("una GMLam sin proyección con llegadas pero sin stock ni venta NO es vacía: sale «Sin proyección», sin venta", () => {
    const base = comprasFJ();
    const compras = {
      ...base,
      compras: [...base.compras, { ...base.compras[2], id: "00000000-0000-4000-8000-00000000e404", numero: "C-900004" }],
      lineas: [...base.lineas, { ...base.lineas[2], id: "00000000-0000-4000-8000-00000000e504", compra_id: "00000000-0000-4000-8000-00000000e404", genero_mundo_linea_id: NODO_M8.polo, equivalencia_id: null, agrupacion_marca_id: AGR_M8.reconocido, unidades: 70 }],
      entregas: [...base.entregas, { id: "00000000-0000-4000-8000-00000000e604", linea_id: "00000000-0000-4000-8000-00000000e504", periodo: "2027-01", unidades: 70, origen: "manual" as const }],
    };
    const e = entradaFJ({ extra: { compras } });
    const res = calcularFlujo(e);
    const r = armarInsumos({ periodos: res.periodos.slice(1), filas: res.filas, registros: e.cerrada.filas, con_sellos: true, base: "decidido_o_propuesto", grupo_de: () => "hombre", sin_fila: res.sin_fila, fuera_de_horizonte: res.fuera_de_horizonte, es_viva: true });
    const nueva = r.filas.find((g) => g.clave === `${NODO_M8.polo}|${AGR_M8.reconocido}`);
    expect(nueva).toBeDefined();
    expect(nueva?.con_oc[3]).toBe(70);
    expect(nueva?.venta.every((x) => x === 0)).toBe(true);
    expect([...(nueva?.decision.values() ?? [])].map((d) => d.estado)).toEqual(["sin_proyeccion", "sin_proyeccion"]);
    expect(r.cuadre.cuadra).toBe(true);
  });
  it("los avisos de partes sin fila, fuera del horizonte y proyección no viva llevan su cantidad", () => {
    const otra = armarInsumos({ periodos: ["2026-10"], filas: [], registros: [], con_sellos: true, base: "decidido_o_propuesto", grupo_de: () => "otros", sin_fila: [{ unidades: 30 }, { unidades: 12.4 }], fuera_de_horizonte: 12, es_viva: false });
    expect(otra.avisos).toEqual([{ codigo: "proyeccion_no_viva" }, { codigo: "horizonte_corto" }, { codigo: "sin_fila", n: 42 }, { codigo: "fuera_de_horizonte", n: 12 }]);
  });
});
