import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json, Tables, TablesInsert, TablesUpdate } from "@/lib/supabase/database.types";
import { conMensajeLecturaLenta, MENSAJES_LECTURA_LENTA, plazoLectura } from "@/lib/api/plazos";
import { leerLineas, leerNodos, leerTodo } from "@/lib/arbol/consultas";
import { nodoVigente } from "@/lib/arbol/armar-arbol";
import { temporadasDeLineasPorAgrupacion } from "@/lib/estacionalidad/reglas";
import { recortarPeriodo } from "@/lib/ventas/periodo";
import { leerVentaEstacionalidad, type VentaEstacionalidad } from "./agregado";
import { alcanceEspejo, temporadaSugerida, temporadasDePeriodo, temporadaSugeridaVisible } from "./atipicos";
import { leerComposicion, type LecturaComposicion, type MaestroComposicion } from "./composicion";
import { leerVentaTiendaConHuella } from "./cache-venta-tienda";
import { huellaCargas, huellaComposicion, huellaTemporada } from "./huellas";
import { parametrosDeJson } from "./reglas";
import { temporadaDeFila, type TiendaMaestro, type VentaTiendaMes } from "./tipos";
import {
  type EfectoAtipicoCorrida,
  type FotoResumenApi,
  type ParametrosCurvas,
  type PeriodoAtipicoApi,
  type RedAnio,
  type ResultadoCorrida,
  type ResumenFoto,
  type TemporadaAgrupacion,
} from "./tipos-api";
import type { AgrupacionLeida } from "./estado";

/**
 * Acceso a datos de M6 (solo servidor). ÚNICO archivo de `src/` que lee o
 * escribe `periodos_atipicos`, `corridas_estacionalidad` y `curvas_estacionalidad`
 * y que nombra `venta_estacionalidad_agrupacion`, `venta_composicion_agrupacion` y `venta_mensual_tienda`
 * (docs/modulos/06b-curvas-trabajo-por-agrupacion.md, "Contratos de API" y regla 46).
 * La venta se lee SOLO con la función `jsonb` (un solo estado de los datos); la
 * vista materializada y la función de refresco de la 0.9.6 ya no se usan.
 */

type Db = SupabaseClient<Database>;

export type PeriodoDb = Tables<"periodos_atipicos">;

/** La fila de la base (fechas `aaaa-mm-01`) como viaja por la API (`aaaa-mm`). */
export function aPeriodoApi(fila: PeriodoDb): PeriodoAtipicoApi {
  const temporadas = temporadasDePeriodo({
    alcance: fila.alcance === "todas" ? "todas" : "invierno",
    temporadas: (fila.temporadas ?? []).map(temporadaDeFila),
  });
  return {
    id: fila.id,
    desde: recortarPeriodo(fila.desde),
    hasta: recortarPeriodo(fila.hasta),
    motivo: fila.motivo,
    descripcion: fila.descripcion,
    temporadas,
    alcance: alcanceEspejo(temporadas),
    activo: fila.activo,
    created_at: fila.created_at,
    updated_at: fila.updated_at,
  };
}

// ─── Periodos atípicos ───

/** Por `desde` y, a igualdad, `hasta` e `id` (orden estable). Sin `soloActivos`, también los inactivos. */
export function leerPeriodos(db: Db, opciones: { soloActivos: boolean }) {
  return leerTodo<PeriodoDb>((d, h) => {
    let consulta = db.from("periodos_atipicos").select("*");
    if (opciones.soloActivos) consulta = consulta.eq("activo", true);
    return consulta.order("desde").order("hasta").order("id").range(d, h);
  });
}

export async function leerPeriodoPorId(db: Db, id: string) {
  const { data, error } = await db.from("periodos_atipicos").select("*").eq("id", id).maybeSingle();
  return { data, error };
}

/**
 * Fila de alta de un periodo ya validado (`crearPeriodoAtipicoSchema`): escribe
 * SIEMPRE `temporadas` y su espejo heredado `alcance`.
 */
export function filaDePeriodoNuevo(d: {
  desde: string;
  hasta: string;
  motivo: string;
  descripcion?: string | null;
  temporadas: TemporadaAgrupacion[];
  alcance: PeriodoAtipicoApi["alcance"];
}): TablesInsert<"periodos_atipicos"> {
  return {
    desde: `${d.desde}-01`,
    hasta: `${d.hasta}-01`,
    motivo: d.motivo,
    descripcion: d.descripcion ?? null,
    temporadas: d.temporadas,
    alcance: d.alcance,
  };
}

