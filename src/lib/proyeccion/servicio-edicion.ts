import { supabaseAdmin } from "@/lib/supabase/admin";
import { registrarErrorDb } from "@/lib/api/errores-db";
import type { PostgrestError } from "@supabase/supabase-js";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { cargarCatalogo } from "./contexto";
import {
  actualizarAnioCondicional,
  actualizarComposicionFila,
  actualizarTiendaProyeccion,
  actualizarTotalTiendaCondicional,
  cambiarEstadoProyeccion,
  leerAniosPorIds,
  leerProyeccionDb,
  leerFilasConAnios,
  leerIdentidadFila,
  leerTiendasProyeccion,
  upsertAnios,
  type ProyeccionDb,
} from "./consultas";
import { aplicarCurvaNueva, aplicarDecision, aplicarDecisionTienda, crecimientoDeTienda, fraccionDeTienda, moverTotalTienda, recalcularBaseSiguiente, registroDe, unidadesMadurasDeTienda, type ContextoModelo, type ResultadoDecisionTienda, type TotalesOtrosAnios } from "./decision";
import { notaMoverTotal, totalTiendaTrasMover } from "./apertura-linea";
import { conteosResumen } from "./resumen";
import { ninoDeFilas } from "./servicio";
import { leerDecisionesIa, leerDecisionesLote } from "./servicio-lectura";
import { GENEROS_MATRIZ } from "./tipos-api";
import { explicar, textoCurva } from "./explicar";
import { anioMaduroSoles, mesesCompletos, unidadesMadurasEntero, ventaAnioApertura } from "./tiendas-nuevas";
import { aAnioApi, aFilaModelo, aRegistro, esDecisionMesa, conCamposBrutos, payloadAnioCalculo, payloadAnioDecision, payloadAnioRecalculo, comoJson, type AnioDb, type Catalogo, type FilaConAnios, type TiendaPyDb } from "./persistencia";
import { motivoRechazoAplicarCurva, motivoRechazoDecision, motivoRechazoEdicion, motivoRechazoTotalTienda } from "./reglas";
import {
  aTiendaApi,
  cargarMatriz,
  contextoModelo,
  falla,
  fallaDb,
  fallaMensaje,
  fallaRegla,
  kDe,
  listo,
  parametrosDe,
  proyeccionOr404,
  sello,
  limiteCalculoVivo,
  type Actor,
  type Db,
  type Salida,
} from "./servicio-base";
import type { DecisionCuerpo, DecisionTiendaCuerpo } from "./esquemas";
import { claveBaseDe, type DecisionIaApi, type DecisionLoteApi, type FilaModelo, type RegistroModelo, type RespuestaDecidirFilaApi, type ResumenProyeccion, type TiendaProyeccionApi } from "./tipos";
import { esNotaMesa, notaTrasEdicionManual } from "./nota-mesa";
import { registrarEvento, rolDeEvento, type TipoEvento } from "./viva";
import { rampasDelResumen } from "./historial-reglas";
import { rechazoFoto } from "./viva-reglas";

/**
 * Escrituras de las decisiones sobre una proyección en trabajo (Parte 1 y tiendas nuevas) y "aplicar curva nueva". Todas
 * corren sobre lo guardado, SIN releer venta: milisegundos. Cada una rechaza con `409` si la proyección está cerrada, archivada
 * o calculándose. Solo servidor.
 */

const db = (): Db => supabaseAdmin();

const MENSAJE_TIENDA_CAMBIO = "La tienda cambió mientras editabas; recarga y vuelve a intentar.";
/** 07g (§3.6): un registro que solo se recalcula cambió entre la lectura y la escritura; no se pisa. */
const MENSAJE_CONFLICTO_REGISTROS = "La proyección cambió mientras guardabas; recarga y vuelve a intentar.";
const MENSAJE_GUARDADO_PARCIAL = "No se pudo terminar de guardar el cambio. Recarga la proyección y revisa la tienda antes de volver a intentar.";

const estadoDe = (p: ProyeccionDb) => (p.estado === "cerrada" ? "cerrada" : p.estado === "archivada" ? "archivada" : ("en_trabajo" as const));

const anioValido = (p: ProyeccionDb, anio: number) => anio === p.anio_en_curso || anio === p.anio_en_curso + 1;

/**
 * Última comprobación ANTES de escribir: las decisiones leen y calculan en varias idas a la base; si mientras tanto alguien
 * cerró, archivó o puso a calcular la proyección, no se escribe nada (`409`). Releer es más barato que una transacción y deja
 * la ventana en milisegundos; el cierre y el cálculo, además, se protegen con UPDATE condicional.
 */
async function sigueEditable(d: Db, id: string): Promise<Salida<null>> {
  const r = await proyeccionOr404(d, id);
  if (r.respuesta) return falla(r.respuesta);
  const foto = rechazoFoto(r.data);
  if (foto) return fallaRegla(foto);
  const rechazo = motivoRechazoEdicion({ estado: estadoDe(r.data), calculandoDesde: r.data.calculando_desde, ahora: sello() });
  if (rechazo) return fallaRegla(rechazo);
  return listo(null);
}

/**
 * 07k (R8): inserta el evento del acto y devuelve el actor con su `evento_id`, que cada registro y total de tienda escrito copia. Se llama justo
 * antes de la primera escritura (después de validar). Sobre una foto o una archivada no inserta nada (la escritura se rechaza igual).
 */
async function conEvento(d: Db, p: ProyeccionDb, actor: Actor, tipo: TipoEvento, resumen: Record<string, unknown>): Promise<Salida<Actor>> {
  const e = await registrarEvento(d, { proyeccionId: p.id, tipo, actor: { id: actor.id, nombre: actor.nombre, rol: rolDeEvento(actor.rol) }, resumen }, p);
  if (e.respuesta) return falla(e.respuesta);
  return listo({ ...actor, evento_id: e.data });
}

/**
 * Qué pasa con `decision_ia_fila_id` (07e) del registro cuya decisión se cambia: `string` la escribe («Aceptar IA»), `null` la limpia (cualquier otra
 * decisión) y `undefined` la deja como está (la decisión no cambió). Solo afecta a ese registro; los demás que se reescriben (el año siguiente
 * recalculado por B2, las otras filas de la tienda) conservan su decisión, y con ella su traza.
 *
 * 07g: `decision_lote_id` sigue la misma regla, pero nunca se escribe un id desde aquí: `null` = la decisión individual deja de ser «aprobada en bloque»
 * (R12) y `undefined` = la decisión no cambió (solo el crecimiento propio), así que conserva el lote.
 */
