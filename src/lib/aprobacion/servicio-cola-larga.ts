import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { CODIGO_CONSULTA_CANCELADA } from "@/lib/api/plazos";
import { leerFilasConAnios } from "@/lib/proyeccion/consultas";
import { aplicarDecision, registroDe, restaurarDecision } from "@/lib/proyeccion/decision";
import { aFilaModelo, comoAvisos, payloadAnioDecision, type AnioDb, type FilaConAnios } from "@/lib/proyeccion/persistencia";
import { esMetodoVigente } from "@/lib/proyeccion/servicio";
import { refrescarResumen } from "@/lib/proyeccion/servicio-edicion";
import { falla, fallaDb, fallaMensaje, fallaRegla, kDe, listo, nombreDeFilaPorClave, sello, type Actor, type Salida } from "@/lib/proyeccion/servicio-base";
import type { FilaModelo } from "@/lib/proyeccion/tipos";
import { registrarEvento, rolDeEvento } from "@/lib/proyeccion/viva";
import {
  anteriorDeJson,
  clasificarColaLarga,
  planificarDeshacerColaLarga,
  planificarDevolucion,
  type AnteriorDecision,
  type FilaColaLarga,
  type ItemDevolver,
  type LineaDevuelta,
  type RegistroColaLarga,
} from "./cola-larga";
import {
  devolverColaLargaDb,
  leerDeshacesDeLoteDb,
  leerFilasDeLoteDb,
  leerFilasDeLotesDb,
  leerLoteDb,
  leerLotesDeConfirmacionDb,
  leerPerfilesExistentesDb,
  type FilaColaLargaPayload,
  type LoteDb,
  type PayloadColaLarga,
} from "./consultas";
import { armarResultadoLote, registrosAEscribir } from "./efecto";
import type { DevolverColaLargaCuerpo, RevertirConfirmacionCuerpo } from "./esquemas";
import { huellaCuerpoDeshacer, huellaCuerpoDevolver, huellaSimulacionColaLarga } from "./huella";
import type { FilaPlanificada, RegistroAEscribir } from "./plan";
import { bloqueoDeReversion, motivoRechazoAnioYFuentes } from "./reglas";
import {
  aLoteApi,
  aResumen,
  cargarEscenario,
  contarPendientes,
  db,
  estadoDe,
  fallaConCodigo,
  gmDeFila,
  MENSAJE_CONFIRMACION_AJENA,
  leerCompletas,
  nodosDeFilas,
  planDeRespuesta,
  regDe,
  respuestaGuardada,
  setDe,
  type Completas,
  type Escenario,
} from "./servicio";
import type { CandidataColaLargaApi, ColaLargaDevolverApi, NoSeTocaColaLargaApi, PendientesCierreApi, ResultadoDevolverApi, ResultadoFilaLoteApi, ResultadoLoteApi } from "./tipos-api";

/**
 * Devolver a la propuesta la cola larga decidida «tal cual» y deshacerlo (ficha 07h §8.1 b, RP5–RP7; `0.20.0 · M7 i`). Comparte con 07g la lectura de la proyección,
 * la escritura en memoria (`aplicarDecision` con `decidido = null`, B2 incluido) y el historial; escribe con la función hermana `devolver_cola_larga` (en
 * `consultas.ts`). Las reglas son las de `cola-larga.ts` (puras). Cada operación abre su cliente con `supabaseAdmin()` (vía `db()` de `servicio.ts`).
 *
 * Una confirmación son dos lotes (uno por año, mismo `confirmacion_id`): primero `Y` y después `Y+1`, cada uno en tandas de ≤ 300 registros. La simulación de `Y+1`
 * se hace con `Y` ya devuelto EN MEMORIA (B2 mueve la propuesta de `Y+1`); al aplicar `Y+1` después de `Y`, la base ya trae ese estado y la huella coincide. Si
 * se aplicara `Y+1` antes que `Y`, la huella no coincide (`simulacion_distinta`).
 */

const MENSAJE_SIN_FILAS_DEVOLVER = "Ninguno de los registros elegidos se puede devolver a la propuesta ahora: vuelve a simular para ver cómo están.";
const MENSAJE_SIN_FILAS_DESHACER = "Ninguno de los registros se puede restaurar: alguien los decidió después de devolverlos.";
const MENSAJE_LOTE_AJENO = "Ese identificador de lote ya se usó con otra petición: vuelve a cargar la pantalla.";
const MENSAJE_SIN_CALCULAR = "La proyección todavía no se calculó: calcúlala antes de devolver la cola larga.";

