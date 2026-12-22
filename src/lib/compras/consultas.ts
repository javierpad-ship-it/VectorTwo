import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json, Tables } from "@/lib/supabase/database.types";
import { leerEquivalencias, leerTodo } from "@/lib/arbol/consultas";
import { enTandas, TANDA_IN } from "@/lib/arbol/importar";
import { cargarEstadoGml, type EstadoGmlCargado } from "@/lib/marcas/gml/estado";
import { leerAsignaciones } from "@/lib/responsables/consultas";
import { leerFotosEnCancelada } from "@/lib/fotos/consultas";
import { leerTiendas } from "@/lib/tiendas/consultas";
import type { ArgsCancelarCompra } from "./cancelar";
import type { ArgsConfirmarCompra, ArgsCrearCompra, ArgsEditarCompra, ArgsGuardarLinea, ArgsQuitarLinea } from "./captura";
import type { ArgsCambiarEtapa } from "./etapas";
import type { ArgsRegistrarEnvioSa, ArgsRegistrarRespuestaSa, ArgsReservarEnvioSa } from "./etapas-correo";
import type { ArgsEditarOc } from "./oc";
import type { PayloadImportarCompra } from "./importar";
import type { PartePayloadImportar, PayloadImportarCompraConPagos } from "./pagos-importar";
import type { ArgsQuitarRecepcion, ArgsRegistrarRecepciones } from "./recepciones";
import type { ActorImportarCompra, PasoAprobacion } from "./tipos";

/**
 * Acceso a datos de las compras de M8 (solo servidor). ÚNICO archivo de `src/lib/compras/` que habla con Supabase (ficha 08, regla 21).
 * LEE las tablas de compras (todas, con `leerTodo` y orden estable) y las ESCRIBE solo con las funciones `rpc` de `0025`, `0038` y `0049`
 * (`importar_compra`, `registrar_recepciones`, `quitar_recepcion`, `cancelar_compra`, `editar_oc_compra`; y las cinco de la captura manual:
 * `crear_compra`, `editar_compra`, `guardar_linea`, `quitar_linea`, `confirmar_compra`): una transacción por llamada, con candado por
 * `revision`, pertenencia y evento. Aquí no hay `.insert(`, `.update(`, `.upsert(` ni `.delete(` sobre ninguna tabla de compras
 * (lo vigila la prueba estática): la API nunca las escribe directamente.
 */

type Db = SupabaseClient<Database>;
type Resultado<T> = { data: T; error: PostgrestError | null };

export type CompraDb = Tables<"compras">;
export type LineaDb = Tables<"compra_lineas">;
export type EntregaDb = Tables<"compra_linea_entregas">;
export type RepartoDb = Tables<"compra_linea_repartos">;
export type RecepcionDb = Tables<"compra_linea_recepciones">;
export type EventoDb = Tables<"compra_eventos">;
export type ProveedorDb = Tables<"proveedores">;
export type EtapaCambioDb = Tables<"compra_etapa_cambios">;
/** 08p: una parte de la forma de pago (`compra_pagos`, sin `activo`: quitar una parte borra la fila). */
export type PagoDb = Tables<"compra_pagos">;

export type DatosCompras = {
  compras: CompraDb[];
  lineas: LineaDb[];
  entregas: EntregaDb[];
  repartos: RepartoDb[];
  recepciones: RecepcionDb[];
  proveedores: ProveedorDb[];
  /** 08p: todas las partes de pago (pagadas o no). */
  pagos: PagoDb[];
};

const FALLO_VACIO: DatosCompras = { compras: [], lineas: [], entregas: [], repartos: [], recepciones: [], proveedores: [], pagos: [] };

/** Las partes de pago con el orden de lectura de la ficha 08p (§2.2): fecha, alta e id (el tipo lo ordena `ordenarPartes`). */
const leerPagos = (db: Db, compraId?: string) =>
  leerTodo<PagoDb>((d, h) => {
    const q = db.from("compra_pagos").select("*");
    return (compraId === undefined ? q : q.eq("compra_id", compraId)).order("compra_id").order("fecha").order("created_at").order("id").range(d, h);
  });

/** Todas las compras con sus líneas, entregas, repartos y recepciones (de cualquier estado), más los proveedores y las partes de pago. */
export async function leerDatosCompras(db: Db): Promise<Resultado<DatosCompras>> {
  const [compras, lineas, entregas, repartos, recepciones, proveedores, pagos] = await Promise.all([
    leerTodo<CompraDb>((d, h) => db.from("compras").select("*").order("id").range(d, h)),
    leerTodo<LineaDb>((d, h) => db.from("compra_lineas").select("*").order("id").range(d, h)),
    leerTodo<EntregaDb>((d, h) => db.from("compra_linea_entregas").select("*").order("id").range(d, h)),
    leerTodo<RepartoDb>((d, h) => db.from("compra_linea_repartos").select("*").order("id").range(d, h)),
    leerTodo<RecepcionDb>((d, h) => db.from("compra_linea_recepciones").select("*").order("id").range(d, h)),
    leerTodo<ProveedorDb>((d, h) => db.from("proveedores").select("*").order("id").range(d, h)),
    leerPagos(db),
  ]);
  const fallo = compras.error ?? lineas.error ?? entregas.error ?? repartos.error ?? recepciones.error ?? proveedores.error ?? pagos.error;
  if (fallo) return { data: FALLO_VACIO, error: fallo };
  return {
    data: { compras: compras.data, lineas: lineas.data, entregas: entregas.data, repartos: repartos.data, recepciones: recepciones.data, proveedores: proveedores.data, pagos: pagos.data },
    error: null,
  };
}