/** Cambio de un periodo ya validado (`editarPeriodoAtipicoSchema`); con `temporadas` o `alcance` el esquema trae los dos. */
export function cambioDePeriodo(d: {
  desde?: string;
  hasta?: string;
  motivo?: string;
  descripcion?: string | null;
  temporadas?: TemporadaAgrupacion[];
  alcance?: PeriodoAtipicoApi["alcance"];
  activo?: boolean;
}): TablesUpdate<"periodos_atipicos"> {
  const cambio: TablesUpdate<"periodos_atipicos"> = {};
  if (d.desde !== undefined) cambio.desde = `${d.desde}-01`;
  if (d.hasta !== undefined) cambio.hasta = `${d.hasta}-01`;
  if (d.motivo !== undefined) cambio.motivo = d.motivo;
  if (d.descripcion !== undefined) cambio.descripcion = d.descripcion;
  if (d.temporadas !== undefined) cambio.temporadas = d.temporadas;
  if (d.alcance !== undefined) cambio.alcance = d.alcance;
  if (d.activo !== undefined) cambio.activo = d.activo;
  return cambio;
}

export async function insertarPeriodo(db: Db, fila: TablesInsert<"periodos_atipicos">) {
  return db.from("periodos_atipicos").insert(fila).select("*").single();
}

export async function actualizarPeriodo(db: Db, id: string, cambio: TablesUpdate<"periodos_atipicos">) {
  return db.from("periodos_atipicos").update(cambio).eq("id", id).select("*").maybeSingle();
}

/** Borra el periodo; `data` es `null` si el id no existía. */
export async function borrarPeriodo(db: Db, id: string) {
  const { data, error } = await db.from("periodos_atipicos").delete().eq("id", id).select("id").maybeSingle();
  return { data, error };
}

// ─── Agrupaciones (solo temporada y estado) ───

export type TemporadasActivas = { total: number; invierno: number; verano: number; todo_el_ano: number };

/** Cuántas agrupaciones activas hay en total y por temporada (para `agrupaciones_afectadas`). */
export async function contarAgrupacionesActivas(
  db: Db
): Promise<{ data: TemporadasActivas; error: PostgrestError | null }> {
  const { data, error } = await leerTodo<{ id: string; temporada: string }>((d, h) =>
    db.from("agrupaciones_estacionalidad").select("id, temporada").eq("activo", true).order("id").range(d, h)
  );
  const conteo: TemporadasActivas = { total: 0, invierno: 0, verano: 0, todo_el_ano: 0 };
  for (const a of data) {
    conteo.total += 1;
    conteo[temporadaDeFila(a.temporada)] += 1;
  }
  return { data: conteo, error };
}

/** Temporada de una agrupación (activa o no); `data` es `null` si no existe. */
export async function leerTemporadaDeAgrupacion(
  db: Db,
  id: string
): Promise<{ data: { id: string; temporada: TemporadaAgrupacion } | null; error: PostgrestError | null }> {
  const { data, error } = await db.from("agrupaciones_estacionalidad").select("id, temporada").eq("id", id).maybeSingle();
  if (error || !data) return { data: null, error };
  return { data: { id: data.id, temporada: temporadaDeFila(data.temporada) }, error: null };
}

// ─── Meses publicados en M5 ───

/**
 * Meses (`aaaa-mm`) con carga `publicada` en M5, ascendente. Lee solo el
 * `periodo` de `cargas_venta_stock`: un índice único parcial garantiza a lo
 * sumo una publicada por mes, así que son del orden de 50 filas (muy por debajo
 * del corte de 1000 de PostgREST) y no hace falta leer las filas de venta.
 */
export async function leerMesesPublicados(db: Db): Promise<{ data: string[]; error: PostgrestError | null }> {
  const { data, error } = await db
    .from("cargas_venta_stock")
    .select("periodo")
    .eq("estado", "publicada")
    .order("periodo")
    .limit(1000);
  return { data: (data ?? []).map((c) => recortarPeriodo(c.periodo)), error };
}

// ═══════════════════════════════════════════════════════════════════════════
// Paso 2 / 06b
// ═══════════════════════════════════════════════════════════════════════════

// ─── Venta de una agrupación (la única lectura de venta de M6) ───

/**
 * UNA llamada a `venta_estacionalidad_agrupacion(id)`: la venta de la agrupación
 * (tienda × mes; con `id` nulo, `agrupacion: null`), la venta por temporada
 * (temporada × tienda × mes) y las cargas publicadas, todo del mismo estado. `data`
 * es `null` si la respuesta no tiene la forma esperada (el handler responde 500).
 */
