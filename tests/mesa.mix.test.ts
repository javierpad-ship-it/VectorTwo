import { describe, expect, it } from "vitest";
import { aDecima, aObjeto, mixBase, mixEfectivo, mixPorGml, mixPrototipo, repartirPorPesos, unidadesPorMix, unidadesPorMixLamina, type VentaTrienal } from "@/lib/mesa/mix";
import { AGRUPACIONES, GA, GB, MID, PREMIUM, RECONOCIDO, ULTRA, VALOR } from "./mesa.fixture";

/** Ficha 07j §5.5, casos C y C2 de §6.1 (R16, R17, R34). */

const ventaL1 = new Map<string, VentaTrienal>([
  [PREMIUM, [0, 0, 0]],
  [RECONOCIDO, [150, 180, 200]],
  [VALOR, [250, 280, 300]],
  [MID, [1200, 1400, 1500]],
  [ULTRA, [0, 0, 0]],
]);

describe("caso C · mix de L1", () => {
  const base = mixBase(ventaL1, AGRUPACIONES);

  it("mix base 0 / 10 / 15 / 75 / 0 % (venta de Y)", () => {
    expect(AGRUPACIONES.map((a) => base.get(a))).toEqual([0, 10, 15, 75, 0]);
  });

  it("fijar Valor 20 %: Reconocido 9,4, Mid Value 70,6, los de base 0 en 0; suma 100", () => {
    const e = mixEfectivo(base, { [VALOR]: 20 });
    expect(aDecima(e.mix.get(RECONOCIDO) ?? 0)).toBe(9.4);
    expect(aDecima(e.mix.get(MID) ?? 0)).toBe(70.6);
    expect(e.mix.get(PREMIUM)).toBe(0);
    expect(e.mix.get(ULTRA)).toBe(0);
    expect(e.valido).toBe(true);
  });

  it("con el total 2 797: Reconocido 263, Valor 560, Mid Value 1 974 (suma exacta)", () => {
    const u = unidadesPorMix(2797, mixEfectivo(base, { [VALOR]: 20 }).mix);
    expect([u.get(RECONOCIDO), u.get(VALOR), u.get(MID)]).toEqual([263, 560, 1974]);
    expect([...u.values()].reduce((s, x) => s + x, 0)).toBe(2797);
  });

  it("fijar 10 + 15 + 70 con libres de base 0: suma 95, no válido (mix_invalido al aprobar)", () => {
    const e = mixEfectivo(base, { [RECONOCIDO]: 10, [VALOR]: 15, [MID]: 70 });
    expect(e.suma).toBeCloseTo(95, 6);
    expect(e.valido).toBe(false);
  });

  it("guardar y volver a aprobar con 2 300 + 300: Valor 520", () => {
    expect(unidadesPorMix(2600, mixEfectivo(base, { [VALOR]: 20 }).mix).get(VALOR)).toBe(520);
  });

  it("fijadas > 100: las libres quedan en 0", () => {
    const e = mixEfectivo(base, { [RECONOCIDO]: 60, [VALOR]: 50 });
    expect(e.mix.get(MID)).toBe(0);
    expect(e.valido).toBe(false);
  });

  it("sin venta en tres años: base en 0, todas", () => {
    const b = mixBase(new Map(), AGRUPACIONES);
    expect([...b.values()].every((x) => x === 0)).toBe(true);
  });
});

