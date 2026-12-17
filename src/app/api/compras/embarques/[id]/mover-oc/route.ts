import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { leerConsulta } from "@/lib/intercompany/rutas";
import { moverOcSchemaPara, previsualizarQuerySchema } from "@/lib/compras/agrupadores/esquemas";
import { moverOc, usuarioDe } from "@/lib/compras/agrupadores/servicio";

/**
 * `POST /api/compras/embarques/[id]/mover-oc` (`requireUser`, los cuatro roles; ficha 08m §3.3): lleva una o varias OCs ENTERAS (todo lo
 * pendiente de sus asignaciones activas en este embarque, en cualquier paquete) a otro embarque planificado o en tránsito, y a uno de sus
 * paquetes si se elige. Causa y motivo obligatorios. `?previsualizar=1` devuelve la `VistaMoverOcApi` sin escribir; al aplicar, la
 * `huella_plan` de la vista previa es obligatoria siempre (sin ella o distinta, `409 plan_cambio`). `400` también si el destino es el mismo
 * embarque; `404` `no_encontrado` o `no_pertenece`; `409` `embarque_no_editable`, `sin_pendientes`, `max_entregas`, `reparto_sin_vector`,
 * `demasiadas_asignaciones`, `agrupador_cambio`, `compra_cambio`, `plan_cambio`, `paquete_de_otro_embarque`. Responde
 * `RespuestaMovimientoApi` (el origen y, en `embarques_tocados`, el destino).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos ese embarque.");
  if (t.respuesta) return t.respuesta;
  const q = leerConsulta(request, previsualizarQuerySchema);
  if (q.respuesta) return q.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, moverOcSchemaPara(t.id));
  if (respuesta) return respuesta;
  const r = await moverOc(supabaseAdmin(), usuarioDe(perfil, rol), t.id, datos, { previsualizar: q.datos.previsualizar });
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
