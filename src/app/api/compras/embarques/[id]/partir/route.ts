import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { leerConsulta } from "@/lib/intercompany/rutas";
import { partirSchema, previsualizarQuerySchema } from "@/lib/compras/agrupadores/esquemas";
import { partirEmbarque, usuarioDe } from "@/lib/compras/agrupadores/servicio";

/**
 * `POST /api/compras/embarques/[id]/partir` (`requireUser`, los cuatro roles; ficha 08m §3.3): parte lo que falta ingresar del embarque. Con
 * `modo: "paquete"` crea un paquete del mismo embarque con su propio ingreso al stock; con `modo: "embarque"`, un embarque planificado con el
 * tipo y el viaje del origen. Todo o nada (`embarque_partir`). Causa y motivo obligatorios. `?previsualizar=1` devuelve la `VistaPartirApi`
 * sin escribir ni consumir códigos; al aplicar, la `huella_plan` es obligatoria siempre (`409 plan_cambio`). `404` `no_encontrado` o
 * `no_pertenece`; `409` `embarque_no_editable`, `compra_no_asignable`, `excede_pendiente`, `sin_unidades`, `sigue_vencida`,
 * `salida_despues_de_llegada`, `puerto_en_local`, `hora_sin_fecha`, `viaje_cancelado`, `codigo_duplicado`, `codigo_invalido`,
 * `correlativo_agotado`, `responsable_no_asignable`, `max_entregas`, `reparto_sin_vector`, `agrupador_cambio`, `compra_cambio`, `plan_cambio`.
 * Responde `RespuestaPartirApi`: la de un movimiento más `creado`, con el id y el código reales del agrupador nuevo.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos ese embarque.");
  if (t.respuesta) return t.respuesta;
  const q = leerConsulta(request, previsualizarQuerySchema);
  if (q.respuesta) return q.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, partirSchema);
  if (respuesta) return respuesta;
  const r = await partirEmbarque(supabaseAdmin(), usuarioDe(perfil, rol), t.id, datos, { previsualizar: q.datos.previsualizar });
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
