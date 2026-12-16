import { esAdmin, type RolPlanificacion } from "@/lib/auth/roles";
import { createHash } from "node:crypto";
import type { PostgrestError } from "@supabase/supabase-js";
import { error as errorRespuesta, errorConCodigo, errorConDetalle } from "@/lib/api/respuestas";
import { leerCargasPublicadas, leerTiendas } from "@/lib/curvas/consultas";
import { hastaPorDefecto } from "@/lib/curvas/anios";
import { huellaCargas } from "@/lib/curvas/huellas";
import type { TiendaMaestro } from "@/lib/curvas/tipos";
import { CacheDireccion } from "@/lib/direccion/cache";
import { leerMaestros, type MaestrosDireccion } from "@/lib/direccion/contexto";
import { PLAZO_COLA_VENTA_MS, respuestaColaLlena, semaforoVenta } from "@/lib/direccion/semaforo";
import { leerMesesDeAnio, listarProyeccionesDb, type ProyeccionDb } from "@/lib/proyeccion/consultas";
import { falla, fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { leerVentaSeguimiento } from "@/lib/seguimiento/consultas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { hoyLima } from "@/lib/tiendas/estado";
import { aviso, MENSAJES, MENSAJES_DECISION_INVALIDA, mesCorto, unicos, type ContextoTexto } from "./avisos";
import {
  actualizarLamina,
  cambiarActivoVinculos,
  guardarCorrida,
  leerAgrupacionesActivas,
  leerAniosConCorridas,
  leerCorridaPorId,
  leerDecisionesDeLaminas,
  leerCorridasDelAnio,
  leerEstadoLaminas,
  leerFotoDecision,
  leerGenerosConCodigo,
  leerGruposGmle,
  leerLamina,
  leerLaminas,
  leerPlanLuis,
  leerValoresCorrida,
  leerVector2,
  leerVentaMotor,
  leerVersionesLamina,
  leerVinculos,
  leerVinculosInactivos,
  registrarDecision,
  type CorridaDb,
  type CorridaLeida,
  type DecisionDb,
  type EstadoLaminaDb,
  type FilaVector2,
  type GrupoGmleDb,
  type LaminaDb,
  type PlanLuisDb,
  type VinculoDb,
  type Vector2Leido,
} from "./consultas";
import {
  ajustesDe,
  aprobacionVigente,
  comoAprobacionVigente,
  dCierreDe,
  diferenciasEntreVersiones,
  dSiguienteDe,
  esImportada,
  estadoDesdeResumen,
  fotoAprobacion,
  fotoDe,
  limpiarAjustes,
  limpiarMix,
  numeros,
  pesosSiguienteDeFoto,
  repartidasAlImportar,
  tiendasNoEditables,
} from "./decisiones";
import { MIN_NOTA_MESA, parametrosMotorSchema, type AjustesCuerpo, type AprobarCuerpo, type CorridaCuerpo, type EditarLaminaCuerpo, type EstadoQuery, type LaminaQuery, type MesaQuery, type RetirarCuerpo } from "./esquemas";
import { cifraDeFuente, cifrasLamina, fuentesDistintas, totalAperturas, totalVigenteSiguiente, type CifrasLamina } from "./fuentes";
import {
  ajustesOtraComposicion,
  avisosTamano,
  catalogoInicializado,
  coincideBusqueda,
  desgloseGml,
  gmlDelArbol,
  grupoPantallaDe,
  laminaPropiaPosible,
  laminasConAprobacionVigente,
  mezclaMundos,
  NOMBRES_GRUPO,
  ordenarLista,
  slugLamina,
  tituloDeLinea,
  umbralOtras,
  ventaDeCubetas,
  ventaDeValores,
} from "./laminas";
import { mixBase, mixEfectivo, mixPorGml, repartirPorPesos, unidadesPorMix, unidadesPorMixLamina, type VentaTrienal } from "./mix";
import {
  aniosSinHistoria,
  correrMotor,
  cubetasDe,
  fusionarParametros,
  mesesFaltantes,
  mismosParametros,
  PARAMETROS_MOTOR_DEFECTO,
  parametrosMotorDe,
  textoHuellaCorrida,
  ventanaIncompleta,
  VERSION_MOTOR,
  type TemporadaGml,
  type VentaCubetas,
} from "./motor";
import { candadoTomado, conCandadoMesa, liberarCandados, ocupado, siCandadoLibre } from "./candado";
import { destinosDeEscritura } from "@/lib/proyeccion/viva-reglas";
import { estadosPorLamina, leerEscrituras } from "./servicio-escritura";
import { asegurarGmlEnLaminas, type EntradaOtras } from "./servicio-otras";
import { cargarEstadoArbol, type EstadoArbol } from "@/lib/arbol/consultas";
import { leerContextoStock, stockDeLamina, vaciarCacheStockMesa, type ContextoStock } from "./servicio-stock";
import { mesesPuente, puenteSinVentaDe, rangoPuente, ventaDeMeses, type HechoAgrupacion } from "./stock";
import { aperturasDeLamina, aperturasPorGml, clasificarTiendasMesa, vector2Lamina, vigenteTiendaSiguiente, type TiendasMesa } from "./tiendas";
import type {
  AgrupacionLaminaApi,
  DesgloseGmlApi,
  LaminaPropiaPosibleApi,
  AjustesLamina,
  AprobacionVigenteApi,
  AvisoMesa,
  CorridaApi,
  CorridaResumenApi,
  EstadoEscritura,
  EstadoMesaApi,
  FotoDecision,
  Fuente,
  GrupoPantalla,
  LaminaDetalleApi,
  LaminaEditadaApi,
  LaminaResumenApi,
  LuisLamina,
  MesaApi,
  OpcionesMesaApi,
  ParametrosMotorMesa,
  ResumenCorridaApi,
  TiendaLaminaApi,
  ValorTienda,
  VersionDecision,
  VersionesLaminaApi,
} from "./tipos-api";
import { sanearMensajeDb } from "@/lib/api/errores-db";

/**
 * Servicio de la mesa de decisión (ficha 07j, E1a). Los handlers validan y llaman aquí; aquí se abre `supabaseAdmin()` y se llaman las reglas puras
 * (`motor.ts`, `fuentes.ts`, `mix.ts`, `decisiones.ts`, `tiendas.ts`, `laminas.ts`), que no se reimplementan. La base solo la toca `consultas.ts`
 * (la venta por agrupación, con la función de venta de 07i a través de `src/lib/seguimiento/consultas.ts`).
 *
 * Stock y llegadas (E1b, §5.6): `servicio-stock.ts` lee el contexto de hoy (cacheado) y `stock.ts` lo suma por lámina y agrupación.
 */

export const db = (): Db => supabaseAdmin();
const md5 = (t: string): string => createHash("md5").update(t).digest("hex");

export type ActorMesa = { id: string; nombre: string; rol: RolPlanificacion };

// ─── Cachés ───

/** Valores de una corrida (inmutable): por id. */
const cacheCorrida = new CacheDireccion<CorridaLeida>();
/** Venta por agrupación de unos GML (la función de venta de 07i, dos rangos). */
const cacheVenta = new CacheDireccion<VentaPorGml>();

export function vaciarCachesMesa(): void {
  vaciarCacheStockMesa();
  cacheCorrida.vaciar();
  cacheVenta.vaciar();
  liberarCandados();
}

const COLA_LLENA = { cola_llena: true } as const;
type ColaLlena = typeof COLA_LLENA;
const esColaLlena = (e: unknown): e is ColaLlena => e === COLA_LLENA;


// ─── Respuestas ───

export const conflicto = (mensaje: string, codigo: string, status = 409, detalle?: Record<string, unknown>): Salida<never> =>
  falla(detalle ? errorConDetalle(mensaje, status, codigo, detalle) : errorConCodigo(mensaje, status, codigo));
export const fallaInterna = (contexto: string): Salida<never> => {
  console.error(`[mesa] ${contexto}: respuesta sin la forma esperada`);
  return falla(errorRespuesta("No se pudo completar la operación. Vuelve a intentarlo.", 500));
};
export const fallaBase = (e: PostgrestError, contexto: string): Salida<never> => fallaDb(e, `mesa: ${contexto}`);

const horaLima = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
};

// ─── Contexto ───

type GeneroMesa = { id: string; codigo: string; nombre: string; grupo: GrupoPantalla | null };

export type Ctx = {
  hoy: string;
  /** Último mes publicado (`aaaa-mm`). */
  kPrimaHoy: string;
  anioActual: number;
  anio: number;
  soloLectura: boolean;
  /** `k'` del año mirado: el de hoy en el año en curso; diciembre en los anteriores. */
  kDelAnio: string;
  cargas: Record<string, string>;
  publicados: Set<string>;
  tiendasMaestro: TiendaMaestro[];
  tiendas: TiendasMesa;
  generos: Map<string, GeneroMesa>;
  maestros: MaestrosDireccion;
  corridas: CorridaDb[];
  vigente: CorridaDb | null;
  /** La corrida con que se miran las láminas pendientes: la vigente o, si no hay, la última motor del año. */
  referencia: CorridaDb | null;
  proyecciones: ProyeccionDb[];
  texto: ContextoTexto;
};

const kDe = (c: Pick<CorridaDb, "k_prima">): string => String(c.k_prima).slice(0, 7);

/**
 * El contexto de la Mesa. REND 1 (§2.3): en los GET, los maestros salen de la caché por época (`leerMaestros(d)`); con `fresco: true` (todos los
 * POST: corridas, decisiones, catálogo, importar, evaluar y lámina propia, R4) se leen de la base sin tocar ninguna caché.
 */
export async function leerCtx(anioPedido: number | undefined, o: { fresco?: boolean } = {}): Promise<Salida<Ctx>> {
  const d = db();
  const [cargas, tiendas, generos, maestros, proyecciones] = await Promise.all([
    leerCargasPublicadas(d),
    leerTiendas(d),
    leerGenerosConCodigo(d),
    leerMaestros(d, { fresco: o.fresco }),
    listarProyeccionesDb(d),
  ]);
  if (cargas.error) return fallaBase(cargas.error, "leer los meses publicados");
  if (tiendas.error) return fallaBase(tiendas.error, "leer las tiendas");
  if (generos.error) return fallaBase(generos.error, "leer los géneros");
  if (proyecciones.error) return fallaBase(proyecciones.error, "leer las proyecciones");
  if (maestros.respuesta) return falla(maestros.respuesta);
  const hoy = hoyLima();
  const kPrimaHoy = hastaPorDefecto(Object.keys(cargas.data), hoy);
  if (kPrimaHoy === null) return conflicto(MENSAJES.sin_mes, "sin_mes");
  const anioActual = Number(kPrimaHoy.slice(0, 4));
  const anio = anioPedido ?? anioActual;
  const corridas = await leerCorridasDelAnio(d, anio);
  if (corridas.error) return fallaBase(corridas.error, "leer las corridas");
  const motor = corridas.data.filter((c) => c.origen === "motor");
  const vigente = anio === anioActual ? (motor.find((c) => kDe(c) === kPrimaHoy) ?? null) : (motor[0] ?? null);
  const t = clasificarTiendasMesa(tiendas.data, anio);
  return listo({
    hoy,
    kPrimaHoy,
    anioActual,
    anio,
    soloLectura: anio !== anioActual,
    kDelAnio: anio === anioActual ? kPrimaHoy : `${anio}-12`,
    cargas: cargas.data,
    publicados: new Set(Object.keys(cargas.data)),
    tiendasMaestro: tiendas.data,
    tiendas: t,
    generos: new Map(generos.data.map((g) => [g.id, { ...g, grupo: grupoPantallaDe(g.codigo) }])),
    maestros: maestros.data,
    corridas: corridas.data,
    vigente,
    referencia: vigente ?? motor[0] ?? null,
    proyecciones: destinosDeEscritura(proyecciones.data, anio),
    texto: { anio, apertura: t.aperturas[0] ? `${t.aperturas[0].codigo} ${t.aperturas[0].nombre}` : null },
  });
}

/** La proyección mirada: la pedida (debe ser un destino del año) o el destino por defecto (07k: la viva; sin viva, la más reciente en trabajo); `null` si no hay. */
export async function proyeccionMirada(ctx: Ctx, pedida: string | null | undefined): Promise<Salida<ProyeccionDb | null>> {
  if (!pedida) return listo(ctx.proyecciones[0] ?? null);
  const en = ctx.proyecciones.find((p) => p.id === pedida);
  if (en) return listo(en);
  const todas = await listarProyeccionesDb(db());
  if (todas.error) return fallaBase(todas.error, "leer la proyección");
  if (!todas.data.some((p) => p.id === pedida)) return conflicto(MENSAJES.proyeccion_no_encontrada, "proyeccion_no_encontrada", 404);
  return conflicto(MENSAJES.proyeccion_no_editable, "proyeccion_no_editable");
}

// ─── Lecturas cacheadas ───

export async function valoresDeCorrida(id: string): Promise<Salida<CorridaLeida>> {
  const r = await cacheCorrida.obtener<PostgrestError>(id, () => leerValoresCorrida(db(), { corrida_id: id, gml_ids: null, lamina_ids: null }));
  if (r.error) return fallaBase(r.error, "leer los valores de la corrida");
  if (!r.data) return fallaInterna("leer la corrida");
  return listo(r.data);
}

/** Valores de una lámina en una corrida: los de sus GML (E1c retiró la lectura de las corridas del prototipo, §3.4). */
function valoresDeLamina(c: CorridaLeida, gmlIds: ReadonlySet<string>): ValorTienda[] {
  return c.motor.filter((v) => gmlIds.has(v.gml_id));
}

// ─── Árbol por petición (E1c, menor (a) del recheck) ───

type ArbolMesa = { estado: EstadoArbol; info: ReturnType<typeof gmlDelArbol> };
/** El árbol (y `gmlDelArbol`) se lee UNA vez por petición: el contexto es de la petición, así que la lista, el detalle y el Excel no releen por lámina. */
const arboles = new WeakMap<Ctx, Promise<Salida<ArbolMesa>>>();
export function arbolDe(ctx: Ctx): Promise<Salida<ArbolMesa>> {
  let p = arboles.get(ctx);
  if (!p) {
    p = cargarEstadoArbol(db()).then((a): Salida<ArbolMesa> => (a.error ? fallaBase(a.error, "leer el árbol") : listo({ estado: a.estado, info: gmlDelArbol(a.estado) })));
    arboles.set(ctx, p);
  }
  return p;
}

