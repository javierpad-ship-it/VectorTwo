import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { simularEscrituraSchema } from "@/lib/mesa/esquemas";
import { actorDe } from "@/lib/mesa/rutas";
import { simularEscritura } from "@/lib/mesa/servicio-simular";

/**
 * Vista previa de la escritura de la mesa en una proyección en trabajo (`requirePlanner`, 07j E2 §3.2). Sin escribir nada.
 *
 * Cuerpo: `{ proyeccion_id, laminas: "pendientes" | lamina_id[] (1..250), incluir_deriva?: lamina_id[] (0..250, sin repetidos; por defecto []) }`.
 *   - `laminas`: `"pendientes"` (todas las aprobadas) o una lista; siempre incluye las ya escritas en esa proyección («no cambió nada», §5.8).
 *   - `incluir_deriva`: láminas en «Deriva» (escritas con la aprobación vigente y cambiadas después en Por línea) que quien escribe marcó para
 *     reescribirlas: van a `tandas` con sus GML con cambios. Lo puede marcar un planner; si la lámina tiene cifras fijadas a mano por OTRA persona
 *     sigue saliendo `omitida_manual_ajeno` para un planner ([D4], solo un admin las sobrescribe). Un id que no está en «Deriva» no cambia nada.
 *     La pantalla debe mandar la MISMA lista en cada tanda de `POST /api/mesa/escritura`.
 *
 * `200 PlanEscrituraApi`: por lámina `clase` (`nueva`, `cambiada`, `sin_cambios`, `adoptable`, `deriva`, `rechazada`; una lámina con los dos años
 * en [D7] y nunca escrita sale `adoptable`, para registrarla con «Adoptar»), `rechazo` (`lamina_desactualizada` si su composición de hoy no es la de
 * la aprobación vigente, `lamina_por_resolver`, `vector2_cambio`, `sin_filas`, `bloques_distintos`, `sin_aprobacion`) y `bloques[].fija_vigente`
 * (la base de `Y+1` se fija en su vigente porque [D7] no la escribe pero `Y` sí). `tandas` respetan ≤ 300 registros, ≤ 60 láminas y ≤ 200 GML.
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
