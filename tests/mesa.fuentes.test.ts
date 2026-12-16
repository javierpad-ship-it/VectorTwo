import { describe, expect, it } from "vitest";
import { cifraDeFuente, cifrasLamina, fuentesDistintas, totalAperturas, totalVigenteSiguiente, valorTienda } from "@/lib/mesa/fuentes";
import type { AperturaVector2, LuisLamina } from "@/lib/mesa/tipos-api";
import { T1, T2, T3, T4, T5, TIENDAS_POR_ANIO, VALORES_L1 } from "./mesa.fixture";

/** Ficha 07j §5.2 y caso B de §6.1. */

const BENAVIDES: AperturaVector2[] = [{ tienda_id: T5, codigo: "T5", nombre: "Tienda T5", abre: "2027-06-15", vector2: 300 }];
const sinAjustes = { cierre: {}, siguiente: {} };
const luis = (o: Partial<LuisLamina> = {}): LuisLamina => ({
  grupo: "L1",
  real_anterior: 1900,
  real_ytd: 2100,
  cierre: 2600,
  siguiente: 2900,
  incluye_aperturas: "no",
  elegible: true,
  laminas_del_grupo: ["l1"],
  archivo: "plan.xlsx",
  ...o,
});

describe("cifrasLamina · caso A y B", () => {
  it("Claudio de L1: cierre 2 577, Y+1 2 497; Benavides 300 aparte (total 2 797)", () => {
    const c = cifrasLamina({ valores: VALORES_L1, ajustes: sinAjustes, vector2: null, luis: null, aperturas: BENAVIDES, tiendasActuales: TIENDAS_POR_ANIO });
    expect(c.cierre.claudio).toBe(2577);
    expect(c.siguiente.claudio).toBe(2497);
    expect(totalAperturas(c.aperturas)).toBe(300);
    expect(c.siguiente.claudio! + totalAperturas(c.aperturas)).toBe(2797);
    expect(c.cierre.vector2).toBeNull();
  });

  it("caso B: T1 Y+1 1 297 → 1 100 y Benavides 300 → 360: tiendas 2 300, total 2 660; vaciar vuelve a 2 497", () => {
    const ajustes = { cierre: {}, siguiente: { [T1]: 1100, [T5]: 360 } };
    const c = cifrasLamina({ valores: VALORES_L1, ajustes, vector2: null, luis: null, aperturas: BENAVIDES, tiendasActuales: TIENDAS_POR_ANIO });
    expect(c.siguiente.claudio).toBe(2300);
    expect(c.siguiente.claudio_sin_ajustes).toBe(2497);
    expect(c.aperturas[0]).toMatchObject({ vector2: 300, ajustado: 360, final: 360 });
    expect(c.siguiente.claudio! + totalAperturas(c.aperturas)).toBe(2660);
    const vacio = cifrasLamina({ valores: VALORES_L1, ajustes: sinAjustes, vector2: null, luis: null, aperturas: BENAVIDES, tiendasActuales: TIENDAS_POR_ANIO });
    expect(vacio.siguiente.claudio).toBe(2497);
  });

  it("valorTienda: el ajuste manda; sin ajuste la propuesta; sin nada «—»", () => {
    const prop = new Map<string, number | null>([[T1, 1297]]);
    expect(valorTienda(prop, { [T1]: 1100 }, T1)).toBe(1100);
    expect(valorTienda(prop, {}, T1)).toBe(1297);
    expect(valorTienda(prop, {}, T2)).toBeNull();
  });

  it("Vector2 de la proyección mirada: d26 y d27 − d512", () => {
    const c = cifrasLamina({ valores: VALORES_L1, ajustes: sinAjustes, vector2: { cierre: 2500, siguiente: 2400, aperturas: { [T5]: 300 } }, luis: null, aperturas: BENAVIDES, tiendasActuales: TIENDAS_POR_ANIO });
    expect(c.cierre.vector2).toBe(2500);
    expect(c.siguiente.vector2).toBe(2400);
  });

  it("bases de los porcentajes: real Y−1 de tiendas actuales y cierre Claudio", () => {
    const c = cifrasLamina({ valores: VALORES_L1, ajustes: sinAjustes, vector2: null, luis: null, aperturas: BENAVIDES, tiendasActuales: TIENDAS_POR_ANIO });
    expect(c.cierre.base_pct).toBe(1200 + 600 + 120 + 30);
    expect(c.siguiente.base_pct).toBe(2577);
  });

  it("sin apertura en Vector2 ni ajuste: final nulo (aprobar exige escribirla)", () => {
    const c = cifrasLamina({ valores: VALORES_L1, ajustes: sinAjustes, vector2: null, luis: null, aperturas: [{ ...BENAVIDES[0], vector2: null }], tiendasActuales: TIENDAS_POR_ANIO });
    expect(c.aperturas[0].final).toBeNull();
  });

  it("con aprobación: lo aprobado por año y por apertura", () => {
    const aprobacion = { version: 3, d_cierre: { fuente: "claudio" as const, valor: 2577 }, d_siguiente: { fuente: "claudio" as const, tiendas: 2300, aperturas: 360, valor: 2660 }, aperturas: { [T5]: 360 } };
    const c = cifrasLamina({ valores: VALORES_L1, ajustes: sinAjustes, vector2: null, luis: null, aperturas: BENAVIDES, tiendasActuales: TIENDAS_POR_ANIO, aprobacion });
    expect(c.cierre.aprobado).toBe(2577);
    expect(c.siguiente.aprobado).toBe(2300);
    expect(c.aperturas[0].aprobado).toBe(360);
  });
});

