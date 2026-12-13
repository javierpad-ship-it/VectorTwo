import { createHash } from "node:crypto";
import type { RolPlanificacion } from "@/lib/auth/roles";
import type { PostgrestError } from "@supabase/supabase-js";
import { errorConDetalle } from "@/lib/api/respuestas";
import { leerCargasPublicadas } from "@/lib/curvas/consultas";
import { huellaCargas } from "@/lib/curvas/huellas";
import { CacheDireccion } from "@/lib/direccion/cache";
import { leerHuella } from "@/lib/direccion/consultas";
import { leerMaestros, type MaestrosDireccion } from "@/lib/direccion/contexto";
import { PLAZO_COLA_VENTA_MS, respuestaColaLlena, semaforoVenta } from "@/lib/direccion/semaforo";
import { leerFilasConAnios, leerTiendasSeguimiento, listarProyeccionesDb, type ProyeccionDb } from "@/lib/proyeccion/consultas";
import { UNOS } from "@/lib/proyeccion/nino";
import { falla, fallaDb, fallaMensaje, listo, parametrosDe, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import type { Json } from "@/lib/supabase/database.types";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { hoyLima } from "@/lib/tiendas/estado";
import { asegurarFotoReferencia, leerFotoReferencia, leerRevision, rolDeEvento } from "@/lib/proyeccion/viva";
import { mesesDe } from "@/lib/proyeccion/comparar";
import { enTrabajoPorDefecto, proyeccionQueUsaComprasDeLista } from "@/lib/proyeccion/viva-reglas";
import { agregarNodos, conPlanVivo, planVivoPorNodo, porAgrupacion, porMes, porTienda, resumenDe, sensibilidadDe, type ContextoArbol, type FilaVivo } from "./arbol";
import { avisosSeguimiento } from "./avisos";
import { insertarRevision, leerHistorialRevisiones, leerRevisionesDeVentana, leerVentaSeguimiento, type FiltroNodoRevision, type RevisionDb } from "./consultas";
import { enlaceAjustar, motivoSinEnlaceAjustar } from "./enlaces";
import type { DetalleQuery, RevisarCuerpo, RevisionesQuery, SeguimientoQuery } from "./esquemas";
import { armarFilas, rangosDeVentana, tiendasComparables, tiendasPropias, type FilaSeguimiento } from "./filas";
import {
  ancestrosDe,
  claveDeNodo,
  MAX_REVISIONES,
  mesTexto,
  nodoDeClave,
  notaSuficiente,
  parametrosApi,
  referenciaElegible,
  revisionVigente,
  ventanaSeguimiento,
  VERSION_SEGUIMIENTO,
} from "./reglas";
import type {
  Ambito,
  CatalogoNodos,
  CifrasSeguimiento,
  DetalleGmlApi,
  DiagnosticoRevisable,
  FilaPlan,
  FotoRevisionApi,
  NodoSeguimientoApi,
  OpcionesSeguimientoApi,
  ParamsVentaSeguimientoSql,
  ReferenciaPlan,
  ReferenciaSeguimientoApi,
  ResumenSeguimientoApi,
  RevisarRespuestaApi,
  RevisionApi,
  RevisionBreveApi,
  SeguimientoApi,
  TiendaPlan,
  TipoSegmento,
  VentaSeguimiento,
} from "./tipos-api";

/**
 * Servicio del seguimiento mensual (ficha 07i, §3.3). Los handlers validan y llaman aquí; aquí se abre `supabaseAdmin()` y se llama a las reglas puras
 * (`reglas.ts`, `ritmo.ts`, `filas.ts`, `arbol.ts`), que no se reimplementan.
 *
 * Cachés (§3.4, `CacheDireccion`): el plan de la referencia por `(id, huella_proyeccion)`, la venta por contenido (rangos, huella de las cargas de los dos
 * rangos, huella de maestros, tiendas mismas comparables o detalle, GML) y el árbol sin revisiones. Las revisiones nunca se cachean. Las lecturas de
 * `venta_seguimiento` piden turno en el MISMO semáforo de M14 (`semaforoVenta`).
 */

const db = (): Db => supabaseAdmin();

// ─── Mensajes (§3.5) ───

export const MENSAJE_SIN_MES = "Todavía no hay meses publicados en Venta y stock.";
export const MENSAJE_SIN_REFERENCIA = "Todavía no hay una proyección cerrada que use Compras: el seguimiento compara la venta con un plan cerrado.";
export const MENSAJE_REFERENCIA_NO_ENCONTRADA = "La proyección elegida no existe.";
export const mensajeNoElegible = (anio: number): string => `Solo se compara con una proyección cerrada de ${anio} que tenga meses publicados después de su corte.`;
export const MENSAJE_SEGMENTO_NO_ENCONTRADO = "Esa tienda no tiene filas propias en el plan elegido.";
export const MENSAJE_NODO_NO_ENCONTRADO = "Esa línea o grupo no está en el plan elegido.";
export const MENSAJE_NO_ES_POR_DEFECTO = "Solo se revisan las alertas del plan que usa Compras.";
export const mensajeAnioTerminado = (anio: number): string => `El año ${anio} ya terminó: el seguimiento queda como consulta y no pide revisiones.`;
export const MENSAJE_DATOS_CAMBIADOS = "Se publicó venta nueva mientras mirabas: vuelve a cargar.";
export const MENSAJE_SIN_ALERTA = "Esta línea ya no está fuera del margen: no hace falta revisarla.";
export const mensajeSinEnTrabajo = (anio: number): string =>
  `No hay una proyección en trabajo de ${anio}: crea una copia de la cerrada en Proyección para ajustar el plan, o confirma el plan con una nota.`;
export const MENSAJE_NOTA_CORTA_SERVICIO = "Para confirmar el plan escribe por qué (10 caracteres o más).";
const MENSAJE_PLAN_NO_LEIDO = "No se pudo leer el plan elegido. Vuelve a intentarlo.";

// ─── Cachés ───

type ArbolCacheado = {
  nodos: NodoSeguimientoApi[];
  sensibilidad: SeguimientoApi["sensibilidad"];
  fueraDelPlan: { real: number; tiendas: number };
  excluidas: { filas: number; anual: number; real: number };
  descuadre: { filas: number; u: number };
};

const cachePlan = new CacheDireccion<ReferenciaPlan>();
const cacheVenta = new CacheDireccion<VentaSeguimiento>();
const cacheNodos = new CacheDireccion<ArbolCacheado>();
/** 07k E2a: las filas de la viva para el plan vivo, por `vivo|id|revision|updated_at|año` (la guardia sube la revisión en cada escritura de la viva). */
const cacheVivo = new CacheDireccion<FilaVivo[]>();
/**
 * §3.4, tablero: `referencia | huella de las cargas de la ventana | hasta_ventana | huella de maestros` → la clave del árbol por defecto en «red». Lo
 * escribe cada lectura de ese árbol; `resumenParaTablero` lo usa para mirar la caché sin leer el plan ni la venta (el árbol caduca con su TTL).
 */
const registroPorDefecto = new Map<string, string>();

/** Solo para pruebas. */
export function vaciarCachesSeguimiento(): void {
  cachePlan.vaciar();
  cacheVenta.vaciar();
  cacheNodos.vaciar();
  cacheVivo.vaciar();
  registroPorDefecto.clear();
}

const md5 = (texto: string): string => createHash("md5").update(texto).digest("hex");

/** Marca de «la cola no dejó entrar a tiempo» (no es un error de la base). */
const COLA_LLENA = { cola_llena: true } as const;
type ColaLlena = typeof COLA_LLENA;
const esColaLlena = (e: unknown): e is ColaLlena => e === COLA_LLENA;

// ─── Contexto: proyecciones, meses publicados, maestros ───

type Contexto = {
  proyecciones: ProyeccionDb[];
  cargas: Record<string, string>;
  publicados: Set<string>;
  /** `k'` o `null` si no hay meses publicados (terminados en Lima). */
  kPrima: string | null;
  usaCompras: ProyeccionDb | null;
  maestros: MaestrosDireccion;
};

/** `fresco`: los maestros sin la caché de la época (REND 1, R4): lo usa `revisar`, que guarda cifras en la foto de la revisión. */
async function leerContexto(d: Db, o: { fresco?: boolean } = {}): Promise<Salida<Contexto>> {
  const [lista, cargas, maestros] = await Promise.all([listarProyeccionesDb(d), leerCargasPublicadas(d), leerMaestros(d, { fresco: o.fresco })]);
  if (lista.error) return fallaDb(lista.error, "seguimiento: leer las proyecciones");
  if (cargas.error) return fallaDb(cargas.error, "seguimiento: leer los meses publicados");
  if (maestros.respuesta) return falla(maestros.respuesta);
  const proyecciones = lista.data.filter((p) => p.activo !== false);
  const elegida = proyeccionQueUsaComprasDeLista(proyecciones, Object.keys(cargas.data), hoyLima());
  const ultimoPublicado = elegida.ultimoPublicado;
  let usaCompras = elegida.usaCompras;
  // 07k §3.5: con viva, la referencia por defecto es la foto de referencia de `(año de la viva, k')`; si todavía no existe, la viva (R6: no cambió
  // desde entonces; la revisión se ata a la foto al guardarse).
  if (usaCompras?.es_viva === true && ultimoPublicado !== null) {
    const foto = await leerFotoReferencia(d, usaCompras.anio_en_curso, ultimoPublicado);
    if (foto.respuesta) return falla(foto.respuesta);
    if (foto.data) usaCompras = proyecciones.find((p) => p.id === foto.data?.id) ?? foto.data;
  }
  return listo({ proyecciones, cargas: cargas.data, publicados: new Set(Object.keys(cargas.data)), kPrima: ultimoPublicado, usaCompras, maestros: maestros.data });
}

const kDe = (p: ProyeccionDb): number => Number(p.hasta_periodo.slice(5, 7));
const estadoRef = (p: ProyeccionDb): "cerrada" | "archivada" => (p.estado === "archivada" ? "archivada" : "cerrada");

/** La que «Ajustar» abre (M4; 07k R13): la viva si es de ese año; sin viva, la en trabajo más reciente del año. `null` si ninguna. */
function enTrabajoDe(ctx: Contexto, anio: number): ProyeccionDb | null {
  return enTrabajoPorDefecto(ctx.proyecciones, anio);
}

const esElegible = (p: ProyeccionDb, ctx: Contexto & { kPrima: string }): boolean =>
  referenciaElegible({ estado: p.estado, cerrada_at: p.cerrada_at, foto_motivo: p.foto_motivo, activo: p.activo, anio: p.anio_en_curso, hastaPeriodo: p.hasta_periodo }, { anioDefecto: ctx.usaCompras?.anio_en_curso ?? null, kPrima: ctx.kPrima });

// ─── Referencia y ventana ───

type Ventana = ReturnType<typeof ventanaSeguimiento>;

type Referencia = {
  p: ProyeccionDb;
  esPorDefecto: boolean;
  anio: number;
  k: number;
  kPrima: string;
  ventana: Ventana;
  /** `huellaCargas` de las cargas de los meses de la ventana (la que guarda cada revisión). */
  huellaVentana: string;
  rangos: ReturnType<typeof rangosDeVentana>;
};

function armarReferencia(p: ProyeccionDb, ctx: Pick<Contexto, "cargas" | "publicados" | "usaCompras"> & { kPrima: string }): Referencia {
  const anio = p.anio_en_curso;
  const k = kDe(p);
  const ventana = ventanaSeguimiento({ anio, k, kPrima: ctx.kPrima, publicados: ctx.publicados });
  const cargasVentana: Record<string, string> = {};
  for (const m of ventana.meses) cargasVentana[m] = ctx.cargas[m];
  return { p, esPorDefecto: p.id === ctx.usaCompras?.id, anio, k, kPrima: ctx.kPrima, ventana, huellaVentana: huellaCargas(cargasVentana), rangos: rangosDeVentana(anio, ventana.mesesIdx) };
}

const conKPrima = (ctx: Contexto): (Contexto & { kPrima: string }) | null => (ctx.kPrima === null ? null : (ctx as Contexto & { kPrima: string }));

/** §3.3: ausente = la por defecto (`409 sin_referencia` si no hay); otra = `404` si no existe y `409 referencia_no_elegible` si no cumple. */
function resolverReferencia(ctx: Contexto, pedida: string | undefined): Salida<Referencia> {
  const c = conKPrima(ctx);
  if (c === null) return fallaMensaje(MENSAJE_SIN_MES, 409, "sin_mes");
  if (pedida === undefined || pedida === c.usaCompras?.id) {
    if (!c.usaCompras) return fallaMensaje(MENSAJE_SIN_REFERENCIA, 409, "sin_referencia");
    return listo(armarReferencia(c.usaCompras, c));
  }
  const p = c.proyecciones.find((x) => x.id === pedida);
  if (!p) return fallaMensaje(MENSAJE_REFERENCIA_NO_ENCONTRADA, 404, "referencia_no_encontrada");
  if (!esElegible(p, c)) return fallaMensaje(mensajeNoElegible(c.usaCompras?.anio_en_curso ?? Number(c.kPrima.slice(0, 4))), 409, "referencia_no_elegible");
  return listo(armarReferencia(p, c));
}

function referenciaApi(r: Referencia): ReferenciaSeguimientoApi {
  return {
    id: r.p.id,
    nombre: r.p.nombre,
    estado: estadoRef(r.p),
    anio: r.anio,
    hasta_periodo: r.p.hasta_periodo.slice(0, 7),
    k: r.k,
    cerrada_at: r.p.cerrada_at ?? "",
    cerrada_por_nombre: r.p.cerrada_por_nombre,
    usa_compras: r.esPorDefecto,
    es_por_defecto: r.esPorDefecto,
    es_viva: r.p.es_viva === true,
    foto_motivo: r.p.foto_motivo,
    foto_tomada_at: r.p.foto_tomada_at,
  };
}

// ─── Plan de la referencia (caché por huella) ───

const lista = <T>(v: Json | null | undefined): T[] | null => (Array.isArray(v) ? (v as unknown as T[]) : null);

async function cargarPlan(d: Db, r: Referencia): Promise<Salida<{ plan: ReferenciaPlan; clave: string }>> {
  const huella = await leerHuella(d, r.p.id);
  if (huella.error) return fallaDb(huella.error, "seguimiento: leer la huella de la referencia");
  if (huella.data === null) return fallaMensaje(MENSAJE_REFERENCIA_NO_ENCONTRADA, 404, "referencia_no_encontrada");
  const clave = `plan|${r.p.id}|${huella.data}|v${VERSION_SEGUIMIENTO}`;
  const leido = await cachePlan.obtener<PostgrestError>(
    clave,
    async () => {
      const [filas, tiendas] = await Promise.all([
        leerFilasConAnios(d, r.p.id, { columnas: "seguimiento", soloAnio: r.anio, soloActivas: true }),
        leerTiendasSeguimiento(d, r.p.id, r.anio),
      ]);
      if (filas.error) return { data: null, error: filas.error };
      if (tiendas.error) return { data: null, error: tiendas.error };
      const parametros = parametrosDe(r.p.parametros);
      const filasPlan: FilaPlan[] = [];
      for (const f of filas.data) {
        if (f.activo === false) continue;
        // El registro ACTIVO de `Y` (la lectura ya filtra el año; `unique (fila_id, anio)`).
        const a = f.proyeccion_fila_anios.find((x) => x.anio === r.anio && x.activo !== false);
        if (!a) continue;
        const curva = lista<number>(f.curva);
        const factores = f.factores_mes as unknown as Record<string, number[]> | null;
        const phi = factores?.[String(r.anio)];
        filasPlan.push({
          id: f.id,
          clave: f.clave,
          tienda_id: f.tienda_id,
          gml_id: f.gml_id,
          equivalencia_id: f.equivalencia_id,
          agrupacion_marca_id: f.agrupacion_marca_id,
          curva: curva ? curva.map(Number) : null,
          phi: Array.isArray(phi) && phi.length === 12 ? phi.map(Number) : [...UNOS],
          registro: {
            bloque: a.bloque,
            subbloque: a.subbloque,
            vendido: a.vendido,
            propuesto: a.propuesto,
            decidido: a.decidido,
            metodo: a.metodo,
            meses: lista<number>(a.meses)?.map(Number) ?? null,
            origen_meses: lista<string>(a.origen_meses),
          },
        });
      }
      const tiendasPlan: TiendaPlan[] = tiendas.data
        .filter((t) => t.activo !== false && t.anio === r.anio)
        .map((t) => ({ tienda_id: t.tienda_id, bloque: t.bloque, subbloque: t.subbloque, fecha_usada: t.fecha_usada, rampa: (lista<number>(t.rampa) ?? [1]).map(Number) }));
      const bloques = parametros.bloques[r.anio] ?? { mismas: [], nuevas: [], cierres: [], fuera: [] };
      const plan: ReferenciaPlan = { id: r.p.id, anio: r.anio, k: r.k, umbralAvance: parametros.umbral_avance, bloques, filas: filasPlan, tiendas: tiendasPlan };
      return { data: plan, error: null };
    },
    // Si la referencia cambió mientras se leía (la reparación de la decisión 149), el plan se usa pero no se guarda.
    { vigente: async () => (await leerHuella(d, r.p.id)).data === huella.data }
  );
  if (leido.error) return fallaDb(leido.error, "seguimiento: leer el plan de la referencia");
  if (!leido.data) return fallaMensaje(MENSAJE_PLAN_NO_LEIDO, 500);
  return listo({ plan: leido.data, clave });
}

// ─── Venta de la ventana (caché por contenido + semáforo compartido) ───

async function cargarVenta(d: Db, r: Referencia, ctx: Contexto, o: { tiendasMismas: string[] | null; gmlIds: string[] | null; porMes: boolean }): Promise<Salida<{ venta: VentaSeguimiento; clave: string }>> {
  const rangos = r.rangos;
  if (rangos === null) return listo({ venta: { cargas: {}, claves: [], grupos: [], u: [] }, clave: "venta|vacia" });
  const meses = [...r.ventana.meses, ...r.ventana.mesesIdx.map((m) => mesTexto(r.anio - 1, m))];
  const cargas: Record<string, string> = {};
  for (const m of meses) if (ctx.cargas[m] !== undefined) cargas[m] = ctx.cargas[m];
  const params: ParamsVentaSeguimientoSql = {
    proyeccion_id: r.p.id,
    desde: rangos.desde,
    hasta: rangos.hasta,
    desde_ant: rangos.desdeAnt,
    hasta_ant: rangos.hastaAnt,
    gml_ids: o.gmlIds,
    tiendas_mismas: o.tiendasMismas,
    por_mes: o.porMes,
  };
  const grupos = o.tiendasMismas === null ? "detalle" : md5(o.tiendasMismas.join(","));
  const clave = ["venta", r.p.id, `${rangos.desde}..${rangos.hasta}`, huellaCargas(cargas), ctx.maestros.huella, grupos, o.gmlIds?.join(",") ?? "todas", o.porMes ? "mes" : "ventana"].join("|");
  const leida = await cacheVenta.obtener<PostgrestError | ColaLlena>(clave, async () => {
    const x = await semaforoVenta.conPermiso(PLAZO_COLA_VENTA_MS, () => leerVentaSeguimiento(d, params));
    return x.cupo ? x.valor : { data: null, error: COLA_LLENA };
  });
  if (esColaLlena(leida.error)) return falla(respuestaColaLlena());
  if (leida.error) return fallaDb(leida.error, "seguimiento: leer la venta de la ventana");
  if (!leida.data) return fallaMensaje("La venta de la ventana no llegó con la forma esperada. Vuelve a intentarlo.", 500);
  return listo({ venta: leida.data, clave });
}

// ─── Catálogo, comparables y segmentos ───

/** El `linea_id` del catálogo de líneas de un GML (lo que lee Proyección en `linea=`), de los maestros ya leídos; `null` si no está. */
function lineaIdDe(m: MaestrosDireccion, gmlId: string | null): string | null {
  if (gmlId === null) return null;
  return m.nodos.find((n) => n.id === gmlId)?.linea_id ?? null;
}

function catalogoDe(m: MaestrosDireccion): CatalogoNodos {
  return {
    gml: new Map(m.nodos.map((n) => [n.id, { genero_id: n.genero_id, mundo_id: n.mundo_id, linea: n.nombre }])),
    genero: m.tablero.nombres.genero,
    mundo: m.tablero.nombres.mundo,
    agrupacionMarca: m.tablero.nombres.agrupacionMarca,
  };
}

type Segmento = { clave: "red" | "mismas" | string; nombre: string; tipo: TipoSegmento };

/** Red, mismas y una por tienda con filas propias de la referencia («R511 · nueva», «· cierra»), por código. */
function segmentosDe(plan: ReferenciaPlan, ctx: Contexto): { segmentos: Segmento[]; propias: Map<string, "nueva" | "cierre"> } {
  const propias = new Map<string, "nueva" | "cierre">();
  const cierres = new Set([...plan.bloques.cierres.map((t) => t.tienda_id), ...plan.tiendas.filter((t) => t.bloque === "cierres").map((t) => t.tienda_id)]);
  for (const t of tiendasPropias(plan)) propias.set(t, cierres.has(t) ? "cierre" : "nueva");
  const codigoDe = (id: string): string =>
    ctx.maestros.tablero.tiendas.get(id)?.codigo ?? [...plan.bloques.nuevas, ...plan.bloques.cierres, ...plan.bloques.fuera].find((t) => t.tienda_id === id)?.codigo ?? id.slice(0, 8);
  const porTiendaSeg = [...propias]
    .map(([id, tipo]): Segmento => ({ clave: id, nombre: `${codigoDe(id)} · ${tipo === "cierre" ? "cierra" : "nueva"}`, tipo }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || (a.clave < b.clave ? -1 : 1));
  return { segmentos: [{ clave: "red", nombre: "Red", tipo: "red" }, { clave: "mismas", nombre: "Mismas tiendas", tipo: "mismas" }, ...porTiendaSeg], propias };
}

function comparablesDe(r: Referencia, ctx: Contexto): Set<string> {
  if (r.rangos === null) return new Set();
  return tiendasComparables(ctx.maestros.tiendas, { desdeAnt: r.rangos.desdeAnt, hasta: r.rangos.ultimoDia });
}

const contextoArbol = (r: Referencia, segmentos: readonly Segmento[]): ContextoArbol => ({
  esPorDefecto: r.esPorDefecto,
  anioTerminado: r.ventana.anioTerminado,
  segmentos: segmentos.filter((s) => s.clave !== "red").map((s) => ({ clave: s.clave, nombre: s.nombre })),
});

function descuadreDe(filas: readonly FilaSeguimiento[]): { filas: number; u: number } {
  let n = 0;
  let u = 0;
  for (const f of filas) {
    const d = Math.abs(f.anualVigente - f.planAnual);
    if (d > 0) {
      n += 1;
      u += d;
    }
  }
  return { filas: n, u };
}

// ─── El árbol (caché sin revisiones) ───

type Calculo = {
  r: Referencia;
  plan: ReferenciaPlan;
  segmentos: Segmento[];
  propias: Map<string, "nueva" | "cierre">;
  comparables: Set<string>;
  arbol: ArbolCacheado;
};

async function calcularArbol(d: Db, ctx: Contexto, r: Referencia, segmento: string): Promise<Salida<Calculo>> {
  const planR = await cargarPlan(d, r);
  if (planR.respuesta) return falla(planR.respuesta);
  const { plan, clave: clavePlan } = planR.data;
  const { segmentos, propias } = segmentosDe(plan, ctx);
  if (!segmentos.some((s) => s.clave === segmento)) return fallaMensaje(MENSAJE_SEGMENTO_NO_ENCONTRADO, 404, "segmento_no_encontrado");
  const comparables = comparablesDe(r, ctx);
  const mismasComparables = plan.bloques.mismas
    .map((t) => t.tienda_id)
    .filter((t) => comparables.has(t))
    .sort();
  const ventaR = await cargarVenta(d, r, ctx, { tiendasMismas: mismasComparables, gmlIds: null, porMes: false });
  if (ventaR.respuesta) return falla(ventaR.respuesta);
  const claveNodos = ["nodos", clavePlan, ventaR.data.clave, segmento, `d${r.esPorDefecto ? 1 : 0}`, `t${r.ventana.anioTerminado ? 1 : 0}`, md5([...comparables].sort().join(","))].join("|");
  const leido = await cacheNodos.obtener<never>(claveNodos, async () => {
    const armado = armarFilas({ referencia: plan, venta: ventaR.data.venta, ventana: r.ventana, comparables });
    const nodos = agregarNodos(armado.filas, catalogoDe(ctx.maestros), segmento, contextoArbol(r, segmentos));
    const delSegmento = segmento === "red" ? armado.filas : armado.filas.filter((f) => (segmento === "mismas" ? f.segmento === "mismas" : f.segmento === segmento));
    return {
      data: { nodos, sensibilidad: sensibilidadDe(nodos), fueraDelPlan: armado.fueraDelPlan, excluidas: armado.excluidas, descuadre: descuadreDe(delSegmento) },
      error: null,
    };
  });
  if (!leido.data) return fallaMensaje(MENSAJE_PLAN_NO_LEIDO, 500);
  if (r.esPorDefecto && segmento === "red") registroPorDefecto.set(prefijoPorDefecto(r.p.id, r.huellaVentana, r.ventana.hastaVentana, ctx.maestros.huella), claveNodos);
  return listo({ r, plan, segmentos, propias, comparables, arbol: leido.data });
}

const prefijoPorDefecto = (id: string, huellaVentana: string, hastaVentana: string | null, huellaMaestros: string): string => `${id}|${huellaVentana}|${hastaVentana ?? "-"}|${huellaMaestros}`;

// ─── 07k E2a: plan vivo (§12.3.6) ───

/**
 * `ambito|clave` → plan vivo del segmento, o `null` si no aplica: la referencia es la viva, la viva es de otro año o no hay viva. La lectura de la viva
 * (solo el año de la referencia, columnas mínimas) se cachea por `vivo|id|revision|updated_at|año`; la suma por nodo se hace en cada pedido.
 */
async function planVivoDe(d: Db, ctx: Contexto, r: Referencia, segmento: string): Promise<Salida<Map<string, number> | null>> {
  const viva = ctx.proyecciones.find((p) => p.es_viva === true) ?? null;
  if (!viva || r.p.es_viva === true || r.p.id === viva.id || viva.anio_en_curso !== r.anio) return listo(null);
  const rev = await leerRevision(d, viva.id);
  if (rev.respuesta) return falla(rev.respuesta);
  const clave = `vivo|${viva.id}|${rev.data.revision}|${viva.updated_at}|${r.anio}`;
  const leido = await cacheVivo.obtener<PostgrestError>(clave, async () => {
    const filas = await leerFilasConAnios(d, viva.id, { columnas: "comparar", soloAnio: r.anio, soloActivas: true });
    if (filas.error) return { data: null, error: filas.error };
    const salida: FilaVivo[] = [];
    for (const f of filas.data) {
      if (f.activo === false) continue;
      const a = f.proyeccion_fila_anios.find((x) => x.anio === r.anio && x.activo !== false);
      if (!a) continue;
      salida.push({ gml_id: f.gml_id, segmento: f.tienda_id ?? "mismas", anual: mesesDe(a.meses).reduce((s, m) => s + m, 0) });
    }
    return { data: salida, error: null };
  });
  if (leido.error) return fallaDb(leido.error, "seguimiento: leer la proyección viva");
  if (!leido.data) return fallaMensaje(MENSAJE_PLAN_NO_LEIDO, 500);
  return listo(planVivoPorNodo(leido.data, catalogoDe(ctx.maestros), segmento));
}

// ─── Revisiones (sin caché) ───

type RevisionLeida = {
  fila: RevisionDb;
  proyeccion_id: string;
  ambito: Ambito;
  clave: string;
  hasta_ventana: string;
  huella_cargas: string;
  diagnostico: DiagnosticoRevisable;
  created_at: string;
};

function aLeida(f: RevisionDb): RevisionLeida {
  const ambito = f.ambito as Ambito;
  return {
    fila: f,
    proyeccion_id: f.proyeccion_id,
    ambito,
    clave: claveDeNodo({ ambito, genero_id: f.genero_id, mundo_id: f.mundo_id, gml_id: f.gml_id }),
    hasta_ventana: f.hasta_ventana.slice(0, 7),
    huella_cargas: f.huella_cargas,
    diagnostico: f.diagnostico as DiagnosticoRevisable,
    created_at: f.created_at,
  };
}

const llaveNodo = (ambito: Ambito, clave: string): string => `${ambito}|${clave}`;

/**
 * Une a cada nodo su revisión vigente propia o heredada (§5.5, I7). Solo en «red»: los segmentos no piden revisión [P2]. El nombre del nodo que cubre
 * sale de los nodos pasados y, si no está entre ellos (el detalle pasa solo el GML), del catálogo (`nombreDeNodo`, «H · Urbano»).
 */
function unirRevisiones(nodos: readonly NodoSeguimientoApi[], revisiones: readonly RevisionLeida[], r: Referencia, catalogo?: CatalogoNodos): NodoSeguimientoApi[] {
  if (r.ventana.hastaVentana === null || revisiones.length === 0) return [...nodos];
  const porLlave = new Map(nodos.map((n) => [llaveNodo(n.ambito, n.clave), n]));
  return nodos.map((n) => {
    const v = revisionVigente(revisiones, { referenciaId: r.p.id, ambito: n.ambito, clave: n.clave, diagnostico: n.diagnostico, ancestros: ancestrosDe(n) }, r.ventana.hastaVentana as string, r.huellaVentana);
    if (!v) return n;
    const de = v.heredada ? porLlave.get(llaveNodo(v.revision.ambito, v.revision.clave)) : null;
    const breve: RevisionBreveApi = {
      id: v.revision.fila.id,
      accion: v.revision.fila.accion === "ajustar" ? "ajustar" : "confirmar",
      usuario_nombre: v.revision.fila.usuario_nombre,
      created_at: v.revision.fila.created_at,
      heredada_de: v.heredada
        ? { ambito: v.revision.ambito as "genero" | "genero_mundo", clave: v.revision.clave, nombre: de?.nombre ?? (catalogo ? nombreDeNodo(v.revision.ambito, v.revision.clave, catalogo) : v.revision.clave) }
        : null,
    };
    return { ...n, revision: breve };
  });
}

/** Nombre de un nodo por su clave, con el catálogo de hoy («H · Urbano · Polos»). */
function nombreDeNodo(ambito: Ambito, clave: string, catalogo: CatalogoNodos): string {
  const ids = nodoDeClave(ambito, clave);
  if (ambito === "total") return "Total";
  if (!ids) return clave;
  if (ambito === "genero") return catalogo.genero.get(ids.genero_id ?? "") ?? "—";
  if (ambito === "genero_mundo") return `${catalogo.genero.get(ids.genero_id ?? "") ?? "—"} · ${catalogo.mundo.get(ids.mundo_id ?? "") ?? "—"}`;
  const n = catalogo.gml.get(ids.gml_id ?? "");
  return n ? `${catalogo.genero.get(n.genero_id) ?? "—"} · ${catalogo.mundo.get(n.mundo_id) ?? "—"} · ${n.linea}` : "—";
}

function aRevisionApi(x: RevisionLeida, catalogo: CatalogoNodos, vigente: boolean): RevisionApi {
  const f = x.fila;
  return {
    id: f.id,
    accion: f.accion === "ajustar" ? "ajustar" : "confirmar",
    usuario_nombre: f.usuario_nombre,
    created_at: f.created_at,
    ambito: x.ambito,
    clave: x.clave,
    nombre: nombreDeNodo(x.ambito, x.clave, catalogo),
    hasta_ventana: x.hasta_ventana,
    nota: f.nota,
    diagnostico: x.diagnostico,
    semaforo: f.semaforo === "rojo" ? "rojo" : "ambar",
    foto: f.foto as unknown as FotoRevisionApi,
    vigente,
  };
}

/** `vigente`: la más reciente de SU nodo con la referencia, `hasta_ventana` y huella de hoy (la lista llega de la más reciente a la más antigua). */
function marcarVigentes(revisiones: readonly RevisionLeida[], r: { id: string; hastaVentana: string | null; huellaVentana: string }, catalogo: CatalogoNodos): RevisionApi[] {
  const vistos = new Set<string>();
  return revisiones.map((x) => {
    const llave = llaveNodo(x.ambito, x.clave);
    const deHoy = r.hastaVentana !== null && x.proyeccion_id === r.id && x.hasta_ventana === r.hastaVentana && x.huella_cargas === r.huellaVentana;
    const vigente = deHoy && !vistos.has(llave);
    if (deHoy) vistos.add(llave);
    return aRevisionApi(x, catalogo, vigente);
  });
}

async function revisionesDeVentana(d: Db, r: Referencia): Promise<Salida<RevisionLeida[]>> {
  if (r.ventana.hastaVentana === null) return listo([]);
  const leidas = await leerRevisionesDeVentana(d, r.p.id, `${r.ventana.hastaVentana}-01`);
  if (leidas.error) return fallaDb(leidas.error, "seguimiento: leer las revisiones");
  return listo(leidas.data.map(aLeida));
}

// ─── GET /api/seguimiento/opciones ───

export async function leerOpciones(): Promise<Salida<OpcionesSeguimientoApi>> {
  const ctxR = await leerContexto(db());
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const c = conKPrima(ctxR.data);
  if (c === null) return fallaMensaje(MENSAJE_SIN_MES, 409, "sin_mes");
  const defecto = c.usaCompras;
  const elegibles = c.proyecciones
    .filter((p) => p.id === defecto?.id || esElegible(p, c))
    .map((p) => ({
      id: p.id,
      nombre: p.nombre,
      estado: estadoRef(p),
      hasta_periodo: p.hasta_periodo.slice(0, 7),
      cerrada_at: p.cerrada_at ?? "",
      usa_compras: p.id === defecto?.id,
      // 07k: para que el selector rotule la viva y las fotos (por tipo y fecha).
      es_viva: p.es_viva === true,
      foto_motivo: p.foto_motivo ?? null,
      foto_tomada_at: p.foto_tomada_at ?? null,
    }))
    // Las fotos no tienen `cerrada_at`: se ordenan por cuándo se tomaron.
    .sort((a, b) => {
      const fa = a.cerrada_at || a.foto_tomada_at || "";
      const fb = b.cerrada_at || b.foto_tomada_at || "";
      return Number(b.usa_compras) - Number(a.usa_compras) || (fa < fb ? 1 : fa > fb ? -1 : 0) || (a.id < b.id ? -1 : 1);
    });
  return listo({ k_prima: c.kPrima, por_defecto: defecto ? { proyeccion_id: defecto.id, motivo: "usa_compras" } : null, elegibles });
}

// ─── GET /api/seguimiento ───

function avisosDe(ctx: Contexto, calc: Calculo, nodos: readonly NodoSeguimientoApi[]): SeguimientoApi["avisos"] {
  const { r } = calc;
  const total = nodos.find((n) => n.ambito === "total");
  const cerradas: string[] = [];
  if (r.rangos !== null) {
    const mismas = new Set(calc.plan.bloques.mismas.map((t) => t.tienda_id));
    for (const t of ctx.maestros.tiendas) {
      if (mismas.has(t.id) && t.fecha_cierre !== null && t.fecha_cierre >= r.rangos.desde && t.fecha_cierre <= r.rangos.ultimoDia) cerradas.push(t.codigo);
    }
  }
  return avisosSeguimiento({
    anio: r.anio,
    hastaPeriodo: r.p.hasta_periodo,
    nombreReferencia: r.p.nombre,
    esPorDefecto: r.esPorDefecto,
    meses: r.ventana.meses,
    hueco: r.ventana.hueco,
    faltantes: r.ventana.faltantes,
    anioTerminado: r.ventana.anioTerminado,
    hayEnTrabajo: enTrabajoDe(ctx, r.anio) !== null,
    descuadre: calc.arbol.descuadre,
    sinFilaU: total?.sin_fila_en_plan_u ?? 0,
    cerradasEnVentana: cerradas.sort((a, b) => a.localeCompare(b, "es")),
  });
}

export async function leerSeguimiento(q: SeguimientoQuery): Promise<Salida<SeguimientoApi>> {
  const d = db();
  const ctxR = await leerContexto(d);
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = ctxR.data;
  const refR = resolverReferencia(ctx, q.referencia);
  if (refR.respuesta) return falla(refR.respuesta);
  const calcR = await calcularArbol(d, ctx, refR.data, q.segmento);
  if (calcR.respuesta) return falla(calcR.respuesta);
  const calc = calcR.data;
  const { r, arbol } = calc;
  let nodos = arbol.nodos;
  // REND 1 (§3.2): las revisiones (solo en la red) y el plan vivo a la vez; los errores, en el orden de siempre.
  const [revs, vivo] = await Promise.all([q.segmento === "red" ? revisionesDeVentana(d, r) : Promise.resolve(null), planVivoDe(d, ctx, r, q.segmento)]);
  if (revs !== null) {
    if (revs.respuesta) return falla(revs.respuesta);
    nodos = unirRevisiones(arbol.nodos, revs.data, r, catalogoDe(ctx.maestros));
  }
  if (vivo.respuesta) return falla(vivo.respuesta);
  nodos = conPlanVivo(nodos, vivo.data);
  return listo({
    referencia: referenciaApi(r),
    ventana: { meses: r.ventana.meses, k_prima: r.kPrima, hasta_ventana: r.ventana.hastaVentana, huella_cargas: r.huellaVentana, meses_faltantes: r.ventana.faltantes, anio_terminado: r.ventana.anioTerminado },
    segmento: q.segmento,
    segmentos: calc.segmentos,
    parametros: parametrosApi(),
    sensibilidad: arbol.sensibilidad,
    nodos,
    fuera_del_plan: { real_ventana: arbol.fueraDelPlan.real, tiendas: arbol.fueraDelPlan.tiendas },
    excluidas: { filas_sin_reparto: arbol.excluidas.filas, anual: arbol.excluidas.anual, real_ventana: arbol.excluidas.real },
    resumen: resumenDe(nodos),
    avisos: avisosDe(ctx, calc, nodos),
  });
}

// ─── GET /api/seguimiento/detalle ───

export async function leerDetalle(q: DetalleQuery): Promise<Salida<DetalleGmlApi>> {
  const d = db();
  const ctxR = await leerContexto(d);
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = ctxR.data;
  const refR = resolverReferencia(ctx, q.referencia);
  if (refR.respuesta) return falla(refR.respuesta);
  const r = refR.data;
  // REND 1 (§3.2): si el nodo existe, el plan y la venta del nodo a la vez; si no, solo el plan (la venta no se lee). Los errores salen en el orden
  // de siempre: el del plan, el 404 del segmento, el 404 del nodo y, después, el de la venta.
  const catalogo = catalogoDe(ctx.maestros);
  const gml = q.gml_id;
  const existe = catalogo.gml.has(gml);
  const [planR, ventaR] = await Promise.all([
    cargarPlan(d, r),
    existe ? cargarVenta(d, r, ctx, { tiendasMismas: null, gmlIds: [gml], porMes: true }) : Promise.resolve(null),
  ]);
  if (planR.respuesta) return falla(planR.respuesta);
  const plan = planR.data.plan;
  const { segmentos, propias } = segmentosDe(plan, ctx);
  if (!segmentos.some((s) => s.clave === q.segmento)) return fallaMensaje(MENSAJE_SEGMENTO_NO_ENCONTRADO, 404, "segmento_no_encontrado");
  if (!existe || ventaR === null) return fallaMensaje(MENSAJE_NODO_NO_ENCONTRADO, 404, "nodo_no_encontrado");
  const comparables = comparablesDe(r, ctx);
  if (ventaR.respuesta) return falla(ventaR.respuesta);
  const venta = ventaR.data.venta;
  // El plan entero con `gmlIds`: qué tiendas tienen filas propias se decide con todas las filas, como en la lista (SG16).
  const armado = armarFilas({ referencia: plan, venta, ventana: r.ventana, comparables, gmlIds: new Set([gml]) });
  const nodos = agregarNodos(armado.filas, catalogo, q.segmento, contextoArbol(r, segmentos));
  const base = nodos.find((n) => n.ambito === "gml" && n.clave === gml);
  if (!base) return fallaMensaje(MENSAJE_NODO_NO_ENCONTRADO, 404, "nodo_no_encontrado");

  // Revisiones: las del nodo y las de su GM y género con el diagnóstico que el nodo tiene hoy (las que lo cubren, I7).
  const ancestros = ancestrosDe(base);
  const filtros: FiltroNodoRevision[] = [
    { ambito: "gml", genero_id: null, mundo_id: null, gml_id: gml },
    ...ancestros.map((a): FiltroNodoRevision => {
      const ids = nodoDeClave(a.ambito, a.clave);
      return { ambito: a.ambito, genero_id: ids?.genero_id ?? null, mundo_id: ids?.mundo_id ?? null, gml_id: null };
    }),
  ];
  const historial = await leerHistorialRevisiones(d, r.p.id, { nodos: filtros, limite: MAX_REVISIONES });
  if (historial.error) return fallaDb(historial.error, "seguimiento: leer las revisiones del nodo");
  const leidas = historial.data.map(aLeida).filter((x) => x.ambito === "gml" || x.diagnostico === base.diagnostico);
  let nodo = base;
  if (q.segmento === "red") nodo = unirRevisiones([base], leidas, r, catalogo)[0];
  const delSegmento = q.segmento === "red" ? armado.filas : armado.filas.filter((f) => (q.segmento === "mismas" ? f.segmento === "mismas" : f.segmento === q.segmento));
  const enTrabajo = enTrabajoDe(ctx, r.anio);
  const datosEnlace = { proyeccionEnTrabajoId: enTrabajo?.id ?? null, nodo, lineaId: lineaIdDe(ctx.maestros, gml) };
  return listo({
    nodo,
    por_agrupacion: porAgrupacion(delSegmento, catalogo.agrupacionMarca),
    por_tienda: porTienda({
      venta,
      gmlId: gml,
      segmento: q.segmento,
      tiendas: new Map(ctx.maestros.tiendas.map((t) => [t.id, t])),
      mismas: new Set(plan.bloques.mismas.map((t) => t.tienda_id)),
      propias,
      comparables,
      filas: armado.filas,
    }),
    por_mes: porMes(delSegmento, r.anio, r.ventana.mesesIdx),
    revisiones: marcarVigentes(leidas, { id: r.p.id, hastaVentana: r.ventana.hastaVentana, huellaVentana: r.huellaVentana }, catalogo),
    enlace_ajustar: enlaceAjustar(datosEnlace),
    enlace_ajustar_motivo: motivoSinEnlaceAjustar({ ...datosEnlace, anio: r.anio }),
  });
}

// ─── GET /api/seguimiento/resumen ───

const resumenOk = (r: Referencia, nodos: readonly NodoSeguimientoApi[]): ResumenSeguimientoApi => {
  const s = resumenDe(nodos);
  return {
    estado: "ok",
    referencia_id: r.p.id,
    referencia_nombre: r.p.nombre,
    k_prima: r.kPrima,
    hasta_ventana: r.ventana.hastaVentana ?? "",
    meses: r.ventana.meses,
    alertas: s.alertas,
    sin_revisar: s.sin_revisar,
    rojas_sin_revisar: s.rojas_sin_revisar,
  };
};

/**
 * El resumen de la por defecto en «red» para los avisos de Proyección e Inicio. Nunca `5xx` por la venta: si la cola no deja entrar o la lectura
 * falla, `{ estado: "no_disponible" }` con `200` (§3.1).
 */
export async function leerResumen(): Promise<Salida<ResumenSeguimientoApi>> {
  try {
    const d = db();
    const ctxR = await leerContexto(d);
    if (ctxR.respuesta) return listo({ estado: "no_disponible" });
    const ctx = ctxR.data;
    const c = conKPrima(ctx);
    if (c === null || !c.usaCompras) return listo({ estado: "sin_referencia" });
    const r = armarReferencia(c.usaCompras, c);
    if (r.ventana.meses.length === 0) return listo({ estado: "ventana_vacia" });
    if (r.ventana.anioTerminado) return listo({ estado: "anio_terminado" });
    const calc = await calcularArbol(d, ctx, r, "red");
    if (calc.respuesta) return listo({ estado: "no_disponible" });
    const revs = await revisionesDeVentana(d, r);
    if (revs.respuesta) return listo({ estado: "no_disponible" });
    return listo(resumenOk(r, unirRevisiones(calc.data.arbol.nodos, revs.data, r)));
  } catch {
    return listo({ estado: "no_disponible" });
  }
}

/**
 * §3.4, tablero de dirección: el resumen SOLO si el árbol de la por defecto en «red» ya está en la caché (`consultar`, que no carga nada); si no está, si
 * no hay referencia o si algo falla, `null` (la alerta no sale en esa lectura). Nunca lee venta ni el plan; las revisiones sí (son baratas).
 */
export async function resumenParaTablero(
  d: Db,
  a: { usaCompras: ProyeccionDb | null; cargas: Readonly<Record<string, string>>; ultimoPublicado: string | null; huellaMaestros: string }
): Promise<ResumenSeguimientoApi | null> {
  try {
    if (a.usaCompras === null || a.ultimoPublicado === null) return null;
    const r = armarReferencia(a.usaCompras, { cargas: { ...a.cargas }, publicados: new Set(Object.keys(a.cargas)), kPrima: a.ultimoPublicado, usaCompras: a.usaCompras });
    if (r.ventana.meses.length === 0) return null;
    if (r.ventana.anioTerminado) return { estado: "anio_terminado" };
    const clave = registroPorDefecto.get(prefijoPorDefecto(r.p.id, r.huellaVentana, r.ventana.hastaVentana, a.huellaMaestros));
    const arbol = clave ? cacheNodos.consultar(clave) : null;
    if (arbol === null) return null;
    const revs = await revisionesDeVentana(d, r);
    if (revs.respuesta) return null;
    return resumenOk(r, unirRevisiones(arbol.nodos, revs.data, r));
  } catch {
    return null;
  }
}

// ─── GET /api/seguimiento/revisiones ───

export async function leerRevisiones(q: RevisionesQuery): Promise<Salida<RevisionApi[]>> {
  const d = db();
  const ctxR = await leerContexto(d);
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = ctxR.data;
  const p = ctx.proyecciones.find((x) => x.id === q.referencia);
  if (!p) return fallaMensaje(MENSAJE_REFERENCIA_NO_ENCONTRADA, 404, "referencia_no_encontrada");
  let filtro: FiltroNodoRevision[] | undefined;
  if (q.ambito !== undefined) {
    if (q.clave === undefined) filtro = undefined;
    else {
      const ids = nodoDeClave(q.ambito, q.clave);
      if (!ids) return listo([]);
      filtro = [{ ambito: q.ambito, ...ids }];
    }
  }
  const historial = await leerHistorialRevisiones(d, p.id, { nodos: filtro, limite: MAX_REVISIONES });
  if (historial.error) return fallaDb(historial.error, "seguimiento: leer el historial de revisiones");
  let leidas = historial.data.map(aLeida);
  if (q.ambito !== undefined && q.clave === undefined) leidas = leidas.filter((x) => x.ambito === q.ambito);
  const c = conKPrima(ctx);
  const r = c ? armarReferencia(p, c) : null;
  return listo(marcarVigentes(leidas, { id: p.id, hastaVentana: r?.ventana.hastaVentana ?? null, huellaVentana: r?.huellaVentana ?? "" }, catalogoDe(ctx.maestros)));
}

// ─── POST /api/seguimiento/revisiones ───

/** Las cifras del nodo, sin su identidad ni su estado (lo que guarda la `foto`, junto con meses, `k'`, corte y umbrales). */
const CLAVES_CIFRAS: readonly (keyof CifrasSeguimiento)[] = [
  "plan_ventana",
  "real_ventana",
  "ritmo_ventana",
  "filas_sin_ritmo",
  "desvio_u",
  "desvio_por_plan_u",
  "desvio_por_venta_u",
  "desvio_plan_pct",
  "desvio_ritmo_pct",
  "brecha_plan_pct",
  "real_comparable",
  "real_anterior",
  "tiendas_comparables",
  "vs_anterior_pct",
  "vendido_hasta_k",
  "plan_anual",
  "anual_vigente",
  "descuadre_u",
  "cierre_estimado",
  "cierre_vs_plan_pct",
  "sin_fila_en_plan_u",
];

export function cifrasDeNodo(n: CifrasSeguimiento): CifrasSeguimiento {
  return Object.fromEntries(CLAVES_CIFRAS.map((k) => [k, n[k]])) as CifrasSeguimiento;
}

export type ActorRevision = { id: string; nombre: string; rol: RolPlanificacion };

export async function revisar(cuerpo: RevisarCuerpo, actor: ActorRevision): Promise<Salida<RevisarRespuestaApi>> {
  // La nota se valida antes de cualquier lectura (§3.2, SG11): un «Confirmar» sin nota suficiente no lee proyecciones, plan ni venta.
  const nota = (cuerpo.nota ?? "").trim();
  if (!notaSuficiente(cuerpo.accion, nota)) return fallaMensaje(MENSAJE_NOTA_CORTA_SERVICIO, 400, "nota_corta");
  const d = db();
  const ctxR = await leerContexto(d, { fresco: true });
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = ctxR.data;
  // En el orden de §3.3.
  const p = ctx.proyecciones.find((x) => x.id === cuerpo.referencia_id);
  if (!p) return fallaMensaje(MENSAJE_REFERENCIA_NO_ENCONTRADA, 404, "referencia_no_encontrada");
  const c = conKPrima(ctx);
  if (c === null || p.id !== c.usaCompras?.id) return fallaMensaje(MENSAJE_NO_ES_POR_DEFECTO, 409, "no_es_por_defecto");
  const r = armarReferencia(p, c);
  if (r.ventana.anioTerminado) return fallaMensaje(mensajeAnioTerminado(r.anio), 409, "anio_terminado");
  if (r.ventana.hastaVentana === null || cuerpo.hasta_ventana !== r.ventana.hastaVentana || cuerpo.huella_cargas !== r.huellaVentana) {
    return falla(errorConDetalle(MENSAJE_DATOS_CAMBIADOS, 409, "datos_cambiados", { hasta_ventana: r.ventana.hastaVentana, huella_cargas: r.huellaVentana }));
  }
  const ids = nodoDeClave(cuerpo.ambito, cuerpo.clave);
  if (!ids) return fallaMensaje(MENSAJE_NODO_NO_ENCONTRADO, 404, "nodo_no_encontrado");
  const clave = claveDeNodo({ ambito: cuerpo.ambito, ...ids });
  const calcR = await calcularArbol(d, ctx, r, "red");
  if (calcR.respuesta) return falla(calcR.respuesta);
  const nodo = calcR.data.arbol.nodos.find((n) => n.ambito === cuerpo.ambito && n.clave === clave);
  if (!nodo) return fallaMensaje(MENSAJE_NODO_NO_ENCONTRADO, 404, "nodo_no_encontrado");
  if (!nodo.alerta) return fallaMensaje(MENSAJE_SIN_ALERTA, 409, "sin_alerta");
  const enTrabajo = enTrabajoDe(ctx, r.anio);
  if (cuerpo.accion === "ajustar" && enTrabajo === null) return fallaMensaje(mensajeSinEnTrabajo(r.anio), 409, "sin_proyeccion_en_trabajo");

  // 07k §3.5: la revisión se ata a una foto, nunca a la viva. Si la referencia es la viva (todavía sin foto de `(año, k')`), se toma ahora: copia la
  // viva tal como se acaba de leer (o la reutiliza si la huella no cambió).
  let proyeccionRevision = p.id;
  if (p.es_viva === true) {
    const fotoRef = await asegurarFotoReferencia(d, { id: actor.id, nombre: actor.nombre, rol: rolDeEvento(actor.rol) });
    if (fotoRef.respuesta) return falla(fotoRef.respuesta);
    if (fotoRef.data.foto_id === null) return fallaMensaje(MENSAJE_SIN_MES, 409, "sin_mes");
    proyeccionRevision = fotoRef.data.foto_id;
  }

  const foto: FotoRevisionApi = { ...cifrasDeNodo(nodo), meses: r.ventana.meses, k_prima: r.kPrima, hasta_periodo: p.hasta_periodo.slice(0, 7), parametros: parametrosApi() };
  const insertado = await insertarRevision(d, {
    proyeccion_id: proyeccionRevision,
    anio: r.anio,
    hasta_ventana: `${r.ventana.hastaVentana}-01`,
    huella_cargas: r.huellaVentana,
    ambito: cuerpo.ambito,
    genero_id: ids.genero_id,
    mundo_id: ids.mundo_id,
    gml_id: ids.gml_id,
    accion: cuerpo.accion,
    nota: nota === "" ? null : nota,
    diagnostico: nodo.diagnostico,
    semaforo: nodo.semaforo === "rojo" ? "rojo" : "ambar",
    foto: foto as unknown as Json,
    perfil_id: actor.id,
    usuario_nombre: actor.nombre,
    rol: actor.rol,
  });
  if (insertado.error) {
    if (insertado.error.code === "23503") return fallaMensaje(MENSAJE_NODO_NO_ENCONTRADO, 404, "nodo_no_encontrado");
    if (insertado.error.code === "23514" && /nota/.test(insertado.error.message)) return fallaMensaje(MENSAJE_NOTA_CORTA_SERVICIO, 400, "nota_corta");
    return fallaDb(insertado.error, "seguimiento: guardar la revisión");
  }
  if (!insertado.data) return fallaMensaje("No se pudo guardar la revisión. Vuelve a intentarlo.", 500);
  const revision = aRevisionApi(aLeida(insertado.data), catalogoDe(ctx.maestros), true);
  if (cuerpo.accion !== "ajustar") return listo({ revision, enlace_ajustar: null, enlace_ajustar_motivo: null });
  const datosEnlace = { proyeccionEnTrabajoId: enTrabajo?.id ?? null, nodo, lineaId: lineaIdDe(ctx.maestros, nodo.gml_id) };
  return listo({ revision, enlace_ajustar: enlaceAjustar(datosEnlace), enlace_ajustar_motivo: motivoSinEnlaceAjustar({ ...datosEnlace, anio: r.anio }) });
}
