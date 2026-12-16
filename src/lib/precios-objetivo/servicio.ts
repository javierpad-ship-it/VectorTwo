import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/supabase/database.types";
import { error, errorConCodigo, errorConDetalle } from "@/lib/api/respuestas";
import type { Rol } from "@/lib/auth/roles";
import { falla, fallaDb, fallaMensaje, listo, type Salida } from "@/lib/proyeccion/servicio-base";
import {
  contarProveedoresSinPais,
  leerCatalogos,
  leerDefiniciones,
  leerEventos,
  leerParametrosVigente,
  leerVersionesParametros,
  paresDelPlan,
  type PlanDePrecios,
  rpcGuardarParametros,
  rpcGuardarPrecio,
  rpcImportarPrecios,
  rpcQuitarPrecio,
  type ActorPrecios,
} from "./consultas";
import { armarCursorHistorial, type GuardarParametrosCuerpo, type GuardarPrecioObjetivoCuerpo, type HistorialQuery, type ImportarPreciosObjetivoCuerpo } from "./esquemas";
import { planificarImportacion } from "./importar";
import {
  aDefinicionApi,
  aEventoApi,
  aParametrosApi,
  armarTabla,
  avisoParametros,
  errorDeMotivo,
  leerRespuestaGuardar,
  leerRespuestaImportar,
  leerRespuestaParametros,
  leerRespuestaQuitar,
  type RechazoRpc,
} from "./reglas";
import type {
  GuardarParametrosApi,
  GuardarPrecioObjetivoApi,
  HistorialPreciosApi,
  ParametrosPreciosApi,
  ParametrosTeoricosApi,
  QuitarPrecioObjetivoApi,
  ReporteImportacionPreciosApi,
  TablaPreciosObjetivoApi,
} from "./tipos-api";
import { sanearMensajeDb } from "@/lib/api/errores-db";

/**
 * Servicio de M15 · Precios objetivo (solo servidor; docs/modulos/15-precios-objetivo.md, §3). Los handlers abren el cliente con
 * `supabaseAdmin()` y lo pasan; aquí se lee con `consultas.ts`, se decide con `reglas.ts` / `importar.ts` y se escribe SOLO con las cuatro
 * funciones de la `0052` (R19). Devuelve `{ data, respuesta }` como los servicios de M12 y M13. Ningún error lleva texto crudo de la base:
 * los de PostgREST pasan por `traducirErrorDb` y los `motivo` de las funciones por `errorDeMotivo`.
 */

type Db = SupabaseClient<Database>;

export const PRECIO_NO_ENCONTRADO = "Precio objetivo no encontrado.";
export const MENSAJE_SIN_PARAMETROS = "Faltan los parámetros teóricos: avisa al administrador.";
export const MENSAJE_ARCHIVO_CON_ERRORES = "El archivo tiene errores: corrígelos y vuelve a previsualizar. No se importó nada.";
export const MENSAJE_COMBINACION_NO_VIGENTE_IMPORTAR = "Alguna combinación dejó de estar vigente desde la vista previa. Vuelve a previsualizar.";

/** `p_actor` desde el perfil del guard. */
export function actorDe(perfil: Pick<Tables<"perfiles">, "id" | "nombre" | "email">, rol: Rol): ActorPrecios {
  return { perfil_id: perfil.id, usuario_nombre: (perfil.nombre ?? "").trim() || perfil.email, rol };
}

/** Respuesta de un rechazo de función: `409`/`404` con `codigo` (y `claves` si las trae); un motivo desconocido es un `500` genérico. */
function fallaMotivo(r: RechazoRpc, contexto: string, mensajes: Partial<Record<string, string>> = {}): Salida<never> {
  const e = errorDeMotivo(r.motivo);
  if (e.status >= 500) {
    console.error(`[precios objetivo] ${contexto}: respuesta inesperada de la función`, { motivo: typeof r.motivo === "string" ? r.motivo : null });
    return falla(error(e.mensaje, 500));
  }
  const mensaje = mensajes[e.codigo] ?? e.mensaje;
  return falla(r.claves.length > 0 ? errorConDetalle(mensaje, e.status, e.codigo, { claves: r.claves }) : errorConCodigo(mensaje, e.status, e.codigo));
}

