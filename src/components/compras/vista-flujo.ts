import type { AvisoFila, CatalogoFlujoApi, ConciliacionFilaApi, FilaFlujoListaApi, FiltrosConciliacion, FiltrosFlujo, SoloConciliacion, SoloFlujo } from "@/lib/flujo/tipos-api";
import { SOLO_CONCILIACION, SOLO_FLUJO } from "@/lib/flujo/tipos-api";
import type { ClaveFila } from "@/lib/flujo/use-flujo";
import type { ArbolRespuesta } from "@/lib/arbol/tipos-api";
import type { FiltroExcelFlujo } from "@/lib/flujo/excel";
import { OPCIONES_HISTORIA, type MesesHistoria } from "./matriz";
import { sumarMes, unidades } from "./formato";
import {
  aHuecos,
  catalogoDeArbol,
  deFlujo,
  escribirFiltrosCompartidos,
  escribirIncluyeSinOc,
  esUuid,
  hayFiltrosAparteDelAlcance,
  leerFiltrosCompartidos,
  leerIncluyeSinOc,
  normalizarCascada,
  UUID,
  type Alcance,
  type CatalogoFiltros,
} from "./filtros-compartidos";

/**
 * Lógica de la pantalla Flujo mensual (`/compras/flujo`, ficha 08 §4.3 y §4.3b): parámetros de la URL, filtros que viajan al servidor,
 * filas de la lista y textos de la conciliación. Pura. La pestaña, los filtros, la fila abierta y el mes conciliado viven en la URL:
 * recargar o compartir el enlace reabre lo mismo.
 */

export type Pestana = "flujo" | "conciliacion";

export type ParametrosFlujo = {
  pestana: Pestana;
  /** Ids del árbol y de la agrupación de marca (los filtros viajan al servidor, así los totales siguen al filtro). */
  genero: string | null;
  mundo: string | null;
  linea: string | null;
  agrupacion: string | null;
  solo: SoloFlujo | null;
  soloConciliacion: SoloConciliacion | null;
  /**
   * UX 3 (§3.1.1, decisión 406): `true` = «Mis líneas» elegido, `false` = «Todas» elegido a mano, `null` = sin elegir (rige `alcanceInicial`:
   * «Mis líneas» para comprador y gerente con GM). Al servidor solo llega `mio=1` cuando el alcance EFECTIVO es «mias» (§3.4.3).
   */
  mio: boolean | null;
  /** La fila abierta (detalle), o `null` para la lista. */
  fila: ClaveFila | null;
  historia: MesesHistoria;
  /** Mes conciliado; `null` = el último publicado. */
  periodo: string | null;
  /**
   * 08h §4.5: el grupo cuyas llegadas se ven debajo de los totales (`?llegadas=genero:<id>`, `mundo:<g>|<m>`, `linea:<g>|<m>|<l>` o
   * `linea:<id>`), elegido con un clic en los totales; `"no"` = cerrada a mano (no se abre sola); `null` = la que se abre sola por los filtros.
   */
  llegadas: string | null;
  /** Lista de filas (informe de UX, M6): el texto buscado y el orden por columna, para que volver del detalle o recargar no los pierda. */
  q: string;
  orden: OrdenLista;
  /**
   * 08j (decisión 469): «Incluir compras sin OC». `true` (el defecto) = las compras sin OC suman al stock, al IMI, al saldo, al exceso y a la
   * señal. Vive en la URL solo apagado (`sin_oc=0`), viaja entre Flujo y Huecos y «Quitar filtros» no lo toca (no filtra filas).
   */
  incluyeSinOc: boolean;
};

export const PARAMETROS_FLUJO_VACIOS: ParametrosFlujo = {
  pestana: "flujo",
  genero: null,
  mundo: null,
  linea: null,
  agrupacion: null,
  solo: null,
  soloConciliacion: null,
  mio: null,
  fila: null,
  historia: 3,
  periodo: null,
  llegadas: null,
  q: "",
  orden: { clave: "saldo", dir: "desc" },
  incluyeSinOc: true,
};

const esMes = (v: string | null): v is string => v !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

export function leerParametrosFlujo(get: (clave: string) => string | null): ParametrosFlujo {
  const solo = get("solo");
  const historia = Number(get("historia"));
  const gml = get("gml");
  const agr = get("agr");
  const eq = get("eq");
  // Los compartidos (`mio`, `genero`, `mundo`, `linea`, `agrupacion`) se leen con el módulo común (UX 3 §3.1).
  const compartidos = leerFiltrosCompartidos(get, "flujo");
  // El mismo `solo` sirve a las dos pestañas: se interpreta según el catálogo de cada una.
  const pestana: Pestana = get("pestana") === "conciliacion" ? "conciliacion" : "flujo";
  return {
    pestana,
    genero: compartidos.genero,
    mundo: compartidos.mundo,
    linea: compartidos.linea,
    agrupacion: compartidos.agrupacion,
    solo: pestana === "flujo" && (SOLO_FLUJO as readonly string[]).includes(solo ?? "") ? (solo as SoloFlujo) : null,
    soloConciliacion: pestana === "conciliacion" && (SOLO_CONCILIACION as readonly string[]).includes(solo ?? "") ? (solo as SoloConciliacion) : null,
    mio: compartidos.mio,
    fila: esUuid(gml) && esUuid(agr) ? { gml_id: gml, equivalencia_id: esUuid(eq) ? eq : null, agrupacion_marca_id: agr } : null,
    historia: (OPCIONES_HISTORIA as readonly number[]).includes(historia) ? (historia as MesesHistoria) : 3,
    periodo: esMes(get("periodo")) ? get("periodo") : null,
    llegadas: pestana === "flujo" ? leerLlegadasUrl(get("llegadas")) : null,
    q: pestana === "flujo" ? (get("q") ?? "").slice(0, 200) : "",
    orden: pestana === "flujo" ? leerOrdenLista(get("orden"), get("dir")) : ORDEN_INICIAL,
    incluyeSinOc: leerIncluyeSinOc(get),
  };
}

