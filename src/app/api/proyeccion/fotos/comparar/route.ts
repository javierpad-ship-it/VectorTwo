import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { compararQuerySchema } from "@/lib/proyeccion/esquemas";
import { leerConsulta } from "@/lib/proyeccion/rutas";
import { leerComparacion } from "@/lib/proyeccion/servicio-comparar";

/**
 * 07k E2a §12.3.5, Comparar (`requirePlanner`, solo lectura): dos proyecciones (`?a=` y `?b=`; por defecto la foto de referencia de la viva y la viva)
 * en un año común (`?anio=`), por nivel (`?nivel=total|genero|genero_mundo|gml|fila`, con `?genero_id=`, `?mundo_id=`, `?gml_id=`; `fila` exige
 * `gml_id`) y `?solo_cambios=1`. `404` proyección; `400` consulta o `anio_no_comun`; `409 sin_viva`, `sin_fotos` o `en_preparacion`.
 */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsulta(request, compararQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerComparacion(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
