import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsulta } from "@/lib/intercompany/rutas";
import { historialQuerySchema } from "@/lib/precios-objetivo/esquemas";
import { leerHistorial } from "@/lib/precios-objetivo/servicio";

/**
 * Historial de precios objetivo (`requireUser`: los tres roles), los más recientes primero, de 200 en 200 por cursor `(created_at, id)`.
 * `?precio_objetivo_id=` filtra una combinación; `?lote_id=`, una importación; `?antes=<created_at>|<id>` pide la página siguiente
 * (`siguiente` de la respuesta). `400` con un cursor o un id mal formados.
 */
export async function GET(request: NextRequest) {
  const { response } = await requireUser();
  if (response) return response;

  const { datos, respuesta } = leerConsulta(request, historialQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerHistorial(supabaseAdmin(), datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