export type VentaPorGml = Record<string, Record<string, [number, number, number]>>;

/** Venta de tiendas por GML y agrupación `[Y−2, Y−1, Y ene–k']` con la función de venta de 07i (sin proyección: todo a nivel GML). Semáforo compartido. */
export async function ventaPorAgrupacion(ctx: Ctx, gmlIds: readonly string[]): Promise<Salida<VentaPorGml>> {
  const y = ctx.anio;
  const k = ctx.kDelAnio;
  const ids = [...gmlIds].sort();
  if (ids.length === 0) return listo({});
  const clave = ["venta", y, k, huellaCargas(ctx.cargas), ctx.maestros.huella, md5(ids.join(","))].join("|");
  const d = db();
  const leida = await cacheVenta.obtener<PostgrestError | ColaLlena>(clave, async () => {
    const x = await semaforoVenta.conPermiso(PLAZO_COLA_VENTA_MS, async () => {
      // Sin `proyeccion_id` (vacío → nulo en la función): todo a nivel GML (0043; R10 de la ficha).
      const base = { proyeccion_id: "", gml_ids: ids, tiendas_mismas: null, por_mes: false };
      const act = await leerVentaSeguimiento(d, { ...base, desde: `${y}-01-01`, hasta: `${k}-01`, desde_ant: `${y - 1}-01-01`, hasta_ant: `${y - 1}-12-01` });
      if (act.error || !act.data) return { data: null, error: act.error };
      const dos = await leerVentaSeguimiento(d, { ...base, desde: `${y - 2}-01-01`, hasta: `${y - 2}-12-01`, desde_ant: `${y - 2}-01-01`, hasta_ant: `${y - 2}-12-01` });
      if (dos.error || !dos.data) return { data: null, error: dos.error };
      const salida: VentaPorGml = {};
      const sumar = (g: string, am: string, i: 0 | 1 | 2, u: number) => {
        salida[g] ??= {};
        salida[g][am] ??= [0, 0, 0];
        salida[g][am][i] += u;
      };
      for (const [ci, , , uAct, uAnt] of act.data.u) {
        const c = act.data.claves[ci];
        if (!c) continue;
        sumar(c[0], c[2], 2, Number(uAct));
        sumar(c[0], c[2], 1, Number(uAnt));
      }
      for (const [ci, , , uAct] of dos.data.u) {
        const c = dos.data.claves[ci];
        if (c) sumar(c[0], c[2], 0, Number(uAct));
      }
      return { data: salida, error: null };
    });
    return x.cupo ? x.valor : { data: null, error: COLA_LLENA };
  });
  if (esColaLlena(leida.error)) return falla(respuestaColaLlena());
  if (leida.error) return fallaBase(leida.error, "leer la venta por agrupación");
  if (!leida.data) return fallaInterna("venta por agrupación de 07i");
  return listo(leida.data);
}

// ─── Piezas de lámina ───

const VACIO_AJUSTES: AjustesLamina = { cierre: {}, siguiente: {} };

export function versionDe(d: DecisionDb): VersionDecision {
  return {
    id: d.id,
    version: d.version,
    tipo: d.tipo as VersionDecision["tipo"],
    origen: d.origen as VersionDecision["origen"],
    corrida_id: d.corrida_id,
    gml_ids: d.gml_ids,
    tiendas: ajustesDe(d.tiendas),
    mix: numeros(d.mix),
    eqmix: numeros(d.eqmix),
    d_cierre: dCierreDe(d.d_cierre),
    d_siguiente: dSiguienteDe(d.d_siguiente),
  };
}

function luisDe(lamina: LaminaDb, plan: readonly PlanLuisDb[], laminasActivas: readonly LaminaDb[]): LuisLamina | null {
  if (!lamina.luis_grupo) return null;
  const fila = plan.find((p) => p.luis_grupo === lamina.luis_grupo);
  if (!fila) return null;
  const del = laminasActivas.filter((l) => l.luis_grupo === lamina.luis_grupo).map((l) => l.id).sort();
  return {
    grupo: fila.luis_grupo,
    real_anterior: fila.real_anterior,
    real_ytd: fila.real_ytd,
    cierre: fila.cierre,
    siguiente: fila.siguiente,
    incluye_aperturas: fila.incluye_aperturas === "si" || fila.incluye_aperturas === "no" ? fila.incluye_aperturas : "desconocido",
    elegible: del.length === 1,
    laminas_del_grupo: del,
    archivo: fila.archivo,
  };
}

type Resumible = {
  ctx: Ctx;
  lamina: LaminaDb;
  vinculos: readonly VinculoDb[];
  version: number;
  ultima: { tiendas: VersionDecision["tiendas"]; mix: Record<string, number>; eqmix: Record<string, number>; tipo: string; corrida_id: string } | null;
  aprobacion: { version: number; d_cierre: VersionDecision["d_cierre"]; d_siguiente: VersionDecision["d_siguiente"]; gml_ids: readonly string[]; corrida_id: string } | null;
  ajustesPosteriores: boolean;
  foto: FotoDecision | null;
  valores: readonly ValorTienda[];
  corridaUsada: CorridaDb | null;
  filasV2: readonly FilaVector2[] | null;
  luis: LuisLamina | null;
  gruposPorDefinir: boolean;
  /** Estado de escritura en la proyección mirada (07j E2); sin dato = `sin_escribir`. */
  escritura?: EstadoEscritura;
};

type ResumenArmado = { resumen: LaminaResumenApi; cifras: CifrasLamina; gmlIds: string[] };

/** Nombre de un GML en la lista y la búsqueda (E1c, §4.4.1): «Mundo · Línea», para que buscar por mundo o por línea lo encuentre. */
function nombreGml(ctx: Ctx, nodos: ReadonlyMap<string, { mundo_id: string; nombre: string }>, g: string): string {
  const n = nodos.get(g);
  if (!n) return g;
  const mundo = ctx.maestros.mundos.find((m) => m.id === n.mundo_id)?.nombre;
  return mundo ? `${mundo} · ${n.nombre}` : n.nombre;
}

/** El id que tendría la lámina propia de cada GML (`slugLamina`, como el catálogo y «Darle lámina propia») y si se le puede dar (§4.4). */
function posibleLaminaPropia(
  ctx: Ctx,
  info: ArbolMesa["info"],
  ocupados: ReadonlySet<string>,
  l: { es_otras: boolean; aprobadaY: boolean },
  gml: readonly { gml_id: string; rol: "propio" | "mal_clasificado" }[]
): Map<string, { lamina_propia: LaminaPropiaPosibleApi; nombre: string; mundo: string; linea: string; activo: boolean }> {
  const m = new Map<string, { lamina_propia: LaminaPropiaPosibleApi; nombre: string; mundo: string; linea: string; activo: boolean }>();
  for (const g of gml) {
    const n = info.get(g.gml_id);
    const codigo = n ? (ctx.generos.get(n.genero_id)?.codigo ?? "") : "";
    const id = n && codigo ? slugLamina({ codigoGenero: codigo, mundo: n.mundo, linea: n.linea }, ocupados).id : "";
    m.set(g.gml_id, {
      lamina_propia: laminaPropiaPosible({
        esOtras: l.es_otras,
        soloLectura: ctx.soloLectura,
        gmlActivo: n?.activo === true,
        rol: g.rol,
        aprobadaY: l.aprobadaY,
        idPropuesto: id,
        titulo: n ? tituloDeLinea(n.linea.nombre) : "",
        mundo: n?.mundo.nombre ?? "",
      }),
      nombre: n?.nombre ?? g.gml_id,
      mundo: n?.mundo.nombre ?? "",
      linea: n?.linea.nombre ?? "",
      activo: n?.activo === true,
    });
  }
  return m;
}

function armarResumen(r: Resumible): ResumenArmado {
  const { ctx, lamina } = r;
  const genero = ctx.generos.get(lamina.genero_id);
  const nodos = new Map(ctx.maestros.nodos.map((n) => [n.id, n]));
  const gmlIds = [...new Set(r.vinculos.map((v) => v.gml_id))].sort();
  const gmlSet = new Set(gmlIds);
  const v2 = r.filasV2 ? vector2Lamina(r.filasV2, gmlSet, ctx.anio) : null;
  const aperturas = aperturasDeLamina(ctx.tiendas.aperturas, r.filasV2 ? v2 : null);
  const ajustes = r.ultima?.tiendas ?? VACIO_AJUSTES;
  const ap = r.aprobacion?.d_cierre && r.aprobacion.d_siguiente ? comoAprobacionVigente({ id: "", version: r.aprobacion.version, tipo: "aprobacion", origen: "mesa", corrida_id: r.aprobacion.corrida_id, gml_ids: r.aprobacion.gml_ids, tiendas: VACIO_AJUSTES, mix: {}, eqmix: {}, d_cierre: r.aprobacion.d_cierre, d_siguiente: r.aprobacion.d_siguiente }, r.foto, ctx.tiendas.tiendasPorAnio.aperturas) : null;
  const cifras = cifrasLamina({ valores: r.valores, ajustes, vector2: r.filasV2 ? v2 : null, luis: r.luis, aperturas, tiendasActuales: ctx.tiendas.tiendasPorAnio, aprobacion: ap });

  const avisos: AvisoMesa[] = [];
  const t = ctx.texto;
  const mundosGml = r.vinculos.map((v) => ({ rol: v.rol === "mal_clasificado" ? ("mal_clasificado" as const) : ("propio" as const), mundo_id: nodos.get(v.gml_id)?.mundo_id ?? "", activo: v.activo }));
  if (mezclaMundos(lamina.es_otras, mundosGml)) avisos.push(aviso("mundos_mezclados", t), aviso("lamina_por_resolver", t));
  const inactivos = gmlIds.filter((g) => nodos.get(g)?.activo === false).map((g) => nodos.get(g)?.nombre ?? g);
  if (inactivos.length > 0) avisos.push(aviso("gml_inactivo", t, inactivos.join(", ")));
  if (r.luis && !r.luis.elegible) avisos.push(aviso("luis_grupo", t, r.luis.laminas_del_grupo.join(", ")));
  else if (r.luis && r.luis.incluye_aperturas === "desconocido") avisos.push(aviso("luis_no_consta_aperturas", t));
  const ref = ctx.referencia;
  if (r.aprobacion && ref && r.aprobacion.corrida_id !== ref.id) {
    const c = ctx.corridas.find((x) => x.id === r.aprobacion?.corrida_id);
    avisos.push(aviso("corrida_anterior", t, c ? mesCorto(kDe(c)) : undefined));
  }
  if (!r.aprobacion && r.ultima && ref && r.ultima.corrida_id !== ref.id && Object.keys(ajustes.cierre).length + Object.keys(ajustes.siguiente).length > 0) {
    const c = ctx.corridas.find((x) => x.id === r.ultima?.corrida_id);
    avisos.push(aviso("ajustes_de_otra_corrida", t, c ? mesCorto(kDe(c)) : undefined));
  }
  if (r.ajustesPosteriores) avisos.push(aviso("cambios_sin_aprobar", t));
  if (r.gruposPorDefinir) avisos.push(aviso("grupo_gmle_por_definir", t));
  const sC = cifras.cierre.claudio;
  const sS = cifras.siguiente.claudio;
  if (sC !== null && sS !== null && sC > 0 && sS > 1.5 * sC) avisos.push(aviso("crecimiento_alto", t));
  if (r.foto?.mix_normalizado) avisos.push(aviso("mix_normalizado", t));
  if (r.foto?.pesos_origen === "vector2_al_importar") avisos.push(aviso("pesos_de_vector2", t));
  for (const c of ["temporadas_mezcladas", "sin_temporada", "posible_quiebre"] as const) if (r.valores.some((v) => v.avisos.includes(c))) avisos.push(aviso(c, t));
  // Avisos de tamaño (§5.4.2) con la venta de Y−1 de la corrida usada.
  if (r.corridaUsada?.origen === "motor" && genero?.grupo) {
    const ventaAnt = new Map<string, number>();
    for (const v of r.valores) ventaAnt.set(v.gml_id, (ventaAnt.get(v.gml_id) ?? 0) + (v.historia[2] ?? 0));
    const tam = avisosTamano({ esOtras: lamina.es_otras, gml: gmlIds, ventaAnterior: ventaAnt, umbral: umbralOtras(genero.grupo, parametrosMotorDe(r.corridaUsada.parametros).umbral_otras) });
    if (tam.otras_gml_grande.length > 0) avisos.push(aviso("otras_gml_grande", t, tam.otras_gml_grande.map((g) => nodos.get(g)?.nombre ?? g).join(", ")));
    if (tam.lamina_chica) avisos.push(aviso("lamina_chica", t));
  }

  const estado = estadoDesdeResumen(r.ultima ? { ultima: r.ultima, aprobacion: r.aprobacion, ajustesPosteriores: r.ajustesPosteriores } : null, gmlIds);
  const mundo = lamina.mundo_id ? (ctx.maestros.mundos.find((m) => m.id === lamina.mundo_id)?.nombre ?? null) : null;
  return {
    resumen: {
      id: lamina.id,
      titulo: lamina.titulo,
      grupo: genero?.grupo ?? "hombre",
      genero: genero?.nombre ?? "",
      mundo,
      mundo_id: lamina.mundo_id,
      es_otras: lamina.es_otras,
      cierre: cifras.cierre,
      siguiente: cifras.siguiente,
      aperturas: cifras.aperturas,
      orden_volumen: cifras.siguiente.aprobado ?? cifras.siguiente.claudio ?? 0,
      estado,
      escritura: r.filasV2 ? (r.escritura ?? "sin_escribir") : "sin_proyeccion",
      version: r.version,
      tiene_luis: r.luis !== null,
      gml_nombres: gmlIds.map((g) => nombreGml(ctx, nodos, g)),
      gml_ids: [...gmlIds],
      incompleta: gmlIds.length === 0,
      avisos: unicos(avisos),
    },
    cifras,
    gmlIds,
  };
}

// ─── Opciones ───

