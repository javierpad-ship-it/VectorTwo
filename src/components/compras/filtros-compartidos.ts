import type { Rol } from "@/lib/auth/roles";
import { puedeSerResponsableGm } from "@/lib/auth/roles";
import type { FiltroFormaPago } from "@/lib/compras/tipos";
import { hrefDe, type NavLink } from "@/lib/nav";

/**
 * UX 3 (§3, decisiones 404 a 406 y 411): el contrato de URL de los filtros de producto que comparten Huecos (`/compras`), Flujo mensual
 * (`/compras/flujo`), Registro de compras (`/compras/registro`) y, desde la ficha 08l, Necesidades de compra (`/compras/necesidades`), y cómo
 * pasan de una pantalla a otra. PURO: sin React, sin red y sin Supabase.
 *
 * - Compartidos: `mio` (`1` | `0` | ausente), `genero`, `mundo`, `linea` y `agrupacion`, siempre por id (UUID). Cada pantalla conserva sus
 *   parámetros propios; los compartidos se leen y escriben solo con este módulo.
 * - Los filtros de la URL NUNCA dan permisos (§7): son recortes de presentación; el servidor filtra por rol como siempre y revalida con zod.
 * - Un UUID bien formado nunca se borra por no estar entre las opciones de la pantalla (405), y la normalización solo corre con el catálogo
 *   leído con éxito (I-3): con `null` (cargando o error) no se toca nada.
 * - Los enlaces que se arman aquí solo copian valores ya validados (M-12) y solo hacia las cuatro rutas fijas.
 */

// ─── Tipos y constantes del contrato (§3.1.1) ───

export type PantallaCompras = "huecos" | "flujo" | "registro" | "necesidades";
export type CampoArbol = "genero" | "mundo" | "linea" | "agrupacion";

/** `mio`: `true` = «Mis…» elegido, `false` = «Todas» elegido a mano, `null` = sin elegir (rige `alcanceInicial`). */
export type FiltrosCompartidos = {
  mio: boolean | null;
  genero: string | null;
  mundo: string | null;
  linea: string | null;
  agrupacion: string | null;
};

/**
 * Lo que devuelve `leerFiltrosCompartidos`. En Huecos, además, la compatibilidad de §3.1.3: los valores que llegaron por nombre (pendientes de
 * resolver con el catálogo) y si la URL traía el `alcance` viejo (para reescribirla una vez en la forma nueva).
 */
export type LecturaFiltros = FiltrosCompartidos & {
  porNombre: Partial<Record<CampoArbol, string>>;
  alcanceViejo: boolean;
};

/** La señal en el vocabulario de Huecos (`estado`); en el Flujo es `solo`. «Falta» incluye el quiebre. */
export type SenalCompartida = "falta" | "exceso" | "por_confirmar";

/**
 * Lo que una pantalla entrega a otra: los compartidos y, solo entre Huecos y Flujo, la señal y el interruptor «Incluir compras sin OC» (08j,
 * decisión 469: ausente o `true` = encendido; solo `false` se escribe, como `sin_oc=0`).
 */
export type FiltrosViajeros = FiltrosCompartidos & { senal: SenalCompartida | null; incluyeSinOc?: boolean };

export type Alcance = "mias" | "todas";

export const FILTROS_COMPARTIDOS_VACIOS: FiltrosCompartidos = { mio: null, genero: null, mundo: null, linea: null, agrupacion: null };

/** En el orden en que se escriben en la URL (§3.1.1): siempre antes que los propios de la pantalla. */
export const PARAMETROS_COMPARTIDOS = ["mio", "genero", "mundo", "linea", "agrupacion"] as const;

const CAMPOS_ARBOL: readonly CampoArbol[] = ["genero", "mundo", "linea", "agrupacion"];

/** Rutas de las cuatro pantallas (coincidencia exacta). */
export const RUTA_DE_PANTALLA: Record<PantallaCompras, string> = { huecos: "/compras", flujo: "/compras/flujo", registro: "/compras/registro", necesidades: "/compras/necesidades" };

