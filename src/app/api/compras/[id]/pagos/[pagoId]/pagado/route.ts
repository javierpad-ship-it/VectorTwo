import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { idsDePago, type ContextoPago } from "@/lib/compras/rutas-pagos";
import { marcarPagoSchema } from "@/lib/compras/esquemas";
import { marcarPago } from "@/lib/compras/servicio-pagos";

/**
 * `POST /api/compras/[id]/pagos/[pagoId]/pagado` (`requireUser`: los cuatro roles; decisión 576, ficha 08p §3.4): marca la parte como pagada
 * con la fecha REAL del pago (`marcar_pago_compra`). Solo en compras con la OC emitida (también canceladas después de la OC). No pide
 * `pagos_revision`: `esperado` es la fecha y el monto de la parte tal como se vieron. Cuerpo `marcarPagoSchema` (`MarcarPagoCuerpo`).
 * Respuesta `RespuestaMarcarPagoApi`. Errores `{ error, codigo }`: `400 datos_invalidos | fecha_invalida`, `403 sin_permiso`,
 * `404 compra_no_encontrada | pago_no_encontrado`, `409 sin_oc_emitida | pago_cambio | ya_pagado`.
 */
export async function POST(request: NextRequest, { params }: ContextoPago) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const t = await idsDePago(params);
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, marcarPagoSchema);
  if (respuesta) return respuesta;
  const r = await marcarPago(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.ids.id, t.ids.pagoId, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
