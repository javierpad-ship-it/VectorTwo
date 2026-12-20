import { z } from "zod";
import { error } from "@/lib/api/respuestas";
import { MENSAJE_ERROR_PAGO } from "./tipos-api";

const uuid = z.uuid();

/** `params` de las rutas `…/pagos/[pagoId]/…` (una Promise en esta versión de Next). */
export type ContextoPago = { params: Promise<{ id: string; pagoId: string }> };

/** Ids de la ruta: mal formados → `404` con el mismo texto que el recurso inexistente (Postgres nunca ve un uuid inválido). */
export async function idsDePago(params: ContextoPago["params"]) {
  const { id, pagoId } = await params;
  if (!uuid.safeParse(id).success) return { ids: null, respuesta: error(MENSAJE_ERROR_PAGO.compra_no_encontrada, 404) };
  if (!uuid.safeParse(pagoId).success) return { ids: null, respuesta: error(MENSAJE_ERROR_PAGO.pago_no_encontrado, 404) };
  return { ids: { id, pagoId }, respuesta: null };
}
