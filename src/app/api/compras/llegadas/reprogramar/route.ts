import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { leerConsulta } from "@/lib/intercompany/rutas";
import { previsualizarQuerySchema } from "@/lib/compras/agrupadores/esquemas";
import { reprogramarLlegadaSchema } from "@/lib/compras/agrupadores/llegadas-esquemas";
import { reprogramarLlegada, usuarioDe } from "@/lib/compras/agrupadores/servicio";

/**
 * `POST /api/compras/llegadas/reprogramar` (`requireUser`: los tres roles reprograman, como hoy las fechas; ficha 08e §4.2): pasa lo vencido
 * de un embarque, un paquete o una compra sin embarque a un mes posterior a `k'`, con motivo y causa. Con `?previsualizar=1`: `PlanFechasApi`
 * (embarque y paquete) o `VistaReprogramarCompraApi` (compra). Sin ella: `RespuestaReprogramarLlegadaApi`. `409`: `sigue_vencida`,
 * `periodo_cambio`, `plan_cambio`, `sin_vencido`, `agrupador_cambio`, `compra_cambio`, `embarque_no_editable`, `embarque_con_recepciones`,
 * `asignacion_con_recepciones`, `no_editable`, `llegada_antes_de_compra`, `excede_entrega`, `max_entregas`, `reparto_sin_vector`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const q = leerConsulta(request, previsualizarQuerySchema);
  if (q.respuesta) return q.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, reprogramarLlegadaSchema);
  if (respuesta) return respuesta;
  const r = await reprogramarLlegada(supabaseAdmin(), usuarioDe(perfil, rol), datos, { previsualizar: q.datos.previsualizar });
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
