import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json, Tables } from "@/lib/supabase/database.types";
import { leerTodo } from "@/lib/arbol/consultas";
import type { GrupoLote, RegistroAEscribir } from "./plan";
import type { EfectoGMApi, FiltroLote, ResumenLoteApi, TipoLote } from "./tipos-api";

/**
 * Acceso a datos de la aprobación en bloque (ficha 07g, §3). ÚNICO archivo de `src/` que nombra las funciones `aplicar_lote_proyeccion` y
 * `devolver_cola_larga` (ficha 07h §8.1 b, migración 0042) y las tablas
 * `proyeccion_lotes` y `proyeccion_lote_filas`. Las tablas de M7 (`proyeccion_filas`, `proyeccion_fila_anios`…) se leen por las funciones exportadas de
 * `src/lib/proyeccion/consultas.ts`. Solo servidor, con el cliente `supabaseAdmin()` que pasa quien llama.
 *
 * Los timestamps (`updated_at_esperado`, `calculado_at_esperado`) viajan como TEXTO tal como los devolvió la base, sin pasar por `Date` (pierde los
 * microsegundos): la función SQL los compara como `timestamptz`.
 */

type Db = SupabaseClient<Database>;
type Resultado<T> = { data: T; error: PostgrestError | null };

export type LoteDb = Tables<"proyeccion_lotes">;
export type LoteFilaDb = Tables<"proyeccion_lote_filas">;

/** La cabecera del lote que viaja a la función (§2.5). */
export type CabeceraLotePayload = {
  id: string;
  confirmacion_id: string;
  proyeccion_id: string;
  tipo: TipoLote;
  revierte_lote_id?: string;
  anio: number;
  huella_cuerpo: string;
  /** `proyecciones.calculado_at` tal como lo devolvió la base (texto). */
  calculado_at_esperado: string;
  filtro: FiltroLote;
  efecto_gm_previsto: EfectoGMApi[];
  revision_confirmada: boolean;
  propuestas_gm: string[];
  nota?: string;
  perfil_id: string;
  usuario_nombre: string | null;
};

/** `evento_id` (07k, R8): el evento `lote_aprobacion` o `deshacer` de la viva; la función lo escribe en cada registro (o `null` si no viene). */
export type PayloadLote = { lote: CabeceraLotePayload; grupos: GrupoLote[]; evento_id?: string };

/** Una fila de la respuesta de la función (`respuesta_lote_proyeccion`): lo que de verdad quedó guardado. */
export type FilaRespuestaLote = {
  fila_id: string | null;
  fila_clave: string;
  anio: number;
  gm_clave: string;
  fuente: string;
  resultado: "aplicada" | "rechazada";
  codigo: string | null;
  valor: number | null;
  valor_actual: number | null;
};

export type RespuestaLoteDb = { lote_id: string; repetido: boolean; resumen: ResumenLoteApi; filas: FilaRespuestaLote[] };

/**
 * `aplicar_lote_proyeccion(p)`: UNA llamada, UNA transacción. Un error de la función (SQLSTATE `LP001` a `LP008`, `40P01`) llega en `error.code` y lo traduce
 * `servicio.ts`.
 */
export async function aplicarLoteDb(db: Db, payload: PayloadLote): Promise<Resultado<RespuestaLoteDb | null>> {
  const { data, error } = await db.rpc("aplicar_lote_proyeccion", { p: payload as unknown as Json });
  if (error) return { data: null, error };
  return { data: (data as unknown as RespuestaLoteDb | null) ?? null, error: null };
}

/** Un lote por id (cualquier proyección); `data` es `null` si no existe. */
export async function leerLoteDb(db: Db, id: string): Promise<Resultado<LoteDb | null>> {
  const { data, error } = await db.from("proyeccion_lotes").select("*").eq("id", id).maybeSingle();
  return { data, error };
}

/** Los lotes de una proyección, del más reciente al más antiguo (orden estable por `created_at` e `id`), paginados. */
export function leerLotesDeProyeccionDb(db: Db, proyeccionId: string): Promise<Resultado<LoteDb[]>> {
  return leerTodo<LoteDb>((d, h) =>
    db.from("proyeccion_lotes").select("*").eq("proyeccion_id", proyeccionId).order("created_at", { ascending: false }).order("id").range(d, h)
  );
}

/** Los lotes de una confirmación (todas sus tandas) dentro de una proyección, del más antiguo al más reciente. */
export function leerLotesDeConfirmacionDb(db: Db, proyeccionId: string, confirmacionId: string): Promise<Resultado<LoteDb[]>> {
  return leerTodo<LoteDb>((d, h) =>
    db
      .from("proyeccion_lotes")
      .select("*")
      .eq("proyeccion_id", proyeccionId)
      .eq("confirmacion_id", confirmacionId)
      .order("created_at")
      .order("id")
      .range(d, h)
  );
}

/** Los lotes de reversión de un lote (`revierte_lote_id`), para saber cuántas de sus filas ya se devolvieron a la propuesta. */
export function leerReversionesDeLoteDb(db: Db, loteId: string): Promise<Resultado<LoteDb[]>> {
  return leerTodo<LoteDb>((d, h) => db.from("proyeccion_lotes").select("*").eq("revierte_lote_id", loteId).order("created_at").order("id").range(d, h));
}

