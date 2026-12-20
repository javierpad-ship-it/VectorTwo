import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerHojaPagos } from "@/lib/compras/servicio-pagos";

/**
 * `GET /api/compras/pagos` (`requireUser`: los cuatro roles, solo lectura; decisión 578, ficha 08p §3.6): la hoja «Pagos comprometidos». Trae
 * las partes SIN PAGAR de las compras no canceladas (con su compra: firme o sin OC emitida, «Mis compras», cuadre y si quien pregunta puede
 * marcarlas o desmarcarlas) y las compras sin forma de pago. Sin filtros en el servidor: la pantalla filtra y agrega por moneda, tipo y mes
 * (`agregarHojaPagos`). Respuesta `HojaPagosApi`. Errores: los del guard y `500` de lectura.
 */
export async function GET() {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const r = await leerHojaPagos(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
