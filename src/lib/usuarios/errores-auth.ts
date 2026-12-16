import type { NextResponse } from "next/server";
import { error, errorConCodigo } from "@/lib/api/respuestas";

/**
 * Traducción de errores de Supabase Auth a mensajes de pantalla. El texto
 * crudo de Auth (`err.message`) puede nombrar proveedores, parámetros o
 * políticas internas y nunca viaja al cliente: solo se reconocen los casos
 * que el administrador puede corregir; el resto es un mensaje genérico y el
 * detalle va a `console.error`.
 *
 * `describirErrorAuth` es pura (probada en tests/usuarios.errores-auth.test.ts);
 * `traducirErrorAuth` la envuelve en la respuesta HTTP y registra el error.
 */

export type ErrorAuth = { message: string; code?: string; status?: number; name?: string };
export type DescripcionErrorAuth = { status: number; mensaje: string; codigo?: string };

export const MENSAJE_AUTH_INESPERADO = "No se pudo completar la operación con el sistema de usuarios. Inténtalo de nuevo.";
export const MENSAJE_REAUTENTICACION =
  "Para cambiar la contraseña, el sistema de usuarios pide una verificación extra que Vector2 no usa. Avisa al administrador.";
export const MENSAJE_MISMA_CLAVE = "La contraseña nueva tiene que ser distinta de la actual.";
export const MENSAJE_AUTH_LIMITADO = "Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.";
export const MENSAJE_SESION_VENCIDA = "Tu sesión venció. Vuelve a entrar e inténtalo de nuevo.";

/** Códigos de GoTrue de una sesión ausente o vencida (el `updateUser` de «Mi cuenta» con el token de la petición). */
const CODIGOS_SESION = new Set(["session_not_found", "session_expired", "bad_jwt", "no_authorization", "refresh_token_not_found"]);

export function describirErrorAuth(err: ErrorAuth): DescripcionErrorAuth {
  const codigo = (err.code ?? "").toLowerCase();
  const m = err.message.toLowerCase();
  if (codigo === "email_exists" || codigo === "user_already_exists" || (m.includes("already") && (m.includes("registered") || m.includes("exists")))) {
    return { status: 409, mensaje: "Ya existe un usuario con ese correo." };
  }
  // SEG 1 (§3.5): estos tres van ANTES de buscar `password` en el texto, que los confundiría con «no cumple los requisitos».
  if (codigo === "reauthentication_needed" || codigo === "reauthentication_not_valid") {
    return { status: 409, mensaje: MENSAJE_REAUTENTICACION, codigo: "reautenticacion_requerida" };
  }
  if (codigo === "same_password") {
    return { status: 400, mensaje: MENSAJE_MISMA_CLAVE, codigo: "misma_clave" };
  }
  if (codigo === "over_request_rate_limit" || err.status === 429) {
    return { status: 429, mensaje: MENSAJE_AUTH_LIMITADO, codigo: "demasiadas_solicitudes" };
  }
  if (CODIGOS_SESION.has(codigo) || err.name === "AuthSessionMissingError") {
    return { status: 401, mensaje: MENSAJE_SESION_VENCIDA, codigo: "sesion_vencida" };
  }
  if (codigo === "weak_password" || m.includes("password")) {
    return { status: 400, mensaje: "La contraseña no cumple los requisitos.", codigo: "clave_debil" };
  }
  if (codigo === "user_not_found" || (m.includes("user") && m.includes("not found"))) {
    return { status: 404, mensaje: "Usuario no encontrado." };
  }
  return { status: 500, mensaje: MENSAJE_AUTH_INESPERADO };
}

/** Respuesta HTTP para un error de Auth; el detalle va solo al log del servidor. */
export function traducirErrorAuth(err: ErrorAuth, accion: string): NextResponse {
  const { status, mensaje, codigo } = describirErrorAuth(err);
  if (status === 500) console.error(`[auth] ${accion}:`, { code: err.code, status: err.status, message: err.message });
  return codigo ? errorConCodigo(mensaje, status, codigo) : error(mensaje, status);
}
