import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { llegadasQuerySchema } from "@/lib/flujo/esquemas";
import { leerLlegadas } from "@/lib/flujo/servicio-llegadas";
import { leerConsulta } from "@/lib/intercompany/rutas";

/**
 * `GET /api/flujo/llegadas` (`requireUser`: todos los roles; solo lectura; ficha 08h §3.2). Las llegadas de mercadería (firmes y posibles) de
 * las filas que dejan los MISMOS filtros de la lista (`?genero_id&mundo_id&linea_id&agrupacion_marca_id&solo&mio=1&meses=`), más `grupo`
 * (`genero:<id>`, `mundo:<género>|<mundo>`, `linea:<id>` o `linea:<género>|<mundo>|<línea>`), una fila (`gml_id&agrupacion_marca_id[&equivalencia_id]`)
 * e `incluir` (`desestimadas,canceladas,recibidas`). Con totales por estado y el cuadre contra «En camino» y «Por confirmar» de esas filas.
 * La regla del comprador (solo sus GM, decisión 297) la aplica el servicio. Sin costos.
 */
export async function GET(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const { datos, respuesta } = leerConsulta(request, llegadasQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerLlegadas(supabaseAdmin(), { id: perfil.id, rol }, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
