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
  /**
   * UX 3 (§5.1, decisión 416): `false` = la entrada cuenta para `puedeVerRuta` (se abre por URL o desde un enlace de una pantalla) pero no se
   * pinta en el menú. El menú no es seguridad: sacarla de aquí no la abre ni la cierra a nadie.
   */
  enMenu?: false;
};

/** Bloques del menú (UX 3, §5.1). General no tiene título ni se pliega; el resto se pliega. */
export type BloqueMenu = "general" | "compras" | "planificacion" | "maestros" | "administracion";
export type BloquePlegable = Exclude<BloqueMenu, "general">;

export type NavSection = {
  /** Identidad interna de la sección: clave de React y lo que leen las pruebas. En pantalla manda el bloque y, si hay, el subtítulo. */
  title: string;
  roles: Rol[];
  links: NavLink[];
  /** Bloque plegable al que pertenece (UX 3, §5.1). */
  bloque: BloqueMenu;
  /** Rótulo corto del grupo dentro del bloque; solo se pinta si el bloque tiene dos o más grupos visibles para el rol. */
  subtitulo?: string;
};

/** Orden, título visible y si se pliega cada bloque (UX 3, §5.1). El orden es el de Javier del 2026-11-02 y es igual para todos los roles. */
export const BLOQUES_MENU: readonly { id: BloqueMenu; titulo: string | null; plegable: boolean }[] = [
  { id: "general", titulo: null, plegable: false },
  { id: "compras", titulo: "Compras", plegable: true },
  { id: "planificacion", titulo: "Planificación", plegable: true },
  { id: "maestros", titulo: "Maestros", plegable: true },
  { id: "administracion", titulo: "Administración", plegable: true },
];

