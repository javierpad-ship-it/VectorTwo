import { normalizarRol } from "@/lib/auth/roles";
import type { Tables } from "@/lib/supabase/database.types";
import { esAccionUsuario, fotoParcialDeJson } from "./eventos";
import type { ObjetivoHistorial, UsuarioEventoApi } from "./tipos-api";

/**
 * SEG 1 (§3.5.5): piezas puras de `GET /api/usuarios/eventos` (el Historial de Usuarios, solo admin). Las prueban
 * `tests/seg1.usuarios-eventos-api.test.ts` y `tests/seg1.usuarios-eventos.test.ts`.
 */

export const LIMITE_HISTORIAL_DEFECTO = 50;
export const LIMITE_HISTORIAL_MAXIMO = 200;
export const MENSAJE_CURSOR_PERDIDO = "Ese punto del historial ya no está; vuelve a cargar.";

/**
 * SEGURIDAD: el `created_at` del cursor se interpola dentro del `.or()` de PostgREST, que no lo escapa. Aunque lo lee el servidor de la
 * base (no llega del cliente), se exige la forma ISO completa antes de usarlo; el id ya viene validado como uuid por zod.
 */
const INSTANTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El `.or()` de la página siguiente: lo anterior al cursor en el orden `(created_at desc, id desc)`. `null` si el cursor no es válido. */
export function filtroCursorHistorial(cursor: { created_at: string; id: string }): string | null {
  if (!INSTANTE.test(cursor.created_at) || !UUID.test(cursor.id)) return null;
  return `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`;
}

/** Una fila de `usuario_eventos` en la forma de la API. Una acción fuera del catálogo (no debería existir: la frena el trigger) se descarta. */
export function eventoApi(fila: Tables<"usuario_eventos">, vigentes: ReadonlySet<string>): UsuarioEventoApi | null {
  if (!esAccionUsuario(fila.accion)) return null;
  return {
    id: fila.id,
    created_at: fila.created_at,
    solicitud_id: fila.solicitud_id,
    accion: fila.accion,
    objetivo_id: fila.objetivo_id,
    objetivo_email: fila.objetivo_email,
    objetivo_vigente: vigentes.has(fila.objetivo_id),
    actor_id: fila.actor_id,
    actor_email: fila.actor_email,
    actor_nombre: fila.actor_nombre,
    actor_rol: normalizarRol(fila.actor_rol),
    antes: fotoParcialDeJson(fila.antes),
    despues: fotoParcialDeJson(fila.despues),
  };
}

/**
 * Los `objetivo_id` distintos del historial con el correo de su evento MÁS RECIENTE. `filas` llega ordenada de lo más nuevo a lo más viejo:
 * la primera aparición de cada id es la que vale. La salida va ordenada por correo (como la muestra el filtro).
 */
export function objetivosDelHistorial(
  filas: readonly Pick<Tables<"usuario_eventos">, "objetivo_id" | "objetivo_email">[],
  vigentes: ReadonlySet<string>
): ObjetivoHistorial[] {
  const vistos = new Map<string, ObjetivoHistorial>();
  for (const f of filas) {
    if (!vistos.has(f.objetivo_id)) vistos.set(f.objetivo_id, { id: f.objetivo_id, email: f.objetivo_email, vigente: vigentes.has(f.objetivo_id) });
  }
  return [...vistos.values()].sort((a, b) => a.email.localeCompare(b.email, "es") || a.id.localeCompare(b.id));
}