/** `?orden=` y `?dir=` de la lista; una clave desconocida vuelve al orden inicial (saldo de mayor a menor). */
export function leerOrdenLista(clave: string | null, dir: string | null): OrdenLista {
  if (clave === null || !(CLAVES_ORDEN as readonly string[]).includes(clave)) return ORDEN_INICIAL;
  const c = clave as ClaveOrden;
  return { clave: c, dir: dir === "asc" || dir === "desc" ? dir : direccionInicial(c) };
}

/** Valor de `?llegadas=`: «cerrada» o un grupo bien formado; cualquier otra cosa se ignora. */
export const LLEGADAS_CERRADAS = "no";

/** `true` si el texto es un grupo de llegadas que acepta `GET /api/flujo/llegadas` (la misma forma que valida el servidor). */
export function esGrupoLlegadas(v: string): boolean {
  const i = v.indexOf(":");
  if (i <= 0) return false;
  const nivel = v.slice(0, i);
  const ids = v.slice(i + 1).split("|");
  if (!ids.every((x) => UUID.test(x))) return false;
  return (nivel === "genero" && ids.length === 1) || (nivel === "mundo" && ids.length === 2) || (nivel === "linea" && (ids.length === 1 || ids.length === 3));
}

function leerLlegadasUrl(v: string | null): string | null {
  if (v === null) return null;
  if (v === LLEGADAS_CERRADAS) return v;
  return esGrupoLlegadas(v) ? v : null;
}

/**
 * La consulta del Flujo: los compartidos primero (`escribirFiltrosCompartidos`; `mio` solo si se eligió y la pantalla ofrece el alcance; la
 * agrupación solo en la pestaña Flujo) y después los propios (§3.1.2).
 */
export function consultaFlujo(p: ParametrosFlujo, { ofreceAlcance = true }: { ofreceAlcance?: boolean } = {}): string {
  const q = new URLSearchParams();
  escribirFiltrosCompartidos(q, { mio: p.mio, genero: p.genero, mundo: p.mundo, linea: p.linea, agrupacion: p.pestana === "flujo" ? p.agrupacion : null }, { ofreceAlcance });
  // 08j: `sin_oc=0` solo apagado (cambia el cálculo de la lista y del detalle; la Conciliación no depende de él, pero se conserva al volver).
  escribirIncluyeSinOc(q, p.incluyeSinOc);
  if (p.pestana !== "flujo") q.set("pestana", p.pestana);
  const solo = p.pestana === "flujo" ? p.solo : p.soloConciliacion;
  if (solo) q.set("solo", solo);
  if (p.fila && p.pestana === "flujo") {
    q.set("gml", p.fila.gml_id);
    q.set("agr", p.fila.agrupacion_marca_id);
    if (p.fila.equivalencia_id) q.set("eq", p.fila.equivalencia_id);
  }
  if (p.historia !== 3) q.set("historia", String(p.historia));
  if (p.periodo && p.pestana === "conciliacion") q.set("periodo", p.periodo);
  if (p.llegadas && p.pestana === "flujo") q.set("llegadas", p.llegadas);
  if (p.pestana === "flujo") {
    // Sin recortar: el campo de búsqueda compara lo que confirmó con lo que vuelve de la URL (un espacio al final no se pierde al teclear).
    if (p.q.trim() !== "") q.set("q", p.q);
    if (p.orden.clave !== ORDEN_INICIAL.clave || p.orden.dir !== ORDEN_INICIAL.dir) {
      q.set("orden", p.orden.clave);
      q.set("dir", p.orden.dir);
    }
  }
  return q.toString();
}

/** El alcance efectivo por defecto, para quien no lo calcula con `alcanceInicial` (pruebas y llamadas sin rol): solo `mio=1` es «mias». */
const alcanceDeUrl = (p: Pick<ParametrosFlujo, "mio">): Alcance => (p.mio === true ? "mias" : "todas");

