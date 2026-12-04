import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { deshacerCierreSchema } from "@/lib/compras/agrupadores/llegadas-esquemas";
import { deshacerCierre, usuarioDe } from "@/lib/compras/agrupadores/servicio";

/**
 * `POST /api/compras/llegadas/cierres/[id]/deshacer` (`requirePlanner`; ficha 08e §3.5, §5.4): deshace un cierre entero, con motivo
 * obligatorio. `RespuestaDeshacerCierreApi`. `404 no_encontrado`; `409`: `ya_revertido`, `cierre_modificado`, `saldo_cerrado`, `no_editable`,
 * `conflicto_reintentar`.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos ese cierre.");
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, deshacerCierreSchema);
  if (respuesta) return respuesta;
  const r = await deshacerCierre(supabaseAdmin(), usuarioDe(perfil, rol), t.id, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
