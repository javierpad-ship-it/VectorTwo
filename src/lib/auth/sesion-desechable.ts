import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

/**
 * SEG 1 (§3.6.1, decisión 509): comprobar la contraseña actual en el servidor antes de que «Mi cuenta» la cambie.
 *
 * Usa un cliente DESECHABLE de `@supabase/supabase-js` (`persistSession: false`, sin refresco ni lectura de la URL): no toca cookies ni el
 * cliente de sesión de la petición. Si la contraseña es buena, la sesión de prueba que abre `signInWithPassword` se revoca enseguida con
 * `signOut({ scope: "local" })` del mismo cliente (auth-js la revoca en el servidor con su propio token, solo esa). Si la revocación falla, se
 * deja en el log sin correo y se sigue: el `updateUser` del paso siguiente cierra todas las sesiones de la persona salvo la de la petición.
 *
 * Es la única función del módulo: no hay `cerrarTodasLasSesiones` (descartado en la ficha, §3.5.3).
 */

export type ResultadoVerificacion = "ok" | "incorrecta" | "limitado" | "error";

type ErrorDeAuth = { code?: string; status?: number; message: string };

/** Lo que significa el error de `signInWithPassword`. Pura (la prueban los tests). */
export function clasificarErrorVerificacion(err: ErrorDeAuth): Exclude<ResultadoVerificacion, "ok"> {
  if (err.code === "over_request_rate_limit" || err.status === 429) return "limitado";
  if (err.code === "invalid_credentials" || /invalid login credentials/i.test(err.message)) return "incorrecta";
  return "error";
}

export async function verificarClave(email: string, clave: string): Promise<ResultadoVerificacion> {
  const desechable = createClient(supabaseUrl(), supabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  let resultado: Awaited<ReturnType<typeof desechable.auth.signInWithPassword>>;
  try {
    resultado = await desechable.auth.signInWithPassword({ email, password: clave });
  } catch (e) {
    console.error("[cuenta] verificar la clave actual: fallo inesperado", { tipo: e instanceof Error ? e.name : typeof e });
    return "error";
  }

  if (resultado.error) {
    const motivo = clasificarErrorVerificacion(resultado.error);
    if (motivo === "error") console.error("[cuenta] verificar la clave actual:", { code: resultado.error.code, status: resultado.error.status });
    return motivo;
  }

  try {
    const { error: errSalir } = await desechable.auth.signOut({ scope: "local" });
    if (errSalir) console.error("[cuenta] no se pudo revocar la sesión de verificación", { code: errSalir.code, status: errSalir.status });
  } catch (e) {
    console.error("[cuenta] no se pudo revocar la sesión de verificación", { tipo: e instanceof Error ? e.name : typeof e });
  }
  return "ok";
}
