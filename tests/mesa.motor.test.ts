import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  abiertaEnAnio,
  correrMotor,
  cubetasDe,
  PARAMETROS_MOTOR_DEFECTO,
  redondear,
  ritmoEncogido,
  type TemporadaGml,
  type VentaCubetas,
} from "@/lib/mesa/motor";
import type { ParametrosMotorMesa } from "@/lib/mesa/tipos-api";
import { cubetasCasoA, G1, G5, K_PRIMA, T1, T2, T3, T4, TEMPORADAS_CASO_A, TIENDAS_MOTOR, Y } from "./mesa.fixture";

/** Ficha 07j §5.1 y caso A de §6.1 (R1–R9). */

const correr = (p: ParametrosMotorMesa = PARAMETROS_MOTOR_DEFECTO, cubetas: VentaCubetas = cubetasCasoA(), temporadas: ReadonlyMap<string, TemporadaGml> = TEMPORADAS_CASO_A) =>
  correrMotor({ anio: Y, kPrima: K_PRIMA, cubetas, bloques: { tiendas: TIENDAS_MOTOR }, temporadas, corrInvM6: null }, p);
const de = (r: ReturnType<typeof correr>, g: string, t: string) => {
  const v = r.valores.find((x) => x.gml_id === g && x.tienda_id === t);
  if (!v) throw new Error(`sin valor ${g} ${t}`);
  return v;
};

describe("caso A · motor con los parámetros por defecto", () => {
  const r = correr();

  it("cierre de Y por tienda: 1 366 / 588 / 142 y la nueva 481", () => {
    expect([T1, T2, T3, T4].map((t) => de(r, G1, t).cierre)).toEqual([1366, 588, 142, 481]);
  });

  it("Y+1 por tienda: 1 297 / 528, T3 anualizada 168 y la nueva 504", () => {
    expect([T1, T2, T3, T4].map((t) => de(r, G1, t).siguiente)).toEqual([1297, 528, 168, 504]);
    expect(de(r, G1, T3).avisos).toContain("anualizada");
    expect(de(r, G1, T4).avisos).toContain("tienda_nueva");
  });

  it("ritmos: T_sg = 1,080473 / 0,880769 / 1,111538; R_g de la nueva = 0,895535", () => {
    expect(de(r, G1, T1).ritmo).toBeCloseTo(1.0805, 4);
    expect(de(r, G1, T2).ritmo).toBeCloseTo(0.8808, 4);
    expect(de(r, G1, T3).ritmo).toBeCloseTo(1.1115, 4);
    expect(de(r, G1, T4).ritmo).toBeCloseTo(0.8955, 4);
  });

  it("tiendas actuales de L1: cierre 2 577 y Y+1 2 497", () => {
    const vs = r.valores.filter((v) => v.gml_id === G1);
    expect(vs.reduce((s, v) => s + (v.cierre ?? 0), 0)).toBe(2577);
    expect(vs.reduce((s, v) => s + (v.siguiente ?? 0), 0)).toBe(2497);
  });

  it("orden determinista (GML, código de tienda) y sin tiendas fuera de los bloques", () => {
    expect(r.valores.map((v) => `${v.gml_id === G1 ? "G1" : "G5"}:${v.tienda_id}`)).toEqual([`G1:${T1}`, `G1:${T2}`, `G1:${T3}`, `G1:${T4}`, `G5:${T1}`]);
    const otra = cubetasCasoA() as Map<string, Map<string, { u: Record<string, number>; soles: number; costo: number; stock: number }>>;
    otra.get(G1)?.set("fuera-de-bloques", { u: { A: 999 }, soles: 0, costo: 0, stock: 0 });
    expect(correr(PARAMETROS_MOTOR_DEFECTO, otra).valores.some((v) => v.tienda_id === "fuera-de-bloques")).toBe(false);
  });

  it("el cierre nunca baja del real (R4)", () => {
    for (const v of r.valores) expect(v.cierre ?? 0).toBeGreaterThanOrEqual(v.real_corte ?? 0);
  });
});

