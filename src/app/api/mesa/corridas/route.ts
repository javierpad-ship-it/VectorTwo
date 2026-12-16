import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { corridaSchema } from "@/lib/mesa/esquemas";
import { crearCorrida } from "@/lib/mesa/servicio";
import { actorDe } from "@/lib/mesa/rutas";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

/**
 * Recalcula Claudio (`requirePlanner`) con el último mes publicado: con los parámetros vigentes cualquiera de los dos roles; con otros, solo admin
 * (`403 parametros_solo_admin`, [D8]). `201` con `CorridaApi` (o `200` con `repetida: true` si ya había una igual); `400`; `409 sin_mes`,
 * `anio_solo_lectura`, `ventana_incompleta`, `mes_faltante` (con `meses`), `sin_venta` o `calculo_en_curso`; `503 lectura_lenta`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;
  const freno = frenoDeFrecuencia("recalculo", perfil.id);
  if (freno) return freno;

  const { datos, respuesta } = await leerCuerpo(request, corridaSchema);
  if (respuesta) return respuesta;
  const r = await crearCorrida(datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data.corrida, r.data.status);
}
