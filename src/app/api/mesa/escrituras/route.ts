import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { escriturasQuerySchema } from "@/lib/mesa/esquemas";
import { listarEscrituras } from "@/lib/mesa/servicio-simular";

/** Historial de escrituras de la mesa en una proyección (`requirePlanner`, 07j E2): lotes `mesa` y `revertir_mesa`, más reciente primero. `404` proyección. */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsultaDireccion(request, escriturasQuerySchema);
  if (respuesta) return respuesta;
  const r = await listarEscrituras(datos.proyeccion);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