/** 08p: lo que la forma de pago usa de M15: el IGV y, para «Todo en soles» de la hoja (E2), el tipo de cambio S/ por US$ con su versión. */
export type ParametrosPagoVigentes = { igv_pct: number | null; tc_usd: { valor: number; version: number } | null };

/**
 * 08p: los parámetros vigentes de M15 (`parametros_teoricos`, la versión más alta; tabla de solo inserción). `null` lo que no haya. Se leen
 * aquí y no con `leerParametrosVigente` de M15 para no arrastrar sus dependencias (que llegan al flujo) a `src/lib/compras/`.
 */
export async function leerParametrosPagoVigentes(db: Db): Promise<Resultado<ParametrosPagoVigentes>> {
  const r = await db.from("parametros_teoricos").select("version, igv_pct, tipo_cambio_usd").order("version", { ascending: false }).range(0, 0).maybeSingle();
  const numero = (v: number | null | undefined): number | null => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
  const tc = numero(r.data?.tipo_cambio_usd);
  return { data: { igv_pct: numero(r.data?.igv_pct), tc_usd: r.data && tc !== null && tc > 0 ? { valor: tc, version: Number(r.data.version) } : null }, error: r.error };
}

/** Solo el IGV vigente (el que necesitan la lista, el detalle y las escrituras). */
export async function leerIgvVigente(db: Db): Promise<Resultado<number | null>> {
  const r = await leerParametrosPagoVigentes(db);
  return { data: r.data.igv_pct, error: r.error };
}

/** Lo que los avisos de fecha (§5.3) miran de una entrega: su mes, si está activa y su línea. */
export type EntregaDePagoDb = Pick<EntregaDb, "id" | "linea_id" | "periodo" | "activo">;

/** 08p: lo que arma la forma de pago de UNA compra (respuestas de guardar, marcar y desmarcar): la compra, sus líneas, entregas y partes. */
export type FormaPagoDeCompraDb = {
  compra: CompraDb;
  lineas: Pick<LineaDb, "id" | "activo" | "unidades" | "unidades_canceladas" | "costo_unitario">[];
  entregas: EntregaDePagoDb[];
  pagos: PagoDb[];
};

export async function leerFormaPagoDeCompra(db: Db, compraId: string): Promise<Resultado<FormaPagoDeCompraDb | null>> {
  const compra = await db.from("compras").select("*").eq("id", compraId).maybeSingle();
  if (compra.error) return { data: null, error: compra.error };
  if (!compra.data) return { data: null, error: null };
  const [lineas, pagos] = await Promise.all([
    leerTodo<FormaPagoDeCompraDb["lineas"][number]>((d, h) => db.from("compra_lineas").select("id, activo, unidades, unidades_canceladas, costo_unitario").eq("compra_id", compraId).order("id").range(d, h)),
    leerPagos(db, compraId),
  ]);
  const fallo = lineas.error ?? pagos.error;
  if (fallo) return { data: null, error: fallo };
  const entregas: EntregaDePagoDb[] = [];
  for (const tanda of enTandas(lineas.data.filter((l) => l.activo).map((l) => l.id), TANDA_IN)) {
    const e = await leerTodo<EntregaDePagoDb>((d, h) => db.from("compra_linea_entregas").select("id, linea_id, periodo, activo").in("linea_id", tanda).order("id").range(d, h));
    if (e.error) return { data: null, error: e.error };
    entregas.push(...e.data);
  }
  return { data: { compra: compra.data, lineas: lineas.data, entregas, pagos: pagos.data }, error: null };
}

/** 08p: lo que lee la hoja «Pagos comprometidos»: compras, líneas (lo del valor y de «Mis compras»), GML de los repartos, partes y proveedores. */
export type DatosHojaPagosDb = {
  compras: CompraDb[];
  lineas: Pick<LineaDb, "id" | "compra_id" | "activo" | "unidades" | "unidades_canceladas" | "costo_unitario" | "genero_mundo_linea_id">[];
  repartos: Pick<RepartoDb, "id" | "linea_id" | "genero_mundo_linea_id">[];
  entregas: EntregaDePagoDb[];
  pagos: PagoDb[];
  proveedores: Pick<ProveedorDb, "id" | "nombre" | "es_intercompany">[];
};

/** `con_canceladas` (E2, `?pagados=1`): también las compras canceladas, por sus partes ya pagadas. */
export async function leerDatosHojaPagos(db: Db, opciones: { con_canceladas?: boolean } = {}): Promise<Resultado<DatosHojaPagosDb>> {
  const [compras, lineas, repartos, entregas, pagos, proveedores] = await Promise.all([
    leerTodo<CompraDb>((d, h) => {
      const q = db.from("compras").select("*");
      return (opciones.con_canceladas ? q : q.neq("estado", "cancelada")).order("id").range(d, h);
    }),
    leerTodo<DatosHojaPagosDb["lineas"][number]>((d, h) =>
      db.from("compra_lineas").select("id, compra_id, activo, unidades, unidades_canceladas, costo_unitario, genero_mundo_linea_id").order("id").range(d, h)
    ),
    leerTodo<DatosHojaPagosDb["repartos"][number]>((d, h) => db.from("compra_linea_repartos").select("id, linea_id, genero_mundo_linea_id").order("id").range(d, h)),
    leerTodo<EntregaDePagoDb>((d, h) => db.from("compra_linea_entregas").select("id, linea_id, periodo, activo").order("id").range(d, h)),
    leerPagos(db),
    leerTodo<DatosHojaPagosDb["proveedores"][number]>((d, h) => db.from("proveedores").select("id, nombre, es_intercompany").order("id").range(d, h)),
  ]);
  const fallo = compras.error ?? lineas.error ?? repartos.error ?? entregas.error ?? pagos.error ?? proveedores.error;
  if (fallo) return { data: { compras: [], lineas: [], repartos: [], entregas: [], pagos: [], proveedores: [] }, error: fallo };
  return { data: { compras: compras.data, lineas: lineas.data, repartos: repartos.data, entregas: entregas.data, pagos: pagos.data, proveedores: proveedores.data }, error: null };
}