export async function leerVentaDeEstacionalidad(
  db: Db,
  agrupacionId: string | null
): Promise<{ data: VentaEstacionalidad | null; error: PostgrestError | null }> {
  const { data, error } = await db.rpc("venta_estacionalidad_agrupacion", agrupacionId === null ? {} : { p_agrupacion_id: agrupacionId }).abortSignal(plazoLectura());
  if (error) return { data: null, error: conMensajeLecturaLenta(error, MENSAJES_LECTURA_LENTA.ventaAgrupacion) };
  return { data: leerVentaEstacionalidad(data), error: null };
}

/**
 * 06c. UNA llamada a `venta_composicion_agrupacion(id, p_red, p_hasta)`: la venta de la agrupación por GML ×
 * mes y por equivalencia × año sobre la red comparable de cada año (`p_red`, que arma SIEMPRE el servidor desde
 * el cálculo: `{ "2024": [tienda_id, …] }`), la venta de esos GML en otras agrupaciones y las cargas
 * publicadas, todo del mismo estado. `hasta` es el `hasta_periodo` (`aaaa-mm`). `data` es `null` si la
 * respuesta no tiene la forma esperada (el handler responde 500).
 */
export async function leerComposicionDeAgrupacion(
  db: Db,
  agrupacionId: string,
  pRed: Record<string, string[]>,
  hasta: string
): Promise<{ data: LecturaComposicion | null; error: PostgrestError | null }> {
  const { data, error } = await db.rpc("venta_composicion_agrupacion", { p_agrupacion_id: agrupacionId, p_red: pRed, p_hasta: `${recortarPeriodo(hasta)}-01` }).abortSignal(plazoLectura());
  if (error) return { data: null, error: conMensajeLecturaLenta(error, MENSAJES_LECTURA_LENTA.composicionAgrupacion) };
  return { data: leerComposicion(data), error: null };
}

/**
 * 06c. Nombres y vigencia de lo que muestra la composición: TODAS las equivalencias de la agrupación (activas
 * o no), los GML a los que pertenecen (género, mundo, línea, nivel de planificación y vigencia de M1) y el
 * nombre de las agrupaciones (para "también está en otras N agrupaciones"). Lecturas pequeñas y paginadas.
 */
export async function leerMaestroComposicion(db: Db, agrupacionId: string): Promise<{ data: MaestroComposicion; error: PostgrestError | null }> {
  const vacio: MaestroComposicion = { gml: [], equivalencias: [], agrupaciones: [] };
  const [equivalencias, nodos, generos, mundos, lineas, agrupaciones] = await Promise.all([
    leerTodo<Tables<"equivalencias">>((d, h) => db.from("equivalencias").select("*").eq("agrupacion_estacionalidad_id", agrupacionId).order("id").range(d, h)),
    leerNodos(db),
    leerTodo<Tables<"generos">>((d, h) => db.from("generos").select("*").order("id").range(d, h)),
    leerTodo<Tables<"mundos">>((d, h) => db.from("mundos").select("*").order("id").range(d, h)),
    leerLineas(db),
    leerTodo<{ id: string; nombre: string }>((d, h) => db.from("agrupaciones_estacionalidad").select("id, nombre").order("id").range(d, h)),
  ]);
  const fallo = equivalencias.error ?? nodos.error ?? generos.error ?? mundos.error ?? lineas.error ?? agrupaciones.error;
  if (fallo) return { data: vacio, error: fallo };

  const generoPorId = new Map(generos.data.map((g) => [g.id, g]));
  const mundoPorId = new Map(mundos.data.map((m) => [m.id, m]));
  const lineaPorId = new Map(lineas.data.map((l) => [l.id, l]));
  const idsGml = new Set(equivalencias.data.map((e) => e.genero_mundo_linea_id));
  return {
    data: {
      gml: nodos.data
        .filter((n) => idsGml.has(n.id))
        .map((n) => {
          const genero = generoPorId.get(n.genero_id);
          const mundo = mundoPorId.get(n.mundo_id);
          const linea = lineaPorId.get(n.linea_id);
          return {
            id: n.id,
            genero: genero?.nombre ?? "—",
            mundo: mundo?.nombre ?? "—",
            linea: linea?.nombre ?? "—",
            nivel: n.nivel_planificacion === "GMLE" ? ("GMLE" as const) : ("GML" as const),
            vigente: nodoVigente(n, genero ?? { activo: false }, mundo ?? { activo: false }, linea ?? { activo: false }),
          };
        }),
      equivalencias: equivalencias.data.map((e) => ({
        id: e.id,
        gml_id: e.genero_mundo_linea_id,
        nombre: e.nombre,
        codigo: e.codigo,
        es_generica: e.es_generica,
        activo: e.activo,
      })),
      agrupaciones: agrupaciones.data,
    },
    error: null,
  };
}