describe("caso C2 · mix por GML [D6] y del prototipo [D5]", () => {
  const ventaGml = new Map<string, Map<string, VentaTrienal>>([
    [GA, new Map<string, VentaTrienal>([[PREMIUM, [0, 0, 80]], [VALOR, [0, 0, 20]]])],
    [GB, new Map<string, VentaTrienal>([[VALOR, [0, 0, 400]]])],
  ]);

  it("cada GML con su base: con los totales 375 y 525 da Premium 300, Valor 600", () => {
    const mixes = mixPorGml(ventaGml, AGRUPACIONES, {});
    expect(mixes).not.toBeNull();
    expect(mixes?.get(GA)?.get(PREMIUM)).toBe(80);
    expect(mixes?.get(GB)?.get(VALOR)).toBe(100);
    const u = unidadesPorMixLamina(new Map([[GA, 375], [GB, 525]]), mixes!);
    expect([u.get(PREMIUM), u.get(VALOR)]).toEqual([300, 600]);
  });

  it("con un mix de lámina saldría 144 / 756: no se usa", () => {
    const lamina = new Map<string, VentaTrienal>([[PREMIUM, [0, 0, 80]], [VALOR, [0, 0, 420]]]);
    const u = unidadesPorMix(900, mixBase(lamina, AGRUPACIONES));
    expect([u.get(PREMIUM), u.get(VALOR)]).toEqual([144, 756]);
  });

  it("fijar Valor 50 % apaga el mix por GML; un solo GML también", () => {
    expect(mixPorGml(ventaGml, AGRUPACIONES, { [VALOR]: 50 })).toBeNull();
    expect(mixPorGml(new Map([[GA, ventaGml.get(GA)!]]), AGRUPACIONES, {})).toBeNull();
  });

  it("un GML sin venta toma la base de la lámina", () => {
    const m = mixPorGml(new Map([[GA, ventaGml.get(GA)!], [GB, new Map<string, VentaTrienal>()]]), AGRUPACIONES, {});
    expect(m?.get(GB)?.get(PREMIUM)).toBe(80);
  });

  it("importada: fijadas Reconocido 60 + Valor 50 (110) → 54,5 / 45,5 y normalizado", () => {
    const r = mixPrototipo(new Map([[MID, [0, 0, 100] as VentaTrienal]]), { [RECONOCIDO]: 60, [VALOR]: 50 });
    expect(r.normalizado).toBe(true);
    expect(aDecima(r.mix.get(RECONOCIDO) ?? 0)).toBe(54.5);
    expect(aDecima(r.mix.get(VALOR) ?? 0)).toBe(45.5);
    expect(r.mix.get(MID)).toBe(0);
    // En la mesa de Vector2 esos mismos valores no son válidos.
    expect(mixEfectivo(mixBase(ventaL1, AGRUPACIONES), { [RECONOCIDO]: 60, [VALOR]: 50 }).valido).toBe(false);
  });

  it("prototipo: libres con base 0 en partes iguales; base del último año con venta", () => {
    const r = mixPrototipo(new Map([[PREMIUM, [0, 0, 0] as VentaTrienal], [ULTRA, [0, 0, 0] as VentaTrienal]]), { [VALOR]: 40 });
    expect(r.mix.get(PREMIUM)).toBe(30);
    const r2 = mixPrototipo(new Map([[PREMIUM, [10, 30, 0] as VentaTrienal], [ULTRA, [10, 10, 0] as VentaTrienal]]), {});
    expect(r2.mix.get(PREMIUM)).toBe(75);
  });
});

describe("repartos", () => {
  it("unidadesPorMix: mayor resto, desempate por clave; total ≤ 0 o mix 0 → ceros", () => {
    const u = unidadesPorMix(10, new Map([["b", 1], ["a", 1], ["c", 1]]));
    expect([u.get("a"), u.get("b"), u.get("c")]).toEqual([4, 3, 3]);
    expect([...unidadesPorMix(0, new Map([["a", 1]])).values()]).toEqual([0]);
    expect([...unidadesPorMix(5, new Map([["a", 0]])).values()]).toEqual([0]);
  });
  it("repartirPorPesos: pesos 0 → partes iguales", () => {
    const r = repartirPorPesos(9, new Map([["x", 0], ["y", 0], ["z", 0]]));
    expect([...r.values()]).toEqual([3, 3, 3]);
  });
  it("aObjeto: redondea y omite ceros", () => {
    expect(aObjeto(new Map([["b", 1 / 3], ["a", 0]]), 2, true)).toEqual({ b: 0.33 });
  });
});
