import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { pendientesQuerySchema } from "@/lib/mesa/esquemas";
import { db } from "@/lib/mesa/servicio";
import { leerPendientesEscritura } from "@/lib/mesa/servicio-pendientes";

/**
 * Láminas aprobadas en la mesa que faltan escribir en una proyección (`requirePlanner`, 07j E2 §4.8): el acceso de Inicio «Mesa de decisión: n
 * pendientes» y el aviso previo de Cerrar y Archivar en M7.
 *
 * Query: `proyeccion` (uuid, opcional). Sin ella, la que la mesa usa como destino por defecto: la en trabajo modificada más recientemente del año de
 * `k'` (sin mes publicado, ninguna).
 * `200 { proyeccion: { id, nombre, anio } | null, pendientes: number, laminas: [{ lamina_id, titulo, estado_escritura: "sin_escribir" |
 * "escrita_otra_version" }], aviso: string | null }`: cuenta las láminas activas con aprobación vigente del año de la proyección que no están escritas
 * ni adoptadas con esa aprobación (una escrita a medias cuenta como pendiente). Sin proyección en trabajo: `proyeccion: null` y 0. `400` query
 * inválida; `404` proyección pedida que no existe.
 */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsultaDireccion(request, pendientesQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerPendientesEscritura(db(), datos.proyeccion);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
