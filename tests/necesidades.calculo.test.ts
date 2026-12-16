import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { calcularFlujo } from "@/lib/flujo/modelo";
import { bajoReposicion, calcularNecesidad, EPS, imiDe, type EntradaNecesidad, type ParametrosNecesidad } from "@/lib/necesidades/calculo";
import { armarInsumos, ventaExtraDe } from "@/lib/necesidades/insumos";
import { AGR_M8, NODO_M8, cerradaDeFila, entrada, mapaDeStock, stockMes } from "./flujo.soporte";
import { F_7_VENTA, F_A, F_B, F_C, F_D, F_G, F_H, F_I, F_L, aleatorio, constante, entradaCalc, parametrosCalc } from "./fixtures/necesidades";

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