type TrazaIa = { clave: string; anio: number; decision_ia_fila_id: string | null | undefined; decision_lote_id: null | undefined };

/** Escribe los registros de varias filas con su decisión (los decididos ahora llevan quién los decidió). En orden de `(fila_id, anio)`: el mismo que usa `aplicar_lote_proyeccion`, para no interbloquearse. */
async function guardarRegistros(d: Db, filas: readonly FilaModelo[], ids: ReadonlyMap<string, string>, anios: readonly number[], selloDecision: string, actor: Actor, traza?: TrazaIa) {
  const payloads: TablesInsert<"proyeccion_fila_anios">[] = [];
  for (const f of filas) {
    const filaId = ids.get(f.clave);
    if (!filaId) continue;
    for (const r of f.registros) {
      if (!anios.includes(r.anio)) continue;
      const esElDeLaTraza = traza !== undefined && traza.clave === f.clave && traza.anio === r.anio;
      payloads.push(
        payloadAnioDecision(
          filaId,
          r,
          r.decidido_at === selloDecision ? actor.id : undefined,
          esElDeLaTraza ? traza.decision_ia_fila_id : undefined,
          esElDeLaTraza ? traza.decision_lote_id : undefined,
          actor.evento_id ?? undefined
        )
      );
    }
  }
  return upsertAnios(d, enOrdenDeBloqueo(payloads));
}

const enOrdenDeBloqueo = (payloads: TablesInsert<"proyeccion_fila_anios">[]) =>
  [...payloads].sort((x, y) => (x.fila_id < y.fila_id ? -1 : x.fila_id > y.fila_id ? 1 : x.anio - y.anio));

/** Un registro que solo se recalcula: el modelo de hoy y lo que había (con su `updated_at`) cuando se leyó. */
type Recalculado = { filaId: string; registro: RegistroModelo; leido: AnioDb | undefined };

/**
 * 07g (§3.6, R26). Escribe los registros que SOLO se recalculan (la base de `Y+1` que B2 reescribe), sin columnas de decisión y con un `update` condicional por
 * `updated_at`: si otro proceso (otra decisión, un lote de aprobación, un cálculo) tocó el registro después de leerlo, no se pisa y `conflicto` es `true`.
 * Un registro que todavía no existe se inserta (nadie pudo decidirlo). En orden de `(fila_id, anio)`. Se detiene en el primer conflicto.
 */
async function guardarRecalculados(d: Db, items: readonly Recalculado[]): Promise<{ error: PostgrestError | null; conflicto: boolean }> {
  const orden = [...items].sort((x, y) => (x.filaId < y.filaId ? -1 : x.filaId > y.filaId ? 1 : x.registro.anio - y.registro.anio));
  for (const it of orden) {
    if (it.leido === undefined) {
      const ins = await upsertAnios(d, [payloadAnioCalculo(it.filaId, it.registro)]);
      if (ins.error) return { error: ins.error, conflicto: false };
      continue;
    }
    const w = await actualizarAnioCondicional(d, it.leido.id, it.leido.updated_at, payloadAnioRecalculo(it.filaId, it.registro));
    if (w.error) return { error: w.error, conflicto: false };
    if (!w.data) return { error: null, conflicto: true };
  }
  return { error: null, conflicto: false };
}

/**
 * 07g (§3.6). Guarda la decisión de una fila base: PRIMERO el `Y+1` que B2 recalcula (con `update` condicional, solo si se decidió `Y`) y después el registro decidido
 * (la decisión del planner manda: con su `upsert`). Si el `Y+1` cambió mientras tanto, `conflicto` y no se escribió nada. El `Y` de una decisión sobre `Y+1` no se reescribe:
 * no cambió.
 */
async function guardarDecisionBase(d: Db, nuevo: FilaModelo, leida: FilaConAnios, anio: number, anioEnCurso: number, selloDecision: string, actor: Actor, traza: TrazaIa) {
  if (anio === anioEnCurso) {
    const sig = registroDe(nuevo, anioEnCurso + 1);
    if (sig) {
      const w = await guardarRecalculados(d, [{ filaId: leida.id, registro: sig, leido: leida.proyeccion_fila_anios.find((a) => a.anio === anioEnCurso + 1) }]);
      if (w.error || w.conflicto) return w;
    }
  }
  const w = await guardarRegistros(d, [nuevo], new Map([[nuevo.clave, leida.id]]), [anio], selloDecision, actor, traza);
  return { error: w.error, conflicto: false };
}

/**
 * El `resumen` guarda conteos (`decididas`, `filas_para_revision`, `totales`, `avisos`) que son un reflejo de lo decidido, no una foto
 * del momento de calcular: tras cada decisión se rehacen desde las filas actuales (columnas ligeras, sin `historico`) para que la
 * cabecera, el modal de Cerrar y la lista de proyecciones no digan «0 decididas» después de decidir. Es un `UPDATE` condicional
 * (solo en trabajo y sin cálculo vivo); si falla no se pierde la decisión, que ya está guardada: el siguiente refresco lo repone.
 *
 * 0.14.0: con `catalogo` (quien llama ya lo leyó: decidir una fila base de `Y` mueve `B` y `B'` de `Y+1`) también se rehacen `gm_con_nino`, `gm_correccion_nino_pct` y
 * `gm_fuera_base` con las filas de ahora (`ninoDeFilas`, la misma lectura que usa el cierre), para que la lista de «reaprobar» no quede con la foto del cálculo. Solo si
 * el cálculo ya los escribió (método 5). Las decisiones de tienda y «aplicar curva nueva» no mueven `B`: no lo pasan.
 */
