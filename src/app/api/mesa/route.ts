import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { mesaQuerySchema } from "@/lib/mesa/esquemas";
import { leerMesa } from "@/lib/mesa/servicio";

/**
 * La lista de láminas de un grupo (`requirePlanner`: admin y planner; el comprador no ve Planificación) con sus cifras, estado, KPI y filtros
 * (`grupo`, `estado`, `mundo`, `q`, `anio`, `proyeccion`). `200` con `MesaApi`; `400`; `404 proyeccion_no_encontrada`; `409 sin_mes` o
 * `proyeccion_no_editable`; `503 lectura_lenta`.
 */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsultaDireccion(request, mesaQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerMesa(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