// ─── Tiendas, venta por tienda y cargas ───

export async function leerTiendas(db: Db): Promise<{ data: TiendaMaestro[]; error: PostgrestError | null }> {
  const { data, error } = await leerTodo<Tables<"tiendas">>((d, h) => db.from("tiendas").select("*").order("id").range(d, h));
  return {
    data: data.map((t) => ({
      id: t.id,
      codigo: t.codigo,
      nombre: t.nombre,
      tipo: t.tipo,
      activo: t.activo,
      fecha_apertura: t.fecha_apertura,
      fecha_cierre: t.fecha_cierre,
    })),
    error,
  };
}

/** La lectura directa (sin caché) de `venta_mensual_tienda()`, página a página (cada página con su propio plazo de lectura). */
async function leerVentaMensualTiendaDeLaBase(db: Db): Promise<{ data: VentaTiendaMes[]; error: PostgrestError | null }> {
  const { data, error } = await leerTodo<{ periodo: string; tienda_id: string; unidades: number }>((d, h) =>
    db.rpc("venta_mensual_tienda").order("periodo").order("tienda_id").range(d, h).abortSignal(plazoLectura())
  );
  return {
    data: data.map((v) => ({ tienda_id: v.tienda_id, periodo: recortarPeriodo(v.periodo), unidades: Number(v.unidades) })),
    error: conMensajeLecturaLenta(error, MENSAJES_LECTURA_LENTA.ventaMensualTienda),
  };
}

/**
 * Venta total por tienda y mes (`venta_mensual_tienda()`, del orden de 500 filas): la red comparable sin corrida y la obsolescencia por red.
 * Con caché en proceso por la huella de las cargas publicadas (`cache-venta-tienda.ts`): abrir Proyección la pedía 2 o 3 veces y cada
 * llamada escanea toda la venta. Cada llamada sigue leyendo la lista (pequeña) de cargas publicadas para saber la huella de HOY.
 */
export async function leerVentaMensualTienda(db: Db): Promise<{ data: VentaTiendaMes[]; error: PostgrestError | null }> {
  const r = await leerVentaTiendaConHuella(
    async () => {
      const cargas = await leerCargasPublicadas(db);
      return { data: cargas.error ? null : huellaCargas(cargas.data), error: cargas.error };
    },
    () => leerVentaMensualTiendaDeLaBase(db)
  );
  return { data: r.data, error: r.error };
}

/** `{ "aaaa-mm": carga_id }` de los meses con carga `publicada` (a lo sumo una por mes: unas 50 filas). */
export async function leerCargasPublicadas(db: Db): Promise<{ data: Record<string, string>; error: PostgrestError | null }> {
  const { data, error } = await db
    .from("cargas_venta_stock")
    .select("id, periodo")
    .eq("estado", "publicada")
    .order("periodo")
    .limit(1000);
  const cargas: Record<string, string> = {};
  for (const c of data ?? []) cargas[recortarPeriodo(c.periodo)] = c.id;
  return { data: cargas, error };
}

// ─── Agrupaciones con lo que necesita M6 ───

export type AgrupacionConDatos = AgrupacionLeida & {
  /** md5 de los ids de sus equivalencias activas. */
  huella: string;
  /** Sugerida cruda de M3 (`todo_el_ano` si las líneas no informan). */
  temporada_sugerida_cruda: TemporadaAgrupacion;
  /** Sus equivalencias activas son de líneas de más de una temporada. */
  temporadas_mezcladas: boolean;
};

