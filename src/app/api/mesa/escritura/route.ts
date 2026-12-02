import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { escribirSchema } from "@/lib/mesa/esquemas";
import { actorDe } from "@/lib/mesa/rutas";
import { escribirTanda } from "@/lib/mesa/servicio-escribir";

/**
 * Escribe UNA tanda de la mesa en la proyección en trabajo (`requirePlanner`, 07j E2 §3.2 y §5.7): un lote `mesa` por tanda, todos con el mismo
 * `confirmacion_id`. Sobrescribir cifras fijadas a mano por otra persona (`sobrescribir_manual = 'todas'` en una lámina con filas ajenas) es de
 * admin: un planner recibe `403 manual_ajeno_requiere_admin` (el servicio lo decide tras ver las filas; la base lo repite con MD009).
 * Cuerpo (`escribirSchema`): `{ confirmacion_id, lote_id, proyeccion_id, huella_simulacion, laminas: [{ lamina_id, decision_id, sobrescribir_manual }]
 * (≤ 60), gml_ids (≤ 200), huellas: [{ lamina_id, gml_id, huella }], incluir_deriva?: lamina_id[] (por defecto []), confirmo: true, nota }`. Una lámina
 * en «Deriva» solo se escribe si viene en `incluir_deriva` (si no, `409 simulacion_distinta`); una lámina cuya composición ya no es la de su
 * aprobación (`lamina_desactualizada`) no se escribe aunque se mande (`409 lamina_desactualizada`; la base lo repite con MD008). Si la tanda no
 * trae todos los GML con cambios de una lámina, su línea queda `escrita_parcial` (sigue pendiente hasta la tanda que la completa).
 * `201` con lo guardado (o `200` si el `lote_id` ya se aplicó con el mismo cuerpo). `409 proyeccion_no_editable`, `calculo_en_curso`,
 * `datos_cambiaron`, `simulacion_distinta`, `decision_no_vigente`, `lamina_desactualizada`, `manual_ajeno_sin_confirmar`, `filas_cambiaron`,
 * `cambio_concurrente`, `lote_ajeno`, `conflicto_reintentar`; `413 tanda_grande`; `503 lectura_lenta`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, escribirSchema);
  if (respuesta) return respuesta;
  const r = await escribirTanda(datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data.resultado, r.data.status);
}
