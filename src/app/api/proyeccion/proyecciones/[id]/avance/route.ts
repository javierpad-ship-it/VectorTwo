import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, ok } from "@/lib/api/respuestas";
import { leerAvanceProyeccion } from "@/lib/proyeccion/servicio-avance";
import { NO_ENCONTRADA } from "@/lib/proyeccion/servicio-base";

type Params = { params: Promise<{ id: string }> };

/**
 * Avance del cálculo de una proyección (`requirePlanner`, el mismo guard que `GET …/[id]`): `{ calculando, calculando_desde, calculado_at, avance }`
 * (`AvanceProyeccionApi`). Lectura ligera para que la barra de «Recalcular» la consulte cada pocos segundos sin competir con el cálculo: una sola
 * consulta a `proyecciones`. `404` si no existe. Sin caché (`ok` pone `Cache-Control: no-store`).
 */
export async function GET(_request: NextRequest, { params }: Params) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { id, respuesta } = await idDeRuta(params, NO_ENCONTRADA);
  if (respuesta) return respuesta;
  const r = await leerAvanceProyeccion(id);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