/** Agrupaciones (activas o todas) con géneros, equivalencias activas, huella y temporada sugerida. */
export async function leerAgrupacionesConDatos(
  db: Db,
  opciones: { soloActivas: boolean; id?: string }
): Promise<{ data: AgrupacionConDatos[]; error: PostgrestError | null }> {
  const [filas, equivalencias, vinculos, generos, nodos, lineas] = await Promise.all([
    leerTodo<Tables<"agrupaciones_estacionalidad">>((d, h) => {
      let q = db.from("agrupaciones_estacionalidad").select("*");
      if (opciones.soloActivas) q = q.eq("activo", true);
      if (opciones.id) q = q.eq("id", opciones.id);
      return q.order("orden").order("nombre").order("id").range(d, h);
    }),
    leerTodo<{ id: string; agrupacion_estacionalidad_id: string | null; activo: boolean; genero_mundo_linea_id: string }>((d, h) => {
      let q = db
        .from("equivalencias")
        .select("id, agrupacion_estacionalidad_id, activo, genero_mundo_linea_id")
        .not("agrupacion_estacionalidad_id", "is", null)
        .eq("activo", true);
      if (opciones.id) q = q.eq("agrupacion_estacionalidad_id", opciones.id);
      return q.order("id").range(d, h);
    }),
    leerTodo<{ agrupacion_estacionalidad_id: string; genero_id: string }>((d, h) => {
      let q = db.from("agrupacion_estacionalidad_genero").select("id, agrupacion_estacionalidad_id, genero_id");
      if (opciones.id) q = q.eq("agrupacion_estacionalidad_id", opciones.id);
      return q.order("id").range(d, h);
    }),
    leerTodo<{ id: string; nombre: string; orden: number }>((d, h) => db.from("generos").select("id, nombre, orden").order("orden").order("id").range(d, h)),
    leerNodos(db),
    leerLineas(db),
  ]);
  const fallo = filas.error ?? equivalencias.error ?? vinculos.error ?? generos.error ?? nodos.error ?? lineas.error;
  if (fallo) return { data: [], error: fallo };

  const idsPorAgrupacion = new Map<string, string[]>();
  for (const e of equivalencias.data) {
    if (e.agrupacion_estacionalidad_id === null) continue;
    const lista = idsPorAgrupacion.get(e.agrupacion_estacionalidad_id) ?? [];
    lista.push(e.id);
    idsPorAgrupacion.set(e.agrupacion_estacionalidad_id, lista);
  }
  const nombreGenero = new Map(generos.data.map((g) => [g.id, g.nombre]));
  const generosPorAgrupacion = new Map<string, string[]>();
  for (const v of vinculos.data) {
    const nombre = nombreGenero.get(v.genero_id);
    if (!nombre) continue;
    const lista = generosPorAgrupacion.get(v.agrupacion_estacionalidad_id) ?? [];
    lista.push(nombre);
    generosPorAgrupacion.set(v.agrupacion_estacionalidad_id, lista);
  }
  const lineasPorAgrupacion = temporadasDeLineasPorAgrupacion(equivalencias.data, nodos.data, lineas.data);

  return {
    data: filas.data.map((a) => {
      const ids = idsPorAgrupacion.get(a.id) ?? [];
      const delasLineas = lineasPorAgrupacion.get(a.id) ?? [];
      const sugerida = temporadaSugerida(delasLineas);
      return {
        id: a.id,
        nombre: a.nombre,
        codigo: a.codigo,
        activo: a.activo,
        orden: a.orden,
        temporada: temporadaDeFila(a.temporada),
        temporada_sugerida: temporadaSugeridaVisible(sugerida),
        temporada_sugerida_cruda: sugerida,
        generos: [...(generosPorAgrupacion.get(a.id) ?? [])].sort((x, y) => x.localeCompare(y, "es")),
        equivalencias_activas: ids.length,
        huella: huellaComposicion(ids),
        temporadas_mezcladas: new Set(delasLineas).size > 1,
      };
    }),
    error: null,
  };
}

/** `data` es `null` si la agrupación no existe (activa o no). */
export async function leerAgrupacionPorId(db: Db, id: string) {
  const { data, error } = await db.from("agrupaciones_estacionalidad").select("id, nombre, codigo, activo, temporada").eq("id", id).maybeSingle();
  return { data, error };
}

/** Una agrupación (activa o no) con géneros, equivalencias activas, huella y temporada sugerida; `data` es `null` si no existe. */
export async function leerAgrupacionConDatos(
  db: Db,
  id: string
): Promise<{ data: AgrupacionConDatos | null; error: PostgrestError | null }> {
  const { data, error } = await leerAgrupacionesConDatos(db, { soloActivas: false, id });
  return { data: data[0] ?? null, error };
}

/** Lo que alimenta la huella de temporada: id, temporada y huella de composición. */
export type AgrupacionParaTemporada = { id: string; nombre: string; temporada: TemporadaAgrupacion; huella: string };

/**
 * Las agrupaciones ACTIVAS de una temporada y las de `todo_el_ano` (el control del
 * Niño) con la huella de su composición: lo que `T` y el control necesitan para la
 * `huella_temporada`. Dos lecturas pequeñas (agrupaciones y sus equivalencias activas).
 */
