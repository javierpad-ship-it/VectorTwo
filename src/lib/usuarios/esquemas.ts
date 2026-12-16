import { z } from "zod";
import { ROLES } from "@/lib/auth/roles";
import { ACCIONES_USUARIO } from "./eventos";
import { LIMITE_HISTORIAL_DEFECTO, LIMITE_HISTORIAL_MAXIMO } from "./historial";

/** Largo mínimo de una contraseña nueva. Sigue en 8 por decisión de Javier (SEG 1 §12, respuesta 1): no se sube. */
export const MIN_PASSWORD = 8;
/** Tope de bcrypt en GoTrue (SEG 1, M6). GoTrue cuenta bytes: 72 caracteres con tildes pueden pasarse, y entonces Auth responde 400. */
export const MAX_PASSWORD = 72;

export const MENSAJE_MAX_PASSWORD = `La contraseña puede tener como máximo ${MAX_PASSWORD} caracteres.`;
export const MENSAJE_CLAVE_SOLA = "La contraseña se cambia sola, sin otros cambios en la misma solicitud.";
export const MENSAJE_CLAVE_IGUAL = "La contraseña nueva tiene que ser distinta de la actual.";

/** Toda contraseña nueva: crear, editar (admin) y «Mi cuenta». Entre `MIN_PASSWORD` y `MAX_PASSWORD` caracteres (R16). */
const password = z
  .string()
  .min(MIN_PASSWORD, `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`)
  .max(MAX_PASSWORD, MENSAJE_MAX_PASSWORD);

export const crearUsuarioSchema = z.object({
  email: z.email("Correo inválido.").transform((v) => v.trim().toLowerCase()),
  password,
  nombre: z.string().trim().max(120).optional().nullable(),
  rol: z.enum(ROLES),
});

/**
 * Cuerpo del PATCH de un usuario, todos opcionales (se actualiza solo lo que llega). SIN la regla «la contraseña va sola»: la ruta la aplica
 * después con `claveMezclada` para responder `400 clave_sola` con su código (un `refine` de zod solo da el texto). La forma completa, con
 * esa regla, es `editarUsuarioSchema`.
 */
export const editarUsuarioBaseSchema = z
  .object({
    nombre: z.string().trim().max(120).nullable(),
    rol: z.enum(ROLES),
    activo: z.boolean(),
    password,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "No hay nada que actualizar." });

/** `true` si el PATCH junta la contraseña con nombre, rol o estado (SEG 1, I4: la contraseña va sola). */
export function claveMezclada(v: { password?: string; nombre?: string | null; rol?: string; activo?: boolean }): boolean {
  return v.password !== undefined && (v.nombre !== undefined || v.rol !== undefined || v.activo !== undefined);
}

/** El PATCH completo: además, la contraseña va sola (R7). La ruta usa la base y `claveMezclada` para dar el código `clave_sola`. */
export const editarUsuarioSchema = editarUsuarioBaseSchema.refine((v) => !claveMezclada(v), { message: MENSAJE_CLAVE_SOLA });

const estricto = {
  error: (iss: { code?: string; keys?: string[] }) =>
    iss.code === "unrecognized_keys" ? `Dato desconocido: la petición lleva un campo que no existe (${(iss.keys ?? []).join(", ")}).` : undefined,
};

/**
 * `POST /api/cuenta/clave` (SEG 1 §3.6): la contraseña actual (1 a 72) y la nueva (8 a 72), distintas. Estricto: una clave de más (como un
 * `cerrar_otras`) responde 400.
 */
export const cambiarClavePropiaSchema = z
  .strictObject(
    {
      clave_actual: z.string().min(1, "Escribe tu contraseña actual.").max(MAX_PASSWORD, MENSAJE_MAX_PASSWORD),
      clave_nueva: password,
    },
    estricto
  )
  .refine((v) => v.clave_nueva !== v.clave_actual, { message: MENSAJE_CLAVE_IGUAL });

export type CrearUsuario = z.infer<typeof crearUsuarioSchema>;
export type EditarUsuario = z.infer<typeof editarUsuarioSchema>;
export type CambiarClavePropia = z.infer<typeof cambiarClavePropiaSchema>;

/** `GET /api/usuarios/eventos` (SEG 1 §3.5.5): filtros, cursor (`antes`, id del último evento visto) y tamaño de página (1 a 200, 50). */
export const historialQuerySchema = z.strictObject(
  {
    objetivo: z.uuid("El usuario del filtro no es válido.").optional(),
    accion: z.enum(ACCIONES_USUARIO, "La acción del filtro no es válida.").optional(),
    antes: z.uuid("El punto del historial no es válido.").optional(),
    limite: z.coerce
      .number("El límite debe ser un número.")
      .int("El límite debe ser un número entero.")
      .min(1, "El límite debe ser al menos 1.")
      .max(LIMITE_HISTORIAL_MAXIMO, `El límite puede ser como máximo ${LIMITE_HISTORIAL_MAXIMO}.`)
      .default(LIMITE_HISTORIAL_DEFECTO),
  },
  estricto
);

export type HistorialQuery = z.infer<typeof historialQuerySchema>;
