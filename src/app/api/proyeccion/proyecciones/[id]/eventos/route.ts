import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, ok } from "@/lib/api/respuestas";
import { eventosQuerySchema } from "@/lib/proyeccion/esquemas";
import { leerConsulta } from "@/lib/proyeccion/rutas";
import { leerEventos } from "@/lib/proyeccion/servicio-historial";

type Params = { params: Promise<{ id: string }> };

/**
 * 07k E2a §12.3.2, el Historial (`requirePlanner`, solo lectura): los eventos de una proyección (la viva, una foto, la `cierre_anio`…), del más nuevo
 * al más viejo, de a 50. `?grupo=decisiones|lotes|calculo|fotos` o `?tipo=…` (no los dos), `?desde=aaaa-mm-dd` y `?cursor=` (el `siguiente` de la página
 * anterior). `200 { eventos, siguiente, viva }`; `400` consulta o cursor; `404` proyección.
 */
export async function GET(request: NextRequest, { params }: Params) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { id, respuesta: respuestaId } = await idDeRuta(params, "Proyección no encontrada.");
  if (respuestaId) return respuestaId;
  const { datos, respuesta } = leerConsulta(request, eventosQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerEventos(id, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
