import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { leerConsulta } from "@/lib/intercompany/rutas";
import { previsualizarQuerySchema } from "@/lib/compras/agrupadores/esquemas";
import { cerrarLlegadasSchema } from "@/lib/compras/agrupadores/llegadas-esquemas";
import { cerrarLlegadas, usuarioDe } from "@/lib/compras/agrupadores/servicio";

/**
 * `POST /api/compras/llegadas/cerrar` (`requirePlanner`: cierran admin y planner; ficha 08e §3.4, §4.2): cierra SIN MOVER STOCK todo lo
 * vencido de uno o varios grupos (embarques y compras sin embarque, hasta 50; un paquete va solo). Con `?previsualizar=1`,
 * `VistaCerrarLlegadasApi` sin escribir (con su `huella_plan`); sin ella, exige la huella y responde `RespuestaCerrarLlegadasApi`.
 * `409`: `periodo_cambio`, `plan_cambio`, `sin_vencido`, `agrupador_cambio`, `compra_cambio`, `no_vencida`, `recepcion_antes_de_compra`,
 * `excede_pendiente`, `embarque_no_editable`, `fechas_incoherentes`, `conflicto_reintentar`; `404 no_encontrado`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const q = leerConsulta(request, previsualizarQuerySchema);
  if (q.respuesta) return q.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, cerrarLlegadasSchema);
  if (respuesta) return respuesta;
  const r = await cerrarLlegadas(supabaseAdmin(), usuarioDe(perfil, rol), datos, { previsualizar: q.datos.previsualizar });
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
