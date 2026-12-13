import { describe, expect, it } from "vitest";
import {
  agregar,
  BANDAS_IMI,
  bandaDe,
  calcularLinea,
  etiquetaImi,
  imiDeLinea,
  indicador,
  indicadorPorAgrupacion,
  partesDeLinea,
  partesDeLineas,
  pctVentaAgrupacion,
  redondearImi,
  sumarLlegadas,
  type LineaCalculada,
} from "@/lib/cobertura/calculo";
import { armarCobertura } from "@/lib/cobertura/insumos";
import { COBERTURA_POR_DEFECTO } from "@/lib/cobertura/parametros";
import type { CoberturaApi, LineaCoberturaApi } from "@/lib/cobertura/tipos-api";
import { AG, BETO, conCompradores, entradaAg, GML, OPCIONES_GHJ, RESPONSABLES } from "./cobertura.agrupacion.fixture";
import { cand, entrada, MESES, Y } from "./cobertura.fixture";
import { notaSinImi, textoLineasIndicador } from "@/components/inicio/vista-cobertura";

/** M16 · ficha 16 §6.1, C-1 a C-5: el cálculo puro (`calculo.ts`) sobre los insumos que arma `insumos.ts` con las láminas A a E. */

const P = COBERTURA_POR_DEFECTO;
const api = armarCobertura(entrada()).api;
const linea = (id: string): LineaCoberturaApi => {
  const l = api.lineas.find((x) => x.lamina_id === id);
  if (!l) throw new Error(`falta la línea ${id}`);
  return l;
};
const calc = (id: string): LineaCalculada => calcularLinea(linea(id), api.meses, api.anio, P, true);
const r1 = (xs: readonly (number | "inf" | null)[]) => xs.map((x) => (typeof x === "number" ? redondearImi(x) : x));

describe("C-1 · cálculo de las láminas A a E", () => {
  it("la grilla es dic-26 … dic-27 (13 meses) y el año de la mesa 2026", () => {
    expect(api.meses).toEqual(MESES);
    expect(api.anio).toBe(Y);
    expect(api.cobertura_hasta).toBe("2027-12");
  });

  it("A: stock 1 000, llega 2 300 (100 vencidas), venta 6 400; el 0 de feb-27 y el 1 500 de mar-27", () => {
    const a = linea("a");
    expect(a.stock_ini).toBe(1000);
    expect(a.llegadas.firmes.reduce((s, x) => s + x, 0)).toBe(2300);
    expect(a.llegadas.firmes[0]).toBe(300);
    expect(a.llegadas.firmes[3]).toBe(2000);
    expect(a.llegadas_vencidas).toEqual({ firmes: 100, posibles: 0 });
    expect(a.venta[0]).toBeCloseTo(400);
    expect(a.venta.reduce((s, x) => s + x, 0)).toBeCloseTo(6400);
    const c = calc("a");
    expect(c.end.map((x) => Math.round(x))).toEqual([900, 400, 0, 1500, 1000, 500, 0, 0, 0, 0, 0, 0, 0]);
    expect(c.avg.map((x) => Math.round(x))).toEqual(Array.from({ length: 13 }, () => 500));
    expect(r1(c.imi)).toEqual([1.8, 0.8, 0, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0]);
    const q = "quiebre";
    expect(c.imi.map((x) => bandaDe(x, P))).toEqual([q, q, q, "bajo", "bajo", q, q, q, q, q, q, q, q]);
    expect(c.venta_siguiente).toBeCloseTo(6000);
    expect(c.completa).toBe(false);
  });

  it("D: estacional 5,5 · 6,4 · 10,0 · 9,0 … 0,9 · 0,3 · 0,0", () => {
    const c = calc("d");
    expect(c.end.map((x) => Math.round(x))).toEqual([1200, 900, 600, 540, 480, 420, 360, 300, 240, 180, 120, 60, 0]);
    const avg = c.avg.map((x) => Math.round(x));
    expect([avg[0], avg[1], avg[2], avg[3], avg[10], avg[11], avg[12]]).toEqual([220, 140, 60, 60, 140, 220, 220]);
    const imi = r1(c.imi);
    expect([imi[0], imi[1], imi[2], imi[3], imi[10], imi[11], imi[12]]).toEqual([5.5, 6.4, 10, 9, 0.9, 0.3, 0]);
    expect([0, 1, 2, 3, 10, 11, 12].map((i) => bandaDe(c.imi[i], P))).toEqual(["sano", "sano", "exceso", "exceso", "quiebre", "quiebre", "quiebre"]);
  });

  it("E: «99+» en dic-26 y stock 8 700 en dic-27 (cobertura completa)", () => {
    const c = calc("e");
    expect(Math.round(c.end[0])).toBe(9900);
    expect(c.avg[0]).toBeCloseTo(100);
    expect(etiquetaImi(c.imi[0])).toBe("99+");
    expect(Math.round(c.end[12])).toBe(8700);
    expect(c.completa).toBe(true);
  });
});

