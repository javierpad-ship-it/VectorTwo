import type { PostgrestError } from "@supabase/supabase-js";
import { errorConDetalle } from "@/lib/api/respuestas";
import { registrarErrorDb } from "@/lib/api/errores-db";
import { leerTodo } from "@/lib/arbol/consultas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cargarCatalogo } from "./contexto";
import { leerAniosPorIds, leerFilasConAnios, leerLotesRevertidos, leerTiendasProyeccion, type ProyeccionDb } from "./consultas";
import {
  armarPayload,
  cambiosActivos,
  comoResultadoDeshacer,
  excedeTopes,
  gmlsBaseDeTienda,
  huellaGuardada,
  lotesDeCambios,
  MENSAJES_DESHACER,
  planDeshacer,
  propuestasIaDeRehacer,
  rampaCambiada,
  rechazoDeshacer,
  resumenGuardado,
  unidadesDeEvento,
  type CambioDeshacer,
  type PlanDeshacer,
} from "./deshacer-reglas";
import type { DeshacerQuery } from "./esquemas";
import { deshacibleEvento, loteDeEvento, nombreDeQuien } from "./historial-reglas";
import { aFilaModelo, type FilaConAnios } from "./persistencia";
import { calculoEnCurso } from "./reglas";
import { cargarMatriz, contextoModelo, falla, fallaDb, fallaMensaje, kDe, listo, nombreDeFilaPorClave, parametrosDe, proyeccionOr404, sello, type Db, type Salida } from "./servicio-base";
import { refrescarResumen } from "./servicio-edicion";
import { codigosDeTiendas, esViva, eventosApi } from "./servicio-historial";
import { propuestasIaExistentes } from "./servicio-lectura";
import type { ResultadoDeshacerApi, SimulacionDeshacerApi } from "./tipos-viva";
import { asegurarFotoReferencia, leerDeshaceresDe, leerEventoConAutor, leerEventosPorId, rolDeEvento, type EventoConAutor } from "./viva";

/**
 * 07k E2b (§12.3.4, §12.4): el deshacer (y el rehacer) de un evento de decisiones de la viva. Lee el evento, su proyección, sus cambios y lo que hace falta
 * para planificar; el plan es PURO (`deshacer-reglas.ts`, la misma función en la vista previa y en la escritura) y la escritura es UNA llamada a
 * `deshacer_evento_proyeccion` (0057), todo o nada, con la huella del plan en el resumen (idempotencia por autor y huella, I3). Solo servidor: los datos
 * con `supabaseAdmin()`. Ningún archivo de TypeScript inserta el evento `deshacer`: lo hace la función SQL.
 */

/** Quién deshace (el perfil del guard). La función SQL vuelve a validar que esté activo y con rol (DE008). */
export type ActorDeshacer = { id: string; nombre: string | null; rol: string };

export type RespuestaDeshacer = { status: 200; cuerpo: SimulacionDeshacerApi } | { status: 201; cuerpo: ResultadoDeshacerApi };

const COLUMNAS_CAMBIO = "id, evento_id, objetivo, fila_anio_id, proyeccion_tienda_id, anio, created_at, antes, despues, clave, tienda_id, activo";
const TANDA = 100;

const M = MENSAJES_DESHACER;
const fechaCorta = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "numeric", month: "short", year: "numeric" }).format(d);
};

// ─── Lecturas de `proyeccion_cambios` (con `leerTodo`: un evento de tienda puede dejar cientos de cambios) ───

type LecturaCambios = PromiseLike<{ data: CambioDeshacer[] | null; error: PostgrestError | null }>;

async function cambiosDelEvento(d: Db, eventoId: string): Promise<Salida<CambioDeshacer[]>> {
  const r = await leerTodo<CambioDeshacer>((desde, hasta) => d.from("proyeccion_cambios").select(COLUMNAS_CAMBIO).eq("evento_id", eventoId).order("id").range(desde, hasta) as unknown as LecturaCambios);
  if (r.error) return fallaDb(r.error, "proyección: leer los cambios del evento");
  return listo(r.data);
}

/**
 * Los cambios de unos registros y totales desde `desde` (el primer cambio del evento): con ellos el plan sabe si hubo un cambio posterior de otro evento (M2).
 * Los anteriores no importan (un cambio posterior tiene `created_at` mayor que el último del evento).
 */
