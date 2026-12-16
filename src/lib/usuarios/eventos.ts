import { ETIQUETA_ROL, esRol } from "@/lib/auth/roles";
import type { Tables } from "@/lib/supabase/database.types";

/**
 * SEG 1 (D-06, decisión 509): historial de la administración de usuarios (`usuario_eventos`). Puro, sin Supabase: lo usan las rutas, la
 * pantalla «Historial» y las pruebas (`tests/seg1.usuarios-eventos.test.ts`).
 *
 * El catálogo de ocho acciones vive aquí y en el trigger `usuario_eventos_valida` de la `0059`. `antes` y `despues` solo llevan `email`,
 * `nombre`, `rol` y `activo` (R9): nunca una contraseña ni un token. El trigger lo vuelve a comprobar en la base.
 */

export const ACCIONES_USUARIO = [
  "crear",
  "editar_nombre",
  "cambiar_rol",
  "desactivar",
  "reactivar",
  "cambiar_clave",
  "eliminar",
  "cambiar_clave_propia",
] as const;

export type AccionUsuario = (typeof ACCIONES_USUARIO)[number];

/** Las únicas claves que pueden ir en `antes` y `despues` (lista blanca, igual que el trigger). */
export const CLAVES_FOTO_PERFIL = ["email", "nombre", "rol", "activo"] as const;

export type FotoPerfil = { email: string; nombre: string | null; rol: string; activo: boolean };
export type FotoPerfilParcial = Partial<FotoPerfil>;

export function esAccionUsuario(v: unknown): v is AccionUsuario {
  return typeof v === "string" && (ACCIONES_USUARIO as readonly string[]).includes(v);
}

/** Solo `email`, `nombre`, `rol` y `activo` del perfil, aunque llegue la fila entera (R9). */
export function fotoPerfil(p: Pick<Tables<"perfiles">, "email" | "nombre" | "rol" | "activo">): FotoPerfil {
  return { email: p.email, nombre: p.nombre, rol: p.rol, activo: p.activo };
}

/** Lee un `antes`/`despues` de la base y se queda solo con las claves de la lista blanca y los tipos esperados. */
export function fotoParcialDeJson(v: unknown): FotoPerfilParcial | null {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const salida: FotoPerfilParcial = {};
  if (typeof o.email === "string") salida.email = o.email;
  if (typeof o.nombre === "string" || o.nombre === null) salida.nombre = o.nombre as string | null;
  if (typeof o.rol === "string") salida.rol = o.rol;
  if (typeof o.activo === "boolean") salida.activo = o.activo;
  return salida;
}

export type CambioEditable = { nombre?: string | null; rol?: string; activo?: boolean };
export type EventoDeCambio = { accion: Extract<AccionUsuario, "editar_nombre" | "cambiar_rol" | "desactivar" | "reactivar">; antes: FotoPerfilParcial; despues: FotoPerfilParcial };

/** El nombre como lo guarda la base: recortado y, si queda vacío, nulo. */
const normalizarNombre = (n: string | null | undefined): string | null => {
  const t = (n ?? "").trim();
  return t === "" ? null : t;
};

/**
 * Los eventos que deja un `editar` (espejo de `guardar_perfil_usuario`): uno por cada cambio EFECTIVO, en el orden nombre, rol, estado, y
 * cada uno con solo la clave que cambió. Si nada cambia, ninguno (R5).
 */
export function eventosDeCambio(antes: Pick<FotoPerfil, "nombre" | "rol" | "activo">, cambios: CambioEditable): EventoDeCambio[] {
  const eventos: EventoDeCambio[] = [];
  if (cambios.nombre !== undefined) {
    const nuevo = normalizarNombre(cambios.nombre);
    if (nuevo !== antes.nombre) eventos.push({ accion: "editar_nombre", antes: { nombre: antes.nombre }, despues: { nombre: nuevo } });
  }
  if (cambios.rol !== undefined && cambios.rol !== antes.rol) {
    eventos.push({ accion: "cambiar_rol", antes: { rol: antes.rol }, despues: { rol: cambios.rol } });
  }
  if (cambios.activo !== undefined && cambios.activo !== antes.activo) {
    eventos.push({ accion: cambios.activo ? "reactivar" : "desactivar", antes: { activo: antes.activo }, despues: { activo: cambios.activo } });
  }
  return eventos;
}

/** Nombre del rol para la pantalla, dentro de una frase («planner», «administrador», «gerente de compras»). */
export function rolEnTexto(rol: string | undefined | null): string {
  if (!rol) return "—";
  return esRol(rol) ? ETIQUETA_ROL[rol].toLowerCase() : rol;
}

type EventoDescribible = { accion: string; antes: FotoPerfilParcial | null; despues: FotoPerfilParcial | null };

/** La columna «Qué» del Historial (§4.3), en castellano llano. Nunca muestra nada que no sea correo, nombre, rol o estado. */
export function describirEvento(e: EventoDescribible): string {
  switch (e.accion) {
    case "crear":
      return `Creó el usuario (${rolEnTexto(e.despues?.rol)})`;
    case "editar_nombre":
      return `Cambió el nombre: ${e.antes?.nombre || "—"} → ${e.despues?.nombre || "—"}`;
    case "cambiar_rol":
      return `Cambió el rol: ${rolEnTexto(e.antes?.rol)} → ${rolEnTexto(e.despues?.rol)}`;
    case "desactivar":
      return "Desactivó";
    case "reactivar":
      return "Reactivó";
    case "cambiar_clave":
      return "Cambió la contraseña";
    case "eliminar":
      return "Eliminó el usuario";
    case "cambiar_clave_propia":
      return "Cambió su propia contraseña";
    default:
      return "Acción desconocida";
  }
}

/** Texto llano de cada acción, para el filtro «Acción» del Historial. */
export const NOMBRE_ACCION: Readonly<Record<AccionUsuario, string>> = {
  crear: "Crear usuario",
  editar_nombre: "Cambiar nombre",
  cambiar_rol: "Cambiar rol",
  desactivar: "Desactivar",
  reactivar: "Reactivar",
  cambiar_clave: "Cambiar contraseña (admin)",
  eliminar: "Eliminar usuario",
  cambiar_clave_propia: "Cambiar su propia contraseña",
};
