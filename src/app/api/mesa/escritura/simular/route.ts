import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { simularEscrituraSchema } from "@/lib/mesa/esquemas";
import { actorDe } from "@/lib/mesa/rutas";
import { simularEscritura } from "@/lib/mesa/servicio-simular";

/**
 * Vista previa de la escritura de la mesa en una proyección en trabajo (`requirePlanner`, 07j E2 §3.2). `laminas`: `"pendientes"` (todas las
 * aprobadas) o una lista; siempre incluye las ya escritas en esa proyección («no cambió nada», §5.8). Sin escribir nada. `200 PlanEscrituraApi`;
 * `404` proyección; `409 proyeccion_no_editable` o `datos_cambiaron` (sin calcular); `503 lectura_lenta`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, simularEscrituraSchema);
  if (respuesta) return respuesta;
  const r = await simularEscritura(datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
