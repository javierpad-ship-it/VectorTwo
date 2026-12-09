import type { PostgrestError } from "@supabase/supabase-js";
import { esRol, puedeEditarMaestros, type RolPlanificacion } from "@/lib/auth/roles";
import { leerCargasPublicadas } from "@/lib/curvas/consultas";
import { hastaPorDefecto } from "@/lib/curvas/anios";
import { leerTodo } from "@/lib/arbol/consultas";
import { hoyLima } from "@/lib/tiendas/estado";
import type { Json, Tables, TablesInsert } from "@/lib/supabase/database.types";
import { leerCerradaDeAnio, leerFotosDb, leerProyeccionDb, leerVivaDb, listarProyeccionesDb, type ProyeccionDb } from "./consultas";
import { aProyeccionApi, falla, fallaDb, fallaMensaje, fallaRegla, listo, sello, type Db, type Salida } from "./servicio-base";
import { calculoEnCurso } from "./reglas";
import {
  comoResultadoFoto,
  elegirProyeccionDeCompras,
  MENSAJES_VIVA,
  mensajeSinProyeccion,
  rechazoDeFoto,
  tipoFotoDe,
  totalesDeResumen,
  type Cubre,
  type FuenteCompras,
  type MotivoFoto,
} from "./viva-reglas";
import type { FotoApi, ListaFotosApi } from "./tipos-viva";
import type { EventoFila } from "./historial-reglas";

/**
 * 07k §3.1: el servicio ÚNICO que dice qué proyección lee Compras (la viva o, con un cálculo en curso o incompleto, su foto de referencia; sin
 * viva, la cerrada de hoy), las fotos (mensual, manual) y los eventos. Solo servidor: recibe el cliente `supabaseAdmin()` de quien llama. La
 * regla en sí es pura (`viva-reglas.ts`). Ningún otro archivo llama a `leerCerradaDeAnio` para elegir la proyección de Compras (R13).
 */

export type ProyeccionDeCompras = {
  /** La que se lee. */
  proyeccion: ProyeccionDb;
  fuente: FuenteCompras;
  motivo_foto: MotivoFoto;
  viva: ProyeccionDb | null;
  /** La de `(año de la viva, k')`; si falta, `null` y la viva vale como tal (R6). */
  foto_referencia: ProyeccionDb | null;
  cubre: Cubre;
  /** `proyeccion_revision` de la viva (0 si nunca se escribió); `null` sin viva. */
  revision: number | null;
  revision_at: string | null;
  k_prima: string | null;
};

/** Quién toma una foto o firma un evento. Las automáticas van con `rol = 'sistema'` y nombre «Automática». */
export type ActorViva = { id: string | null; nombre: string | null; rol: RolPlanificacion | "sistema" };

export const ACTOR_SISTEMA: ActorViva = { id: null, nombre: "Automática", rol: "sistema" };

/** Del rol de la sesión (`requirePlanner`/`requireAdmin`) al de los eventos: el comprador nunca escribe en la proyección. */
export function rolDeEvento(rol: string | null | undefined): ActorViva["rol"] {
  return esRol(rol) && puedeEditarMaestros(rol) ? rol : "sistema";
}

// ─── Lecturas ───

/** La viva (a lo sumo una); `null` antes del paso de los datos. */
export async function leerViva(d: Db): Promise<Salida<ProyeccionDb | null>> {
  const { data, error } = await leerVivaDb(d);
  if (error) return fallaDb(error, "proyección: leer la viva");
  return listo(data ?? null);
}

/** `proyeccion_revision` de una proyección: `revision` (0 si nunca se escribió) y cuándo cambió. */
export async function leerRevision(d: Db, proyeccionId: string): Promise<Salida<{ revision: number; cambiada_at: string | null }>> {
  const { data, error } = await d.from("proyeccion_revision").select("revision, cambiada_at").eq("proyeccion_id", proyeccionId).maybeSingle();
  if (error) return fallaDb(error, "proyección: leer la revisión");
  return listo({ revision: data ? Number(data.revision) : 0, cambiada_at: data?.cambiada_at ?? null });
}

