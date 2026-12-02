import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerResumen } from "@/lib/seguimiento/servicio";

/**
 * El resumen de la referencia por defecto en «red» para los avisos de Proyección e Inicio (`requirePlanner`). Nunca `5xx` por la venta: si la lectura
 * no entra, `{ estado: "no_disponible" }` con `200`.
 */
export async function GET() {
  const { response } = await requirePlanner();
  if (response) return response;

  const r = await leerResumen();
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