async function historialDe(d: Db, registros: readonly string[], totales: readonly string[], desde: string): Promise<Salida<CambioDeshacer[]>> {
  const salida: CambioDeshacer[] = [];
  for (const [columna, ids] of [
    ["fila_anio_id", registros],
    ["proyeccion_tienda_id", totales],
  ] as const) {
    for (let i = 0; i < ids.length; i += TANDA) {
      const tanda = ids.slice(i, i + TANDA);
      const r = await leerTodo<CambioDeshacer>(
        (a, b) => d.from("proyeccion_cambios").select(COLUMNAS_CAMBIO).in(columna, tanda).gte("created_at", desde).order("id").range(a, b) as unknown as LecturaCambios
      );
      if (r.error) return fallaDb(r.error, "proyección: leer el historial de los registros");
      salida.push(...r.data);
    }
  }
  return listo(salida);
}

/** Los nombres de quienes firmaron unos eventos (para «lo cambió …»). */
async function nombresDeEventos(d: Db, ids: readonly string[]): Promise<Salida<Map<string, string>>> {
  const m = new Map<string, string>();
  for (let i = 0; i < ids.length; i += TANDA) {
    const r = await leerEventosPorId(d, ids.slice(i, i + TANDA));
    if (r.respuesta) return falla(r.respuesta);
    for (const e of r.data) m.set(e.id, nombreDeQuien(e));
  }
  return listo(m);
}

// ─── El plan con los datos de ahora ───

/**
 * Lee todo lo que necesita `planDeshacer` y lo llama: las filas de cada registro base (su GML-AM), las de cada tienda tocada y las de las GML cuya base de
 * `Y+1` rehace B2, los totales, el contexto del modelo (la foto de crecimientos con que se calculó), el historial de los registros tocados, los lotes ya
 * revertidos y, en un rehacer, qué propuestas de IA siguen existiendo.
 */