/** `k'`: el último mes publicado y terminado en Lima (`aaaa-mm`), o `null`. La misma regla que `flujo_k_prima()`. */
export async function leerKPrima(d: Db): Promise<Salida<string | null>> {
  const cargas = await leerCargasPublicadas(d);
  if (cargas.error) return fallaDb(cargas.error, "proyección: leer los meses publicados");
  return listo(hastaPorDefecto(Object.keys(cargas.data), hoyLima()));
}

/** La foto de referencia activa de `(anio, periodo)` (`periodo` = `aaaa-mm`), con su fila de `proyecciones`; `null` si no hay. */
export async function leerFotoReferencia(d: Db, anio: number, periodo: string): Promise<Salida<ProyeccionDb | null>> {
  const ref = await d
    .from("proyeccion_fotos_referencia")
    .select("foto_id")
    .eq("anio_en_curso", anio)
    .eq("periodo", `${periodo}-01`)
    .eq("activo", true)
    .maybeSingle();
  if (ref.error) return fallaDb(ref.error, "proyección: leer la foto de referencia");
  if (!ref.data) return listo(null);
  const foto = await leerProyeccionDb(d, ref.data.foto_id);
  if (foto.error) return fallaDb(foto.error, "proyección: leer la foto de referencia");
  return listo(foto.data ?? null);
}

/** Las cerradas de un año y del anterior, de la más reciente a la más antigua (modo de transición: la regla de hoy). */
async function cerradasQueCubren(d: Db, anio: number): Promise<Salida<ProyeccionDb[]>> {
  const salida: ProyeccionDb[] = [];
  for (const a of [anio, anio - 1]) {
    const r = await leerCerradaDeAnio(d, a);
    if (r.error) return fallaDb(r.error, "proyección: leer la cerrada");
    if (r.data) salida.push(r.data);
  }
  return listo(salida);
}

/**
 * §3.1: la proyección que lee Compras para el año `anio` (el de `k'+1`): la viva; con un cálculo en curso o incompleto, su foto de referencia de
 * `k'` (R14; sin ella, la viva: R6); sin viva, la cerrada que cubre el año (modo de transición). `404 sin_proyeccion` si ninguna cubre el año.
 */
export async function proyeccionDeCompras(d: Db, anio: number): Promise<Salida<ProyeccionDeCompras>> {
  const vivaR = await leerViva(d);
  if (vivaR.respuesta) return falla(vivaR.respuesta);
  const viva = vivaR.data;
  let foto: ProyeccionDb | null = null;
  let revision: { revision: number; cambiada_at: string | null } | null = null;
  let kPrima: string | null = null;
  let cerradas: ProyeccionDb[] = [];
  if (viva) {
    const [k, rev] = await Promise.all([leerKPrima(d), leerRevision(d, viva.id)]);
    if (k.respuesta) return falla(k.respuesta);
    if (rev.respuesta) return falla(rev.respuesta);
    kPrima = k.data;
    revision = rev.data;
    if (kPrima !== null) {
      const f = await leerFotoReferencia(d, viva.anio_en_curso, kPrima);
      if (f.respuesta) return falla(f.respuesta);
      foto = f.data;
    }
  } else {
    const c = await cerradasQueCubren(d, anio);
    if (c.respuesta) return falla(c.respuesta);
    cerradas = c.data;
  }
  const eleccion = elegirProyeccionDeCompras({
    anio,
    viva: viva ? { ...viva, calculando: calculoEnCurso(viva.calculando_desde, sello()), calculo_incompleto: viva.calculo_incompleto === true } : null,
    fotoReferencia: foto,
    cerradas,
  });
  if (!eleccion) return fallaMensaje(mensajeSinProyeccion(viva, anio), 404, "sin_proyeccion");
  return listo({
    proyeccion: eleccion.proyeccion,
    fuente: eleccion.fuente,
    motivo_foto: eleccion.motivo_foto,
    viva,
    foto_referencia: foto,
    cubre: eleccion.cubre,
    revision: revision?.revision ?? null,
    revision_at: revision?.cambiada_at ?? null,
    k_prima: kPrima,
  });
}

// ─── Fotos ───

