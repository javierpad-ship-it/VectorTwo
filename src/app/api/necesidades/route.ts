import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsulta } from "@/lib/intercompany/rutas";
import { necesidadesQuerySchema } from "@/lib/necesidades/esquemas";
import { conCodigoInvalido, leerNecesidades } from "@/lib/necesidades/servicio";

export const dynamic = "force-dynamic";

/**
 * `GET /api/necesidades?base=` (`requireUser`: los cuatro roles, como el Flujo; solo lectura). Las ENTRADAS por GMLam para todo el horizonte del
 * Flujo (stock inicial, venta con la base pedida, venta extra, llegadas con OC, posibles, reposición intercompany y decisión por año), del mismo
 * `FlujoCalculado` que `/api/flujo`. El cálculo de las sugeridas corre en el navegador (decisión 514): objetivo, reposición, ventana, primer mes
 * e «Incluir compras sin OC» no viajan. `base` ausente = la de los predeterminados vigentes. Al comprador no le viajan el origen, el autor ni la
 * fecha de la decisión, el autor de los predeterminados ni las láminas. Errores: 400 `parametros_invalidos`; 404 `sin_proyeccion` y `sin_mes` del Flujo.
 */
export async function GET(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const { datos, respuesta } = leerConsulta(request, necesidadesQuerySchema);
  if (respuesta) return conCodigoInvalido(respuesta);
  const r = await leerNecesidades(supabaseAdmin(), { id: perfil.id, rol }, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
