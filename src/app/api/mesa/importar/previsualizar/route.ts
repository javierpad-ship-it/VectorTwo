import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { importarSchema } from "@/lib/mesa/esquemas";
import { previsualizarImportacion } from "@/lib/mesa/servicio-importar";

/**
 * Vista previa de la importación del prototipo (`requireAdmin`): qué láminas se crean, cuáles no se resuelven, plan de Luis, decisiones,
 * usuarios a asignar y la `huella_previa` que exige importar. No escribe nada. `200` con `VistaPreviaImportacionApi`; `400`;
 * `409 destino_invalido`, `anio_solo_lectura` (archivo de un año pasado), `anio_distinto` (de un año futuro) o `sin_mes`; `503 lectura_lenta`.
 */
export async function POST(request: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, importarSchema);
  if (respuesta) return respuesta;
  const r = await previsualizarImportacion(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