/** 08p (§3.7): de esas compras, cuáles tienen alguna parte de pago y su etapa (el reporte del importador lista las que quedaron sin partes). */
export async function leerFormaPagoDeCompras(
  db: Db,
  compraIds: readonly string[],
): Promise<Resultado<{ conPartes: Set<string>; compras: Pick<CompraDb, "id" | "estado" | "etapa" | "confirmada_at" | "origen">[] }>> {
  const conPartes = new Set<string>();
  const compras: Pick<CompraDb, "id" | "estado" | "etapa" | "confirmada_at" | "origen">[] = [];
  for (const tanda of enTandas([...new Set(compraIds)], TANDA_IN)) {
    const [p, c] = await Promise.all([
      leerTodo<Pick<PagoDb, "id" | "compra_id">>((d, h) => db.from("compra_pagos").select("id, compra_id").in("compra_id", tanda).order("id").range(d, h)),
      leerTodo<Pick<CompraDb, "id" | "estado" | "etapa" | "confirmada_at" | "origen">>((d, h) => db.from("compras").select("id, estado, etapa, confirmada_at, origen").in("id", tanda).order("id").range(d, h)),
    ]);
    const fallo = p.error ?? c.error;
    if (fallo) return { data: { conPartes, compras }, error: fallo };
    for (const x of p.data) conPartes.add(x.compra_id);
    compras.push(...c.data);
  }
  return { data: { conPartes, compras }, error: null };
}

/** Lo que se muestra de una foto activa en la compra (08c): nunca la ruta de Storage. */
export type FotoLineaDb = Pick<Tables<"compra_linea_fotos">, "id" | "linea_id" | "ancho" | "alto" | "subida_por_nombre" | "created_at">;

export type DatosDeCompra = Omit<DatosCompras, "compras" | "proveedores"> & {
  compra: CompraDb;
  proveedor: ProveedorDb | null;
  fotos: FotoLineaDb[];
  /** Línea → fotos que «Traer» copiaría de su versión cancelada (decisión 104). Solo las líneas con algo que traer. Vacío en una compra cancelada. */
  fotos_en_cancelada: ReadonlyMap<string, number>;
};

/** Una compra con todo lo suyo; `null` si no existe. Los hijos se piden por los ids de sus líneas (en tandas: viajan en la URL). */
export async function leerDatosDeCompra(db: Db, compraId: string): Promise<Resultado<DatosDeCompra | null>> {
  const compra = await db.from("compras").select("*").eq("id", compraId).maybeSingle();
  if (compra.error) return { data: null, error: compra.error };
  if (!compra.data) return { data: null, error: null };
  const [lineas, proveedor, fotos, pagos] = await Promise.all([
    leerTodo<LineaDb>((d, h) => db.from("compra_lineas").select("*").eq("compra_id", compraId).order("id").range(d, h)),
    db.from("proveedores").select("*").eq("id", compra.data.proveedor_id).maybeSingle(),
    leerTodo<FotoLineaDb>((d, h) =>
      db.from("compra_linea_fotos").select("id, linea_id, ancho, alto, subida_por_nombre, created_at").eq("compra_id", compraId).eq("activo", true).order("created_at").order("id").range(d, h)
    ),
    leerPagos(db, compraId),
  ]);
  if (lineas.error) return { data: null, error: lineas.error };
  if (proveedor.error) return { data: null, error: proveedor.error };
  if (fotos.error) return { data: null, error: fotos.error };
  if (pagos.error) return { data: null, error: pagos.error };

  const ids = lineas.data.map((l) => l.id);
  const entregas: EntregaDb[] = [];
  const repartos: RepartoDb[] = [];
  const recepciones: RecepcionDb[] = [];
  for (const tanda of enTandas(ids, TANDA_IN)) {
    const [e, r, x] = await Promise.all([
      leerTodo<EntregaDb>((d, h) => db.from("compra_linea_entregas").select("*").in("linea_id", tanda).order("id").range(d, h)),
      leerTodo<RepartoDb>((d, h) => db.from("compra_linea_repartos").select("*").in("linea_id", tanda).order("id").range(d, h)),
      leerTodo<RecepcionDb>((d, h) => db.from("compra_linea_recepciones").select("*").in("linea_id", tanda).order("id").range(d, h)),
    ]);
    const fallo = e.error ?? r.error ?? x.error;
    if (fallo) return { data: null, error: fallo };
    entregas.push(...e.data);
    repartos.push(...r.data);
    recepciones.push(...x.data);
  }

  // 08c, decisión 104: solo para las líneas activas con clave de importación de una compra que no está cancelada; una sola pasada por tandas.
  const { proveedor_id: proveedorDeCompra, estado: estadoCompra } = compra.data;
  let enCancelada: ReadonlyMap<string, number> = new Map();
  if (estadoCompra !== "cancelada") {
    const activas = new Map<string, number>();
    for (const f of fotos.data) activas.set(f.linea_id, (activas.get(f.linea_id) ?? 0) + 1);
    const traer = await leerFotosEnCancelada(
      db,
      lineas.data
        .filter((l) => l.activo)
        .map((l) => ({ id: l.id, compra_id: l.compra_id, proveedor_id: proveedorDeCompra, clave_importacion: l.clave_importacion, activas: activas.get(l.id) ?? 0 }))
    );
    if (traer.error) return { data: null, error: traer.error };
    enCancelada = traer.data;
  }
  return { data: { compra: compra.data, proveedor: proveedor.data ?? null, lineas: lineas.data, entregas, repartos, recepciones, fotos: fotos.data, fotos_en_cancelada: enCancelada, pagos: pagos.data }, error: null };
}

