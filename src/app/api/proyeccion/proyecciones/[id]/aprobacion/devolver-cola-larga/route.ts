import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { devolverColaLargaSchema } from "@/lib/aprobacion/esquemas";
import { devolverColaLarga } from "@/lib/aprobacion/servicio-cola-larga";
import { rechazoEnPreparacion } from "@/lib/proyeccion/en-preparacion";

type Params = { params: Promise<{ id: string }> };

/** Como un lote de 07g: lee, simula y escribe con una función SQL; margen por si la base va lenta. */
export const maxDuration = 60;

/**
 * Devuelve a la propuesta la cola larga decidida «tal cual» de un año (`requirePlanner`, `POST`; ficha 07h §8.1 b). Un lote `devolver_cola_larga` por año y tanda
 * (≤ 300 registros), primero `Y` y después `Y+1`, con el mismo `confirmacion_id`. Con `simular` responde `200` sin escribir, con `huella_simulacion` y, en
 * `cola_larga`, las candidatas (para trocear), las «Fijadas a mano: no se tocan» (solo sin `items`) y cuántas ya coinciden con la propuesta; si no, `201` (o `200`
 * con `repetido`). Los rechazos por registro van en `filas[]` (`cambiada_despues`, `no_devolvible`, `sin_cambio`, `fila_inactiva`, `cambio_concurrente`…).
 * `409`: `cerrada`, `archivada`, `calculo_en_curso`, `proyeccion_desactualizada` (calculada con un método anterior), `anio_no_admitido`, `datos_cambiaron`,
 * `simulacion_distinta` (también si se aplica `Y+1` antes que `Y`), `lote_ajeno`, `conflicto_reintentar`, `sin_filas_aplicables`. «Deshacer» va por
 * `…/aprobacion/lotes/[loteId]/revertir`.
 */
export async function POST(request: NextRequest, { params }: Params) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { id, respuesta: respuestaId } = await idDeRuta(params, "Proyección no encontrada.");
  if (respuestaId) return respuestaId;
  const enPreparacion = await rechazoEnPreparacion(id);
  if (enPreparacion) return enPreparacion;
  const { datos, respuesta } = await leerCuerpo(request, devolverColaLargaSchema);
  if (respuesta) return respuesta;
  const r = await devolverColaLarga(id, datos, { id: perfil.id, nombre: perfil.nombre, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data, r.data.simulado || r.data.repetido ? 200 : 201);
}
