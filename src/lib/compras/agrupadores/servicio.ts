import "server-only";
import type { NextResponse } from "next/server";
import { esRestringidoEnCompras, normalizarRol, puedeSerResponsableViaje } from "@/lib/auth/roles";
import { errorConCodigo } from "@/lib/api/respuestas";
import { CODIGO_CHECK, sanearMensajeDb } from "@/lib/api/errores-db";
import { leerRepartosPorId } from "@/lib/marcas-barrer/servicio";
import { falla, fallaDb, fallaMensaje, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { hoyLima } from "@/lib/tiendas/estado";
import { kPrimaDe, nombresDeCatalogo, rutaLegible, type EvaluacionAgrupadoresCompras, type GanchosAgrupadoresCompras, type NombresCatalogo, type UsuarioCompras } from "@/lib/compras/servicio";
import { etiquetaMesCorta, mesDe } from "@/lib/compras/reglas";
import { etapaDeCompra } from "@/lib/compras/etapas";
import type { Json } from "@/lib/supabase/database.types";
import {
  DESTINOS_COMPRA,
  ESTADOS_COMPRA,
  MONEDAS,
  ORIGENES_COMPRA,
  ORIGENES_ENTREGA,
  ORIGENES_RECEPCION,
  TALLAS_COMPRA,
  TIPOS_LINEA,
  type CompraRegistro,
  type EntregaRegistro,
  type LineaRegistro,
  type Mes,
  type RecepcionRegistro,
  type RepartoRegistro,
} from "@/lib/compras/tipos";
import {
  leerAgrupadores,
  leerAsignacionesDeEntregas,
  leerCierresRecientes,
  leerCierresVigentesDeEmbarque,
  leerComprasPorId,
  leerDuenoDeCompra,
  leerEmbarquePorId,
  leerEntregasDeLineas,
  leerEventosAgrupador,
  leerLineasPorClave,
  leerMundoAlcanzado,
  leerMundoCompleto,
  leerPaquetePorId,
  leerRepartosDeLineas,
  leerResumenHitos,
  leerValidacionesAbiertas,
  leerValidacionesDe,
  leerViajePorId,
  rpcAplicarMovimientoAgrupador,
  rpcAsignarViajeCompras,
  rpcCambiarEstadoAgrupador,
  rpcCerrarLlegadas,
  rpcEmbarquePartir,
  rpcDeshacerCierreLlegada,
  rpcReprogramarCompraSuelta,
  rpcEmbarqueQuitarValidacion,
  rpcEmbarqueValidar,
  rpcGuardarEmbarque,
  rpcGuardarPaquete,
  rpcGuardarViaje,
  rpcImportarAgrupadores,
  type CierreLlegadaDb,
  type EmbarqueDb,
  type MundoDb,
  type RespuestaRpc,
  type Semillas,
  type ValidacionEmbarqueDb,
  type ViajeDb,
} from "./consultas";
import {
  SIN_MARCA,
  cuenta,
  entregasSinAsignar,
  ingresoDeEmbarque,
  ordenTarjetas,
  pasaFiltroPendiente,
  posiblesPorPaquete,
  resumenAValidar,
  sinEmbarque,
  textoComprasSinOc,
  SIN_VENCIDO_SIN_EMBARQUE,
  validacionApi,
  type AsignacionTarjeta,
  type ValidacionGuardada,
} from "./tarjetas";
import { avisosEmbarque, avisosPaquete, avisosViaje, type AsignacionParaAviso } from "./avisos";
import type { AhoraLima } from "./fechas";
import { hitosDeEmbarque, proximoHitoEmbarque, reprogramacionesTotal, tieneHitoVencido, type ResumenHito } from "./hitos";
import type {
  EditarEmbarque,
  EditarViaje,
  AsignarViaje,
  CambiarEstado,
  CambiarFechas,
  EmbarquesQuery,
  GuardarEmbarque,
  GuardarPaquete,
  GuardarViaje,
  HistorialQuery,
  ImportarAgrupadores,
  IngresoPaquete,
  MoverOc,
  Partir,
  SinAsignarQuery,
  ValidarEmbarque,
  ViajeActivoCuerpo,
  ViajesQuery,
} from "./esquemas";
import { deduplicarComprasViaje } from "./esquemas";
import type { CerrarLlegadas, DeshacerCierre, ReprogramarLlegada } from "./llegadas-esquemas";
import {
  cambioReprogramarEmbarque,
  cierresDelDetalle,
  estadoTrasCerrar,
  fechaFijadaPaquete,
  huellaReprogramarCompra,
  listaMeses,
  llegadasVencidas,
  vencidoSinEmbarque,
  partesReprogramarCompra,
  partesPreviaOc,
  planCerrar,
  primerDiaAbierto,
  recortarCierres,
  rotuloCompra,
  rotuloEmbarque,
  rotuloPaquete,
  sigueVencidaTras,
  bloqueoDeCierre,
  totalesDe as totalesLlegadas,
  type AsignacionLlegada,
  type CompraLlegada,
  type EmbarqueLlegada,
  type EntradaLlegadas,
  type LlegadaCompra,
  type LlegadaEmbarque,
  type ParteSueltaLlegada,
} from "./llegadas";
import { puertosHabituales } from "./puertos";
import { accionAdmitidaPorTipo, validarGuardarEmbarqueFechas } from "./estados";
import {
  argsImportarAgrupadores,
  evaluarAgrupadoresDeFilaCompra,
  loteVacio,
  previsualizarImportacionAgrupadores,
  reporteAplicado,
  type CatalogoAgrupadoresCompra,
  type EstadoImportacionAgrupadores,
  type PerfilConCorreo,
} from "./importar";
import {
  cambiaAlgunMes,
  clasificarAsignacion,
  pendientesPorParte,
  mesDeDestino,
  mesSiguiente,
  periodoLlegada,
  planCambiarFechas,
  planMoverSueltas,
  planIngresoPaquete,
  type EntradaCambiarFechas,
  planificarMovimiento,
  puedeReintentar,
  type ResultadoPlanFechas,
  type ResultadoPlanMovimiento,
  type ContextoMovimiento,
  type PendienteAsignacion,
  type PendienteSuelta,
  type PendientesPorParte,
  type PlanAplicable,
  type SolicitudMovimiento,
} from "./movimiento";
import { planMoverOc, planPartir, type ResultadoPartir } from "./mover-partir";
import { puedeAgrupador } from "./permisos";
import { esAsignable, esMio, responsableEfectivo, type ResponsableCalculado } from "./responsable";
import {
  ESTADO_HTTP_ERROR_AGRUPADOR,
  MENSAJE_ERROR_AGRUPADOR,
  TEXTO_FECHA_COMPRA_POSTERIOR,
  type AsignableApi,
  type AsignacionApi,
  type AvisoDetalleApi,
  type CierrePaqueteApi,
  type CodigoErrorAgrupador,
  type CompraDeViajeApi,
  type CierreApi,
  type CompraSinViajeApi,
  type CostoPorMonedaApi,
  type EmbarqueApi,
  type EmbarqueDetalleApi,
  type EmbarqueVacioApi,
  type EntregaSinEmbarqueApi,
  type EventoAgrupadorApi,
  type GrupoLlegadaApi,
  type IngresoEmbarqueApi,
  type LlegadasApi,
  type OpcionesAgrupadoresApi,
  type PaqueteApi,
  type PersonaFechaApi,
  type PlanFechasApi,
  type PlanMovimientoApi,
  type ReporteImportacionAgrupadoresApi,
  type RespuestaAsignarViajeApi,
  type RespuestaCerrarLlegadasApi,
  type RespuestaDeshacerCierreApi,
  type RespuestaReprogramarLlegadaApi,
  type ResumenLlegadasApi,
  type RespuestaEmbarquesApi,
  type RespuestaMovimientoApi,
  type RespuestaPartirApi,
  type VistaMoverOcApi,
  type VistaPartirApi,
  type RespuestaViajesApi,
  type SinAgrupadorApi,
  type ValidacionHistorialApi,
  type ViajeApi,
  type ViajeDetalleApi,
  type VistaCerrarLlegadasApi,
  type VistaReprogramarCompraApi,
  type AgrupadorImportacionCompraApi,
} from "./tipos-api";
import {
  AVISOS_AGRUPADOR,
  DIAS_CIERRES_RECIENTES,
  ESTADOS_EMBARQUE,
  ESTADOS_PAQUETE,
  ESTADOS_VIAJE,
  FINES_VALIDACION,
  HITOS_CONFIRMABLES,
  ID_AGRUPADOR_NUEVO,
  MAX_CIERRES_RECIENTES,
  MAX_VALIDACIONES_HISTORIAL,
  TIPOS_CIERRE,
  TIPOS_EMBARQUE,
  type ActorAgrupador,
  type CausaFecha,
  type MotivoFuncionAgrupador,
  type EmbarqueRegistro,
  type EstadoEmbarque,
  type PaqueteRegistro,
  type RecepcionEmbarque,
  type TipoAgrupador,
  type ViajeRegistro,
  type AsignacionRegistro,
} from "./tipos";
import { VIAJE_ACTIVO_SIN_VIAJE, VIAJE_ACTIVO_TODOS, validarViajeActivo } from "./viaje-activo";

/**
 * Servicio de los agrupadores de compras (solo servidor; ficha 08b, §2.9, §3 y §5). Lee con `consultas.ts`, arma las respuestas de la API
 * con las funciones puras de este directorio y escribe SOLO con las funciones `rpc` de `0032` (una transacción por llamada). Las reglas
 * de negocio viven en `movimiento.ts`, `estados.ts`, `responsable.ts`, `avisos.ts` e `importar.ts`; aquí solo se orquestan: leer lo
 * necesario, llamar a la regla pura, llamar a la función de la base y traducir el resultado (`{ ok: false, motivo }`) al `404`/`409` de la
 * API. La base vuelve a comprobarlo todo bajo candado y es la última barrera.
 *
 * NO importa nada de `src/lib/flujo/` (los agrupadores no dependen del flujo): lo que necesita de compras (`k'`, nombres del catálogo)
 * lo toma de `src/lib/compras/servicio.ts`.
 */

// ─── Quién llama ───

export type UsuarioAgrupadores = UsuarioCompras;

export const actorDe = (u: UsuarioAgrupadores): ActorAgrupador => ({ perfil_id: u.id, nombre: u.nombre });

/** El usuario del guard como lo piden las funciones de este servicio (sin nombre, firma con el correo). */
export const usuarioDe = (perfil: { id: string; nombre: string | null; email: string }, rol: UsuarioAgrupadores["rol"]): UsuarioAgrupadores => ({ id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol });

// ─── Respuestas de error ───

/** Motivos que la base añadió a los de la ficha (validaciones que zod ya hace antes; si llegan, son `400`). */
const MOTIVOS_DE_VALIDACION: Readonly<Record<string, string>> = {
  fecha_requerida: "Falta una fecha obligatoria.",
  fin_antes_de_inicio: "La fecha de fin no puede ser anterior a la de inicio.",
};

/** Motivos en que el detalle del plan puro («Solo hay 120 u sin asignar en esta entrega.») ayuda a la persona. */
const MOTIVOS_CON_DETALLE: ReadonlySet<string> = new Set(["excede_entrega", "max_entregas", "reparto_sin_vector", "compra_no_asignable", "saldo_cerrado", "sin_pendientes", "sin_vencido", "sigue_vencida", "no_vencida"]);
/**
 * Motivos cuyo detalle ya es el mensaje completo (nombra la compra y dice qué hacer): reemplaza al texto general en vez de sumarse. 08o:
 * `sin_oc_vencido` (la frase por etapa de cada compra sin OC emitida vencida, más la de Partir ingreso o la de la fecha de compra).
 */
const MOTIVOS_DETALLE_COMPLETO: ReadonlySet<string> = new Set(["fecha_compra_posterior", "sin_oc_vencido"]);

const esCodigoConocido = (m: string): m is CodigoErrorAgrupador => Object.hasOwn(ESTADO_HTTP_ERROR_AGRUPADOR, m);

/**
 * El motivo de una función de escritura (o de un plan puro) como respuesta HTTP: `404` o `409` con el mismo código y texto en castellano.
 * `detalleCompleto` (08m, R-24): el rechazo del plan puro marcó su `detalle` como el mensaje entero (nombra la OC y dice qué hacer); se usa
 * en vez del texto general, sea cual sea el motivo. Los rechazos de antes no lo marcan y sus mensajes no cambian.
 */
export function respuestaDeMotivo(motivo: unknown, detalle?: string, detalleCompleto?: boolean): NextResponse {
  const m = typeof motivo === "string" ? motivo : "";
  const codigo = m === "clave_existente" ? "vuelve_a_previsualizar" : m;
  if (esCodigoConocido(codigo)) {
    const base = MENSAJE_ERROR_AGRUPADOR[codigo];
    const mensaje = detalle && (detalleCompleto === true || MOTIVOS_DETALLE_COMPLETO.has(codigo)) ? detalle : detalle && MOTIVOS_CON_DETALLE.has(codigo) ? `${base} ${detalle}` : base;
    return errorConCodigo(mensaje, ESTADO_HTTP_ERROR_AGRUPADOR[codigo], codigo);
  }
  if (Object.hasOwn(MOTIVOS_DE_VALIDACION, m)) return errorConCodigo(MOTIVOS_DE_VALIDACION[m], 400, m);
  console.error("agrupadores: motivo desconocido de una función de la base:", m);
  return errorConCodigo("No se pudo completar la operación. Inténtalo de nuevo.", 500, "error_interno");
}

const fallaMotivo = (motivo: unknown, detalle?: string, detalleCompleto?: boolean): Salida<never> => falla(respuestaDeMotivo(motivo, detalle, detalleCompleto));

const esRegistro = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/**
 * Un error de Postgres al llamar a una función de agrupadores. `40P01` (interbloqueo) y `55P03` (el candado no llegó a tiempo) no
 * escribieron nada: `409 conflicto_reintentar`, para que la pantalla reenvíe la misma petición. El resto, a `traducirErrorDb`.
 */
function fallaErrorRpc(e: Parameters<typeof fallaDb>[0], contexto: string): Salida<never> {
  if (e.code === "40P01" || e.code === "55P03") return fallaMensaje("Otra persona estaba cambiando lo mismo. Vuelve a intentarlo.", 409, "conflicto_reintentar");
  return fallaDb(e, contexto);
}

/**
 * Lo que dice una función de la base: `ok` con sus datos, o el `motivo` traducido. Un error de Postgres (incluido `AG002`, el fallo de
 * invariante que delata un plan mal armado) se traduce con `traducirErrorDb` y acaba en `500`: se ve, no se oculta como un `409`.
 */
function leerRpc(r: RespuestaRpc, contexto: string): Salida<Record<string, unknown>> {
  if (r.error) return fallaErrorRpc(r.error, contexto);
  if (!esRegistro(r.data) || typeof r.data.ok !== "boolean") {
    console.error(`${contexto}: respuesta inesperada de la función de la base`);
    return fallaMensaje("No se pudo completar la operación. Inténtalo de nuevo.", 500, "error_interno");
  }
  if (!r.data.ok) return fallaMotivo(r.data.motivo);
  return listo(r.data);
}

const noEncontrado = (): Salida<never> => fallaMotivo("no_encontrado");

// ─── Utilidades ───

const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function elegir<T extends string>(permitidos: readonly T[], valor: unknown, defecto: T): T {
  return typeof valor === "string" && (permitidos as readonly string[]).includes(valor) ? (valor as T) : defecto;
}

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es");
const contiene = (texto: string, q: string) => sinAcentos(texto).includes(sinAcentos(q.trim()));
const costoCero = (): CostoPorMonedaApi => ({ PEN: 0, USD: 0 });
const redondear = (n: number) => Math.round(n * 100) / 100;

function agrupar<T>(items: readonly T[], clave: (t: T) => string | null): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = clave(it);
    if (k === null) continue;
    const l = m.get(k);
    if (l) l.push(it);
    else m.set(k, [it]);
  }
  return m;
}

// ─── El mundo: filas de la base → registros que usan las funciones puras ───

type Mundo = {
  viajes: ViajeRegistro[];
  embarques: EmbarqueRegistro[];
  paquetes: PaqueteRegistro[];
  asignaciones: AsignacionRegistro[];
  compras: CompraRegistro[];
  lineas: LineaRegistro[];
  entregas: EntregaRegistro[];
  recepciones: RecepcionRegistro[];
  /** Unidades de recepciones vinculadas a cada asignación (`compra_linea_recepciones.asignacion_id`); solo las asignaciones con alguna. */
  recepciones_vinculadas: ReadonlyMap<string, number>;
  perfiles: PerfilConCorreo[];
  /** `compras.viaje_id` por compra. */
  viaje_de_compra: Record<string, string | null>;
  viajeDb: ReadonlyMap<string, ViajeDb>;
  embarqueDb: ReadonlyMap<string, EmbarqueDb>;
  /** `proveedores.puerto_embarque` (puerto habitual, 08c) por proveedor leído; sin entrada o nulo si no tiene. */
  puerto_de_proveedor: ReadonlyMap<string, string | null>;
};

const numeroONulo = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

/** Suma las unidades recibidas vinculadas a cada asignación; la vista previa y el plan puro las usan para `*_con_recepciones` (como la función SQL al aplicar). */
function vinculadasPorAsignacion(recepciones: readonly { asignacion_id: string | null; unidades: number }[]): ReadonlyMap<string, number> {
  const m = new Map<string, number>();
  for (const r of recepciones) if (r.asignacion_id) m.set(r.asignacion_id, (m.get(r.asignacion_id) ?? 0) + r.unidades);
  return m;
}

function alcanceDe(v: unknown): LineaRegistro["alcance"] {
  const o = esRegistro(v) ? v : {};
  const ids = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : []);
  const salida: LineaRegistro["alcance"] = {};
  if (Array.isArray(o.generos)) salida.generos = ids(o.generos);
  if (Array.isArray(o.mundos)) salida.mundos = ids(o.mundos);
  if (Array.isArray(o.lineas)) salida.lineas = ids(o.lineas);
  return salida;
}

function armarMundo(db: MundoDb): Mundo {
  const proveedor = new Map(db.proveedores.map((p) => [p.id, p.nombre]));
  return {
    viajes: db.viajes.map((v) => ({
      id: v.id,
      codigo: v.codigo,
      nombre: v.nombre,
      destino: v.destino,
      fecha_inicio: v.fecha_inicio,
      fecha_fin: v.fecha_fin,
      responsable_id: v.responsable_id,
      estado: elegir(ESTADOS_VIAJE, v.estado, "abierto"),
      nota: v.nota,
      revision: v.revision,
    })),
    embarques: db.embarques.map((e) => ({
      id: e.id,
      codigo: e.codigo,
      nombre: e.nombre,
      tipo: elegir(TIPOS_EMBARQUE, e.tipo, "importacion"),
      viaje_id: e.viaje_id,
      responsable_id: e.responsable_id,
      referencia_logistica: e.referencia_logistica,
      puerto_embarque: e.puerto_embarque,
      fecha_salida_estimada: e.fecha_salida_estimada,
      fecha_puerto_estimada: e.fecha_puerto_estimada ?? null,
      fecha_llegada_estimada: e.fecha_llegada_estimada,
      fecha_inicio_operativo_estimada: e.fecha_inicio_operativo_estimada ?? null,
      hora_inicio_operativo: e.hora_inicio_operativo?.slice(0, 5) ?? null,
      fecha_ingreso_estimada: e.fecha_ingreso_estimada ?? null,
      fecha_llegada_real: e.fecha_llegada_real,
      // La misma regla que la columna generada `periodo_llegada` (revisión B2; desde la 0038 lee el ingreso al stock).
      periodo_llegada: periodoLlegada(e.fecha_llegada_real, e.fecha_ingreso_estimada, e.fecha_llegada_estimada),
      hito_confirmado: HITOS_CONFIRMABLES.find((h) => h === e.hito_confirmado) ?? null,
      origen: e.origen ?? null,
      estado: elegir(ESTADOS_EMBARQUE, e.estado, "planificado"),
      nota: e.nota,
      revision: e.revision,
    })),
    paquetes: db.paquetes.map((p) => ({ id: p.id, embarque_id: p.embarque_id, codigo: p.codigo, nombre: p.nombre, responsable_id: p.responsable_id, estado: elegir(ESTADOS_PAQUETE, p.estado, "abierto"), nota: p.nota, fecha_ingreso_estimada: p.fecha_ingreso_estimada ?? null, periodo_ingreso: p.periodo_ingreso ? mesDe(p.periodo_ingreso) : null })),
    asignaciones: db.asignaciones.map((a) => ({ id: a.id, entrega_id: a.entrega_id, embarque_id: a.embarque_id, paquete_id: a.paquete_id, unidades: a.unidades })),
    compras: db.compras.map((c) => ({
      id: c.id,
      numero: c.numero,
      proveedor_id: c.proveedor_id,
      proveedor_nombre: proveedor.get(c.proveedor_id) ?? "—",
      origen: elegir(ORIGENES_COMPRA, c.origen, "comprador"),
      estado: elegir(ESTADOS_COMPRA, c.estado, "confirmada"),
      fecha_compra: c.fecha_compra.slice(0, 10),
      moneda: elegir(MONEDAS, c.moneda, "PEN"),
      cancelada_at: c.cancelada_at,
      revision: c.revision,
      numero_oc: c.numero_oc ?? null,
      // 08o: la etapa (las tarjetas y «Por cerrar» nombran la de las compras sin OC emitida); ausente en la fila = se deriva del estado.
      etapa: c.etapa ?? null,
    })),
    lineas: db.lineas.map((l) => ({
      id: l.id,
      compra_id: l.compra_id,
      tipo: elegir(TIPOS_LINEA, l.tipo, "especifica"),
      genero_mundo_linea_id: l.genero_mundo_linea_id,
      equivalencia_id: l.equivalencia_id,
      marca_id: l.marca_id,
      agrupacion_marca_id: l.agrupacion_marca_id,
      tallas: elegir(TALLAS_COMPRA, l.tallas, "ambas"),
      unidades: l.unidades,
      unidades_recibidas: l.unidades_recibidas,
      unidades_canceladas: l.unidades_canceladas,
      costo_unitario: numeroONulo(l.costo_unitario),
      destino: elegir(DESTINOS_COMPRA, l.destino, "cd"),
      tienda_id: l.tienda_id,
      alcance: alcanceDe(l.alcance),
      activo: l.activo,
    })),
    entregas: db.entregas.map((e) => ({ id: e.id, linea_id: e.linea_id, periodo: mesDe(e.periodo), unidades: e.unidades, origen: elegir(ORIGENES_ENTREGA, e.origen, "manual") })),
    recepciones: db.recepciones.map((r) => ({
      id: r.id,
      linea_id: r.linea_id,
      recibida_periodo: mesDe(r.recibida_periodo),
      unidades: r.unidades,
      fecha_recepcion: r.fecha_recepcion,
      origen: elegir(ORIGENES_RECEPCION, r.origen, "manual"),
      // 08e: recepción dirigida (cierres); `?? null` para los mundos que se arman sin esas columnas.
      entrega_id: r.entrega_id ?? null,
      asignacion_id: r.asignacion_id ?? null,
      cierre_id: r.cierre_id ?? null,
    })),
    recepciones_vinculadas: vinculadasPorAsignacion(db.recepciones),
    perfiles: db.perfiles.map((p) => ({ id: p.id, nombre: p.nombre ?? p.email, rol: normalizarRol(p.rol), activo: p.activo, email: p.email })),
    viaje_de_compra: Object.fromEntries(db.compras.map((c) => [c.id, c.viaje_id])),
    viajeDb: new Map(db.viajes.map((v) => [v.id, v])),
    embarqueDb: new Map(db.embarques.map((e) => [e.id, e])),
    puerto_de_proveedor: new Map(db.proveedores.map((p) => [p.id, p.puerto_embarque ?? null])),
  };
}