/** Una compra viva (no cancelada) con OC: lo que hace falta para `oc_repetida` y el aviso `oc_de_otro_proveedor` del importador. */
export type CompraConOcDb = Pick<CompraDb, "id" | "numero" | "proveedor_id" | "numero_oc">;

/**
 * Las compras no canceladas que tienen número de OC (las que cubre `compras_numero_oc_idx`, índice parcial `where numero_oc is not null`),
 * con `leerTodo` por tandas de 1000 y orden estable. PostgREST no puede filtrar por `upper(btrim(numero_oc))`, así que la comparación
 * sin mayúsculas ni espacios la hace el importador (puro) sobre este conjunto: no se pierde ninguna coincidencia por la forma.
 */
export function leerComprasConOc(db: Db): Promise<Resultado<CompraConOcDb[]>> {
  return leerTodo<CompraConOcDb>((d, h) =>
    db.from("compras").select("id, numero, proveedor_id, numero_oc").not("numero_oc", "is", null).neq("estado", "cancelada").order("id").range(d, h)
  );
}

/** Lo mínimo de una compra para responder tras editar la OC (`numero` es inmutable; `numero_oc` es lo que quedó guardado). */
export async function leerOcDeCompra(db: Db, compraId: string): Promise<Resultado<Pick<CompraDb, "id" | "numero" | "numero_oc"> | null>> {
  const r = await db.from("compras").select("id, numero, numero_oc").eq("id", compraId).maybeSingle();
  return { data: r.data ?? null, error: r.error };
}

/** El historial de una compra, del más antiguo al más reciente (`created_at` y, a igual instante, `id`). */
export function leerEventosDeCompra(db: Db, compraId: string): Promise<Resultado<EventoDb[]>> {
  return leerTodo<EventoDb>((d, h) => db.from("compra_eventos").select("*").eq("compra_id", compraId).order("created_at").order("id").range(d, h));
}

export function leerProveedoresDb(db: Db): Promise<Resultado<ProveedorDb[]>> {
  return leerTodo<ProveedorDb>((d, h) => db.from("proveedores").select("*").order("nombre").order("id").range(d, h));
}

/** Lo que la regla del contacto obligatorio (08k) mira de cada contacto: nunca se devuelve a la pantalla desde Compras. */
export type ContactoParaComprasDb = Pick<Tables<"proveedor_contactos">, "id" | "proveedor_id" | "nombre" | "telefono" | "correo" | "activo">;

const COLUMNAS_CONTACTO_COMPRAS = "id, proveedor_id, nombre, telefono, correo, activo";

/**
 * Los contactos de los proveedores (08k, §2.3), siempre FRESCOS (sin caché: completar un contacto y reintentar funciona al instante, R12).
 * `null` = de todos (catálogo del importador y de la captura, lista de compras: unas decenas de filas, paginadas con orden estable); con
 * ids, solo los de esos proveedores (en tandas: viajan en la URL).
 */
export async function leerContactosParaCompras(db: Db, proveedorIds: readonly string[] | null): Promise<Resultado<ContactoParaComprasDb[]>> {
  if (proveedorIds === null) {
    return leerTodo<ContactoParaComprasDb>((d, h) => db.from("proveedor_contactos").select(COLUMNAS_CONTACTO_COMPRAS).order("id").range(d, h));
  }
  const salida: ContactoParaComprasDb[] = [];
  for (const tanda of enTandas([...new Set(proveedorIds)], TANDA_IN)) {
    const r = await leerTodo<ContactoParaComprasDb>((d, h) => db.from("proveedor_contactos").select(COLUMNAS_CONTACTO_COMPRAS).in("proveedor_id", tanda).order("id").range(d, h));
    if (r.error) return { data: [], error: r.error };
    salida.push(...r.data);
  }
  return { data: salida, error: null };
}

/** Los meses con carga publicada (`aaaa-mm`): de ahí sale el último mes publicado `k'` (con `hastaPorDefecto`). */
export async function leerMesesPublicados(db: Db): Promise<Resultado<string[]>> {
  const r = await leerTodo<{ id: string; periodo: string }>((d, h) =>
    db.from("cargas_venta_stock").select("id, periodo").eq("estado", "publicada").order("periodo").order("id").range(d, h)
  );
  return { data: r.data.map((c) => c.periodo.slice(0, 7)), error: r.error };
}

/** `flujo_parametros.temporadas` (para la temporada de una entrega); `null` si no hay fila. */
export async function leerTemporadasConfiguradas(db: Db): Promise<Resultado<Json | null>> {
  const { data, error } = await db.from("flujo_parametros").select("temporadas").eq("clave", "global").maybeSingle();
  return { data: data?.temporadas ?? null, error };
}

export type CatalogoLeido = {
  gml: EstadoGmlCargado;
  equivalencias: Tables<"equivalencias">[];
  tiendas: Tables<"tiendas">[];
  asignaciones: { genero_id: string; mundo_id: string; perfil_id: string }[];
};

