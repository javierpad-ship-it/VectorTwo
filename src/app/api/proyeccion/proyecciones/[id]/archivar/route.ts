import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { archivarSchema } from "@/lib/proyeccion/esquemas";
import { archivarProyeccion } from "@/lib/proyeccion/servicio";
import { rechazoEnPreparacion } from "@/lib/proyeccion/en-preparacion";

type Params = { params: Promise<{ id: string }> };

/**
 * Archiva una proyección en trabajo o cerrada (`requirePlanner`, `POST`): queda de solo lectura. Cuerpo opcional
 * `{ confirmar_sin_cerrada?: boolean }`: archivar la cerrada de un año deja a Presupuesto (M8) sin proyección, así que sin
 * `true` responde `409 ultima_cerrada` con el aviso.
 *
 * 07k §3.2 (R7) · decisión de construcción: 410 solo con viva. Con la proyección viva responde `410 retirada` (archivar la viva la dejaría como
 * una archivada sin foto y Compras se quedaría sin proyección); antes del paso a la viva archiva como siempre. La regla vive en `archivarProyeccion`.
 */
export async function POST(request: NextRequest, { params }: Params) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { id, respuesta } = await idDeRuta(params, "Proyección no encontrada.");
  if (respuesta) return respuesta;
  const enPreparacion = await rechazoEnPreparacion(id);
  if (enPreparacion) return enPreparacion;
  // El cuerpo es opcional: una petición sin contenido (`content-length: 0`) equivale a `{}`.
  let confirmar = false;
  if (request.headers.get("content-length") !== "0") {
    const { datos, respuesta: respuestaCuerpo } = await leerCuerpo(request, archivarSchema);
    if (respuestaCuerpo) return respuestaCuerpo;
    confirmar = datos.confirmar_sin_cerrada === true;
  }
  const r = await archivarProyeccion(id, confirmar);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