describe("variantes de §5.1.4 (R7)", () => {
  it("peso_anualizar = red_temporada cambia T3 (anualizada con el peso de la temporada)", () => {
    const r = correr({ ...PARAMETROS_MOTOR_DEFECTO, peso_anualizar: "red_temporada" });
    expect(de(r, G1, T3).siguiente).toBe(169);
    expect(de(r, G1, T1).siguiente).toBe(1297);
  });

  it("ritmo_min = 0,9 acota T2 con aviso", () => {
    const r = correr({ ...PARAMETROS_MOTOR_DEFECTO, ritmo_min: 0.9 });
    expect(de(r, G1, T2).ritmo).toBe(0.9);
    expect(de(r, G1, T2).avisos).toContain("ritmo_acotado");
    expect(de(r, G1, T2).cierre).toBe(590);
  });

  it("ritmo_nueva = ritmo_red: la nueva usa T_g sobre su ventana corta", () => {
    const r = correr({ ...PARAMETROS_MOTOR_DEFECTO, ritmo_nueva: "ritmo_red" });
    // 400 + 90 × 1,015385 × (1 ÷ 2) = 445,7
    expect(de(r, G1, T4).cierre).toBe(446);
  });

  it("umbral_anualizar = 0: nadie se anualiza y T3 sale por su ritmo", () => {
    const r = correr({ ...PARAMETROS_MOTOR_DEFECTO, umbral_anualizar: 0 });
    expect(de(r, G1, T3).avisos).not.toContain("anualizada");
    expect(de(r, G1, T3).siguiente).toBe(133); // 120 × 1,111538
  });

  it("redondeo banquero: mismas cifras del caso A (ninguna cae en ,5 exacto)", () => {
    const r = correr({ ...PARAMETROS_MOTOR_DEFECTO, redondeo: "banquero" });
    expect([T1, T2, T3, T4].map((t) => de(r, G1, t).siguiente)).toEqual([1297, 528, 168, 504]);
  });

  it("sin temporada: se proyecta como todo el año con aviso", () => {
    const temps = new Map(TEMPORADAS_CASO_A);
    temps.set(G1, { temporada: null, pct_minoritaria: 0, genero_id: "gen-h" });
    const r = correr(PARAMETROS_MOTOR_DEFECTO, cubetasCasoA(), temps);
    expect(de(r, G1, T1).avisos).toContain("sin_temporada");
  });

  it("una tienda que cierra en Y: cierre = real, sin Y+1, y no suma en la red", () => {
    const tiendas = TIENDAS_MOTOR.map((t) => (t.id === T2 ? { ...t, cierra_en_y: true } : t));
    const r = correrMotor({ anio: Y, kPrima: K_PRIMA, cubetas: cubetasCasoA(), bloques: { tiendas }, temporadas: TEMPORADAS_CASO_A, corrInvM6: null }, PARAMETROS_MOTOR_DEFECTO);
    expect(de(r, G1, T2).cierre).toBe(500);
    expect(de(r, G1, T2).siguiente).toBeNull();
    // Sin T2 en la red cambia el ritmo de T1.
    expect(de(r, G1, T1).ritmo).not.toBeCloseTo(1.0805, 4);
  });

  it("corrección de invierno manual: divide el Y+1 de un GML de invierno", () => {
    const temps = new Map(TEMPORADAS_CASO_A);
    temps.set(G5, { temporada: "invierno", pct_minoritaria: 0, genero_id: "gen-h" });
    const r = correr({ ...PARAMETROS_MOTOR_DEFECTO, corr_inv: { fuente: "manual", valor: 2 } }, cubetasCasoA(), temps);
    expect(r.corrInv).toEqual({ valor: 2, fuente: "manual" });
    expect(de(r, G5, T1).temporada).toBe("invierno");
  });

  it("corr_inv m6 sin valor cae al del motor y lo dice", () => {
    expect(correr({ ...PARAMETROS_MOTOR_DEFECTO, corr_inv: { fuente: "m6" } }).corrInv.fuente).toBe("motor");
  });
});

describe("piezas del motor", () => {
  it("ritmoEncogido: sin venta propia vale el de la red (R2) y se acota", () => {
    expect(ritmoEncogido({ propio26: 0, propio25: 0, red: 1.2, k: 150, min: 0.25, max: 6 }).ritmo).toBeCloseTo(1.2, 6);
    expect(ritmoEncogido({ propio26: 10000, propio25: 0, red: 1, k: 150, min: 0.25, max: 6 })).toEqual({ ritmo: 6, acotado: true });
  });

  it("redondear: mitad arriba", () => {
    expect(redondear(2.5, "mitad_arriba")).toBe(3);
    expect(redondear(2.49, "mitad_arriba")).toBe(2);
    expect(redondear(2.5, "banquero")).toBe(2);
    expect(redondear(3.5, "banquero")).toBe(4);
  });

  it("abiertaEnAnio", () => {
    expect(abiertaEnAnio({ fecha_apertura: "2025-11-20", fecha_cierre: null }, Y - 2)).toBe(false);
    expect(abiertaEnAnio({ fecha_apertura: "2025-11-20", fecha_cierre: null }, Y - 1)).toBe(true);
  });

  it("cubetas: con k' = diciembre no se pide el resto; con noviembre, R25 = dic de Y−1", () => {
    const nov = cubetasDe(Y, K_PRIMA, PARAMETROS_MOTOR_DEFECTO);
    expect(nov.find((c) => c.c === "R25")).toEqual({ c: "R25", desde: `${Y - 1}-12-01`, hasta: `${Y - 1}-12-01` });
    expect(nov.find((c) => c.c === "W26")).toEqual({ c: "W26", desde: `${Y}-07-01`, hasta: `${Y}-11-01` });
    expect(nov.find((c) => c.c === "C26")).toEqual({ c: "C26", desde: `${Y}-10-01`, hasta: `${Y}-11-01` });
    expect(cubetasDe(Y, 12, PARAMETROS_MOTOR_DEFECTO).some((c) => c.c === "R25")).toBe(false);
  });
});

describe("R1 · sin literales de año ni de mes en el motor", () => {
  const texto = readFileSync(path.resolve(__dirname, "..", "src", "lib", "mesa", "motor.ts"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
  it("ningún año (20xx) escrito", () => {
    expect(texto).not.toMatch(/\b20\d\d\b/);
  });
  it("el 12 solo aparece en MESES_DEL_ANIO", () => {
    const usos = texto.split("\n").filter((l) => /\b12\b/.test(l));
    expect(usos).toEqual(["const MESES_DEL_ANIO = 12;"]);
  });
});