/** Los filtros que van a `GET /api/flujo`. `alcance` es el EFECTIVO (`alcanceInicial`): solo con «mias» viaja `mio=1` (§3.4.3). */
export function filtrosFlujo(p: ParametrosFlujo, alcance: Alcance = alcanceDeUrl(p)): FiltrosFlujo {
  return {
    genero_id: p.genero ?? undefined,
    mundo_id: p.mundo ?? undefined,
    linea_id: p.linea ?? undefined,
    agrupacion_marca_id: p.agrupacion ?? undefined,
    solo: p.solo ?? undefined,
    mio: alcance === "mias" || undefined,
    ...(p.incluyeSinOc ? {} : { incluye_sin_oc: false }),
  };
}

/** La fila abierta para `GET /api/flujo/fila`, con el modo del interruptor (08j); `null` sin fila abierta o fuera de la pestaña Flujo. */
export function filaConModo(p: Pick<ParametrosFlujo, "pestana" | "fila" | "incluyeSinOc">): (ClaveFila & { incluye_sin_oc?: boolean }) | null {
  if (p.pestana !== "flujo" || p.fila === null) return null;
  return p.incluyeSinOc ? p.fila : { ...p.fila, incluye_sin_oc: false };
}

export function filtrosConciliacion(p: ParametrosFlujo, alcance: Alcance = alcanceDeUrl(p)): FiltrosConciliacion {
  return {
    periodo: p.periodo ?? undefined,
    genero_id: p.genero ?? undefined,
    mundo_id: p.mundo ?? undefined,
    linea_id: p.linea ?? undefined,
    solo: p.soloConciliacion ?? undefined,
    mio: alcance === "mias" || undefined,
  };
}

/**
 * Los filtros que reciben las hojas de Excel. El servidor ya filtró la lista, así que esto solo rotula la hoja `FILTROS` y es inocuo
 * al volver a filtrar, salvo en «Falta»: en el servidor incluye el quiebre y en la hoja no, de modo que ese chip no se manda.
 */
export function filtroExcelFlujo(p: ParametrosFlujo, alcance: Alcance = alcanceDeUrl(p)): FiltroExcelFlujo {
  return {
    genero_id: p.genero ?? undefined,
    mundo_id: p.mundo ?? undefined,
    agrupacion_marca_id: p.agrupacion ?? undefined,
    solo: p.solo === "falta" ? undefined : (p.solo ?? undefined),
    mio: alcance === "mias" || undefined,
  };
}

/** 08j §5.1: la descripción de la tarjeta «Total de las filas mostradas», según el modo de «Incluir compras sin OC» con que llegó la lista. */
export function descripcionTotales(incluyeSinOc: boolean): string {
  const base = "Cambia con los filtros. El IMI no cuenta las filas sin curva de estacionalidad: su stock se mostraría sin su venta.";
  return `${base}${incluyeSinOc ? " El stock suma los ingresos con OC y las compras sin OC." : " El stock suma solo los ingresos con OC; las compras sin OC se ven aparte y no suman."}`;
}

/** 08j §5.1 (decisión 472): el botón «Excel» de la tarjeta de totales. */
export const ARIA_EXCEL_TOTALES = "Descargar en Excel el flujo con los filtros que ves";

/** Lo que habilita «Quitar filtros» (UX 3 §4.4, decisión 412): los filtros de la barra, sin el alcance. */
export const hayFiltros = (p: ParametrosFlujo): boolean => hayFiltrosAparteDelAlcance("flujo", p);

export const ETIQUETA_SOLO_FLUJO: Record<SoloFlujo, string> = { falta: "Falta", exceso: "Exceso", quiebre: "Quiebre", por_confirmar: "Por confirmar" };
export const ETIQUETA_SOLO_CONCILIACION: Record<SoloConciliacion, string> = {
  sin_registrar: "Sin registrar",
  sin_respaldo: "Sin respaldo",
  entregas_vencidas: "Entregas vencidas",
  por_confirmar: "Por confirmar",
};

// ─── Opciones de los selectores (árbol de M1 y agrupaciones de marca) ───

export type NodoArbolSimple = { generoId: string; genero: string; mundoId: string; mundo: string; lineaId: string; linea: string };

export type OpcionId = { id: string; nombre: string };

/** Los nodos del árbol de M1 (género → mundo → línea) con sus ids, para los selectores. Un nodo con varias equivalencias es una sola línea. */
export function nodosDeArbol(arbol: ArbolRespuesta | null): NodoArbolSimple[] {
  if (!arbol) return [];
  return arbol.generos.flatMap((g) => g.mundos.flatMap((m) => m.lineas.map((l) => ({ generoId: g.id, genero: g.nombre, mundoId: m.id, mundo: m.nombre, lineaId: l.linea_id, linea: l.nombre }))));
}

const ordenar = (xs: OpcionId[]) => xs.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
const unicos = (pares: [string, string][]): OpcionId[] => ordenar([...new Map(pares).entries()].map(([id, nombre]) => ({ id, nombre })));

/** Género → mundo → línea en cascada: los mundos del género elegido y las líneas de ese género y mundo. */
export function opcionesArbol(nodos: readonly NodoArbolSimple[], p: Pick<ParametrosFlujo, "genero" | "mundo">) {
  const porGenero = nodos.filter((n) => p.genero === null || n.generoId === p.genero);
  const porMundo = porGenero.filter((n) => p.mundo === null || n.mundoId === p.mundo);
  return {
    generos: unicos(nodos.map((n) => [n.generoId, n.genero])),
    mundos: unicos(porGenero.map((n) => [n.mundoId, n.mundo])),
    lineas: unicos(porMundo.map((n) => [n.lineaId, n.linea])),
  };
}

