import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json, Tables } from "@/lib/supabase/database.types";
import { plazoLectura } from "@/lib/api/plazos";
import { leerEquivalencias, leerTodo } from "@/lib/arbol/consultas";
import { cargarEstadoGml, type EstadoGmlCargado } from "@/lib/marcas/gml/estado";
import { leerAsignaciones, leerPerfiles } from "@/lib/responsables/consultas";
import {
  DESTINOS_COMPRA,
  ESTADOS_COMPRA,
  ORIGENES_COMPRA,
  ORIGENES_ENTREGA,
  ORIGENES_RECEPCION,
  TALLAS_COMPRA,
  TIPOS_LINEA,
  type CompraRegistro,
  type EntregaRegistro,
  type LineaRegistro,
  type RecepcionRegistro,
  type EstadoCompra,
  type RepartoRegistro,
} from "@/lib/compras/tipos";
import type { AgrupadoresParaLlegadas } from "./llegadas";
import type { RegistrosCompras } from "./modelo";
import type { HuellaBaseJson, StockFlujoJson } from "./tipos";

/**
 * Acceso a datos del flujo de M8 (solo servidor). ÚNICO archivo de `src/lib/flujo/` que habla con Supabase (ficha 08, regla 21): las
 * dos funciones de lectura de `0025` (`flujo_huella_base` y `stock_flujo`), `flujo_parametros` (una fila, `upsert`) y las tablas de
 * compras SOLO PARA LEER, con columnas mínimas: las que cuentan (`confirmada` y `recibida`) y, desde 08h T3b, los borradores (llegadas posibles,
 * que nunca suman) y, a pedido, las canceladas; también los embarques, paquetes y asignaciones para la tabla de llegadas. Nada aquí escribe una
 * tabla de compras (la API solo escribe compras con las funciones `rpc` de `src/lib/compras/consultas.ts`). Todo lo que puede crecer
 * va con `leerTodo` y orden estable (PostgREST corta en 1 000 filas).
 */

type Db = SupabaseClient<Database>;
type Resultado<T> = { data: T; error: PostgrestError | null };

const esObjeto = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const numero = (x: unknown, defecto = 0): number => (typeof x === "number" && Number.isFinite(x) ? x : typeof x === "string" && x !== "" && Number.isFinite(Number(x)) ? Number(x) : defecto);
const texto = (x: unknown): string | null => (typeof x === "string" ? x : null);
const mesDe = (fecha: string): string => fecha.slice(0, 7);

function elegir<T extends string>(permitidos: readonly T[], valor: unknown, defecto: T): T {
  return typeof valor === "string" && (permitidos as readonly string[]).includes(valor) ? (valor as T) : defecto;
}

// ─── Funciones de lectura de 0025 ───

const conteoMaximo = (x: unknown): [number, string | null] => {
  const a = lista(x);
  return [numero(a[0]), texto(a[1])];
};

/** Normaliza lo que devuelve `flujo_huella_base()`: lo que falte toma un valor neutro (la huella solo se usa para comparar). */
export function comoHuellaBase(json: unknown): HuellaBaseJson {
  const o = esObjeto(json) ? json : {};
  const compras = esObjeto(o.compras) ? o.compras : {};
  const repartos = esObjeto(o.repartos) ? o.repartos : {};
  const reglas = esObjeto(o.reglas) ? o.reglas : {};
  const config = esObjeto(o.config) ? o.config : {};
  const pc = esObjeto(o.proyeccion_compras) ? o.proyeccion_compras : {};
  const viva = esObjeto(pc.viva) ? pc.viva : null;
  const foto = esObjeto(pc.foto_referencia) ? pc.foto_referencia : null;
  return {
    cargas: lista(o.cargas)
      .filter(esObjeto)
      .map((c) => ({ periodo: mesDe(String(c.periodo ?? "")), carga_id: String(c.carga_id ?? ""), publicada_at: String(c.publicada_at ?? "") })),
    cerradas: lista(o.cerradas)
      .filter(esObjeto)
      .map((c) => ({ id: String(c.id ?? ""), anio_en_curso: numero(c.anio_en_curso), updated_at: String(c.updated_at ?? "") })),
    proyeccion_compras: {
      viva: viva
        ? { id: String(viva.id ?? ""), anio_en_curso: numero(viva.anio_en_curso), revision: numero(viva.revision), updated_at: texto(viva.updated_at), calculando: viva.calculando === true, calculo_incompleto: viva.calculo_incompleto === true }
        : null,
      foto_referencia: foto ? { id: String(foto.id ?? "") } : null,
    },
    compras: { eventos: numero(compras.eventos), ultimo: texto(compras.ultimo), revision: numero(compras.revision), actualizada: texto(compras.actualizada) },
    parametros: texto(o.parametros),
    repartos: { vigentes: numero(repartos.vigentes), ultima: texto(repartos.ultima) },
    reglas: { n: numero(reglas.n), ultima: texto(reglas.ultima) },
    config: {
      marcas: conteoMaximo(config.marcas),
      marca_gml_especial: conteoMaximo(config.marca_gml_especial),
      agrupaciones_marca: conteoMaximo(config.agrupaciones_marca),
      genero_mundo_linea: conteoMaximo(config.genero_mundo_linea),
      equivalencias: conteoMaximo(config.equivalencias),
      tiendas: conteoMaximo(config.tiendas),
      responsables_genero_mundo: conteoMaximo(config.responsables_genero_mundo),
    },
  };
}