function corridaApi(c: CorridaDb, vigenteId: string | null): CorridaResumenApi {
  const res = c.resumen as unknown;
  const r = res !== null && typeof res === "object" && !Array.isArray(res) ? (res as Partial<ResumenCorridaApi>) : null;
  const ap = c.archivo_prototipo as unknown;
  const archivo = ap !== null && typeof ap === "object" && !Array.isArray(ap) ? (ap as { nombre?: unknown; corte?: unknown }) : null;
  return {
    id: c.id,
    anio: c.anio,
    k_prima: kDe(c),
    origen: c.origen === "prototipo" ? "prototipo" : "motor",
    version_motor: c.version_motor,
    parametros: c.origen === "motor" ? parametrosMotorDe(c.parametros) : null,
    huella: c.huella,
    huella_cargas: c.huella_cargas,
    resumen: r
      ? {
          totales: r.totales ?? {},
          avisos: r.avisos ?? {},
          duracion_ms: typeof r.duracion_ms === "number" ? r.duracion_ms : 0,
          historia_incompleta: r.historia_incompleta === true,
          corr_inv: r.corr_inv ?? null,
          valores: typeof r.valores === "number" ? r.valores : 0,
        }
      : null,
    usuario_nombre: c.usuario_nombre,
    created_at: c.created_at,
    vigente: c.id === vigenteId,
    archivo_prototipo: archivo ? { nombre: String(archivo.nombre ?? ""), corte: String(archivo.corte ?? "") } : null,
  };
}

/**
 * Parámetros de partida del motor del año: los de la vigente; si no hay (mes nuevo publicado), los de la última corrida motor activa del año
 * (la más reciente por `created_at`, cualquier `k'`), para que el planner recalcule con lo que eligió el admin [D8]; si no hay ninguna, los de defecto.
 */
export function parametrosBase(ctx: Pick<Ctx, "vigente" | "corridas">): ParametrosMotorMesa {
  const c = ctx.vigente ?? ctx.corridas.find((x) => x.origen === "motor") ?? null;
  return c ? parametrosMotorDe(c.parametros) : PARAMETROS_MOTOR_DEFECTO;
}

/** Las cargas del rango que lee el motor (`Y−3` a `k'`): su huella es la `huella_cargas` de la corrida (I11). */
function cargasDelRango(ctx: Ctx, anio: number, k: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const [m, id] of Object.entries(ctx.cargas)) if (m >= `${anio - 3}-01` && m <= k) o[m] = id;
  return o;
}

