import type { PostgrestError } from "@supabase/supabase-js";
import { leerTodo } from "@/lib/arbol/consultas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cargarCatalogo } from "./contexto";
import {
  leerClaveEnProyeccionesDb,
  leerFilaConRegistrosDb,
  leerFotosManualesBreveDb,
  leerIdsTotalesTiendaDb,
  leerProyeccionesBreveDb,
  type ProyeccionDb,
} from "./consultas";
import type { EventosQuery } from "./esquemas";
import {
  aCambioApi,
  armarEnFotos,
  cambiosDeResumen,
  cursorDeEvento,
  describirEvento,
  deshacibleEvento,
  esDeLote,
  esTipoEvento,
  filtroEventos,
  fotosParaHistorial,
  grupoDeEvento,
  instanteDesde,
  leerCursorEventos,
  loteDeEvento,
  marcarUltimos,
  nombreDeQuien,
  ordenCambios,
  rampaDeEvento,
  resumenCambiosPorEvento,
  rolDeFila,
  type CambioFila,
  type CambioMinimo,
  type EventoFila,
  type FilaEnFoto,
  type NombresHistorial,
} from "./historial-reglas";
import type { Catalogo } from "./persistencia";
import { falla, fallaDb, fallaMensaje, listo, nombreDeFilaPorClave, parametrosDe, proyeccionOr404, type Db, type Salida } from "./servicio-base";
import type { CambioApi, EventoApi, HistorialFilaApi, ListaEventosApi } from "./tipos-viva";
import { leerDeshaceresDe, leerEventosPorId, leerPaginaEventos, leerReferenciasDeAnio } from "./viva";
import { tipoFotoDe } from "./viva-reglas";

/**
 * 07k E2a (§12.3.2 y §12.3.3): el Historial de SOLO LECTURA. La lista de eventos de una proyección (cualquiera: la viva, una foto, la `cierre_anio`;
 * deshacer solo se podrá en la viva, E2b) y el historial de una fila (sus cambios, los del total de su tienda y cómo estaba en las fotos). Nunca recalcula
 * ni lee venta (R20): solo `proyeccion_eventos` (por `viva.ts`), `proyeccion_cambios`, las filas de las fotos y los nombres del catálogo. Las reglas son
 * puras (`historial-reglas.ts`). Solo servidor: los datos con `supabaseAdmin()`.
 */

/** E2b: el deshacer existe (en E2a era `false`); `ya_deshecho`, `deshecho_por` y `deshace` son reales (§12.3.1). */
export const DESHACER_DISPONIBLE = true;
export const TAMANO_PAGINA_EVENTOS = 50;
export const MAX_CAMBIOS_FILA = 100;
export const MAX_CAMBIOS_TIENDA = 50;
/** Fotos manuales de un año que mira el historial de una fila (Javier guarda pocas; las más recientes). */
export const MAX_FOTOS_MANUALES = 50;

const MENSAJE_CURSOR = "El cursor de la lista de eventos no es válido: vuelve a cargar.";
const MENSAJE_FILA = "Fila no encontrada.";

export const esViva = (p: Pick<ProyeccionDb, "es_viva" | "estado" | "foto_motivo">): boolean => p.es_viva === true && p.estado === "en_trabajo" && !p.foto_motivo;

/** Los códigos de tienda de la proyección (sus bloques de cada año); sin código, los ocho primeros caracteres del id. */
export function codigosDeTiendas(p: Pick<ProyeccionDb, "parametros">): Map<string, string> {
  const salida = new Map<string, string>();
  for (const bl of Object.values(parametrosDe(p.parametros).bloques)) for (const lista of [bl.mismas, bl.nuevas, bl.cierres, bl.fuera]) for (const t of lista ?? []) salida.set(t.tienda_id, t.codigo);
  return salida;
}