export async function refrescarResumen(d: Db, p: ProyeccionDb, catalogo?: Catalogo): Promise<void> {
  const resumen = p.resumen as unknown as ResumenProyeccion | null;
  if (resumen === null || typeof resumen !== "object") return;
  const filas = await leerFilasConAnios(d, p.id, { columnas: "ligeras", soloActivas: true });
  if (filas.error) return;
  const k = kDe(p);
  const Y = p.anio_en_curso;
  const conteos = conteosResumen(
    filas.data.map((f) => ({ clave: f.clave, tienda_id: f.tienda_id, registros: f.proyeccion_fila_anios.filter((a) => a.activo).map((a) => aRegistro(a, null, k, Y)) })),
    Y
  );
  // El `p` de quien llama pudo quedar viejo (otro `calcular` o decisión corrió mientras se leían las filas): se relee el `resumen` justo
  // antes de escribir y SOLO se pisan las claves de conteo, nunca el resto (huella, curvas usadas, versión del método…).
  const fresco = await leerProyeccionDb(d, p.id);
  const actual = fresco.data?.resumen as unknown as ResumenProyeccion | null | undefined;
  if (fresco.error || !fresco.data || fresco.data.estado !== "en_trabajo" || !actual || typeof actual !== "object") return;
  const nino = catalogo !== undefined && Array.isArray(actual.gm_con_nino) ? ninoDeFilas(filas.data, Y, ctxNino(catalogo)) : null;
  const nuevo: ResumenProyeccion = {
    ...actual,
    ...conteos,
    ...(nino ? { gm_con_nino: nino.gm_con_nino, gm_correccion_nino_pct: nino.gm_correccion_nino_pct, gm_fuera_base: nino.gm_fuera_base } : {}),
  };
  await cambiarEstadoProyeccion(d, p.id, "en_trabajo", { resumen: comoJson(nuevo) }, { sinCalculoDesde: limiteCalculoVivo(sello()) });
}

/**
 * Lo que `ninoDeFilas` necesita del catálogo: sus nodos y los géneros de la matriz (HOMBRE y MUJER, por nombre como `generosDeMatriz`; los demás son el Resto).
 */
function ctxNino(catalogo: Catalogo): Parameters<typeof ninoDeFilas>[2] {
  const nodos = [...catalogo.nodos].map(([gml_id, n]) => ({ gml_id, genero_id: n.genero_id, mundo_id: n.mundo_id }));
  const generosMatriz = new Set<string>();
  for (const nombre of GENEROS_MATRIZ) {
    const n = [...catalogo.nodos.values()].find((x) => x.genero.trim().toUpperCase() === nombre);
    if (n) generosMatriz.add(n.genero_id);
  }
  return { nodos, generosMatriz: [...generosMatriz] };
}

const idsDe = (filas: readonly FilaConAnios[]) => new Map(filas.map((f) => [f.clave, f.id]));

/** Las filas de la misma GML-AM (la base y las de tienda) de una fila. */
async function grupoDe(d: Db, proyeccionId: string, gmlId: string, agrupacionMarcaId: string, equivalenciaId: string | null) {
  const r = await leerFilasConAnios(d, proyeccionId, { columnas: "completas", gmlId, agrupacionMarcaId });
  if (r.error) return { data: [] as FilaConAnios[], error: r.error };
  return { data: r.data.filter((f) => (f.equivalencia_id ?? null) === equivalenciaId), error: null };
}

// ─── PUT /filas/[filaId]/anios/[anio] ───

/**
 * Decide el total de un año de una fila: `decidido = null` vuelve a la propuesta, `origen = propuesta` copia la propuesta, `manual`
 * escribe la cifra. En una fila base del año en curso recalcula en el acto la propuesta del año siguiente (B2).
 *
 * `0.15.0` (07e): `opciones.decision_ia_fila_id` lo pasa SOLO la ruta de «Aceptar IA»: escribe `proyeccion_fila_anios.decision_ia_fila_id` (la traza de la
 * propuesta de IA aceptada; la base exige `origen = manual`). Sin él, toda decisión que cambia el registro (cifra a mano, «Aceptar» del método, «Volver a la
 * propuesta») la deja en `null`; solo una petición que no toca la decisión (solo el crecimiento propio) la conserva. El `PUT` de decisión no pasa opciones.
 *
 * `0.10.7` (07b), fila de tienda: aceptar la propuesta la FIJA (`manual`, D1). Si la tienda ya tiene total decidido `D`, el total pasa a
 * `D + Δ` («solo se mueve lo modificado», decisión de Javier) y se guarda como decisión del planner (quién, cuándo y «ajustado desde la
 * línea …»); las demás filas no se mueven y `Σ fijadas ≤ D'` siempre (D3). Sin `D`, solo se fija la fila (la tienda sigue sin decidir) y el
 * año siguiente de la fila se rehace (D2). Con `409 menor_que_vendido` si el total movido queda bajo lo vendido de la tienda en `Y`.
 */
