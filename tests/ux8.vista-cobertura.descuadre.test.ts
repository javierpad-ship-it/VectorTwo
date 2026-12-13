import { describe, expect, it } from "vitest";
import {
  calcularLineas,
  cifraDescuadre,
  desgloseDescuadre,
  lineasDeDescuadre,
  PALABRA_DESCUADRE,
  resumenDeCalculadas,
  resumenDescuadre,
  textoDescuadre,
} from "@/components/inicio/vista-cobertura";
import { indicador, type LineaCalculada } from "@/lib/cobertura/calculo";
import { cuentaSoloSusLineasEnInicio, type Rol } from "@/lib/auth/roles";
import type { Imi } from "@/lib/cobertura/tipos-api";
import { apiPantalla } from "./cobertura.pantalla.fixture";

/**
 * UX 8 · línea de descuadre (§3.3 y §5; reglas 3, 4 y 5). En el fixture de la pantalla (láminas A a F), al cierre de dic-26 (`meses[0]`):
 * A 1,8 (quiebre), D 5,5 (sano), B ∞ (exceso), E 99 (exceso), C «—» (fuera) y F 0,12 (quiebre) → 2 + 2 de 5 = 80 %.
 */

const P = { banda_quiebre: 2, banda_min: 4, banda_max: 8 };
const conImi = (imis: Imi[]): LineaCalculada[] =>
  imis.map((imi, i) => ({ lamina_id: `l${i}`, grupo: "hombre", imi: [imi], venta_siguiente: 1, completa: true, llega: [0] }) as unknown as LineaCalculada);
const ROLES: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];

describe("bordes de las bandas (regla 3)", () => {
  const cuenta = (imi: Imi) => resumenDeCalculadas(conImi([imi, 5]), 0, P, "2026-12");
  it("1.99 cuenta; 2 no; 3.9 («bajo») no; 8 no; 8.01 sí; ∞ («sin venta») sí", () => {
    expect(cuenta(1.99)).toMatchObject({ quiebre: 1, exceso: 0, lineas: 2, pct: 50 });
    expect(cuenta(2)).toMatchObject({ quiebre: 0, exceso: 0, lineas: 2, pct: 0 });
    expect(cuenta(3.9)).toMatchObject({ quiebre: 0, exceso: 0, pct: 0 });
    expect(cuenta(8)).toMatchObject({ quiebre: 0, exceso: 0, pct: 0 });
    expect(cuenta(8.01)).toMatchObject({ quiebre: 0, exceso: 1, pct: 50 });
    expect(cuenta("inf")).toMatchObject({ quiebre: 0, exceso: 1, pct: 50 });
  });

  it("`null` («—») sale del denominador; sin ninguna con IMI, no hay resumen", () => {
    expect(resumenDeCalculadas(conImi([1, null, null, 5]), 0, P, "2026-12")).toMatchObject({ lineas: 2, quiebre: 1, pct: 50 });
    expect(resumenDeCalculadas(conImi([null, null]), 0, P, "2026-12")).toBeNull();
    expect(resumenDeCalculadas([], 0, P, "2026-12")).toBeNull();
  });

  it("umbrales de los parámetros, no fijos", () => {
    const r = resumenDeCalculadas(conImi([2.5, 7]), 0, { banda_quiebre: 3, banda_min: 4, banda_max: 6 }, "2026-12");
    expect(r).toMatchObject({ quiebre: 1, exceso: 1, pct: 100, banda_quiebre: 3, banda_max: 6 });
    expect(desgloseDescuadre(r!)).toBe("1 con poco stock (IMI < 3) · 1 con exceso (IMI > 6), de 2 con IMI al cierre de dic-26");
  });
});

