import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { estadoQuerySchema } from "@/lib/mesa/esquemas";
import { leerEstado } from "@/lib/mesa/servicio";

/** Versión de cada lámina del año y la corrida de referencia (`requirePlanner`), para que la pantalla vea cambios ajenos sin recargar todo. */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsultaDireccion(request, estadoQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerEstado(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
