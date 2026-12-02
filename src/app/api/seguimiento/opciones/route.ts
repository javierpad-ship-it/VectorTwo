import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerOpciones } from "@/lib/seguimiento/servicio";

/**
 * Opciones del seguimiento mensual (`requirePlanner`: admin y planner; el comprador no ve Planificación): `k'`, la referencia por defecto (la cerrada
 * que usa Compras, siempre en la lista) y las otras cerradas o archivadas elegibles. No lee venta. `409 sin_mes`.
 */
export async function GET() {
  const { response } = await requirePlanner();
  if (response) return response;

  const r = await leerOpciones();
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