describe("C-2 · ∞ y nulo", () => {
  it("B: «sin venta», en exceso (> 8); C: «—», sin banda ni color y fuera de «Líneas»", () => {
    const b = calc("b");
    expect(linea("b").avisos).toContain("cierre_menor_que_vendido");
    expect(b.end.every((x) => x === 3000)).toBe(true);
    expect(b.imi.every((x) => x === "inf")).toBe(true);
    expect(etiquetaImi(b.imi[0])).toBe("sin venta");
    expect(bandaDe(b.imi[0], P)).toBe("exceso");
    const c = calc("c");
    expect(c.imi.every((x) => x === null)).toBe(true);
    expect(etiquetaImi(c.imi[0])).toBe("—");
    expect(bandaDe(c.imi[0], P)).toBeNull();
    expect(bandaDe(null, P)).toBeNull();
  });

  it("stock 0 con venta futura: IMI 0,0 en quiebre; sin stock el mes siguiente parte de 0", () => {
    const r = imiDeLinea({ stock_ini: 100, llegadas: [0, 0, 500], venta: [300, 100, 100], venta_extra: [100, 100, 100] }, 3);
    expect(r.end).toEqual([0, 0, 400]);
    expect(r.imi[0]).toBe(0);
    expect(bandaDe(r.imi[0], P)).toBe("quiebre");
  });
});

describe("C-3 · agregado (Σ end ÷ Σ avg, nunca promedio de IMI)", () => {
  it("A y D en un mundo: dic-26 END 2 100, AVG 720, IMI 2,9 (no 3,6)", () => {
    const g = agregar([calc("a"), calc("d")], 13);
    expect(Math.round(g.end[0])).toBe(2100);
    expect(Math.round(g.avg[0])).toBe(720);
    expect(redondearImi(g.imi[0] as number)).toBe(2.9);
  });
});

describe("C-4 · indicador de dic-26 con A a E", () => {
  it("Líneas 4; quiebre 25,0, bajo 0,0, sano 25,0, exceso 50,0; ponderado (8 400) 71,4 · 0 · 14,3 · 14,3; cobertura completa 33,3 % y 14,3 %", () => {
    const lineas = ["a", "b", "c", "d", "e"].map(calc);
    const t = indicador(lineas, 0, P).total;
    expect(t.lineas).toBe(4);
    expect(t.conteo).toEqual({ quiebre: 1, bajo: 0, sano: 1, exceso: 2 });
    expect(t.pct.quiebre).toBeCloseTo(25);
    expect(t.pct.bajo).toBe(0);
    expect(t.pct.sano).toBeCloseTo(25);
    expect(t.pct.exceso).toBeCloseTo(50);
    expect(t.sumas.venta).toBeCloseTo(8400);
    expect(t.pct_venta.quiebre).toBeCloseTo(71.43, 1);
    expect(t.pct_venta.bajo).toBe(0);
    expect(t.pct_venta.sano).toBeCloseTo(14.29, 1);
    expect(t.pct_venta.exceso).toBeCloseTo(14.29, 1);
    expect(t.completa.pct_lineas).toBeCloseTo(33.33, 1);
    expect(t.completa.pct_venta).toBeCloseTo(14.29, 1);
  });

  it("Total = Hombre + Mujer + Infantil en líneas; un grupo sin líneas da «—» (null)", () => {
    const ind = indicador(["a", "b", "c", "d", "e"].map(calc), 0, P);
    expect(ind.hombre.lineas + ind.mujer.lineas + ind.infantil.lineas).toBe(ind.total.lineas);
    expect(ind.hombre.lineas).toBe(3);
    expect(ind.mujer.lineas).toBe(1);
    expect(ind.infantil.lineas).toBe(0);
    expect(ind.infantil.pct.quiebre).toBeNull();
    expect(ind.infantil.pct_venta.sano).toBeNull();
  });

  it("Cowork (Inicio): las líneas sin IMI en el mes se cuentan aparte; con ellas, el indicador cuadra con «Total (N)» de la grilla", () => {
    const ind = indicador(["a", "b", "c", "d", "e"].map(calc), 0, P);
    // 5 líneas en la grilla; 4 con IMI en el indicador y 1 sin stock ni venta.
    expect(ind.total.lineas).toBe(4);
    expect(ind.total.sin_imi).toBe(1);
    expect(ind.total.lineas + ind.total.sin_imi).toBe(5);
    expect(ind.hombre.sin_imi + ind.mujer.sin_imi + ind.infantil.sin_imi).toBe(ind.total.sin_imi);
    expect(textoLineasIndicador(ind.total)).toBe("4 líneas con IMI · 1 sin stock ni venta");
    expect(notaSinImi(ind.total)).toBe("+1 sin stock ni venta");
    // Sin ninguna sin IMI, el texto de siempre.
    expect(textoLineasIndicador({ lineas: 210, sin_imi: 0 })).toBe("210 líneas");
    expect(textoLineasIndicador({ lineas: 1, sin_imi: 0 })).toBe("1 línea");
    expect(textoLineasIndicador({ lineas: 210, sin_imi: 2 })).toBe("210 líneas con IMI · 2 sin stock ni venta");
    expect(notaSinImi({ sin_imi: 0 })).toBeNull();
  });

  it("el interruptor «Incluir compras sin OC» apagado deja solo las firmes", () => {
    expect(sumarLlegadas({ firmes: [10, 0], posibles: [5, 7] }, true)).toEqual([15, 7]);
    expect(sumarLlegadas({ firmes: [10, 0], posibles: [5, 7] }, false)).toEqual([10, 0]);
  });
});

