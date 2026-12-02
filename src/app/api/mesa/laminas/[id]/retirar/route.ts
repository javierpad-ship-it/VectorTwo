import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { retirarCuerpoSchema } from "@/lib/mesa/esquemas";
import { retirarAprobacion } from "@/lib/mesa/servicio";
import { actorDe, laminaDeRuta, type ParamsLamina } from "@/lib/mesa/rutas";

/**
 * Retira la aprobación vigente de una lámina (`requirePlanner`) con una nota obligatoria. `201` con `LaminaDetalleApi`; `400` (`nota_requerida` con
 * menos de 10 caracteres, o cuerpo inválido); `404`;
 * `409 sin_aprobacion`, `lamina_cambio` o `anio_solo_lectura`.
 */
export async function POST(request: NextRequest, { params }: ParamsLamina) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const lamina = await laminaDeRuta(params);
  if (lamina.respuesta) return lamina.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, retirarCuerpoSchema);
  if (respuesta) return respuesta;
  const r = await retirarAprobacion(lamina.id, datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data, 201);
}
