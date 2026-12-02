import { describe, expect, it } from "vitest";
import { MAX_CELDAS_AJUSTE, ajustesSchema, aprobarLaminaSchema, corridaSchema, editarLaminaSchema, parametrosMotorSchema, retirarSchema } from "@/lib/mesa/esquemas";
import { aniosSinHistoria, fusionarParametros, mesesFaltantes, mismosParametros, PARAMETROS_MOTOR_DEFECTO, parametrosMotorDe, textoHuellaCorrida, ventanaIncompleta } from "@/lib/mesa/motor";
import { clasificarTiendasMesa } from "@/lib/mesa/tiendas";
import { CD, K_PRIMA, T1, T2, T3, T4, T5, TIENDAS, Y } from "./mesa.fixture";

/** Ficha 07j §5.1.5 (R31, R32), bloques de tiendas (§5.1.2) y los cuerpos de §3.1. */

const meses = (desde: number, hasta: number, k = 12): string[] => {
  const o: string[] = [];
  for (let y = desde; y <= hasta; y++) for (let m = 1; m <= (y === hasta ? k : 12); m++) o.push(`${y}-${String(m).padStart(2, "0")}`);
  return o;
};

describe("R31 · huella y parámetros", () => {
  it("misma huella con los mismos parámetros en otro orden; otra con un parámetro distinto o con otras cargas", () => {
    const a = textoHuellaCorrida({ versionMotor: 1, parametros: PARAMETROS_MOTOR_DEFECTO, huellaCargas: "c", huellaMaestros: "m" });
    const reordenado = Object.fromEntries(Object.entries(PARAMETROS_MOTOR_DEFECTO).reverse()) as typeof PARAMETROS_MOTOR_DEFECTO;
    expect(textoHuellaCorrida({ versionMotor: 1, parametros: reordenado, huellaCargas: "c", huellaMaestros: "m" })).toBe(a);
    expect(textoHuellaCorrida({ versionMotor: 1, parametros: { ...PARAMETROS_MOTOR_DEFECTO, K: 400 }, huellaCargas: "c", huellaMaestros: "m" })).not.toBe(a);
    expect(textoHuellaCorrida({ versionMotor: 1, parametros: PARAMETROS_MOTOR_DEFECTO, huellaCargas: "otra", huellaMaestros: "m" })).not.toBe(a);
    expect(textoHuellaCorrida({ versionMotor: 2, parametros: PARAMETROS_MOTOR_DEFECTO, huellaCargas: "c", huellaMaestros: "m" })).not.toBe(a);
  });
  it("parámetros solo admin [D8]: pedir los vigentes no cuenta como cambio", () => {
    expect(mismosParametros(fusionarParametros(PARAMETROS_MOTOR_DEFECTO, { K: 500 }), PARAMETROS_MOTOR_DEFECTO)).toBe(true);
    expect(mismosParametros(fusionarParametros(PARAMETROS_MOTOR_DEFECTO, { K: 400 }), PARAMETROS_MOTOR_DEFECTO)).toBe(false);
    expect(mismosParametros(fusionarParametros(PARAMETROS_MOTOR_DEFECTO, undefined), PARAMETROS_MOTOR_DEFECTO)).toBe(true);
  });
  it("parámetros guardados incompletos: lo que falta, el defecto", () => {
    expect(parametrosMotorDe({ K: 10 })).toEqual({ ...PARAMETROS_MOTOR_DEFECTO, K: 10 });
    expect(parametrosMotorDe(null)).toEqual(PARAMETROS_MOTOR_DEFECTO);
  });
  it("esquema de parámetros: min < max y verano ordenado", () => {
    expect(parametrosMotorSchema.safeParse(PARAMETROS_MOTOR_DEFECTO).success).toBe(true);
    expect(parametrosMotorSchema.safeParse({ ...PARAMETROS_MOTOR_DEFECTO, ritmo_min: 7 }).success).toBe(false);
    expect(parametrosMotorSchema.safeParse({ ...PARAMETROS_MOTOR_DEFECTO, meses_verano: [6, 1] }).success).toBe(false);
  });
});

describe("R32 · meses publicados y ventanas", () => {
  it("mes_faltante desde enero de Y−1 hasta k'", () => {
    const todos = new Set(meses(Y - 3, Y, K_PRIMA));
    expect(mesesFaltantes(Y, K_PRIMA, todos)).toEqual([]);
    const sinMarzo = new Set([...todos].filter((m) => m !== `${Y - 1}-03`));
    expect(mesesFaltantes(Y, K_PRIMA, sinMarzo)).toEqual([`${Y - 1}-03`]);
    // Lo anterior a Y−1 no bloquea: sale como historia incompleta.
    const sinY3 = new Set([...todos].filter((m) => !m.startsWith(`${Y - 3}-`)));
    expect(mesesFaltantes(Y, K_PRIMA, sinY3)).toEqual([]);
    expect(aniosSinHistoria(Y, sinY3)).toEqual([Y - 3]);
  });
  it("ventana incompleta antes del mes de inicio del ritmo o del fin del verano", () => {
    expect(ventanaIncompleta(K_PRIMA, PARAMETROS_MOTOR_DEFECTO)).toBe(false);
    expect(ventanaIncompleta(5, PARAMETROS_MOTOR_DEFECTO)).toBe(true);
  });
});

