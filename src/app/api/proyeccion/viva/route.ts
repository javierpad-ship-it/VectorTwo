import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerProyeccionViva } from "@/lib/proyeccion/servicio-viva";

/**
 * 07k §3.2 (`requirePlanner`, solo lectura): la proyección viva con su salud (cinco chips que no bloquean nada), su foto de referencia de
 * `(año, k')`, los cambios desde esa foto, el último evento y `k'`. `404 sin_viva` antes del paso de los datos. Mientras se calcula,
 * `calculando = true` y `salud = []`.
 */
export async function GET() {
  const { response } = await requirePlanner();
  if (response) return response;

  const r = await leerProyeccionViva();
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