async function planificar(d: Db, p: ProyeccionDb, evento: EventoConAutor, cambios: readonly CambioDeshacer[], ahora: string): Promise<Salida<PlanDeshacer>> {
  const k = kDe(p);
  const Y = p.anio_en_curso;
  const activos = cambiosActivos(cambios);
  const brutas = unidadesDeEvento(evento, activos);

  const [cat, tiendasR, foto] = await Promise.all([cargarCatalogo(d), leerTiendasProyeccion(d, p.id), cargarMatriz(d, p)]);
  if (cat.respuesta) return falla(cat.respuesta);
  if (tiendasR.error) return fallaDb(tiendasR.error, "proyección: leer las tiendas");
  if (foto.respuesta) return falla(foto.respuesta);
  const parametros = parametrosDe(p.parametros);

  // Filas: por tienda (todas, también inactivas) y por GML-AM de cada registro base.
  const filas = new Map<string, FilaConAnios>();
  const sumar = (lista: readonly FilaConAnios[]) => {
    for (const f of lista) filas.set(f.id, f);
  };
  const tiendas = [...new Set(brutas.map((u) => u.tienda_id).filter((x): x is string => x !== null))];
  for (const tiendaId of tiendas) {
    const r = await leerFilasConAnios(d, p.id, { columnas: "completas", tiendaId });
    if (r.error) return fallaDb(r.error, "proyección: leer las filas de la tienda");
    sumar(r.data);
  }
  const grupos = new Map<string, { gml_id: string; agrupacion_marca_id: string }>();
  const registrosBase = brutas.filter((u) => u.tienda_id === null).flatMap((u) => u.registros);
  if (registrosBase.length > 0) {
    // Del registro a su fila y de la fila a su GML-AM (dos lecturas ligeras); el grupo entero se lee abajo.
    const aniosR = await leerAniosPorIds(d, registrosBase);
    if (aniosR.error) return fallaDb(aniosR.error, "proyección: leer los registros del evento");
    const filaIds = [...new Set(aniosR.data.filter((a) => a.proyeccion_filas?.proyeccion_id === p.id).map((a) => a.fila_id))];
    const r = filaIds.length > 0 ? await leerFilasConAnios(d, p.id, { columnas: "ligeras", ids: filaIds }) : { data: [] as FilaConAnios[], error: null };
    if (r.error) return fallaDb(r.error, "proyección: leer las filas del evento");
    for (const f of r.data) grupos.set(`${f.gml_id}|${f.agrupacion_marca_id}`, { gml_id: f.gml_id, agrupacion_marca_id: f.agrupacion_marca_id });
  }

  // B2: las GML cuya base de `Y+1` rehace cada unidad de tienda en `Y` (todas sus filas, como `propagarTienda`).
  const ctx0 = contextoModelo(p, parametros, cat.data.catalogo, tiendasR.data, [], foto.data);
  const gmls = new Set<string>();
  for (const u of brutas) if (u.tienda_id !== null) for (const g of gmlsBaseDeTienda([...filas.values()], u.tienda_id, u.anio, ctx0)) gmls.add(g);
  if (gmls.size > 0) {
    const r = await leerFilasConAnios(d, p.id, { columnas: "completas", gmlIds: [...gmls] });
    if (r.error) return fallaDb(r.error, "proyección: leer las filas base del año siguiente");
    sumar(r.data);
  }
  for (const g of grupos.values()) {
    if (gmls.has(g.gml_id)) continue;
    const r = await leerFilasConAnios(d, p.id, { columnas: "completas", gmlId: g.gml_id, agrupacionMarcaId: g.agrupacion_marca_id });
    if (r.error) return fallaDb(r.error, "proyección: leer el grupo de la fila");
    sumar(r.data);
  }
  const todas = [...filas.values()];
  const ctx = contextoModelo(
    p,
    parametros,
    cat.data.catalogo,
    tiendasR.data,
    todas.map((f) => aFilaModelo(f, k, Y)),
    foto.data
  );

  // Historial (cambio posterior), nombres de sus eventos, lotes revertidos y, en un rehacer, las propuestas de IA que siguen existiendo.
  const registros = [...new Set(brutas.flatMap((u) => u.registros))];
  const totales = [...new Set(brutas.flatMap((u) => u.totales))];
  const desde = activos.reduce((min, c) => (c.created_at < min ? c.created_at : min), activos[0]?.created_at ?? ahora);
  const hist = await historialDe(d, registros, totales, desde);
  if (hist.respuesta) return falla(hist.respuesta);
  const otros = [...new Set(hist.data.map((c) => c.evento_id).filter((x): x is string => x !== null && x !== evento.id))];
  const nombres = await nombresDeEventos(d, otros);
  if (nombres.respuesta) return falla(nombres.respuesta);
  const lotes = lotesDeCambios(activos);
  const revertidos = lotes.length > 0 ? await leerLotesRevertidos(d, lotes) : { data: new Set<string>(), error: null };
  if (revertidos.error) return fallaDb(revertidos.error, "proyección: leer los lotes revertidos");
  const trazas = propuestasIaDeRehacer(evento);
  const ia = await propuestasIaExistentes(d, trazas);
  if (ia.respuesta) return falla(ia.respuesta);

  const codigos = codigosDeTiendas(p);
  return listo(
    planDeshacer({
      evento,
      cambios: activos,
      historial: hist.data,
      nombreDeEvento: (id) => nombres.data.get(id) ?? null,
      proyeccion: { anio_en_curso: Y, calculado_at: p.calculado_at, hasta_periodo: p.hasta_periodo },
      ctx,
      filas: todas,
      totales: tiendasR.data,
      lotesRevertidos: revertidos.data,
      iaExistentes: ia.data,
      nombreFila: (clave) => nombreDeFilaPorClave(clave, cat.data.catalogo).nombre,
      codigoTienda: (id) => codigos.get(id) ?? id.slice(0, 8),
      ahora,
    })
  );
}

// ─── El deshacer ───

/** El evento original y su deshacer nuevo (o el que ya existía) en la API. */
async function respuestaEscrita(d: Db, p: ProyeccionDb, nuevoId: string, originalId: string, resumen: ResultadoDeshacerApi["resumen"], repetida: boolean): Promise<Salida<RespuestaDeshacer>> {
  const ev = await eventosApi(d, p, [nuevoId, originalId]);
  if (ev.respuesta) return falla(ev.respuesta);
  const [evento, deshecho] = ev.data;
  if (!evento || !deshecho || evento.id !== nuevoId) return fallaMensaje("Se deshizo, pero no se pudo leer el historial. Recarga.", 500);
  return listo({ status: 201, cuerpo: { evento, deshecho, resumen, repetida } });
}

