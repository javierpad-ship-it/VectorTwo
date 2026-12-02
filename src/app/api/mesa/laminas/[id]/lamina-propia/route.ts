import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { laminaPropiaSchema } from "@/lib/mesa/esquemas";
import { actorDe, laminaDeRuta, type ParamsLamina } from "@/lib/mesa/rutas";
import { darLaminaPropia } from "@/lib/mesa/servicio-composicion";

/**
 * «Darle lámina propia» a un GML de una «Otras líneas menores» (`requirePlanner`: admin y planner, decisión 171; ficha E1c §3.1, §5.3). `[id]` es
 * la «Otras». Crea la lámina con el id que le daría el catálogo (`slugLamina`), pendiente, y saca el GML de la «Otras» (que se desactiva si queda
 * vacía). Con el candado de la mesa.
 *
 * Cuerpo (`laminaPropiaSchema`): `{ anio: number, gml_id: uuid, version_vista: number (versión máxima de la «Otras» en el año), confirmo_ajustes?: boolean }`.
 * `201 { data: LaminaPropiaApi }`; `200 { data: LaminaPropiaApi }` con `ya_tenia: true` si el GML ya tiene su lámina propia (no escribe).
 * Errores: `400`, `401`, `403` (comprador), `404 lamina_no_encontrada`, `409 no_es_otras`, `gml_no_esta`, `gml_inactivo`, `otras_aprobada` (aprobada
 * en el año: retirar primero), `ajustes_sin_confirmar` (la «Otras» tiene versiones en el año y no llegó `confirmo_ajustes: true`), `lamina_cambio`
 * (con `version`), `anio_solo_lectura`, `calculo_en_curso`, `conflicto_reintentar`; `503 lectura_lenta`.
 */
export async function POST(request: NextRequest, { params }: ParamsLamina) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const lamina = await laminaDeRuta(params);
  if (lamina.respuesta) return lamina.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, laminaPropiaSchema);
  if (respuesta) return respuesta;
  const r = await darLaminaPropia(lamina.id, datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data.resultado, r.data.status);
}