/** Marcas, agrupaciones y árbol (02b), equivalencias, tiendas y responsables: lo que arma los nombres de una compra y el estado del importador. */
export async function leerCatalogo(db: Db): Promise<{ data: CatalogoLeido | null; error: PostgrestError | null }> {
  const [gml, equivalencias, tiendas, asignaciones] = await Promise.all([cargarEstadoGml(db), leerEquivalencias(db), leerTiendas(db, { soloActivas: false }), leerAsignaciones(db)]);
  const fallo = gml.error ?? equivalencias.error ?? tiendas.error ?? asignaciones.error;
  if (fallo || !gml.estado) return { data: null, error: (fallo ?? null) as PostgrestError | null };
  return {
    data: {
      gml: gml as EstadoGmlCargado,
      equivalencias: equivalencias.data,
      tiendas: tiendas.data,
      asignaciones: asignaciones.data.filter((a) => a.activo).map((a) => ({ genero_id: a.genero_id, mundo_id: a.mundo_id, perfil_id: a.perfil_id })),
    },
    error: null,
  };
}

// ─── Agrupadores (ficha 08b): solo lectura, para los chips de embarque y el viaje de cada compra ───

export type DatosAgrupadoresCompras = {
  viajes: Pick<Tables<"compra_viajes">, "id" | "codigo" | "nombre" | "estado">[];
  /** Filas enteras: la línea de tiempo y el próximo hito necesitan las fechas y el estado (08b-1b §3.4). */
  embarques: Tables<"compra_embarques">[];
  paquetes: Tables<"compra_paquetes">[];
  asignaciones: Pick<Tables<"compra_entrega_asignaciones">, "id" | "entrega_id" | "embarque_id" | "paquete_id" | "unidades">[];
};

/**
 * Viajes, embarques, paquetes y asignaciones (solo lo que muestra una compra), con orden estable. Si las tablas todavía no existen
 * (la `0032` no está aplicada) la lectura falla y quien llama sigue sin agrupadores: las compras no dependen de ellos.
 */
export async function leerAgrupadoresDeCompras(db: Db): Promise<Resultado<DatosAgrupadoresCompras>> {
  const [viajes, embarques, paquetes, asignaciones] = await Promise.all([
    leerTodo<DatosAgrupadoresCompras["viajes"][number]>((d, h) => db.from("compra_viajes").select("id, codigo, nombre, estado").order("id").range(d, h)),
    leerTodo<DatosAgrupadoresCompras["embarques"][number]>((d, h) => db.from("compra_embarques").select("*").order("id").range(d, h)),
    leerTodo<DatosAgrupadoresCompras["paquetes"][number]>((d, h) => db.from("compra_paquetes").select("*").order("id").range(d, h)),
    leerTodo<DatosAgrupadoresCompras["asignaciones"][number]>((d, h) => db.from("compra_entrega_asignaciones").select("id, entrega_id, embarque_id, paquete_id, unidades").order("id").range(d, h)),
  ]);
  const fallo = viajes.error ?? embarques.error ?? paquetes.error ?? asignaciones.error;
  if (fallo) return { data: { viajes: [], embarques: [], paquetes: [], asignaciones: [] }, error: fallo };
  return { data: { viajes: viajes.data, embarques: embarques.data, paquetes: paquetes.data, asignaciones: asignaciones.data }, error: null };
}

// ─── Etapas (08h, `0054`): historial y aprobadores ───

/** El historial de etapas de una compra, del más antiguo al más reciente (`created_at` y, a igual instante, `id`). */
export function leerEtapasDeCompra(db: Db, compraId: string): Promise<Resultado<EtapaCambioDb[]>> {
  return leerTodo<EtapaCambioDb>((d, h) => db.from("compra_etapa_cambios").select("*").eq("compra_id", compraId).order("created_at").order("id").range(d, h));
}

/** Todas las filas del historial de etapas (la hoja `ETAPAS` del Excel de la lista), con orden estable. */
export function leerTodasLasEtapas(db: Db): Promise<Resultado<EtapaCambioDb[]>> {
  return leerTodo<EtapaCambioDb>((d, h) => db.from("compra_etapa_cambios").select("*").order("compra_id").order("created_at").order("id").range(d, h));
}

export type CompraEtapaDb = Pick<CompraDb, "id" | "estado" | "etapa" | "confirmada_at" | "origen" | "etapa_desde">;

/** Lo mínimo de TODAS las compras para el resumen de aprobaciones (R-18), con orden estable. */
export function leerEtapasDeCompras(db: Db): Promise<Resultado<CompraEtapaDb[]>> {
  return leerTodo<CompraEtapaDb>((d, h) => db.from("compras").select("id, estado, etapa, confirmada_at, origen, etapa_desde").order("id").range(d, h));
}

export type AprobacionJpaDb = Pick<EtapaCambioDb, "compra_id" | "perfil_id" | "revision" | "created_at" | "id">;

/** Las filas `aprobar_jpa` de esas compras (por tandas: los ids viajan en la URL): de ahí sale quién aprobó JPA en la ronda vigente (cuatro ojos). */
export async function leerAprobacionesJpa(db: Db, compraIds: readonly string[]): Promise<Resultado<AprobacionJpaDb[]>> {
  const salida: AprobacionJpaDb[] = [];
  for (const tanda of enTandas([...new Set(compraIds)], TANDA_IN)) {
    const r = await leerTodo<AprobacionJpaDb>((d, h) =>
      db.from("compra_etapa_cambios").select("id, compra_id, perfil_id, revision, created_at").eq("accion", "aprobar_jpa").in("compra_id", tanda).order("id").range(d, h)
    );
    if (r.error) return { data: [], error: r.error };
    salida.push(...r.data);
  }
  return { data: salida, error: null };
}

