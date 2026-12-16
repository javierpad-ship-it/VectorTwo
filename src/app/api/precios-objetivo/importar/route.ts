import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { importarPreciosObjetivoSchema } from "@/lib/precios-objetivo/esquemas";
import { actorDe, importarPrecios } from "@/lib/precios-objetivo/servicio";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

/**
 * Importa precios objetivo desde el Excel (`requirePlanner`). `previsualizar` clasifica cada fila (§4.2) y no escribe; `aplicar` vuelve a
 * planificar, exige 0 errores (`400`) y la misma huella que la vista previa (`409 precios_cambiaron`) y escribe todo o nada con
 * `importar_precios_objetivo` (`409 precios_cambiaron` / `combinacion_no_vigente` con `claves`). `413` si el cuerpo pasa de 6 MB.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;
  const freno = frenoDeFrecuencia("importacion", perfil.id);
  if (freno) return freno;

  const { datos, respuesta } = await leerCuerpo(request, importarPreciosObjetivoSchema);
  if (respuesta) return respuesta;
  const r = await importarPrecios(supabaseAdmin(), datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