/** Índices del mundo, armados una vez por petición. */
type Ix = {
  m: Mundo;
  viaje: Map<string, ViajeRegistro>;
  embarque: Map<string, EmbarqueRegistro>;
  paquete: Map<string, PaqueteRegistro>;
  compra: Map<string, CompraRegistro>;
  linea: Map<string, LineaRegistro>;
  entrega: Map<string, EntregaRegistro>;
  perfil: Map<string, PerfilConCorreo>;
  /** Nombre de cada proveedor que aparece en una compra. */
  proveedor: Map<string, string>;
  asigDeEmbarque: Map<string, AsignacionRegistro[]>;
  asigDeEntrega: Map<string, AsignacionRegistro[]>;
  entregasDeLinea: Map<string, EntregaRegistro[]>;
  lineasDeCompra: Map<string, LineaRegistro[]>;
  pend: Map<string, PendienteAsignacion>;
  /** 08e: pendiente de la parte suelta (sin embarque) de cada entrega (`pendientesPorParte`). */
  pendSuelta: Map<string, PendienteSuelta>;
  /** 08e: unidades de recepciones dirigidas a la parte suelta de cada entrega (cierres de compras sin embarque); solo las que tienen. */
  cerradoSuelto: Map<string, number>;
  hoy: string;
  /** `agrupador_hitos_resumen` por embarque (08b-1b): vacío salvo que la lectura lo pida (`cargarResumenes`). */
  resumenes: Map<string, ResumenHito[]>;
  /**
   * Lo que piden las tarjetas de 08f (`ingreso` y `validacion` de cada `EmbarqueApi`): nombres del catálogo (marca o agrupación), `k'` y las
   * validaciones abiertas por embarque. Vacío salvo que la lectura lo cargue (`conTarjetas`); toda lectura que devuelve un `EmbarqueApi` lo carga.
   */
  tarjetas: Tarjetas;
};

type Tarjetas = { nombres: NombresCatalogo | null; k_prima: Mes | null; validaciones: ReadonlyMap<string, ValidacionGuardada> };

const TARJETAS_VACIAS: Tarjetas = { nombres: null, k_prima: null, validaciones: new Map() };

function indexar(m: Mundo, hoy: string): Ix {
  const ix: Ix = {
    m,
    viaje: new Map(m.viajes.map((x) => [x.id, x])),
    embarque: new Map(m.embarques.map((x) => [x.id, x])),
    paquete: new Map(m.paquetes.map((x) => [x.id, x])),
    compra: new Map(m.compras.map((x) => [x.id, x])),
    linea: new Map(m.lineas.map((x) => [x.id, x])),
    entrega: new Map(m.entregas.map((x) => [x.id, x])),
    perfil: new Map(m.perfiles.map((x) => [x.id, x])),
    proveedor: new Map(m.compras.map((c) => [c.proveedor_id, c.proveedor_nombre])),
    asigDeEmbarque: agrupar(m.asignaciones, (a) => a.embarque_id),
    asigDeEntrega: agrupar(m.asignaciones, (a) => a.entrega_id),
    entregasDeLinea: agrupar(m.entregas, (e) => e.linea_id),
    lineasDeCompra: agrupar(m.lineas, (l) => l.compra_id),
    pend: new Map(),
    pendSuelta: new Map(),
    cerradoSuelto: new Map(),
    hoy,
    resumenes: new Map(),
    tarjetas: TARJETAS_VACIAS,
  };
  const p = pendientesDe(ix);
  ix.pend = p.asignaciones;
  ix.pendSuelta = p.sueltas;
  for (const r of m.recepciones) if (r.entrega_id && !r.asignacion_id) ix.cerradoSuelto.set(r.entrega_id, (ix.cerradoSuelto.get(r.entrega_id) ?? 0) + r.unidades);
  return ix;
}

/**
 * Lee `agrupador_hitos_resumen` de los embarques del mundo (fecha original, reprogramaciones y última causa de cada hito; 08b-1b §2.9) y lo
 * deja en el índice. Solo lo piden las lecturas que muestran hitos (lista, detalle y viaje), no los planes de movimiento.
 */
async function cargarResumenes(d: Db, ix: Ix, embarqueIds: readonly string[] = ix.m.embarques.map((e) => e.id)): Promise<Salida<null>> {
  const r = await leerResumenHitos(d, embarqueIds);
  if (r.error) return fallaDb(r.error, "agrupadores: leer el resumen de hitos");
  for (const f of r.data) {
    const fila: ResumenHito = { hito: f.hito as ResumenHito["hito"], paquete_id: f.paquete_id, fecha_original: f.fecha_original, reprogramaciones: Number(f.reprogramaciones), ultima_causa: f.ultima_causa };
    const l = ix.resumenes.get(f.embarque_id);
    if (l) l.push(fila);
    else ix.resumenes.set(f.embarque_id, [fila]);
  }
  return listo(null);
}

/** Una fila de `compra_embarque_validaciones` como la usa `tarjetas.ts`. */
const validacionGuardada = (v: ValidacionEmbarqueDb): ValidacionGuardada => ({
  id: v.id,
  created_at: v.created_at,
  validado_por_id: v.validado_por_id,
  validado_por_nombre: v.validado_por_nombre,
  validado_revision: v.validado_revision,
  validado_huella: v.validado_huella,
  unidades_por_ingresar: v.unidades_por_ingresar,
  nota: v.nota,
});

/**
 * Deja en el índice lo que piden las tarjetas (08f): nombres, `k'` y las validaciones abiertas ya leídas. No lee: quien llama hace las
 * lecturas en paralelo (un número fijo, sin importar cuántos embarques haya; R-12).
 */
function conTarjetas(ix: Ix, nombres: NombresCatalogo, kPrima: Mes | null, abiertas: readonly ValidacionEmbarqueDb[]): void {
  ix.tarjetas = { nombres, k_prima: kPrima, validaciones: new Map(abiertas.map((v) => [v.embarque_id, validacionGuardada(v)])) };
}

/** `resumen` guardado (jsonb `[{ mes, unidades }]`) sin confiar en su forma. */
function resumenDeValidacion(x: Json): { mes: Mes; unidades: number }[] {
  if (!Array.isArray(x)) return [];
  const lista: unknown[] = x;
  return lista.filter(esRegistro).map((m) => ({ mes: String(m.mes ?? ""), unidades: Number(m.unidades ?? 0) }));
}

function validacionHistorialApi(v: ValidacionEmbarqueDb): ValidacionHistorialApi {
  const fin = FINES_VALIDACION.find((f) => f === v.fin) ?? null;
  return {
    id: v.id,
    validado_at: v.created_at,
    por: { perfil_id: v.validado_por_id, nombre: v.validado_por_nombre },
    revision: v.validado_revision,
    unidades: v.unidades_por_ingresar,
    resumen: resumenDeValidacion(v.resumen),
    nota: v.nota,
    fin,
    fin_at: v.fin_at,
    fin_por: v.fin_at === null ? null : { perfil_id: v.fin_por_id, nombre: v.fin_por_nombre },
  };
}

/**
 * Pendiente de cada asignación y de la parte suelta de cada entrega (08e: `pendientesPorParte`, exacto con las recepciones dirigidas de los
 * cierres y estimado con el FIFO de M8 para las heredadas). Recorrer todas las líneas contra TODAS las recepciones sería cuadrático, así que se
 * llama línea a línea con un contexto mínimo (la línea, su compra, sus entregas, recepciones y asignaciones, y los embarques y paquetes para
 * ordenar). Entran las líneas con alguna asignación y las de compras en borrador o confirmadas (su parte suelta es lo que «Por cerrar» ve).
 */
function pendientesDe(ix: Ix): PendientesPorParte {
  const asignaciones = new Map<string, PendienteAsignacion>();
  const sueltas = new Map<string, PendienteSuelta>();
  const recepcionesDeLinea = agrupar(ix.m.recepciones, (r) => r.linea_id);
  const lineas = new Set<string>();
  for (const a of ix.m.asignaciones) {
    const linea = ix.entrega.get(a.entrega_id)?.linea_id;
    if (linea) lineas.add(linea);
  }
  for (const l of ix.m.lineas) {
    const estado = ix.compra.get(l.compra_id)?.estado;
    if (estado === "borrador" || estado === "confirmada") lineas.add(l.id);
  }
  for (const lineaId of lineas) {
    const linea = ix.linea.get(lineaId);
    const compra = linea ? ix.compra.get(linea.compra_id) : undefined;
    if (!linea || !compra) continue;
    const entregas = ix.entregasDeLinea.get(lineaId) ?? [];
    const asigs = entregas.flatMap((e) => ix.asigDeEntrega.get(e.id) ?? []);
    const ctx: ContextoMovimiento = {
      k_prima: null,
      viajes: [],
      embarques: ix.m.embarques,
      paquetes: ix.m.paquetes,
      asignaciones: asigs,
      compras: [compra],
      lineas: [linea],
      entregas,
      repartos: [],
      recepciones: recepcionesDeLinea.get(lineaId) ?? [],
      viaje_de_compra: {},
      repartos_por_id: new Map(),
      nodos: new Map(),
    };
    const p = pendientesPorParte(ctx);
    for (const [id, x] of p.asignaciones) asignaciones.set(id, x);
    for (const [id, x] of p.sueltas) sueltas.set(id, x);
  }
  return { asignaciones, sueltas };
}

// ─── Armar los objetos de la API ───

const persona = (nombre: string | null, at: string): PersonaFechaApi => ({ nombre, at });

function etiquetaDeLinea(l: LineaRegistro, n: NombresCatalogo): string {
  if (l.tipo === "especifica") {
    const base = (l.genero_mundo_linea_id ? n.nodos.get(l.genero_mundo_linea_id)?.linea : undefined) ?? "Línea";
    const marca = l.marca_id ? n.marcas.get(l.marca_id) : l.agrupacion_marca_id ? n.agrupaciones.get(l.agrupacion_marca_id) : undefined;
    return marca ? `${base} · ${marca}` : base;
  }
  const marca = l.marca_id ? n.marcas.get(l.marca_id) : undefined;
  return marca ? `Lote ${marca}` : "Lote";
}

function lineaApi(l: LineaRegistro, compra: CompraRegistro, n: NombresCatalogo): AsignacionApi["linea"] {
  return {
    id: l.id,
    tipo: l.tipo,
    gml: l.tipo === "especifica" ? rutaLegible(n, l.genero_mundo_linea_id, l.equivalencia_id) : null,
    marca: l.marca_id ? (n.marcas.get(l.marca_id) ?? null) : null,
    agrupacion_marca: l.agrupacion_marca_id ? (n.agrupaciones.get(l.agrupacion_marca_id) ?? null) : null,
    tallas: l.tallas,
    costo_unitario: l.costo_unitario,
    moneda: compra.moneda,
  };
}

function compraApi(ix: Ix, c: CompraRegistro): AsignacionApi["compra"] {
  return { id: c.id, numero: c.numero, numero_oc: c.numero_oc ?? null, revision: c.revision, estado: c.estado, proveedor: { id: c.proveedor_id, nombre: c.proveedor_nombre }, viaje_id: ix.m.viaje_de_compra[c.id] ?? null, fecha_compra: c.fecha_compra };
}

function asignacionApi(ix: Ix, a: AsignacionRegistro, n: NombresCatalogo): AsignacionApi | null {
  const entrega = ix.entrega.get(a.entrega_id);
  const linea = entrega ? ix.linea.get(entrega.linea_id) : undefined;
  const compra = linea ? ix.compra.get(linea.compra_id) : undefined;
  if (!entrega || !linea || !compra) return null;
  const clase = clasificarAsignacion(compra, linea);
  const p = ix.pend.get(a.id);
  return {
    id: a.id,
    entrega_id: a.entrega_id,
    periodo: entrega.periodo,
    paquete_id: a.paquete_id,
    unidades: a.unidades,
    recibidas: p?.recibidas ?? 0,
    // 08e: lo recibido es exacto si todo vino de recepciones dirigidas (cierres); estimado si algo es heredado (FIFO).
    recibidas_estimadas: !(p !== undefined && p.recibidas > 0 && !p.estimada),
    pendiente: clase.historica ? 0 : (p?.pendiente ?? a.unidades),
    historica: clase.historica,
    compra: compraApi(ix, compra),
    linea: lineaApi(linea, compra, n),
  };
}

type TotalesAsignaciones = { compras: Set<string>; lineas: Set<string>; unidades: number; recibidas: number; pendientes: number; historicas: number; costo: CostoPorMonedaApi; proveedores: Set<string> };

function totalesDe(ix: Ix, asignaciones: readonly AsignacionRegistro[]): TotalesAsignaciones {
  const t: TotalesAsignaciones = { compras: new Set(), lineas: new Set(), unidades: 0, recibidas: 0, pendientes: 0, historicas: 0, costo: costoCero(), proveedores: new Set() };
  for (const a of asignaciones) {
    const entrega = ix.entrega.get(a.entrega_id);
    const linea = entrega ? ix.linea.get(entrega.linea_id) : undefined;
    const compra = linea ? ix.compra.get(linea.compra_id) : undefined;
    if (!linea || !compra) continue;
    t.proveedores.add(compra.proveedor_id);
    if (clasificarAsignacion(compra, linea).historica) {
      t.historicas += a.unidades;
      continue;
    }
    const p = ix.pend.get(a.id);
    t.compras.add(compra.id);
    t.lineas.add(linea.id);
    t.unidades += a.unidades;
    t.recibidas += p?.recibidas ?? 0;
    t.pendientes += p?.pendiente ?? a.unidades;
    t.costo[compra.moneda] += a.unidades * (linea.costo_unitario ?? 0);
  }
  t.costo = { PEN: redondear(t.costo.PEN), USD: redondear(t.costo.USD) };
  return t;
}

function paraAviso(ix: Ix, asignaciones: readonly AsignacionRegistro[]): AsignacionParaAviso[] {
  const salida: AsignacionParaAviso[] = [];
  for (const a of asignaciones) {
    const entrega = ix.entrega.get(a.entrega_id);
    const linea = entrega ? ix.linea.get(entrega.linea_id) : undefined;
    const compra = linea ? ix.compra.get(linea.compra_id) : undefined;
    if (!entrega || !linea || !compra) continue;
    const clase = clasificarAsignacion(compra, linea);
    const e = ix.embarque.get(a.embarque_id);
    salida.push({
      periodo: entrega.periodo,
      historica: clase.historica,
      linea_recibida: clase.linea_recibida,
      paquete_id: a.paquete_id,
      // 08b-1b §2.4 bis: el mes de destino de la asignación (el de su paquete si tiene ingreso propio; si no, el del embarque).
      ...(e ? { periodo_destino: mesDeDestino(e, a.paquete_id ? ix.paquete.get(a.paquete_id) : null) } : {}),
    });
  }
  return salida;
}

function responsableDeEmbarque(ix: Ix, e: EmbarqueRegistro): ResponsableCalculado {
  const viaje = e.viaje_id ? ix.viaje.get(e.viaje_id) : undefined;
  return responsableEfectivo({ propio: e.responsable_id, viaje: viaje?.responsable_id ?? null }, ix.m.perfiles);
}

function recepcionDe(t: Pick<TotalesAsignaciones, "unidades" | "recibidas" | "pendientes">): RecepcionEmbarque {
  if (t.unidades === 0) return "vacio";
  if (t.recibidas === 0) return "sin_recibir";
  return t.pendientes === 0 ? "completa" : "parcial";
}

function paqueteApi(ix: Ix, p: PaqueteRegistro, e: EmbarqueRegistro, cierre: CierrePaqueteApi | null): PaqueteApi {
  const asigs = (ix.asigDeEmbarque.get(e.id) ?? []).filter((a) => a.paquete_id === p.id);
  const t = totalesDe(ix, asigs);
  const viaje = e.viaje_id ? ix.viaje.get(e.viaje_id) : undefined;
  const responsable = responsableEfectivo({ propio: p.responsable_id, embarque: e.responsable_id, viaje: viaje?.responsable_id ?? null }, ix.m.perfiles);
  // Lotes al barrer con asignaciones activas en el paquete (una línea cuenta una vez).
  const lotes = new Set<string>();
  for (const a of asigs) {
    const linea = ix.entrega.get(a.entrega_id) ? ix.linea.get(ix.entrega.get(a.entrega_id)?.linea_id ?? "") : undefined;
    const compra = linea ? ix.compra.get(linea.compra_id) : undefined;
    if (linea && compra && linea.tipo !== "especifica" && !clasificarAsignacion(compra, linea).historica) lotes.add(linea.id);
  }
  return {
    id: p.id,
    embarque_id: p.embarque_id,
    codigo: p.codigo,
    nombre: p.nombre,
    estado: p.estado,
    nota: p.nota,
    fecha_ingreso: p.fecha_ingreso_estimada,
    periodo_ingreso: p.periodo_ingreso,
    ingreso_propio: p.fecha_ingreso_estimada !== null,
    lotes_al_barrer: lotes.size,
    responsable_efectivo: responsable.efectivo,
    totales: { asignaciones: asigs.length, compras: t.compras.size, lineas: t.lineas.size, unidades: t.unidades, recibidas: t.recibidas, pendientes: t.pendientes, historicas: t.historicas },
    avisos: avisosPaquete({ paquete: p, embarque: e, responsable, asignaciones: paraAviso(ix, asigs) }),
    cierre,
  };
}

/** La etiqueta de marca de la tarjeta: `agrupacion_marca ?? marca ?? "Sin marca"` (sin nombres leídos, «Sin marca»). */
function marcaDeTarjeta(l: LineaRegistro, n: NombresCatalogo | null): string {
  const agrupacion = l.agrupacion_marca_id ? n?.agrupaciones.get(l.agrupacion_marca_id) : undefined;
  const marca = l.marca_id ? n?.marcas.get(l.marca_id) : undefined;
  return agrupacion ?? marca ?? SIN_MARCA;
}

/** Las asignaciones de un embarque como las pide `tarjetas.ts` (pendiente FIFO, histórica, mes de destino, paquete, compra y marca). */
function asignacionesTarjeta(ix: Ix, e: EmbarqueRegistro): AsignacionTarjeta[] {
  const salida: AsignacionTarjeta[] = [];
  for (const a of ix.asigDeEmbarque.get(e.id) ?? []) {
    const entrega = ix.entrega.get(a.entrega_id);
    const linea = entrega ? ix.linea.get(entrega.linea_id) : undefined;
    const compra = linea ? ix.compra.get(linea.compra_id) : undefined;
    if (!linea || !compra) continue;
    const historica = clasificarAsignacion(compra, linea).historica;
    const paquete = a.paquete_id ? ix.paquete.get(a.paquete_id) : undefined;
    salida.push({
      id: a.id,
      unidades: a.unidades,
      pendiente: historica ? 0 : (ix.pend.get(a.id)?.pendiente ?? a.unidades),
      historica,
      mes: mesDeDestino(e, paquete),
      paquete: paquete ? { id: paquete.id, codigo: paquete.codigo, ingreso_propio: paquete.periodo_ingreso !== null } : null,
      compra: { id: compra.id, estado: compra.estado, revision: compra.revision, numero: compra.numero, numero_oc: compra.numero_oc ?? null, etapa: etapaDeCompra(compra) },
      marca: marcaDeTarjeta(linea, ix.tarjetas.nombres),
      // 08e: el mes de la entrega (el que lee el flujo); con él, la insignia y «Por cerrar» ven también lo desalineado que el flujo espera.
      periodo_entrega: mesDe(entrega?.periodo ?? e.periodo_llegada),
    });
  }
  return salida;
}

