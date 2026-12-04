import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { editarCompraSchema } from "@/lib/compras/esquemas";
import { editarCompra, leerCompra } from "@/lib/compras/servicio";
import { contextoParaCompras } from "@/lib/flujo/servicio";

/**
 * `GET /api/compras/[id]` (`requireUser`; solo lectura): una compra con sus líneas, entregas (con el pendiente por FIFO y la sugerencia de
 * la conciliación), recepciones, avisos, `revision`, `puede` e `historial`. Las compras NO se borran (se cancelan): no hay `DELETE`.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos esa compra.");
  if (t.respuesta) return t.respuesta;
  const d = supabaseAdmin();
  const r = await leerCompra(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id, () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * `PATCH /api/compras/[id]` (`requireUser`; ficha 08g §3.1): edita la cabecera (proveedor, fecha, moneda, referencia, nota) con `editar_compra`.
 * Admin y planner, cualquier compra no cancelada; el comprador, solo SUS borradores (`403 solo_borrador_propio`, lo comprueban el servicio y la
 * función bajo candado). Cuerpo `editarCompraSchema` (con `revision`; `motivo` obligatorio si la compra no es borrador). Respuesta
 * `RespuestaEdicionApi`. `409`: `no_editable`, `compra_cambio`, `motivo_requerido`, `proveedor_inactivo`, `oc_repetida`,
 * `fecha_posterior_a_recepcion`, `entrega_antes_de_compra`, `sin_cambios`; `404` compra o proveedor.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos esa compra.");
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, editarCompraSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const r = await editarCompra(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id, datos, () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
