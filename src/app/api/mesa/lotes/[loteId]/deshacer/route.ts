import type { NextRequest } from "next/server";
import { z } from "zod";
import { requirePlanner } from "@/lib/auth/guard";
import { errorConCodigo, leerCuerpo, ok } from "@/lib/api/respuestas";
import { deshacerSchema } from "@/lib/mesa/esquemas";
import { actorDe } from "@/lib/mesa/rutas";
import { deshacerLote } from "@/lib/mesa/servicio-escribir";

/**
 * «Deshacer» una ESCRITURA de la mesa (`requirePlanner`, 07j E2 §3.2; tras la QA final): el lote nombrado y todas las tandas de su misma confirmación
 * (`confirmacion_id`) que sigan sin deshacer, de la más reciente a la más antigua, cada una con su lote `revertir_mesa` (`restaurarDecision` sobre lo
 * que sigue con ese `decision_lote_id`; lo cambiado después queda `cambiada_despues`). `simular: true` → `200 { simulado, tandas, registros,
 * cambiadas_despues, filas_inactivas, tiendas }` sin escribir. `201 { tipo, tandas, repetido, resumen, lotes }` (o `200` si ya se aplicó con ese
 * `lote_id`; al reanudar un deshacer cortado, `tandas` y `lotes` cuentan también las tandas ya deshechas de la escritura); `404` lote; `409
 * no_revertible`, `escritura_posterior_sin_deshacer` (otra escritura posterior sin deshacer volvió a escribir alguna de sus láminas: `laminas`; se
 * deshace primero la más reciente), `proyeccion_no_editable`, `calculo_en_curso`, `datos_cambiaron`, `cambio_concurrente`, `lote_ajeno`,
 * `conflicto_reintentar` (si falla una tanda después de deshacer otras, el mensaje dice cuántas se deshicieron, con `tandas_deshechas` y `tandas`);
 * `503 lectura_lenta` sin cupo en el semáforo de la escritura.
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
