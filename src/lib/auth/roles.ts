/**
 * Roles del sistema (docs/PLAN.md §3).
 *
 *   admin      → todo, incluida la administración de usuarios.
 *   planner    → maestros y planificación.
 *   comprador  → consulta venta y stock; registra y edita compras, viajes, embarques y paquetes; importa compras en borrador.
 *   gerente_compras → ve todo, escribe lo mismo que el planner y el comprador y puede tener GM asignados; no gestiona usuarios
 *                     (ficha 00b, decisiones 275 a 282).
 *
 * Regla de código (00b §3.1, R-8): fuera de este archivo y de `src/lib/nav.ts` nadie compara un rol con un literal; se usan los
 * predicados de abajo. `tests/auth.roles.estatico.test.ts` lo vigila.
 */
export const ROLES = ["admin", "planner", "comprador", "gerente_compras"] as const;

export type Rol = (typeof ROLES)[number];

export const ETIQUETA_ROL: Record<Rol, string> = {
  admin: "Administrador",
  planner: "Planner",
  comprador: "Comprador",
  gerente_compras: "Gerente de compras",
};

export const DESCRIPCION_ROL: Record<Rol, string> = {
  admin: "Acceso completo y administración de usuarios.",
  planner: "Edita maestros y trabaja la planificación.",
  comprador: "Consulta venta y stock; registra y edita compras, viajes, embarques y paquetes; importa compras en borrador.",
  gerente_compras: "Ve todo y escribe lo mismo que el planner y el comprador; puede tener GM asignados; no gestiona usuarios.",
};

export function esRol(valor: unknown): valor is Rol {
  return typeof valor === "string" && (ROLES as readonly string[]).includes(valor);
}

/** Cualquier valor de la BD o del cliente → un Rol válido (por defecto, el más restringido). */
export function normalizarRol(valor: unknown): Rol {
  return esRol(valor) ? valor : "comprador";
}

export function esAdmin(rol: Rol): rol is "admin" {
  return rol === "admin";
}

/**
 * Roles que escriben como el planner (admin, planner y gerente de compras): el rol del actor de la mesa y del seguimiento, y el que
 * guardan `decisiones_lamina.rol` y `revisiones_seguimiento.rol` (00b §2.2).
 */
export type RolPlanificacion = Exclude<Rol, "comprador">;

/**
 * Quién puede crear y editar maestros (árbol, marcas, tiendas…) y escribir todo lo del planner: admin, planner y gerente de compras.
 * Es el predicado de `requirePlanner` (decisión 275), que por eso devuelve el rol ya estrechado a `RolPlanificacion`.
 */
export function puedeEditarMaestros(rol: Rol): rol is RolPlanificacion {
  return rol === "admin" || rol === "planner" || rol === "gerente_compras";
}

/** Roles con `puedeEditarMaestros`, en el orden de `ROLES` (para filtros `.in("rol", …)` en las consultas). */
export const ROLES_EDITAN_MAESTROS: readonly RolPlanificacion[] = ROLES.filter(puedeEditarMaestros);

/** Ve todo lo que ve el admin (venta, Planificación, enlaces a la proyección…): todos menos el comprador. */
export function veTodo(rol: Rol): boolean {
  return rol !== "comprador";
}

/** Entra a `/usuarios` y a `GET /api/usuarios`: admin y gerente de compras (este en solo lectura, decisión 277). */
export function puedeVerUsuarios(rol: Rol): boolean {
  return rol === "admin" || rol === "gerente_compras";
}

/** Crea, cambia el rol, activa, desactiva, resetea la clave y elimina usuarios: solo el admin. */
export function puedeGestionarUsuarios(rol: Rol): boolean {
  return esAdmin(rol);
}

/** Entra a Administración → Aprobadores de compras (08h §4.3): el admin la edita; el gerente de compras la ve en solo lectura. */
export function puedeVerAprobadores(rol: Rol): boolean {
  return rol === "admin" || rol === "gerente_compras";
}

/** Designa y quita aprobadores JPA y SA (`PUT /api/compras/aprobadores`, `requireAdmin`): solo el admin. */
export function puedeDesignarAprobadores(rol: Rol): boolean {
  return esAdmin(rol);
}

/** Roles que pueden ser responsables de combinaciones género × mundo (M1b). */
export type RolResponsableGm = Extract<Rol, "comprador" | "gerente_compras">;

/** Puede ser responsable de combinaciones género × mundo (M1b): comprador y gerente de compras (decisión 279). */
export function puedeSerResponsableGm(rol: Rol): rol is RolResponsableGm {
  return rol === "comprador" || rol === "gerente_compras";
}

/** Roles que pueden ser responsables de un viaje, embarque o paquete (08b). */
export type RolResponsableViaje = Extract<Rol, "comprador" | "admin" | "gerente_compras">;

/** Puede ser responsable de un viaje, embarque o paquete (08b): comprador, admin y gerente de compras; el planner no (decisión 279). */
export function puedeSerResponsableViaje(rol: Rol): rol is RolResponsableViaje {
  return rol === "comprador" || rol === "admin" || rol === "gerente_compras";
}

/** El actor `restringido` de compras (08g, 0034): solo el comprador (borrador propio, sin carga inicial). */
export function esRestringidoEnCompras(rol: Rol): boolean {
  return rol === "comprador";
}

/**
 * En las tablas de llegadas de Compras › Flujo ve solo las de las filas de sus GM (ficha 08h, decisión 297): el comprador. Gerente de compras,
 * planner y admin ven todas. Es una regla de PRESENTACIÓN, no de seguridad: el comprador ve esas compras por otros caminos (Compras, «Por
 * cerrar», tarjetas de embarques, la lista del Flujo).
 */
export function veSoloSusGmEnLlegadas(rol: Rol): boolean {
  return rol === "comprador";
}

/**
 * «Comprar» desde un hueco (ficha 08i, decisión 350): para el comprador el botón va DESTACADO solo en las filas de sus GM (en las demás, discreto);
 * admin, planner y gerente de compras lo ven destacado en toda fila con falta o quiebre. Predicado propio, separado de `veSoloSusGmEnLlegadas`
 * (la 297 y esta regla pueden separarse). Es una regla de PRESENTACIÓN: «Nueva compra» sigue abierta a cualquier GML (decisión 109).
 */
export function limitaComprarASusGm(rol: Rol): boolean {
  return rol === "comprador";
}

/**
 * Línea de descuadre de Inicio (UX 8, §3.3; pregunta 5, decisión 494 propuesta): «tus líneas» son, para el comprador, solo las de sus
 * combinaciones (`mia`); admin, planner y gerente de compras cuentan todas (aunque el gerente con combinaciones abra la grilla en «Mis GM»).
 * Predicado propio, separado de `veSoloSusGmEnLlegadas` y `limitaComprarASusGm`. Regla de PRESENTACIÓN: el comprador ya recibe todas las líneas.
 */
export function cuentaSoloSusLineasEnInicio(rol: Rol): boolean {
  return rol === "comprador";
}

/** Perfil tal como lo devuelve `/api/auth/me` y lo recibe el AppShell. */
export type PerfilCliente = {
  id: string;
  email: string;
  nombre: string | null;
  rol: Rol;
};