describe("bloques de tiendas (§5.1.2)", () => {
  const t = clasificarTiendasMesa(TIENDAS, Y);
  it("antiguas, la nueva (R511) y la apertura (Benavides) aparte; el CD nunca", () => {
    expect(t.motor.map((x) => [x.codigo, x.tratamiento])).toEqual([["T1", "antigua"], ["T2", "antigua"], ["T3", "antigua"], ["T4", "nueva"]]);
    expect(t.tiendasPorAnio).toEqual({ cierre: [T1, T2, T3, T4], siguiente: [T1, T2, T3, T4], aperturas: [T5] });
    expect(t.bloquesEscritura).toMatchObject({ base_cierre: [T1, T2, T3], nuevas_cierre: [T4], aperturas_siguiente: [T5] });
    expect(t.motor.some((x) => x.id === CD)).toBe(false);
  });
  it("una tienda que cierra en Y entra al motor con cierra_en_y y no está en Y+1", () => {
    const c = clasificarTiendasMesa(TIENDAS.map((x) => (x.id === T2 ? { ...x, fecha_cierre: `${Y}-08-31` } : x)), Y);
    expect(c.motor.find((x) => x.id === T2)?.cierra_en_y).toBe(true);
    expect(c.tiendasPorAnio.siguiente).not.toContain(T2);
    expect(c.tiendasPorAnio.cierre).toContain(T2);
  });
  it("una tienda que cierra en Y+1 se muestra aparte y no suma en tiendas actuales de Y+1", () => {
    const c = clasificarTiendasMesa(TIENDAS.map((x) => (x.id === T3 ? { ...x, fecha_cierre: `${Y + 1}-04-30` } : x)), Y);
    expect(c.cierranSiguiente.map((x) => x.tienda_id)).toEqual([T3]);
    expect(c.tiendasPorAnio.siguiente).not.toContain(T3);
  });
});

describe("cuerpos (§3.1)", () => {
  const uuid = "00000000-0000-4000-8000-000000000001";
  it("corrida: año obligatorio, parámetros parciales", () => {
    expect(corridaSchema.safeParse({ anio: Y }).success).toBe(true);
    expect(corridaSchema.safeParse({ anio: Y, parametros: { K: 400 } }).success).toBe(true);
    expect(corridaSchema.safeParse({}).success).toBe(false);
    expect(corridaSchema.safeParse({ anio: Y, otra: 1 }).success).toBe(false);
  });
  it("ajustes: estado completo, ≤ MAX_CELDAS_AJUSTE celdas", () => {
    const base = { anio: Y, version_vista: 0, corrida_id: uuid, proyeccion_id: null, mix: {}, nota: null };
    expect(ajustesSchema.safeParse({ ...base, tiendas: { cierre: {}, siguiente: { [T1]: 1100 } } }).success).toBe(true);
    const muchas = Object.fromEntries(Array.from({ length: MAX_CELDAS_AJUSTE + 1 }, (_, i) => [`00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, 1]));
    expect(ajustesSchema.safeParse({ ...base, tiendas: { cierre: muchas, siguiente: {} } }).success).toBe(false);
  });
  it("aprobar: otra cifra exige valor y nota", () => {
    const visto = { cierre: { claudio: 1, vector2: null, luis: null }, siguiente: { claudio: 1, vector2: null, luis: null }, aperturas: {} };
    const base = { anio: Y, version_vista: 0, corrida_id: uuid, proyeccion_id: null, tiendas: { cierre: {}, siguiente: {} }, mix: {}, nota: null, visto };
    expect(aprobarLaminaSchema.safeParse({ ...base, cierre: { fuente: "claudio", valor_manual: null }, siguiente: { fuente: "claudio", valor_manual: null } }).success).toBe(true);
    expect(aprobarLaminaSchema.safeParse({ ...base, cierre: { fuente: "manual", valor_manual: null }, siguiente: { fuente: "claudio", valor_manual: null } }).success).toBe(false);
    expect(aprobarLaminaSchema.safeParse({ ...base, cierre: { fuente: "manual", valor_manual: 10 }, siguiente: { fuente: "claudio", valor_manual: null } }).success).toBe(false);
  });
  it("retirar exige nota de 10 caracteres; editar algo que cambiar", () => {
    expect(retirarSchema.safeParse({ anio: Y, version_vista: 3, nota: "corta" }).success).toBe(false);
    expect(retirarSchema.safeParse({ anio: Y, version_vista: 3, nota: "Se rehace con Luis" }).success).toBe(true);
    expect(editarLaminaSchema.safeParse({}).success).toBe(false);
    expect(editarLaminaSchema.safeParse({ nota: "x" }).success).toBe(true);
  });
});
