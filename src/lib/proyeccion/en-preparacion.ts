import type { NextResponse } from "next/server";
import { errorConCodigo } from "@/lib/api/respuestas";
import { traducirErrorDb } from "@/lib/api/errores-db";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { esEnPreparacionDeCambioDeAnio, MENSAJES_CAMBIO_DE_ANIO } from "./cambio-de-anio-reglas";
import { leerEstadoCopiaDb } from "./consultas";

/**
 * 07k E3 (QA): la proyección del año nuevo en preparación (la que deja la vista previa de «Abrir el año nuevo»: en trabajo, sin `es_viva`, copiada
 * de la viva y del año siguiente) es de SOLO LECTURA para las rutas de escritura de proyección. Decidir, recalcular, editar, aplicar curva, aprobar
 * o borrarla desde esas rutas la desincronizaría de su herencia (PV003 en el pase) o, al borrarla en el mismo instante del pase, podría tocar la
 * viva nueva. Solo la escribe el servicio del cambio de año, que llama al cálculo y a las funciones SQL directamente, sin pasar por estas rutas.
 *
 * Cada handler de escritura bajo `/api/proyeccion/proyecciones/[id]/…` lo llama después del guard y de leer el id: `null` = puede seguir (también
 * si la proyección no existe: el `404` lo da el servicio de siempre); si no, la respuesta `409 en_preparacion`. Dos lecturas cortas por id (la
 * segunda, solo si la proyección viene copiada de otra y no es la viva). Datos con `supabaseAdmin()`.
 */
export async function rechazoEnPreparacion(id: string): Promise<NextResponse | null> {
  const d = supabaseAdmin();
  const p = await leerEstadoCopiaDb(d, id);
  if (p.error) return traducirErrorDb(p.error, "proyección: mirar si es la del año nuevo en preparación");
  if (!p.data || !p.data.copiada_de_id || p.data.es_viva === true || p.data.estado !== "en_trabajo") return null;
  const o = await leerEstadoCopiaDb(d, p.data.copiada_de_id);
  if (o.error) return traducirErrorDb(o.error, "proyección: leer de cuál se copió");
  return esEnPreparacionDeCambioDeAnio(p.data, o.data) ? errorConCodigo(MENSAJES_CAMBIO_DE_ANIO.en_preparacion_solo_lectura, 409, "en_preparacion") : null;
}