/** Parámetros que nunca pasan de una pantalla a otra (§3.2, fila «Cualquiera → cualquiera»). La fila abierta del Flujo es `gml`/`agr`/`eq`. */
export const PARAMETROS_QUE_NUNCA_VIAJAN = [
  "compra",
  "nueva",
  "importar",
  "hueco_gml",
  "hueco_agr",
  "hueco_eq",
  "hueco_meses",
  "hueco_saldo",
  "hueco_mes",
  "hueco_sin_oc",
  "volver",
  "gml",
  "agr",
  "eq",
  "q",
  "orden",
  "dir",
  "pestana",
  "viaje",
  "mas_columnas",
  // 08l (§4.1): los parámetros propios de Necesidades de compra (cálculo, vista y la GMLam abierta) se quedan en su pantalla.
  "objetivo",
  "reposicion",
  "desde",
  "hasta",
  "primer_mes",
  "base",
  "grupo",
  "decision",
  "solo_piden",
  "min_llegada",
  "agrupar",
  "nl",
  // 08l2 (§3.2): las líneas de temporada (interruptor, fines, objetivo fuera de temporada y el filtro de vista) tampoco viajan.
  "agotar",
  "fin_ver",
  "fin_inv",
  "obj_fuera",
  "temp",
] as const;

/** La misma expresión que usaban `vista-flujo.ts` y `vista-compras.ts` (§3.1.1, notas): vive aquí para no duplicarla. */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esUuid = (v: string | null | undefined): v is string => typeof v === "string" && UUID.test(v);

/**
 * Contrato de `volver` de 08i (§3.1): solo Huecos y Flujo mensual, relativas, sin fragmento ni barra invertida, con tope de largo. Viven aquí
 * (y `vista-hueco-compra.ts` los reexporta) para que `acortarVolver` los use sin un ciclo de importaciones.
 */
