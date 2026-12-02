import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { conMensajeLecturaLenta, plazoLectura } from "@/lib/api/plazos";
import { leerTodo } from "@/lib/arbol/consultas";
import type { Database, Json, Tables, TablesInsert } from "@/lib/supabase/database.types";
import type { Ambito, ParamsVentaSeguimientoSql, VentaSeguimiento } from "./tipos-api";

/**
 * Entrada y salida de datos del seguimiento mensual (ficha 07i). ÚNICO archivo de `src/` que nombra la función `venta_seguimiento` y la tabla
 * `revisiones_seguimiento` (prueba estática). Solo servidor. El plan de la referencia se lee con `src/lib/proyeccion/consultas.ts` (el único que nombra
 * las tablas de M7) y los maestros con `src/lib/direccion/contexto.ts`.
 *
 * La única escritura es `insertarRevision` (la tabla es de solo inserción: un trigger rechaza `update`, `delete` y `truncate`).
 */

type Db = SupabaseClient<Database>;
type Resultado<T> = { data: T; error: PostgrestError | null };

export type RevisionDb = Tables<"revisiones_seguimiento">;

export const MENSAJE_VENTA_SEGUIMIENTO_LENTA = "La venta del seguimiento tardó demasiado en leerse. Vuelve a intentarlo en un minuto (la segunda vez suele salir de la caché).";

const esObjeto = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** `venta_seguimiento(p)` con su plazo de lectura. `null` si la respuesta no tiene la forma del contrato (§2.3). */
export async function leerVentaSeguimiento(db: Db, p: ParamsVentaSeguimientoSql): Promise<Resultado<VentaSeguimiento | null>> {
  const { data, error } = await db.rpc("venta_seguimiento", { p: p as unknown as Json }).abortSignal(plazoLectura());
  if (error) return { data: null, error: conMensajeLecturaLenta(error, MENSAJE_VENTA_SEGUIMIENTO_LENTA) };
  if (!esObjeto(data) || !Array.isArray(data.claves) || !Array.isArray(data.grupos) || !Array.isArray(data.u)) return { data: null, error: null };
  return { data: { cargas: esObjeto(data.cargas) ? (data.cargas as Record<string, string>) : {}, claves: data.claves, grupos: data.grupos, u: data.u } as VentaSeguimiento, error: null };
}

const COLUMNAS_REVISION =
  "id, proyeccion_id, anio, hasta_ventana, huella_cargas, ambito, genero_id, mundo_id, gml_id, accion, nota, diagnostico, semaforo, foto, perfil_id, usuario_nombre, rol, activo, created_at, updated_at";

/** Las revisiones activas de una referencia en una ventana (`hasta_ventana` = primer día del mes), las más recientes primero. Paginadas (índice `vigentes`). */
export function leerRevisionesDeVentana(db: Db, proyeccionId: string, hastaVentanaDb: string): Promise<Resultado<RevisionDb[]>> {
  return leerTodo<RevisionDb>((d, h) =>
    db
      .from("revisiones_seguimiento")
      .select(COLUMNAS_REVISION)
      .eq("proyeccion_id", proyeccionId)
      .eq("hasta_ventana", hastaVentanaDb)
      .eq("activo", true)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(d, h)
  );
}

/** Filtro por nodo: los ids que la tabla guarda para cada ámbito (`revisiones_seguimiento_ambito_check`). */
export type FiltroNodoRevision = { ambito: Ambito; genero_id: string | null; mundo_id: string | null; gml_id: string | null };

/** El historial de una referencia (opcionalmente de uno o varios nodos), las más recientes primero, a lo sumo `limite`. */
export async function leerHistorialRevisiones(db: Db, proyeccionId: string, o: { nodos?: readonly FiltroNodoRevision[]; limite: number }): Promise<Resultado<RevisionDb[]>> {
  const nodos = o.nodos ?? [null];
  const juntas: RevisionDb[] = [];
  for (const n of nodos) {
    let c = db.from("revisiones_seguimiento").select(COLUMNAS_REVISION).eq("proyeccion_id", proyeccionId).eq("activo", true);
    if (n) {
      c = c.eq("ambito", n.ambito);
      c = n.genero_id === null ? c.is("genero_id", null) : c.eq("genero_id", n.genero_id);
      c = n.mundo_id === null ? c.is("mundo_id", null) : c.eq("mundo_id", n.mundo_id);
      c = n.gml_id === null ? c.is("gml_id", null) : c.eq("gml_id", n.gml_id);
    }
    const { data, error } = await c.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(o.limite);
    if (error) return { data: [], error };
    juntas.push(...((data ?? []) as RevisionDb[]));
  }
  juntas.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  return { data: juntas.slice(0, o.limite), error: null };
}

/** Inserta una revisión y la devuelve. La única escritura del módulo. */
export async function insertarRevision(db: Db, fila: TablesInsert<"revisiones_seguimiento">): Promise<Resultado<RevisionDb | null>> {
  const { data, error } = await db.from("revisiones_seguimiento").insert(fila).select(COLUMNAS_REVISION).single();
  return { data: (data as RevisionDb | null) ?? null, error };
}
