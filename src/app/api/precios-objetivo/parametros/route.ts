import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner, requireUser } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { guardarParametrosSchema } from "@/lib/precios-objetivo/esquemas";
import { actorDe, guardarParametros, leerParametros } from "@/lib/precios-objetivo/servicio";

/** Parámetros teóricos (`requireUser`: los tres roles): la vigente, todas las versiones (la más reciente primero) y los proveedores activos sin país. */
export async function GET() {
  const { response } = await requireUser();
  if (response) return response;

  const r = await leerParametros(supabaseAdmin());
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * Guarda una versión nueva de parámetros (`requirePlanner`). `201` si guarda; `200` con `accion: sin_cambios` si los ocho valores, ya
 * redondeados, son los de la vigente (la nota sola no crea versión). `400` validación; `409 parametros_cambiaron` si `base_version` ya no es la vigente.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, guardarParametrosSchema);
  if (respuesta) return respuesta;
  const r = await guardarParametros(supabaseAdmin(), datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data, r.data.accion === "guardada" ? 201 : 200);
}