// ─── UX 3: normalización con el árbol leído y lo que pasa a Huecos ───

/**
 * El catálogo del Flujo para normalizar (§3.1.4, decisión 405): el árbol completo y las agrupaciones activas, solo si el árbol se leyó con
 * éxito. Mientras carga o tras un error, `null`: los ids de la URL van tal cual, no se reescribe nada y no se avisa.
 */
export function catalogoFlujoLeido(arbol: ArbolRespuesta | null, error: string | null, agrupaciones: readonly OpcionId[]): CatalogoFiltros | null {
  return arbol && error === null ? catalogoDeArbol(nodosDeArbol(arbol), agrupaciones) : null;
}

/** La URL del Flujo resuelta: los parámetros que rigen, los avisos de lo quitado y, si cambió algo, la consulta nueva (una sola vez). */
export type UrlFlujoResuelta = { parametros: ParametrosFlujo; avisos: string[]; reescribir: string | null };

/**
 * Lee la URL del Flujo y la normaliza con el árbol leído (§3.1.4): solo se quita la línea que no cuelga del género y el mundo elegidos (con
 * aviso). Un UUID bien formado que el árbol no tiene se conserva y un mundo nunca se quita por el género. Con `catalogo` `null`, tal cual.
 * `reescribir` lleva `mio` solo con `ofreceAlcance` (como `consultaFlujo`): quien no tiene el alcance no termina con `?mio=1` en la URL.
 */
export function resolverUrlFlujo(
  get: (clave: string) => string | null,
  catalogo: CatalogoFiltros | null,
  { ofreceAlcance = true }: { ofreceAlcance?: boolean } = {},
): UrlFlujoResuelta {
  const p = leerParametrosFlujo(get);
  const n = normalizarCascada({ mio: p.mio, genero: p.genero, mundo: p.mundo, linea: p.linea, agrupacion: p.agrupacion, porNombre: {}, alcanceViejo: false }, catalogo, { cascada: true });
  const parametros: ParametrosFlujo = { ...p, linea: n.f.linea };
  return { parametros, avisos: n.avisos, reescribir: n.cambio ? consultaFlujo(parametros, { ofreceAlcance }) : null };
}

/** Botón «Huecos» de la cabecera (§3.2.2 punto 2): los compartidos y la señal (`quiebre` → `falta`); desde Conciliación, ni su `solo` ni la agrupación. */
export function hrefHuecosDesdeFlujo(p: ParametrosFlujo): string {
  const consulta = aHuecos(deFlujo(p));
  return consulta === "" ? "/compras" : `/compras?${consulta}`;
}

// ─── Lista de filas ───

export type FilaDeLista = {
  clave: string;
  fila: FilaFlujoListaApi;
  genero: string;
  mundo: string;
  linea: string;
  /** Ids del nodo (el catálogo trae `linea_id` desde T3b); `null` si el catálogo no los trae. */
  generoId: string | null;
  mundoId: string | null;
  lineaId: string | null;
  equivalencia: string | null;
  agrupacion: string;
  /** Texto de ordenar y buscar. */
  ruta: string;
};

export const claveDeFila = (f: Pick<FilaFlujoListaApi, "gml_id" | "equivalencia_id" | "agrupacion_marca_id">): string => `${f.gml_id}|${f.equivalencia_id ?? ""}|${f.agrupacion_marca_id}`;

export function filasDeLista(filas: readonly FilaFlujoListaApi[], catalogo: CatalogoFlujoApi): FilaDeLista[] {
  return filas.map((fila) => {
    const nodo = catalogo.nodos[fila.equivalencia_id ?? fila.gml_id] ?? catalogo.nodos[fila.gml_id];
    const genero = nodo?.genero ?? "—";
    const mundo = nodo?.mundo ?? "—";
    const linea = nodo?.linea ?? "—";
    const equivalencia = nodo?.equivalencia ?? null;
    const agrupacion = catalogo.agrupaciones[fila.agrupacion_marca_id] ?? "—";
    return {
      clave: claveDeFila(fila),
      fila,
      genero,
      mundo,
      linea,
      generoId: nodo?.genero_id ?? null,
      mundoId: nodo?.mundo_id ?? null,
      lineaId: nodo?.linea_id ?? null,
      equivalencia,
      agrupacion,
      ruta: `${genero} · ${mundo} · ${linea}${equivalencia ? ` › ${equivalencia}` : ""}`,
    };
  });
}

/** 07k §4.4, «Solo lo que cambió»: las filas cuya demanda del horizonte cambió frente a la foto de referencia de la viva. */
export function soloLasQueCambiaron(filas: readonly FilaDeLista[]): FilaDeLista[] {
  return filas.filter((f) => Math.round(f.fila.cambio_vs_foto_u ?? 0) !== 0);
}

// ─── Totales por género, mundo y línea (ficha 08 §4.3) ───

