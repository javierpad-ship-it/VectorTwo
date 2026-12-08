import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { archivarSchema, cerrarSchema } from "@/lib/proyeccion/esquemas";
import { archivarProyeccion, cerrarProyeccion } from "@/lib/proyeccion/servicio";

/**
 * 07k: las rutas `…/[id]/cerrar` y `…/[id]/archivar` responden `410 retirada`, pero los servicios `cerrarProyeccion` y `archivarProyeccion` siguen
 * (histórico, modo de transición antes del paso a la viva). Las pruebas de M7, M14 y 06d que preparan una cerrada los llaman con la MISMA firma que
 * tenían las rutas: así siguen probando las reglas del cierre sin depender de la ruta retirada.
 */

type Params = { params: Promise<{ id: string }> };

export async function cerrar(request: NextRequest, { params }: Params) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;
  const { id, respuesta: respuestaId } = await idDeRuta(params, "Proyección no encontrada.");
  if (respuestaId) return respuestaId;
  const { datos, respuesta } = await leerCuerpo(request, cerrarSchema);
  if (respuesta) return respuesta;
  const forzar = ["1", "true"].includes(request.nextUrl.searchParams.get("forzar") ?? "");
  const r = await cerrarProyeccion(id, datos.nota, forzar, { id: perfil.id, nombre: perfil.nombre, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

export async function archivar(request: NextRequest, { params }: Params) {
  const { response } = await requirePlanner();
  if (response) return response;
  const { id, respuesta } = await idDeRuta(params, "Proyección no encontrada.");
  if (respuesta) return respuesta;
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