describe("C-5 · «99+» sobre el valor redondeado; la banda, sobre el real (decisión 480)", () => {
  it("3,96 se ve 4.0 y es bajo; 8,04 se ve 8.0 y es exceso; 8,05 → 8.1 exceso; 0,95 → 1.0 quiebre; 98,96 → 99+ (punto decimal en pantalla)", () => {
    expect([etiquetaImi(3.96), bandaDe(3.96, P)]).toEqual(["4.0", "bajo"]);
    expect([etiquetaImi(8.04), bandaDe(8.04, P)]).toEqual(["8.0", "exceso"]);
    expect([etiquetaImi(8.05), bandaDe(8.05, P)]).toEqual(["8.1", "exceso"]);
    expect([etiquetaImi(0.95), bandaDe(0.95, P)]).toEqual(["1.0", "quiebre"]);
    expect(etiquetaImi(98.96)).toBe("99+");
    expect(etiquetaImi(98.94)).toBe("98.9");
    expect([0, 0.3, 12].map(etiquetaImi)).toEqual(["0.0", "0.3", "12.0"]);
    expect([1.99, 3.99, 8.01, 98.94].map(etiquetaImi).join(" ")).not.toMatch(/\d,\d/);
  });
});

describe("C-6 · cuatro bandas (ajuste de Javier, 2026-12-11): < 2 quiebre, 2–4 bajo, 4–8 sano, > 8 exceso", () => {
  it("los parámetros por defecto traen el umbral de quiebre 2 junto a la banda sana 4–8", () => {
    expect([P.banda_quiebre, P.banda_min, P.banda_max]).toEqual([2, 4, 8]);
  });

  it("bordes exactos: el límite inferior es de la banda de arriba (2,0 bajo; 4,0 sano) y 8,0 es sano", () => {
    expect([2, 4, 8].map((x) => bandaDe(x, P))).toEqual(["bajo", "sano", "sano"]);
    expect([1.9, 3.9, 8.1].map((x) => bandaDe(x, P))).toEqual(["quiebre", "bajo", "exceso"]);
    expect([0, 1.94, 2.5, 3.94, 6, 8.04, 12].map((x) => bandaDe(x, P))).toEqual(["quiebre", "quiebre", "bajo", "bajo", "sano", "exceso", "exceso"]);
  });

  it("1,99 · 3,99 · 8,01 deciden con el valor real aunque se vean 2.0 · 4.0 · 8.0 (Javier, decisión 480): quiebre, bajo, exceso", () => {
    expect([1.99, 3.99, 8.01].map(etiquetaImi)).toEqual(["2.0", "4.0", "8.0"]);
    expect([1.99, 3.99, 8.01].map((x) => bandaDe(x, P))).toEqual(["quiebre", "bajo", "exceso"]);
    expect([1.999999, 3.999999, 8.000001].map((x) => bandaDe(x, P))).toEqual(["quiebre", "bajo", "exceso"]);
    // Solo se tolera el error de coma flotante: con venta 0,1 + 0,2 + 0,3 el promedio es 0,20000000000000004 y 0,4 ÷ promedio da
    // 1,9999999999999998, que es 2 y cae en Bajo; 0,8 y 1,6 ÷ promedio son 4 y 8 y caen en Sano.
    const prom = (0.1 + 0.2 + 0.3) / 3;
    expect(0.4 / prom).toBeLessThan(2);
    expect([0.4 / prom, 0.8 / prom, 1.6 / prom].map((x) => bandaDe(x, P))).toEqual(["bajo", "sano", "sano"]);
  });

  it("«sin venta» es exceso y sin dato no tiene banda", () => {
    expect(bandaDe("inf", P)).toBe("exceso");
    expect(bandaDe(null, P)).toBeNull();
  });

  it("los umbrales salen de los parámetros (no están fijos en 2, 4 y 8)", () => {
    const otro = { banda_quiebre: 1, banda_min: 3, banda_max: 6 };
    expect([0.9, 1, 2.9, 3, 6, 6.1].map((x) => bandaDe(x, otro))).toEqual(["quiebre", "bajo", "bajo", "sano", "sano", "exceso"]);
  });

  it("conteos y porcentajes de las cuatro bandas suman las líneas y 100 (en líneas y en venta), por grupo y en el Total", () => {
    // Una línea por banda en Hombre (1,0 · 3,0 · 6,0 · 12,0) y dos en Mujer (2,0 y «sin venta»), con ventas distintas.
    const l = (id: string, grupo: LineaCalculada["grupo"], imi: number | "inf", venta: number): LineaCalculada => ({
      lamina_id: id,
      grupo,
      end: [1],
      avg: [1],
      imi: [imi],
      venta_siguiente: venta,
      completa: true,
      llega: [0],
    });
    const lineas = [l("q", "hombre", 1, 100), l("b", "hombre", 3, 200), l("s", "hombre", 6, 300), l("e", "hombre", 12, 400), l("m1", "mujer", 2, 50), l("m2", "mujer", "inf", 150)];
    const ind = indicador(lineas, 0, P);
    expect(ind.hombre.conteo).toEqual({ quiebre: 1, bajo: 1, sano: 1, exceso: 1 });
    expect(ind.mujer.conteo).toEqual({ quiebre: 0, bajo: 1, sano: 0, exceso: 1 });
    expect(ind.total.conteo).toEqual({ quiebre: 1, bajo: 2, sano: 1, exceso: 2 });
    expect(ind.hombre.pct).toEqual({ quiebre: 25, bajo: 25, sano: 25, exceso: 25 });
    expect(ind.hombre.pct_venta).toEqual({ quiebre: 10, bajo: 20, sano: 30, exceso: 40 });
    expect(ind.total.pct_venta.bajo).toBeCloseTo((100 * 250) / 1200);
    for (const f of [ind.total, ind.hombre, ind.mujer]) {
      expect(BANDAS_IMI.reduce((t, b) => t + f.conteo[b], 0)).toBe(f.lineas);
      expect(BANDAS_IMI.reduce((t, b) => t + (f.pct[b] ?? 0), 0)).toBeCloseTo(100, 9);
      expect(BANDAS_IMI.reduce((t, b) => t + (f.pct_venta[b] ?? 0), 0)).toBeCloseTo(100, 9);
    }
    expect(ind.infantil.pct).toEqual({ quiebre: null, bajo: null, sano: null, exceso: null });
  });
});

