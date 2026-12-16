import { MAX_PASSWORD, MENSAJE_CLAVE_IGUAL, MENSAJE_MAX_PASSWORD, MIN_PASSWORD } from "./esquemas";

/**
 * Validación en pantalla de las contraseñas, pura (sin React). La comparten el diálogo «Cambiar contraseña» de Usuarios (admin, sobre otra
 * persona) y «Mi cuenta» (la propia). SEG 1 (§4.1) la trajo aquí desde `src/app/(app)/usuarios/clave-nueva.ts` para compartirla. Los
 * mismos límites que la API (`MIN_PASSWORD` 8 y `MAX_PASSWORD` 72), que vuelve a validar todo.
 */

export const MENSAJE_MIN_PASSWORD = `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`;
export const MENSAJE_NO_COINCIDEN = "Las dos contraseñas no coinciden.";
export const MENSAJE_FALTA_ACTUAL = "Escribe tu contraseña actual.";

/** El problema de largo de una contraseña nueva (mínimo y máximo de la API), o `null`. */
export function problemaLargoClave(clave: string): string | null {
  if (clave.length < MIN_PASSWORD) return MENSAJE_MIN_PASSWORD;
  if (clave.length > MAX_PASSWORD) return MENSAJE_MAX_PASSWORD;
  return null;
}

/**
 * Diálogo de Usuarios: el largo de la contraseña nueva y las dos copias iguales. Devuelve el mensaje del primer problema, o `null` si se puede
 * enviar.
 */
export function validarClaveNueva(clave: string, repetida: string): string | null {
  return problemaLargoClave(clave) ?? (clave !== repetida ? MENSAJE_NO_COINCIDEN : null);
}

/** Los dos campos del diálogo de Usuarios, cada uno con su mensaje (UX 10 · A5: el error va bajo el campo que lo tiene). */
export function erroresClaveNueva(clave: string, repetida: string): { clave?: string; repetida?: string } {
  const largo = problemaLargoClave(clave);
  if (largo) return { clave: largo };
  return clave !== repetida ? { repetida: MENSAJE_NO_COINCIDEN } : {};
}

/**
 * Cuerpo del `PATCH /api/usuarios/[id]` del diálogo «Cambiar contraseña»: **solo** `{ password }` (SEG 1 §3.5.2, I4). Juntarla con nombre, rol
 * o estado responde `400 clave_sola`.
 */
export function cuerpoCambioClave(clave: string): { password: string } {
  return { password: clave };
}

export type CamposClavePropia = { actual: string; nueva: string; repetida: string };
export type CampoClavePropia = keyof CamposClavePropia;
export type ErroresClavePropia = Partial<Record<CampoClavePropia, string>>;

/**
 * «Mi cuenta» (SEG 1 §4.1): la actual obligatoria (y como mucho 72), la nueva entre 8 y 72 y distinta de la actual, y las dos copias iguales.
 * Un mensaje por campo, para pintarlo bajo el suyo.
 */
export function erroresClavePropia(f: CamposClavePropia): ErroresClavePropia {
  const errores: ErroresClavePropia = {};
  if (f.actual === "") errores.actual = MENSAJE_FALTA_ACTUAL;
  else if (f.actual.length > MAX_PASSWORD) errores.actual = MENSAJE_MAX_PASSWORD;
  const largo = problemaLargoClave(f.nueva);
  if (largo) errores.nueva = largo;
  else if (f.actual !== "" && f.nueva === f.actual) errores.nueva = MENSAJE_CLAVE_IGUAL;
  if (!errores.nueva && f.repetida !== f.nueva) errores.repetida = MENSAJE_NO_COINCIDEN;
  return errores;
}

/** Cuerpo del `POST /api/cuenta/clave` (estricto: solo estas dos claves). */
export function cuerpoClavePropia(f: CamposClavePropia): { clave_actual: string; clave_nueva: string } {
  return { clave_actual: f.actual, clave_nueva: f.nueva };
}

/** Dónde va un error de `POST /api/cuenta/clave`: bajo un campo, o en un `Alert` encima del formulario. */
export type DestinoErrorClavePropia = { campo: "actual" | "nueva" } | { campo: null };

/**
 * `400 clave_actual_incorrecta` va bajo la actual; `400 clave_debil` (débil o filtrada) y `400 misma_clave`, bajo la nueva. Todo lo demás
 * (`400` sin código, `409 reautenticacion_requerida`, `429 demasiadas_solicitudes`, `401 sesion_vencida`, `403 origen_no_permitido`, `500`,
 * sin conexión) va al `Alert`, con el texto del servidor.
 */
export function destinoErrorClavePropia(codigo: string | null): DestinoErrorClavePropia {
  if (codigo === "clave_actual_incorrecta") return { campo: "actual" };
  if (codigo === "clave_debil" || codigo === "misma_clave") return { campo: "nueva" };
  return { campo: null };
}