/** El bloque `ingreso` de un embarque (08f §4.1) con lo que hay en el índice. */
const ingresoDe = (ix: Ix, e: EmbarqueRegistro): IngresoEmbarqueApi => ingresoDeEmbarque(e, asignacionesTarjeta(ix, e), { k_prima: ix.tarjetas.k_prima, hoy: ix.hoy });

function embarqueApi(ix: Ix, e: EmbarqueRegistro): EmbarqueApi {
  const db = ix.m.embarqueDb.get(e.id);
  const asigs = ix.asigDeEmbarque.get(e.id) ?? [];
  const t = totalesDe(ix, asigs);
  const viaje = e.viaje_id ? ix.viaje.get(e.viaje_id) : undefined;
  const responsable = responsableDeEmbarque(ix, e);
  const paquetes = ix.m.paquetes.filter((p) => p.embarque_id === e.id && p.estado !== "cancelado");
  const resumen = ix.resumenes.get(e.id) ?? [];
  const hitos = hitosDeEmbarque(e, ix.hoy, resumen);
  // `hito_vencido` (08b-1b §3.5): algún hito que no es el ingreso al stock está vencido (el ingreso lo cubre `atrasado`).
  const conHitoVencido = hitos.some((h) => h.estado === "vencido" && h.hito !== "ingreso_stock") && (e.estado === "planificado" || e.estado === "en_transito");
  const avisos = avisosEmbarque({ embarque: e, viaje: viaje ?? null, responsable, asignaciones: paraAviso(ix, asigs), hoy: ix.hoy });
  const ingreso = ingresoDe(ix, e);
  return {
    id: e.id,
    codigo: e.codigo,
    nombre: e.nombre,
    tipo: e.tipo,
    viaje: viaje ? { id: viaje.id, codigo: viaje.codigo, nombre: viaje.nombre, estado: viaje.estado } : null,
    referencia_logistica: e.referencia_logistica,
    puerto_embarque: e.puerto_embarque,
    // 08c, R29: el `puerto_embarque` no nulo de los proveedores de las compras con entregas en el embarque (también las históricas), sin repetir y en orden alfabético.
    puertos_habituales: puertosHabituales([...t.proveedores].map((id) => ix.m.puerto_de_proveedor.get(id))),
    fecha_salida_estimada: e.fecha_salida_estimada,
    fecha_puerto_estimada: e.fecha_puerto_estimada,
    fecha_llegada_estimada: e.fecha_llegada_estimada,
    fecha_inicio_operativo_estimada: e.fecha_inicio_operativo_estimada,
    hora_inicio_operativo: e.hora_inicio_operativo,
    fecha_ingreso_estimada: e.fecha_ingreso_estimada,
    hito_confirmado: e.hito_confirmado,
    origen: e.origen,
    hitos,
    reprogramaciones_total: reprogramacionesTotal(resumen),
    proximo_hito: proximoHitoEmbarque(hitos),
    fecha_llegada_real: e.fecha_llegada_real,
    periodo_llegada: e.periodo_llegada,
    estado: e.estado,
    recepcion: recepcionDe(t),
    revision: e.revision,
    nota: e.nota,
    responsable_efectivo: responsable.efectivo,
    totales: { paquetes: paquetes.length, compras: t.compras.size, lineas: t.lineas.size, unidades: t.unidades, recibidas: t.recibidas, pendientes: t.pendientes, historicas: t.historicas, costo: t.costo },
    proveedores: [...t.proveedores]
      .map((id) => ({ id, nombre: ix.proveedor.get(id) ?? "—" }))
      .sort((a, b) => comparar(a.nombre, b.nombre) || comparar(a.id, b.id)),
    avisos: conHitoVencido ? AVISOS_AGRUPADOR.filter((a) => a === "hito_vencido" || avisos.includes(a)) : avisos,
    creado_por: persona(db?.usuario_nombre ?? null, db?.created_at ?? ""),
    modificado_por: e.revision > 0 && db ? persona(db.updated_by_nombre, db.updated_at) : null,
    ingreso,
    validacion: validacionApi(ix.tarjetas.validaciones.get(e.id), { revision: e.revision, huella: ingreso.huella }),
  };
}

function embarqueDetalleApi(ix: Ix, e: EmbarqueRegistro, n: NombresCatalogo, validaciones: readonly ValidacionEmbarqueDb[], cierresVigentes: readonly CierreLlegadaDb[]): EmbarqueDetalleApi {
  const paquetes = ix.m.paquetes.filter((p) => p.embarque_id === e.id).sort((a, b) => comparar(a.codigo, b.codigo) || comparar(a.id, b.id));
  const codigoPaquete = new Map(paquetes.map((p) => [p.id, p.codigo]));
  const asignaciones = (ix.asigDeEmbarque.get(e.id) ?? [])
    .map((a) => asignacionApi(ix, a, n))
    .filter((a): a is AsignacionApi => a !== null)
    .sort(
      (a, b) =>
        comparar(codigoPaquete.get(a.paquete_id ?? "") ?? "￿", codigoPaquete.get(b.paquete_id ?? "") ?? "￿") ||
        comparar(a.compra.numero, b.compra.numero) ||
        comparar(a.linea.id, b.linea.id) ||
        comparar(a.periodo, b.periodo) ||
        comparar(a.id, b.id),
    );
  // 08e §5.5: los rótulos de cierre, con los cierres vigentes ya leídos y la misma regla de pendiente que la tarjeta (`cuenta`).
  const tarjeta = asignacionesTarjeta(ix, e);
  const conPendiente = new Set(tarjeta.filter((a) => a.paquete && cuenta(a) && a.pendiente > 0).map((a) => a.paquete?.id ?? ""));
  // 08o (§5.3, R-7): lo sin OC emitida que le queda a cada paquete (no se cierra): «Cerrado sin mover stock (quedan 100 u sin OC emitida)».
  const quedanPosibles = posiblesPorPaquete(tarjeta);
  const cierres = cierresDelDetalle({
    cierres: cierresVigentes,
    recepciones: ix.m.recepciones,
    paqueteDeAsignacion: new Map((ix.asigDeEmbarque.get(e.id) ?? []).map((a) => [a.id, a.paquete_id])),
    sinPendiente: new Set(paquetes.filter((p) => !conPendiente.has(p.id)).map((p) => p.id)),
  });
  return {
    ...embarqueApi(ix, e),
    paquetes: paquetes.map((p) => {
      const cierre = cierres.paquetes.get(p.id);
      return paqueteApi(ix, p, e, cierre ? { ...cierre, quedan_posibles: quedanPosibles.get(p.id) ?? 0 } : null);
    }),
    asignaciones,
    validaciones: validaciones.map(validacionHistorialApi),
    cierre: cierres.embarque,
  };
}

/** Compras activas (no canceladas) de un viaje, con sus unidades, costo y lo que falta asignar a un embarque. */
function compraDeViaje(ix: Ix, c: CompraRegistro): CompraDeViajeApi {
  let unidades = 0;
  let sinEmbarque = 0;
  const costo = costoCero();
  const esActiva = c.estado === "borrador" || c.estado === "confirmada";
  for (const l of ix.lineasDeCompra.get(c.id) ?? []) {
    if (!l.activo) continue;
    unidades += l.unidades;
    costo[c.moneda] += l.unidades * (l.costo_unitario ?? 0);
    if (!esActiva || l.unidades_recibidas + l.unidades_canceladas >= l.unidades) continue;
    for (const e of ix.entregasDeLinea.get(l.id) ?? []) {
      // 08e: lo cerrado de la parte suelta (recepciones dirigidas sin asignación) ya no está «sin embarque».
      const cerrado = ix.cerradoSuelto.get(e.id) ?? 0;
      sinEmbarque += Math.max(0, e.unidades - (ix.asigDeEntrega.get(e.id) ?? []).reduce((s, a) => s + a.unidades, 0) - cerrado);
    }
  }
  return {
    id: c.id,
    numero: c.numero,
    revision: c.revision,
    estado: c.estado,
    proveedor: { id: c.proveedor_id, nombre: c.proveedor_nombre },
    fecha_compra: c.fecha_compra,
    unidades,
    costo: { PEN: redondear(costo.PEN), USD: redondear(costo.USD) },
    unidades_sin_embarque: sinEmbarque,
  };
}

function viajeApi(ix: Ix, v: ViajeRegistro): ViajeApi {
  const db = ix.m.viajeDb.get(v.id);
  const perfil = v.responsable_id ? ix.perfil.get(v.responsable_id) : undefined;
  const responsable = responsableEfectivo({ propio: v.responsable_id }, ix.m.perfiles);
  const compras = ix.m.compras.filter((c) => ix.m.viaje_de_compra[c.id] === v.id && c.estado !== "cancelada").map((c) => compraDeViaje(ix, c));
  const costo = costoCero();
  for (const c of compras) {
    costo.PEN += c.costo.PEN;
    costo.USD += c.costo.USD;
  }
  return {
    id: v.id,
    codigo: v.codigo,
    nombre: v.nombre,
    destino: v.destino,
    fecha_inicio: v.fecha_inicio,
    fecha_fin: v.fecha_fin,
    estado: v.estado,
    revision: v.revision,
    nota: v.nota,
    responsable: v.responsable_id ? { perfil_id: v.responsable_id, nombre: perfil?.nombre ?? null } : null,
    responsable_valido: esAsignable(perfil),
    totales: {
      compras: compras.length,
      unidades: compras.reduce((s, c) => s + c.unidades, 0),
      costo: { PEN: redondear(costo.PEN), USD: redondear(costo.USD) },
      embarques: ix.m.embarques.filter((e) => e.viaje_id === v.id && e.estado !== "cancelado").length,
      unidades_sin_embarque: compras.reduce((s, c) => s + c.unidades_sin_embarque, 0),
    },
    avisos: avisosViaje(responsable),
    creado_por: persona(db?.usuario_nombre ?? null, db?.created_at ?? ""),
    modificado_por: v.revision > 0 && db ? persona(db.updated_by_nombre, db.updated_at) : null,
  };
}

const ordenViajes = (a: ViajeApi, b: ViajeApi) => comparar(b.fecha_inicio, a.fecha_inicio) || comparar(b.codigo, a.codigo) || comparar(a.id, b.id);
const ordenEmbarques = (a: EmbarqueApi, b: EmbarqueApi) => comparar(b.fecha_llegada_estimada, a.fecha_llegada_estimada) || comparar(b.codigo, a.codigo) || comparar(a.id, b.id);

function asignables(perfiles: readonly PerfilConCorreo[]): AsignableApi[] {
  return perfiles
    .flatMap((p): AsignableApi[] => (esAsignable(p) && puedeSerResponsableViaje(p.rol) ? [{ perfil_id: p.id, nombre: p.nombre, email: p.email, rol: p.rol }] : []))
    .sort((a, b) => comparar(sinAcentos(a.nombre ?? a.email), sinAcentos(b.nombre ?? b.email)) || comparar(a.perfil_id, b.perfil_id));
}

// ─── Lecturas ───

async function mundoCompleto(d: Db): Promise<Salida<Ix>> {
  const r = await leerMundoCompleto(d);
  if (r.error) return fallaDb(r.error, "agrupadores: leer los datos");
  return listo(indexar(armarMundo(r.data), hoyLima()));
}

async function mundoAlcanzado(d: Db, s: Semillas): Promise<Salida<Ix>> {
  const r = await leerMundoAlcanzado(d, s);
  if (r.error) return fallaDb(r.error, "agrupadores: leer los datos");
  return listo(indexar(armarMundo(r.data), hoyLima()));
}

/** `GET /api/compras/viajes`: todos los viajes con sus totales y los responsables posibles. Los filtros del navegador («Mis viajes», texto) también valen aquí. */
export async function listarViajes(d: Db, usuario: UsuarioAgrupadores, q: ViajesQuery): Promise<Salida<RespuestaViajesApi>> {
  const w = await mundoCompleto(d);
  if (w.respuesta) return falla(w.respuesta);
  const ix = w.data;
  const viajes = ix.m.viajes
    .filter((v) => (q.estado === undefined || v.estado === q.estado) && (q.responsable_id === undefined || v.responsable_id === q.responsable_id) && (!q.mio || v.responsable_id === usuario.id))
    .map((v) => viajeApi(ix, v))
    .filter((v) => q.q === undefined || q.q === "" || contiene(`${v.codigo} ${v.nombre} ${v.destino ?? ""}`, q.q))
    .sort(ordenViajes);
  return listo({ viajes, asignables: asignables(ix.m.perfiles) });
}

