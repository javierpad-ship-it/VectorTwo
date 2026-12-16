import { describe, expect, it } from "vitest";
import { BANDAS_IMI } from "@/lib/cobertura/calculo";
import { CLASE_BANDA, GLIFO_BANDA, claseCeldaImi, glifoCeldaImi, lecturaCeldaImi, textoImi } from "@/components/inicio/vista-cobertura";

/**
 * UX 10 · A2 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §4.1, decisión 497): glifo y lectura de la banda por celda. Puras.
 * R1 (glifo según la banda), R2 en su parte pura (lectura) y R3 (los colores de Inicio no cambian).
 */
const P = { banda_quiebre: 2, banda_min: 4, banda_max: 8 };

describe("R1 · glifo según la banda (valor real, decisión 480)", () => {
  it("la tabla de glifos: quiebre ▼▼, bajo ▼, sano nada, exceso ▲", () => {
    expect(GLIFO_BANDA).toEqual({ quiebre: "▼▼", bajo: "▼", sano: "", exceso: "▲" });
    // U+25BC y U+25B2 sin selector de variación (no tienen presentación de emoji).
    for (const g of Object.values(GLIFO_BANDA)) expect(g).not.toMatch(/️/);
  });

  it("bordes con los parámetros por defecto", () => {
    expect(glifoCeldaImi(1.99, P)).toBe("▼▼");
    expect(textoImi(1.99)).toBe("2.0");
    expect(glifoCeldaImi(2, P)).toBe("▼");
    expect(glifoCeldaImi(3.99, P)).toBe("▼");
    expect(glifoCeldaImi(4, P)).toBe("");
    expect(glifoCeldaImi(8, P)).toBe("");
    expect(glifoCeldaImi(8.01, P)).toBe("▲");
    expect(textoImi(8.01)).toBe("8.0");
    expect(glifoCeldaImi("inf", P)).toBe("▲");
    expect(textoImi("inf")).toBe("sin venta");
    expect(glifoCeldaImi(120, P)).toBe("▲");
    expect(textoImi(120)).toBe("99+");
    expect(glifoCeldaImi(null, P)).toBe("");
  });

  it("el «2.0» rojo (1,99) y el «2.0» ámbar (2,00) se distinguen por el glifo", () => {
    expect(textoImi(1.99)).toBe(textoImi(2));
    expect(glifoCeldaImi(1.99, P)).not.toBe(glifoCeldaImi(2, P));
  });

  it("sigue los parámetros (sin umbrales copiados)", () => {
    const otro = { banda_quiebre: 1, banda_min: 3, banda_max: 6 };
    expect([0.9, 1, 2.9, 3, 6, 6.1].map((x) => glifoCeldaImi(x, otro))).toEqual(["▼▼", "▼", "▼", "", "", "▲"]);
  });
});

describe("R2 · lectura de la celda", () => {
  it("el nombre de la banda o «sin IMI»", () => {
    expect(lecturaCeldaImi(1, P)).toBe("Quiebre");
    expect(lecturaCeldaImi(3, P)).toBe("Bajo");
    expect(lecturaCeldaImi(6, P)).toBe("Sano");
    expect(lecturaCeldaImi(9, P)).toBe("Exceso");
    expect(lecturaCeldaImi("inf", P)).toBe("Exceso");
    expect(lecturaCeldaImi(null, P)).toBe("sin IMI");
  });
});

describe("R3 · los colores de Inicio no cambian (el azul del exceso es de UX 11)", () => {
  it("CLASE_BANDA y claseCeldaImi como en 0.35.4", () => {
    expect(CLASE_BANDA.quiebre).toBe("bg-quiebre-suave text-quiebre");
    expect(CLASE_BANDA.bajo).toBe("bg-aviso-suave text-aviso");
    expect(CLASE_BANDA.sano).toBe("bg-exito-suave text-exito");
    expect(CLASE_BANDA.exceso).toContain("text-quiebre");
    expect(CLASE_BANDA.exceso).toContain("shadow-[inset_3px_0_0_var(--color-quiebre)]");
    expect(claseCeldaImi(null, P)).toBe("");
    for (const b of BANDAS_IMI) expect(CLASE_BANDA[b]).not.toContain("marca");
  });
});
