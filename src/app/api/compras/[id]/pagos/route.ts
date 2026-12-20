import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { guardarPagosSchema } from "@/lib/compras/esquemas";
import { guardarPagos } from "@/lib/compras/servicio-pagos";
import { MENSAJE_ERROR_PAGO } from "@/lib/compras/tipos-api";

/**
 * `PUT /api/compras/[id]/pagos` (`requireUser`: los cuatro roles; decisión 575, ficha 08p §3.3): guarda la forma de pago COMPLETA de una
 * compra (las partes y la casilla «Pagos con IGV») con `guardar_pagos_compra`. Permiso fino `puedeEditarPagos`: gestores cualquier compra no
 * cancelada (con `motivo` si tiene la OC emitida); el comprador, solo su borrador; en propuesta o aprobación solo se completa una compra sin
 * partes. Cuerpo `guardarPagosSchema` (`GuardarPagosCuerpo`). Respuesta `RespuestaGuardarPagosApi`; si no cuadra se guarda igual y
 * `forma_pago.avisos` trae `pagos_no_cuadran`. Errores `{ error, codigo }`: `400 datos_invalidos | modalidad_no_admitida | pagos_invalidos |
 * pagado_no_admitido`, `403 sin_permiso | solo_borrador_propio`, `404 compra_no_encontrada`, `409 pagos_cambio | compra_cancelada |
 * en_aprobacion (detalle.etapa) | motivo_requerido | pago_pagado (pago_id)`.
 */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const t = await idDeRuta(params, MENSAJE_ERROR_PAGO.compra_no_encontrada);
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, guardarPagosSchema);
  if (respuesta) return respuesta;
  const r = await guardarPagos(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
