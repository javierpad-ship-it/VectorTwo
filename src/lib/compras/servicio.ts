import "server-only";
import type { IndiceNodos } from "@/lib/arbol/nivel/indice";
import type { Rol } from "@/lib/auth/roles";
import { describirErrorDb, registrarErrorDb } from "@/lib/api/errores-db";
import { errorConCodigo, errorConDetalle } from "@/lib/api/respuestas";
import { hastaPorDefecto } from "@/lib/curvas/anios";
import { leerVigentes } from "@/lib/intercompany/servicio";
import type { ReglaBase } from "@/lib/intercompany/reglas";
import { modalidadEfectiva } from "@/lib/marcas/reglas";
import { temporadasDeVersion } from "@/lib/marcas-barrer/reglas";
import { leerRepartosVigentes } from "@/lib/marcas-barrer/servicio";
import { temporadaDe } from "@/lib/marcas-barrer/temporadas";
import type { TemporadasConfig } from "@/lib/marcas-barrer/tipos-api";
import { falla, fallaDb, fallaMensaje, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { hoyLima } from "@/lib/tiendas/estado";
import { argsCancelarCompra, validarCancelacion } from "./cancelar";
import {
  actorCaptura,
  argsConfirmarCompra,
  argsCrearCompra,
  argsEditarCompra,
  argsGuardarLinea,
  argsQuitarLinea,
  avisosApi,
  avisosDeEstado,
  cambiosDeCabecera,
  debeRehacerReparto,
  decidirExceso,
  errorDeCaptura,
  interpretarResultadoCaptura,
  mensajeDeRechazo,
  prepararLinea,
  recepcionesReclasificadas,
  repartosParaConfirmar,
  respuestaEdicion,
  resumenLinea,
  validarAcceso,
  errorDeAcceso,
  esSuya,
  MENSAJE_YA_NO_ES_BORRADOR,
  validarEdicionLinea,
  validarMotivo,
  validarQuitarLinea,
  type CatalogoCaptura,
  type ExcesoCalculado,
  type LineaActual,
  type MotivoCaptura,
  type PayloadLineaCaptura,
} from "./captura";
import {
  leerAgrupadoresDeCompras,
  leerComprasConOc,
  rpcCancelarCompra,
  rpcConfirmarCompra,
  rpcCrearCompra,
  rpcEditarCompra,
  rpcEditarOcCompra,
  rpcGuardarLinea,
  rpcQuitarLinea,
  leerOcDeCompra,
  rpcImportarCompra,
  rpcQuitarRecepcion,
  rpcRegistrarRecepciones,
  leerCatalogo,
  leerDatosCompras,
  leerDatosDeCompra,
  leerEventosDeCompra,
  leerLineaYEntrega,
  leerMesesPublicados,
  leerProveedoresDb,
  leerTemporadasConfiguradas,
  type CatalogoLeido,
  type CompraDb,
  type DatosAgrupadoresCompras,
  type DatosCompras,
  type DatosDeCompra,
  type EntregaDb,
  type EventoDb,
  type FotoLineaDb,
  type LineaDb,
  type ProveedorDb,
  type RecepcionDb,
  type RepartoDb,
  type RespuestaRpc,
} from "./consultas";
import type { AgrupadorImportacionCompraApi, ViajeResumenApi } from "./agrupadores/tipos-api";
import type { MotivoOmisionCompraAgrupador } from "./agrupadores/tipos";
import type { ImportarComprasConAgrupadores } from "./agrupadores/esquemas";
import type { Cancelar, ComprasQuery, Confirmar, CrearCompra, EditarCompra, EditarOc, GuardarLinea, ImportarCompras, QuitarLinea, Recibir } from "./esquemas";
import { argsEditarOc, avisosDeOc, ERROR_MOTIVO_OC, errorDeOc, exigeMotivoOc, interpretarResultadoOc, normalizarOc } from "./oc";
import { historial as ordenarHistorial } from "./eventos";
import { embarquesDeEntregas, indexarLineaTiempo, tiempoDeCompra, type IndiceLineaTiempo } from "./linea-tiempo";
import { leerResumenHitos } from "./agrupadores/consultas";
import { tramosConHitoVencido, type ResumenHito } from "./agrupadores/hitos";
import {
  agregarAviso,
  argsImportarCompra,
  omitirFilasDelPlan,
  previsualizarImportacionCompras,
  reporteAplicado,
  reporteOcAplicada,
  type CompraExistente,
  type ContenidoLinea,
  type EstadoImportacionCompras,
  type LineaExistente,
  type OcViva,
  type PlanOcImportar,
  type ResultadoAplicacionCompra,
  type ResultadoAplicacionOc,
  type ResultadoPrevisualizacion,
} from "./importar";
import { compraEsMia, FUNCIONES_DISPONIBLES_0_13_1, MENSAJE_IMPORTAR_SIN_PERMISO, puede, puedeConfirmarCompra, puedeImportar, type NodoGeneroMundo } from "./permisos";
import { pendientesPorEntrega, esEntregaVencida } from "./pendientes";
import { argsQuitarRecepcion, argsRegistrarRecepciones, avisosRecepcion, recepcionDeSugerencia, validarQuitarRecepcion, validarRecepciones } from "./recepciones";
import { urlMiniatura } from "@/lib/fotos/rutas";
import { hayRepartoCambio, sumarRepartos } from "./reparto";
import {
  errorDeMotivo,
  fundirEntregas,
  interpretarResultadoFuncion,
  mesDe,
  tieneSaldoCerrado,
  type ModeloCompra,
  type ErrorDeMotivo,
} from "./reglas";
import {
  DESTINOS_COMPRA,
  ESTADOS_COMPRA,
  ESTADOS_QUE_CUENTAN,
  MONEDAS,
  MOTIVOS_FUNCION_COMPRA,
  ORIGENES_COMPRA,
  ORIGENES_ENTREGA,
  ORIGENES_RECEPCION,
  TALLAS_COMPRA,
  TIPOS_LINEA,
  type ActorCompra,
  type ActorImportarCompra,
  type Mes,
  type MotivoFuncionCompra,
  type TipoLinea,
} from "./tipos";
import {
  MENSAJE_ERROR_COMPRA,
  type AsignacionEntregaApi,
  type AvisoLineaCompra,
  type CompraApi,
  type EventoCompraApi,
  type AvisoCapturaApi,
  type ExcesoFilaApi,
  type LineaCompraApi,
  type ProveedorApi,
  type RespuestaCrearCompraApi,
  type RespuestaEdicionApi,
  type VistaPreviaConfirmarApi,
  type RepartoLineaApi,
  type ReporteImportacionComprasApi,
  type RespuestaEditarOcApi,
} from "./tipos-api";

/**
 * Servicio de las compras de M8 (solo servidor; ficha 08, §0.4–§0.5, §0.11–§0.13 y §5). Lee, arma `CompraApi` y escribe SOLO con las
 * cuatro funciones `rpc` de `0025` (una transacción por llamada). Antes de cada escritura valida con las reglas puras de este módulo
 * (`validarRecepciones`, `validarQuitarRecepcion`, `validarCancelacion`) con el MISMO orden que la función SQL: pertenencia,
 * `revision`, saldo; la base vuelve a comprobarlo bajo `for update` y manda si hay carrera.
 *
 * NO importa nada de `src/lib/flujo/` (regla de independencia, §0.8): lo que necesita del flujo (`k'` y la sugerencia de cada entrega)
 * lo recibe por parámetro (`ContextoFlujo`) y el aviso `exceso` del importador, por una función que le pasa quien llama.
 */

// ─── Contexto que llega del flujo (por parámetro) ───

/** `k'` y la sugerencia de la conciliación por entrega; sin flujo (no hay cerrada todavía) las compras siguen funcionando sin ellas. */
export type ContextoFlujo = { k_prima: Mes; sugerencias: ReadonlyMap<string, { periodo: Mes; unidades: number }> };

/** El contexto, ya calculado o una función que lo calcula cuando haga falta (las escrituras lo piden DESPUÉS de escribir); `null` = sin flujo. */
export type ProveedorDeFlujo = ContextoFlujo | null | undefined | (() => Promise<ContextoFlujo | null>);

async function resolverFlujo(f: ProveedorDeFlujo): Promise<ContextoFlujo | undefined> {
  if (typeof f === "function") return (await f()) ?? undefined;
  return f ?? undefined;
}

/** Quién llama: el perfil del guard y su rol. */
export type UsuarioCompras = { id: string; nombre: string; rol: Rol };

export const actorDe = (u: UsuarioCompras): ActorCompra => ({ perfil_id: u.id, nombre: u.nombre });

/** `p_actor` de `importar_compra`: el comprador va `restringido` (solo agrega líneas a su propio borrador); admin y planner no. */
export const actorImportarDe = (u: UsuarioCompras): ActorImportarCompra => (u.rol === "comprador" ? { ...actorDe(u), restringido: true } : actorDe(u));

// ─── Respuestas de error ───

export const respuestaDeError = (e: ErrorDeMotivo, detalle?: string): Salida<never> =>
  falla(errorConCodigo(detalle ? `${e.mensaje} ${detalle}` : e.mensaje, e.status, e.codigo));

const noEncontrada = (): Salida<never> => fallaMensaje(MENSAJE_ERROR_COMPRA.compra_no_encontrada, 404, "compra_no_encontrada");

const esMotivoDeFuncion = (m: string): m is MotivoFuncionCompra => (MOTIVOS_FUNCION_COMPRA as readonly string[]).includes(m);

function elegir<T extends string>(permitidos: readonly T[], valor: unknown, defecto: T): T {
  return typeof valor === "string" && (permitidos as readonly string[]).includes(valor) ? (valor as T) : defecto;
}

// ─── Catálogo para los nombres (caché corta: solo se muestra; el importador lee fresco) ───

type Catalogo = {
  leido: CatalogoLeido;
  marcas: Map<string, string>;
  agrupaciones: Map<string, string>;
  generos: Map<string, string>;
  mundos: Map<string, string>;
  lineas: Map<string, string>;
  equivalencias: Map<string, string>;
  tiendas: Map<string, string>;
  nodos: IndiceNodos;
  nodoGeneroMundo: Map<string, NodoGeneroMundo>;
};

const TTL_CATALOGO_MS = 30_000;
let cacheCatalogo: { expira: number; valor: Catalogo } | null = null;

/** Vacía la caché del catálogo (las pruebas y nada más). */
export const reiniciarCacheCatalogo = (): void => {
  cacheCatalogo = null;
};

function armarCatalogo(c: CatalogoLeido): Catalogo {
  const nodos = c.gml.estado.nodos;
  return {
    leido: c,
    marcas: new Map(c.gml.estado.marcas.map((m) => [m.id, m.nombre])),
    agrupaciones: new Map(c.gml.estado.agrupaciones.map((a) => [a.id, a.nombre])),
    generos: new Map(c.gml.arbol.generos.map((g) => [g.id, g.nombre])),
    mundos: new Map(c.gml.arbol.mundos.map((m) => [m.id, m.nombre])),
    lineas: new Map(c.gml.arbol.lineas.map((l) => [l.id, l.nombre])),
    equivalencias: new Map(c.equivalencias.map((e) => [e.id, e.nombre])),
    tiendas: new Map(c.tiendas.map((t) => [t.id, t.codigo])),
    nodos,
    nodoGeneroMundo: new Map([...nodos.values()].map((n) => [n.id, { genero_id: n.genero_id, mundo_id: n.mundo_id }])),
  };
}

async function catalogoDeLectura(d: Db): Promise<Salida<Catalogo>> {
  const ahora = Date.now();
  if (cacheCatalogo && cacheCatalogo.expira > ahora) return listo(cacheCatalogo.valor);
  const r = await leerCatalogo(d);
  if (r.error || !r.data) return fallaDb(r.error as NonNullable<typeof r.error>, "compras: leer el catálogo");
  const valor = armarCatalogo(r.data);
  cacheCatalogo = { expira: ahora + TTL_CATALOGO_MS, valor };
  return listo(valor);
}

/** Último mes publicado y terminado (`k'`), o `null` si no hay ninguno. */
export async function kPrimaDe(d: Db): Promise<Salida<Mes | null>> {
  const r = await leerMesesPublicados(d);
  if (r.error) return fallaDb(r.error, "compras: leer los meses publicados");
  return listo(hastaPorDefecto(r.data, hoyLima()));
}

/** Los nombres que necesitan los agrupadores para rotular líneas (ruta del nodo, marca, agrupación, equivalencia), con la caché corta del catálogo. */
export type NombresCatalogo = {
  marcas: ReadonlyMap<string, string>;
  agrupaciones: ReadonlyMap<string, string>;
  equivalencias: ReadonlyMap<string, string>;
  /** Nodo género · mundo · línea con su `ruta` y los ids del árbol (sirve también como `NodoAlcance` del reparto de los lotes). */
  nodos: IndiceNodos;
};

export async function nombresDeCatalogo(d: Db): Promise<Salida<NombresCatalogo>> {
  const c = await catalogoDeLectura(d);
  if (c.respuesta) return falla(c.respuesta);
  return listo({ marcas: c.data.marcas, agrupaciones: c.data.agrupaciones, equivalencias: c.data.equivalencias, nodos: c.data.nodos });
}

/** Ruta legible de una línea: `GÉNERO · MUNDO · LÍNEA` y, si la hay, `› equivalencia`. */
export function rutaLegible(c: Pick<NombresCatalogo, "nodos" | "equivalencias">, gmlId: string | null, equivalenciaId: string | null): string | null {
  if (gmlId === null) return null;
  const n = c.nodos.get(gmlId);
  if (!n) return null;
  const eq = equivalenciaId ? c.equivalencias.get(equivalenciaId) : undefined;
  return eq ? `${n.ruta} › ${eq}` : n.ruta;
}

// ─── Contexto de lectura ───

type ContextoLectura = {
  catalogo: Catalogo;
  /** `"0000-00"` si no hay ningún mes publicado: ninguna entrega queda vencida ni «en mes cerrado». */
  k_prima: Mes;
  hoy: string;
  temporadas: TemporadasConfig;
  sugerencias: ReadonlyMap<string, { periodo: Mes; unidades: number }>;
  /** `marca (unidad) → reparto_id vigente`. */
  vigentePorMarca: Map<string, string>;
  rol: Rol;
  /** Quién pregunta: con él `puede.editar` sabe si un borrador es suyo (08g, D-08g-1). */
  perfil_id: string;
  combinaciones: { genero_id: string; mundo_id: string }[];
  /** Viajes, embarques, paquetes y asignaciones (ficha 08b) para el viaje de la compra y los chips de cada entrega; sin ellos, no se muestran. */
  agrupadores?: AgrupadoresIndexados;
};

type AgrupadoresIndexados = {
  /** Embarques, paquetes y asignaciones para la línea de tiempo y el próximo hito (08b-1b §3.4). */
  tiempo: IndiceLineaTiempo;
  viajes: ReadonlyMap<string, ViajeResumenApi>;
  embarques: ReadonlyMap<string, string>;
  paquetes: ReadonlyMap<string, string>;
  porEntrega: ReadonlyMap<string, DatosAgrupadoresCompras["asignaciones"]>;
};

const INDICE_VACIO: IndiceLineaTiempo = { embarques: new Map(), paquetes: new Map(), porEntrega: new Map() };

function indexarAgrupadores(a: DatosAgrupadoresCompras): AgrupadoresIndexados {
  const porEntrega = new Map<string, DatosAgrupadoresCompras["asignaciones"]>();
  for (const x of a.asignaciones) porEntrega.set(x.entrega_id, [...(porEntrega.get(x.entrega_id) ?? []), x]);
  return {
    tiempo: indexarLineaTiempo(a),
    viajes: new Map(a.viajes.map((v) => [v.id, { id: v.id, codigo: v.codigo, nombre: v.nombre, estado: elegir(["abierto", "cerrado", "cancelado"] as const, v.estado, "abierto") }])),
    embarques: new Map(a.embarques.map((e) => [e.id, e.codigo])),
    paquetes: new Map(a.paquetes.map((p) => [p.id, p.codigo])),
    porEntrega,
  };
}

async function armarContexto(d: Db, usuario: UsuarioCompras, flujo: ContextoFlujo | undefined, marcasDeLotes: readonly string[]): Promise<Salida<ContextoLectura>> {
  const [catalogo, k, temporadas, vigentes, agrupadores] = await Promise.all([
    catalogoDeLectura(d),
    flujo ? Promise.resolve(listo<Mes | null>(flujo.k_prima)) : kPrimaDe(d),
    leerTemporadasConfiguradas(d),
    marcasDeLotes.length === 0 ? Promise.resolve(listo({ repartos: [], sin_reparto: [] as string[] })) : leerRepartosVigentes(d, [...new Set(marcasDeLotes)]),
    leerAgrupadoresDeCompras(d),
  ]);
  if (catalogo.respuesta) return falla(catalogo.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  if (temporadas.error) return fallaDb(temporadas.error, "compras: leer las temporadas");
  if (vigentes.respuesta) return falla(vigentes.respuesta);
  if (agrupadores.error) return fallaDb(agrupadores.error, "compras: leer los agrupadores");
  return listo({
    agrupadores: indexarAgrupadores(agrupadores.data),
    catalogo: catalogo.data,
    k_prima: k.data ?? "0000-00",
    hoy: hoyLima(),
    temporadas: temporadasDeVersion(temporadas.data),
    sugerencias: flujo?.sugerencias ?? new Map(),
    vigentePorMarca: new Map(vigentes.data.repartos.map((r) => [r.marca_id, r.reparto_id])),
    rol: usuario.rol,
    perfil_id: usuario.id,
    combinaciones: catalogo.data.leido.asignaciones.filter((a) => a.perfil_id === usuario.id).map((a) => ({ genero_id: a.genero_id, mundo_id: a.mundo_id })),
  });
}

// ─── CompraApi ───

const AVISOS_LINEA: readonly AvisoLineaCompra[] = ["sin_reparto", "reparto_cambio", "exceso", "entrega_vencida", "entrega_pasada", "miembro_resuelto", "directo_con_regla", "directo_sin_regla"];

/** El número de la línea dentro de su referencia (la última parte de `clave_importacion`); sin clave, al final. */
function ordinalDe(l: LineaDb): number {
  const n = Number((l.clave_importacion ?? "").split("|").pop());
  return Number.isFinite(n) && n > 0 ? n : Number.MAX_SAFE_INTEGER;
}

const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function rutaDeNodo(c: Catalogo, gmlId: string | null, equivalenciaId: string | null): string | null {
  if (gmlId === null) return null;
  const n = c.nodos.get(gmlId);
  if (!n) return null;
  const eq = equivalenciaId ? c.equivalencias.get(equivalenciaId) : undefined;
  return eq ? `${n.ruta} › ${eq}` : n.ruta;
}

function nombresDeAlcance(c: Catalogo, alcance: unknown): NonNullable<LineaCompraApi["alcance"]> {
  const o = alcance !== null && typeof alcance === "object" && !Array.isArray(alcance) ? (alcance as Record<string, unknown>) : {};
  const ids = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : []);
  return {
    generos: ids(o.generos).map((id) => c.generos.get(id) ?? id),
    mundos: ids(o.mundos).map((id) => c.mundos.get(id) ?? id),
    lineas: ids(o.lineas).map((id) => c.lineas.get(id) ?? id),
  };
}

type PartesLinea = { linea: LineaDb; entregas: EntregaDb[]; recepciones: RecepcionDb[]; repartos: RepartoDb[]; fotos?: FotoLineaDb[]; fotos_en_cancelada?: number };

export function armarLineaApi(p: PartesLinea, compra: CompraDb, ctx: ContextoLectura): LineaCompraApi {
  const { linea: l } = p;
  const c = ctx.catalogo;
  const cuenta = ESTADOS_QUE_CUENTAN.includes(elegir(ESTADOS_COMPRA, compra.estado, "confirmada"));
  const entregasDb = [...p.entregas].sort((a, b) => comparar(a.periodo, b.periodo) || comparar(a.id, b.id));
  const pend = pendientesPorEntrega(
    { unidades: l.unidades, unidades_canceladas: l.unidades_canceladas },
    entregasDb.map((e) => ({ id: e.id, periodo: mesDe(e.periodo), unidades: e.unidades })),
    p.recepciones.map((r) => ({ id: r.id, recibida_periodo: mesDe(r.recibida_periodo), unidades: r.unidades, fecha_recepcion: r.fecha_recepcion }))
  );
  const esLote = l.tipo !== "especifica";
  const origenDe = new Map(entregasDb.map((e) => [e.id, elegir(ORIGENES_ENTREGA, e.origen, "manual")]));
  const temporadaGuardada = new Map(p.repartos.filter((r) => r.temporada === "verano" || r.temporada === "invierno").map((r) => [r.entrega_id, r.temporada as "verano" | "invierno"]));

  const entregas: LineaCompraApi["entregas"] = pend.entregas.map((e) => ({
    id: e.id,
    periodo: e.periodo,
    unidades: e.unidades,
    asignadas: e.asignadas,
    canceladas: e.canceladas,
    pendiente: e.pendiente,
    vencida: cuenta && esEntregaVencida(e, ctx.k_prima),
    sugerencia: ctx.sugerencias.get(e.id) ?? null,
    temporada: temporadaGuardada.get(e.id) ?? temporadaDe(Number(e.periodo.slice(5, 7)), ctx.temporadas),
    origen: origenDe.get(e.id) ?? "manual",
    ...entregaAgrupadores(e, ctx.agrupadores),
  }));

  const repartosOrdenados = [...p.repartos].sort((a, b) => comparar(a.id, b.id));
  const filaApi = (r: { marca_id: string; genero_mundo_linea_id: string; equivalencia_id: string | null; unidades: number }): RepartoLineaApi => ({
    marca_id: r.marca_id,
    marca: c.marcas.get(r.marca_id) ?? "—",
    gml_id: r.genero_mundo_linea_id,
    equivalencia_id: r.equivalencia_id,
    ruta: rutaDeNodo(c, r.genero_mundo_linea_id, r.equivalencia_id) ?? "—",
    unidades: r.unidades,
  });
  const vigenteId = l.marca_id === null ? null : (ctx.vigentePorMarca.get(l.marca_id) ?? null);
  const reparto: LineaCompraApi["reparto"] =
    esLote && repartosOrdenados.length > 0
      ? {
          reparto_id: repartosOrdenados[0].reparto_id,
          version: repartosOrdenados[0].reparto_version,
          error_reparto_pp: repartosOrdenados[0].error_reparto_pp === null ? null : Number(repartosOrdenados[0].error_reparto_pp),
          vigente: !hayRepartoCambio(repartosOrdenados, vigenteId),
          por_entrega: entregasDb.map((e) => ({
            entrega_id: e.id,
            temporada: repartosOrdenados.find((r) => r.entrega_id === e.id)?.temporada ?? null,
            filas: repartosOrdenados.filter((r) => r.entrega_id === e.id).map(filaApi),
          })),
          filas: sumarRepartos(repartosOrdenados).map(filaApi),
        }
      : null;

  const guardados = Array.isArray(l.avisos) ? l.avisos.filter((a): a is AvisoLineaCompra => typeof a === "string" && (AVISOS_LINEA as readonly string[]).includes(a)) : [];
  const dinamicos: AvisoLineaCompra[] = [];
  // Un lote sin repartos: en una compra que cuenta no aporta nada; en un borrador (08g, R9) se guardó así y no se podrá confirmar sin reparto aprobado.
  if ((cuenta || compra.estado === "borrador") && esLote && repartosOrdenados.length === 0) dinamicos.push("sin_reparto");
  if (reparto && !reparto.vigente) dinamicos.push("reparto_cambio");
  if (entregas.some((e) => e.vencida)) dinamicos.push("entrega_vencida");

  const saldoCerrado = compra.estado === "recibida" && compra.cancelada_at !== null;
  const tienda = l.tienda_id ? { id: l.tienda_id, codigo: c.tiendas.get(l.tienda_id) ?? "—" } : null;
  return {
    id: l.id,
    compra_id: l.compra_id,
    tipo: elegir(TIPOS_LINEA, l.tipo, "especifica"),
    gml_id: l.genero_mundo_linea_id,
    equivalencia_id: l.equivalencia_id,
    ruta: esLote ? null : rutaDeNodo(c, l.genero_mundo_linea_id, l.equivalencia_id),
    marca_id: l.marca_id,
    marca: l.marca_id ? (c.marcas.get(l.marca_id) ?? null) : null,
    agrupacion_marca_id: l.agrupacion_marca_id,
    agrupacion_marca: l.agrupacion_marca_id ? (c.agrupaciones.get(l.agrupacion_marca_id) ?? null) : null,
    tallas: elegir(TALLAS_COMPRA, l.tallas, "ambas"),
    unidades: l.unidades,
    unidades_recibidas: l.unidades_recibidas,
    unidades_canceladas: l.unidades_canceladas,
    costo_unitario: l.costo_unitario === null ? null : Number(l.costo_unitario),
    llegada_periodo: entregas[0]?.periodo ?? mesDe(l.llegada_periodo),
    destino: elegir(DESTINOS_COMPRA, l.destino, "cd"),
    tienda,
    alcance: l.tipo === "barrer_marca" ? nombresDeAlcance(c, l.alcance) : null,
    mezcla: null,
    entregas,
    reparto,
    recepciones: [...p.recepciones]
      .sort((a, b) => comparar(a.recibida_periodo, b.recibida_periodo) || comparar(a.created_at, b.created_at) || comparar(a.id, b.id))
      .map((r) => ({
        id: r.id,
        recibida_periodo: mesDe(r.recibida_periodo),
        unidades: r.unidades,
        fecha_recepcion: r.fecha_recepcion,
        origen: elegir(ORIGENES_RECEPCION, r.origen, "manual"),
        usuario_nombre: r.usuario_nombre,
        nota: r.nota,
        avisos: avisosRecepcion({ recibida_periodo: mesDe(r.recibida_periodo) }, ctx.k_prima, ctx.hoy, {
          sobre_saldo_cancelado: saldoCerrado && compra.cancelada_at !== null && r.created_at > compra.cancelada_at,
        }),
      })),
    nota: l.nota,
    avisos: [...new Set<AvisoLineaCompra>([...guardados, ...dinamicos])],
    descripcion: l.descripcion,
    modelo: l.modelo,
    fotos_activas: [...(p.fotos ?? [])]
      .sort((a, b) => comparar(a.created_at, b.created_at) || comparar(a.id, b.id))
      .map((f) => ({ id: f.id, miniatura_url: urlMiniatura(f.id), ancho: f.ancho, alto: f.alto, subida_por: { nombre: f.subida_por_nombre, at: f.created_at } })),
    fotos_en_cancelada: p.fotos_en_cancelada ?? 0,
  };
}

/** Los chips de una entrega (`Embarque 261101 · P 261101 · 300 u`) y lo que ningún embarque cubre. Sin agrupadores leídos, nada. */
function entregaAgrupadores(e: { id: string; unidades: number }, a: AgrupadoresIndexados | undefined): { asignaciones?: AsignacionEntregaApi[]; sin_embarque?: number } {
  if (!a) return {};
  const filas = [...(a.porEntrega.get(e.id) ?? [])].sort((x, y) => comparar(a.embarques.get(x.embarque_id) ?? "", a.embarques.get(y.embarque_id) ?? "") || comparar(a.paquetes.get(x.paquete_id ?? "") ?? "", a.paquetes.get(y.paquete_id ?? "") ?? "") || comparar(x.id, y.id));
  const asignaciones = filas.map((x) => ({
    id: x.id,
    embarque: { id: x.embarque_id, codigo: a.embarques.get(x.embarque_id) ?? "—" },
    paquete: x.paquete_id ? { id: x.paquete_id, codigo: a.paquetes.get(x.paquete_id) ?? "—" } : null,
    unidades: x.unidades,
  }));
  return { asignaciones, sin_embarque: Math.max(0, e.unidades - filas.reduce((suma, x) => suma + x.unidades, 0)) };
}

const aEventoApi = (e: EventoDb): EventoCompraApi => ({
  id: e.id,
  linea_id: e.linea_id,
  accion: e.accion as EventoCompraApi["accion"],
  antes: e.antes,
  despues: e.despues,
  motivo: e.motivo,
  resumen: e.resumen,
  usuario_nombre: e.usuario_nombre,
  created_at: e.created_at,
});

type PartesCompra = {
  compra: CompraDb;
  proveedor: Pick<ProveedorDb, "id" | "nombre" | "es_intercompany"> | null;
  lineas: LineaDb[];
  entregas: ReadonlyMap<string, EntregaDb[]>;
  recepciones: ReadonlyMap<string, RecepcionDb[]>;
  repartos: ReadonlyMap<string, RepartoDb[]>;
  eventos: EventoDb[] | null;
  /** Fotos activas por línea (08c). Solo el detalle las lee; sin ellas, `fotos_activas` va `[]`. */
  fotos?: ReadonlyMap<string, FotoLineaDb[]>;
  /** Línea → fotos que «Traer» copiaría de la versión cancelada (08c, decisión 104). Solo el detalle las cuenta. */
  fotos_en_cancelada?: ReadonlyMap<string, number>;
};

export function armarCompraApi(p: PartesCompra, ctx: ContextoLectura): CompraApi {
  const { compra } = p;
  const estado = elegir(ESTADOS_COMPRA, compra.estado, "confirmada");
  const activas = p.lineas.filter((l) => l.activo).sort((a, b) => ordinalDe(a) - ordinalDe(b) || comparar(a.created_at, b.created_at) || comparar(a.id, b.id));
  const lineas = activas.map((l) =>
    armarLineaApi({ linea: l, entregas: p.entregas.get(l.id) ?? [], recepciones: p.recepciones.get(l.id) ?? [], repartos: p.repartos.get(l.id) ?? [], fotos: p.fotos?.get(l.id), fotos_en_cancelada: p.fotos_en_cancelada?.get(l.id) ?? 0 }, compra, ctx)
  );
  const periodos = lineas.flatMap((l) => l.entregas.map((e) => e.periodo)).sort();
  const conCosto = lineas.filter((l) => l.costo_unitario !== null);
  const recibidas = lineas.reduce((a, l) => a + l.unidades_recibidas, 0);
  const eventos = p.eventos === null ? null : ordenarHistorial(p.eventos.map(aEventoApi));
  const excede = Array.isArray(compra.excede_tope_al_confirmar) ? (compra.excede_tope_al_confirmar as CompraApi["excede_tope_al_confirmar"]) : [];
  const gmlDeRepartos = (id: string) => [...new Set((p.repartos.get(id) ?? []).map((r) => r.genero_mundo_linea_id))];
  const mia = compraEsMia(
    activas.map((l) => ({ genero_mundo_linea_id: l.genero_mundo_linea_id, reparto_gml_ids: gmlDeRepartos(l.id) })),
    ctx.combinaciones,
    ctx.catalogo.nodoGeneroMundo
  );
  // Una compra cancelada conserva su línea de tiempo pero ya no espera nada: sin próximo hito (y fuera de «Con hitos vencidos»).
  const tiempo = tiempoDeCompra({ fecha_compra: compra.fecha_compra, entregas: lineas.flatMap((l) => l.entregas) }, ctx.agrupadores?.tiempo ?? INDICE_VACIO, ctx.hoy);
  const tiempoCompra = estado === "cancelada" ? { ...tiempo, proximo_hito: null } : tiempo;
  return {
    id: compra.id,
    numero: compra.numero,
    proveedor: { id: compra.proveedor_id, nombre: p.proveedor?.nombre ?? "—", es_intercompany: p.proveedor?.es_intercompany ?? false },
    origen: elegir(ORIGENES_COMPRA, compra.origen, "comprador"),
    estado,
    saldo_cerrado: tieneSaldoCerrado({ estado, cancelada_at: compra.cancelada_at }),
    fecha_compra: compra.fecha_compra,
    referencia: compra.referencia,
    moneda: compra.moneda === "USD" ? "USD" : "PEN",
    nota: compra.nota,
    justificacion_exceso: compra.justificacion_exceso,
    excede_tope_al_confirmar: excede,
    creada_por: { nombre: compra.usuario_nombre, at: compra.created_at },
    modificada_por: compra.revision > 0 ? { nombre: compra.updated_by_nombre, at: compra.updated_at } : null,
    confirmada_por: compra.confirmada_at ? { nombre: compra.confirmada_por_nombre, at: compra.confirmada_at } : null,
    cancelada_por: compra.cancelada_at ? { nombre: compra.cancelada_por_nombre, at: compra.cancelada_at, motivo: compra.motivo_cancelacion ?? "" } : null,
    lineas,
    totales: { unidades: lineas.reduce((a, l) => a + l.unidades, 0), costo: conCosto.length === 0 ? null : conCosto.reduce((a, l) => a + (l.costo_unitario ?? 0) * l.unidades, 0), recibidas },
    llegadas: periodos.length > 0 ? { desde: periodos[0], hasta: periodos[periodos.length - 1], entregas: periodos.length } : null,
    mia,
    revision: compra.revision,
    puede: puede(
      { estado, cancelada_at: compra.cancelada_at, unidades_recibidas: recibidas, lineas_activas: activas.length, perfil_id: compra.perfil_id },
      { rol: ctx.rol, id: ctx.perfil_id },
      // `aplicar_reparto` queda fuera de la 08g (§7: no hay ruta todavía), así que se apaga aunque `0_13_1` lo traiga en `true`.
      { fase: "m8", disponibles: { ...FUNCIONES_DISPONIBLES_0_13_1, aplicar_reparto: false } }
    ),
    historial: eventos ?? [],
    avisos: [...new Set(lineas.flatMap((l) => l.avisos))],
    ...(ctx.agrupadores ? { viaje: compra.viaje_id ? (ctx.agrupadores.viajes.get(compra.viaje_id) ?? null) : null } : {}),
    numero_oc: compra.numero_oc ?? null,
    ...tiempoCompra,
  };
}

function agrupar<T>(items: readonly T[], clave: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = clave(it);
    const l = m.get(k);
    if (l) l.push(it);
    else m.set(k, [it]);
  }
  return m;
}

