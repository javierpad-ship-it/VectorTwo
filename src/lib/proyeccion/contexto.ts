import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextResponse } from "next/server";
import type { Database, Tables } from "@/lib/supabase/database.types";
import { cargarEstadoNivel } from "@/lib/arbol/nivel/consultas";
import { leerEquivalenciasCatalogo, type EquivalenciaCatalogo } from "@/lib/arbol/consultas";
import { traducirErrorDb } from "@/lib/api/errores-db";
import { hastaPorDefecto } from "@/lib/curvas/anios";
import { huellaCargas } from "@/lib/curvas/huellas";
import { aniosAtipicidad, type PeriodoParaClase } from "@/lib/curvas/atipicos";
import {
  aPeriodoApi,
  leerAgrupacionesActivasBasicas,
  leerAgrupacionesConDatos,
  leerCargasPublicadas,
  leerCorridaPorId,
  huellaComposicionDeFilas,
  leerCurvasVigentes,
  leerHuellaComposicionTemporada,
  leerPeriodos,
  leerTiendas as leerTiendasMaestro,
  leerVentaMensualTienda,
  type CurvaFila,
} from "@/lib/curvas/consultas";
import { leerObsolescencia } from "@/lib/curvas/lectura";
import { curvaDeFila } from "@/lib/curvas/reglas";
import { estadoGlobalActual } from "@/lib/curvas/trabajo";
import type { PeriodoAtipicoApi } from "@/lib/curvas/tipos-api";
import { cargarEstadoGml, type EstadoGmlCargado, type ResultadoEstadoGml } from "@/lib/marcas/gml/estado";
import type { Congelado } from "@/lib/direccion/cache";
import { construirConfigFlujo, type ConfigFlujo } from "@/lib/marcas/gml/flujo";
import { leerTiendas } from "@/lib/tiendas/consultas";
import { hoyLima } from "@/lib/tiendas/estado";
import { huellaFlujo } from "@/lib/marcas-barrer/huellas";
import { ultimoMesCerrado } from "@/lib/ventas/periodo";
import type { TiendaProy } from "./bloques";
import { generosDeMatriz } from "./crecimientos";
import type { Catalogo, NombresNodo } from "./persistencia";
import type { AgrupacionProy, CurvaVigenteProy } from "./curva-fila";
import {
  leerAgrupacionesEstacionalidadTodas,
  leerCargasConFecha,
  leerFactoresDb,
  leerNombresAgrupacionesMarca,
  type FactorDb,
} from "./consultas";
import { estadosFactoresDeY, temporadasConNinoEnAnio, temporadasDeEquivalencias, type EstadoActual, type EstadoFactorDeY, type HoyFactores } from "./desactualizado";
import { factorDe, type FactorProy } from "./nino";
import type { NodoProy } from "./tipos";
import { TEMPORADAS_FACTOR, type TemporadaFactor } from "./tipos-api";

/**
 * Lo que el servicio de M7 lee de los demás módulos (M1 a M6) y arma en la forma que el método necesita. Solo servidor.
 * Cada lector devuelve `{ data, respuesta }`: o los datos, o la respuesta HTTP con la que cortar (errores de la base ya
 * traducidos).
 */

type Db = SupabaseClient<Database>;
export type Leido<T> = { data: T; respuesta: null } | { data: null; respuesta: NextResponse };
const listo = <T>(data: T): Leido<T> => ({ data, respuesta: null });
const falla = (respuesta: NextResponse): Leido<never> => ({ data: null, respuesta });

// ─── Catálogo de nombres ───

/** Lo que devuelve `cargarEstadoNivel` (géneros, mundos, líneas y nodos). */
export type ResultadoNivel = Awaited<ReturnType<typeof cargarEstadoNivel>>;

/** Una agrupación de estacionalidad tal como la lee el catálogo (todas, activas o no). */
export type AgrupacionEstacionalidadCatalogo = { id: string; nombre: string; temporada: string; activo: boolean };

