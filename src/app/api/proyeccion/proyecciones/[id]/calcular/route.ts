import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, ok } from "@/lib/api/respuestas";
import { calcularServicio } from "@/lib/proyeccion/servicio";
import { rechazoEnPreparacion } from "@/lib/proyeccion/en-preparacion";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

type Params = { params: Promise<{ id: string }> };

/**
 * Recalcula la proyección (`requirePlanner`, `POST`: escribe). Pone `calculando_desde`, lee la venta por tandas de nodos
 * (a lo sumo dos a la vez y cada una reintentada una vez si se corta por tiempo; si las `cargas` difieren entre tandas, reintentadas incluidas,
 * `409 datos_cambiaron` y no escribe nada), calcula y guarda
 * filas, registros y tiendas por `upsert` SIN tocar `decidido`, `origen`, `nota` ni `propuesta_al_decidir`. Libera el candado
 * también si falla. `409 cerrada` / `409 prerrequisitos` / `409 calculo_en_curso`. En la viva (07k), además: pide antes la foto de
 * referencia, marca `calculo_incompleto` mientras corre y registra el evento `recalcular`.
 */
export async function POST(_request: NextRequest, { params }: Params) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;
  const freno = frenoDeFrecuencia("recalculo", perfil.id);
  if (freno) return freno;

  const { id, respuesta } = await idDeRuta(params, "Proyección no encontrada.");
  if (respuesta) return respuesta;
  const enPreparacion = await rechazoEnPreparacion(id);
  if (enPreparacion) return enPreparacion;
  const r = await calcularServicio(id, { id: perfil.id, nombre: perfil.nombre, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data, 201);
}
