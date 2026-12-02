import type { NextRequest } from "next/server";
import { z } from "zod";
import { requirePlanner } from "@/lib/auth/guard";
import { errorConCodigo, leerCuerpo, ok } from "@/lib/api/respuestas";
import { deshacerSchema } from "@/lib/mesa/esquemas";
import { actorDe } from "@/lib/mesa/rutas";
import { deshacerLote } from "@/lib/mesa/servicio-escribir";

/**
 * «Deshacer» un lote `mesa` entero (`requirePlanner`, 07j E2 §3.2): lote `revertir_mesa` con `restaurarDecision` sobre lo que sigue con ese
 * `decision_lote_id`; lo cambiado después queda `cambiada_despues`. `simular: true` → `200 { simulado, registros, cambiadas_despues, filas_inactivas, tiendas }`
 * sin escribir. `201` (o `200` si el `lote_id` ya se aplicó); `404` lote; `409 no_revertible`, `proyeccion_no_editable`, `calculo_en_curso`,
 * `datos_cambiaron`, `cambio_concurrente`, `lote_ajeno`, `conflicto_reintentar`.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ loteId: string }> }) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { loteId } = await params;
  if (!z.uuid().safeParse(loteId).success) return errorConCodigo("Ese lote no existe.", 404, "lote_no_encontrado");
  const { datos, respuesta } = await leerCuerpo(request, deshacerSchema);
  if (respuesta) return respuesta;
  const r = await deshacerLote(loteId.toLowerCase(), datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data.resultado, r.data.status);
}