/** SQLSTATE de `devolver_cola_larga` (DC001 a DC009, 40P01, 55P03, 57014) → la respuesta HTTP que ve la pantalla. El resto, a `traducirErrorDb`. */
function traducirErrorColaLarga(e: PostgrestError): Salida<never> {
  const mensaje = e.message ?? "";
  switch (e.code) {
    case "DC001":
      return mensaje.includes("archivada")
        ? fallaConCodigo("La proyección está archivada: no admite cambios.", 409, "archivada")
        : fallaConCodigo("La proyección está cerrada: no admite cambios.", 409, "cerrada");
    case "DC002":
      return fallaConCodigo("La proyección se está calculando. Espera a que termine y vuelve a intentarlo.", 409, "calculo_en_curso");
    case "DC003":
      return fallaConCodigo("La proyección se recalculó mientras revisabas: vuelve a cargar y simula de nuevo.", 409, "datos_cambiaron");
    case "DC004":
      return fallaConCodigo(MENSAJE_LOTE_AJENO, 409, "lote_ajeno");
    case "DC005":
      return fallaConCodigo("Ese lote no se puede deshacer: solo se deshace un lote que devolvió cola larga a la propuesta en esta proyección.", 409, "no_revertible");
    case "DC006":
      return fallaMensaje("Proyección no encontrada.", 404);
    case "DC009":
      return fallaConCodigo("Uno de los registros no estaba entre los devueltos por ese lote: vuelve a cargar el historial.", 409, "fila_no_devuelta");
    case "40P01":
    case "55P03":
    case CODIGO_CONSULTA_CANCELADA:
      return fallaConCodigo("Otra persona estaba guardando lo mismo o la base tardó demasiado: vuelve a intentarlo.", 409, "conflicto_reintentar");
    default:
      // DC007 (payload inválido) y DC008 (registro no escrito) son fallos del servidor, no de la persona: van al registro y a un 500 genérico.
      return fallaDb(e, "cola larga: escribir el lote");
  }
}

// ─── Hechos de cada registro ───

const registroColaLargaDe = (a: AnioDb, propuesto: number | null = a.propuesto): RegistroColaLarga & { id: string; updated_at: string } => ({
  id: a.id,
  updated_at: a.updated_at,
  activo: a.activo,
  avisos: comoAvisos(a.avisos),
  decidido: a.decidido,
  origen: a.origen === "propuesta" || a.origen === "manual" || a.origen === "escalada" ? a.origen : null,
  propuesta_al_decidir: a.propuesta_al_decidir,
  decision_ia_fila_id: a.decision_ia_fila_id ?? null,
  propuesto,
});

/** Una fila base con su registro del año; `modelo` (en memoria) da la propuesta de hoy (en `Y+1`, tras devolver `Y`). */
function filaColaLargaDe(e: Escenario, f: FilaConAnios, anio: number, modelo?: FilaModelo): FilaColaLarga {
  const a = regDe(f, anio);
  // En memoria (B2 tras devolver `Y`) cambian la propuesta y los avisos del registro; la decisión no.
  const m = modelo ? registroDe(modelo, anio) : undefined;
  const registro = a ? { ...registroColaLargaDe(a, m ? m.propuesto : a.propuesto), ...(m ? { avisos: m.avisos } : {}) } : null;
  return { fila_id: f.id, clave: f.clave, gm_clave: gmDeFila(e.pi, f), activa: f.activo, es_base: f.tienda_id === null, registro };
}

/** Lo que muestra el `GET …/aprobacion`: cuántos registros se podrían devolver hoy, por año (con la propuesta guardada). */
export function contarColaLargaHeredada(base: readonly FilaConAnios[], Y: number): { y: number; y1: number } {
  const n = { y: 0, y1: 0 };
  for (const f of base) {
    if (!f.activo || f.tienda_id !== null) continue;
    for (const anio of [Y, Y + 1]) {
      const a = regDe(f, anio);
      if (!a || clasificarColaLarga(registroColaLargaDe(a))?.clase !== "candidata") continue;
      if (anio === Y) n.y += 1;
      else n.y1 += 1;
    }
  }
  return n;
}

/** Las filas de tienda de la misma GML-AM de una fila base (lo que B2 lee), como modelos. */
function tiendasDe(e: Escenario, completas: Completas, raw: FilaConAnios): FilaModelo[] {
  return completas.tiendas
    .filter((t) => t.gml_id === raw.gml_id && t.agrupacion_marca_id === raw.agrupacion_marca_id && (t.equivalencia_id ?? null) === (raw.equivalencia_id ?? null))
    .map((t) => aFilaModelo(t, kDe(e.p), e.Y));
}

// ─── Lo que se escribe ───

const COLUMNAS_DECISION_RESTAURADA = ["decidido", "origen", "nota", "propuesta_al_decidir", "decidido_por_id", "decidido_por_nombre", "decidido_at", "decision_lote_id", "decision_ia_fila_id"] as const;

type Evaluacion = {
  plan: FilaPlanificada[];
  registros: Map<string, RegistroAEscribir[]>;
  propuestoDespues: Map<string, number | null>;
  huella: string;
  /** S2: filas cuyo «Deshacer» restaura `decidido_por_id = null` porque el perfil del autor ya no existe. */
  autorBorrado: Set<string>;
};

