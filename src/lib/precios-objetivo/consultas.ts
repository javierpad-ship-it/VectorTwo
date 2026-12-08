import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/supabase/database.types";
import { leerLineas, leerNodos, leerTodo } from "@/lib/arbol/consultas";
import { hastaPorDefecto } from "@/lib/curvas/anios";
import { leerHuellaBase } from "@/lib/flujo/consultas";
import { planHorizonte } from "@/lib/flujo/filas";
import { leerFilasConAnios } from "@/lib/proyeccion/consultas";
import { proyeccionDeCompras } from "@/lib/proyeccion/viva";
import { aniosDeCompras } from "@/lib/flujo/huella";
import { falla, fallaDb, listo, type Salida } from "@/lib/proyeccion/servicio-base";
import type { CursorHistorial } from "./esquemas";
import type { FilaRpcImportacion } from "./importar";
import { paresConUnidades, type FilaEventoDb, type FilaParametrosDb, type FilaPlan, type FilaPrecioDb } from "./reglas";
import type { PlanPreciosApi } from "./tipos-api";

/**
 * Lecturas y llamadas a funciones de M15 (solo servidor; docs/modulos/15-precios-objetivo.md, §2.5 y §2.7). Reciben el cliente que el handler
 * abre con `supabaseAdmin()`. Nunca escriben en las tablas de M15: toda escritura va por `.rpc(` (R19).
 *
 * Todo lo que puede pasar de 1 000 filas usa `leerTodo` con un orden estable (I2, R14): `precios_objetivo` por `id`, el árbol como lo lee M1,
 * las filas de la cerrada con `leerFilasConAnios` de M7 (por `clave, id`). El historial se pagina por cursor `(created_at, id)` descendente, sin `offset`.
 */

type Db = SupabaseClient<Database>;
type Resultado<T> = { data: T; error: PostgrestError | null };

// ─── Parámetros teóricos ───

/** La vigente (versión máxima). La `0052` siembra la v1, así que siempre hay una. */
export async function leerParametrosVigente(d: Db): Promise<Resultado<FilaParametrosDb | null>> {
  const { data, error } = await d.from("parametros_teoricos").select("*").order("version", { ascending: false }).limit(1).maybeSingle();
  return { data: data ?? null, error };
}

/** Todas las versiones, la más reciente primero. */
export function leerVersionesParametros(d: Db): Promise<Resultado<FilaParametrosDb[]>> {
  return leerTodo<FilaParametrosDb>((desde, hasta) => d.from("parametros_teoricos").select("*").order("version", { ascending: false }).range(desde, hasta));
}

/** Proveedores activos sin país (nulo o en blanco): el aviso de la pestaña de parámetros (§2.8, E1). */
export async function contarProveedoresSinPais(d: Db): Promise<Resultado<number>> {
  const r = await leerTodo<Pick<Tables<"proveedores">, "id" | "pais">>((desde, hasta) =>
    d.from("proveedores").select("id, pais").eq("activo", true).order("id").range(desde, hasta)
  );
  return { data: r.data.filter((p) => (p.pais ?? "").trim() === "").length, error: r.error };
}

// ─── Definiciones y catálogos ───

/** Todas las definiciones, activas y quitadas, por `id`. */
export function leerDefiniciones(d: Db): Promise<Resultado<FilaPrecioDb[]>> {
  return leerTodo<FilaPrecioDb>((desde, hasta) => d.from("precios_objetivo").select("*").order("id").range(desde, hasta));
}

type PiezaOrdenada = Pick<Tables<"generos">, "id" | "codigo" | "nombre" | "orden" | "activo">;

export type CatalogosPrecios = {
  generos: PiezaOrdenada[];
  mundos: PiezaOrdenada[];
  lineas: Pick<Tables<"lineas">, "id" | "codigo" | "nombre" | "activo">[];
  nodos: Pick<Tables<"genero_mundo_linea">, "id" | "genero_id" | "mundo_id" | "linea_id" | "activo">[];
  agrupaciones: Pick<Tables<"agrupaciones_marca">, "id" | "codigo" | "nombre" | "orden" | "activo">[];
};

