import { describe, expect, it } from "vitest";
import {
  MAX_PASSWORD,
  MENSAJE_CLAVE_SOLA,
  MIN_PASSWORD,
  cambiarClavePropiaSchema,
  claveMezclada,
  crearUsuarioSchema,
  editarUsuarioBaseSchema,
  editarUsuarioSchema,
  historialQuerySchema,
} from "@/lib/usuarios/esquemas";

/** SEG 1 (R7 y R16, decisión 509): contraseñas entre 8 y 72, la contraseña del PATCH va sola y «Mi cuenta» es estricto. */

const clave = (n: number) => "a".repeat(n);
const UUID = "00000000-0000-4000-8000-000000000001";

describe("R16: toda contraseña nueva tiene entre 8 (MIN_PASSWORD, sin cambios) y 72 caracteres", () => {
  it("MIN_PASSWORD sigue en 8 y el tope es 72", () => {
    expect(MIN_PASSWORD).toBe(8);
    expect(MAX_PASSWORD).toBe(72);
  });

  it("crear", () => {
    const base = { email: "a@ejemplo.test", rol: "planner" };
    expect(crearUsuarioSchema.safeParse({ ...base, password: clave(7) }).success).toBe(false);
    expect(crearUsuarioSchema.safeParse({ ...base, password: clave(8) }).success).toBe(true);
    expect(crearUsuarioSchema.safeParse({ ...base, password: clave(72) }).success).toBe(true);
    const largo = crearUsuarioSchema.safeParse({ ...base, password: clave(73) });
    expect(largo.success).toBe(false);
    expect(largo.error?.issues[0].message).toBe("La contraseña puede tener como máximo 72 caracteres.");
  });

  it("editar", () => {
    expect(editarUsuarioSchema.safeParse({ password: clave(7) }).success).toBe(false);
    expect(editarUsuarioSchema.safeParse({ password: clave(8) }).success).toBe(true);
    expect(editarUsuarioSchema.safeParse({ password: clave(72) }).success).toBe(true);
    expect(editarUsuarioSchema.safeParse({ password: clave(73) }).success).toBe(false);
  });

  it("Mi cuenta: clave_nueva de 8 a 72 y clave_actual de 1 a 72", () => {
    const ok = (actual: string, nueva: string) => cambiarClavePropiaSchema.safeParse({ clave_actual: actual, clave_nueva: nueva }).success;
    expect(ok("x", clave(8))).toBe(true);
    expect(ok("x", clave(72))).toBe(true);
    expect(ok("x", clave(7))).toBe(false);
    expect(ok("x", clave(73))).toBe(false);
    expect(ok("", clave(8))).toBe(false);
    expect(ok(clave(72), "b".repeat(8))).toBe(true);
    expect(ok(clave(73), "b".repeat(8))).toBe(false);
  });
});

describe("R7: la contraseña del PATCH va sola", () => {
  it.each([{ rol: "planner" }, { nombre: "Ana" }, { nombre: null }, { activo: false }])("password con %o → clave_sola", (otro) => {
    const cuerpo = { password: clave(10), ...otro };
    expect(claveMezclada(cuerpo)).toBe(true);
    const r = editarUsuarioSchema.safeParse(cuerpo);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe(MENSAJE_CLAVE_SOLA);
    // La base (la que usa la ruta) no la frena: la ruta responde 400 con el código `clave_sola`.
    expect(editarUsuarioBaseSchema.safeParse(cuerpo).success).toBe(true);
  });

  it("password sola, o los otros sin password, pasan", () => {
    expect(claveMezclada({ password: clave(10) })).toBe(false);
    expect(claveMezclada({ rol: "planner", activo: false, nombre: "x" })).toBe(false);
    expect(editarUsuarioSchema.safeParse({ password: clave(10) }).success).toBe(true);
    expect(editarUsuarioSchema.safeParse({ rol: "planner", activo: false }).success).toBe(true);
    expect(editarUsuarioSchema.safeParse({}).success).toBe(false);
  });
});

describe("Mi cuenta: estricto y la nueva distinta de la actual", () => {
  it("una clave de más (cerrar_otras) → error en castellano", () => {
    const r = cambiarClavePropiaSchema.safeParse({ clave_actual: "x", clave_nueva: clave(8), cerrar_otras: true });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toContain("cerrar_otras");
    expect(r.error?.issues[0].message).toMatch(/^Dato desconocido/);
  });

  it("la nueva igual a la actual → «tiene que ser distinta»", () => {
    const r = cambiarClavePropiaSchema.safeParse({ clave_actual: clave(9), clave_nueva: clave(9) });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe("La contraseña nueva tiene que ser distinta de la actual.");
  });
});

describe("historialQuerySchema", () => {
  it("por defecto limite 50; acepta filtros y cursor", () => {
    expect(historialQuerySchema.parse({})).toEqual({ limite: 50 });
    expect(historialQuerySchema.parse({ objetivo: UUID, accion: "cambiar_rol", antes: UUID, limite: "200" })).toEqual({
      objetivo: UUID,
      accion: "cambiar_rol",
      antes: UUID,
      limite: 200,
    });
  });

  it("rechaza límite fuera de 1..200, acción desconocida, uuid inválido y parámetros de más", () => {
    for (const q of [{ limite: "0" }, { limite: "201" }, { limite: "1.5" }, { accion: "cerrar_sesiones" }, { objetivo: "x" }, { antes: "x" }, { otra: "1" }]) {
      expect(historialQuerySchema.safeParse(q).success, JSON.stringify(q)).toBe(false);
    }
  });
});