async function vigente(d: Db, contexto: string): Promise<Salida<ParametrosTeoricosApi>> {
  const r = await leerParametrosVigente(d);
  if (r.error) return fallaDb(r.error, `precios objetivo: ${contexto}`);
  if (!r.data) return fallaMensaje(MENSAJE_SIN_PARAMETROS, 500);
  return listo(aParametrosApi(r.data));
}

// ─── GET /api/precios-objetivo ───

export async function leerTabla(d: Db, hoy: string): Promise<Salida<TablaPreciosObjetivoApi>> {
  const [parametros, catalogos, definiciones, plan] = await Promise.all([
    vigente(d, "leer los parámetros"),
    leerCatalogos(d),
    leerDefiniciones(d),
    planOSinPlan(d, hoy),
  ]);
  if (parametros.respuesta) return parametros;
  if (catalogos.error) return fallaDb(catalogos.error, "precios objetivo: leer los catálogos");
  if (definiciones.error) return fallaDb(definiciones.error, "precios objetivo: leer las definiciones");
  return listo(
    armarTabla({
      parametros: parametros.data,
      ...catalogos.data,
      definiciones: definiciones.data,
      plan: plan.plan,
      paresEnPlan: plan.pares,
    })
  );
}

/**
 * «Del plan» es informativo (R13): si su lectura falla (huella, `buscarCerrada` o las filas de la cerrada), la tabla se degrada a
 * `plan: null` (ningún `en_plan`) en vez de tumbar el GET. El error queda en el log del servidor; al cliente no le llega texto crudo.
 */
async function planOSinPlan(d: Db, hoy: string): Promise<PlanDePrecios> {
  try {
    const r = await paresDelPlan(d, hoy);
    if (!r.respuesta) return r.data;
    console.error(`precios objetivo: no se pudo leer «del plan» (HTTP ${r.respuesta.status}); la tabla sigue sin plan.`);
  } catch (e) {
    console.error("precios objetivo: no se pudo leer «del plan»; la tabla sigue sin plan.", e instanceof Error ? sanearMensajeDb(e.message) : e);
  }
  return { plan: null, pares: new Set() };
}

// ─── POST /api/precios-objetivo ───

export async function guardarPrecio(d: Db, cuerpo: GuardarPrecioObjetivoCuerpo, actor: ActorPrecios): Promise<Salida<GuardarPrecioObjetivoApi>> {
  const r = await rpcGuardarPrecio(
    d,
    cuerpo.genero_mundo_linea_id,
    cuerpo.agrupacion_marca_id,
    cuerpo.revision,
    { pvp_maximo: cuerpo.pvp_maximo, pvp_minimo: cuerpo.pvp_minimo, marcaje: cuerpo.marcaje, nota: cuerpo.nota },
    actor
  );
  if (r.error) return fallaDb(r.error, "precios objetivo: guardar");
  const x = leerRespuestaGuardar(r.data);
  if (!x.ok) return fallaMotivo(x, "guardar");
  let aviso: ParametrosTeoricosApi | null = null;
  if (x.parametros_version !== cuerpo.parametros_version_vista) {
    // Lo escrito ya está escrito: si la relectura falla, se responde igual (sin el aviso) en vez de un error engañoso.
    const v = await vigente(d, "leer los parámetros tras guardar");
    aviso = v.respuesta ? null : avisoParametros(cuerpo.parametros_version_vista, v.data);
  }
  return listo({ accion: x.accion, definicion: aDefinicionApi(x.fila), aviso_parametros: aviso });
}

// ─── POST /api/precios-objetivo/[id]/quitar ───

export async function quitarPrecio(d: Db, id: string, revision: number, actor: ActorPrecios): Promise<Salida<QuitarPrecioObjetivoApi>> {
  const r = await rpcQuitarPrecio(d, id, revision, actor);
  if (r.error) return fallaDb(r.error, "precios objetivo: quitar");
  const x = leerRespuestaQuitar(r.data);
  if (!x.ok) return fallaMotivo(x, "quitar");
  return listo({ definicion: aDefinicionApi(x.fila) });
}

// ─── GET /api/precios-objetivo/historial ───