export type CatalogoCargado = {
  catalogo: Catalogo;
  equivalencias: EquivalenciaCatalogo[];
  nodosDb: Tables<"genero_mundo_linea">[];
  generos: { id: string; nombre: string; activo: boolean }[];
  /** REND 1: las filas crudas de `agrupaciones_estacionalidad` (todas): con ellas y las equivalencias se calcula la composición en memoria (§3.3). */
  agrupacionesEstacionalidad: AgrupacionEstacionalidadCatalogo[];
};

/**
 * Géneros, mundos, líneas, equivalencias y agrupaciones con sus nombres (todo, activo o no: son para mostrar). REND 1: `opciones.nivel` es el nivel
 * ya leído (o en vuelo): quien arma el contexto lo lee UNA vez y se lo pasa al catálogo y al estado GML.
 */
export async function cargarCatalogo(db: Db, opciones: { nivel?: ResultadoNivel | PromiseLike<ResultadoNivel> } = {}): Promise<Leido<CatalogoCargado>> {
  const [nivel, equivalencias, marcas, estacionalidad] = await Promise.all([
    opciones.nivel ?? cargarEstadoNivel(db),
    leerEquivalenciasCatalogo(db),
    leerNombresAgrupacionesMarca(db),
    leerAgrupacionesEstacionalidadTodas(db),
  ]);
  const fallo = nivel.error ?? equivalencias.error ?? marcas.error ?? estacionalidad.error;
  if (fallo || !nivel.estado) return falla(traducirErrorDb(fallo as NonNullable<typeof fallo>, "proyección: leer catálogos"));
  const e = nivel.estado;
  const generos = new Map(e.generos.map((g) => [g.id, g.nombre]));
  const mundos = new Map(e.mundos.map((m) => [m.id, m.nombre]));
  const lineas = new Map(e.lineas.map((l) => [l.id, l.nombre]));
  const eqPorNodo = new Map<string, Map<string, string>>();
  for (const q of equivalencias.data) {
    const m = eqPorNodo.get(q.genero_mundo_linea_id) ?? new Map<string, string>();
    m.set(q.id, q.nombre);
    eqPorNodo.set(q.genero_mundo_linea_id, m);
  }
  const nodos = new Map<string, NombresNodo>();
  for (const n of e.nodos) {
    nodos.set(n.id, {
      genero_id: n.genero_id,
      mundo_id: n.mundo_id,
      linea_id: n.linea_id,
      genero: generos.get(n.genero_id) ?? "—",
      mundo: mundos.get(n.mundo_id) ?? "—",
      linea: lineas.get(n.linea_id) ?? "—",
      equivalencias: eqPorNodo.get(n.id) ?? new Map(),
    });
  }
  return listo({
    catalogo: {
      nodos,
      agrupacionesMarca: new Map(marcas.data.map((a) => [a.id, a.nombre])),
      ordenAgrupacionesMarca: new Map(marcas.data.map((a) => [a.id, a.orden])),
      agrupacionesEstacionalidad: new Map(estacionalidad.data.map((a) => [a.id, { nombre: a.nombre, temporada: a.temporada }])),
    },
    equivalencias: equivalencias.data,
    nodosDb: e.nodos as unknown as Tables<"genero_mundo_linea">[],
    generos: e.generos.map((g) => ({ id: g.id, nombre: g.nombre, activo: g.activo })),
    agrupacionesEstacionalidad: estacionalidad.data,
  });
}

// ─── Tiendas ───

export function aTiendaProy(t: Tables<"tiendas">): TiendaProy {
  return {
    id: t.id,
    codigo: t.codigo,
    nombre: t.nombre,
    tipo: t.tipo,
    activo: t.activo,
    fecha_apertura: t.fecha_apertura,
    fecha_cierre: t.fecha_cierre,
    zona: t.zona,
    venta_esperada: t.venta_esperada_promedio === null ? null : Number(t.venta_esperada_promedio),
    referente_id: t.tienda_referencia_id,
  };
}

