import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables, TablesInsert } from "@/lib/supabase/database.types";
import type { Rol } from "@/lib/auth/roles";
import type { AccionUsuario, FotoPerfilParcial } from "./eventos";

/**
 * SEG 1 (D-06, R7): inserción directa en `usuario_eventos` de las acciones que solo tocan Auth (`cambiar_clave`, `eliminar` y
 * `cambiar_clave_propia`). Las de perfil (crear, nombre, rol, estado) las escribe `guardar_perfil_usuario` en la misma transacción.
 *
 * Se llama APENAS Auth responde bien. Nunca lanza: si la inserción falla, la acción ya hecha no se deshace, queda en el log con la acción y
 * el id del afectado (sin correos) y la respuesta sigue siendo de éxito.
 */

export type ActorEvento = { id: string; email: string; nombre: string | null; rol: Rol };

/** El actor de un evento: el perfil y el rol que dio el guard. */
export function actorDeEvento(perfil: Pick<Tables<"perfiles">, "id" | "email" | "nombre">, rol: Rol): ActorEvento {
  return { id: perfil.id, email: perfil.email, nombre: perfil.nombre, rol };
}

export type EventoUsuarioNuevo = {
  solicitud_id: string;
  accion: AccionUsuario;
  objetivo: { id: string; email: string };
  actor: ActorEvento;
  antes?: FotoPerfilParcial | null;
  despues?: FotoPerfilParcial | null;
};

/** La fila a insertar. `antes` y `despues` ya vienen recortados a la lista blanca (`fotoPerfil`). */
export function filaEventoUsuario(e: EventoUsuarioNuevo): TablesInsert<"usuario_eventos"> {
  return {
    solicitud_id: e.solicitud_id,
    accion: e.accion,
    objetivo_id: e.objetivo.id,
    objetivo_email: e.objetivo.email,
    actor_id: e.actor.id,
    actor_email: e.actor.email,
    actor_nombre: e.actor.nombre,
    actor_rol: e.actor.rol,
    antes: e.antes ?? null,
    despues: e.despues ?? null,
  };
}

export async function insertarEventosUsuario(db: SupabaseClient<Database>, eventos: readonly EventoUsuarioNuevo[]): Promise<boolean> {
  if (eventos.length === 0) return true;
  try {
    const { error } = await db.from("usuario_eventos").insert(eventos.map(filaEventoUsuario));
    if (!error) return true;
    for (const e of eventos) console.error("[usuarios] evento no registrado", { accion: e.accion, objetivo_id: e.objetivo.id, code: error.code });
    return false;
  } catch {
    for (const e of eventos) console.error("[usuarios] evento no registrado", { accion: e.accion, objetivo_id: e.objetivo.id });
    return false;
  }
}
