import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { cerradaQuerySchema } from "@/lib/proyeccion/esquemas";
import { leerConsulta } from "@/lib/proyeccion/rutas";
import { leerProyeccionCerrada } from "@/lib/proyeccion/servicio";

/**
 * Contrato de M8 (`requirePlanner`, solo lectura; mismo nombre desde 07k): la proyección que usa Compras para `?anio=` según
 * `proyeccionDeCompras` (la viva; su foto de referencia mientras calcula o quedó incompleta; antes del paso a la viva, la cerrada con la regla
 * de siempre). Suma `fuente` (`viva` | `foto_referencia` | `cerrada_transicion`). `404 sin_proyeccion` si ninguna cubre el año. Trae, del año pedido, una fila por género · mundo · línea · equivalencia · agrupación de marca · bloque · tienda con
 * `meses[12]`, `origen_meses[12]` y `participaciones_historicas`. M8 nunca recalcula ni reparte.
 */
export async function GET(request: NextRequest) {
  const { response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsulta(request, cerradaQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerProyeccionCerrada(datos.anio);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