// ─── Ficha 16c: A-7 (R-A8) y A-16 (R-A15) ───

describe("A-7 · R-A8: indicadorPorAgrupacion respeta «Mis GM», el interruptor y el mes", () => {
  const ag = [
    { id: "ag-1", nombre: "AG-1", orden: 10, activa: true },
    { id: "ag-2", nombre: "AG-2", orden: 20, activa: true },
  ];
  const meses = MESES;
  const cien = Array.from({ length: meses.length }, () => 100);
  /** Una línea a mano con partes: venta 100 por mes en cada parte (avg 100) y el stock que da el IMI de dic-26 pedido. */
  const conPartes = (id: string, mia: boolean, partes: [number, number, [number, number][] | null][]): LineaCoberturaApi =>
    ({
      ...linea("a"),
      lamina_id: id,
      grupo: "hombre",
      mia,
      por_agrupacion: partes.map(([i, stock, posibles]) => [i, stock, null, posibles, cien, [100, 100, 100]]),
    }) as LineaCoberturaApi;
  // dic-26: end = stock − 100, avg = 100 ⇒ 1,99 (quiebre), 3,99 (bajo), 8,01 (exceso); «x» con 400 posibles en dic-26.
  const lineas = [conPartes("x", true, [[0, 299, [[0, 400]]], [1, 499, null]]), conPartes("y", false, [[1, 901, null]])];
  const calc = (ls: LineaCoberturaApi[], posibles: boolean) => ls.flatMap((l) => partesDeLinea(l, meses, Y, P, posibles));

  it("bandas con el IMI real en una parte: 1,99 quiebre, 3,99 bajo, 8,01 exceso (aunque se vean 2,0 · 4,0 · 8,0)", () => {
    const t = indicadorPorAgrupacion(calc(lineas, false), ag, 0, P);
    expect(t.filas.map((f) => f.f.conteo)).toEqual([
      { quiebre: 1, bajo: 0, sano: 0, exceso: 0 },
      { quiebre: 0, bajo: 1, sano: 0, exceso: 1 },
    ]);
    expect(t.filas.map((f) => pctVentaAgrupacion(f.f, t.todas) ?? 0).reduce((s, x) => s + x, 0)).toBeCloseTo(100, 9);
  });

  it("el interruptor suma las posibles de cada parte: AG-1 pasa de quiebre (1,99) a sano (5,99)", () => {
    expect(indicadorPorAgrupacion(calc(lineas, true), ag, 0, P).filas[0].f.conteo.sano).toBe(1);
  });

  it("«Mis GM»: solo las partes de las líneas mías; una agrupación sin partes en el alcance no sale", () => {
    const solo = indicadorPorAgrupacion(calc([lineas[1]], false), ag, 0, P);
    expect(solo.filas.map((f) => f.id)).toEqual(["ag-2"]);
    const mias = indicadorPorAgrupacion(calc(lineas.filter((l) => l.mia), false), ag, 0, P);
    expect([mias.todas.lineas, mias.filas.length]).toEqual([2, 2]);
  });

  it("el mes: en feb-27 (sin llegadas) todas bajan; las filas siguen sumando «Todas»", () => {
    const t = indicadorPorAgrupacion(calc(lineas, true), ag, 2, P);
    expect(t.filas.reduce((s, f) => s + f.f.lineas, 0)).toBe(t.todas.lineas);
    expect(t.todas.conteo.exceso).toBe(0);
  });
});