export async function leerAgrupacionesDeTemporada(
  db: Db,
  temporada: TemporadaAgrupacion
): Promise<{ data: AgrupacionParaTemporada[]; error: PostgrestError | null }> {
  const temporadas = temporada === "todo_el_ano" ? ["todo_el_ano"] : [temporada, "todo_el_ano"];
  const agrupaciones = await leerTodo<{ id: string; nombre: string; temporada: string }>((d, h) =>
    db.from("agrupaciones_estacionalidad").select("id, nombre, temporada").eq("activo", true).in("temporada", temporadas).order("id").range(d, h)
  );
  if (agrupaciones.error) return { data: [], error: agrupaciones.error };
  const ids = agrupaciones.data.map((a) => a.id);
  if (ids.length === 0) return { data: [], error: null };
  const equivalencias = await leerTodo<{ id: string; agrupacion_estacionalidad_id: string | null }>((d, h) =>
    db.from("equivalencias").select("id, agrupacion_estacionalidad_id").eq("activo", true).in("agrupacion_estacionalidad_id", ids).order("id").range(d, h)
  );
  if (equivalencias.error) return { data: [], error: equivalencias.error };
  const porAgrupacion = new Map<string, string[]>();
  for (const e of equivalencias.data) {
    if (e.agrupacion_estacionalidad_id === null) continue;
    porAgrupacion.set(e.agrupacion_estacionalidad_id, [...(porAgrupacion.get(e.agrupacion_estacionalidad_id) ?? []), e.id]);
  }
  return {
    data: agrupaciones.data.map((a) => ({
      id: a.id,
      nombre: a.nombre,
      temporada: temporadaDeFila(a.temporada),
      huella: huellaComposicion(porAgrupacion.get(a.id) ?? []),
    })),
    error: null,
  };
}

/**
 * LA huella de composición de una temporada con `φ` (06e B2), en memoria y pura (REND 1, §3.3): `huellaTemporada` de las agrupaciones ACTIVAS de la
 * temporada y de `todo_el_ano` (si la pedida es `todo_el_ano`, solo esa) con la huella de sus equivalencias ACTIVAS. Las filas llegan en cualquier
 * orden (`huellaComposicion` y `huellaTemporada` ordenan). Es la ÚNICA que la calcula: `leerHuellaComposicionTemporada` lee y la llama, y el contexto
 * de cálculo la llama con las filas del catálogo. Si dos sitios la calcularan por separado, un factor recién sincronizado saldría «desfasado».
 */
export function huellaComposicionDeFilas(
  agrupaciones: readonly { readonly id: string; readonly temporada: string; readonly activo: boolean }[],
  equivalencias: readonly { readonly id: string; readonly agrupacion_estacionalidad_id: string | null; readonly activo: boolean }[],
  temporada: TemporadaAgrupacion
): string {
  const temporadas: readonly string[] = temporada === "todo_el_ano" ? ["todo_el_ano"] : [temporada, "todo_el_ano"];
  const elegidas = agrupaciones.filter((a) => a.activo && temporadas.includes(a.temporada));
  const porAgrupacion = new Map<string, string[]>(elegidas.map((a) => [a.id, []]));
  for (const e of equivalencias) {
    if (!e.activo || e.agrupacion_estacionalidad_id === null) continue;
    porAgrupacion.get(e.agrupacion_estacionalidad_id)?.push(e.id);
  }
  return huellaTemporada(elegidas.map((a) => ({ id: a.id, temporada: temporadaDeFila(a.temporada), huella: huellaComposicion(porAgrupacion.get(a.id) ?? []) })));
}

/** La huella de composición de una temporada leída de la base: las mismas dos lecturas pequeñas de siempre y `huellaComposicionDeFilas`. */
export async function leerHuellaComposicionTemporada(db: Db, temporada: TemporadaAgrupacion): Promise<{ data: string; error: PostgrestError | null }> {
  const temporadas = temporada === "todo_el_ano" ? ["todo_el_ano"] : [temporada, "todo_el_ano"];
  const agrupaciones = await leerTodo<{ id: string; temporada: string }>((d, h) =>
    db.from("agrupaciones_estacionalidad").select("id, nombre, temporada").eq("activo", true).in("temporada", temporadas).order("id").range(d, h)
  );
  if (agrupaciones.error) return { data: "", error: agrupaciones.error };
  const ids = agrupaciones.data.map((a) => a.id);
  if (ids.length === 0) return { data: huellaComposicionDeFilas([], [], temporada), error: null };
  const equivalencias = await leerTodo<{ id: string; agrupacion_estacionalidad_id: string | null }>((d, h) =>
    db.from("equivalencias").select("id, agrupacion_estacionalidad_id").eq("activo", true).in("agrupacion_estacionalidad_id", ids).order("id").range(d, h)
  );
  if (equivalencias.error) return { data: "", error: equivalencias.error };
  return {
    data: huellaComposicionDeFilas(
      agrupaciones.data.map((a) => ({ ...a, activo: true })),
      equivalencias.data.map((e) => ({ ...e, activo: true })),
      temporada
    ),
    error: null,
  };
}