export async function leerHistorial(d: Db, q: HistorialQuery): Promise<Salida<HistorialPreciosApi>> {
  const r = await leerEventos(d, { precio_objetivo_id: q.precio_objetivo_id, lote_id: q.lote_id }, q.antes, q.limite);
  if (r.error) return fallaDb(r.error, "precios objetivo: leer el historial");
  const pagina = r.data.slice(0, q.limite);
  const ultimo = pagina[pagina.length - 1];
  return listo({
    eventos: pagina.map(aEventoApi),
    siguiente: r.data.length > q.limite && ultimo ? armarCursorHistorial(ultimo) : null,
  });
}

// ─── POST /api/precios-objetivo/importar ───

export async function importarPrecios(d: Db, cuerpo: ImportarPreciosObjetivoCuerpo, actor: ActorPrecios): Promise<Salida<ReporteImportacionPreciosApi>> {
  const [parametros, catalogos, definiciones] = await Promise.all([vigente(d, "leer los parámetros"), leerCatalogos(d), leerDefiniciones(d)]);
  if (parametros.respuesta) return parametros;
  if (catalogos.error) return fallaDb(catalogos.error, "precios objetivo: leer los catálogos");
  if (definiciones.error) return fallaDb(definiciones.error, "precios objetivo: leer las definiciones");

  const plan = planificarImportacion(cuerpo.filas, { ...catalogos.data, definiciones: definiciones.data });
  const reporte: ReporteImportacionPreciosApi = {
    modo: cuerpo.modo,
    huella: plan.huella,
    parametros_version: parametros.data.version,
    resumen: plan.resumen,
    filas: plan.filas,
    aviso_parametros: avisoParametros(cuerpo.parametros_version_vista, parametros.data),
  };
  if (cuerpo.modo === "previsualizar") return listo(reporte);

  // Aplicar (R10 f, g): sin errores y con la misma huella que la vista previa; la función vuelve a comprobar todo bajo candado (R10 h).
  if (plan.resumen.errores > 0) return fallaMensaje(MENSAJE_ARCHIVO_CON_ERRORES, 400);
  if (plan.huella !== cuerpo.huella_previa) return falla(errorConCodigo(errorDeMotivo("precios_cambiaron").mensaje, 409, "precios_cambiaron"));
  if (plan.cambios.length === 0) return listo({ ...reporte, lote_id: null });

  const r = await rpcImportarPrecios(d, plan.cambios, cuerpo.archivo_nombre, actor);
  if (r.error) return fallaDb(r.error, "precios objetivo: importar");
  const x = leerRespuestaImportar(r.data);
  if (!x.ok) return fallaMotivo(x, "importar", { combinacion_no_vigente: MENSAJE_COMBINACION_NO_VIGENTE_IMPORTAR });

  let vigenteAlAplicar = parametros.data;
  if (x.parametros_version !== vigenteAlAplicar.version) {
    const v = await vigente(d, "leer los parámetros tras importar");
    if (!v.respuesta) vigenteAlAplicar = v.data;
  }
  return listo({
    ...reporte,
    parametros_version: x.parametros_version,
    aviso_parametros: avisoParametros(cuerpo.parametros_version_vista, vigenteAlAplicar),
    lote_id: x.lote_id,
  });
}

// ─── /api/precios-objetivo/parametros ───

export async function leerParametros(d: Db): Promise<Salida<ParametrosPreciosApi>> {
  const [versiones, sinPais] = await Promise.all([leerVersionesParametros(d), contarProveedoresSinPais(d)]);
  if (versiones.error) return fallaDb(versiones.error, "precios objetivo: leer las versiones de parámetros");
  if (sinPais.error) return fallaDb(sinPais.error, "precios objetivo: contar proveedores sin país");
  const lista = versiones.data.map(aParametrosApi);
  if (lista.length === 0) return fallaMensaje(MENSAJE_SIN_PARAMETROS, 500);
  return listo({ vigente: lista[0], versiones: lista, proveedores_sin_pais: sinPais.data });
}

export async function guardarParametros(d: Db, cuerpo: GuardarParametrosCuerpo, actor: ActorPrecios): Promise<Salida<GuardarParametrosApi>> {
  const { base_version, ...parametros } = cuerpo;
  const r = await rpcGuardarParametros(d, base_version, parametros, actor);
  if (r.error) return fallaDb(r.error, "precios objetivo: guardar parámetros");
  const x = leerRespuestaParametros(r.data);
  if (!x.ok) return fallaMotivo(x, "guardar parámetros");
  return listo({ vigente: aParametrosApi(x.fila), accion: x.accion });
}
