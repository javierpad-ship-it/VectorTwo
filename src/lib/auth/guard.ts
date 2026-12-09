import "server-only";
import { cache } from "react";
import type { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Tables } from "@/lib/supabase/database.types";
import { error } from "@/lib/api/respuestas";
import { esAdmin, normalizarRol, puedeEditarMaestros, puedeVerUsuarios, type Rol, type RolPlanificacion } from "./roles";

/**
 * Guards de los route handlers. Todos devuelven o bien el contexto del
 * usuario, o bien la respuesta HTTP con la que hay que cortar la petición:
 *
 *   const { perfil, response } = await requireAdmin();
 *   if (response) return response;
 */

export type Contexto<R extends Rol = Rol> = { user: User; perfil: Tables<"perfiles">; rol: R };

/** `R` es el rol que el guard garantiza: `requirePlanner` lo estrecha a `RolPlanificacion` y `requireAdmin` al rol admin. */
type Resultado<R extends Rol = Rol> =
  | (Contexto<R> & { response: null })
  | { user: null; perfil: null; rol: null; response: NextResponse };

function rechazo(mensaje: string, status: number): { user: null; perfil: null; rol: null; response: NextResponse } {
  return { user: null, perfil: null, rol: null, response: error(mensaje, status) };
}

/** Sesión válida + perfil activo. Base de todos los demás guards. */
export async function requireUser(): Promise<Resultado> {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return rechazo("No autenticado.", 401);

  const { data: perfil } = await supabaseAdmin()
    .from("perfiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!perfil) return rechazo("Tu usuario no tiene perfil en el sistema.", 403);
  if (!perfil.activo) return rechazo("Tu usuario está desactivado.", 403);

  return { user, perfil, rol: normalizarRol(perfil.rol), response: null };
}

/** Admin, planner o gerente de compras: quienes pueden escribir maestros y planificación (`puedeEditarMaestros`, decisión 275). */
export async function requirePlanner(): Promise<Resultado<RolPlanificacion>> {
  const r = await requireUser();
  if (r.response) return r;
  const { rol } = r;
  if (!puedeEditarMaestros(rol)) return rechazo("Tu rol es de solo lectura.", 403);
  return { ...r, rol };
}

/** Admin o gerente de compras: solo para leer usuarios (`GET /api/usuarios`, decisión 277). Escribir usuarios sigue con `requireAdmin`. */
export async function requireVerUsuarios(): Promise<Resultado> {
  const r = await requireUser();
  if (r.response) return r;
  if (!puedeVerUsuarios(r.rol)) return rechazo("Tu rol no puede ver usuarios.", 403);
  return r;
}

/** Solo admin: administración de usuarios y maestros raíz. */
export async function requireAdmin(): Promise<Resultado<"admin">> {
  const r = await requireUser();
  if (r.response) return r;
  const { rol } = r;
  if (!esAdmin(rol)) return rechazo("Requiere permisos de administrador.", 403);
  return { ...r, rol };
}

/**
 * Versión para Server Components (layouts/páginas), donde no se devuelve
 * una respuesta HTTP sino que se decide qué renderizar.
 *
 * UX 6 (§3.2.3, decisión 454): envuelta en `cache()` de React, así el layout de `(app)` y la página comparten **una** lectura (`getUser` y
 * `perfiles`) por petición en vez de dos. `cache()` vive dentro de una sola pasada de pintado: no se comparte entre peticiones ni entre
 * usuarios. Si la consulta a `perfiles` falla, **lanza** (sin datos del usuario en el texto): así sale la pantalla de error con «Reintentar»
 * en vez de «Tu usuario no está dado de alta», que sería falso. Los guards de la API (`requireUser` y los demás) no se envuelven.
 */
export const perfilActual = cache(async (): Promise<
  | { estado: "sin_sesion" }
  | { estado: "sin_perfil"; email: string }
  | { estado: "inactivo"; email: string }
  | { estado: "ok"; perfil: Tables<"perfiles">; rol: Rol }
> => {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { estado: "sin_sesion" };

  const { data: perfil, error: errorPerfil } = await supabaseAdmin()
    .from("perfiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (errorPerfil) throw new Error("No se pudo leer el perfil");
  if (!perfil) return { estado: "sin_perfil", email: user.email ?? "" };
  if (!perfil.activo) return { estado: "inactivo", email: perfil.email };
  return { estado: "ok", perfil, rol: normalizarRol(perfil.rol) };
});