/** `flujo_huella_base()`: una sola llamada barata (≤ 0,15 s) que dice si algo de lo que usa el flujo cambió. Se llama en cada `GET`. */
export async function leerHuellaBase(db: Db): Promise<Resultado<HuellaBaseJson | null>> {
  const { data, error } = await db.rpc("flujo_huella_base");
  if (error) return { data: null, error };
  return { data: comoHuellaBase(data), error: null };
}

/** `stock_flujo(carga_id)`: el stock y la venta de UN mes publicado por `(equivalencia, unidad de marca)`, sin talla. */
export async function leerStockFlujo(db: Db, cargaId: string): Promise<Resultado<StockFlujoJson | null>> {
  const { data, error } = await db.rpc("stock_flujo", { p_carga_id: cargaId }).abortSignal(plazoLectura());
  // Solo el mensaje común (55 ms de media): `describirErrorDb` lo da si el error es de lectura lenta.
  if (error) return { data: null, error };
  const o = esObjeto(data) ? data : {};
  const excluido = esObjeto(o.excluido) ? o.excluido : {};
  return {
    data: {
      carga_id: String(o.carga_id ?? cargaId),
      periodo: String(o.periodo ?? ""),
      publicada: o.publicada === true,
      equivalencias: lista(o.equivalencias).map(String),
      marcas: lista(o.marcas).map(String),
      filas: lista(o.filas).map((f) => {
        const a = lista(f);
        return [numero(a[0]), numero(a[1]), numero(a[2]), numero(a[3]), numero(a[4]), numero(a[5]), numero(a[6])] as [number, number, number, number, number, number, number];
      }),
      excluido: { stock: numero(excluido.stock), unidades: numero(excluido.unidades) },
    },
    error: null,
  };
}

// ─── Parámetros (una fila) ───

export type ParametrosDb = Tables<"flujo_parametros">;

/** La fila única de `flujo_parametros` (`clave = 'global'`); `null` si todavía no se guardó nada (la API toma los valores por defecto). */
export async function leerParametrosDb(db: Db): Promise<Resultado<ParametrosDb | null>> {
  const { data, error } = await db.from("flujo_parametros").select("*").eq("clave", "global").maybeSingle();
  return { data: data ?? null, error };
}

/** Solo las temporadas (las lee M12 al armar su contexto); `null` si no hay fila. */
export async function leerTemporadasDb(db: Db): Promise<Resultado<Json | null>> {
  const { data, error } = await db.from("flujo_parametros").select("temporadas").eq("clave", "global").maybeSingle();
  return { data: data?.temporadas ?? null, error };
}

export type ParametrosAGuardar = {
  imi_min: number;
  imi_max: number;
  meses_tarjeta: number;
  extender_horizonte: boolean;
  temporadas: Json;
  umbral_conciliacion_u: number;
  umbral_conciliacion_pct: number;
  perfil_id: string | null;
  usuario_nombre: string | null;
};

