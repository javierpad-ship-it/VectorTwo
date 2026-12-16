import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { resumenLlegadas } from "@/lib/compras/agrupadores/servicio";
import type { ResumenLlegadasApi } from "@/lib/compras/agrupadores/tipos-api";
import { sanearMensajeDb } from "@/lib/api/errores-db";

/**
 * `GET /api/compras/llegadas/resumen` (`requirePlanner`: la alerta es de admin y planner; ficha 08e §5.1): cuántas llegadas vencidas hay y
 * cuántas unidades. NUNCA `5xx` (como `/api/seguimiento/resumen`): si algo falla o no hay mes publicado, `200` con `{ estado: "no_disponible" }`.
 */
export async function GET() {
  const { response } = await requirePlanner();
  if (response) return response;

  let resumen: ResumenLlegadasApi;
  try {
    resumen = await resumenLlegadas(supabaseAdmin());
  } catch (e) {
    console.error("llegadas: el resumen de la alerta falló:", e instanceof Error ? sanearMensajeDb(e.message) : e);
    resumen = { estado: "no_disponible" };
  }
  return ok(resumen);
}