/** Los nombres que necesita `describirEvento`: el catálogo solo si la página tiene decisiones de fila (es la lectura más cara). */
async function nombresPara(d: Db, p: ProyeccionDb, eventos: readonly EventoFila[]): Promise<Salida<NombresHistorial>> {
  const conFila = eventos.some((e) => e.tipo === "decision" || e.tipo === "ia");
  let catalogo: Catalogo | null = null;
  if (conFila) {
    const cat = await cargarCatalogo(d);
    if (cat.respuesta) return falla(cat.respuesta);
    catalogo = cat.data.catalogo;
  }
  const fotoIds = [...new Set(eventos.map((e) => e.foto_id).filter((x): x is string => x !== null))];
  const fotos = await leerProyeccionesBreveDb(d, fotoIds);
  if (fotos.error) return fallaDb(fotos.error, "proyección: leer los nombres de las fotos");
  const nombreFoto = new Map(fotos.data.map((f) => [f.id, f.nombre]));
  const tiendas = codigosDeTiendas(p);
  return listo({
    fila: (clave) => {
      if (!catalogo) return null;
      const n = nombreDeFilaPorClave(clave, catalogo);
      return n.nombre === "Fila sin nombre" ? null : n.nombre;
    },
    tienda: (id) => tiendas.get(id) ?? null,
    foto: (id) => nombreFoto.get(id) ?? null,
  });
}

/** Cuenta y Δ por año de los eventos que no son de lote, con `leerTodo` (un evento puede tener miles de cambios: PostgREST corta en 1 000). */
async function cambiosDeEventos(d: Db, ids: readonly string[]): Promise<Salida<CambioMinimo[]>> {
  if (ids.length === 0) return listo([]);
  const r = await leerTodo<CambioMinimo>(
    (desde, hasta) =>
      d
        .from("proyeccion_cambios")
        .select("evento_id, anio, antes_vigente:antes->vigente, despues_vigente:despues->vigente")
        .in("evento_id", [...ids])
        .order("id")
        .range(desde, hasta) as unknown as PromiseLike<{ data: CambioMinimo[] | null; error: PostgrestError | null }>
  );
  if (r.error) return fallaDb(r.error, "proyección: contar los cambios de los eventos");
  return listo(r.data);
}

/** Lo que `aEventoApi` sabe de los deshacer: quién deshizo el evento y, si es un deshacer de E2, el evento que deshace. */
type EnlacesDeshacer = { deshecho: EventoFila | null; deshace: EventoFila | null };

/** Un evento de la página en la API. */
function aEventoApi(
  e: EventoFila,
  o: { viva: boolean; nombres: NombresHistorial; resumen: { cambios: number; delta_por_anio: { anio: number; delta_u: number }[] } | null } & EnlacesDeshacer
): EventoApi {
  const deLote = esDeLote(e);
  const cambios = deLote ? cambiosDeResumen(e) : (o.resumen?.cambios ?? 0);
  const deshecho = o.deshecho ? { usuario_nombre: nombreDeQuien(o.deshecho), created_at: o.deshecho.created_at } : null;
  const d = deshacibleEvento(e, { viva: o.viva, deshecho, cambios, deshacerDisponible: DESHACER_DISPONIBLE });
  const tipo = esTipoEvento(e.tipo) ? e.tipo : "parametros";
  return {
    id: e.id,
    proyeccion_id: e.proyeccion_id,
    tipo,
    grupo: grupoDeEvento(e),
    created_at: e.created_at,
    usuario_nombre: nombreDeQuien(e),
    rol: rolDeFila(e.rol),
    nota: e.nota,
    descripcion: describirEvento(e, o.nombres),
    cambios,
    delta_por_anio: deLote ? null : (o.resumen?.delta_por_anio ?? []),
    rampa: rampaDeEvento(e),
    lote: loteDeEvento(e),
    foto: e.foto_id && (e.tipo === "foto" || e.tipo === "cambio_de_anio") ? { id: e.foto_id, nombre: o.nombres.foto(e.foto_id) ?? "Foto" } : null,
    // E2b: el evento que deshace (un deshacer de E2) y quién lo deshizo.
    deshace: o.deshace ? { id: o.deshace.id, tipo: esTipoEvento(o.deshace.tipo) ? o.deshace.tipo : "parametros", descripcion: describirEvento(o.deshace, o.nombres) } : null,
    deshecho_por: o.deshecho ? { id: o.deshecho.id, usuario_nombre: nombreDeQuien(o.deshecho), created_at: o.deshecho.created_at } : null,
    deshacible: d.deshacible,
    es_rehacer: d.es_rehacer,
    motivo_no_deshacible: d.motivo,
    texto_no_deshacible: d.texto,
  };
}

