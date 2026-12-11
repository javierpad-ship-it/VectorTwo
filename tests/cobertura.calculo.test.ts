import { describe, expect, it } from "vitest";
import { agregar, bandaDe, calcularLinea, claseSemaforo, etiquetaImi, imiDeLinea, indicador, redondearImi, sumarLlegadas, type LineaCalculada } from "@/lib/cobertura/calculo";
import { armarCobertura } from "@/lib/cobertura/insumos";
import { COBERTURA_POR_DEFECTO } from "@/lib/cobertura/parametros";
import type { LineaCoberturaApi } from "@/lib/cobertura/tipos-api";
import { entrada, MESES, Y } from "./cobertura.fixture";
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
    expect(c.imi.map((x) => claseSemaforo(x, P))).toEqual(["i1", "i0", "i0", "i1", "i1", "i1", "i0", "i0", "i0", "i0", "i0", "i0", "i0"]);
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
    expect([0, 1, 2, 3, 10, 11, 12].map((i) => claseSemaforo(c.imi[i], P))).toEqual(["i2", "i2", "i3", "i3", "i0", "i0", "i0"]);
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
  it("B: «sin venta», azul (i3) y en > 8; C: «—», sin color y fuera de «Líneas»", () => {
    const b = calc("b");
    expect(linea("b").avisos).toContain("cierre_menor_que_vendido");
    expect(b.end.every((x) => x === 3000)).toBe(true);
    expect(b.imi.every((x) => x === "inf")).toBe(true);
    expect(etiquetaImi(b.imi[0])).toBe("sin venta");
    expect(claseSemaforo(b.imi[0], P)).toBe("i3");
    expect(bandaDe(b.imi[0], P)).toBe("sobrestock");
    const c = calc("c");
    expect(c.imi.every((x) => x === null)).toBe(true);
    expect(etiquetaImi(c.imi[0])).toBe("—");
    expect(claseSemaforo(c.imi[0], P)).toBeNull();
    expect(bandaDe(null, P)).toBeNull();
  });

  it("stock 0 con venta futura: IMI 0,0 en i0; sin stock el mes siguiente parte de 0", () => {
    const r = imiDeLinea({ stock_ini: 100, llegadas: [0, 0, 500], venta: [300, 100, 100], venta_extra: [100, 100, 100] }, 3);
    expect(r.end).toEqual([0, 0, 400]);
    expect(r.imi[0]).toBe(0);
    expect(claseSemaforo(r.imi[0], P)).toBe("i0");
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
  it("Líneas 4; < 4 25,0, sano 25,0, > 8 50,0; ponderado (8 400) 71,4 · 14,3 · 14,3; cobertura completa 33,3 % y 14,3 %", () => {
    const lineas = ["a", "b", "c", "d", "e"].map(calc);
    const t = indicador(lineas, 0, P).total;
    expect(t.lineas).toBe(4);
    expect(t.pct.corto).toBeCloseTo(25);
    expect(t.pct.sano).toBeCloseTo(25);
    expect(t.pct.sobrestock).toBeCloseTo(50);
    expect(t.sumas.venta).toBeCloseTo(8400);
    expect(t.pct_venta.corto).toBeCloseTo(71.43, 1);
    expect(t.pct_venta.sano).toBeCloseTo(14.29, 1);
    expect(t.pct_venta.sobrestock).toBeCloseTo(14.29, 1);
    expect(t.completa.pct_lineas).toBeCloseTo(33.33, 1);
    expect(t.completa.pct_venta).toBeCloseTo(14.29, 1);
  });

  it("Total = Hombre + Mujer + Infantil en líneas; un grupo sin líneas da «—» (null)", () => {
    const ind = indicador(["a", "b", "c", "d", "e"].map(calc), 0, P);
    expect(ind.hombre.lineas + ind.mujer.lineas + ind.infantil.lineas).toBe(ind.total.lineas);
    expect(ind.hombre.lineas).toBe(3);
    expect(ind.mujer.lineas).toBe(1);
    expect(ind.infantil.lineas).toBe(0);
    expect(ind.infantil.pct.corto).toBeNull();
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

describe("C-5 · banda, semáforo y «99+» sobre el valor redondeado", () => {
  it("3,96 → 4,0 sano; 8,04 → 8,0 sano; 8,05 → 8,1 sobrestock; 0,95 → 1,0 i1; 98,96 → 99+", () => {
    expect([etiquetaImi(3.96), bandaDe(3.96, P), claseSemaforo(3.96, P)]).toEqual(["4,0", "sano", "i2"]);
    expect([etiquetaImi(8.04), bandaDe(8.04, P), claseSemaforo(8.04, P)]).toEqual(["8,0", "sano", "i2"]);
    expect([etiquetaImi(8.05), bandaDe(8.05, P), claseSemaforo(8.05, P)]).toEqual(["8,1", "sobrestock", "i3"]);
    expect([etiquetaImi(0.95), claseSemaforo(0.95, P)]).toEqual(["1,0", "i1"]);
    expect(etiquetaImi(98.96)).toBe("99+");
    expect(etiquetaImi(98.94)).toBe("98,9");
  });
});
