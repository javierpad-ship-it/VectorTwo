import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerEstadoInicialConViva } from "@/lib/proyeccion/servicio-viva";

/**
 * Estado inicial de la proyección anual (`requirePlanner`, solo lectura): los datos de M5 (meses, faltantes, curvas), los
 * prerrequisitos que bloquean o avisan, los bloques de tiendas de hoy, las proyecciones (sin las fotos, que tienen su lista) y los factores del
 * Niño. 07k: más `viva` (`ProyeccionVivaApi`, o `null` antes del paso a la proyección viva) y, desde E3, `cambio_de_anio` (`CambioDeAnioApi`:
 * `{ disponible, anio_nuevo, motivo, en_preparacion_id }`; disponible cuando el último mes publicado es del año siguiente al de la viva).
 */
export async function GET() {
  const { response } = await requirePlanner();
  if (response) return response;

  const r = await leerEstadoInicialConViva();
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
