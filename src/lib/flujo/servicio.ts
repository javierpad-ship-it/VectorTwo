import "server-only";
import type { NextResponse } from "next/server";
import { errorConCodigo } from "@/lib/api/respuestas";
import { hastaPorDefecto } from "@/lib/curvas/anios";
import { leerVigentes } from "@/lib/intercompany/servicio";
import { construirConfigFlujo, type ConfigFlujo } from "@/lib/marcas/gml/flujo";
import { huellaFlujo } from "@/lib/marcas-barrer/huellas";
import { leerRepartosVigentes } from "@/lib/marcas-barrer/servicio";
import { temporadasDeVersion } from "@/lib/marcas-barrer/reglas";
import { leerCerradaParaFlujo, leerFilasDeFotoParaFlujo, type CerradaParaFlujo } from "@/lib/proyeccion/servicio";
import type { OrigenProyeccionFlujoApi } from "@/lib/proyeccion/tipos-viva";
import { mensajeSinProyeccion } from "@/lib/proyeccion/viva-reglas";
import { falla, fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { hoyLima } from "@/lib/tiendas/estado";
import type { CompraRegistro, DestinoCompra, EntregaRegistro, LineaRegistro, Mes, RecepcionRegistro, RepartoRegistro, TipoLinea } from "@/lib/compras/tipos";
import { cacheResultado, cacheStock, contar, lecturaCacheada, type CacheLectura } from "./cache";
import {
  ESTADOS_LECTURA_FLUJO_CON_POSIBLES,
  guardarParametrosDb,
  leerConfiguracion,
  leerHuellaBase,
  leerParametrosDb,
  leerRegistrosCompras,
  leerStockFlujo,
  type ConfiguracionLeida,
  type ParametrosDb,
} from "./consultas";
import type { ParametrosFlujo, ConciliacionQuery, FlujoQuery } from "./esquemas";
import { claveDeFila, mesesEntre, planHorizonte, sumarMes, type ClaveFila, type PlanHorizonte } from "./filas";
import { aniosDeCompras, clavesCache, huellaCalculoFlujo, type ClavesCache } from "./huella";
import { cambioVsFotoPorAnio, cambiosVsFotoPorClave, clavesSinDecidir, saludBarata } from "./origen";
import { extenderDemanda, fueraDeRango, imi, vpm } from "./imi";
import type { ResolverMarcas } from "./ingresos";
import {
  aFilaListaApi,
  armarHuecosApi,
  aTotalesApi,
  armarConciliacionApi,
  calcularFlujo,
  meses12De,
  resumenTarjeta,
  rutaDe,
  type EntradaCalculoFlujo,
  type FilaCalculada,
  type NodoFlujo,
  type NombresFlujo,
  type ParametrosCalculo,
  type RegistrosCompras,
  type ResultadoFlujo,
  type TotalesCalculados,
} from "./modelo";
import { esMia, type Combinacion } from "./mio";
import { stockPorFila, type StockMes } from "./stock";
import {
  IMI_MAX,
  IMI_MIN,
  MESES_TARJETA,
  PARALELO_STOCK,
  UMBRAL_CONCILIACION_PCT,
  UMBRAL_CONCILIACION_U,
  TEMPORADAS_DEFECTO,
  type HuellaBaseJson,
  type RelojFlujo,
  type StockFlujoJson,
} from "./tipos";
import {
  ESTADO_HTTP_ERROR_FLUJO,
  MENSAJE_ERROR_FLUJO,
  type CatalogoFlujoApi,
  type CodigoErrorFlujo,
  type ConciliacionApi,
  type ConciliacionFilaApi,
  type DatosFlujoApi,
  type FlujoApi,
  type HuecosApi,
  type NodoCatalogoFlujoApi,
  type ParametrosFlujoApi,
  type RepartoFlujoApi,
  type ReglaFlujoApi,
  type SugerenciaApi,
} from "./tipos-api";

/**
 * Servicio del flujo de M8 (solo servidor; ficha 08, §0.2, §0.6, §3 y §5). Orquesta las lecturas (huella barata primero; después,
 * en paralelo, cerrada, stock, configuración, compras, reglas y repartos), arma la entrada de `calcularFlujo` y cachea el resultado
 * por huella. Nada aquí escribe compras: la única escritura es `flujo_parametros` (una fila). Las lecturas de M7, M12 y M13 van
 * SIEMPRE por sus servicios (`leerCerradaParaFlujo`, `leerRepartosVigentes`, `leerVigentes`): nunca por sus rutas (`requirePlanner`,
 * el comprador recibiría `403`) ni por sus tablas.
 *
 * El resultado cacheado es COMPARTIDO entre usuarios: se calcula sin «mis líneas» y la marca `mia` se pone por petición.
 */

// ─── Errores ───

/** La respuesta `{ error, codigo }` de un error del flujo, con su estado y su texto en castellano (lo usan también las rutas). */
export const respuestaDeErrorFlujo = (codigo: CodigoErrorFlujo, mensaje?: string): NextResponse =>
  errorConCodigo(mensaje ?? MENSAJE_ERROR_FLUJO[codigo], ESTADO_HTTP_ERROR_FLUJO[codigo], codigo);

const errorFlujo = (codigo: CodigoErrorFlujo, mensaje?: string): Salida<never> => falla(respuestaDeErrorFlujo(codigo, mensaje));

// ─── Parámetros ───

export const PARAMETROS_POR_DEFECTO: ParametrosFlujoApi = {
  imi_min: IMI_MIN,
  imi_max: IMI_MAX,
  meses_tarjeta: MESES_TARJETA,
  extender_horizonte: true,
  temporadas: TEMPORADAS_DEFECTO,
  umbral_conciliacion_u: UMBRAL_CONCILIACION_U,
  umbral_conciliacion_pct: UMBRAL_CONCILIACION_PCT,
  usuario_nombre: null,
  updated_at: null,
};

/** La fila de `flujo_parametros` en la forma de la API; sin fila (todavía no se guardó nada), los valores por defecto. */
export function aParametrosApi(fila: ParametrosDb | null): ParametrosFlujoApi {
  if (!fila) return { ...PARAMETROS_POR_DEFECTO, temporadas: temporadasDeVersion(null) };
  return {
    imi_min: Number(fila.imi_min),
    imi_max: Number(fila.imi_max),
    meses_tarjeta: fila.meses_tarjeta,
    extender_horizonte: fila.extender_horizonte,
    temporadas: temporadasDeVersion(fila.temporadas),
    umbral_conciliacion_u: fila.umbral_conciliacion_u,
    umbral_conciliacion_pct: Number(fila.umbral_conciliacion_pct),
    usuario_nombre: fila.usuario_nombre,
    updated_at: fila.updated_at,
  };
}

/** `GET /api/flujo/parametros`. */
export async function leerParametros(d: Db): Promise<Salida<ParametrosFlujoApi>> {
  const r = await leerParametrosDb(d);
  if (r.error) return fallaDb(r.error, "flujo: leer los parámetros");
  return listo(aParametrosApi(r.data));
}

export type ActorFlujo = { id: string; nombre: string | null };

/** `PUT /api/flujo/parametros`: reemplaza la fila única. Cambiar las temporadas deja obsoletos los repartos de M12 (su `huella_config`). */
export async function guardarParametros(d: Db, cuerpo: ParametrosFlujo, actor: ActorFlujo): Promise<Salida<ParametrosFlujoApi>> {
  const r = await guardarParametrosDb(d, { ...cuerpo, perfil_id: actor.id, usuario_nombre: actor.nombre });
  if (r.error) return fallaDb(r.error, "flujo: guardar los parámetros");
  return listo(aParametrosApi(r.data));
}

const aParametrosCalculo = (p: ParametrosFlujoApi): ParametrosCalculo => ({
  imi_min: p.imi_min,
  imi_max: p.imi_max,
  meses_tarjeta: p.meses_tarjeta,
  extender_horizonte: p.extender_horizonte,
  umbral_conciliacion_u: p.umbral_conciliacion_u,
  umbral_conciliacion_pct: p.umbral_conciliacion_pct,
});

// ─── Configuración (02b) y nombres ───

type Configuracion = ConfiguracionLeida & {
  config: ConfigFlujo;
  /** `huellaFlujo(config)` de HOY (para `config_cambiada`). */
  huella: string;
  nodos: Map<string, NodoFlujo>;
  resolver: ResolverMarcas;
  nombres: NombresFlujo;
  nombre_marca: Map<string, string>;
};

function construirNombres(c: ConfiguracionLeida): NombresFlujo {
  const nodos: Record<string, NodoCatalogoFlujoApi> = {};
  const indice = c.gml.estado.nodos;
  for (const n of indice.values()) {
    nodos[n.id] = {
      genero_id: n.genero_id,
      mundo_id: n.mundo_id,
      linea_id: n.linea_id,
      genero: n.genero,
      mundo: n.mundo,
      linea: n.linea,
      equivalencia: null,
      nivel: n.nivel_planificacion === "GMLE" ? "GMLE" : "GML",
    };
  }
  for (const e of c.equivalencias) {
    const n = indice.get(e.genero_mundo_linea_id);
    if (!n) continue;
    nodos[e.id] = { genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: n.linea_id, genero: n.genero, mundo: n.mundo, linea: n.linea, equivalencia: e.nombre, nivel: "GMLE" };
  }
  const responsables: CatalogoFlujoApi["responsables"] = {};
  for (const a of c.asignaciones) responsables[`${a.genero_id}|${a.mundo_id}`] = { perfil_id: a.perfil_id, nombre: c.perfiles.get(a.perfil_id) ?? "—" };
  return {
    nodos,
    agrupaciones: Object.fromEntries(c.gml.estado.agrupaciones.map((a) => [a.id, a.nombre])),
    responsables,
    marcas: Object.fromEntries(c.gml.estado.marcas.map((m) => [m.id, m.nombre])),
  };
}

function armarConfiguracion(c: ConfiguracionLeida): Configuracion {
  const config = construirConfigFlujo(c.gml.estado, c.equivalencias.map((e) => ({ id: e.id, genero_mundo_linea_id: e.genero_mundo_linea_id })));
  const unidadDe = (id: string) => config.unidadDe.get(id) ?? id;
  const nombres = construirNombres(c);
  return {
    ...c,
    config,
    huella: huellaFlujo(config),
    nodos: new Map([...c.gml.estado.nodos.values()].map((n) => [n.id, { genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: n.linea_id }])),
    resolver: { unidadDeMarca: unidadDe, agrupacionDeMarca: (id) => config.marcas.get(unidadDe(id))?.agrupacion_marca_id ?? null },
    nombres,
    nombre_marca: new Map(Object.entries(nombres.marcas)),
  };
}

// ─── Lecturas cacheadas ───

/** Ejecuta `f` sobre cada elemento con a lo sumo `limite` en vuelo; conserva el orden. */
async function enParalelo<T, R>(items: readonly T[], limite: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const salida = new Array<R>(items.length);
  let siguiente = 0;
  const trabajadores = Array.from({ length: Math.min(limite, items.length) }, async () => {
    for (;;) {
      const i = siguiente++;
      if (i >= items.length) return;
      salida[i] = await f(items[i]);
    }
  });
  await Promise.all(trabajadores);
  return salida;
}

/**
 * El JSON de `stock_flujo` de una carga (LRU de 26 entradas). La carga publicada es inmutable, pero `stock_flujo` agrega con
 * `tiendas` (activo, tipo) y `marcas` (conjuntos) al llamarse: la clave es `carga_id` + la huella de esas dos tablas (`claves.stock`),
 * así que desactivar una tienda o mover una marca a un conjunto vuelve a llamarla.
 */
function stockDeCarga(d: Db, cargaId: string, claveStock: string): Promise<Salida<StockFlujoJson>> {
  return cacheStock.obtener(`${cargaId}|${claveStock}`, async () => {
    contar("stock");
    const r = await leerStockFlujo(d, cargaId);
    if (r.error || !r.data) return fallaDb(r.error as NonNullable<typeof r.error>, "flujo: leer el stock del mes");
    return listo(r.data);
  });
}

// ─── El flujo calculado ───

export type FlujoCalculado = {
  /**
   * `huellaCalculoFlujo`: cambia si cambia cualquier cosa que el cálculo lea. NO depende del modo de «Incluir compras sin OC» (08j, decisión 471):
   * la usan la caché de agrupadores de las llegadas y `datos.huella`; la clave del resultado es `claveResultadoFlujo`.
   */
  huella: string;
  k_prima: Mes;
  plan: PlanHorizonte;
  cerrada: CerradaParaFlujo;
  parametros: ParametrosFlujoApi;
  configuracion: Configuracion;
  entrada: EntradaCalculoFlujo;
  /** SIN «mis líneas» (`mia = false`): compartido entre usuarios. */
  resultado: ResultadoFlujo;
  repartos: RepartoFlujoApi[];
  reglas: ReglaFlujoApi[];
  por_clave: Map<string, FilaCalculada>;
  /** `compra_id → revision` de las compras leídas (las que cuentan y los borradores; para `SugerenciaApi.revision`). */
  revision_por_compra: Map<string, number>;
  /** `entrega_id →` la sugerencia de la conciliación (mes X y unidades). */
  sugerencias: Map<string, { periodo: Mes; unidades: number }>;
  /** 07k §3.3: de dónde sale la demanda (la viva, su foto o la cerrada), sus cambios frente a la foto de referencia y la salud barata. */
  origen: OrigenProyeccionFlujoApi;
  /** 07k §3.3: por clave de fila, el Δ de la demanda del horizonte frente a la foto de referencia (solo las que cambiaron). */
  cambio_vs_foto: Map<string, number>;
  /** 07k §3.3: claves con algún registro base sin decidir que hoy bloquearía el cierre. */
  sin_decidir: Set<string>;
};

/** Texto de la clave del stock de filas: depende de las cargas publicadas, de la configuración de marcas y de `k'`. */
const claveStockFilas = (c: ClavesCache, kp: Mes) => `${c.cargas}|${c.config}|${kp}`;

/**
 * Una sola sugerencia por entrega para la pantalla de compras: la del mes más antiguo (en un lote, las unidades de ese mes se suman
 * entre sus filas).
 */
export function sugerenciasPorEntrega(filas: readonly FilaCalculada[]): Map<string, { periodo: Mes; unidades: number }> {
  const por = new Map<string, Map<Mes, number>>();
  for (const f of filas) {
    for (const m of f.conciliacion) {
      for (const s of m.sugerencias) {
        let meses = por.get(s.entrega_id);
        if (!meses) {
          meses = new Map();
          por.set(s.entrega_id, meses);
        }
        meses.set(m.periodo, (meses.get(m.periodo) ?? 0) + s.unidades);
      }
    }
  }
  const salida = new Map<string, { periodo: Mes; unidades: number }>();
  for (const [entrega, meses] of por) {
    const primero = [...meses.keys()].sort()[0];
    salida.set(entrega, { periodo: primero, unidades: meses.get(primero) ?? 0 });
  }
  return salida;
}

/** 08j: el modo del cálculo. `incluyeSinOc` ausente = `true` (las compras sin OC suman, decisión 468). */
export type ModoFlujo = { incluyeSinOc?: boolean };

/** La clave del resultado en `cacheResultado` (08j, decisión 471): la huella del cálculo más el modo. */
export const claveResultadoFlujo = (huella: string, incluyeSinOc: boolean): string => `${huella}|sin_oc=${incluyeSinOc ? 1 : 0}`;

/**
 * El flujo calculado con los datos de hoy. `flujo_huella_base()` primero (≤ 0,15 s, sin caché); si nada cambió, sale de la caché del
 * resultado; si cambió algo, solo se releen las lecturas cuya parte de la huella cambió (p. ej. tras confirmar un ingreso, solo las
 * compras). En frío, las lecturas van en paralelo.
 *
 * 08j: `modo.incluyeSinOc` (por defecto `true`) decide si las compras sin OC suman. Los dos modos comparten las lecturas: si el otro modo de la
 * misma huella ya está calculado, se parte de su entrada y solo se vuelve a correr `calcularFlujo`.
 */
export async function obtenerFlujo(d: Db, modo: ModoFlujo = {}): Promise<Salida<FlujoCalculado>> {
  const incluyeSinOc = modo.incluyeSinOc ?? true;
  const base = await leerHuellaBase(d);
  if (base.error || !base.data) return fallaDb(base.error as NonNullable<typeof base.error>, "flujo: leer la huella");
  const huellaBase = base.data;
  const hoy = hoyLima();
  const mesLima = hoy.slice(0, 7);
  const huella = huellaCalculoFlujo(huellaBase, mesLima);
  const cache = cacheResultado as CacheLectura<FlujoCalculado>;
  return cache.obtener(claveResultadoFlujo(huella, incluyeSinOc), async () => {
    const otro = cache.mirar(claveResultadoFlujo(huella, !incluyeSinOc));
    return otro ? listo(conResultado(otro, incluyeSinOc)) : calcular(d, huellaBase, huella, hoy, incluyeSinOc);
  });
}

/** El mismo flujo con el otro modo: la misma entrada (las mismas lecturas) y un `calcularFlujo` nuevo. */
function conResultado(f: FlujoCalculado, incluyeSinOc: boolean): FlujoCalculado {
  const entrada: EntradaCalculoFlujo = { ...f.entrada, incluye_sin_oc: incluyeSinOc };
  contar("calculos");
  const resultado = calcularFlujo(entrada);
  return { ...f, entrada, resultado, por_clave: new Map(resultado.filas.map((x) => [x.clave, x])), sugerencias: sugerenciasPorEntrega(resultado.filas) };
}

async function calcular(d: Db, huellaBase: HuellaBaseJson, huella: string, hoy: string, incluyeSinOc: boolean): Promise<Salida<FlujoCalculado>> {
  const claves = clavesCache(huellaBase);
  const mesLima = hoy.slice(0, 7);

  const publicados = huellaBase.cargas.map((c) => c.periodo);
  const kPrima = hastaPorDefecto(publicados, hoy);
  if (kPrima === null) return errorFlujo("sin_mes", "Todavía no hay meses publicados en Venta y stock.");
  const plan = planHorizonte(kPrima, aniosDeCompras(huellaBase));
  if (plan === null) return errorFlujo("sin_proyeccion", mensajeSinProyeccion(huellaBase.proyeccion_compras.viva));

  const meses13 = mesesEntre(sumarMes(kPrima, -12), kPrima);
  const cargaDe = new Map(huellaBase.cargas.map((c) => [c.periodo, c.carga_id]));
  const conCarga = meses13.filter((m) => cargaDe.has(m));

  const [cerrada, configuracion, compras, reglas, repartos, parametros, stockCrudo] = await Promise.all([
    lecturaCacheada<CerradaParaFlujo>("cerrada", `${claves.proyeccion}|${plan.anio}`, async () => {
      contar("cerrada");
      return leerCerradaParaFlujo(plan.anio);
    }),
    lecturaCacheada<Configuracion>("configuracion", claves.config, async () => {
      contar("configuracion");
      const r = await leerConfiguracion(d);
      if (r.error || !r.data) return fallaDb(r.error as NonNullable<typeof r.error>, "flujo: leer la configuración de marcas");
      return listo(armarConfiguracion(r.data));
    }),
    lecturaCacheada<RegistrosCompras>("compras", claves.compras, async () => {
      contar("compras");
      // 08h T3b: también los borradores (las compras sin OC); `calcularFlujo` decide si suman con `incluye_sin_oc` (08j).
      const r = await leerRegistrosCompras(d, { estados: ESTADOS_LECTURA_FLUJO_CON_POSIBLES });
      if (r.error || !r.data) return fallaDb(r.error as NonNullable<typeof r.error>, "flujo: leer las compras");
      return listo(r.data);
    }),
    lecturaCacheada<ReglaFlujoApi[]>("reglas", `${claves.reglas}|${kPrima}|${plan.horizonte.hasta}`, async () => {
      contar("reglas");
      const r = await leerVigentes(d, sumarMes(kPrima, -11), plan.horizonte.hasta);
      if (r.respuesta) return falla(r.respuesta);
      return listo(
        r.data.reglas.map((x) => ({
          id: x.id,
          marca_id: x.marca_id,
          marca: x.marca,
          gml_id: x.genero_mundo_linea_id,
          equivalencia_id: x.equivalencia_id,
          vigente_desde: x.vigente_desde,
          hasta_derivado: x.hasta_derivado,
          imi_min: x.imi_min,
          imi_max: x.imi_max,
          pct_directo: x.pct_directo,
        }))
      );
    }),
    lecturaCacheada<RepartoFlujoApi[]>("repartos", claves.repartos, async () => {
      contar("repartos");
      const r = await leerRepartosVigentes(d, null);
      if (r.respuesta) return falla(r.respuesta);
      return listo(
        r.data.repartos.map((x) => ({
          marca_id: x.marca_id,
          marca: "",
          reparto_id: x.reparto_id,
          version: x.version,
          // `por_mes` no se usa para repartir lotes: sus filas traen la temporada como las de `por_temporada`.
          modo: x.modo === "anual" ? ("anual" as const) : ("por_temporada" as const),
          alcance: x.alcance,
          error_reparto_pp: x.error_reparto_pp,
          temporadas_usadas: x.temporadas_usadas,
          filas: x.filas,
        }))
      );
    }),
    lecturaCacheada<ParametrosFlujoApi>("parametros", claves.parametros, async () => {
      contar("parametros");
      return leerParametros(d);
    }),
    enParalelo(conCarga, PARALELO_STOCK, (m) => stockDeCarga(d, cargaDe.get(m) as string, claves.stock)),
  ]);
  for (const r of [cerrada, configuracion, compras, reglas, repartos, parametros]) if (r.respuesta) return falla(r.respuesta);
  for (const r of stockCrudo) if (r.respuesta) return falla(r.respuesta);
  const cfg = configuracion.data as Configuracion;

  // El stock repartido en filas depende de la configuración de marcas: se cachea por (cargas, configuración, k').
  const stock = await lecturaCacheada<Map<Mes, StockMes>>("stock_filas", claveStockFilas(claves, kPrima), async () => {
    contar("stock_filas");
    const mapa = new Map<Mes, StockMes>();
    conCarga.forEach((mes, i) => {
      const json = stockCrudo[i].data as StockFlujoJson;
      mapa.set(mes, { ...stockPorFila(json, cfg.config), periodo: mes });
    });
    return listo(mapa);
  });
  if (stock.respuesta) return falla(stock.respuesta);

  const cerradaData = cerrada.data as CerradaParaFlujo;
  // 07k §3.3: las filas de la foto de referencia, para el sello «Cambió» (una foto no cambia: se leen una vez por id). Si es la que se lee (cálculo
  // en curso) o no hay, no hay sello. Si su lectura falla, el Flujo sigue sin sellos: son informativos.
  const fotoRef = cerradaData.fuente === "viva" ? cerradaData.foto_referencia : null;
  let filasFoto: CerradaParaFlujo["filas"] | null = null;
  if (fotoRef) {
    const f = await leerFilasDeFotoParaFlujo(fotoRef.id, cerradaData.anios);
    filasFoto = f.respuesta ? null : f.data;
  }
  const parametrosApi = parametros.data as ParametrosFlujoApi;
  const repartosApi = (repartos.data as RepartoFlujoApi[]).map((x) => ({ ...x, marca: cfg.nombre_marca.get(x.marca_id) ?? x.marca_id }));
  const reglasApi = reglas.data as ReglaFlujoApi[];
  const registros = compras.data as RegistrosCompras;

  const reloj: RelojFlujo = { k_prima: kPrima, k: cerradaData.proyeccion.hasta_periodo, hoy_lima: mesLima };
  const entrada: EntradaCalculoFlujo = {
    reloj,
    horizonte: plan.horizonte,
    cubre: plan.cubre,
    parametros: aParametrosCalculo(parametrosApi),
    cerrada: { filas: cerradaData.filas, version_metodo: cerradaData.version_metodo, huella_flujo: cerradaData.huella_flujo, periodo_referencia: cerradaData.periodo_referencia },
    huella_flujo_hoy: cfg.huella,
    stock: stock.data as Map<Mes, StockMes>,
    compras: registros,
    reglas: reglasApi,
    resolver: cfg.resolver,
    nodos: cfg.nodos,
    mis_combinaciones: [],
    incluye_sin_oc: incluyeSinOc,
  };
  contar("calculos");
  const resultado = calcularFlujo(entrada);
  const origen: OrigenProyeccionFlujoApi = {
    id: cerradaData.proyeccion.id,
    nombre: cerradaData.proyeccion.nombre,
    fuente: cerradaData.fuente,
    motivo_foto: cerradaData.motivo_foto,
    cubre: cerradaData.cubre,
    revision: cerradaData.revision,
    actualizada_at: cerradaData.revision_at ?? cerradaData.proyeccion.updated_at,
    hasta_periodo: cerradaData.proyeccion.hasta_periodo,
    foto_referencia: cerradaData.foto_referencia,
    cambio_vs_foto_u: cambioVsFotoPorAnio(cerradaData.filas, filasFoto),
    salud_barata: saludBarata(cerradaData.filas, cerradaData.proyeccion.hasta_periodo, kPrima, cerradaData.fuente),
  };

  return listo({
    huella,
    k_prima: kPrima,
    plan,
    cerrada: cerradaData,
    parametros: parametrosApi,
    configuracion: cfg,
    entrada,
    resultado,
    repartos: repartosApi,
    reglas: reglasApi,
    por_clave: new Map(resultado.filas.map((f) => [f.clave, f])),
    revision_por_compra: new Map(registros.compras.map((c) => [c.id, c.revision])),
    sugerencias: sugerenciasPorEntrega(resultado.filas),
    origen,
    cambio_vs_foto: cambiosVsFotoPorClave(cerradaData.filas, filasFoto, resultado.periodos.slice(1)),
    sin_decidir: clavesSinDecidir(cerradaData.filas, cerradaData.fuente),
  });
}

// ─── Por petición: «mis líneas», filtros y serialización ───

/** Mis combinaciones género × mundo (M1b): de las que soy responsable. */
export function combinacionesDe(f: FlujoCalculado, perfilId: string): Combinacion[] {
  const vistas = new Set<string>();
  const salida: Combinacion[] = [];
  for (const a of f.configuracion.asignaciones) {
    const k = `${a.genero_id}|${a.mundo_id}`;
    if (a.perfil_id !== perfilId || vistas.has(k)) continue;
    vistas.add(k);
    salida.push({ genero_id: a.genero_id, mundo_id: a.mundo_id });
  }
  return salida;
}

export const esDelNodo = (f: FlujoCalculado, gmlId: string): NodoFlujo | undefined => f.configuracion.nodos.get(gmlId);

/** La fila con su marca `mia` para este usuario (el resultado cacheado no la lleva). */
export function conMia(f: FlujoCalculado, fila: FilaCalculada, combos: readonly Combinacion[]): FilaCalculada {
  const nodo = esDelNodo(f, fila.gml_id);
  return { ...fila, mia: nodo ? esMia({ genero_id: nodo.genero_id, mundo_id: nodo.mundo_id }, combos) : false };
}

export type FiltrosArbol = { genero_id?: string; mundo_id?: string; linea_id?: string; agrupacion_marca_id?: string; mio?: boolean };

export function pasaArbol(f: FlujoCalculado, fila: FilaCalculada, filtros: FiltrosArbol): boolean {
  const nodo = esDelNodo(f, fila.gml_id);
  if (filtros.genero_id !== undefined && nodo?.genero_id !== filtros.genero_id) return false;
  if (filtros.mundo_id !== undefined && nodo?.mundo_id !== filtros.mundo_id) return false;
  if (filtros.linea_id !== undefined && nodo?.linea_id !== filtros.linea_id) return false;
  if (filtros.agrupacion_marca_id !== undefined && fila.agrupacion_marca_id !== filtros.agrupacion_marca_id) return false;
  if (filtros.mio === true && !fila.mia) return false;
  return true;
}

/** El chip «Solo» de Huecos y Flujo: por la peor señal de los próximos `n` meses («Falta» incluye el quiebre: en los dos hay que comprar). */
export function pasaSolo(fila: FilaCalculada, solo: FlujoQuery["solo"], n: number): boolean {
  if (solo === undefined) return true;
  if (solo === "por_confirmar") return fila.por_confirmar > 0;
  const senal = resumenTarjeta(fila, n).resumen.senal;
  if (solo === "falta") return senal === "falta" || senal === "quiebre";
  return senal === solo;
}

/**
 * Los totales de las filas dadas (sin las filas sin curva, §0.10): la suma por mes y el IMI de la suma con la demanda total extendida.
 * Es la misma aritmética que `calcularFlujo` aplica a todas las filas (la prueba compara los dos con el conjunto completo); aquí se
 * repite para que los totales SIGAN AL FILTRO del servidor (`modelo.ts` solo calcula los de todas las filas).
 */
export function totalesDeFilas(filas: readonly FilaCalculada[], n: number, parametros: ParametrosCalculo): TotalesCalculados {
  const utiles = filas.filter((f) => !f.sin_curva);
  const demanda = new Array<number>(n).fill(0);
  const ingresos = new Array<number>(n).fill(0);
  const stock = new Array<number>(n).fill(0);
  const saldo = new Array<number>(n).fill(0);
  const exceso = new Array<number>(n).fill(0);
  const reposicion = new Array<number>(n).fill(0);
  const posibles = new Array<number>(n).fill(0);
  let stockK = 0;
  let ventaK = 0;
  let ingresoK = 0;
  for (const f of utiles) {
    stockK += f.stock_k.total;
    ventaK += f.venta_k;
    ingresoK += f.ingreso_inferido_k ?? 0;
    const meses = f.proyeccion.meses;
    for (let i = 0; i < n; i++) {
      const m = meses[i];
      demanda[i] += m.demanda;
      ingresos[i] += m.ingresos;
      stock[i] += m.stock;
      saldo[i] += m.saldo;
      exceso[i] += m.exceso;
      reposicion[i] += m.reposicion;
      posibles[i] += f.posibles_por_mes[i] ?? 0;
    }
  }
  const ext = extenderDemanda(demanda, parametros.extender_horizonte);
  const rango = { imi_min: parametros.imi_min, imi_max: parametros.imi_max };
  const imiK = imi(stockK, vpm(ext, -1));
  const imiMeses = stock.map((s, i) => imi(s, vpm(ext, i)));
  const sinDemanda = demanda.every((x) => x === 0);
  return {
    demanda: [ventaK, ...demanda],
    posibles: [0, ...posibles],
    ingresos: [ingresoK, ...ingresos],
    reposicion: reposicion.some((x) => x !== 0) ? [0, ...reposicion] : null,
    stock: [stockK, ...stock],
    imi: [imiK, ...imiMeses],
    saldo: [0, ...saldo],
    exceso: [0, ...exceso],
    senal: ["al_dia", ...stock.map((s, i) => (sinDemanda ? ("sin_demanda" as const) : s < 0 ? ("quiebre" as const) : saldo[i] > 0 ? ("falta" as const) : exceso[i] > 0 ? ("exceso" as const) : ("al_dia" as const)))],
    fuera_de_rango: [fueraDeRango(imiK, rango), ...imiMeses.map((x) => fueraDeRango(x, rango))],
  };
}

const compararTexto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Orden humano y estable de las filas: género, mundo, línea, equivalencia y agrupación de marca (por nombre). */
export function ordenarFilas(f: FlujoCalculado, filas: readonly FilaCalculada[]): FilaCalculada[] {
  const n = f.configuracion.nombres;
  const nodo = (x: FilaCalculada) => n.nodos[x.equivalencia_id ?? x.gml_id] ?? n.nodos[x.gml_id];
  const llave = (x: FilaCalculada) => {
    const p = nodo(x);
    return `${p?.genero ?? ""}|${p?.mundo ?? ""}|${p?.linea ?? ""}|${p?.equivalencia ?? ""}|${n.agrupaciones[x.agrupacion_marca_id] ?? ""}|${x.clave}`;
  };
  return [...filas].sort((a, b) => compararTexto(llave(a), llave(b)));
}

function catalogoDe(f: FlujoCalculado, filas: readonly FilaCalculada[]): CatalogoFlujoApi {
  const n = f.configuracion.nombres;
  const nodos: Record<string, NodoCatalogoFlujoApi> = {};
  const agrupaciones: Record<string, string> = {};
  for (const fila of filas) {
    const llave = fila.equivalencia_id ?? fila.gml_id;
    const nodo = n.nodos[llave] ?? n.nodos[fila.gml_id];
    if (nodo) nodos[nodo === n.nodos[llave] ? llave : fila.gml_id] = nodo;
    const agr = n.agrupaciones[fila.agrupacion_marca_id];
    if (agr !== undefined) agrupaciones[fila.agrupacion_marca_id] = agr;
  }
  return { nodos, agrupaciones, responsables: n.responsables };
}

function datosDe(f: FlujoCalculado): DatosFlujoApi {
  const r = f.resultado;
  const c = f.cerrada;
  return {
    proyeccion: f.origen,
    cerrada: {
      id: c.proyeccion.id,
      nombre: c.proyeccion.nombre,
      hasta_periodo: c.proyeccion.hasta_periodo,
      anio_en_curso: c.proyeccion.anio_en_curso,
      version_metodo: c.version_metodo,
      periodo_referencia: c.periodo_referencia,
    },
    k: r.k,
    k_prima: r.k_prima,
    horizonte: r.horizonte,
    periodos: r.periodos,
    parametros: f.parametros,
    avisos: r.avisos,
    stock_excluido: r.stock_excluido,
    stock_sin_clave: Math.round(r.stock_sin_clave),
    por_confirmar: r.por_confirmar,
    filas_sin_curva: { filas: r.filas_sin_curva.filas, venta_anual: Math.round(r.filas_sin_curva.venta_anual), stock: Math.round(r.filas_sin_curva.stock) },
    huella: f.huella,
    incluye_sin_oc: r.incluye_sin_oc,
  };
}

/** Añade `revision` (la de la compra de la línea) a las sugerencias: el navegador acepta sin una lectura más. */
function conRevision(f: FlujoCalculado, fila: ConciliacionFilaApi): ConciliacionFilaApi {
  if (fila.sugerencias.length === 0) return fila;
  return { ...fila, sugerencias: fila.sugerencias.map((s): SugerenciaApi => ({ ...s, revision: f.revision_por_compra.get(s.compra_id) })) };
}

/** 07k §3.3: los sellos de una fila («Cambió» y «Sin decidir»). */
export function sellosDe(f: FlujoCalculado, clave: string): { cambio_vs_foto_u: number; sin_decidir: boolean } {
  return { cambio_vs_foto_u: f.cambio_vs_foto.get(clave) ?? 0, sin_decidir: f.sin_decidir.has(clave) };
}

// ─── GET /api/flujo ───

export async function leerFlujo(d: Db, perfilId: string, q: FlujoQuery): Promise<Salida<FlujoApi>> {
  const calculado = await obtenerFlujo(d, { incluyeSinOc: q.sin_oc });
  if (calculado.respuesta) return falla(calculado.respuesta);
  const f = calculado.data;
  const combos = combinacionesDe(f, perfilId);
  const meses = q.meses ?? f.parametros.meses_tarjeta;
  const todas = f.resultado.filas.map((x) => conMia(f, x, combos));
  const elegidas = ordenarFilas(f, todas.filter((x) => pasaArbol(f, x, { ...q, mio: q.mio }) && pasaSolo(x, q.solo, meses)));
  const n = f.resultado.periodos.length - 1;
  return listo({
    datos: datosDe(f),
    catalogo: catalogoDe(f, elegidas),
    filas: elegidas.map((x) => ({ ...aFilaListaApi(x, f.configuracion.nombres, meses), ...sellosDe(f, x.clave) })),
    totales: aTotalesApi(totalesDeFilas(elegidas, n, f.resultado.parametros)),
    mis_combinaciones: combos,
  });
}

// ─── GET /api/flujo/huecos ───

export async function leerHuecos(d: Db, perfilId: string, q: FlujoQuery): Promise<Salida<HuecosApi>> {
  // 08j: Huecos sigue el interruptor: un hueco cubierto por una compra sin OC deja de ser hueco.
  const calculado = await obtenerFlujo(d, { incluyeSinOc: q.sin_oc });
  if (calculado.respuesta) return falla(calculado.respuesta);
  const f = calculado.data;
  const combos = combinacionesDe(f, perfilId);
  const meses = q.meses ?? f.parametros.meses_tarjeta;
  const filas = f.resultado.filas.map((x) => conMia(f, x, combos)).filter((x) => pasaArbol(f, x, q) && pasaSolo(x, q.solo, meses));
  const { catalogo, tarjetas } = armarHuecosApi(filas, f.configuracion.nombres, meses, (clave) => sellosDe(f, clave));
  return listo({ datos: datosDe(f), meses, catalogo, tarjetas, mis_combinaciones: combos });
}

// ─── GET /api/flujo/fila ───

// `leerFilaDetalle` vive en `servicio-llegadas.ts` desde 08h T3b: el detalle suma las llegadas de la fila (con la regla del comprador, decisión
// 297, también sobre el alias `entregas`), y eso pide los embarques y el «hoy» de Lima, que este archivo no lee.

/** Añade `revision` a las sugerencias de la conciliación del detalle de una fila. */
export const conRevisionDeFila = (f: FlujoCalculado, filas: readonly ConciliacionFilaApi[]): ConciliacionFilaApi[] => filas.map((c) => conRevision(f, c));

// ─── GET /api/flujo/conciliacion ───

export async function leerConciliacion(d: Db, perfilId: string, q: ConciliacionQuery): Promise<Salida<ConciliacionApi>> {
  // Meses cerrados: no dependen del modo de las compras sin OC (08j); siempre el modo por defecto.
  const calculado = await obtenerFlujo(d);
  if (calculado.respuesta) return falla(calculado.respuesta);
  const f = calculado.data;
  const periodo = q.periodo ?? f.k_prima;
  // Solo se concilian los doce meses `k'−11 … k'` que estén publicados.
  if (!meses12De(f.resultado).includes(periodo)) return errorFlujo("sin_mes");
  const combos = combinacionesDe(f, perfilId);
  const res: ResultadoFlujo = { ...f.resultado, filas: f.resultado.filas.map((x) => conMia(f, x, combos)) };
  const conciliacion = armarConciliacionApi(res, periodo, f.configuracion.nombres, {
    incluir: (fila) => pasaArbol(f, fila, { genero_id: q.genero_id, mundo_id: q.mundo_id, linea_id: q.linea_id, mio: q.mio }),
    solo: q.solo,
  });
  if (conciliacion === null) return errorFlujo("sin_mes");
  return listo({ ...conciliacion, filas: conciliacion.filas.map((x) => conRevision(f, x)) });
}

// «Aceptar sugerencia» (`validarSugerenciaVigente`, `conciliacionDeFila`) se retiró en 08e (decisión 246): la Conciliación queda de lectura.

// ─── Lo que las compras necesitan del flujo ───

/** Contexto que `src/lib/compras/servicio.ts` recibe por parámetro (no lo importa): `k'` y la sugerencia de cada entrega. */
export type ContextoParaCompras = { k_prima: Mes; sugerencias: ReadonlyMap<string, { periodo: Mes; unidades: number }> };

/**
 * `k'` y las sugerencias de la conciliación para pintar las compras. Si el flujo no se puede calcular (p. ej. todavía no hay una cerrada)
 * devuelve `null` y las compras siguen funcionando sin sugerencias: una lectura de compras nunca cae por el flujo.
 */
export async function contextoParaCompras(d: Db): Promise<ContextoParaCompras | null> {
  const r = await obtenerFlujo(d);
  if (r.respuesta) return null;
  return { k_prima: r.data.k_prima, sugerencias: r.data.sugerencias };
}

// ─── Aviso `exceso` del importador (informativo) ───

/** Una línea que el importador pretende crear (la forma la fija `src/lib/compras/servicio.ts`; aquí solo se lee). */
export type LineaHipotetica = {
  /** Número de fila del archivo: con él el importador pone el aviso en su línea. */
  fila: number;
  fecha_compra: string;
  tipo: TipoLinea;
  genero_mundo_linea_id: string | null;
  equivalencia_id: string | null;
  marca_id: string | null;
  agrupacion_marca_id: string | null;
  destino: DestinoCompra;
  unidades: number;
  entregas: { periodo: string; unidades: number }[];
  repartos: { entrega_periodo: string; marca_id: string; genero_mundo_linea_id: string; equivalencia_id: string | null; unidades: number }[];
  recibidas: { recibida_periodo: string; unidades: number }[];
};

const MES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"] as const;
const etiquetaMes = (mes: Mes) => `${MES_CORTO[Number(mes.slice(5, 7)) - 1] ?? "?"}-${mes.slice(0, 4)}`;
const enMiles = (n: number) => Math.round(n).toLocaleString("es-PE");

/** Una fila y un mes que las líneas hipotéticas dejan con MÁS exceso que sin ellas (`fila` es el número de la línea hipotética). */
export type ExcesoDeLinea = { fila: number; etiqueta: string; periodo: Mes; imi: number; exceso: number };

/**
 * Qué líneas nuevas dejan algún mes de su fila con MÁS exceso (stock sobre el tope de `imi_max` meses) que sin ellas. Calcula el flujo de hoy
 * con las líneas añadidas como compras confirmadas (todas a la vez) y lo compara con el flujo cacheado: devuelve, por línea, cada fila del
 * flujo (`HOMBRE · URBANO · DENIM × RECONOCIDO`) y mes en que el exceso sube más de media unidad, en el orden de las filas afectadas y de
 * los meses. Lo usa confirmar una compra (08g, R13: estructurado, pide justificación) y, por la envoltura `excesoDeLineasNuevas`, el
 * importador (solo informa). Sin proyección cerrada, responde la falla del flujo y quien llama decide (`exceso_no_evaluado`).
 *
 * 08j (pregunta 2, P-9): calcula SOLO CON OC (`incluyeSinOc: false`). Con las compras sin OC sumando, el borrador que se confirma estaría a la vez
 * como compra sin OC y como línea hipotética confirmada, y el exceso contaría dos veces.
 */
export async function excedeTopeDeLineas(d: Db, lineas: readonly LineaHipotetica[]): Promise<Salida<ExcesoDeLinea[]>> {
  if (lineas.length === 0) return listo([]);
  const calculado = await obtenerFlujo(d, { incluyeSinOc: false });
  if (calculado.respuesta) return falla(calculado.respuesta);
  const f = calculado.data;

  const compras: CompraRegistro[] = [];
  const registros: LineaRegistro[] = [];
  const entregas: EntregaRegistro[] = [];
  const repartos: RepartoRegistro[] = [];
  const recepciones: RecepcionRegistro[] = [];
  const claves = new Map<number, Set<string>>();

  lineas.forEach((l, i) => {
    const compraId = `hip-c${i}`;
    const lineaId = `hip-l${i}`;
    compras.push({ id: compraId, numero: `(nueva ${l.fila})`, proveedor_id: "hip", proveedor_nombre: "(nueva)", origen: "carga_inicial", estado: "confirmada", fecha_compra: l.fecha_compra, moneda: "PEN", cancelada_at: null, revision: 0 });
    registros.push({
      id: lineaId,
      compra_id: compraId,
      tipo: l.tipo,
      genero_mundo_linea_id: l.genero_mundo_linea_id,
      equivalencia_id: l.equivalencia_id,
      marca_id: l.marca_id,
      agrupacion_marca_id: l.agrupacion_marca_id,
      tallas: "ambas",
      unidades: l.unidades,
      unidades_recibidas: l.recibidas.reduce((a, r) => a + r.unidades, 0),
      unidades_canceladas: 0,
      costo_unitario: null,
      destino: l.destino,
      tienda_id: null,
      alcance: {},
      activo: true,
    });
    const idEntrega = new Map<string, string>();
    l.entregas.forEach((e, j) => {
      const id = `hip-e${i}-${j}`;
      idEntrega.set(e.periodo.slice(0, 7), id);
      entregas.push({ id, linea_id: lineaId, periodo: e.periodo.slice(0, 7), unidades: e.unidades, origen: "importada" });
    });
    l.repartos.forEach((r) => {
      const entregaId = idEntrega.get(r.entrega_periodo.slice(0, 7));
      if (!entregaId) return;
      repartos.push({ linea_id: lineaId, entrega_id: entregaId, marca_id: r.marca_id, genero_mundo_linea_id: r.genero_mundo_linea_id, equivalencia_id: r.equivalencia_id, unidades: r.unidades, reparto_id: null, reparto_version: null, temporada: null, error_reparto_pp: null });
    });
    l.recibidas.forEach((r, j) => {
      recepciones.push({ id: `hip-r${i}-${j}`, linea_id: lineaId, recibida_periodo: r.recibida_periodo.slice(0, 7), unidades: r.unidades, fecha_recepcion: `${r.recibida_periodo.slice(0, 7)}-15`, origen: "importada" });
    });

    const afectadas = claves.get(l.fila) ?? new Set<string>();
    const resolver = f.configuracion.resolver;
    if (l.tipo === "especifica") {
      const agr = l.agrupacion_marca_id ?? (l.marca_id ? resolver.agrupacionDeMarca(l.marca_id) : null);
      if (l.genero_mundo_linea_id && agr) afectadas.add(claveDeFila({ gml_id: l.genero_mundo_linea_id, equivalencia_id: l.equivalencia_id, agrupacion_marca_id: agr }));
    } else {
      for (const r of l.repartos) {
        const agr = resolver.agrupacionDeMarca(r.marca_id);
        if (agr) afectadas.add(claveDeFila({ gml_id: r.genero_mundo_linea_id, equivalencia_id: r.equivalencia_id, agrupacion_marca_id: agr }));
      }
    }
    claves.set(l.fila, afectadas);
  });

  const adicional: RegistrosCompras = {
    compras: [...f.entrada.compras.compras, ...compras],
    lineas: [...f.entrada.compras.lineas, ...registros],
    entregas: [...f.entrada.compras.entregas, ...entregas],
    repartos: [...f.entrada.compras.repartos, ...repartos],
    recepciones: [...f.entrada.compras.recepciones, ...recepciones],
  };
  const nuevo = calcularFlujo({ ...f.entrada, compras: adicional });
  const despues = new Map(nuevo.filas.map((x) => [x.clave, x]));
  const nombres = f.configuracion.nombres;

  const salida: ExcesoDeLinea[] = [];
  for (const [fila, afectadas] of claves) {
    for (const clave of afectadas) {
      const antes = f.por_clave.get(clave);
      const ahora = despues.get(clave);
      if (!ahora) continue;
      const nodo = nombres.nodos[ahora.equivalencia_id ?? ahora.gml_id] ?? nombres.nodos[ahora.gml_id];
      const etiqueta = `${nodo ? rutaDe(nodo) : "—"} × ${nombres.agrupaciones[ahora.agrupacion_marca_id] ?? "—"}`;
      ahora.proyeccion.meses.forEach((m, j) => {
        if (m.exceso <= (antes?.proyeccion.meses[j]?.exceso ?? 0) + 0.5) return;
        salida.push({ fila, etiqueta, periodo: m.periodo, imi: Math.round((m.imi ?? 0) * 10) / 10, exceso: Math.round(m.exceso) });
      });
    }
  }
  return listo(salida);
}

/**
 * El aviso informativo `exceso` del importador: `fila → detalle` («nov-2026: IMI 15,1 · exceso 1 127 u») con el PRIMER mes de la primera
 * fila afectada que sube (envoltura de `excedeTopeDeLineas`). Solo informa: la carga inicial no pide justificación (son compras ya hechas).
 */
/**
 * `true` si la falla del flujo es por falta de datos (`404 sin_proyeccion`: no hay proyección que alimente Compras; `404 sin_mes`: no hay meses publicados)
 * y no un error: entonces el exceso no se puede evaluar y quien confirma una compra sigue con el aviso `exceso_no_evaluado` (08g, R13).
 * Cualquier otra falla (base caída al leer la huella o la cerrada, …) da `false`: hay que responder el error, no confirmar a ciegas.
 */
export async function flujoSinDatosParaExceso(respuesta: Response): Promise<boolean> {
  if (respuesta.status !== ESTADO_HTTP_ERROR_FLUJO.sin_proyeccion) return false;
  const cuerpo: unknown = await respuesta.clone().json().catch(() => null);
  const codigo = cuerpo !== null && typeof cuerpo === "object" && "codigo" in cuerpo ? (cuerpo as { codigo: unknown }).codigo : null;
  return codigo === "sin_proyeccion" || codigo === "sin_mes";
}

export async function excesoDeLineasNuevas(d: Db, lineas: readonly LineaHipotetica[]): Promise<Salida<Map<number, string>>> {
  const r = await excedeTopeDeLineas(d, lineas);
  if (r.respuesta) return falla(r.respuesta);
  const salida = new Map<number, string>();
  for (const x of r.data) {
    if (salida.has(x.fila)) continue;
    salida.set(x.fila, `${etiquetaMes(x.periodo)}: IMI ${x.imi.toLocaleString("es-PE")} · exceso ${enMiles(x.exceso)} u`);
  }
  return listo(salida);
}

export type { ClaveFila };
