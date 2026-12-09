import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { revertirSchema } from "@/lib/aprobacion/esquemas";
import { MENSAJE_LOTE_NO_ENCONTRADO, revertirLote } from "@/lib/aprobacion/servicio";
import { leerSegmentos } from "@/lib/proyeccion/rutas";
import { rechazoEnPreparacion } from "@/lib/proyeccion/en-preparacion";

type Params = { params: Promise<{ id: string; loteId: string }> };

/** Igual que un lote: lee, simula y escribe con una función SQL; margen por si la base va lenta. */
export const maxDuration = 60;

/**
 * Revierte un lote entero o las filas marcadas (`requirePlanner`, `POST`): vuelve a la propuesta SOLO lo que nadie cambió después. La reversión es otro lote
 * (`tipo = revertir`) y no se revierte. No exige huella de simulación. Con `simular` responde `200` sin escribir; si no, `201` (o `200` con `repetido`).
 * `404` lote no encontrado; `409`: `no_revertible`, `cerrada`, `archivada`, `calculo_en_curso`, `datos_cambiaron`, `simulacion_distinta` (solo si trae huella),
 * `lote_ajeno`, `conflicto_reintentar`, `sin_filas_aplicables` (ninguna fila se puede revertir: nadie las toca ya y no se guarda un lote vacío). Un reintento con el
 * mismo `lote_id` devuelve lo guardado antes de mirar si la proyección se cerró o se está calculando.
 * Ficha 07h §8.1 b: si el lote es `devolver_cola_larga`, despacha a su «Deshacer» (`revertir_cola_larga`, con `deshace_lote_id`), que restaura la decisión que
 * tenía cada registro que sigue sin decidir (`cambiada_despues` lo decidido después, `ya_revertida` lo ya restaurado).
 */
export async function POST(request: NextRequest, { params }: Params) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const s = await leerSegmentos(params, ["id", "loteId"], MENSAJE_LOTE_NO_ENCONTRADO);
  if (s.respuesta) return s.respuesta;
  const enPreparacion = await rechazoEnPreparacion(s.valores.id);
  if (enPreparacion) return enPreparacion;
  const { datos, respuesta } = await leerCuerpo(request, revertirSchema);
  if (respuesta) return respuesta;
  const r = await revertirLote(s.valores.id, s.valores.loteId, datos, { id: perfil.id, nombre: perfil.nombre, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data, r.data.simulado || r.data.repetido ? 200 : 201);
}
