import type { NextRequest } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { error, leerCuerpo, ok } from "@/lib/api/respuestas";
import { guardarLineaSchema, quitarLineaSchema } from "@/lib/compras/esquemas";
import { guardarLinea, quitarLinea } from "@/lib/compras/servicio";
import { MENSAJE_ERROR_COMPRA } from "@/lib/compras/tipos-api";
import { contextoParaCompras } from "@/lib/flujo/servicio";
import { leerConsulta } from "@/lib/intercompany/rutas";

const uuid = z.uuid();

type Contexto = { params: Promise<{ id: string; lineaId: string }> };

/** Ids de la ruta: mal formados → `404` con el mismo texto que el recurso inexistente (Postgres nunca ve un uuid inválido). */
async function idsDeRuta(params: Contexto["params"]) {
  const { id, lineaId } = await params;
  if (!uuid.safeParse(id).success) return { ids: null, respuesta: error(MENSAJE_ERROR_COMPRA.compra_no_encontrada, 404) };
  if (!uuid.safeParse(lineaId).success) return { ids: null, respuesta: error(MENSAJE_ERROR_COMPRA.no_pertenece, 404) };
  return { ids: { id, lineaId }, respuesta: null };
}

/**
 * `PATCH /api/compras/[id]/lineas/[lineaId]` (`requireUser`; ficha 08g §3.1): reemplaza la línea entera y sus entregas con `guardar_linea`
 * (la descripción y el modelo siguen en `…/ficha`, D-08g-6). Admin y planner, cualquier compra no cancelada (con `motivo` si no es borrador);
 * el comprador, solo SUS borradores. Cuerpo `guardarLineaSchema`. Respuesta `RespuestaEdicionApi`. Además de los de `POST …/lineas`:
 * `404 no_pertenece` (la línea no es de esta compra), `409 linea_inactiva`, `unidades_menores_que_recibidas`, `saldo_cerrado`, `entrega_asignada`.
 */
export async function PATCH(request: NextRequest, { params }: Contexto) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const r0 = await idsDeRuta(params);
  if (r0.respuesta) return r0.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, guardarLineaSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const r = await guardarLinea(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, r0.ids.id, r0.ids.lineaId, datos, () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * `DELETE /api/compras/[id]/lineas/[lineaId]?revision=&motivo=` (`requireUser`; ficha 08g §3.1): quita (desactiva) la línea con `quitar_linea`;
 * nunca se borra. Mismos permisos que editarla. Respuesta `RespuestaEdicionApi`. `404 no_pertenece`; `409 linea_con_recepciones`,
 * `entrega_asignada`, `ultima_linea`, `motivo_requerido`, `compra_cambio`, `no_editable`; `403 solo_borrador_propio`.
 */
export async function DELETE(request: NextRequest, { params }: Contexto) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const r0 = await idsDeRuta(params);
  if (r0.respuesta) return r0.respuesta;
  const { datos, respuesta } = leerConsulta(request, quitarLineaSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const r = await quitarLinea(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, r0.ids.id, r0.ids.lineaId, datos, () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
