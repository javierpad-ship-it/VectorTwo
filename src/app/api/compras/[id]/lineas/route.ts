import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { guardarLineaSchema } from "@/lib/compras/esquemas";
import { guardarLinea } from "@/lib/compras/servicio";
import { contextoParaCompras } from "@/lib/flujo/servicio";

/**
 * `POST /api/compras/[id]/lineas` (`requireUser`; ficha 08g §3.1): agrega una línea con sus entregas (y, en un lote, su reparto vigente) con
 * `guardar_linea`. Admin y planner, cualquier compra no cancelada (con `motivo` si no es borrador); el comprador, solo SUS borradores
 * (`403 solo_borrador_propio`). Cuerpo `guardarLineaSchema`. `201 RespuestaEdicionApi` con `linea_id`. `409`: `no_editable`, `compra_cambio`,
 * `motivo_requerido`, `<motivo de regla 15>`, `entregas_no_cuadran`, `max_entregas`, `entrega_antes_de_compra`, `saldo_cerrado` y
 * `sin_reparto` (solo si la compra no es borrador).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos esa compra.");
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, guardarLineaSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const r = await guardarLinea(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id, null, datos, () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data, 201);
}