// ─── Curvas vigentes (con el EAT del backtesting de M6 dejando un año fuera) ───

type CandidataConPliegues = { modelo?: string; eat_por_pliegue?: { anio: number; eat: number; error_max?: number }[] };

/**
 * `curvas_estacionalidad` vigentes → lo que el método necesita. El `eat_por_pliegue` del año `Y−1` sale de la foto con la que se
 * aprobó cada curva (la candidata del modelo elegido); si la foto no lo trae, queda sin backtesting.
 */
export async function leerVigentesProy(db: Db, conEat = true): Promise<Leido<{ filas: CurvaFila[]; vigentes: CurvaVigenteProy[] }>> {
  const r = await leerCurvasVigentes(db);
  if (r.error) return falla(traducirErrorDb(r.error, "proyección: leer curvas vigentes"));
  const eat = new Map<string, CandidataConPliegues["eat_por_pliegue"]>();
  if (conEat && r.data.length > 0) {
    // Una lectura por foto (≈ una por agrupación; M6 es el único lector de `corridas_estacionalidad`). Si una falla, esa curva queda sin backtesting.
    const fotos = await Promise.all([...new Set(r.data.map((v) => v.corrida_id))].map((id) => leerCorridaPorId(db, id)));
    {
      const porFoto = new Map(fotos.filter((f) => !f.error && f.data).map((f) => [f.data!.id, f.data!.resultado]));
      for (const v of r.data) {
        const res = porFoto.get(v.corrida_id) as { agrupaciones?: { agrupacion_id: string; candidatas?: CandidataConPliegues[] }[] } | null | undefined;
        const a = res?.agrupaciones?.find((x) => x.agrupacion_id === v.agrupacion_estacionalidad_id);
        const c = a?.candidatas?.find((x) => x.modelo === v.modelo);
        if (c?.eat_por_pliegue && c.eat_por_pliegue.length > 0) eat.set(v.agrupacion_estacionalidad_id, c.eat_por_pliegue);
      }
    }
  }
  return listo({
    filas: r.data,
    vigentes: r.data.map((v) => ({
      agrupacion_id: v.agrupacion_estacionalidad_id,
      curva_id: v.id,
      version: v.version,
      curva: curvaDeFila(v),
      ...(eat.get(v.agrupacion_estacionalidad_id) ? { eat_por_pliegue: eat.get(v.agrupacion_estacionalidad_id) } : {}),
    })),
  });
}

// ─── Factores del Niño ───

export const aFactorProy = (f: FactorDb): FactorProy => ({
  anio: f.anio,
  temporada: f.temporada === "verano" ? "verano" : "invierno",
  ratio_calculado: f.ratio_calculado === null ? null : Number(f.ratio_calculado),
  ratio_aplicado: f.ratio_aplicado === null ? null : Number(f.ratio_aplicado),
});

/**
 * Huella de composición de hoy de cada temporada con `φ` (`invierno`, `verano`): md5 de las agrupaciones activas de la temporada y de `todo_el_ano` (el control del
 * Niño) con la huella de sus equivalencias activas (`leerHuellaComposicionTemporada`, la ÚNICA función que la calcula). La misma que `sincronizarFactores` escribe en `huella_composicion`: remapear una
 * equivalencia mueve el factor y deja la fila `desfasada`.
 */
export async function leerHuellasComposicion(db: Db): Promise<Leido<Record<TemporadaFactor, string>>> {
  const composiciones = await Promise.all(TEMPORADAS_FACTOR.map((t) => leerHuellaComposicionTemporada(db, t)));
  const fallo = composiciones.find((c) => c.error)?.error;
  if (fallo) return falla(traducirErrorDb(fallo, "proyección: leer la composición de las agrupaciones"));
  return listo(Object.fromEntries(TEMPORADAS_FACTOR.map((t, i) => [t, composiciones[i].data])) as Record<TemporadaFactor, string>);
}

