import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { revisarCuerpoSchema, revisionesQuerySchema } from "@/lib/seguimiento/esquemas";
import { leerRevisiones, revisar } from "@/lib/seguimiento/servicio";

/** Historial de revisiones de una referencia (opcionalmente de un nodo), la más reciente primero, a lo sumo 100 (`requirePlanner`). `400`, `404`. */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsultaDireccion(request, revisionesQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerRevisiones(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * Revisa una alerta (`requirePlanner`): confirmar el plan con una nota o marcarlo para ajustar. Quién revisa sale de la sesión y la foto la calcula el
 * servidor. `201` con `{ revision, enlace_ajustar }`; `400` (también `nota_corta`); `404 referencia_no_encontrada` o `nodo_no_encontrado`;
 * `409 no_es_por_defecto`, `anio_terminado`, `datos_cambiados` (con `hasta_ventana` y `huella_cargas` actuales), `sin_alerta` o
 * `sin_proyeccion_en_trabajo`; `503 lectura_lenta`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, revisarCuerpoSchema);
  if (respuesta) return respuesta;
  const nombre = (perfil.nombre ?? "").trim() || perfil.email;
  const r = await revisar(datos, { id: perfil.id, nombre: nombre.slice(0, 200), rol: rol === "admin" ? "admin" : "planner" });
  if (r.respuesta) return r.respuesta;
  return ok(r.data, 201);
}
