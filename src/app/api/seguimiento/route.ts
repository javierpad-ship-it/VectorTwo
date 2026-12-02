import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { seguimientoQuerySchema } from "@/lib/seguimiento/esquemas";
import { leerSeguimiento } from "@/lib/seguimiento/servicio";

/**
 * El seguimiento mensual de una referencia (`requirePlanner`). Solo lectura. `400`; `404 referencia_no_encontrada` o `segmento_no_encontrado`;
 * `409 sin_mes`, `sin_referencia` o `referencia_no_elegible`; `503 lectura_lenta` con `Retry-After`.
 */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsultaDireccion(request, seguimientoQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerSeguimiento(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