function fallaFoto(e: PostgrestError, contexto: string): Salida<never> {
  const r = rechazoDeFoto(e.code);
  return r ? fallaRegla(r) : fallaDb(e, contexto);
}

/**
 * §3.1, `asegurarFotoReferencia`: la foto de referencia de `(año de la viva, k')` (mensual): la copia, la reutiliza si la huella no cambió o la
 * devuelve si ya existe (`repetida`). Sin viva o sin meses publicados no hace nada (`foto_id = null`). La llaman M5 al publicar, `calcular` y
 * «Avanzar el corte» antes de tomar el candado (R11) y 07i antes de guardar una revisión.
 */
export async function asegurarFotoReferencia(d: Db, actor: ActorViva | null): Promise<Salida<{ foto_id: string | null; tomada: boolean; reutilizada: boolean }>> {
  const vivaR = await leerViva(d);
  if (vivaR.respuesta) return falla(vivaR.respuesta);
  if (!vivaR.data) return listo({ foto_id: null, tomada: false, reutilizada: false });
  const k = await leerKPrima(d);
  if (k.respuesta) return falla(k.respuesta);
  if (k.data === null) return listo({ foto_id: null, tomada: false, reutilizada: false });
  const quien = actor ?? ACTOR_SISTEMA;
  const p: Record<string, Json> = {
    proyeccion_id: vivaR.data.id,
    motivo: "mensual",
    anio: vivaR.data.anio_en_curso,
    periodo: `${k.data}-01`,
    usuario_nombre: quien.nombre ?? "Automática",
    rol: quien.rol,
  };
  if (quien.id) p.perfil_id = quien.id;
  const { data, error } = await d.rpc("tomar_foto_proyeccion", { p });
  if (error) return fallaFoto(error, "proyección: tomar la foto de referencia");
  const r = comoResultadoFoto(data);
  if (!r) return fallaMensaje("No se pudo tomar la foto de referencia. Vuelve a intentarlo.", 500);
  return listo({ foto_id: r.foto_id, tomada: !r.repetida && !r.reutilizada, reutilizada: r.reutilizada });
}

/** «Guardar foto» (manual, con nombre): copia siempre. `409 sin_viva`, `409 calculo_en_curso`, `409 nombre_repetido`. */
export async function tomarFotoManual(d: Db, cuerpo: { nombre: string; nota?: string | null }, actor: ActorViva): Promise<Salida<FotoApi>> {
  const vivaR = await leerViva(d);
  if (vivaR.respuesta) return falla(vivaR.respuesta);
  if (!vivaR.data) return fallaMensaje(MENSAJES_VIVA.sin_viva, 409, "sin_viva");
  const p: Record<string, Json> = {
    proyeccion_id: vivaR.data.id,
    motivo: "manual",
    nombre: cuerpo.nombre.trim(),
    usuario_nombre: actor.nombre ?? "Usuario",
    rol: actor.rol,
  };
  if (cuerpo.nota) p.nota = cuerpo.nota;
  if (actor.id) p.perfil_id = actor.id;
  const { data, error } = await d.rpc("tomar_foto_proyeccion", { p });
  if (error) return fallaFoto(error, "proyección: guardar la foto");
  const r = comoResultadoFoto(data);
  if (!r) return fallaMensaje("No se pudo guardar la foto. Vuelve a intentarlo.", 500);
  const foto = await leerProyeccionDb(d, r.foto_id);
  if (foto.error) return fallaDb(foto.error, "proyección: leer la foto");
  if (!foto.data) return fallaMensaje("No se pudo leer la foto recién guardada. Recarga.", 500);
  return listo(aFotoApi(foto.data, []));
}

type ReferenciaDb = Pick<Tables<"proyeccion_fotos_referencia">, "foto_id" | "periodo" | "anio_en_curso">;

