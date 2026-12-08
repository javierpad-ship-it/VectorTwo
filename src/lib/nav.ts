import type { Rol } from "@/lib/auth/roles";

export type NavLink = {
  href: string;
  label: string;
  /** Roles que ven el item. Si falta, lo ven todos los de la sección. */
  roles?: Rol[];
  /** Activo solo con coincidencia exacta (para padres con hijos). */
  exact?: boolean;
  /** Marcado mientras el módulo que lo construye no esté listo. */
  pendiente?: string;
  /** Pestaña de la página a la que apunta el item (`?pestana=`): activo solo con esa pestaña. */
  pestana?: string;
  /** Pestañas que pertenecen a OTRO item de la misma página: con ellas este item no se marca activo. */
  sinPestanas?: string[];
  /** Ayuda del item (`title` en el menú): p. ej. la sigla de siempre cuando la etiqueta la escribe en palabras. */
  ayuda?: string;
  /**
   * Pantalla de tablas anchas (informe de UX, A1): el contenido usa todo el ancho, con tope de 1800 px, en vez de la columna de lectura de
   * 1152 px. Lo heredan sus subrutas.
   */
  ancho?: "amplio";
};

export type NavSection = {
  title: string;
  roles: Rol[];
  links: NavLink[];
};

// Única lista de roles permitida fuera de `roles.ts` (00b §3.1, R-8). El gerente de compras ve todo (decisión 275) salvo las herramientas
// del admin: Motor de IA y Migración del prototipo; Usuarios lo ve en solo lectura (decisión 277).
const TODOS: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];
const PLANIFICACION: Rol[] = ["admin", "planner", "gerente_compras"];
const ADMINISTRACION: Rol[] = ["admin", "gerente_compras"];
const SOLO_ADMIN: Rol[] = ["admin"];

/** Los tres grupos de Planificación de la opción B (ficha 07j §4.8). */
export const SECCION_DECIDIR = "Planificación · Decidir";
export const SECCION_PROYECCION = "Planificación · Proyección en detalle";
export const SECCION_DATOS = "Planificación · Datos";
export const SECCIONES_PLANIFICACION = [SECCION_DECIDIR, SECCION_PROYECCION, SECCION_DATOS] as const;

/**
 * Única fuente de verdad del menú. De acá salen los links del sidebar y el
 * guard que impide entrar a una ruta por URL directa (`puedeVerRuta`).
 *
 * Los items marcados `pendiente` apuntan a módulos que todavía no existen:
 * se muestran deshabilitados para que el menú ya refleje el plan completo
 * de la Fase 1 (docs/PLAN.md §4).
 */
