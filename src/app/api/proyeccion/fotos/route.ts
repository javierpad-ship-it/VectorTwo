import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { fotosQuerySchema, guardarFotoSchema } from "@/lib/proyeccion/esquemas";
import { leerConsulta } from "@/lib/proyeccion/rutas";
import { guardarFoto, leerFotos } from "@/lib/proyeccion/servicio-viva";

/**
 * 07k §3.4 (`requirePlanner`, solo lectura): las fotos de la proyección, de la más nueva a la más vieja, de a 50 (`?cursor=` de la respuesta
 * anterior). Filtros opcionales `?anio=` y `?motivo=mensual|manual|aprobacion|cierre_anio`. La primera página trae además el «Archivo anterior».
 */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsulta(request, fotosQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerFotos(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * 07k §3.4, «Guardar foto» (`requirePlanner`, `POST`): copia la viva tal como está a una foto manual de solo lectura. Cuerpo
 * `{ nombre, nota? }`. `409 sin_viva`, `409 calculo_en_curso`, `409 nombre_repetido`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, guardarFotoSchema);
  if (respuesta) return respuesta;
  const r = await guardarFoto(datos, { id: perfil.id, nombre: perfil.nombre, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data, 201);
}
