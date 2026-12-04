import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsulta } from "@/lib/intercompany/rutas";
import { llegadasQuerySchema } from "@/lib/compras/agrupadores/llegadas-esquemas";
import { leerLlegadas, usuarioDe } from "@/lib/compras/agrupadores/servicio";

/**
 * `GET /api/compras/llegadas` (`requireUser`: los tres roles ven la pestaña «Por cerrar», decisión 28; ficha 08e §4.2): los embarques y las
 * compras sin embarque con algo vencido respecto de `k'`, los embarques vacíos vencidos y los cierres de los últimos 60 días. `?solo=mios`:
 * los embarques de los que soy responsable efectivo, más las compras sin embarque (no tienen responsable). `LlegadasApi` (`{ estado: "sin_mes" }` si aún no hay stock publicado).
 */
export async function GET(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const { datos, respuesta } = leerConsulta(request, llegadasQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerLlegadas(supabaseAdmin(), usuarioDe(perfil, rol), datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