// ─── Lecturas ───

const sinFiltros = (q: ComprasQuery) => q.q === undefined || q.q === "";

/** `GET /api/compras`: la lista con líneas y entregas (el historial va vacío). Los filtros se aplican aquí; el texto libre, también. */
export async function listarCompras(d: Db, usuario: UsuarioCompras, q: ComprasQuery, flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi[]>> {
  const datos = await leerDatosCompras(d);
  if (datos.error) return fallaDb(datos.error, "compras: leer la lista");
  const flujoListo = await resolverFlujo(flujo);
  const marcasLote = datos.data.lineas.filter((l) => l.tipo !== "especifica" && l.marca_id !== null).map((l) => l.marca_id as string);
  const ctx = await armarContexto(d, usuario, flujoListo, marcasLote);
  if (ctx.respuesta) return falla(ctx.respuesta);

  const lineasDe = agrupar(datos.data.lineas, (l) => l.compra_id);
  const entregas = agrupar(datos.data.entregas, (e) => e.linea_id);
  const recepciones = agrupar(datos.data.recepciones, (r) => r.linea_id);
  const repartos = agrupar(datos.data.repartos, (r) => r.linea_id);
  const proveedores = new Map(datos.data.proveedores.map((p) => [p.id, p]));

  const salida: CompraApi[] = [];
  for (const compra of datos.data.compras) {
    if (q.estado !== undefined && compra.estado !== q.estado) continue;
    if (q.proveedor_id !== undefined && compra.proveedor_id !== q.proveedor_id) continue;
    if (q.origen !== undefined && compra.origen !== q.origen) continue;
    const api = armarCompraApi({ compra, proveedor: proveedores.get(compra.proveedor_id) ?? null, lineas: lineasDe.get(compra.id) ?? [], entregas, recepciones, repartos, eventos: null }, ctx.data);
    if (!cumpleFiltros(api, datos.data, q, ctx.data)) continue;
    salida.push(api);
  }
  salida.sort((a, b) => comparar(b.fecha_compra, a.fecha_compra) || comparar(b.numero, a.numero));
  return listo(salida);
}

/** Filtros que miran el contenido de la compra ya armada (mes de entrega, árbol, marca, «mis líneas», «por confirmar», texto). */
function cumpleFiltros(api: CompraApi, datos: DatosCompras, q: ComprasQuery, ctx: ContextoLectura): boolean {
  if (q.llegada_desde !== undefined || q.llegada_hasta !== undefined) {
    const desde = q.llegada_desde ?? "0000-00";
    const hasta = q.llegada_hasta ?? "9999-99";
    if (!api.lineas.some((l) => l.entregas.some((e) => e.periodo >= desde && e.periodo <= hasta))) return false;
  }
  if (q.genero_id !== undefined || q.mundo_id !== undefined || q.linea_id !== undefined) {
    const nodosDe = (l: LineaCompraApi): string[] => (l.gml_id !== null ? [l.gml_id] : (l.reparto?.filas ?? []).map((f) => f.gml_id));
    const coincide = api.lineas.some((l) =>
      nodosDe(l).some((id) => {
        const n = ctx.catalogo.nodos.get(id);
        return n !== undefined && (q.genero_id === undefined || n.genero_id === q.genero_id) && (q.mundo_id === undefined || n.mundo_id === q.mundo_id) && (q.linea_id === undefined || n.linea_id === q.linea_id);
      })
    );
    if (!coincide) return false;
  }
  if (q.marca_id !== undefined) {
    const marcasDe = (l: LineaCompraApi) => [l.marca_id, ...(l.reparto?.filas ?? []).map((f) => f.marca_id)];
    if (!api.lineas.some((l) => marcasDe(l).includes(q.marca_id as string))) return false;
  }
  if (q.viaje_id !== undefined) {
    // Ficha 08b: `sin_viaje` pide las compras sin viaje; un uuid, las de ese viaje. La cookie del viaje activo nunca se lee aquí (R22).
    if (q.viaje_id === "sin_viaje") {
      if (api.viaje) return false;
    } else if (api.viaje?.id !== q.viaje_id) return false;
  }
  if (q.embarque_id !== undefined && !api.lineas.some((l) => l.entregas.some((e) => e.asignaciones?.some((a) => a.embarque.id === q.embarque_id)))) return false;
  if (q.mio && !api.mia) return false;
  if (q.por_confirmar && !api.lineas.some((l) => l.entregas.some((e) => e.vencida))) return false;
  // 08b-1b: `vencido` = algún hito vencido; un ingreso «por confirmar» no cuenta (§3.2).
  if (q.proximo_hito === "vencido" && (api.estado === "cancelada" || !tramosConHitoVencido(api.linea_de_tiempo))) return false;
  if (!sinFiltros(q)) {
    const t = (q.q as string).toLocaleLowerCase("es");
    const texto = `${api.numero} ${api.numero_oc ?? ""} ${api.proveedor.nombre} ${api.referencia ?? ""}`.toLocaleLowerCase("es");
    if (!texto.includes(t)) return false;
  }
  void datos;
  return true;
}

/** `GET /api/compras/[id]`: una compra con su historial. */
export async function leerCompra(d: Db, usuario: UsuarioCompras, id: string, flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi>> {
  const datos = await leerDatosDeCompra(d, id);
  if (datos.error) return fallaDb(datos.error, "compras: leer la compra");
  if (!datos.data) return noEncontrada();
  const eventos = await leerEventosDeCompra(d, id);
  if (eventos.error) return fallaDb(eventos.error, "compras: leer el historial");
  return armarDeDatos(d, usuario, datos.data, eventos.data, flujo);
}

async function armarDeDatos(d: Db, usuario: UsuarioCompras, datos: DatosDeCompra, eventos: EventoDb[] | null, flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi>> {
  const marcasLote = datos.lineas.filter((l) => l.tipo !== "especifica" && l.marca_id !== null).map((l) => l.marca_id as string);
  const ctx = await armarContexto(d, usuario, await resolverFlujo(flujo), marcasLote);
  if (ctx.respuesta) return falla(ctx.respuesta);
  // El detalle muestra fecha original y reprogramaciones de cada hito: el resumen se pide SOLO de los embarques de esta compra, en una llamada.
  const agr = ctx.data.agrupadores;
  if (agr) {
    const ids = embarquesDeEntregas(agr.tiempo, datos.entregas.map((e) => e.id));
    if (ids.length > 0) {
      const r = await leerResumenHitos(d, ids);
      if (r.error) return fallaDb(r.error, "compras: leer el resumen de hitos");
      const resumenes = new Map<string, ResumenHito[]>();
      for (const f of r.data) {
        const fila: ResumenHito = { hito: f.hito as ResumenHito["hito"], paquete_id: f.paquete_id, fecha_original: f.fecha_original, reprogramaciones: Number(f.reprogramaciones), ultima_causa: f.ultima_causa };
        resumenes.set(f.embarque_id, [...(resumenes.get(f.embarque_id) ?? []), fila]);
      }
      ctx.data.agrupadores = { ...agr, tiempo: { ...agr.tiempo, resumenes } };
    }
  }
  return listo(
    armarCompraApi(
      { compra: datos.compra, proveedor: datos.proveedor, lineas: datos.lineas, entregas: agrupar(datos.entregas, (e) => e.linea_id), recepciones: agrupar(datos.recepciones, (r) => r.linea_id), repartos: agrupar(datos.repartos, (r) => r.linea_id), eventos, fotos: agrupar(datos.fotos, (f) => f.linea_id), fotos_en_cancelada: datos.fotos_en_cancelada },
      ctx.data
    )
  );
}

/** `GET /api/compras/[id]/historial`. */
export async function leerHistorial(d: Db, id: string): Promise<Salida<EventoCompraApi[]>> {
  const existe = await leerDatosDeCompra(d, id);
  if (existe.error) return fallaDb(existe.error, "compras: leer la compra");
  if (!existe.data) return noEncontrada();
  const eventos = await leerEventosDeCompra(d, id);
  if (eventos.error) return fallaDb(eventos.error, "compras: leer el historial");
  return listo(ordenarHistorial(eventos.data.map(aEventoApi)));
}

/** `GET /api/compras/proveedores`: con las compras no canceladas de cada uno. Los contactos llegan con M9a. */
export async function listarProveedores(d: Db): Promise<Salida<ProveedorApi[]>> {
  const [proveedores, compras] = await Promise.all([leerProveedoresDb(d), leerDatosCompras(d)]);
  if (proveedores.error) return fallaDb(proveedores.error, "compras: leer los proveedores");
  if (compras.error) return fallaDb(compras.error, "compras: leer las compras");
  const cuenta = new Map<string, number>();
  for (const c of compras.data.compras) if (c.estado !== "cancelada") cuenta.set(c.proveedor_id, (cuenta.get(c.proveedor_id) ?? 0) + 1);
  return listo(
    proveedores.data.map((p) => ({
      id: p.id,
      codigo: p.codigo,
      nombre: p.nombre,
      pais: p.pais,
      ciudad: p.ciudad,
      identificacion: p.identificacion,
      es_intercompany: p.es_intercompany,
      nota: p.nota,
      activo: p.activo,
      compras: cuenta.get(p.id) ?? 0,
      contactos: [],
    }))
  );
}

// ─── Escrituras: validar con las reglas puras y llamar a la función de la base ───

/** El modelo mínimo de la compra que usan las validaciones puras (el mismo que `compra_recalcular_estado` y `compra_foto`). */
export function modeloDeDatos(d: DatosDeCompra): ModeloCompra {
  return {
    estado: elegir(ESTADOS_COMPRA, d.compra.estado, "confirmada"),
    revision: d.compra.revision,
    cancelada_at: d.compra.cancelada_at,
    fecha_compra: d.compra.fecha_compra,
    lineas: d.lineas.map((l) => ({ id: l.id, unidades: l.unidades, unidades_recibidas: l.unidades_recibidas, unidades_canceladas: l.unidades_canceladas, activo: l.activo })),
    recepciones: d.recepciones.map((r) => ({
      id: r.id,
      linea_id: r.linea_id,
      recibida_periodo: mesDe(r.recibida_periodo),
      unidades: r.unidades,
      fecha_recepcion: r.fecha_recepcion,
      origen: elegir(ORIGENES_RECEPCION, r.origen, "manual"),
    })),
  };
}

/** Lo que dice la función de la base: `ok` con la compra, o el `motivo` traducido al `404`/`409` de la API. */
function resultadoDeRpc(r: { data: unknown; error: Parameters<typeof fallaDb>[0] | null }, contexto: string): Salida<{ datos: Record<string, unknown> }> {
  if (r.error) return fallaDb(r.error, contexto);
  const i = interpretarResultadoFuncion(r.data);
  if (!i.ok) return respuestaDeError(errorDeMotivo(i.motivo));
  return listo({ datos: { ...i.datos, compra_id: i.compra_id, revision: i.revision } });
}

async function cargarParaEscribir(d: Db, id: string): Promise<Salida<DatosDeCompra>> {
  const datos = await leerDatosDeCompra(d, id);
  if (datos.error) return fallaDb(datos.error, "compras: leer la compra");
  if (!datos.data) return noEncontrada();
  return listo(datos.data);
}

/** `POST /api/compras/[id]/recibir`: «Confirmar ingreso» (`registrar_recepciones`). */
export async function confirmarIngreso(d: Db, usuario: UsuarioCompras, id: string, cuerpo: Recibir, flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi>> {
  const previa = await cargarParaEscribir(d, id);
  if (previa.respuesta) return falla(previa.respuesta);
  const rechazo = validarRecepciones(modeloDeDatos(previa.data), cuerpo.revision, cuerpo.recepciones);
  if (rechazo) return respuestaDeError(errorDeMotivo(rechazo.motivo), rechazo.detalle);

  const args = argsRegistrarRecepciones({
    compra_id: id,
    revision: cuerpo.revision,
    recepciones: cuerpo.recepciones.map((r) => ({ linea_id: r.linea_id, recibida_periodo: r.recibida_periodo, unidades: r.unidades, fecha_recepcion: r.fecha_recepcion, nota: r.nota, origen: "manual" as const })),
    actor: actorDe(usuario),
    motivo: null,
  });
  const r = resultadoDeRpc(await rpcRegistrarRecepciones(d, args), "compras: confirmar el ingreso");
  if (r.respuesta) return falla(r.respuesta);
  return leerCompra(d, usuario, id, flujo);
}

/** `DELETE /api/compras/[id]/recepciones/[recepcionId]?revision=` (`quitar_recepcion`). */
export async function quitarIngreso(d: Db, usuario: UsuarioCompras, id: string, recepcionId: string, revision: number, flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi>> {
  const previa = await cargarParaEscribir(d, id);
  if (previa.respuesta) return falla(previa.respuesta);
  const rechazo = validarQuitarRecepcion(modeloDeDatos(previa.data), revision, recepcionId);
  if (rechazo) return respuestaDeError(errorDeMotivo(rechazo.motivo), rechazo.detalle);

  const r = resultadoDeRpc(await rpcQuitarRecepcion(d, argsQuitarRecepcion({ compra_id: id, recepcion_id: recepcionId, revision, actor: actorDe(usuario) })), "compras: quitar el ingreso");
  if (r.respuesta) return falla(r.respuesta);
  return leerCompra(d, usuario, id, flujo);
}

/** `POST /api/compras/[id]/cancelar` (`cancelar_compra`): sin recepciones, `cancelada`; con ellas, cierra el saldo. */
export async function cancelarCompra(d: Db, usuario: UsuarioCompras, id: string, cuerpo: Cancelar, flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi>> {
  const previa = await cargarParaEscribir(d, id);
  if (previa.respuesta) return falla(previa.respuesta);
  const rechazo = validarCancelacion(modeloDeDatos(previa.data), cuerpo.revision, cuerpo.motivo);
  if (rechazo) return respuestaDeError(errorDeMotivo(rechazo));

  const r = resultadoDeRpc(await rpcCancelarCompra(d, argsCancelarCompra({ compra_id: id, revision: cuerpo.revision, motivo: cuerpo.motivo, actor: actorDe(usuario) })), "compras: cancelar la compra");
  if (r.respuesta) return falla(r.respuesta);
  return leerCompra(d, usuario, id, flujo);
}

/**
 * `PUT /api/compras/[id]/oc` (`editar_oc_compra`): registra, cambia o quita la OC de UNA compra no cancelada. `antes` (lo que vio el
 * formulario) y `numero_oc` viajan ya normalizados (`btrim`, vacío = `null`) como los compara la función. No sube `revision`: no se pide.
 * La función decide `no_encontrado` (404), `no_editable`, `sin_cambios`, `oc_cambio`, `oc_repetida` (409) y `oc_invalida` (400); esas
 * respuestas no escriben nada. Con éxito, el aviso `oc_de_otro_proveedor` (si lo hay) no impide guardar. Antes de llamar a la función, `409
 * motivo_requerido` si `antes` tenía valor y la OC cambia o se quita sin motivo (`exigeMotivoOc`; no depende del rol). El importador
 * (`aplicarOcs`) llama a la función directo, con su motivo «Importado de …».
 */
export async function editarOcCompra(d: Db, usuario: UsuarioCompras, id: string, cuerpo: EditarOc): Promise<Salida<RespuestaEditarOcApi>> {
  if (exigeMotivoOc(cuerpo)) return respuestaDeError(ERROR_MOTIVO_OC);
  const args = argsEditarOc({ compra_id: id, antes: cuerpo.antes, numero_oc: cuerpo.numero_oc, motivo: cuerpo.motivo ?? null, actor: actorDe(usuario) });
  const rpc = await rpcEditarOcCompra(d, args);
  if (rpc.error) return fallaDb(rpc.error, "compras: editar la OC");
  const r = interpretarResultadoOc(rpc.data);
  if (r === null) return respuestaDeError(errorDeMotivo("desconocido"));
  if (!r.ok) return respuestaDeError(errorDeOc(r, normalizarOc(cuerpo.numero_oc)));
  const compra = await leerOcDeCompra(d, id);
  if (compra.error) return fallaDb(compra.error, "compras: leer la OC guardada");
  if (!compra.data) return noEncontrada();
  return listo({ compra: { id: compra.data.id, numero: compra.data.numero, numero_oc: compra.data.numero_oc }, avisos: avisosDeOc(r.numero_oc, r.avisos) });
}

// ─── «Aceptar sugerencia»: la parte de compras ───

export type PertenenciaEntrega = { compra_id: string; tipo: TipoLinea };

/**
 * Pertenencia del pedido: la línea existe y la entrega es de esa línea; la compra se deriva de la línea. Si no, `404 no_pertenece`
 * (nunca se dice cuál de las dos falló). Devuelve el tipo de la línea para que quien llama decida si es un lote.
 */
export async function pertenenciaDeEntrega(d: Db, lineaId: string, entregaId: string): Promise<Salida<PertenenciaEntrega>> {
  const r = await leerLineaYEntrega(d, lineaId, entregaId);
  if (r.error) return fallaDb(r.error, "compras: comprobar la línea y la entrega");
  if (!r.data || !r.data.entrega) return respuestaDeError(errorDeMotivo("no_pertenece"));
  return listo({ compra_id: r.data.linea.compra_id, tipo: elegir(TIPOS_LINEA, r.data.linea.tipo, "especifica") });
}

/**
 * Registra la recepción que propone la sugerencia aceptada (`recibida_periodo = X`, fecha = último día de X, `origen = 'sugerencia'`,
 * a nombre de quien acepta) con `registrar_recepciones`; el evento lleva «sugerencia de conciliación oct-2026» como motivo.
 */
export async function registrarSugerenciaAceptada(
  d: Db,
  usuario: UsuarioCompras,
  p: { compra_id: string; linea_id: string; periodo: Mes; unidades: number; revision: number },
  flujo?: ProveedorDeFlujo
): Promise<Salida<CompraApi>> {
  const previa = await cargarParaEscribir(d, p.compra_id);
  if (previa.respuesta) return falla(previa.respuesta);
  const { recepcion, motivo } = recepcionDeSugerencia({ linea_id: p.linea_id, periodo: p.periodo, unidades: p.unidades });
  const rechazo = validarRecepciones(modeloDeDatos(previa.data), p.revision, [recepcion]);
  if (rechazo) return respuestaDeError(errorDeMotivo(rechazo.motivo), rechazo.detalle);

  const args = argsRegistrarRecepciones({ compra_id: p.compra_id, revision: p.revision, recepciones: [recepcion], actor: actorDe(usuario), motivo });
  const r = resultadoDeRpc(await rpcRegistrarRecepciones(d, args), "compras: aceptar la sugerencia");
  if (r.respuesta) return falla(r.respuesta);
  return leerCompra(d, usuario, p.compra_id, flujo);
}

// ─── Importador de carga inicial ───

/** La línea que el importador pretende crear, para que quien llama calcule el aviso `exceso` con el flujo (compras no importa el flujo). */
export type LineaParaFlujo = {
  fila: number;
  fecha_compra: string;
  tipo: TipoLinea;
  genero_mundo_linea_id: string | null;
  equivalencia_id: string | null;
  marca_id: string | null;
  agrupacion_marca_id: string | null;
  destino: "cd" | "tienda" | "intercompany_directo";
  unidades: number;
  entregas: { periodo: string; unidades: number }[];
  repartos: { entrega_periodo: string; marca_id: string; genero_mundo_linea_id: string; equivalencia_id: string | null; unidades: number }[];
  recibidas: { recibida_periodo: string; unidades: number }[];
};

/** `fila → detalle` de las líneas que dejan algún mes sobre el tope; quien llama la arma con el flujo (y puede devolver vacío si no hay cerrada). */
export type CalculoExceso = (lineas: LineaParaFlujo[]) => Promise<ReadonlyMap<number, string>>;

/** Las líneas NUEVAS de la previsualización, en la forma que pide el cálculo del exceso. */
export function lineasParaFlujo(r: ResultadoPrevisualizacion): LineaParaFlujo[] {
  return r.compras.flatMap((c) =>
    c.lineas.map((l) => ({
      fila: l.fila,
      fecha_compra: c.fecha_compra,
      tipo: l.linea.tipo,
      genero_mundo_linea_id: l.linea.genero_mundo_linea_id,
      equivalencia_id: l.linea.equivalencia_id,
      marca_id: l.linea.marca_id,
      agrupacion_marca_id: l.linea.agrupacion_marca_id,
      destino: l.linea.destino,
      unidades: l.linea.unidades,
      entregas: l.linea.entregas.map((e) => ({ periodo: e.periodo, unidades: e.unidades })),
      repartos: l.linea.repartos.map((x) => ({ entrega_periodo: x.entrega_periodo, marca_id: x.marca_id, genero_mundo_linea_id: x.genero_mundo_linea_id, equivalencia_id: x.equivalencia_id, unidades: x.unidades })),
      recibidas: l.linea.recepciones.map((x) => ({ recibida_periodo: x.recibida_periodo, unidades: x.unidades })),
    }))
  );
}

/** El contenido de una línea ya importada, para decir QUÉ cambió cuando el archivo trae otro contenido para la misma clave. */
function contenidoDeLinea(l: LineaDb, compra: CompraDb, datos: DatosCompras): ContenidoLinea {
  const alcance = l.alcance !== null && typeof l.alcance === "object" && !Array.isArray(l.alcance) ? (l.alcance as Record<string, unknown>) : {};
  const ids = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : []);
  return {
    tipo: elegir(TIPOS_LINEA, l.tipo, "especifica"),
    genero_mundo_linea_id: l.genero_mundo_linea_id,
    equivalencia_id: l.equivalencia_id,
    marca_id: l.marca_id,
    agrupacion_marca_id: l.agrupacion_marca_id,
    tallas: elegir(TALLAS_COMPRA, l.tallas, "ambas"),
    unidades: l.unidades,
    costo_unitario: l.costo_unitario === null ? null : Number(l.costo_unitario),
    destino: elegir(DESTINOS_COMPRA, l.destino, "cd"),
    tienda_id: l.tienda_id,
    alcance: { generos: ids(alcance.generos), mundos: ids(alcance.mundos), lineas: ids(alcance.lineas) },
    entregas: fundirEntregas(datos.entregas.filter((e) => e.linea_id === l.id).map((e) => ({ periodo: mesDe(e.periodo), unidades: e.unidades }))),
    // Lo que el archivo dijo en RECIBIDAS quedó como recepción `importada`; las que se confirmaron después no son del archivo.
    recibidas: datos.recepciones.filter((r) => r.linea_id === l.id && r.origen === "importada").reduce((a, r) => a + r.unidades, 0),
    nota: l.nota,
    moneda: compra.moneda === "USD" ? "USD" : "PEN",
    fecha_compra: compra.fecha_compra,
  };
}

/**
 * El catálogo con que se valida una línea (importador y captura manual, 08g): árbol, nodos, equivalencias, marcas con `modalidad_efectiva`,
 * agrupaciones, tiendas, proveedores, repartos vigentes de las marcas con lote y reglas intercompany. Leído FRESCO (nada de caché).
 */
async function catalogoCaptura(d: Db): Promise<Salida<CatalogoCaptura>> {
  const [catalogo, reglas, proveedores] = await Promise.all([leerCatalogo(d), leerVigentes(d, undefined, undefined), leerProveedoresDb(d)]);
  if (catalogo.error || !catalogo.data) return fallaDb(catalogo.error as NonNullable<typeof catalogo.error>, "compras: leer el catálogo");
  if (proveedores.error) return fallaDb(proveedores.error, "compras: leer los proveedores");
  if (reglas.respuesta) return falla(reglas.respuesta);
  const cat = catalogo.data;
  const marcas = cat.gml.marcas.map((m) => ({
    id: m.id,
    codigo: m.codigo,
    nombre: m.nombre,
    activo: m.activo,
    agrupacion_marca_id: m.agrupacion_marca_id,
    conjunto_marca_id: m.conjunto_marca_id ?? null,
    modalidad_efectiva: modalidadEfectiva(m),
  }));
  const conLote = marcas.filter((m) => m.modalidad_efectiva === "barrido" || m.modalidad_efectiva === "mixta").map((m) => m.id);
  const vigentes = conLote.length === 0 ? listo({ repartos: [], sin_reparto: [] as string[] }) : await leerRepartosVigentes(d, conLote);
  if (vigentes.respuesta) return falla(vigentes.respuesta);
  const reglasBase: ReglaBase[] = reglas.data.reglas.map((r) => ({ id: r.id, marca_id: r.marca_id, genero_mundo_linea_id: r.genero_mundo_linea_id, equivalencia_id: r.equivalencia_id, vigente_desde: r.vigente_desde, activo: true }));
  return listo({
    generos: cat.gml.arbol.generos,
    mundos: cat.gml.arbol.mundos,
    lineas: cat.gml.arbol.lineas,
    nodos: cat.gml.arbol.nodos.map((n) => ({
      id: n.id,
      genero_id: n.genero_id,
      mundo_id: n.mundo_id,
      linea_id: n.linea_id,
      activo: n.activo,
      nivel_planificacion: n.nivel_planificacion === "GMLE" ? "GMLE" : "GML",
    })),
    equivalencias: cat.equivalencias.map((e) => ({ id: e.id, genero_mundo_linea_id: e.genero_mundo_linea_id, codigo: e.codigo, nombre: e.nombre, es_generica: e.es_generica, activo: e.activo })),
    marcas,
    agrupaciones: cat.gml.estado.agrupaciones.map((a) => ({ id: a.id, codigo: "codigo" in a && typeof a.codigo === "string" ? a.codigo : a.nombre, nombre: a.nombre, activo: a.activo })),
    tiendas: cat.tiendas.map((t) => ({ id: t.id, codigo: t.codigo, nombre: t.nombre, tipo: t.tipo, activo: t.activo })),
    proveedores: proveedores.data.map((p) => ({ id: p.id, nombre: p.nombre, codigo: p.codigo, activo: p.activo, es_intercompany: p.es_intercompany })),
    repartos: vigentes.data.repartos.map((r) => ({
      marca_id: r.marca_id,
      reparto_id: r.reparto_id,
      version: r.version,
      modo: r.modo,
      error_reparto_pp: r.error_reparto_pp,
      temporadas_usadas: r.temporadas_usadas,
      filas: r.filas,
    })),
    reglas: reglasBase,
  });
}

/** El estado del mundo que necesita `previsualizarImportacionCompras`, leído FRESCO (nada de caché: se decide `igual` o `nueva` con él). */
async function estadoImportacion(d: Db): Promise<Salida<EstadoImportacionCompras>> {
  const [catalogo, datos, conOc] = await Promise.all([catalogoCaptura(d), leerDatosCompras(d), leerComprasConOc(d)]);
  if (catalogo.respuesta) return falla(catalogo.respuesta);
  if (datos.error) return fallaDb(datos.error, "compras: leer las compras");
  if (conOc.error) return fallaDb(conOc.error, "compras: leer las OC vivas");

  const compraPorId = new Map(datos.data.compras.map((c) => [c.id, c]));
  const lineasExistentes: LineaExistente[] = [];
  for (const l of datos.data.lineas) {
    const compra = compraPorId.get(l.compra_id);
    if (!compra || !l.clave_importacion) continue;
    lineasExistentes.push({
      clave: l.clave_importacion,
      huella: l.huella_importacion,
      compra_id: compra.id,
      compra_numero: compra.numero,
      compra_estado: elegir(ESTADOS_COMPRA, compra.estado, "confirmada"),
      contenido: contenidoDeLinea(l, compra, datos.data),
    });
  }
  const comprasExistentes: CompraExistente[] = datos.data.compras.map((c) => ({
    id: c.id,
    numero: c.numero,
    proveedor_id: c.proveedor_id,
    referencia: c.referencia,
    estado: elegir(ESTADOS_COMPRA, c.estado, "confirmada"),
    cancelada_at: c.cancelada_at,
    perfil_id: c.perfil_id,
    fecha_compra: c.fecha_compra,
    moneda: elegir(MONEDAS, c.moneda, "PEN"),
    numero_oc: c.numero_oc ?? null,
  }));
  const nombreProveedor = new Map(datos.data.proveedores.map((p) => [p.id, p.nombre]));
  const ocsVivas: OcViva[] = conOc.data.flatMap((c) =>
    c.numero_oc === null ? [] : [{ compra_id: c.id, compra_numero: c.numero, proveedor_id: c.proveedor_id, proveedor_nombre: nombreProveedor.get(c.proveedor_id) ?? "otro proveedor", numero_oc: c.numero_oc }]
  );

  return listo({
    ...catalogo.data,
    proveedores: datos.data.proveedores.map((p) => ({ id: p.id, nombre: p.nombre, codigo: p.codigo, activo: p.activo, es_intercompany: p.es_intercompany })),
    compras: comprasExistentes,
    lineas_existentes: lineasExistentes,
    ocs_vivas: ocsVivas,
  });
}

// ─── Columnas VIAJE, EMBARQUE y PAQUETE (ficha 08b, §3.9) ───

/** Las tres columnas nuevas de una fila del archivo (texto de celda; ausentes o vacías = no vino). */
export type FilaConColumnasAgrupador = { viaje?: string; embarque?: string; paquete?: string };

/** Lo que las columnas de agrupador deciden tras clasificar las filas como M8: qué filas se omiten y qué se hará después de importar. */
export type EvaluacionAgrupadoresCompras = {
  /** Filas que no se mandan a `importar_compra` (código desconocido, viaje cancelado, llegada distinta del embarque…). */
  omisiones: { fila: number; motivo: MotivoOmisionCompraAgrupador; detalle?: string }[];
  /** Una entrada por cada fila que traía alguna de las tres columnas (en `previsualizar` ya es el reporte final). */
  filas: AgrupadorImportacionCompraApi[];
  /** Estado interno de quien evaluó; el servicio de compras no lo mira y se lo devuelve a `aplicar`. */
  pendiente: unknown;
};

/**
 * Ganchos con que `src/lib/compras/agrupadores/servicio.ts` se engancha al importador de compras sin que este archivo lo importe (evita
 * el ciclo y mantiene a compras independiente de los agrupadores). `evaluar` corre tras clasificar las filas y antes de aplicar nada;
 * `aplicar` corre DESPUÉS de las `importar_compra` (una transacción por compra) y hace las otras dos transacciones de §3.9
 * (`asignar_viaje_compras` y `aplicar_movimiento_agrupador`). `comprasImportadas` mapea la clave de cada compra recién creada a su id.
 */
export type GanchosAgrupadoresCompras = {
  evaluar(entrada: { filas: readonly FilaConColumnasAgrupador[]; resultado: ResultadoPrevisualizacion }): Promise<Salida<EvaluacionAgrupadoresCompras>>;
  aplicar(evaluacion: EvaluacionAgrupadoresCompras, comprasImportadas: ReadonlyMap<string, string>): Promise<AgrupadorImportacionCompraApi[]>;
};

/**
 * `POST /api/compras/importar` (importador normal para los tres roles; carga inicial solo planner y admin). `previsualizar` clasifica cada línea (`nueva`, `igual`, `cambiada`) y
 * dice qué se omite y por qué; `aplicar` hace lo mismo y llama a `importar_compra` UNA vez por compra (todo o nada por compra): un
 * corte deja las compras ya aplicadas completas y las demás sin aplicar, y reimportar completa lo que falta (las aplicadas dan `igual`).
 * El aviso `exceso` lo calcula `calcularExceso` (con el flujo) si se pasa; sin él, no hay aviso.
 */
export async function importarCompras(
  d: Db,
  usuario: UsuarioCompras,
  cuerpo: ImportarCompras | ImportarComprasConAgrupadores,
  calcularExceso?: CalculoExceso,
  agrupadores?: GanchosAgrupadoresCompras,
): Promise<Salida<ReporteImportacionComprasApi>> {
  // La decisión de rol es de `puedeImportar`: el importador normal es de los tres roles; la carga inicial, solo de planner y admin.
  if (!puedeImportar(usuario.rol, cuerpo.carga_inicial)) return fallaMensaje(MENSAJE_IMPORTAR_SIN_PERMISO, 403);

  const [estado, k] = await Promise.all([estadoImportacion(d), kPrimaDe(d)]);
  if (estado.respuesta) return falla(estado.respuesta);
  if (k.respuesta) return falla(k.respuesta);

  // El comprador solo agrega líneas a su propio borrador (A1/A2): la previsualización omite las filas hacia otra compra existente y
  // `importar_compra` lo vuelve a comprobar bajo candado (`restringido` en `p_actor`).
  const comprador = usuario.rol === "comprador" ? { perfil_id: usuario.id } : null;
  let resultado = previsualizarImportacionCompras(cuerpo.filas, cuerpo.mezcla, estado.data, { carga_inicial: cuerpo.carga_inicial, k_prima: k.data, comprador, archivo_nombre: cuerpo.archivo_nombre });
  // Columnas VIAJE, EMBARQUE y PAQUETE: la fila se clasifica primero como en M8 (con la huella de lo que dice el archivo) y después se
  // evalúan; las que se omiten salen del plan antes de calcular el exceso y de aplicar nada.
  let evaluacion: EvaluacionAgrupadoresCompras | null = null;
  if (agrupadores) {
    const ev = await agrupadores.evaluar({ filas: cuerpo.filas as readonly FilaConColumnasAgrupador[], resultado });
    if (ev.respuesta) return falla(ev.respuesta);
    evaluacion = ev.data;
    resultado = omitirFilasDelPlan(resultado, evaluacion.omisiones);
  }
  if (calcularExceso) {
    const lineas = lineasParaFlujo(resultado);
    if (lineas.length > 0) {
      const excesos = await calcularExceso(lineas);
      for (const [fila, detalle] of excesos) resultado = agregarAviso(resultado, fila, "exceso", detalle);
    }
  }
  if (cuerpo.modo === "previsualizar") return listo({ ...resultado.reporte, agrupadores: evaluacion?.filas ?? [] });

  const respuestas: ResultadoAplicacionCompra[] = [];
  const importadas = new Map<string, string>();
  for (const compra of resultado.compras) {
    const r = await rpcImportarCompra(d, argsImportarCompra(compra, actorImportarDe(usuario)));
    if (r.error) {
      // Un fallo de la base (no un motivo de negocio) corta: las que siguen quedan sin aplicar y se avisa; reimportar las completa.
      const { status, mensaje } = describirErrorDb(r.error.code, r.error.message, r.error.details);
      if (status >= 500) registrarErrorDb(r.error, "compras: importar");
      respuestas.push({ clave: compra.clave, ok: false, motivo: "error", mensaje });
      break;
    }
    const i = interpretarResultadoFuncion(r.data);
    if (i.ok) {
      importadas.set(compra.clave, i.compra_id);
      respuestas.push({ clave: compra.clave, ok: true, compra_id: i.compra_id, numero: typeof i.datos.numero === "string" ? i.datos.numero : "" });
    } else {
      // `compra_no_borrador` (la compra cambió entre la lectura y el candado) y `saldo_cerrado` se informan con su motivo; nada se escribió.
      const motivo = esMotivoDeFuncion(i.motivo) || i.motivo === "compra_no_borrador" || i.motivo === "saldo_cerrado" ? i.motivo : "error";
      respuestas.push({ clave: compra.clave, ok: false, motivo, mensaje: errorDeMotivo(i.motivo).mensaje });
    }
  }
  // Las otras dos transacciones de §3.9: un corte deja la compra sin agrupador y el reporte lo dice; reimportar lo completa.
  const filasAgrupador = agrupadores && evaluacion ? await agrupadores.aplicar(evaluacion, importadas) : [];
  // La cuarta llamada (§3.7): la OC va fuera de la huella y en su propia transacción por compra; un corte deja la compra sin OC y
  // reimportar la completa.
  const ocs = await aplicarOcs(d, usuario, resultado.ocs, importadas);
  const numeros = new Map<string, { id: string; numero: string }>();
  for (const r of respuestas) if (r.ok) numeros.set(r.clave, { id: r.compra_id, numero: r.numero });
  const aplicado = reporteAplicado(resultado, respuestas);
  const oc = reporteOcAplicada(aplicado.oc, resultado.ocs, ocs, numeros);
  return listo({ ...aplicado, ...(oc === undefined ? {} : { oc }), agrupadores: filasAgrupador });
}

/**
 * Una llamada a `editar_oc_compra` por compra con OC en el plan, en el orden del archivo. Una compra que este archivo creaba y no se
 * aplicó no tiene id: su OC queda sin aplicar. Un fallo de la base corta (las que siguen quedan sin respuesta = `oc_no_aplicada`).
 */
async function aplicarOcs(d: Db, usuario: UsuarioCompras, plan: readonly PlanOcImportar[], importadas: ReadonlyMap<string, string>): Promise<ResultadoAplicacionOc[]> {
  const respuestas: ResultadoAplicacionOc[] = [];
  for (const o of plan) {
    const compraId = o.compra_id ?? importadas.get(o.compra_clave) ?? null;
    if (compraId === null) {
      respuestas.push({ compra_clave: o.compra_clave, ok: false, motivo: "oc_no_aplicada", detalle: "La compra no se aplicó, así que su OC tampoco: reimporta el archivo." });
      continue;
    }
    const rpc = await rpcEditarOcCompra(d, argsEditarOc({ compra_id: compraId, antes: o.antes, numero_oc: o.numero_oc, motivo: o.motivo, actor: actorDe(usuario) }));
    if (rpc.error) {
      const { status, mensaje } = describirErrorDb(rpc.error.code, rpc.error.message, rpc.error.details);
      if (status >= 500) registrarErrorDb(rpc.error, "compras: importar la OC");
      respuestas.push({ compra_clave: o.compra_clave, ok: false, motivo: "oc_no_aplicada", detalle: mensaje });
      break;
    }
    const r = interpretarResultadoOc(rpc.data);
    if (r === null) {
      respuestas.push({ compra_clave: o.compra_clave, ok: false, motivo: "oc_no_aplicada", detalle: errorDeMotivo("desconocido").mensaje });
    } else if (r.ok) {
      respuestas.push({ compra_clave: o.compra_clave, ok: true, sin_cambios: false, avisos: avisosDeOc(r.numero_oc, r.avisos) });
    } else if (r.motivo === "sin_cambios") {
      respuestas.push({ compra_clave: o.compra_clave, ok: true, sin_cambios: true, avisos: [] });
    } else {
      const motivo = r.motivo === "oc_repetida" || r.motivo === "oc_cambio" || r.motivo === "oc_invalida" ? r.motivo : r.motivo === "no_editable" ? "oc_no_editable" : "oc_no_aplicada";
      respuestas.push({ compra_clave: o.compra_clave, ok: false, motivo, detalle: errorDeOc(r, normalizarOc(o.numero_oc)).mensaje });
    }
  }
  return respuestas;
}

// ─── Captura manual, edición y confirmación (08g, `0.13.1`) ───

/**
 * Asigna el viaje que eligió la pantalla a una compra recién creada (`asignar_viaje_compras`, en otra transacción, 08b §3.9). Lo inyecta el
 * handler con el servicio de agrupadores (compras no lo importa: evita el ciclo). `false` si no se pudo: la compra queda creada sin viaje
 * y la respuesta avisa `viaje_no_asignado`.
 */
export type AsignarViajeCompra = (compra: { id: string; revision: number }, viajeId: string) => Promise<boolean>;

/**
 * El exceso de las líneas de una compra al confirmarla (R13), calculado con el flujo por quien llama (el handler, con `excedeTopeDeLineas`):
 * por línea (`fila` = índice en `lineas`), cada fila y mes que sube. `evaluado = false` SOLO si el flujo no se puede calcular por falta de
 * datos (sin proyección cerrada o sin meses publicados: aviso `exceso_no_evaluado`). Cualquier otra falla (la base no responde al leer la
 * huella o la cerrada, …) llega como `respuesta` y la confirmación NO sigue: decisión 26, el exceso nunca se salta por un error.
 */
export type CalculoExcesoConfirmar = (
  lineas: LineaParaFlujo[],
) => Promise<Salida<{ evaluado: boolean; filas: { fila: number; etiqueta: string; periodo: Mes; imi: number; exceso: number }[] }>>;

const fallaCaptura = (motivo: MotivoCaptura): Salida<never> => respuestaDeError(errorDeCaptura(motivo));

/** Lo que dice una función de la `0049`: `ok` con lo que devolvió, o el rechazo con su código, su texto y sus datos (`detalle`, `compra`). */
function leerRpcCaptura(
  r: RespuestaRpc,
  contexto: string,
  numeroOc: string | null = null,
  suya = false,
): Salida<Extract<ReturnType<typeof interpretarResultadoCaptura>, { ok: true }>> {
  if (r.error) return fallaDb(r.error, contexto);
  const i = interpretarResultadoCaptura(r.data);
  if (i.ok) return listo(i);
  // Carrera: el servicio la vio en borrador y la base, bajo candado, ya confirmada. Si es del comprador, es `compra_cambio` (como en `validarAcceso`).
  if (i.motivo === "solo_borrador_propio" && suya) return respuestaDeError(errorDeAcceso({ motivo: "compra_cambio", mensaje: MENSAJE_YA_NO_ES_BORRADOR }));
  const e = errorDeCaptura(i.motivo);
  const extra: Record<string, unknown> = {};
  if (i.detalle) extra.detalle = i.detalle;
  if (i.compra) extra.compra = i.compra;
  return falla(errorConDetalle(mensajeDeRechazo(i, numeroOc), e.status, e.codigo, extra));
}

const alcanceDe = (alcance: unknown): LineaActual["alcance"] => {
  const o = alcance !== null && typeof alcance === "object" && !Array.isArray(alcance) ? (alcance as Record<string, unknown>) : {};
  const ids = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : []);
  return { generos: ids(o.generos), mundos: ids(o.mundos), lineas: ids(o.lineas) };
};

/** Una línea guardada en la forma plana de `captura.ts` (entregas y recepciones como `aaaa-mm`, versión del reparto guardado). */
function lineaActualDe(l: LineaDb, datos: Pick<DatosDeCompra, "entregas" | "recepciones" | "repartos">): LineaActual {
  const repartos = datos.repartos.filter((r) => r.linea_id === l.id).sort((a, b) => comparar(a.id, b.id));
  return {
    id: l.id,
    activo: l.activo,
    tipo: elegir(TIPOS_LINEA, l.tipo, "especifica"),
    genero_mundo_linea_id: l.genero_mundo_linea_id,
    equivalencia_id: l.equivalencia_id,
    marca_id: l.marca_id,
    agrupacion_marca_id: l.agrupacion_marca_id,
    tallas: elegir(TALLAS_COMPRA, l.tallas, "ambas"),
    unidades: l.unidades,
    unidades_recibidas: l.unidades_recibidas,
    costo_unitario: l.costo_unitario === null ? null : Number(l.costo_unitario),
    destino: elegir(DESTINOS_COMPRA, l.destino, "cd"),
    tienda_id: l.tienda_id,
    alcance: alcanceDe(l.alcance),
    nota: l.nota,
    clave_importacion: l.clave_importacion,
    entregas: fundirEntregas(datos.entregas.filter((e) => e.linea_id === l.id).map((e) => ({ periodo: mesDe(e.periodo), unidades: e.unidades }))),
    recepciones: datos.recepciones.filter((r) => r.linea_id === l.id).map((r) => ({ recibida_periodo: mesDe(r.recibida_periodo), unidades: r.unidades })),
    reparto_version: repartos[0]?.reparto_version ?? null,
  };
}

const estadoDe = (c: CompraDb) => elegir(ESTADOS_COMPRA, c.estado, "confirmada");

/** La compra releída para la respuesta de una escritura (con su historial y `puede`). */
async function releer(d: Db, usuario: UsuarioCompras, id: string, flujo: ProveedorDeFlujo | undefined): Promise<Salida<CompraApi>> {
  return leerCompra(d, usuario, id, flujo);
}

/**
 * `POST /api/compras` (los tres roles, D-08g-1): crea UNA compra en BORRADOR con sus líneas (R1), a nombre de quien la crea; no cuenta en el
 * flujo hasta confirmarla. Antes de llamar a `crear_compra` valida el proveedor (existe y activo, R17) y cada línea con `prepararLinea`
 * (regla 15, entregas, reparto vigente del lote o aviso `sin_reparto`, miembro → cabeza); un rechazo de línea responde `409 <motivo>` con
 * `detalle.linea` (índice). La OC repetida del mismo proveedor (`409 oc_repetida`, R12) la decide la base. Si la pantalla eligió viaje, se
 * asigna DESPUÉS, en otra transacción (`asignarViaje`); si falla, la compra queda creada y se avisa `viaje_no_asignado`.
 */
export async function crearCompra(
  d: Db,
  usuario: UsuarioCompras,
  cuerpo: CrearCompra,
  opciones: { asignarViaje?: AsignarViajeCompra; flujo?: ProveedorDeFlujo } = {},
): Promise<Salida<RespuestaCrearCompraApi>> {
  const [cat, k] = await Promise.all([catalogoCaptura(d), kPrimaDe(d)]);
  if (cat.respuesta) return falla(cat.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  const proveedor = cat.data.proveedores.find((p) => p.id === cuerpo.proveedor_id);
  if (!proveedor) return fallaCaptura("proveedor_inexistente");
  if (!proveedor.activo) return fallaCaptura("proveedor_inactivo");

  const lineas: PayloadLineaCaptura[] = [];
  const avisos: AvisoCapturaApi[] = [];
  for (const [i, l] of cuerpo.lineas.entries()) {
    const p = prepararLinea(l, cat.data, { fecha_compra: cuerpo.fecha_compra, k_prima: k.data, reparto_obligatorio: false, con_ficha: true });
    if (!p.ok) return falla(errorConDetalle(`Línea ${i + 1}: ${p.rechazo.mensaje}`, 409, p.rechazo.motivo, { detalle: { linea: i } }));
    lineas.push(p.payload);
    avisos.push(...avisosApi(p.avisos, i));
  }

  const args = argsCrearCompra(
    { proveedor_id: cuerpo.proveedor_id, fecha_compra: cuerpo.fecha_compra, moneda: cuerpo.moneda, referencia: cuerpo.referencia, nota: cuerpo.nota, numero_oc: cuerpo.numero_oc, lineas },
    actorCaptura(usuario),
  );
  const r = leerRpcCaptura(await rpcCrearCompra(d, args), "compras: crear la compra", cuerpo.numero_oc);
  if (r.respuesta) return falla(r.respuesta);

  if (cuerpo.viaje_id) {
    const asignado = opciones.asignarViaje ? await opciones.asignarViaje({ id: r.data.compra_id, revision: r.data.revision }, cuerpo.viaje_id) : false;
    if (!asignado) avisos.push({ aviso: "viaje_no_asignado", linea: null, detalle: "La compra quedó guardada, pero no se pudo asignar al viaje: asígnalo desde el detalle." });
  }
  const compra = await releer(d, usuario, r.data.compra_id, opciones.flujo);
  if (compra.respuesta) return falla(compra.respuesta);
  return listo({ compra: compra.data, avisos });
}

/**
 * `PATCH /api/compras/[id]` (`editar_compra`): la cabecera (proveedor, fecha, moneda, referencia, nota). Acceso con `validarAcceso` (R5, R15,
 * R4); solo lo que cambia viaja (nada → `409 sin_cambios`); proveedor (R17), fecha frente a recepciones y entregas (R14); motivo si la compra
 * no es borrador (R6). La base lo repite bajo candado.
 */
export async function editarCompra(d: Db, usuario: UsuarioCompras, id: string, cuerpo: EditarCompra, flujo?: ProveedorDeFlujo): Promise<Salida<RespuestaEdicionApi>> {
  const previa = await cargarParaEscribir(d, id);
  if (previa.respuesta) return falla(previa.respuesta);
  const { compra: c } = previa.data;
  const estado = estadoDe(c);
  const acceso = validarAcceso({ estado, revision: c.revision, perfil_id: c.perfil_id }, usuario, cuerpo.revision);
  if (acceso) return respuestaDeError(errorDeAcceso(acceso));

  let proveedores: { id: string; nombre: string; activo: boolean }[] = previa.data.proveedor ? [previa.data.proveedor] : [];
  if (cuerpo.proveedor_id !== undefined && cuerpo.proveedor_id !== c.proveedor_id) {
    const p = await leerProveedoresDb(d);
    if (p.error) return fallaDb(p.error, "compras: leer los proveedores");
    proveedores = p.data;
  }
  const activas = new Set(previa.data.lineas.filter((l) => l.activo).map((l) => l.id));
  const cambio = cambiosDeCabecera(
    {
      proveedor_id: c.proveedor_id,
      fecha_compra: c.fecha_compra,
      moneda: elegir(MONEDAS, c.moneda, "PEN"),
      referencia: c.referencia,
      nota: c.nota,
      recepciones: previa.data.recepciones.map((r) => mesDe(r.recibida_periodo)),
      entregas: previa.data.entregas.filter((e) => activas.has(e.linea_id)).map((e) => mesDe(e.periodo)),
      tiene_importadas: previa.data.lineas.some((l) => l.clave_importacion !== null),
    },
    { proveedor_id: cuerpo.proveedor_id, fecha_compra: cuerpo.fecha_compra, moneda: cuerpo.moneda, referencia: cuerpo.referencia, nota: cuerpo.nota },
    proveedores,
  );
  if (!cambio.ok) return fallaCaptura(cambio.motivo);
  const sinMotivo = validarMotivo(estado, cuerpo.motivo);
  if (sinMotivo) return fallaCaptura(sinMotivo);

  const args = argsEditarCompra(id, cuerpo.revision, cambio.cambios, cuerpo.motivo, actorCaptura(usuario), cambio.resumen);
  const r = leerRpcCaptura(await rpcEditarCompra(d, args), "compras: editar la cabecera", c.numero_oc ?? null, esSuya(c, usuario));
  if (r.respuesta) return falla(r.respuesta);
  const compra = await releer(d, usuario, id, flujo);
  if (compra.respuesta) return falla(compra.respuesta);
  return listo({ compra: compra.data, ...respuestaEdicion({ avisos_edicion: [...cambio.avisos, ...avisosDeEstado(r.data.estado_anterior ?? estado, r.data.estado)] }) });
}

/**
 * `POST /api/compras/[id]/lineas` (`lineaId = null`: agrega) y `PATCH /api/compras/[id]/lineas/[lineaId]` (reemplaza la línea entera y sus
 * entregas) con `guardar_linea`. Acceso (R4, R5, R15); pertenencia de la línea (`404 no_pertenece`, regla 30 de la 08) y que siga activa;
 * `prepararLinea` (R2, R3, R9, R14, R18; en una compra que cuenta, un lote sin reparto vigente es `409 sin_reparto`); al editar, lo recibido
 * manda y el saldo cerrado congela unidades y entregas (R8), y el reparto se rehace solo si cambian tipo, marca, alcance, unidades o
 * entregas (R10). Motivo si no es borrador (R6). La descripción y el modelo se escriben solo al agregar (D-08g-6). Las entregas con
 * embarque (`409 entrega_asignada`, R11) las decide la base bajo candado.
 */
export async function guardarLinea(
  d: Db,
  usuario: UsuarioCompras,
  id: string,
  lineaId: string | null,
  cuerpo: GuardarLinea,
  flujo?: ProveedorDeFlujo,
): Promise<Salida<RespuestaEdicionApi>> {
  const previa = await cargarParaEscribir(d, id);
  if (previa.respuesta) return falla(previa.respuesta);
  const { compra: c } = previa.data;
  const estado = estadoDe(c);
  const acceso = validarAcceso({ estado, revision: c.revision, perfil_id: c.perfil_id }, usuario, cuerpo.revision);
  if (acceso) return respuestaDeError(errorDeAcceso(acceso));

  let actual: LineaActual | null = null;
  if (lineaId !== null) {
    const l = previa.data.lineas.find((x) => x.id === lineaId);
    if (!l) return respuestaDeError(errorDeMotivo("no_pertenece"));
    actual = lineaActualDe(l, previa.data);
    if (!actual.activo) return fallaCaptura("linea_inactiva");
  }
  const saldoCerrado = tieneSaldoCerrado({ estado, cancelada_at: c.cancelada_at });
  if (actual === null && saldoCerrado) return fallaCaptura("saldo_cerrado");

  const [cat, k] = await Promise.all([catalogoCaptura(d), kPrimaDe(d)]);
  if (cat.respuesta) return falla(cat.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  const opciones = {
    fecha_compra: c.fecha_compra,
    k_prima: k.data,
    reparto_obligatorio: estado !== "borrador",
    con_ficha: actual === null,
    // Si el lote no rehace su reparto (R10), los avisos `directo_*` salen de los GML de los repartos guardados.
    gmls_guardados: actual === null ? undefined : [...new Set(previa.data.repartos.filter((r) => r.linea_id === lineaId).map((r) => r.genero_mundo_linea_id))],
    // Al editar, el GML, la equivalencia, la marca, la agrupación, la tienda y el alcance que ya tenía se aceptan aunque hoy estén desactivados.
    guardado: actual ?? undefined,
  };
  let preparada = prepararLinea(cuerpo.linea, cat.data, opciones, actual === null);
  if (!preparada.ok) return falla(errorConDetalle(preparada.rechazo.mensaje, 409, preparada.rechazo.motivo, {}));
  const rehacer = actual === null ? cuerpo.linea.tipo === "barrer_marca" : debeRehacerReparto(actual, preparada.payload);
  if (actual !== null && rehacer) {
    preparada = prepararLinea(cuerpo.linea, cat.data, opciones, true);
    if (!preparada.ok) return falla(errorConDetalle(preparada.rechazo.mensaje, 409, preparada.rechazo.motivo, {}));
  }
  const payload: PayloadLineaCaptura = actual === null ? preparada.payload : { ...preparada.payload, id: actual.id };

  const avisosEdicion: RespuestaEdicionApi["avisos_edicion"] = [];
  let reclasificadas: { periodo: Mes; unidades: number }[] = [];
  let repartoActualizado: { de: number | null; a: number } | null = null;
  if (actual !== null) {
    const rechazo = validarEdicionLinea(actual, payload, saldoCerrado);
    if (rechazo) return fallaCaptura(rechazo);
    reclasificadas = recepcionesReclasificadas(actual, payload, k.data);
    if (reclasificadas.length > 0) avisosEdicion.push("recepciones_reclasificadas");
    if (rehacer && preparada.reparto && actual.reparto_version !== null && actual.reparto_version !== preparada.reparto.version) {
      repartoActualizado = { de: actual.reparto_version, a: preparada.reparto.version };
      avisosEdicion.push("reparto_actualizado");
    }
  }
  const sinMotivo = validarMotivo(estado, cuerpo.motivo);
  if (sinMotivo) return fallaCaptura(sinMotivo);

  const resumen = resumenLinea(actual, payload, cat.data);
  const r = leerRpcCaptura(await rpcGuardarLinea(d, argsGuardarLinea(id, cuerpo.revision, payload, cuerpo.motivo, actorCaptura(usuario), resumen)), actual ? "compras: editar la línea" : "compras: agregar la línea", null, esSuya(c, usuario));
  if (r.respuesta) return falla(r.respuesta);
  const compra = await releer(d, usuario, id, flujo);
  if (compra.respuesta) return falla(compra.respuesta);
  avisosEdicion.push(...avisosDeEstado(r.data.estado_anterior ?? estado, r.data.estado));
  return listo({
    compra: compra.data,
    ...respuestaEdicion({ avisos_edicion: avisosEdicion, reclasificadas, reparto_actualizado: repartoActualizado, avisos: avisosApi(preparada.avisos, 0), linea_id: r.data.linea_id ?? actual?.id ?? null }),
  });
}

/**
 * `DELETE /api/compras/[id]/lineas/[lineaId]?revision=&motivo=` (`quitar_linea`): desactiva la línea, nunca la borra (R16). Acceso (R4, R5,
 * R15); pertenencia; una línea con recepciones no se quita (R8); en una compra que no es borrador no se quita la única línea activa
 * (`409 ultima_linea`); motivo si no es borrador (R6). Las entregas con embarque (`409 entrega_asignada`, R11) las decide la base.
 */
export async function quitarLinea(d: Db, usuario: UsuarioCompras, id: string, lineaId: string, cuerpo: QuitarLinea, flujo?: ProveedorDeFlujo): Promise<Salida<RespuestaEdicionApi>> {
  const previa = await cargarParaEscribir(d, id);
  if (previa.respuesta) return falla(previa.respuesta);
  const { compra: c } = previa.data;
  const estado = estadoDe(c);
  const acceso = validarAcceso({ estado, revision: c.revision, perfil_id: c.perfil_id }, usuario, cuerpo.revision);
  if (acceso) return respuestaDeError(errorDeAcceso(acceso));
  const l = previa.data.lineas.find((x) => x.id === lineaId);
  if (!l) return respuestaDeError(errorDeMotivo("no_pertenece"));
  const actual = lineaActualDe(l, previa.data);
  const rechazo = validarQuitarLinea(actual, { estado, lineas_activas: previa.data.lineas.filter((x) => x.activo).length });
  if (rechazo) return fallaCaptura(rechazo);
  const sinMotivo = validarMotivo(estado, cuerpo.motivo);
  if (sinMotivo) return fallaCaptura(sinMotivo);

  const cat = await catalogoCaptura(d);
  const resumen = cat.respuesta ? null : resumenLinea(actual, null, cat.data);
  const r = leerRpcCaptura(await rpcQuitarLinea(d, argsQuitarLinea(id, lineaId, cuerpo.revision, cuerpo.motivo, actorCaptura(usuario), resumen)), "compras: quitar la línea", null, esSuya(c, usuario));
  if (r.respuesta) return falla(r.respuesta);
  const compra = await releer(d, usuario, id, flujo);
  if (compra.respuesta) return falla(compra.respuesta);
  return listo({ compra: compra.data, ...respuestaEdicion({ avisos_edicion: avisosDeEstado(r.data.estado_anterior ?? estado, r.data.estado), linea_id: lineaId }) });
}

type PlanConfirmar = {
  compra: CompraDb;
  vista: VistaPreviaConfirmarApi;
  repartos: ReturnType<typeof repartosParaConfirmar>["repartos"];
  exceso: ExcesoCalculado;
};

/**
 * Lo común de confirmar y de su vista previa: la compra debe existir (404), no estar cancelada (`no_editable`), tener la revisión vigente
 * (`compra_cambio`), ser borrador (`ya_confirmada`) con al menos una línea activa (`sin_lineas`); solo planner o admin (`403 sin_permiso`, la
 * ruta ya usa `requirePlanner`). Reparte TODOS los lotes con el reparto vigente de hoy (R9) y calcula el exceso con el flujo (R13, inyectado).
 */
async function planConfirmar(d: Db, usuario: UsuarioCompras, id: string, revision: number, calcularExceso?: CalculoExcesoConfirmar): Promise<Salida<PlanConfirmar>> {
  if (!puedeConfirmarCompra(usuario.rol)) return fallaCaptura("sin_permiso");
  const previa = await cargarParaEscribir(d, id);
  if (previa.respuesta) return falla(previa.respuesta);
  const { compra: c } = previa.data;
  const estado = estadoDe(c);
  if (estado === "cancelada") return fallaCaptura("no_editable");
  if (c.revision !== revision) return fallaCaptura("compra_cambio");
  if (estado !== "borrador") return fallaCaptura("ya_confirmada");
  const activas = previa.data.lineas.filter((l) => l.activo).sort((a, b) => ordinalDe(a) - ordinalDe(b) || comparar(a.created_at, b.created_at) || comparar(a.id, b.id));
  if (activas.length === 0) return fallaCaptura("sin_lineas");

  const cat = await catalogoCaptura(d);
  if (cat.respuesta) return falla(cat.respuesta);
  const lineas = activas.map((l) => lineaActualDe(l, previa.data));
  const rep = repartosParaConfirmar(lineas, cat.data);
  const repartosDe = new Map(rep.repartos.map((x) => [x.linea_id, x.repartos]));

  const hipoteticas: LineaParaFlujo[] = lineas.map((l, i) => ({
    fila: i,
    fecha_compra: c.fecha_compra,
    tipo: l.tipo,
    genero_mundo_linea_id: l.genero_mundo_linea_id,
    equivalencia_id: l.equivalencia_id,
    marca_id: l.marca_id,
    agrupacion_marca_id: l.agrupacion_marca_id,
    destino: l.destino,
    unidades: l.unidades,
    entregas: l.entregas.map((e) => ({ periodo: e.periodo, unidades: e.unidades })),
    repartos: (repartosDe.get(l.id) ?? []).map((x) => ({ entrega_periodo: x.entrega_periodo, marca_id: x.marca_id, genero_mundo_linea_id: x.genero_mundo_linea_id, equivalencia_id: x.equivalencia_id, unidades: x.unidades })),
    recibidas: [],
  }));
  let exceso: ExcesoCalculado = { evaluado: false, filas: [] };
  if (calcularExceso) {
    const calculado = await calcularExceso(hipoteticas);
    if (calculado.respuesta) return falla(calculado.respuesta);
    const e = calculado.data;
    exceso = {
      evaluado: e.evaluado,
      filas: e.filas.flatMap((f): ExcesoFilaApi[] => {
        const linea = lineas[f.fila];
        return linea ? [{ linea_id: linea.id, fila: f.etiqueta, periodo: f.periodo, imi: f.imi, exceso: f.exceso }] : [];
      }),
    };
  }
  const periodos = lineas.flatMap((l) => l.entregas.map((e) => e.periodo)).sort();
  const avisos: AvisoCapturaApi[] = exceso.evaluado
    ? []
    : [{ aviso: "exceso_no_evaluado", linea: null, detalle: "No pudimos calcular el exceso: no hay proyección cerrada para el flujo. Se confirma igual." }];
  return listo({
    compra: c,
    repartos: rep.repartos,
    exceso,
    vista: {
      excede_tope: exceso.filas,
      exceso_evaluado: exceso.evaluado,
      sin_reparto: rep.sin_reparto,
      reparto_actualizado: rep.reparto_actualizado,
      avisos,
      unidades: lineas.reduce((a, l) => a + l.unidades, 0),
      llegadas: periodos.length > 0 ? { desde: periodos[0], hasta: periodos[periodos.length - 1] } : null,
    },
  });
}

/** `POST /api/compras/[id]/confirmar?previsualizar=1`: qué pasaría al confirmar (exceso, lotes sin reparto, reparto que cambia), sin escribir. */
export async function vistaPreviaConfirmar(d: Db, usuario: UsuarioCompras, id: string, cuerpo: Confirmar, calcularExceso?: CalculoExcesoConfirmar): Promise<Salida<VistaPreviaConfirmarApi>> {
  const plan = await planConfirmar(d, usuario, id, cuerpo.revision, calcularExceso);
  if (plan.respuesta) return falla(plan.respuesta);
  return listo(plan.data.vista);
}

/**
 * `POST /api/compras/[id]/confirmar` (`confirmar_compra`, solo planner y admin): borrador → confirmada. Un lote sin reparto vigente lo niega
 * (`409 sin_reparto` con las líneas, R9, D-08g-3); si la compra sube el exceso de algún mes y no hay justificación, `409
 * exceso_sin_justificar` con `excede_tope` (R13, decisión 26; nunca bloquea una justificada). Guarda los repartos de hoy, la justificación y la
 * foto del exceso; sin proyección cerrada confirma igual con `excede_tope_al_confirmar = []`.
 */
export async function confirmarCompra(
  d: Db,
  usuario: UsuarioCompras,
  id: string,
  cuerpo: Confirmar,
  calcularExceso?: CalculoExcesoConfirmar,
  flujo?: ProveedorDeFlujo,
): Promise<Salida<CompraApi>> {
  const plan = await planConfirmar(d, usuario, id, cuerpo.revision, calcularExceso);
  if (plan.respuesta) return falla(plan.respuesta);
  const { vista } = plan.data;
  if (vista.sin_reparto.length > 0) {
    const marcas = [...new Set(vista.sin_reparto.map((s) => s.marca))].join(", ");
    return falla(errorConDetalle(`${marcas} no tiene reparto aprobado en Marcas al barrer: apruébalo o cambia la línea a específica antes de confirmar.`, 409, "sin_reparto", { sin_reparto: vista.sin_reparto }));
  }
  const decision = decidirExceso(plan.data.exceso, cuerpo.justificacion_exceso);
  if (!decision.ok) {
    const e = errorDeCaptura("exceso_sin_justificar");
    return falla(errorConDetalle(e.mensaje, e.status, e.codigo, { excede_tope: decision.excede_tope }));
  }
  const versiones = vista.reparto_actualizado.map((x) => `v${x.de ?? "—"} → v${x.a}`);
  const resumen = `Confirmó la compra: ${vista.unidades} u${versiones.length > 0 ? `; reparto ${versiones.join(", ")}` : ""}${decision.excede.length > 0 ? `; ${decision.excede.length} mes(es) sobre el tope, justificado` : ""}`;
  const args = argsConfirmarCompra(id, cuerpo.revision, plan.data.repartos, decision.justificacion, decision.excede, actorCaptura(usuario), resumen);
  const r = leerRpcCaptura(await rpcConfirmarCompra(d, args), "compras: confirmar la compra");
  if (r.respuesta) return falla(r.respuesta);
  return releer(d, usuario, id, flujo);
}
