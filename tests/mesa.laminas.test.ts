import { describe, expect, it } from "vitest";
import { avisosTamano, coberturaLaminas, coincideBusqueda, grupoPantallaDe, mezclaMundos, ordenarLista, umbralOtras } from "@/lib/mesa/laminas";
import { aviso, mesCorto, unicos } from "@/lib/mesa/avisos";
import type { LaminaResumenApi } from "@/lib/mesa/tipos-api";
import { G1, G5, GA, GB, Y } from "./mesa.fixture";

/** Ficha 07j §5.4 (R10, R11, cobertura y avisos de «Otras»). */

const resumen = (id: string, titulo: string, volumen: number, esOtras = false): LaminaResumenApi =>
  ({ id, titulo, orden_volumen: volumen, es_otras: esOtras, mundo: "Urbano", gml_nombres: ["Polos Alfa"] }) as unknown as LaminaResumenApi;

describe("grupos de pantalla (S2)", () => {
  it("H, M y los subgéneros infantiles; OTROS fuera", () => {
    expect(grupoPantallaDe("H")).toBe("hombre");
    expect(grupoPantallaDe(" m ")).toBe("mujer");
    expect(grupoPantallaDe("NINAS")).toBe("infantil");
    expect(grupoPantallaDe("OTROS")).toBeNull();
  });
});

describe("R10 · cobertura", () => {
  it("GML con venta sin lámina activa y GML en dos láminas", () => {
    const r = coberturaLaminas(
      [
        { lamina_id: "l1", gml_id: G1, activo: true },
        { lamina_id: "l2", gml_id: G1, activo: true },
        { lamina_id: "l3", gml_id: GA, activo: false },
      ],
      new Set([G1, GA, G5])
    );
    expect(r.sinLamina).toEqual([G5, GA].sort());
    expect(r.enDos).toEqual([G1]);
  });
});

describe("R11 · orden de la lista", () => {
  it("volumen de Y+1 de mayor a menor, «Otras» al final, luego título", () => {
    const l = ordenarLista([resumen("b", "Beta", 100), resumen("o", "Otras líneas", 9999, true), resumen("a", "Alfa", 100), resumen("c", "Casacas", 500)]);
    expect(l.map((x) => x.id)).toEqual(["c", "a", "b", "o"]);
  });
  it("búsqueda sin mayúsculas ni acentos, por título, mundo y GML", () => {
    expect(coincideBusqueda({ titulo: "Pijamas Niño", mundo: "Hogar", gml_nombres: [] }, "nino")).toBe(true);
    expect(coincideBusqueda({ titulo: "X", mundo: null, gml_nombres: ["Polos Alfa"] }, "alfa")).toBe(true);
    expect(coincideBusqueda({ titulo: "X", mundo: null, gml_nombres: [] }, "beta")).toBe(false);
    expect(coincideBusqueda({ titulo: "X", mundo: null, gml_nombres: [] }, undefined)).toBe(true);
  });
});

describe("mundos y tamaño (§5.4.2, §5.4.4)", () => {
  it("mezcla de mundos: solo propios activos; «Otras» nunca", () => {
    expect(mezclaMundos(false, [{ rol: "propio", mundo_id: "m1", activo: true }, { rol: "propio", mundo_id: "m2", activo: true }])).toBe(true);
    expect(mezclaMundos(false, [{ rol: "propio", mundo_id: "m1", activo: true }, { rol: "mal_clasificado", mundo_id: "m2", activo: true }])).toBe(false);
    expect(mezclaMundos(false, [{ rol: "propio", mundo_id: "m1", activo: true }, { rol: "propio", mundo_id: "m2", activo: false }])).toBe(false);
    expect(mezclaMundos(true, [{ rol: "propio", mundo_id: "m1", activo: true }, { rol: "propio", mundo_id: "m2", activo: true }])).toBe(false);
  });
  it("umbral por grupo y avisos de «Otras» y lámina chica", () => {
    const u = { adultos: 300, infantil: 500 };
    expect(umbralOtras("hombre", u)).toBe(300);
    expect(umbralOtras("infantil", u)).toBe(500);
    const venta = new Map([[GA, 400], [GB, 50]]);
    expect(avisosTamano({ esOtras: true, gml: [GA, GB], ventaAnterior: venta, umbral: 300 })).toEqual({ otras_gml_grande: [GA], lamina_chica: false });
    expect(avisosTamano({ esOtras: false, gml: [GB], ventaAnterior: venta, umbral: 300 })).toEqual({ otras_gml_grande: [], lamina_chica: true });
    expect(avisosTamano({ esOtras: false, gml: [GA, GB], ventaAnterior: venta, umbral: 300 }).lamina_chica).toBe(false);
  });
});

describe("avisos (§5.12)", () => {
  it("textos con el año del contexto, sin años fijos", () => {
    expect(aviso("crecimiento_alto", { anio: Y }).texto).toContain(String(Y + 1));
    expect(aviso("luis_no_consta_aperturas", { anio: Y, apertura: "T5 Tienda T5" }).texto).toContain("T5 Tienda T5");
    expect(aviso("mes_nuevo", { anio: Y }).nivel).toBe("atencion");
  });
  it("únicos por código y mes corto", () => {
    expect(unicos([aviso("lamina_chica", { anio: Y }), aviso("lamina_chica", { anio: Y })])).toHaveLength(1);
    expect(mesCorto(`${Y}-11`)).toBe(`nov-${String(Y).slice(2)}`);
  });
});