export type NivelGrupo = "genero" | "mundo" | "linea";
export const NIVELES_GRUPO: readonly NivelGrupo[] = ["genero", "mundo", "linea"];
export const ETIQUETA_NIVEL_GRUPO: Record<NivelGrupo, string> = { genero: "Por género", mundo: "Por mundo", linea: "Por línea" };

export type GrupoTotales = {
  clave: string;
  nombre: string;
  filas: number;
  /** Stock de la cadena al cierre de `k'` y, de él, el del CD. */
  stock: number;
  stockCd: number;
  /** IMI del grupo = stock ÷ suma de las ventas promedio de sus filas con curva; `null` si no hay venta. */
  imi: number | null;
  /** `Σ` del saldo de los próximos `N` meses y de lo que viene en camino. */
  saldo: number;
  enCamino: number;
  /** 08h T3b: unidades posibles (compras sin OC). Nunca suman a «En camino»; al stock y al IMI, solo con «Incluir compras sin OC» (08j). */
  posibles: number;
  /** El grupo para `GET /api/flujo/llegadas` (`genero:<id>`, `mundo:<g>|<m>`, `linea:<g>|<m>|<l>`); `null` si el catálogo no trae ids. */
  grupoLlegadas: string | null;
  /** Filas en falta (con el quiebre) y en exceso, y filas sin curva (fuera del IMI, como en el total general). */
  enFalta: number;
  enExceso: number;
  sinCurva: number;
  porConfirmar: number;
};

/**
 * Totales por género, mundo o línea de las filas de la lista, sin pedir nada más a la API: salen de `resumen` y `stock_k` de cada fila.
 * Las filas sin curva no entran al IMI (igual que en el total general, §0.10); su stock sí cuenta en «Stock». El IMI usa la venta
 * promedio de cada fila (`vpm_k`, con un decimal), así que puede diferir en décimas del que daría el servidor para ese grupo.
 * Ordenados por saldo, de mayor a menor.
 */
export function totalesPorGrupo(filas: readonly FilaDeLista[], nivel: NivelGrupo): GrupoTotales[] {
  const grupos = new Map<string, GrupoTotales & { stockImi: number; vpm: number }>();
  for (const f of filas) {
    const g = grupoDeFila(f, nivel);
    const t = grupos.get(g.clave) ?? { ...g, filas: 0, stock: 0, stockCd: 0, imi: null, saldo: 0, enCamino: 0, posibles: 0, enFalta: 0, enExceso: 0, sinCurva: 0, porConfirmar: 0, stockImi: 0, vpm: 0 };
    const r = f.fila.resumen;
    t.filas += 1;
    t.stock += f.fila.stock_k.total;
    t.stockCd += f.fila.stock_k.cd;
    t.saldo += r.saldo_n_meses;
    t.enCamino += r.en_camino;
    t.posibles += r.posibles ?? 0;
    t.porConfirmar += r.por_confirmar;
    if (r.senal === "falta" || r.senal === "quiebre") t.enFalta += 1;
    if (r.senal === "exceso") t.enExceso += 1;
    if (r.senal === "sin_curva") t.sinCurva += 1;
    else {
      t.stockImi += f.fila.stock_k.total;
      t.vpm += r.vpm_k ?? 0;
    }
    grupos.set(g.clave, t);
  }
  return [...grupos.values()]
    .map(({ stockImi, vpm, ...t }) => ({ ...t, imi: vpm > 0 ? stockImi / vpm : null }))
    .sort((a, b) => b.saldo - a.saldo || a.nombre.localeCompare(b.nombre, "es"));
}

export const CLAVES_ORDEN_GRUPO = ["grupo", "filas", "stock", "imi", "saldo", "camino", "posibles", "falta", "exceso", "confirmar"] as const;
export type ClaveOrdenGrupo = (typeof CLAVES_ORDEN_GRUPO)[number];
export type OrdenGrupos = { clave: ClaveOrdenGrupo; dir: "asc" | "desc" };
/** El orden con que llegan de `totalesPorGrupo`: saldo de mayor a menor. */
export const ORDEN_GRUPOS_INICIAL: OrdenGrupos = { clave: "saldo", dir: "desc" };

/**
 * Ordena los totales por una columna (informe de UX, M3), en el navegador. Sin IMI va siempre al final, sea cual sea el sentido; el empate
 * se resuelve por nombre de la A a la Z.
 */
export function ordenarGrupos(grupos: readonly GrupoTotales[], orden: OrdenGrupos): GrupoTotales[] {
  const signo = orden.dir === "asc" ? 1 : -1;
  const valor = (g: GrupoTotales): number | string | null => {
    switch (orden.clave) {
      case "grupo":
        return g.nombre;
      case "filas":
        return g.filas;
      case "stock":
        return g.stock;
      case "imi":
        return g.imi;
      case "saldo":
        return g.saldo;
      case "camino":
        return g.enCamino;
      case "posibles":
        return g.posibles;
      case "falta":
        return g.enFalta;
      case "exceso":
        return g.enExceso;
      case "confirmar":
        return g.porConfirmar;
    }
  };
  return [...grupos].sort((a, b) => {
    const va = valor(a);
    const vb = valor(b);
    if (va === null || vb === null) return va === vb ? a.nombre.localeCompare(b.nombre, "es") : va === null ? 1 : -1;
    const c = typeof va === "string" && typeof vb === "string" ? va.localeCompare(vb, "es") : Number(va) - Number(vb);
    return c * signo || a.nombre.localeCompare(b.nombre, "es");
  });
}

