import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner, requireUser } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { guardarParametrosNecesidadesSchema } from "@/lib/necesidades/esquemas";
import { actorDe, conCodigoInvalido, guardarParametrosNecesidades, leerParametrosNecesidades } from "@/lib/necesidades/servicio";

export const dynamic = "force-dynamic";

/**
 * `GET /api/necesidades/parametros` (`requireUser`): los predeterminados vigentes y las últimas 20 versiones, de la más nueva a la más vieja.
 * El autor (`usuario_nombre`) solo viaja a admin, planner y gerente de compras: el comprador ve qué cambió y cuándo, no quién.
 */
export async function GET() {
  const { rol, response } = await requireUser();
  if (response) return response;

  const r = await leerParametrosNecesidades(supabaseAdmin(), rol);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * `PUT /api/necesidades/parametros` (`requirePlanner`: admin, planner y gerente de compras). Guarda la versión siguiente con
 * `guardar_parametros_necesidades`. Respuestas: 200 `{ vigente, accion: "guardada" | "sin_cambios" }`; 409 `parametros_cambiaron` con
 * `detalle.version` si otra persona guardó antes; 400 `parametros_invalidos`; 413 y 415 de `leerCuerpo`. El actor sale de la sesión.
 */
export async function PUT(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, guardarParametrosNecesidadesSchema);
  if (respuesta) return conCodigoInvalido(respuesta);
  const r = await guardarParametrosNecesidades(supabaseAdmin(), datos, actorDe(perfil), rol);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
