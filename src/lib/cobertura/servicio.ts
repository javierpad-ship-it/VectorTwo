import "server-only";
import { createHash } from "node:crypto";
import type { NextResponse } from "next/server";
import { error as errorRespuesta, errorConCodigo } from "@/lib/api/respuestas";
import { esAdmin, puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import { hastaPorDefecto } from "@/lib/curvas/anios";
import { CacheDireccion } from "@/lib/direccion/cache";
import { respuestaColaLlena, Semaforo } from "@/lib/direccion/semaforo";
import { leerHuellaBase } from "@/lib/flujo/consultas";
import { planHorizonte } from "@/lib/flujo/filas";
import { aniosDeCompras, clavesCache, jsonCanonico } from "@/lib/flujo/huella";
import { esMia, type Combinacion } from "@/lib/flujo/mio";
import type { HuellaBaseJson } from "@/lib/flujo/tipos";
import { leerHuellaMesa } from "@/lib/mesa/consultas";
import { contextoStockEstricto, db, leerCtx, resumenesDeLaminas, valoresDeCorrida, ventaPorAgrupacion, type Ctx, type ResumenesLaminas } from "@/lib/mesa/servicio";
import type { ContextoStock } from "@/lib/mesa/servicio-stock";
import { leerAgrupacionesMarcaTodas, leerMesesDeAnio, leerNombresAgrupacionesMarca } from "@/lib/proyeccion/consultas";
import { falla, fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { proyeccionDeCompras } from "@/lib/proyeccion/viva";
import { leerAsignaciones, leerPerfiles } from "@/lib/responsables/consultas";
import { responsableValido } from "@/lib/responsables/matriz";
import { aplicarResponsables } from "./responsables";
import { hoyLima } from "@/lib/tiendas/estado";
import { anioDeMesa, armarCobertura, horizonteCobertura, type AnioMesa, type CandidataCobertura, type EntradaCobertura, type LaminaInsumo, type RecepcionCobertura } from "./insumos";
import { acumularMeses, type AgrupacionMaestro } from "./reparto";
import { COBERTURA_POR_DEFECTO, COMPRADOR_VE_CIFRAS_PLAN, VERSION_METODO_COBERTURA } from "./parametros";
import type { CodigoAvisoCobertura, CodigoAvisoLinea, CoberturaApi, LineaCoberturaApi } from "./tipos-api";
import { sanearMensajeDb } from "@/lib/api/errores-db";

/**
 * Servicio de `GET /api/cobertura` (ficha 16 §3.4, M16). Lee con `supabaseAdmin()` (a través de los servicios de la mesa, del Flujo y de 07k), arma
 * con las funciones puras de `insumos.ts` y cachea el resultado SIN nada del usuario; `mia`, `mis_gm`, los compradores (`responsables`) y la omisión de cifras por rol se aplican
 * después. No elige proyección: usa la del Flujo (`proyeccionDeCompras` con el `anio` de `planHorizonte`), como `paresDelPlan` de M15.
 *
 * Un contexto de stock fallido o nulo es `503 stock_no_disponible` y no se guarda como resultado: con stock 0 todo saldría en «quiebre». Para no
 * recalcular en frío en cada petición mientras el stock no responde, el fallo se recuerda `TTL_FALLA_STOCK_MS` (10 s) y en ese lapso se contesta
 * el mismo `503` sin calcular (seguridad de la T1, punto 3).
 */

const sha = (t: string): string => createHash("sha256").update(t).digest("hex");

export const MENSAJE_STOCK_NO_DISPONIBLE = "No se pudo leer el stock y las llegadas. Vuelve a intentarlo.";
const MENSAJE_FALLO = "No se pudo calcular la cobertura de líneas. Vuelve a intentarlo.";
const MENSAJE_SIN_MES = "Todavía no hay ningún mes de venta y stock publicado: la cobertura aparece cuando se publique el primero.";

// ─── Cachés ───

/** Resultado sin usuario (5 min, el TTL de serie). */
const cacheResultado = new CacheDireccion<CoberturaApi>();
/**
 * El contexto de stock de la mesa vive 60 s en su propia caché (`servicio-stock.ts`): durante el primer minuto de una clave nueva (p. ej. una compra
 * editada) el contexto puede ser de antes del cambio. En ese minuto el resultado se guarda aquí, con el mismo TTL que el stock, para no fijar 5 min
 * algo que puede tener hasta un minuto de atraso.
 */
export const TTL_STOCK_MESA_MS = 60_000;
const cacheReciente = new CacheDireccion<CoberturaApi>(TTL_STOCK_MESA_MS);
const vistaPrimero = new Map<string, number>();
const MAX_CLAVES_VISTAS = 64;
/**
 * Meses de la proyección del Flujo (doce valores), por `clavesCache(huella).proyeccion|id|año`, en dos formas que salen de la MISMA lectura:
 *   - `porGml`: la suma por GML de siempre (la curva y la venta de la línea; sin cambio desde la 0.33.6);
 *   - `porAgrupacion` (16c): por GML × agrupación de marca, con cada `meses[i]` de cada fila en `max(0, ·)` (el peso del reparto, R-A2).
 * La forma cambió en la 16c (antes era `Record<gml, number[]>`). La caché vive en la memoria del proceso y se vacía en cada despliegue, pero la
 * clave igual lleva el sufijo de forma `FORMA_MESES` (seguridad 0.34.0, menor 1): si alguna vez se comparte entre procesos o se persiste, una entrada
 * de la forma vieja nunca se lee como nueva. Al cambiar otra vez la forma, subir el sufijo (ficha 16c §3.1, M9).
 */
type MesesCacheados = { porGml: Record<string, number[]>; porAgrupacion: Record<string, Record<string, number[]>> };
const FORMA_MESES = "f2";
const cacheMeses = new CacheDireccion<MesesCacheados>();
/**
 * Resultados armados sin el maestro de agrupaciones (la lectura falló: todas «Sin nombre»). No se guardan en la caché, así la petición siguiente
 * vuelve a leer el maestro (R-A6). Débil: no retiene nada.
 */
const sinMaestro = new WeakSet<CoberturaApi>();

/** Lo que se recuerda un `503 stock_no_disponible`: en ese lapso se responde lo mismo sin volver a calcular. */
export const TTL_FALLA_STOCK_MS = 10_000;
let stockCaidoHasta = 0;

/**
 * Cálculos en frío a la vez en el proceso (cada uno lee la proyección entera de dos años, el contexto de stock y la mesa). Se pide DENTRO del
 * cargador de la caché: las peticiones con la misma clave comparten el vuelo único y cuentan una vez; lo que sale de la caché no pide permiso. Es
 * un semáforo propio (no `semaforoVenta`): `calcular` puede pedir `semaforoVenta` por dentro (`ventaPorAgrupacion`) y compartirlo lo trabaría.
 */
export const MAX_CALCULOS_COBERTURA = 1;
/** Espera en cola antes de responder `503 lectura_lenta`: un cálculo en frío cabe en 4 s (§5.10), así que entra quien espera detrás de uno o dos. */
export const PLAZO_COLA_COBERTURA_MS = 8_000;
export const semaforoCobertura = new Semaforo(MAX_CALCULOS_COBERTURA);

export function vaciarCacheCobertura(): void {
  cacheResultado.vaciar();
  cacheReciente.vaciar();
  cacheMeses.vaciar();
  vistaPrimero.clear();
  stockCaidoHasta = 0;
  semaforoCobertura.reiniciar();
}

function stockNoDisponible(): NextResponse {
  const r = errorConCodigo(MENSAJE_STOCK_NO_DISPONIBLE, 503, "stock_no_disponible");
  r.headers.set("Retry-After", String(Math.ceil(TTL_FALLA_STOCK_MS / 1000)));
  return r;
}

function primeraVez(clave: string, ahora: number): number {
  const hay = vistaPrimero.get(clave);
  if (hay !== undefined) return hay;
  vistaPrimero.set(clave, ahora);
  while (vistaPrimero.size > MAX_CLAVES_VISTAS) {
    const vieja = vistaPrimero.keys().next().value;
    if (vieja === undefined) break;
    vistaPrimero.delete(vieja);
  }
  return ahora;
}

/** Clave del resultado (§5.10): método, las partes de la huella del Flujo que gobiernan lo que M16 lee, la huella de la mesa, los parámetros y el día. */
export function claveCobertura(huella: HuellaBaseJson, huellaMesa: unknown, hoy: string): string {
  const c = clavesCache(huella);
  return sha(
    jsonCanonico({
      v: VERSION_METODO_COBERTURA,
      flujo: { proyeccion: c.proyeccion, cargas: c.cargas, compras: c.compras, repartos: c.repartos, reglas: c.reglas, config: c.config, stock: c.stock },
      mesa: huellaMesa,
      parametros: "constante",
      dia: hoy,
    })
  );
}

// ─── Tiempos (`Server-Timing`) ───

class Tiempos {
  private readonly marcas: [string, number][] = [];
  async medir<T>(nombre: string, f: () => Promise<T>): Promise<T> {
    const t = performance.now();
    try {
      return await f();
    } finally {
      this.marcas.push([nombre, performance.now() - t]);
    }
  }
  anotar(nombre: string, ms: number): void {
    this.marcas.push([nombre, ms]);
  }
  /** Solo nombres y milisegundos, sin datos. Con `soloTotal`, únicamente `total` (el detalle por etapa y `cache` son para el admin). */
  texto(soloTotal = false): string {
    return this.marcas
      .filter(([n]) => !soloTotal || n === "total")
      .map(([n, ms]) => `${n};dur=${ms.toFixed(1)}`)
      .join(", ");
  }
}

// ─── Por usuario (paso 6 de §3.4) ───

/** Cifras del plan de cada línea que se omiten al comprador si `COMPRADOR_VE_CIFRAS_PLAN` es `false`, más `curva_origen` (delata si hay plan). */
export const CAMPOS_PLAN_LINEA = ["aprobada", "estado", "fuente", "cierre", "vendido", "total_siguiente", "aperturas", "curva_origen"] as const;
/** Avisos de línea que delatan el plan (sin plan, cierre contra vendido, aperturas, aprobación desactualizada). */
export const AVISOS_LINEA_PLAN: readonly CodigoAvisoLinea[] = ["sin_plan", "cierre_menor_que_vendido", "apertura_sin_valor", "aprobacion_desactualizada"];
/** Avisos generales que delatan el objetivo de Infantil o su reparto. */
export const AVISOS_PLAN: readonly CodigoAvisoCobertura[] = ["k_infantil_extremo", "infantil_sin_subgenero"];

/** Línea sin las cifras del plan. */
export type LineaSinPlan = Omit<LineaCoberturaApi, (typeof CAMPOS_PLAN_LINEA)[number]>;
/** La cobertura del comprador con `COMPRADOR_VE_CIFRAS_PLAN = false`: sin cifras del plan, sin `infantil`, sin avisos del plan y sin objetivo. */
export type CoberturaSinPlan = Omit<CoberturaApi, "infantil" | "lineas"> & { lineas: LineaSinPlan[] };

/**
 * Pregunta 3 de §11: si el comprador no debe ver las cifras del plan (`COMPRADOR_VE_CIFRAS_PLAN = false`), se le omiten de cada línea `cierre`,
 * `vendido`, `total_siguiente`, `aperturas`, `fuente`, `estado`, `aprobada`, `curva_origen` y los avisos `AVISOS_LINEA_PLAN`; de la respuesta,
 * `infantil` y los avisos `AVISOS_PLAN`; de los parámetros, el objetivo de Infantil, su año, la nota y quién los guardó (quedan en `null`). La venta
 * por mes sigue: sin ella no hay IMI, y es la misma información que el Flujo. Los demás roles, todo. No muta lo cacheado.
 */
export function recortarParaRol(api: CoberturaApi, rol: Rol, compradorVeCifras: boolean = COMPRADOR_VE_CIFRAS_PLAN): CoberturaApi | CoberturaSinPlan {
  if (puedeEditarMaestros(rol) || compradorVeCifras) return api;
  // Lista de campos permitidos (no de prohibidos): un campo nuevo de la línea no viaja al comprador hasta que alguien lo agregue aquí.
  const lineas = api.lineas.map(
    (l): LineaSinPlan => ({
      lamina_id: l.lamina_id,
      titulo: l.titulo,
      grupo: l.grupo,
      subgenero: l.subgenero,
      subgenero_orden: l.subgenero_orden,
      mundo: l.mundo,
      mundo_id: l.mundo_id,
      es_otras: l.es_otras,
      gml: l.gml,
      mia: l.mia,
      responsables: l.responsables,
      stock_ini: l.stock_ini,
      llegadas: l.llegadas,
      llegadas_vencidas: l.llegadas_vencidas,
      avisos: l.avisos.filter((a) => !AVISOS_LINEA_PLAN.includes(a)),
      venta: l.venta,
      venta_extra: l.venta_extra,
      // 16c (R-A9): stock, llegadas y venta por mes de cada agrupación, lo mismo que ya ve en la línea. Solo si viene (sin él, la línea de siempre).
      ...(l.por_agrupacion !== undefined ? { por_agrupacion: l.por_agrupacion } : {}),
    })
  );
  const { infantil, ...resto } = api;
  void infantil;
  return {
    ...resto,
    parametros: { ...api.parametros, objetivo_infantil: null, objetivo_infantil_anio: null, nota: null, usuario_nombre: null },
    avisos: api.avisos.filter((a) => !AVISOS_PLAN.includes(a.codigo)),
    lineas,
  };
}

/** `mia` de cada línea (alguno de sus GML propios cae en una combinación género × mundo del usuario) y `mis_gm`. No muta lo cacheado. */
export function aplicarUsuario(api: CoberturaApi, combinaciones: readonly Combinacion[]): CoberturaApi {
  return {
    ...api,
    mis_gm: combinaciones.length > 0,
    lineas: api.lineas.map((l) => ({ ...l, mia: esMia(l.gml.map((g) => ({ genero_id: g.genero_id, mundo_id: g.mundo_id })), combinaciones) })),
  };
}

// ─── Lecturas ───

type MesesPorGml = Map<string, number[]>;
type MesesPorGmlAgrupacion = Map<string, Map<string, number[]>>;
type MesesLeidos = { porGml: MesesPorGml; porAgrupacion: MesesPorGmlAgrupacion };
const sinMeses = (): MesesLeidos => ({ porGml: new Map(), porAgrupacion: new Map() });

async function mesesDeAnio(d: Db, claveProyeccion: string, proyeccionId: string, anio: number): Promise<Salida<MesesLeidos>> {
  // Ver el comentario de `cacheMeses`: la clave lleva el sufijo de forma.
  const r = await cacheMeses.obtener(`${claveProyeccion}|${proyeccionId}|${anio}|${FORMA_MESES}`, async () => {
    const x = await leerMesesDeAnio(d, proyeccionId, anio, null);
    if (x.error) return { data: null, error: x.error };
    const porGml: Record<string, number[]> = {};
    const porAg = new Map<string, Map<string, number[]>>();
    for (const f of x.data) {
      if (!f.meses) continue;
      const s = (porGml[f.gml_id] ??= Array.from({ length: 12 }, () => 0));
      for (let i = 0; i < 12; i++) s[i] += Number(f.meses[i] ?? 0) || 0;
      // Todas las filas del par (g, a), cualquier equivalencia o tienda; cada mes con max(0, ·).
      let g = porAg.get(f.gml_id);
      if (!g) porAg.set(f.gml_id, (g = new Map()));
      acumularMeses(g, f.agrupacion_marca_id, f.meses);
    }
    const porAgrupacion = Object.fromEntries([...porAg].map(([g, m]) => [g, Object.fromEntries(m)]));
    return { data: { porGml, porAgrupacion }, error: null };
  });
  if (r.error) return fallaDb(r.error, "cobertura: leer los meses de la proyección");
  const data = r.data ?? { porGml: {}, porAgrupacion: {} };
  return listo({
    porGml: new Map(Object.entries(data.porGml)),
    porAgrupacion: new Map(Object.entries(data.porAgrupacion).map(([g, m]) => [g, new Map(Object.entries(m))])),
  });
}

/**
 * El maestro de agrupaciones de marca (5 filas) con dos lectores de 07k que ya existen, sin cambiarlos: `leerNombresAgrupacionesMarca` (trae
 * `orden`) y `leerAgrupacionesMarcaTodas` (trae `activo`). Si cualquiera falla o lanza, `null`: las agrupaciones salen «Sin nombre» y Inicio
 * responde igual (R-A6, M5); ese resultado no se guarda en la caché.
 */
async function maestroAgrupaciones(d: Db): Promise<AgrupacionMaestro[] | null> {
  try {
    const [nombres, todas] = await Promise.all([leerNombresAgrupacionesMarca(d), leerAgrupacionesMarcaTodas(d)]);
    if (nombres.error || todas.error) {
      console.error("[cobertura] no se pudo leer el maestro de agrupaciones de marca", sanearMensajeDb((nombres.error ?? todas.error)?.message));
      return null;
    }
    const orden = new Map(nombres.data.map((a) => [a.id, { orden: typeof a.orden === "number" ? a.orden : null }]));
    return todas.data.map((a) => ({ id: a.id, nombre: a.nombre, orden: orden.get(a.id)?.orden ?? null, activa: a.activo }));
  } catch (e) {
    console.error("[cobertura] no se pudo leer el maestro de agrupaciones de marca", e instanceof Error ? sanearMensajeDb(e.message) : e);
    return null;
  }
}

type ProyeccionLeida = { id: string; nombre: string; clave: string } | null;

/** La proyección del Flujo (07k): la que elige `proyeccionDeCompras` con el `anio` de `planHorizonte`. `null` sin mes, sin plan o `404`. */
async function proyeccionDelFlujo(d: Db, huella: HuellaBaseJson, kPrima: string): Promise<Salida<ProyeccionLeida>> {
  const plan = planHorizonte(kPrima, aniosDeCompras(huella));
  if (plan === null) return listo(null);
  const c = await proyeccionDeCompras(d, plan.anio);
  if (c.respuesta) return c.respuesta.status === 404 ? listo(null) : falla(c.respuesta);
  return listo({ id: c.data.proyeccion.id, nombre: c.data.proyeccion.nombre, clave: clavesCache(huella).proyeccion });
}

/** Stock y llegadas por la entrada estricta de la mesa: un fallo, una excepción o un contexto nulo son `503 stock_no_disponible`. */
/** Recuerda el fallo `TTL_FALLA_STOCK_MS` y devuelve el `503`. */
function stockCaido(): Salida<never> {
  stockCaidoHasta = Date.now() + TTL_FALLA_STOCK_MS;
  return falla(stockNoDisponible());
}

async function stockEstricto(ctx: Ctx): Promise<Salida<ContextoStock>> {
  try {
    const r = await contextoStockEstricto(ctx);
    if (r.respuesta) {
      console.error(`[cobertura] stock y llegadas no disponibles (estado ${r.respuesta.status})`);
      return stockCaido();
    }
    if (!r.data) {
      console.error("[cobertura] stock y llegadas no disponibles: el mes publicado no tiene carga");
      return stockCaido();
    }
    return listo(r.data);
  } catch (e) {
    console.error("[cobertura] stock y llegadas no disponibles", e instanceof Error ? sanearMensajeDb(e.message) : e);
    return stockCaido();
  }
}

const kDe = (c: { k_prima: string }): string => String(c.k_prima).slice(0, 7);

/** Venta ene–`k'` por GML: `real_corte` de la referencia en las tiendas del cierre si es del `k'` de hoy; si no, la venta de seguimiento (07i). */
async function vendidoPorGml(ctx: Ctx, gmlIds: readonly string[]): Promise<Salida<{ porGml: Map<string, number>; deSeguimiento: boolean }>> {
  const porGml = new Map<string, number>();
  const ref = ctx.referencia;
  if (ref && kDe(ref) === ctx.kPrimaHoy) {
    const c = await valoresDeCorrida(ref.id);
    if (c.respuesta) return c;
    const cierre = new Set(ctx.tiendas.tiendasPorAnio.cierre);
    for (const v of c.data.motor) if (cierre.has(v.tienda_id) && v.real_corte !== null) porGml.set(v.gml_id, (porGml.get(v.gml_id) ?? 0) + v.real_corte);
    return listo({ porGml, deSeguimiento: false });
  }
  const v = await ventaPorAgrupacion(ctx, gmlIds);
  if (v.respuesta) return v;
  for (const [g, ags] of Object.entries(v.data)) for (const x of Object.values(ags)) porGml.set(g, (porGml.get(g) ?? 0) + x[2]);
  return listo({ porGml, deSeguimiento: true });
}

function laminasInsumo(rs: ResumenesLaminas): LaminaInsumo[] {
  const resumen = new Map(rs.resumenes.map((r) => [r.id, r]));
  return rs.incluidas.map((l) => {
    const r = resumen.get(l.id);
    const ap = rs.estadoDe.get(l.id)?.aprobacion ?? null;
    const dc = ap?.d_cierre as { valor?: unknown } | null | undefined;
    const ds = ap?.d_siguiente as { valor?: unknown; aperturas?: unknown } | null | undefined;
    const aprobacion =
      dc && ds && typeof dc.valor === "number" && typeof ds.valor === "number" ? { cierre: dc.valor, siguiente: ds.valor, siguiente_aperturas: typeof ds.aperturas === "number" ? ds.aperturas : 0 } : null;
    return {
      id: l.id,
      titulo: l.titulo,
      genero_id: l.genero_id,
      mundo_id: l.mundo_id,
      es_otras: l.es_otras,
      vinculos: rs.vinculos.filter((v) => v.lamina_id === l.id).map((v) => ({ gml_id: v.gml_id, rol: v.rol === "mal_clasificado" ? ("mal_clasificado" as const) : ("propio" as const) })),
      estado: r?.estado ?? "pendiente",
      aprobacion,
      claudio: { cierre: r?.cierre.claudio ?? null, siguiente: r?.siguiente.claudio ?? null },
      aperturas: (r?.aperturas ?? []).map((a) => a.final),
    };
  });
}

const hayAprobacion = (rs: ResumenesLaminas): number => rs.incluidas.filter((l) => rs.estadoDe.get(l.id)?.aprobacion).length;

/** §5.1: `Y` = año(k') solo con corrida de Claudio del año y al menos una aprobación vigente; si no, el anterior. Y los resúmenes de la mesa de `Y`. */
async function anioYResumenes(primero: Ctx, t: Tiempos): Promise<Salida<{ ctx: Ctx; anio: AnioMesa; resumenes: ResumenesLaminas }>> {
  const p = COBERTURA_POR_DEFECTO;
  let ctx = primero;
  let anio: AnioMesa;
  let rs: Salida<ResumenesLaminas> | null = null;
  if (p.anio_mesa !== null) anio = { anio: p.anio_mesa, origen: "parametro" };
  else {
    if (primero.referencia) rs = await t.medir("resumenes", () => resumenesDeLaminas(primero, { grupo: null, soloCifras: true }));
    if (rs?.respuesta) return rs;
    anio = anioDeMesa({ kPrima: primero.kPrimaHoy, anioParametro: null, corridaDelAnio: primero.referencia !== null, aprobacionesVigentes: rs?.data ? hayAprobacion(rs.data) : 0 });
    if (anio.anio !== primero.anio) {
      const c2 = await t.medir("ctx_anterior", () => leerCtx(anio.anio));
      if (c2.respuesta) return c2;
      ctx = c2.data;
      rs = null;
    }
  }
  if (!rs) {
    const c = ctx;
    rs = await t.medir("resumenes", () => resumenesDeLaminas(c, { grupo: null, soloCifras: true }));
  }
  if (rs.respuesta) return rs;
  return listo({ ctx, anio, resumenes: rs.data });
}

/** El cálculo completo sin usuario. */
async function calcular(d: Db, huella: HuellaBaseJson, kPrima: string, t: Tiempos): Promise<Salida<CoberturaApi>> {
  const p = COBERTURA_POR_DEFECTO;
  const ctx0 = await t.medir("ctx", () => leerCtx(p.anio_mesa ?? undefined));
  if (ctx0.respuesta) return ctx0;
  const primero = ctx0.data;
  const proyP = t.medir("proyeccion", () => proyeccionDelFlujo(d, huella, primero.kPrimaHoy));
  const stockP = t.medir("stock", () => stockEstricto(primero));
  // Las dos lecturas ya corren. Si algo de lo que sigue termina antes (un error de la mesa o una excepción), se las espera antes de salir: ningún
  // rechazo queda sin manejar y el permiso de `semaforoCobertura` cubre también esas lecturas, no solo hasta el primer error.
  const enVuelo: Promise<unknown>[] = [proyP, stockP];
  for (const x of enVuelo) void x.catch(() => undefined);
  let previo: Salida<{ ctx: Ctx; anio: AnioMesa; resumenes: ResumenesLaminas }>;
  try {
    previo = await anioYResumenes(primero, t);
  } catch (e) {
    await Promise.allSettled(enVuelo);
    throw e;
  }
  if (previo.respuesta) {
    await Promise.allSettled(enVuelo);
    return previo;
  }
  const { ctx, anio, resumenes } = previo.data;

  const [proy, stock] = await Promise.all([proyP, stockP]);
  if (stock.respuesta) return stock;
  if (proy.respuesta) return proy;

  const hz = horizonteCobertura(ctx.kPrimaHoy, anio.anio);
  const hayMesesY = hz.meses.some((m) => m.startsWith(String(anio.anio)));
  const gmlIds = [...new Set(resumenes.vinculos.filter((v) => resumenes.incluidas.some((l) => l.id === v.lamina_id)).map((v) => v.gml_id))].sort();

  // Meses de la proyección del Flujo (Y solo si la grilla tiene meses de Y) y lo vendido (solo si hay resto de Y que repartir), en paralelo.
  const proyeccion = proy.data;
  // 16c: el maestro de agrupaciones solo hace falta con proyección (sin ella no hay partes, R-A7); nunca hace fallar la ruta.
  const [mY, mS, vendido, maestro] = await Promise.all([
    proyeccion && hayMesesY ? t.medir("meses_y", () => mesesDeAnio(d, proyeccion.clave, proyeccion.id, anio.anio)) : Promise.resolve(listo<MesesLeidos>(sinMeses())),
    proyeccion ? t.medir("meses_y1", () => mesesDeAnio(d, proyeccion.clave, proyeccion.id, anio.anio + 1)) : Promise.resolve(listo<MesesLeidos>(sinMeses())),
    hayMesesY ? t.medir("vendido", () => vendidoPorGml(ctx, gmlIds)) : Promise.resolve(listo({ porGml: new Map<string, number>(), deSeguimiento: false })),
    proyeccion ? t.medir("agrupaciones", () => maestroAgrupaciones(d)) : Promise.resolve([]),
  ]);
  if (mY.respuesta) return mY;
  if (mS.respuesta) return mS;
  if (vendido.respuesta) return vendido;

  const s = stock.data;
  const sumaPorGml = (m: ReadonlyMap<string, readonly { unidades: number }[]>) => new Map([...m].map(([g, xs]) => [g, xs.reduce((a, x) => a + x.unidades, 0)]));
  // 16c: el mismo stock sin sumar las agrupaciones (Σ por GML = `porGml`).
  const porGmlAgrupacion = new Map(
    [...s.stockPorGml].map(([g, xs]) => {
      const m = new Map<string, number>();
      for (const x of xs) m.set(x.agrupacion_marca_id, (m.get(x.agrupacion_marca_id) ?? 0) + x.unidades);
      return [g, m] as const;
    })
  );
  const candidatas: CandidataCobertura[] = [...s.candidatasPorGml.values()]
    .flat()
    .map((c) => ({ gml_id: c.gml_id, periodo: c.periodo, vencida: c.vencida, pendiente: c.pendiente, estado_compra: c.estado_compra, agrupacion_marca_id: c.agrupacion_marca_id, en_embarque: c.en_embarque ?? 0 }));
  const recepciones: RecepcionCobertura[] = [...s.recepcionesPorGml.values()].flat().map((r) => ({ gml_id: r.gml_id, periodo: r.periodo, unidades: r.unidades, agrupacion_marca_id: r.agrupacion_marca_id }));
  const ordenGenero = new Map([...ctx.generos.keys()].map((id, i) => [id, i]));

  const entrada: EntradaCobertura = {
    kPrima: ctx.kPrimaHoy,
    anio,
    parametros: p,
    generos: [...ctx.generos.values()].map((g) => ({ id: g.id, nombre: g.nombre, grupo: g.grupo, orden: ordenGenero.get(g.id) ?? 0 })),
    mundos: ctx.maestros.mundos,
    nodos: ctx.maestros.nodos.map((n) => ({ id: n.id, genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: n.linea_id, nombre: n.nombre, activo: n.activo })),
    laminas: laminasInsumo(resumenes),
    vendidoPorGml: vendido.data.porGml,
    stock: { porGml: sumaPorGml(s.stockPorGml), candidatas, recepciones, sinReparto: s.sinReparto, sinClave: s.sinClave, porGmlAgrupacion },
    proyeccion: proyeccion
      ? { mesesY: mY.data.porGml, mesesSiguiente: mS.data.porGml, porAgrupacion: { mesesY: mY.data.porAgrupacion, mesesSiguiente: mS.data.porAgrupacion } }
      : null,
    agrupacionesMaestro: maestro,
    hayCorrida: ctx.referencia !== null,
    corridaDesactualizada: ctx.referencia !== null && kDe(ctx.referencia) !== ctx.kPrimaHoy && !ctx.soloLectura,
    vendidoDeSeguimiento: vendido.data.deSeguimiento,
    corrida: ctx.referencia ? { id: ctx.referencia.id, k_prima: kDe(ctx.referencia), vigente: ctx.referencia.id === ctx.vigente?.id } : null,
    proyeccionApi: proyeccion ? { id: proyeccion.id, nombre: proyeccion.nombre } : null,
    calculadoAt: new Date().toISOString(),
  };
  const inicio = performance.now();
  const { api, cuadres } = armarCobertura(entrada);
  t.anotar("armar", performance.now() - inicio);
  if (!cuadres.stock.cuadra || !cuadres.llegadas.firmes.cuadra || !cuadres.llegadas.posibles.cuadra) console.error("[cobertura] los cuadres de stock o llegadas no cierran", JSON.stringify(cuadres));
  if (cuadres.agrupacion && !cuadres.agrupacion.cuadra) console.error("[cobertura] las partes por agrupación no suman su línea", JSON.stringify(cuadres.agrupacion));
  if (proyeccion && maestro === null) sinMaestro.add(api);
  return listo(api);
}

// ─── Entrada ───

export type UsuarioCobertura = { perfilId: string; rol: Rol };

const sinRespuestaDoble = (r: NextResponse): NextResponse => r.clone() as NextResponse;

/**
 * Lo que corre en el cargador de la caché (una vez por clave, aunque lleguen varias peticiones): con el stock caído hace menos de
 * `TTL_FALLA_STOCK_MS`, el mismo `503` sin calcular; si no, `calcular` con permiso de `semaforoCobertura` (sin cupo a tiempo, `503 lectura_lenta`).
 */
async function calcularProtegido(d: Db, huella: HuellaBaseJson, kPrima: string, t: Tiempos): Promise<Salida<CoberturaApi>> {
  if (Date.now() < stockCaidoHasta) return falla(stockNoDisponible());
  const r = await semaforoCobertura.conPermiso(PLAZO_COLA_COBERTURA_MS, () => calcular(d, huella, kPrima, t));
  return r.cupo ? r.valor : falla(respuestaColaLlena());
}

/**
 * `GET /api/cobertura` (§3.4). Devuelve la cobertura del usuario y el texto de `Server-Timing` (solo nombres y milisegundos; para quien no es admin, solo `total`). La caché guarda el
 * resultado sin usuario; un error (y un stock nulo) nunca se guarda.
 */
export async function obtenerCobertura(usuario: UsuarioCobertura): Promise<Salida<{ cobertura: CoberturaApi | CoberturaSinPlan; serverTiming: string }>> {
  const t = new Tiempos();
  const inicio = performance.now();
  try {
    const d = db();
    // Las asignaciones de TODOS (unas 40 filas) y los perfiles se leen en cada petición, fuera de la caché: dan «Mis GM» del usuario y los compradores
    // del indicador «Por comprador»; un cambio de responsable se ve al instante sin invalidar el resultado cacheado.
    const [huella, huellaMesa, asignaciones, perfiles] = await t.medir("huella", () =>
      Promise.all([leerHuellaBase(d), leerHuellaMesa(d), leerAsignaciones(d), leerPerfiles(d)])
    );
    if (huella.error) return fallaDb(huella.error, "cobertura: leer la huella del flujo");
    if (huellaMesa.error) return fallaDb(huellaMesa.error, "cobertura: leer la huella de la mesa");
    if (asignaciones.error) return fallaDb(asignaciones.error, "cobertura: leer las combinaciones de los responsables");
    if (perfiles.error) return fallaDb(perfiles.error, "cobertura: leer los perfiles de los responsables");
    if (!huella.data || !huellaMesa.data) {
      console.error("[cobertura] huella sin la forma esperada");
      return falla(errorRespuesta(MENSAJE_FALLO, 500));
    }
    const hb = huella.data;
    const hoy = hoyLima();
    const kPrima = hastaPorDefecto(
      hb.cargas.map((c) => c.periodo),
      hoy
    );
    if (kPrima === null) return falla(errorConCodigo(MENSAJE_SIN_MES, 409, "sin_mes"));

    const clave = claveCobertura(hb, huellaMesa.data, hoy);
    const ahora = Date.now();
    const cache = ahora - primeraVez(clave, ahora) < TTL_STOCK_MESA_MS ? cacheReciente : cacheResultado;
    const r = await cache.obtener<NextResponse>(
      clave,
      async () => {
        const x = await calcularProtegido(d, hb, kPrima, t);
        return x.respuesta ? { data: null, error: x.respuesta } : { data: x.data, error: null };
      },
      // Sin el maestro de agrupaciones (todas «Sin nombre»), se responde pero no se guarda: la petición siguiente vuelve a leerlo (R-A6).
      { vigente: (v) => !sinMaestro.has(v) }
    );
    if (r.cacheada) t.anotar("cache", 0);
    if (r.error) return falla(sinRespuestaDoble(r.error));
    if (!r.data) return falla(errorRespuesta(MENSAJE_FALLO, 500));

    const activas = asignaciones.data.filter((a) => a.activo);
    const combinaciones = activas.filter((a) => a.perfil_id === usuario.perfilId).map((a) => ({ genero_id: a.genero_id, mundo_id: a.mundo_id }));
    // Comprador de una línea: solo un responsable VÁLIDO (perfil activo con un rol que puede tener GM, como la matriz de M1b); si no, la línea va a
    // «Sin responsable». Al cliente solo viajan id y nombre (nunca el correo).
    const validos = new Map(perfiles.data.filter((p) => responsableValido(p)).map((p) => [p.id, { id: p.id, nombre: p.nombre }]));
    const deCompradores = activas.filter((a) => validos.has(a.perfil_id));
    const cobertura = recortarParaRol(aplicarUsuario(aplicarResponsables(r.data, deCompradores, [...validos.values()]), combinaciones), usuario.rol);
    t.anotar("total", performance.now() - inicio);
    return listo({ cobertura, serverTiming: t.texto(!esAdmin(usuario.rol)) });
  } catch (e) {
    console.error("[cobertura] no se pudo calcular", e instanceof Error ? sanearMensajeDb(e.message) : e);
    return falla(errorRespuesta(MENSAJE_FALLO, 500));
  }
}