export async function decidirFila(
  id: string,
  filaId: string,
  anio: number,
  cuerpo: DecisionCuerpo,
  actor: Actor,
  opciones?: { decision_ia_fila_id?: string }
): Promise<Salida<RespuestaDecidirFilaApi>> {
  const d = db();
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  if (!anioValido(p, anio)) return fallaMensaje("Ese año no es parte de la proyección.", 404);
  const ahora = sello();

  const grupoFila = await leerIdentidadFila(d, id, filaId);
  if (grupoFila.error) return fallaDb(grupoFila.error, "proyección: leer fila");
  if (!grupoFila.data) return fallaMensaje("Fila no encontrada.", 404);
  const g = grupoFila.data;
  const grupo = await grupoDe(d, id, g.gml_id, g.agrupacion_marca_id, g.equivalencia_id);
  if (grupo.error) return fallaDb(grupo.error, "proyección: leer el grupo de la fila");
  const objetivo = grupo.data.find((f) => f.id === filaId);
  if (!objetivo) return fallaMensaje("Fila no encontrada.", 404);

  const k = kDe(p);
  const Y = p.anio_en_curso;
  const modelos = grupo.data.map((f) => aFilaModelo(f, k, Y));
  const modelo = modelos.find((f) => f.clave === objetivo.clave) as FilaModelo;
  const registro = registroDe(modelo, anio);
  if (!registro) return fallaMensaje("Esa fila no tiene un registro para ese año.", 404);

  // Qué se pide exactamente (solo crecimiento = no se toca la decisión que ya había).
  const soloCrecimiento = cuerpo.decidido === undefined && cuerpo.crecimiento_pct !== undefined && cuerpo.origen === "manual";
  const volver = cuerpo.decidido === null;
  const decidido = volver ? null : soloCrecimiento ? registro.decidido : cuerpo.origen === "propuesta" ? (registro.propuesto ?? 0) : (cuerpo.decidido ?? null);
  const rechazo = motivoRechazoDecision({
    estado: estadoDe(p),
    calculandoDesde: p.calculando_desde,
    ahora,
    filaActiva: objetivo.activo && (objetivo.proyeccion_fila_anios.find((a) => a.anio === anio)?.activo ?? true),
    anio,
    anioEnCurso: Y,
    vendido: registro.vendido,
    propuesto: registro.propuesto,
    decidido: soloCrecimiento ? (registro.decidido ?? null) : volver ? null : (decidido ?? 0),
    origen: soloCrecimiento ? "manual" : cuerpo.origen,
  });
  if (rechazo) return fallaRegla(rechazo);
  if (cuerpo.crecimiento_pct !== undefined && !(modelo.tienda_id === null && anio === Y + 1)) {
    return fallaMensaje("El crecimiento solo se escribe en el año siguiente de una fila de mismas tiendas.", 400);
  }

  const cat = await cargarCatalogo(d);
  if (cat.respuesta) return falla(cat.respuesta);
  const tiendasRows = await leerTiendasProyeccion(d, id);
  if (tiendasRows.error) return fallaDb(tiendasRows.error, "proyección: leer tiendas");
  const parametros = parametrosDe(p.parametros);
  const foto = await cargarMatriz(d, p);
  if (foto.respuesta) return falla(foto.respuesta);
  const ctx = contextoModelo(p, parametros, cat.data.catalogo, tiendasRows.data, modelos, foto.data);

  const tiendasDeLaFila = modelos.filter((f) => f.tienda_id !== null);
  const nuevo = aplicarDecision(
    modelo,
    tiendasDeLaFila,
    anio,
    {
      decidido: soloCrecimiento ? (registro.decidido ?? null) : volver ? null : (decidido ?? null),
      origen: soloCrecimiento ? "manual" : cuerpo.origen,
      // 07j E2 (QA final): decidir a mano una fila escrita por la mesa no conserva la nota «Mesa de decisión…» (salvo que se escriba otra).
      nota: notaTrasEdicionManual({ anterior: registro.nota, pedida: cuerpo.nota, volver, soloCrecimiento }),
      crecimiento_pct: cuerpo.crecimiento_pct,
      decidido_por_nombre: actor.nombre,
      decidido_at: ahora,
    },
    ctx
  );

  // Traza de «Aceptar IA» del registro decidido (ver `TrazaIa`). Con la opción y una cifra manual: se escribe; sin ella: se limpia; sin cambio de decisión: se conserva.
  const registroDecidido = registroDe(nuevo, anio);
  const traza: TrazaIa = {
    clave: modelo.clave,
    anio,
    decision_ia_fila_id: soloCrecimiento
      ? undefined
      : opciones?.decision_ia_fila_id !== undefined && registroDecidido?.origen === "manual" && registroDecidido.decidido !== null
        ? opciones.decision_ia_fila_id
        : null,
    // 07g (R12): una decisión individual que cambia el registro lo saca del lote; solo el crecimiento propio lo conserva.
    decision_lote_id: soloCrecimiento ? undefined : null,
  };

  // 07k (R8): el evento `decision` (o `ia`) va justo después de la última comprobación de que sigue editable y antes de la primera escritura.
  const actorConEvento = () =>
    conEvento(d, p, actor, opciones?.decision_ia_fila_id !== undefined ? "ia" : "decision", {
      fila_id: filaId,
      clave: modelo.clave,
      anio,
      decidido_antes: registro.decidido,
      decidido_despues: registroDecidido?.decidido ?? null,
      origen: registroDecidido?.origen ?? null,
      solo_crecimiento: soloCrecimiento,
    });

  if (modelo.tienda_id === null) {
    // Justo antes de la primera escritura: cuanto menos se lee entre esta comprobación y el guardado, menos crece la ventana con un cierre.
    const editable = await sigueEditable(d, id);
    if (editable.respuesta) return falla(editable.respuesta);
    const conActo = await actorConEvento();
    if (conActo.respuesta) return falla(conActo.respuesta);
    actor = conActo.data;
    const w = await guardarDecisionBase(d, nuevo, objetivo, anio, Y, ahora, actor, traza);
    if (w.error) return fallaDb(w.error, "proyección: guardar la decisión");
    if (w.conflicto) return fallaMensaje(MENSAJE_CONFLICTO_REGISTROS, 409, "conflicto");
    await refrescarResumen(d, p, cat.data.catalogo);
    const r = registroDe(nuevo, anio) as NonNullable<ReturnType<typeof registroDe>>;
    const api = conCamposBrutos(aAnioApi(r), nuevo, Y, ctx.crecimientoDe);
    return listo({ ...api, decision_ia: await decisionIaGuardada(d, objetivo, anio, traza.decision_ia_fila_id), decision_lote: await decisionLoteGuardada(d, objetivo, anio, traza.decision_lote_id) });
  }

  // Una fila de tienda: se guarda su cifra y, si la tienda ya tiene total decidido, ese total se mueve en lo que cambió la fila.
  const tiendaId = modelo.tienda_id;
  const filaTienda = tiendasRows.data.find((t) => t.tienda_id === tiendaId && t.anio === anio && t.activo);
  let mover: { decidido: number; nota: string | null } | null = null;
  const registroNuevo = registroDe(nuevo, anio);
  if (filaTienda && filaTienda.decidido !== null && !volver && registroNuevo) {
    // Σ de lo fijado a mano en TODAS las filas de la tienda (con la nueva): el total nunca queda por debajo (D3).
    // Solo cuentan filas y años activos: una fila desactivada no «fija» nada en el total de la tienda.
    const deLaTienda = await leerFilasConAnios(d, id, { columnas: "completas", tiendaId, soloActivas: true });
    if (deLaTienda.error) return fallaDb(deLaTienda.error, "proyección: leer las filas de la tienda");
    const modelosTienda = deLaTienda.data
      .filter((f) => f.activo)
      .map((f) => aFilaModelo({ ...f, proyeccion_fila_anios: f.proyeccion_fila_anios.filter((a) => a.activo) }, k, Y))
      .map((f) => (f.clave === nuevo.clave ? nuevo : f));
    const sumaFijadas = modelosTienda.reduce((s, f) => {
      const r = registroDe(f, anio);
      return s + (r && r.origen === "manual" && r.decidido !== null ? r.decidido : 0);
    }, 0);
    const total = totalTiendaTrasMover({ decidido: filaTienda.decidido, vigenteAnterior: registro.vigente, vigenteNuevo: registroNuevo.vigente ?? 0, sumaFijadas });
    const rechazoTotal = motivoRechazoTotalTienda({ anio, anioEnCurso: Y, nuevoTotal: total, vendidoTienda: filaTienda.vendido });
    if (rechazoTotal) return fallaRegla(rechazoTotal);
    const nodo = cat.data.catalogo.nodos.get(g.gml_id);
    const linea = nodo ? `${nodo.genero} · ${nodo.mundo} · ${nodo.linea}` : "de esta fila";
    // El total lo mueve ahora una persona: la nota de la mesa no se arrastra (H3), se cita solo la línea que lo movió.
    mover = { decidido: total, nota: notaMoverTotal(esNotaMesa(filaTienda.nota) ? null : filaTienda.nota, linea) };
  }

  // Justo antes de la primera escritura (ver arriba).
  const editable = await sigueEditable(d, id);
  if (editable.respuesta) return falla(editable.respuesta);
  const conActo = await actorConEvento();
  if (conActo.respuesta) return falla(conActo.respuesta);
  actor = conActo.data;
  // Bloqueo optimista: el total nuevo es `D + Δ` sobre el `D` que se leyó; si otro PUT lo movió entretanto, el UPDATE condicional no toca
  // ninguna fila y se responde 409 SIN haber escrito la fila (el total se mueve ANTES de guardarla, así no queda nada a medias).
  if (mover && filaTienda) {
    const bloqueo = await actualizarTotalTiendaCondicional(d, filaTienda.id, filaTienda.decidido, {
      decidido: mover.decidido,
      origen: "manual",
      nota: mover.nota,
      decidido_at: ahora,
      decidido_por_id: actor.id,
      decidido_por_nombre: actor.nombre,
      ...(actor.evento_id ? { evento_id: actor.evento_id } : {}),
    });
    if (bloqueo.error) return fallaDb(bloqueo.error, "proyección: mover el total de la tienda");
    if (!bloqueo.data) return fallaMensaje(MENSAJE_TIENDA_CAMBIO, 409, "conflicto");
  }
  const w = await guardarRegistros(d, [nuevo], idsDe(grupo.data), [anio], ahora, actor, traza);
  if (w.error) {
    // La fila no se escribió: se devuelve el total a como estaba (solo si nadie lo movió después).
    if (mover && filaTienda) {
      await actualizarTotalTiendaCondicional(d, filaTienda.id, mover.decidido, {
        decidido: filaTienda.decidido,
        origen: filaTienda.origen,
        nota: filaTienda.nota,
        decidido_at: filaTienda.decidido_at,
        decidido_por_id: filaTienda.decidido_por_id,
        decidido_por_nombre: filaTienda.decidido_por_nombre,
      });
    }
    return fallaDb(w.error, "proyección: guardar la decisión");
  }
  const fila = await propagarTienda(d, p, parametros, cat.data.catalogo, tiendasRows.data, ctx, tiendaId, anio, actor, ahora, null, mover);
  if (fila.respuesta) return falla(fila.respuesta);
  await refrescarResumen(d, p);
  const recargada = await grupoDe(d, id, g.gml_id, g.agrupacion_marca_id, g.equivalencia_id);
  if (recargada.error) return fallaDb(recargada.error, "proyección: releer la fila");
  const r = recargada.data.find((f) => f.id === filaId);
  const reg = r ? aFilaModelo(r, k, Y).registros.find((x) => x.anio === anio) : undefined;
  const t = fila.data.tienda;
  return listo({ ...aAnioApi(reg ?? registro), tienda: { anio, decidido: t.decidido, suma_filas: t.suma_filas ?? 0 } });
}