/**
 * Aplica en memoria cada fila aplicada (`devolver`: `aplicarDecision` con `decidido = null`; deshacer: `restaurarDecision` con la foto) sobre `modelos` y arma los
 * registros que escribe la función con el `updated_at` leído. El objetivo lleva las nueve columnas de decisión (todas `null` al devolver; las de la foto al
 * deshacer); el `Y+1` que B2 reescribe, ninguna (ni `crecimiento_pct`). Una fila a la que le falta en la base un registro que hay que escribir se rechaza.
 */
function evaluar(a: {
  e: Escenario;
  anio: number;
  plan: FilaPlanificada[];
  completas: Completas;
  modelos: ReadonlyMap<string, FilaModelo>;
  /** Solo al deshacer: `fila_id → foto`. */
  anteriores?: ReadonlyMap<string, AnteriorDecision>;
  /** Solo al deshacer (S2): los perfiles de las fotos que todavía existen. */
  perfilesExistentes?: ReadonlySet<string>;
}): Evaluacion {
  const { e, anio, completas } = a;
  const autorBorrado = new Set<string>();
  const registros = new Map<string, RegistroAEscribir[]>();
  const propuestoDespues = new Map<string, number | null>();
  const rechazadas = new Map<string, "fila_no_encontrada" | "fila_inactiva">();
  for (const p of a.plan) {
    const modelo = a.modelos.get(p.fila_id);
    propuestoDespues.set(p.fila_id, modelo ? (registroDe(modelo, anio)?.propuesto ?? null) : null);
    if (p.resultado !== "aplicada") continue;
    const raw = completas.filas.get(p.fila_id);
    const ant = a.anteriores?.get(p.fila_id);
    if (!modelo || !raw || (a.anteriores && !ant)) {
      rechazadas.set(p.fila_id, "fila_no_encontrada");
      continue;
    }
    const tiendas = anio === e.Y ? tiendasDe(e, completas, raw) : [];
    const nuevo = ant ? restaurarDecision(modelo, tiendas, anio, ant, completas.ctx) : aplicarDecision(modelo, tiendas, anio, { decidido: null, origen: "propuesta" }, completas.ctx);
    propuestoDespues.set(p.fila_id, registroDe(nuevo, anio)?.propuesto ?? null);
    const lista: RegistroAEscribir[] = [];
    let falta = false;
    for (const w of registrosAEscribir(nuevo, anio, e.Y)) {
      const dbReg = regDe(raw, w.anio);
      if (!dbReg || !dbReg.activo) {
        falta = true;
        break;
      }
      let set: Record<string, unknown>;
      if (!w.objetivo) set = setDe(payloadAnioDecision(p.fila_id, w.registro, undefined) as Record<string, unknown>, false);
      else if (ant) {
        set = setDe(payloadAnioDecision(p.fila_id, w.registro, ant.decidido_por_id, ant.decision_ia_fila_id, ant.decision_lote_id) as Record<string, unknown>, true);
        // RP7: la función exige EXACTAMENTE la foto en las nueve columnas (incluido el `decision_lote_id` de 07g que tenía).
        for (const k of COLUMNAS_DECISION_RESTAURADA) set[k] = ant[k];
        // S2 (07g §13.1): si el perfil del autor ya no existe, `decidido_por_id = null` con su nombre (lo que la función acepta en ese caso, en vez del 23503).
        if (ant.decidido_por_id !== null && a.perfilesExistentes && !a.perfilesExistentes.has(ant.decidido_por_id)) {
          set.decidido_por_id = null;
          autorBorrado.add(p.fila_id);
        }
      } else set = setDe(payloadAnioDecision(p.fila_id, w.registro, null, null, null) as Record<string, unknown>, true);
      lista.push({ id: dbReg.id, updated_at_esperado: dbReg.updated_at, objetivo: w.objetivo, set });
    }
    if (falta) rechazadas.set(p.fila_id, "fila_inactiva");
    else registros.set(p.fila_id, lista.sort((x, y) => Number(y.objetivo) - Number(x.objetivo) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)));
  }
  const plan = a.plan.map((p): FilaPlanificada => {
    const c = rechazadas.get(p.fila_id);
    return c && p.resultado === "aplicada" ? { ...p, resultado: "rechazada", codigo: c, valor: null, decision: null } : p;
  });
  const huella = huellaSimulacionColaLarga(
    plan.map((p) => ({ fila_id: p.fila_id, anio: p.anio, gm_clave: p.gm_clave, resultado: p.resultado, codigo: p.codigo, valor: p.valor, decidido_esperado: p.decidido_esperado, propuesto_despues: propuestoDespues.get(p.fila_id) ?? null }))
  );
  return { plan, registros, propuestoDespues, huella, autorBorrado };
}

