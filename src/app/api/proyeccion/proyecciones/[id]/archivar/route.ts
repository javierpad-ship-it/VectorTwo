import { requirePlanner } from "@/lib/auth/guard";
import { errorConCodigo } from "@/lib/api/respuestas";
import { MENSAJES_VIVA } from "@/lib/proyeccion/viva-reglas";

/**
 * 07k §3.2 (R7): «Archivar» se retiró (`requirePlanner`, `POST`): archivar la viva la dejaría como una archivada sin foto y Compras se quedaría
 * sin proyección. Responde siempre `410 retirada`.
 */
export async function POST() {
  const { response } = await requirePlanner();
  if (response) return response;

  return errorConCodigo(MENSAJES_VIVA.retirada, 410, "retirada");
}