/** `flujo_parametros` es un `upsert` de una fila (`clave = 'global'`): la única escritura de este archivo. */
export async function guardarParametrosDb(db: Db, p: ParametrosAGuardar): Promise<Resultado<ParametrosDb | null>> {
  const { data, error } = await db
    .from("flujo_parametros")
    .upsert({ clave: "global", activo: true, ...p }, { onConflict: "clave" })
    .select("*")
    .single();
  return { data: data ?? null, error };
}

// ─── Configuración de 02b y responsables ───

export type ConfiguracionLeida = {
  gml: EstadoGmlCargado;
  equivalencias: Tables<"equivalencias">[];
  asignaciones: { genero_id: string; mundo_id: string; perfil_id: string }[];
  perfiles: Map<string, string>;
};

/** Marcas, agrupaciones y árbol de 02b, equivalencias y responsables género × mundo con el nombre del perfil. */
export async function leerConfiguracion(db: Db): Promise<{ data: ConfiguracionLeida | null; error: PostgrestError | null }> {
  const [gml, equivalencias, asignaciones, perfiles] = await Promise.all([cargarEstadoGml(db), leerEquivalencias(db), leerAsignaciones(db), leerPerfiles(db)]);
  const fallo = gml.error ?? equivalencias.error ?? asignaciones.error ?? perfiles.error;
  if (fallo || !gml.estado) return { data: null, error: (fallo ?? null) as PostgrestError | null };
  return {
    data: {
      gml: gml as EstadoGmlCargado,
      equivalencias: equivalencias.data,
      asignaciones: asignaciones.data.filter((a) => a.activo).map((a) => ({ genero_id: a.genero_id, mundo_id: a.mundo_id, perfil_id: a.perfil_id })),
      perfiles: new Map(perfiles.data.map((p) => [p.id, p.nombre ?? p.email ?? "—"])),
    },
    error: null,
  };
}

// ─── Compras (SOLO LECTURA) ───

/** Estados de compra que lee `leerRegistrosCompras` sin opciones: los que cuentan en el flujo de M8. */
export const ESTADOS_LECTURA_FLUJO: readonly EstadoCompra[] = ["confirmada", "recibida"];

/**
 * Lo que lee el flujo desde 08h T3b: los que cuentan y los borradores (las compras sin OC). `calcularFlujo` separa unos de otros: los
 * borradores nunca entran en «En camino» ni en «Por confirmar», y al stock solo suman con «Incluir compras sin OC» (08j, decisión 468).
 */
export const ESTADOS_LECTURA_FLUJO_CON_POSIBLES: readonly EstadoCompra[] = ["borrador", "confirmada", "recibida"];

/**
 * Registros planos de las compras que cuentan (`confirmada` y `recibida`) con sus líneas activas, entregas, repartos y recepciones,
 * en la forma que consumen las funciones puras (meses `aaaa-mm`). Orden estable por `id`. Los borradores y las canceladas sin
 * recepciones no se leen: aportan 0 al flujo.
 *
 * `opciones.estados` (ficha 07j §3.6, B4; aditivo): qué estados de compra leer. Por defecto `["confirmada", "recibida"]` (el flujo la llama
 * sin opciones y no cambia). La mesa de decisión pide además los borradores, para mostrarlos como «estimado».
 */
