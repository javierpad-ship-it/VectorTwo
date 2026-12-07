import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { filaQuerySchema } from "@/lib/flujo/esquemas";
import { leerFilaDetalle } from "@/lib/flujo/servicio-llegadas";
import { leerConsulta } from "@/lib/intercompany/rutas";

/**
 * `GET /api/flujo/fila?gml_id&equivalencia_id&agrupacion_marca_id` (`requireUser`; solo lectura): el detalle de una fila con la
 * historia de doce meses (que la lista no trae), lo que va al barrer, los subflujos de M13, el resto, la conciliación, las entregas y, desde
 * 08h T3b, los posibles por mes y las llegadas de la fila (el comprador, solo en las filas de sus GM, decisión 297).
 * `404 fila_no_encontrada` si la fila no existe en el flujo de hoy.
 */
export async function GET(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const { datos, respuesta } = leerConsulta(request, filaQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerFilaDetalle(supabaseAdmin(), { id: perfil.id, rol }, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
