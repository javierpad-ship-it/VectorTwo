import { requirePlanner } from "@/lib/auth/guard";
import { errorConCodigo } from "@/lib/api/respuestas";
import { MENSAJES_VIVA } from "@/lib/proyeccion/viva-reglas";

/**
 * 07k §3.2 (R7): «Cerrar» se retiró (`requirePlanner`, `POST`): la proyección viva es la que usa Compras y un momento se conserva con una
 * foto. Responde siempre `410 retirada`. El servicio `cerrarProyeccion` sigue existiendo para el histórico y las pruebas.
 */
export async function POST() {
  const { response } = await requirePlanner();
  if (response) return response;

  return errorConCodigo(MENSAJES_VIVA.retirada, 410, "retirada");
}
