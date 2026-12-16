import type { Json, Tables } from "@/lib/supabase/database.types";

/**
 * SEG 1 (§2.1.3): lectura del resultado de `guardar_perfil_usuario`, `{ perfil: <fila de perfiles>, eventos: <n> }`. Pura: si la forma no es
 * la esperada devuelve `null` (la ruta responde 500 en vez de mandar a la pantalla algo a medias).
 */

/** Códigos propios de `guardar_perfil_usuario`. */
export const CODIGO_OBJETIVO_NO_ENCONTRADO = "UE001";
export const CODIGO_PAYLOAD_INVALIDO = "UE002";

const esTexto = (v: unknown): v is string => typeof v === "string";

export function leerResultadoGuardarPerfil(data: Json | null): Tables<"perfiles"> | null {
  if (data === null || typeof data !== "object" || Array.isArray(data)) return null;
  const p = data.perfil;
  if (p === null || p === undefined || typeof p !== "object" || Array.isArray(p)) return null;
  const { id, email, nombre, rol, activo, created_at, updated_at } = p;
  if (!esTexto(id) || !esTexto(email) || !(nombre === null || esTexto(nombre)) || !esTexto(rol) || typeof activo !== "boolean") return null;
  if (!esTexto(created_at) || !esTexto(updated_at)) return null;
  return { id, email, nombre, rol, activo, created_at, updated_at };
}