/** Los deshacer de E2 de unos eventos, por el id del evento deshecho. Los de lote no se miran (se deshacen en su módulo). */
async function deshaceresPorEvento(d: Db, eventos: readonly EventoFila[]): Promise<Salida<Map<string, EventoFila>>> {
  const ids = eventos.filter((e) => !esDeLote(e)).map((e) => e.id);
  const r = await leerDeshaceresDe(d, ids);
  if (r.respuesta) return falla(r.respuesta);
  const m = new Map<string, EventoFila>();
  for (const x of r.data) if (x.deshace_evento_id) m.set(x.deshace_evento_id, x);
  return listo(m);
}

/**
 * Unos eventos en la API (la página de la lista y la respuesta del deshacer): cuenta y Δ de sus cambios (I4), quién los deshizo, el evento que deshace
 * cada deshacer de E2 y los nombres de su línea.
 */
async function armarEventosApi(d: Db, p: ProyeccionDb, eventos: readonly EventoFila[]): Promise<Salida<EventoApi[]>> {
  const idsOriginales = [...new Set(eventos.map((e) => e.deshace_evento_id).filter((x): x is string => x !== null))];
  const [cambiosR, deshechosR, originalesR] = await Promise.all([
    cambiosDeEventos(d, eventos.filter((e) => !esDeLote(e)).map((e) => e.id)),
    deshaceresPorEvento(d, eventos),
    leerEventosPorId(d, idsOriginales),
  ]);
  if (cambiosR.respuesta) return falla(cambiosR.respuesta);
  if (deshechosR.respuesta) return falla(deshechosR.respuesta);
  if (originalesR.respuesta) return falla(originalesR.respuesta);
  const originales = new Map(originalesR.data.map((e) => [e.id, e]));
  const nombresR = await nombresPara(d, p, [...eventos, ...originalesR.data]);
  if (nombresR.respuesta) return falla(nombresR.respuesta);
  const porEvento = resumenCambiosPorEvento(cambiosR.data);
  const viva = esViva(p);
  return listo(
    eventos.map((e) =>
      aEventoApi(e, {
        viva,
        nombres: nombresR.data,
        resumen: porEvento.get(e.id) ?? null,
        deshecho: deshechosR.data.get(e.id) ?? null,
        deshace: e.deshace_evento_id ? (originales.get(e.deshace_evento_id) ?? null) : null,
      })
    )
  );
}

/** E2b: unos eventos (por id) de la proyección `p` en la API, en el orden de `ids` (la respuesta del deshacer: el nuevo y el deshecho). */
export async function eventosApi(d: Db, p: ProyeccionDb, ids: readonly string[]): Promise<Salida<EventoApi[]>> {
  const r = await leerEventosPorId(d, ids);
  if (r.respuesta) return falla(r.respuesta);
  const porId = new Map(r.data.filter((e) => e.proyeccion_id === p.id).map((e) => [e.id, e]));
  const lista = ids.map((id) => porId.get(id)).filter((e): e is EventoFila => e !== undefined);
  return armarEventosApi(d, p, lista);
}

/**
 * `GET …/[id]/eventos`: página de 50 del más nuevo al más viejo. `400` con un cursor que no casa con `CURSOR_EVENTOS`; `404` si la proyección no existe.
 * Los lotes y los deshacer de lote toman `cambios` de su resumen y `delta_por_anio = null` (I4); el resto suma `proyeccion_cambios` con `leerTodo`.
 */