/**
 * `POST /api/proyeccion/eventos/[eventoId]/deshacer` (§12.3.4). Orden: el evento (`404`) → su proyección es la viva (`409 no_es_viva`, que cubre la en
 * preparación, las fotos y la `cierre_anio`; R31) → el tipo (`409 no_deshacible` con `motivo`; un lote, `409 usar_deshacer_del_lote` con `enlace`) → ya
 * deshecho (mismo autor y misma huella al escribir: `201 repetida`, I3; si no, `409 ya_deshecho`) → la rampa (`409 no_deshacible`) → cálculo en curso
 * (`409`) → planificar (sin cambios: `409 nada_que_deshacer`). Simular → `200` con la vista previa (`demasiado_grande` si pasa de los topes de la 0057).
 * Escribir → la huella del plan de ahora debe ser la del cuerpo (`409 vista_previa_vieja`), sin unidades restaurables `409 nada_que_deshacer`, dentro de
 * los topes (`409 demasiado_grande`); `asegurarFotoReferencia`, la función SQL (DE001 a DE009,
 * 40P01 y 55P03 traducidos), `refrescarResumen` y `201` con el deshacer y el evento deshecho.
 */
export async function deshacerEvento(d: Db, eventoId: string, cuerpo: DeshacerQuery, actor: ActorDeshacer): Promise<Salida<RespuestaDeshacer>> {
  const ahora = sello();
  const evR = await leerEventoConAutor(d, eventoId);
  if (evR.respuesta) return falla(evR.respuesta);
  const evento = evR.data;
  if (!evento) return fallaMensaje(M.evento_no_encontrado, 404, "evento_no_encontrado");
  const pR = await proyeccionOr404(d, evento.proyeccion_id);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  if (!esViva(p) || p.activo === false) return fallaMensaje(M.no_es_viva, 409, "no_es_viva");

  // El tipo y el lote, antes de leer nada más (la tabla de §12.4.1).
  const previo = deshacibleEvento(evento, { viva: true, deshecho: null, cambios: null, deshacerDisponible: true });
  if (previo.motivo === "lote") {
    const lote = loteDeEvento(evento);
    return falla(errorConDetalle(previo.texto ?? M.no_deshacible, 409, "usar_deshacer_del_lote", { enlace: lote?.enlace ?? null, lote }));
  }
  if (previo.motivo === "tipo" || (evento.tipo === "deshacer" && evento.deshace_evento_id === null)) {
    return falla(errorConDetalle(previo.texto ?? M.no_deshacible, 409, "no_deshacible", { motivo: "tipo" }));
  }

  // ¿Ya está deshecho? Mismo autor y misma huella al escribir: el reintento recibe lo que ya existe (I3).
  const desR = await leerDeshaceresDe(d, [evento.id]);
  if (desR.respuesta) return falla(desR.respuesta);
  const existente = desR.data[0];
  if (existente) {
    if (!cuerpo.simular && existente.perfil_id === actor.id && cuerpo.huella !== undefined && huellaGuardada(existente.resumen) === cuerpo.huella) {
      return respuestaEscrita(d, p, existente.id, evento.id, resumenGuardado(existente.resumen), true);
    }
    const por = nombreDeQuien(existente);
    return falla(
      errorConDetalle(`Este cambio ya se deshizo el ${fechaCorta(existente.created_at)} por ${por}. Recarga el historial.`, 409, "ya_deshecho", {
        deshecho_por: { id: existente.id, usuario_nombre: por, created_at: existente.created_at },
      })
    );
  }
  // La rampa con el criterio de `cambioLaRampa` (QA E2a H3): una rampa reenviada igual no impide deshacer el total.
  if (rampaCambiada(evento)) return falla(errorConDetalle(M.rampa, 409, "no_deshacible", { motivo: "rampa" }));
  if (p.calculo_incompleto === true || calculoEnCurso(p.calculando_desde, ahora)) return fallaMensaje(M.calculo_en_curso, 409, "calculo_en_curso");

  const cambiosR = await cambiosDelEvento(d, evento.id);
  if (cambiosR.respuesta) return falla(cambiosR.respuesta);
  if (cambiosActivos(cambiosR.data).length === 0) return fallaMensaje(M.sin_cambios, 409, "nada_que_deshacer");
  const planR = await planificar(d, p, evento, cambiosR.data, ahora);
  if (planR.respuesta) return falla(planR.respuesta);
  const plan = planR.data;
  if (plan.rampa_cambiada) return falla(errorConDetalle(M.rampa, 409, "no_deshacible", { motivo: "rampa" }));
  if (plan.sin_cambios) return fallaMensaje(M.sin_cambios, 409, "nada_que_deshacer");
  // Seguridad H3: un evento que pasa de los topes de la 0057 no se manda (sería un 500); la vista previa lo dice y no deja confirmar.
  const demasiadoGrande = plan.restaurables.length > 0 && excedeTopes(plan);

  if (cuerpo.simular) {
    const ev = await eventosApi(d, p, [evento.id]);
    if (ev.respuesta) return falla(ev.respuesta);
    const api = ev.data[0];
    if (!api) return fallaMensaje(M.evento_no_encontrado, 404, "evento_no_encontrado");
    return listo({
      status: 200,
      cuerpo: {
        evento: api,
        es_rehacer: plan.es_rehacer,
        restaurables: plan.restaurables,
        no_restaurables: plan.no_restaurables,
        resumen: plan.resumen,
        huella: plan.huella,
        demasiado_grande: demasiadoGrande,
      },
    });
  }

  // QA E2b H4: la huella primero. Si la vista previa tenía algo que restaurar y ahora ya no, el plan es otro: `vista_previa_vieja` y la pantalla vuelve a
  // simular sola (y entonces muestra «nada que deshacer»). `nada_que_deshacer` solo con la huella de una vista previa que ya decía eso.
  if (plan.huella !== cuerpo.huella) return fallaMensaje(M.vista_previa_vieja, 409, "vista_previa_vieja");
  if (plan.restaurables.length === 0) return fallaMensaje(M.nada_que_deshacer, 409, "nada_que_deshacer");
  if (demasiadoGrande) return fallaMensaje(M.demasiado_grande, 409, "demasiado_grande");

  // Como `calcular`: la foto de referencia antes de escribir, para que la guardia no tenga que tomarla en el mismo instante (§12.4.6).
  const fotoR = await asegurarFotoReferencia(d, { id: actor.id, nombre: actor.nombre, rol: rolDeEvento(actor.rol) });
  if (fotoR.respuesta) return falla(fotoR.respuesta);

  const payload = armarPayload(plan, {
    proyeccion_id: p.id,
    evento_id: evento.id,
    perfil_id: actor.id,
    nota: cuerpo.nota ?? null,
    calculado_at: p.calculado_at,
    hasta_periodo: p.hasta_periodo,
  });
  const { data, error } = await d.rpc("deshacer_evento_proyeccion", { p: payload });
  if (error) {
    const r = rechazoDeshacer(error.code, error);
    if (!r) return fallaDb(error, "proyección: deshacer el evento");
    if (r.registrar) registrarErrorDb(error, "proyección: deshacer el evento (el plan no cuadró con la base)");
    return fallaMensaje(r.mensaje, r.status, r.codigo);
  }
  const resultado = comoResultadoDeshacer(data);
  if (!resultado) return fallaMensaje("No se pudo leer el resultado del deshacer. Recarga el historial.", 500);
  // Los conteos del resumen de la proyección (como los lotes); la salud y el Flujo se renuevan solos por la revisión (R22).
  if (!resultado.repetida) await refrescarResumen(d, p);
  return respuestaEscrita(d, p, resultado.evento_id, evento.id, plan.resumen, resultado.repetida);
}

/** La ruta: los datos con `supabaseAdmin()`. */
export const deshacer = (eventoId: string, cuerpo: DeshacerQuery, actor: ActorDeshacer): Promise<Salida<RespuestaDeshacer>> => deshacerEvento(supabaseAdmin(), eventoId, cuerpo, actor);