/**
 * La traza de IA que quedó en el registro tras decidir, lista para la respuesta: la recién escrita, `null` si se limpió, o la que ya tenía el registro
 * si la decisión no cambió. Es solo para mostrar: si la lectura falla se responde sin traza (la decisión ya está guardada; el siguiente refresco la trae).
 */
async function decisionIaGuardada(d: Db, objetivo: FilaConAnios, anio: number, escrita: string | null | undefined): Promise<DecisionIaApi | null> {
  const id = escrita === undefined ? (objetivo.proyeccion_fila_anios.find((a) => a.anio === anio)?.decision_ia_fila_id ?? null) : escrita;
  if (id === null) return null;
  const registro = objetivo.proyeccion_fila_anios.find((a) => a.anio === anio);
  if (!registro) return null;
  // `leerDecisionesIa` lee por las trazas que traen las filas: se le pasa el registro con la traza que quedó.
  const r = await leerDecisionesIa(d, [{ ...objetivo, proyeccion_fila_anios: [{ ...registro, decision_ia_fila_id: id }] }]);
  if (r.respuesta) return null;
  return r.data.get(registro.id) ?? null;
}

/**
 * El lote que quedó en el registro tras decidir, para la respuesta: `null` si la decisión lo sacó del lote (R12) o el que ya tenía si solo cambió el crecimiento
 * propio. Solo para mostrar: si la lectura falla se responde sin lote.
 */
async function decisionLoteGuardada(d: Db, objetivo: FilaConAnios, anio: number, escrita: null | undefined): Promise<DecisionLoteApi | null> {
  if (escrita === null) return null;
  const registro = objetivo.proyeccion_fila_anios.find((a) => a.anio === anio);
  if (!registro?.decision_lote_id) return null;
  const r = await leerDecisionesLote(d, [{ ...objetivo, proyeccion_fila_anios: [registro] }]);
  if (r.respuesta) return null;
  const x = r.data.get(registro.id);
  return x && !esDecisionMesa(x) ? x : null;
}

/** Fallo de base a mitad de `propagarTienda`: lo ya guardado puede ser parcial. Detalle crudo al log; al usuario, que recargue. */
function fallaGuardado(e: Parameters<typeof registrarErrorDb>[0], contexto: string): Salida<never> {
  registrarErrorDb(e, contexto);
  return fallaMensaje(MENSAJE_GUARDADO_PARCIAL, 500, "guardado_parcial");
}

/**
 * Tras fijar una fila de tienda: re-escala las demás con el total decidido de la tienda (si lo hay) y propaga a la base del año
 * siguiente (B2) si la tienda pasa a `M(Y+1)`.
 */