export async function listarEventos(d: Db, id: string, q: EventosQuery): Promise<Salida<ListaEventosApi>> {
  const cursor = q.cursor !== undefined ? leerCursorEventos(q.cursor) : null;
  if (q.cursor !== undefined && cursor === null) return fallaMensaje(MENSAJE_CURSOR, 400);
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  const f = filtroEventos({ grupo: q.grupo, tipo: q.tipo, cursor });
  const leidos = await leerPaginaEventos(d, id, { ...f, desde: q.desde ? instanteDesde(q.desde) : null, limite: TAMANO_PAGINA_EVENTOS + 1 });
  if (leidos.respuesta) return falla(leidos.respuesta);
  const pagina = leidos.data.slice(0, TAMANO_PAGINA_EVENTOS);
  const eventos = await armarEventosApi(d, p, pagina);
  if (eventos.respuesta) return falla(eventos.respuesta);
  const ultima = pagina[pagina.length - 1];
  return listo({
    eventos: eventos.data,
    siguiente: leidos.data.length > TAMANO_PAGINA_EVENTOS && ultima ? cursorDeEvento(ultima) : null,
    viva: esViva(p),
  });
}

const COLUMNAS_CAMBIO = "id, evento_id, objetivo, fila_anio_id, proyeccion_tienda_id, anio, created_at, antes, despues";

/** Los cambios más nuevos de unos registros (de fila o de total de tienda), `created_at desc, id desc`, hasta `limite`. */
async function cambiosDe(d: Db, columna: "fila_anio_id" | "proyeccion_tienda_id", ids: readonly string[], limite: number): Promise<Salida<CambioFila[]>> {
  if (ids.length === 0) return listo([]);
  const { data, error } = await d
    .from("proyeccion_cambios")
    .select(COLUMNAS_CAMBIO)
    .in(columna, [...ids])
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limite);
  if (error) return fallaDb(error, "proyección: leer el historial de la fila");
  return listo([...(data ?? [])].sort(ordenCambios));
}

type FilaHistorial = { id: string; proyeccion_id: string; clave: string; tienda_id: string | null; proyeccion_fila_anios: { id: string; anio: number }[] };

/**
 * `GET …/[id]/filas/[filaId]/historial`: los cambios de los registros de la fila (los dos años, hasta 100), en una fila de tienda los del total de su
 * tienda (mismos años, hasta 50) y cómo estaba la fila en las fotos del año (las 6 referencias más recientes y las manuales; «no estaba» si la foto no
 * tiene esa clave). `404` si la proyección o la fila no existen (o la fila es de otra proyección). Nunca recalcula (R20).
 */
