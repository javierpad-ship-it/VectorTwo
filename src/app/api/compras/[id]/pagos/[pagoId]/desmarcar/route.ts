import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { idsDePago, type ContextoPago } from "@/lib/compras/rutas-pagos";
import { desmarcarPagoSchema } from "@/lib/compras/esquemas";
import { desmarcarPago } from "@/lib/compras/servicio-pagos";

/**
 * `POST /api/compras/[id]/pagos/[pagoId]/desmarcar` (`requirePlanner`: admin, planner y gerente de compras; ficha 08p §3.5): quita la marca
 * de pagado de la parte, con motivo (`desmarcar_pago_compra`, que vuelve a exigir el rol leyendo `perfiles`). Cuerpo `desmarcarPagoSchema`
 * (`DesmarcarPagoCuerpo`). Respuesta `RespuestaDesmarcarPagoApi`. Errores `{ error, codigo }`: `400 datos_invalidos | motivo_requerido`,
 * `403` del guard o `sin_permiso` de la base, `404 compra_no_encontrada | pago_no_encontrado`, `409 pago_cambio | no_pagado`.
 */
export async function POST(request: NextRequest, { params }: ContextoPago) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const t = await idsDePago(params);
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, desmarcarPagoSchema);
  if (respuesta) return respuesta;
  const r = await desmarcarPago(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.ids.id, t.ids.pagoId, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