/**
 * REND 1 (§3.3): la misma huella de composición de cada temporada con `φ`, calculada en memoria con las filas crudas del catálogo
 * (`huellaComposicionDeFilas`, que es también la que usa `leerHuellaComposicionTemporada`): sin lecturas.
 */
export function huellasComposicionDeCatalogo(cat: Pick<Congelado<CatalogoCargado>, "agrupacionesEstacionalidad" | "equivalencias">): Record<TemporadaFactor, string> {
  return Object.fromEntries(TEMPORADAS_FACTOR.map((t) => [t, huellaComposicionDeFilas(cat.agrupacionesEstacionalidad, cat.equivalencias, t)])) as Record<TemporadaFactor, string>;
}

// ─── Contexto completo del cálculo ───

export type ContextoCalculo = {
  tiendasDb: Tables<"tiendas">[];
  tiendas: TiendaProy[];
  cargas: Record<string, string>;
  cargasLista: { id: string; periodo: string; publicada_at: string | null }[];
  publicados: string[];
  catalogo: Catalogo;
  nodos: NodoProy[];
  agrupaciones: AgrupacionProy[];
  vigentesFilas: CurvaFila[];
  vigentes: CurvaVigenteProy[];
  periodos: PeriodoAtipicoApi[];
  periodosClase: PeriodoParaClase[];
  factoresDb: FactorDb[];
  factores: FactorProy[];
  configFlujo: ConfigFlujo;
  /**
   * M12 (`0.11.0`): `huella_flujo` de hoy (hash de la configuración de 02b y `VERSION_METODO_BARRER`). `null` si el contexto se leyó
   * sin la configuración de marcas (`conFlujo: false`): no se puede comparar, así que no se marca nada.
   */
  huellaFlujo: string | null;
  /** `0.10.8` (07c): ids de los géneros que son columna de la matriz de crecimientos (HOMBRE, MUJER), según el catálogo. */
  generosMatriz: string[];
  /**
   * `0.14.0` (06e B2): `huellaCargas` de hoy (de las cargas publicadas, las mismas con que `sincronizarFactores` escribe `huella_cargas`) y la huella de
   * composición de hoy de las agrupaciones de cada temporada y de `todo_el_ano` (`huella_composicion` de los factores). Con ellas se evalúa `estadoFactorY`.
   */
  huellaCargas: string;
  huellasComposicion: Record<TemporadaFactor, string>;
  hoy: string;
  ultimoCerrado: string | null;
  hastaDefecto: string | null;
};

/** El contexto que sirve la caché de las lecturas (`contextoLectura`): el mismo, congelado y `readonly` en profundidad. */
export type ContextoLectura = Congelado<ContextoCalculo>;

/**
 * El contexto cacheado, para pasarlo a las funciones puras de siempre (que reciben `ContextoCalculo`). En ejecución sigue congelado en
 * profundidad: si alguna lo mutara lanzaría `TypeError` (los módulos son estrictos) y P5 compara su huella antes y después de cada lectura. El
 * tipo no se propaga `readonly` por toda la cadena (prerrequisitos, bloques, tendencia, obsolescencia, desactualización…) porque un `Json`
 * readonly en profundidad no es asignable a `Json` y obligaría a reescribir decenas de firmas que no cambian de comportamiento.
 */
export const comoContexto = (ctx: ContextoLectura): ContextoCalculo => ctx as ContextoCalculo;

/**
 * REND 1 (§2.3): cómo conseguir el catálogo y el estado GML. Sin `fuentes`, `cargarContextoCalculo` lee todo fresco (el camino de todo lo que calcula
 * y guarda cifras, R4); con ellas, de las cachés de las lecturas (`cache-contexto.ts`).
 */
export type FuentesContexto = {
  catalogo: () => PromiseLike<Leido<Congelado<CatalogoCargado>>>;
  estadoGml: () => PromiseLike<ResultadoEstadoGml | Congelado<ResultadoEstadoGml>>;
};

