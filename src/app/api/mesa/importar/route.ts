import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { importarSchema } from "@/lib/mesa/esquemas";
import { importarPrototipoMesa, previsualizarImportacion } from "@/lib/mesa/servicio-importar";
import { actorDe } from "@/lib/mesa/rutas";

/**
 * Importa el prototipo (`requireAdmin`): láminas, plan de Luis, la corrida del prototipo y sus decisiones, en una transacción. Exige la
 * `huella_previa` de la vista previa. Con `simular: true` devuelve la vista previa sin escribir. `201` con `ResultadoImportacionApi` (`200` si no
 * había nada nuevo); `400`; `409 vista_previa_distinta`, `usuarios_sin_perfil`, `destino_invalido`, `anio_solo_lectura` (archivo de un año pasado), `anio_distinto` (de un año futuro) o `sin_mes`;
 * `503 lectura_lenta`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requireAdmin();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, importarSchema);
  if (respuesta) return respuesta;
  if (datos.simular) {
    const v = await previsualizarImportacion(datos);
    if (v.respuesta) return v.respuesta;
    return ok(v.data);
  }
  const r = await importarPrototipoMesa(datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data.resultado, r.data.status);
}