/** Una foto en la API (los meses de los que es referencia y sus totales por año del `resumen`). */
export function aFotoApi(p: ProyeccionDb, referencias: readonly ReferenciaDb[]): FotoApi {
  return {
    id: p.id,
    nombre: p.nombre,
    motivo: tipoFotoDe(p.foto_motivo) ?? "manual",
    motivo_db: p.foto_motivo ?? "",
    meses_referencia: referencias
      .filter((r) => r.foto_id === p.id)
      .map((r) => r.periodo.slice(0, 7))
      .sort(),
    foto_tomada_at: p.foto_tomada_at ?? p.created_at,
    foto_por_nombre: p.foto_por_nombre ?? "Automática",
    hasta_periodo: p.hasta_periodo.slice(0, 7),
    anio_en_curso: p.anio_en_curso,
    nota: p.nota,
    totales: [...totalesDeResumen(p.resumen)].sort(([a], [b]) => a - b).map(([anio, total]) => ({ anio, total: Math.round(total) })),
  };
}

export const TAMANO_PAGINA_FOTOS = 50;

/**
 * Cursor de la lista de fotos: `foto_tomada_at|id` de la última de la página.
 *
 * SEGURIDAD: NO relajar esta expresión. Sus dos partes se interpolan tal cual dentro del filtro `.or()` de PostgREST (`leerFotosDb`), que no las
 * escapa: una coma, un paréntesis, un punto o un espacio de más permitirían inyectar condiciones al filtro (p. ej. leer filas que no son fotos).
 * Solo dígitos, `-`, `:`, `.`, `T`, `Z`, `+` en la fecha y hexadecimal con guiones en el id; ancla `^…$` obligatoria.
 */
const CURSOR = /^(\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)\|([0-9a-f-]{36})$/i;

/**
 * `GET /api/proyeccion/fotos`: las fotos (las más recientes primero, de a `TAMANO_PAGINA_FOTOS`), con sus meses de referencia, y en la primera
 * página el «Archivo anterior» (archivadas y cerradas sin `foto_motivo`). Filtros: año y tipo (`mensual` incluye `cerrada_anterior`).
 */
export async function listarFotos(d: Db, q: { anio?: number; motivo?: string; cursor?: string }): Promise<Salida<ListaFotosApi>> {
  const m = q.cursor ? CURSOR.exec(q.cursor) : null;
  if (q.cursor && !m) return fallaMensaje("El cursor de la lista de fotos no es válido: vuelve a cargar.", 400);
  const motivos = q.motivo === "mensual" ? ["mensual", "cerrada_anterior"] : q.motivo !== undefined ? [q.motivo] : undefined;
  const fotos = await leerFotosDb(d, { anio: q.anio, motivos, despuesDe: m ? { tomada: m[1], id: m[2] } : undefined, limite: TAMANO_PAGINA_FOTOS + 1 });
  if (fotos.error) return fallaDb(fotos.error, "proyección: leer las fotos");
  const pagina = (fotos.data ?? []).slice(0, TAMANO_PAGINA_FOTOS);
  const ids = pagina.map((f) => f.id);
  let referencias: ReferenciaDb[] = [];
  if (ids.length > 0) {
    const refs = await d.from("proyeccion_fotos_referencia").select("foto_id, periodo, anio_en_curso").in("foto_id", ids).eq("activo", true).order("periodo").limit(1000);
    if (refs.error) return fallaDb(refs.error, "proyección: leer las referencias de las fotos");
    referencias = refs.data ?? [];
  }
  let archivadas: ListaFotosApi["archivadas"] = [];
  if (!m) {
    const todas = await listarProyeccionesDb(d);
    if (todas.error) return fallaDb(todas.error, "proyección: leer el archivo anterior");
    const ahora = sello();
    archivadas = todas.data
      .filter((p) => !p.foto_motivo && p.estado !== "en_trabajo" && (q.anio === undefined || p.anio_en_curso === q.anio))
      .map((p) => aProyeccionApi(p, [], ahora));
  }
  const ultima = pagina[pagina.length - 1];
  const hayMas = (fotos.data ?? []).length > TAMANO_PAGINA_FOTOS;
  return listo({
    fotos: pagina.map((f) => aFotoApi(f, referencias)),
    archivadas,
    siguiente: hayMas && ultima ? `${ultima.foto_tomada_at ?? ultima.created_at}|${ultima.id}` : null,
  });
}

// ─── Eventos (§2.4) ───