/**
 * Las fuentes frescas: el nivel se lee UNA vez y se le pasa al catálogo y al estado GML. Las tres lecturas propias del estado GML (marcas,
 * agrupaciones y asignaciones) salen cuando llega el nivel, no con la primera tanda: así la tanda del contexto no tiene más consultas en vuelo que
 * la fase 1 de la 0.35.2 más 3 (R11).
 */
function fuentesFrescas(db: Db): FuentesContexto {
  let nivel: Promise<ResultadoNivel> | null = null;
  const leerNivel = () => (nivel ??= cargarEstadoNivel(db));
  return {
    catalogo: () => cargarCatalogo(db, { nivel: leerNivel() }),
    estadoGml: () => leerNivel().then((n) => cargarEstadoGml(db, { nivel: n })),
  };
}

/**
 * El contexto del cálculo. REND 1: una sola tanda (catálogo, estado GML, tiendas, cargas, agrupaciones activas, curvas vigentes, periodos y
 * factores) y la composición de cada temporada en memoria, con las filas del catálogo. `opciones.hoy` es el día en Lima de la petición (`hoyLima()`
 * una sola vez por petición); `opciones.fuentes`, de dónde salen el catálogo y el estado GML (sin ellas, frescos). El resultado es el mismo que en
 * la 0.35.2.
 */
export async function cargarContextoCalculo(
  db: Db,
  opciones: { conEat?: boolean; conFlujo?: boolean; fuentes?: FuentesContexto; hoy?: string } = {}
): Promise<Leido<ContextoCalculo>> {
  const fuentes = opciones.fuentes ?? fuentesFrescas(db);
  const conFlujo = opciones.conFlujo ?? true;
  // Los factores salen cuando llegan los periodos (dos lecturas pequeñas): el catálogo tarda dos rondas de todos modos (la primera página de las
  // equivalencias y después el resto) y así la tanda no sube su pico de consultas en vuelo (R11).
  const periodosP = Promise.resolve(leerPeriodos(db, { soloActivos: true }));
  const [tiendas, cargas, cat, agrupaciones, vigentes, periodos, factores, gml] = await Promise.all([
    leerTiendas(db, { soloActivas: false }),
    leerCargasConFecha(db),
    fuentes.catalogo(),
    leerAgrupacionesActivasBasicas(db),
    leerVigentesProy(db, opciones.conEat ?? true),
    periodosP,
    periodosP.then(() => leerFactoresDb(db)),
    conFlujo ? fuentes.estadoGml() : null,
  ]);
  // Los errores, en el orden de la 0.35.2: primero las lecturas directas, después el catálogo, las curvas y las marcas.
  const fallo = tiendas.error ?? cargas.error ?? agrupaciones.error ?? periodos.error ?? factores.error;
  if (fallo) return falla(traducirErrorDb(fallo, "proyección: leer datos"));
  if (cat.respuesta) return falla(cat.respuesta);
  if (vigentes.respuesta) return falla(vigentes.respuesta);

  // Marcas, conjuntos y marcas relevantes por GML (claveFlujo para las participaciones).
  let configFlujo: ConfigFlujo = { unidadDe: new Map(), marcas: new Map(), nodoDeEquivalencia: new Map(), nivelDeNodo: new Map(), relevantes: new Set() };
  let huella: string | null = null;
  if (gml !== null) {
    if (gml.error || !gml.estado) return falla(traducirErrorDb(gml.error as NonNullable<typeof gml.error>, "proyección: leer marcas"));
    configFlujo = construirConfigFlujo((gml as EstadoGmlCargado).estado, cat.data.equivalencias);
    huella = huellaFlujo(configFlujo);
  }

  // Huellas de composición de hoy (lo que compara `estadoFactorY` con `huella_composicion` de cada factor), con las filas del catálogo.
  const huellasComposicion = huellasComposicionDeCatalogo(cat.data);

  const nodos: NodoProy[] = [];
  for (const n of cat.data.nodosDb) {
    if (!n.activo) continue;
    const nombres = cat.data.catalogo.nodos.get(n.id);
    if (!nombres) continue;
    nodos.push({
      gml_id: n.id,
      nivel: n.nivel_planificacion === "GMLE" ? "GMLE" : "GML",
      genero_id: n.genero_id,
      mundo_id: n.mundo_id,
      linea_id: n.linea_id,
      genero: nombres.genero,
      mundo: nombres.mundo,
      linea: nombres.linea,
      equivalencias: cat.data.equivalencias
        .filter((q) => q.genero_mundo_linea_id === n.id && q.activo)
        .map((q) => ({ id: q.id, nombre: q.nombre, agrupacion_estacionalidad_id: q.agrupacion_estacionalidad_id })),
    });
  }

  const cargasMapa: Record<string, string> = {};
  for (const c of cargas.data) cargasMapa[c.periodo.slice(0, 7)] = c.id;
  const publicados = Object.keys(cargasMapa).sort();
  const hoy = opciones.hoy ?? hoyLima();
  const periodosApi = periodos.data.map(aPeriodoApi);
  return listo({
    tiendasDb: tiendas.data,
    tiendas: tiendas.data.map(aTiendaProy),
    cargas: cargasMapa,
    cargasLista: cargas.data.map((c) => ({ id: c.id, periodo: c.periodo.slice(0, 7), publicada_at: c.publicada_at })),
    publicados,
    catalogo: cat.data.catalogo as Catalogo,
    nodos,
    agrupaciones: agrupaciones.data.map((a) => ({ id: a.id, nombre: a.nombre, temporada: a.temporada })),
    vigentesFilas: vigentes.data.filas,
    vigentes: vigentes.data.vigentes,
    periodos: periodosApi,
    periodosClase: periodosApi,
    factoresDb: factores.data,
    factores: factores.data.map(aFactorProy),
    configFlujo,
    huellaFlujo: huella,
    generosMatriz: generosDeMatriz(cat.data.generos).map((g) => g.id),
    huellaCargas: huellaCargas(cargasMapa),
    huellasComposicion,
    hoy,
    ultimoCerrado: publicados.length > 0 ? ultimoMesCerrado(hoy) : null,
    hastaDefecto: hastaPorDefecto(publicados, hoy),
  });
}

