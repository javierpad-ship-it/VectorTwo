import { ETIQUETA_ROL } from "@/lib/auth/roles";
import { ACCIONES_USUARIO, esAccionUsuario, type AccionUsuario } from "@/lib/usuarios/eventos";
import type { ObjetivoHistorial, UsuarioEventoApi } from "@/lib/usuarios/tipos-api";

/**
 * SEG 1 (§4.3, decisión 509): lógica pura de la pestaña «Historial» de Usuarios (solo admin). Sin React ni red: la usan
 * `historial-usuarios.tsx` y las pruebas (`tests/seg1.usuarios-pantalla.test.ts`).
 */

export const RUTA_HISTORIAL = "/api/usuarios/eventos";

export const TEXTO_HISTORIAL_VACIO = "Todavía no hay cambios registrados. El historial empieza con la versión 0.36.0.";
export const TEXTO_HISTORIAL_SIN_COINCIDENCIAS = "Ningún cambio coincide con estos filtros.";

export type FiltrosHistorial = { objetivo: string; accion: AccionUsuario | "" };
export const FILTROS_HISTORIAL_VACIOS: FiltrosHistorial = { objetivo: "", accion: "" };

export const hayFiltrosHistorial = (f: FiltrosHistorial): boolean => f.objetivo !== "" || f.accion !== "";

/** Una acción del filtro tal como llega del `<select>`: una del catálogo o «Todas» (`""`). */
export const accionDeFiltro = (v: string): AccionUsuario | "" => (esAccionUsuario(v) ? v : "");

/** `GET /api/usuarios/eventos` con los filtros puestos y, para «Mostrar más», el cursor (`antes`, el `siguiente` de la página anterior). */
export function urlHistorial(f: FiltrosHistorial, antes: string | null = null): string {
  const q = new URLSearchParams();
  if (f.objetivo !== "") q.set("objetivo", f.objetivo);
  if (f.accion !== "") q.set("accion", f.accion);
  if (antes) q.set("antes", antes);
  const s = q.toString();
  return s === "" ? RUTA_HISTORIAL : `${RUTA_HISTORIAL}?${s}`;
}

export type OpcionUsuarioHistorial = { id: string; texto: string };

/**
 * El filtro «Usuario» (hallazgo M12): la UNIÓN de los perfiles de hoy y de los usuarios que aparecen en el historial, sin repetir y ordenada
 * por correo. Un usuario del historial que ya no existe sale con «(eliminado)»; uno que existe toma el correo de hoy.
 */
export function opcionesUsuarioHistorial(
  perfiles: readonly { id: string; email: string }[],
  objetivos: readonly ObjetivoHistorial[] | null,
): OpcionUsuarioHistorial[] {
  const porId = new Map<string, { email: string; eliminado: boolean }>();
  for (const p of perfiles) porId.set(p.id, { email: p.email, eliminado: false });
  for (const o of objetivos ?? []) {
    if (!porId.has(o.id)) porId.set(o.id, { email: o.email, eliminado: !o.vigente });
  }
  return [...porId.entries()]
    .sort(([ia, a], [ib, b]) => a.email.localeCompare(b.email, "es") || ia.localeCompare(ib))
    .map(([id, u]) => ({ id, texto: u.eliminado ? `${u.email} (eliminado)` : u.email }));
}

/** Las acciones del filtro «Acción», en el orden del catálogo. */
export const ACCIONES_FILTRO: readonly AccionUsuario[] = ACCIONES_USUARIO;

/** La columna «Quién»: el nombre del actor (o su correo si no tenía) y su rol al actuar. */
export function quienDelEvento(e: Pick<UsuarioEventoApi, "actor_nombre" | "actor_email" | "actor_rol">): { nombre: string; rol: string } {
  return { nombre: e.actor_nombre?.trim() || e.actor_email, rol: ETIQUETA_ROL[e.actor_rol] };
}

/** La columna «A quién»: el correo del afectado, con «(eliminado)» si ya no existe. */
export function aQuienDelEvento(e: Pick<UsuarioEventoApi, "objetivo_email" | "objetivo_vigente">): string {
  return e.objetivo_vigente ? e.objetivo_email : `${e.objetivo_email} (eliminado)`;
}

/** Suma una página de «Mostrar más» a lo que ya se ve, sin repetir eventos. */
export function unirPagina(previos: readonly UsuarioEventoApi[], nuevos: readonly UsuarioEventoApi[]): UsuarioEventoApi[] {
  const vistos = new Set(previos.map((e) => e.id));
  return [...previos, ...nuevos.filter((e) => !vistos.has(e.id))];
}
