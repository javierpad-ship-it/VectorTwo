import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerSegmentos } from "@/lib/proyeccion/rutas";
import { leerHistorialFila } from "@/lib/proyeccion/servicio-historial";

type Params = { params: Promise<{ id: string; filaId: string }> };

/**
 * 07k E2a §12.3.3, el historial de una fila (`requirePlanner`, solo lectura): los cambios de sus registros (hasta 100), los del total de su tienda en
 * una fila de tienda (hasta 50) y cómo estaba en las fotos del año. Nunca recalcula. `200 HistorialFilaApi`; `404` proyección o fila.
 */
export async function GET(_request: NextRequest, { params }: Params) {
  const { response } = await requirePlanner();
  if (response) return response;

  const s = await leerSegmentos(params, ["id", "filaId"], "Fila no encontrada.");
  if (s.respuesta) return s.respuesta;
  const r = await leerHistorialFila(s.valores.id, s.valores.filaId);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