/** S2: marca `autor_borrado: true` en las líneas aplicadas cuyo autor restaurado ya no existe (en todas las listas de la respuesta). */
function conAutorBorrado(r: ResultadoLoteApi, autorBorrado: ReadonlySet<string>): ResultadoLoteApi {
  if (autorBorrado.size === 0) return r;
  const marcar = (f: ResultadoFilaLoteApi): ResultadoFilaLoteApi => (f.resultado === "aplicada" && autorBorrado.has(f.fila_id) ? { ...f, autor_borrado: true } : f);
  return { ...r, filas: r.filas.map(marcar), mayores_unidades: r.mayores_unidades.map(marcar), mayores_brechas: r.mayores_brechas.map(marcar) };
}

function pendientesDe(e: Escenario, anio: number, plan: readonly FilaPlanificada[]): PendientesCierreApi {
  const cambios = new Map<string, number | null>();
  for (const p of plan) if (p.resultado === "aplicada") cambios.set(`${p.fila_id}#${p.anio}`, p.valor);
  return contarPendientes({ base: e.base, tiendas: e.tiendas, Y: e.Y, umbral: e.umbral, anio, cambios });
}

/** Las filas del payload, en el orden del plan: las aplicadas con sus registros; las rechazadas con `rechazo`. */
function filasPayload(ev: Evaluacion): FilaColaLargaPayload[] {
  return ev.plan.map((p) => {
    const f: FilaColaLargaPayload = { fila_id: p.fila_id, fila_clave: p.fila_clave, gm_clave: p.gm_clave, anio: p.anio };
    if (p.decidido_esperado !== null) f.decidido_esperado = p.decidido_esperado;
    if (p.decidido_anterior !== null) f.decidido_anterior = p.decidido_anterior;
    if (p.resultado === "rechazada") {
      f.rechazo = p.codigo ?? "cambio_concurrente";
      if (p.valor_actual !== null) f.valor_actual = p.valor_actual;
    } else f.registros = ev.registros.get(p.fila_id) ?? [];
    return f;
  });
}

/** Escribe con la función hermana, traduce sus errores, rehace el resumen de la proyección y arma la respuesta con lo que de verdad quedó guardado. */
async function escribir(e: Escenario, cuerpo: PayloadColaLarga, ev: Evaluacion, pendientes: PendientesCierreApi, actor: Actor): Promise<Salida<ResultadoLoteApi>> {
  // 07k (R8): el evento del lote justo antes de escribir; la función lo deja en cada registro. En una foto o una archivada no hay evento.
  const evento = await registrarEvento(
    e.d,
    {
      proyeccionId: e.p.id,
      tipo: cuerpo.lote.tipo === "revertir_cola_larga" ? "deshacer" : "lote_cola_larga",
      actor: { id: actor.id, nombre: actor.nombre, rol: rolDeEvento(actor.rol) },
      resumen: { tipo_lote: cuerpo.lote.tipo, anio: cuerpo.lote.anio, filas: ev.plan.filter((f) => f.resultado === "aplicada").length },
      nota: cuerpo.lote.nota ?? null,
      loteId: cuerpo.lote.id,
    },
    e.p
  );
  if (evento.respuesta) return falla(evento.respuesta);
  const payload: PayloadColaLarga = evento.data ? { ...cuerpo, evento_id: evento.data } : cuerpo;
  const r = await devolverColaLargaDb(e.d, payload);
  if (r.error) return traducirErrorColaLarga(r.error);
  const resp = r.data;
  if (!resp) return fallaMensaje("No se pudo guardar el lote: vuelve a intentarlo.", 500);
  await refrescarResumen(e.d, e.p, payload.lote.anio === e.Y ? e.pi.catalogo : undefined);
  const guardado = await leerLoteDb(e.d, payload.lote.id);
  if (guardado.error) return fallaDb(guardado.error, "cola larga: leer el lote guardado");
  const porClave = new Map(ev.plan.map((p) => [`${p.fila_id}#${p.anio}`, p]));
  const filas = resp.filas.map((f) => planDeRespuesta(f, f.fila_id ? porClave.get(`${f.fila_id}#${f.anio}`) : undefined));
  return listo(
    armarResultadoLote({
      plan: filas,
      efecto_gm: [],
      crecimientos_a_reaprobar: [],
      pendientes_cierre: pendientes,
      huella_simulacion: ev.huella,
      simulado: false,
      repetido: resp.repetido,
      lote: guardado.data ? aLoteApi(guardado.data, 0) : null,
    })
  );
}

const simulado = (ev: Evaluacion, pendientes: PendientesCierreApi): ResultadoLoteApi =>
  armarResultadoLote({ plan: ev.plan, efecto_gm: [], crecimientos_a_reaprobar: [], pendientes_cierre: pendientes, huella_simulacion: ev.huella, simulado: true });

// ─── POST …/aprobacion/devolver-cola-larga ───