async function propagarTienda(
  d: Db,
  p: ProyeccionDb,
  parametros: ReturnType<typeof parametrosDe>,
  catalogo: Catalogo,
  tiendasRows: readonly TiendaPyDb[],
  ctx: ContextoModelo,
  tiendaId: string,
  anio: number,
  actor: Actor,
  ahora: string,
  decision: { decidido: number | null; origen: "propuesta" | "manual"; nota?: string | null; rampa?: readonly number[] | null } | null,
  /** `0.10.7`: el total de la tienda pasa a este valor (decisión explícita del planner) sin re-escalar las demás filas. */
  mover: { decidido: number; nota: string | null } | null = null
): Promise<Salida<{ tienda: TiendaProyeccionApi; filas_base_recalculadas: number }>> {
  const k = kDe(p);
  const Y = p.anio_en_curso;
  const filas = await leerFilasConAnios(d, p.id, { columnas: "completas", tiendaId });
  if (filas.error) return fallaGuardado(filas.error, "proyección: leer las filas de la tienda");
  const modelos = filas.data.map((f) => aFilaModelo(f, k, Y));
  const fila = tiendasRows.find((t) => t.tienda_id === tiendaId && t.anio === anio);

  // Total decidido de la tienda en sus OTROS años: al rehacer uno (p. ej. `Y+1` tras editar `Y`) se vuelve a aplicar, para que `Σ filas = D` en los dos.
  const otrosTotales: TotalesOtrosAnios = new Map(
    tiendasRows
      .filter((t) => t.tienda_id === tiendaId && t.anio !== anio && t.activo && t.decidido !== null)
      .map((t) => [t.anio, { decidido: t.decidido as number, decidido_por_nombre: t.decidido_por_nombre, decidido_at: t.decidido_at }] as const)
  );
  const D = decision ?? (fila && fila.decidido !== null ? { decidido: fila.decidido, origen: (fila.origen === "propuesta" ? "propuesta" : "manual") as "propuesta" | "manual", nota: fila.nota } : null);
  const r: ResultadoDecisionTienda = mover
    ? moverTotalTienda({ filas: modelos, tiendaId, anio, decision: mover, ctx, otrosTotales })
    : aplicarDecisionTienda({
        filas: modelos,
        tiendaId,
        anio,
        decision: D
          ? { decidido: D.decidido, origen: D.origen, nota: D.nota ?? null, rampa: decision?.rampa ?? null, decidido_por_nombre: actor.nombre, decidido_at: ahora }
          : { decidido: null, origen: "manual", rampa: null },
        ctx,
        otrosTotales,
      });
  // Sin total decidido `aplicarDecisionTienda` solo suelta las escaladas huérfanas y conserva las fijadas (`manual`); además rehace el año
  // siguiente de la tienda (D2): por eso se guardan SIEMPRE sus filas, no las leídas.
  const filasFinales = r.filas;
  const anios = decision?.rampa ? [Y, Y + 1] : [anio, ...(anio === Y ? [Y + 1] : [])];
  const ids = idsDe(filas.data);
  // Otra vez justo antes de escribir: desde la comprobación del handler se han leído filas y tiendas.
  const editable = await sigueEditable(d, p.id);
  if (editable.respuesta) return falla(editable.respuesta);
  const w = await guardarRegistros(d, filasFinales, ids, anios, ahora, actor);
  if (w.error) return fallaGuardado(w.error, "proyección: guardar las filas de la tienda");

  // Totales de la tienda (ambos años) y su decisión.
  // Con una rampa nueva `F` cambia: las unidades maduras (de la tienda y de cada fila) se rehacen con la rampa efectiva.
  const maduras = decision?.rampa ? unidadesMadurasDeTienda(filasFinales, ctx.tiendas.get(tiendaId), decision.rampa) : null;
  if (maduras) {
    for (const f of filasFinales) {
      const md = maduras.porFila.get(f.clave);
      const filaId = ids.get(f.clave);
      if (md === undefined || !filaId || !f.composicion) continue;
      const e = await actualizarComposicionFila(d, filaId, comoJson({ ...f.composicion, unidades_maduras: md }));
      if (e.error) return fallaGuardado(e.error, "proyección: guardar la composición de la tienda");
    }
  }
  const filasDeLaTienda = tiendasRows.filter((t) => t.tienda_id === tiendaId);
  for (const t of filasDeLaTienda) {
    const registros = filasFinales.map((f) => registroDe(f, t.anio)).filter((x): x is NonNullable<typeof x> => x !== undefined);
    const vendido = registros.reduce((s, x) => s + x.vendido, 0);
    const propuesto = registros.some((x) => x.propuesto !== null) ? registros.reduce((s, x) => s + (x.propuesto ?? 0), 0) : null;
    const esEste = t.anio === anio;
    const cambio: Parameters<typeof actualizarTiendaProyeccion>[2] = { vendido, propuesto };
    if (decision?.rampa) cambio.rampa = [...decision.rampa];
    if (maduras && t.bloque === "nuevas") cambio.unidades_maduras = unidadesMadurasEntero(maduras.total);
    if (esEste && (decision || mover)) {
      const D2 = r.tienda;
      cambio.decidido = D2.decidido;
      cambio.origen = D2.origen;
      cambio.propuesta_al_decidir = D2.propuesta_al_decidir;
      cambio.nota = D2.nota;
      cambio.decidido_at = D2.decidido === null ? null : ahora;
      cambio.decidido_por_id = D2.decidido === null ? null : actor.id;
      cambio.decidido_por_nombre = D2.decidido === null ? null : actor.nombre;
      if (actor.evento_id) cambio.evento_id = actor.evento_id;
    }
    const act = await actualizarTiendaProyeccion(d, t.id, cambio);
    if (act.error) return fallaGuardado(act.error, "proyección: guardar la tienda");
  }

  // B2: la base del año siguiente de cada GML-AM de la tienda que pasa a `M(Y+1)`.
  let recalculadas = 0;
  if (anio === Y && ctx.mismasSiguiente.has(tiendaId)) {
    const claves = [...new Set(filasFinales.filter((f) => registroDe(f, Y)?.bloque === "nuevas").map((f) => claveBaseDe(f.clave)))];
    const gmlIds = [...new Set(claves.map((c) => c.split("|")[1]))];
    const grupo = await leerFilasConAnios(d, p.id, { columnas: "completas", gmlIds });
    if (grupo.error) return fallaGuardado(grupo.error, "proyección: leer las filas base");
    const todas = grupo.data.map((f) => aFilaModelo(f, k, Y));
    const sustituidas = new Map(filasFinales.map((f) => [f.clave, f]));
    const conCambios = todas.map((f) => sustituidas.get(f.clave) ?? f);
    const porClave = new Map<string, FilaModelo[]>();
    for (const f of conCambios) if (f.tienda_id !== null) porClave.set(claveBaseDe(f.clave), [...(porClave.get(claveBaseDe(f.clave)) ?? []), f]);
    const bases = conCambios.filter((f) => f.tienda_id === null && claves.includes(f.clave));
    const nuevasBases = bases.map((b) => recalcularBaseSiguiente(b, porClave.get(b.clave) ?? [], ctx));
    const idsBase = idsDe(grupo.data);
    // 07g (§3.6): la base de `Y+1` solo se recalcula (nadie la decidió ahora): `update` condicional y sin columnas de decisión, para no pisar una decisión (de una persona o de un lote) tomada mientras tanto.
    const recalculados: Recalculado[] = [];
    for (const b of nuevasBases) {
      const filaId = idsBase.get(b.clave);
      const registro = registroDe(b, Y + 1);
      if (!filaId || !registro) continue;
      recalculados.push({ filaId, registro, leido: grupo.data.find((f) => f.id === filaId)?.proyeccion_fila_anios.find((a) => a.anio === Y + 1) });
    }
    const wb = await guardarRecalculados(d, recalculados);
    if (wb.error) return fallaGuardado(wb.error, "proyección: guardar la base del año siguiente");
    if (wb.conflicto) return fallaMensaje(MENSAJE_CONFLICTO_REGISTROS, 409, "conflicto");
    recalculadas = nuevasBases.length;
  }

  const tiendasActual = await leerTiendasProyeccion(d, p.id);
  if (tiendasActual.error) return fallaGuardado(tiendasActual.error, "proyección: releer tiendas");
  const rowFinal = tiendasActual.data.find((t) => t.tienda_id === tiendaId && t.anio === anio);
  if (!rowFinal) return fallaMensaje("La tienda no está en esa proyección.", 404);
  // Las filas de la tienda no viajan en la respuesta (pesan mucho): se piden con `GET …/tiendas/[tiendaId]/filas?anio=`.
  // Suma de lo vigente de las filas de la tienda en ese año y cuántas están fijadas (la tarjeta y la respuesta de una fila la usan).
  const regsAnio = filasFinales.map((f) => registroDe(f, anio)).filter((x): x is RegistroModelo => x !== undefined);
  const resumenFilas = {
    suma_filas: regsAnio.length === 0 ? null : regsAnio.reduce((s, x) => s + (x.vigente ?? 0), 0),
    filas_fijadas: regsAnio.filter((x) => x.origen === "manual" && x.decidido !== null).length,
  };
  return listo({ tienda: aTiendaApi(rowFinal, [], catalogo, parametros, p, resumenFilas), filas_base_recalculadas: recalculadas });
}