/** Géneros, mundos, líneas, nodos GML y agrupaciones de marca, activos e inactivos (la tabla y el importador los necesitan todos). */
export async function leerCatalogos(d: Db): Promise<{ data: CatalogosPrecios; error: null } | { data: null; error: PostgrestError }> {
  const [generos, mundos, lineas, nodos, agrupaciones] = await Promise.all([
    leerTodo<PiezaOrdenada>((desde, hasta) => d.from("generos").select("id, codigo, nombre, orden, activo").order("id").range(desde, hasta)),
    leerTodo<PiezaOrdenada>((desde, hasta) => d.from("mundos").select("id, codigo, nombre, orden, activo").order("id").range(desde, hasta)),
    leerLineas(d),
    leerNodos(d),
    leerTodo<CatalogosPrecios["agrupaciones"][number]>((desde, hasta) =>
      d.from("agrupaciones_marca").select("id, codigo, nombre, orden, activo").order("id").range(desde, hasta)
    ),
  ]);
  const error = generos.error ?? mundos.error ?? lineas.error ?? nodos.error ?? agrupaciones.error;
  if (error) return { data: null, error };
  return {
    data: { generos: generos.data, mundos: mundos.data, lineas: lineas.data, nodos: nodos.data, agrupaciones: agrupaciones.data },
    error: null,
  };
}

// ─── Historial (cursor) ───

export type FiltroHistorial = { precio_objetivo_id?: string; lote_id?: string };

/**
 * Una página del historial, los más recientes primero: `(created_at, id)` descendente, estrictamente antes del cursor. Sin `or` de PostgREST
 * (el cursor nunca entra en un filtro armado como texto): dos consultas simples, primero las del mismo `created_at` con `id` menor y después
 * las de `created_at` menor. Pide `limite + 1` para saber si hay página siguiente.
 */
export async function leerEventos(d: Db, filtro: FiltroHistorial, antes: CursorHistorial | undefined, limite: number): Promise<Resultado<FilaEventoDb[]>> {
  const base = () => {
    let q = d.from("precio_objetivo_eventos").select("*");
    if (filtro.precio_objetivo_id) q = q.eq("precio_objetivo_id", filtro.precio_objetivo_id);
    if (filtro.lote_id) q = q.eq("lote_id", filtro.lote_id);
    return q;
  };
  const salida: FilaEventoDb[] = [];
  if (antes) {
    const mismos = await base().eq("created_at", antes.created_at).lt("id", antes.id).order("id", { ascending: false }).limit(limite + 1);
    if (mismos.error) return { data: [], error: mismos.error };
    salida.push(...(mismos.data ?? []));
  }
  const faltan = limite + 1 - salida.length;
  if (faltan > 0) {
    let q = base();
    if (antes) q = q.lt("created_at", antes.created_at);
    const previos = await q.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(faltan);
    if (previos.error) return { data: [], error: previos.error };
    salida.push(...(previos.data ?? []));
  }
  return { data: salida, error: null };
}

// ─── «Del plan» (§2.7, I3, R13) ───

/**
 * Las filas activas de la cerrada con sus registros activos de los `anios`, reducidas a `(gml, agrupación, año, meses)`. Se leen con
 * `leerFilasConAnios` de M7 (columnas ligeras, paginado de a 1 000 por `clave, id`): la regla 44 de M7 deja sus tablas solo a
 * `src/lib/proyeccion/consultas.ts`.
 */
export async function leerFilasPlan(d: Db, proyeccionId: string, anios: readonly number[]): Promise<Resultado<FilaPlan[]>> {
  const r = await leerFilasConAnios(d, proyeccionId, { columnas: "ligeras", soloActivas: true });
  const pedidos = new Set(anios);
  return {
    data: r.data.map((f) => ({
      gml_id: f.gml_id,
      agrupacion_marca_id: f.agrupacion_marca_id,
      anios: (f.proyeccion_fila_anios ?? []).filter((a) => a.activo && pedidos.has(a.anio)).map((a) => ({ anio: a.anio, meses: a.meses })),
    })),
    error: r.error,
  };
}