/** Los nombres que muestra la vista previa de un registro. */
function identidad(e: Escenario, f: FilaConAnios, anio: number) {
  const gm = gmDeFila(e.pi, f);
  const gmCat = e.pi.gms.find((g) => g.gm_clave === gm);
  const n = nombreDeFilaPorClave(f.clave, e.pi.catalogo);
  return { fila_id: f.id, anio, gm_clave: gm, genero: gmCat?.genero ?? n.genero ?? "", mundo: gmCat?.mundo ?? n.mundo ?? "", linea: n.linea ?? "—", agrupacion_marca: n.agrupacion_marca ?? "—", equivalencia: n.equivalencia };
}

/** «Fijadas a mano: no se tocan» de un año, con quién y cuándo (se leen con las columnas de decisión; las ligeras no las traen). */
async function leerNoSeTocan(e: Escenario, anio: number, ids: readonly string[], propuestos: ReadonlyMap<string, number | null>): Promise<Salida<NoSeTocaColaLargaApi[]>> {
  if (ids.length === 0) return listo([]);
  const r = await leerFilasConAnios(e.d, e.p.id, { columnas: "decision", ids, tiendaId: null, soloAnio: anio, soloActivas: true });
  if (r.error) return fallaDb(r.error, "cola larga: leer las decisiones que no se tocan");
  const salida: NoSeTocaColaLargaApi[] = [];
  for (const f of r.data) {
    const a = regDe(f, anio);
    if (!a || a.decidido === null) continue;
    const propuesto = propuestos.has(f.id) ? (propuestos.get(f.id) ?? null) : a.propuesto;
    const c = clasificarColaLarga(registroColaLargaDe(a, propuesto));
    if (c?.clase !== "no_se_toca") continue;
    salida.push({ ...identidad(e, f, anio), decidido: a.decidido, propuesto, aviso: c.aviso, motivo: c.motivo, decidido_por_nombre: a.decidido_por_nombre ?? null, decidido_at: a.decidido_at ?? null });
  }
  return listo(salida);
}

const porNombre = <T extends { genero: string; mundo: string; linea: string; agrupacion_marca: string; fila_id: string }>(x: T, y: T): number =>
  x.genero.localeCompare(y.genero) || x.mundo.localeCompare(y.mundo) || x.linea.localeCompare(y.linea) || x.agrupacion_marca.localeCompare(y.agrupacion_marca) || (x.fila_id < y.fila_id ? -1 : x.fila_id > y.fila_id ? 1 : 0);

