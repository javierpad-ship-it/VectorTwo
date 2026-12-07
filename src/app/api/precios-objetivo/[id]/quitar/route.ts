import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { quitarPrecioObjetivoSchema } from "@/lib/precios-objetivo/esquemas";
import { PRECIO_NO_ENCONTRADO, actorDe, quitarPrecio } from "@/lib/precios-objetivo/servicio";

type Params = { params: Promise<{ id: string }> };

/**
 * Quita una definición (`requirePlanner`): queda inactiva con sus valores y vuelve a «Sin definir»; se reactiva con [Definir]. Se permite
 * también fuera de vigencia. `404 no_encontrado` (también con un id mal formado); `409 precio_cambio`; `409 ya_quitado`.
 */
export async function POST(request: NextRequest, { params }: Params) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { id, respuesta: respuestaId } = await idDeRuta(params, PRECIO_NO_ENCONTRADO);
  if (respuestaId) return respuestaId;
  const { datos, respuesta } = await leerCuerpo(request, quitarPrecioObjetivoSchema);
  if (respuesta) return respuesta;
  const r = await quitarPrecio(supabaseAdmin(), id, datos.revision, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
