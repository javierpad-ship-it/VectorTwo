import { describe, expect, it } from "vitest";
import { MENSAJE_AUTH_INESPERADO, describirErrorAuth, traducirErrorAuth } from "@/lib/usuarios/errores-auth";

describe("describirErrorAuth (M-9: sin mensajes crudos de Auth)", () => {
  it("usuario duplicado", () => {
    expect(describirErrorAuth({ message: "A user with this email address has already been registered", code: "email_exists" })).toEqual({
      status: 409,
      mensaje: "Ya existe un usuario con ese correo.",
    });
    expect(describirErrorAuth({ message: "User already registered" }).status).toBe(409);
  });

  it("clave débil, sin repetir el texto de Auth", () => {
    const r = describirErrorAuth({ message: "Password should contain at least one character of each: abc, ABC, 123", code: "weak_password" });
    expect(r).toEqual({ status: 400, mensaje: "La contraseña no cumple los requisitos.", codigo: "clave_debil" });
  });

  it("usuario inexistente", () => {
    expect(describirErrorAuth({ message: "User not found", code: "user_not_found" })).toEqual({ status: 404, mensaje: "Usuario no encontrado." });
  });

  it("cualquier otro error es genérico y no filtra el detalle", () => {
    const crudo = "failed to connect to host=db.internal.example user=supabase_auth_admin: connection refused";
    const r = describirErrorAuth({ message: crudo, status: 500 });
    expect(r).toEqual({ status: 500, mensaje: MENSAJE_AUTH_INESPERADO });
    expect(r.mensaje).not.toContain("internal");
  });
});

describe("SEG 1 (§3.5): tres casos nuevos, antes de la rama que busca «password» en el texto", () => {
  it("reauthentication_needed → 409 reautenticacion_requerida, no «La contraseña no cumple los requisitos»", () => {
    const r = describirErrorAuth({ message: "Password update requires reauthentication", code: "reauthentication_needed", status: 400 });
    expect(r).toEqual({
      status: 409,
      mensaje: "Para cambiar la contraseña, el sistema de usuarios pide una verificación extra que Vector2 no usa. Avisa al administrador.",
      codigo: "reautenticacion_requerida",
    });
    expect(r.mensaje).not.toBe("La contraseña no cumple los requisitos.");
  });

  it("same_password → 400 «tiene que ser distinta de la actual»", () => {
    const r = describirErrorAuth({ message: "New password should be different from the old password.", code: "same_password", status: 422 });
    expect(r).toEqual({ status: 400, mensaje: "La contraseña nueva tiene que ser distinta de la actual.", codigo: "misma_clave" });
  });

  it("over_request_rate_limit o estado 429 → 429", () => {
    const esperado = { status: 429, mensaje: "Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.", codigo: "demasiadas_solicitudes" };
    expect(describirErrorAuth({ message: "Request rate limit reached", code: "over_request_rate_limit" })).toEqual(esperado);
    expect(describirErrorAuth({ message: "Too many password attempts", status: 429 })).toEqual(esperado);
  });

  it("sesión ausente o vencida → 401", () => {
    expect(describirErrorAuth({ message: "Auth session missing!", name: "AuthSessionMissingError", status: 400 }).status).toBe(401);
    expect(describirErrorAuth({ message: "Session not found", code: "session_not_found", status: 403 }).status).toBe(401);
  });

  it("traducirErrorAuth manda el código en la respuesta", async () => {
    const r = traducirErrorAuth({ message: "x", code: "reauthentication_needed" }, "prueba");
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: expect.any(String), codigo: "reautenticacion_requerida" });
  });
});