describe("resumenDescuadre sobre la respuesta de la API", () => {
  it("admin: `meses[0]`, llegadas por defecto; igual a Quiebre + Exceso de la fila Total de la tarjeta en su estado inicial", () => {
    const api = apiPantalla();
    const r = resumenDescuadre(api, "admin")!;
    expect(r).toMatchObject({ mes: "2026-12", quiebre: 2, exceso: 2, lineas: 5, pct: 80 });
    const t = indicador([...calcularLineas(api, api.parametros.llegadas === "firmes_y_posibles").values()], 0, api.parametros).total;
    expect(r.quiebre + r.exceso).toBe(t.conteo.quiebre + t.conteo.exceso);
    expect(r.pct).toBeCloseTo((t.pct.quiebre ?? 0) + (t.pct.exceso ?? 0), 9);
    expect(desgloseDescuadre(r)).toBe("2 con poco stock (IMI < 2) · 2 con exceso (IMI > 8), de 5 con IMI al cierre de dic-26");
  });

  it("usa `meses[0]` aunque la URL traiga otro mes (la firma no recibe filtros; feb-27 daría 100 %)", () => {
    const api = apiPantalla();
    const feb = indicador([...calcularLineas(api, true).values()], 2, api.parametros).total;
    expect(feb.conteo.quiebre + feb.conteo.exceso).toBe(feb.lineas);
    expect(resumenDescuadre(api, "admin")!.pct).toBe(80);
    expect(resumenDescuadre.length).toBe(2);
  });

  it("comprador: solo sus líneas `mia`; gerente con «Mis GM» (mis_gm): todas; admin y planner: todas (regla 4)", () => {
    const api = apiPantalla({ mias: ["a", "d"] });
    expect(api.mis_gm).toBe(true);
    expect(resumenDescuadre(api, "comprador")).toMatchObject({ quiebre: 1, exceso: 0, lineas: 2, pct: 50 });
    for (const rol of ["gerente_compras", "admin", "planner"] as const) expect(resumenDescuadre(api, rol), rol).toMatchObject({ lineas: 5, pct: 80 });
    expect(ROLES.filter(cuentaSoloSusLineasEnInicio)).toEqual(["comprador"]);
    expect(lineasDeDescuadre("comprador", api.lineas).map((l) => l.lamina_id).sort()).toEqual(["a", "d"]);
  });

  it("comprador sin combinaciones (ninguna `mia`): sin resumen; con solo líneas sanas: 0 → «Ninguna…»", () => {
    expect(resumenDescuadre(apiPantalla(), "comprador")).toBeNull();
    const sanas = resumenDescuadre(apiPantalla({ mias: ["d"] }), "comprador")!;
    expect(sanas).toMatchObject({ pct: 0, quiebre: 0, exceso: 0, lineas: 1 });
    expect(textoDescuadre(sanas.pct)).toBe("Ninguna de tus líneas está fuera de rangos aceptables");
  });

  it("sin dato fiable, `null` (regla 5): sin corrida, sin láminas, sin proyección, sin meses o T = 0", () => {
    expect(resumenDescuadre(apiPantalla({ extra: { estado: "sin_corrida" } }), "admin")).toBeNull();
    expect(resumenDescuadre(apiPantalla({ extra: { estado: "sin_laminas", lineas: [] } }), "admin")).toBeNull();
    expect(resumenDescuadre(apiPantalla({ extra: { proyeccion: null } }), "admin")).toBeNull();
    expect(resumenDescuadre(apiPantalla({ extra: { meses: [] } }), "admin")).toBeNull();
    expect(resumenDescuadre(apiPantalla({ extra: { lineas: [] } }), "admin")).toBeNull();
  });
});

describe("formato de X", () => {
  it("entero redondeado; «menos del 1%»; «más del 99%»; 100 %; y 0 → «Ninguna…» (nunca «0%»)", () => {
    expect(textoDescuadre(0.4)).toBe("Tienes menos del 1% de tus líneas fuera de rangos aceptables");
    expect(textoDescuadre(99.6)).toBe("Tienes más del 99% de tus líneas fuera de rangos aceptables");
    expect(textoDescuadre(22.7)).toBe("Tienes el 23% de tus líneas fuera de rangos aceptables");
    expect(textoDescuadre(100)).toBe("Tienes el 100% de tus líneas fuera de rangos aceptables");
    expect(textoDescuadre(1)).toBe("Tienes el 1% de tus líneas fuera de rangos aceptables");
    expect(textoDescuadre(0)).toBe("Ninguna de tus líneas está fuera de rangos aceptables");
    expect(cifraDescuadre(0)).toBeNull();
    for (const x of [0.01, 0.4, 0.99, 50, 99.01, 99.99]) expect(cifraDescuadre(x)!.cifra, String(x)).not.toBe("0%");
  });

  it("la palabra vive en una constante (respuesta de Javier, 2026-12-13)", () => {
    expect(PALABRA_DESCUADRE).toEqual({ plural: "fuera de rangos aceptables", singular: "fuera de rangos aceptables" });
  });
});