/**
 * `EstadoActual` para `motivosDesactualizada`, con lo ya leído. Con `anioEnCurso` (el `Y` de la proyección) añade lo que hace falta para detectar
 * `temporada_cambiada` (06e M6): `equivalencia → temporada` de hoy y las temporadas con meses atípicos en `Y`.
 */
export function estadoActualDe(ctx: ContextoCalculo, nivelesCambiados: number, crecimientos?: EstadoActual["crecimientos"], anioEnCurso?: number): EstadoActual {
  const periodosUpdated = ctx.periodos.map((p) => p.updated_at).sort();
  return {
    ...(crecimientos ? { crecimientos } : {}),
    ...(anioEnCurso !== undefined
      ? { temporada_equivalencias: temporadasDeEquivalencias(ctx.nodos, ctx.agrupaciones), temporadas_con_nino: temporadasConNinoEnAnio(anioEnCurso, ctx.periodosClase, ctx.publicados) }
      : {}),
    cargas_publicadas: ctx.cargasLista.map((c) => ({ periodo: c.periodo, publicada_at: c.publicada_at })),
    ultimo_mes_cerrado: ctx.ultimoCerrado,
    curvas_vigentes: ctx.vigentes.map((v) => ({ agrupacion_id: v.agrupacion_id, curva_id: v.curva_id })),
    niveles_cambiados: nivelesCambiados,
    ...(ctx.huellaFlujo !== null ? { huella_flujo: ctx.huellaFlujo } : {}),
    tiendas: ctx.tiendas,
    factores: ctx.factores,
    periodos_updated_at: periodosUpdated.length > 0 ? periodosUpdated[periodosUpdated.length - 1] : null,
  };
}