export const RUTA_VOLVER = /^\/compras(\/flujo)?(\?[^\s#\\]*)?$/;
export const MAX_VOLVER = 600;

/** Textos informativos (se muestran con `Alert tono="info"`). */
export const AVISO_FILTRO_NO_ENCONTRADO = "Un filtro del enlace no se encontró y se quitó.";
export const AVISO_LINEA_FUERA_DE_CASCADA = "La línea del enlace no es de ese género y mundo y se quitó.";

const ETIQUETA_SENAL: Record<SenalCompartida, string> = { falta: "Falta", exceso: "Exceso", por_confirmar: "Por confirmar" };

// ─── «Incluir compras sin OC» (08j, decisión 469) ───

/**
 * El parámetro del interruptor «Incluir compras sin OC» de Huecos y Flujo. No es un filtro de la barra (cambia el cálculo, no filtra filas):
 * «Quitar filtros» no lo toca. Solo se escribe apagado (`sin_oc=0`); cualquier otro valor o su ausencia = encendido.
 */
export const PARAMETRO_SIN_OC = "sin_oc";

/** El rótulo del interruptor: el mismo de Inicio (`src/components/inicio/cobertura.tsx`), un solo nombre para un solo concepto (decisión 469). */
export const ROTULO_SIN_OC = "Incluir compras sin OC";
/** La ayuda del interruptor (08j §5.1). */
export const AYUDA_SIN_OC =
  "Compras en negociación, propuesta o aprobación (JPA o SA), todavía sin OC. Encendido, suman en su mes de llegada al stock, al IMI, al saldo por comprar, al exceso y a la señal; apagado, ves el flujo solo con OC. «En camino» y «Por confirmar» cuentan siempre solo lo que tiene OC. Las desestimadas no suman nunca.";

/** `false` solo con `sin_oc=0`. */
export const leerIncluyeSinOc = (get: (clave: string) => string | null): boolean => get(PARAMETRO_SIN_OC) !== "0";

/** Escribe `sin_oc=0` solo si está apagado; si no, lo borra. */
export function escribirIncluyeSinOc(q: URLSearchParams, incluye: boolean | undefined): void {
  if (incluye === false) q.set(PARAMETRO_SIN_OC, "0");
  else q.delete(PARAMETRO_SIN_OC);
}

// ─── Lectura y escritura (§3.1.1, §3.1.3) ───

const MAX_NOMBRE = 200;

/**
 * Lee los compartidos con las reglas de §3.1.1: `mio` solo `1`/`0`; ids solo UUID. En Huecos, un valor que no es UUID va a `porNombre`
 * (compatibilidad, §3.1.3) y `alcance=mias|todas` se traduce a `mio` (si llegan los dos, manda un `mio` válido). En el Registro no existe
 * `agrupacion` (filtra por marca): siempre `null`.
 */
export function leerFiltrosCompartidos(get: (clave: string) => string | null, pantalla: PantallaCompras): LecturaFiltros {
  const huecos = pantalla === "huecos";
  const crudoMio = get("mio");
  const alcance = huecos ? get("alcance") : null;
  let mio: boolean | null = crudoMio === "1" ? true : crudoMio === "0" ? false : null;
  if (mio === null && alcance === "mias") mio = true;
  if (mio === null && alcance === "todas") mio = false;

  const porNombre: Partial<Record<CampoArbol, string>> = {};
  const id = (campo: CampoArbol): string | null => {
    if (campo === "agrupacion" && pantalla === "registro") return null;
    const v = get(campo);
    if (v !== null && UUID.test(v)) return v;
    if (huecos && v !== null) {
      const nombre = v.trim();
      if (nombre !== "" && nombre.length <= MAX_NOMBRE) porNombre[campo] = nombre;
    }
    return null;
  };

  return {
    mio,
    genero: id("genero"),
    mundo: id("mundo"),
    linea: id("linea"),
    agrupacion: id("agrupacion"),
    porNombre,
    alcanceViejo: alcance !== null,
  };
}

/**
 * Escribe los compartidos en `q`, en el orden del contrato: solo lo que se aparta del defecto, y `mio` solo si fue elegido y la pantalla
 * ofrece el alcance. Lo que vale `null` (o no es un UUID) se borra de `q`. Para respetar el orden, llamarla sobre una consulta vacía antes de
 * escribir los parámetros propios de la pantalla.
 */
export function escribirFiltrosCompartidos(q: URLSearchParams, f: FiltrosCompartidos, opciones: { ofreceAlcance: boolean }): void {
  if (opciones.ofreceAlcance && f.mio !== null) q.set("mio", f.mio ? "1" : "0");
  else q.delete("mio");
  for (const campo of CAMPOS_ARBOL) {
    const v = f[campo];
    if (esUuid(v)) q.set(campo, v);
    else q.delete(campo);
  }
}

// ─── «Mis…»: regla de inicio (§4.2, decisión 406) ───

/**
 * Ofrecen el alcance quienes pueden tener GM (comprador y gerente de compras) y tienen al menos una combinación activa. Sin `ofrece`, siempre
 * «todas» (un `mio` de la URL se ignora sin aviso). Con `ofrece`, manda `mio` si fue elegido; si no, «mias».
 */
export function alcanceInicial(rol: Rol, combinaciones: number, mio: boolean | null): { alcance: Alcance; ofrece: boolean } {
  const ofrece = puedeSerResponsableGm(rol) && combinaciones > 0;
  if (!ofrece) return { alcance: "todas", ofrece };
  return { alcance: mio === false ? "todas" : "mias", ofrece };
}

/** Verdadero solo si el rol puede tener GM y la URL no trae `mio`: la pantalla debe esperar a `useMisCombinaciones` antes de pedir o mostrar. */
export function necesitaCombinaciones(rol: Rol, mio: boolean | null): boolean {
  return puedeSerResponsableGm(rol) && mio === null;
}

/**
 * Al cerrar el detalle de una compra (§3.2.2 punto 7): devuelve el `mio` que debe quedar en la URL. Pasa a `false` («Todas») solo si la URL no
 * traía `mio`, el alcance efectivo era «mias» y la compra cerrada no es `mia`; si no, el mismo `mio`.
 */
export function alcanceTrasCerrarDetalle(mio: boolean | null, alcance: Alcance, compraMia: boolean): boolean | null {
  return mio === null && alcance === "mias" && !compraMia ? false : mio;
}

// ─── Qué viaja de una pantalla a otra (§3.2) ───

/** Lo que `deHuecos` necesita de la pantalla Huecos. `meses` `null` = `meses_tarjeta` de Parámetros. */
export type OrigenHuecos = FiltrosCompartidos & { estado: "todos" | SenalCompartida; meses: number | null; incluyeSinOc?: boolean };
/** Lo que `deFlujo` necesita del Flujo. `solo` es el de la pestaña Flujo; en Conciliación su `solo` es de otro catálogo y no viaja. */
export type OrigenFlujo = Pick<FiltrosCompartidos, "genero" | "mundo" | "linea" | "agrupacion"> & {
  mio: boolean | null;
  pestana: "flujo" | "conciliacion";
  solo: "falta" | "exceso" | "quiebre" | "por_confirmar" | null;
  incluyeSinOc?: boolean;
};
/** Lo que `deRegistro` necesita del Registro (no tiene agrupación ni señal). */
export type OrigenRegistro = Pick<FiltrosCompartidos, "mio" | "genero" | "mundo" | "linea">;

/** §3.2.1: «Falta» y «Exceso» solo viajan si Huecos mide con los meses de Parámetros; «Por confirmar» no depende de los meses. */
function senalViaja(estado: SenalCompartida, meses: number | null, mesesTarjeta: number): boolean {
  return estado === "por_confirmar" || (meses ?? mesesTarjeta) === mesesTarjeta;
}

/** Extrae lo compartido de Huecos; `senal` es `null` si el estado es «Todos», o si es Falta/Exceso y los meses no son los de Parámetros. */
export function deHuecos(p: OrigenHuecos, mesesTarjeta: number): FiltrosViajeros {
  const senal = p.estado !== "todos" && senalViaja(p.estado, p.meses, mesesTarjeta) ? p.estado : null;
  return { mio: p.mio, genero: p.genero, mundo: p.mundo, linea: p.linea, agrupacion: p.agrupacion, senal, incluyeSinOc: p.incluyeSinOc ?? true };
}

/**
 * Texto informativo de Huecos junto a «Flujo mensual» (§3.2.1) cuando la señal elegida no pasa al Flujo por medirse a otros meses; `null` si
 * no hace falta.
 */
export function avisoSenalNoViaja(p: Pick<OrigenHuecos, "estado" | "meses">, mesesTarjeta: number): string | null {
  if (p.estado === "todos" || senalViaja(p.estado, p.meses, mesesTarjeta)) return null;
  return `En el Flujo, “${ETIQUETA_SENAL[p.estado]}” se mide a ${mesesTarjeta} meses (Parámetros); ese filtro no pasa.`;
}

/** Extrae lo compartido del Flujo. `quiebre` → `falta` («Falta» de Huecos incluye el quiebre). Desde Conciliación ni la señal ni la agrupación. */
export function deFlujo(p: OrigenFlujo): FiltrosViajeros {
  const conciliacion = p.pestana === "conciliacion";
  const senal: SenalCompartida | null = conciliacion || p.solo === null ? null : p.solo === "quiebre" ? "falta" : p.solo;
  return { mio: p.mio, genero: p.genero, mundo: p.mundo, linea: p.linea, agrupacion: conciliacion ? null : p.agrupacion, senal, incluyeSinOc: p.incluyeSinOc ?? true };
}

/** Extrae lo compartido del Registro: sin agrupación (filtra por marca, que no viaja) y sin señal. */
export function deRegistro(p: OrigenRegistro): FiltrosViajeros {
  return { mio: p.mio, genero: p.genero, mundo: p.mundo, linea: p.linea, agrupacion: null, senal: null };
}

function consultaBase(f: FiltrosCompartidos): URLSearchParams {
  const q = new URLSearchParams();
  // El destino decide si ofrece el alcance; aquí `mio` viaja tal como se eligió (`null` = sin elegir, no se escribe).
  escribirFiltrosCompartidos(q, f, { ofreceAlcance: true });
  return q;
}

/** Consulta de Huecos (sin `?`): compartidos, `sin_oc=0` si el interruptor está apagado (08j) y `estado`. */
export function aHuecos(f: FiltrosViajeros): string {
  const q = consultaBase(f);
  escribirIncluyeSinOc(q, f.incluyeSinOc);
  if (f.senal) q.set("estado", f.senal);
  return q.toString();
}

/** Consulta del Flujo (sin `?`): compartidos, `sin_oc=0` si el interruptor está apagado (08j) y `solo`. */
export function aFlujo(f: FiltrosViajeros): string {
  const q = consultaBase(f);
  escribirIncluyeSinOc(q, f.incluyeSinOc);
  if (f.senal) q.set("solo", f.senal);
  return q.toString();
}

/**
 * Consulta de Necesidades de compra (sin `?`; ficha 08l §4.1): compartidos y `sin_oc=0` si el interruptor está apagado. Sin señal: la pantalla
 * no la tiene. Sus parámetros propios (objetivo, ventana, vista) nunca llegan ni salen por aquí.
 */
export function aNecesidades(f: FiltrosViajeros): string {
  const q = consultaBase(f);
  escribirIncluyeSinOc(q, f.incluyeSinOc);
  return q.toString();
}

/** Consulta del Registro (sin `?`): `mio`, `genero`, `mundo` y `linea`. Ni agrupación ni señal ni el interruptor de las compras sin OC. */
export function aRegistro(f: FiltrosViajeros): string {
  return consultaBase({ ...f, agrupacion: null }).toString();
}

const conConsulta = (ruta: string, consulta: string): string => (consulta === "" ? ruta : `${ruta}?${consulta}`);

function pantallaDeRuta(pathname: string): PantallaCompras | null {
  for (const pantalla of Object.keys(RUTA_DE_PANTALLA) as PantallaCompras[]) if (RUTA_DE_PANTALLA[pantalla] === pathname) return pantalla;
  return null;
}

const SENALES_COMPARTIDAS: readonly string[] = ["falta", "exceso", "por_confirmar"];

/** ¿La URL de Huecos trae unos `meses` propios válidos (1 a 24)? Sin ellos, Huecos mide con los de Parámetros, como el Flujo. */
function huecosConMesesPropios(get: (clave: string) => string | null): boolean {
  const crudo = get("meses");
  if (crudo === null) return false;
  const n = Number(crudo);
  return Number.isInteger(n) && n >= 1 && n <= 24;
}

/**
 * La señal que el menú lleva entre Huecos y Flujo (recorrido de Cowork, paso 4: «Falta» se perdía al ir y volver por el menú), leída y
 * validada de la URL (M-12) con la misma regla que los botones de cabecera (§3.2.1):
 * - Huecos → Flujo: `estado`; «Falta» y «Exceso» solo si Huecos mide con los meses de Parámetros (sin `meses` propios en la URL, porque el
 *   menú no conoce `meses_tarjeta`); «Por confirmar» siempre.
 * - Flujo → Huecos: `solo` de la pestaña Flujo (`quiebre` → `falta`, como `deFlujo`); el `solo` de Conciliación es de otro catálogo y no pasa.
 * - Con el Registro, nunca (no tiene señal).
 */
function senalDelMenu(origen: PantallaCompras, destino: PantallaCompras, get: (clave: string) => string | null): SenalCompartida | null {
  if (origen === "huecos" && destino === "flujo") {
    const estado = get("estado");
    if (estado === null || !SENALES_COMPARTIDAS.includes(estado)) return null;
    return estado === "por_confirmar" || !huecosConMesesPropios(get) ? (estado as SenalCompartida) : null;
  }
  if (origen === "flujo" && destino === "huecos") {
    if (get("pestana") === "conciliacion") return null;
    const solo = get("solo");
    if (solo === "quiebre") return "falta";
    return solo !== null && SENALES_COMPARTIDAS.includes(solo) ? (solo as SenalCompartida) : null;
  }
  return null;
}

/**
 * `href` de una entrada del menú (§3.2.2 punto 4). Estando en una de las cuatro pantallas, las entradas de las OTRAS llevan los compartidos
 * leídos con `leerFiltrosCompartidos` (nunca el texto crudo, M-12) y nada propio. Entre Huecos y Flujo viaja además la señal (`senalDelMenu`);
 * entre Huecos, Flujo y Necesidades, el interruptor de las compras sin OC (08l §4.1). La entrada de la pantalla actual, cualquier otra entrada o
 * cualquier otra ruta: `hrefDe(link)` tal cual.
 */
export function hrefConFiltros(link: NavLink, pathname: string, get: (clave: string) => string | null): string {
  const base = hrefDe(link);
  const origen = pantallaDeRuta(pathname);
  const destino = link.pestana ? null : pantallaDeRuta(link.href);
  if (origen === null || destino === null || origen === destino) return base;
  const leidos = leerFiltrosCompartidos(get, origen);
  const f: FiltrosViajeros = {
    mio: leidos.mio,
    genero: leidos.genero,
    mundo: leidos.mundo,
    linea: leidos.linea,
    agrupacion: leidos.agrupacion,
    senal: senalDelMenu(origen, destino, get),
    // 08j: el interruptor viaja solo entre Huecos, Flujo y (08l) Necesidades (el Registro no lo tiene).
    incluyeSinOc: origen === "registro" ? true : leerIncluyeSinOc(get),
  };
  const consulta = destino === "huecos" ? aHuecos(f) : destino === "flujo" ? aFlujo(f) : destino === "necesidades" ? aNecesidades(f) : aRegistro(f);
  return conConsulta(RUTA_DE_PANTALLA[destino], consulta);
}

// ─── Normalización con el catálogo leído (§3.1.3 y §3.1.4, decisión 405) ───

/** Una opción del catálogo. `id` `null` = nodo sin nombre de Huecos (el `"—"`): nunca coincide con un filtro. */
export type EntradaFiltro = { id: string | null; nombre: string };

/**
 * El catálogo que conoce la pantalla, ya leído con éxito. `nodos` son las ternas género → mundo → línea (por id) que usa la cascada; en Huecos
 * es parcial (solo lo que tiene tarjetas), por eso allí no se aplica la cascada.
 */
export type CatalogoFiltros = {
  generos: readonly EntradaFiltro[];
  mundos: readonly EntradaFiltro[];
  lineas: readonly EntradaFiltro[];
  agrupaciones: readonly EntradaFiltro[];
  nodos: readonly { genero: string | null; mundo: string | null; linea: string | null }[];
};

/** Forma mínima del catálogo de `GET /api/flujo/huecos` con los `ids` paralelos de §3.4.2. */
export type CatalogoHuecosConIds = {
  generos: readonly string[];
  mundos: readonly string[];
  lineas: readonly string[];
  agrupaciones: readonly { id: string; nombre: string }[];
  nodos: readonly { genero: number; mundo: number; linea: number }[];
  ids?: { generos: readonly (string | null)[]; mundos: readonly (string | null)[]; lineas: readonly (string | null)[] };
};

/**
 * Catálogo de Huecos para `normalizarCascada`. Devuelve `null` si la respuesta no trae los `ids` paralelos (un servidor anterior a §3.4.2): sin
 * ids no se puede resolver un nombre, y descartarlo con aviso sería falso; con `null` no se normaliza nada.
 */
export function catalogoDeHuecos(c: CatalogoHuecosConIds): CatalogoFiltros | null {
  const ids = c.ids;
  if (!ids || ids.generos.length !== c.generos.length || ids.mundos.length !== c.mundos.length || ids.lineas.length !== c.lineas.length) return null;
  const entradas = (nombres: readonly string[], xs: readonly (string | null)[]): EntradaFiltro[] => nombres.map((nombre, i) => ({ id: esUuid(xs[i]) ? xs[i] : null, nombre }));
  const idEn = (xs: readonly (string | null)[], i: number): string | null => (esUuid(xs[i]) ? xs[i] : null);
  return {
    generos: entradas(c.generos, ids.generos),
    mundos: entradas(c.mundos, ids.mundos),
    lineas: entradas(c.lineas, ids.lineas),
    agrupaciones: c.agrupaciones.map((a) => ({ id: esUuid(a.id) ? a.id : null, nombre: a.nombre })),
    nodos: c.nodos.map((n) => ({ genero: idEn(ids.generos, n.genero), mundo: idEn(ids.mundos, n.mundo), linea: idEn(ids.lineas, n.linea) })),
  };
}

/** Catálogo del Flujo y del Registro: el árbol completo (`nodosDeArbol`) y, en el Flujo, las agrupaciones de marca activas. */
export function catalogoDeArbol(
  nodos: readonly { generoId: string; genero: string; mundoId: string; mundo: string; lineaId: string; linea: string }[],
  agrupaciones: readonly { id: string; nombre: string }[] = [],
): CatalogoFiltros {
  const unicas = (pares: [string, string][]): EntradaFiltro[] => [...new Map(pares).entries()].map(([id, nombre]) => ({ id, nombre }));
  return {
    generos: unicas(nodos.map((n) => [n.generoId, n.genero])),
    mundos: unicas(nodos.map((n) => [n.mundoId, n.mundo])),
    lineas: unicas(nodos.map((n) => [n.lineaId, n.linea])),
    agrupaciones: agrupaciones.map((a) => ({ id: a.id, nombre: a.nombre })),
    nodos: nodos.map((n) => ({ genero: n.generoId, mundo: n.mundoId, linea: n.lineaId })),
  };
}

const LISTA_DE_CAMPO: Record<CampoArbol, keyof Pick<CatalogoFiltros, "generos" | "mundos" | "lineas" | "agrupaciones">> = {
  genero: "generos",
  mundo: "mundos",
  linea: "lineas",
  agrupacion: "agrupaciones",
};

const minusculas = (t: string) => t.toLocaleLowerCase("es");

/** ¿La línea cuelga del género y el mundo elegidos? Solo se puede afirmar que NO si la línea y los elegidos están en el árbol (405). */
function lineaFueraDeCascada(f: FiltrosCompartidos, catalogo: CatalogoFiltros): boolean {
  if (f.linea === null || (f.genero === null && f.mundo === null)) return false;
  const deLaLinea = catalogo.nodos.filter((n) => n.linea !== null && n.linea === f.linea);
  if (deLaLinea.length === 0) return false;
  if (f.genero !== null && !catalogo.nodos.some((n) => n.genero === f.genero)) return false;
  if (f.mundo !== null && !catalogo.nodos.some((n) => n.mundo === f.mundo)) return false;
  return !deLaLinea.some((n) => (f.genero === null || n.genero === f.genero) && (f.mundo === null || n.mundo === f.mundo));
}

/**
 * §3.1.4. Con `catalogo = null` (cargando o error) devuelve `f` tal cual, sin quitados y con `cambio = false`. Con el catálogo leído:
 * 1) resuelve los nombres de la compatibilidad de Huecos (encontrado → su id; no encontrado → se quita con aviso);
 * 2) con `cascada` (Flujo y Registro, que tienen el árbol completo) quita la línea que no cuelga del género y el mundo elegidos;
 * 3) nada más: un UUID bien formado ausente del catálogo se conserva y un mundo nunca se quita por el género.
 * `cambio` dice si hay que reescribir la URL (una vez, con `replaceState`): también cuando solo había que pasar `alcance` a `mio`.
 */
export function normalizarCascada(
  f: LecturaFiltros,
  catalogo: CatalogoFiltros | null,
  opciones: { cascada: boolean },
): { f: LecturaFiltros; quitados: CampoArbol[]; avisos: string[]; cambio: boolean } {
  if (catalogo === null) return { f, quitados: [], avisos: [], cambio: false };
  const r: LecturaFiltros = { ...f, porNombre: {}, alcanceViejo: false };
  const quitados: CampoArbol[] = [];
  const avisos: string[] = [];
  let cambio = f.alcanceViejo;

  for (const campo of CAMPOS_ARBOL) {
    const nombre = f.porNombre[campo];
    if (nombre === undefined) continue;
    cambio = true;
    const entrada = catalogo[LISTA_DE_CAMPO[campo]].find((e) => e.id !== null && minusculas(e.nombre) === minusculas(nombre));
    if (entrada?.id) r[campo] = entrada.id;
    else quitados.push(campo);
  }
  if (quitados.length > 0) avisos.push(AVISO_FILTRO_NO_ENCONTRADO);

  if (opciones.cascada && lineaFueraDeCascada(r, catalogo)) {
    r.linea = null;
    quitados.push("linea");
    avisos.push(AVISO_LINEA_FUERA_DE_CASCADA);
    cambio = true;
  }
  return { f: r, quitados, avisos, cambio };
}

// ─── Estado vacío con «Mis líneas» y un GM ajeno (§3.1.1, notas) ───

/** Títulos del estado vacío con un filtro que deja la lista sin nada (§3.1.4). */
export const TEXTO_VACIO_HUECOS = "Ninguna tarjeta con ese filtro";
export const TEXTO_VACIO_FLUJO = "Ninguna fila con ese filtro";

/**
 * ¿El género y el mundo elegidos forman un GM que no es de la persona? Solo con los dos elegidos (un GM concreto) y el alcance «mias»: es
 * cuando la lista sale vacía por «Mis líneas» y no por falta de filas.
 */
export function gmAjeno(
  f: Pick<FiltrosCompartidos, "genero" | "mundo">,
  alcance: Alcance,
  combinaciones: readonly { genero_id: string; mundo_id: string }[],
): boolean {
  if (alcance !== "mias" || f.genero === null || f.mundo === null) return false;
  return !combinaciones.some((c) => c.genero_id === f.genero && c.mundo_id === f.mundo);
}

/** «“Mis líneas” solo muestra los género-mundo de los que eres responsable; HOMBRE · CASUAL no es uno de ellos.» (§3.1.1). */
export function textoGmAjeno(genero: string, mundo: string): string {
  return `“Mis líneas” solo muestra los género-mundo de los que eres responsable; ${genero} · ${mundo} no es uno de ellos.`;
}

/** El nombre de un id en una lista del catálogo leído; `null` si no está (o el catálogo no llegó). */
export function nombreEnCatalogo(lista: readonly EntradaFiltro[] | undefined, id: string | null): string | null {
  if (!lista || id === null) return null;
  return lista.find((e) => e.id !== null && e.id === id)?.nombre ?? null;
}

// ─── `volver` de 08i corto (§3.2.2 punto 6) ───

/** Pasos de recorte, en orden: cada uno quita estas claves juntas. */
const RECORTES_VOLVER: readonly (readonly string[])[] = [["q"], ["llegadas"], ["orden", "dir"], ["historia"]];

const volverValido = (v: string): boolean => v.length <= MAX_VOLVER && RUTA_VOLVER.test(v) && !v.includes("//");

/**
 * El `volver` de «Volver al hueco» con la consulta actual de Huecos o del Flujo. Si pasa de `MAX_VOLVER`, quita en este orden `q`, `llegadas`,
 * `orden`/`dir` e `historia` hasta caber. Lo que devuelve siempre pasa `RUTA_VOLVER`; si no cabe (o la ruta no es una de las dos), `null`.
 */
export function acortarVolver(consulta: string, ruta: "/compras" | "/compras/flujo"): string | null {
  const q = new URLSearchParams(consulta.startsWith("?") ? consulta.slice(1) : consulta);
  let v = conConsulta(ruta, q.toString());
  for (const claves of RECORTES_VOLVER) {
    if (volverValido(v)) return v;
    if (!claves.some((k) => q.has(k))) continue;
    for (const k of claves) q.delete(k);
    v = conConsulta(ruta, q.toString());
  }
  return volverValido(v) ? v : null;
}

// ─── «Quitar filtros» (§4.4, decisión 412) ───

/** Los filtros de la barra de Huecos. `meses` y el alcance NO son de «Quitar filtros». */
export type BarraHuecos = Pick<FiltrosCompartidos, "genero" | "mundo" | "linea" | "agrupacion"> & { estado: "todos" | SenalCompartida };
/**
 * Los filtros de la barra del Flujo. El alcance, la pestaña, el orden, la búsqueda, la fila, la historia y las llegadas NO son: la búsqueda
 * se borra con la «×» de su campo (Javier, 2026-12-12).
 */
export type BarraFlujo = Pick<FiltrosCompartidos, "genero" | "mundo" | "linea" | "agrupacion"> & {
  pestana: "flujo" | "conciliacion";
  solo: string | null;
  soloConciliacion: string | null;
};
/** Los filtros de la barra del Registro. El alcance, el viaje (activo o `viaje=todos`), el orden y las columnas NO son. */
export type BarraRegistro = Pick<FiltrosCompartidos, "genero" | "mundo" | "linea"> & {
  etapas: readonly string[];
  grupo: string | null;
  sinAprobacion: boolean;
  formaPago: FiltroFormaPago | null;
  proveedor: string | null;
  origen: string | null;
  desde: string | null;
  hasta: string | null;
  marca: string | null;
  embarque: string | null;
  porConfirmar: boolean;
  hitosVencidos: boolean;
  q: string;
};

/** Lo que habilita «Quitar filtros»: algún filtro de la barra aparte del alcance (falso si solo cambió el alcance). */
export function hayFiltrosAparteDelAlcance<T extends BarraHuecos>(pantalla: "huecos", p: T): boolean;
export function hayFiltrosAparteDelAlcance<T extends BarraFlujo>(pantalla: "flujo", p: T): boolean;
export function hayFiltrosAparteDelAlcance<T extends BarraRegistro>(pantalla: "registro", p: T): boolean;
export function hayFiltrosAparteDelAlcance(pantalla: PantallaCompras, p: BarraHuecos | BarraFlujo | BarraRegistro): boolean {
  const arbol = p.genero !== null || p.mundo !== null || p.linea !== null;
  if (pantalla === "huecos") {
    const h = p as BarraHuecos;
    return arbol || h.agrupacion !== null || h.estado !== "todos";
  }
  if (pantalla === "flujo") {
    const fl = p as BarraFlujo;
    return arbol || (fl.pestana === "flujo" ? fl.agrupacion !== null || fl.solo !== null : fl.soloConciliacion !== null);
  }
  const r = p as BarraRegistro;
  return (
    arbol ||
    r.etapas.length > 0 ||
    r.grupo !== null ||
    r.sinAprobacion ||
    r.formaPago !== null ||
    r.proveedor !== null ||
    r.origen !== null ||
    r.desde !== null ||
    r.hasta !== null ||
    r.marca !== null ||
    r.embarque !== null ||
    r.porConfirmar ||
    r.hitosVencidos ||
    r.q.trim() !== ""
  );
}

/**
 * «Quitar filtros» en Huecos, Flujo y Registro: suelta solo los filtros de la barra y devuelve todo lo demás TAL CUAL (el alcance `mio`, el
 * orden, las columnas, la pestaña, el viaje, los meses, la fila abierta…), por construcción: no se nombra nada que no sea un filtro.
 */
export function quitarFiltros<T extends BarraHuecos>(pantalla: "huecos", p: T): T;
export function quitarFiltros<T extends BarraFlujo>(pantalla: "flujo", p: T): T;
export function quitarFiltros<T extends BarraRegistro>(pantalla: "registro", p: T): T;
export function quitarFiltros<T extends BarraHuecos | BarraFlujo | BarraRegistro>(pantalla: PantallaCompras, p: T): T {
  const arbol = { genero: null, mundo: null, linea: null };
  if (pantalla === "huecos") return { ...p, ...arbol, agrupacion: null, estado: "todos" };
  if (pantalla === "flujo") return { ...p, ...arbol, agrupacion: null, solo: null, soloConciliacion: null };
  return {
    ...p,
    ...arbol,
    etapas: [],
    grupo: null,
    sinAprobacion: false,
    formaPago: null,
    proveedor: null,
    origen: null,
    desde: null,
    hasta: null,
    marca: null,
    embarque: null,
    porConfirmar: false,
    hitosVencidos: false,
    q: "",
  };
}
