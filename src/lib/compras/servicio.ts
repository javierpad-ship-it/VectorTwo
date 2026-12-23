import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { leerEstadoCorreo, type ContextoCorreo } from "@/lib/correo/configuracion";
import { recortarDetalle, type MensajeCorreo, type ResultadoEnvio, type TransporteCorreo } from "@/lib/correo/transporte";
import type { IndiceNodos } from "@/lib/arbol/nivel/indice";
import { esAdmin, esRestringidoEnCompras, type Rol } from "@/lib/auth/roles";
import { describirErrorDb, registrarErrorDb, sanearMensajeDb } from "@/lib/api/errores-db";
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
  leerAprobacionesJpa,
  leerAprobadores,
  leerEtapasDeCompra,
  leerEtapasDeCompras,
  leerPerfilesActivos,
  leerPerfilesPorId,
  leerTodasLasEtapas,
  reemplazarAprobadores,
  rpcCambiarEtapaCompra,
  type AprobadorConPerfilDb,
  type AprobadorExternoDb,
  type AprobadoresDb,
  type EtapaCambioDb,
  borrarAprobadorExterno,
  insertarAprobadorExterno,
  leerCorreosDePerfiles,
  leerEnviosSa,
  rpcRegistrarEnvioSa,
  rpcReservarEnvioSa,
  rpcRegistrarRespuestaSa,
  leerComprasConOc,
  leerFormaPagoDeCompras,
  leerIgvVigente,
  rpcCrearCompraConPagos,
  type PagoDb,
  rpcCancelarCompra,
  rpcConfirmarCompra,
  rpcEditarCompra,
  rpcEditarOcCompra,
  rpcGuardarLinea,
  rpcQuitarLinea,
  leerOcDeCompra,
  rpcCompletarPagosCompra,
  rpcImportarCompra,
  rpcImportarCompraConPagos,
  rpcQuitarRecepcion,
  rpcRegistrarRecepciones,
  leerCatalogo,
  leerContactosParaCompras,
  leerDatosCompras,
  leerDatosDeCompra,
  leerEventosDeCompra,
  leerMesesPublicados,
  leerProveedoresDb,
  leerTemporadasConfiguradas,
  type CatalogoLeido,
  type CompraDb,
  type ContactoParaComprasDb,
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
import { CAUSAS_FECHA, type MotivoOmisionCompraAgrupador } from "./agrupadores/tipos";
import type { ImportarComprasConAgrupadores } from "./agrupadores/esquemas";
import type { CatalogoAgrupadoresCompra } from "./agrupadores/importar";
import { completarReporteCorrecciones, corregirFilas, type FilaCorregible } from "./correcciones-importar";
import type {
  CambiarEtapa,
  Cancelar,
  ComprasQuery,
  Confirmar,
  CrearCompra,
  DeclararEnvioSa,
  EditarCompra,
  EditarOc,
  EnviarCorreoSa,
  ExternoSa,
  GuardarAprobadores,
  GuardarLinea,
  ImportarCompras,
  QuitarLinea,
  Recibir,
  RespuestaSa,
} from "./esquemas";
import { armarCorreoSa, destinatariosSa, FORMATO_SA, mailtoDe, textoParaCopiar, type CorreoSaArmado, type DestinatariosSa, type OrigenCorreoSa, type PerfilCorreo } from "./correo-sa";
import {
  argsRegistrarEnvioSa,
  argsRegistrarRespuestaSa,
  argsReservarEnvioSa,
  correoSaDeCompra,
  envioCorreoSaApi,
  envioDeEvento,
  enviosDeRonda,
  errorDeCorreoSa,
  interpretarResultadoEnvioSa,
  interpretarResultadoReservaSa,
  interpretarResultadoRespuestaSa,
  notaValida,
  reenvioMuySeguido,
  resumenSaPorCorreo,
  validarEnvioSa,
  validarFechaRespuesta,
  type ActorCorreoSa,
  type CodigoFalloSa,
  type DetalleEnvioSa,
  type EnvioSaRegistrado,
  type ErrorCorreoSa,
  type MotivoReservaSa,
} from "./etapas-correo";
import {
  argsCambiarEtapa,
  errorDeEtapa,
  esEtapa,
  esGestorDeCompras,
  esPreviaOc,
  etapaDeCompra,
  interpretarResultadoEtapa,
  pasoPendiente,
  puedeCambiarEtapa,
  resumenAprobaciones as calcularResumenAprobaciones,
  ultimasAprobacionesJpa,
  type AprobadorDesignado,
  type DetalleRechazoEtapa,
  type ErrorEtapa,
} from "./etapas";
import { argsEditarOc, avisosDeOc, ERROR_MOTIVO_OC, errorDeOc, exigeMotivoOc, interpretarResultadoOc, mensajeOcGuardadaSinEmitir, normalizarOc, ocAlEmitir } from "./oc";
import { historial as ordenarHistorial } from "./eventos";
import { calcularFormaPago, conAvisosDeFecha, errorDeMotivoPago, errorDePagoDb, llegadasDeCompra, pagosApi, type ErrorPago } from "./pagos";
import {
  evaluarPagosImportacion,
  formasDePagoDelReporte,
  motivoImportacion,
  payloadConPagos,
  reportePagosAplicado,
  resultadoDeBase,
  TEXTO_PAGOS_COMPRA_NO_APLICADA,
  TEXTO_PAGOS_NO_GUARDADOS,
  textoMotivoCompletar,
  type PlanPagosImportar,
  type ResultadoAplicacionPagos,
} from "./pagos-importar";
import {
  compraExentaDeContacto,
  exigeContactoProveedor,
  exigirContactoProveedor,
  mensajeProveedorSinContacto,
  tieneContactoParaCompras,
  type OperacionContacto,
  type RechazoContactoProveedor,
} from "./contacto-proveedor";
import type { ProveedorParaCompras } from "./proveedores";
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
import { argsQuitarRecepcion, argsRegistrarRecepciones, avisosRecepcion, mesCerradoEnRecepciones, validarQuitarRecepcion, validarRecepciones } from "./recepciones";
import { urlMiniatura } from "@/lib/fotos/rutas";
import { hayRepartoCambio, sumarRepartos } from "./reparto";
import {
  errorDeMotivo,
  etiquetaMesCorta,
  fundirEntregas,
  interpretarResultadoFuncion,
  mesDe,
  tieneSaldoCerrado,
  type ModeloCompra,
  type ErrorDeMotivo,
} from "./reglas";
import {
  DESTINOS_COMPRA,
  ACCIONES_HISTORIAL_ETAPA,
  ESTADOS_COMPRA,
  ESTADOS_QUE_CUENTAN,
  MAX_APROBADORES_POR_PASO,
  MONEDAS,
  PASOS_APROBACION,
  MOTIVOS_FUNCION_COMPRA,
  ORIGENES_COMPRA,
  ORIGENES_ENTREGA,
  ORIGENES_RECEPCION,
  TALLAS_COMPRA,
  TIPOS_LINEA,
  type ActorCompra,
  type ActorImportarCompra,
  type EtapaCompra,
  type Mes,
  type MotivoFuncionCompra,
  type TipoLinea,
} from "./tipos";
import {
  ESTADO_HTTP_ERROR_COMPRA,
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
  type AprobadorApi,
  type AprobadorExternoApi,
  type AprobadoresApi,
  type AvisoCorreoSaApi,
  type CodigoErrorCompra,
  type CorreoSaApi,
  type EnvioCorreoSaApi,
  type EtapaCambioApi,
  type RespuestaEtapaApi,
  type ResumenAprobacionesApi,
  type SinFormaDePagoImportacionApi,
  TEXTO_MONEDA_CON_PAGOS,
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

/** `p_actor` de `importar_compra`: el comprador va `restringido` (solo agrega líneas a su propio borrador); admin, planner y gerente no. */
export const actorImportarDe = (u: UsuarioCompras): ActorImportarCompra => (esRestringidoEnCompras(u.rol) ? { ...actorDe(u), restringido: true } : actorDe(u));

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

/** Lo que decide «Mis compras» (`compraEsMia`) para `usuario`: sus combinaciones género × mundo (M1b) y el índice GML → género y mundo. */
export type ContextoMisCompras = { combinaciones: { genero_id: string; mundo_id: string }[]; nodos: ReadonlyMap<string, NodoGeneroMundo> };

/** 08p: «Mis compras» para la hoja de pagos, con la caché corta del catálogo (la misma regla que el Registro). */
export async function contextoMisCompras(d: Db, usuario: UsuarioCompras): Promise<Salida<ContextoMisCompras>> {
  const c = await catalogoDeLectura(d);
  if (c.respuesta) return falla(c.respuesta);
  return listo({
    combinaciones: c.data.leido.asignaciones.filter((a) => a.perfil_id === usuario.id).map((a) => ({ genero_id: a.genero_id, mundo_id: a.mundo_id })),
    nodos: c.data.nodoGeneroMundo,
  });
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
  /** 08h: los aprobadores designados (con el estado del perfil), para `puede.aprobar` y `puede.devolver`. */
  aprobadores: AprobadorDesignado[];
  /** 08h: compra → quién aprobó como JPA la ronda vigente (cuatro ojos en SA); solo de las compras en «Aprobación JPA». */
  ultimasJpa: ReadonlyMap<string, string>;
  /** 08h §12: hay algún SA externo activo (habilita `enviar_sa_correo` / `registrar_sa_correo` y `correo_sa`). */
  sa_externo: boolean;
  /** 08h §12: compra → sus envíos del correo a SA (eventos `enviar_sa_correo`); solo de las compras en «Aprobación JPA». */
  enviosSa: ReadonlyMap<string, EnvioSaRegistrado[]>;
  /** 08p: el IGV vigente de M15 (`null` si no hay versión): el «Valor para pagar» de las compras con «Pagos con IGV». */
  igv_pct: number | null;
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

/** `AprobadorConPerfilDb` → la designación que usan las reglas puras (pasos fuera del catálogo se ignoran). */
const designacionesDe = (filas: readonly AprobadorConPerfilDb[]): AprobadorDesignado[] =>
  filas.flatMap((a) => {
    const paso = PASOS_APROBACION.find((p) => p === a.paso);
    return paso ? [{ paso, perfil_id: a.perfil_id, perfil_activo: a.activo }] : [];
  });

/** 08h §12: los SA externos ACTIVOS (los que reciben el correo y cuyo OK se puede anotar). */
const externosSaActivos = (a: AprobadoresDb): AprobadorExternoDb[] => a.externos.filter((x) => x.paso === "sa" && x.activo);

/** Eventos `enviar_sa_correo` → envíos por compra (los que no se entienden se ignoran). */
function enviosPorCompra(eventos: readonly Pick<EventoDb, "compra_id" | "created_at" | "usuario_nombre" | "despues">[]): Map<string, EnvioSaRegistrado[]> {
  const m = new Map<string, EnvioSaRegistrado[]>();
  for (const e of eventos) {
    const x = envioDeEvento(e);
    if (x) m.set(e.compra_id, [...(m.get(e.compra_id) ?? []), x]);
  }
  return m;
}

async function armarContexto(
  d: Db,
  usuario: UsuarioCompras,
  flujo: ContextoFlujo | undefined,
  marcasDeLotes: readonly string[],
  comprasEnJpa: readonly string[] = [],
): Promise<Salida<ContextoLectura>> {
  const [catalogo, k, temporadas, vigentes, agrupadores, aprobadores, jpa, envios, igv] = await Promise.all([
    catalogoDeLectura(d),
    flujo ? Promise.resolve(listo<Mes | null>(flujo.k_prima)) : kPrimaDe(d),
    leerTemporadasConfiguradas(d),
    marcasDeLotes.length === 0 ? Promise.resolve(listo({ repartos: [], sin_reparto: [] as string[] })) : leerRepartosVigentes(d, [...new Set(marcasDeLotes)]),
    leerAgrupadoresDeCompras(d),
    leerAprobadores(d),
    comprasEnJpa.length === 0 ? Promise.resolve({ data: [], error: null }) : leerAprobacionesJpa(d, comprasEnJpa),
    comprasEnJpa.length === 0 ? Promise.resolve({ data: [], error: null }) : leerEnviosSa(d, comprasEnJpa),
    leerIgvVigente(d),
  ]);
  if (catalogo.respuesta) return falla(catalogo.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  if (temporadas.error) return fallaDb(temporadas.error, "compras: leer las temporadas");
  if (vigentes.respuesta) return falla(vigentes.respuesta);
  if (agrupadores.error) return fallaDb(agrupadores.error, "compras: leer los agrupadores");
  if (aprobadores.error) return fallaDb(aprobadores.error, "compras: leer los aprobadores");
  if (jpa.error) return fallaDb(jpa.error, "compras: leer las aprobaciones JPA");
  if (envios.error) return fallaDb(envios.error, "compras: leer los envíos del correo a SA");
  if (igv.error) return fallaDb(igv.error, "compras: leer el IGV vigente");
  return listo({
    igv_pct: igv.data,
    aprobadores: designacionesDe(aprobadores.data.perfiles),
    sa_externo: externosSaActivos(aprobadores.data).length > 0,
    enviosSa: enviosPorCompra(envios.data),
    ultimasJpa: ultimasAprobacionesJpa(jpa.data),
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
    p.recepciones.map((r) => ({ id: r.id, recibida_periodo: mesDe(r.recibida_periodo), unidades: r.unidades, fecha_recepcion: r.fecha_recepcion, entrega_id: r.entrega_id }))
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
        cierre_id: r.cierre_id ?? null,
        entrega_id: r.entrega_id ?? null,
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
  causa: CAUSAS_FECHA.find((c) => c === e.causa) ?? null,
  usuario_nombre: e.usuario_nombre,
  created_at: e.created_at,
});

/** Una fila de `compra_etapa_cambios` en la forma de la API (catálogos fuera de zod se leen como `migracion` / `negociacion`). */
export const aEtapaCambioApi = (e: EtapaCambioDb): EtapaCambioApi => ({
  id: e.id,
  accion: ACCIONES_HISTORIAL_ETAPA.find((a) => a === e.accion) ?? "migracion",
  desde: esEtapa(e.desde) ? e.desde : null,
  hacia: esEtapa(e.hacia) ? e.hacia : "negociacion",
  motivo: e.motivo,
  en_sustitucion: e.en_sustitucion,
  sin_aprobacion: e.sin_aprobacion,
  revision: e.revision,
  usuario_nombre: e.usuario_nombre,
  rol: e.rol,
  created_at: e.created_at,
  por_correo: e.por_correo === true,
  aprobador_nombre: e.aprobador_nombre ?? null,
  respuesta_at: e.respuesta_at ?? null,
});

type PartesCompra = {
  compra: CompraDb;
  proveedor: Pick<ProveedorDb, "id" | "nombre" | "es_intercompany"> | null;
  /** 08k: el proveedor tiene un contacto con teléfono y correo (leído fresco, con `tieneContactoParaCompras`). */
  contacto_compras: boolean;
  lineas: LineaDb[];
  entregas: ReadonlyMap<string, EntregaDb[]>;
  recepciones: ReadonlyMap<string, RecepcionDb[]>;
  repartos: ReadonlyMap<string, RepartoDb[]>;
  eventos: EventoDb[] | null;
  /** Fotos activas por línea (08c). Solo el detalle las lee; sin ellas, `fotos_activas` va `[]`. */
  fotos?: ReadonlyMap<string, FotoLineaDb[]>;
  /** Línea → fotos que «Traer» copiaría de la versión cancelada (08c, decisión 104). Solo el detalle las cuenta. */
  fotos_en_cancelada?: ReadonlyMap<string, number>;
  /** 08h: historial de etapas (solo el detalle; en la lista `etapas` va `[]`). */
  etapas?: EtapaCambioDb[] | null;
  /** 08p: las partes de pago de la compra (sin ellas, «Sin forma de pago»). */
  pagos?: readonly PagoDb[];
  /** 08p: incluir la lista `pagos` (el detalle y las escrituras; la lista solo trae `forma_pago`). */
  con_pagos?: boolean;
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
  const etapa = etapaDeCompra({ estado, etapa: compra.etapa, confirmada_at: compra.confirmada_at, origen: compra.origen });
  // 08p: la forma de pago se arma con las líneas ACTIVAS guardadas (unidades vigentes, §2.6) y el IGV vigente de M15.
  const partesPago = p.pagos ?? [];
  const formaPago = calcularFormaPago({
    partes: partesPago,
    con_igv: compra.pagos_con_igv === true,
    igv_pct: ctx.igv_pct,
    lineas: activas.map((l) => ({ activo: true, unidades: l.unidades, unidades_canceladas: l.unidades_canceladas, costo_unitario: l.costo_unitario })),
    etapa,
    moneda: compra.moneda === "USD" ? "USD" : "PEN",
    hoy: ctx.hoy,
    // E2 (§5.3): contra los meses de entrega VIGENTES; si se mueve un embarque, las fechas de pago no cambian pero el aviso aparece solo.
    fecha_compra: compra.fecha_compra,
    llegadas: llegadasDeCompra(activas.flatMap((l) => p.entregas.get(l.id) ?? [])),
  });
  return {
    id: compra.id,
    numero: compra.numero,
    proveedor: { id: compra.proveedor_id, nombre: p.proveedor?.nombre ?? "—", es_intercompany: p.proveedor?.es_intercompany ?? false, contacto_compras: p.contacto_compras },
    exenta_contacto: compraExentaDeContacto(compra),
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
    etapa,
    // Filas anteriores a la `0054` (o dobles de prueba) sin `etapa_desde`: la fecha de alta.
    etapa_desde: compra.etapa_desde ?? compra.created_at,
    sin_aprobacion: compra.sin_aprobacion === true,
    paso_pendiente: pasoPendiente(etapa),
    puede: puede(
      { estado, cancelada_at: compra.cancelada_at, unidades_recibidas: recibidas, lineas_activas: activas.length, perfil_id: compra.perfil_id, etapa, partes_pago: partesPago.length },
      { rol: ctx.rol, id: ctx.perfil_id },
      // `aplicar_reparto` queda fuera de la 08g (§7: no hay ruta todavía), así que se apaga aunque `0_13_1` lo traiga en `true`.
      {
        fase: "m8",
        disponibles: { ...FUNCIONES_DISPONIBLES_0_13_1, aplicar_reparto: false },
        aprobacion: { aprobadores: ctx.aprobadores, ultima_aprobacion_jpa: ctx.ultimasJpa.get(compra.id) ?? null, sa_externo: ctx.sa_externo },
      }
    ),
    correo_sa: correoSaDeCompra({ estado, etapa, etapa_desde: compra.etapa_desde ?? compra.created_at }, ctx.sa_externo, ctx.enviosSa.get(compra.id) ?? []),
    etapas: (p.etapas ?? []).map(aEtapaCambioApi),
    historial: eventos ?? [],
    avisos: [...new Set(lineas.flatMap((l) => l.avisos))],
    ...(ctx.agrupadores ? { viaje: compra.viaje_id ? (ctx.agrupadores.viajes.get(compra.viaje_id) ?? null) : null } : {}),
    numero_oc: compra.numero_oc ?? null,
    ...tiempoCompra,
    forma_pago: formaPago,
    ...(p.con_pagos ? { pagos: pagosApi(partesPago, ctx.hoy) } : {}),
    pagos_revision: typeof compra.pagos_revision === "number" ? compra.pagos_revision : 0,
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

// ─── Contacto del proveedor (08k, decisión 511) ───

/** `proveedor_id → tiene contacto para compras`, con la definición única de `completitud.ts`. */
function contactoComprasPorProveedor(contactos: readonly ContactoParaComprasDb[]): (proveedorId: string) => boolean {
  const porProveedor = agrupar(contactos, (c) => c.proveedor_id);
  return (id) => tieneContactoParaCompras(porProveedor.get(id) ?? []);
}

/**
 * 08k (§2.3): el ÚNICO ayudante que arma los proveedores del catálogo de la captura y del importador (`catalogoCaptura`, del que hereda
 * `estadoImportacion`), con `contacto_compras` obligatorio en el tipo. Nadie arma proveedores del catálogo a mano.
 */
export function proveedoresParaCompras(proveedores: readonly ProveedorDb[], contactos: readonly ContactoParaComprasDb[]): ProveedorParaCompras[] {
  const tiene = contactoComprasPorProveedor(contactos);
  return proveedores.map((p) => ({ id: p.id, nombre: p.nombre, codigo: p.codigo, activo: p.activo, es_intercompany: p.es_intercompany, contacto_compras: tiene(p.id) }));
}

/**
 * La guarda de los servicios «dentro» de `FRONTERA_CONTACTO` (emitir, cabecera, alta/edición y quita de línea): si la operación exige el
 * contacto sobre esta compra (`exigeContactoProveedor`: exención primero, después el estado), lee los contactos del proveedor FRESCOS (sin
 * caché, R12) y pasa por `exigirContactoProveedor`; el descriptor se convierte aquí en el `409 proveedor_sin_contacto` (sin datos de contacto).
 */
async function exigirContactoProveedorFresco(d: Db, operacion: OperacionContacto, compra: CompraDb, proveedor: { id: string; nombre: string }): Promise<Salida<RechazoContactoProveedor | null>> {
  const datosCompra = { estado: estadoDe(compra), created_at: compra.created_at };
  if (!exigeContactoProveedor(operacion, datosCompra)) return listo(null);
  const contactos = await leerContactosParaCompras(d, [proveedor.id]);
  if (contactos.error) return fallaDb(contactos.error, "compras: leer los contactos del proveedor");
  return listo(exigirContactoProveedor({ operacion, compra: datosCompra, proveedor: { ...proveedor, contacto_compras: tieneContactoParaCompras(contactos.data) } }));
}

/** El descriptor puro → `409 proveedor_sin_contacto` con `{ proveedor: { id, nombre } }` (sin teléfonos ni correos). */
const fallaContacto = (r: RechazoContactoProveedor): Salida<never> => falla(errorConDetalle(r.mensaje, r.status, r.codigo, r.detalle));

/** El proveedor de una compra leída (nombre de respaldo si la fila no vino, que no debería pasar: la FK es `restrict`). */
const proveedorDeDatos = (datos: Pick<DatosDeCompra, "compra" | "proveedor">): { id: string; nombre: string } => ({ id: datos.compra.proveedor_id, nombre: datos.proveedor?.nombre ?? "El proveedor" });

// ─── Lecturas ───

const sinFiltros = (q: ComprasQuery) => q.q === undefined || q.q === "";

/** `GET /api/compras`: la lista con líneas y entregas (el historial va vacío). Los filtros se aplican aquí; el texto libre, también. */
export async function listarCompras(d: Db, usuario: UsuarioCompras, q: ComprasQuery, flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi[]>> {
  // 08k: los contactos se leen UNA vez para toda la lista (nunca uno por compra).
  const [datos, contactos] = await Promise.all([leerDatosCompras(d), leerContactosParaCompras(d, null)]);
  if (datos.error) return fallaDb(datos.error, "compras: leer la lista");
  if (contactos.error) return fallaDb(contactos.error, "compras: leer los contactos de los proveedores");
  const contactoCompras = contactoComprasPorProveedor(contactos.data);
  const flujoListo = await resolverFlujo(flujo);
  const marcasLote = datos.data.lineas.filter((l) => l.tipo !== "especifica" && l.marca_id !== null).map((l) => l.marca_id as string);
  const enJpa = datos.data.compras.filter((c) => etapaDeCompra({ estado: estadoDe(c), etapa: c.etapa }) === "aprobacion_jpa").map((c) => c.id);
  const ctx = await armarContexto(d, usuario, flujoListo, marcasLote, enJpa);
  if (ctx.respuesta) return falla(ctx.respuesta);

  let etapasDe: ReadonlyMap<string, EtapaCambioDb[]> = new Map();
  if (q.con_etapas) {
    const etapas = await leerTodasLasEtapas(d);
    if (etapas.error) return fallaDb(etapas.error, "compras: leer el historial de etapas");
    etapasDe = agrupar(etapas.data, (e) => e.compra_id);
  }

  const lineasDe = agrupar(datos.data.lineas, (l) => l.compra_id);
  const entregas = agrupar(datos.data.entregas, (e) => e.linea_id);
  const recepciones = agrupar(datos.data.recepciones, (r) => r.linea_id);
  const repartos = agrupar(datos.data.repartos, (r) => r.linea_id);
  const pagosDe = agrupar(datos.data.pagos ?? [], (x) => x.compra_id);
  const proveedores = new Map(datos.data.proveedores.map((p) => [p.id, p]));

  const salida: CompraApi[] = [];
  for (const compra of datos.data.compras) {
    if (q.estado !== undefined && compra.estado !== q.estado) continue;
    if (q.proveedor_id !== undefined && compra.proveedor_id !== q.proveedor_id) continue;
    if (q.origen !== undefined && compra.origen !== q.origen) continue;
    // 08p: «Sin forma de pago» = ninguna parte, en una compra no cancelada (a una cancelada ya no se le exige, §2.5).
    if (q.forma_pago === "sin" && (compra.estado === "cancelada" || (pagosDe.get(compra.id)?.length ?? 0) > 0)) continue;
    const api = armarCompraApi(
      {
        compra,
        proveedor: proveedores.get(compra.proveedor_id) ?? null,
        contacto_compras: contactoCompras(compra.proveedor_id),
        lineas: lineasDe.get(compra.id) ?? [],
        entregas,
        recepciones,
        repartos,
        eventos: null,
        etapas: etapasDe.get(compra.id) ?? null,
        pagos: pagosDe.get(compra.id) ?? [],
      },
      ctx.data
    );
    // 08p E2: «Pagos no cuadran» y «Revisar fechas de pago» miran la forma de pago ya calculada, también solo en compras no canceladas.
    if (q.forma_pago === "no_cuadra" && (compra.estado === "cancelada" || api.forma_pago?.cuadre !== "no_cuadra")) continue;
    if (q.forma_pago === "con_avisos" && (compra.estado === "cancelada" || !api.forma_pago || !conAvisosDeFecha(api.forma_pago))) continue;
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
  // 08h: etapas (lista separada por comas), «Sin aprobación» y «Por aprobar por mí» (designado en el paso pendiente o, el admin, en sustitución).
  if (q.etapa !== undefined && q.etapa.length > 0 && !(api.etapa !== undefined && q.etapa.includes(api.etapa))) return false;
  if (q.sin_aprobacion && !api.sin_aprobacion) return false;
  if (q.por_aprobar === "mias" && !(api.puede.aprobar || api.puede.aprobar_en_sustitucion)) return false;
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
  const [eventos, etapas] = await Promise.all([leerEventosDeCompra(d, id), leerEtapasDeCompra(d, id)]);
  if (eventos.error) return fallaDb(eventos.error, "compras: leer el historial");
  if (etapas.error) return fallaDb(etapas.error, "compras: leer el historial de etapas");
  return armarDeDatos(d, usuario, datos.data, eventos.data, etapas.data, flujo);
}

async function armarDeDatos(d: Db, usuario: UsuarioCompras, datos: DatosDeCompra, eventos: EventoDb[] | null, etapas: EtapaCambioDb[], flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi>> {
  const marcasLote = datos.lineas.filter((l) => l.tipo !== "especifica" && l.marca_id !== null).map((l) => l.marca_id as string);
  const [ctx, contactos] = await Promise.all([armarContexto(d, usuario, await resolverFlujo(flujo), marcasLote), leerContactosParaCompras(d, [datos.compra.proveedor_id])]);
  if (ctx.respuesta) return falla(ctx.respuesta);
  if (contactos.error) return fallaDb(contactos.error, "compras: leer los contactos del proveedor");
  // El detalle trae su historial de etapas entero: de ahí sale quién aprobó JPA la ronda vigente (sin otra lectura).
  ctx.data.ultimasJpa = ultimasAprobacionesJpa(etapas.filter((e) => e.accion === "aprobar_jpa"));
  // Y sus envíos del correo a SA, del historial ya leído (08h §12).
  if (eventos) ctx.data.enviosSa = enviosPorCompra(eventos.filter((e) => e.accion === "enviar_sa_correo"));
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
      {
        compra: datos.compra,
        proveedor: datos.proveedor,
        contacto_compras: tieneContactoParaCompras(contactos.data),
        lineas: datos.lineas,
        entregas: agrupar(datos.entregas, (e) => e.linea_id),
        recepciones: agrupar(datos.recepciones, (r) => r.linea_id),
        repartos: agrupar(datos.repartos, (r) => r.linea_id),
        eventos,
        fotos: agrupar(datos.fotos, (f) => f.linea_id),
        fotos_en_cancelada: datos.fotos_en_cancelada,
        etapas,
        pagos: datos.pagos ?? [],
        con_pagos: true,
      },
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
      cierre_id: r.cierre_id ?? null,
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

/**
 * `POST /api/compras/[id]/recibir`: «Confirmar ingreso» (`registrar_recepciones`). Desde 08e (decisión 253) solo para meses POSTERIORES a
 * `k'`: con algún `recibida_periodo ≤ k'`, `409 mes_cerrado_usar_cierre` antes de escribir (lo vencido se cierra por embarque o por compra).
 */
export async function confirmarIngreso(d: Db, usuario: UsuarioCompras, id: string, cuerpo: Recibir, flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi>> {
  const [previa, k] = await Promise.all([cargarParaEscribir(d, id), kPrimaDe(d)]);
  if (previa.respuesta) return falla(previa.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  const rechazo = validarRecepciones(modeloDeDatos(previa.data), cuerpo.revision, cuerpo.recepciones);
  if (rechazo) return respuestaDeError(errorDeMotivo(rechazo.motivo), rechazo.detalle);
  const cerrado = mesCerradoEnRecepciones(cuerpo.recepciones, k.data);
  if (cerrado !== null) {
    return fallaMensaje(`${MENSAJE_ERROR_COMPRA.mes_cerrado_usar_cierre} (${etiquetaMesCorta(cerrado)} ya está en el stock cargado.)`, ESTADO_HTTP_ERROR_COMPRA.mes_cerrado_usar_cierre, "mes_cerrado_usar_cierre");
  }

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
  // 08h (§2.7): antes de la OC no se cancela, se desestima (otros permisos y otra fila de historial). La base lo repite (`usar_desestimar`).
  if (esPreviaOc(etapaDeCompra({ estado: estadoDe(previa.data.compra), etapa: previa.data.compra.etapa }))) return respuestaDeError(errorDeMotivo("usar_desestimar"));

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
  const [catalogo, reglas, proveedores, contactos] = await Promise.all([leerCatalogo(d), leerVigentes(d, undefined, undefined), leerProveedoresDb(d), leerContactosParaCompras(d, null)]);
  if (catalogo.error || !catalogo.data) return fallaDb(catalogo.error as NonNullable<typeof catalogo.error>, "compras: leer el catálogo");
  if (proveedores.error) return fallaDb(proveedores.error, "compras: leer los proveedores");
  if (contactos.error) return fallaDb(contactos.error, "compras: leer los contactos de los proveedores");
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
    proveedores: proveedoresParaCompras(proveedores.data, contactos.data),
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
  const [catalogo, datos, conOc, igv] = await Promise.all([catalogoCaptura(d), leerDatosCompras(d), leerComprasConOc(d), leerIgvVigente(d)]);
  if (catalogo.respuesta) return falla(catalogo.respuesta);
  if (igv.error) return fallaDb(igv.error, "compras: leer el IGV vigente");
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
  const pagosDe = agrupar(datos.data.pagos ?? [], (p) => p.compra_id);
  const lineasDe = agrupar(datos.data.lineas.filter((l) => l.activo), (l) => l.compra_id);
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
    etapa: c.etapa,
    confirmada_at: c.confirmada_at,
    origen: c.origen,
    // 08k (§2.4): una fila que agrega a una compra exenta entra aunque su proveedor no tenga contacto.
    created_at: c.created_at,
    // 08p E2: lo que ya tiene de forma de pago y las líneas que miran el valor para pagar (hoja PAGOS).
    pagos: pagosDe.get(c.id) ?? [],
    pagos_con_igv: c.pagos_con_igv === true,
    pagos_revision: typeof c.pagos_revision === "number" ? c.pagos_revision : 0,
    lineas_valor: lineasDe.get(c.id) ?? [],
  }));
  const nombreProveedor = new Map(datos.data.proveedores.map((p) => [p.id, p.nombre]));
  const ocsVivas: OcViva[] = conOc.data.flatMap((c) =>
    c.numero_oc === null ? [] : [{ compra_id: c.id, compra_numero: c.numero, proveedor_id: c.proveedor_id, proveedor_nombre: nombreProveedor.get(c.proveedor_id) ?? "otro proveedor", numero_oc: c.numero_oc }]
  );

  // 08k (I2 de la revisión): los proveedores son los del catálogo, armados por `proveedoresParaCompras` con su `contacto_compras` (antes se
  // reescribían con los de `leerDatosCompras`, sin contactos, y el dato nunca llegaba al importador).
  return listo({
    ...catalogo.data,
    compras: comprasExistentes,
    lineas_existentes: lineasExistentes,
    ocs_vivas: ocsVivas,
    igv_pct: igv.data,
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
  /**
   * 08n (I1): el catálogo de viajes, embarques y paquetes, leído FRESCO. El servicio lo pide UNA vez, solo si alguna fila trae VIAJE, EMBARQUE o
   * PAQUETE (o alguna corrección es de viaje o de embarque), para diagnosticar, corregir y evaluar con el mismo catálogo.
   */
  catalogo(): Promise<Salida<CatalogoAgrupadoresCompra>>;
  /** `catalogo`: el ya leído por el servicio (08n); si no viene, `evaluar` lo lee. `filas` son las YA CORREGIDAS (R22). */
  evaluar(entrada: { filas: readonly FilaConColumnasAgrupador[]; resultado: ResultadoPrevisualizacion; catalogo?: CatalogoAgrupadoresCompra | null }): Promise<Salida<EvaluacionAgrupadoresCompras>>;
  aplicar(evaluacion: EvaluacionAgrupadoresCompras, comprasImportadas: ReadonlyMap<string, string>): Promise<AgrupadorImportacionCompraApi[]>;
};

/** 08h: la carga inicial exige motivo (1 a 300; R-26). Se comprueba DESPUÉS del rol: a quien no puede hacerla se le dice eso primero. */
const MENSAJE_MOTIVO_CARGA_INICIAL = "Escribe el motivo de la carga inicial (hasta 300 caracteres): queda en el historial de cada compra.";

/**
 * `POST /api/compras/importar` (importador normal para los cuatro roles; carga inicial solo el admin, con motivo, 08h). `previsualizar` clasifica cada línea (`nueva`, `igual`, `cambiada`) y
 * dice qué se omite y por qué; `aplicar` hace lo mismo y llama a `importar_compra` UNA vez por compra (todo o nada por compra): un
 * corte deja las compras ya aplicadas completas y las demás sin aplicar, y reimportar completa lo que falta (las aplicadas dan `igual`).
 * El aviso `exceso` lo calcula `calcularExceso` (con el flujo) si se pasa; sin él, no hay aviso.
 * 08p E2: la hoja `PAGOS` (`cuerpo.pagos`) se evalúa con el plan final de `COMPRAS`, igual en la vista previa y al aplicar. Una compra del plan se
 * importa con sus pagos en la misma transacción; una que ya existe y no recibe líneas se completa con `completar_pagos_compra`.
 */
export async function importarCompras(
  d: Db,
  usuario: UsuarioCompras,
  cuerpo: ImportarCompras | ImportarComprasConAgrupadores,
  calcularExceso?: CalculoExceso,
  agrupadores?: GanchosAgrupadoresCompras,
): Promise<Salida<ReporteImportacionComprasApi>> {
  // La decisión de rol es de `puedeImportar`: el importador normal es de todos los roles; la carga inicial, solo del admin (08h).
  if (!puedeImportar(usuario.rol, cuerpo.carga_inicial)) return fallaMensaje(MENSAJE_IMPORTAR_SIN_PERMISO, 403, "solo_admin");
  const motivoCarga = (cuerpo.motivo ?? "").trim();
  if (cuerpo.carga_inicial && motivoCarga.length === 0) return fallaMensaje(MENSAJE_MOTIVO_CARGA_INICIAL, 400, "motivo_requerido");

  const [estado, k] = await Promise.all([estadoImportacion(d), kPrimaDe(d)]);
  if (estado.respuesta) return falla(estado.respuesta);
  if (k.respuesta) return falla(k.respuesta);

  // El comprador solo agrega líneas a su propio borrador (A1/A2): la previsualización omite las filas hacia otra compra existente y
  // `importar_compra` lo vuelve a comprobar bajo candado (`restringido` en `p_actor`).
  const comprador = esRestringidoEnCompras(usuario.rol) ? { perfil_id: usuario.id } : null;

  // 08n (§3.4, I1): las correcciones hechas en pantalla reescriben las celdas ANTES de la lógica de siempre (y antes del gancho de agrupadores,
  // que recibe las filas corregidas). El catálogo de agrupadores se lee una sola vez y solo si hace falta. Al aplicar se repite todo con el
  // estado fresco: una corrección que dejó de valer no se aplica (`correccion_invalida`).
  const filasOriginales = cuerpo.filas as readonly FilaCorregible[];
  const correcciones = cuerpo.correcciones ?? [];
  const conColumnasAgrupador = filasOriginales.some((f) => [f.viaje, f.embarque, f.paquete].some((c) => (c ?? "").trim() !== ""));
  const necesitaAgrupadores = agrupadores !== undefined && (conColumnasAgrupador || correcciones.some((c) => c.campo === "viaje" || c.campo === "embarque"));
  let catalogoAgrupadores: CatalogoAgrupadoresCompra | null = null;
  if (agrupadores && necesitaAgrupadores) {
    const cat = await agrupadores.catalogo();
    if (cat.respuesta) return falla(cat.respuesta);
    catalogoAgrupadores = cat.data;
  }
  const catalogoCorrecciones = { estado: estado.data, agrupadores: catalogoAgrupadores };
  const correccion = corregirFilas(filasOriginales, correcciones, catalogoCorrecciones);

  let resultado = previsualizarImportacionCompras(correccion.filas, cuerpo.mezcla, estado.data, {
    carga_inicial: cuerpo.carga_inicial,
    k_prima: k.data,
    comprador,
    archivo_nombre: cuerpo.archivo_nombre,
    motivo: cuerpo.carga_inicial ? motivoCarga : undefined,
    // 08k (§3.4): lo que la persona eligió o creó para cada nombre del archivo. Al aplicar se vuelve a evaluar con el estado fresco.
    resoluciones: cuerpo.resoluciones_proveedor ?? [],
  });
  // Columnas VIAJE, EMBARQUE y PAQUETE: la fila se clasifica primero como en M8 (con la huella de lo que dice el archivo) y después se
  // evalúan; las que se omiten salen del plan antes de calcular el exceso y de aplicar nada.
  let evaluacion: EvaluacionAgrupadoresCompras | null = null;
  if (agrupadores) {
    const ev = await agrupadores.evaluar({ filas: correccion.filas, resultado, catalogo: catalogoAgrupadores });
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
  // 08n: `tambien`, `correccion_invalida`, `corregida`, `por_corregir`, `correcciones`, `celdas_corregidas` y `resumen`, con el reporte ya final.
  resultado = {
    ...resultado,
    reporte: completarReporteCorrecciones(resultado.reporte, { originales: filasOriginales, correccion, resoluciones: cuerpo.resoluciones_proveedor ?? [] }, catalogoCorrecciones),
  };
  // 08p E2 (§3.7): la hoja PAGOS, con el plan ya final (una compra que se quedó sin líneas nuevas no se crea y no recibe pagos).
  const hoy = hoyLima();
  const pagos = evaluarPagosImportacion(cuerpo.pagos ?? [], resultado, estado.data, {
    usuario: { id: usuario.id, rol: usuario.rol },
    carga_inicial: cuerpo.carga_inicial,
    hoy,
    resoluciones: cuerpo.resoluciones_proveedor ?? [],
    filas_compras: correccion.filas,
  });
  resultado = { ...resultado, reporte: { ...resultado.reporte, compras_a_crear: formasDePagoDelReporte(resultado.reporte.compras_a_crear, resultado, estado.data, pagos, hoy) } };
  if (cuerpo.modo === "previsualizar") return listo({ ...resultado.reporte, agrupadores: evaluacion?.filas ?? [], pagos: pagos.reporte });

  const respuestas: ResultadoAplicacionCompra[] = [];
  const respuestasPagos: ResultadoAplicacionPagos[] = [];
  const planPagos = new Map(pagos.planes.map((p) => [p.clave, p]));
  const motivoPagos = motivoImportacion(cuerpo.archivo_nombre);
  const importadas = new Map<string, string>();
  let cortado = false;
  for (const compra of resultado.compras) {
    const args = argsImportarCompra(compra, actorImportarDe(usuario));
    const plan = planPagos.get(compra.clave);
    let r = plan ? await rpcImportarCompraConPagos(d, { p_compra: payloadConPagos(args.p_compra, plan, motivoPagos), p_actor: args.p_actor }) : await rpcImportarCompra(d, args);
    let pagosRechazados = false;
    if (plan && r.error && errorDeRpcPago(r)) {
      // Última barrera: la base no admitió los pagos (CP002, CP003) y deshizo la compra entera. I5: la compra entra igual, sin forma de pago.
      pagosRechazados = true;
      r = await rpcImportarCompra(d, args);
    }
    if (r.error) {
      // Un fallo de la base (no un motivo de negocio) corta: las que siguen quedan sin aplicar y se avisa; reimportar las completa.
      const { status, mensaje } = describirErrorDb(r.error.code, r.error.message, r.error.details);
      if (status >= 500) registrarErrorDb(r.error, "compras: importar");
      respuestas.push({ clave: compra.clave, ok: false, motivo: "error", mensaje });
      if (plan) respuestasPagos.push({ clave: compra.clave, ok: false, texto: TEXTO_PAGOS_COMPRA_NO_APLICADA });
      cortado = true;
      break;
    }
    const i = interpretarResultadoFuncion(r.data);
    if (plan) respuestasPagos.push(respuestaDePagos(compra.clave, i.ok, pagosRechazados ? null : i.ok ? i.datos.pagos : null));
    if (i.ok) {
      importadas.set(compra.clave, i.compra_id);
      respuestas.push({ clave: compra.clave, ok: true, compra_id: i.compra_id, numero: typeof i.datos.numero === "string" ? i.datos.numero : "" });
    } else {
      // `compra_no_borrador` (la compra cambió entre la lectura y el candado), `saldo_cerrado`, `compra_con_oc` y `compra_en_aprobacion`
      // (08h: la etapa cambió entre la vista previa y el candado) se informan con su motivo; nada se escribió.
      const motivo =
        esMotivoDeFuncion(i.motivo) || i.motivo === "compra_no_borrador" || i.motivo === "saldo_cerrado" || i.motivo === "compra_con_oc" || i.motivo === "compra_en_aprobacion"
          ? i.motivo
          : "error";
      // `motivo_requerido` en la importación solo puede ser el de la carga inicial (el texto genérico habla de cancelaciones).
      const mensaje = i.motivo === "motivo_requerido" ? MENSAJE_MOTIVO_CARGA_INICIAL : errorDeMotivo(i.motivo).mensaje;
      respuestas.push({ clave: compra.clave, ok: false, motivo, mensaje });
    }
  }
  // 08p E2: las compras que ya existían y no reciben líneas (también con la OC emitida), cada una en su transacción.
  if (!cortado) respuestasPagos.push(...(await completarPagosImportados(d, usuario, pagos.planes, motivoPagos)));
  // Las otras dos transacciones de §3.9: un corte deja la compra sin agrupador y el reporte lo dice; reimportar lo completa.
  const filasAgrupador = agrupadores && evaluacion ? await agrupadores.aplicar(evaluacion, importadas) : [];
  // La cuarta llamada (§3.7): la OC va fuera de la huella y en su propia transacción por compra; un corte deja la compra sin OC y
  // reimportar la completa.
  const ocs = await aplicarOcs(d, usuario, resultado.ocs, importadas);
  const numeros = new Map<string, { id: string; numero: string }>();
  for (const r of respuestas) if (r.ok) numeros.set(r.clave, { id: r.compra_id, numero: r.numero });
  const aplicado = reporteAplicado(resultado, respuestas);
  const oc = reporteOcAplicada(aplicado.oc, resultado.ocs, ocs, numeros);
  const reportePagos = reportePagosAplicado(pagos, respuestasPagos, numeros);
  // La forma de pago de cada compra, con lo que de verdad se escribió (`null` si al final quedó sin ella).
  const quedo = new Map(reportePagos.compras.filter((c) => planPagos.has(c.clave)).map((c) => [c.clave, c.resultado]));
  const comprasACrear = aplicado.compras_a_crear.map((c) => {
    const x = quedo.get(c.clave);
    // `pagos_distintos` aquí es una carrera: alguien definió OTRA forma de pago entre la lectura y el candado, y no se sabe cuál.
    return x === "pagos_omitidos" ? { ...c, forma_pago: null } : x === "pagos_distintos" ? { ...c, forma_pago: undefined } : c;
  });
  // 08p (§3.7): las compras creadas o con líneas nuevas que quedaron sin forma de pago (no venía en PAGOS o no se pudo escribir). Una falla de esta
  // lectura no deshace nada: la importación ya quedó; la lista sale vacía y Registro sigue mostrando el chip «Sin forma de pago».
  const sinForma = await sinFormaDePagoImportadas(d, resultado, aplicado.aplicadas);
  return listo({ ...aplicado, compras_a_crear: comprasACrear, ...(oc === undefined ? {} : { oc }), agrupadores: filasAgrupador, sin_forma_de_pago: sinForma, pagos: reportePagos });
}

/** Qué pasó con los pagos de una compra del plan que se mandó con ellos: lo que dijo la base, o por qué no se escribieron. */
function respuestaDePagos(clave: string, compraOk: boolean, pagos: unknown): ResultadoAplicacionPagos {
  if (!compraOk) return { clave, ok: false, texto: TEXTO_PAGOS_COMPRA_NO_APLICADA };
  const resultado = resultadoDeBase(pagos);
  return resultado ? { clave, ok: true, resultado } : { clave, ok: false, texto: TEXTO_PAGOS_NO_GUARDADOS };
}

/**
 * 08p E2: una llamada a `completar_pagos_compra` por compra existente del plan de pagos sin líneas nuevas. Un motivo de negocio (alguien la
 * cambió, la canceló…) o un rechazo de los pagos se informa y sigue con la siguiente; un fallo de la base corta (las que quedan salen como no
 * guardadas y reimportar las completa). Ninguna respuesta lleva el detalle de la base: queda en el log.
 */
async function completarPagosImportados(d: Db, usuario: UsuarioCompras, planes: readonly PlanPagosImportar[], motivo: string): Promise<ResultadoAplicacionPagos[]> {
  const respuestas: ResultadoAplicacionPagos[] = [];
  for (const p of planes) {
    if (p.via !== "completar" || p.compra_id === null) continue;
    const r = await rpcCompletarPagosCompra(d, {
      p_compra: p.compra_id,
      p_pagos_revision: p.pagos_revision,
      p_con_igv: p.con_igv,
      p_pagos: p.partes,
      p_motivo: motivo,
      p_actor: actorImportarDe(usuario),
    });
    if (r.error) {
      // CP002 y CP003 (ya en el log) son de esta compra: se sigue con las demás.
      if (errorDeRpcPago(r)) {
        respuestas.push({ clave: p.clave, ok: false, texto: TEXTO_PAGOS_NO_GUARDADOS });
        continue;
      }
      registrarErrorDb(r.error, "compras: completar la forma de pago importada");
      break;
    }
    const datos = r.data !== null && typeof r.data === "object" && !Array.isArray(r.data) ? (r.data as Record<string, unknown>) : {};
    const motivoNegocio = datos.ok === true ? null : textoMotivoCompletar(datos.motivo);
    if (motivoNegocio !== null) {
      respuestas.push({ clave: p.clave, ok: false, texto: motivoNegocio });
      continue;
    }
    if (datos.ok !== true) console.error(`compras: completar la forma de pago importada: respuesta inesperada de la base (${typeof datos.motivo === "string" ? datos.motivo : "desconocido"})`);
    respuestas.push(respuestaDePagos(p.clave, true, datos.ok === true ? datos.pagos : null));
  }
  return respuestas;
}

/** 08p: de las compras aplicadas, las que no tienen ninguna parte de pago, con su etapa leída de la base. */
async function sinFormaDePagoImportadas(d: Db, resultado: ResultadoPrevisualizacion, aplicadas: ReporteImportacionComprasApi["aplicadas"]): Promise<SinFormaDePagoImportacionApi[]> {
  if (aplicadas.length === 0) return [];
  const leido = await leerFormaPagoDeCompras(d, aplicadas.map((a) => a.compra_id));
  if (leido.error) {
    registrarErrorDb(leido.error, "compras: leer la forma de pago de las importadas");
    return [];
  }
  const compras = new Map(leido.data.compras.map((c) => [c.id, c]));
  const plan = new Map(resultado.compras.map((c) => [c.clave, c]));
  return aplicadas.flatMap((a): SinFormaDePagoImportacionApi[] => {
    if (leido.data.conPartes.has(a.compra_id)) return [];
    const c = compras.get(a.compra_id);
    const p = plan.get(a.clave);
    const etapa = c ? etapaDeCompra({ estado: elegir(ESTADOS_COMPRA, c.estado, "borrador"), etapa: c.etapa, confirmada_at: c.confirmada_at, origen: c.origen }) : p?.estado === "confirmada" ? "oc_emitida" : "negociacion";
    return [{ compra_id: a.compra_id, numero: a.numero, proveedor: p?.proveedor ?? "", referencia: p?.referencia ?? "", etapa }];
  });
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

// ─── Forma de pago (08p): lo que comparten crear y `servicio-pagos.ts` ───

/** Un error de pagos como respuesta (`{ error, codigo }` y, en `pago_pagado`, `pago_id`). */
export const fallaPago = (e: ErrorPago): Salida<never> => falla(e.detalle ? errorConDetalle(e.mensaje, e.status, e.codigo, e.detalle) : errorConCodigo(e.mensaje, e.status, e.codigo));

/**
 * El rechazo de pagos de una llamada a `crear_compra_con_pagos` o `guardar_pagos_compra`: las excepciones `CP001`–`CP003` de
 * `compra_escribir_pagos` y los motivos `{ ok: false }` propios de pagos. `null` si no es de pagos (lo traduce quien llama).
 */
export function errorDeRpcPago(r: RespuestaRpc): ErrorPago | null {
  if (r.error) {
    const e = errorDePagoDb(r.error.code, r.error.details);
    // Un CP002 o CP003 significa que la validación de la API dejó pasar algo que la base no admite: queda en el log con su `detail` (que la
    // respuesta no lleva, QA 4).
    if (e && r.error.code !== "CP001") registrarErrorDb(r.error, "compras: la base rechazó la forma de pago");
    return e;
  }
  const data = r.data;
  if (data !== null && typeof data === "object" && !Array.isArray(data) && (data as Record<string, unknown>).ok === false) {
    const motivo = (data as Record<string, unknown>).motivo;
    // `crear_compra_con_pagos` solo añade `datos_invalidos` (casilla no booleana); el resto de sus `ok: false` son de `crear_compra`.
    if (motivo === "datos_invalidos") return errorDeMotivoPago("datos_invalidos");
  }
  return null;
}

/** Las partes y la casilla como las recibe la base (`p_pagos`, `pagos_con_igv`): sin `id` al crear. */
export function payloadFormaPago(f: { pagos_con_igv: boolean; pagos: readonly { id?: string; tipo: string; fecha: string; monto: number; nota: string | null }[] }, conIds: boolean) {
  return {
    pagos_con_igv: f.pagos_con_igv,
    pagos: f.pagos.map((x) => ({ ...(conIds && x.id ? { id: x.id } : {}), tipo: x.tipo, fecha: x.fecha, monto: x.monto, nota: x.nota })),
  };
}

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
  // 08p (R-13): la compra y su forma de pago en UNA transacción (`crear_compra_con_pagos`); si los pagos fallan, no queda compra. Al crear, las
  // partes nunca llevan `id` (todas son nuevas).
  const rpc = await rpcCrearCompraConPagos(d, { p_compra: { ...args.p_compra, ...payloadFormaPago(cuerpo, false) }, p_actor: args.p_actor });
  const pago = errorDeRpcPago(rpc);
  if (pago) return fallaPago(pago);
  const r = leerRpcCaptura(rpc, "compras: crear la compra", cuerpo.numero_oc);
  if (r.respuesta) return falla(r.respuesta);

  if (cuerpo.viaje_id) {
    const asignado = opciones.asignarViaje ? await opciones.asignarViaje({ id: r.data.compra_id, revision: r.data.revision }, cuerpo.viaje_id) : false;
    if (!asignado) avisos.push({ aviso: "viaje_no_asignado", linea: null, detalle: "La compra quedó guardada, pero no se pudo asignar al viaje: asígnalo desde el detalle." });
  }
  // 08k: crear el borrador no se frena (fuera de la frontera); se avisa para que el bloqueo no sea la primera noticia al emitir la OC.
  if (!proveedor.contacto_compras) avisos.push({ aviso: "proveedor_sin_contacto", linea: null, detalle: mensajeProveedorSinContacto(proveedor.nombre, "crear") });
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
  const acceso = validarAcceso({ estado, revision: c.revision, perfil_id: c.perfil_id, etapa: c.etapa }, usuario, cuerpo.revision);
  if (acceso) return respuestaDeError(errorDeAcceso(acceso));

  let proveedores: { id: string; nombre: string; activo: boolean }[] = previa.data.proveedor ? [previa.data.proveedor] : [];
  if (cuerpo.proveedor_id !== undefined && cuerpo.proveedor_id !== c.proveedor_id) {
    const p = await leerProveedoresDb(d);
    if (p.error) return fallaDb(p.error, "compras: leer los proveedores");
    proveedores = p.data;
  }
  // 08k (§3.5): el proveedor que QUEDA tras la edición (R4). Primero inexistente o inactivo (como en `cambiosDeCabecera`), después el contacto.
  const destinoId = cuerpo.proveedor_id ?? c.proveedor_id;
  let destino = destinoId === c.proveedor_id ? proveedorDeDatos(previa.data) : null;
  if (destino === null) {
    const p = proveedores.find((x) => x.id === destinoId);
    if (!p) return fallaCaptura("proveedor_inexistente");
    if (!p.activo) return fallaCaptura("proveedor_inactivo");
    destino = { id: p.id, nombre: p.nombre };
  }
  const contacto = await exigirContactoProveedorFresco(d, "editar_cabecera", c, destino);
  if (contacto.respuesta) return falla(contacto.respuesta);
  if (contacto.data) return fallaContacto(contacto.data);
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
  const respuesta = respuestaEdicion({ avisos_edicion: [...cambio.avisos, ...avisosDeEstado(r.data.estado_anterior ?? estado, r.data.estado)] });
  // 08p (R-18): la moneda cambió y la compra tiene partes de pago: conservan sus cifras (no se convierten) y el aviso lo dice.
  if (respuesta.avisos_edicion.includes("moneda_sin_conversion") && (previa.data.pagos ?? []).length > 0) {
    respuesta.detalle_avisos.moneda_sin_conversion = { con_pagos: true, texto: TEXTO_MONEDA_CON_PAGOS };
  }
  return listo({ compra: compra.data, ...respuesta });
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
  const acceso = validarAcceso({ estado, revision: c.revision, perfil_id: c.perfil_id, etapa: c.etapa }, usuario, cuerpo.revision);
  if (acceso) return respuestaDeError(errorDeAcceso(acceso));

  let actual: LineaActual | null = null;
  if (lineaId !== null) {
    const l = previa.data.lineas.find((x) => x.id === lineaId);
    if (!l) return respuestaDeError(errorDeMotivo("no_pertenece"));
    actual = lineaActualDe(l, previa.data);
    if (!actual.activo) return fallaCaptura("linea_inactiva");
  }
  // 08k (§3.5): después del acceso y la pertenencia, antes de validar la línea.
  const contacto = await exigirContactoProveedorFresco(d, "guardar_linea", c, proveedorDeDatos(previa.data));
  if (contacto.respuesta) return falla(contacto.respuesta);
  if (contacto.data) return fallaContacto(contacto.data);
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
  const acceso = validarAcceso({ estado, revision: c.revision, perfil_id: c.perfil_id, etapa: c.etapa }, usuario, cuerpo.revision);
  if (acceso) return respuestaDeError(errorDeAcceso(acceso));
  const l = previa.data.lineas.find((x) => x.id === lineaId);
  if (!l) return respuestaDeError(errorDeMotivo("no_pertenece"));
  // 08k (§3.5): después del acceso y la pertenencia, antes de validar la quita.
  const contacto = await exigirContactoProveedorFresco(d, "quitar_linea", c, proveedorDeDatos(previa.data));
  if (contacto.respuesta) return falla(contacto.respuesta);
  if (contacto.data) return fallaContacto(contacto.data);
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
  /** 08h: la OC que hay que guardar antes de emitir (`editar_oc_compra`), si el cuerpo trae una distinta de la guardada. */
  oc: ReturnType<typeof ocAlEmitir>;
  vista: VistaPreviaConfirmarApi;
  repartos: ReturnType<typeof repartosParaConfirmar>["repartos"];
  exceso: ExcesoCalculado;
};

/**
 * Lo común de confirmar y de su vista previa: la compra debe existir (404), no estar cancelada (`no_editable`), tener la revisión vigente
 * (`compra_cambio`), ser borrador (`ya_confirmada`) con al menos una línea activa (`sin_lineas`); solo planner o admin (`403 sin_permiso`, la
 * ruta ya usa `requirePlanner`). Reparte TODOS los lotes con el reparto vigente de hoy (R9) y calcula el exceso con el flujo (R13, inyectado).
 */
async function planConfirmar(
  d: Db,
  usuario: UsuarioCompras,
  id: string,
  cuerpo: Confirmar,
  modo: "previa" | "emitir",
  calcularExceso?: CalculoExcesoConfirmar,
): Promise<Salida<PlanConfirmar>> {
  const { revision } = cuerpo;
  if (!puedeConfirmarCompra(usuario.rol)) return fallaCaptura("sin_permiso");
  const previa = await cargarParaEscribir(d, id);
  if (previa.respuesta) return falla(previa.respuesta);
  const { compra: c } = previa.data;
  const estado = estadoDe(c);
  if (estado === "cancelada") return fallaCaptura("no_editable");
  if (c.revision !== revision) return fallaCaptura("compra_cambio");
  if (estado !== "borrador") return fallaCaptura("ya_confirmada");
  // 08h: emitir la OC exige «Aprobación SA» y un número de OC (guardado o en el cuerpo), en el orden de `confirmar_compra`. La vista previa
  // no falla por eso: lo informa en `sin_aprobacion` / `oc_requerida` para que el diálogo lo diga.
  const sinAprobacion = etapaDeCompra({ estado, etapa: c.etapa }) !== "aprobacion_sa";
  const oc = ocAlEmitir(c.numero_oc, cuerpo.numero_oc);
  if (modo === "emitir" && sinAprobacion) return fallaCaptura("sin_aprobacion");
  if (modo === "emitir" && oc.falta) return fallaCaptura("oc_requerida");
  const activas = previa.data.lineas.filter((l) => l.activo).sort((a, b) => ordinalDe(a) - ordinalDe(b) || comparar(a.created_at, b.created_at) || comparar(a.id, b.id));
  if (activas.length === 0) return fallaCaptura("sin_lineas");
  // 08p (R-11): emitir la OC exige al menos una parte de pago, ANTES del RPC y de guardar la OC del diálogo; el cuadre NO bloquea. La vista
  // previa no falla: lo informa en `sin_forma_de_pago` y muestra la forma de pago.
  const partesPago = previa.data.pagos ?? [];
  if (modo === "emitir" && partesPago.length === 0) return fallaCodigo("sin_forma_de_pago");
  // 08k (§3.5): después de `sin_lineas` y antes de `sin_reparto`, y ANTES de guardar la OC del diálogo (si no, quedaría una OC guardada sin
  // emitir). La vista previa no falla: lo informa en `proveedor_sin_contacto`.
  let proveedorSinContacto: VistaPreviaConfirmarApi["proveedor_sin_contacto"] = null;
  const contacto = await exigirContactoProveedorFresco(d, "emitir_oc", c, proveedorDeDatos(previa.data));
  if (contacto.respuesta) return falla(contacto.respuesta);
  if (contacto.data) {
    if (modo === "emitir") return fallaContacto(contacto.data);
    proveedorSinContacto = contacto.data.detalle.proveedor;
  }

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
  let formaPago: Pick<VistaPreviaConfirmarApi, "forma_pago" | "pagos"> = {};
  if (modo === "previa") {
    const igv = await leerIgvVigente(d);
    if (igv.error) return fallaDb(igv.error, "compras: leer el IGV vigente");
    const hoy = hoyLima();
    formaPago = {
      forma_pago: calcularFormaPago({
        partes: partesPago,
        con_igv: c.pagos_con_igv === true,
        igv_pct: igv.data,
        lineas: activas,
        etapa: etapaDeCompra({ estado, etapa: c.etapa }),
        moneda: c.moneda === "USD" ? "USD" : "PEN",
        hoy,
        fecha_compra: c.fecha_compra,
        llegadas: llegadasDeCompra(lineas.flatMap((l) => l.entregas)),
      }),
      pagos: pagosApi(partesPago, hoy),
    };
  }
  const avisos: AvisoCapturaApi[] = exceso.evaluado
    ? []
    : [{ aviso: "exceso_no_evaluado", linea: null, detalle: "No pudimos calcular el exceso: no hay proyección cerrada para el flujo. Se confirma igual." }];
  return listo({
    compra: c,
    oc,
    repartos: rep.repartos,
    exceso,
    vista: {
      sin_aprobacion: sinAprobacion,
      oc_requerida: oc.falta,
      proveedor_sin_contacto: proveedorSinContacto,
      numero_oc: oc.guardar?.numero_oc ?? normalizarOc(c.numero_oc),
      excede_tope: exceso.filas,
      exceso_evaluado: exceso.evaluado,
      sin_reparto: rep.sin_reparto,
      reparto_actualizado: rep.reparto_actualizado,
      avisos,
      unidades: lineas.reduce((a, l) => a + l.unidades, 0),
      llegadas: periodos.length > 0 ? { desde: periodos[0], hasta: periodos[periodos.length - 1] } : null,
      sin_forma_de_pago: partesPago.length === 0,
      ...formaPago,
    },
  });
}

/** `POST /api/compras/[id]/confirmar?previsualizar=1`: qué pasaría al confirmar (exceso, lotes sin reparto, reparto que cambia), sin escribir. */
export async function vistaPreviaConfirmar(d: Db, usuario: UsuarioCompras, id: string, cuerpo: Confirmar, calcularExceso?: CalculoExcesoConfirmar): Promise<Salida<VistaPreviaConfirmarApi>> {
  const plan = await planConfirmar(d, usuario, id, cuerpo, "previa", calcularExceso);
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
  const plan = await planConfirmar(d, usuario, id, cuerpo, "emitir", calcularExceso);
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
  // 08h (desvío c): la OC del diálogo se guarda ANTES de emitir (`editar_oc_compra` no sube `revision`; `oc_repetida` frena aquí sin emitir).
  // No es atómico: son dos transacciones. Si `confirmar_compra` falla después (carrera de etapa o revisión, sin líneas, fallo de la base),
  // la compra queda en borrador CON la OC nueva y su evento; no se deshace. El error lo dice (`mensajeOcGuardadaSinEmitir`) y reintentar
  // con la misma OC ya no la vuelve a escribir (`ocAlEmitir` la ve igual a la guardada).
  if (plan.data.oc.guardar) {
    const g = plan.data.oc.guardar;
    const rpcOc = await rpcEditarOcCompra(d, argsEditarOc({ compra_id: id, antes: g.antes, numero_oc: g.numero_oc, motivo: g.motivo, actor: actorDe(usuario) }));
    if (rpcOc.error) return fallaDb(rpcOc.error, "compras: guardar la OC antes de emitir");
    const rOc = interpretarResultadoOc(rpcOc.data);
    if (rOc === null) return respuestaDeError(errorDeMotivo("desconocido"));
    if (!rOc.ok) return respuestaDeError(errorDeOc(rOc, g.numero_oc));
  }
  const versiones = vista.reparto_actualizado.map((x) => `v${x.de ?? "—"} → v${x.a}`);
  const numeroOc = plan.data.oc.guardar?.numero_oc ?? normalizarOc(plan.data.compra.numero_oc);
  const resumen = `OC ${numeroOc ?? "—"} emitida: ${vista.unidades} u${versiones.length > 0 ? `; reparto ${versiones.join(", ")}` : ""}${decision.excede.length > 0 ? `; ${decision.excede.length} mes(es) sobre el tope, justificado` : ""}`;
  const args = argsConfirmarCompra(id, cuerpo.revision, plan.data.repartos, decision.justificacion, decision.excede, actorCaptura(usuario), resumen);
  const r = leerRpcCaptura(await rpcConfirmarCompra(d, args), "compras: confirmar la compra");
  if (r.respuesta) return falla(plan.data.oc.guardar ? await avisarOcGuardada(r.respuesta, plan.data.oc.guardar.numero_oc) : r.respuesta);
  return releer(d, usuario, id, flujo);
}

/** El mismo error de la emisión (status, código, detalle), con el texto que avisa que la OC ya quedó guardada y `oc_guardada`. */
async function avisarOcGuardada(respuesta: NextResponse, numeroOc: string): Promise<NextResponse> {
  const leido: unknown = await respuesta.clone().json().catch(() => null);
  const cuerpo = leido !== null && typeof leido === "object" && !Array.isArray(leido) ? (leido as Record<string, unknown>) : {};
  const previo = typeof cuerpo.error === "string" ? cuerpo.error : null;
  const headers = new Headers(respuesta.headers);
  headers.delete("content-length");
  return NextResponse.json({ ...cuerpo, error: mensajeOcGuardadaSinEmitir(numeroOc, previo), oc_guardada: numeroOc }, { status: respuesta.status, headers });
}

// ─── Etapas (08h): cambiar de etapa, resumen de aprobaciones y aprobadores ───

const fallaEtapa = (e: ErrorEtapa): Salida<never> => falla(errorConCodigo(e.mensaje, e.status, e.codigo));
const fallaCorreoSa = (e: ErrorCorreoSa): Salida<never> => falla(e.detalle ? errorConDetalle(e.mensaje, e.status, e.codigo, e.detalle) : errorConCodigo(e.mensaje, e.status, e.codigo));
const fallaCodigo = (codigo: CodigoErrorCompra): Salida<never> => fallaMensaje(MENSAJE_ERROR_COMPRA[codigo], ESTADO_HTTP_ERROR_COMPRA[codigo], codigo);

/**
 * `POST /api/compras/[id]/etapa` (`cambiar_etapa_compra`): proponer, aprobar JPA/SA, devolver o desestimar ANTES de la OC (emitir la OC es
 * `confirmar`). El servicio decide primero con `puedeCambiarEtapa` (mismo orden que la función: revisión, transición, permisos, motivo,
 * líneas, llegada vencida) para responder sin escribir; la función lo repite bajo candado con el perfil leído de `perfiles` y es la que vale.
 * Responde la compra releída (con `etapas` y `puede`).
 *
 * 08h §12.4.1 (decisión 364): después de un `aprobar_jpa` EXITOSO, y fuera de la transacción de la base, envía el correo a SA por el
 * `correo.transporte` (si hay SA externo y el envío está configurado), registra el intento con `registrar_envio_correo_sa` y devuelve el
 * resultado en `envio_correo_sa`. Un fallo del correo nunca revierte la aprobación ni es un error de la ruta.
 */
export async function cambiarEtapa(
  d: Db,
  usuario: UsuarioCompras,
  id: string,
  cuerpo: CambiarEtapa,
  flujo?: ProveedorDeFlujo,
  correo?: ContextoCorreo | null,
): Promise<Salida<RespuestaEtapaApi>> {
  const [previa, k, aprob] = await Promise.all([cargarParaEscribir(d, id), kPrimaDe(d), leerAprobadores(d)]);
  if (previa.respuesta) return falla(previa.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  if (aprob.error) return fallaDb(aprob.error, "compras: leer los aprobadores");
  const { compra, lineas, entregas } = previa.data;
  const estado = estadoDe(compra);
  const etapa = etapaDeCompra({ estado, etapa: compra.etapa, confirmada_at: compra.confirmada_at, origen: compra.origen });
  const aprobadores = designacionesDe(aprob.data.perfiles);

  let ultimaJpa: string | null = null;
  if (cuerpo.accion === "aprobar_sa" && etapa === "aprobacion_jpa") {
    const jpa = await leerAprobacionesJpa(d, [id]);
    if (jpa.error) return fallaDb(jpa.error, "compras: leer las aprobaciones JPA");
    ultimaJpa = ultimasAprobacionesJpa(jpa.data).get(id) ?? null;
  }

  const activas = new Set(lineas.filter((l) => l.activo).map((l) => l.id));
  const pedido = { accion: cuerpo.accion, revision: cuerpo.revision, motivo: cuerpo.motivo ?? null, sustitucion: cuerpo.sustitucion };
  const ctxError = (detalle?: DetalleRechazoEtapa, porAprobador?: boolean) => ({ accion: cuerpo.accion, detalle, por_aprobador: porAprobador, sustitucion: cuerpo.sustitucion });
  const decision = puedeCambiarEtapa(
    {
      estado,
      etapa,
      perfil_id: compra.perfil_id,
      revision: compra.revision,
      lineas_activas: activas.size,
      entregas: entregas.filter((e) => e.activo && activas.has(e.linea_id)).map((e) => ({ linea_id: e.linea_id, periodo: mesDe(e.periodo) })),
      // 08p (R-10): proponer exige al menos una parte de pago; el cuadre no bloquea.
      partes_pago: (previa.data.pagos ?? []).length,
    },
    { id: usuario.id, rol: usuario.rol },
    pedido,
    { aprobadores, ultima_aprobacion_jpa: ultimaJpa, k_prima: k.data },
  );
  if (!decision.ok) return fallaEtapa(errorDeEtapa(decision.motivo, ctxError(decision.detalle, decision.por_aprobador)));

  const rpc = await rpcCambiarEtapaCompra(d, argsCambiarEtapa(id, pedido, { perfil_id: usuario.id, nombre: usuario.nombre }));
  if (rpc.error) return fallaDb(rpc.error, "compras: cambiar la etapa");
  const r = interpretarResultadoEtapa(rpc.data);
  if (!r.ok) {
    // La función no dice si el `sin_permiso` de un desestimar es por ser aprobador (R-29): se deduce de la designación leída.
    const porAprobador = r.motivo === "sin_permiso" && cuerpo.accion === "desestimar" && aprobadores.some((a) => a.perfil_id === usuario.id);
    return fallaEtapa(errorDeEtapa(r.motivo, ctxError(r.detalle, porAprobador)));
  }
  // La aprobación ya quedó en la base: el correo va DESPUÉS y fuera de su transacción (R-40). Las demás acciones nunca envían.
  const envio = cuerpo.accion === "aprobar_jpa" ? await envioAutomaticoSa(d, usuario, id, compra.numero, r.revision, externosSaActivos(aprob.data), correo ?? null) : undefined;
  const releida = await leerCompra(d, usuario, id, flujo);
  if (releida.respuesta) return falla(releida.respuesta);
  return listo(envio ? { ...releida.data, envio_correo_sa: envio } : releida.data);
}

// ─── Correo a SA (08h §12): armar, enviar, declarar y registrar la respuesta ───

/** Una compra con lo que necesita el correo: sus filas, el historial (eventos y etapas), la `CompraApi` armada y los aprobadores. */
type CompraCorreoCargada = { datos: DatosDeCompra; eventos: EventoDb[]; etapas: EtapaCambioDb[]; api: CompraApi; aprob: AprobadoresDb };

async function cargarCompraCorreo(d: Db, usuario: UsuarioCompras, id: string, flujo?: ProveedorDeFlujo): Promise<Salida<CompraCorreoCargada>> {
  const datos = await leerDatosDeCompra(d, id);
  if (datos.error) return fallaDb(datos.error, "compras: leer la compra");
  if (!datos.data) return noEncontrada();
  const [eventos, etapas, aprob] = await Promise.all([leerEventosDeCompra(d, id), leerEtapasDeCompra(d, id), leerAprobadores(d)]);
  if (eventos.error) return fallaDb(eventos.error, "compras: leer el historial");
  if (etapas.error) return fallaDb(etapas.error, "compras: leer el historial de etapas");
  if (aprob.error) return fallaDb(aprob.error, "compras: leer los aprobadores");
  const api = await armarDeDatos(d, usuario, datos.data, eventos.data, etapas.data, flujo);
  if (api.respuesta) return falla(api.respuesta);
  return listo({ datos: datos.data, eventos: eventos.data, etapas: etapas.data, api: api.data, aprob: aprob.data });
}

/** La última fila `aprobar_jpa` (mayor revisión; a igual, la más reciente): quien aprobó JPA en la ronda vigente (CC, Responder a y actor). */
function ultimaFilaJpa(etapas: readonly EtapaCambioDb[]): EtapaCambioDb | null {
  let mejor: EtapaCambioDb | null = null;
  for (const e of etapas) {
    if (e.accion !== "aprobar_jpa") continue;
    if (!mejor || e.revision > mejor.revision || (e.revision === mejor.revision && e.created_at > mejor.created_at)) mejor = e;
  }
  return mejor;
}

const enviosDeCompra = (c: CompraCorreoCargada): EnvioSaRegistrado[] => enviosPorCompra(c.eventos.filter((e) => e.accion === "enviar_sa_correo")).get(c.api.id) ?? [];
const etapaDesdeDe = (c: CompraDb): string => c.etapa_desde ?? c.created_at;

type CorreoSaPreparado = { armado: CorreoSaArmado; dest: DestinatariosSa; avisos: AvisoCorreoSaApi[] };

/** Destinatarios (Para = SA externos; CC = creador y aprobador JPA, sin repetir; Responder a = aprobador JPA) y el correo SA-1 armado. */
async function prepararCorreoSa(d: Db, c: CompraCorreoCargada, origen: OrigenCorreoSa, urlPublica: string | null): Promise<Salida<CorreoSaPreparado>> {
  const externos = externosSaActivos(c.aprob);
  const jpa = ultimaFilaJpa(c.etapas);
  const ids = [c.datos.compra.perfil_id, jpa?.perfil_id ?? null].filter((x): x is string => typeof x === "string");
  const perfiles = ids.length === 0 ? { data: [], error: null } : await leerPerfilesPorId(d, ids);
  if (perfiles.error) return fallaDb(perfiles.error, "compras: leer los destinatarios del correo a SA");
  const porId = new Map(perfiles.data.map((p) => [p.id, p]));
  const perfil = (pid: string | null | undefined): PerfilCorreo | null => {
    const p = pid ? porId.get(pid) : undefined;
    return p ? { id: p.id, nombre: p.nombre, email: p.email, activo: p.activo } : null;
  };
  const dest = destinatariosSa({ externos, creador: perfil(c.datos.compra.perfil_id), aprobador_jpa: perfil(jpa?.perfil_id) });
  const armado = armarCorreoSa({
    compra: c.api,
    para: dest.para.map((p) => p.nombre),
    cc: dest.cc.map((p) => p.nombre),
    comprador: c.datos.compra.usuario_nombre ?? c.api.creada_por.nombre ?? "—",
    aprobacion_jpa: jpa ? { nombre: jpa.usuario_nombre, at: jpa.created_at, en_sustitucion: jpa.en_sustitucion } : { nombre: "—", at: etapaDesdeDe(c.datos.compra), en_sustitucion: false },
    url_publica: urlPublica,
    origen,
  });
  return listo({ armado, dest, avisos: [...new Set<AvisoCorreoSaApi>([...dest.avisos, ...armado.avisos])] });
}

/** sha256 del asunto y el texto (la `huella` del evento: identifica lo que salió sin guardar el cuerpo). */
const huellaCorreo = (a: { asunto: string; texto: string }): string => createHash("sha256").update(`${a.asunto}\n${a.texto}`).digest("hex");

const totalDeCompra = (api: CompraApi) => ({ unidades: api.totales.unidades, costo: api.totales.costo, moneda: api.moneda });

/**
 * Lo que necesita el envío por el servicio: el transporte, el remitente y la base del enlace. `null` si falta cualquiera de los tres: sin
 * `URL_PUBLICA` https no se envía (el enlace de un correo saliente nunca sale del origen de la petición; hallazgo M1 de seguridad).
 */
type ServicioCorreo = { transporte: TransporteCorreo; remitente: string; url_publica: string };
const servicioListo = (correo: ContextoCorreo | null | undefined): ServicioCorreo | null =>
  correo && correo.transporte !== null && correo.remitente !== null && correo.url_publica !== null
    ? { transporte: correo.transporte, remitente: correo.remitente, url_publica: correo.url_publica }
    : null;

/** Qué se intenta enviar: la compra, el canal, quién (el actor de la reserva y del evento), la revisión y los nombres de los SA (Para). */
type IntentoSa = { compra_id: string; numero: string; canal: "automatico" | "reenvio"; actor: ActorCorreoSa; revision: number; para: string[] };

type SalidaIntentoSa =
  | { tipo: "hecho"; envio: EnvioCorreoSaApi }
  | { tipo: "rechazo"; motivo: MotivoReservaSa | "desconocido"; etapa: EtapaCompra | null }
  | { tipo: "error_db"; error: NonNullable<RespuestaRpc["error"]> };

/** Deja el evento del intento con `registrar_envio_correo_sa` (cierra la reserva). Si el registro falla, solo queda en el registro del servidor. */
async function registrarIntentoSa(d: Db, intento: IntentoSa, detalle: DetalleEnvioSa): Promise<void> {
  const reg = await rpcRegistrarEnvioSa(d, argsRegistrarEnvioSa(intento.compra_id, intento.revision, detalle, intento.actor));
  if (reg.error) registrarErrorDb(reg.error, "compras: registrar el envío del correo a SA");
  else {
    const i = interpretarResultadoEnvioSa(reg.data);
    if (!i.ok) console.error(`[correo] registrar_envio_correo_sa no registró el envío de ${intento.numero}: ${i.motivo}`);
  }
}

/**
 * Un intento de envío por el servicio (R-40, R-41; hallazgos B1 de seguridad y n.º 2 y n.º 4 de QA), en este orden:
 *   1. `reservar_envio_correo_sa`: la reserva ATÓMICA (candado por compra en la base; freno de 10 minutos con otro intento en curso o
 *      enviado, tope de fallos por hora). Si la base no reserva, NO se envía.
 *   2. `preparar()`: lee la compra y los destinatarios y arma el correo. Si falla (o lanza), se registra igual un intento `fallido` con el
 *      código `preparacion`, así la lista dice «falló» y no «sin enviar».
 *   3. El envío por el transporte (un intento, tope de 10 s, `Idempotency-Key` por intento), FUERA de toda transacción de la base.
 *   4. `registrar_envio_correo_sa` con el resultado y el `intento`, que cierra la reserva.
 */
async function intentarEnvioSa(
  d: Db,
  intento: IntentoSa,
  servicio: ServicioCorreo,
  preparar: () => Promise<Salida<{ c: CompraCorreoCargada; prep: CorreoSaPreparado }>>,
): Promise<SalidaIntentoSa> {
  const reserva = await rpcReservarEnvioSa(d, argsReservarEnvioSa(intento.compra_id, intento.revision, intento.canal, intento.actor));
  if (reserva.error) return { tipo: "error_db", error: reserva.error };
  const res = interpretarResultadoReservaSa(reserva.data);
  if (!res.ok) return { tipo: "rechazo", motivo: res.motivo, etapa: res.etapa };

  let listoParaEnviar: { c: CompraCorreoCargada; prep: CorreoSaPreparado } | null = null;
  let porQue = "";
  try {
    const p = await preparar();
    if (p.respuesta) porQue = `no se pudo leer la compra o sus destinatarios (HTTP ${p.respuesta.status})`;
    else listoParaEnviar = p.data;
  } catch (e) {
    porQue = e instanceof Error ? e.message : String(e);
  }
  if (!listoParaEnviar) {
    console.error(`[correo] no se pudo preparar el correo a SA de ${intento.numero}: ${porQue}`);
    await registrarIntentoSa(d, intento, {
      canal: intento.canal,
      resultado: "fallido",
      formato: FORMATO_SA,
      para: intento.para,
      cc: [],
      error: { codigo: "preparacion", detalle: recortarDetalle(porQue) },
      intento: res.intento_id,
    });
    return { tipo: "hecho", envio: envioCorreoSaApi({ resultado: "fallido", codigo: "preparacion" }, intento.para, []) };
  }

  const { c, prep } = listoParaEnviar;
  const { armado, dest } = prep;
  const mensaje: MensajeCorreo = {
    de: servicio.remitente,
    para: dest.para.map((p) => p.email),
    cc: dest.cc.map((p) => p.email),
    responder_a: dest.responder_a.map((p) => p.email),
    asunto: armado.asunto,
    html: armado.html,
    texto: armado.texto,
    idempotencia: `sa-${c.api.id}-${intento.revision}-${res.intento_id}`,
  };
  let r: ResultadoEnvio;
  try {
    r = await servicio.transporte.enviar(mensaje);
  } catch (e) {
    r = { ok: false, codigo: "red", detalle: recortarDetalle(e instanceof Error ? e.message : String(e)) };
  }
  const para = dest.para.map((p) => p.nombre);
  const cc = dest.cc.map((p) => p.nombre);
  await registrarIntentoSa(d, intento, {
    canal: intento.canal,
    resultado: r.ok ? "enviado" : "fallido",
    formato: FORMATO_SA,
    para,
    cc,
    ...(r.ok ? { mensaje_id: r.mensaje_id } : { error: { codigo: r.codigo, detalle: r.detalle } }),
    intento: res.intento_id,
    lineas: c.api.lineas.length,
    total: totalDeCompra(c.api),
    huella: huellaCorreo(armado),
  });
  return { tipo: "hecho", envio: envioCorreoSaApi(r.ok ? { resultado: "enviado" } : { resultado: "fallido", codigo: r.codigo }, para, cc) };
}

/** Un rechazo de la reserva del AUTOMÁTICO como razón para la pantalla (la aprobación ya quedó: nunca es un error de la ruta). */
const falloDeReservaAutomatica = (motivo: MotivoReservaSa | "desconocido"): CodigoFalloSa =>
  motivo === "reenvio_muy_seguido" ? "muy_seguido" : motivo === "demasiados_fallos" ? "demasiados_fallos" : "reserva";

/**
 * El envío automático tras `aprobar_jpa` (R-40). Sin SA externo, o sin el servicio completo (transporte, remitente y `URL_PUBLICA` https),
 * no se envía ni se registra nada. Todo lo demás termina en `enviado` o `fallido`, nunca en un error de la ruta.
 */
async function envioAutomaticoSa(d: Db, usuario: UsuarioCompras, id: string, numero: string, revision: number, externos: readonly AprobadorExternoDb[], correo: ContextoCorreo | null): Promise<EnvioCorreoSaApi> {
  const nombres = externos.map((x) => x.nombre);
  if (externos.length === 0) return envioCorreoSaApi({ resultado: "sin_sa_externo" }, [], []);
  const servicio = servicioListo(correo);
  if (!servicio) return envioCorreoSaApi({ resultado: "no_configurado" }, nombres, []);
  try {
    const intento: IntentoSa = { compra_id: id, numero, canal: "automatico", actor: { perfil_id: usuario.id, nombre: usuario.nombre }, revision, para: nombres };
    const s = await intentarEnvioSa(d, intento, servicio, async () => {
      const c = await cargarCompraCorreo(d, usuario, id);
      if (c.respuesta) return falla(c.respuesta);
      const prep = await prepararCorreoSa(d, c.data, { tipo: "automatico" }, servicio.url_publica);
      if (prep.respuesta) return falla(prep.respuesta);
      return listo({ c: c.data, prep: prep.data });
    });
    if (s.tipo === "hecho") return s.envio;
    if (s.tipo === "error_db") registrarErrorDb(s.error, "compras: reservar el envío automático del correo a SA");
    else console.error(`[correo] reservar_envio_correo_sa no reservó el envío automático de la compra ${id}: ${s.motivo}`);
    return envioCorreoSaApi({ resultado: "fallido", codigo: s.tipo === "rechazo" ? falloDeReservaAutomatica(s.motivo) : "reserva" }, nombres, []);
  } catch (e) {
    console.error(`[correo] no se pudo enviar el correo a SA de la compra ${id}: ${e instanceof Error ? sanearMensajeDb(e.message) : String(e)}`);
    return envioCorreoSaApi({ resultado: "fallido", codigo: "reserva" }, nombres, []);
  }
}

const etapaApi = (api: CompraApi): EtapaCompra => api.etapa ?? etapaDeCompra({ estado: api.estado, etapa: null });

/**
 * `GET /api/compras/[id]/correo-sa` (gestores; la ruta es `requirePlanner`): la vista previa del correo SA-1 (asunto, texto, HTML), Para y CC con
 * sus correos (el respaldo `mailto:` los necesita; B1: solo gestores y solo en «Aprobación JPA»), el `mailto:` ya codificado, el texto para
 * copiar, los avisos y el último envío de la ronda. `409 no_espera_sa` fuera de «Aprobación JPA»; `409 sin_sa_externo` sin externo.
 */
export async function vistaCorreoSa(d: Db, usuario: UsuarioCompras, id: string, correo: ContextoCorreo): Promise<Salida<CorreoSaApi>> {
  const c = await cargarCompraCorreo(d, usuario, id);
  if (c.respuesta) return falla(c.respuesta);
  const api = c.data.api;
  const etapa = etapaApi(api);
  if (api.estado !== "borrador" || etapa !== "aprobacion_jpa") return fallaCorreoSa(errorDeCorreoSa("no_espera_sa", { etapa }));
  if (externosSaActivos(c.data.aprob).length === 0) return fallaCorreoSa(errorDeCorreoSa("sin_sa_externo"));
  // La vista previa y el `mailto:` llevan el enlace solo con `URL_PUBLICA`; sin ella van sin enlace (nunca el origen de la petición).
  const prep = await prepararCorreoSa(d, c.data, { tipo: "preparado", por: usuario.nombre, at: new Date().toISOString() }, correo.url_publica);
  if (prep.respuesta) return falla(prep.respuesta);
  const { armado, dest } = prep.data;
  const para = dest.para.map((p) => p.email);
  const cc = dest.cc.map((p) => p.email);
  const enlace = mailtoDe({ para, cc, asunto: armado.asunto, texto: armado.texto });
  const ronda = enviosDeRonda(enviosDeCompra(c.data), etapaDesdeDe(c.data.datos.compra));
  const ultimo = ronda[ronda.length - 1] ?? null;
  return listo({
    formato: FORMATO_SA,
    revision: api.revision,
    servicio_configurado: servicioListo(correo) !== null,
    para: dest.para,
    cc: dest.cc,
    asunto: armado.asunto,
    texto: armado.texto,
    html: armado.html,
    mailto: enlace.mailto,
    cabe_en_enlace: enlace.cabe_en_enlace,
    texto_para_copiar: textoParaCopiar({ para, cc, asunto: armado.asunto, texto: armado.texto }),
    avisos: prep.data.avisos,
    ultimo_envio: ultimo ? { at: ultimo.at, por: ultimo.por, revision: ultimo.revision, canal: ultimo.canal, resultado: ultimo.resultado } : null,
  });
}

/**
 * `POST /api/compras/[id]/correo-sa/enviar` («Enviar ahora» / «Reenviar a SA», gestores): por el servicio, con la revisión vigente. `409
 * compra_cambio`, `no_espera_sa`, `sin_sa_externo`, `correo_no_configurado` (sin transporte, remitente o `URL_PUBLICA` https: la pantalla cae
 * al `mailto:`); `429 reenvio_muy_seguido` si hubo un envío correcto (o hay uno en curso) por el servicio hace menos de 10 minutos y `429
 * demasiados_fallos` tras 5 fallos de la compra en la última hora; los dos los decide la reserva ATÓMICA de la base. Un fallo del proveedor
 * (o al preparar el correo) responde `200` con `envio_correo_sa.resultado = "fallido"` y deja su evento.
 */
export async function enviarCorreoSa(d: Db, usuario: UsuarioCompras, id: string, cuerpo: EnviarCorreoSa, correo: ContextoCorreo, flujo?: ProveedorDeFlujo): Promise<Salida<RespuestaEtapaApi>> {
  const c = await cargarCompraCorreo(d, usuario, id);
  if (c.respuesta) return falla(c.respuesta);
  const api = c.data.api;
  const etapa = etapaApi(api);
  const motivo = validarEnvioSa({ revision: api.revision, estado: api.estado, etapa }, cuerpo.revision, externosSaActivos(c.data.aprob).length > 0);
  if (motivo) return fallaCorreoSa(errorDeCorreoSa(motivo, { que: "enviar", etapa }));
  const servicio = servicioListo(correo);
  if (!servicio) return fallaCorreoSa(errorDeCorreoSa("correo_no_configurado"));
  // Aviso previo sin escribir (lo que ya se ve en el historial); el freno que manda es el de la reserva, bajo candado.
  if (reenvioMuySeguido(enviosDeCompra(c.data), Date.now())) return fallaCorreoSa(errorDeCorreoSa("reenvio_muy_seguido"));
  const intento: IntentoSa = {
    compra_id: id,
    numero: api.numero,
    canal: "reenvio",
    actor: { perfil_id: usuario.id, nombre: usuario.nombre },
    revision: api.revision,
    para: externosSaActivos(c.data.aprob).map((x) => x.nombre),
  };
  const s = await intentarEnvioSa(d, intento, servicio, () => prepararCorreoSa(d, c.data, { tipo: "preparado", por: usuario.nombre, at: new Date().toISOString() }, servicio.url_publica).then((p) => (p.respuesta ? falla(p.respuesta) : listo({ c: c.data, prep: p.data }))));
  if (s.tipo === "error_db") return fallaDb(s.error, "compras: reservar el envío del correo a SA");
  if (s.tipo === "rechazo") return fallaCorreoSa(errorDeCorreoSa(s.motivo, { que: "enviar", etapa: s.etapa }));
  const releida = await leerCompra(d, usuario, id, flujo);
  if (releida.respuesta) return falla(releida.respuesta);
  return listo({ ...releida.data, envio_correo_sa: s.envio });
}

/**
 * `POST /api/compras/[id]/correo-sa` («Ya lo envié», gestores): registra un envío DECLARADO (`mailto` o `copiar`) con la revisión vigente.
 * Deja un evento `resultado = declarado` y nada más (R-35): no sube la revisión ni cambia la etapa. Responde la compra releída.
 */
export async function declararEnvioSa(d: Db, usuario: UsuarioCompras, id: string, cuerpo: DeclararEnvioSa, flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi>> {
  const c = await cargarCompraCorreo(d, usuario, id);
  if (c.respuesta) return falla(c.respuesta);
  const api = c.data.api;
  const etapa = etapaApi(api);
  const motivo = validarEnvioSa({ revision: api.revision, estado: api.estado, etapa }, cuerpo.revision, externosSaActivos(c.data.aprob).length > 0);
  if (motivo) return fallaCorreoSa(errorDeCorreoSa(motivo, { que: "enviar", etapa }));
  if (!esGestorDeCompras(usuario.rol)) return fallaCorreoSa(errorDeCorreoSa("sin_permiso", { que: "enviar" }));
  const prep = await prepararCorreoSa(d, c.data, { tipo: "preparado", por: usuario.nombre, at: new Date().toISOString() }, null);
  if (prep.respuesta) return falla(prep.respuesta);
  const detalle: DetalleEnvioSa = {
    canal: cuerpo.via,
    resultado: "declarado",
    formato: FORMATO_SA,
    para: prep.data.dest.para.map((p) => p.nombre),
    cc: prep.data.dest.cc.map((p) => p.nombre),
    lineas: api.lineas.length,
    total: totalDeCompra(api),
  };
  const rpc = await rpcRegistrarEnvioSa(d, argsRegistrarEnvioSa(id, cuerpo.revision, detalle, { perfil_id: usuario.id, nombre: usuario.nombre }));
  if (rpc.error) return fallaDb(rpc.error, "compras: registrar el envío declarado a SA");
  const r = interpretarResultadoEnvioSa(rpc.data);
  if (!r.ok) return fallaCorreoSa(errorDeCorreoSa(r.motivo, { que: "enviar", etapa: r.etapa }));
  return leerCompra(d, usuario, id, flujo);
}

/**
 * `POST /api/compras/[id]/etapa/sa-correo` (admin, planner y gerente de compras; también quien aprobó JPA; el comprador nunca): anota la
 * respuesta de un SA externo por correo (`aprobar` → «Aprobación SA»; `devolver` → «Negociación»). Decide antes con el mismo orden que
 * `registrar_respuesta_sa_correo` (revisión, transición, permiso, aprobador, nota, fecha) y la función manda bajo candado. NO exige un envío
 * registrado en la ronda (QA n.º 1): el correo pudo salir por fuera de Vector2; la pantalla lo avisa sin bloquear.
 */
export async function registrarRespuestaSa(d: Db, usuario: UsuarioCompras, id: string, cuerpo: RespuestaSa, flujo?: ProveedorDeFlujo): Promise<Salida<CompraApi>> {
  const [previa, eventos, aprob] = await Promise.all([cargarParaEscribir(d, id), leerEventosDeCompra(d, id), leerAprobadores(d)]);
  if (previa.respuesta) return falla(previa.respuesta);
  if (eventos.error) return fallaDb(eventos.error, "compras: leer el historial");
  if (aprob.error) return fallaDb(aprob.error, "compras: leer los aprobadores");
  const { compra } = previa.data;
  const estado = estadoDe(compra);
  const etapa = etapaDeCompra({ estado, etapa: compra.etapa, confirmada_at: compra.confirmada_at, origen: compra.origen });
  const que = "registrar" as const;
  if (compra.revision !== cuerpo.revision) return fallaCorreoSa(errorDeCorreoSa("compra_cambio", { que }));
  if (estado !== "borrador" || etapa !== "aprobacion_jpa") return fallaCorreoSa(errorDeCorreoSa("transicion_invalida", { que, etapa }));
  if (!esGestorDeCompras(usuario.rol)) return fallaCorreoSa(errorDeCorreoSa("sin_permiso", { que }));
  const externo = aprob.data.externos.find((x) => x.id === cuerpo.aprobador_id && x.paso === "sa");
  if (!externo) return fallaCorreoSa(errorDeCorreoSa("no_es_aprobador", { que }));
  if (!externo.activo) return fallaCorreoSa(errorDeCorreoSa("aprobador_inactivo", { que }));
  if (!notaValida(cuerpo.nota)) return fallaCorreoSa(errorDeCorreoSa("motivo_requerido", { que }));
  const fecha = validarFechaRespuesta(cuerpo.respuesta_at, { ahora_ms: Date.now(), etapa_desde: etapaDesdeDe(compra) });
  if (fecha) return fallaCorreoSa(errorDeCorreoSa("fecha_respuesta_invalida", { que, fecha }));

  const rpc = await rpcRegistrarRespuestaSa(d, argsRegistrarRespuestaSa(id, cuerpo, { perfil_id: usuario.id, nombre: usuario.nombre }));
  if (rpc.error) return fallaDb(rpc.error, "compras: registrar la respuesta de SA");
  const r = interpretarResultadoRespuestaSa(rpc.data);
  if (!r.ok) return fallaCorreoSa(errorDeCorreoSa(r.motivo, { que, etapa: r.etapa, fecha: r.fecha }));
  return leerCompra(d, usuario, id, flujo);
}

/** `GET /api/compras/aprobaciones/resumen` (R-18): lo que espera MI aprobación, lo que espera su OC (gestores) y el conteo por etapa. */
export async function resumenAprobaciones(d: Db, usuario: UsuarioCompras): Promise<Salida<ResumenAprobacionesApi>> {
  const [compras, aprob] = await Promise.all([leerEtapasDeCompras(d), leerAprobadores(d)]);
  if (compras.error) return fallaDb(compras.error, "compras: leer las etapas");
  if (aprob.error) return fallaDb(aprob.error, "compras: leer los aprobadores");
  const filas = compras.data.map((c) => {
    const estado = elegir(ESTADOS_COMPRA, c.estado, "confirmada");
    return { id: c.id, estado, etapa: etapaDeCompra({ estado, etapa: c.etapa, confirmada_at: c.confirmada_at, origen: c.origen }), etapa_desde: c.etapa_desde ?? "" };
  });
  const enJpa = filas.filter((c) => c.estado === "borrador" && c.etapa === "aprobacion_jpa");
  const ids = enJpa.map((c) => c.id);
  const [jpa, envios] = await Promise.all([
    ids.length === 0 ? Promise.resolve({ data: [], error: null }) : leerAprobacionesJpa(d, ids),
    ids.length === 0 ? Promise.resolve({ data: [], error: null }) : leerEnviosSa(d, ids),
  ]);
  if (jpa.error) return fallaDb(jpa.error, "compras: leer las aprobaciones JPA");
  if (envios.error) return fallaDb(envios.error, "compras: leer los envíos del correo a SA");
  const base = calcularResumenAprobaciones(filas, { id: usuario.id, rol: usuario.rol }, designacionesDe(aprob.data.perfiles), ultimasAprobacionesJpa(jpa.data));
  const porCompra = enviosPorCompra(envios.data);
  const saPorCorreo = resumenSaPorCorreo(
    enJpa.map((c) => ({ ...c, envios: porCompra.get(c.id) ?? [] })),
    externosSaActivos(aprob.data).length > 0,
    esGestorDeCompras(usuario.rol),
  );
  return listo({ ...base, sa_por_correo: saPorCorreo });
}

/** El aprobador para la API: el `email` solo al admin (seguridad B1); los demás roles reciben el nombre. */
const aAprobadorApi = (a: AprobadorConPerfilDb, conEmail: boolean): AprobadorApi =>
  conEmail
    ? { id: a.id, externo: false, perfil_id: a.perfil_id, nombre: a.nombre, email: a.email, activo: a.activo }
    : { id: a.id, externo: false, perfil_id: a.perfil_id, nombre: a.nombre, activo: a.activo };

/** Un SA externo para la API: el `email` y `externo_con_cuenta` solo al admin (B1). */
const aExternoApi = (x: AprobadorExternoDb, admin: boolean, correosDePerfiles: ReadonlySet<string>): AprobadorExternoApi =>
  admin
    ? { id: x.id, externo: true, perfil_id: null, nombre: x.nombre, email: x.email, activo: x.activo, externo_con_cuenta: correosDePerfiles.has(x.email) }
    : { id: x.id, externo: true, perfil_id: null, nombre: x.nombre, activo: x.activo };

/**
 * `GET /api/compras/aprobadores`: los designados de cada paso (todos los roles los ven: necesitan saber quién aprueba). `candidatos` (los
 * perfiles activos que se pueden designar) y el `email` de cada aprobador solo para el admin; el resto recibe `candidatos = []` y solo el
 * nombre (mínimo privilegio, como `compradores` en M1b; seguridad B1). 08h §12: `externos_sa` (los SA externos; el correo y
 * `externo_con_cuenta` solo al admin) y, solo para el admin, `envio_automatico` (si el envío está configurado y el remitente).
 */
export async function listarAprobadores(d: Db, usuario: UsuarioCompras): Promise<Salida<AprobadoresApi>> {
  const admin = esAdmin(usuario.rol);
  const [aprob, perfiles, correos] = await Promise.all([
    leerAprobadores(d),
    admin ? leerPerfilesActivos(d) : Promise.resolve({ data: [], error: null }),
    admin ? leerCorreosDePerfiles(d) : Promise.resolve({ data: [] as string[], error: null }),
  ]);
  if (aprob.error) return fallaDb(aprob.error, "compras: leer los aprobadores");
  if (perfiles.error) return fallaDb(perfiles.error, "compras: leer los usuarios");
  if (correos.error) return fallaDb(correos.error, "compras: leer los usuarios");
  const conCuenta = new Set(correos.data);
  const estado = admin ? leerEstadoCorreo() : null;
  return listo({
    jpa: aprob.data.perfiles.filter((a) => a.paso === "jpa").map((a) => aAprobadorApi(a, admin)),
    sa: aprob.data.perfiles.filter((a) => a.paso === "sa").map((a) => aAprobadorApi(a, admin)),
    candidatos: perfiles.data.map((p) => ({ id: p.id, nombre: p.nombre, email: p.email, rol: p.rol })),
    externos_sa: aprob.data.externos.filter((x) => x.paso === "sa").map((x) => aExternoApi(x, admin, conCuenta)),
    ...(estado ? { envio_automatico: { encendido: estado.configurado, remitente: estado.remitente } } : {}),
  });
}

/**
 * `PUT /api/compras/aprobadores` (solo admin): reemplaza el conjunto de USUARIOS de un paso (los SA externos no se tocan, R-30). Antes de
 * escribir: un perfil que no existe → `404`; uno desactivado → `409` (los que ya estaban designados y se desactivaron después se pueden
 * mantener: no se vuelven a validar); más de 10 entre usuarios y externos del paso → `409 tope_aprobadores`. Responde como el GET.
 */
export async function guardarAprobadores(d: Db, usuario: UsuarioCompras, cuerpo: GuardarAprobadores): Promise<Salida<AprobadoresApi>> {
  const [perfiles, actuales] = await Promise.all([leerPerfilesPorId(d, cuerpo.perfil_ids), leerAprobadores(d)]);
  if (perfiles.error) return fallaDb(perfiles.error, "compras: leer los usuarios");
  if (actuales.error) return fallaDb(actuales.error, "compras: leer los aprobadores");
  const porId = new Map(perfiles.data.map((p) => [p.id, p]));
  const yaEstaban = new Set(actuales.data.perfiles.filter((a) => a.paso === cuerpo.paso).map((a) => a.perfil_id));
  if (cuerpo.perfil_ids.some((id) => !porId.has(id))) return fallaMensaje("Alguno de los usuarios elegidos no existe. Recarga la pantalla y vuelve a elegir.", 404, "perfil_no_encontrado");
  const inactivos = cuerpo.perfil_ids.filter((id) => !yaEstaban.has(id) && porId.get(id)?.activo !== true);
  if (inactivos.length > 0) {
    const nombres = inactivos.map((id) => porId.get(id)?.nombre ?? porId.get(id)?.email ?? id).join(", ");
    return fallaMensaje(`No se puede designar a un usuario desactivado (${nombres}). Actívalo primero en Usuarios.`, 409, "perfil_inactivo");
  }
  const externosDelPaso = actuales.data.externos.filter((x) => x.paso === cuerpo.paso).length;
  if (cuerpo.perfil_ids.length + externosDelPaso > MAX_APROBADORES_POR_PASO) return fallaCodigo("tope_aprobadores");
  const r = await reemplazarAprobadores(d, cuerpo.paso, cuerpo.perfil_ids);
  if (r.error) return fallaDb(r.error, "compras: guardar los aprobadores");
  return listarAprobadores(d, usuario);
}

/**
 * `POST /api/compras/aprobadores/externos` (solo admin): designa un SA EXTERNO (sin usuario; nombre recortado, correo en minúsculas, solo el
 * paso `sa`). `409 externo_repetido` si el correo ya está en el paso; `409 tope_aprobadores` con 10 filas en el paso; `409 email_de_usuario`
 * si es el correo de un perfil, activo o no (lo frena el trigger ET002 y lo traduce `describirErrorDb`). Responde como el GET.
 */
export async function agregarExternoSa(d: Db, usuario: UsuarioCompras, cuerpo: ExternoSa): Promise<Salida<AprobadoresApi>> {
  const aprob = await leerAprobadores(d);
  if (aprob.error) return fallaDb(aprob.error, "compras: leer los aprobadores");
  const delPaso = aprob.data.externos.filter((x) => x.paso === cuerpo.paso);
  if (delPaso.some((x) => x.email === cuerpo.email)) return fallaCodigo("externo_repetido");
  if (aprob.data.perfiles.filter((a) => a.paso === cuerpo.paso).length + delPaso.length >= MAX_APROBADORES_POR_PASO) return fallaCodigo("tope_aprobadores");
  const r = await insertarAprobadorExterno(d, { paso: cuerpo.paso, nombre: cuerpo.nombre, email: cuerpo.email });
  if (r.error) return fallaDb(r.error, "compras: agregar un aprobador externo");
  return listarAprobadores(d, usuario);
}

/** `DELETE /api/compras/aprobadores/externos/[aprobadorId]` (solo admin): quita un SA externo (borra la fila). `404 aprobador_no_encontrado`. */
export async function quitarExternoSa(d: Db, usuario: UsuarioCompras, aprobadorId: string): Promise<Salida<AprobadoresApi>> {
  const r = await borrarAprobadorExterno(d, aprobadorId);
  if (r.error) return fallaDb(r.error, "compras: quitar un aprobador externo");
  if (r.borradas === 0) return fallaCodigo("aprobador_no_encontrado");
  return listarAprobadores(d, usuario);
}