/** UX 5 (§3.3): la fila de totales al pie de «Totales por género, mundo y línea». Sin IMI: no se suma (ver `totalDeGrupos`). */
export type TotalDeGrupos = {
  grupos: number;
  filas: number;
  stock: number;
  stockCd: number;
  saldo: number;
  enCamino: number;
  posibles: number;
  enFalta: number;
  enExceso: number;
  porConfirmar: number;
};

/**
 * UX 5 (§3.3, decisión 442): suma **todos** los grupos del nivel elegido (no solo los que se ven antes de «Mostrar más»). No es una regla
 * nueva: cada grupo ya es la suma de sus filas, así que esto es la suma de las filas de la lista. El IMI no se suma: el de cada grupo es
 * stock ÷ la venta promedio de sus filas con curva, y ese denominador no viaja en `GrupoTotales`; el total está en la matriz de arriba.
 */
export function totalDeGrupos(grupos: readonly GrupoTotales[]): TotalDeGrupos {
  const t: TotalDeGrupos = { grupos: 0, filas: 0, stock: 0, stockCd: 0, saldo: 0, enCamino: 0, posibles: 0, enFalta: 0, enExceso: 0, porConfirmar: 0 };
  for (const g of grupos) {
    t.grupos += 1;
    t.filas += g.filas;
    t.stock += g.stock;
    t.stockCd += g.stockCd;
    t.saldo += g.saldo;
    t.enCamino += g.enCamino;
    t.posibles += g.posibles;
    t.enFalta += g.enFalta;
    t.enExceso += g.enExceso;
    t.porConfirmar += g.porConfirmar;
  }
  return t;
}

/** Texto para el lector de pantalla en la celda IMI del pie de Totales por grupo (se ve «—»). */
export const TEXTO_IMI_SIN_TOTAL = "El IMI no se suma; el total está en la tabla de totales de arriba";

/**
 * El grupo de una fila en cada nivel. «Por línea» es el GML (género · mundo · línea): una misma línea del árbol en dos géneros o mundos son dos
 * grupos. `grupoLlegadas` necesita los ids del catálogo.
 */
function grupoDeFila(f: FilaDeLista, nivel: NivelGrupo): { clave: string; nombre: string; grupoLlegadas: string | null } {
  const g = f.generoId ?? f.genero;
  const m = f.mundoId ?? f.mundo;
  if (nivel === "genero") return { clave: g, nombre: f.genero, grupoLlegadas: f.generoId ? `genero:${f.generoId}` : null };
  if (nivel === "mundo") return { clave: `${g}|${m}`, nombre: `${f.genero} · ${f.mundo}`, grupoLlegadas: f.generoId && f.mundoId ? `mundo:${f.generoId}|${f.mundoId}` : null };
  return {
    clave: `${g}|${m}|${f.lineaId ?? f.linea}`,
    nombre: `${f.genero} · ${f.mundo} · ${f.linea}`,
    grupoLlegadas: f.generoId && f.mundoId && f.lineaId ? `linea:${f.generoId}|${f.mundoId}|${f.lineaId}` : null,
  };
}

// ─── Llegadas del grupo (08h §4.5, decisión 296) ───

export type GrupoLlegadasAbierto = { grupo: string; nombre: string };

/**
 * La sección «Llegadas de …» se abre sola cuando los filtros de árbol (género, mundo o línea) dejan un único género, un único género · mundo o
 * un único GML: el nivel más fino en el que todas las filas de la lista coinciden. Sin filtro de árbol, sin filas o sin ids, no se abre sola.
 * Con `soloSusGm` (quien ve solo las llegadas de sus GM, `veSoloSusGmEnLlegadas`; decisión 297) tampoco se abre sola si ninguna fila de la lista
 * es suya (`mia`): el comprador que llega desde Inicio a una línea de otro responsable (o sin GM asignados) ve el Flujo sin la sección (ficha 16,
 * §4.4); puede abrirla a mano desde los totales, y entonces el servidor le dice por qué no ve llegadas.
 */
export function grupoAutomatico(p: Pick<ParametrosFlujo, "genero" | "mundo" | "linea">, filas: readonly FilaDeLista[], soloSusGm = false): GrupoLlegadasAbierto | null {
  if (p.genero === null && p.mundo === null && p.linea === null) return null;
  if (filas.length === 0) return null;
  if (soloSusGm && !filas.some((f) => f.fila.mia === true)) return null;
  const unico = (v: (f: FilaDeLista) => string | null): string | null => {
    const s = new Set(filas.map(v));
    return s.size === 1 ? ([...s][0] ?? null) : null;
  };
  const f0 = filas[0];
  const g = unico((f) => f.generoId);
  if (g === null) return null;
  const m = unico((f) => f.mundoId);
  if (m === null) return { grupo: `genero:${g}`, nombre: f0.genero };
  const l = unico((f) => f.lineaId);
  if (l === null) return { grupo: `mundo:${g}|${m}`, nombre: `${f0.genero} · ${f0.mundo}` };
  return { grupo: `linea:${g}|${m}|${l}`, nombre: `${f0.genero} · ${f0.mundo} · ${f0.linea}` };
}