export async function leerRegistrosCompras(db: Db, opciones?: { estados?: readonly EstadoCompra[] }): Promise<{ data: RegistrosCompras | null; error: PostgrestError | null }> {
  const estados = [...(opciones?.estados ?? ESTADOS_LECTURA_FLUJO)];
  const [compras, proveedores, lineas, entregas, repartos, recepciones] = await Promise.all([
    leerTodo<CompraLeida>((d, h) => db.from("compras").select(COLUMNAS_COMPRA_FLUJO).in("estado", estados).order("id").range(d, h)),
    leerTodo<Pick<Tables<"proveedores">, "id" | "nombre">>((d, h) => db.from("proveedores").select("id, nombre").order("id").range(d, h)),
    leerTodo<Tables<"compra_lineas">>((d, h) => db.from("compra_lineas").select("*").eq("activo", true).order("id").range(d, h)),
    leerTodo<Tables<"compra_linea_entregas">>((d, h) => db.from("compra_linea_entregas").select("*").order("id").range(d, h)),
    leerTodo<Tables<"compra_linea_repartos">>((d, h) => db.from("compra_linea_repartos").select("*").order("id").range(d, h)),
    leerTodo<Tables<"compra_linea_recepciones">>((d, h) => db.from("compra_linea_recepciones").select("*").order("id").range(d, h)),
  ]);
  const fallo = compras.error ?? proveedores.error ?? lineas.error ?? entregas.error ?? repartos.error ?? recepciones.error;
  if (fallo) return { data: null, error: fallo };

  const nombreProveedor = new Map(proveedores.data.map((p) => [p.id, p.nombre]));
  const registrosCompra = compras.data.map((c) => aCompraRegistro(c, nombreProveedor));
  const idsCompra = new Set(registrosCompra.map((c) => c.id));
  const registrosLinea = lineas.data.filter((l) => idsCompra.has(l.compra_id)).map(aLineaRegistro);
  const idsLinea = new Set(registrosLinea.map((l) => l.id));
  const registrosEntrega = entregas.data.filter((e) => idsLinea.has(e.linea_id)).map(aEntregaRegistro);
  const registrosReparto = repartos.data.filter((r) => idsLinea.has(r.linea_id)).map(aRepartoRegistro);
  const registrosRecepcion: RecepcionRegistro[] = recepciones.data
    .filter((r) => idsLinea.has(r.linea_id))
    .map((r) => ({
      id: r.id,
      linea_id: r.linea_id,
      recibida_periodo: mesDe(r.recibida_periodo),
      unidades: r.unidades,
      fecha_recepcion: r.fecha_recepcion,
      origen: elegir(ORIGENES_RECEPCION, r.origen, "manual"),
      // 08e: recepción dirigida (consume primero su entrega en `pendientesPorEntrega` v4).
      entrega_id: r.entrega_id,
      asignacion_id: r.asignacion_id,
      cierre_id: r.cierre_id,
    }));

  return { data: { compras: registrosCompra, lineas: registrosLinea, entregas: registrosEntrega, repartos: registrosReparto, recepciones: registrosRecepcion }, error: null };
}

type CompraLeida = Pick<Tables<"compras">, "id" | "numero" | "proveedor_id" | "origen" | "estado" | "fecha_compra" | "moneda" | "cancelada_at" | "revision" | "numero_oc" | "etapa">;
/** 08h: `etapa` solo para el estado de las llegadas (nunca para las cifras; la caché la renueva con el evento de cada cambio de etapa). */
const COLUMNAS_COMPRA_FLUJO = "id, numero, proveedor_id, origen, estado, fecha_compra, moneda, cancelada_at, revision, numero_oc, etapa";

function aCompraRegistro(c: CompraLeida, nombreProveedor: ReadonlyMap<string, string>): CompraRegistro {
  return {
    id: c.id,
    numero: c.numero,
    proveedor_id: c.proveedor_id,
    proveedor_nombre: nombreProveedor.get(c.proveedor_id) ?? "—",
    origen: elegir(ORIGENES_COMPRA, c.origen, "comprador"),
    estado: elegir(ESTADOS_COMPRA, c.estado, "confirmada"),
    fecha_compra: c.fecha_compra,
    moneda: c.moneda === "USD" ? "USD" : "PEN",
    cancelada_at: c.cancelada_at,
    revision: c.revision,
    numero_oc: c.numero_oc,
    etapa: c.etapa,
  };
}

function aLineaRegistro(l: Tables<"compra_lineas">): LineaRegistro {
  const alcance = esObjeto(l.alcance) ? l.alcance : {};
  const ids = (x: unknown): string[] | undefined => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : undefined);
  return {
    id: l.id,
    compra_id: l.compra_id,
    tipo: elegir(TIPOS_LINEA, l.tipo, "especifica"),
    genero_mundo_linea_id: l.genero_mundo_linea_id,
    equivalencia_id: l.equivalencia_id,
    marca_id: l.marca_id,
    agrupacion_marca_id: l.agrupacion_marca_id,
    tallas: elegir(TALLAS_COMPRA, l.tallas, "ambas"),
    unidades: l.unidades,
    unidades_recibidas: l.unidades_recibidas,
    unidades_canceladas: l.unidades_canceladas,
    costo_unitario: l.costo_unitario === null ? null : Number(l.costo_unitario),
    destino: elegir(DESTINOS_COMPRA, l.destino, "cd"),
    tienda_id: l.tienda_id,
    alcance: { generos: ids(alcance.generos), mundos: ids(alcance.mundos), lineas: ids(alcance.lineas) },
    activo: l.activo,
  };
}

