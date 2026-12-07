import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner, requireUser } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { guardarPrecioObjetivoSchema } from "@/lib/precios-objetivo/esquemas";
import { actorDe, guardarPrecio, leerTabla } from "@/lib/precios-objetivo/servicio";
import { hoyLima } from "@/lib/tiendas/estado";

/**
 * Tabla de precios objetivo (`requireUser`: los tres roles; el comprador la necesita para negociar, decisión 270). GML vigentes ×
 * agrupaciones activas con su definición, más las definidas activas fuera de vigencia; los parámetros vigentes, los catálogos aparte,
 * `en_plan` con la misma cerrada y horizonte que Flujo (`plan` nulo si no hay) y los totales. Los objetivos por origen no viajan.
 */
export async function GET() {
  const { response } = await requireUser();
  if (response) return response;

  const r = await leerTabla(supabaseAdmin(), hoyLima());
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * Define, edita o reactiva una combinación (`requirePlanner`). `201` al crear; `200` al editar, reactivar o sin cambios. `400` validación;
 * `404 gml_no_encontrado` / `agrupacion_no_encontrada`; `409 combinacion_no_vigente` / `precio_cambio`. Con `parametros_version_vista`
 * vieja guarda igual y devuelve `aviso_parametros` con la vigente (I10).
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, guardarPrecioObjetivoSchema);
  if (respuesta) return respuesta;
  const r = await guardarPrecio(supabaseAdmin(), datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data, r.data.accion === "crear" ? 201 : 200);
}
