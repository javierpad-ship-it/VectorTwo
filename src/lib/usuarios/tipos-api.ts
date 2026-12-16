import type { Rol } from "@/lib/auth/roles";
import type { AccionUsuario, FotoPerfilParcial } from "./eventos";

/**
 * SEG 1: formas JSON de las rutas nuevas de usuarios y de «Mi cuenta» (contratos para la pantalla).
 *
 *   GET  /api/usuarios/eventos  (requireAdmin)  → 200 { data: HistorialUsuariosApi }
 *   POST /api/cuenta/clave      (requireUser)   → 200 { data: ClaveCambiadaApi }
 */

/** Un evento del Historial. `objetivo_vigente`: el afectado existe hoy en `perfiles` (si no, la pantalla añade «(eliminado)»). */
export type UsuarioEventoApi = {
  id: string;
  created_at: string;
  solicitud_id: string;
  accion: AccionUsuario;
  objetivo_id: string;
  objetivo_email: string;
  objetivo_vigente: boolean;
  actor_id: string;
  actor_email: string;
  actor_nombre: string | null;
  actor_rol: Rol;
  antes: FotoPerfilParcial | null;
  despues: FotoPerfilParcial | null;
};

/** Para el filtro «Usuario» (hallazgo M12): los `objetivo_id` distintos del historial, con el correo de su evento más reciente. */
export type ObjetivoHistorial = { id: string; email: string; vigente: boolean };

/**
 * `siguiente`: el cursor para «Mostrar más» (el `id` del último evento de la página; se manda como `antes`), o `null` si no hay más.
 * `objetivos`: solo en la primera página (sin `antes`); `null` en las siguientes.
 */
export type HistorialUsuariosApi = { eventos: UsuarioEventoApi[]; siguiente: string | null; objetivos: ObjetivoHistorial[] | null };

export type ClaveCambiadaApi = { cambiada: true };