export async function devolverColaLarga(id: string, cuerpo: DevolverColaLargaCuerpo, actor: Actor): Promise<Salida<ResultadoDevolverApi>> {
  const d = db();
  const esc = await cargarEscenario(d, id);
  if (esc.respuesta) return falla(esc.respuesta);
  const e = esc.data;
  const { p, Y } = e;
  const huellaCuerpo = huellaCuerpoDevolver({ lote_id: cuerpo.lote_id, confirmacion_id: cuerpo.confirmacion_id, anio: cuerpo.anio, huella_simulacion: cuerpo.huella_simulacion, items: cuerpo.items ?? [] });

  // Idempotencia: un reintento con el mismo `lote_id` y el mismo cuerpo devuelve lo guardado antes de mirar el estado (el primer intento pudo terminar).
  if (!cuerpo.simular) {
    const previo = await leerLoteDb(d, cuerpo.lote_id);
    if (previo.error) return fallaDb(previo.error, "cola larga: leer el lote");
    if (previo.data) {
      if (previo.data.proyeccion_id !== id || previo.data.huella_cuerpo !== huellaCuerpo) return fallaConCodigo(MENSAJE_LOTE_AJENO, 409, "lote_ajeno");
      const g = await respuestaGuardada(e, previo.data, cuerpo.huella_simulacion ?? "");
      return g.respuesta ? falla(g.respuesta) : listo({ ...g.data, cola_larga: null });
    }
  }

  const rechazoAnio = motivoRechazoAnioYFuentes({ anio: cuerpo.anio, anioEnCurso: Y, fuentes: [] });
  if (rechazoAnio) return fallaRegla({ ...rechazoAnio, mensaje: `Solo se devuelve la cola larga de ${Y} o ${Y + 1}.` });
  const bloqueo = bloqueoDeReversion({ estado: estadoDe(p), calculandoDesde: p.calculando_desde, ahora: sello() });
  if (bloqueo) return fallaRegla(bloqueo);
  if (p.calculado_at === null) return fallaConCodigo(MENSAJE_SIN_CALCULAR, 409, "datos_cambiaron");
  // §8.1 b: las candidatas se miden con los avisos del método vigente (6); con un método anterior, primero se recalcula (las decisiones se conservan).
  if (!esMetodoVigente(p.resumen)) {
    return fallaConCodigo("La proyección se calculó con un método anterior: recalcúlala antes de devolver la cola larga (las decisiones se conservan).", 409, "proyeccion_desactualizada");
  }

  // Seguridad B2: el `confirmacion_id` lo elige el navegador; si ya lo usa un lote que no es de devolver (p. ej. un `aprobar` de 07g), se rechaza al simular y al aplicar.
  const conf = await leerLotesDeConfirmacionDb(d, id, cuerpo.confirmacion_id);
  if (conf.error) return fallaDb(conf.error, "cola larga: leer los lotes de la confirmación");
  if (conf.data.some((l) => l.tipo !== "devolver_cola_larga")) return fallaConCodigo(MENSAJE_CONFIRMACION_AJENA, 409, "confirmacion_ajena");

  const anio = cuerpo.anio;
  const anioY = anio === Y;
  // Las filas que entran: las pedidas o, sin ítems, todas las decididas tal cual con aviso de cola larga (en `Y+1` la clase final se mira tras devolver `Y`).
  const noSeTocan: string[] = [];
  const posibles: string[] = [];
  for (const f of e.base) {
    if (!f.activo) continue;
    const a = regDe(f, anio);
    const c = a ? clasificarColaLarga(registroColaLargaDe(a)) : null;
    if (c?.clase === "no_se_toca") noSeTocan.push(f.id);
    else if (c) posibles.push(f.id);
  }
  const ids = cuerpo.items ? cuerpo.items.map((i) => i.fila_id) : posibles;
  // En `Y` (B2) y al simular `Y+1` (que devuelve `Y` en memoria) hace falta lo que B2 lee: el `historico` parcial y las filas de tienda.
  const conB2 = anioY || cuerpo.simular;
  const nodos = nodosDeFilas(e, ids);
  const compR = await leerCompletas(e, { anio: conB2 ? Y : anio, filaIds: ids, gmlIds: conB2 ? nodos.gmlIds : [], gmlIdsGM: [] });
  if (compR.respuesta) return falla(compR.respuesta);
  const completas = compR.data;

  // `Y+1` al simular: primero se devuelve en memoria el `Y` de cada fila que sigue siendo candidata (lo que hará el lote de `Y` de la misma confirmación).
  const modelos = new Map(completas.modelos);
  if (!anioY && cuerpo.simular) {
    for (const [filaId, m] of modelos) {
      const raw = completas.filas.get(filaId);
      const aY = raw ? regDe(raw, Y) : undefined;
      if (!raw || !aY || clasificarColaLarga(registroColaLargaDe(aY))?.clase !== "candidata") continue;
      modelos.set(filaId, aplicarDecision(m, tiendasDe(e, completas, raw), Y, { decidido: null, origen: "propuesta" }, completas.ctx));
    }
  }

  const filas = new Map<string, FilaColaLarga>();
  for (const filaId of ids) {
    const raw = completas.filas.get(filaId) ?? e.porId.get(filaId);
    if (raw) filas.set(filaId, filaColaLargaDe(e, raw, anio, modelos.get(filaId)));
  }
  let sinCambio = 0;
  let items: ItemDevolver[];
  if (cuerpo.items) items = cuerpo.items;
  else {
    items = [];
    for (const filaId of ids) {
      const reg = filas.get(filaId)?.registro;
      const c = reg ? clasificarColaLarga(reg) : null;
      if (c?.clase === "candidata" && reg && reg.decidido !== null) items.push({ fila_id: filaId, decidido_esperado: reg.decidido });
      else if (c?.clase === "sin_cambio") sinCambio += 1;
    }
  }
  const plan = planificarDevolucion({ anio, items, filas });
  const ev = evaluar({ e, anio, plan, completas, modelos });
  const pendientes = pendientesDe(e, anio, ev.plan);

  if (cuerpo.simular) {
    const candidatas: CandidataColaLargaApi[] = [];
    for (const pl of ev.plan) {
      const raw = completas.filas.get(pl.fila_id) ?? e.porId.get(pl.fila_id);
      const reg = filas.get(pl.fila_id)?.registro;
      const c = reg ? clasificarColaLarga(reg) : null;
      if (pl.resultado !== "aplicada" || !raw || !reg || reg.decidido === null || c === null) continue;
      candidatas.push({ ...identidad(e, raw, anio), decidido: reg.decidido, propuesto: reg.propuesto, aviso: c.aviso, con_lote: (regDe(raw, anio)?.decision_lote_id ?? null) !== null });
    }
    let lista: NoSeTocaColaLargaApi[] = [];
    if (!cuerpo.items) {
      const r = await leerNoSeTocan(e, anio, noSeTocan, new Map());
      if (r.respuesta) return falla(r.respuesta);
      lista = r.data;
    }
    const cola: ColaLargaDevolverApi = { anio, candidatas: candidatas.sort(porNombre), no_se_tocan: lista.sort(porNombre), sin_cambio: sinCambio };
    return listo({ ...simulado(ev, pendientes), cola_larga: cola });
  }
  if (cuerpo.huella_simulacion !== ev.huella) {
    return fallaConCodigo("El resultado cambió desde que lo revisaste (o falta devolver antes el año en curso): vuelve a simular y revisa la vista previa.", 409, "simulacion_distinta");
  }
  if (!ev.plan.some((f) => f.resultado === "aplicada")) return fallaConCodigo(MENSAJE_SIN_FILAS_DEVOLVER, 409, "sin_filas_aplicables");

  const payload: PayloadColaLarga = {
    lote: {
      id: cuerpo.lote_id,
      confirmacion_id: cuerpo.confirmacion_id,
      proyeccion_id: id,
      tipo: "devolver_cola_larga",
      anio,
      huella_cuerpo: huellaCuerpo,
      calculado_at_esperado: p.calculado_at,
      filtro: {},
      efecto_gm_previsto: [],
      revision_confirmada: false,
      propuestas_gm: [],
      perfil_id: actor.id,
      usuario_nombre: actor.nombre,
    },
    filas: filasPayload(ev),
  };
  const r = await escribir(e, payload, ev, pendientes, actor);
  return r.respuesta ? falla(r.respuesta) : listo({ ...r.data, cola_larga: null });
}