/** `GET /api/compras/viajes/[id]`: el viaje, sus compras (no canceladas) y sus embarques. */
export async function leerViaje(d: Db, id: string): Promise<Salida<ViajeDetalleApi>> {
  const [w, nombres, k] = await Promise.all([mundoAlcanzado(d, { viajes: [id] }), nombresDeCatalogo(d), kPrimaDe(d)]);
  if (w.respuesta) return falla(w.respuesta);
  if (nombres.respuesta) return falla(nombres.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  const ix = w.data;
  const v = ix.viaje.get(id);
  if (!v) return noEncontrado();
  const compras = ix.m.compras
    .filter((c) => ix.m.viaje_de_compra[c.id] === id && c.estado !== "cancelada")
    .map((c) => compraDeViaje(ix, c))
    .sort((a, b) => comparar(a.numero, b.numero));
  const delViaje = ix.m.embarques.filter((e) => e.viaje_id === id);
  const ids = delViaje.map((e) => e.id);
  const [resumenes, abiertas] = await Promise.all([cargarResumenes(d, ix, ids), leerValidacionesAbiertas(d, ids)]);
  if (resumenes.respuesta) return falla(resumenes.respuesta);
  if (abiertas.error) return fallaDb(abiertas.error, "agrupadores: leer las validaciones de los embarques");
  conTarjetas(ix, nombres.data, k.data, abiertas.data);
  const embarques = delViaje.map((e) => embarqueApi(ix, e)).sort(ordenEmbarques);
  const unidades_canceladas = compras.reduce((s, c) => s + (ix.lineasDeCompra.get(c.id) ?? []).reduce((t, l) => t + (l.activo ? l.unidades_canceladas : 0), 0), 0);
  return listo({ viaje: viajeApi(ix, v), compras, embarques, unidades_canceladas });
}

async function viajeFresco(d: Db, id: string): Promise<Salida<ViajeApi>> {
  const w = await mundoAlcanzado(d, { viajes: [id] });
  if (w.respuesta) return falla(w.respuesta);
  const v = w.data.viaje.get(id);
  return v ? listo(viajeApi(w.data, v)) : noEncontrado();
}

/**
 * `GET /api/compras/embarques`: todos los embarques con totales, avisos, hitos (con su resumen de reprogramaciones) y, desde 08f, lo que falta
 * ingresar (`ingreso`) y la validación abierta (`validacion`), filtrados y en el orden de las tarjetas (`ordenTarjetas`). Suma `k_prima` y el
 * resumen «Sin embarque» (compras confirmadas; respeta el filtro de viaje). Lecturas FIJAS, sin importar cuántos embarques haya (R-12): el
 * mundo, los nombres del catálogo, `k'` y las validaciones abiertas en paralelo, y después el resumen de hitos de los candidatos.
 */
export async function listarEmbarques(d: Db, usuario: UsuarioAgrupadores, q: EmbarquesQuery): Promise<Salida<RespuestaEmbarquesApi>> {
  const [w, nombres, k, abiertas] = await Promise.all([mundoCompleto(d), nombresDeCatalogo(d), kPrimaDe(d), leerValidacionesAbiertas(d)]);
  if (w.respuesta) return falla(w.respuesta);
  if (nombres.respuesta) return falla(nombres.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  if (abiertas.error) return fallaDb(abiertas.error, "agrupadores: leer las validaciones de los embarques");
  const ix = w.data;
  conTarjetas(ix, nombres.data, k.data, abiertas.data);
  const origenBuscado = q.origen === undefined || q.origen === "" ? null : sinAcentos(q.origen).trim();
  const candidatos = ix.m.embarques.filter((e) => {
    if (q.estado !== undefined && e.estado !== q.estado) return false;
    if (q.tipo !== undefined && e.tipo !== q.tipo) return false;
    if (q.viaje_id !== undefined && (q.viaje_id === "sin_viaje" ? e.viaje_id !== null : e.viaje_id !== q.viaje_id)) return false;
    if (q.desde !== undefined && e.periodo_llegada < q.desde) return false;
    if (q.hasta !== undefined && e.periodo_llegada > q.hasta) return false;
    if (origenBuscado !== null && sinAcentos(e.origen ?? "") !== origenBuscado) return false;
    return true;
  });
  const resumenes = await cargarResumenes(d, ix, candidatos.map((e) => e.id));
  if (resumenes.respuesta) return falla(resumenes.respuesta);
  const embarques = candidatos
    .map((e) => embarqueApi(ix, e))
    .filter((e) => {
      if (q.responsable_id !== undefined && e.responsable_efectivo?.perfil_id !== q.responsable_id) return false;
      if (q.mio && !esMio(e.responsable_efectivo, usuario.id)) return false;
      if (q.atrasados && !tieneHitoVencido(e.hitos ?? [])) return false;
      if (q.reprogramados && (e.reprogramaciones_total ?? 0) === 0) return false;
      if (!pasaFiltroPendiente(e, q.pendiente ?? "todos")) return false;
      // 08f: el texto busca también en las OCs con pendiente y en los proveedores de la tarjeta; 08o: y en las compras sin OC emitida (número y OC).
      if (q.q !== undefined && q.q !== "" && !contiene(`${e.codigo} ${e.nombre} ${e.puerto_embarque ?? ""} ${e.referencia_logistica ?? ""} ${e.origen ?? ""} ${e.viaje?.codigo ?? ""} ${e.ingreso.ocs.join(" ")} ${textoComprasSinOc(e.ingreso)} ${e.proveedores.map((p) => p.nombre).join(" ")}`, q.q)) return false;
      return true;
    })
    .sort(ordenTarjetas);
  const comprasDelFiltro = q.viaje_id === undefined ? ix.m.compras : ix.m.compras.filter((c) => (ix.m.viaje_de_compra[c.id] ?? null) === (q.viaje_id === "sin_viaje" ? null : q.viaje_id));
  // 08e: lo vencido sin embarque sale de «Por cerrar» (pendiente FIFO, todas las compras): no depende del filtro de viaje.
  const vencido = k.data === null ? SIN_VENCIDO_SIN_EMBARQUE : vencidoSinEmbarque(entradaLlegadas(ix, k.data, []));
  const sin_embarque = sinEmbarque({ compras: comprasDelFiltro, lineas: ix.m.lineas, entregas: ix.m.entregas, asignaciones: ix.m.asignaciones, recepciones: ix.m.recepciones }, vencido);
  return listo({ embarques, k_prima: k.data, sin_embarque });
}

/** El detalle de un embarque ya leído: sus paquetes y todas sus asignaciones (las históricas, marcadas). */
async function detalleConK(d: Db, id: string): Promise<Salida<{ embarque: EmbarqueDetalleApi; k_prima: Mes | null }>> {
  const [w, nombres, k, abiertas, historial, cierres] = await Promise.all([
    mundoAlcanzado(d, { embarques: [id] }),
    nombresDeCatalogo(d),
    kPrimaDe(d),
    leerValidacionesAbiertas(d, [id]),
    leerValidacionesDe(d, id, MAX_VALIDACIONES_HISTORIAL),
    leerCierresVigentesDeEmbarque(d, id),
  ]);
  if (w.respuesta) return falla(w.respuesta);
  if (nombres.respuesta) return falla(nombres.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  if (abiertas.error) return fallaDb(abiertas.error, "agrupadores: leer la validación del embarque");
  if (historial.error) return fallaDb(historial.error, "agrupadores: leer las validaciones del embarque");
  if (cierres.error) return fallaDb(cierres.error, "agrupadores: leer los cierres del embarque");
  const e = w.data.embarque.get(id);
  if (!e) return noEncontrado();
  const resumenes = await cargarResumenes(d, w.data, [id]);
  if (resumenes.respuesta) return falla(resumenes.respuesta);
  conTarjetas(w.data, nombres.data, k.data, abiertas.data);
  return listo({ embarque: embarqueDetalleApi(w.data, e, nombres.data, historial.data, cierres.data), k_prima: k.data });
}

async function detalleDe(d: Db, id: string): Promise<Salida<EmbarqueDetalleApi>> {
  const r = await detalleConK(d, id);
  return r.respuesta ? falla(r.respuesta) : listo(r.data.embarque);
}

/**
 * `GET /api/compras/embarques/[id]`: el detalle y `k'` (el último mes cargado en Venta y stock, que el detalle ya lee para las tarjetas). La
 * pantalla lo usa para avisar en «Partir ingreso» que no se puede partir a ese mes ni antes, también cuando se entra directo al detalle.
 */
export const leerEmbarque = detalleConK;

/** `GET /api/compras/agrupadores/opciones`: los selectores (viajes, embarques y paquetes vigentes, asignables y puertos ya usados). */
export async function leerOpciones(d: Db): Promise<Salida<OpcionesAgrupadoresApi>> {
  const r = await leerAgrupadores(d);
  if (r.error) return fallaDb(r.error, "agrupadores: leer las opciones");
  const ix = armarMundo({ viajes: r.data.viajes, embarques: r.data.embarques, paquetes: r.data.paquetes, asignaciones: [], compras: [], lineas: [], entregas: [], recepciones: [], proveedores: [], perfiles: r.data.perfiles });
  const embarquesVigentes = ix.embarques.filter((e) => e.estado !== "cancelado");
  const vigentes = new Set(embarquesVigentes.map((e) => e.id));
  return listo({
    viajes: ix.viajes
      .filter((v) => v.estado !== "cancelado")
      .map((v) => ({ id: v.id, codigo: v.codigo, nombre: v.nombre, estado: v.estado, fecha_inicio: v.fecha_inicio }))
      .sort((a, b) => comparar(b.fecha_inicio, a.fecha_inicio) || comparar(b.codigo, a.codigo)),
    embarques: embarquesVigentes
      // 08m (M-5): el origen, para que el diálogo de «Mover OC» busque el destino también por él.
      .map((e) => ({ id: e.id, codigo: e.codigo, nombre: e.nombre, tipo: e.tipo, estado: e.estado, periodo_llegada: e.periodo_llegada, viaje_id: e.viaje_id, revision: e.revision, origen: e.origen }))
      .sort((a, b) => comparar(b.periodo_llegada, a.periodo_llegada) || comparar(b.codigo, a.codigo)),
    paquetes: ix.paquetes
      .filter((p) => p.estado === "abierto" && vigentes.has(p.embarque_id))
      // 08m (M-5): el mes del ingreso propio (nulo = entra con su embarque).
      .map((p) => ({ id: p.id, embarque_id: p.embarque_id, codigo: p.codigo, nombre: p.nombre, estado: p.estado, periodo_ingreso: p.periodo_ingreso }))
      .sort((a, b) => comparar(a.codigo, b.codigo) || comparar(a.id, b.id)),
    asignables: asignables(ix.perfiles),
    puertos: [...new Set(ix.embarques.map((e) => e.puerto_embarque).filter((p): p is string => p !== null && p.trim() !== ""))].sort((a, b) => comparar(sinAcentos(a), sinAcentos(b))),
    // 08n (I8, aditivo): lo que piden los formularios de alta del corrector del importador: los orígenes ya usados y TODOS los códigos (también
    // los cancelados: un código no se reutiliza), para proponer el siguiente.
    origenes: [...new Set(ix.embarques.map((e) => e.origen).filter((o): o is string => o !== null && o.trim() !== ""))].sort((a, b) => comparar(sinAcentos(a), sinAcentos(b))),
    codigos: { viajes: ix.viajes.map((v) => v.codigo).sort(comparar), embarques: ix.embarques.map((e) => e.codigo).sort(comparar) },
  });
}

/**
 * `GET /api/compras/agrupadores/sin-asignar`: las entregas con unidades sin embarque (compras en borrador o confirmadas, líneas activas
 * y no recibidas por completo) y las compras sin viaje. Con `viaje_id`, las entregas son las de ese viaje (`sin_viaje`, las de compras sin
 * viaje); las compras sin viaje se devuelven siempre, porque son las candidatas a entrar al viaje.
 */
export async function leerSinAsignar(d: Db, q: SinAsignarQuery): Promise<Salida<SinAgrupadorApi>> {
  const [w, nombres] = await Promise.all([mundoCompleto(d), nombresDeCatalogo(d)]);
  if (w.respuesta) return falla(w.respuesta);
  if (nombres.respuesta) return falla(nombres.respuesta);
  const ix = w.data;
  const n = nombres.data;
  const coincideTexto = (c: CompraRegistro, extra = "") => q.q === undefined || q.q === "" || contiene(`${c.numero} ${c.proveedor_nombre} ${extra}`, q.q);

  // La regla de qué está «sin agrupador» es UNA (`entregasSinAsignar`, la misma de la tarjeta «Sin embarque» de 08f); aquí solo se filtra.
  const entregas: EntregaSinEmbarqueApi[] = [];
  for (const x of entregasSinAsignar({ compras: ix.m.compras, lineas: ix.m.lineas, entregas: ix.m.entregas, asignaciones: ix.m.asignaciones, recepciones: ix.m.recepciones })) {
    const c = ix.compra.get(x.compra_id);
    const l = ix.linea.get(x.linea_id);
    if (!c || !l) continue;
    if (q.proveedor_id !== undefined && c.proveedor_id !== q.proveedor_id) continue;
    const viaje = ix.m.viaje_de_compra[c.id] ?? null;
    if (q.viaje_id !== undefined && (q.viaje_id === "sin_viaje" ? viaje !== null : viaje !== q.viaje_id)) continue;
    if ((q.desde !== undefined && x.periodo < q.desde) || (q.hasta !== undefined && x.periodo > q.hasta)) continue;
    if (!coincideTexto(c, etiquetaDeLinea(l, n))) continue;
    entregas.push({ entrega_id: x.entrega_id, periodo: x.periodo, unidades: x.unidades, sin_asignar: x.sin_asignar, compra: compraApi(ix, c), linea: lineaApi(l, c, n) });
  }
  entregas.sort((a, b) => comparar(a.periodo, b.periodo) || comparar(a.compra.numero, b.compra.numero) || comparar(a.linea.id, b.linea.id) || comparar(a.entrega_id, b.entrega_id));

  const comprasSinViaje: CompraSinViajeApi[] = ix.m.compras
    .filter((c) => c.estado !== "cancelada" && (ix.m.viaje_de_compra[c.id] ?? null) === null && (q.proveedor_id === undefined || c.proveedor_id === q.proveedor_id) && coincideTexto(c))
    .map((c) => ({ ...compraDeViaje(ix, c), origen: c.origen }))
    .sort((a, b) => comparar(b.fecha_compra, a.fecha_compra) || comparar(b.numero, a.numero));
  return listo({ entregas, compras_sin_viaje: comprasSinViaje });
}

/** `GET /api/compras/agrupadores/historial`: los eventos de un viaje, embarque o paquete, del más antiguo al más reciente; `404` si no existe. */
export async function leerHistorial(d: Db, q: HistorialQuery): Promise<Salida<{ eventos: EventoAgrupadorApi[] }>> {
  const ref = q.viaje_id ? { tipo: "viaje" as const, id: q.viaje_id } : q.embarque_id ? { tipo: "embarque" as const, id: q.embarque_id } : { tipo: "paquete" as const, id: q.paquete_id as string };
  const existe = ref.tipo === "viaje" ? await leerViajePorId(d, ref.id) : ref.tipo === "embarque" ? await leerEmbarquePorId(d, ref.id) : await leerPaquetePorId(d, ref.id);
  if (existe.error) return fallaDb(existe.error, "agrupadores: leer el agrupador");
  if (!existe.data) return noEncontrado();
  const r = await leerEventosAgrupador(d, ref);
  if (r.error) return fallaDb(r.error, "agrupadores: leer el historial");
  const lista = (x: unknown): { compra_id: string; revision_nueva: number }[] =>
    Array.isArray(x) ? x.filter(esRegistro).map((c) => ({ compra_id: String(c.compra_id ?? ""), revision_nueva: Number(c.revision_nueva ?? 0) })) : [];
  return listo({
    eventos: r.data.map((e) => ({
      id: e.id,
      viaje_id: e.viaje_id,
      embarque_id: e.embarque_id,
      paquete_id: e.paquete_id,
      accion: e.accion as EventoAgrupadorApi["accion"],
      antes: e.antes,
      despues: e.despues,
      motivo: e.motivo,
      causa: (e.causa ?? null) as CausaFecha | null,
      resumen: e.resumen,
      compras: lista(e.compras),
      usuario_nombre: e.usuario_nombre,
      created_at: e.created_at,
    })),
  });
}

// ─── Viaje activo (§3.8) ───

/**
 * Valida el valor de `PUT /api/compras/viaje-activo`: `todos` y `sin_viaje` valen siempre; un uuid, si es de un viaje que existe y no está
 * cancelado (`404 no_encontrado` si no). Devuelve el valor ya validado para la cookie. La API nunca la lee (R22).
 */
export async function validarViajeActivoSolicitado(d: Db, cuerpo: ViajeActivoCuerpo): Promise<Salida<string>> {
  if (cuerpo.viaje_id === VIAJE_ACTIVO_TODOS || cuerpo.viaje_id === VIAJE_ACTIVO_SIN_VIAJE) return listo(cuerpo.viaje_id);
  const v = await leerViajePorId(d, cuerpo.viaje_id);
  if (v.error) return fallaDb(v.error, "agrupadores: leer el viaje");
  const valido = v.data ? validarViajeActivo(cuerpo.viaje_id, [{ id: v.data.id, estado: elegir(ESTADOS_VIAJE, v.data.estado, "abierto"), fecha_inicio: v.data.fecha_inicio, responsable_id: v.data.responsable_id }]) : null;
  return valido === null ? noEncontrado() : listo(valido);
}

// ─── Escrituras: viajes ───

const recortarNulo = (v: string | null | undefined): string | null => (v === undefined || v === null || v.trim() === "" ? null : v.trim());

/** `POST /api/compras/viajes` (`id = null`) y `PATCH /api/compras/viajes/[id]` (guardar_viaje). Devuelve el viaje al día. */
export async function guardarViaje(d: Db, usuario: UsuarioAgrupadores, cuerpo: GuardarViaje | EditarViaje, id: string | null): Promise<Salida<{ viaje: ViajeApi }>> {
  const viaje: Record<string, string | null> = {
    ...(id ? { id } : {}),
    ...(id === null && cuerpo.codigo ? { codigo: cuerpo.codigo } : {}),
    nombre: cuerpo.nombre,
    destino: recortarNulo(cuerpo.destino),
    fecha_inicio: cuerpo.fecha_inicio,
    fecha_fin: cuerpo.fecha_fin ?? null,
    responsable_id: cuerpo.responsable_id,
    nota: recortarNulo(cuerpo.nota),
  };
  const r = leerRpc(await rpcGuardarViaje(d, { viaje, revision: id === null ? null : (cuerpo.revision ?? null), actor: actorDe(usuario) }), "agrupadores: guardar el viaje");
  if (r.respuesta) return falla(r.respuesta);
  const fresco = await viajeFresco(d, String(r.data.viaje_id));
  if (fresco.respuesta) return falla(fresco.respuesta);
  return listo({ viaje: fresco.data });
}

/** `POST /api/compras/viajes/[id]/estado`: cerrar, reabrir o cancelar (cambiar_estado_agrupador). */
export async function cambiarEstadoViaje(d: Db, usuario: UsuarioAgrupadores, id: string, cuerpo: CambiarEstado): Promise<Salida<{ viaje: ViajeApi }>> {
  if (!accionAdmitidaPorTipo("viaje", cuerpo.accion)) return fallaMotivo("transicion_invalida");
  const r = leerRpc(
    await rpcCambiarEstadoAgrupador(d, { tipo: "viaje", id, accion: cuerpo.accion, revision: cuerpo.revision, motivo: recortarNulo(cuerpo.motivo), actor: actorDe(usuario) }),
    "agrupadores: cambiar el estado del viaje",
  );
  if (r.respuesta) return falla(r.respuesta);
  const fresco = await viajeFresco(d, id);
  if (fresco.respuesta) return falla(fresco.respuesta);
  return listo({ viaje: fresco.data });
}

const avisoDeFuncion = (a: unknown): AvisoDetalleApi | null => {
  if (!esRegistro(a) || a.codigo !== "viaje_cerrado") return null;
  return { aviso: "viaje_cerrado", detalle: typeof a.viaje === "string" && a.viaje !== "" ? `El viaje ${a.viaje} está cerrado: igual se registra.` : "El viaje está cerrado: igual se registra." };
};

/**
 * `POST /api/compras/viajes/[id]/compras`: pone (`viaje_id` = el del `[id]`) o quita (`viaje_id` nulo) el viaje de unas compras
 * (asignar_viaje_compras). Quitar solo vale para compras que hoy son de ese viaje: si no, `404 no_pertenece` (R23). Un viaje cerrado se
 * acepta con el aviso `viaje_cerrado`; uno cancelado, no.
 */
export async function asignarComprasAViaje(d: Db, usuario: UsuarioAgrupadores, id: string, pedido: AsignarViaje): Promise<Salida<RespuestaAsignarViajeApi>> {
  if (pedido.viaje_id !== null && pedido.viaje_id !== id) return fallaMensaje("El viaje del cuerpo no es el de la ruta.", 400);
  // B2: una compra repetida se procesa una vez; el mismo id con dos revisiones distintas es una vista vencida (409).
  const sinRepetidas = deduplicarComprasViaje(pedido.compras);
  if (!sinRepetidas.ok) return fallaMotivo("compra_cambio");
  const cuerpo: AsignarViaje = { ...pedido, compras: sinRepetidas.compras };
  if (cuerpo.viaje_id === null) {
    const compras = await leerComprasPorId(d, cuerpo.compras.map((c) => c.id));
    if (compras.error) return fallaDb(compras.error, "agrupadores: leer las compras");
    const delViaje = new Map(compras.data.map((c) => [c.id, c.viaje_id]));
    if (cuerpo.compras.some((c) => delViaje.get(c.id) !== id)) {
      return fallaMensaje("El viaje cambió mientras lo mirabas: alguna de esas compras ya no es de él. Se vuelve a leer; revisa y repite la acción.", 404, "no_pertenece");
    }
  }
  const r = leerRpc(await rpcAsignarViajeCompras(d, { viaje_id: cuerpo.viaje_id, compras: cuerpo.compras, actor: actorDe(usuario) }), "agrupadores: asignar compras al viaje");
  if (r.respuesta) return falla(r.respuesta);
  const fresco = await viajeFresco(d, id);
  if (fresco.respuesta) return falla(fresco.respuesta);
  const compras = Array.isArray(r.data.compras) ? r.data.compras.filter(esRegistro).map((c) => ({ id: String(c.id), revision: Number(c.revision) })) : [];
  const avisos = (Array.isArray(r.data.avisos) ? r.data.avisos : []).map(avisoDeFuncion).filter((a): a is AvisoDetalleApi => a !== null);
  return listo({ viaje: fresco.data, compras, avisos });
}

// ─── Escrituras: embarques y paquetes ───

/**
 * `POST /api/compras/embarques` (`id = null`) y `PATCH /api/compras/embarques/[id]` (guardar_embarque). Antes de llamar a la base aplica
 * `validarGuardarEmbarqueFechas` (08b-1b §2.9; la base lo repite): al CREAR escribe los cinco hitos y el ingreso al stock; al EDITAR no
 * escribe ninguna fecha ni hora (van por `POST …/fechas`: una clave presente y distinta de lo guardado da `409 fecha_por_movimiento`) y
 * una clave AUSENTE conserva lo guardado (F22: antes un `PATCH` sin la salida la mandaba como `null` y la borraba). Devuelve el detalle.
 */
export async function guardarEmbarque(d: Db, usuario: UsuarioAgrupadores, cuerpo: GuardarEmbarque | EditarEmbarque, id: string | null): Promise<Salida<{ embarque: EmbarqueDetalleApi }>> {
  let vigente: EmbarqueDb | null = null;
  if (id !== null) {
    const e = await leerEmbarquePorId(d, id);
    if (e.error) return fallaDb(e.error, "agrupadores: leer el embarque");
    if (!e.data) return noEncontrado();
    vigente = e.data;
  }
  const motivo = validarGuardarEmbarqueFechas(
    {
      tipo: cuerpo.tipo,
      viaje_id: cuerpo.viaje_id,
      ...(cuerpo.fecha_salida_estimada === undefined ? {} : { fecha_salida_estimada: cuerpo.fecha_salida_estimada }),
      ...(cuerpo.fecha_puerto_estimada === undefined ? {} : { fecha_puerto_estimada: cuerpo.fecha_puerto_estimada }),
      ...(cuerpo.fecha_llegada_estimada === undefined ? {} : { fecha_llegada_estimada: cuerpo.fecha_llegada_estimada }),
      ...(cuerpo.fecha_inicio_operativo_estimada === undefined ? {} : { fecha_inicio_operativo_estimada: cuerpo.fecha_inicio_operativo_estimada }),
      ...(cuerpo.hora_inicio_operativo === undefined ? {} : { hora_inicio_operativo: cuerpo.hora_inicio_operativo }),
      ...(cuerpo.fecha_ingreso_estimada === undefined ? {} : { fecha_ingreso_estimada: cuerpo.fecha_ingreso_estimada }),
    },
    vigente === null ? null : { ...vigente, hito_confirmado: HITOS_CONFIRMABLES.find((h) => h === vigente.hito_confirmado) ?? null },
  );
  if (motivo !== null) return fallaMotivo(motivo);

  // Solo viajan las claves que el cuerpo trae: la función trata la ausente como «conserva» y la presente (`null` incluido) como valor.
  const embarque: Record<string, string | null> = {
    ...(id ? { id } : {}),
    ...(id === null && cuerpo.codigo ? { codigo: cuerpo.codigo } : {}),
    nombre: cuerpo.nombre,
    tipo: cuerpo.tipo,
    viaje_id: cuerpo.viaje_id,
    responsable_id: cuerpo.responsable_id,
    referencia_logistica: recortarNulo(cuerpo.referencia_logistica),
    puerto_embarque: recortarNulo(cuerpo.puerto_embarque),
    ...(cuerpo.origen === undefined ? {} : { origen: recortarNulo(cuerpo.origen) }),
    nota: recortarNulo(cuerpo.nota),
  };
  if (id === null) {
    const fechas: [string, string | null | undefined][] = [
      ["fecha_salida_estimada", cuerpo.fecha_salida_estimada],
      ["fecha_puerto_estimada", cuerpo.fecha_puerto_estimada],
      ["fecha_llegada_estimada", cuerpo.fecha_llegada_estimada],
      ["fecha_inicio_operativo_estimada", cuerpo.fecha_inicio_operativo_estimada],
      ["hora_inicio_operativo", cuerpo.hora_inicio_operativo],
      ["fecha_ingreso_estimada", cuerpo.fecha_ingreso_estimada],
    ];
    for (const [clave, valor] of fechas) if (valor !== undefined) embarque[clave] = valor;
  }
  const r = leerRpc(await rpcGuardarEmbarque(d, { embarque, revision: id === null ? null : (cuerpo.revision ?? null), actor: actorDe(usuario) }), "agrupadores: guardar el embarque");
  if (r.respuesta) return falla(r.respuesta);
  const detalle = await detalleDe(d, String(r.data.embarque_id));
  if (detalle.respuesta) return falla(detalle.respuesta);
  return listo({ embarque: detalle.data });
}

/** `POST /api/compras/embarques/[id]/estado`: en tránsito, volver a planificado o cancelar (cambiar_estado_agrupador). */
export async function cambiarEstadoEmbarque(d: Db, usuario: UsuarioAgrupadores, id: string, cuerpo: CambiarEstado): Promise<Salida<{ embarque: EmbarqueDetalleApi }>> {
  if (!accionAdmitidaPorTipo("embarque", cuerpo.accion)) return fallaMotivo("transicion_invalida");
  const r = leerRpc(
    await rpcCambiarEstadoAgrupador(d, { tipo: "embarque", id, accion: cuerpo.accion, revision: cuerpo.revision, motivo: recortarNulo(cuerpo.motivo), actor: actorDe(usuario) }),
    "agrupadores: cambiar el estado del embarque",
  );
  if (r.respuesta) return falla(r.respuesta);
  const detalle = await detalleDe(d, id);
  if (detalle.respuesta) return falla(detalle.respuesta);
  return listo({ embarque: detalle.data });
}

// ─── Validación de un embarque contra «Por recibir» (08f §4.3) ───

/** 23514 de `compra_embarque_validaciones` al validar: un dato fuera de forma (no debería pasar: zod y `tarjetas.ts` ya lo acotan). */
const MENSAJE_VALIDACION_FUERA_DE_FORMA = "La base rechazó los datos de la validación: recarga la pantalla y vuelve a validar.";

/**
 * `POST /api/compras/embarques/[id]/validacion` (`requirePlanner`). Relee el embarque (`mundoAlcanzado`), recalcula `ingreso` y la huella de
 * contenido y la compara con la que vio la persona: `404 no_encontrado`, `409 agrupador_cambio` (revisión), `409 no_editable` (cancelado;
 * mismo orden que la función) o `409 validacion_cambio` (la huella cambió). Después `embarque_validar` vuelve a exigir la revisión y el estado
 * bajo candado y cierra la abierta como `reemplazada`. Devuelve el detalle al día.
 */
export async function validarEmbarque(d: Db, usuario: UsuarioAgrupadores, id: string, cuerpo: ValidarEmbarque): Promise<Salida<{ embarque: EmbarqueDetalleApi }>> {
  const w = await mundoAlcanzado(d, { embarques: [id] });
  if (w.respuesta) return falla(w.respuesta);
  const ix = w.data;
  const e = ix.embarque.get(id);
  if (!e) return noEncontrado();
  if (e.revision !== cuerpo.revision) return fallaMotivo("agrupador_cambio");
  if (e.estado === "cancelado") return fallaMotivo("no_editable");
  // `por_mes` y la huella no dependen de `k'` ni de los nombres: basta el mundo recién leído.
  const ingreso = ingresoDe(ix, e);
  if (ingreso.huella !== cuerpo.huella) return fallaMotivo("validacion_cambio");
  const crudo = await rpcEmbarqueValidar(d, {
    embarque_id: id,
    revision: cuerpo.revision,
    huella: ingreso.huella,
    unidades: ingreso.por_ingresar,
    // 08o (564): se valida solo lo firme; un mes con solo lo sin OC emitida (`unidades = 0`) no entra en el resumen.
    resumen: resumenAValidar(ingreso),
    nota: recortarNulo(cuerpo.nota),
    actor: actorDe(usuario),
  });
  // Un dato fuera de forma (huella, unidades, resumen o nota) lo frena un `check` de la tabla con 23514, no con `{ ok: false }`.
  if (crudo.error?.code === CODIGO_CHECK) {
    console.error("agrupadores: validar el embarque: la base rechazó un dato fuera de forma", sanearMensajeDb(crudo.error.message));
    return fallaMensaje(MENSAJE_VALIDACION_FUERA_DE_FORMA, 400, "validacion_invalida");
  }
  const r = leerRpc(crudo, "agrupadores: validar el embarque");
  if (r.respuesta) return falla(r.respuesta);
  const detalle = await detalleDe(d, id);
  if (detalle.respuesta) return falla(detalle.respuesta);
  return listo({ embarque: detalle.data });
}

/** `validacion_cambio` al quitar no es «el contenido cambió»: otra persona revalidó o quitó la validación que se estaba mirando. */
const MENSAJE_VALIDACION_CAMBIO_AL_QUITAR = "Otra persona volvió a validar o quitó la validación de este embarque mientras lo mirabas: recarga.";

/**
 * `DELETE /api/compras/embarques/[id]/validacion?validacion=<uuid>` (`requirePlanner`): `embarque_quitar_validacion`. `404 no_encontrado`,
 * `409 sin_validacion` (ya no tiene una abierta) y `409 validacion_cambio` (la abierta es otra). Vale también en un embarque cancelado.
 */
export async function quitarValidacion(d: Db, usuario: UsuarioAgrupadores, id: string, validacionId: string): Promise<Salida<{ embarque: EmbarqueDetalleApi }>> {
  const crudo = await rpcEmbarqueQuitarValidacion(d, { embarque_id: id, validacion_id: validacionId, actor: actorDe(usuario) });
  if (!crudo.error && esRegistro(crudo.data) && crudo.data.ok === false && crudo.data.motivo === "validacion_cambio") {
    return fallaMensaje(MENSAJE_VALIDACION_CAMBIO_AL_QUITAR, 409, "validacion_cambio");
  }
  const r = leerRpc(crudo, "agrupadores: quitar la validación del embarque");
  if (r.respuesta) return falla(r.respuesta);
  const detalle = await detalleDe(d, id);
  if (detalle.respuesta) return falla(detalle.respuesta);
  return listo({ embarque: detalle.data });
}

/**
 * `POST /api/compras/embarques/[id]/paquetes` (`{ embarque_id }`) y `PATCH /api/compras/paquetes/[id]` (`{ paquete_id }`): crea o edita un
 * paquete (guardar_paquete). La revisión es la del EMBARQUE. Devuelve el detalle del embarque del paquete.
 */
export async function guardarPaquete(d: Db, usuario: UsuarioAgrupadores, destino: { embarque_id: string } | { paquete_id: string }, cuerpo: GuardarPaquete): Promise<Salida<{ embarque: EmbarqueDetalleApi }>> {
  const nuevo = "embarque_id" in destino;
  const paquete: Record<string, string | null> = {
    ...(nuevo ? { embarque_id: destino.embarque_id } : { id: destino.paquete_id }),
    ...(nuevo && cuerpo.codigo ? { codigo: cuerpo.codigo } : {}),
    nombre: cuerpo.nombre,
    responsable_id: cuerpo.responsable_id,
    nota: recortarNulo(cuerpo.nota),
  };
  const r = leerRpc(await rpcGuardarPaquete(d, { paquete, revision_embarque: cuerpo.revision_embarque, actor: actorDe(usuario) }), "agrupadores: guardar el paquete");
  if (r.respuesta) return falla(r.respuesta);
  const detalle = await detalleDe(d, String(r.data.embarque_id));
  if (detalle.respuesta) return falla(detalle.respuesta);
  return listo({ embarque: detalle.data });
}

/** `POST /api/compras/paquetes/[id]/estado`: cancelar un paquete (cambiar_estado_agrupador; `revision` es la del embarque). */
export async function cancelarPaquete(d: Db, usuario: UsuarioAgrupadores, id: string, cuerpo: CambiarEstado): Promise<Salida<{ embarque: EmbarqueDetalleApi }>> {
  if (!accionAdmitidaPorTipo("paquete", cuerpo.accion)) return fallaMotivo("transicion_invalida");
  const r = leerRpc(
    await rpcCambiarEstadoAgrupador(d, { tipo: "paquete", id, accion: cuerpo.accion, revision: cuerpo.revision, motivo: recortarNulo(cuerpo.motivo), actor: actorDe(usuario) }),
    "agrupadores: cancelar el paquete",
  );
  if (r.respuesta) return falla(r.respuesta);
  const detalle = await detalleDe(d, String(r.data.embarque_id));
  if (detalle.respuesta) return falla(detalle.respuesta);
  return listo({ embarque: detalle.data });
}

// ─── Movimientos de entregas (asignar, quitar, mover a paquete, cambiar fecha, pasar pendientes, mover un paquete) ───

type ContextoLeido = { ix: Ix; ctx: ContextoMovimiento };

function semillasDe(s: SolicitudMovimiento): Semillas {
  switch (s.operacion) {
    case "asignar":
      return { embarques: [s.embarque_id], entregas: s.items.map((i) => i.entrega_id), paquetes: s.paquete_id ? [s.paquete_id] : [] };
    case "quitar":
    case "cambiar_fecha":
      return { embarques: [s.embarque_id] };
    case "mover_a_paquete":
      return { embarques: [s.embarque_id], paquetes: s.paquete_id ? [s.paquete_id] : [] };
    case "mover_paquete":
      return { paquetes: [s.paquete_id], embarques: [s.embarque_destino_id] };
    case "pasar_pendientes":
      return { embarques: [s.embarque_id, s.embarque_destino_id], paquetes: s.paquete_destino_id ? [s.paquete_destino_id] : [] };
  }
}

const repartoRegistro = (r: { linea_id: string; entrega_id: string; marca_id: string; genero_mundo_linea_id: string; equivalencia_id: string | null; unidades: number; reparto_id: string | null; reparto_version: number | null; temporada: string | null; error_reparto_pp: number | null }): RepartoRegistro => ({
  linea_id: r.linea_id,
  entrega_id: r.entrega_id,
  marca_id: r.marca_id,
  genero_mundo_linea_id: r.genero_mundo_linea_id,
  equivalencia_id: r.equivalencia_id,
  unidades: r.unidades,
  reparto_id: r.reparto_id,
  reparto_version: r.reparto_version,
  temporada: r.temporada,
  error_reparto_pp: numeroONulo(r.error_reparto_pp),
});

/**
 * Lee todo lo que necesitan los planes puros: el trozo del mundo que alcanzan las semillas, `k'`, los nombres del catálogo y, para los
 * lotes al barrer, su reparto guardado y las versiones de M12 con que se repartieron (`leerRepartosPorId`, sin filtrar por vigente: R6).
 */
async function contextoDe(d: Db, semillas: Semillas): Promise<Salida<ContextoLeido>> {
  const [w, k, nombres] = await Promise.all([mundoAlcanzado(d, semillas), kPrimaDe(d), nombresDeCatalogo(d)]);
  if (w.respuesta) return falla(w.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  if (nombres.respuesta) return falla(nombres.respuesta);
  const ix = w.data;
  const lotes = ix.m.lineas.filter((l) => l.tipo !== "especifica").map((l) => l.id);
  const repartosDb = lotes.length === 0 ? { data: [], error: null } : await leerRepartosDeLineas(d, lotes);
  if (repartosDb.error) return fallaDb(repartosDb.error, "agrupadores: leer los repartos");
  const repartos = repartosDb.data.map(repartoRegistro);
  const versiones = await leerRepartosPorId(d, [...new Set(repartos.map((r) => r.reparto_id).filter((x): x is string => x !== null))]);
  if (versiones.respuesta) return falla(versiones.respuesta);
  const n = nombres.data;
  const ctx: ContextoMovimiento = {
    k_prima: k.data,
    viajes: ix.m.viajes,
    embarques: ix.m.embarques,
    paquetes: ix.m.paquetes,
    asignaciones: ix.m.asignaciones,
    compras: ix.m.compras,
    lineas: ix.m.lineas,
    entregas: ix.m.entregas,
    repartos,
    recepciones: ix.m.recepciones,
    recepciones_vinculadas: ix.m.recepciones_vinculadas,
    viaje_de_compra: ix.m.viaje_de_compra,
    repartos_por_id: new Map(versiones.data.map((v) => [v.reparto_id, v])),
    nodos: n.nodos,
    etiquetas_linea: new Map(ix.m.lineas.map((l) => [l.id, etiquetaDeLinea(l, n)])),
  };
  return listo({ ix, ctx });
}

/** La solicitud con la revisión VIGENTE de cada compra (lo que cambia entre una vista previa y escribir; R19). */
function conRevisionesVigentes(s: SolicitudMovimiento, ix: Ix): SolicitudMovimiento {
  const revisionDeEntrega = (entregaId: string): number | null => {
    const e = ix.entrega.get(entregaId);
    const l = e ? ix.linea.get(e.linea_id) : undefined;
    return (l ? ix.compra.get(l.compra_id)?.revision : undefined) ?? null;
  };
  if (s.operacion === "asignar") return { ...s, items: s.items.map((i) => ({ ...i, compra_revision: revisionDeEntrega(i.entrega_id) ?? i.compra_revision })) };
  if (s.operacion === "quitar") {
    return { ...s, asignaciones: s.asignaciones.map((a) => ({ ...a, compra_revision: revisionDeEntrega(ix.m.asignaciones.find((x) => x.id === a.id)?.entrega_id ?? "") ?? a.compra_revision })) };
  }
  return s;
}

type PlanListo = Extract<ResultadoPlanMovimiento | ResultadoPlanFechas, { ok: true }>;

export type OpcionesMovimiento = { previsualizar: boolean; huella_plan?: string };

/** Lo mínimo de un plan listo para `ejecutar`: su vista (con la huella) y lo que se manda a la base. Mover OC y Partir agregan campos. */
type PlanBase = { ok: true; vista: { huella_plan: string; avisos: AvisoDetalleApi[] }; aplicable: PlanAplicable };
/** Rechazo de un plan puro; `detalle_completo` (08m): el detalle es el mensaje entero (`respuestaDeMotivo`). */
type RechazoDePlan = { ok: false; motivo: MotivoFuncionAgrupador; detalle?: string; detalle_completo?: true };

type ResultadoMovimiento<P extends PlanBase = PlanListo> =
  | { tipo: "vista"; vista: P["vista"] }
  | { tipo: "aplicado"; plan: P; ctx: ContextoLeido; resultado: Record<string, unknown> };

/** Arma el plan sobre lo leído; `vigentes` pide rehacerlo con las revisiones vigentes de las compras (el reintento tras `compra_cambio`). */
type Planificar<P extends PlanBase = PlanListo> = (c: ContextoLeido, vigentes: boolean) => P | RechazoDePlan;

/**
 * Cuándo exige `ejecutar` la `huella_plan` de la vista previa al aplicar: `nunca` (lo de 08b), `si_cambia_mes` (08b-1b §2.10, F44: solo si
 * el plan mueve entregas de mes) o `siempre` (08m, R-15: Mover OC y Partir). Sin ella, o distinta de la recalculada, `409 plan_cambio`.
 */
export type ExigirHuella = "nunca" | "si_cambia_mes" | "siempre";

type AjustesEjecutar<P extends PlanBase> = {
  exigirHuella?: ExigirHuella;
  /** Cómo se escribe el plan; por defecto `aplicar_movimiento_agrupador`. Partir usa `embarque_partir` (08m §3.6). */
  aplicar?: (d: Db, plan: P, actor: ActorAgrupador) => Promise<RespuestaRpc>;
};

const fallaDeRechazo = (r: RechazoDePlan): Salida<never> => fallaMotivo(r.motivo, r.detalle, r.detalle_completo === true);

/**
 * El núcleo de todo movimiento (§3, R19). Lee, arma el plan con la regla pura y, si no es una vista previa, lo aplica con
 * `aplicar_movimiento_agrupador`. Si la compra cambió (la regla pura o la función dicen `compra_cambio`): sin `huella_plan` no hay
 * reintento (`409 compra_cambio`); con ella, se relee, se rehace el plan con las revisiones vigentes y SOLO SI LA HUELLA NUEVA ES IDÉNTICA
 * se reintenta una vez; si no, `409 plan_cambio`. La revisión del EMBARQUE nunca se refresca (`agrupador_cambio`: recarga la pantalla).
 * `exigirHuella` (`ExigirHuella`): con `si_cambia_mes` (08b-1b §2.10, F44) el plan que mueve entregas de mes exige la `huella_plan` de la vista
 * previa y que coincida con la del plan recalculado ahora (`409 plan_cambio`); si ningún mes cambia no se pide. Con `siempre` (08m) se
 * exige en todo caso. `aplicar` (08m): la función que escribe; por defecto `aplicar_movimiento_agrupador`.
 */
async function ejecutar<P extends PlanBase = PlanListo>(
  d: Db,
  usuario: UsuarioAgrupadores,
  planificar: Planificar<P>,
  semillas: Semillas,
  opciones: OpcionesMovimiento,
  ajustes: AjustesEjecutar<P> = {},
): Promise<Salida<ResultadoMovimiento<P>>> {
  const exigir = ajustes.exigirHuella ?? "nunca";
  const aplicar = ajustes.aplicar ?? ((db: Db, plan: P, actor: ActorAgrupador) => rpcAplicarMovimientoAgrupador(db, { plan: plan.aplicable, actor }));
  const c1 = await contextoDe(d, semillas);
  if (c1.respuesta) return falla(c1.respuesta);
  const plan1 = planificar(c1.data, false);
  if (opciones.previsualizar) return plan1.ok ? listo({ tipo: "vista" as const, vista: plan1.vista }) : fallaDeRechazo(plan1);
  if (plan1.ok && exigir !== "nunca" && (exigir === "siempre" || cambiaAlgunMes(plan1.aplicable, c1.data.ctx.entregas)) && !puedeReintentar(opciones.huella_plan, plan1.vista.huella_plan)) {
    return fallaMotivo("plan_cambio");
  }

  let obsoleto = !plan1.ok && plan1.motivo === "compra_cambio";
  if (plan1.ok) {
    const r1 = await aplicar(d, plan1, actorDe(usuario));
    if (r1.error || !esRegistro(r1.data) || r1.data.ok === true || r1.data.motivo !== "compra_cambio") {
      const leido = leerRpc(r1, "agrupadores: aplicar el movimiento");
      return leido.respuesta ? falla(leido.respuesta) : listo({ tipo: "aplicado" as const, plan: plan1, ctx: c1.data, resultado: leido.data });
    }
    obsoleto = true;
  }
  if (!obsoleto) return plan1.ok ? fallaMensaje("No se pudo completar la operación.", 500, "error_interno") : fallaDeRechazo(plan1);

  // La compra cambió: sin huella no hay reintento.
  if (opciones.huella_plan === undefined) return fallaMotivo("compra_cambio");
  const c2 = await contextoDe(d, semillas);
  if (c2.respuesta) return falla(c2.respuesta);
  const plan2 = planificar(c2.data, true);
  if (!plan2.ok) return fallaDeRechazo(plan2);
  if (!puedeReintentar(opciones.huella_plan, plan2.vista.huella_plan)) return fallaMotivo("plan_cambio");
  const r2 = await aplicar(d, plan2, actorDe(usuario));
  const leido = leerRpc(r2, "agrupadores: aplicar el movimiento");
  if (leido.respuesta) {
    // Cambió otra vez entre la relectura y escribir: la vista previa ya no vale.
    if (!r2.error && esRegistro(r2.data) && r2.data.motivo === "compra_cambio") return fallaMotivo("plan_cambio");
    return falla(leido.respuesta);
  }
  return listo({ tipo: "aplicado" as const, plan: plan2, ctx: c2.data, resultado: leido.data });
}

/**
 * Ejecuta un movimiento. `embarqueRespuesta` es el embarque cuyo detalle se devuelve al escribir (el de la ruta; en `mover_paquete`, el de
 * destino, donde el paquete vive ahora). Con `previsualizar`, devuelve el `PlanMovimientoApi` sin escribir nada.
 */
export async function moverEntregas(
  d: Db,
  usuario: UsuarioAgrupadores,
  solicitud: SolicitudMovimiento,
  opciones: OpcionesMovimiento,
): Promise<Salida<PlanMovimientoApi | RespuestaMovimientoApi>> {
  const r = await ejecutar(d, usuario, (c, vigentes) => planificarMovimiento(vigentes ? conRevisionesVigentes(solicitud, c.ix) : solicitud, c.ctx), semillasDe(solicitud), opciones, {
    exigirHuella: solicitud.operacion === "mover_a_paquete" ? "si_cambia_mes" : "nunca",
  });
  if (r.respuesta) return falla(r.respuesta);
  if (r.data.tipo === "vista") return listo(r.data.vista);

  const embarqueRespuesta = solicitud.operacion === "mover_paquete" ? solicitud.embarque_destino_id : solicitud.embarque_id;
  return respuestaDeAplicado(d, r.data, embarqueRespuesta);
}

/** El agrupador que creó `embarque_partir` (08m §2.2 paso 7). */
type CreadoPartir = { tipo: "paquete" | "embarque"; id: string; codigo: string; revision: number };

/** `creado` de la salida de `embarque_partir`, si viene bien formado. */
function creadoDe(resultado: Record<string, unknown>): CreadoPartir | null {
  const c = resultado.creado;
  if (!esRegistro(c) || (c.tipo !== "paquete" && c.tipo !== "embarque") || typeof c.id !== "string" || typeof c.codigo !== "string") return null;
  return { tipo: c.tipo, id: c.id, codigo: c.codigo, revision: Number(c.revision) };
}

/**
 * La respuesta de un movimiento aplicado: el detalle del embarque pedido, los otros embarques tocados (con su revisión nueva) y las compras
 * tocadas. `creado` (08m, I-3, R-21): el agrupador que creó `embarque_partir`; el marcador `"nuevo"` del plan se sustituye por su id real, su
 * código y su revisión antes de responder (nunca sale `"nuevo"` ni «—»).
 */
async function respuestaDeAplicado<P extends PlanBase>(
  d: Db,
  aplicado: Extract<ResultadoMovimiento<P>, { tipo: "aplicado" }>,
  embarqueRespuesta: string,
  creado: CreadoPartir | null = null,
): Promise<Salida<RespuestaMovimientoApi>> {
  const { plan, ctx, resultado } = aplicado;
  const detalle = await detalleDe(d, embarqueRespuesta);
  if (detalle.respuesta) return falla(detalle.respuesta);
  const revisiones = new Map((Array.isArray(resultado.embarques) ? resultado.embarques.filter(esRegistro) : []).map((e) => [String(e.id), Number(e.revision)]));
  const tocados = plan.aplicable.embarques
    .map((e) => (e.id === ID_AGRUPADOR_NUEVO && creado?.tipo === "embarque" ? { ...e, id: creado.id, codigo: creado.codigo, creadoRevision: creado.revision } : { ...e, codigo: ctx.ix.embarque.get(e.id)?.codigo ?? "—", creadoRevision: null }))
    .filter((e) => e.id !== embarqueRespuesta && e.id !== ID_AGRUPADOR_NUEVO)
    .map((e) => ({ id: e.id, codigo: e.codigo, revision: revisiones.get(e.id) ?? e.creadoRevision ?? e.revision + 1 }));
  // Solo las compras TOCADAS (0034): puede ser `[]`. Las demás del plan conservan su revisión, así que no se inventa ninguna.
  const compras = Array.isArray(resultado.compras) ? resultado.compras.filter(esRegistro).map((c) => ({ id: String(c.id), revision: Number(c.revision) })) : [];
  return listo({ embarque: detalle.data, embarques_tocados: tocados, compras, avisos: plan.vista.avisos });
}

// ─── 08m · Mover OC a otro embarque y partir el ingreso (ficha 08m, §3.6) ───

/** Ids de los embarques (de `ids`) con una validación abierta contra «Por recibir» (08f), para el aviso `validacion_caduca`. */
async function validacionesAbiertasDe(d: Db, ids: readonly string[]): Promise<Salida<string[]>> {
  const r = await leerValidacionesAbiertas(d, ids);
  if (r.error) return fallaDb(r.error, "agrupadores: leer las validaciones abiertas");
  return listo([...new Set(r.data.map((v) => v.embarque_id))]);
}

/**
 * `POST /api/compras/embarques/[id]/mover-oc` (08m §3.6, R-1, R-15): lleva las OCs elegidas, enteras, del embarque de la ruta a otro. Con
 * `previsualizar` devuelve la `VistaMoverOcApi` sin escribir; al aplicar exige SIEMPRE la `huella_plan` de la vista previa (M-6).
 * Escribe con `aplicar_movimiento_agrupador` (operación `pasar_pendientes`, acción `mover_oc`).
 */
export async function moverOc(
  d: Db,
  usuario: UsuarioAgrupadores,
  id: string,
  cuerpo: MoverOc,
  opciones: { previsualizar: boolean },
): Promise<Salida<VistaMoverOcApi | RespuestaMovimientoApi>> {
  const abiertas = await validacionesAbiertasDe(d, [id, cuerpo.embarque_destino_id]);
  if (abiertas.respuesta) return falla(abiertas.respuesta);
  const entrada = {
    embarque_id: id,
    revision: cuerpo.revision,
    compras: cuerpo.compras,
    embarque_destino_id: cuerpo.embarque_destino_id,
    revision_destino: cuerpo.revision_destino,
    paquete_destino_id: cuerpo.paquete_destino_id,
    causa: cuerpo.causa,
    motivo: cuerpo.motivo,
    validaciones_abiertas: abiertas.data,
    puede_cancelar: puedeAgrupador(usuario.rol, "cancelar"),
  };
  // Semillas: el origen, el destino (con su paquete) y las OCs elegidas (para nombrar en el error una OC que no está en el origen, M7).
  const semillas: Semillas = { embarques: [id, cuerpo.embarque_destino_id], paquetes: cuerpo.paquete_destino_id ? [cuerpo.paquete_destino_id] : [], compras: cuerpo.compras };
  const r = await ejecutar(d, usuario, (c) => planMoverOc(entrada, c.ctx), semillas, { previsualizar: opciones.previsualizar, huella_plan: cuerpo.huella_plan }, { exigirHuella: "siempre" });
  if (r.respuesta) return falla(r.respuesta);
  if (r.data.tipo === "vista") return listo(r.data.vista);
  return respuestaDeAplicado(d, r.data, id);
}

/**
 * `POST /api/compras/embarques/[id]/partir` (08m §3.6, R-3 a R-10, R-14, R-15, R-21): parte lo pendiente elegido del embarque de la ruta hacia
 * un paquete nuevo del mismo embarque o un embarque nuevo, todo o nada con `embarque_partir`. Con `previsualizar` devuelve la `VistaPartirApi`
 * sin escribir ni consumir códigos; al aplicar exige SIEMPRE la `huella_plan`. La respuesta trae el id y el código reales del agrupador creado.
 */
export async function partirEmbarque(
  d: Db,
  usuario: UsuarioAgrupadores,
  id: string,
  cuerpo: Partir,
  opciones: { previsualizar: boolean },
): Promise<Salida<VistaPartirApi | RespuestaPartirApi>> {
  const abiertas = await validacionesAbiertasDe(d, [id]);
  if (abiertas.respuesta) return falla(abiertas.respuesta);
  const comun = {
    embarque_id: id,
    revision: cuerpo.revision,
    items: cuerpo.items,
    causa: cuerpo.causa,
    motivo: cuerpo.motivo,
    validaciones_abiertas: abiertas.data,
    puede_cancelar: puedeAgrupador(usuario.rol, "cancelar"),
  };
  const entrada = cuerpo.modo === "paquete" ? { ...comun, modo: "paquete" as const, paquete: cuerpo.paquete } : { ...comun, modo: "embarque" as const, embarque: cuerpo.embarque };
  type PlanPartir = Extract<ResultadoPartir, { ok: true }>;
  const r = await ejecutar<PlanPartir>(d, usuario, (c) => planPartir(entrada, c.ctx), { embarques: [id] }, { previsualizar: opciones.previsualizar, huella_plan: cuerpo.huella_plan }, {
    exigirHuella: "siempre",
    aplicar: (db, plan, actor) => rpcEmbarquePartir(db, { plan: plan.planFuncion, actor }),
  });
  if (r.respuesta) return falla(r.respuesta);
  if (r.data.tipo === "vista") return listo(r.data.vista);
  const creado = creadoDe(r.data.resultado);
  if (creado === null) {
    console.error("agrupadores: embarque_partir respondió sin el agrupador creado");
    return fallaMensaje("No se pudo completar la operación. Inténtalo de nuevo.", 500, "error_interno");
  }
  const respuesta = await respuestaDeAplicado(d, r.data, id, creado);
  if (respuesta.respuesta) return falla(respuesta.respuesta);
  return listo({ ...respuesta.data, creado: { tipo: creado.tipo, id: creado.id, codigo: creado.codigo } });
}

/** Ahora mismo en Lima (`aaaa-mm-dd` y `hh:mm`), para la integridad de los hitos que ya ocurrieron (I7). */
export function ahoraEnLima(ahora: Date = new Date()): AhoraLima {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(ahora);
  const v = (t: string) => partes.find((x) => x.type === t)?.value ?? "00";
  return { fecha: `${v("year")}-${v("month")}-${v("day")}`, hora: `${v("hour")}:${v("minute")}` };
}

/** Los campos de `CambiarFechas` que el plan puro entiende (clave ausente = no cambia). */
function entradaDeFechas(embarqueId: string, c: CambiarFechas, ahora: AhoraLima): EntradaCambiarFechas {
  return {
    embarque_id: embarqueId,
    revision: c.revision,
    ...(c.fecha_zarpe === undefined ? {} : { fecha_zarpe: c.fecha_zarpe }),
    ...(c.fecha_arribo === undefined ? {} : { fecha_arribo: c.fecha_arribo }),
    ...(c.fecha_ingreso_cd === undefined ? {} : { fecha_ingreso_cd: c.fecha_ingreso_cd }),
    ...(c.inicio_operativo === undefined ? {} : { inicio_operativo: c.inicio_operativo }),
    ...(c.fecha_ingreso_stock === undefined ? {} : { fecha_ingreso_stock: c.fecha_ingreso_stock }),
    ...(c.hito_confirmado === undefined ? {} : { hito_confirmado: c.hito_confirmado }),
    ...(c.motivo === undefined ? {} : { motivo: c.motivo }),
    ...(c.causa === undefined ? {} : { causa: c.causa }),
    ahora,
  };
}

/**
 * `POST /api/compras/embarques/[id]/fechas` (08b-1b §3.2): cambia cualquier hito del embarque. Con `previsualizar` devuelve el `PlanFechasApi`
 * sin escribir. La `huella_plan` solo se exige si algún mes cambia (F44); motivo y causa, solo si reprograma (los pide el plan puro).
 */
export async function cambiarFechasEmbarque(d: Db, usuario: UsuarioAgrupadores, id: string, cuerpo: CambiarFechas, opciones: { previsualizar: boolean }): Promise<Salida<PlanFechasApi | RespuestaMovimientoApi>> {
  const ahora = ahoraEnLima();
  const r = await ejecutar(d, usuario, (c) => planCambiarFechas(entradaDeFechas(id, cuerpo, ahora), c.ctx), { embarques: [id] }, { previsualizar: opciones.previsualizar, huella_plan: cuerpo.huella_plan }, { exigirHuella: "si_cambia_mes" });
  if (r.respuesta) return falla(r.respuesta);
  if (r.data.tipo === "vista") return listo(r.data.vista as PlanFechasApi);
  return respuestaDeAplicado(d, r.data, id);
}

/**
 * `POST /api/compras/paquetes/[id]/ingreso` (08b-1b §3.2): fija, cambia o suelta (`null`) el ingreso al stock propio de un paquete. Tras leer
 * (y antes de planificar) comprueba que el paquete SIGUE en el embarque de la revisión que trae el cuerpo: si lo movieron mientras tanto,
 * `409 agrupador_cambio`. Si queda antes de la llegada del embarque, el plan lo sube al piso y avisa `ingreso_paquete_ajustado`.
 */
export async function ingresoDePaquete(d: Db, usuario: UsuarioAgrupadores, paqueteId: string, cuerpo: IngresoPaquete, opciones: { previsualizar: boolean }): Promise<Salida<PlanFechasApi | RespuestaMovimientoApi>> {
  const p = await leerPaquetePorId(d, paqueteId);
  if (p.error) return fallaDb(p.error, "agrupadores: leer el paquete");
  if (!p.data) return noEncontrado();
  const embarqueId = p.data.embarque_id;
  const ahora = ahoraEnLima();
  const planificar: Planificar = (c) => {
    // El candado de la función ya fue tomado por la lectura vigente: si el paquete cambió de embarque, el plan de otro embarque no vale.
    const vigente = c.ctx.paquetes.find((x) => x.id === paqueteId);
    if (vigente && vigente.embarque_id !== embarqueId) return { ok: false, motivo: "agrupador_cambio", detalle: `El paquete ${vigente.codigo} ya no es de este embarque.` };
    return planIngresoPaquete({ paquete_id: paqueteId, revision_embarque: cuerpo.revision_embarque, fecha_ingreso_stock: cuerpo.fecha_ingreso_stock, ...(cuerpo.motivo === undefined ? {} : { motivo: cuerpo.motivo }), ...(cuerpo.causa === undefined ? {} : { causa: cuerpo.causa }), ahora }, c.ctx);
  };
  const r = await ejecutar(d, usuario, planificar, { embarques: [embarqueId], paquetes: [paqueteId] }, { previsualizar: opciones.previsualizar, huella_plan: cuerpo.huella_plan }, { exigirHuella: "si_cambia_mes" });
  if (r.respuesta) return falla(r.respuesta);
  if (r.data.tipo === "vista") return listo(r.data.vista as PlanFechasApi);
  return respuestaDeAplicado(d, r.data, embarqueId);
}

// ─── 08e · «Por cerrar»: llegadas vencidas, cerrar sin mover stock, deshacer y reprogramar (ficha 08e, §4.2) ───

/** Lo que pide `llegadas.ts` de un embarque (el mes de ingreso es `periodo_llegada`, ya calculado al armar el mundo). */
const embarqueLlegada = (e: EmbarqueRegistro): EmbarqueLlegada => ({
  id: e.id,
  codigo: e.codigo,
  nombre: e.nombre,
  estado: e.estado,
  revision: e.revision,
  mes: e.periodo_llegada,
  fecha_llegada_estimada: e.fecha_llegada_estimada,
  fecha_ingreso_estimada: e.fecha_ingreso_estimada,
  fecha_llegada_real: e.fecha_llegada_real,
});

/** Las asignaciones de la tarjeta de 08f (`asignacionesTarjeta`, la MISMA entrada que la insignia) más su entrega y si lo recibido es estimado. */
function asignacionesLlegada(ix: Ix, e: EmbarqueRegistro): AsignacionLlegada[] {
  const registro = new Map((ix.asigDeEmbarque.get(e.id) ?? []).map((a) => [a.id, a]));
  const salida: AsignacionLlegada[] = [];
  for (const t of asignacionesTarjeta(ix, e)) {
    const a = registro.get(t.id);
    const entrega = a ? ix.entrega.get(a.entrega_id) : undefined;
    if (!a || !entrega) continue;
    salida.push({ ...t, entrega_id: entrega.id, linea_id: entrega.linea_id, periodo_entrega: mesDe(entrega.periodo), estimada: ix.pend.get(a.id)?.estimada ?? false });
  }
  return salida;
}

const compraLlegada = (c: CompraRegistro): CompraLlegada => ({
  id: c.id,
  numero: c.numero,
  numero_oc: c.numero_oc ?? null,
  estado: c.estado,
  etapa: etapaDeCompra(c),
  revision: c.revision,
  proveedor: { id: c.proveedor_id, nombre: c.proveedor_nombre },
  fecha_compra: c.fecha_compra,
});

/** La entrada de `llegadasVencidas` con el mundo leído (`embarques`: todos por defecto; una reprogramación pasa solo el suyo). */
function entradaLlegadas(ix: Ix, kPrima: Mes, embarques: readonly EmbarqueRegistro[] = ix.m.embarques): EntradaLlegadas {
  const sueltas: ParteSueltaLlegada[] = [];
  for (const s of ix.pendSuelta.values()) {
    const compraId = ix.linea.get(s.linea_id)?.compra_id;
    if (compraId) sueltas.push({ compra_id: compraId, linea_id: s.linea_id, entrega_id: s.entrega_id, periodo: s.periodo, pendiente: s.pendiente, estimada: s.estimada });
  }
  return {
    k_prima: kPrima,
    embarques: embarques.map((e) => ({
      embarque: embarqueLlegada(e),
      asignaciones: asignacionesLlegada(ix, e),
      paquetes: ix.m.paquetes.filter((p) => p.embarque_id === e.id).map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, estado: p.estado, fecha_ingreso: p.fecha_ingreso_estimada })),
    })),
    compras: ix.m.compras.map(compraLlegada),
    sueltas,
  };
}

function grupoLlegadaApi(ix: Ix, g: LlegadaEmbarque | LlegadaCompra): GrupoLlegadaApi | null {
  if (g.tipo === "compra") {
    const c = g.compra;
    return {
      tipo: "compra",
      id: c.id,
      rotulo: g.rotulo,
      compra: { id: c.id, numero: c.numero, numero_oc: c.numero_oc, revision: c.revision, proveedor: c.proveedor, fecha_compra: c.fecha_compra },
      vencido: g.vencido,
      meses: g.meses,
      lineas: g.lineas,
      entregas: g.entregas.map((x) => ({ linea_id: x.linea_id, entrega_id: x.entrega_id, periodo: x.periodo, unidades: x.pendiente })),
      estimado: g.estimado,
      bloqueo_cierre: bloqueoDeCierre([], g.bloqueos, false),
    };
  }
  const e = ix.embarque.get(g.embarque.id);
  if (!e) return null;
  return {
    tipo: "embarque",
    id: e.id,
    rotulo: g.rotulo,
    embarque: embarqueApi(ix, e),
    vencido: g.vencido,
    vencido_posibles: g.vencido_posibles,
    meses: g.meses,
    paquetes: g.partes.map((p) => ({
      paquete: p.paquete ? { id: p.paquete.id, codigo: p.paquete.codigo, nombre: p.paquete.nombre, ingreso_propio: p.paquete.ingreso_propio, fecha_ingreso: p.paquete.fecha_ingreso } : null,
      meses: p.meses,
      vencido: p.vencido,
      vencido_posibles: p.vencido_posibles,
      compras: p.compras,
      estimado: p.estimado,
      desalineadas: p.desalineadas,
      fija_paquete: p.paquete && !p.paquete.ingreso_propio ? fechaFijadaPaquete(g.embarque) : null,
      estado_embarque_despues: p.recepciones.length === 0 ? null : estadoTrasCerrar(g, p.recepciones),
      // 08o: `sin_oc_vencido` manda sobre la fecha de compra; mixto = la parte tiene algo firme vencido.
      bloqueo_cierre: bloqueoDeCierre(p.sin_oc, p.bloqueos, p.vencido > 0),
    })),
    no_vencido: g.no_vencido,
    compras: g.compras,
    estimado: g.estimado,
    borradores_excluidos: g.borradores_excluidos,
    desalineadas: g.desalineadas,
    estado_embarque_despues: g.recepciones.length === 0 ? null : estadoTrasCerrar(g, g.recepciones),
    bloqueo_cierre: bloqueoDeCierre(g.sin_oc, g.bloqueos, g.vencido > 0),
  };
}

const estadoEmbarqueONulo = (v: string | null): EstadoEmbarque | null => ESTADOS_EMBARQUE.find((x) => x === v) ?? null;

/** Una fila de `compra_cierres_llegada` para «Cerradas en los últimos 60 días», con sus rótulos resueltos con el mundo leído. */
function cierreApi(ix: Ix, c: CierreLlegadaDb): CierreApi {
  const tipo = elegir(TIPOS_CIERRE, c.tipo, "embarque");
  const e = c.embarque_id ? ix.embarque.get(c.embarque_id) : undefined;
  const p = c.paquete_id ? ix.paquete.get(c.paquete_id) : undefined;
  const compra = c.compra_id ? ix.compra.get(c.compra_id) : undefined;
  const codigoE = e?.codigo ?? "—";
  const rotulo =
    tipo === "paquete" ? rotuloPaquete(p?.codigo ?? "—", codigoE) : tipo === "compra" ? rotuloCompra({ numero: compra?.numero ?? "—", numero_oc: compra?.numero_oc ?? null }) : rotuloEmbarque(codigoE);
  const lista: unknown[] = Array.isArray(c.compras) ? c.compras : [];
  return {
    id: c.id,
    lote_id: c.lote_id,
    tipo,
    rotulo,
    embarque: c.embarque_id ? { id: c.embarque_id, codigo: codigoE } : null,
    paquete: c.paquete_id ? { id: c.paquete_id, codigo: p?.codigo ?? "—" } : null,
    compra: c.compra_id ? { id: c.compra_id, numero: compra?.numero ?? "—", numero_oc: compra?.numero_oc ?? null } : null,
    k_prima: mesDe(c.k_prima),
    unidades: c.unidades,
    compras: lista.filter(esRegistro).map((x) => ({ compra_id: String(x.compra_id ?? ""), numero: String(x.numero ?? ""), unidades: Number(x.unidades ?? 0) })),
    estado_embarque_antes: estadoEmbarqueONulo(c.estado_embarque_antes),
    estado_embarque_despues: estadoEmbarqueONulo(c.estado_embarque_despues),
    paquete_ingreso_fijado: c.paquete_ingreso_fijado,
    nota: c.nota,
    por: { perfil_id: c.perfil_id, nombre: c.usuario_nombre },
    at: c.created_at,
    revertido: c.revertido_at ? { at: c.revertido_at, por: { perfil_id: c.revertido_por_id, nombre: c.revertido_por_nombre }, motivo: c.motivo_reversion } : null,
  };
}

/** Desde cuándo se listan los cierres recientes (instante ISO). */
export const desdeCierresRecientes = (ahora: Date = new Date()): string => new Date(ahora.getTime() - DIAS_CIERRES_RECIENTES * 86_400_000).toISOString();

/**
 * `GET /api/compras/llegadas` (08e §4.2, §5.2): los embarques y las compras sin embarque con algo vencido respecto de `k'`, los embarques
 * vacíos vencidos y los cierres de los últimos 60 días. Cada embarque trae su `EmbarqueApi` de 08f (la misma tarjeta, con la insignia
 * «Ingreso vencido»). `?solo=mios`: los embarques de los que soy responsable efectivo y TODAS las compras sin embarque (no tienen
 * responsable; «Mis embarques» de la pantalla las conserva). Sin mes
 * publicado, `{ estado: "sin_mes" }`. Lecturas FIJAS en paralelo, más el resumen de hitos de los embarques de la lista.
 */
export async function leerLlegadas(d: Db, usuario: UsuarioAgrupadores, q: { solo?: "mios" }, ahora: Date = new Date()): Promise<Salida<LlegadasApi>> {
  const [w, nombres, k, abiertas, cierres] = await Promise.all([mundoCompleto(d), nombresDeCatalogo(d), kPrimaDe(d), leerValidacionesAbiertas(d), leerCierresRecientes(d, desdeCierresRecientes(ahora))]);
  if (w.respuesta) return falla(w.respuesta);
  if (nombres.respuesta) return falla(nombres.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  if (abiertas.error) return fallaDb(abiertas.error, "llegadas: leer las validaciones de los embarques");
  if (cierres.error) return fallaDb(cierres.error, "llegadas: leer los cierres recientes");
  if (k.data === null) return listo({ estado: "sin_mes" as const });
  const ix = w.data;
  conTarjetas(ix, nombres.data, k.data, abiertas.data);
  const ll = llegadasVencidas(entradaLlegadas(ix, k.data));
  const mios = q.solo === "mios";
  const esDeUsuario = (embarqueId: string) => {
    const e = ix.embarque.get(embarqueId);
    return e !== undefined && esMio(responsableDeEmbarque(ix, e).efectivo, usuario.id);
  };
  // Como «Mis embarques» de la pantalla: el filtro solo descarta embarques ajenos; las compras sin embarque (sin responsable) se quedan.
  const grupos = ll.grupos.filter((g) => !mios || g.tipo === "compra" || esDeUsuario(g.embarque.id));
  const vacios = ll.vacios.filter((v) => !mios || esDeUsuario(v.embarque.id));
  const resumenes = await cargarResumenes(d, ix, grupos.flatMap((g) => (g.tipo === "embarque" ? [g.embarque.id] : [])));
  if (resumenes.respuesta) return falla(resumenes.respuesta);
  const recientes = recortarCierres(cierres.data, MAX_CIERRES_RECIENTES);
  return listo({
    estado: "ok" as const,
    k_prima: ll.k_prima,
    periodo_actual: ll.periodo_actual,
    grupos: grupos.map((g) => grupoLlegadaApi(ix, g)).filter((g): g is GrupoLlegadaApi => g !== null),
    vacios: vacios.map((v): EmbarqueVacioApi => {
      const e = ix.embarque.get(v.embarque.id) as EmbarqueRegistro;
      return { id: e.id, codigo: e.codigo, nombre: e.nombre, rotulo: v.rotulo, estado: e.estado, periodo_llegada: e.periodo_llegada, fecha_llegada_estimada: e.fecha_llegada_estimada, revision: e.revision, responsable_efectivo: responsableDeEmbarque(ix, e).efectivo };
    }),
    totales: totalesLlegadas(grupos),
    // Sin `?solo=mios`: el conteo de la pestaña «Por cerrar (n)» que ve también el comprador (el resumen de la alerta exige rol).
    totales_todos: ll.totales,
    cierres_recientes: recientes.filas.map((c) => cierreApi(ix, c)),
    cierres_truncado: recientes.truncado,
  });
}

/**
 * `GET /api/compras/llegadas/resumen` (la alerta de 08e §5.1; admin y planner): cuántas llegadas vencidas y cuántas unidades. NUNCA falla:
 * si una lectura no entra (o lanza) o no hay mes publicado, `{ estado: "no_disponible" }`. Lee solo el mundo y `k'` (sin nombres ni hitos).
 */
export async function resumenLlegadas(d: Db): Promise<ResumenLlegadasApi> {
  try {
    const [w, k] = await Promise.all([mundoCompleto(d), kPrimaDe(d)]);
    if (w.respuesta || k.respuesta || k.data === null) return { estado: "no_disponible" };
    const ll = llegadasVencidas(entradaLlegadas(w.data, k.data));
    return { estado: "ok", k_prima: ll.k_prima, periodo_actual: ll.periodo_actual, ...ll.totales };
  } catch (e) {
    console.error("llegadas: el resumen de la alerta falló:", e instanceof Error ? sanearMensajeDb(e.message) : e);
    return { estado: "no_disponible" };
  }
}

/** Textos propios de «Por cerrar» para motivos que en otros contextos significan otra cosa. */
const MENSAJES_CERRAR: Partial<Record<CodigoErrorAgrupador, string>> = {
  no_editable: "Una de las compras está cancelada o el paquete ya no está abierto: recarga la lista.",
  no_pertenece: "Lo que ibas a cerrar cambió mientras lo mirabas: recarga la lista.",
  excede_pendiente: "Lo pendiente cambió desde la vista previa (alguien registró un ingreso): recarga la lista.",
  // B1: la mercadería ya está en el stock de ese mes; reprogramarla la contaría dos veces. Se corrige la fecha de la compra.
  recepcion_antes_de_compra: TEXTO_FECHA_COMPRA_POSTERIOR,
};
const MENSAJES_DESHACER: Partial<Record<CodigoErrorAgrupador, string>> = {
  saldo_cerrado: "Una de las compras de este cierre se canceló después (saldo cerrado): deshacerlo convertiría lo cerrado en cancelado.",
  // 0051 (M2): también si el embarque o el paquete del cierre está cancelado.
  no_editable: "Una de las compras de este cierre, su embarque o su paquete está cancelado: no se puede deshacer.",
  no_encontrado: "No encontramos ese cierre.",
};
const MENSAJES_REPROGRAMAR: Partial<Record<CodigoErrorAgrupador, string>> = {
  no_editable: "La compra ya no está confirmada (se recibió o se canceló): recarga la lista.",
  no_pertenece: "Las entregas de la compra cambiaron mientras las mirabas: recarga la lista.",
  excede_entrega: "Parte de lo vencido ya no está libre en su entrega (se asignó o se cerró): recarga la lista.",
  embarque_con_recepciones: "Este embarque tiene partes cerradas sin mover stock: pasa lo pendiente a un paquete y reprograma el paquete, o pásalo a otro embarque.",
};

/** Respuesta de `cerrar_llegadas`, `deshacer_cierre_llegada` o `reprogramar_compra_suelta`, con los textos propios del contexto. */
function leerRpcLlegadas(r: RespuestaRpc, contexto: string, propios: Partial<Record<CodigoErrorAgrupador, string>>): Salida<Record<string, unknown>> {
  if (r.error) return fallaErrorRpc(r.error, contexto);
  if (!esRegistro(r.data) || typeof r.data.ok !== "boolean") {
    console.error(`${contexto}: respuesta inesperada de la función de la base`);
    return fallaMensaje("No se pudo completar la operación. Inténtalo de nuevo.", 500, "error_interno");
  }
  if (r.data.ok) return listo(r.data);
  const motivo = r.data.motivo === "no_encontrada" ? "no_encontrado" : r.data.motivo;
  if (typeof motivo === "string" && esCodigoConocido(motivo)) {
    const propio = propios[motivo];
    if (propio) return falla(errorConCodigo(propio, ESTADO_HTTP_ERROR_AGRUPADOR[motivo], motivo));
  }
  return fallaMotivo(motivo);
}

const registros = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter(esRegistro) : []);

/**
 * `POST /api/compras/llegadas/cerrar` (08e §3.4, §4.2): cierra sin mover stock uno o varios grupos (embarques, compras sin embarque, o un
 * paquete solo). Comprueba `k'` (`periodo_cambio`), arma el plan con `planCerrar` y, con `previsualizar`, devuelve la vista previa con su
 * `huella_plan`. Al confirmar exige esa huella (`plan_cambio` si falta o cambió) y llama UNA vez a `cerrar_llegadas` (todo o nada).
 */
export async function cerrarLlegadas(d: Db, usuario: UsuarioAgrupadores, cuerpo: CerrarLlegadas, opciones: { previsualizar: boolean }): Promise<Salida<VistaCerrarLlegadasApi | RespuestaCerrarLlegadasApi>> {
  const [w, k] = await Promise.all([mundoCompleto(d), kPrimaDe(d)]);
  if (w.respuesta) return falla(w.respuesta);
  if (k.respuesta) return falla(k.respuesta);
  if (k.data === null || k.data !== cuerpo.k_prima) return fallaMotivo("periodo_cambio");
  const plan = planCerrar({ grupos: cuerpo.grupos, ...(cuerpo.nota === undefined ? {} : { nota: cuerpo.nota }) }, entradaLlegadas(w.data, k.data));
  if (!plan.ok) return fallaMotivo(plan.motivo, plan.detalle);
  if (opciones.previsualizar) return listo({ huella_plan: plan.huella_plan, k_prima: k.data, grupos: plan.grupos, unidades: plan.unidades, texto: plan.texto });
  if (cuerpo.huella_plan === undefined || cuerpo.huella_plan !== plan.huella_plan) return fallaMotivo("plan_cambio");

  const r = await rpcCerrarLlegadas(d, { plan: plan.plan, actor: actorDe(usuario) });
  const leido = leerRpcLlegadas(r, "llegadas: cerrar", MENSAJES_CERRAR);
  if (leido.respuesta) return falla(leido.respuesta);
  const x = leido.data;
  return listo({
    lote_id: String(x.lote_id ?? ""),
    cierres: registros(x.cierres).map((c) => ({ id: String(c.id), tipo: elegir(TIPOS_CIERRE, c.tipo, "embarque"), objeto_id: String(c.objeto_id), unidades: Number(c.unidades ?? 0) })),
    compras: registros(x.compras).map((c) => ({ id: String(c.id), revision: Number(c.revision) })),
    embarques: registros(x.embarques).map((e) => ({ id: String(e.id), revision: Number(e.revision), estado: elegir(ESTADOS_EMBARQUE, e.estado, "planificado") })),
  });
}

/** `POST /api/compras/llegadas/cierres/[id]/deshacer` (08e §3.5, §5.4): deshace un cierre entero, con motivo (la base lo comprueba todo). */
export async function deshacerCierre(d: Db, usuario: UsuarioAgrupadores, id: string, cuerpo: DeshacerCierre): Promise<Salida<RespuestaDeshacerCierreApi>> {
  const r = await rpcDeshacerCierreLlegada(d, { cierre_id: id, motivo: cuerpo.motivo, actor: actorDe(usuario) });
  const leido = leerRpcLlegadas(r, "llegadas: deshacer un cierre", MENSAJES_DESHACER);
  if (leido.respuesta) return falla(leido.respuesta);
  const x = leido.data;
  const e = esRegistro(x.embarque) ? x.embarque : null;
  return listo({
    cierre_id: String(x.cierre_id ?? id),
    compras: registros(x.compras).map((c) => ({ id: String(c.id), revision: Number(c.revision), estado: elegir(ESTADOS_COMPRA, c.estado, "confirmada") })),
    embarque: e ? { id: String(e.id), revision: Number(e.revision), estado: elegir(ESTADOS_EMBARQUE, e.estado, "planificado") } : null,
  });
}

/**
 * `POST /api/compras/llegadas/reprogramar` (08e §4.2): pasa lo vencido de un grupo a un mes posterior a `k'`, con motivo y causa.
 *  - `embarque`: el mismo `ejecutar` que `cambiarFechasEmbarque`, con la entrada de `cambioReprogramarEmbarque` (solo el ingreso al stock y
 *    los paquetes de ingreso propio vencidos; el Ingreso CD no cambia) y, sobre el plan, `sigueVencidaTras`.
 *  - `paquete`: el mismo `ejecutar` que `ingresoDePaquete`, con la fecha nueva.
 *  - `compra`: `planMoverSueltas` y `reprogramar_compra_suelta`.
 * Antes de todo: `k_prima` = `kPrimaDe` (`periodo_cambio`) y la fecha o el mes nuevo `> k'` (`sigue_vencida`).
 */
export async function reprogramarLlegada(d: Db, usuario: UsuarioAgrupadores, cuerpo: ReprogramarLlegada, opciones: { previsualizar: boolean }): Promise<Salida<PlanFechasApi | VistaReprogramarCompraApi | RespuestaReprogramarLlegadaApi>> {
  if (cuerpo.tipo === "compra") return reprogramarCompraSuelta(d, usuario, cuerpo, opciones);
  const ahora = ahoraEnLima();
  const fecha = cuerpo.fecha_ingreso_stock;
  const vigente = (c: ContextoLeido): { ok: true; k: Mes } | { ok: false; motivo: "periodo_cambio" | "sigue_vencida"; detalle?: string } => {
    const k = c.ctx.k_prima;
    if (k === null || k !== cuerpo.k_prima) return { ok: false, motivo: "periodo_cambio" };
    if (fecha < primerDiaAbierto(k)) return { ok: false, motivo: "sigue_vencida", detalle: `Elige una fecha desde el ${primerDiaAbierto(k).split("-").reverse().join("-")}.` };
    return { ok: true, k };
  };
  let resumen: { desde: Mes[]; unidades: number } = { desde: [], unidades: 0 };

  if (cuerpo.tipo === "embarque") {
    const id = cuerpo.embarque_id;
    const planificar: Planificar = (c) => {
      const v = vigente(c);
      if (!v.ok) return v;
      const e = c.ix.embarque.get(id);
      if (!e) return { ok: false, motivo: "no_encontrado", detalle: "El embarque no existe." };
      const entrada = entradaLlegadas(c.ix, v.k, [e]);
      const g = llegadasVencidas(entrada).grupos.find((x): x is LlegadaEmbarque => x.tipo === "embarque" && x.embarque.id === id);
      if (!g) return { ok: false, motivo: "sin_vencido", detalle: `${rotuloEmbarque(e.codigo)} no tiene nada vencido por reprogramar.` };
      const cambio = cambioReprogramarEmbarque(g, fecha);
      if (!cambio.ok) return cambio;
      const plan = planCambiarFechas(
        { embarque_id: id, revision: cuerpo.revision, ...(cambio.fecha_ingreso_stock === undefined ? {} : { fecha_ingreso_stock: cambio.fecha_ingreso_stock }), ...(cambio.paquetes.length === 0 ? {} : { paquetes: cambio.paquetes }), motivo: cuerpo.motivo, causa: cuerpo.causa, ahora },
        c.ctx,
      );
      if (!plan.ok) return plan;
      const sigue = sigueVencidaTras(g, entrada.embarques[0]?.asignaciones ?? [], cambio, v.k);
      if (sigue) return { ok: false, motivo: sigue.motivo, detalle: sigue.detalle };
      // 08o: lo que se mueve es firme + sin OC emitida.
      resumen = { desde: g.meses, unidades: g.vencido + g.vencido_posibles };
      return plan;
    };
    const r = await ejecutar(d, usuario, planificar, { embarques: [id] }, { previsualizar: opciones.previsualizar, huella_plan: cuerpo.huella_plan }, { exigirHuella: "si_cambia_mes" });
    if (r.respuesta) return falla(r.respuesta);
    if (r.data.tipo === "vista") return listo(r.data.vista as PlanFechasApi);
    return listo({ tipo: "embarque" as const, objeto_id: id, desde: resumen.desde, hacia: mesDe(fecha), unidades: resumen.unidades });
  }

  const paqueteId = cuerpo.paquete_id;
  const p = await leerPaquetePorId(d, paqueteId);
  if (p.error) return fallaDb(p.error, "llegadas: leer el paquete");
  if (!p.data) return noEncontrado();
  const embarqueId = p.data.embarque_id;
  const planificar: Planificar = (c) => {
    const v = vigente(c);
    if (!v.ok) return v;
    const pq = c.ctx.paquetes.find((x) => x.id === paqueteId);
    if (pq && pq.embarque_id !== embarqueId) return { ok: false, motivo: "agrupador_cambio", detalle: `El paquete ${pq.codigo} ya no es de este embarque.` };
    const e = c.ix.embarque.get(embarqueId);
    if (!e || !pq) return { ok: false, motivo: "no_encontrado" };
    const g = llegadasVencidas(entradaLlegadas(c.ix, v.k, [e])).grupos.find((x): x is LlegadaEmbarque => x.tipo === "embarque" && x.embarque.id === embarqueId);
    const parte = g?.partes.find((x) => x.paquete?.id === paqueteId);
    if (!g || !parte || parte.vencido + parte.vencido_posibles <= 0) return { ok: false, motivo: "sin_vencido", detalle: `El paquete ${pq.codigo} no tiene nada vencido por reprogramar.` };
    const plan = planIngresoPaquete({ paquete_id: paqueteId, revision_embarque: cuerpo.revision_embarque, fecha_ingreso_stock: fecha, motivo: cuerpo.motivo, causa: cuerpo.causa, ahora }, c.ctx);
    if (!plan.ok) return plan;
    // Como en el embarque: con la fecha final del paquete (sin bajar del piso), nada de ESTE paquete puede seguir con ingreso ≤ k'. Lo
    // vencido del resto del embarque no se mira: reprogramar un paquete no lo toca.
    const delPaquete = asignacionesLlegada(c.ix, e).filter((a) => a.paquete?.id === paqueteId);
    const sigue = sigueVencidaTras(g, delPaquete, { paquetes: [{ id: paqueteId, fecha_ingreso: fecha }] }, v.k);
    if (sigue) return { ok: false, motivo: sigue.motivo, detalle: sigue.detalle };
    resumen = { desde: parte.meses, unidades: parte.vencido + parte.vencido_posibles };
    return plan;
  };
  const r = await ejecutar(d, usuario, planificar, { embarques: [embarqueId], paquetes: [paqueteId] }, { previsualizar: opciones.previsualizar, huella_plan: cuerpo.huella_plan }, { exigirHuella: "si_cambia_mes" });
  if (r.respuesta) return falla(r.respuesta);
  if (r.data.tipo === "vista") return listo(r.data.vista as PlanFechasApi);
  return listo({ tipo: "paquete" as const, objeto_id: paqueteId, desde: resumen.desde, hacia: mesDe(fecha), unidades: resumen.unidades });
}

/** Reprogramar una compra sin embarque: sus partes sueltas vencidas, enteras, al mes nuevo (`reprogramar_compra_suelta`). */
async function reprogramarCompraSuelta(
  d: Db,
  usuario: UsuarioAgrupadores,
  cuerpo: Extract<ReprogramarLlegada, { tipo: "compra" }>,
  opciones: { previsualizar: boolean },
): Promise<Salida<VistaReprogramarCompraApi | RespuestaReprogramarLlegadaApi>> {
  if (cuerpo.entregas !== undefined) return moverLlegadaPreviaOc(d, usuario, { ...cuerpo, entregas: cuerpo.entregas }, opciones);
  const c = await contextoDe(d, { compras: [cuerpo.compra_id] });
  if (c.respuesta) return falla(c.respuesta);
  const { ix, ctx } = c.data;
  const k = ctx.k_prima;
  if (k === null || k !== cuerpo.k_prima) return fallaMotivo("periodo_cambio");
  const compra = ix.compra.get(cuerpo.compra_id);
  if (!compra) return noEncontrado();
  if (compra.revision !== cuerpo.revision) return fallaMotivo("compra_cambio");
  if (cuerpo.periodo <= k) return falla(errorConCodigo(`${MENSAJE_ERROR_AGRUPADOR.sigue_vencida} Elige ${etiquetaMesCorta(mesSiguiente(k))} o después.`, ESTADO_HTTP_ERROR_AGRUPADOR.sigue_vencida, "sigue_vencida"));
  if (cuerpo.periodo < mesDe(compra.fecha_compra)) return fallaMotivo("llegada_antes_de_compra");
  const g = llegadasVencidas({ k_prima: k, embarques: [], compras: [compraLlegada(compra)], sueltas: entradaLlegadas(ix, k, []).sueltas }).grupos.find((x): x is LlegadaCompra => x.tipo === "compra");
  if (!g) return fallaMotivo("sin_vencido");
  const partes = partesReprogramarCompra(g);
  const mov = planMoverSueltas(ctx, compra.id, cuerpo.periodo, partes);
  if (!mov.ok) return falla(respuestaDeMotivo(mov.motivo, mov.detalle));
  const huella = huellaReprogramarCompra({ compra_id: compra.id, revision: compra.revision, periodo: cuerpo.periodo, movimientos: partes, entregas: mov.entregas });
  const texto = `${compra.numero} · ${listaMeses(g.meses)} → ${etiquetaMesCorta(cuerpo.periodo)} · ${g.vencido} u`;
  if (opciones.previsualizar) return listo({ huella_plan: huella, desde: g.meses, hacia: cuerpo.periodo, unidades: g.vencido, avisos: mov.avisos, texto });
  if (!puedeReintentar(cuerpo.huella_plan, huella)) return fallaMotivo("plan_cambio");

  const plan = {
    compra_id: compra.id,
    revision: compra.revision,
    periodo: cuerpo.periodo,
    motivo: cuerpo.motivo,
    causa: cuerpo.causa,
    k_prima: k,
    resumen: `${listaMeses(g.meses)} → ${etiquetaMesCorta(cuerpo.periodo)} (${g.vencido} u)`,
    movimientos: partes.map((x) => ({ linea_id: x.linea_id, entrega_id: x.entrega_id, unidades: x.unidades })),
    repartos: mov.repartos,
    entregas: mov.entregas,
  };
  const r = await rpcReprogramarCompraSuelta(d, { plan, actor: actorDe(usuario) });
  const leido = leerRpcLlegadas(r, "llegadas: reprogramar una compra sin embarque", MENSAJES_REPROGRAMAR);
  if (leido.respuesta) return falla(leido.respuesta);
  const x = leido.data;
  const desde = Array.isArray(x.desde) ? x.desde.filter((m): m is string => typeof m === "string") : g.meses;
  return listo({ tipo: "compra" as const, objeto_id: compra.id, desde, hacia: typeof x.hacia === "string" ? mesDe(x.hacia) : cuerpo.periodo, unidades: Number(x.unidades ?? g.vencido) });
}

/**
 * 08h (§2.9, decisión 294, R-28): «Mover llegada esperada…» de una compra ANTES de la OC (modo `previa_oc` de `reprogramar_compra_suelta`).
 * Mueve la parte suelta ENTERA de las entregas pedidas (vencidas o no) al mes nuevo `> k'`, fusionando con la entrega de ese mes y
 * repartiendo los lotes; NO cambia la etapa (las aprobaciones siguen valiendo). En orden: `404` compra; `409 no_previa_oc` (ya no es borrador);
 * `403 solo_compra_propia` (comprador con una ajena); `409 periodo_cambio`, `compra_cambio`, `sigue_vencida`, `llegada_antes_de_compra`;
 * `404 no_pertenece` / `409 sin_suelto` por entrega; después, lo de `planMoverSueltas`. La función lo repite todo bajo candado.
 */
async function moverLlegadaPreviaOc(
  d: Db,
  usuario: UsuarioAgrupadores,
  cuerpo: Extract<ReprogramarLlegada, { tipo: "compra" }> & { entregas: string[] },
  opciones: { previsualizar: boolean },
): Promise<Salida<VistaReprogramarCompraApi | RespuestaReprogramarLlegadaApi>> {
  const dueno = await leerDuenoDeCompra(d, cuerpo.compra_id);
  if (dueno.error) return fallaDb(dueno.error, "llegadas: leer la compra");
  if (!dueno.data) return noEncontrado();
  if (dueno.data.estado !== "borrador") return fallaMotivo("no_previa_oc");
  if (esRestringidoEnCompras(usuario.rol) && dueno.data.perfil_id !== usuario.id) return fallaMotivo("solo_compra_propia");

  const c = await contextoDe(d, { compras: [cuerpo.compra_id] });
  if (c.respuesta) return falla(c.respuesta);
  const { ix, ctx } = c.data;
  const k = ctx.k_prima;
  if (k === null || k !== cuerpo.k_prima) return fallaMotivo("periodo_cambio");
  const compra = ix.compra.get(cuerpo.compra_id);
  if (!compra) return noEncontrado();
  if (compra.estado !== "borrador") return fallaMotivo("no_previa_oc");
  if (compra.revision !== cuerpo.revision) return fallaMotivo("compra_cambio");
  if (cuerpo.periodo <= k) return falla(errorConCodigo(`${MENSAJE_ERROR_AGRUPADOR.sigue_vencida} Elige ${etiquetaMesCorta(mesSiguiente(k))} o después.`, ESTADO_HTTP_ERROR_AGRUPADOR.sigue_vencida, "sigue_vencida"));
  if (cuerpo.periodo < mesDe(compra.fecha_compra)) return fallaMotivo("llegada_antes_de_compra");

  const lineasActivas = new Set(ctx.lineas.filter((l) => l.compra_id === compra.id && l.activo).map((l) => l.id));
  const entregas = ctx.entregas
    .filter((e) => lineasActivas.has(e.linea_id))
    .map((e) => ({ entrega_id: e.id, linea_id: e.linea_id, periodo: mesDe(e.periodo), suelto: ix.pendSuelta.get(e.id)?.pendiente ?? 0 }));
  const sel = partesPreviaOc(cuerpo.entregas, entregas);
  if (!sel.ok) return fallaMotivo(sel.motivo, sel.detalle);
  const mov = planMoverSueltas(ctx, compra.id, cuerpo.periodo, sel.partes);
  if (!mov.ok) return falla(respuestaDeMotivo(mov.motivo, mov.detalle));
  const huella = huellaReprogramarCompra({ compra_id: compra.id, revision: compra.revision, periodo: cuerpo.periodo, movimientos: sel.partes, entregas: mov.entregas, modo: "previa_oc" });
  const texto = `${compra.numero} · ${listaMeses(sel.meses)} → ${etiquetaMesCorta(cuerpo.periodo)} · ${sel.unidades} u`;
  if (opciones.previsualizar) return listo({ huella_plan: huella, desde: sel.meses, hacia: cuerpo.periodo, unidades: sel.unidades, avisos: mov.avisos, texto });
  if (!puedeReintentar(cuerpo.huella_plan, huella)) return fallaMotivo("plan_cambio");

  const plan = {
    modo: "previa_oc",
    compra_id: compra.id,
    revision: compra.revision,
    periodo: cuerpo.periodo,
    motivo: cuerpo.motivo,
    causa: cuerpo.causa,
    k_prima: k,
    resumen: `Llegada esperada: ${listaMeses(sel.meses)} → ${etiquetaMesCorta(cuerpo.periodo)} (${sel.unidades} u)`,
    movimientos: sel.partes.map((x) => ({ linea_id: x.linea_id, entrega_id: x.entrega_id, unidades: x.unidades })),
    repartos: mov.repartos,
    entregas: mov.entregas,
  };
  const r = await rpcReprogramarCompraSuelta(d, { plan, actor: actorDe(usuario) });
  const leido = leerRpcLlegadas(r, "llegadas: mover la llegada esperada antes de la OC", MENSAJES_REPROGRAMAR);
  if (leido.respuesta) return falla(leido.respuesta);
  const x = leido.data;
  const desde = Array.isArray(x.desde) ? x.desde.filter((m): m is string => typeof m === "string") : sel.meses;
  return listo({ tipo: "compra" as const, objeto_id: compra.id, desde, hacia: typeof x.hacia === "string" ? mesDe(x.hacia) : cuerpo.periodo, unidades: Number(x.unidades ?? sel.unidades) });
}

// ─── Importador de agrupadores (§3.11) ───

function estadoDeImportacion(ag: { viajes: ViajeDb[]; embarques: EmbarqueDb[]; paquetes: MundoDb["paquetes"]; perfiles: MundoDb["perfiles"] }): EstadoImportacionAgrupadores {
  const m = armarMundo({ viajes: ag.viajes, embarques: ag.embarques, paquetes: ag.paquetes, asignaciones: [], compras: [], lineas: [], entregas: [], recepciones: [], proveedores: [], perfiles: ag.perfiles });
  return { viajes: m.viajes, embarques: m.embarques, paquetes: m.paquetes, perfiles: m.perfiles };
}

/** Puertos habituales (08c, R29) de los proveedores de las compras con entregas en cada embarque: `embarque_id` → puertos sin repetir y en orden alfabético. */
async function puertosHabitualesDeEmbarques(d: Db, embarqueIds: readonly string[]): Promise<Salida<Map<string, string[]>>> {
  const r = await leerMundoAlcanzado(d, { embarques: embarqueIds });
  if (r.error) return fallaDb(r.error, "agrupadores: leer los proveedores de los embarques");
  const mundo = r.data;
  const lineaDeEntrega = new Map(mundo.entregas.map((e) => [e.id, e.linea_id]));
  const compraDeLinea = new Map(mundo.lineas.map((l) => [l.id, l.compra_id]));
  const proveedorDeCompra = new Map(mundo.compras.map((c) => [c.id, c.proveedor_id]));
  const puertoDe = new Map(mundo.proveedores.map((p) => [p.id, p.puerto_embarque ?? null]));
  const proveedoresPorEmbarque = new Map<string, Set<string>>();
  for (const a of mundo.asignaciones) {
    const proveedor = proveedorDeCompra.get(compraDeLinea.get(lineaDeEntrega.get(a.entrega_id) ?? "") ?? "");
    if (!proveedor) continue;
    const set = proveedoresPorEmbarque.get(a.embarque_id) ?? new Set<string>();
    set.add(proveedor);
    proveedoresPorEmbarque.set(a.embarque_id, set);
  }
  const salida = new Map<string, string[]>();
  for (const id of embarqueIds) salida.set(id, puertosHabituales([...(proveedoresPorEmbarque.get(id) ?? [])].map((p) => puertoDe.get(p))));
  return listo(salida);
}

/**
 * `POST /api/compras/agrupadores/importar`: previsualizar o aplicar la hoja única de §3.11. Solo crea. Aplicar es todo o nada
 * (importar_agrupadores) y se lee el estado FRESCO; si alguien creó una de las claves entre previsualizar y aplicar, `409
 * vuelve_a_previsualizar`. Un lote sin nada nuevo no llama a la base.
 */
export async function importarAgrupadores(d: Db, usuario: UsuarioAgrupadores, cuerpo: ImportarAgrupadores): Promise<Salida<ReporteImportacionAgrupadoresApi>> {
  const ag = await leerAgrupadores(d);
  if (ag.error) return fallaDb(ag.error, "agrupadores: leer lo que ya existe");
  const estadoBase = estadoDeImportacion(ag.data);
  let previo = previsualizarImportacionAgrupadores(cuerpo.filas, estadoBase, { archivo_nombre: cuerpo.archivo_nombre });
  // 08c, R29: si alguna fila escribe el puerto de un embarque que ya existe, se cargan los puertos habituales de los proveedores de sus compras
  // y se vuelve a previsualizar (pura y barata) para emitir `puerto_distinto_del_habitual`. Informativo: no cambia lo que se crea.
  if (previo.embarques_con_puerto.length > 0) {
    const puertos = await puertosHabitualesDeEmbarques(d, previo.embarques_con_puerto);
    if (puertos.respuesta) return puertos;
    previo = previsualizarImportacionAgrupadores(cuerpo.filas, { ...estadoBase, puertos_habituales: puertos.data }, { archivo_nombre: cuerpo.archivo_nombre });
  }
  if (cuerpo.modo === "previsualizar") return listo(previo.reporte);
  if (loteVacio(previo.lote)) return listo(reporteAplicado(previo.reporte, []));

  const r = await rpcImportarAgrupadores(d, argsImportarAgrupadoresAjustado(previo.lote, usuario));
  const leido = leerRpc(r, "agrupadores: importar");
  if (leido.respuesta) return falla(leido.respuesta);
  const creados = (Array.isArray(leido.data.creados) ? leido.data.creados : [])
    .filter(esRegistro)
    .map((c) => ({ tipo: c.tipo as TipoAgrupador, fila: Number(c.fila), id: String(c.id), codigo: String(c.codigo) }));
  return listo(reporteAplicado(previo.reporte, creados));
}

const argsImportarAgrupadoresAjustado = (lote: Parameters<typeof argsImportarAgrupadores>[0], usuario: UsuarioAgrupadores) => {
  const { p_lote, p_actor } = argsImportarAgrupadores(lote, actorDe(usuario));
  return { lote: p_lote, actor: p_actor };
};

// ─── Columnas VIAJE, EMBARQUE y PAQUETE del importador de compras (§3.9) ───

type ItemPendienteCompra = {
  fila: number;
  /** `clave_importacion` de la línea (para hallarla tras importarla). */
  clave_linea: string;
  compra_clave: string;
  /** Compra y línea que ya existían (`igual` o línea nueva en una compra existente); nulos en una compra nueva. */
  compra_id: string | null;
  linea_id: string | null;
  aplicar: { viaje_id: string | null; embarque_id: string | null; paquete_id: string | null };
};

type PendienteCompras = { items: ItemPendienteCompra[] };

/** El código y el texto de un rechazo ya armado como respuesta HTTP (`{ error, codigo }`), para anotarlo en el reporte de una fila. */
async function detalleDeFallo(r: Salida<unknown>): Promise<{ motivo: string; mensaje: string }> {
  try {
    const cuerpo = (await r.respuesta?.clone().json()) as { error?: unknown; codigo?: unknown } | undefined;
    return { motivo: typeof cuerpo?.codigo === "string" ? cuerpo.codigo : "error", mensaje: typeof cuerpo?.error === "string" ? cuerpo.error : "No se pudo asignar: reimporta el archivo." };
  } catch {
    return { motivo: "error", mensaje: "No se pudo asignar: reimporta el archivo." };
  }
}

/**
 * Los ganchos con que el importador de compras (`importarCompras`) aplica las columnas `VIAJE`, `EMBARQUE` y `PAQUETE`:
 *  - `evaluar` (tras clasificar como M8): lee los agrupadores y aplica `evaluarAgrupadoresDeFilaCompra` a cada fila que trae alguna;
 *    las omitidas salen del plan. Solo a `nueva` e `igual` sin asignación (§3.9, punto 2); a una `igual` ya asignada a otro embarque,
 *    `agrupador_distinto` y no se toca. Si una compra trae varios `VIAJE`, vale el de la primera fila.
 *  - `aplicar` (tras las `importar_compra`): por compra, `asignar_viaje_compras` y después un `aplicar_movimiento_agrupador` (asignar)
 *    por embarque y paquete, cada uno en su transacción. Un corte deja la compra sin agrupador y el reporte lo dice; reimportar completa.
 */
export function ganchosAgrupadoresCompras(d: Db, usuario: UsuarioAgrupadores): GanchosAgrupadoresCompras {
  /** 08n (I1): viajes, embarques y paquetes leídos FRESCOS (también los cancelados y recibidos: el diagnóstico los distingue). */
  const leerCatalogo = async (): Promise<Salida<CatalogoAgrupadoresCompra>> => {
    const ag = await leerAgrupadores(d);
    if (ag.error) return fallaDb(ag.error, "agrupadores: leer los agrupadores");
    const estado = estadoDeImportacion(ag.data);
    return listo({ viajes: estado.viajes, embarques: estado.embarques, paquetes: estado.paquetes });
  };
  return {
    catalogo: leerCatalogo,

    async evaluar({ filas, resultado, catalogo: yaLeido }) {
      const conColumnas = filas
        .map((f, i) => ({ f, fila: i + 1 }))
        .filter(({ f }) => [f.viaje, f.embarque, f.paquete].some((c) => (c ?? "").trim() !== ""));
      const vacio = listo<EvaluacionAgrupadoresCompras>({ omisiones: [], filas: [], pendiente: { items: [] } satisfies PendienteCompras });
      if (conColumnas.length === 0) return vacio;

      // 08n: el catálogo que ya leyó el servicio para corregir y diagnosticar (una sola lectura por importación); si no vino, se lee aquí.
      let catalogo: CatalogoAgrupadoresCompra;
      if (yaLeido) catalogo = yaLeido;
      else {
        const leido = await leerCatalogo();
        if (leido.respuesta) return falla(leido.respuesta);
        catalogo = leido.data;
      }

      const lineaPorFila = new Map(resultado.reporte.lineas.map((l) => [l.fila, l]));
      // Las líneas que ya existen (`igual`, `cambiada`): su compra, su viaje y a qué embarques están asignadas.
      const existentes = await leerLineasPorClave(
        d,
        conColumnas.flatMap(({ fila }) => {
          const l = lineaPorFila.get(fila);
          return l && l.clasificacion !== "nueva" ? [l.clave] : [];
        }),
      );
      if (existentes.error) return fallaDb(existentes.error, "agrupadores: leer las líneas existentes");
      const lineaDeClave = new Map(existentes.data.map((l) => [l.clave_importacion ?? "", l]));
      const comprasDeNuevas = new Map(resultado.reporte.compras_a_crear.map((c) => [c.clave, c.existente?.compra_id ?? null]));
      const compraIds = [...existentes.data.map((l) => l.compra_id), ...[...comprasDeNuevas.values()].filter((x): x is string => x !== null)];
      const clasificacionDe = new Map(resultado.reporte.lineas.map((l) => [l.clave, l.clasificacion]));
      const [compras, entregas] = await Promise.all([
        leerComprasPorId(d, compraIds),
        leerEntregasDeLineas(d, existentes.data.filter((l) => clasificacionDe.get(l.clave_importacion ?? "") === "igual").map((l) => l.id)),
      ]);
      if (compras.error) return fallaDb(compras.error, "agrupadores: leer las compras");
      if (entregas.error) return fallaDb(entregas.error, "agrupadores: leer las entregas");
      const asignaciones = await leerAsignacionesDeEntregas(d, entregas.data.map((e) => e.id));
      if (asignaciones.error) return fallaDb(asignaciones.error, "agrupadores: leer las asignaciones");
      const viajeDeCompra = new Map(compras.data.map((c) => [c.id, c.viaje_id]));
      const entregasDe = agrupar(entregas.data, (e) => e.linea_id);
      const asignacionesDe = agrupar(asignaciones.data, (a) => a.entrega_id);

      const omisiones: EvaluacionAgrupadoresCompras["omisiones"] = [];
      const filasApi: AgrupadorImportacionCompraApi[] = [];
      const items: ItemPendienteCompra[] = [];
      const viajePorCompra = new Map<string, string>();
      for (const { f, fila } of conColumnas) {
        const l = lineaPorFila.get(fila);
        if (!l) continue; // M8 ya la omitió por otra razón: no se importa y no hay nada que asignar.
        const existente = lineaDeClave.get(l.clave);
        const compraId = l.clasificacion === "nueva" ? (comprasDeNuevas.get(l.compra_clave) ?? null) : (existente?.compra_id ?? null);
        const embarquesAsignados = [...new Set((entregasDe.get(existente?.id ?? "") ?? []).flatMap((e) => (asignacionesDe.get(e.id) ?? []).map((a) => a.embarque_id)))];
        const ev = evaluarAgrupadoresDeFilaCompra(
          {
            fila,
            viaje: f.viaje ?? "",
            embarque: f.embarque ?? "",
            paquete: f.paquete ?? "",
            clasificacion: l.clasificacion,
            entregas: l.entregas,
            compra_viaje_id: compraId ? (viajeDeCompra.get(compraId) ?? null) : null,
            embarques_asignados: embarquesAsignados,
          },
          catalogo,
        );
        if (!ev) continue;
        // Una compra con varias filas con VIAJE: vale el de la primera; las demás no lo repiten ni lo contradicen.
        if (ev.aplicar.viaje_id !== null) {
          const primero = viajePorCompra.get(l.compra_clave);
          if (primero === undefined) viajePorCompra.set(l.compra_clave, ev.aplicar.viaje_id);
          else {
            if (primero !== ev.aplicar.viaje_id && !ev.api.avisos.includes("agrupador_distinto")) ev.api.avisos.push("agrupador_distinto");
            ev.aplicar.viaje_id = null;
            if (ev.aplicar.embarque_id === null && ev.api.resultado === "asignado") ev.api.resultado = "sin_cambio";
          }
        }
        if (ev.omite_fila && ev.api.motivo) omisiones.push({ fila, motivo: ev.api.motivo });
        filasApi.push(ev.api);
        if (!ev.omite_fila && (ev.aplicar.viaje_id !== null || ev.aplicar.embarque_id !== null)) {
          items.push({ fila, clave_linea: l.clave, compra_clave: l.compra_clave, compra_id: compraId, linea_id: existente?.id ?? null, aplicar: ev.aplicar });
        }
      }
      return listo<EvaluacionAgrupadoresCompras>({ omisiones, filas: filasApi, pendiente: { items } satisfies PendienteCompras });
    },

    async aplicar(evaluacion, importadas) {
      const pendiente = evaluacion.pendiente as PendienteCompras;
      const resultados = new Map(evaluacion.filas.map((f) => [f.fila, { ...f, avisos: [...f.avisos] } as AgrupadorImportacionCompraApi]));
      const fallo = (fila: number, motivo: string, mensaje: string) => {
        const f = resultados.get(fila);
        if (f && !f.no_asignado) resultados.set(fila, { ...f, resultado: "sin_cambio", no_asignado: { motivo, mensaje } });
      };

      for (const [compraClave, delGrupo] of agrupar(pendiente.items, (i) => i.compra_clave)) {
        const compraId = delGrupo[0].compra_id ?? importadas.get(compraClave) ?? null;
        if (compraId === null) {
          for (const i of delGrupo) fallo(i.fila, "compra_no_importada", "La compra no se importó: reimporta el archivo.");
          continue;
        }
        // 1. El viaje de la compra.
        const viaje = delGrupo.find((i) => i.aplicar.viaje_id !== null);
        if (viaje) {
          const compra = await leerComprasPorId(d, [compraId]);
          const vigente = compra.data[0];
          if (compra.error || !vigente) {
            fallo(viaje.fila, "error", "No se pudo leer la compra: reimporta el archivo.");
          } else {
            const r = leerRpc(await rpcAsignarViajeCompras(d, { viaje_id: viaje.aplicar.viaje_id, compras: [{ id: compraId, revision: vigente.revision }], actor: actorDe(usuario) }), "agrupadores: asignar el viaje a la compra importada");
            if (r.respuesta) {
              const f = await detalleDeFallo(r);
              fallo(viaje.fila, f.motivo, f.mensaje);
            }
          }
        }
        // 2. El embarque (y paquete) de cada línea: un movimiento `asignar` por embarque y paquete.
        for (const [, deEmbarque] of agrupar(delGrupo.filter((i) => i.aplicar.embarque_id !== null), (i) => `${i.aplicar.embarque_id}|${i.aplicar.paquete_id ?? ""}`)) {
          const { embarque_id: embarqueId, paquete_id: paqueteId } = deEmbarque[0].aplicar;
          const lineas = await Promise.all(
            deEmbarque.map(async (i) => {
              if (i.linea_id) return i.linea_id;
              const l = await leerLineasPorClave(d, [i.clave_linea]);
              return l.data.find((x) => x.compra_id === compraId)?.id ?? null;
            }),
          );
          if (lineas.some((x) => x === null)) {
            for (const i of deEmbarque) fallo(i.fila, "linea_no_importada", "La línea no se importó: reimporta el archivo.");
            continue;
          }
          const entregas = await leerEntregasDeLineas(d, lineas as string[]);
          if (entregas.error) {
            for (const i of deEmbarque) fallo(i.fila, "error", "No se pudo leer las entregas: reimporta el archivo.");
            continue;
          }
          const r = await ejecutar(
            d,
            usuario,
            ({ ix, ctx }, vigentes) => {
              const e = ix.embarque.get(embarqueId as string);
              const items = entregas.data
                // 08b-1b §2.4 bis: la entrega debe estar en el MES DE DESTINO (el del ingreso propio del paquete de la fila, si lo tiene).
                .filter((x) => e !== undefined && mesDe(x.periodo) === mesDeDestino(e, paqueteId ? ix.paquete.get(paqueteId) : null))
                .map((x) => {
                  const libre = x.unidades - (ix.asigDeEntrega.get(x.id) ?? []).reduce((s, a) => s + a.unidades, 0);
                  const compra = ix.compra.get(ix.linea.get(x.linea_id)?.compra_id ?? "");
                  return { entrega_id: x.id, unidades: libre, compra_revision: compra?.revision ?? 0 };
                })
                .filter((x) => x.unidades > 0);
              const solicitud: SolicitudMovimiento = { operacion: "asignar", embarque_id: embarqueId as string, revision: e?.revision ?? 0, paquete_id: paqueteId, items };
              return planificarMovimiento(vigentes ? conRevisionesVigentes(solicitud, ix) : solicitud, ctx);
            },
            { embarques: [embarqueId as string], entregas: entregas.data.map((x) => x.id), paquetes: paqueteId ? [paqueteId] : [] },
            { previsualizar: false },
          );
          if (r.respuesta) {
            const f = await detalleDeFallo(r);
            for (const i of deEmbarque) fallo(i.fila, f.motivo, f.mensaje);
          }
        }
      }
      return evaluacion.filas.map((f) => resultados.get(f.fila) ?? f);
    },
  };
}
