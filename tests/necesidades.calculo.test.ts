import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { calcularFlujo } from "@/lib/flujo/modelo";
import { bajoReposicion, calcularNecesidad, EPS, imiDe, type EntradaNecesidad, type ParametrosNecesidad } from "@/lib/necesidades/calculo";
import { armarInsumos, ventaExtraDe } from "@/lib/necesidades/insumos";
import { AGR_M8, NODO_M8, cerradaDeFila, entrada, mapaDeStock, stockMes } from "./flujo.soporte";
import { F_7_VENTA, F_A, F_B, F_C, F_D, F_G, F_H, F_I, F_L, aleatorio, constante, entradaCalc, parametrosCalc } from "./fixtures/necesidades";
import { F_S, F_T1, F_T2, F_T3, F_T4, F_T5, F_T7, F_T9, INVIERNO, VERANO, entradaTemp, parametrosTemp } from "./fixtures/necesidades";
import { enRango, mesDeColumna } from "@/lib/necesidades/temporada";
import { extenderDemanda } from "@/lib/flujo/imi";

/**
 * Ficha 08l, R1 a R13 y R29 sobre `calcularNecesidad` (`src/lib/necesidades/calculo.ts`), con los fixtures sintéticos de §5.3 (C-1 a C-10) y
 * propiedades con semilla fija (I-1 a I-6). Cifras inventadas.
 */

const calc = (e: EntradaNecesidad, op: Partial<ParametrosNecesidad> = {}) => calcularNecesidad(e, parametrosCalc(e.venta.length, op));

describe("C-1 · R1: venta a 3 meses", () => {
  it("promedia los tres meses siguientes, con la venta extra al final, y siempre divide por 3", () => {
    const r = calc(entradaCalc({ stock: 0, venta: [10, 20, 30, 40], extra: [50, 60, 70] }));
    expect(r.venta3).toEqual([30, 40, 50, 60]);
    // con ceros en el medio no divide por los meses con venta
    const z = calc(entradaCalc({ stock: 0, venta: [0, 30, 0, 0], extra: [0, 0, 0] }));
    expect(z.venta3[0]).toBe(10);
  });
});

describe("C-2 · R2: venta después del horizonte", () => {
  it("F-7: con 13 meses de dic a dic, la venta extra es la de ene, feb y mar; no cicla", () => {
    const x = ventaExtraDe(F_7_VENTA);
    // índice 0 = diciembre (10), 1 = enero (20), 2 = febrero (30), 3 = marzo (40)
    expect(x.venta_extra).toEqual([20, 30, 40]);
    expect(x.cicla).toBe(false);
  });
  it("con un horizonte corto de 9 meses, cicla (y avisa horizonte_corto)", () => {
    const venta = F_7_VENTA.slice(0, 9);
    const x = ventaExtraDe(venta);
    expect(x.venta_extra).toEqual([venta[0], venta[1], venta[2]]);
    expect(x.cicla).toBe(true);
    const r = armarInsumos({
      periodos: ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"],
      filas: [],
      registros: [],
      con_sellos: true,
      base: "decidido_o_propuesto",
      grupo_de: () => "otros",
      sin_fila: [],
      fuera_de_horizonte: 0,
      es_viva: true,
    });
    expect(r.horizonte_corto).toBe(true);
    expect(r.avisos.map((a) => a.codigo)).toContain("horizonte_corto");
  });
});

describe("C-3 · R3: base", () => {
  it("F-B: la base puede ser negativa (lo que llega sirve para vender ese mes)", () => {
    const r = calc(F_B);
    expect(r.base[0]).toBe(-400);
    expect(r.sugerida[0]).toBe(1600);
    expect(r.stock_fin[0]).toBe(1200);
    expect(r.imi[0]).toBe(6);
    expect(r.sugerida[4]).toBe(800);
    expect(r.base[4]).toBe(400);
  });
  it("suma llegadas, reposición intercompany y ajuste, y el stock inicial del mes siguiente es el final del anterior", () => {
    const r = calc(entradaCalc({ stock: 100, venta: [50, 50, 50], extra: [50, 50, 50], llegadas: [10, 0, 5], reposicion_ic: [0, 2.5, 0], ajuste: [0, 0, -3] }), { iDesde: 3, iHasta: 2 });
    expect(r.base).toEqual([60, 12.5, -35.5]);
    expect(r.stock_ini).toEqual([100, 60, 12.5]);
    expect(r.stock_fin[2]).toBe(0);
  });
});

