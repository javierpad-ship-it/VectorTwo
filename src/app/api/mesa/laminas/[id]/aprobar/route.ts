import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { aprobarCuerpoSchema } from "@/lib/mesa/esquemas";
import { aprobarLamina } from "@/lib/mesa/servicio";
import { actorDe, laminaDeRuta, type ParamsLamina } from "@/lib/mesa/rutas";

/**
 * Aprueba una lámina (`requirePlanner`): fuente del cierre y de `Y+1`, ajustes, mix y lo que vio la pantalla (`visto`). El servidor recalcula y
 * congela la foto. `201` con `LaminaDetalleApi`; `400` (`fuente_requerida`, `apertura_requerida`, `valor_manual_requerido`, `nota_requerida`,
 * `mix_invalido`, `tienda_no_editable`, `valor_invalido`); `404`; `409 fuentes_cambiaron` (con `actuales`), `luis_no_elegible`, `lamina_cambio`,
 * `sin_corrida` o `anio_solo_lectura`; `503 lectura_lenta`.
 */
export async function POST(request: NextRequest, { params }: ParamsLamina) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const lamina = await laminaDeRuta(params);
  if (lamina.respuesta) return lamina.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, aprobarCuerpoSchema);
  if (respuesta) return respuesta;
  const r = await aprobarLamina(lamina.id, datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data, 201);
}
