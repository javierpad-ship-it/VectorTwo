import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { adoptarSchema } from "@/lib/mesa/esquemas";
import { actorDe } from "@/lib/mesa/rutas";
import { adoptarLaminas } from "@/lib/mesa/servicio-simular";

/**
 * Adopta láminas ya escritas a mano igual que lo aprobado (`requirePlanner`, 07j E2 §5.9): un lote `mesa` con solo líneas de lámina `adoptada`;
 * ningún registro cambia. `201` (o `200` si el `lote_id` ya se aplicó con el mismo cuerpo); `409 no_adoptable`, `simulacion_distinta`,
 * `decision_no_vigente`, `proyeccion_no_editable`, `datos_cambiaron`, `filas_cambiaron`, `lote_ajeno`, `conflicto_reintentar`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, adoptarSchema);
  if (respuesta) return respuesta;
  const r = await adoptarLaminas(datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data.resultado, r.data.status);
}