// Orden fijado por Javier (2026-11-02): Inicio, Compras, Planificación, Maestros, Administración.
export const NAV_SECTIONS: NavSection[] = [
  {
    title: "General",
    roles: TODOS,
    links: [{ href: "/", label: "Inicio", exact: true }],
  },
  {
    // M8: huecos, flujo mensual y compras. La sección es de TODOS los roles: el comprador mira los huecos y el flujo y registra sus
    // compras (M9a). `puedeVerRuta` usa esta misma lista como guard de la ruta, así que `/compras/registro` también va con TODOS en
    // lectura; los botones de escritura (importar, confirmar ingreso, quitar, cancelar) se ocultan por rol en la pantalla y la API
    // los exige con `requirePlanner`. `/compras/agrupadores` (08b) es la excepción: los tres roles escriben agrupadores.
    title: "Compras",
    roles: TODOS,
    links: [
      { href: "/compras", label: "Huecos", exact: true },
      { href: "/compras/flujo", label: "Flujo mensual", ancho: "amplio" },
      { href: "/compras/registro", label: "Registro de compras", ancho: "amplio" },
      // 08b: viajes, embarques y paquetes de las compras. Los tres roles leen y escriben (decisión 92); cerrar, reabrir y cancelar se ocultan por rol.
      { href: "/compras/agrupadores", label: "Viajes y embarques", ancho: "amplio" },
      // 08c: fotos de las líneas, pensada para el celular. Los tres roles ven y escriben (fotos, descripción y modelo); limpiar huérfanas es del
      // admin dentro de la pantalla y la API lo exige con requireAdmin. Sin `roles`: `puedeVerRuta` autoriza por prefijo (ficha 08c §4.1).
      { href: "/compras/fotos", label: "Fotos" },
      // 08c: fichas de proveedores (maestro de importación). Los tres roles crean y editan (decisión 28); desactivar, eliminar y «intercompany» se
      // ocultan al comprador en la pantalla y la API los exige con requirePlanner. Sin `roles`: `puedeVerRuta` autoriza por prefijo (ficha 08c §4.1).
      { href: "/compras/proveedores", label: "Proveedores" },
    ],
  },
  // Fase 2: venta y costo son las cifras más sensibles del sistema; Planificación es de admin, planner y gerente de compras (M5, M6, M7, M12,
  // M14 y 07i/07j; 00b).
  // 07j E2 (opción B, ficha 07j §4.8 [D1]): la sección se parte en tres grupos con el mismo rol y en este orden. Ninguna ruta cambia ni se quita:
  // `puedeVerRuta` autoriza exactamente lo mismo que con la sección única y el orden de Javier (Inicio, Compras, Planificación, Maestros,
  // Administración) se respeta: los tres grupos van juntos donde estaba Planificación.
  {
    title: SECCION_DECIDIR,
    roles: PLANIFICACION,
    links: [
      // 07j: mesa de decisión del objetivo anual por lámina (Claudio, Vector2 y Luis; ajustes, mix, aprobación con versiones y escritura en la
      // proyección). Encabeza «Decidir». Recalcular con otros parámetros y sobrescribir cifras fijadas a mano por otra persona son del admin.
      { href: "/planificacion/mesa", label: "Mesa de decisión anual", ancho: "amplio" },
      // 07i: seguimiento mensual del año en curso contra la proyección cerrada que usa Compras, con alertas de desvío que se revisan.
      { href: "/planificacion/seguimiento", label: "Seguimiento mensual", ancho: "amplio" },
      // M14: tablero con el que dirección aprueba la proyección (solo lectura salvo la decisión). Admin, planner y gerente lo ven; solo el admin
      // decide (el botón se oculta a los demás y la API lo exige con requireAdmin; decisión 280). El comprador no entra (decisión 113).
      { href: "/planificacion/aprobacion-direccion", label: "Aprobación de dirección", ancho: "amplio" },
    ],
  },
  {
    title: SECCION_PROYECCION,
    roles: PLANIFICACION,
    links: [
      // M7: proyección anual de unidades (año en curso y año siguiente); Por línea queda para corregir filas sueltas. 07k: con la proyección viva
      // es una sola pantalla; su subruta /planificacion/proyeccion/fotos (las fotos y el archivo anterior) hereda el permiso por prefijo y se abre
      // desde el botón «Fotos» de la cabecera, sin item propio en el menú.
      { href: "/planificacion/proyeccion", label: "Proyección de unidades", ancho: "amplio" },
      // 06d: el crecimiento por género × mundo vive en la página de curvas (pestaña propia) y tiene entrada propia en el menú. Informe de UX (A6):
      // la etiqueta escribe en palabras lo que antes era la sigla «GM», que queda en la ayuda.
      { href: "/planificacion/curvas-estacionalidad", label: "Crecimiento por género y mundo", ayuda: "Crecimiento por GM (género × mundo)", pestana: "genero-mundo" },
      // M12: análisis de las marcas al barrer por GML y reparto aprobado de una compra de la marca. «Por línea» = por GML, como en el Flujo.
      { href: "/planificacion/marcas-barrer", label: "Marcas al barrer por línea", ayuda: "Marcas al barrer por GML (género · mundo · línea)" },
    ],
  },
  {
    title: SECCION_DATOS,
    roles: PLANIFICACION,
    links: [
      { href: "/planificacion/venta-stock", label: "Carga de venta y stock" },
      { href: "/planificacion/curvas-estacionalidad", label: "Curvas de estacionalidad", sinPestanas: ["genero-mundo"] },
    ],
  },
  {
    // La sección la ven todos porque el árbol de producto es el vocabulario
    // común con los compradores (solo lectura para ellos; M1), y la matriz de
    // responsables también (M1b). El resto de maestros sigue siendo de
    // planificación.
    title: "Maestros",
    roles: TODOS,
    links: [
      { href: "/maestros/arbol", label: "Árbol de producto" },
      // M1b: quién responde por cada género-mundo. Sin restricción de rol: el
      // comprador ve todo (el responsable es un filtro, no un permiso).
      { href: "/maestros/responsables", label: "Responsables género-mundo" },
      // Informe de UX (A6): tres entradas empezaban por «Agrupación…»; cada una empieza ahora por lo que la distingue.
      { href: "/maestros/marcas", label: "Marcas y agrupaciones", ayuda: "Agrupaciones de marca y marcas con tratamiento especial", roles: PLANIFICACION },
      // M15: PVP máximo y mínimo y marcaje por GML × agrupación de marca, con el objetivo de compra en cinco orígenes. Sin `roles`: el comprador
      // lo consulta para negociar (decisión 270); definir, importar y guardar parámetros se le ocultan y la API los exige con requirePlanner.
      { href: "/maestros/precios-objetivo", label: "Precios objetivo" },
      { href: "/maestros/estacionalidad", label: "Agrupaciones de estacionalidad", roles: PLANIFICACION },
      // M11: revisión (solo lectura) de cómo quedó la agrupación por nivel GML/GMLE.
      { href: "/maestros/agrupacion-gmle", label: "Revisión de estacionalidad por línea", ayuda: "Reporte de agrupación GMLE (género · mundo · línea · equivalencia)", roles: PLANIFICACION },
      { href: "/maestros/tiendas", label: "Tiendas y aperturas", roles: PLANIFICACION },
      // M13: reglas de intercompany (rango IMI y % directo por marca × GML). El comprador ve el efecto en el flujo (M8), no la tabla.
      { href: "/maestros/intercompany", label: "Intercompany", roles: PLANIFICACION },
    ],
  },
  {
    title: "Administración",
    roles: ADMINISTRACION,
    links: [
      // 00b: el gerente de compras ve Usuarios en solo lectura (decisión 277); gestionar sigue siendo del admin (la API, con requireAdmin).
      { href: "/usuarios", label: "Usuarios" },
      // 08h: quién aprueba las compras como JPA y como SA. El admin designa; el gerente de compras la ve en solo lectura (como Usuarios); el
      // planner no la tiene en el menú (ve quién aprueba en el detalle de cada compra). La API: GET con requireUser, PUT con requireAdmin.
      { href: "/administracion/aprobadores", label: "Aprobadores de compras", ayuda: "Quién aprueba las compras como JPA y como SA" },
      // M7 (07e): configuración, evaluaciones (backtest) y uso del motor de IA. Solo admin (decisión 281).
      { href: "/administracion/ia", label: "Motor de IA", roles: SOLO_ADMIN },
      // 07j E1c: migración de las decisiones del prototipo a la mesa (una vez; el catálogo de láminas sale de Vector2). Solo admin (`requireAdmin`).
      // Se retira en la entrega siguiente a publicar enero de Y+1 (el importador responde `anio_solo_lectura`).
      { href: "/administracion/mesa-importar", label: "Migración del prototipo (una vez)", roles: SOLO_ADMIN },
    ],
  },
];