export const BLOQUES_PLEGABLES: readonly BloquePlegable[] = ["compras", "planificacion", "maestros", "administracion"];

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
/** UX 3 (§5.1, decisión 415): los maestros que se configuran de vez en cuando, aparte de los de consulta. */
export const SECCION_MAESTROS_CONFIGURACION = "Maestros · Configuración";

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
    bloque: "general",
    links: [
      { href: "/", label: "Inicio", exact: true },
      // M16 (ficha 16 §4.2, decisión 299): el estado de los módulos, que antes ocupaba Inicio. Se abre desde la versión al pie del menú; con
      // `enMenu: false` cuenta para `puedeVerRuta` (los cuatro roles) sin pintarse en el menú (decisión 416).
      { href: "/acerca", label: "Acerca de Vector2", enMenu: false },
      // SEG 1 (§4.1, decisión 509): «Mi cuenta», los datos propios y el cambio de la propia contraseña, para los cuatro roles. Con
      // `enMenu: false` cuenta para `puedeVerRuta` sin pintarse en la lista: su entrada, con ícono y rótulo, va en el pie del menú, junto a
      // «Cerrar sesión» (`sidebar.tsx`).
      { href: "/cuenta", label: "Mi cuenta", enMenu: false },
    ],
  },
  {
    // M8: huecos, flujo mensual y compras. La sección es de TODOS los roles: el comprador mira los huecos y el flujo y registra sus
    // compras (M9a). `puedeVerRuta` usa esta misma lista como guard de la ruta, así que `/compras/registro` también va con TODOS en
    // lectura; los botones de escritura (importar, confirmar ingreso, quitar, cancelar) se ocultan por rol en la pantalla y la API
    // los exige con `requirePlanner`. `/compras/agrupadores` (08b) es la excepción: los tres roles escriben agrupadores.
    title: "Compras",
    roles: TODOS,
    bloque: "compras",
    links: [
      { href: "/compras", label: "Huecos", exact: true },
      { href: "/compras/flujo", label: "Flujo mensual", ancho: "amplio" },
      // 08l: qué comprar para mantener cada GMLam entre el punto de reposición y el IMI objetivo (IMI a 3 meses), sobre las mismas entradas
      // del Flujo. Los cuatro roles (decisión 512); «Guardar como predeterminados» se oculta al comprador y la API lo exige con requirePlanner.
      { href: "/compras/necesidades", label: "Necesidades de compra", ancho: "amplio" },
      { href: "/compras/registro", label: "Registro de compras", ancho: "amplio" },
      // 08p: lo que falta pagar a los proveedores por moneda, tipo y mes (forma de pago de cada compra). Los cuatro roles ven y descargan el
      // Excel, y marcan pagado en las compras con OC emitida; [Desmarcar] se oculta al comprador y la API lo exige con requirePlanner.
      { href: "/compras/pagos", label: "Pagos comprometidos", ancho: "amplio" },
      // 08b: viajes, embarques y paquetes de las compras. Los tres roles leen y escriben (decisión 92); cerrar, reabrir y cancelar se ocultan por rol.
      { href: "/compras/agrupadores", label: "Viajes y embarques", ancho: "amplio" },
      // 08q: qué se compró en cada viaje, a quién y a qué costo (Compras por viaje y Proforma interna), con su Excel. Solo lectura, los cuatro
      // roles (decisión 602). Sin `roles`: `puedeVerRuta` autoriza por prefijo.
      { href: "/compras/proformas", label: "Proformas", ancho: "amplio" },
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
  // UX 3 (§5.1, decisión 414): los tres grupos se pintan bajo un solo título «Planificación», con los subtítulos «Decidir», «Proyección» y
  // «Datos». Contenido, orden, rol y título interno no cambian.
  {
    title: SECCION_DECIDIR,
    roles: PLANIFICACION,
    bloque: "planificacion",
    subtitulo: "Decidir",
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
    bloque: "planificacion",
    subtitulo: "Proyección",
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
    bloque: "planificacion",
    subtitulo: "Datos",
    links: [
      { href: "/planificacion/venta-stock", label: "Carga de venta y stock" },
      { href: "/planificacion/curvas-estacionalidad", label: "Curvas de estacionalidad", sinPestanas: ["genero-mundo"] },
    ],
  },
  {
    // La sección la ven todos porque el árbol de producto es el vocabulario
    // común con los compradores (solo lectura para ellos; M1), y la matriz de
    // responsables también (M1b). UX 3 (§5.1, decisión 415): Maestros se parte en «Consulta» (esta sección, de todos) y «Configuración»
    // (la siguiente, de planificación); el comprador ve solo esta y sin subtítulo.
    title: "Maestros",
    roles: TODOS,
    bloque: "maestros",
    subtitulo: "Consulta",
    links: [
      { href: "/maestros/arbol", label: "Árbol de producto" },
      // M1b: quién responde por cada género-mundo. Sin restricción de rol: el
      // comprador ve todo (el responsable es un filtro, no un permiso).
      { href: "/maestros/responsables", label: "Responsables género-mundo" },
      // M15: PVP máximo y mínimo y marcaje por GML × agrupación de marca, con el objetivo de compra en cinco orígenes. Sin `roles`: el comprador
      // lo consulta para negociar (decisión 270); definir, importar y guardar parámetros se le ocultan y la API los exige con requirePlanner.
      { href: "/maestros/precios-objetivo", label: "Precios objetivo" },
    ],
  },
  {
    // UX 3: las cinco entradas de configuración. El rol lo da la sección (antes, `roles: PLANIFICACION` en cada entrada): el resultado por rol es
    // idéntico, y `puedeVerRuta` autoriza lo mismo que en la 0.29.0 (R-10).
    title: SECCION_MAESTROS_CONFIGURACION,
    roles: PLANIFICACION,
    bloque: "maestros",
    subtitulo: "Configuración",
    links: [
      // Informe de UX (A6): tres entradas empezaban por «Agrupación…»; cada una empieza ahora por lo que la distingue.
      { href: "/maestros/marcas", label: "Marcas y agrupaciones", ayuda: "Agrupaciones de marca y marcas con tratamiento especial" },
      { href: "/maestros/estacionalidad", label: "Agrupaciones de estacionalidad" },
      // M11: revisión (solo lectura) de cómo quedó la agrupación por nivel GML/GMLE.
      { href: "/maestros/agrupacion-gmle", label: "Revisión de estacionalidad por línea", ayuda: "Reporte de agrupación GMLE (género · mundo · línea · equivalencia)" },
      { href: "/maestros/tiendas", label: "Tiendas y aperturas" },
      // M13: reglas de intercompany (rango IMI y % directo por marca × GML). El comprador ve el efecto en el flujo (M8), no la tabla.
      { href: "/maestros/intercompany", label: "Intercompany" },
    ],
  },
  {
    title: "Administración",
    roles: ADMINISTRACION,
    bloque: "administracion",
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
      // UX 3 (§5.2, decisión 416): fuera del menú (`enMenu: false`) pero dentro del guard; se abre desde la Mesa de decisión anual › Láminas,
      // con un enlace que solo ve el admin.
      { href: "/administracion/mesa-importar", label: "Migración del prototipo (una vez)", roles: SOLO_ADMIN, enMenu: false },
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

// ─── Menú por bloques plegables (UX 3, §5) ───────────────────────────────────────────────────────────────────────────────────────────────
// Todo lo de abajo es presentación: qué se pinta y qué bloque está abierto. El guard sigue siendo `puedeVerRuta`, que no mira nada de esto.

export type GrupoMenu = {
  /** `title` interno de la sección (clave de React). */
  title: string;
  /** Subtítulo a pintar, o null si el bloque tiene un solo grupo visible para el rol. */
  subtitulo: string | null;
  links: NavLink[];
};

export type BloqueVisible = {
  id: BloqueMenu;
  titulo: string | null;
  plegable: boolean;
  grupos: GrupoMenu[];
  /** Entradas que se pintan en el bloque (lo que dice el título plegado: «Maestros · 8»). */
  total: number;
};

/**
 * Lo que se pinta para un rol: los bloques de `BLOQUES_MENU` con sus grupos, sin las entradas `enMenu: false` ni los grupos o bloques que quedan
 * vacíos. El subtítulo de un grupo solo se pinta si el bloque tiene dos o más grupos visibles (el comprador ve Maestros sin «Consulta»).
 */
export function menuDe(rol: Rol): BloqueVisible[] {
  const secciones = seccionesVisibles(rol)
    .map((s) => ({ ...s, links: s.links.filter((l) => l.enMenu !== false) }))
    .filter((s) => s.links.length > 0);
  return BLOQUES_MENU.map((b) => {
    const propias = secciones.filter((s) => s.bloque === b.id);
    const conSubtitulos = propias.length >= 2;
    return {
      id: b.id,
      titulo: b.titulo,
      plegable: b.plegable,
      grupos: propias.map((s) => ({ title: s.title, subtitulo: conSubtitulos ? (s.subtitulo ?? null) : null, links: s.links })),
      total: propias.reduce((n, s) => n + s.links.length, 0),
    };
  }).filter((b) => b.grupos.length > 0);
}

/**
 * Bloque de la entrada activa del menú (con la misma regla de `esActivo`), o null si ninguna entrada pintada está activa. Una ruta que solo
 * corresponde a una entrada `enMenu: false` (la migración del prototipo) da null: abrirla no despliega ni marca nada.
 */
export function bloqueDeRuta(rol: Rol, pathname: string, pestana: string | null = null, enDetalleGm = false): BloqueMenu | null {
  let mejor: { href: string; bloque: BloqueMenu } | null = null;
  for (const b of menuDe(rol)) {
    for (const g of b.grupos) {
      for (const l of g.links) {
        if (l.pendiente || !esActivo(pathname, l, pestana, enDetalleGm)) continue;
        if (mejor === null || l.href.length > mejor.href.length) mejor = { href: l.href, bloque: b.id };
      }
    }
  }
  return mejor?.bloque ?? null;
}

/** Rutas donde el menú distingue pestañas (entradas con `pestana` o `sinPestanas`; hoy solo las curvas de estacionalidad). */
const RUTAS_CON_PESTANAS_EN_MENU: string[] = [...new Set(TODOS_LOS_LINKS.filter((l) => l.pestana || l.sinPestanas).map((l) => l.href))];

/**
 * Clave de «navegación» del menú (§5.3: «cambio de `pathname`, o de `pestana` en curvas»). Cuando cambia, se olvida el plegado a mano del bloque
 * activo y ese bloque vuelve a abrirse. `?pestana=` y `?gm=` solo cuentan en las rutas donde el menú tiene una entrada por pestaña: en el resto
 * (la Mesa y sus Láminas, la Conciliación del Flujo…) cambiar de pestaña no es navegar y no reabre un bloque plegado a mano.
 */
export function navegacionDelMenu(pathname: string, pestana: string | null = null, enDetalleGm = false): string {
  const conPestanas = RUTAS_CON_PESTANAS_EN_MENU.some((href) => pathname === href || pathname.startsWith(`${href}/`));
  return conPestanas ? `${pathname}|${pestana ?? ""}|${enDetalleGm ? "gm" : ""}` : pathname;
}

// Pregunta 1 de la ficha, con su valor por defecto mientras Javier no conteste.
const ABIERTOS_POR_DEFECTO: Record<Rol, readonly BloquePlegable[]> = {
  admin: ["compras", "planificacion"],
  planner: ["planificacion"],
  comprador: ["compras"],
  gerente_compras: ["compras"],
};

/** Bloques abiertos la primera vez, sin nada guardado (§5.3). General no se pliega nunca y no figura. */
export function bloquesAbiertosPorDefecto(rol: Rol): BloquePlegable[] {
  return [...ABIERTOS_POR_DEFECTO[rol]];
}

/** Lo guardado en el navegador: `true` = abierto. Las claves que faltan siguen el defecto del rol. */
export type PlegadoGuardado = Partial<Record<BloquePlegable, boolean>>;
export type EstadoMenu = Record<BloquePlegable, boolean>;

const esBloquePlegable = (x: string): x is BloquePlegable => (BLOQUES_PLEGABLES as readonly string[]).includes(x);

/**
 * Qué bloques están abiertos: el defecto del rol, encima lo guardado y encima el bloque activo (si se pasa), que siempre queda abierto.
 * `bloqueActivo` null (o General) no abre nada.
 */
export function estadoMenu(rol: Rol, guardado: PlegadoGuardado, bloqueActivo: BloqueMenu | null): EstadoMenu {
  const defecto = ABIERTOS_POR_DEFECTO[rol];
  const estado = {} as EstadoMenu;
  for (const b of BLOQUES_PLEGABLES) estado[b] = guardado[b] ?? defecto.includes(b);
  if (bloqueActivo && esBloquePlegable(bloqueActivo)) estado[bloqueActivo] = true;
  return estado;
}

/** Clave de `localStorage` del plegado, por perfil: dos personas que comparten navegador no se pisan (§5.3). */
export const PREFIJO_CLAVE_MENU = "vector2.menu.bloques.v1.";
export function claveMenu(perfilId: string): string {
  return `${PREFIJO_CLAVE_MENU}${perfilId}`;
}

/**
 * Lectura tolerante de lo guardado (§5.3): JSON roto, `null` o algo que no es un objeto → `{}`; claves que no son bloques plegables y valores que
 * no son booleanos se ignoran. Nunca lanza.
 */
export function leerPlegado(texto: string | null | undefined): PlegadoGuardado {
  if (!texto) return {};
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return {};
  }
  if (crudo === null || typeof crudo !== "object" || Array.isArray(crudo)) return {};
  const fuera: PlegadoGuardado = {};
  for (const [k, v] of Object.entries(crudo as Record<string, unknown>)) {
    if (esBloquePlegable(k) && typeof v === "boolean") fuera[k] = v;
  }
  return fuera;
}

/**
 * Al navegar (§5.3): si el bloque de la ruta activa está plegado según lo guardado, devuelve el estado a guardar con ese bloque abierto; si ya está
 * abierto, o la ruta no tiene bloque plegable, null (no se escribe nada). Quien la llama garantiza que `guardado` ya se leyó del navegador.
 */
export function aperturaAlNavegar(rol: Rol, guardado: PlegadoGuardado, bloqueActivo: BloqueMenu | null): EstadoMenu | null {
  if (!bloqueActivo || !esBloquePlegable(bloqueActivo)) return null;
  const actual = estadoMenu(rol, guardado, null);
  if (actual[bloqueActivo]) return null;
  return { ...actual, [bloqueActivo]: true };
}

/** Plegar o desplegar a mano: parte de lo que se ve (`visible`) y cambia solo ese bloque. */
export function alternarBloque(visible: EstadoMenu, bloque: BloquePlegable): EstadoMenu {
  return { ...visible, [bloque]: !visible[bloque] };
}
