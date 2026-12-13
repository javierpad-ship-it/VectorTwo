import { supabaseAdmin } from "@/lib/supabase/admin";
import { leerAvanceProyeccionDb } from "./consultas";
import { aAvanceProyeccionApi, fallaDb, fallaMensaje, listo, NO_ENCONTRADA, sello, type Salida } from "./servicio-base";
import type { AvanceProyeccionApi } from "./tipos-api";

/**
 * 0058: el sondeo de la barra de «Recalcular» (`GET …/[id]/avance`). UNA consulta a `proyecciones` (`leerAvanceProyeccionDb`) y nada más: ni contexto,
 * ni vigentes, ni `desactualizadaDe` (lo que hace pesado `leerProyeccion`), para que preguntar cada pocos segundos no le quite base al cálculo.
 */
export async function leerAvanceProyeccion(id: string): Promise<Salida<AvanceProyeccionApi>> {
  const { data, error } = await leerAvanceProyeccionDb(supabaseAdmin(), id);
  if (error) return fallaDb(error, "proyección: leer el avance del cálculo");
  if (!data) return fallaMensaje(NO_ENCONTRADA, 404);
  return listo(aAvanceProyeccionApi(data, sello()));
}