/** Las filas guardadas de un lote (aplicadas y rechazadas), en un orden estable, paginadas. */
export function leerFilasDeLoteDb(db: Db, loteId: string): Promise<Resultado<LoteFilaDb[]>> {
  return leerTodo<LoteFilaDb>((d, h) =>
    db.from("proyeccion_lote_filas").select("*").eq("lote_id", loteId).order("gm_clave").order("fila_clave").order("anio").order("id").range(d, h)
  );
}

/** Los lotes `revertir_cola_larga` que deshacen un `devolver_cola_larga` (`deshace_lote_id`, ficha 07h §8.1 b). */
export function leerDeshacesDeLoteDb(db: Db, loteId: string): Promise<Resultado<LoteDb[]>> {
  return leerTodo<LoteDb>((d, h) => db.from("proyeccion_lotes").select("*").eq("deshace_lote_id", loteId).order("created_at").order("id").range(d, h));
}

/** Las líneas de varios lotes (los `revertir_cola_larga` de un lote devuelto: qué registros ya se restauraron), paginadas. */
export function leerFilasDeLotesDb(db: Db, loteIds: readonly string[]): Promise<Resultado<LoteFilaDb[]>> {
  if (loteIds.length === 0) return Promise.resolve({ data: [], error: null });
  return leerTodo<LoteFilaDb>((d, h) =>
    db.from("proyeccion_lote_filas").select("*").in("lote_id", [...loteIds]).order("lote_id").order("fila_clave").order("anio").order("id").range(d, h)
  );
}

/**
 * 07g §13.1 S2 (`0.21.0`): de unos ids de perfil, los que todavía existen en `perfiles` (solo lectura). El «Deshacer» de la cola larga restaura
 * `decidido_por_id = null` (con el nombre) cuando el autor de la decisión fotografiada se borró, como hace `devolver_cola_larga` en SQL.
 */
export async function leerPerfilesExistentesDb(db: Db, ids: readonly string[]): Promise<Resultado<Set<string>>> {
  const unicos = [...new Set(ids)].sort();
  const existentes = new Set<string>();
  for (let i = 0; i < unicos.length; i += 200) {
    const { data, error } = await db.from("perfiles").select("id").in("id", unicos.slice(i, i + 200));
    if (error) return { data: existentes, error };
    for (const f of data ?? []) existentes.add(f.id);
  }
  return { data: existentes, error: null };
}

// ─── `devolver_cola_larga(p)` (ficha 07h §8.1 b, migración 0042) ───

/** La cabecera de un lote `devolver_cola_larga` o `revertir_cola_larga`. */
export type CabeceraColaLargaPayload = {
  id: string;
  confirmacion_id: string;
  proyeccion_id: string;
  tipo: "devolver_cola_larga" | "revertir_cola_larga";
  /** Solo (y siempre) en `revertir_cola_larga`. */
  deshace_lote_id?: string;
  anio: number;
  huella_cuerpo: string;
  calculado_at_esperado: string;
  filtro: FiltroLote;
  efecto_gm_previsto: EfectoGMApi[];
  revision_confirmada: boolean;
  propuestas_gm: string[];
  nota?: string;
  perfil_id: string;
  usuario_nombre: string | null;
};

/** Una fila del payload: sin grupos ni `registros_lectura`; las que TypeScript ya rechazó van con `rechazo` y sin `registros`. */
export type FilaColaLargaPayload = {
  fila_id: string;
  fila_clave: string;
  gm_clave: string;
  anio: number;
  decidido_esperado?: number;
  valor_actual?: number;
  decidido_anterior?: number;
  rechazo?: string;
  registros?: RegistroAEscribir[];
};

/** `evento_id` (07k, R8): el evento `lote_cola_larga` o `deshacer` de la viva. */
export type PayloadColaLarga = { lote: CabeceraColaLargaPayload; filas: FilaColaLargaPayload[]; evento_id?: string };

/**
 * `devolver_cola_larga(p)`: UNA llamada, UNA transacción. Sus errores (SQLSTATE `DC001` a `DC009`, `40P01`, `55P03`, `57014`) llegan en `error.code` y los traduce
 * `servicio-cola-larga.ts`. Devuelve la misma forma que `aplicar_lote_proyeccion` (`respuesta_lote_proyeccion`).
 */
export async function devolverColaLargaDb(db: Db, payload: PayloadColaLarga): Promise<Resultado<RespuestaLoteDb | null>> {
  const { data, error } = await db.rpc("devolver_cola_larga", { p: payload as unknown as Json });
  if (error) return { data: null, error };
  return { data: (data as unknown as RespuestaLoteDb | null) ?? null, error: null };
}

/**
 * 07j E2 (§5.7, R30): los ids de los lotes `mesa` de una proyección. «Reaprobar» de 07g no toma los registros que escribió la mesa (su
 * `decision_lote_id` es uno de estos): lo aprobado en la mesa no se pisa con la propuesta del método.
 */
export async function leerIdsLotesMesaDb(db: Db, proyeccionId: string): Promise<Resultado<Set<string>>> {
  const r = await leerTodo<{ id: string }>((d, h) => db.from("proyeccion_lotes").select("id").eq("proyeccion_id", proyeccionId).eq("tipo", "mesa").order("id").range(d, h));
  return { data: new Set(r.data.map((x) => x.id)), error: r.error };
}