export async function historialDeFila(d: Db, id: string, filaId: string): Promise<Salida<HistorialFilaApi>> {
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  const filaR = await leerFilaConRegistrosDb(d, id, filaId);
  if (filaR.error) return fallaDb(filaR.error, "proyección: leer la fila");
  if (!filaR.data) return fallaMensaje(MENSAJE_FILA, 404);
  const fila = filaR.data as unknown as FilaHistorial;
  const anios = [...new Set(fila.proyeccion_fila_anios.map((a) => a.anio))];

  let totalesTienda: string[] = [];
  let tienda: { id: string; codigo: string } | null = null;
  if (fila.tienda_id !== null) {
    const [tot, cod] = await Promise.all([
      leerIdsTotalesTiendaDb(d, id, fila.tienda_id, anios),
      d.from("tiendas").select("id, codigo").eq("id", fila.tienda_id).maybeSingle(),
    ]);
    if (tot.error) return fallaDb(tot.error, "proyección: leer el total de la tienda");
    if (cod.error) return fallaDb(cod.error, "proyección: leer la tienda");
    totalesTienda = tot.data.map((t) => t.id);
    tienda = { id: fila.tienda_id, codigo: cod.data?.codigo ?? codigosDeTiendas(p).get(fila.tienda_id) ?? fila.tienda_id.slice(0, 8) };
  }

  const [deFila, deTienda, cat, refs, manuales] = await Promise.all([
    cambiosDe(
      d,
      "fila_anio_id",
      fila.proyeccion_fila_anios.map((a) => a.id),
      MAX_CAMBIOS_FILA
    ),
    cambiosDe(d, "proyeccion_tienda_id", totalesTienda, MAX_CAMBIOS_TIENDA),
    cargarCatalogo(d),
    leerReferenciasDeAnio(d, p.anio_en_curso),
    leerFotosManualesBreveDb(d, p.anio_en_curso, MAX_FOTOS_MANUALES),
  ]);
  if (deFila.respuesta) return falla(deFila.respuesta);
  if (deTienda.respuesta) return falla(deTienda.respuesta);
  if (cat.respuesta) return falla(cat.respuesta);
  if (refs.respuesta) return falla(refs.respuesta);
  if (manuales.error) return fallaDb(manuales.error, "proyección: leer las fotos manuales");

  // Los eventos de los cambios: tipo, quién y si se pueden deshacer (a nivel de evento, con quién los deshizo).
  const eventoIds = [...new Set([...deFila.data, ...deTienda.data].map((c) => c.evento_id).filter((x): x is string => x !== null))];
  const evR = await leerEventosPorId(d, eventoIds);
  if (evR.respuesta) return falla(evR.respuesta);
  const deshechosR = await deshaceresPorEvento(d, evR.data);
  if (deshechosR.respuesta) return falla(deshechosR.respuesta);
  const viva = esViva(p);
  const eventos = new Map(evR.data.map((e) => [e.id, e]));
  const eventoDe = (c: CambioFila): CambioApi["evento"] => {
    const e = c.evento_id ? eventos.get(c.evento_id) : undefined;
    if (!e) return null;
    const x = deshechosR.data.get(e.id);
    // `cambios: 1`: el evento dejó al menos este cambio (no hace falta contarlos para decidir a nivel de evento).
    const dz = deshacibleEvento(e, { viva, deshecho: x ? { usuario_nombre: nombreDeQuien(x), created_at: x.created_at } : null, cambios: 1, deshacerDisponible: DESHACER_DISPONIBLE });
    return { id: e.id, tipo: esTipoEvento(e.tipo) ? e.tipo : "parametros", usuario_nombre: nombreDeQuien(e), deshacible: dz.deshacible, es_rehacer: dz.es_rehacer };
  };
  const aApi = (lista: readonly CambioFila[]): CambioApi[] => {
    const ultimos = marcarUltimos(lista);
    return lista.map((c) => aCambioApi(c, eventoDe(c), ultimos.get(c.id) ?? false));
  };

  // «En las fotos»: la fila por su clave en cada foto, con una sola consulta.
  const fotoIds = fotosParaHistorial(refs.data, manuales.data);
  const fotos = await leerProyeccionesBreveDb(d, fotoIds);
  if (fotos.error) return fallaDb(fotos.error, "proyección: leer las fotos");
  const enFotosR = await leerClaveEnProyeccionesDb(d, fotoIds, fila.clave);
  if (enFotosR.error) return fallaDb(enFotosR.error, "proyección: leer la fila en las fotos");
  const enFotos: FilaEnFoto[] = enFotosR.data;

  return listo({
    fila: { id: fila.id, clave: fila.clave, nombre: nombreDeFilaPorClave(fila.clave, cat.data.catalogo).nombre, tienda },
    cambios: aApi(deFila.data),
    cambios_tienda: aApi(deTienda.data),
    en_fotos: armarEnFotos(fotos.data, refs.data, enFotos, tipoFotoDe),
  });
}

/** Las rutas: los datos con `supabaseAdmin()`. */
export const leerEventos = (id: string, q: EventosQuery): Promise<Salida<ListaEventosApi>> => listarEventos(supabaseAdmin(), id, q);
export const leerHistorialFila = (id: string, filaId: string): Promise<Salida<HistorialFilaApi>> => historialDeFila(supabaseAdmin(), id, filaId);
