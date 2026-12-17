import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/supabase/database.types";
import { MAX_HISTORIAL_PARAMETROS } from "./tipos-api";

/**
 * Datos de Necesidades de compra (solo servidor; ficha 08l, §2.3). ÚNICO archivo de `src/` que nombra `necesidades_parametros` y
 * `guardar_parametros_necesidades`. Recibe el cliente que el handler abre con `supabaseAdmin()`. Nunca escribe la tabla directo: la única
 * escritura es la función (que inserta la versión siguiente bajo un candado), por `.rpc(`.
 */

type Db = SupabaseClient<Database>;
type Resultado<T> = { data: T; error: PostgrestError | null };

export type FilaParametrosNecesidadesDb = Tables<"necesidades_parametros">;

/** Sin `id` ni `perfil_id`: no viajan a ninguna respuesta. */
export const COLUMNAS_PARAMETROS_NECESIDADES =
  "version, objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, fin_verano, fin_invierno, objetivo_fuera, nota, usuario_nombre, created_at";

export type ParametrosNecesidadesLeidos = Pick<
  FilaParametrosNecesidadesDb,
  | "version"
  | "objetivo"
  | "reposicion"
  | "desde_offset"
  | "hasta_offset"
  | "lead_meses"
  | "base_venta"
  | "fin_verano"
  | "fin_invierno"
  | "objetivo_fuera"
  | "nota"
  | "usuario_nombre"
  | "created_at"
>;

/**
 * Las últimas versiones, la más nueva primero (la primera es la vigente). Son a lo sumo `MAX_HISTORIAL_PARAMETROS`: no hace falta paginar. La
 * tabla es de solo inserción y `version` es única, así que el orden es estable.
 */
export async function leerVersionesParametrosNecesidades(d: Db, limite: number = MAX_HISTORIAL_PARAMETROS): Promise<Resultado<ParametrosNecesidadesLeidos[]>> {
  const { data, error } = await d.from("necesidades_parametros").select(COLUMNAS_PARAMETROS_NECESIDADES).order("version", { ascending: false }).limit(limite);
  return { data: (data ?? []) as ParametrosNecesidadesLeidos[], error };
}

/** Lo que recibe la función en `p_parametros` (los valores ya validados por zod). */
export type ParametrosNecesidadesGuardar = {
  objetivo: number;
  reposicion: number;
  desde_offset: number;
  hasta_offset: number;
  lead_meses: number;
  base_venta: string;
  nota: string | null;
  /** 08l2 (0063): opcionales; si faltan, la función conserva los de la vigente. */
  fin_verano?: number;
  fin_invierno?: number;
  objetivo_fuera?: number;
};

/** Quién guarda, desde la sesión (nunca del cuerpo). */
export type ActorNecesidades = { perfil_id: string; usuario_nombre: string };

/**
 * `guardar_parametros_necesidades`: con `p_base_version` vieja devuelve `{ ok: false, motivo: "parametros_cambiaron", version }`; con los mismos
 * valores que la vigente, `{ ok: true, accion: "sin_cambios", vigente }`; si no, inserta la versión siguiente y devuelve `{ ok: true, accion:
 * "guardada", vigente }`.
 */
export function rpcGuardarParametrosNecesidades(d: Db, baseVersion: number, parametros: ParametrosNecesidadesGuardar, actor: ActorNecesidades) {
  return d.rpc("guardar_parametros_necesidades", {
    p_base_version: baseVersion,
    p_parametros: parametros,
    p_actor: actor,
  });
}