/** Id, nombre y temporada de las agrupaciones ACTIVAS (lectura mínima para Años Niño y `/anios`). */
export async function leerAgrupacionesActivasBasicas(
  db: Db
): Promise<{ data: { id: string; nombre: string; temporada: TemporadaAgrupacion }[]; error: PostgrestError | null }> {
  const { data, error } = await leerTodo<{ id: string; nombre: string; temporada: string }>((d, h) =>
    db.from("agrupaciones_estacionalidad").select("id, nombre, temporada").eq("activo", true).order("orden").order("nombre").order("id").range(d, h)
  );
  return { data: data.map((x) => ({ id: x.id, nombre: x.nombre, temporada: temporadaDeFila(x.temporada) })), error };
}

/** Equivalencias activas sin agrupación (faltantes de M3), sin traer las filas. */
export async function contarEquivalenciasSinAgrupacion(db: Db): Promise<{ data: number; error: PostgrestError | null }> {
  const { count, error } = await db
    .from("equivalencias")
    .select("id", { count: "exact", head: true })
    .is("agrupacion_estacionalidad_id", null)
    .eq("activo", true);
  return { data: count ?? 0, error };
}

// ─── Fotos de aprobación (corridas_estacionalidad con agrupación) ───

export type CorridaFila = Tables<"corridas_estacionalidad">;

/** La foto SIN `resultado`: lo único que leen la lista y la obsolescencia (regla 52). */
export type FotoLigera = Pick<
  CorridaFila,
  "id" | "created_at" | "updated_at" | "activo" | "hasta_periodo" | "parametros" | "red_comparable" | "resumen" | "usuario_nombre" | "perfil_id" | "agrupacion_estacionalidad_id"
> & { resultado?: Json };

const COLUMNAS_FOTO_LIGERA = "id, created_at, updated_at, activo, hasta_periodo, parametros, red_comparable, resumen, usuario_nombre, perfil_id, agrupacion_estacionalidad_id";

/** `parametros` guardados → `ParametrosCurvas` (lo que falte o no sea del tipo esperado toma el valor por defecto). */
export function leerParametros(json: Json): ParametrosCurvas {
  return parametrosDeJson(json);
}

/**
 * `jsonb` guardado por este mismo código → su tipo. Es el único lugar donde se
 * afirma la forma: lo escribe `PUT` con estos mismos tipos.
 */
export const comoResultado = (json: Json) => json as unknown as ResultadoCorrida;
export const comoEfecto = (json: Json) => json as unknown as EfectoAtipicoCorrida;
export const comoRed = (json: Json) => json as unknown as RedAnio[];
export const comoResumen = (json: Json) => json as unknown as ResumenFoto;

type FilaResumenFoto = Pick<CorridaFila, "id" | "created_at" | "hasta_periodo" | "parametros" | "resumen" | "usuario_nombre">;

export function aFotoResumen(fila: FilaResumenFoto): FotoResumenApi {
  return {
    id: fila.id,
    created_at: fila.created_at,
    hasta_periodo: recortarPeriodo(fila.hasta_periodo),
    parametros: leerParametros(fila.parametros),
    resumen: comoResumen(fila.resumen),
    usuario_nombre: fila.usuario_nombre,
  };
}

/** Todos los campos de una foto (con `resultado`: solo "Ver foto"); `data` es `null` si no existe. */
export async function leerCorridaPorId(db: Db, id: string) {
  const { data, error } = await db.from("corridas_estacionalidad").select("*").eq("id", id).maybeSingle();
  return { data, error };
}

/**
 * Las fotos dadas SIN `resultado` (ni `efecto_atipico`). Las de la 0.9.6 (corrida
 * global, sin `agrupacion_estacionalidad_id`) traen además `resultado`, porque su
 * `resumen` no guardaba `temporada` ni `atipicos`.
 */
