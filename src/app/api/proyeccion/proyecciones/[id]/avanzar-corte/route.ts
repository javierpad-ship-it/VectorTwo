import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { avanzarCorteSchema } from "@/lib/proyeccion/esquemas";
import { avanzarCorte } from "@/lib/proyeccion/servicio";
import { rechazoEnPreparacion } from "@/lib/proyeccion/en-preparacion";

type Params = { params: Promise<{ id: string }> };

/**
 * 07k §3.5, «Avanzar el corte» (`requirePlanner`, `POST`): mueve `hasta_periodo` de la viva a `k'` (o al mes pedido, del año en curso y no
 * posterior a `k'`) y recalcula conservando las decisiones. Cuerpo `{ hasta_periodo?: "aaaa-mm" }` (vacío = `k'`). Responde la proyección
 * recalculada (`201`). `409 no_es_viva`, `409 sin_mes`, `409 ya_al_dia`, `409 hasta_periodo_sin_cargar`, `409 hasta_fuera_de_rango`,
 * `409 calculo_en_curso`, `409 prerrequisitos`, `409 datos_cambiaron` si otro la cambió a la vez. Todo o nada: si el cálculo no termina, el corte
 * no se mueve (se escribe en el mismo guardado final del cálculo; ver `avanzarCorte`).
 */
export async function POST(request: NextRequest, { params }: Params) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { id, respuesta: respuestaId } = await idDeRuta(params, "Proyección no encontrada.");
  if (respuestaId) return respuestaId;
  const enPreparacion = await rechazoEnPreparacion(id);
  if (enPreparacion) return enPreparacion;
  // El cuerpo es opcional: una petición sin contenido equivale a `{}` (avanzar hasta k').
  let hasta: string | undefined;
  if (request.headers.get("content-length") !== "0") {
    const { datos, respuesta } = await leerCuerpo(request, avanzarCorteSchema);
    if (respuesta) return respuesta;
    hasta = datos.hasta_periodo;
  }
  const r = await avanzarCorte(id, { hasta_periodo: hasta }, { id: perfil.id, nombre: perfil.nombre, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data, 201);
}
