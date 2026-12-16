import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json, Tables, TablesInsert, TablesUpdate } from "@/lib/supabase/database.types";
import { conMensajeLecturaLenta, MENSAJES_LECTURA_LENTA, plazoAvanceCalculo, plazoLectura } from "@/lib/api/plazos";
import { leerTodo, leerTodoEnParalelo } from "@/lib/arbol/consultas";
import { enTandas, TANDA_IN } from "@/lib/arbol/importar";
import { periodoADb } from "@/lib/ventas/periodo";
import type { FilaConAnios, TiendaPyDb } from "./persistencia";
import type { AvanceCalculo } from "./tipos-api";
import { TANDA_UPSERT, type ColaLargaApi, type VentaProyeccion } from "./tipos";
import type { VentaTiendaNodos } from "./venta-por-tienda";

/**
 * Acceso a datos de M7 (solo servidor). ÚNICO archivo de `src/` que nombra la función `venta_proyeccion` y que lee o
 * escribe `proyecciones`, `proyeccion_filas`, `proyeccion_fila_anios`, `proyeccion_tiendas` y `factores_volumen_atipico`
 * (ficha 07, sección 7 y regla 44). La venta se lee SOLO con la función `jsonb`, por tandas de nodos (un solo estado de
 * los datos por tanda); nada pagina una vista. Todo lo que puede crecer va paginado con `leerTodo` o en tandas.
 *
 * 07g: además LEE (nunca escribe) las tablas de lotes de aprobación en bloque, solo para decir quién decidió un registro (`leerLotesDeDecision`, `leerFuentesDeLote`). Su escritura
 * es la función SQL `aplicar_lote_proyeccion`, que llama la aprobación (`src/lib/aprobacion/consultas.ts`).
 */

type Db = SupabaseClient<Database>;
type Resultado<T> = { data: T; error: PostgrestError | null };

export type ProyeccionDb = Tables<"proyecciones">;
export type FactorDb = Tables<"factores_volumen_atipico">;

/**
 * Un `upsert` en bloque de PostgREST toma como columnas la UNIÓN de las claves de todos los objetos y a las que falta en alguno
 * las deja en su valor por defecto (`missing=default`): mezclar objetos con claves distintas pisaría con el defecto lo que ya
 * había (una rampa editada, quién decidió). Por eso cada `upsert` agrupa los objetos por su juego exacto de claves.
 */
export function agruparPorColumnas<T extends object>(filas: readonly T[]): T[][] {
  const grupos = new Map<string, T[]>();
  for (const f of filas) {
    const firma = Object.keys(f).filter((k) => (f as Record<string, unknown>)[k] !== undefined).sort().join("|");
    const g = grupos.get(firma) ?? [];
    g.push(f);
    grupos.set(firma, g);
  }
  return [...grupos.values()];
}

/** Cuántas escrituras hace un `upsert` en tandas de `tamano` (uno por tanda de cada grupo de `agruparPorColumnas`): el total de la barra de guardado (0058). */
export function contarTandasUpsert<T extends object>(filas: readonly T[], tamano: number): number {
  return agruparPorColumnas(filas).reduce((n, g) => n + Math.ceil(g.length / tamano), 0);
}

/** Cuántas escrituras hace una operación por ids en tandas de `TANDA_IN` (desactivar, borrar). */
export function contarTandasIn(cuantos: number): number {
  return Math.ceil(cuantos / TANDA_IN);
}

// ─── proyecciones ───

export async function leerProyeccionDb(db: Db, id: string) {
  const { data, error } = await db.from("proyecciones").select("*").eq("id", id).maybeSingle();
  return { data, error };
}

/** Columnas de la lectura ligera del avance (0058): una sola consulta, sin `parametros` ni `resumen`. */
export const COLUMNAS_AVANCE_PROYECCION = "id, estado, calculando_desde, calculado_at, calculo_avance";

/** 0058: lo justo para la barra de «Recalcular» (`GET …/[id]/avance`), en UNA consulta. */
export async function leerAvanceProyeccionDb(db: Db, id: string) {
  const { data, error } = await db.from("proyecciones").select(COLUMNAS_AVANCE_PROYECCION).eq("id", id).maybeSingle();
  return { data, error };
}

/** 07k E3: lo justo para saber si una proyección es la del año nuevo en preparación (`en-preparacion.ts`): su estado y de cuál se copió. */
export async function leerEstadoCopiaDb(db: Db, id: string) {
  const { data, error } = await db.from("proyecciones").select("id, estado, es_viva, foto_motivo, anio_en_curso, copiada_de_id").eq("id", id).maybeSingle();
  return { data, error };
}

/** Todas las proyecciones, las más recientes primero. */
export function listarProyeccionesDb(db: Db) {
  return leerTodo<ProyeccionDb>((d, h) =>
    db.from("proyecciones").select("*").order("anio_en_curso", { ascending: false }).order("created_at", { ascending: false }).order("id").range(d, h)
  );
}

/** 07k E2a: nombre, motivo y fecha de unas proyecciones (fotos del historial, nombres de los eventos). Pocas: a lo sumo unas decenas. */
export async function leerProyeccionesBreveDb(db: Db, ids: readonly string[]) {
  if (ids.length === 0) return { data: [], error: null };
  const { data, error } = await db.from("proyecciones").select("id, nombre, foto_motivo, foto_tomada_at, created_at").in("id", [...ids]).order("id").limit(1000);
  return { data: data ?? [], error };
}

/** 07k E2a: lo mínimo de un cambio para contar y sumar el Δ por evento y año (`resumenCambiosPorEvento`). */
export type CambioMinimoDb = { evento_id: string | null; anio: number; antes_vigente: Json | null; despues_vigente: Json | null };

/**
 * 07k E2a (lista de eventos): los cambios de unos eventos (a lo sumo una página: 50), con SOLO las columnas que cuentan y suman. Un evento puede
 * tener miles de cambios (PostgREST corta en 1 000): la cuenta va primero y las páginas en paralelo (`leerTodoEnParalelo`, QA E2a H2), orden por `id`.
 */
export async function leerCambiosMinimosDeEventosDb(db: Db, eventoIds: readonly string[]): Promise<Resultado<CambioMinimoDb[]>> {
  if (eventoIds.length === 0) return { data: [], error: null };
  const ids = [...eventoIds];
  return leerTodoEnParalelo<CambioMinimoDb>(
    () => db.from("proyeccion_cambios").select("id", { count: "exact", head: true }).in("evento_id", ids),
    (d, h) =>
      db
        .from("proyeccion_cambios")
        .select("evento_id, anio, antes_vigente:antes->vigente, despues_vigente:despues->vigente")
        .in("evento_id", ids)
        .order("id")
        .range(d, h) as unknown as PromiseLike<{ data: CambioMinimoDb[] | null; error: PostgrestError | null }>
  );
}