/** Un aprobador designado con lo que muestra la pantalla de su perfil (`activo` es el del PERFIL). */
export type AprobadorConPerfilDb = { id: string; paso: string; perfil_id: string; nombre: string | null; email: string; activo: boolean; rol: string };

/** Un aprobador EXTERNO (agregado §12 de la 0054: `perfil_id` nulo, con nombre y correo en minúsculas; solo el paso `sa`). */
export type AprobadorExternoDb = { id: string; paso: string; nombre: string; email: string; activo: boolean };

export type AprobadoresDb = { perfiles: AprobadorConPerfilDb[]; externos: AprobadorExternoDb[] };

/**
 * Las designaciones de `compra_aprobadores` (orden estable por paso e id): las de PERFIL con el nombre, el correo, el rol y si el perfil está
 * activo; y aparte las EXTERNAS (`perfil_id` nulo) con su `id`, `nombre`, `email` y `activo`. Un externo nunca cuenta como designado para
 * aprobar desde la app (R-31): por eso viaja aparte.
 */
export async function leerAprobadores(db: Db): Promise<Resultado<AprobadoresDb>> {
  const vacio: AprobadoresDb = { perfiles: [], externos: [] };
  const filasA = await leerTodo<Pick<Tables<"compra_aprobadores">, "id" | "paso" | "perfil_id" | "nombre" | "email" | "activo">>((d, h) =>
    db.from("compra_aprobadores").select("id, paso, perfil_id, nombre, email, activo").order("paso").order("id").range(d, h)
  );
  if (filasA.error) return { data: vacio, error: filasA.error };
  const designaciones = filasA.data.filter((a): a is typeof a & { perfil_id: string } => a.perfil_id !== null);
  const externos: AprobadorExternoDb[] = filasA.data.flatMap((a) =>
    a.perfil_id === null && a.nombre !== null && a.email !== null ? [{ id: a.id, paso: a.paso, nombre: a.nombre, email: a.email, activo: a.activo }] : []
  );
  const ids = [...new Set(designaciones.map((a) => a.perfil_id))];
  const perfiles = new Map<string, Pick<Tables<"perfiles">, "id" | "nombre" | "email" | "activo" | "rol">>();
  for (const tanda of enTandas(ids, TANDA_IN)) {
    const r = await db.from("perfiles").select("id, nombre, email, activo, rol").in("id", tanda);
    if (r.error) return { data: vacio, error: r.error };
    for (const p of r.data ?? []) perfiles.set(p.id, p);
  }
  const salida: AprobadorConPerfilDb[] = [];
  for (const a of designaciones) {
    const p = perfiles.get(a.perfil_id);
    // Sin perfil (no debería: la FK borra la designación en cascada) no hay a quién mostrar ni quién apruebe.
    if (p) salida.push({ id: a.id, paso: a.paso, perfil_id: a.perfil_id, nombre: p.nombre, email: p.email, activo: p.activo, rol: p.rol });
  }
  return { data: { perfiles: salida, externos }, error: null };
}

export type PerfilBreveDb = Pick<Tables<"perfiles">, "id" | "nombre" | "email" | "rol" | "activo">;

/** Perfiles por id (para validar un `PUT` de aprobadores: existe y está activo). */
export async function leerPerfilesPorId(db: Db, ids: readonly string[]): Promise<Resultado<PerfilBreveDb[]>> {
  const salida: PerfilBreveDb[] = [];
  for (const tanda of enTandas([...new Set(ids)], TANDA_IN)) {
    const r = await db.from("perfiles").select("id, nombre, email, rol, activo").in("id", tanda);
    if (r.error) return { data: [], error: r.error };
    salida.push(...(r.data ?? []));
  }
  return { data: salida, error: null };
}

/** Perfiles activos (los candidatos que el admin puede designar), con orden estable. */
export function leerPerfilesActivos(db: Db): Promise<Resultado<PerfilBreveDb[]>> {
  return leerTodo<PerfilBreveDb>((d, h) => db.from("perfiles").select("id, nombre, email, rol, activo").eq("activo", true).order("email").order("id").range(d, h));
}

/**
 * Reemplaza el conjunto de aprobadores de un paso: borra las designaciones que ya no están y agrega las nuevas (las que ya estaban no se
 * tocan). `compra_aprobadores` NO es una tabla de compras (no tiene función SQL de escritura): se escribe directo, como los responsables de
 * M1b. Dos pasos sin transacción: si el segundo falla, el paso queda con menos aprobadores y la pantalla lo muestra al recargar.
 */
export async function reemplazarAprobadores(db: Db, paso: PasoAprobacion, perfilIds: readonly string[]): Promise<{ error: PostgrestError | null }> {
  // Agregado §12 (R-30): solo las designaciones de PERFIL; los SA externos (`perfil_id` nulo) se dan de alta y de baja con sus rutas propias.
  const borrar = db.from("compra_aprobadores").delete().eq("paso", paso).not("perfil_id", "is", null);
  const borrado = perfilIds.length === 0 ? await borrar : await borrar.not("perfil_id", "in", `(${perfilIds.join(",")})`);
  if (borrado.error) return { error: borrado.error };
  if (perfilIds.length === 0) return { error: null };
  const alta = await db
    .from("compra_aprobadores")
    .upsert(perfilIds.map((perfil_id) => ({ paso, perfil_id })), { onConflict: "paso,perfil_id", ignoreDuplicates: true });
  return { error: alta.error };
}