const aEntregaRegistro = (e: Tables<"compra_linea_entregas">): EntregaRegistro => ({
  id: e.id,
  linea_id: e.linea_id,
  periodo: mesDe(e.periodo),
  unidades: e.unidades,
  origen: elegir(ORIGENES_ENTREGA, e.origen, "manual"),
});

const aRepartoRegistro = (r: Tables<"compra_linea_repartos">): RepartoRegistro => ({
  linea_id: r.linea_id,
  entrega_id: r.entrega_id,
  marca_id: r.marca_id,
  genero_mundo_linea_id: r.genero_mundo_linea_id,
  equivalencia_id: r.equivalencia_id,
  unidades: r.unidades,
  reparto_id: r.reparto_id,
  reparto_version: r.reparto_version,
  temporada: r.temporada,
  error_reparto_pp: r.error_reparto_pp === null ? null : Number(r.error_reparto_pp),
});

// ─── Compras canceladas para la tabla de llegadas (SOLO LECTURA; 08h T3b, a pedido) ───

/** Cuántas compras canceladas lee como máximo la tabla de llegadas (las más recientes por fecha de compra); más allá, `truncado`. */
export const TOPE_COMPRAS_CANCELADAS_LLEGADAS = 200;
/** Ids por petición en un `in(...)` (la URL de PostgREST tiene un largo máximo). */
const LOTE_IN = 100;

const enLotes = <T>(xs: readonly T[]): T[][] => {
  const salida: T[][] = [];
  for (let i = 0; i < xs.length; i += LOTE_IN) salida.push(xs.slice(i, i + LOTE_IN));
  return salida;
};