/** 07k E2a: las fotos manuales de un año (las del historial de una fila), de la más reciente a la más antigua; a lo sumo `limite`. */
export async function leerFotosManualesBreveDb(db: Db, anio: number, limite: number) {
  const { data, error } = await db
    .from("proyecciones")
    .select("id, nombre, foto_motivo, foto_tomada_at, created_at")
    .eq("anio_en_curso", anio)
    .eq("foto_motivo", "manual")
    .order("foto_tomada_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limite);
  return { data: data ?? [], error };
}

/** 07k E2a: una fila de la proyección con los ids y años de sus registros (historial de la fila); `null` si no existe o es de otra proyección. */
export async function leerFilaConRegistrosDb(db: Db, proyeccionId: string, filaId: string) {
  return db
    .from("proyeccion_filas")
    .select("id, proyeccion_id, clave, tienda_id, proyeccion_fila_anios(id, anio)")
    .eq("id", filaId)
    .eq("proyeccion_id", proyeccionId)
    .maybeSingle();
}

/** 07k E2a: los ids de los totales de una tienda en unos años (a lo sumo uno por año). */
export async function leerIdsTotalesTiendaDb(db: Db, proyeccionId: string, tiendaId: string, anios: readonly number[]) {
  if (anios.length === 0) return { data: [] as { id: string }[], error: null };
  const { data, error } = await db
    .from("proyeccion_tiendas")
    .select("id")
    .eq("proyeccion_id", proyeccionId)
    .eq("tienda_id", tiendaId)
    .in("anio", [...anios])
    .order("id")
    .limit(1000);
  return { data: data ?? [], error };
}

/** 07k E2a: una clave en varias fotos (a lo sumo una fila por foto: `clave` es única en su proyección), con sus registros. */
export async function leerClaveEnProyeccionesDb(db: Db, proyeccionIds: readonly string[], clave: string) {
  if (proyeccionIds.length === 0) return { data: [], error: null };
  const { data, error } = await db
    .from("proyeccion_filas")
    .select("proyeccion_id, activo, proyeccion_fila_anios(anio, decidido, propuesto, origen, activo)")
    .in("proyeccion_id", [...proyeccionIds])
    .eq("clave", clave)
    .order("proyeccion_id")
    .limit(1000);
  return { data: data ?? [], error };
}

/** 07k E2a (Comparar): la foto más reciente tomada de una proyección (`foto_de_id`), o `null`. */
export async function leerFotoMasRecienteDeDb(db: Db, proyeccionId: string) {
  const { data, error } = await db
    .from("proyecciones")
    .select("*")
    .eq("foto_de_id", proyeccionId)
    .not("foto_motivo", "is", null)
    .order("foto_tomada_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1);
  return { data: data?.[0] ?? null, error };
}

/** 07k: la proyección viva (a lo sumo una: `proyecciones_viva_uniq`); `null` antes del paso a la viva. */
export async function leerVivaDb(db: Db) {
  const { data, error } = await db.from("proyecciones").select("*").eq("es_viva", true).maybeSingle();
  return { data, error };
}

/**
 * 07k: una página de fotos (`foto_motivo` no nulo), de la más reciente a la más antigua (`foto_tomada_at`, `id`), con `limite` filas. `motivos`
 * filtra por tipo; `despuesDe` es el cursor (`foto_tomada_at` e `id` de la última fila de la página anterior).
 */
export async function leerFotosDb(db: Db, q: { anio?: number; motivos?: readonly string[]; despuesDe?: { tomada: string; id: string }; limite: number }) {
  let c = db.from("proyecciones").select("*").not("foto_motivo", "is", null);
  if (q.anio !== undefined) c = c.eq("anio_en_curso", q.anio);
  if (q.motivos) c = c.in("foto_motivo", [...q.motivos]);
  // `despuesDe` llega validado por `CURSOR` (viva.ts): se interpola sin escapar en el `.or()`, así que esa expresión no se relaja.
  if (q.despuesDe) c = c.or(`foto_tomada_at.lt.${q.despuesDe.tomada},and(foto_tomada_at.eq.${q.despuesDe.tomada},id.lt.${q.despuesDe.id})`);
  const { data, error } = await c.order("foto_tomada_at", { ascending: false }).order("id", { ascending: false }).limit(q.limite);
  return { data: data ?? [], error };
}

/**
 * 07k E3: las proyecciones activas en trabajo de un año (en el cambio de año, la en preparación del año siguiente; a lo sumo una por año desde el paso,
 * `proyecciones_en_trabajo_anio_uniq`). Las más recientes primero.
 */
export async function leerEnTrabajoDeAnioDb(db: Db, anioEnCurso: number) {
  const { data, error } = await db
    .from("proyecciones")
    .select("*")
    .eq("anio_en_curso", anioEnCurso)
    .eq("estado", "en_trabajo")
    .eq("activo", true)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(10);
  return { data: data ?? [], error };
}

/** 07k E3 (I4): la foto `cierre_anio` de un año (la viva de ese año después del cambio de año); la más reciente si hubiera más de una. */
export async function leerCierreAnioDb(db: Db, anioEnCurso: number) {
  const { data, error } = await db
    .from("proyecciones")
    .select("*")
    .eq("anio_en_curso", anioEnCurso)
    .eq("foto_motivo", "cierre_anio")
    .order("foto_tomada_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1);
  return { data: data && data.length > 0 ? data[0] : null, error };
}

export async function leerCerradaDeAnio(db: Db, anioEnCurso: number) {
  const { data, error } = await db.from("proyecciones").select("*").eq("anio_en_curso", anioEnCurso).eq("estado", "cerrada").maybeSingle();
  return { data, error };
}

/** Nombres de las proyecciones de un año (para anticipar `nombre_repetido`). */
export async function leerNombresDeAnio(db: Db, anioEnCurso: number) {
  const { data, error } = await db.from("proyecciones").select("id, nombre, estado").eq("anio_en_curso", anioEnCurso);
  return { data: data ?? [], error };
}

export function insertarProyeccionDb(db: Db, fila: TablesInsert<"proyecciones">) {
  return db.from("proyecciones").insert(fila).select("*").single();
}

export function actualizarProyeccionDb(db: Db, id: string, cambio: TablesUpdate<"proyecciones">) {
  return db.from("proyecciones").update(cambio).eq("id", id).select("*").single();
}

/** Borra la proyección (sus filas, registros y tiendas se van por `cascade`). */
export async function eliminarProyeccionDb(db: Db, id: string) {
  const { error } = await db.from("proyecciones").delete().eq("id", id);
  return { error };
}

/**
 * Toma el candado de cálculo (`calculando_desde`) de forma CONDICIONAL al valor que se leyó: si otro `calcular` lo tomó entre
 * la lectura y esta escritura no se toca nada y `data` es `null` (el handler responde `409 calculo_en_curso`).
 */
export async function tomarCalculo(db: Db, id: string, valorLeido: string | null, ahora: string, updatedAtLeido?: string) {
  // 07k (R11): el candado NO enciende `calculo_incompleto`: lo hace `marcarCalculoIncompleto` justo antes de la primera escritura. Un cálculo que se
  // retira antes de escribir (mes sin cargar, prerrequisitos, otro cálculo que pasa antes) deja la bandera como estaba. Mientras el candado está
  // vivo el Flujo ya lee la foto de referencia (`calculando`), así que no hace falta la bandera para eso.
  // 0058: borra el avance que pudiera haber dejado un cálculo caído (candado caducado); el nuevo escribe el suyo enseguida.
  let consulta = db.from("proyecciones").update({ calculando_desde: ahora, calculo_avance: null }).eq("id", id).eq("estado", "en_trabajo");
  consulta = valorLeido === null ? consulta.is("calculando_desde", null) : consulta.eq("calculando_desde", valorLeido);
  // `0.10.8` (07c): con `updatedAtLeido` la proyección tampoco debe haber cambiado entre la lectura y el candado (`PUT …/crecimientos`).
  if (updatedAtLeido !== undefined) consulta = consulta.eq("updated_at", updatedAtLeido);
  const { data, error } = await consulta.select("*").maybeSingle();
  return { data, error };
}

/**
 * 07k (R11): enciende `calculo_incompleto` JUSTO antes de la primera escritura del cálculo, y solo si la proyección sigue `en_trabajo` y con el
 * candado que se tomó (si no, `data` es `null` y no escribe: se cerró, se archivó, se eliminó o el candado caducó y lo tomó otro). Es a la vez la
 * comprobación «antes de escribir» del cálculo. Solo la apaga el guardado final (`guardarResultadoCalculo`): si algo falla después, la bandera
 * queda encendida porque lo guardado puede estar a medias, y el Flujo lee la foto de referencia hasta que un cálculo termine bien.
 */
export async function marcarCalculoIncompleto(db: Db, id: string, valorTomado: string) {
  const { data, error } = await db
    .from("proyecciones")
    .update({ calculo_incompleto: true })
    .eq("id", id)
    .eq("estado", "en_trabajo")
    .eq("calculando_desde", valorTomado)
    .select("*")
    .maybeSingle();
  return { data, error };
}

/** Suelta el candado SOLO si sigue siendo el que se tomó (si caducó y otro lo tomó, no se lo quita). Borra a la vez el avance (0058). */
export async function soltarCalculo(db: Db, id: string, valorTomado: string) {
  const { error } = await db.from("proyecciones").update({ calculando_desde: null, calculo_avance: null }).eq("id", id).eq("calculando_desde", valorTomado);
  return { error };
}

/**
 * 0058: el avance del cálculo (la barra de «Recalcular»). SOLO si la proyección sigue con el candado que tomó este cálculo: nunca toca una fila cuyo
 * candado cambió (se soltó, caducó y lo tomó otro). No mueve `updated_at` (el trigger `set_updated_at` de la 0058 lo excluye).
 * Con plazo (`plazoAvanceCalculo`, 3 s): un `update` colgado no retiene el cálculo; el corte vuelve como `error` (o lanza) y el escritor lo registra y sigue.
 */
export async function escribirAvanceCalculo(db: Db, id: string, valorTomado: string, avance: AvanceCalculo) {
  const { error } = await db
    .from("proyecciones")
    .update({ calculo_avance: avance })
    .eq("id", id)
    .eq("calculando_desde", valorTomado)
    .abortSignal(plazoAvanceCalculo());
  return { error };
}

/** Otros cálculos en marcha (no caducados) en todo el sistema: solo se admite uno pesado a la vez. */
export async function leerCalculosActivos(db: Db, exceptoId: string | null, limiteIso: string) {
  let c = db.from("proyecciones").select("id, calculando_desde").gt("calculando_desde", limiteIso);
  if (exceptoId !== null) c = c.neq("id", exceptoId);
  const { data, error } = await c;
  return { data: (data ?? []) as { id: string; calculando_desde: string }[], error };
}

/** El guardado final del cálculo: solo si la proyección sigue `en_trabajo` y con el mismo candado; si no, `data` es `null` y no escribe. */
export async function guardarResultadoCalculo(db: Db, id: string, valorTomado: string, cambio: TablesUpdate<"proyecciones">) {
  const { data, error } = await db
    .from("proyecciones")
    .update(cambio)
    .eq("id", id)
    .eq("estado", "en_trabajo")
    .eq("calculando_desde", valorTomado)
    .select("*")
    .maybeSingle();
  return { data, error };
}

/** `calculando_desde` nulo o caducado (anterior a `limiteIso`). */
const sinCalculoVivo = (limiteIso: string) => `calculando_desde.is.null,calculando_desde.lt.${limiteIso}`;

/**
 * Cambio de estado CONDICIONAL (`desde` → `hasta`): si otro usuario ya la movió, `data` es `null`. Con `sinCalculoDesde`
 * exige además que no haya un cálculo vivo (cerrar mientras se calcula no es posible).
 */
export async function cambiarEstadoProyeccion(
  db: Db,
  id: string,
  desde: "en_trabajo" | "cerrada" | "archivada",
  cambio: TablesUpdate<"proyecciones">,
  opciones: { sinCalculoDesde?: string; /** `0.10.8`: solo si `updated_at` sigue siendo el que se leyó (bloqueo optimista del `PATCH`). */ updatedAt?: string } = {}
) {
  let c = db.from("proyecciones").update(cambio).eq("id", id).eq("estado", desde);
  if (opciones.sinCalculoDesde) c = c.or(sinCalculoVivo(opciones.sinCalculoDesde));
  if (opciones.updatedAt !== undefined) c = c.eq("updated_at", opciones.updatedAt);
  const { data, error } = await c.select("*").maybeSingle();
  return { data, error };
}

/** Borra solo una proyección `en_trabajo` sin cálculo vivo; `data` es `null` si ya no cumple. */
export async function eliminarProyeccionCondicional(db: Db, id: string, limiteIso: string) {
  const { data, error } = await db.from("proyecciones").delete().eq("id", id).eq("estado", "en_trabajo").or(sinCalculoVivo(limiteIso)).select("id").maybeSingle();
  return { data, error };
}

// ─── Filas con sus años ───

/**
 * `decision` (07g): todas las columnas de la fila y del registro SIN `historico` (que pesa cientos de KB por fila). Es lo que necesitan las lecturas que deciden y
 * escriben (la aprobación en bloque con las filas de `Y+1`, que no recalculan nada desde el histórico): el registro completo con su `updated_at`, `decision_lote_id`
 * y `decision_ia_fila_id`.
 */
export type ColumnasFilas = "ligeras" | "cerrada" | "previas" | "completas" | "decision" | "decision_historico" | "seguimiento" | "comparar";

/** Sin `historico`: lo que leen `matriz`, `mensual` y el contrato de M8. */
export const COLUMNAS_FILA_LIGERA =
  "id, clave, tienda_id, gml_id, equivalencia_id, agrupacion_marca_id, nivel_proyectado, agrupacion_estacionalidad_id, temporada, avisos, activo";
/**
 * 07g: `updated_at` (lo que comparan las escrituras condicionales), `decision_lote_id` (aprobado en bloque y sin tocar) y `decision_ia_fila_id` (de dónde salió la cifra de
 * IA): con ellas la IA distingue una fila `libre_en_bloque` (07g §3.5) sin releer. `aRegistro` no las copia: ninguna respuesta de matriz, mensual o cerrada las lleva.
 */
export const COLUMNAS_ANIO_LIGERA =
  "id, fila_id, anio, bloque, subbloque, vendido, propuesto, metodo, decidido, origen, propuesta_al_decidir, crecimiento_pct, base_siguiente, base_normalizada, meses, origen_meses, avisos, activo, decision_ia_fila_id, decision_lote_id, updated_at";
const COLUMNAS_FILA_DECISION = `${COLUMNAS_FILA_LIGERA}, proyeccion_id, curva, curva_origen, factores_mes, participaciones, composicion, created_at, updated_at`;
/**
 * 07g: del `historico` solo lo que lee `aplicarDecision` en un año `Y` (B2, `recalcularBaseSiguiente`: `salientes` y `cola_larga`), como alias de PostgREST sobre el jsonb.
 * Quien lo lee (la aprobación en bloque) arma con ellos un `historico` parcial; los totales de `Y-1` salen de `leerAniosHistoricoDeGML`.
 */
const COLUMNAS_HISTORICO_DECISION = "salientes:historico->salientes, cola_larga:historico->cola_larga";
const COLUMNAS_FILA: Record<ColumnasFilas, string> = {
  ligeras: COLUMNAS_FILA_LIGERA,
  cerrada: `${COLUMNAS_FILA_LIGERA}, participaciones`,
  previas: "id, clave, tienda_id, gml_id, activo",
  completas: "*",
  decision: COLUMNAS_FILA_DECISION,
  decision_historico: `${COLUMNAS_FILA_DECISION}, ${COLUMNAS_HISTORICO_DECISION}`,
  // 07i: lo justo para el plan de la ventana y el ritmo (curva y φ de la fila; meses, origen y método del registro). Sin `historico` ni `participaciones`.
  seguimiento: "id, clave, tienda_id, gml_id, equivalencia_id, agrupacion_marca_id, nivel_proyectado, temporada, curva, factores_mes, activo",
  // 07k E2a: Comparar, el chip «Cambió desde …» de Por línea y el plan vivo de Seguimiento suman lo guardado: identidad de la fila y vigente y meses del registro.
  comparar: "id, clave, tienda_id, gml_id, equivalencia_id, agrupacion_marca_id, activo",
};
const COLUMNAS_ANIO: Record<ColumnasFilas, string> = {
  ligeras: COLUMNAS_ANIO_LIGERA,
  cerrada: `${COLUMNAS_ANIO_LIGERA}, curva_origen_usada`,
  previas: "*",
  completas: "*",
  decision: "*",
  decision_historico: "*",
  seguimiento: "id, fila_id, anio, bloque, subbloque, vendido, propuesto, decidido, metodo, meses, origen_meses, activo",
  comparar: "id, fila_id, anio, decidido, propuesto, meses, activo",
};

export type OpcionesFilas = {
  columnas?: ColumnasFilas;
  gmlId?: string;
  gmlIds?: readonly string[];
  agrupacionMarcaId?: string;
  /** Solo estas filas (por `id`). */
  ids?: readonly string[];
  /** Solo el registro de ese año en cada fila (filtro del recurso embebido de PostgREST: la fila viaja aunque no lo tenga, con la lista vacía). */
  soloAnio?: number;
  /** `null` = solo filas base; un id = solo las filas de esa tienda. */
  tiendaId?: string | null;
  /** Solo las filas de tienda (de cualquier tienda). */
  soloTiendas?: boolean;
  soloActivas?: boolean;
  /**
   * REND 1 (§3.1): páginas que se piden a la vez (como mucho 3), con la cuenta junto con la primera (`leerTodoEnParalelo`). Sin la opción, en serie
   * como siempre (Compras, Flujo, Marcas al barrer y el cálculo no cambian).
   */
  paginasSimultaneas?: number;
};

/**
 * Las filas de una proyección con sus registros por año, paginadas por fila. Con `columnas: "ligeras"` o `"cerrada"` NUNCA
 * se selecciona `historico` (pesa cientos de KB por línea). El tipo de retorno es el de la fila completa: lo no seleccionado
 * llega `undefined` y quien lo lee elige las columnas que necesita.
 */
export async function leerFilasConAnios(db: Db, proyeccionId: string, o: OpcionesFilas = {}): Promise<Resultado<FilaConAnios[]>> {
  // 07g: una lista larga de `ids` o de `gmlIds` iría en la URL de PostgREST: se lee por tandas de `TANDA_IN` (y se junta).
  for (const clave of ["ids", "gmlIds"] as const) {
    const lista = o[clave];
    if (lista !== undefined && lista.length > TANDA_IN) {
      const juntas: FilaConAnios[] = [];
      for (const tanda of enTandas([...lista], TANDA_IN)) {
        const r = await leerFilasConAnios(db, proyeccionId, { ...o, [clave]: tanda });
        if (r.error) return { data: juntas, error: r.error };
        juntas.push(...r.data);
      }
      return { data: juntas, error: null };
    }
  }
  const columnas = o.columnas ?? "completas";
  const seleccion = columnas === "completas" ? "*, proyeccion_fila_anios(*)" : `${COLUMNAS_FILA[columnas]}, proyeccion_fila_anios(${COLUMNAS_ANIO[columnas]})`;
  // Los filtros de la fila (los mismos para la cuenta y para cada página; el del año es del recurso embebido y no cambia cuántas filas hay).
  const filtrar = <C extends FiltrableFilas<C>>(c: C): C => {
    let x = c.eq("proyeccion_id", proyeccionId);
    if (o.gmlId !== undefined) x = x.eq("gml_id", o.gmlId);
    if (o.gmlIds !== undefined) x = x.in("gml_id", [...o.gmlIds]);
    if (o.ids !== undefined) x = x.in("id", [...o.ids]);
    if (o.agrupacionMarcaId !== undefined) x = x.eq("agrupacion_marca_id", o.agrupacionMarcaId);
    if (o.tiendaId === null) x = x.is("tienda_id", null);
    else if (o.tiendaId !== undefined) x = x.eq("tienda_id", o.tiendaId);
    if (o.soloTiendas) x = x.not("tienda_id", "is", null);
    if (o.soloActivas) x = x.eq("activo", true);
    return x;
  };
  const pagina = (d: number, h: number) => {
    let c = filtrar(db.from("proyeccion_filas").select(seleccion));
    if (o.soloAnio !== undefined) c = c.eq("proyeccion_fila_anios.anio", o.soloAnio);
    return c.order("clave").order("id").range(d, h) as unknown as PromiseLike<{ data: FilaConAnios[] | null; error: PostgrestError | null }>;
  };
  if (o.paginasSimultaneas === undefined) return leerTodo<FilaConAnios>(pagina);
  return leerTodoEnParalelo<FilaConAnios>(
    () => filtrar(db.from("proyeccion_filas").select("id", { count: "exact", head: true })) as unknown as PromiseLike<{ count: number | null; error: PostgrestError | null }>,
    pagina,
    Math.min(3, o.paginasSimultaneas)
  );
}

/** Lo que `filtrar` usa del constructor de PostgREST (el de las páginas y el de la cuenta). */
type FiltrableFilas<C> = {
  eq: (columna: string, valor: string | boolean) => C;
  in: (columna: string, valores: string[]) => C;
  is: (columna: string, valor: null) => C;
  not: (columna: string, operador: string, valor: unknown) => C;
};

/**
 * 07g: `historico->anios` (por año: `anio`, `total`, `meses`…) de las filas base activas de unos GML, sin ninguna otra columna. Lo usa el efecto de un lote de `Y`
 * (el total vendido de `Y-1` de cada fila del GM); las filas de ese GM que no están en el lote no necesitan el resto del `historico`. Tandas de `TANDA_IN` nodos.
 */
export async function leerAniosHistoricoDeGML(db: Db, proyeccionId: string, gmlIds: readonly string[]): Promise<Resultado<Map<string, { anio: number; total: number }[]>>> {
  const salida = new Map<string, { anio: number; total: number }[]>();
  for (const tanda of enTandas([...gmlIds], TANDA_IN)) {
    const r = await leerTodo<{ id: string; anios: { anio: number; total: number }[] | null }>((d, h) =>
      db
        .from("proyeccion_filas")
        .select("id, anios:historico->anios")
        .eq("proyeccion_id", proyeccionId)
        .is("tienda_id", null)
        .eq("activo", true)
        .in("gml_id", tanda)
        .order("clave")
        .order("id")
        .range(d, h) as unknown as PromiseLike<{ data: { id: string; anios: { anio: number; total: number }[] | null }[] | null; error: PostgrestError | null }>
    );
    if (r.error) return { data: salida, error: r.error };
    for (const f of r.data) if (Array.isArray(f.anios)) salida.set(f.id, f.anios);
  }
  return { data: salida, error: null };
}

/** Lo mínimo de una fila base de la cerrada para decidir la aplicabilidad de M13: su nodo, sus `participaciones` y los años que tiene. */
export type FilaParticipacionesDb = {
  id: string;
  gml_id: string;
  participaciones: Json | null;
  proyeccion_fila_anios: { anio: number; activo: boolean }[];
};

/**
 * Solo las filas BASE activas de una proyección que traen `participaciones` (nunca las de tienda), con columnas mínimas (sin
 * `historico` ni los registros por año completos: solo `anio` y `activo`), paginadas de a 1 000 con orden estable. Es la lectura
 * ligera que usa M13 para `aplicable`; no sustituye a `leerFilasConAnios`.
 */
export function leerParticipacionesBase(db: Db, proyeccionId: string): Promise<Resultado<FilaParticipacionesDb[]>> {
  return leerTodo<FilaParticipacionesDb>((d, h) =>
    db
      .from("proyeccion_filas")
      .select("id, gml_id, participaciones, proyeccion_fila_anios(anio, activo)")
      .eq("proyeccion_id", proyeccionId)
      .is("tienda_id", null)
      .eq("activo", true)
      .not("participaciones", "is", null)
      .order("clave")
      .order("id")
      .range(d, h) as unknown as PromiseLike<{ data: FilaParticipacionesDb[] | null; error: PostgrestError | null }>
  );
}

/**
 * 08l (Necesidades de compra, §2.2): lo mínimo para decir quién decidió cada registro de CADENA: la identidad de la fila (para la clave del
 * Flujo) y, de cada registro, `fila_id, anio, decidido, origen, decidido_at, decidido_por_nombre`. Sin `meses`, `historico` ni filas de tienda.
 */
export const COLUMNAS_DECISION_CADENA =
  "id, gml_id, equivalencia_id, agrupacion_marca_id, proyeccion_fila_anios(fila_id, anio, decidido, origen, decidido_at, decidido_por_nombre, activo)";

export type FilaDecisionCadenaDb = Pick<Tables<"proyeccion_filas">, "id" | "gml_id" | "equivalencia_id" | "agrupacion_marca_id"> & {
  proyeccion_fila_anios: Pick<Tables<"proyeccion_fila_anios">, "fila_id" | "anio" | "decidido" | "origen" | "decidido_at" | "decidido_por_nombre" | "activo">[];
};

/**
 * 08l: las filas de cadena (`tienda_id` nulo) activas de una proyección con sus registros de los años pedidos (filtro del recurso embebido), en
 * `COLUMNAS_DECISION_CADENA`, paginadas de a 1 000 con orden estable (`clave, id`). Solo lectura.
 */
export function leerDecisionesCadenaDb(db: Db, proyeccionId: string, anios: readonly number[]): Promise<Resultado<FilaDecisionCadenaDb[]>> {
  return leerTodo<FilaDecisionCadenaDb>((d, h) =>
    db
      .from("proyeccion_filas")
      .select(COLUMNAS_DECISION_CADENA)
      .eq("proyeccion_id", proyeccionId)
      .is("tienda_id", null)
      .eq("activo", true)
      .in("proyeccion_fila_anios.anio", [...anios])
      .order("clave")
      .order("id")
      .range(d, h) as unknown as PromiseLike<{ data: FilaDecisionCadenaDb[] | null; error: PostgrestError | null }>
  );
}

/** Una fila con todo (incluido `historico`); `data` es `null` si no existe en esa proyección. */
export async function leerFilaCompleta(db: Db, proyeccionId: string, filaId: string): Promise<Resultado<FilaConAnios | null>> {
  const { data, error } = await db
    .from("proyeccion_filas")
    .select("*, proyeccion_fila_anios(*)")
    .eq("proyeccion_id", proyeccionId)
    .eq("id", filaId)
    .maybeSingle();
  return { data: (data as FilaConAnios | null) ?? null, error };
}

/**
 * `historico.cola_larga` (la validación de disponibilidad) de unas filas por id, sin traer el `historico` entero. Lo usa `cerrar` para
 * decir con qué demanda corregida y qué disponibilidad queda cada fila para revisión.
 */
export async function leerColaLargaDeFilas(db: Db, proyeccionId: string, ids: readonly string[]): Promise<Resultado<Map<string, ColaLargaApi>>> {
  const salida = new Map<string, ColaLargaApi>();
  for (const tanda of enTandas([...ids], TANDA_IN)) {
    const { data, error } = await db.from("proyeccion_filas").select("id, cola_larga:historico->cola_larga").eq("proyeccion_id", proyeccionId).in("id", tanda);
    if (error) return { data: salida, error };
    for (const f of (data ?? []) as unknown as { id: string; cola_larga: ColaLargaApi | null }[]) if (f.cola_larga) salida.set(f.id, f.cola_larga);
  }
  return { data: salida, error: null };
}

/** `gml_id` y nivel guardado de todas las filas (para detectar `nivel_cambiado`). */
export async function leerNivelesProyectados(db: Db, proyeccionId: string): Promise<Resultado<{ gml_id: string; nivel_proyectado: string }[]>> {
  const r = await leerTodo<{ id: string; gml_id: string; nivel_proyectado: string }>((d, h) =>
    db.from("proyeccion_filas").select("id, gml_id, nivel_proyectado").eq("proyeccion_id", proyeccionId).eq("activo", true).order("id").range(d, h)
  );
  const vistos = new Map<string, string>();
  for (const f of r.data) vistos.set(f.gml_id, f.nivel_proyectado);
  return { data: [...vistos].map(([gml_id, nivel_proyectado]) => ({ gml_id, nivel_proyectado })), error: r.error };
}

/** `upsert` de filas (`onConflict: proyeccion_id,clave`) en tandas; devuelve `clave → id`. */
export async function upsertFilas(db: Db, filas: readonly TablesInsert<"proyeccion_filas">[], tamano = 250, alTanda?: () => void): Promise<Resultado<Map<string, string>>> {
  const ids = new Map<string, string>();
  for (const grupo of agruparPorColumnas(filas)) {
    for (const tanda of enTandas(grupo, tamano)) {
      const { data, error } = await db.from("proyeccion_filas").upsert(tanda, { onConflict: "proyeccion_id,clave" }).select("id, clave");
      if (error) return { data: ids, error };
      for (const f of data ?? []) ids.set(f.clave, f.id);
      alTanda?.();
    }
  }
  return { data: ids, error: null };
}

/** Desactiva filas por id (conservan sus decisiones y dejan de contar). */
export async function desactivarFilas(db: Db, ids: readonly string[], alTanda?: () => void): Promise<{ error: PostgrestError | null }> {
  for (const tanda of enTandas([...ids], TANDA_IN)) {
    const { error } = await db.from("proyeccion_filas").update({ activo: false }).in("id", tanda);
    if (error) return { error };
    alTanda?.();
  }
  return { error: null };
}

export async function upsertAnios(db: Db, filas: readonly TablesInsert<"proyeccion_fila_anios">[], alTanda?: () => void): Promise<{ error: PostgrestError | null }> {
  for (const grupo of agruparPorColumnas(filas)) {
    for (const tanda of enTandas(grupo, TANDA_UPSERT)) {
      const { error } = await db.from("proyeccion_fila_anios").upsert(tanda, { onConflict: "fila_id,anio" });
      if (error) return { error };
      alTanda?.();
    }
  }
  return { error: null };
}

export async function desactivarAnios(db: Db, ids: readonly string[], alTanda?: () => void): Promise<{ error: PostgrestError | null }> {
  for (const tanda of enTandas([...ids], TANDA_IN)) {
    const { error } = await db.from("proyeccion_fila_anios").update({ activo: false }).in("id", tanda);
    if (error) return { error };
    alTanda?.();
  }
  return { error: null };
}

/** Registros por id con la proyección de su fila (para `aplicar-curva` con `fila_anio_ids`). */
export async function leerAniosPorIds(db: Db, ids: readonly string[]) {
  const salida: (Tables<"proyeccion_fila_anios"> & { proyeccion_filas: { proyeccion_id: string } | null })[] = [];
  for (const tanda of enTandas([...ids], TANDA_IN)) {
    const { data, error } = await db.from("proyeccion_fila_anios").select("*, proyeccion_filas(proyeccion_id)").in("id", tanda);
    if (error) return { data: salida, error };
    salida.push(...(data ?? []));
  }
  return { data: salida, error: null };
}

export async function actualizarAnio(db: Db, id: string, cambio: TablesUpdate<"proyeccion_fila_anios">) {
  const { error } = await db.from("proyeccion_fila_anios").update(cambio).eq("id", id);
  return { error };
}

/**
 * 07g (§3.6). Bloqueo optimista de un registro que solo se RECALCULA (la base de `Y+1` que B2 reescribe): actualiza SOLO si `updated_at` sigue siendo el que se
 * leyó (el texto tal como lo devolvió la base, con microsegundos, nunca pasado por `Date`). `data` es `null` si otro proceso lo tocó entretanto (no se escribió nada).
 */
export async function actualizarAnioCondicional(db: Db, id: string, updatedAtLeido: string, cambio: TablesUpdate<"proyeccion_fila_anios">) {
  const { data, error } = await db.from("proyeccion_fila_anios").update(cambio).eq("id", id).eq("updated_at", updatedAtLeido).select("id").maybeSingle();
  return { data, error };
}

// ─── Lotes de aprobación en bloque (07g): solo lectura, para mostrar quién decidió un registro ───

export type LoteDeDecisionDb = { id: string; tipo: string; created_at: string; usuario_nombre: string | null };

/** Cabecera de los lotes por id (`tipo`, cuándo y quién): lo único que M7 pide para pintar «En bloque · IA/Método». Las escrituras de los lotes son de la aprobación. */
export async function leerLotesDeDecision(db: Db, ids: readonly string[]): Promise<Resultado<Map<string, LoteDeDecisionDb>>> {
  const salida = new Map<string, LoteDeDecisionDb>();
  for (const tanda of enTandas([...ids], TANDA_IN)) {
    const { data, error } = await db.from("proyeccion_lotes").select("id, tipo, created_at, usuario_nombre").in("id", tanda);
    if (error) return { data: salida, error };
    for (const l of data ?? []) salida.set(l.id, l);
  }
  return { data: salida, error: null };
}

/**
 * 07k E2b (§12.4.4): de unos lotes (los `decision_lote_id` que el deshacer repondría), los que ya se revirtieron (07g y cola larga, `revierte_lote_id`)
 * o se deshicieron (la mesa, `deshace_lote_id`): su traza no vuelve. Solo lectura.
 */
export async function leerLotesRevertidos(db: Db, ids: readonly string[]): Promise<Resultado<Set<string>>> {
  const salida = new Set<string>();
  for (const tanda of enTandas([...ids], TANDA_IN)) {
    const [rev, des] = await Promise.all([
      db.from("proyeccion_lotes").select("revierte_lote_id").in("revierte_lote_id", tanda).limit(1000),
      db.from("proyeccion_lotes").select("deshace_lote_id").in("deshace_lote_id", tanda).limit(1000),
    ]);
    if (rev.error) return { data: salida, error: rev.error };
    if (des.error) return { data: salida, error: des.error };
    for (const l of rev.data ?? []) if (l.revierte_lote_id) salida.add(l.revierte_lote_id);
    for (const l of des.data ?? []) if (l.deshace_lote_id) salida.add(l.deshace_lote_id);
  }
  return { data: salida, error: null };
}

/** Lo que M7 lee de una línea aplicada de un lote: su `fuente` y, en los lotes de la mesa (07j E2), la aprobación de la lámina escrita. */
export type LineaDeLote = { fuente: string; decision_lamina_id: string | null };

/**
 * La `fuente` (`ia` / `metodo` / `mesa`) y la `decision_lamina_id` (mesa) de las líneas APLICADAS de los lotes para unas filas:
 * `${lote_id}#${fila_id}#${anio}` → línea. Se pide por `fila_id` (en tandas, paginado): una fila aparece en pocos lotes.
 */
export async function leerFuentesDeLote(db: Db, filaIds: readonly string[]): Promise<Resultado<Map<string, LineaDeLote>>> {
  const salida = new Map<string, LineaDeLote>();
  for (const tanda of enTandas([...filaIds], TANDA_IN)) {
    const r = await leerTodo<{ id: string; lote_id: string; fila_id: string | null; anio: number; fuente: string; decision_lamina_id: string | null }>((d, h) =>
      db.from("proyeccion_lote_filas").select("id, lote_id, fila_id, anio, fuente, decision_lamina_id").in("fila_id", tanda).eq("resultado", "aplicada").order("id").range(d, h)
    );
    if (r.error) return { data: salida, error: r.error };
    for (const x of r.data) if (x.fila_id) salida.set(`${x.lote_id}#${x.fila_id}#${x.anio}`, { fuente: x.fuente, decision_lamina_id: x.decision_lamina_id ?? null });
  }
  return { data: salida, error: null };
}

// ─── Tiendas de la proyección ───

export function leerTiendasProyeccion(db: Db, proyeccionId: string) {
  return leerTodo<TiendaPyDb>((d, h) => db.from("proyeccion_tiendas").select("*").eq("proyeccion_id", proyeccionId).order("tienda_id").order("anio").range(d, h));
}

/** 07i: los registros activos de tienda de un año (fecha y rampa con que se calculó la referencia), sin el resto de columnas. Solo lectura. */
export function leerTiendasSeguimiento(db: Db, proyeccionId: string, anio: number) {
  return leerTodo<Pick<TiendaPyDb, "tienda_id" | "anio" | "bloque" | "subbloque" | "fecha_usada" | "rampa" | "activo">>((d, h) =>
    db
      .from("proyeccion_tiendas")
      .select("tienda_id, anio, bloque, subbloque, fecha_usada, rampa, activo")
      .eq("proyeccion_id", proyeccionId)
      .eq("anio", anio)
      .eq("activo", true)
      .order("tienda_id")
      .range(d, h)
  );
}

export async function upsertTiendasProyeccion(db: Db, filas: readonly TablesInsert<"proyeccion_tiendas">[], alTanda?: () => void) {
  for (const grupo of agruparPorColumnas(filas)) {
    for (const tanda of enTandas(grupo, TANDA_UPSERT)) {
      const { error } = await db.from("proyeccion_tiendas").upsert(tanda, { onConflict: "proyeccion_id,tienda_id,anio" });
      if (error) return { error };
      alTanda?.();
    }
  }
  return { error: null as PostgrestError | null };
}

export async function desactivarTiendasProyeccion(db: Db, ids: readonly string[], alTanda?: () => void) {
  for (const tanda of enTandas([...ids], TANDA_IN)) {
    const { error } = await db.from("proyeccion_tiendas").update({ activo: false }).in("id", tanda);
    if (error) return { error };
    alTanda?.();
  }
  return { error: null as PostgrestError | null };
}

export function actualizarTiendaProyeccion(db: Db, id: string, cambio: TablesUpdate<"proyeccion_tiendas">) {
  return db.from("proyeccion_tiendas").update(cambio).eq("id", id).select("*").single();
}

/**
 * Bloqueo optimista del total decidido de una tienda: actualiza SOLO si `decidido` sigue siendo el que se leyó (`is not distinct from`:
 * `is null` o `eq`). `data` es `null` si otro cambio se adelantó (no se tocó nada).
 */
export async function actualizarTotalTiendaCondicional(db: Db, id: string, decididoLeido: number | null, cambio: TablesUpdate<"proyeccion_tiendas">) {
  let c = db.from("proyeccion_tiendas").update(cambio).eq("id", id);
  c = decididoLeido === null ? c.is("decidido", null) : c.eq("decidido", decididoLeido);
  const { data, error } = await c.select("id").maybeSingle();
  return { data, error };
}

// ─── Factores del Niño ───

export function leerFactoresDb(db: Db) {
  return leerTodo<FactorDb>((d, h) => db.from("factores_volumen_atipico").select("*").order("anio").order("temporada").range(d, h));
}

export async function upsertFactores(db: Db, filas: readonly TablesInsert<"factores_volumen_atipico">[]) {
  const { error } = await db.from("factores_volumen_atipico").upsert([...filas], { onConflict: "anio,temporada" });
  return { error };
}

// ─── La única lectura de venta ───

/**
 * Una tanda de `venta_proyeccion`: filas por nodo × agrupación de marca × clave de pertenencia × mes, `por_tienda` de las
 * tiendas pedidas, pesos de las equivalencias, `detalle_w12` y `cargas` del mismo estado de los datos.
 */
export async function leerVentaTanda(
  db: Db,
  args: { gmlIds: readonly string[]; grupos: Record<string, string>; tiendasDetalle: readonly string[]; desde: string; desdeW12: string }
): Promise<Resultado<VentaProyeccion | null>> {
  const { data, error } = await db.rpc("venta_proyeccion", {
    p_gml_ids: [...args.gmlIds],
    p_grupos: args.grupos as Json,
    p_tiendas_detalle: [...args.tiendasDetalle],
    p_desde: periodoADb(args.desde),
    p_desde_w12: periodoADb(args.desdeW12),
  }).abortSignal(plazoLectura());
  if (error) return { data: null, error: conMensajeLecturaLenta(error, MENSAJES_LECTURA_LENTA.ventaProyeccion) };
  const v = data as unknown as Partial<VentaProyeccion> | null;
  if (!v || !Array.isArray(v.filas)) return { data: null, error: null };
  return {
    data: {
      filas: v.filas,
      por_tienda: v.por_tienda ?? [],
      equivalencias: v.equivalencias ?? [],
      detalle_w12: v.detalle_w12 ?? [],
      // Una lectura anterior a la migración 0021 no trae `disponibilidad`: llega vacía (toda cola larga queda `sin_dato`).
      disponibilidad: v.disponibilidad ?? [],
      cargas: v.cargas ?? {},
    },
    error: null,
  };
}

/**
 * 07f: la venta publicada de unos nodos por tienda × mes, con soles y SIN el CD (una sola función `jsonb`, un solo estado de los datos). `desde` y `hasta` son
 * `aaaa-mm` (rango inclusivo). `data` es `null` si la respuesta no tiene la forma `{ series, cargas }`. Solo lectura. ÚNICO archivo de `src/` que la nombra.
 */
export async function leerVentaTiendaNodos(
  db: Db,
  args: { gmlIds: readonly string[]; desde: string; hasta: string }
): Promise<Resultado<VentaTiendaNodos | null>> {
  const { data, error } = await db
    .rpc("venta_tienda_nodos", { p_gml_ids: [...args.gmlIds], p_desde: periodoADb(args.desde), p_hasta: periodoADb(args.hasta) })
    // 07f: PostgREST corta a los 8 s; `plazoLectura()` (7,5 s) corta antes de que se cuelgue la pantalla.
    .abortSignal(plazoLectura());
  if (error) return { data: null, error: conMensajeLecturaLenta(error, MENSAJES_LECTURA_LENTA.ventaTienda) };
  const v = data as unknown as { series?: unknown; cargas?: unknown } | null;
  if (!v || !Array.isArray(v.series) || v.cargas === null || typeof v.cargas !== "object" || Array.isArray(v.cargas)) return { data: null, error: null };
  return {
    data: {
      series: (v.series as { t: string; p: string; u: number | string; s: number | string }[]).map((x) => ({ t: x.t, p: x.p, u: Number(x.u), s: Number(x.s) })),
      cargas: v.cargas as Record<string, string>,
    },
    error: null,
  };
}

// ─── Tiendas de M4 (lectura mínima para el referente) ───

export async function leerTiendaPorId(db: Db, id: string) {
  const { data, error } = await db.from("tiendas").select("*").eq("id", id).maybeSingle();
  return { data, error };
}

// ─── Catálogos mínimos (nombres para la API) ───

export function leerNombresAgrupacionesMarca(db: Db) {
  return leerTodo<{ id: string; nombre: string; orden: number }>((d, h) => db.from("agrupaciones_marca").select("id, nombre, orden").order("orden").order("id").range(d, h));
}

/** 07k E2a (Comparar): las agrupaciones de marca con su nombre y si están activas (todas: una foto vieja puede tener una que hoy no lo está). */
export function leerAgrupacionesMarcaTodas(db: Db) {
  return leerTodo<{ id: string; nombre: string; activo: boolean }>((d, h) => db.from("agrupaciones_marca").select("id, nombre, activo").order("id").range(d, h));
}

export function leerAgrupacionesEstacionalidadTodas(db: Db) {
  return leerTodo<{ id: string; nombre: string; temporada: string; activo: boolean }>((d, h) =>
    db.from("agrupaciones_estacionalidad").select("id, nombre, temporada, activo").order("id").range(d, h)
  );
}

/** Cargas publicadas con su fecha de publicación (para `cargas_nuevas`). */
export async function leerCargasConFecha(db: Db) {
  const { data, error } = await db
    .from("cargas_venta_stock")
    .select("id, periodo, publicada_at")
    .eq("estado", "publicada")
    .order("periodo")
    .limit(1000);
  return { data: data ?? [], error };
}

/** La identidad de una fila (para buscar las de su misma GML-AM); `data` es `null` si no está en esa proyección. */
export async function leerIdentidadFila(db: Db, proyeccionId: string, filaId: string) {
  const { data, error } = await db
    .from("proyeccion_filas")
    .select("id, gml_id, agrupacion_marca_id, equivalencia_id, tienda_id")
    .eq("proyeccion_id", proyeccionId)
    .eq("id", filaId)
    .maybeSingle();
  return { data, error };
}

/** Reescribe la `composicion` (jsonb) de una fila de tienda: las unidades maduras dependen de la rampa. */
export async function actualizarComposicionFila(db: Db, id: string, composicion: Json) {
  const { error } = await db.from("proyeccion_filas").update({ composicion }).eq("id", id);
  return { error };
}

/** Cambia la rampa de una tienda de la proyección (un año). */
export async function actualizarRampaTienda(db: Db, id: string, rampa: readonly number[]) {
  const { error } = await db.from("proyeccion_tiendas").update({ rampa: [...rampa] }).eq("id", id);
  return { error };
}

// ─── Nombres de marca (07b, `0.10.7`) ───

/** Tanda de ids por consulta de nombres: la URL de PostgREST no crece con el top 3 de cada fila de una línea. */
export const TANDA_NOMBRES_MARCA = 100;

/**
 * `id → nombre` de las marcas pedidas (el top 3 de cada fila base de una línea), en tandas de `TANDA_NOMBRES_MARCA` ids. Una sola consulta
 * liviana por tanda (`id, nombre`): no lee venta ni las tablas de M7.
 */
export async function leerNombresMarcas(db: Db, ids: readonly string[]): Promise<{ data: Map<string, string>; error: PostgrestError | null }> {
  const nombres = new Map<string, string>();
  for (const tanda of enTandas([...new Set(ids)], TANDA_NOMBRES_MARCA)) {
    const { data, error } = await db.from("marcas").select("id, nombre").in("id", tanda);
    if (error) return { data: nombres, error };
    for (const m of data ?? []) nombres.set(m.id, m.nombre);
  }
  return { data: nombres, error: null };
}

// ─── Matriz de crecimientos por género × mundo (07c) ───

export type CrecimientoDb = Tables<"proyeccion_crecimientos">;

/** Las celdas guardadas de una proyección, en un orden estable. */
export function leerCrecimientos(db: Db, proyeccionId: string) {
  return leerTodo<CrecimientoDb>((d, h) =>
    db.from("proyeccion_crecimientos").select("*").eq("proyeccion_id", proyeccionId).order("genero_id").order("mundo_id").order("id").range(d, h)
  );
}

/**
 * `0.12.1` (06d §2.2): reescribe la FOTO de lo aplicado de una proyección (`proyeccion_crecimientos`) con los crecimientos por GM que usó el
 * último cálculo. `upsert` de `filas` (`onConflict: proyeccion_id,genero_id,mundo_id`, en tandas) y borrado de las celdas guardadas que ya
 * no están (una versión que dejó de aplicarse a un GM). Sin transacción: recalcular lo repara.
 */
export async function escribirFotoCrecimientos(
  db: Db,
  proyeccionId: string,
  filas: readonly TablesInsert<"proyeccion_crecimientos">[],
  /** 0058: se avisa tras cada tanda del `upsert` (las que cuenta `contarTandasUpsert(filas, TANDA_UPSERT)`; los borrados no avisan). */
  alTanda?: () => void
): Promise<{ error: PostgrestError | null }> {
  const existentes = await leerCrecimientos(db, proyeccionId);
  if (existentes.error) return { error: existentes.error };
  for (const grupo of agruparPorColumnas(filas)) {
    for (const tanda of enTandas(grupo, TANDA_UPSERT)) {
      const { error } = await db.from("proyeccion_crecimientos").upsert(tanda, { onConflict: "proyeccion_id,genero_id,mundo_id" });
      if (error) return { error };
      alTanda?.();
    }
  }
  const vivas = new Set(filas.map((f) => `${f.genero_id}|${f.mundo_id}`));
  const sobran = existentes.data.filter((c) => !vivas.has(`${c.genero_id}|${c.mundo_id}`)).map((c) => c.id);
  for (const tanda of enTandas(sobran, TANDA_IN)) {
    const { error } = await db.from("proyeccion_crecimientos").delete().in("id", tanda);
    if (error) return { error };
  }
  return { error: null };
}

/** Géneros y mundos del catálogo con su `orden` y si están activos (las filas y columnas de la matriz). */
export async function leerGenerosMundos(db: Db) {
  const [generos, mundos] = await Promise.all([
    db.from("generos").select("id, nombre, orden, activo").order("orden").order("nombre").order("id"),
    db.from("mundos").select("id, nombre, orden, activo").order("orden").order("nombre").order("id"),
  ]);
  return {
    generos: (generos.data ?? []) as { id: string; nombre: string; orden: number | null; activo: boolean }[],
    mundos: (mundos.data ?? []) as { id: string; nombre: string; orden: number | null; activo: boolean }[],
    error: generos.error ?? mundos.error,
  };
}

/** Una fila activa de la proyección con el reparto mensual (`meses`) de su registro activo de un año. */
export type MesesDeFilaDb = { gml_id: string; agrupacion_marca_id: string; meses: number[] | null };

/**
 * 07j §5.6 (stock de la mesa): `meses` de los registros ACTIVOS de un año de las filas ACTIVAS (base y de tienda) de una proyección, opcionalmente
 * solo de unos GML (tandas de `TANDA_IN`). Columnas mínimas (sin `historico`), paginado por fila con orden estable. La mesa lo usa para la venta de
 * los meses puente de `Y+1` (enero cuando `k'` = diciembre), que `mesa_vector2` no suma.
 */
export async function leerMesesDeAnio(db: Db, proyeccionId: string, anio: number, gmlIds: readonly string[] | null): Promise<Resultado<MesesDeFilaDb[]>> {
  type Crudo = { gml_id: string; agrupacion_marca_id: string; proyeccion_fila_anios: { meses: number[] | null }[] | null };
  const salida: MesesDeFilaDb[] = [];
  const tandas: (string[] | null)[] = gmlIds === null ? [null] : enTandas([...gmlIds], TANDA_IN);
  for (const tanda of tandas) {
    if (tanda !== null && tanda.length === 0) continue;
    const r = await leerTodo<Crudo>((d, h) => {
      let c = db
        .from("proyeccion_filas")
        .select("gml_id, agrupacion_marca_id, proyeccion_fila_anios!inner(meses)")
        .eq("proyeccion_id", proyeccionId)
        .eq("activo", true)
        .eq("proyeccion_fila_anios.anio", anio)
        .eq("proyeccion_fila_anios.activo", true);
      if (tanda !== null) c = c.in("gml_id", tanda);
      return c.order("clave").order("id").range(d, h) as unknown as PromiseLike<{ data: Crudo[] | null; error: PostgrestError | null }>;
    });
    if (r.error) return { data: salida, error: r.error };
    for (const f of r.data) for (const a of f.proyeccion_fila_anios ?? []) salida.push({ gml_id: f.gml_id, agrupacion_marca_id: f.agrupacion_marca_id, meses: a.meses });
  }
  return { data: salida, error: null };
}