/** El nombre de un grupo elegido (`?llegadas=`), buscado en las filas de la lista; «el grupo elegido» si no está entre ellas. */
export function nombreGrupoLlegadas(grupo: string, filas: readonly FilaDeLista[]): string {
  const nivel = grupo.slice(0, grupo.indexOf(":")) as NivelGrupo;
  if (NIVELES_GRUPO.includes(nivel)) {
    const g = filas.find((f) => grupoDeFila(f, nivel).grupoLlegadas === grupo);
    if (g) return grupoDeFila(g, nivel).nombre;
  }
  if (nivel === "linea") {
    const id = grupo.slice(grupo.indexOf(":") + 1);
    const f = filas.find((x) => x.fila.gml_id === id || x.lineaId === id);
    if (f) return f.fila.gml_id === id ? f.ruta.split(" › ")[0] : `${f.genero} · ${f.mundo} · ${f.linea}`;
  }
  return "el grupo elegido";
}

/** El grupo cuyas llegadas se ven: el elegido en la URL, si no el que se abre solo (`soloSusGm`: ver `grupoAutomatico`); `null` si está cerrada. */
export function grupoLlegadasAbierto(
  p: Pick<ParametrosFlujo, "genero" | "mundo" | "linea" | "llegadas">,
  filas: readonly FilaDeLista[],
  soloSusGm = false
): GrupoLlegadasAbierto | null {
  if (p.llegadas === LLEGADAS_CERRADAS) return null;
  if (p.llegadas !== null) return { grupo: p.llegadas, nombre: nombreGrupoLlegadas(p.llegadas, filas) };
  return grupoAutomatico(p, filas, soloSusGm);
}

/** «Cerrar» quita el grupo de la URL; si la sección se abriría sola por los filtros, la deja cerrada a mano. */
export const llegadasAlCerrar = (p: Pick<ParametrosFlujo, "genero" | "mundo" | "linea">, filas: readonly FilaDeLista[], soloSusGm = false): string | null =>
  grupoAutomatico(p, filas, soloSusGm) ? LLEGADAS_CERRADAS : null;

/**
 * «Ver las llegadas del GML» desde el detalle de una fila: la lista filtrada a su GML (todas sus agrupaciones), donde la sección se abre sola.
 * Si el árbol todavía no está o no encuentra el nodo por nombre, abre el grupo por el id del nodo con los filtros de ahora.
 */
export function parametrosLlegadasGml(
  p: ParametrosFlujo,
  d: { gml_id: string; genero: string; mundo: string; linea: string },
  nodos: readonly NodoArbolSimple[],
): ParametrosFlujo {
  const n = nodos.find((x) => x.genero === d.genero && x.mundo === d.mundo && x.linea === d.linea);
  if (!n) return { ...p, fila: null, llegadas: `linea:${d.gml_id}` };
  return { ...p, fila: null, genero: n.generoId, mundo: n.mundoId, linea: n.lineaId, agrupacion: null, solo: null, q: "", llegadas: `linea:${n.generoId}|${n.mundoId}|${n.lineaId}` };
}

export const CLAVES_ORDEN = ["fila", "estado", "imi", "saldo", "stock", "camino"] as const;
export type ClaveOrden = (typeof CLAVES_ORDEN)[number];
export type OrdenLista = { clave: ClaveOrden; dir: "asc" | "desc" };
export const ORDEN_INICIAL: OrdenLista = { clave: "saldo", dir: "desc" };

/** Primer clic en una columna: texto (fila, estado) de la A a la Z; cifras de mayor a menor. */
const direccionInicial = (clave: string): "asc" | "desc" => (clave === "fila" || clave === "estado" || clave === "grupo" ? "asc" : "desc");

/** Clic en un encabezado: la misma columna invierte el sentido; otra empieza por su sentido natural (`direccionInicial`). */
export function siguienteOrden<C extends string>(actual: { clave: C; dir: "asc" | "desc" } | null, clave: C): { clave: C; dir: "asc" | "desc" } {
  if (actual?.clave === clave) return { clave, dir: actual.dir === "asc" ? "desc" : "asc" };
  return { clave, dir: direccionInicial(clave) };
}

const PESO_ESTADO = { quiebre: 0, falta: 1, exceso: 2, al_dia: 3, sin_demanda: 4, sin_curva: 5 } as const;