// ─── PUT /tiendas/[tiendaId]/anios/[anio] ───

/**
 * Decide el total de una tienda nueva (o cierre) en un año, o cambia su rampa. Reescala sus filas no fijadas (`escalada`); si la
 * tienda de `Y` pasa a `M(Y+1)` recalcula en el acto la propuesta de `Y+1` de las filas base de sus GML-AM (B2).
 */
export async function decidirTienda(id: string, tiendaId: string, anio: number, cuerpo: DecisionTiendaCuerpo, actor: Actor): Promise<Salida<TiendaProyeccionApi & { filas_base_recalculadas: number }>> {
  const d = db();
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  if (!anioValido(p, anio)) return fallaMensaje("Ese año no es parte de la proyección.", 404);
  const ahora = sello();
  const rechazo = motivoRechazoEdicion({ estado: estadoDe(p), calculandoDesde: p.calculando_desde, ahora });
  if (rechazo) return fallaRegla(rechazo);

  const tiendasRows = await leerTiendasProyeccion(d, id);
  if (tiendasRows.error) return fallaDb(tiendasRows.error, "proyección: leer tiendas");
  const fila = tiendasRows.data.find((t) => t.tienda_id === tiendaId && t.anio === anio && t.activo);
  if (!fila) return fallaMensaje("La tienda no está en esa proyección para ese año.", 404);

  const k = kDe(p);
  const Y = p.anio_en_curso;
  const soloRampa = cuerpo.decidido === undefined && cuerpo.rampa !== undefined;
  const volver = cuerpo.decidido === null;
  let decidido: number | null;
  if (volver) decidido = null;
  else if (soloRampa) decidido = fila.decidido;
  else if (cuerpo.origen === "propuesta") decidido = fila.propuesto === null ? null : fila.propuesto;
  else decidido = cuerpo.decidido ?? null;

  if (!volver && !soloRampa && cuerpo.origen === "propuesta" && fila.propuesto === null) {
    return fallaMensaje("No hay propuesta que aceptar: escribe el total.", 409, "sin_propuesta");
  }
  if (decidido !== null && anio === Y && decidido < fila.vendido && !soloRampa) {
    return fallaMensaje(`El total de ${anio} no puede ser menor que lo ya vendido (${fila.vendido.toLocaleString("es-PE")}).`, 409, "menor_que_vendido");
  }

  const cat = await cargarCatalogo(d);
  if (cat.respuesta) return falla(cat.respuesta);
  const parametros = parametrosDe(p.parametros);
  const filas = await leerFilasConAnios(d, id, { columnas: "completas", tiendaId });
  if (filas.error) return fallaDb(filas.error, "proyección: leer las filas de la tienda");
  const foto = await cargarMatriz(d, p);
  if (foto.respuesta) return falla(foto.respuesta);
  const ctx = contextoModelo(p, parametros, cat.data.catalogo, tiendasRows.data, filas.data.map((f) => aFilaModelo(f, k, Y)), foto.data);

  // 07k E2a (decisión 438): con rampa en el cuerpo, el resumen guarda también la rampa de antes y la de después para que el Historial diga a cuál volver.
  const conActo = await conEvento(d, p, actor, "decision_tienda", {
    tienda_id: tiendaId,
    anio,
    decidido_antes: fila.decidido,
    decidido_despues: decidido,
    solo_rampa: soloRampa,
    rampa: cuerpo.rampa !== undefined,
    ...rampasDelResumen(fila.rampa, cuerpo.rampa),
  });
  if (conActo.respuesta) return falla(conActo.respuesta);
  const resultado = await propagarTienda(d, p, parametros, cat.data.catalogo, tiendasRows.data, ctx, tiendaId, anio, conActo.data, ahora, {
    decidido,
    origen: soloRampa ? (fila.origen === "propuesta" ? "propuesta" : "manual") : cuerpo.origen,
    // 07j E2 (recheck de QA, H3): la misma regla que en los registros: decidir a mano un total movido por la mesa no conserva la nota «Mesa de
    // decisión…» (salvo que se escriba otra); tocar solo la rampa no cambia la decisión y la conserva.
    nota: notaTrasEdicionManual({ anterior: fila.nota, pedida: cuerpo.nota, volver, soloCrecimiento: soloRampa }),
    rampa: cuerpo.rampa ?? null,
  });
  if (resultado.respuesta) return falla(resultado.respuesta);
  await refrescarResumen(d, p);

  // La frase de la tarjeta se rehace solo si cambió la rampa (lo único que la altera); si no, queda la que se guardó al calcular.
  const t = resultado.data.tienda;
  if (cuerpo.rampa === undefined) return listo({ ...t, filas_base_recalculadas: resultado.data.filas_base_recalculadas });
  // Todas las curvas que usan las filas de la tienda (una tienda con varias líneas no usa una sola).
  const curvasUsadas = [
    ...new Set(
      filas.data
        .map((f) => textoCurva(aFilaModelo(f, k, Y).curva_origen.map((o) => ({ nombre: ctx.nombresCurva.get(o.agrupacion_id) ?? "curva", version: o.version, peso: o.peso }))))
        .filter((x): x is string => x !== null)
    ),
  ];
  // `F`, `S = 12 V` y `E = 12 V F` con la rampa nueva (la frase de una apertura los nombra).
  const modelosTienda = filas.data.map((f) => aFilaModelo(f, k, Y));
  const fraccion = t.bloque === "nuevas" ? fraccionDeTienda(modelosTienda, ctx.tiendas.get(tiendaId), t.rampa) : null;
  // El % (bruto) de una tienda `maduro_propio`: el efectivo de sus combinaciones, no el de la proyección.
  const crec = t.bloque === "nuevas" && t.metodo === "maduro_propio" ? crecimientoDeTienda(modelosTienda, anio, ctx.tiendas.get(tiendaId), t.rampa, ctx) : null;
  const frase = explicar({
    metodo: t.metodo,
    anio,
    anioEnCurso: Y,
    k: anio === Y ? k : 0,
    vendido: t.vendido,
    propuesto: t.propuesto,
    curvaTexto: curvasUsadas.length > 0 ? curvasUsadas.join("; ") : null,
    tienda: { codigo: t.codigo, nombre: t.nombre },
    referente: t.referente?.codigo ?? null,
    origenComposicion: t.origen_composicion,
    ventaEsperada: t.venta_esperada,
    unidadesMaduras: t.unidades_maduras,
    rampa: t.rampa,
    apertura: t.bloque === "nuevas" ? t.fecha_usada : null,
    fechaCierre: t.bloque === "cierres" ? t.fecha_usada : null,
    mesesCompletos: t.bloque === "nuevas" ? mesesCompletos(t.fecha_usada, Y, k) : 0,
    referenciaAlternativa: t.referencia_alternativa,
    referenciaTresMeses: t.referencia_tres_meses,
    fraccionAnioApertura: fraccion,
    anioMaduroSoles: t.bloque === "nuevas" && t.venta_esperada !== null ? anioMaduroSoles(t.venta_esperada) : null,
    ventaAnioApertura: fraccion !== null && t.venta_esperada !== null ? ventaAnioApertura(t.venta_esperada, fraccion) : null,
    crecimiento: crec?.pct ?? foto.data.resto.pct,
    ...(crec ? { crecimientoOrigen: { origen: crec.origen, celda: crec.celda }, crecimientoPonderado: crec.ponderado } : {}),
  });
  const fila2 = (await leerTiendasProyeccion(d, id)).data.find((x) => x.tienda_id === tiendaId && x.anio === anio);
  if (fila2) {
    const actualizado = await actualizarTiendaProyeccion(d, fila2.id, { explicacion: frase });
    if (actualizado.error) return fallaDb(actualizado.error, "proyección: guardar la explicación");
  }
  return listo({ ...resultado.data.tienda, explicacion: frase, filas_base_recalculadas: resultado.data.filas_base_recalculadas });
}

