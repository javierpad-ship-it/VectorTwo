import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { ajustesSchema } from "@/lib/mesa/esquemas";
import { guardarAjustes } from "@/lib/mesa/servicio";
import { actorDe, laminaDeRuta, type ParamsLamina } from "@/lib/mesa/rutas";

/**
 * Guarda los ajustes de una lámina (`requirePlanner`): el estado COMPLETO (tiendas, mix y eqmix), no un parche. Con `modo: "reaprobar"` vuelve a
 * aprobar con las fuentes de la aprobación vigente. `201` con `LaminaDetalleApi`; `400` (`tienda_no_editable`, `valor_invalido`, `mix_invalido`…);
 * `404 lamina_no_encontrada`; `409 lamina_cambio` (con `version`), `sin_corrida`, `sin_aprobacion` o `anio_solo_lectura`; `503 lectura_lenta`.
 */
export async function POST(request: NextRequest, { params }: ParamsLamina) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const lamina = await laminaDeRuta(params);
  if (lamina.respuesta) return lamina.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, ajustesSchema);
  if (respuesta) return respuesta;
  const r = await guardarAjustes(lamina.id, datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data, 201);
}