export function ordenarLista(filas: readonly FilaDeLista[], orden: OrdenLista): FilaDeLista[] {
  const signo = orden.dir === "asc" ? 1 : -1;
  const valor = (f: FilaDeLista): number | string => {
    switch (orden.clave) {
      case "estado":
        return PESO_ESTADO[f.fila.resumen.senal];
      case "imi":
        return f.fila.resumen.imi_k ?? 0;
      case "saldo":
        return f.fila.resumen.saldo_n_meses;
      case "stock":
        return f.fila.stock_k.total;
      case "camino":
        return f.fila.resumen.en_camino;
      default:
        return f.ruta;
    }
  };
  // Sin IMI (sin demanda o sin curva) va siempre al final, sea cual sea el sentido.
  const sinImi = (f: FilaDeLista) => orden.clave === "imi" && f.fila.resumen.imi_k === null;
  return [...filas].sort((a, b) => {
    if (sinImi(a) !== sinImi(b)) return sinImi(a) ? 1 : -1;
    const va = valor(a);
    const vb = valor(b);
    const c = typeof va === "string" && typeof vb === "string" ? va.localeCompare(vb, "es") : Number(va) - Number(vb);
    return c * signo || a.ruta.localeCompare(b.ruta, "es") || a.agrupacion.localeCompare(b.agrupacion, "es");
  });
}

export function filtrarPorTexto(filas: readonly FilaDeLista[], texto: string): FilaDeLista[] {
  const t = texto.trim().toLocaleLowerCase("es");
  if (t === "") return [...filas];
  return filas.filter((f) => `${f.ruta} ${f.agrupacion}`.toLocaleLowerCase("es").includes(t));
}

// ─── Conciliación ───

/** Los meses que se pueden conciliar: `k'−11 … k'` (de reciente a antiguo). */
export function mesesConciliables(kPrima: string, n = 12): string[] {
  return Array.from({ length: n }, (_, i) => sumarMes(kPrima, -i));
}

export const ETIQUETA_AVISO_MES: Record<string, string> = {
  sin_mes_anterior: "sin el stock del mes anterior (no se concilian)",
  salida_neta: "con salida neta (ajuste o devolución a proveedor)",
  ingreso_sin_registrar: "con ingreso sin registrar",
  recepcion_sin_respaldo: "con recepción sin respaldo",
  reclasificacion_probable: "con reclasificación probable",
};

// ─── Avisos de una fila (en castellano llano) ───

export const TEXTO_AVISO_FILA: Record<AvisoFila, string> = {
  intercompany_no_aplicable: "Hay una regla de intercompany que no aplica a esta fila.",
  sin_participaciones: "No hay participaciones de marca para separar el subflujo intercompany.",
  stock_negativo: "Hay tiendas con stock negativo: se suman y se truncan en cero por fila.",
  sin_curva: "Tiene venta anual proyectada pero sin curva de estacionalidad: no se calcula el IMI mes a mes y queda fuera del IMI total.",
  fila_sin_proyeccion: "Hay stock o compras en esta fila pero la proyección cerrada no tiene venta para ella (demanda 0).",
  entregas_vencidas: "Tiene entregas vencidas sin confirmar: el flujo las sigue esperando.",
  posible_doble_conteo: "El inventario publicado ya muestra un ingreso que puede ser de una entrega sin confirmar: posible doble conteo.",
  demanda_parcial_sin_curva: "Parte de su venta proyectada no tiene curva y no está mensualizada.",
  regla_cambia_en_horizonte: "Otra regla de intercompany entra antes del final del horizonte: el subflujo usa la vigente al empezar.",
  regla_futura: "La regla de intercompany empieza después del primer mes del horizonte: todavía no hay subflujo.",
};

/** Etiqueta corta para la lista. */
export const ETIQUETA_CORTA_AVISO_FILA: Record<AvisoFila, string> = {
  intercompany_no_aplicable: "Intercompany no aplica",
  sin_participaciones: "Sin participaciones",
  stock_negativo: "Stock negativo",
  sin_curva: "Sin curva",
  fila_sin_proyeccion: "Sin proyección",
  entregas_vencidas: "Entregas vencidas",
  posible_doble_conteo: "Posible doble conteo",
  demanda_parcial_sin_curva: "Venta sin curva (parcial)",
  regla_cambia_en_horizonte: "Regla cambia",
  regla_futura: "Regla futura",
};

/** La columna «Diferencia» de la conciliación: lo que llegó y no se registró, lo registrado que no llegó, o que cuadra. */
export function diferenciaConciliacion(f: Pick<ConciliacionFilaApi, "ingreso_inferido" | "salida_inferida" | "sin_registrar" | "sin_respaldo" | "avisos">): { texto: string; tono: "alerta" | "exito" | "suave" } {
  if (f.ingreso_inferido === null) return { texto: "—", tono: "suave" };
  if ((f.salida_inferida ?? 0) > 0) return { texto: `−${unidades(f.salida_inferida ?? 0)} salida neta`, tono: "alerta" };
  if (f.sin_registrar > 0) return { texto: `+${unidades(f.sin_registrar)} sin registrar`, tono: f.avisos.includes("ingreso_sin_registrar") ? "alerta" : "suave" };
  if (f.sin_respaldo > 0) return { texto: `−${unidades(f.sin_respaldo)} sin respaldo`, tono: f.avisos.includes("recepcion_sin_respaldo") ? "alerta" : "suave" };
  return { texto: "cuadra", tono: "exito" };
}

/** Qué tan lejos queda lo observado de lo que dice la regla de intercompany (en puntos): hasta 10 se considera cerca. */
export const TOLERANCIA_PCT_DIRECTO = 10;