export type TipoEvento =
  | "decision"
  | "decision_tienda"
  | "ia"
  | "aplicar_curva"
  | "parametros"
  | "recalcular"
  | "avanzar_corte"
  | "lote_aprobacion"
  | "lote_cola_larga"
  | "lote_mesa"
  | "deshacer";

export type NuevoEvento = {
  proyeccionId: string;
  tipo: TipoEvento;
  actor: ActorViva;
  resumen?: Record<string, unknown>;
  nota?: string | null;
  loteId?: string | null;
};

/** Tope del `resumen` del evento (`check` de 16 KB): lo que pase se recorta a sus claves de primer nivel con valores simples. */
const MAX_RESUMEN = 12_000;

function resumenAcotado(r: Record<string, unknown>): Json {
  const texto = JSON.stringify(r);
  if (texto.length <= MAX_RESUMEN) return JSON.parse(texto) as Json;
  const simple: Record<string, Json> = { recortado: true };
  for (const [k, v] of Object.entries(r)) if (v === null || ["string", "number", "boolean"].includes(typeof v)) simple[k] = v as Json;
  return simple;
}

/**
 * Inserta el evento de un acto sobre una proyección EN TRABAJO y devuelve su id, que la escritura pasa como `evento_id` (R8). Sobre otra
 * proyección (una foto o una archivada) no inserta nada (`null`): la escritura la va a rechazar igual. Se inserta justo antes de escribir; si la
 * escritura falla después, el evento queda (es inofensivo: no tiene cambios ligados).
 */
export async function registrarEvento(d: Db, e: NuevoEvento, p?: Pick<ProyeccionDb, "estado" | "foto_motivo">): Promise<Salida<string | null>> {
  if (p && (p.estado !== "en_trabajo" || p.foto_motivo)) return listo(null);
  const fila: TablesInsert<"proyeccion_eventos"> = {
    proyeccion_id: e.proyeccionId,
    tipo: e.tipo,
    resumen: resumenAcotado(e.resumen ?? {}),
    nota: e.nota ?? null,
    perfil_id: e.actor.id,
    usuario_nombre: (e.actor.nombre ?? "").trim() || "Usuario",
    rol: e.actor.rol,
    ...(e.loteId ? { lote_id: e.loteId } : {}),
  };
  const { data, error } = await d.from("proyeccion_eventos").insert(fila).select("id").single();
  if (error) return fallaDb(error, "proyección: registrar el evento");
  return listo(data?.id ?? null);
}

/** El último evento de una proyección (para la cabecera de la viva). */
export async function leerUltimoEvento(d: Db, proyeccionId: string): Promise<Salida<{ tipo: string; usuario_nombre: string; created_at: string } | null>> {
  const { data, error } = await d
    .from("proyeccion_eventos")
    .select("tipo, usuario_nombre, created_at")
    .eq("proyeccion_id", proyeccionId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1);
  if (error) return fallaDb(error, "proyección: leer el último evento");
  return listo(data && data.length > 0 ? data[0] : null);
}

/**
 * 07k E3: los eventos `cambio_de_anio` de una proyección (herencias y pase), del más nuevo al más viejo. Pocos: uno por vista previa del cambio de
 * año. Aquí y no en `consultas.ts`: `proyeccion_eventos` se toca solo desde este archivo.
 */
export async function leerEventosCambioDeAnio(d: Db, proyeccionId: string): Promise<Salida<{ id: string; resumen: Json; created_at: string }[]>> {
  const { data, error } = await d
    .from("proyeccion_eventos")
    .select("id, resumen, created_at")
    .eq("proyeccion_id", proyeccionId)
    .eq("tipo", "cambio_de_anio")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(50);
  if (error) return fallaDb(error, "proyección: leer las herencias del cambio de año");
  return listo(data ?? []);
}

/** Todas las referencias activas de un año (para Seguimiento y la lista de fotos). Pocas filas (una por mes publicado). */
export async function leerReferenciasDeAnio(d: Db, anio: number): Promise<Salida<ReferenciaDb[]>> {
  const r = await leerTodo<ReferenciaDb>((desde, hasta) =>
    d.from("proyeccion_fotos_referencia").select("foto_id, periodo, anio_en_curso").eq("anio_en_curso", anio).eq("activo", true).order("periodo").order("id").range(desde, hasta)
  );
  if (r.error) return fallaDb(r.error, "proyección: leer las referencias del año");
  return listo(r.data);
}

