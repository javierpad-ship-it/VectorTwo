import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/guard";
import { verificarClave } from "@/lib/auth/sesion-desechable";
import { error, errorConCodigo, leerCuerpo, ok } from "@/lib/api/respuestas";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";
import { cambiarClavePropiaSchema } from "@/lib/usuarios/esquemas";
import { MENSAJE_AUTH_INESPERADO, MENSAJE_AUTH_LIMITADO, traducirErrorAuth } from "@/lib/usuarios/errores-auth";
import { actorDeEvento, insertarEventosUsuario } from "@/lib/usuarios/registro-eventos";
import { MENSAJE_CLAVE_ACTUAL_INCORRECTA } from "@/lib/usuarios/textos-clave";
import type { ClaveCambiadaApi } from "@/lib/usuarios/tipos-api";

/**
 * SEG 1 (§3.6, D-02 parcial, decisión 509): «Mi cuenta», cambio de la propia contraseña. Cualquier rol (`requireUser`; registrada en
 * `ESCRITURAS_ABIERTAS_A_COMPRADOR`). Cuerpo `{ clave_actual, clave_nueva }` (estricto).
 *
 *   1. Guard (con el chequeo de origen) y freno `clave_propia`: 5 por 15 minutos por perfil (429 `demasiadas_solicitudes`).
 *   2. La contraseña actual se comprueba con un cliente DESECHABLE (`verificarClave`): si no es, `400 clave_actual_incorrecta`.
 *   3. El cambio va con la sesión de ESTA petición, `(await supabaseServer()).auth.updateUser({ password })`: GoTrue conserva la sesión de
 *      este equipo y cierra las demás de la persona (aceptado por Javier el 2026-12-16). Nunca `admin.updateUserById` (cerraría también la
 *      sesión en uso) ni `signOut`. Es el ÚNICO `.auth.updateUser(` de `src/` (prueba estática R6).
 *   4. Apenas Auth responde bien, el evento `cambiar_clave_propia` (actor = objetivo). Si no se puede escribir, se registra en el log y la
 *      respuesta sigue siendo de éxito.
 *
 * Respuesta `200 { data: { cambiada: true } }`.
 */
export async function POST(request: NextRequest) {
  const { user, perfil, rol, response } = await requireUser();
  if (response) return response;

  const freno = frenoDeFrecuencia("clave_propia", perfil.id);
  if (freno) return freno;

  const { datos, respuesta } = await leerCuerpo(request, cambiarClavePropiaSchema);
  if (respuesta) return respuesta;

  const verificacion = await verificarClave(user.email ?? perfil.email, datos.clave_actual);
  if (verificacion === "incorrecta") return errorConCodigo(MENSAJE_CLAVE_ACTUAL_INCORRECTA, 400, "clave_actual_incorrecta");
  if (verificacion === "limitado") return errorConCodigo(MENSAJE_AUTH_LIMITADO, 429, "demasiadas_solicitudes");
  if (verificacion === "error") return error(MENSAJE_AUTH_INESPERADO, 500);

  const sesion = await supabaseServer();
  const { error: errAuth } = await sesion.auth.updateUser({ password: datos.clave_nueva });
  if (errAuth) return traducirErrorAuth(errAuth, "cambiar la contraseña propia");

  await insertarEventosUsuario(supabaseAdmin(), [
    {
      solicitud_id: crypto.randomUUID(),
      accion: "cambiar_clave_propia",
      objetivo: { id: perfil.id, email: perfil.email },
      actor: actorDeEvento(perfil, rol),
    },
  ]);

  const salida: ClaveCambiadaApi = { cambiada: true };
  return ok(salida);
}
