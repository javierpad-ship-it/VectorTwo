import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { detalleQuerySchema } from "@/lib/seguimiento/esquemas";
import { leerDetalle } from "@/lib/seguimiento/servicio";

/**
 * El detalle de un GML (`requirePlanner`): por agrupación de marca, por tienda y por mes, sus revisiones y el enlace para ajustar. Solo lectura. Los
 * errores de `GET /api/seguimiento` más `404 nodo_no_encontrado`.
 */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsultaDireccion(request, detalleQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerDetalle(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
