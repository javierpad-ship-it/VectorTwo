import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { hojaPagosQuerySchema } from "@/lib/compras/esquemas";
import { leerHojaPagos } from "@/lib/compras/servicio-pagos";
import { leerConsulta } from "@/lib/proyeccion/rutas";

/**
 * `GET /api/compras/pagos` (`requireUser`: los cuatro roles, solo lectura; decisión 578, ficha 08p §3.6): la hoja «Pagos comprometidos». Trae
 * las partes SIN PAGAR de las compras no canceladas (con su compra: firme o sin OC emitida, «Mis compras», cuadre y si quien pregunta puede
 * marcarlas o desmarcarlas) y las compras sin forma de pago. Sin filtros en el servidor: la pantalla filtra y agrega por moneda, tipo y mes
 * (`agregarHojaPagos`). E2: siempre trae `tc_usd` (el tipo de cambio vigente de M15, o `null`); con `?pagados=1`, además las partes pagadas en los
 * últimos 12 meses por su fecha real (`pagados_desde`), también de compras canceladas (`compra.cancelada`), que no cuentan en los KPIs. Respuesta
 * `HojaPagosApi`. Errores: los del guard, `400` si `pagados` no es 1 o 0 y `500` de lectura.
 */
export async function GET(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const { datos, respuesta } = leerConsulta(request, hojaPagosQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerHojaPagos(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