// ─── E2a: lecturas del Historial (aquí y no en `servicio-historial.ts`: `proyeccion_eventos` se toca solo desde este archivo) ───

/** Las columnas de un evento que leen la lista y el historial de fila (sin `updated_at`, `activo` ni `perfil_id`). */
const COLUMNAS_EVENTO = "id, proyeccion_id, tipo, lote_id, deshace_evento_id, foto_id, resumen, nota, usuario_nombre, rol, created_at";

/**
 * Una página de eventos de una proyección, del más nuevo al más viejo (`created_at desc, id desc`), con el filtro que arma `filtroEventos`
 * (`historial-reglas.ts`): los tipos (`in`), `lote_id is null` y UN SOLO `.or()` (M5: el grupo `lotes` y el cursor van juntos en una rama). `desde` es un
 * instante ISO (`created_at >=`). El `.or()` lleva el cursor interpolado sin escapar: llega validado por `CURSOR_EVENTOS`, que no se relaja.
 */
export async function leerPaginaEventos(
  d: Db,
  proyeccionId: string,
  f: { tipos: readonly string[] | null; loteNulo: boolean; or: string | null; desde: string | null; limite: number }
): Promise<Salida<EventoFila[]>> {
  let c = d.from("proyeccion_eventos").select(COLUMNAS_EVENTO).eq("proyeccion_id", proyeccionId);
  if (f.tipos) c = c.in("tipo", [...f.tipos]);
  if (f.loteNulo) c = c.is("lote_id", null);
  if (f.desde) c = c.gte("created_at", f.desde);
  if (f.or) c = c.or(f.or);
  const { data, error } = await c.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(f.limite);
  if (error) return fallaDb(error, "proyección: leer los eventos");
  return listo(data ?? []);
}

/** E2b: un evento con su autor (`perfil_id`): la idempotencia del deshacer compara autor y huella (I3). */
export type EventoConAutor = EventoFila & { perfil_id: string | null };
const COLUMNAS_EVENTO_AUTOR = `${COLUMNAS_EVENTO}, perfil_id`;

/** E2b: un evento por id (el que se deshace), de cualquier proyección; `null` si no existe. */
export async function leerEventoConAutor(d: Db, id: string): Promise<Salida<EventoConAutor | null>> {
  const { data, error } = await d.from("proyeccion_eventos").select(COLUMNAS_EVENTO_AUTOR).eq("id", id).maybeSingle();
  if (error) return fallaDb(error, "proyección: leer el evento");
  return listo(data ?? null);
}

/**
 * E2b: los deshacer de E2 de unos eventos (por `deshace_evento_id`; el índice único deja a lo sumo uno por evento). Lo usan el deshacer (¿ya está
 * deshecho?) y el Historial (`deshecho_por`). Tandas de 100 ids (la página del Historial es de 50).
 */
export async function leerDeshaceresDe(d: Db, ids: readonly string[]): Promise<Salida<EventoConAutor[]>> {
  const salida: EventoConAutor[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const tanda = ids.slice(i, i + 100);
    const { data, error } = await d.from("proyeccion_eventos").select(COLUMNAS_EVENTO_AUTOR).in("deshace_evento_id", tanda).order("id").limit(1000);
    if (error) return fallaDb(error, "proyección: leer los deshacer de los eventos");
    salida.push(...(data ?? []));
  }
  return listo(salida);
}

/** Unos eventos por id (los de los cambios del historial de una fila; a lo sumo 150), de cualquier proyección. */
export async function leerEventosPorId(d: Db, ids: readonly string[]): Promise<Salida<EventoFila[]>> {
  if (ids.length === 0) return listo([]);
  const { data, error } = await d.from("proyeccion_eventos").select(COLUMNAS_EVENTO).in("id", [...ids]).order("id").limit(1000);
  if (error) return fallaDb(error, "proyección: leer los eventos de los cambios");
  return listo(data ?? []);
}