/** Alta de un SA externo (agregado §12): `nombre` ya recortado y `email` en minúsculas. El trigger ET002 frena `externo_solo_sa` y `email_de_usuario`. */
export async function insertarAprobadorExterno(db: Db, a: { paso: PasoAprobacion; nombre: string; email: string }): Promise<{ error: PostgrestError | null }> {
  const r = await db.from("compra_aprobadores").insert({ paso: a.paso, nombre: a.nombre, email: a.email });
  return { error: r.error };
}

/** Baja de un SA externo: borra la fila SOLO si es externa (`perfil_id` nulo). Devuelve cuántas borró (0 = no existía o era de un perfil). */
export async function borrarAprobadorExterno(db: Db, id: string): Promise<{ borradas: number; error: PostgrestError | null }> {
  const r = await db.from("compra_aprobadores").delete().eq("id", id).is("perfil_id", null).select("id");
  return { borradas: Array.isArray(r.data) ? r.data.length : 0, error: r.error };
}

/** Los correos de TODOS los perfiles, activos o no (para `externo_con_cuenta` en la vista del admin), con orden estable. */
export async function leerCorreosDePerfiles(db: Db): Promise<Resultado<string[]>> {
  const r = await leerTodo<{ id: string; email: string }>((d, h) => db.from("perfiles").select("id, email").order("id").range(d, h));
  return { data: r.data.map((p) => p.email.trim().toLowerCase()), error: r.error };
}

export type EnvioSaDb = Pick<EventoDb, "id" | "compra_id" | "created_at" | "usuario_nombre" | "despues">;

/** Los eventos `enviar_sa_correo` de esas compras (por tandas; orden estable): de ahí salen `correo_sa`, el freno de reenvío y el resumen. */
export async function leerEnviosSa(db: Db, compraIds: readonly string[]): Promise<Resultado<EnvioSaDb[]>> {
  const salida: EnvioSaDb[] = [];
  for (const tanda of enTandas([...new Set(compraIds)], TANDA_IN)) {
    const r = await leerTodo<EnvioSaDb>((d, h) =>
      db.from("compra_eventos").select("id, compra_id, created_at, usuario_nombre, despues").eq("accion", "enviar_sa_correo").in("compra_id", tanda).order("created_at").order("id").range(d, h)
    );
    if (r.error) return { data: [], error: r.error };
    salida.push(...r.data);
  }
  return { data: salida, error: null };
}

// ─── Escritura: SOLO las funciones de `0025`, `0038` y `0049` (una transacción por llamada) ───

/** Lo que devuelve una llamada `rpc`: el `jsonb` de la función o el error de Postgres (una excepción de la función deshace todo). */
export type RespuestaRpc = { data: unknown; error: PostgrestError | null };

/** `registrar_recepciones`: «Confirmar ingreso» (y, desde 08e, los cierres sin mover stock) de una o varias líneas de UNA compra. */
export function rpcRegistrarRecepciones(db: Db, a: ArgsRegistrarRecepciones): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("registrar_recepciones", { ...a, p_motivo: a.p_motivo as string }));
}

/** `quitar_recepcion`: borra UNA recepción (queda entera en el `antes` del evento). */
export function rpcQuitarRecepcion(db: Db, a: ArgsQuitarRecepcion): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("quitar_recepcion", { ...a }));
}

/** `cancelar_compra`: sin recepciones, `cancelada`; con ellas, cierra el saldo. */
export function rpcCancelarCompra(db: Db, a: ArgsCancelarCompra): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("cancelar_compra", { ...a }));
}

/** `importar_compra`: UNA compra de la carga inicial (proveedor si falta, compra, líneas, entregas, repartos, recepciones y evento). */
export function rpcImportarCompra(db: Db, a: { p_compra: PayloadImportarCompra; p_actor: ActorImportarCompra }): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("importar_compra", { p_compra: a.p_compra as unknown as Json, p_actor: a.p_actor }));
}

/** `editar_oc_compra` (0038): registra, cambia o quita el número de OC; no sube `revision`. */
export function rpcEditarOcCompra(db: Db, a: ArgsEditarOc): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("editar_oc_compra", { ...a }));
}

// ─── Captura manual, edición y confirmación (08g, `0049`) ───

/** Los payloads de la captura son objetos planos de JSON (ids, textos, números y listas): la base los recibe como `jsonb`. */
const comoJson = <T>(v: T): Json => v as unknown as Json;

/** `crear_compra`: UNA compra en borrador con sus líneas, entregas y repartos (proveedor por id; el origen lo decide la base). */
export function rpcCrearCompra(db: Db, a: ArgsCrearCompra): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("crear_compra", { p_compra: comoJson(a.p_compra), p_actor: a.p_actor }));
}

/** `editar_compra`: la cabecera (solo las claves presentes de `p_cambios`). */
export function rpcEditarCompra(db: Db, a: ArgsEditarCompra): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("editar_compra", { ...a, p_cambios: comoJson(a.p_cambios) }));
}

/** `guardar_linea`: agrega (sin `p_linea.id`) o reemplaza una línea con sus entregas y, si vienen, sus repartos. */
export function rpcGuardarLinea(db: Db, a: ArgsGuardarLinea): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("guardar_linea", { ...a, p_linea: comoJson(a.p_linea) }));
}

/** `quitar_linea`: desactiva una línea (nunca la borra). */
export function rpcQuitarLinea(db: Db, a: ArgsQuitarLinea): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("quitar_linea", { ...a }));
}