/** `leerTodo` sobre varios lotes de ids, en serie (cada lote paginado). */
async function leerPorLotes<T>(ids: readonly string[], pagina: (lote: string[], desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>): Promise<{ data: T[]; error: PostgrestError | null }> {
  const todo: T[] = [];
  for (const lote of enLotes(ids)) {
    const r = await leerTodo<T>((d, h) => pagina(lote, d, h));
    if (r.error) return { data: todo, error: r.error };
    todo.push(...r.data);
  }
  return { data: todo, error: null };
}

/**
 * La segunda lectura de 08h §2.10 para mostrar canceladas (y desestimadas) en la tabla de llegadas, ACOTADA a las filas pedidas y al horizonte:
 *   1. las compras `cancelada`, como mucho `TOPE_COMPRAS_CANCELADAS_LLEGADAS` (las más recientes; `truncado` si había más);
 *   2. sus líneas activas: las específicas solo de los GML pedidos (si son ≤ 100; si no, todas y se filtran por fila después) y las de lote
 *      (sin GML) que tengan algún reparto en esos GML;
 *   3. de esas líneas, solo las entregas con mes en `desde … hasta` (el horizonte);
 *   4. los repartos COMPLETOS de las líneas de lote que quedan (el reparto de una entrega es proporcional entre todos sus GML).
 * Sin recepciones (se muestra lo programado) y con `unidades_canceladas` en 0. Orden estable por `id` en cada lectura.
 */
export async function leerCanceladasParaLlegadas(
  db: Db,
  o: { desde: string; hasta: string; gml_ids: readonly string[] },
): Promise<{ data: { registros: RegistrosCompras; truncado: boolean } | null; error: PostgrestError | null }> {
  const vacio: RegistrosCompras = { compras: [], lineas: [], entregas: [], repartos: [], recepciones: [] };
  if (o.gml_ids.length === 0) return { data: { registros: vacio, truncado: false }, error: null };
  const compras = await db
    .from("compras")
    .select(COLUMNAS_COMPRA_FLUJO)
    .eq("estado", "cancelada")
    .order("fecha_compra", { ascending: false })
    .order("id")
    .range(0, TOPE_COMPRAS_CANCELADAS_LLEGADAS);
  if (compras.error) return { data: null, error: compras.error };
  const filasCompra = (compras.data ?? []) as CompraLeida[];
  const truncado = filasCompra.length > TOPE_COMPRAS_CANCELADAS_LLEGADAS;
  const elegidas = filasCompra.slice(0, TOPE_COMPRAS_CANCELADAS_LLEGADAS);
  if (elegidas.length === 0) return { data: { registros: vacio, truncado }, error: null };
  const idsCompra = elegidas.map((c) => c.id);
  const gmls = new Set(o.gml_ids);
  const filtrarGml = o.gml_ids.length <= LOTE_IN;

  const [especificas, deLote] = await Promise.all([
    leerPorLotes<Tables<"compra_lineas">>(idsCompra, (lote, d, h) => {
      const q = db.from("compra_lineas").select("*").in("compra_id", lote).eq("activo", true).not("genero_mundo_linea_id", "is", null);
      return (filtrarGml ? q.in("genero_mundo_linea_id", [...gmls]) : q).order("id").range(d, h);
    }),
    leerPorLotes<Tables<"compra_lineas">>(idsCompra, (lote, d, h) =>
      db.from("compra_lineas").select("*").in("compra_id", lote).eq("activo", true).is("genero_mundo_linea_id", null).order("id").range(d, h)
    ),
  ]);
  const falloLineas = especificas.error ?? deLote.error;
  if (falloLineas) return { data: null, error: falloLineas };
  const repartos = await leerPorLotes<Tables<"compra_linea_repartos">>(
    deLote.data.map((l) => l.id),
    (lote, d, h) => db.from("compra_linea_repartos").select("*").in("linea_id", lote).order("id").range(d, h)
  );
  if (repartos.error) return { data: null, error: repartos.error };
  const loteConGml = new Set(repartos.data.filter((r) => r.genero_mundo_linea_id !== null && gmls.has(r.genero_mundo_linea_id)).map((r) => r.linea_id));
  const lineas = [...especificas.data.filter((l) => l.genero_mundo_linea_id !== null && gmls.has(l.genero_mundo_linea_id)), ...deLote.data.filter((l) => loteConGml.has(l.id))];

  const entregas = await leerPorLotes<Tables<"compra_linea_entregas">>(
    lineas.map((l) => l.id),
    (lote, d, h) =>
      db.from("compra_linea_entregas").select("*").in("linea_id", lote).gte("periodo", `${o.desde}-01`).lte("periodo", `${o.hasta}-01`).order("id").range(d, h)
  );
  if (entregas.error) return { data: null, error: entregas.error };
  const conEntrega = new Set(entregas.data.map((e) => e.linea_id));
  const lineasFinales = lineas.filter((l) => conEntrega.has(l.id));
  const idsLinea = new Set(lineasFinales.map((l) => l.id));
  const idsCompraFinal = new Set(lineasFinales.map((l) => l.compra_id));
  const comprasFinales = elegidas.filter((c) => idsCompraFinal.has(c.id));

  const idsProveedor = [...new Set(comprasFinales.map((c) => c.proveedor_id))];
  const proveedores = await leerPorLotes<Pick<Tables<"proveedores">, "id" | "nombre">>(idsProveedor, (lote, d, h) =>
    db.from("proveedores").select("id, nombre").in("id", lote).order("id").range(d, h)
  );
  if (proveedores.error) return { data: null, error: proveedores.error };
  const nombreProveedor = new Map(proveedores.data.map((p) => [p.id, p.nombre]));

  return {
    data: {
      registros: {
        compras: comprasFinales.map((c) => aCompraRegistro(c, nombreProveedor)),
        lineas: lineasFinales.map((l) => ({ ...aLineaRegistro(l), unidades_recibidas: 0, unidades_canceladas: 0 })),
        entregas: entregas.data.map(aEntregaRegistro),
        repartos: repartos.data.filter((r) => idsLinea.has(r.linea_id)).map(aRepartoRegistro),
        recepciones: [],
      },
      truncado,
    },
    error: null,
  };
}

// ─── Marcador de los agrupadores (para la caché de las llegadas) ───

/**
 * Marcador barato de cambios en embarques, paquetes y asignaciones: `compra_agrupador_eventos` es de solo inserción y toda función que escribe
 * agrupadores deja ahí su evento (0049–0051). Cuenta y último evento, en una sola petición. `flujo_huella_base()` no lo mira (una fecha de
 * embarque no cambia ninguna compra), así que la caché de las llegadas combina las dos huellas.
 */
export async function leerMarcaAgrupadores(db: Db): Promise<{ data: string | null; error: PostgrestError | null }> {
  const r = await db
    .from("compra_agrupador_eventos")
    .select("id, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(0, 0);
  if (r.error) return { data: null, error: r.error };
  const ultimo = (r.data ?? [])[0];
  return { data: `${r.count ?? "?"}|${ultimo?.created_at ?? ""}|${ultimo?.id ?? ""}`, error: null };
}

// ─── Embarques, paquetes y asignaciones (SOLO LECTURA; 08h T3b, llegadas) ───

/**
 * Lo que la tabla de llegadas necesita de los agrupadores (08h §2.10): los embarques y paquetes no cancelados con su mes y su día de ingreso, y
 * las asignaciones ACTIVAS de entregas. Solo para partir cada entrega por embarque y MOSTRAR su fecha de llegada: el flujo sigue ubicando cada
 * entrega por su propio mes (las asignadas están alineadas con su embarque, `agrupadores_desalineados` = 0). Orden estable por `id`.
 */
export async function leerAgrupadoresParaLlegadas(db: Db): Promise<{ data: AgrupadoresParaLlegadas | null; error: PostgrestError | null }> {
  const [embarques, paquetes, asignaciones] = await Promise.all([
    leerTodo<Pick<Tables<"compra_embarques">, "id" | "codigo" | "estado" | "periodo_llegada" | "fecha_llegada_estimada" | "fecha_ingreso_estimada" | "fecha_llegada_real">>((d, h) =>
      db.from("compra_embarques").select("id, codigo, estado, periodo_llegada, fecha_llegada_estimada, fecha_ingreso_estimada, fecha_llegada_real").neq("estado", "cancelado").order("id").range(d, h)
    ),
    leerTodo<Pick<Tables<"compra_paquetes">, "id" | "codigo" | "embarque_id" | "periodo_ingreso" | "fecha_ingreso_estimada">>((d, h) =>
      db.from("compra_paquetes").select("id, codigo, embarque_id, periodo_ingreso, fecha_ingreso_estimada").neq("estado", "cancelado").order("id").range(d, h)
    ),
    leerTodo<Pick<Tables<"compra_entrega_asignaciones">, "id" | "entrega_id" | "embarque_id" | "paquete_id" | "unidades">>((d, h) =>
      db.from("compra_entrega_asignaciones").select("id, entrega_id, embarque_id, paquete_id, unidades").eq("activo", true).order("id").range(d, h)
    ),
  ]);
  const fallo = embarques.error ?? paquetes.error ?? asignaciones.error;
  if (fallo) return { data: null, error: fallo };
  return {
    data: {
      embarques: embarques.data.map((e) => ({
        id: e.id,
        codigo: e.codigo,
        estado: e.estado,
        // La columna generada (mes de `coalesce(fecha_llegada_real, fecha_ingreso_estimada, fecha_llegada_estimada)`); si faltara, el mismo cálculo.
        mes_ingreso: mesDe(e.periodo_llegada ?? e.fecha_llegada_real ?? e.fecha_ingreso_estimada ?? e.fecha_llegada_estimada),
        fecha_llegada_estimada: e.fecha_llegada_estimada,
        fecha_ingreso_estimada: e.fecha_ingreso_estimada,
        fecha_llegada_real: e.fecha_llegada_real,
      })),
      paquetes: paquetes.data.map((p) => ({ id: p.id, codigo: p.codigo, embarque_id: p.embarque_id, mes_ingreso: p.periodo_ingreso ? mesDe(p.periodo_ingreso) : null, fecha_ingreso_estimada: p.fecha_ingreso_estimada })),
      asignaciones: asignaciones.data.map((a) => ({ id: a.id, entrega_id: a.entrega_id, embarque_id: a.embarque_id, paquete_id: a.paquete_id, unidades: a.unidades })),
    },
    error: null,
  };
}