// ─── POST /aplicar-curva ───

/**
 * I8. Copia `meses_propuestos` → `meses` y `curva_origen_propuesta` → `curva_origen_usada` en los registros indicados que tengan
 * `meses_propuestos`; devuelve cuántos. Sobre una cerrada es `409`: una cerrada nunca se vuelve a repartir.
 */
export async function aplicarCurva(id: string, cuerpo: { fila_anio_ids?: string[]; gml_id?: string; anio?: number }, actor?: Actor): Promise<Salida<{ aplicadas: number }>> {
  const d = db();
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  const rechazo = motivoRechazoAplicarCurva({ estado: estadoDe(pR.data), calculandoDesde: pR.data.calculando_desde, ahora: sello() });
  if (rechazo) return fallaRegla(rechazo);

  type Anio = FilaConAnios["proyeccion_fila_anios"][number];
  let registros: { id: string; anio: Anio }[] = [];
  if (cuerpo.fila_anio_ids) {
    const r = await leerAniosPorIds(d, cuerpo.fila_anio_ids);
    if (r.error) return fallaDb(r.error, "proyección: leer registros");
    registros = r.data.filter((a) => a.proyeccion_filas?.proyeccion_id === id).map((a) => ({ id: a.id, anio: a }));
  } else if (cuerpo.gml_id) {
    const r = await leerFilasConAnios(d, id, { columnas: "completas", gmlId: cuerpo.gml_id, soloActivas: true });
    if (r.error) return fallaDb(r.error, "proyección: leer la línea");
    for (const f of r.data) for (const a of f.proyeccion_fila_anios) if (a.activo && (cuerpo.anio === undefined || a.anio === cuerpo.anio)) registros.push({ id: a.id, anio: a });
  }

  // Un solo `upsert` en lote con las columnas de la curva (no se tocan las decisiones ni el resto del registro).
  const k = kDe(pR.data);
  const lote: TablesInsert<"proyeccion_fila_anios">[] = [];
  for (const x of registros) {
    if (!x.anio.activo || x.anio.meses_propuestos === null || x.anio.meses_propuestos === undefined) continue;
    const nuevo = aplicarCurvaNueva(aRegistro(x.anio, null, k, pR.data.anio_en_curso));
    lote.push({
      fila_id: x.anio.fila_id,
      anio: x.anio.anio,
      bloque: x.anio.bloque,
      meses: nuevo.meses,
      meses_propuestos: null,
      curva_origen_usada: comoJson(nuevo.curva_origen_usada),
      curva_origen_propuesta: null,
      avisos: comoJson(nuevo.avisos),
    });
  }
  if (lote.length > 0) {
    const editable = await sigueEditable(d, id);
    if (editable.respuesta) return falla(editable.respuesta);
    if (actor) {
      const ev = await conEvento(d, pR.data, actor, "aplicar_curva", { registros: lote.length, gml_id: cuerpo.gml_id ?? null, anio: cuerpo.anio ?? null });
      if (ev.respuesta) return falla(ev.respuesta);
    }
    const r = await upsertAnios(d, lote);
    if (r.error) return fallaDb(r.error, "proyección: aplicar la curva nueva");
    await refrescarResumen(d, pR.data);
  }
  const aplicadas = lote.length;
  return listo({ aplicadas });
}