export async function leerOpciones(q: { anio?: number }, actor: ActorMesa): Promise<Salida<OpcionesMesaApi>> {
  const r = await leerCtx(q.anio);
  if (r.respuesta) return r;
  const ctx = r.data;
  const d = db();
  const [anios, laminas, vinculos] = await Promise.all([leerAniosConCorridas(d), leerLaminas(d), leerVinculos(d)]);
  if (anios.error) return fallaBase(anios.error, "leer los años");
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  if (vinculos.error) return fallaBase(vinculos.error, "leer los GML de las láminas");
  const t = ctx.texto;
  const avisos: AvisoMesa[] = [];
  const hayMotor = ctx.corridas.some((c) => c.origen === "motor");
  const mesNuevo = !ctx.soloLectura && ctx.vigente === null;
  if (!hayMotor) avisos.push(aviso("sin_corrida_motor", t));
  else if (mesNuevo) avisos.push(aviso("mes_nuevo", t, mesCorto(ctx.kPrimaHoy)));
  if (ctx.vigente && !ctx.soloLectura && ctx.vigente.huella_cargas !== huellaCargas(cargasDelRango(ctx, ctx.anio, ctx.kPrimaHoy))) avisos.push(aviso("cargas_cambiaron", t, mesCorto(ctx.kPrimaHoy)));

  // «Todo GML en una lámina» (regla de Javier, 2026-12-02): los GML con venta en Y−1 o Y sin lámina activa se agregan solos a la «Otras» de su género
  // (con los valores de la corrida de referencia: sin lectura de venta extra; las filas de la proyección se miran al recalcular Claudio y al
  // importar). En un año de solo lectura no se escribe. Lo que quede sin lámina (su «Otras» está aprobada, o sigue atado a una lámina retirada) es
  // un error y se avisa. Sin catálogo de láminas (H2) no se toca nada: aviso «la mesa todavía no tiene láminas».
  const gmlSinLamina: OpcionesMesaApi["gml_sin_lamina"] = [];
  let laminasLeidas = laminas.data;
  if (!catalogoInicializado(laminas.data)) avisos.push(aviso("mesa_sin_laminas", t));
  else if (ctx.referencia) {
    const vc = await valoresDeCorrida(ctx.referencia.id);
    if (vc.respuesta) return vc;
    const entrada = { ...entradaOtras(ctx, ventaDeValores(vc.data.motor), null), actor: { id: actor.id, nombre: actor.nombre } };
    // Primero sin escribir, con lo ya leído (H6). Solo si hay algo que escribir, y con el mismo candado por año que «Recalcular Claudio» (M1 de
    // seguridad): si está ocupado no se escribe (lo hará la próxima lectura) y la lectura sigue.
    let o = await asegurarGmlEnLaminas(d, { ...entrada, leidas: { laminas: laminas.data, vinculos: vinculos.data }, simular: true });
    if (o.respuesta) return o;
    let escrito = false;
    const hayQueEscribir = o.data.plan.crear.length > 0 || o.data.plan.agregar.length > 0;
    if (!ctx.soloLectura && hayQueEscribir) {
      // Candado compartido (E1c, R-C8): si catálogo, importador, «Darle lámina propia» o Claudio están en marcha, se salta sin error.
      const escrita = await siCandadoLibre(ctx.anio, () => asegurarGmlEnLaminas(d, { ...entrada, simular: false }));
      if (escrita !== null) {
        o = escrita;
        if (o.respuesta) return o;
        escrito = true;
      }
    }
    if (o.data.agregados > 0) avisos.push(aviso("gml_agregados_a_otras", t, String(o.data.agregados)));
    if (escrito && (o.data.creadas.length > 0 || o.data.agregados > 0)) {
      const re = await leerLaminas(d);
      if (re.error) return fallaBase(re.error, "leer las láminas");
      laminasLeidas = re.data;
    }
    const restantes = [...(ctx.soloLectura ? o.data.plan.agregar : []), ...o.data.plan.bloqueados, ...o.data.plan.en_lamina_retirada];
    const nodos = new Map(ctx.maestros.nodos.map((n) => [n.id, n]));
    for (const x of restantes) {
      const n = nodos.get(x.gml_id);
      const gen = n ? ctx.generos.get(n.genero_id) : undefined;
      gmlSinLamina.push({ gml_id: x.gml_id, nombre: ctx.maestros.tablero.nombres.linea.get(x.gml_id) ?? n?.nombre ?? x.gml_id, genero: gen?.nombre ?? "", venta: x.venta });
    }
    if (gmlSinLamina.length > 0) avisos.push(aviso("gml_sin_lamina", t, String(gmlSinLamina.length)));
  }

  const activas = laminasLeidas.filter((l) => l.activo);
  const grupos: OpcionesMesaApi["grupos"] = (["hombre", "mujer", "infantil"] as const).map((g) => {
    const mundos = new Map<string, string>();
    for (const l of activas) {
      if (ctx.generos.get(l.genero_id)?.grupo !== g || !l.mundo_id) continue;
      mundos.set(l.mundo_id, ctx.maestros.mundos.find((m) => m.id === l.mundo_id)?.nombre ?? l.mundo_id);
    }
    return { grupo: g, nombre: NOMBRES_GRUPO[g], mundos: [...mundos].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")) };
  });
  const vigenteId = ctx.vigente?.id ?? null;
  return listo({
    anio: ctx.anio,
    anios: [...new Set([ctx.anioActual, ...anios.data])].sort((a, b) => b - a),
    solo_lectura: ctx.soloLectura,
    k_prima: ctx.kPrimaHoy,
    corrida_vigente: ctx.vigente ? corridaApi(ctx.vigente, vigenteId) : null,
    mes_nuevo: mesNuevo,
    corridas: ctx.corridas.map((c) => corridaApi(c, vigenteId)),
    proyecciones: ctx.proyecciones.map((p) => ({ id: p.id, nombre: p.nombre, calculado_at: p.calculado_at, updated_at: p.updated_at })),
    grupos,
    aperturas: ctx.tiendas.aperturas.map((a) => ({ tienda_id: a.tienda_id, codigo: a.codigo, nombre: a.nombre, abre: a.fecha_apertura })),
    parametros_vigentes: parametrosBase(ctx),
    version_motor: VERSION_MOTOR,
    puede_cambiar_parametros: esAdmin(actor.rol),
    puede_sobrescribir_ajeno: esAdmin(actor.rol),
    avisos: unicos(avisos),
    gml_sin_lamina: gmlSinLamina,
  });
}

/** Lo común de la entrada de `asegurarGmlEnLaminas` (servicio-otras): año, nodos, códigos de género y la venta Y−1 + Y por GML. */
export function entradaOtras(ctx: Ctx, venta: ReadonlyMap<string, number>, proyeccionIds: readonly string[] | null): Omit<EntradaOtras, "simular"> {
  const codigoGenero = new Map<string, string>();
  for (const [id, g] of ctx.generos) codigoGenero.set(id, g.codigo);
  return { anio: ctx.anio, nodos: ctx.maestros.nodos, codigoGenero, venta, proyeccionIds };
}

// ─── Corridas (§5.1.5) ───

export async function crearCorrida(cuerpo: CorridaCuerpo, actor: ActorMesa): Promise<Salida<{ corrida: CorridaApi; status: 200 | 201 }>> {
  const r = await leerCtx(cuerpo.anio, { fresco: true });
  if (r.respuesta) return r;
  const ctx = r.data;
  if (ctx.soloLectura) return conflicto(MENSAJES.anio_solo_lectura(ctx.texto), "anio_solo_lectura");
  const vigentes = parametrosBase(ctx);
  const pedidos = fusionarParametros(vigentes, cuerpo.parametros as Partial<ParametrosMotorMesa> | undefined);
  const validos = parametrosMotorSchema.safeParse(pedidos);
  if (!validos.success) return falla(errorRespuesta(`parametros: ${validos.error.issues[0]?.message ?? "Parámetros inválidos."}`, 400));
  const p = validos.data;
  if (!mismosParametros(p, vigentes) && !esAdmin(actor.rol)) return conflicto(MENSAJES.parametros_solo_admin, "parametros_solo_admin", 403);
  const k = ctx.kPrimaHoy;
  const m = Number(k.slice(5, 7));
  if (ventanaIncompleta(m, p)) return conflicto(MENSAJES.ventana_incompleta, "ventana_incompleta");
  const faltan = mesesFaltantes(ctx.anio, m, ctx.publicados);
  if (faltan.length > 0) return conflicto(MENSAJES.mes_faltante(faltan.slice(0, 6).map(mesCorto).join(", ")), "mes_faltante", 409, { meses: faltan });
  return conCandadoMesa(ctx.anio, async (): Promise<Salida<{ corrida: CorridaApi; status: 200 | 201 }>> => {
    const inicio = Date.now();
    const d = db();
    const leida = await semaforoVenta.conPermiso(PLAZO_COLA_VENTA_MS, () => leerVentaMotor(d, { anio: ctx.anio, k_prima: `${k}-01`, cubetas: cubetasDe(ctx.anio, m, p) }));
    if (!leida.cupo) return falla(respuestaColaLlena());
    if (leida.valor.error) return fallaBase(leida.valor.error, "leer la venta del motor");
    const venta = leida.valor.data;
    if (!venta) return fallaInterna("leer la venta del motor");
    if (venta.v.size === 0) return conflicto(MENSAJES.sin_venta, "sin_venta");
    // «Todo GML en una lámina» (2026-12-02), antes de calcular: los GML con venta nueva (o árbol nuevo) o con filas en la proyección en trabajo
    // del año que no estén en ninguna lámina van a la «Otras» de su género.
    const otras = await asegurarGmlEnLaminas(d, { ...entradaOtras(ctx, ventaDeCubetas(venta.v), ctx.proyecciones.map((x) => x.id)), actor: { id: actor.id, nombre: actor.nombre }, simular: false });
    if (otras.respuesta) return otras;

    const nodos = new Map(ctx.maestros.nodos.map((n) => [n.id, n]));
    const temporadas = new Map<string, TemporadaGml>();
    for (const g of venta.v.keys()) temporadas.set(g, { temporada: venta.temporadas.get(g)?.temporada ?? null, pct_minoritaria: venta.temporadas.get(g)?.pct_minoritaria ?? 0, genero_id: nodos.get(g)?.genero_id ?? null });
    const sinHistoria = aniosSinHistoria(ctx.anio, ctx.publicados);
    const res = correrMotor({ anio: ctx.anio, kPrima: m, cubetas: venta.v as VentaCubetas, bloques: { tiendas: ctx.tiendas.motor }, temporadas, corrInvM6: null, aniosSinHistoria: sinHistoria }, p);

    const huellaC = huellaCargas(venta.cargas);
    const temporadasTexto = [...temporadas].sort(([a], [b]) => (a < b ? -1 : 1)).map(([g, x]) => `${g}:${x.temporada ?? "-"}`).join(",");
    const huellaM = md5([ctx.maestros.huella, JSON.stringify(ctx.tiendas.bloques), temporadasTexto].join("|"));
    const huella = md5(textoHuellaCorrida({ versionMotor: VERSION_MOTOR, parametros: p, huellaCargas: huellaC, huellaMaestros: huellaM }));

    const totales: ResumenCorridaApi["totales"] = {};
    const cierreSet = new Set(ctx.tiendas.tiendasPorAnio.cierre);
    const sigSet = new Set(ctx.tiendas.tiendasPorAnio.siguiente);
    const conteo: ResumenCorridaApi["avisos"] = {};
    for (const v of res.valores) {
      const grupo = ctx.generos.get(nodos.get(v.gml_id)?.genero_id ?? "")?.grupo;
      if (grupo) {
        const tot = (totales[grupo] ??= { cierre: 0, siguiente: 0 });
        if (cierreSet.has(v.tienda_id)) tot.cierre += v.cierre ?? 0;
        if (sigSet.has(v.tienda_id)) tot.siguiente += v.siguiente ?? 0;
      }
      for (const a of v.avisos) conteo[a] = (conteo[a] ?? 0) + 1;
    }
    const resumen: ResumenCorridaApi = { totales, avisos: conteo, duracion_ms: Date.now() - inicio, historia_incompleta: sinHistoria.length > 0, corr_inv: res.corrInv, valores: res.valores.length };
    const g = await guardarCorrida(d, {
      anio: ctx.anio,
      k_prima: `${k}-01`,
      parametros: p,
      version_motor: VERSION_MOTOR,
      bloques: ctx.tiendas.bloques,
      huella_cargas: huellaC,
      huella_maestros: huellaM,
      huella,
      resumen,
      perfil_id: actor.id,
      usuario_nombre: actor.nombre,
      valores: res.valores,
    });
    if (g.error) return fallaBase(g.error, "guardar la corrida");
    if (!g.data) return fallaInterna("guardar la corrida");
    if (typeof g.data.codigo === "string") {
      if (g.data.codigo === "sin_valores") return conflicto(MENSAJES.sin_venta, "sin_venta");
      if (g.data.codigo === "perfil_no_valido" || g.data.codigo === "usuarios_sin_perfil") return conflicto(MENSAJES.perfil_no_valido, "perfil_no_valido", 403);
      return fallaInterna(`guardar la corrida: ${g.data.codigo}`);
    }
    const fila = g.data.corrida as unknown as CorridaDb | undefined;
    if (!fila || typeof fila.id !== "string") return fallaInterna("guardar la corrida: sin corrida");
    const repetida = g.data.repetida === true;
    const aOtras = { agregados: otras.data.agregados, sin_lamina: otras.data.plan.bloqueados.length + otras.data.plan.en_lamina_retirada.length };
    return listo({ corrida: { ...corridaApi(fila, fila.id), repetida, gml_a_otras: aOtras }, status: repetida ? 200 : 201 });
  });
}

// ─── Lista (§3.1 GET /api/mesa) ───

/** Opciones de `resumenesDeLaminas` (M16 §3.4). */
export type OpcionesResumenes = {
  /** Grupo de pantalla; `null` = todas las láminas activas CON grupo de pantalla (una de `OTROS` no entra: `armarResumen` la pondría en Hombre). */
  grupo: GrupoPantalla | null;
  /** Proyección pedida (la de la pantalla de la mesa); sin ella, el destino por defecto (`proyeccionMirada`). */
  proyeccion?: string | null;
  /**
   * Solo las cifras (Inicio, M16): no lee escrituras, plan de Luis, grupos de GMLE ni la corrida de cada aprobación vigente; todas las láminas usan
   * la corrida de referencia. El Claudio de una aprobada o desactualizada sale entonces de la referencia, no de la corrida de su aprobación.
   */
  soloCifras?: boolean;
};

/** Lo que `resumenesDeLaminas` leyó y armó: `leerMesa` arma con esto sus KPI y filtros; Inicio (M16), su cobertura. */
export type ResumenesLaminas = {
  proyeccion: ProyeccionDb | null;
  /** Todas las láminas leídas (activas o no). */
  laminas: LaminaDb[];
  activas: LaminaDb[];
  /** Las láminas resumidas, en el orden de `resumenes`. */
  incluidas: LaminaDb[];
  /** Vínculos activos de todas las láminas. */
  vinculos: VinculoDb[];
  estadoDe: Map<string, EstadoLaminaDb>;
  resumenes: LaminaResumenApi[];
};

/**
 * Los resúmenes de las láminas activas de un grupo (o de todas las que tienen grupo de pantalla) con sus vínculos y estado. Extraída de `leerMesa`
 * (M16 §3.4) sin cambiar lo que la mesa ve: la prueba de igualdad (`tests/cobertura.igualdad-mesa.test.ts`) lo vigila.
 */
export async function resumenesDeLaminas(ctx: Ctx, o: OpcionesResumenes): Promise<Salida<ResumenesLaminas>> {
  const soloCifras = o.soloCifras === true;
  const proy = await proyeccionMirada(ctx, o.proyeccion);
  if (proy.respuesta) return proy;
  const d = db();
  const [laminas, vinculos, estados, plan] = await Promise.all([
    leerLaminas(d),
    leerVinculos(d),
    leerEstadoLaminas(d, { anio: ctx.anio, lamina_ids: null }),
    soloCifras ? { data: [] as PlanLuisDb[], error: null } : leerPlanLuis(d, ctx.anio),
  ]);
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  if (vinculos.error) return fallaBase(vinculos.error, "leer los GML de las láminas");
  if (estados.error) return fallaBase(estados.error, "leer el estado de las láminas");
  if (!estados.data) return fallaInterna("leer el estado de las láminas");
  if (plan.error) return fallaBase(plan.error, "leer el plan de Luis");
  const activas = laminas.data.filter((l) => l.activo);
  const delGrupo = activas.filter((l) => {
    const g = ctx.generos.get(l.genero_id)?.grupo ?? null;
    return o.grupo === null ? g !== null : g === o.grupo;
  });
  const ids = delGrupo.map((l) => l.id);
  const grupos = soloCifras ? { data: [] as (GrupoGmleDb & { equivalencias: number })[], error: null } : await leerGruposGmle(d, ids);
  if (grupos.error) return fallaBase(grupos.error, "leer los grupos de GMLE");
  const estadoDe = new Map(estados.data.map((e) => [e.lamina_id, e]));

  let filasV2: FilaVector2[] | null = null;
  if (proy.data) {
    const v = await leerVector2(d, { proyeccion_id: proy.data.id, gml_ids: null, puente: null });
    if (v.error) return fallaBase(v.error, "leer Vector2");
    if (!v.data) return fallaInterna("leer Vector2");
    filasV2 = v.data.filas;
  }
  // E2: estado de escritura de cada lámina en la proyección mirada (líneas de lámina de los lotes `mesa` no deshechos).
  let escrituras = new Map<string, EstadoEscritura>();
  if (proy.data && !soloCifras) {
    const esc = await leerEscrituras(d, proy.data.id);
    if (esc.respuesta) return esc;
    escrituras = estadosPorLamina(esc.data, ctx.anio, new Map(delGrupo.map((l) => [l.id, estadoDe.get(l.id)?.aprobacion?.version ?? null])));
  }

  // Corridas necesarias: la de referencia y las de las aprobaciones vigentes (su foto, D2). Con `soloCifras`, solo la de referencia.
  const necesarias = new Set<string>();
  if (ctx.referencia) necesarias.add(ctx.referencia.id);
  if (!soloCifras) {
    for (const l of delGrupo) {
      const e = estadoDe.get(l.id);
      if (e?.aprobacion) necesarias.add(e.aprobacion.corrida_id);
      else if (!ctx.referencia && e?.ultima) necesarias.add(e.ultima.corrida_id);
    }
  }
  const leidas = new Map<string, CorridaLeida>();
  for (const id of necesarias) {
    const c = await valoresDeCorrida(id);
    if (c.respuesta) return c;
    leidas.set(id, c.data);
  }

  const resumenes: LaminaResumenApi[] = [];
  for (const l of delGrupo) {
    const e = estadoDe.get(l.id) ?? null;
    const vincs = vinculos.data.filter((v) => v.lamina_id === l.id);
    const corridaId = soloCifras ? (ctx.referencia?.id ?? null) : (e?.aprobacion?.corrida_id ?? ctx.referencia?.id ?? e?.ultima?.corrida_id ?? null);
    const leida = corridaId ? (leidas.get(corridaId) ?? null) : null;
    const gmlSet = new Set(vincs.map((v) => v.gml_id));
    resumenes.push(
      armarResumen({
        ctx,
        lamina: l,
        vinculos: vincs,
        ...resumenDeEstado(e),
        foto: null,
        valores: leida ? valoresDeLamina(leida, gmlSet) : [],
        corridaUsada: leida?.corrida ?? null,
        filasV2,
        luis: luisDe(l, plan.data, activas),
        gruposPorDefinir: grupos.data.some((g) => g.lamina_id === l.id && !g.es_resto && g.equivalencias === 0),
        escritura: escrituras.get(l.id),
      }).resumen
    );
  }
  return listo({ proyeccion: proy.data, laminas: laminas.data, activas, incluidas: delGrupo, vinculos: vinculos.data, estadoDe, resumenes });
}

export async function leerMesa(q: MesaQuery): Promise<Salida<MesaApi>> {
  const r = await leerCtx(q.anio);
  if (r.respuesta) return r;
  const ctx = r.data;
  const rs = await resumenesDeLaminas(ctx, { grupo: q.grupo, proyeccion: q.proyeccion });
  if (rs.respuesta) return rs;
  const { estadoDe, resumenes, vinculos, laminas, proyeccion } = rs.data;

  const kpis: MesaApi["kpis"] = { aprobadas: 0, total: resumenes.length, siguiente: { claudio: [0, 0], vector2: [0, 0], aprobado: [0, 0] } };
  for (const x of resumenes) {
    if (x.estado === "aprobada" || x.estado === "aprobada_con_cambios" || x.estado === "desactualizada") kpis.aprobadas += 1;
    kpis.siguiente.claudio[0] += x.siguiente.claudio ?? 0;
    kpis.siguiente.claudio[1] += totalAperturas(x.aperturas);
    kpis.siguiente.vector2[0] += x.siguiente.vector2 ?? 0;
    kpis.siguiente.vector2[1] += x.aperturas.reduce((s, a) => s + (a.vector2 ?? 0), 0);
    const e = estadoDe.get(x.id);
    const ds = e?.aprobacion ? dSiguienteDe(e.aprobacion.d_siguiente) : null;
    kpis.siguiente.aprobado[0] += ds?.tiendas ?? 0;
    kpis.siguiente.aprobado[1] += ds?.aperturas ?? 0;
  }
  const mundos = new Map<string, string>();
  for (const x of resumenes) if (x.mundo_id && x.mundo) mundos.set(x.mundo_id, x.mundo);
  const filtradas = resumenes.filter((x) => {
    if (q.mundo && x.mundo_id !== q.mundo) return false;
    if (q.estado === "pendientes" && !(x.estado === "pendiente" || x.estado === "con_ajustes")) return false;
    if (q.estado === "aprobadas" && (x.estado === "pendiente" || x.estado === "con_ajustes")) return false;
    if (q.estado === "con_luis" && !x.tiene_luis) return false;
    return coincideBusqueda(x, q.q);
  });
  // E1c (§4.4.1, R54): con búsqueda, cada «Otras» trae los GML que casan («contiene: …») con si se les puede dar lámina propia y su id propuesto.
  if (q.q && q.q.trim() !== "" && filtradas.some((x) => x.es_otras)) {
    const arbol = await arbolDe(ctx);
    if (arbol.respuesta) return arbol;
    const ocupados = new Set(laminas.map((l) => l.id));
    for (const x of filtradas) {
      if (!x.es_otras) continue;
      const vincs = vinculos.filter((v) => v.lamina_id === x.id).map((v) => ({ gml_id: v.gml_id, rol: v.rol === "mal_clasificado" ? ("mal_clasificado" as const) : ("propio" as const) }));
      const posible = posibleLaminaPropia(ctx, arbol.data.info, ocupados, { es_otras: true, aprobadaY: Boolean(estadoDe.get(x.id)?.aprobacion) }, vincs);
      x.gml_coincidentes = vincs
        .map((v) => ({ gml_id: v.gml_id, nombre: posible.get(v.gml_id)?.nombre ?? v.gml_id, lamina_propia: posible.get(v.gml_id)?.lamina_propia ?? laminaPropiaPosible({ esOtras: true, soloLectura: ctx.soloLectura, gmlActivo: false, rol: v.rol, aprobadaY: false, idPropuesto: "", titulo: "", mundo: "" }) }))
        .filter((g) => coincideBusqueda({ titulo: "", mundo: null, gml_nombres: [g.nombre] }, q.q))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    }
  }
  return listo({
    anio: ctx.anio,
    solo_lectura: ctx.soloLectura,
    kpis,
    laminas: ordenarLista(filtradas),
    mundos: [...mundos].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    corrida: ctx.referencia ? { id: ctx.referencia.id, k_prima: kDe(ctx.referencia), vigente: ctx.referencia.id === ctx.vigente?.id, origen: "motor" } : null,
    // 07k §4.6 (aditivo): si el destino es la viva, la pantalla dice «Escribe en: Proyección …» y, al terminar, que el Flujo ya lee las cifras.
    proyeccion: proyeccion
      ? { id: proyeccion.id, nombre: proyeccion.nombre, calculado_at: proyeccion.calculado_at, anio_en_curso: proyeccion.anio_en_curso, es_viva: proyeccion.es_viva === true }
      : null,
  });
}

function resumenDeEstado(e: EstadoLaminaDb | null): Pick<Resumible, "version" | "ultima" | "aprobacion" | "ajustesPosteriores"> {
  if (!e) return { version: 0, ultima: null, aprobacion: null, ajustesPosteriores: false };
  return {
    version: e.ultima.version,
    ultima: { tiendas: ajustesDe(e.ultima.tiendas), mix: numeros(e.ultima.mix), eqmix: numeros(e.ultima.eqmix), tipo: e.ultima.tipo, corrida_id: e.ultima.corrida_id },
    aprobacion: e.aprobacion
      ? { version: e.aprobacion.version, d_cierre: dCierreDe(e.aprobacion.d_cierre), d_siguiente: dSiguienteDe(e.aprobacion.d_siguiente), gml_ids: e.aprobacion.gml_ids, corrida_id: e.aprobacion.corrida_id }
      : null,
    ajustesPosteriores: e.ajustes_posteriores,
  };
}

// ─── Lámina (§3.1 GET /api/mesa/laminas/[id]) ───

type LaminaCargada = {
  ctx: Ctx;
  lamina: LaminaDb;
  activas: LaminaDb[];
  /** Ids de TODAS las láminas (activas o no): el id propuesto de «Darle lámina propia» no reutiliza ninguno (§2.1). */
  ocupados: string[];
  vinculos: VinculoDb[];
  gmlIds: string[];
  filas: DecisionDb[];
  versiones: VersionDecision[];
  ultima: VersionDecision | null;
  aprobacion: VersionDecision | null;
  ajustesPosteriores: boolean;
  foto: FotoDecision | null;
  corrida: CorridaDb | null;
  deLaFoto: boolean;
  valores: ValorTienda[];
  proyeccion: ProyeccionDb | null;
  filasV2: FilaVector2[] | null;
  /** Venta proyectada de los meses puente de los GML de la lámina (§5.6). */
  ventaPuente: HechoAgrupacion[];
  /** Meses puente cuya venta no se descontó. */
  puenteSinVenta: string[];
  luis: LuisLamina | null;
  grupos: (GrupoGmleDb & { equivalencias: number })[];
};

/** Lo que el exportador ya leyó para todas las láminas (evita N lecturas iguales). */
export type PrecargaMesa = {
  laminas: LaminaDb[];
  vinculos: VinculoDb[];
  plan: PlanLuisDb[];
  grupos: (GrupoGmleDb & { equivalencias: number })[];
  /** `mesa_vector2` de todos los GML con el puente (o `null` sin proyección). */
  v2: Vector2Leido | null;
  /** Venta de los meses puente de `Y+1` de todos los GML (`leerMesesDeAnio` + `ventaDeMeses`; vacía si no hay). */
  ventaPuenteSiguiente: HechoAgrupacion[];
  venta: VentaPorGml;
  agrupaciones: { id: string; nombre: string }[];
  stock: ContextoStock | null;
};

/**
 * Venta de los meses puente de `Y+1` (§5.6) con las filas de `Y+1` de la proyección mirada (`mesa_vector2` solo suma `Y`). Vacía si no hay meses
 * de `Y+1` en el puente (no lee nada).
 */
export async function ventaPuenteSiguiente(d: Db, proyeccionId: string, anio: number, meses: readonly string[], gmlIds: readonly string[] | null): Promise<Salida<HechoAgrupacion[]>> {
  if (meses.length === 0 || (gmlIds !== null && gmlIds.length === 0)) return listo([]);
  const r = await leerMesesDeAnio(d, proyeccionId, anio + 1, gmlIds);
  if (r.error) return fallaBase(r.error, "leer la venta proyectada de los meses puente");
  return listo(ventaDeMeses(r.data, meses));
}

/** Meses puente (§5.6) y el rango que se le pide a `mesa_vector2` (los de `Y`; los de `Y+1` van por `ventaPuenteSiguiente`). */
export function puenteDe(ctx: Pick<Ctx, "kPrimaHoy" | "hoy" | "anio">): ReturnType<typeof rangoPuente> {
  return rangoPuente(mesesPuente(ctx.kPrimaHoy, ctx.hoy), ctx.anio);
}

export async function cargarLamina(ctx: Ctx, id: string, o: { proyeccion?: string | null; corridaId?: string | null }, pre?: PrecargaMesa): Promise<Salida<LaminaCargada>> {
  const d = db();
  const lam = pre ? { data: pre.laminas.find((l) => l.id === id) ?? null, error: null } : await leerLamina(d, id);
  if (lam.error) return fallaBase(lam.error, "leer la lámina");
  if (!lam.data || !lam.data.activo) return conflicto(MENSAJES.lamina_no_encontrada, "lamina_no_encontrada", 404);
  const lamina = lam.data;
  const proy = await proyeccionMirada(ctx, o.proyeccion);
  if (proy.respuesta) return proy;
  const [laminas, vinculos, filas, plan, grupos] = await Promise.all([
    pre ? { data: pre.laminas, error: null } : leerLaminas(d),
    pre ? { data: pre.vinculos.filter((v) => v.lamina_id === id), error: null } : leerVinculos(d, [id]),
    leerVersionesLamina(d, id, ctx.anio),
    pre ? { data: pre.plan, error: null } : leerPlanLuis(d, ctx.anio),
    pre ? { data: pre.grupos.filter((g) => g.lamina_id === id), error: null } : leerGruposGmle(d, [id]),
  ]);
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  if (vinculos.error) return fallaBase(vinculos.error, "leer los GML de la lámina");
  if (filas.error) return fallaBase(filas.error, "leer las versiones de la lámina");
  if (plan.error) return fallaBase(plan.error, "leer el plan de Luis");
  if (grupos.error) return fallaBase(grupos.error, "leer los grupos de GMLE");
  const versiones = filas.data.map(versionDe);
  const ultima = versiones[0] ?? null;
  const aprobacion = aprobacionVigente(versiones);
  const ajustesPosteriores = aprobacion !== null && versiones.some((v) => v.tipo === "ajustes" && v.version > aprobacion.version);
  let foto: FotoDecision | null = null;
  if (aprobacion) {
    const f = await leerFotoDecision(d, aprobacion.id);
    if (f.error) return fallaBase(f.error, "leer la foto de la aprobación");
    foto = fotoDe(f.data);
  }
  const gmlIds = [...new Set(vinculos.data.map((v) => v.gml_id))].sort();
  const corridaId = o.corridaId ?? aprobacion?.corrida_id ?? ctx.referencia?.id ?? ultima?.corrida_id ?? null;
  let corrida: CorridaDb | null = null;
  let valores: ValorTienda[] = [];
  if (corridaId) {
    const c = await valoresDeCorrida(corridaId);
    if (c.respuesta) return c;
    corrida = c.data.corrida ?? ctx.corridas.find((x) => x.id === corridaId) ?? null;
    if (!corrida) {
      const cc = await leerCorridaPorId(d, corridaId);
      if (cc.error) return fallaBase(cc.error, "leer la corrida");
      corrida = cc.data;
    }
    valores = valoresDeLamina(c.data, new Set(gmlIds));
  }
  let filasV2: FilaVector2[] | null = null;
  let ventaPuente: HechoAgrupacion[] = [];
  const pu = puenteDe(ctx);
  if (proy.data) {
    let v2: Vector2Leido;
    if (pre) {
      if (!pre.v2) return fallaInterna("leer Vector2");
      v2 = pre.v2;
    } else {
      const v = await leerVector2(d, { proyeccion_id: proy.data.id, gml_ids: gmlIds, puente: pu.rango });
      if (v.error) return fallaBase(v.error, "leer Vector2");
      if (!v.data) return fallaInterna("leer Vector2");
      v2 = v.data;
    }
    const enLamina = new Set(gmlIds);
    filasV2 = pre ? v2.filas.filter((f) => enLamina.has(f.gml_id)) : v2.filas;
    ventaPuente = v2.puente.filter((x) => enLamina.has(x.gml_id)).map((x) => ({ gml_id: x.gml_id, agrupacion_marca_id: x.agrupacion_marca_id, unidades: x.u }));
    if (pre) ventaPuente.push(...pre.ventaPuenteSiguiente.filter((x) => enLamina.has(x.gml_id)));
    else {
      const vs = await ventaPuenteSiguiente(d, proy.data.id, ctx.anio, pu.siguiente, gmlIds);
      if (vs.respuesta) return vs;
      ventaPuente.push(...vs.data);
    }
  }
  const activas = laminas.data.filter((l) => l.activo);
  return listo({
    ctx,
    lamina,
    activas,
    ocupados: laminas.data.map((l) => l.id),
    vinculos: vinculos.data,
    gmlIds,
    filas: filas.data,
    versiones,
    ultima,
    aprobacion,
    ajustesPosteriores,
    foto,
    corrida,
    deLaFoto: aprobacion !== null && corrida?.id === aprobacion.corrida_id,
    valores,
    proyeccion: proy.data,
    filasV2,
    ventaPuente,
    puenteSinVenta: puenteSinVentaDe(pu, proy.data !== null),
    luis: luisDe(lamina, plan.data, activas),
    grupos: grupos.data,
  });
}

/** El resumen de lista de UNA lámina (lo devuelven «Darle lámina propia» y el catálogo para refrescar la pantalla). */
export async function resumenDeLamina(ctx: Ctx, id: string): Promise<Salida<LaminaResumenApi>> {
  const c = await cargarLamina(ctx, id, {});
  if (c.respuesta) return c;
  return listo(armarResumen(resumibleDe(c.data)).resumen);
}

function resumibleDe(c: LaminaCargada): Resumible {
  return {
    ctx: c.ctx,
    lamina: c.lamina,
    vinculos: c.vinculos,
    version: c.ultima?.version ?? 0,
    ultima: c.ultima ? { tiendas: c.ultima.tiendas, mix: { ...c.ultima.mix }, eqmix: { ...c.ultima.eqmix }, tipo: c.ultima.tipo, corrida_id: c.ultima.corrida_id } : null,
    aprobacion: c.aprobacion ? { version: c.aprobacion.version, d_cierre: c.aprobacion.d_cierre, d_siguiente: c.aprobacion.d_siguiente, gml_ids: c.aprobacion.gml_ids, corrida_id: c.aprobacion.corrida_id } : null,
    ajustesPosteriores: c.ajustesPosteriores,
    foto: c.foto,
    valores: c.valores,
    corridaUsada: c.corrida,
    filasV2: c.filasV2,
    luis: c.luis,
    gruposPorDefinir: c.grupos.some((g) => !g.es_resto && g.equivalencias === 0),
  };
}

const suma = (xs: readonly (number | null)[]): number | null => (xs.some((x) => x !== null) ? xs.reduce<number>((s, x) => s + (x ?? 0), 0) : null);
const fraccion = (a: number | null, b: number | null): number | null => (a === null || b === null || b === 0 ? null : Math.round((a / b - 1) * 10_000) / 10_000);

/**
 * Corridas con que se puede guardar (ajustes o aprobación) una lámina: solo corridas motor del año (la 0044 lo vuelve a exigir, M-3): la vigente y
 * las de la última versión y de la aprobación vigente cuando son motor. Una importada (corrida prototipo) se guarda con la vigente.
 */
function corridasPermitidas(ctx: Ctx, ultima: VersionDecision | null, aprobacion: VersionDecision | null): Set<string> {
  const esMotor = (id: string | null | undefined): id is string => typeof id === "string" && ctx.corridas.some((x) => x.id === id && x.origen === "motor");
  return new Set([ctx.vigente?.id, ultima?.corrida_id, aprobacion?.corrida_id].filter(esMotor));
}

/** La corrida con que la pantalla debe guardar (`corrida_guardado`): la mostrada si es motor y está permitida; si no, la vigente; si no hay, `null`. */
function corridaGuardado(ctx: Ctx, mostrada: CorridaDb | null, permitidas: ReadonlySet<string>): LaminaDetalleApi["corrida_guardado"] {
  if (mostrada && mostrada.origen === "motor" && permitidas.has(mostrada.id)) return { id: mostrada.id, k_prima: kDe(mostrada), es_la_mostrada: true };
  if (ctx.vigente && permitidas.has(ctx.vigente.id)) return { id: ctx.vigente.id, k_prima: kDe(ctx.vigente), es_la_mostrada: false };
  return null;
}

export async function detalleDe(c: LaminaCargada, comparar: boolean, pre?: PrecargaMesa): Promise<Salida<LaminaDetalleApi>> {
  const { ctx } = c;
  const armado = armarResumen(resumibleDe(c));
  const { resumen, cifras } = armado;
  const nodos = new Map(ctx.maestros.nodos.map((n) => [n.id, n]));
  const ajustes = c.ultima?.tiendas ?? VACIO_AJUSTES;
  const tp = ctx.tiendas.tiendasPorAnio;
  const sigSet = new Set(tp.siguiente);

  // Tabla por tienda.
  const porTienda = new Map<string, ValorTienda[]>();
  for (const v of c.valores) porTienda.set(v.tienda_id, [...(porTienda.get(v.tienda_id) ?? []), v]);
  const motorDe = new Map(ctx.tiendas.motor.map((t) => [t.id, t]));
  const tiendas: TiendaLaminaApi[] = tp.cierre.map((tId) => {
    const vs = porTienda.get(tId) ?? [];
    const info = ctx.tiendas.porId.get(tId);
    const historia = [0, 1, 2, 3].map((i) => suma(vs.map((v) => v.historia[i] ?? null)));
    const real = suma(vs.map((v) => v.real_corte));
    const mp = suma(vs.map((v) => v.mismo_periodo_ant));
    const soles = suma(vs.map((v) => v.venta_soles));
    const costo = suma(vs.map((v) => v.costo));
    const trat = motorDe.get(tId)?.tratamiento ?? "antigua";
    const propC = suma(vs.map((v) => v.cierre));
    const propS = sigSet.has(tId) ? suma(vs.map((v) => v.siguiente)) : null;
    const ajC = Object.prototype.hasOwnProperty.call(ajustes.cierre, tId) ? ajustes.cierre[tId] : null;
    const ajS = Object.prototype.hasOwnProperty.call(ajustes.siguiente, tId) ? ajustes.siguiente[tId] : null;
    const finC = ajC ?? propC;
    const finS = sigSet.has(tId) ? (ajS ?? propS) : null;
    const codigos = [...new Set(vs.flatMap((v) => v.avisos))].filter((a) => ["anualizada", "tienda_nueva", "ritmo_acotado", "sin_dato", "posible_quiebre"].includes(a));
    return {
      tienda_id: tId,
      codigo: info?.codigo ?? tId,
      nombre: info?.nombre ?? "",
      tratamiento_y: trat,
      historia,
      vs_mismo_periodo: trat === "nueva" ? null : fraccion(real, mp),
      margen: soles !== null && costo !== null && soles !== 0 ? Math.round((1 - costo / soles) * 10_000) / 10_000 : null,
      cierre: { propuesto: propC, ajustado: ajC, final: finC },
      siguiente: { propuesto: propS, ajustado: sigSet.has(tId) ? ajS : null, final: finS, vs_cierre: fraccion(finS, finC), vs_anterior: fraccion(finS, historia[2]) },
      cierra_en_y: motorDe.get(tId)?.cierra_en_y === true,
      avisos: codigos.map((a) => aviso(a as (typeof codigos)[number] & Parameters<typeof aviso>[0], ctx.texto)),
    };
  });
  const gmlSet = new Set(c.gmlIds);
  const tiendasQueCierran = ctx.tiendas.cierranSiguiente.map((t) => ({
    tienda_id: t.tienda_id,
    codigo: t.codigo,
    nombre: t.nombre,
    cierra: t.fecha_cierre,
    vector2: c.filasV2 ? vigenteTiendaSiguiente(c.filasV2, gmlSet, ctx.anio, t.tienda_id) : null,
  }));
  const avisosExtra = tiendasQueCierran.map((t) => aviso("tienda_cierra", ctx.texto, `${t.codigo} ${t.nombre}`));

  // Agrupaciones (§5.5).
  const [venta, ams, contextoStock] = await Promise.all([
    pre ? listo(pre.venta) : ventaPorAgrupacion(ctx, c.gmlIds),
    pre ? { data: pre.agrupaciones, error: null } : leerAgrupacionesActivas(db()),
    pre ? listo(pre.stock) : contextoStockDe(ctx),
  ]);
  if (venta.respuesta) return venta;
  if (ams.error) return fallaBase(ams.error, "leer las agrupaciones de marca");
  const amIds = ams.data.map((a) => a.id);
  const ventaLamina = new Map<string, VentaTrienal>();
  for (const g of c.gmlIds) {
    for (const [am, v] of Object.entries(venta.data[g] ?? {})) {
      const t = ventaLamina.get(am) ?? [0, 0, 0];
      ventaLamina.set(am, [t[0] + v[0], t[1] + v[1], t[2] + v[2]]);
    }
  }
  const base = mixBase(ventaLamina, amIds);
  const fijadas = c.ultima?.mix ?? {};
  const ap = c.aprobacion ? comoAprobacionVigente(c.aprobacion, c.foto, tp.aperturas) : null;
  const total = totalVigenteSiguiente({ aprobacion: ap, fuenteMarcada: ap?.d_siguiente.fuente ?? "claudio", cifras, manual: ap?.d_siguiente.fuente === "manual" ? ap.d_siguiente.tiendas : null, ajustesPosteriores: c.ajustesPosteriores });
  const deFoto = c.foto !== null && !c.ajustesPosteriores;
  const ventaPorGmlMap = new Map(c.gmlIds.map((g) => [g, new Map(Object.entries(venta.data[g] ?? {}).map(([am, v]) => [am, v as VentaTrienal]))]));
  const efectivo = deFoto ? new Map(amIds.map((a) => [a, c.foto?.mix_efectivo[a] ?? 0])) : mixEfectivo(base, fijadas).mix;
  const enVivo = mixEfectivo(base, fijadas);
  const porGmlMix: Map<string, Map<string, number>> | null = deFoto
    ? c.foto?.mix_por_gml
      ? new Map(Object.entries(c.foto.mix_por_gml).map(([g, m]) => [g, new Map(Object.entries(m))]))
      : null
    : mixPorGml(ventaPorGmlMap, amIds, fijadas);
  let unidades: Map<string, number>;
  if (porGmlMix) {
    // Con la foto, los pesos por GML de la aprobación (I5: lo que escribirá E2); en vivo, el Claudio de `Y+1` de cada GML.
    const deLaFotoPesos = deFoto ? pesosSiguienteDeFoto(c.foto?.pesos_gml ?? null, ctx.anio, c.gmlIds) : null;
    const pesos = deLaFotoPesos ?? new Map(c.gmlIds.map((g) => [g, c.valores.filter((v) => v.gml_id === g).reduce((s, v) => s + (v.siguiente ?? 0), 0)]));
    unidades = unidadesPorMixLamina(repartirPorPesos(total.valor, pesos), porGmlMix);
  } else unidades = unidadesPorMix(total.valor, efectivo);
  const st = stockDeLamina({
    contexto: contextoStock.data,
    anio: ctx.anio,
    gmlIds: c.gmlIds,
    agrupaciones: amIds,
    unidadesSiguiente: unidades,
    ventaPuente: c.ventaPuente,
    puenteSinVenta: c.puenteSinVenta,
    hayProyeccion: c.proyeccion !== null,
  });
  // E1c (§4.3): aprobada importada con fuente Claudio → las no ajustadas se repartieron con el Claudio de Vector2 al importar.
  const aprobFilaImp = c.aprobacion ? (c.filas.find((f) => f.id === c.aprobacion?.id) ?? null) : null;
  const aprobImportada = aprobFilaImp !== null && esImportada(aprobFilaImp);
  if (aprobImportada && (c.aprobacion?.d_cierre?.fuente === "claudio" || c.aprobacion?.d_siguiente?.fuente === "claudio"))
    avisosExtra.push(aviso("importada_claudio_prototipo", ctx.texto, c.foto?.k_prima ? mesCorto(c.foto.k_prima.slice(0, 7)) : undefined));
  const otraComp = ajustesOtraComposicion(c.versiones, c.gmlIds);
  if (otraComp) avisosExtra.push(aviso("ajustes_otra_composicion", ctx.texto, `de la versión ${otraComp.version} (${otraComp.antes} GML antes, ${otraComp.ahora} ahora)`));
  const totalesAnio = [0, 1, 2].map((i) => amIds.reduce((s, a) => s + Math.max(0, ventaLamina.get(a)?.[i] ?? 0), 0));
  const agrupaciones: AgrupacionLaminaApi[] = ams.data.map((a) => {
    const v = ventaLamina.get(a.id) ?? [0, 0, 0];
    const pct = [0, 1, 2].map((i) => (totalesAnio[i] > 0 ? Math.round((Math.max(0, v[i]) / totalesAnio[i]) * 1000) / 10 : null)) as [number | null, number | null, number | null];
    return {
      agrupacion_marca_id: a.id,
      nombre: a.nombre,
      venta: [v[0], v[1], v[2]],
      pct,
      pp: pct[2] !== null && pct[1] !== null ? Math.round((pct[2] - pct[1]) * 10) / 10 : null,
      mix_base: base.get(a.id) ?? 0,
      mix: efectivo.get(a.id) ?? 0,
      fijada: Object.prototype.hasOwnProperty.call(fijadas, a.id),
      unidades_siguiente: unidades.get(a.id) ?? 0,
      origen_mix: deFoto ? "foto" : "vivo",
      stock_hoy: st?.porAgrupacion.get(a.id)?.stock_hoy ?? null,
      llegadas_dic: st?.porAgrupacion.get(a.id)?.llegadas_dic ?? null,
      llegadas_siguiente: st?.porAgrupacion.get(a.id)?.llegadas_siguiente ?? null,
      cobertura: st?.porAgrupacion.get(a.id)?.cobertura ?? null,
      detalle: pre ? null : (st?.porAgrupacion.get(a.id)?.detalle ?? null),
    };
  });
  if (!deFoto && !enVivo.valido) avisosExtra.push(aviso("mix_no_suma", ctx.texto, enVivo.suma.toLocaleString("es-PE", { maximumFractionDigits: 1 })));

  // Grupos de GMLE (solo lectura en E1, I2).
  const eqmixEf = deFoto ? (c.foto?.eqmix_efectivo ?? null) : null;
  const eqFijadas = c.ultima?.eqmix ?? {};
  const eqMixes = new Map(c.grupos.map((g) => [g.id, eqmixEf?.[g.id] ?? eqFijadas[g.id] ?? 0]));
  const eqUnidades = [...eqMixes.values()].some((x) => x > 0) ? unidadesPorMix(total.valor, eqMixes) : null;
  const grupos = c.grupos.length
    ? [...c.grupos]
        .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.grupo.localeCompare(b.grupo, "es"))
        .map((g) => ({
          id: g.id,
          grupo: g.grupo,
          descripcion: g.descripcion,
          es_resto: g.es_resto,
          por_definir: !g.es_resto && g.equivalencias === 0,
          venta: null,
          mix: eqmixEf?.[g.id] ?? eqFijadas[g.id] ?? null,
          fijada: Object.prototype.hasOwnProperty.call(eqFijadas, g.id),
          unidades_siguiente: eqUnidades?.get(g.id) ?? null,
        }))
    : null;

  // Comparación con la corrida vigente (I8).
  let comparacion: LaminaDetalleApi["comparacion"] = null;
  if (comparar && ctx.vigente && ctx.vigente.id !== c.corrida?.id) {
    const cv = await valoresDeCorrida(ctx.vigente.id);
    if (cv.respuesta) return cv;
    const vs = valoresDeLamina(cv.data, gmlSet);
    comparacion = {
      corrida_id: ctx.vigente.id,
      tiendas: tp.cierre.map((t) => ({ tienda_id: t, cierre: suma(vs.filter((v) => v.tienda_id === t).map((v) => v.cierre)), siguiente: sigSet.has(t) ? suma(vs.filter((v) => v.tienda_id === t).map((v) => v.siguiente)) : null })),
    };
  }

  // Desglose por GML (E1c, §4.4, R-P8): en una «Otras» siempre (también con un GML, para darle lámina propia) y en una propia de varios GML.
  let desglose: DesgloseGmlApi[] | null = null;
  if (c.lamina.es_otras || c.gmlIds.length > 1) {
    const arbol = await arbolDe(ctx);
    if (arbol.respuesta) return arbol;
    const vincs = c.vinculos.map((v) => ({ gml_id: v.gml_id, rol: v.rol === "mal_clasificado" ? ("mal_clasificado" as const) : ("propio" as const) }));
    const posible = posibleLaminaPropia(ctx, arbol.data.info, new Set(c.ocupados), { es_otras: c.lamina.es_otras, aprobadaY: c.aprobacion !== null }, vincs);
    const filasV2 = c.filasV2;
    const v2 = filasV2
      ? new Map(
          c.gmlIds.map((g) => {
            const x = vector2Lamina(filasV2, new Set([g]), ctx.anio);
            return [g, { siguiente: x?.siguiente ?? 0, aperturas: Object.values(x?.aperturas ?? {}).reduce((s, u) => s + u, 0) }] as const;
          })
        )
      : null;
    const totalTiendas = deFoto && ap ? ap.d_siguiente.tiendas : Math.max(0, total.valor - totalAperturas(cifras.aperturas));
    desglose = desgloseGml({
      gml: vincs.map((v) => {
        const p = posible.get(v.gml_id);
        return { gml_id: v.gml_id, nombre: p?.nombre ?? v.gml_id, mundo: p?.mundo ?? "", linea: p?.linea ?? "", rol: v.rol, activo: p?.activo ?? false, lamina_propia: p?.lamina_propia ?? laminaPropiaPosible({ esOtras: false, soloLectura: true, gmlActivo: false, rol: v.rol, aprobadaY: false, idPropuesto: "", titulo: "", mundo: "" }) };
      }),
      valores: c.valores,
      tiendasMotor: new Set(ctx.tiendas.motor.map((t) => t.id)),
      tiendasSiguiente: tp.siguiente,
      ajustesSiguiente: ajustes.siguiente,
      pesosFoto: deFoto ? pesosSiguienteDeFoto(c.foto?.pesos_gml ?? null, ctx.anio, c.gmlIds) : null,
      origenFoto: deFoto,
      totalTiendas,
      vector2: v2,
    });
  }

  const ultimaFila = c.filas[0] ?? null;
  const aprobFila = c.aprobacion ? (c.filas.find((f) => f.id === c.aprobacion?.id) ?? null) : null;
  const totales = { actuales: { cierre: cifras.cierre.claudio ?? 0, siguiente: cifras.siguiente.claudio ?? 0 }, aperturas: totalAperturas(cifras.aperturas), total: { cierre: cifras.cierre.claudio ?? 0, siguiente: (cifras.siguiente.claudio ?? 0) + totalAperturas(cifras.aperturas) } };
  const params = c.corrida?.origen === "motor" ? parametrosMotorDe(c.corrida.parametros) : null;
  return listo({
    ...resumen,
    avisos: unicos([...resumen.avisos, ...avisosExtra]),
    anio: ctx.anio,
    solo_lectura: ctx.soloLectura,
    gml: c.vinculos
      .map((v) => ({
        id: v.gml_id,
        nombre: ctx.maestros.tablero.nombres.linea.get(v.gml_id) ?? nodos.get(v.gml_id)?.nombre ?? v.gml_id,
        rol: v.rol === "mal_clasificado" ? ("mal_clasificado" as const) : ("propio" as const),
        destino_gml_id: v.destino_gml_id,
        activo: nodos.get(v.gml_id)?.activo !== false,
        temporada_motor: c.valores.find((x) => x.gml_id === v.gml_id)?.temporada ?? null,
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    nota_lamina: c.lamina.nota,
    tiendas,
    tiendas_que_cierran: tiendasQueCierran,
    totales,
    agrupaciones,
    total_vigente_siguiente: total,
    desglose_gml: desglose,
    venta_por_gml: c.gmlIds.length > 1 ? c.gmlIds.map((g) => ({ gml_id: g, agrupaciones: Object.fromEntries(Object.entries(venta.data[g] ?? {})) })) : null,
    mix_por_gml: porGmlMix ? Object.fromEntries([...porGmlMix].map(([g, m]) => [g, Object.fromEntries(m)])) : null,
    mix_normalizado: c.foto?.mix_normalizado === true && deFoto,
    stock: st?.cabecera ?? null,
    grupos_gmle: grupos,
    luis: c.luis ? { ...c.luis } : null,
    decision:
      c.ultima && ultimaFila
        ? {
            version: c.ultima.version,
            tipo: c.ultima.tipo,
            origen: c.ultima.origen,
            importada: esImportada(ultimaFila),
            por: ultimaFila.usuario_nombre,
            rol: ultimaFila.rol,
            at: ultimaFila.created_at,
            fecha_origen: ultimaFila.fecha_origen,
            nota: ultimaFila.nota,
            corrida_id: c.ultima.corrida_id,
            tiendas: { cierre: { ...c.ultima.tiendas.cierre }, siguiente: { ...c.ultima.tiendas.siguiente } },
            mix: { ...c.ultima.mix },
            eqmix: { ...c.ultima.eqmix },
          }
        : null,
    aprobacion_vigente: c.aprobacion && aprobFila && c.aprobacion.d_cierre && c.aprobacion.d_siguiente ? aprobacionApi(c.aprobacion, aprobFila) : null,
    repartidas_al_importar: aprobImportada ? repartidasAlImportar(c.foto, c.ultima?.id === c.aprobacion?.id) : null,
    corrida: c.corrida ? { id: c.corrida.id, k_prima: kDe(c.corrida), origen: c.corrida.origen === "prototipo" ? "prototipo" : "motor", parametros: params, vigente: c.corrida.id === ctx.vigente?.id, de_la_foto: c.deLaFoto } : null,
    corrida_guardado: corridaGuardado(ctx, c.corrida, corridasPermitidas(ctx, c.ultima, c.aprobacion)),
    comparacion,
    proyeccion: c.proyeccion ? { id: c.proyeccion.id, nombre: c.proyeccion.nombre, calculado_at: c.proyeccion.calculado_at } : null,
    como_se_proyecta: comoSeProyecta(ctx, c.corrida, params, c.deLaFoto),
    puede_editar: !ctx.soloLectura,
  });
}

/**
 * El contexto de stock y llegadas de hoy (§5.6). Si la lectura falla, la lámina se muestra igual sin stock (los campos van nulos) y queda en el
 * registro: el stock no debe tumbar la mesa.
 */
export async function contextoStockDe(ctx: Ctx): Promise<Salida<ContextoStock | null>> {
  try {
    const r = await contextoStockEstricto(ctx);
    if (r.respuesta) {
      console.error(`[mesa] stock y llegadas no disponibles (estado ${r.respuesta.status}): la lámina sale sin stock`);
      return listo(null);
    }
    return r;
  } catch (e) {
    console.error("[mesa] stock y llegadas no disponibles: la lámina sale sin stock", e instanceof Error ? sanearMensajeDb(e.message) : e);
    return listo(null);
  }
}

/**
 * El mismo contexto, sin tragarse el fallo (M16 §0.2): una lectura fallida vuelve como respuesta de error (Inicio responde `503` y no cachea). Usa el
 * MISMO `nombreGml` que la mesa, porque la caché de `leerContextoStock` es compartida y el primero que la llena pone los nombres que ve la ventana de
 * llegadas. Puede devolver `listo(null)` si `k'` no tiene carga; quien llama decide qué hacer con eso.
 */
export async function contextoStockEstricto(ctx: Ctx): Promise<Salida<ContextoStock | null>> {
  const nodos = new Map(ctx.maestros.nodos.map((n) => [n.id, n]));
  return leerContextoStock(db(), {
    hoy: ctx.hoy,
    kPrimaHoy: ctx.kPrimaHoy,
    cargas: ctx.cargas,
    nombreGml: (g) => ctx.maestros.tablero.nombres.linea.get(g) ?? nodos.get(g)?.nombre ?? null,
  });
}

function aprobacionApi(v: VersionDecision, f: DecisionDb): AprobacionVigenteApi {
  const dc = v.d_cierre as NonNullable<VersionDecision["d_cierre"]>;
  const ds = v.d_siguiente as NonNullable<VersionDecision["d_siguiente"]>;
  return { version: v.version, origen: v.origen, importada: esImportada(f), por: f.usuario_nombre, rol: f.rol, at: f.created_at, fecha_origen: f.fecha_origen, corrida_id: v.corrida_id, cierre: { fuente: dc.fuente, valor: dc.valor }, siguiente: { ...ds } };
}

const NOMBRES_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function comoSeProyecta(ctx: Ctx, corrida: CorridaDb | null, p: ParametrosMotorMesa | null, deLaFoto: boolean): string[] {
  if (!corrida) return ["Todavía no hay una corrida del motor: pulsa «Recalcular el motor»."];
  const k = kDe(corrida);
  const y = Number(k.slice(0, 4));
  const m = Number(k.slice(5, 7));
  if (corrida.origen === "prototipo" || !p) return [`Motor del prototipo, corte ${mesCorto(k)}: sus valores se importaron tal cual (no los calcula Vector2).`];
  const mes = (n: number) => NOMBRES_MES[n - 1] ?? String(n);
  const textos = [
    `Ritmo de cada tienda: venta de ${mes(p.mes_inicio_ritmo)} a ${mes(m)} de ${y} frente a ${mes(p.mes_inicio_ritmo)} a ${mes(m)} de ${y - 1}, encogido hacia el ritmo de la línea (K = ${p.K}) y el de la línea hacia el de su temporada en la red (k = ${p.k}); acotado entre ${p.ritmo_min} y ${p.ritmo_max}.`,
    `Cierre de ${y} = venta de enero a ${mes(m)} + el resto de ${y - 1} por el ritmo.`,
    `${y + 1} = ${y - 1} completo por el ritmo de su temporada (verano: ${mes(p.meses_verano[0])} a ${mes(p.meses_verano[1])}; invierno: enero a ${mes(m)}, corregido por el invierno de la red).`,
    `Con menos de ${p.umbral_anualizar} u en la ventana de ${y - 1}, el ${y + 1} sale de la venta reciente anualizada con el peso de la red.`,
    `Tienda nueva: su resto de año sale de sus últimos ${p.meses_ventana_corta} meses con el ritmo de resto de la red (K = ${p.K_resto}).`,
  ];
  if (deLaFoto && corrida.id !== ctx.vigente?.id) textos.push(`Esta lámina se aprobó con la corrida de ${mesCorto(k)}.`);
  return textos;
}

export async function leerLaminaDetalle(id: string, q: LaminaQuery): Promise<Salida<LaminaDetalleApi>> {
  const r = await leerCtx(q.anio);
  if (r.respuesta) return r;
  const c = await cargarLamina(r.data, id, { proyeccion: q.proyeccion });
  if (c.respuesta) return c;
  return detalleDe(c.data, q.comparar === "vigente");
}

// ─── Decisiones (§3.4) ───

function mapearCodigoRegistro(data: Record<string, unknown>, ctx: Ctx): Salida<never> {
  const codigo = String(data.codigo);
  switch (codigo) {
    case "lamina_cambio":
      return conflicto(MENSAJES.lamina_cambio(typeof data.usuario_nombre === "string" ? data.usuario_nombre : null, horaLima(typeof data.created_at === "string" ? data.created_at : null)), "lamina_cambio", 409, {
        version: typeof data.version === "number" ? data.version : null,
      });
    case "lamina_no_encontrada":
      return conflicto(MENSAJES.lamina_no_encontrada, "lamina_no_encontrada", 404);
    case "sin_corrida":
      return conflicto(MENSAJES.sin_corrida, "sin_corrida", 409, { corrida_id: ctx.vigente?.id ?? null });
    case "sin_aprobacion":
      return conflicto(MENSAJES.sin_aprobacion, "sin_aprobacion");
    case "nota_requerida":
      return conflicto(MENSAJES.nota_requerida, "nota_requerida", 400);
    case "perfil_no_valido":
    case "usuarios_sin_perfil":
      return conflicto(MENSAJES.perfil_no_valido, "perfil_no_valido", 403);
    case "gml_fuera_de_lamina":
      return conflicto(MENSAJES.composicion_cambio, "gml_fuera_de_lamina");
    case "decision_invalida": {
      const detalle = typeof data.detalle === "string" ? data.detalle : null;
      if (detalle === null || !Object.prototype.hasOwnProperty.call(MENSAJES_DECISION_INVALIDA, detalle)) console.error(`[mesa] registrar_decision_lamina: decision_invalida ${detalle ?? ""}`);
      return conflicto(MENSAJES.decision_invalida(detalle), "decision_invalida", 400, { detalle });
    }
    default:
      console.error(`[mesa] registrar_decision_lamina: ${codigo} ${typeof data.detalle === "string" ? data.detalle : ""}`);
      return conflicto(MENSAJES.valor_invalido, "valor_invalido", 400);
  }
}

type ModoDecision = "ajustes" | "aprobacion" | "reaprobar";

async function decidir(id: string, cuerpo: AjustesCuerpo | AprobarCuerpo, modo: ModoDecision, actor: ActorMesa): Promise<Salida<LaminaDetalleApi>> {
  const r = await leerCtx(cuerpo.anio, { fresco: true });
  if (r.respuesta) return r;
  const ctx = r.data;
  if (ctx.soloLectura) return conflicto(MENSAJES.anio_solo_lectura(ctx.texto), "anio_solo_lectura");
  const previa = await cargarLamina(ctx, id, { proyeccion: cuerpo.proyeccion_id });
  if (previa.respuesta) return previa;
  // La corrida pedida debe ser una motor del año: la vigente o la de la última versión o de la aprobación vigente (`corridasPermitidas`, la misma
  // regla que rellena `corrida_guardado` del detalle). Una importada (corrida prototipo) se ajusta o aprueba con la vigente, recargando sus valores.
  const permitidas = corridasPermitidas(ctx, previa.data.ultima, previa.data.aprobacion);
  if (!permitidas.has(cuerpo.corrida_id))
    return conflicto(ctx.vigente ? MENSAJES.corrida_distinta : MENSAJES.sin_corrida, "sin_corrida", 409, { corrida_id: ctx.vigente?.id ?? null });
  const c = previa.data.corrida?.id === cuerpo.corrida_id ? previa : await cargarLamina(ctx, id, { proyeccion: cuerpo.proyeccion_id, corridaId: cuerpo.corrida_id });
  if (c.respuesta) return c;
  const L = c.data;
  if (!L.corrida) return conflicto(MENSAJES.sin_corrida, "sin_corrida", 409, { corrida_id: ctx.vigente?.id ?? null });
  const tp = ctx.tiendas.tiendasPorAnio;

  const ajustes = limpiarAjustes(cuerpo.tiendas);
  if (tiendasNoEditables(ajustes, tp).length > 0) return conflicto(MENSAJES.tienda_no_editable, "tienda_no_editable");
  const ams = await leerAgrupacionesActivas(db());
  if (ams.error) return fallaBase(ams.error, "leer las agrupaciones de marca");
  const amIds = ams.data.map((a) => a.id);
  const mix = limpiarMix(cuerpo.mix);
  if (Object.keys(mix).some((a) => !amIds.includes(a))) return conflicto(MENSAJES.valor_invalido, "valor_invalido", 400);
  const eqmix = limpiarMix(cuerpo.eqmix);
  const gruposIds = new Set(L.grupos.map((g) => g.id));
  if (Object.keys(eqmix).some((g) => !gruposIds.has(g))) return conflicto(MENSAJES.valor_invalido, "valor_invalido", 400);

  const base = {
    lamina_id: id,
    anio: ctx.anio,
    version_vista: cuerpo.version_vista,
    corrida_id: L.corrida.id,
    proyeccion_id: L.proyeccion?.id ?? null,
    gml_ids: L.gmlIds,
    tiendas: ajustes,
    mix,
    eqmix,
    perfil_id: actor.id,
    usuario_nombre: actor.nombre,
    rol: actor.rol,
  };
  if (L.gmlIds.length === 0) return conflicto(MENSAJES.valor_invalido, "valor_invalido", 400);

  let registro: Record<string, unknown>;
  if (modo === "ajustes") {
    registro = { ...base, tipo: "ajustes", nota: cuerpo.nota };
  } else {
    // Fuentes: las del cuerpo (aprobar) o las de la aprobación vigente (guardar y volver a aprobar, §5.3).
    let fuenteC: Fuente;
    let fuenteS: Fuente;
    let manualC: number | null;
    let manualS: number | null;
    let nota = cuerpo.nota;
    if (modo === "aprobacion") {
      const a = cuerpo as AprobarCuerpo;
      fuenteC = a.cierre.fuente;
      fuenteS = a.siguiente.fuente;
      manualC = a.cierre.valor_manual;
      manualS = a.siguiente.valor_manual;
    } else {
      const vig = L.aprobacion;
      if (!vig || !vig.d_cierre || !vig.d_siguiente) return conflicto(MENSAJES.sin_aprobacion, "sin_aprobacion");
      fuenteC = vig.d_cierre.fuente;
      fuenteS = vig.d_siguiente.fuente;
      manualC = fuenteC === "manual" ? vig.d_cierre.valor : null;
      manualS = fuenteS === "manual" ? vig.d_siguiente.tiendas : null;
      if (!nota && (fuenteC === "manual" || fuenteS === "manual")) nota = L.filas.find((f) => f.id === vig.id)?.nota ?? null;
    }
    if ((fuenteC === "manual" && manualC === null) || (fuenteS === "manual" && manualS === null)) return conflicto(MENSAJES.valor_manual_requerido, "valor_manual_requerido", 400);
    if ((fuenteC === "manual" || fuenteS === "manual") && (nota ?? "").length < MIN_NOTA_MESA) return conflicto(MENSAJES.nota_requerida, "nota_requerida", 400);

    const gmlSet = new Set(L.gmlIds);
    const v2 = L.filasV2 ? vector2Lamina(L.filasV2, gmlSet, ctx.anio) : null;
    const aperturas = aperturasDeLamina(ctx.tiendas.aperturas, L.filasV2 ? v2 : null);
    const cifras = cifrasLamina({ valores: L.valores, ajustes, vector2: L.filasV2 ? v2 : null, luis: L.luis, aperturas, tiendasActuales: tp });
    if (modo === "aprobacion") {
      const distintas = fuentesDistintas(cifras, (cuerpo as AprobarCuerpo).visto);
      if (distintas.length > 0) {
        return conflicto(MENSAJES.fuentes_cambiaron, "fuentes_cambiaron", 409, {
          actuales: {
            cierre: { claudio: cifras.cierre.claudio, vector2: cifras.cierre.vector2, luis: cifras.cierre.luis },
            siguiente: { claudio: cifras.siguiente.claudio, vector2: cifras.siguiente.vector2, luis: cifras.siguiente.luis },
            aperturas: Object.fromEntries(cifras.aperturas.map((x) => [x.tienda_id, x.vector2])),
          },
          distintas,
        });
      }
    }
    if ((fuenteC === "luis" || fuenteS === "luis") && L.luis && !L.luis.elegible) {
      return conflicto(MENSAJES.luis_no_elegible(L.luis.laminas_del_grupo.filter((x) => x !== id).join(", ")), "luis_no_elegible");
    }
    const valorC = cifraDeFuente(cifras.cierre, fuenteC, manualC);
    const valorS = cifraDeFuente(cifras.siguiente, fuenteS, manualS);
    if (valorC === null || valorS === null) return conflicto(MENSAJES.fuente_requerida(ctx.texto), "fuente_requerida", 400);
    const sinCifra = cifras.aperturas.find((x) => x.final === null);
    if (sinCifra) return conflicto(MENSAJES.apertura_requerida({ ...ctx.texto, apertura: `${sinCifra.codigo} ${sinCifra.nombre}` }), "apertura_requerida", 400, { tienda_id: sinCifra.tienda_id });

    // Mix (§5.5): debe sumar 100 ± 0,05.
    const venta = await ventaPorAgrupacion(ctx, L.gmlIds);
    if (venta.respuesta) return venta;
    const ventaLamina = new Map<string, VentaTrienal>();
    const ventaPorGmlMap = new Map<string, Map<string, VentaTrienal>>();
    for (const g of L.gmlIds) {
      const porAm = new Map<string, VentaTrienal>();
      for (const [am, v] of Object.entries(venta.data[g] ?? {})) {
        porAm.set(am, v);
        const t = ventaLamina.get(am) ?? [0, 0, 0];
        ventaLamina.set(am, [t[0] + v[0], t[1] + v[1], t[2] + v[2]]);
      }
      ventaPorGmlMap.set(g, porAm);
    }
    const ef = mixEfectivo(mixBase(ventaLamina, amIds), mix);
    if (!ef.valido) {
      const fij = Object.values(mix).reduce((s, x) => s + x, 0);
      return conflicto(MENSAJES.mix_invalido(ef.suma, fij), "mix_invalido", 400, { suma: Math.round(ef.suma * 10) / 10, fijadas: Math.round(fij * 10) / 10 });
    }
    const porGml = mixPorGml(ventaPorGmlMap, amIds, mix);
    const aperturasTotal = totalAperturas(cifras.aperturas);
    const prototipo = L.corrida.origen === "prototipo";
    const foto = fotoAprobacion({
      valores: L.valores,
      ajustes,
      aperturas,
      tiendasActuales: tp,
      bloques: ctx.tiendas.bloquesEscritura,
      gmlIds: L.gmlIds,
      mixEfectivo: ef.mix,
      mixPorGml: porGml,
      pesosAnteriores: prototipo ? (L.foto?.pesos_gml ?? null) : null,
      aperturasPorGml: L.filasV2 ? aperturasPorGml(L.filasV2, ctx.anio) : new Map(),
      eqmixEfectivo: Object.keys(eqmix).length > 0 ? new Map(Object.entries(eqmix)) : null,
      fuentes: { cierre: cifras.cierre, siguiente: cifras.siguiente },
      corrida: { k_prima: kDe(L.corrida), huella: L.corrida.huella },
    });
    registro = {
      ...base,
      tipo: "aprobacion",
      nota,
      d_cierre: { fuente: fuenteC, valor: valorC },
      d_siguiente: { fuente: fuenteS, tiendas: valorS, aperturas: aperturasTotal, valor: valorS + aperturasTotal },
      foto,
    };
  }
  // E1c (R-P4): aprobar una lámina cuyos ajustes se guardaron con otra composición exige confirmarlo.
  if (modo === "aprobacion" && !(cuerpo as AprobarCuerpo).confirmo_composicion && ajustesOtraComposicion(L.versiones, L.gmlIds))
    return conflicto(MENSAJES.composicion_sin_confirmar, "composicion_sin_confirmar");
  // E1c (R-C8): aprobar o guardar ajustes de una «Otras» toma el candado de la mesa (no mientras catálogo, importación o «Darle lámina propia»
  // cambian su composición).
  const registrar = () => registrarDecision(db(), registro);
  let g: Awaited<ReturnType<typeof registrarDecision>>;
  if (L.lamina.es_otras) {
    if (candadoTomado(ctx.anio)) return ocupado();
    const conCandado = await conCandadoMesa(ctx.anio, async () => listo(await registrar()));
    if (conCandado.respuesta) return conCandado;
    g = conCandado.data;
  } else g = await registrar();
  if (g.error) return fallaBase(g.error, "registrar la decisión");
  if (!g.data) return fallaInterna("registrar la decisión");
  if (typeof g.data.codigo === "string") return mapearCodigoRegistro(g.data, ctx);
  const despues = await cargarLamina(ctx, id, { proyeccion: cuerpo.proyeccion_id });
  if (despues.respuesta) return despues;
  return detalleDe(despues.data, false);
}

export const guardarAjustes = (id: string, cuerpo: AjustesCuerpo, actor: ActorMesa) => decidir(id, cuerpo, cuerpo.modo === "reaprobar" ? "reaprobar" : "ajustes", actor);
export const aprobarLamina = (id: string, cuerpo: AprobarCuerpo, actor: ActorMesa) => decidir(id, cuerpo, "aprobacion", actor);

export async function retirarAprobacion(id: string, cuerpo: RetirarCuerpo, actor: ActorMesa): Promise<Salida<LaminaDetalleApi>> {
  const r = await leerCtx(cuerpo.anio, { fresco: true });
  if (r.respuesta) return r;
  const ctx = r.data;
  if (ctx.soloLectura) return conflicto(MENSAJES.anio_solo_lectura(ctx.texto), "anio_solo_lectura");
  const nota = cuerpo.nota ?? "";
  if (nota.length < MIN_NOTA_MESA) return conflicto(MENSAJES.nota_requerida, "nota_requerida", 400);
  const g = await registrarDecision(db(), { lamina_id: id, anio: ctx.anio, version_vista: cuerpo.version_vista, tipo: "retiro", nota, perfil_id: actor.id, usuario_nombre: actor.nombre, rol: actor.rol });
  if (g.error) return fallaBase(g.error, "retirar la aprobación");
  if (!g.data) return fallaInterna("registrar la decisión");
  if (typeof g.data.codigo === "string") return mapearCodigoRegistro(g.data, ctx);
  const despues = await cargarLamina(ctx, id, {});
  if (despues.respuesta) return despues;
  return detalleDe(despues.data, false);
}

// ─── Versiones, estado y edición ───

export async function leerVersiones(id: string, q: { anio?: number }): Promise<Salida<VersionesLaminaApi>> {
  const r = await leerCtx(q.anio);
  if (r.respuesta) return r;
  const d = db();
  const lam = await leerLamina(d, id);
  if (lam.error) return fallaBase(lam.error, "leer la lámina");
  if (!lam.data) return conflicto(MENSAJES.lamina_no_encontrada, "lamina_no_encontrada", 404);
  const filas = await leerVersionesLamina(d, id, r.data.anio);
  if (filas.error) return fallaBase(filas.error, "leer las versiones");
  const versiones = filas.data.map(versionDe);
  return listo({
    lamina_id: id,
    anio: r.data.anio,
    versiones: filas.data.map((f, i) => {
      const v = versiones[i];
      const anterior = versiones[i + 1];
      return {
        id: f.id,
        version: f.version,
        tipo: v.tipo,
        origen: v.origen,
        importada: esImportada(f),
        por: f.usuario_nombre,
        rol: f.rol,
        at: f.created_at,
        fecha_origen: f.fecha_origen,
        nota: f.nota,
        corrida_id: f.corrida_id,
        proyeccion_id: f.proyeccion_id,
        cierre: v.d_cierre,
        siguiente: v.d_siguiente,
        ajustes: { tiendas: Object.keys(v.tiendas.cierre).length + Object.keys(v.tiendas.siguiente).length, mix: Object.keys(v.mix).length, eqmix: Object.keys(v.eqmix).length },
        cambios: anterior ? diferenciasEntreVersiones(anterior, v) : [],
      };
    }),
    escrituras: [], // E2
  });
}

export async function leerEstado(q: EstadoQuery): Promise<Salida<EstadoMesaApi>> {
  const r = await leerCtx(q.anio);
  if (r.respuesta) return r;
  const ctx = r.data;
  const d = db();
  const [estados, laminas] = await Promise.all([leerEstadoLaminas(d, { anio: ctx.anio, lamina_ids: null }), q.grupo ? leerLaminas(d) : Promise.resolve({ data: [] as LaminaDb[], error: null })]);
  if (estados.error) return fallaBase(estados.error, "leer el estado de las láminas");
  if (!estados.data) return fallaInterna("leer el estado de las láminas");
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  const delGrupo = q.grupo ? new Set(laminas.data.filter((l) => ctx.generos.get(l.genero_id)?.grupo === q.grupo).map((l) => l.id)) : null;
  const versiones: Record<string, number> = {};
  for (const e of estados.data) if (!delGrupo || delGrupo.has(e.lamina_id)) versiones[e.lamina_id] = e.ultima.version;
  return listo({ anio: ctx.anio, versiones, corrida_id: ctx.referencia?.id ?? null, k_prima: ctx.referencia ? kDe(ctx.referencia) : null });
}

/**
 * `PATCH /api/mesa/laminas/[id]`: nota, orden y (solo admin) activo.
 *
 * RETIRAR (`activo: false`, H1 de QA): primero se desactivan los vínculos lámina × GML y después la lámina. No es atómico (dos escrituras por
 * PostgREST), por eso ese orden: si falla la segunda, la lámina sigue activa y vacía (se reintenta), nunca retirada con GML atados que el índice
 * único dejaría fuera de «Otras». Los GML con venta irán solos a su «Otras» en la próxima lectura de la mesa.
 *
 * REACTIVAR (`activo: true`): la lámina vuelve y, por cada GML que tuvo, su último vínculo vuelve a activarse si el GML está libre o está en una
 * «Otras» sin aprobación vigente de ningún año (de ahí se saca primero). Los que hoy están en otra lámina se quedan allí y se informan. Un `23505`
 * (título u «Otras» del género ya activos) → `409 lamina_en_uso`.
 */
export async function editarLamina(id: string, cuerpo: EditarLaminaCuerpo, actor: ActorMesa): Promise<Salida<LaminaEditadaApi>> {
  if (cuerpo.activo !== undefined && !esAdmin(actor.rol)) return conflicto(MENSAJES.solo_admin_activo, "solo_admin", 403);
  const d = db();
  const previa = await leerLamina(d, id);
  if (previa.error) return fallaBase(previa.error, "leer la lámina");
  if (!previa.data) return conflicto(MENSAJES.lamina_no_encontrada, "lamina_no_encontrada", 404);
  const cambio: { nota?: string | null; orden?: number | null; activo?: boolean } = {};
  if (cuerpo.nota !== undefined) cambio.nota = cuerpo.nota === null || cuerpo.nota === "" ? null : cuerpo.nota;
  if (cuerpo.orden !== undefined) cambio.orden = cuerpo.orden;
  if (cuerpo.activo !== undefined) cambio.activo = cuerpo.activo;
  const retira = cuerpo.activo === false;
  const reactiva = cuerpo.activo === true && !previa.data.activo;

  let desvinculados: number | undefined;
  if (retira) {
    const propios = await leerVinculos(d, [id]);
    if (propios.error) return fallaBase(propios.error, "leer los GML de la lámina");
    const r = await cambiarActivoVinculos(d, propios.data.map((v) => v.id), false);
    if (r.error) return fallaBase(r.error, "desvincular los GML de la lámina");
    desvinculados = r.data;
  }
  const r = await actualizarLamina(d, id, cambio);
  if (r.error?.code === "23505") return conflicto(MENSAJES.lamina_en_uso, "lamina_en_uso");
  if (r.error) return fallaBase(r.error, "editar la lámina");
  if (!r.data) return conflicto(MENSAJES.lamina_no_encontrada, "lamina_no_encontrada", 404);
  const base: LaminaEditadaApi = { id: r.data.id, nota: r.data.nota, orden: r.data.orden, activo: r.data.activo };
  if (desvinculados !== undefined) base.gml_desvinculados = desvinculados;
  if (!reactiva) return listo(base);
  const rest = await restaurarVinculos(d, id);
  if (rest.respuesta) return rest;
  return listo({ ...base, gml_restaurados: rest.data.restaurados, gml_en_otra_lamina: rest.data.enOtra });
}

/** Al reactivar una lámina: vuelve el último vínculo de cada GML que tuvo, si el GML está libre o en una «Otras» sin aprobación vigente. */
async function restaurarVinculos(d: Db, id: string): Promise<Salida<{ restaurados: number; enOtra: string[] }>> {
  const [inactivos, activos, laminas] = await Promise.all([leerVinculosInactivos(d, id), leerVinculos(d), leerLaminas(d)]);
  if (inactivos.error) return fallaBase(inactivos.error, "leer los GML que tuvo la lámina");
  if (activos.error) return fallaBase(activos.error, "leer los GML de las láminas");
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  const ultimo = new Map<string, string>();
  for (const v of inactivos.data) if (!ultimo.has(v.gml_id)) ultimo.set(v.gml_id, v.id);
  const lam = new Map(laminas.data.map((l) => [l.id, l]));
  const activoDe = new Map(activos.data.filter((v) => lam.get(v.lamina_id)?.activo).map((v) => [v.gml_id, v]));
  const otrasOcupadas = [...new Set([...activoDe.values()].filter((v) => ultimo.has(v.gml_id) && lam.get(v.lamina_id)?.es_otras).map((v) => v.lamina_id))];
  const dec = await leerDecisionesDeLaminas(d, otrasOcupadas);
  if (dec.error) return fallaBase(dec.error, "leer las decisiones de las «Otras»");
  const aprobadas = laminasConAprobacionVigente(dec.data);
  const sacar: string[] = [];
  const volver: string[] = [];
  const enOtra: string[] = [];
  for (const [gml, vinculoId] of ultimo) {
    const actual = activoDe.get(gml);
    if (actual && actual.lamina_id === id) continue;
    if (actual && !(lam.get(actual.lamina_id)?.es_otras && !aprobadas.has(actual.lamina_id))) {
      enOtra.push(gml);
      continue;
    }
    // Vínculo activo en una lámina retirada (dato viejo) o en una «Otras» libre: se desactiva antes de reactivar el propio (índice único).
    const viejo = actual ?? activos.data.find((v) => v.gml_id === gml);
    if (viejo) sacar.push(viejo.id);
    volver.push(vinculoId);
  }
  const s1 = await cambiarActivoVinculos(d, sacar, false);
  if (s1.error) return fallaBase(s1.error, "sacar los GML de «Otras líneas menores»");
  const s2 = await cambiarActivoVinculos(d, volver, true);
  if (s2.error) return fallaBase(s2.error, "devolver los GML a la lámina");
  return listo({ restaurados: s2.data, enOtra: enOtra.sort() });
}