export function seccionesVisibles(rol: Rol): NavSection[] {
  return NAV_SECTIONS.filter((s) => s.roles.includes(rol))
    .map((s) => ({
      ...s,
      links: s.links.filter((l) => !l.roles || l.roles.includes(rol)),
    }))
    .filter((s) => s.links.length > 0);
}

/** Destino del item: la ruta y, si apunta a una pestaña, su `?pestana=`. */
export function hrefDe(link: NavLink): string {
  return link.pestana ? `${link.href}?pestana=${link.pestana}` : link.href;
}

/**
 * `pestana` es el valor de `?pestana=` de la URL actual (o null) y `enDetalleGm` indica que la URL trae `?gm=` (el detalle de un
 * género × mundo abre la pestaña de crecimiento aunque no diga `pestana`).
 */
export function esActivo(pathname: string, link: NavLink, pestana: string | null = null, enDetalleGm = false): boolean {
  const enRuta = link.exact ? pathname === link.href : pathname.startsWith(link.href);
  if (!enRuta) return false;
  const efectiva = pestana ?? (enDetalleGm ? "genero-mundo" : null);
  if (link.pestana) return efectiva === link.pestana;
  if (link.sinPestanas && efectiva && link.sinPestanas.includes(efectiva)) return false;
  return true;
}

/** Todos los items del menú, sin filtrar por rol. */
const TODOS_LOS_LINKS: NavLink[] = NAV_SECTIONS.flatMap((s) => s.links);

/**
 * Ancho del contenido para una ruta (informe de UX, A1): `"amplio"` si el item del menú que la cubre (el de prefijo más largo, para que una
 * subruta herede el ancho de su pantalla) lo pide; `"normal"` en el resto, incluido el inicio.
 */
export function anchoDeRuta(pathname: string): "amplio" | "normal" {
  let mejor: NavLink | null = null;
  for (const l of TODOS_LOS_LINKS) {
    if (l.href === "/") continue;
    if (pathname !== l.href && !pathname.startsWith(`${l.href}/`)) continue;
    if (mejor === null || l.href.length > mejor.href.length) mejor = l;
  }
  return mejor?.ancho === "amplio" ? "amplio" : "normal";
}

/** ¿Este rol puede abrir esta ruta? Por prefijo: las subrutas heredan el permiso. */
export function puedeVerRuta(rol: Rol, pathname: string): boolean {
  if (pathname === "/") return true;
  const permitidas = seccionesVisibles(rol)
    .flatMap((s) => s.links)
    .filter((l) => !l.pendiente)
    .map((l) => l.href)
    .filter((href) => href !== "/");
  return permitidas.some((href) => pathname === href || pathname.startsWith(`${href}/`));
}
