import type { NextRequest } from "next/server";
import { ok } from "@/lib/api/respuestas";
import { requireUser } from "@/lib/auth/guard";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { proformasQuerySchema } from "@/lib/proformas/esquemas";
import { leerProformaInterna } from "@/lib/proformas/servicio";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * `GET /api/compras/proformas` (`requireUser`: los cuatro roles, solo lectura; ficha 08q §4.1): todas las líneas de las compras no canceladas,
 * con unidades sin canceladas y el costo tal como está guardado, en la moneda de su compra. Sin parámetros (uno cualquiera da `400`): la
 * pantalla filtra y suma con `agregarProforma`. No lee la preferencia del viaje activo. Respuesta `ProformaInternaApi`. Errores: los del guard,
 * `400`, `409 demasiadas_lineas` (más de 10 000) y `500` de lectura.
 */
export async function GET(request: NextRequest) {
  const { response } = await requireUser();
  if (response) return response;

  const { respuesta } = leerConsultaDireccion(request, proformasQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerProformaInterna(supabaseAdmin());
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