describe("Luis", () => {
  const base = { valores: VALORES_L1, ajustes: sinAjustes, vector2: null, aperturas: BENAVIDES, tiendasActuales: TIENDAS_POR_ANIO };
  it("elegible: su plan tal cual", () => {
    const c = cifrasLamina({ ...base, luis: luis() });
    expect([c.cierre.luis, c.siguiente.luis, c.siguiente.luis_nota]).toEqual([2600, 2900, null]);
  });
  it("de un grupo de varias láminas: referencia, con nota", () => {
    const c = cifrasLamina({ ...base, luis: luis({ elegible: false, laminas_del_grupo: ["l1", "l9"] }) });
    expect(c.siguiente.luis_nota).toBe("grupo_de_varias");
  });
  it("con aperturas: a su Y+1 se le resta el Vector2 de las aperturas", () => {
    const c = cifrasLamina({ ...base, luis: luis({ incluye_aperturas: "si" }) });
    expect(c.siguiente.luis).toBe(2600);
    expect(c.siguiente.luis_nota).toBe("incluye_aperturas_restadas");
  });
  it("no consta si trae aperturas: nota", () => {
    expect(cifrasLamina({ ...base, luis: luis({ incluye_aperturas: "desconocido" }) }).siguiente.luis_nota).toBe("no_consta_aperturas");
  });
});

describe("total vigente, fuente y lo visto (R14)", () => {
  const cifras = cifrasLamina({ valores: VALORES_L1, ajustes: sinAjustes, vector2: null, luis: null, aperturas: BENAVIDES, tiendasActuales: TIENDAS_POR_ANIO });

  it("sin aprobación: Claudio + aperturas = 2 797; con aprobación vigente, su valor", () => {
    expect(totalVigenteSiguiente({ aprobacion: null, fuenteMarcada: "claudio", cifras, manual: null }).valor).toBe(2797);
    const aprobacion = { version: 1, d_cierre: { fuente: "claudio" as const, valor: 2577 }, d_siguiente: { fuente: "claudio" as const, tiendas: 2300, aperturas: 360, valor: 2660 } };
    expect(totalVigenteSiguiente({ aprobacion, fuenteMarcada: "claudio", cifras, manual: null }).valor).toBe(2660);
    // Con ajustes posteriores, se recalcula con la fuente aprobada sobre las cifras de hoy.
    expect(totalVigenteSiguiente({ aprobacion, fuenteMarcada: "claudio", cifras, manual: null, ajustesPosteriores: true }).valor).toBe(2797);
  });

  it("rótulo con ajustes sin aprobar: no repite «con ajustes» (hallazgo 4 de QA)", () => {
    const ap = (fuente: "claudio" | "vector2" | "luis" | "manual") => ({ version: 1, d_cierre: { fuente, valor: 2577 }, d_siguiente: { fuente, tiendas: 2300, aperturas: 360, valor: 2660 } });
    const rotulo = (f: "claudio" | "vector2" | "luis" | "manual") => totalVigenteSiguiente({ aprobacion: ap(f), fuenteMarcada: f, cifras, manual: null, ajustesPosteriores: true }).rotulo;
    expect(rotulo("claudio")).toBe("Motor con ajustes sin aprobar + aperturas");
    expect(rotulo("vector2")).toBe("Vector2 con ajustes sin aprobar + aperturas");
    expect(rotulo("luis")).toBe("Plan comercial con ajustes sin aprobar + aperturas");
    expect(rotulo("manual")).toBe("Otra cifra con ajustes sin aprobar + aperturas");
    expect(totalVigenteSiguiente({ aprobacion: null, fuenteMarcada: "claudio", cifras, manual: null }).rotulo).toBe("Motor con ajustes + aperturas");
  });

  it("cifraDeFuente", () => {
    expect(cifraDeFuente(cifras.siguiente, "claudio", null)).toBe(2497);
    expect(cifraDeFuente(cifras.siguiente, "manual", 2000)).toBe(2000);
    expect(cifraDeFuente(cifras.siguiente, "vector2", null)).toBeNull();
  });

  it("fuentesDistintas: igual → vacío; otra corrida → la lista de lo que cambió", () => {
    const visto = {
      cierre: { claudio: 2577, vector2: null, luis: null },
      siguiente: { claudio: 2497, vector2: null, luis: null },
      aperturas: { [T5]: 300 },
    };
    expect(fuentesDistintas(cifras, visto)).toEqual([]);
    expect(fuentesDistintas(cifras, { ...visto, siguiente: { ...visto.siguiente, claudio: 2400 } }).length).toBeGreaterThan(0);
    expect(fuentesDistintas(cifras, { ...visto, aperturas: { [T5]: 250 } }).length).toBeGreaterThan(0);
  });

  it("las tiendas de la fixture son las del caso", () => {
    expect(TIENDAS_POR_ANIO.cierre).toEqual([T1, T2, T3, T4]);
  });
});