describe("A-16 · R-A15: los cruces con «Mis GM» de Beto, el interruptor y el mes", () => {
  const de = (api: CoberturaApi) => {
    const m = new Map(api.lineas.map((l) => [l.lamina_id, l.responsables]));
    return (id: string) => m.get(id) ?? [];
  };
  const posibleG = { ...cand(GML.G, "2026-12", 1000, "borrador"), agrupacion_marca_id: AG.A2 };
  const api = conCompradores(armarCobertura(entradaAg({ ...OPCIONES_GHJ, candidatas: [posibleG] })).api);
  const cruce = { tipo: "comprador" as const, responsablesDe: de(api), responsables: RESPONSABLES };

  it("«Mis GM» de Beto (solo H): «Todas» 2 partes Sano 100 %; AG-1 › Ana 1 y AG-1 › Beto 1, sin «Sin responsable»", () => {
    const deBeto = api.lineas.filter((l) => l.responsables.includes(BETO));
    const t = indicadorPorAgrupacion(partesDeLineas(deBeto, api.meses, api.anio, P, true), api.agrupaciones ?? [], 0, P, cruce);
    expect([t.todas.lineas, t.todas.pct.sano]).toEqual([2, 100]);
    expect(t.filas[0].sub.map((s) => [s.nombre, s.f.lineas])).toEqual([
      ["Ana", 1],
      ["Beto", 1],
    ]);
  });

  it("el interruptor y el mes cambian las subfilas igual que las filas", () => {
    const fila = (posibles: boolean, i: number, tipo: "genero" | "comprador") => {
      const t = indicadorPorAgrupacion(partesDeLineas(api.lineas, api.meses, api.anio, P, posibles), api.agrupaciones ?? [], i, P, tipo === "genero" ? { tipo } : cruce);
      return t.filas[1];
    };
    // AG-2 de G: sin las posibles, quiebre (0 / 250); con las 1 000 de dic-26, bajo (750 / 250 = 3).
    expect(fila(false, 0, "genero").sub[0].f.conteo.quiebre).toBe(1);
    expect(fila(true, 0, "genero").sub[0].f.conteo.bajo).toBe(1);
    expect(fila(true, 0, "genero").f.conteo.bajo).toBe(1);
    // Ana (G y H) en AG-2: la subfila sigue a su agrupación al cambiar el mes.
    for (const i of [0, 3, 8]) {
      const f = fila(true, i, "comprador");
      const ana = f.sub.find((s) => s.nombre === "Ana")!;
      expect(ana.f).toEqual(f.f); // en AG-2 las dos partes son de Ana
    }
  });
});