/** `cambiar_etapa_compra` (08h, `0054`): proponer, aprobar (JPA o SA), devolver o desestimar; permisos leídos de `perfiles` bajo candado. */
export function rpcCambiarEtapaCompra(db: Db, a: ArgsCambiarEtapa): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("cambiar_etapa_compra", { ...a, p_motivo: a.p_motivo as string, p_actor: comoJson(a.p_actor) }));
}

/**
 * `reservar_envio_correo_sa` (08h §12, `0054` §7.9.0): reserva UN intento de envío por el servicio bajo candado por compra (freno de 10 min y
 * tope de fallos) ANTES de llamar al proveedor. Sin `ok` no se envía.
 */
export function rpcReservarEnvioSa(db: Db, a: ArgsReservarEnvioSa): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("reservar_envio_correo_sa", { ...a, p_actor: comoJson(a.p_actor) }));
}

/** `registrar_envio_correo_sa` (08h §12, `0054` §7.9.1): UN evento `enviar_sa_correo` por intento; no sube la revisión ni toca `compras`. */
export function rpcRegistrarEnvioSa(db: Db, a: ArgsRegistrarEnvioSa): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("registrar_envio_correo_sa", { ...a, p_detalle: comoJson(a.p_detalle), p_actor: comoJson(a.p_actor) }));
}

/** `registrar_respuesta_sa_correo` (08h §12, `0054` §7.9.2): la respuesta de un SA externo por correo, anotada por un gestor. */
export function rpcRegistrarRespuestaSa(db: Db, a: ArgsRegistrarRespuestaSa): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("registrar_respuesta_sa_correo", { ...a, p_actor: comoJson(a.p_actor) }));
}

// ─── Forma de pago (08p, `0065`) ───

/** `crear_compra_con_pagos`: envoltorio de `crear_compra` que escribe la forma de pago en la MISMA transacción (si los pagos fallan, no queda compra). */
export function rpcCrearCompraConPagos(db: Db, a: { p_compra: unknown; p_actor: ActorImportarCompra }): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("crear_compra_con_pagos", { p_compra: comoJson(a.p_compra), p_actor: comoJson(a.p_actor) }));
}

export type ArgsGuardarPagos = {
  p_compra: string;
  p_pagos_revision: number;
  p_con_igv: boolean;
  p_pagos: unknown;
  p_motivo: string | null;
  p_actor: ActorImportarCompra;
  p_resumen: string | null;
};

/** `guardar_pagos_compra`: la lista completa de partes y la casilla; no sube `revision` (sube `pagos_revision`). */
export function rpcGuardarPagosCompra(db: Db, a: ArgsGuardarPagos): Promise<RespuestaRpc> {
  const { p_resumen, ...resto } = a;
  return Promise.resolve(
    db.rpc("guardar_pagos_compra", { ...resto, p_pagos: comoJson(a.p_pagos), p_actor: comoJson(a.p_actor), ...(p_resumen === null ? {} : { p_resumen }) }),
  );
}

/** `importar_compra_con_pagos` (0067): envoltorio de `importar_compra` que escribe `p_compra.pagos` en la MISMA transacción si la compra no tenía. */
export function rpcImportarCompraConPagos(db: Db, a: { p_compra: PayloadImportarCompraConPagos; p_actor: ActorImportarCompra }): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("importar_compra_con_pagos", { p_compra: comoJson(a.p_compra), p_actor: comoJson(a.p_actor) }));
}

export type ArgsCompletarPagos = {
  p_compra: string;
  p_pagos_revision: number;
  p_con_igv: boolean;
  p_pagos: readonly PartePayloadImportar[];
  p_motivo: string | null;
  p_actor: ActorImportarCompra;
};

/** `completar_pagos_compra` (0067): la forma de pago de una compra que ya existe, solo si no tiene partes; con OC emitida admite `pagado_el`. */
export function rpcCompletarPagosCompra(db: Db, a: ArgsCompletarPagos): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("completar_pagos_compra", { ...a, p_pagos: comoJson(a.p_pagos), p_actor: comoJson(a.p_actor) }));
}

export type ArgsMarcarPago = { p_compra: string; p_pago: string; p_fecha: string; p_esperado: { fecha: string; monto: number }; p_actor: { perfil_id: string; nombre: string } };
export type ArgsDesmarcarPago = { p_compra: string; p_pago: string; p_motivo: string; p_esperado: { fecha: string; monto: number }; p_actor: { perfil_id: string; nombre: string } };

/** `marcar_pago_compra`: cualquier rol activo (leído de `perfiles`), compra en `oc_emitida`, con `p_esperado` de esa parte. */
export function rpcMarcarPagoCompra(db: Db, a: ArgsMarcarPago): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("marcar_pago_compra", { ...a, p_esperado: comoJson(a.p_esperado), p_actor: comoJson(a.p_actor) }));
}

/** `desmarcar_pago_compra`: la base exige admin, planner o gerente de compras leyendo `perfiles` (el rol de `p_actor` no cuenta). */
export function rpcDesmarcarPagoCompra(db: Db, a: ArgsDesmarcarPago): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("desmarcar_pago_compra", { ...a, p_esperado: comoJson(a.p_esperado), p_actor: comoJson(a.p_actor) }));
}

/** `confirmar_compra`: borrador → confirmada, con los repartos de hoy de sus lotes y la foto del exceso. */
export function rpcConfirmarCompra(db: Db, a: ArgsConfirmarCompra): Promise<RespuestaRpc> {
  return Promise.resolve(db.rpc("confirmar_compra", { ...a, p_repartos: comoJson(a.p_repartos), p_excede_tope: comoJson(a.p_excede_tope) }));
}