export type PlanDePrecios = { plan: PlanPreciosApi | null; pares: Set<string> };

const SIN_PLAN: PlanDePrecios = { plan: null, pares: new Set() };

/**
 * Pares `<gml>|<agrupación>` «del plan», con la MISMA cerrada y el MISMO horizonte que Flujo (`obtenerFlujo` de M8): `flujo_huella_base()`,
 * `k' = hastaPorDefecto(meses publicados, hoy)`, `planHorizonte(k', aniosDeCompras(huella))` y la proyección de `proyeccionDeCompras(d, plan.anio)`
 * (la misma búsqueda que `leerCerradaParaFlujo`; 07k: la viva o, antes del paso, la cerrada). Un par está en el plan si suma unidades > 0 en algún mes del horizonte. Sin mes publicado o sin
 * cerrada, `plan` es nulo y no hay pares. No llama a `obtenerFlujo` ni guarda nada.
 */
export async function paresDelPlan(d: Db, hoy: string): Promise<Salida<PlanDePrecios>> {
  const huella = await leerHuellaBase(d);
  if (huella.error) return fallaDb(huella.error, "precios objetivo: leer la huella del flujo");
  if (!huella.data) return listo(SIN_PLAN);
  const kPrima = hastaPorDefecto(
    huella.data.cargas.map((c) => c.periodo),
    hoy
  );
  if (kPrima === null) return listo(SIN_PLAN);
  const plan = planHorizonte(kPrima, aniosDeCompras(huella.data));
  if (plan === null) return listo(SIN_PLAN);

  const c = await proyeccionDeCompras(d, plan.anio);
  if (c.respuesta) return c.respuesta.status === 404 ? listo(SIN_PLAN) : falla(c.respuesta);
  const cerrada = c.data.proyeccion;

  const filas = await leerFilasPlan(d, cerrada.id, plan.anios_a_leer);
  if (filas.error) return fallaDb(filas.error, "precios objetivo: leer las filas de la cerrada");
  return listo({
    plan: { proyeccion_id: cerrada.id, anio: cerrada.anio_en_curso, horizonte: { desde: plan.horizonte.desde, hasta: plan.horizonte.hasta } },
    pares: paresConUnidades(filas.data, plan.horizonte),
  });
}

// ─── Funciones de escritura (solo `.rpc(`, R19) ───

/** `p_actor` de las cuatro funciones: `{ perfil_id, usuario_nombre, rol }`, como en 08c. */
export type ActorPrecios = { perfil_id: string; usuario_nombre: string | null; rol: string };

export type ValoresGuardar = { pvp_maximo: number; pvp_minimo: number; marcaje: number; nota: string | null };

export function rpcGuardarPrecio(d: Db, gmlId: string, agrupacionId: string, revision: number | null, valores: ValoresGuardar, actor: ActorPrecios) {
  return d.rpc("guardar_precio_objetivo", { p_gml: gmlId, p_agrupacion: agrupacionId, p_revision: revision, p_valores: valores, p_actor: actor });
}

export function rpcQuitarPrecio(d: Db, id: string, revision: number, actor: ActorPrecios) {
  return d.rpc("quitar_precio_objetivo", { p_id: id, p_revision: revision, p_actor: actor });
}

export function rpcImportarPrecios(d: Db, filas: readonly FilaRpcImportacion[], archivo: string, actor: ActorPrecios) {
  return d.rpc("importar_precios_objetivo", { p_filas: [...filas], p_archivo: archivo, p_actor: actor });
}

export type ParametrosGuardar = {
  factor_peru: number;
  factor_panama: number;
  factor_usa: number;
  factor_europa: number;
  factor_asia: number;
  tipo_cambio_usd: number;
  tipo_cambio_eur: number;
  igv_pct: number;
  nota: string | null;
};

export function rpcGuardarParametros(d: Db, baseVersion: number, parametros: ParametrosGuardar, actor: ActorPrecios) {
  return d.rpc("guardar_parametros_teoricos", { p_base_version: baseVersion, p_parametros: parametros, p_actor: actor });
}
