import "server-only";
import { createHash } from "node:crypto";
import type { NextResponse } from "next/server";
import { error as errorRespuesta, errorConCodigo } from "@/lib/api/respuestas";
import { puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import { hastaPorDefecto } from "@/lib/curvas/anios";
import { CacheDireccion } from "@/lib/direccion/cache";
import { leerHuellaBase } from "@/lib/flujo/consultas";
import { planHorizonte } from "@/lib/flujo/filas";
import { aniosDeCompras, clavesCache, jsonCanonico } from "@/lib/flujo/huella";
import { esMia, type Combinacion } from "@/lib/flujo/mio";
import type { HuellaBaseJson } from "@/lib/flujo/tipos";
import { leerHuellaMesa } from "@/lib/mesa/consultas";
import { contextoStockEstricto, db, leerCtx, resumenesDeLaminas, valoresDeCorrida, ventaPorAgrupacion, type Ctx, type ResumenesLaminas } from "@/lib/mesa/servicio";
import type { ContextoStock } from "@/lib/mesa/servicio-stock";
import { leerMesesDeAnio } from "@/lib/proyeccion/consultas";
import { falla, fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { proyeccionDeCompras } from "@/lib/proyeccion/viva";
import { leerAsignacionesActivasDe } from "@/lib/responsables/consultas";
import { hoyLima } from "@/lib/tiendas/estado";
import { anioDeMesa, armarCobertura, horizonteCobertura, type AnioMesa, type CandidataCobertura, type EntradaCobertura, type LaminaInsumo, type RecepcionCobertura } from "./insumos";
import { COBERTURA_POR_DEFECTO, COMPRADOR_VE_CIFRAS_PLAN, VERSION_METODO_COBERTURA } from "./parametros";
import type { CoberturaApi, LineaCoberturaApi } from "./tipos-api";

/**
 * Servicio de `GET /api/cobertura` (ficha 16 §3.4, M16). Lee con `supabaseAdmin()` (a través de los servicios de la mesa, del Flujo y de 07k), arma
 * con las funciones puras de `insumos.ts` y cachea el resultado SIN nada del usuario; `mia`, `mis_gm` y la omisión de cifras por rol se aplican
 * después. No elige proyección: usa la del Flujo (`proyeccionDeCompras` con el `anio` de `planHorizonte`), como `paresDelPlan` de M15.
 *
 * Un contexto de stock fallido o nulo es `503 stock_no_disponible` y no se cachea: con stock 0 todo saldría «corto».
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
/** Meses de la proyección del Flujo por GML (doce valores), por `clavesCache(huella).proyeccion|id|año`. */
const cacheMeses = new CacheDireccion<Record<string, number[]>>();

export function vaciarCacheCobertura(): void {
  cacheResultado.vaciar();
  cacheReciente.vaciar();
  cacheMeses.vaciar();
  vistaPrimero.clear();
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
  /** Solo nombres y milisegundos, sin datos. */
  texto(): string {
    return this.marcas.map(([n, ms]) => `${n};dur=${ms.toFixed(1)}`).join(", ");
  }
}

// ─── Por usuario (paso 6 de §3.4) ───

const CAMPOS_PLAN = ["aprobada", "estado", "fuente", "cierre", "vendido", "total_siguiente", "aperturas"] as const;

/**
 * Pregunta 3 de §11: si el comprador no debe ver las cifras del plan, se le omiten `cierre`, `vendido`, `total_siguiente`, `aperturas`, `fuente`,
 * `estado`, `aprobada` e `infantil` (la venta por mes sigue: sin ella no hay IMI, y es la misma información que el Flujo). Los demás roles, todo.
 */
export function recortarParaRol(api: CoberturaApi, rol: Rol, compradorVeCifras: boolean = COMPRADOR_VE_CIFRAS_PLAN): CoberturaApi {
  if (puedeEditarMaestros(rol) || compradorVeCifras) return api;
  const lineas = api.lineas.map((l) => {
    const copia: LineaCoberturaApi = { ...l };
    for (const c of CAMPOS_PLAN) delete copia[c];
    return copia;
  });
  const { infantil, ...resto } = api;
  void infantil;
  return { ...resto, lineas };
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

async function mesesDeAnio(d: Db, claveProyeccion: string, proyeccionId: string, anio: number): Promise<Salida<MesesPorGml>> {
  const r = await cacheMeses.obtener(`${claveProyeccion}|${proyeccionId}|${anio}`, async () => {
    const x = await leerMesesDeAnio(d, proyeccionId, anio, null);
    if (x.error) return { data: null, error: x.error };
    const porGml: Record<string, number[]> = {};
    for (const f of x.data) {
      if (!f.meses) continue;
      const s = (porGml[f.gml_id] ??= Array.from({ length: 12 }, () => 0));
      for (let i = 0; i < 12; i++) s[i] += Number(f.meses[i] ?? 0) || 0;
    }
    return { data: porGml, error: null };
  });
  if (r.error) return fallaDb(r.error, "cobertura: leer los meses de la proyección");
  return listo(new Map(Object.entries(r.data ?? {})));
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
async function stockEstricto(ctx: Ctx): Promise<Salida<ContextoStock>> {
  try {
    const r = await contextoStockEstricto(ctx);
    if (r.respuesta) {
      console.error(`[cobertura] stock y llegadas no disponibles (estado ${r.respuesta.status})`);
      return falla(errorConCodigo(MENSAJE_STOCK_NO_DISPONIBLE, 503, "stock_no_disponible"));
    }
    if (!r.data) {
      console.error("[cobertura] stock y llegadas no disponibles: el mes publicado no tiene carga");
      return falla(errorConCodigo(MENSAJE_STOCK_NO_DISPONIBLE, 503, "stock_no_disponible"));
    }
    return listo(r.data);
  } catch (e) {
    console.error("[cobertura] stock y llegadas no disponibles", e instanceof Error ? e.message : e);
    return falla(errorConCodigo(MENSAJE_STOCK_NO_DISPONIBLE, 503, "stock_no_disponible"));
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

/** El cálculo completo sin usuario. */
async function calcular(d: Db, huella: HuellaBaseJson, kPrima: string, t: Tiempos): Promise<Salida<CoberturaApi>> {
  const p = COBERTURA_POR_DEFECTO;
  const ctx0 = await t.medir("ctx", () => leerCtx(p.anio_mesa ?? undefined));
  if (ctx0.respuesta) return ctx0;
  const primero = ctx0.data;
  const proyP = t.medir("proyeccion", () => proyeccionDelFlujo(d, huella, primero.kPrimaHoy));
  const stockP = t.medir("stock", () => stockEstricto(primero));

  // §5.1: `Y` = año(k') solo con corrida de Claudio del año y al menos una aprobación vigente; si no, el anterior.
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
  const resumenes = rs.data;

  const [proy, stock] = await Promise.all([proyP, stockP]);
  if (stock.respuesta) return stock;
  if (proy.respuesta) return proy;

  const hz = horizonteCobertura(ctx.kPrimaHoy, anio.anio);
  const hayMesesY = hz.meses.some((m) => m.startsWith(String(anio.anio)));
  const gmlIds = [...new Set(resumenes.vinculos.filter((v) => resumenes.incluidas.some((l) => l.id === v.lamina_id)).map((v) => v.gml_id))].sort();

  // Meses de la proyección del Flujo (Y solo si la grilla tiene meses de Y) y lo vendido (solo si hay resto de Y que repartir), en paralelo.
  const proyeccion = proy.data;
  const [mY, mS, vendido] = await Promise.all([
    proyeccion && hayMesesY ? t.medir("meses_y", () => mesesDeAnio(d, proyeccion.clave, proyeccion.id, anio.anio)) : Promise.resolve(listo<MesesPorGml>(new Map())),
    proyeccion ? t.medir("meses_y1", () => mesesDeAnio(d, proyeccion.clave, proyeccion.id, anio.anio + 1)) : Promise.resolve(listo<MesesPorGml>(new Map())),
    hayMesesY ? t.medir("vendido", () => vendidoPorGml(ctx, gmlIds)) : Promise.resolve(listo({ porGml: new Map<string, number>(), deSeguimiento: false })),
  ]);
  if (mY.respuesta) return mY;
  if (mS.respuesta) return mS;
  if (vendido.respuesta) return vendido;

  const s = stock.data;
  const sumaPorGml = (m: ReadonlyMap<string, readonly { unidades: number }[]>) => new Map([...m].map(([g, xs]) => [g, xs.reduce((a, x) => a + x.unidades, 0)]));
  const candidatas: CandidataCobertura[] = [...s.candidatasPorGml.values()].flat().map((c) => ({ gml_id: c.gml_id, periodo: c.periodo, vencida: c.vencida, pendiente: c.pendiente, estado_compra: c.estado_compra }));
  const recepciones: RecepcionCobertura[] = [...s.recepcionesPorGml.values()].flat().map((r) => ({ gml_id: r.gml_id, periodo: r.periodo, unidades: r.unidades }));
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
    stock: { porGml: sumaPorGml(s.stockPorGml), candidatas, recepciones, sinReparto: s.sinReparto, sinClave: s.sinClave },
    proyeccion: proyeccion ? { mesesY: mY.data, mesesSiguiente: mS.data } : null,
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
  return listo(api);
}

// ─── Entrada ───

export type UsuarioCobertura = { perfilId: string; rol: Rol };

const sinRespuestaDoble = (r: NextResponse): NextResponse => r.clone() as NextResponse;

/**
 * `GET /api/cobertura` (§3.4). Devuelve la cobertura del usuario y el texto de `Server-Timing` (solo nombres y milisegundos). La caché guarda el
 * resultado sin usuario; un error (y un stock nulo) nunca se guarda.
 */
export async function obtenerCobertura(usuario: UsuarioCobertura): Promise<Salida<{ cobertura: CoberturaApi; serverTiming: string }>> {
  const t = new Tiempos();
  const inicio = performance.now();
  try {
    const d = db();
    const [huella, huellaMesa, asignaciones] = await t.medir("huella", () => Promise.all([leerHuellaBase(d), leerHuellaMesa(d), leerAsignacionesActivasDe(d, usuario.perfilId)]));
    if (huella.error) return fallaDb(huella.error, "cobertura: leer la huella del flujo");
    if (huellaMesa.error) return fallaDb(huellaMesa.error, "cobertura: leer la huella de la mesa");
    if (asignaciones.error) return fallaDb(asignaciones.error, "cobertura: leer tus combinaciones");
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
    const r = await cache.obtener<NextResponse>(clave, async () => {
      const x = await calcular(d, hb, kPrima, t);
      return x.respuesta ? { data: null, error: x.respuesta } : { data: x.data, error: null };
    });
    if (r.cacheada) t.anotar("cache", 0);
    if (r.error) return falla(sinRespuestaDoble(r.error));
    if (!r.data) return falla(errorRespuesta(MENSAJE_FALLO, 500));

    const combinaciones = asignaciones.data.map((a) => ({ genero_id: a.genero_id, mundo_id: a.mundo_id }));
    const cobertura = recortarParaRol(aplicarUsuario(r.data, combinaciones), usuario.rol);
    t.anotar("total", performance.now() - inicio);
    return listo({ cobertura, serverTiming: t.texto() });
  } catch (e) {
    console.error("[cobertura] no se pudo calcular", e instanceof Error ? e.message : e);
    return falla(errorRespuesta(MENSAJE_FALLO, 500));
  }
}