// ─── «Deshacer» (`revertir_cola_larga`), despachado desde `…/lotes/[loteId]/revertir` ───

export type ParametrosDeshacer = {
  lote_id: string;
  filas?: readonly string[];
  nota?: string;
  simular: boolean;
  huella_simulacion?: string;
  /** Deshacer una confirmación: una tanda sin nada que restaurar se omite (devuelve `lote: null`). */
  tolerarSinFilas?: boolean;
};

/** RP7. Deshace UN lote `devolver_cola_larga` (entero o las filas marcadas): restaura la foto en los registros que siguen sin decidir. */
export async function deshacerColaLarga(e: Escenario, lote: LoteDb, o: ParametrosDeshacer, actor: Actor): Promise<Salida<ResultadoLoteApi>> {
  const { d, p, Y } = e;
  const huellaCuerpo = huellaCuerpoDeshacer({ lote_id: o.lote_id, confirmacion_id: lote.confirmacion_id, deshace_lote_id: lote.id, filas: o.filas, nota: o.nota });
  if (!o.simular) {
    const previo = await leerLoteDb(d, o.lote_id);
    if (previo.error) return fallaDb(previo.error, "cola larga: leer el lote de «Deshacer»");
    if (previo.data) {
      if (previo.data.proyeccion_id === p.id && previo.data.huella_cuerpo === huellaCuerpo) return respuestaGuardada(e, previo.data, o.huella_simulacion ?? "");
      return fallaConCodigo(MENSAJE_LOTE_AJENO, 409, "lote_ajeno");
    }
  }
  if (lote.tipo !== "devolver_cola_larga" || lote.proyeccion_id !== p.id) {
    return fallaConCodigo("Ese lote no se puede deshacer: solo se deshace un lote que devolvió cola larga a la propuesta en esta proyección.", 409, "no_revertible");
  }
  const bloqueo = bloqueoDeReversion({ estado: estadoDe(p), calculandoDesde: p.calculando_desde, ahora: sello() });
  if (bloqueo) return fallaRegla(bloqueo);
  if (p.calculado_at === null) return fallaConCodigo(MENSAJE_SIN_CALCULAR, 409, "datos_cambiaron");

  const delLote = await leerFilasDeLoteDb(d, lote.id);
  if (delLote.error) return fallaDb(delLote.error, "cola larga: leer las filas del lote");
  const lineas: LineaDevuelta[] = delLote.data
    .filter((f) => f.resultado === "aplicada")
    .map((f) => ({ fila_id: f.fila_id, fila_clave: f.fila_clave, gm_clave: f.gm_clave, anio: f.anio, anterior: anteriorDeJson(f.anterior) }));
  const deshaces = await leerDeshacesDeLoteDb(d, lote.id);
  if (deshaces.error) return fallaDb(deshaces.error, "cola larga: leer los «Deshacer» del lote");
  const yaFilas = await leerFilasDeLotesDb(d, deshaces.data.filter((l) => l.proyeccion_id === p.id && l.tipo === "revertir_cola_larga").map((l) => l.id));
  if (yaFilas.error) return fallaDb(yaFilas.error, "cola larga: leer lo ya restaurado");
  const yaRevertidas = new Set(yaFilas.data.filter((f) => f.resultado === "aplicada").map((f) => `${f.fila_clave}#${f.anio}`));

  const ids = [...new Set([...lineas.flatMap((l) => (l.fila_id ? [l.fila_id] : [])), ...(o.filas ?? [])])];
  const anioY = lote.anio === Y;
  const nodos = nodosDeFilas(e, ids);
  const compR = await leerCompletas(e, { anio: lote.anio, filaIds: ids, gmlIds: anioY ? nodos.gmlIds : [], gmlIdsGM: [] });
  if (compR.respuesta) return falla(compR.respuesta);
  const completas = compR.data;
  const filas = new Map<string, FilaColaLarga>();
  for (const filaId of ids) {
    const raw = completas.filas.get(filaId) ?? e.porId.get(filaId);
    if (raw) filas.set(filaId, filaColaLargaDe(e, raw, lote.anio));
  }
  const plan = planificarDeshacerColaLarga({ anio: lote.anio, lineas, seleccion: o.filas, yaRevertidas, filas });
  const anteriores = new Map<string, AnteriorDecision>();
  for (const l of lineas) if (l.fila_id && l.anterior) anteriores.set(l.fila_id, l.anterior);
  // S2: qué autores de las fotos siguen existiendo (la función SQL hace la misma comprobación con el perfil bloqueado).
  const autores = [...anteriores.values()].flatMap((x) => (x.decidido_por_id ? [x.decidido_por_id] : []));
  const perfiles = autores.length > 0 ? await leerPerfilesExistentesDb(d, autores) : { data: new Set<string>(), error: null };
  if (perfiles.error) return fallaDb(perfiles.error, "cola larga: leer los autores de las decisiones a restaurar");
  const ev = evaluar({ e, anio: lote.anio, plan, completas, modelos: completas.modelos, anteriores, perfilesExistentes: perfiles.data });
  const pendientes = pendientesDe(e, lote.anio, ev.plan);

  if (o.simular) return listo(conAutorBorrado(simulado(ev, pendientes), ev.autorBorrado));
  if (o.huella_simulacion !== undefined && o.huella_simulacion !== ev.huella) {
    return fallaConCodigo("El resultado cambió desde que lo revisaste: vuelve a simular y revisa el resumen.", 409, "simulacion_distinta");
  }
  if (!ev.plan.some((f) => f.resultado === "aplicada")) {
    if (o.tolerarSinFilas) return listo({ ...simulado(ev, pendientes), simulado: false, lote: null });
    return fallaConCodigo(MENSAJE_SIN_FILAS_DESHACER, 409, "sin_filas_aplicables");
  }
  const payload: PayloadColaLarga = {
    lote: {
      id: o.lote_id,
      confirmacion_id: lote.confirmacion_id,
      proyeccion_id: p.id,
      tipo: "revertir_cola_larga",
      deshace_lote_id: lote.id,
      anio: lote.anio,
      huella_cuerpo: huellaCuerpo,
      calculado_at_esperado: p.calculado_at,
      filtro: {},
      efecto_gm_previsto: [],
      revision_confirmada: false,
      propuestas_gm: [],
      ...(o.nota !== undefined ? { nota: o.nota } : {}),
      perfil_id: actor.id,
      usuario_nombre: actor.nombre,
    },
    filas: filasPayload(ev),
  };
  const escrito = await escribir(e, payload, ev, pendientes, actor);
  return escrito.respuesta ? escrito : listo(conAutorBorrado(escrito.data, ev.autorBorrado));
}