describe("C-4 · R4: disparo con «menor que», sin dividir", () => {
  it("F-A: el IMI base exacto en la reposición (3.0) no dispara; F-H: apenas debajo sí", () => {
    const a = calc(F_A);
    expect(a.base[3]).toBe(900);
    expect(a.imi_base[3]).toBe(3);
    expect(a.sugerida[3]).toBe(0);
    const h = calc(F_H);
    expect(h.base[0]).toBe(875);
    expect(h.sugerida[0]).toBe(925);
    expect(h.stock_fin[0]).toBe(1800);
  });
  it("F-A completo: 1,200 en j0, j4 y j8; IMI de cierre 6.0, 5.0 y 4.0; total 3,600 en 3 llegadas", () => {
    const r = calc(F_A);
    expect(r.sugerida).toEqual([1200, 0, 0, 0, 1200, 0, 0, 0, 1200]);
    expect(r.imi.slice(0, 4)).toEqual([6, 5, 4, 3]);
    expect(r.imi_base[0]).toBe(2);
    expect(r.total_sugerido).toBe(3600);
    expect(r.n_llegadas).toBe(3);
  });
  it("la condición no divide: con venta a 3 meses en 0 no hay NaN ni Infinity en ninguna serie", () => {
    const r = calc(F_L);
    for (const serie of [r.base, r.venta3, r.sugerida, r.stock_fin, r.stock_ini]) for (const x of serie) expect(Number.isFinite(x)).toBe(true);
    for (const x of [...r.imi, ...r.imi_base]) expect(x === null || x === "inf" || Number.isFinite(x)).toBe(true);
    expect(bajoReposicion(-1, 0, 3)).toBe(false);
  });
  it("ninguna condición del código divide: solo el IMI (protegido) y el ÷ 3 de la venta", () => {
    const fuente = readFileSync(path.join(process.cwd(), "src/lib/necesidades/calculo.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    const divisiones = fuente.split("\n").filter((l) => /[^/*]\/[^/*]/.test(l) && !/^\s*import/.test(l));
    expect(divisiones.map((l) => l.trim()).sort()).toEqual(["const venta3 = (v(j + 1) + v(j + 2) + v(j + 3)) / 3;", "if (venta3 > 0) return stock / venta3;"]);
    const condiciones = fuente.split("\n").filter((l) => /(<|>)/.test(l) && /reposicion/.test(l));
    for (const l of condiciones) expect(l).not.toMatch(/[^/*]\/[^/*]/);
  });
});

describe("C-5 · R5: cuánto", () => {
  it("F-G: con objetivo 6.5, el .5 exacto sube (7)", () => {
    const r = calc(F_G, { objetivo: 6.5 });
    expect(r.venta3[0]).toBe(1);
    expect(r.sugerida[0]).toBe(7);
  });
  it("la sugerida es objetivo × venta3 − base redondeado", () => {
    const r = calc(entradaCalc({ stock: 0, venta: [0, 10, 10, 11], extra: [10, 10, 10] }));
    // venta3 = 31/3; 6 × 31/3 = 62
    expect(r.sugerida[0]).toBe(62);
  });
});

describe("C-6 · R6: piso en 0", () => {
  it("el stock final nunca es negativo y no arrastra el negativo", () => {
    const r = calc(entradaCalc({ stock: 10, venta: [100, 0, 0, 0], extra: [0, 0, 0] }));
    expect(r.base[0]).toBe(-90);
    expect(r.stock_fin[0]).toBe(0);
    expect(r.stock_ini[1]).toBe(0);
    expect(r.base[1]).toBe(0);
  });
});

describe("C-7 · R7: IMI a 3 meses", () => {
  it("número con venta; «inf» sin venta y con stock; null sin venta ni stock; sin redondear", () => {
    expect(imiDe(1000, 300)).toBeCloseTo(3.3333333333, 9);
    expect(imiDe(50, 0)).toBe("inf");
    expect(imiDe(0, 0)).toBeNull();
    expect(imiDe(-20, 0)).toBeNull();
    const d = calc(F_D);
    expect(d.imi.every((x) => x === "inf")).toBe(true);
    expect(d.imi_base.every((x) => x === "inf")).toBe(true);
    const cero = calc(entradaCalc({ stock: 0, venta: constante(4, 0) }));
    expect(cero.imi.every((x) => x === null)).toBe(true);
  });
});

describe("C-8 · R11: sin venta y su punto ciego", () => {
  it("F-D: sin venta en toda la ventana: sin sugerida y sin_venta", () => {
    const r = calc(F_D);
    expect(r.total_sugerido).toBe(0);
    expect(r.sin_venta).toBe(true);
  });
  it("F-L: base negativa con venta a 3 meses en 0: no dispara, stock final 0 y «venta del mes sin cubrir»", () => {
    const r = calc(F_L);
    expect(r.base[0]).toBe(-200);
    expect(r.venta3[0]).toBe(0);
    expect(r.sugerida[0]).toBe(0);
    expect(r.stock_fin[0]).toBe(0);
    expect(r.imi[0]).toBeNull();
    expect(r.imi_base[0]).toBeNull();
    expect(r.sin_cubrir).toEqual([0]);
    expect(r.meses_quiebre).toBe(0);
  });
  it("con venta en algún mes de la ventana, sin_venta es false", () => {
    expect(calc(F_A).sin_venta).toBe(false);
  });
});

describe("C-9 · R12: quiebre sin solución, solo en [iDesde, iPrimerEf)", () => {
  it("F-C: j0 (2.0) y j1 (1.0) en quiebre, sin sugerida; j2 con base 0 sugiere 600", () => {
    const r = calc(F_C, { iPrimer: 2 });
    expect(r.imi_base.slice(0, 2)).toEqual([2, 1]);
    expect(r.quiebre).toEqual([0, 1]);
    expect(r.meses_quiebre).toBe(2);
    expect(r.sugerida.slice(0, 3)).toEqual([0, 0, 600]);
    expect(r.base[2]).toBe(0);
  });
  it("F-C′: con iDesde = 1 solo j1 cuenta; j0 sigue con su IMI (banda roja) pero no es quiebre", () => {
    const r = calc(F_C, { iPrimer: 2, iDesde: 1 });
    expect(r.quiebre).toEqual([1]);
    expect(r.meses_quiebre).toBe(1);
    expect(r.imi_base[0]).toBe(2);
    expect(r.sugerida[0]).toBe(0);
  });
  it("con el primer mes en o antes de «desde» no hay quiebre posible", () => {
    expect(calc(F_C, { iPrimer: 0, iDesde: 2 }).meses_quiebre).toBe(0);
    expect(calc(F_C, { iPrimer: 1, iDesde: 3 }).meses_quiebre).toBe(0);
  });
  it("un mes justo en la reposición no es quiebre", () => {
    const r = calc(entradaCalc({ stock: 400, venta: constante(6, 100) }), { iPrimer: 3 });
    // j0: base 300 = 3.0 exacto
    expect(r.imi_base[0]).toBe(3);
    expect(r.quiebre).not.toContain(0);
  });
});

describe("C-10 · R13: ajuste manual", () => {
  it("F-I: +600 en j0 deja la base en 1,200 (4.0) y corre la primera sugerida a j2", () => {
    const r = calc(F_I);
    expect(r.base[0]).toBe(1200);
    expect(r.imi_base[0]).toBe(4);
    expect(r.sugerida[0]).toBe(0);
    expect(r.base[1]).toBe(900);
    expect(r.sugerida[1]).toBe(0);
    expect(r.sugerida[2]).toBe(1200);
    expect(r.sugerida).toEqual([0, 0, 1200, 0, 0, 0, 1200, 0, 0]);
    expect(r.total_sugerido).toBe(2400);
  });
  it("un ajuste negativo adelanta la reposición y la sugerida lo descuenta", () => {
    const sin = calc(F_A);
    // j1: base 1,500 − 700 = 800 < 900 → 1,800 − 800 = 1,000
    const con = calc({ ...F_A, ajuste: [0, -700] });
    expect(con.sugerida[1]).toBe(1000);
    expect(sin.sugerida[1]).toBe(0);
  });
});

describe("F-E · P0: reposición igual al objetivo", () => {
  it("repone cada vez que baja: 1,200 en j0 y 300 de j1 a j8; stock final siempre 1,800", () => {
    const r = calc(F_A, { reposicion: 6, objetivo: 6 });
    expect(r.sugerida).toEqual([1200, ...constante(8, 300)]);
    expect(r.stock_fin.every((x) => x === 1800)).toBe(true);
    expect(r.total_sugerido).toBe(3600);
    expect(r.n_llegadas).toBe(9);
  });
});

// ─── Propiedades ───

function casoAleatorio(rnd: () => number): { e: EntradaNecesidad; p: ParametrosNecesidad } {
  const n = 1 + Math.floor(rnd() * 24);
  const venta = Array.from({ length: n }, () => (rnd() < 0.15 ? 0 : Math.round(rnd() * 500 * 1000) / 1000));
  const reposicion = 1 + Math.round(rnd() * 50) / 10;
  const objetivo = Math.max(reposicion, 4) + Math.round(rnd() * (12 - Math.max(reposicion, 4)) * 10) / 10;
  const iDesde = Math.floor(rnd() * n);
  const iHasta = iDesde + Math.floor(rnd() * (n - iDesde));
  return {
    e: {
      stock_ini: rnd() < 0.2 ? 0 : Math.round(rnd() * 3000),
      llegadas: Array.from({ length: n }, () => (rnd() < 0.8 ? 0 : Math.round(rnd() * 800))),
      reposicion_ic: Array.from({ length: n }, () => (rnd() < 0.85 ? 0 : Math.round(rnd() * 100 * 1000) / 1000)),
      venta,
      venta_extra: [Math.round(rnd() * 400), Math.round(rnd() * 400), rnd() < 0.3 ? 0 : Math.round(rnd() * 400)],
      ajuste: Array.from({ length: n }, () => (rnd() < 0.9 ? 0 : Math.round((rnd() - 0.5) * 400))),
    },
    p: { objetivo, reposicion, iDesde, iHasta, iPrimer: Math.floor(rnd() * (n + 2)) - 1 },
  };
}

const CASOS = Array.from({ length: 1000 }, ((rnd) => () => casoAleatorio(rnd))(aleatorio(20261216)));

describe("I-1 · R8: invariante de reposición (1,000 casos, semilla fija)", () => {
  it("si hay sugerida, el stock final queda a ±0.5 del objetivo × venta3", () => {
    let conSugerida = 0;
    for (const { e, p } of CASOS) {
      const r = calcularNecesidad(e, p);
      r.sugerida.forEach((s, j) => {
        if (s <= 0) return;
        conSugerida += 1;
        expect(Math.abs(r.stock_fin[j] - p.objetivo * r.venta3[j])).toBeLessThanOrEqual(0.5 + EPS);
      });
    }
    expect(conSugerida).toBeGreaterThan(500);
  });
});

describe("I-2 · R9: nunca hay sugerida fuera de [iPrimerEf, iHasta]; el quiebre solo en [iDesde, iPrimerEf)", () => {
  it("en los 1,000 casos", () => {
    let quiebres = 0;
    for (const { e, p } of CASOS) {
      const r = calcularNecesidad(e, p);
      const iPrimerEf = Math.max(p.iPrimer, p.iDesde);
      r.sugerida.forEach((s, j) => {
        if (s > 0) expect(j >= iPrimerEf && j <= p.iHasta).toBe(true);
      });
      for (const j of r.quiebre) {
        quiebres += 1;
        expect(j >= p.iDesde && j < iPrimerEf).toBe(true);
        expect(r.sugerida[j]).toBe(0);
      }
      // el flujo se calcula fuera de la ventana igual (stock e IMI en todas las columnas)
      expect(r.stock_fin.length).toBe(e.venta.length);
      expect(r.imi.length).toBe(e.venta.length);
    }
    expect(quiebres).toBeGreaterThan(0);
  });
});

describe("I-3 · R10: enteros y no negativos", () => {
  it("sugerida entera ≥ 0, stock final ≥ 0, total y nº de llegadas consistentes", () => {
    for (const { e, p } of CASOS) {
      const r = calcularNecesidad(e, p);
      for (const s of r.sugerida) {
        expect(Number.isInteger(s)).toBe(true);
        expect(s).toBeGreaterThanOrEqual(0);
      }
      for (const x of r.stock_fin) expect(x).toBeGreaterThanOrEqual(0);
      expect(r.total_sugerido).toBe(r.sugerida.reduce((a, s) => a + s, 0));
      expect(r.n_llegadas).toBe(r.sugerida.filter((s) => s > 0).length);
      expect(r.meses_quiebre).toBe(r.quiebre.length);
    }
  });
});

describe("I-4 · R18: el cuadre con el Flujo da 0 en varios FlujoCalculado sintéticos", () => {
  it("con stock, demanda y compras al azar (semilla fija)", () => {
    const rnd = aleatorio(4242);
    const gmls = [NODO_M8.urbano, NODO_M8.polo, NODO_M8.sandalia, NODO_M8.camisa];
    const agrs = [AGR_M8.reconocido, AGR_M8.premium, AGR_M8.valor];
    for (let caso = 0; caso < 6; caso++) {
      const filas = gmls.flatMap((gml) =>
        agrs.filter(() => rnd() < 0.6).map((agr) => ({ gml, agr, demanda: Array.from({ length: 15 }, () => Math.round(rnd() * 300 * 100) / 100), stock: Math.round(rnd() * 900) })),
      );
      const e = entrada({
        cerrada: { filas: filas.flatMap((f) => cerradaDeFila({ gml: f.gml, agr: f.agr, demanda: f.demanda, sinMeses: rnd() < 0.1 })), version_metodo: 99, huella_flujo: "h", periodo_referencia: { desde: "2025-10", hasta: "2026-09" } },
        stock: mapaDeStock(stockMes("2026-09", filas.map((f) => ({ gml: f.gml, agr: f.agr, cd: f.stock })))),
      });
      const res = calcularFlujo(e);
      for (const base of ["decidido_o_propuesto", "solo_decididas"] as const) {
        const r = armarInsumos({ periodos: res.periodos.slice(1), filas: res.filas, registros: e.cerrada.filas, con_sellos: true, base, grupo_de: () => "otros", sin_fila: res.sin_fila, fuera_de_horizonte: res.fuera_de_horizonte, es_viva: true });
        expect(r.cuadre.cuadra, `caso ${caso} ${base}`).toBe(true);
        expect(r.cuadre.stock).toBeLessThanOrEqual(1e-6);
        expect(r.avisos.map((a) => a.codigo)).not.toContain("descuadre_flujo");
      }
    }
  });
});

describe("I-5 · R29: determinismo", () => {
  it("las mismas entradas dan el mismo resultado", () => {
    for (const { e, p } of CASOS.slice(0, 200)) expect(calcularNecesidad(e, p)).toEqual(calcularNecesidad(e, p));
  });
  it("no muta la entrada", () => {
    const e = entradaCalc({ stock: 100, venta: [1, 2, 3], ajuste: [5, 0, 0] });
    const copia = JSON.parse(JSON.stringify(e)) as EntradaNecesidad;
    calcularNecesidad(e, parametrosCalc(3));
    expect(e).toEqual(copia);
  });
});

describe("I-6 · R29: tiempo", () => {
  it("2,000 GMLam × 24 meses en menos de 200 ms", () => {
    const rnd = aleatorio(7);
    const entradas = Array.from({ length: 2000 }, () =>
      entradaCalc({
        stock: Math.round(rnd() * 2000),
        venta: Array.from({ length: 24 }, () => Math.round(rnd() * 400 * 1000) / 1000),
        llegadas: Array.from({ length: 24 }, () => (rnd() < 0.85 ? 0 : 300)),
      }),
    );
    const p = parametrosCalc(24, { iDesde: 2, iHasta: 9, iPrimer: 3 });
    calcularNecesidad(entradas[0], p);
    const t0 = performance.now();
    let total = 0;
    for (const e of entradas) total += calcularNecesidad(e, p).total_sugerido;
    const ms = performance.now() - t0;
    expect(total).toBeGreaterThan(0);
    expect(ms).toBeLessThan(200);
  });
});

// ─── Ficha 08l2: líneas de temporada (R32 a R40), C-11 a C-20 e I-7 a I-9 ───

const calcT = (e: EntradaNecesidad, mes0: number, op: Partial<ParametrosNecesidad> = {}) => calcularNecesidad(e, parametrosTemp(e.venta.length, mes0, op));

describe("C-11 · R40: diente de sierra 6 → 3 (F-S, todo el año)", () => {
  it("pide 1,200 u en j3, j7 y j11; el IMI de cierre va 5, 4, 3, 6, …; j2 cierra en 3.0 exacto y no pide", () => {
    const r = calc(F_S);
    expect(r.sugerida).toEqual([0, 0, 0, 1200, 0, 0, 0, 1200, 0, 0, 0, 1200]);
    expect(r.imi).toEqual([5, 4, 3, 6, 5, 4, 3, 6, 5, 4, 3, 6]);
    expect(r.imi_base[2]).toBe(3);
    expect(r.total_sugerido).toBe(3600);
    expect(r.n_llegadas).toBe(3);
  });
});

describe("C-12 · R32 a R35: F-T1 en temporada (recorte, «cubre» y vuelta en oct)", () => {
  const r = calcT(F_T1, 1);
  it("meses de temporada: ene a abr y oct a dic; fuera, de may a sep", () => {
    expect(r.en_temporada).toEqual([true, true, true, true, false, false, false, false, false, true, true, true]);
    expect(r.fin.slice(0, 4)).toEqual([3, 3, 3, 3]);
    expect(r.fin[9]).toBe(15);
    expect(r.fin[4]).toBeNull();
  });
  it("ene: IMI base 2.0 → R5 1,800, tope 450 → 450 (recortada), cierra 1,350", () => {
    expect(r.base[0]).toBe(900);
    expect(r.imi_base[0]).toBe(2);
    expect(r.tope[0]).toBe(450);
    expect(r.sugerida[0]).toBe(450);
    expect(r.stock_fin[0]).toBe(1350);
    expect(r.recortada).toContain(0);
  });
  it("feb a abr: IMI bajo 3 pero «cubre hasta abr», sin sugerida; cierres 750, 300 y 0 en abr", () => {
    expect(r.sugerida.slice(1, 4)).toEqual([0, 0, 0]);
    expect(r.stock_fin.slice(1, 4)).toEqual([750, 300, 0]);
    expect(r.cubre_fin.slice(0, 4)).toEqual([false, true, true, true]);
    expect(r.tope.slice(1, 4)).toEqual([0, 0, 0]);
    expect(r.quiebre).toEqual([]);
  });
  it("oct: base −300 → R5 3,600, tope 3,300 (oct a abr) → 3,300 (recortada), cierra 3,000; total 3,960 en 3 llegadas", () => {
    expect(r.base[9]).toBe(-300);
    expect(r.tope[9]).toBe(3300);
    expect(r.sugerida[9]).toBe(3300);
    expect(r.stock_fin[9]).toBe(3000);
    expect(r.recortada).toEqual([0, 9]);
    expect(r.total_sugerido).toBe(3960);
    expect(r.n_llegadas).toBe(3);
  });
  it("el mes calendario y el rango de R32 (con mod12 de Excel)", () => {
    expect(mesDeColumna(12, 0)).toBe(12);
    expect(mesDeColumna(12, 1)).toBe(1);
    expect(mesDeColumna(1, 15)).toBe(4);
    expect([1, 4, 5, 9, 10, 12].map((m) => enRango(m, VERANO))).toEqual([true, true, false, false, true, true]);
    expect([3, 4, 9, 10].map((m) => enRango(m, INVIERNO))).toEqual([false, true, true, false]);
    // fin = inicio − 1: todos los meses en temporada
    expect(Array.from({ length: 12 }, (_, k) => enRango(k + 1, { inicio: 10, fin: 9 })).every(Boolean)).toBe(true);
  });
});

describe("C-13 · R33: F-T2, mínimo acumulado con una llegada tardía", () => {
  const r = calcT(F_T2, 1);
  it("ene: R5 2,900 y tope 400 (puente hasta la llegada) → 400, cierra 500; feb cierra 0 y «cubre»; abr cierra 500", () => {
    expect(r.tope[0]).toBe(400);
    expect(r.sugerida[0]).toBe(400);
    expect(r.stock_fin[0]).toBe(500);
    expect(r.stock_fin[1]).toBe(0);
    expect(r.sugerida[1]).toBe(0);
    expect(r.cubre_fin[1]).toBe(true);
    expect(r.quiebre).toEqual([]);
    expect(r.stock_fin[3]).toBe(500);
  });
  it("may a sep (fuera): IMI sobre la venta baja 9.0, 8.0, 10.5, 18 y «sin venta»; no pide y el stock baja de 450 a 250", () => {
    expect(r.imi.slice(4, 8)).toEqual([9, 8, 10.5, 18]);
    expect(r.imi[8]).toBe("inf");
    expect(r.sugerida.slice(4, 9)).toEqual([0, 0, 0, 0, 0]);
    expect(r.stock_fin[4]).toBe(450);
    expect(r.stock_fin[8]).toBe(250);
  });
  it("oct: R5 2,350 menor que el tope 2,650 → 2,350, sin recorte", () => {
    expect(r.tope[9]).toBe(2650);
    expect(r.sugerida[9]).toBe(2350);
    expect(r.recortada).toEqual([0]);
  });
});

describe("C-14 · R33: F-T3, el fin cae después de H y usa la venta extendida", () => {
  it("ene: R5 1,200 y tope 200 (mar 300 y abr 400 de la venta extendida) → 200, cierra 1,000; feb, IMI 3.0 exacto, no pide", () => {
    const r = calcT(F_T3, 3, { iPrimer: 1 });
    expect(r.base[10]).toBe(800);
    expect(r.fin[10]).toBe(13);
    expect(r.tope[10]).toBe(200);
    expect(r.sugerida[10]).toBe(200);
    expect(r.stock_fin[10]).toBe(1000);
    expect(r.imi_base[11]).toBeCloseTo(3, 9);
    expect(r.sugerida[11]).toBe(0);
  });
});

describe("C-15 · R34 y R37: F-T3, quiebre que no alcanza y el punto ciego del mes de fin", () => {
  const r = calcT(F_T3, 3, { iPrimer: 1 });
  it("mar: IMI base 1.5 y tope 200 → quiebre (antes del primer mes y no alcanza hasta abr)", () => {
    expect(r.imi_base[0]).toBeCloseTo(1.5, 9);
    expect(r.tope[0]).toBe(200);
    expect(r.quiebre).toEqual([0]);
    expect(r.meses_quiebre).toBe(1);
  });
  it("abr: venta a 3 meses 0 y base −200 → 200 (punto ciego cerrado), cierra 0; no queda «sin cubrir»", () => {
    expect(r.venta3[1]).toBe(0);
    expect(r.base[1]).toBe(-200);
    expect(r.sugerida[1]).toBe(200);
    expect(r.stock_fin[1]).toBe(0);
    expect(r.sin_cubrir).not.toContain(1);
  });
  it("may a sep: fuera, venta baja 0, no pide; oct: R5 1,700 < tope 1,900 → 1,700, cierra 1,600 (6.0)", () => {
    expect(r.sugerida.slice(2, 7)).toEqual([0, 0, 0, 0, 0]);
    expect(r.venta3_baja.slice(2, 7)).toEqual([0, 0, 0, 0, 0]);
    expect(r.tope[7]).toBe(1900);
    expect(r.sugerida[7]).toBe(1700);
    expect(r.imi[7]).toBe(6);
  });
  it("una línea de temporada bajo la reposición que alcanza hasta el fin no está en quiebre", () => {
    // F-T1 con primer mes mar: ni ene ni feb alcanzan hasta abr sin la llegada de ene → los dos en quiebre.
    expect(calcT(F_T1, 1, { iPrimer: 2 }).quiebre).toEqual([0, 1]);
    // Desde feb con stock 1,350 (= feb + mar + abr): IMI base 2.78 < 3, pero alcanza hasta abr → «cubre», sin quiebre.
    const y = calcT(entradaTemp({ stock: 1350, venta: [600, 450, 300, 60, 30, 30, 30, 60, 300, 450, 600, 600], temporada: VERANO }), 2, { iPrimer: 2 });
    expect(y.imi_base[0]).toBeCloseTo(750 / 270, 9);
    expect(y.tope[0]).toBe(0);
    expect(y.cubre_fin[0]).toBe(true);
    expect(y.quiebre).toEqual([]);
  });
});

describe("C-16 · R33 y R39: ajuste e intercompany en el tope (F-T5); identidad sin temporada (F-T6)", () => {
  it("F-T5: ene tope 550 (450 + 300 − 200) → 550", () => {
    const r = calcT(F_T5, 1);
    expect(r.tope[0]).toBe(550);
    expect(r.sugerida[0]).toBe(550);
  });
  it("F-T6: con temporada null o sin mes0, F-T1 da lo de la 0.37 (5,310 en 3 llegadas)", () => {
    const sin = calcularNecesidad({ ...F_T1, temporada: null }, parametrosTemp(12, 1));
    expect(sin.total_sugerido).toBe(5310);
    expect(sin.n_llegadas).toBe(3);
    expect(sin.sugerida.filter((s) => s > 0)).toEqual([1800, 1560, 1950]);
    const base = calcularNecesidad({ ...F_T1, temporada: undefined }, parametrosCalc(12));
    expect(sin).toEqual(base);
    const sinMes0 = calcularNecesidad(F_T1, parametrosCalc(12, { objetivo_fuera: 5 }));
    expect(sinMes0).toEqual(base);
  });
});

describe("C-17 · R36: F-T1 fuera de temporada, la venta baja que se apaga", () => {
  const r = calcT(F_T1, 1);
  it("may: base −60, venta baja 30 → 210, cierra 150 (IMI 5.0)", () => {
    expect(r.base[4]).toBe(-60);
    expect(r.venta3_baja[4]).toBe(30);
    expect(r.sugerida[4]).toBe(210);
    expect(r.stock_fin[4]).toBe(150);
    expect(r.imi[4]).toBe(5);
    expect(r.tope[4]).toBeNull();
  });
  it("jun a ago: IMI 3.0 exacto sobre la venta baja (40, 30, 20): no pide; sep: venta baja 0 (oct ya es temporada), no pide y cierra 0", () => {
    expect(r.venta3_baja.slice(5, 9)).toEqual([40, 30, 20, 0]);
    expect(r.imi_base.slice(5, 8)).toEqual([3, 3, 3]);
    expect(r.sugerida.slice(5, 9)).toEqual([0, 0, 0, 0]);
    expect(r.stock_fin[8]).toBe(0);
    // la venta a 3 meses de R1 no cambia (R39)
    expect(r.venta3[5]).toBe((30 + 30 + 60) / 3);
  });
});

describe("C-18 · R36: F-T7 (verano agotado en mar), dos compras fuera de temporada", () => {
  it("ene tope 150; mar cierra 0; abr 500; jun 90; oct 2,920; total 3,660 en 4 llegadas", () => {
    const r = calcT(F_T7, 1);
    expect(r.tope[0]).toBe(150);
    expect(r.sugerida[0]).toBe(150);
    expect(r.cubre_fin.slice(1, 3)).toEqual([true, true]);
    expect(r.stock_fin[2]).toBe(0);
    expect(r.en_temporada[3]).toBe(false);
    expect(r.venta3_baja[3]).toBe(40);
    expect(r.sugerida[3]).toBe(500);
    expect(r.stock_fin[3]).toBe(200);
    expect(r.sugerida[4]).toBe(0);
    expect(r.sugerida[5]).toBe(90);
    expect(r.stock_fin[5]).toBe(200);
    expect(r.stock_fin[8]).toBe(80);
    expect(r.tope[9]).toBe(2920);
    expect(r.sugerida[9]).toBe(2920);
    expect(r.total_sugerido).toBe(3660);
    expect(r.n_llegadas).toBe(4);
  });
});

describe("C-19 · R36: F-T8, objetivo fuera de temporada 2 (repf = min(3, 2) = 2)", () => {
  it("may 120, jun 50, jul 10, ago 10, sep 20 (punto ciego cerrado); oct 3,300; total 3,960 en 7 llegadas", () => {
    const r = calcT(F_T1, 1, { objetivo_fuera: 2 });
    expect(r.sugerida.slice(0, 4)).toEqual([450, 0, 0, 0]);
    expect(r.sugerida.slice(4, 9)).toEqual([120, 50, 10, 10, 20]);
    expect(r.stock_fin.slice(4, 9)).toEqual([60, 80, 60, 40, 0]);
    expect(r.sugerida[9]).toBe(3300);
    expect(r.total_sugerido).toBe(3960);
    expect(r.n_llegadas).toBe(7);
    expect(r.sin_cubrir).toEqual([]);
  });
});

describe("C-20 · R37: F-T4 (invierno, mes0 = dic, la ventana abarca dos temporadas), quiebre fuera de temporada", () => {
  const r = calcT(F_T4, 12, { iDesde: 1, iHasta: 7, iPrimer: 2 });
  it("dic cierra 60 (antes de la ventana, sin quiebre); ene: venta baja 33.3, IMI 0.6 → quiebre; feb: 120, cierra 100 (5.0)", () => {
    expect(r.stock_fin[0]).toBe(60);
    expect(r.venta3_baja[1]).toBeCloseTo(100 / 3, 9);
    expect(r.imi_base[1]).toBeCloseTo(0.6, 9);
    expect(r.quiebre).toEqual([1]);
    expect(r.meses_quiebre).toBe(1);
    expect(r.sugerida[2]).toBe(120);
    expect(r.stock_fin[2]).toBe(100);
    expect(r.imi[2]).toBe(5);
  });
  it("mar: venta baja 0, no pide; abr: R5 3,660, tope 2,610 → 2,610 (recortada), cierra 2,350; jun 3.0 exacto; jul «cubre hasta sep»; sep cierra 0", () => {
    expect(r.sugerida[3]).toBe(0);
    expect(r.base[4]).toBe(-260);
    expect(r.tope[4]).toBe(2610);
    expect(r.sugerida[4]).toBe(2610);
    expect(r.recortada).toEqual([4]);
    expect(r.stock_fin[4]).toBe(2350);
    expect(r.imi_base[6]).toBeCloseTo(3, 9);
    expect(r.sugerida[6]).toBe(0);
    expect(r.imi[7]).toBeCloseTo(2.75, 2); // 650 / 236.7 = 2.746 (la ficha lo redondea a 2.75)
    expect(r.cubre_fin[7]).toBe(true);
    expect(r.fin[7]).toBe(9);
    expect(r.stock_fin[9]).toBe(0);
    expect(r.total_sugerido).toBe(2730);
    expect(r.n_llegadas).toBe(2);
  });
});

describe("C-21 · R37 y R38: F-T9 (verano, mes0 = abr, el mes de fin con base negativa antes de la ventana)", () => {
  const r = calcT(F_T9, 4, { iPrimer: 1 });
  it("abr: base −200, quiebre y SIN «cubre hasta el fin» (el stock final tiene piso en 0, la base no)", () => {
    expect(r.en_temporada[0]).toBe(true);
    expect(r.fin[0]).toBe(0);
    expect(r.base[0]).toBe(-200);
    expect(r.stock_fin[0]).toBe(0);
    expect(r.tope[0]).toBe(200);
    expect(r.quiebre).toEqual([0]);
    expect(r.cubre_fin[0]).toBe(false);
  });
  it("may queda fuera de temporada (ni quiebre ni «cubre»)", () => {
    expect(r.en_temporada[1]).toBe(false);
    expect(r.cubre_fin[1]).toBe(false);
  });
});

// ─── Propiedades de temporada ───

describe("I-7 · R40: el diente de sierra es periódico (objetivos y reposiciones al azar de un decimal)", () => {
  it("cada p = ⌊objetivo − reposición + EPS⌋ + 1 meses, sin pedir en el medio y sin bajar de la reposición", () => {
    const rnd = aleatorio(20261217);
    for (let caso = 0; caso < 300; caso++) {
      const reposicion = 1 + Math.round(rnd() * 50) / 10;
      const objetivo = Math.max(reposicion, 4) + Math.round(rnd() * (12 - Math.max(reposicion, 4)) * 10) / 10;
      const V = 10 * (1 + Math.floor(rnd() * 80));
      const n = 24;
      const r = calcularNecesidad(entradaCalc({ stock: Math.round(objetivo * V), venta: constante(n, V) }), parametrosCalc(n, { objetivo, reposicion }));
      const p = Math.floor(objetivo - reposicion + EPS) + 1;
      const esperadas = Array.from({ length: n }, (_, j) => ((j + 1) % p === 0 ? 1 : 0));
      expect(r.sugerida.map((s) => (s > 0 ? 1 : 0)), `${objetivo}/${reposicion}/${V}`).toEqual(esperadas);
      for (const x of r.imi) expect(x as number).toBeGreaterThanOrEqual(reposicion - 1e-9);
    }
  });
});

type CasoTemp = { e: EntradaNecesidad; p: ParametrosNecesidad; ext: number[] };

function casoTemporada(rnd: () => number): CasoTemp {
  const n = 12 + Math.floor(rnd() * 13);
  const venta = Array.from({ length: n }, () => (rnd() < 0.15 ? 0 : Math.round(rnd() * 500 * 1000) / 1000));
  const reposicion = 1 + Math.round(rnd() * 50) / 10;
  const objetivo = Math.max(reposicion, 4) + Math.round(rnd() * (12 - Math.max(reposicion, 4)) * 10) / 10;
  const iDesde = Math.floor(rnd() * n);
  const iHasta = iDesde + Math.floor(rnd() * (n - iDesde));
  const ext = extenderDemanda(venta, true);
  const temporada = { inicio: 1 + Math.floor(rnd() * 12), fin: 1 + Math.floor(rnd() * 12) };
  return {
    e: {
      stock_ini: rnd() < 0.2 ? 0 : Math.round(rnd() * 3000),
      llegadas: Array.from({ length: n }, () => (rnd() < 0.8 ? 0 : Math.round(rnd() * 800))),
      reposicion_ic: Array.from({ length: n }, () => (rnd() < 0.85 ? 0 : Math.round(rnd() * 100 * 1000) / 1000)),
      venta,
      venta_extra: ext.slice(n),
      ajuste: Array.from({ length: n }, () => (rnd() < 0.9 ? 0 : Math.round((rnd() - 0.5) * 400))),
      temporada,
    },
    p: { objetivo, reposicion, iDesde, iHasta, iPrimer: Math.floor(rnd() * (n + 2)) - 1, mes0: 1 + Math.floor(rnd() * 12), objetivo_fuera: 1 + Math.round(rnd() * 110) / 10 },
    ext,
  };
}

const CASOS_TEMP = Array.from({ length: 1000 }, ((rnd) => () => casoTemporada(rnd))(aleatorio(20261218)));

describe("I-8 · R33 a R38: propiedades de temporada (1,000 casos, semilla fija)", () => {
  it("fuera: la sugerida de R36 y venta baja ≤ venta a 3 meses; en temporada: ≤ R5 y 0 con tope 0; recortada exacta; el camino tras un recorte termina en ±0.5; nada recortado y «cubre» a la vez; quiebre ∩ cubre_fin = ∅", () => {
    let fuera = 0;
    let recortes = 0;
    let cubre = 0;
    for (const { e, p, ext } of CASOS_TEMP) {
      const r = calcularNecesidad(e, p);
      const n = e.venta.length;
      const t = e.temporada as { inicio: number; fin: number };
      const mes0 = p.mes0 as number;
      const of = p.objetivo_fuera as number;
      const iPrimerEf = Math.max(p.iPrimer, p.iDesde);
      const enT = (k: number) => enRango(mesDeColumna(mes0, k), t);
      const v = (k: number) => ext[k] ?? 0;
      const recortadas: number[] = [];
      for (let j = 0; j < n; j++) {
        const enVentana = j >= iPrimerEf && j <= p.iHasta;
        expect(r.en_temporada[j]).toBe(enT(j));
        if (!enT(j)) {
          fuera++;
          const vb3 = ((enT(j + 1) ? 0 : v(j + 1)) + (enT(j + 2) ? 0 : v(j + 2)) + (enT(j + 3) ? 0 : v(j + 3))) / 3;
          expect(r.venta3_baja[j]).toBeCloseTo(vb3, 9);
          expect(vb3).toBeLessThanOrEqual(r.venta3[j] + 1e-9);
          const repf = Math.min(p.reposicion, of);
          const dispara = vb3 > 0 ? r.base[j] < (repf - EPS) * vb3 : r.base[j] < 0;
          expect(r.sugerida[j]).toBe(enVentana && dispara ? Math.max(0, Math.floor(of * vb3 - r.base[j] + 0.5 + EPS)) : 0);
          expect(r.cubre_fin[j]).toBe(false);
          continue;
        }
        const tope = r.tope[j] as number;
        const cantidad = Math.max(0, Math.floor(p.objetivo * r.venta3[j] - r.base[j] + 0.5 + EPS));
        const dispara = bajoReposicion(r.base[j], r.venta3[j], p.reposicion) || (!(r.venta3[j] > 0) && r.base[j] < 0);
        expect(r.sugerida[j]).toBeLessThanOrEqual(cantidad);
        if (tope === 0) expect(r.sugerida[j]).toBe(0);
        if (enVentana && dispara && tope > 0 && tope < cantidad) recortadas.push(j);
        if (r.recortada.includes(j)) {
          recortes++;
          // El camino sin piso desde j hasta F(j), sin más sugeridas, no baja de −0.5 ni pasa de +0.5 en su mínimo.
          const F = r.fin[j] as number;
          let s = r.base[j] + r.sugerida[j];
          let min = s;
          for (let k = j + 1; k <= F; k++) {
            s += (k < n ? (e.llegadas[k] ?? 0) + (e.reposicion_ic[k] ?? 0) + (e.ajuste?.[k] ?? 0) : 0) - v(k);
            min = Math.min(min, s);
          }
          expect(min).toBeGreaterThanOrEqual(-0.5 - EPS);
          expect(min).toBeLessThanOrEqual(0.5 + EPS);
          expect(r.cubre_fin[j]).toBe(false);
        }
        if (r.cubre_fin[j]) {
          cubre++;
          // R38: «cubre» mira la base (nunca negativa) y nunca sale a la vez que el quiebre de R37.
          expect(r.base[j]).toBeGreaterThanOrEqual(0);
          expect(r.quiebre.includes(j)).toBe(false);
        }
      }
      for (const j of r.quiebre) expect(r.cubre_fin[j], `quiebre ∩ cubre_fin en j${j}`).toBe(false);
      expect(r.recortada).toEqual(recortadas);
    }
    expect(fuera).toBeGreaterThan(1000);
    expect(recortes).toBeGreaterThan(100);
    expect(cubre).toBeGreaterThan(100);
  });
});

describe("I-9 · R39: sin temporada, mes0 y objetivo fuera de temporada no cambian nada (1,000 casos)", () => {
  it("temporada null con mes0 y objetivo_fuera cualesquiera da lo mismo que sin esos campos", () => {
    const rnd = aleatorio(99);
    for (const { e, p } of CASOS) {
      const con = calcularNecesidad({ ...e, temporada: null }, { ...p, mes0: 1 + Math.floor(rnd() * 12), objetivo_fuera: 1 + Math.round(rnd() * 110) / 10 });
      expect(con).toEqual(calcularNecesidad(e, p));
      expect(con.en_temporada.every(Boolean)).toBe(true);
      expect(con.recortada).toEqual([]);
    }
  });
});

describe("I-6 · R29: tiempo con todas las líneas de temporada", () => {
  it("2,000 GMLam × 24 meses, todas de temporada, en menos de 200 ms", () => {
    const rnd = aleatorio(8);
    const entradas = Array.from({ length: 2000 }, (_, k) =>
      entradaTemp({
        stock: Math.round(rnd() * 2000),
        venta: Array.from({ length: 24 }, () => Math.round(rnd() * 400 * 1000) / 1000),
        llegadas: Array.from({ length: 24 }, () => (rnd() < 0.85 ? 0 : 300)),
        temporada: k % 2 ? VERANO : INVIERNO,
      }),
    );
    const p = parametrosTemp(24, 1, { iDesde: 2, iHasta: 9, iPrimer: 3 });
    calcularNecesidad(entradas[0], p);
    const t0 = performance.now();
    let total = 0;
    for (const e of entradas) total += calcularNecesidad(e, p).total_sugerido;
    const ms = performance.now() - t0;
    expect(total).toBeGreaterThan(0);
    expect(ms).toBeLessThan(200);
  });
});
