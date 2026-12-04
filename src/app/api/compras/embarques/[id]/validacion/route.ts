import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { leerConsulta } from "@/lib/intercompany/rutas";
import { quitarValidacionQuerySchema, validarEmbarqueSchema } from "@/lib/compras/agrupadores/esquemas";
import { quitarValidacion, usuarioDe, validarEmbarque } from "@/lib/compras/agrupadores/servicio";

const NO_ENCONTRADO = "No encontramos ese embarque.";

/**
 * `POST /api/compras/embarques/[id]/validacion` (`requirePlanner`: solo admin y planner validan; ficha 08f §4.3): `{ revision, huella, nota? }`
 * con la `revision` del embarque y la huella de contenido (`ingreso.huella`) que se vieron. Valida el embarque contra «Por recibir» (o vuelve
 * a validarlo: la anterior queda `reemplazada`). `404 no_encontrado`; `409`: `agrupador_cambio` (revisión), `validacion_cambio` (el contenido
 * cambió desde que se vio), `no_editable` (cancelado), `conflicto_reintentar`. Respuesta `{ embarque }` con el detalle.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const t = await idDeRuta(params, NO_ENCONTRADO);
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, validarEmbarqueSchema);
  if (respuesta) return respuesta;
  const r = await validarEmbarque(supabaseAdmin(), usuarioDe(perfil, rol), t.id, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * `DELETE /api/compras/embarques/[id]/validacion?validacion=<uuid>` (`requirePlanner`; ficha 08f §4.3): quita la validación abierta indicada
 * (también en un embarque cancelado). Sin cuerpo. `400` si falta o no es válido el id; `404 no_encontrado`; `409`: `sin_validacion` (ya no
 * tiene una abierta), `validacion_cambio` (alguien revalidó o quitó antes). Respuesta `{ embarque }` con el detalle.
 */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const t = await idDeRuta(params, NO_ENCONTRADO);
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = leerConsulta(request, quitarValidacionQuerySchema);
  if (respuesta) return respuesta;
  const r = await quitarValidacion(supabaseAdmin(), usuarioDe(perfil, rol), t.id, datos.validacion);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