/**
 * Deshace una confirmación de «Devolver la cola larga» entera: un `revertir_cola_larga` por cada lote devuelto con registros aplicados, del más antiguo al más
 * reciente, con los `lote_ids` del navegador (uno por lote, en ese orden). Se detiene en el primer error; un reintento con los mismos ids devuelve lo guardado.
 */
export async function deshacerConfirmacionColaLarga(
  id: string,
  esc: Escenario,
  devueltos: readonly LoteDb[],
  cuerpo: RevertirConfirmacionCuerpo,
  actor: Actor
): Promise<Salida<ResultadoLoteApi[]>> {
  const aDeshacer = devueltos.filter((l) => aResumen(l).aplicadas > 0);
  if (aDeshacer.length !== cuerpo.lote_ids.length) {
    return fallaMensaje(`La confirmación tiene ${aDeshacer.length} ${aDeshacer.length === 1 ? "tanda" : "tandas"} con registros devueltos: hace falta un identificador por cada una.`, 400);
  }
  const salida: ResultadoLoteApi[] = [];
  for (let i = 0; i < aDeshacer.length; i++) {
    // Cada «Deshacer» de `Y` mueve `Y+1` (B2): se vuelve a leer lo necesario antes del siguiente.
    const fresco = i === 0 ? listo(esc) : await cargarEscenario(esc.d, id);
    if (fresco.respuesta) return falla(fresco.respuesta);
    const r = await deshacerColaLarga(fresco.data, aDeshacer[i], { lote_id: cuerpo.lote_ids[i], nota: cuerpo.nota, simular: cuerpo.simular, tolerarSinFilas: true }, actor);
    if (r.respuesta) return falla(r.respuesta);
    salida.push(r.data);
  }
  if (!cuerpo.simular && salida.every((r) => r.lote === null)) return fallaConCodigo(MENSAJE_SIN_FILAS_DESHACER, 409, "sin_filas_aplicables");
  return listo(salida);
}
