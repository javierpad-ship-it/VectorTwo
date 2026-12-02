import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { exportarQuerySchema } from "@/lib/mesa/esquemas";
import { exportarMesa } from "@/lib/mesa/servicio-exportar";

/**
 * Datos del Excel de la mesa (`requirePlanner`; ficha 07j §3.1 y §8): todas las láminas del grupo (`?grupo=`; sin él, todas) del año (`?anio=`)
 * con la proyección elegida (`?proyeccion=`), con tiendas, agrupaciones, stock, llegadas y GMLE. El libro lo arma el navegador con SheetJS.
 * `200` con `MesaExportarApi`; `400`; `404 proyeccion_no_encontrada`; `409 sin_mes` o `proyeccion_no_editable`; `503 lectura_lenta`.
 */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsultaDireccion(request, exportarQuerySchema);
  if (respuesta) return respuesta;
  const r = await exportarMesa(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