export async function leerFotosPorIds(db: Db, ids: readonly string[]): Promise<{ data: FotoLigera[]; error: PostgrestError | null }> {
  if (ids.length === 0) return { data: [], error: null };
  const { data, error } = await db.from("corridas_estacionalidad").select(COLUMNAS_FOTO_LIGERA).in("id", [...ids]);
  if (error) return { data: [], error };
  const filas: FotoLigera[] = data ?? [];
  const heredadas = filas.filter((f) => f.agrupacion_estacionalidad_id === null).map((f) => f.id);
  if (heredadas.length === 0) return { data: filas, error: null };
  const completas = await db.from("corridas_estacionalidad").select("id, resultado").in("id", heredadas);
  if (completas.error) return { data: [], error: completas.error };
  const resultados = new Map((completas.data ?? []).map((c) => [c.id, c.resultado]));
  return { data: filas.map((f) => (resultados.has(f.id) ? { ...f, resultado: resultados.get(f.id) } : f)), error: null };
}

export async function insertarCorrida(db: Db, fila: TablesInsert<"corridas_estacionalidad">) {
  return db.from("corridas_estacionalidad").insert(fila).select("*").single();
}

// ─── Curvas ───

export type CurvaFila = Tables<"curvas_estacionalidad">;

/** Todas las curvas `vigente` (una por agrupación como mucho). */
export async function leerCurvasVigentes(db: Db) {
  const { data, error } = await leerTodo<CurvaFila>((d, h) =>
    db.from("curvas_estacionalidad").select("*").eq("estado", "vigente").order("agrupacion_estacionalidad_id").order("id").range(d, h)
  );
  return { data, error };
}

export async function leerCurvaVigente(db: Db, agrupacionId: string) {
  const { data, error } = await db
    .from("curvas_estacionalidad")
    .select("*")
    .eq("agrupacion_estacionalidad_id", agrupacionId)
    .eq("estado", "vigente")
    .maybeSingle();
  return { data, error };
}

/** Mayor `version` ya usada por la agrupación (0 si no tiene curvas). */
export async function leerUltimaVersion(db: Db, agrupacionId: string): Promise<{ data: number; error: PostgrestError | null }> {
  const { data, error } = await db
    .from("curvas_estacionalidad")
    .select("version")
    .eq("agrupacion_estacionalidad_id", agrupacionId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  return { data: data?.version ?? 0, error };
}

/**
 * Cambio de estado CONDICIONAL: solo si la curva sigue en el estado `desde` (reemplazar o
 * retirar desde `vigente`; volver atrás desde `reemplazada`). Si otro usuario ya la movió,
 * no se toca nada y `data` es `null` (el handler responde 409).
 */
export async function cambiarEstadoCurva(
  db: Db,
  id: string,
  desde: "vigente" | "reemplazada" | "retirada",
  hasta: "vigente" | "reemplazada" | "retirada"
) {
  return db.from("curvas_estacionalidad").update({ estado: hasta }).eq("id", id).eq("estado", desde).select("*").maybeSingle();
}

export async function insertarCurva(db: Db, fila: TablesInsert<"curvas_estacionalidad">) {
  return db.from("curvas_estacionalidad").insert(fila).select("*").single();
}

/** Todas las versiones de la agrupación (vigente, reemplazadas y retiradas). */
export async function leerVersiones(db: Db, agrupacionId: string) {
  const { data, error } = await leerTodo<CurvaFila>((d, h) =>
    db.from("curvas_estacionalidad").select("*").eq("agrupacion_estacionalidad_id", agrupacionId).order("version", { ascending: false }).order("id").range(d, h)
  );
  return { data, error };
}

/** Versiones guardadas por agrupación (para la lista). */
export async function contarVersiones(db: Db): Promise<{ data: Map<string, number>; error: PostgrestError | null }> {
  const { data, error } = await leerTodo<{ id: string; agrupacion_estacionalidad_id: string }>((d, h) =>
    db.from("curvas_estacionalidad").select("id, agrupacion_estacionalidad_id").order("id").range(d, h)
  );
  const conteo = new Map<string, number>();
  for (const c of data) conteo.set(c.agrupacion_estacionalidad_id, (conteo.get(c.agrupacion_estacionalidad_id) ?? 0) + 1);
  return { data: conteo, error };
}

/** La versión de curva aprobada con una foto (`corrida_id`) de la agrupación; `data` es `null` si la foto quedó sin curva. */
export async function leerCurvaDeFoto(db: Db, fotoId: string, agrupacionId: string) {
  const { data, error } = await db
    .from("curvas_estacionalidad")
    .select("*")
    .eq("corrida_id", fotoId)
    .eq("agrupacion_estacionalidad_id", agrupacionId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  return { data, error };
}