/** Factores del Niño que faltan (año atípico sin factor) y si el año siguiente es atípico. */
export function factoresPendientes(ctx: ContextoCalculo, anioEnCurso: number): { faltantes: { anio: number; temporada: string }[]; siguienteAtipico: boolean } {
  const faltantes: { anio: number; temporada: string }[] = [];
  let siguienteAtipico = false;
  for (const temporada of ["invierno", "verano"] as const) {
    if (!ctx.agrupaciones.some((a) => a.temporada === temporada)) continue;
    const { anios } = aniosAtipicidad({ agrupacion: { temporada }, periodos: ctx.periodosClase, mesesPublicados: ctx.publicados });
    for (const a of anios) {
      if (a.clase !== "atipico") continue;
      if (a.anio === anioEnCurso + 1) siguienteAtipico = true;
      if (a.anio <= anioEnCurso && factorDe(ctx.factores, a.anio, temporada) === null) faltantes.push({ anio: a.anio, temporada });
    }
  }
  return { faltantes, siguienteAtipico };
}

/** Lo que se sabe hoy para evaluar los factores de `Y` (`estadoFactorY`): cargas, composición, periodos y meses publicados. */
export function hoyFactores(ctx: ContextoCalculo): HoyFactores {
  return { huella_cargas: ctx.huellaCargas, huella_composicion: ctx.huellasComposicion, periodos: ctx.periodosClase, publicados: ctx.publicados, hoy_lima: ctx.hoy };
}

/** El estado de cada factor de `Y` (uno por temporada con meses atípicos en `Y` y alguna agrupación activa): `ok`, `faltante`, `desfasado` o `sin_confirmar`. */
export function estadosFactoresY(ctx: ContextoCalculo, anioEnCurso: number): EstadoFactorDeY[] {
  return estadosFactoresDeY({
    anioEnCurso,
    factores: ctx.factoresDb,
    hoy: hoyFactores(ctx),
    temporadasActivas: new Set(ctx.agrupaciones.map((a) => a.temporada)),
  });
}

/** Cuántas curvas vigentes están obsoletas hoy (lectura de fotos sin `resultado`; la misma regla que `GET /api/curvas`). */
export async function contarCurvasObsoletas(db: Db, ctx: ContextoCalculo): Promise<Leido<number>> {
  if (ctx.vigentesFilas.length === 0) return listo(0);
  const [agrupaciones, tiendas, venta] = await Promise.all([leerAgrupacionesConDatos(db, { soloActivas: false }), leerTiendasMaestro(db), leerVentaMensualTienda(db)]);
  const fallo = agrupaciones.error ?? tiendas.error ?? venta.error;
  if (fallo) return falla(traducirErrorDb(fallo, "proyección: curvas obsoletas"));
  const cargasPublicadas = await leerCargasPublicadas(db);
  if (cargasPublicadas.error) return falla(traducirErrorDb(cargasPublicadas.error, "proyección: curvas obsoletas"));
  const evaluadas = await leerObsolescencia(
    db,
    ctx.vigentesFilas,
    estadoGlobalActual({
      tiendas: tiendas.data,
      venta: venta.data,
      cargas: cargasPublicadas.data,
      periodos: ctx.periodosClase,
      agrupaciones: agrupaciones.data,
      activas: agrupaciones.data.filter((a) => a.activo),
      hoy: ctx.hoy,
    })
  );
  if (evaluadas.respuesta) return falla(evaluadas.respuesta);
  return listo([...evaluadas.data.values()].filter((e) => e.motivos.length > 0).length);
}

/** Venta mensual por tienda (M6) para las dudas de la red por datos. */
export async function leerVentaTiendaMeses(db: Db) {
  const r = await leerVentaMensualTienda(db);
  if (r.error) return falla(traducirErrorDb(r.error, "proyección: venta por tienda"));
  return listo(r.data);
}

