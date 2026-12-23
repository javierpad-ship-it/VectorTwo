/**
 * Contrato JSON de los agrupadores de compras: viajes, embarques y paquetes (docs/modulos/08b-agrupadores-de-compras.md, §2, §3.2,
 * §3.3 y §3.11; entrega 08b-1, con lo de 08b-2 marcado). ARCHIVO AUTOCONTENIDO: lo importa también la pantalla, así que no importa
 * de `@supabase/*` ni de módulos de servidor. Congelado al terminar T0: si falta un campo, se pide a `backend`.
 *
 * Convenciones: meses como `aaaa-mm` (`periodo`, `periodo_llegada`); fechas como `aaaa-mm-dd`; instantes ISO; unidades enteras; costo
 * en la moneda de cada compra, sumado por moneda (`{ PEN, USD }`: nunca se mezclan monedas).
 *
 * Respuestas de las rutas (todas dentro de `{ data }`; guard y errores en §3.3 de la ficha):
 *   GET    /api/compras/viajes                              → RespuestaViajesApi
 *   POST   /api/compras/viajes                              → { viaje: ViajeApi }
 *   GET    /api/compras/viajes/[id]                         → ViajeDetalleApi
 *   PATCH  /api/compras/viajes/[id]                         → { viaje: ViajeApi }
 *   POST   /api/compras/viajes/[id]/estado                  → { viaje: ViajeApi }
 *   POST   /api/compras/viajes/[id]/compras                 → RespuestaAsignarViajeApi
 *   GET    /api/compras/embarques                           → RespuestaEmbarquesApi (08f: `{ embarques, k_prima, sin_embarque }`)
 *   POST   /api/compras/embarques                           → { embarque: EmbarqueApi }
 *   GET·PATCH /api/compras/embarques/[id]                   → { embarque: EmbarqueDetalleApi } (GET suma `k_prima`, 08m)
 *   POST   /api/compras/embarques/[id]/estado               → { embarque: EmbarqueDetalleApi }
 *   POST   /api/compras/embarques/[id]/paquetes · /api/compras/paquetes/[id] (POST·PATCH) → { embarque: EmbarqueDetalleApi }
 *   POST   /api/compras/paquetes/[id]/estado                → { embarque: EmbarqueDetalleApi }
 *   POST   /api/compras/paquetes/[id]/mover · /api/compras/embarques/[id]/{asignar,quitar,paquete,fecha,pasar-pendientes,recibir,
 *          revertir-recepcion}                              → RespuestaMovimientoApi, o PlanMovimientoApi con `?previsualizar=1`
 *   POST   /api/compras/embarques/[id]/fechas               → RespuestaMovimientoApi, o PlanFechasApi con `?previsualizar=1` (08b-1b §3.2)
 *   POST   /api/compras/embarques/[id]/validacion           → { embarque: EmbarqueDetalleApi } (08f §4.3; `requirePlanner`)
 *   DELETE /api/compras/embarques/[id]/validacion?validacion=<uuid> → { embarque: EmbarqueDetalleApi } (08f §4.3; `requirePlanner`)
 *   POST   /api/compras/paquetes/[id]/ingreso               → RespuestaMovimientoApi, o PlanFechasApi con `?previsualizar=1` (08b-1b §3.2)
 *   PUT    /api/compras/[id]/oc                             → RespuestaEditarOcApi (en `src/lib/compras/tipos-api.ts`; 08b-1b §3.2)
 *   GET    /api/compras/agrupadores/sin-asignar             → SinAgrupadorApi
 *   GET    /api/compras/agrupadores/opciones                → OpcionesAgrupadoresApi
 *   GET    /api/compras/agrupadores/historial               → { eventos: EventoAgrupadorApi[] }
 *   POST   /api/compras/agrupadores/importar                → ReporteImportacionAgrupadoresApi
 *   PUT    /api/compras/viaje-activo                        → { viaje_activo: ViajeActivoApi }
 *   GET    /api/compras/llegadas[?solo=mios]                → LlegadasApi (08e §4.2; `requireUser`)
 *   GET    /api/compras/llegadas/resumen                    → ResumenLlegadasApi (08e; `requirePlanner`; nunca 5xx)
 *   POST   /api/compras/llegadas/cerrar                     → RespuestaCerrarLlegadasApi, o VistaCerrarLlegadasApi con `?previsualizar=1`
 *                                                            (08e; `requirePlanner`)
 *   POST   /api/compras/llegadas/cierres/[id]/deshacer      → RespuestaDeshacerCierreApi (08e; `requirePlanner`)
 *   POST   /api/compras/llegadas/reprogramar                → RespuestaReprogramarLlegadaApi, o con `?previsualizar=1` PlanFechasApi
 *                                                            (embarque, paquete) o VistaReprogramarCompraApi (compra) (08e; `requireUser`)
 *   POST   /api/compras/embarques/[id]/mover-oc             → RespuestaMovimientoApi, o VistaMoverOcApi con `?previsualizar=1` (08m; `requireUser`)
 *   POST   /api/compras/embarques/[id]/partir               → RespuestaPartirApi, o VistaPartirApi con `?previsualizar=1` (08m; `requireUser`)
 * Errores: `{ error, codigo }` con `CodigoErrorAgrupador`, su estado en `ESTADO_HTTP_ERROR_AGRUPADOR` y su texto en
 * `MENSAJE_ERROR_AGRUPADOR`.
 */
import type { RolResponsableViaje } from "@/lib/auth/roles";
import type {
  AccionAgrupadorEvento,
  AvisoAgrupador,
  ModoPartir,
  AvisoImportacionAgrupador,
  AvisoImportacionCompraAgrupador,
  CausaFecha,
  ClasificacionAgrupadorImportado,
  EstadoEmbarque,
  EstadoHito,
  Hito,
  HitoConfirmable,
  EstadoPaquete,
  EstadoTarjetaEmbarque,
  EstadoViaje,
  CausaValidacionDesactualizada,
  FinValidacion,
  FiltroPendienteEmbarque,
  MotivoFuncionAgrupador,
  MotivoOmisionAgrupador,
  MotivoOmisionCompraAgrupador,
  OperacionMovimiento,
  OrigenResponsable,
  RecepcionEmbarque,
  TipoAgrupador,
  TipoCierre,
  TipoEmbarque,
} from "./tipos";
import { CAUSAS_FECHA, ESTADOS_HITO, HITOS } from "./tipos";
import type { EstadoCompra, EtapaCompra, Mes, Moneda, TallasCompra, TipoLinea } from "@/lib/compras/tipos";

export type {
  AccionAgrupadorEvento,
  AvisoAgrupador,
  ModoPartir,
  AvisoImportacionAgrupador,
  AvisoImportacionCompraAgrupador,
  CausaFecha,
  ClasificacionAgrupadorImportado,
  EstadoEmbarque,
  EstadoHito,
  Hito,
  HitoConfirmable,
  EstadoPaquete,
  EstadoTarjetaEmbarque,
  EstadoViaje,
  CausaValidacionDesactualizada,
  FinValidacion,
  FiltroPendienteEmbarque,
  MotivoOmisionAgrupador,
  MotivoOmisionCompraAgrupador,
  OperacionMovimiento,
  OrigenResponsable,
  RecepcionEmbarque,
  TipoAgrupador,
  TipoCierre,
  TipoEmbarque,
};

// ─── Códigos de error ───

/**
 * 08e (B1): cerrar una llegada cuya compra tiene fecha de un mes posterior al de la entrega. Reprogramarla no es la salida (la mercadería ya
 * está en el stock de ese mes: se contaría dos veces): se corrige la fecha de la compra. Lo usan `fecha_compra_posterior` (sin el detalle
 * de la compra) y el `recepcion_antes_de_compra` que devolviera `cerrar_llegadas`.
 */
export const TEXTO_FECHA_COMPRA_POSTERIOR =
  "Una de las compras tiene fecha posterior al mes en que llegó su mercadería: corrige la fecha de compra (Registro › compra › Editar cabecera) y vuelve a cerrar.";

/**
 * Códigos de las funciones de escritura (`MotivoFuncionAgrupador`, que la API devuelve tal cual) más los que pone la API:
 * `plan_cambio` (la vista previa ya no vale, R19), `vuelve_a_previsualizar` (`clave_existente` del importador) y las respuestas de
 * lectura. Los `403` los da el guard y no llevan código.
 */
export type CodigoErrorAgrupador = Exclude<MotivoFuncionAgrupador, "clave_existente"> | "plan_cambio" | "vuelve_a_previsualizar";

export const ESTADO_HTTP_ERROR_AGRUPADOR: Record<CodigoErrorAgrupador, number> = {
  agrupador_cambio: 409,
  codigo_duplicado: 409,
  codigo_invalido: 409,
  correlativo_agotado: 409,
  no_encontrado: 404,
  no_editable: 409,
  responsable_no_asignable: 409,
  fecha_por_movimiento: 409,
  salida_despues_de_llegada: 409,
  local_con_viaje: 409,
  viaje_cancelado: 409,
  embarque_no_editable: 409,
  transicion_invalida: 409,
  tiene_asignaciones_activas: 409,
  tiene_compras: 409,
  tiene_recepciones: 409,
  motivo_requerido: 409,
  compra_cambio: 409,
  no_pertenece: 404,
  embarque_con_recepciones: 409,
  asignacion_con_recepciones: 409,
  excede_entrega: 409,
  compra_no_asignable: 409,
  saldo_cerrado: 409,
  max_entregas: 409,
  sin_pendientes: 409,
  paquete_de_otro_embarque: 409,
  reparto_sin_vector: 409,
  sin_cambios: 409,
  causa_requerida: 409,
  fecha_requerida: 409,
  fecha_futura: 409,
  puerto_en_local: 409,
  hora_sin_fecha: 409,
  hito_confirmado: 409,
  no_confirmada: 409,
  excede_pendiente: 409,
  recepcion_antes_de_compra: 409,
  sin_unidades: 409,
  llegada_futura: 409,
  recepcion_cambio: 409,
  validacion_cambio: 409,
  sin_validacion: 409,
  periodo_cambio: 409,
  no_vencida: 409,
  sin_vencido: 409,
  sigue_vencida: 409,
  fechas_incoherentes: 409,
  demasiados_grupos: 400,
  ya_revertido: 409,
  cierre_modificado: 409,
  llegada_antes_de_compra: 409,
  fecha_compra_posterior: 409,
  sin_oc_vencido: 409,
  no_previa_oc: 409,
  sin_suelto: 409,
  solo_compra_propia: 403,
  demasiadas_asignaciones: 409,
  conflicto_reintentar: 409,
  plan_cambio: 409,
  vuelve_a_previsualizar: 409,
};

/** Textos para mostrar en pantalla, en castellano llano. */
export const MENSAJE_ERROR_AGRUPADOR: Record<CodigoErrorAgrupador, string> = {
  agrupador_cambio: "Otra persona cambió esto mientras lo mirabas: recarga la pantalla.",
  codigo_duplicado: "Ya existe uno con ese código.",
  codigo_invalido: "El código solo admite letras, números y guiones (hasta 30 caracteres).",
  correlativo_agotado: "Ya se usaron los 99 códigos de ese mes: escribe el código a mano.",
  no_encontrado: "No encontramos eso.",
  no_editable: "Está cancelado y ya no se puede modificar.",
  responsable_no_asignable: "Ese responsable no está disponible: elige un comprador o un administrador activo.",
  fecha_por_movimiento: "Las fechas del embarque se cambian con «Cambiar fechas», porque pueden mover las entregas.",
  salida_despues_de_llegada: "El zarpe no puede ser posterior al ingreso al CD.",
  local_con_viaje: "Un embarque local no lleva viaje.",
  viaje_cancelado: "El viaje está cancelado: no admite cambios.",
  embarque_no_editable: "El embarque está cancelado o recibido: solo se puede quitar mercadería de él.",
  transicion_invalida: "Ese cambio de estado no es posible desde el estado actual.",
  tiene_asignaciones_activas: "Todavía tiene mercadería asignada: quítala o pásala a otro embarque antes de cancelar.",
  tiene_compras: "Todavía tiene compras o embarques sin cancelar.",
  tiene_recepciones: "Ya tiene ingresos confirmados: quítalos primero.",
  motivo_requerido: "Escribe el motivo.",
  compra_cambio: "Otra persona cambió una de las compras mientras la mirabas: revisa la vista previa.",
  no_pertenece: "El embarque cambió mientras lo mirabas: esa asignación, paquete o entrega ya no corresponde. Se vuelve a leer; revisa y repite la acción.",
  embarque_con_recepciones: "Este embarque ya tiene ingresos confirmados: lo que falta se pasa a otro embarque.",
  asignacion_con_recepciones: "Esa mercadería ya tiene ingresos confirmados y no se puede mover.",
  excede_entrega: "Las unidades superan lo que queda sin asignar en la entrega.",
  compra_no_asignable: "Esa compra ya está recibida o cancelada: no se puede asignar.",
  saldo_cerrado: "Esa compra tiene el saldo cerrado: no se puede mover su cronograma.",
  max_entregas: "Esa línea llegaría a más de 24 entregas: el máximo es 24.",
  sin_pendientes: "No hay unidades pendientes que pasar.",
  paquete_de_otro_embarque: "Ese paquete es de otro embarque.",
  reparto_sin_vector: "El reparto de esa marca no tiene vector para la temporada del mes nuevo: pide a Planificación que lo complete.",
  sin_cambios: "No hay nada que cambiar: las fechas ya son esas.",
  causa_requerida: "Elige la causa de la reprogramación.",
  fecha_requerida: "Falta la fecha de un hito que ya figura como ocurrido, o el ingreso al CD.",
  fecha_futura: "Este hito ya figura como ocurrido: no puede tener una fecha futura. Para moverlo a una fecha futura, desmarca «¿Ya ocurrió?».",
  puerto_en_local: "Un embarque local no pasa por puerto: quita el arribo.",
  hora_sin_fecha: "Pon la fecha del inicio operativo antes que la hora.",
  hito_confirmado: "Este embarque ya tiene hitos marcados como ocurridos: no puede volver a planificado.",
  no_confirmada: "Una de las compras sigue en borrador: confírmala antes de recibirla.",
  excede_pendiente: "Las unidades superan lo que falta recibir.",
  recepcion_antes_de_compra: "El ingreso no puede ser de un mes anterior a la fecha de la compra.",
  sin_unidades: "Indica al menos una unidad que recibir.",
  llegada_futura: "La fecha de llegada no puede ser posterior a hoy.",
  recepcion_cambio: "Lo pendiente cambió desde que lo viste: revisa y vuelve a confirmar.",
  validacion_cambio: "El contenido del embarque cambió desde que lo viste: revisa y vuelve a validar.",
  sin_validacion: "Este embarque ya no tiene una validación abierta: recarga.",
  periodo_cambio: "Se publicó otro mes de stock mientras mirabas: recargamos la lista.",
  no_vencida: "Eso todavía no está vencido: su ingreso es posterior al último mes cargado.",
  sin_vencido: "Aquí ya no queda nada vencido que cerrar o reprogramar: recarga la lista.",
  sigue_vencida: "La fecha nueva cae en un mes ya cargado: elige una a partir del primer día del periodo actual.",
  fechas_incoherentes: "Las fechas del embarque no cuadran: el ingreso del paquete caería en otro mes que el del embarque. Corrígelas antes de cerrar.",
  demasiados_grupos: "Se pueden cerrar hasta 50 llegadas a la vez.",
  ya_revertido: "Ese cierre ya se deshizo.",
  cierre_modificado: "Las recepciones de ese cierre ya no son las que dejó: no se puede deshacer.",
  llegada_antes_de_compra: "El mes nuevo no puede ser anterior al de la compra.",
  fecha_compra_posterior: TEXTO_FECHA_COMPRA_POSTERIOR,
  sin_oc_vencido: "Una de las compras vencidas no tiene la OC emitida: no se puede cerrar. Si no llegó, reprográmala; si llegó, completa la aprobación y emite la OC antes de cerrar.",
  no_previa_oc: "La compra ya tiene la OC emitida (o se desestimó): su llegada se mueve desde el embarque o, si está vencida, con «Reprogramar».",
  sin_suelto: "Esa llegada está entera en un embarque: se mueve desde el embarque, no desde aquí.",
  solo_compra_propia: "Solo puedes mover la llegada de tus propias compras. Para esta, pide el cambio al planner, al gerente de compras o a quien la creó.",
  demasiadas_asignaciones: "Son más de 2000 líneas por mover: hazlo en dos tandas.",
  conflicto_reintentar: "Otra persona estaba cambiando lo mismo. Vuelve a intentarlo.",
  plan_cambio: "Cambió lo que ibas a mover: revisa la vista previa.",
  vuelve_a_previsualizar: "Alguien creó alguno de estos registros mientras revisabas: vuelve a previsualizar.",
};

// ─── Piezas comunes ───

export type PersonaFechaApi = { nombre: string | null; at: string };

/** Totales de costo por moneda. */
export type CostoPorMonedaApi = Record<Moneda, number>;

/** Un perfil como responsable. */
export type ResponsableApi = { perfil_id: string; nombre: string | null };

/**
 * Responsable efectivo (§2.8): `paquete ?? embarque ?? viaje`; nulo si ningún nivel lo tiene. `origen = 'propio'` es el del propio
 * nivel (para editar un embarque o un paquete: `origen === 'propio'` ⇒ su `responsable_id` es `perfil_id`; si no, es nulo).
 * Que no sea asignable (desactivado, o ya no es comprador, admin ni gerente de compras) se avisa con `sin_responsable` en `avisos`.
 */
export type ResponsableEfectivoApi = { perfil_id: string; nombre: string | null; origen: OrigenResponsable };

/** Perfil asignable como responsable: comprador o admin activos (§2.8, R26). */
export type AsignableApi = { perfil_id: string; nombre: string | null; email: string; rol: RolResponsableViaje };

/** Aviso con texto («El viaje 261001 está cerrado: igual se registra»). */
export type AvisoDetalleApi = {
  aviso: AvisoAgrupador;
  detalle?: string;
  /**
   * 08m, solo en `origen_sin_pendiente`: quien mira puede cancelar el embarque que quedó vacío (admin, planner y gerente de compras). El
   * texto del `detalle` ya lo tiene en cuenta («cancélalo» o «pídele al planner que lo cancele»).
   */
  puede_cancelar?: boolean;
};

/** El viaje de un embarque o de una compra, resumido. */
export type ViajeResumenApi = { id: string; codigo: string; nombre: string; estado: EstadoViaje };

export type ProveedorResumenApi = { id: string; nombre: string };

// ─── Viaje (§2.3) ───

export type ViajeApi = {
  id: string;
  codigo: string;
  nombre: string;
  destino: string | null;
  fecha_inicio: string;
  fecha_fin: string | null;
  estado: EstadoViaje;
  /** Versión para la concurrencia: toda edición la lleva y recibe `409 agrupador_cambio` si ya no es la vigente. */
  revision: number;
  nota: string | null;
  /** El del propio viaje (obligatorio al crear; nulo solo si se borró el perfil). */
  responsable: ResponsableApi | null;
  /** `false` si el responsable ya no es asignable (desactivado o cambió de rol): también sale `sin_responsable` en `avisos`. */
  responsable_valido: boolean;
  totales: {
    /** Compras no canceladas del viaje. */
    compras: number;
    unidades: number;
    costo: CostoPorMonedaApi;
    /** Embarques no cancelados del viaje. */
    embarques: number;
    /** Unidades de sus compras sin asignar a ningún embarque. */
    unidades_sin_embarque: number;
  };
  avisos: AvisoAgrupador[];
  creado_por: PersonaFechaApi;
  modificado_por: PersonaFechaApi | null;
};

/** `GET /api/compras/viajes`. `asignables` es la lista de responsables posibles (§2.8). */
export type RespuestaViajesApi = { viajes: ViajeApi[]; asignables: AsignableApi[] };

/** Compra resumida dentro de un viaje (para «agregar y quitar compras»). */
export type CompraDeViajeApi = {
  id: string;
  numero: string;
  revision: number;
  estado: EstadoCompra;
  proveedor: ProveedorResumenApi;
  fecha_compra: string;
  unidades: number;
  costo: CostoPorMonedaApi;
  /** Unidades de la compra sin embarque. */
  unidades_sin_embarque: number;
};

/** `GET /api/compras/viajes/[id]`. */
export type ViajeDetalleApi = {
  viaje: ViajeApi;
  compras: CompraDeViajeApi[];
  embarques: EmbarqueApi[];
  /** 08q: unidades canceladas de las compras del viaje. `totales` y `compras` las incluyen; la Proforma las descuenta, y el detalle lo explica. */
  unidades_canceladas: number;
};

/** `POST /api/compras/viajes/[id]/compras`: `compras` son las revisiones nuevas. Con el viaje cerrado, `avisos` trae `viaje_cerrado`. */
export type RespuestaAsignarViajeApi = { viaje: ViajeApi; compras: { id: string; revision: number }[]; avisos: AvisoDetalleApi[] };

// ─── Paquete (§2.5) ───

export type PaqueteApi = {
  id: string;
  embarque_id: string;
  codigo: string;
  nombre: string;
  estado: EstadoPaquete;
  nota: string | null;
  responsable_efectivo: ResponsableEfectivoApi | null;
  totales: {
    /** Asignaciones activas. */
    asignaciones: number;
    compras: number;
    lineas: number;
    unidades: number;
    /** «Estimado» en 08b-1 (FIFO de M8); exacto desde 08b-2. */
    recibidas: number;
    pendientes: number;
    historicas: number;
  };
  avisos: AvisoAgrupador[];
  /**
   * 08e §5.5: el cierre sin mover stock VIGENTE que dejó el paquete sin pendiente de compras que cuentan (uno de tipo `paquete` de este
   * paquete, o uno de tipo `embarque` con recepciones en asignaciones de este paquete; el más reciente). `null` si no hay o si al paquete
   * le queda pendiente. Solo lo llena el detalle del embarque.
   */
  cierre: CierrePaqueteApi | null;
} & IngresoPaqueteApi;

/**
 * 08o (§5.3, R-7): el cierre de un paquete más lo que le queda de compras sin OC emitida (borrador, no históricas), que no se cierran:
 * «Cerrado sin mover stock (quedan 100 u sin OC emitida)». `quedan_posibles = 0` = no queda nada sin OC emitida.
 */
export type CierrePaqueteApi = CierreDetalleApi & { quedan_posibles: number };

/** 08e §5.5: cuándo y quién hizo un cierre sin mover stock (para «Recibido · Cerrado sin mover stock el 04-dic (P)»). */
export type CierreDetalleApi = { at: string; por: { perfil_id: string | null; nombre: string } };

// ─── Embarque (§2.4) ───

export type EmbarqueApi = {
  id: string;
  codigo: string;
  nombre: string;
  tipo: TipoEmbarque;
  /** Nulo en un embarque `local`. */
  viaje: ViajeResumenApi | null;
  referencia_logistica: string | null;
  /** Puerto real de este envío (decisión 96). */
  puerto_embarque: string | null;
  /** Puertos habituales de los proveedores del embarque, como sugerencia (08c; `[]` si aún no existe). */
  puertos_habituales: string[];
  /** Zarpe. */
  fecha_salida_estimada: string | null;
  /** Ingreso CD: la mercadería llega al CD (08b §2.4). Es la fecha obligatoria; no es la del ingreso al stock. */
  fecha_llegada_estimada: string;
  /** Solo la escriben las funciones de 08b-2. */
  fecha_llegada_real: string | null;
  /**
   * Mes de `coalesce(fecha_llegada_real, fecha_ingreso_estimada, fecha_llegada_estimada)`: el mes del ingreso al stock (desde 08b-1b). El
   * mes al que se alinean las asignaciones sin ingreso propio de paquete (con él, `mesDeDestino`).
   */
  periodo_llegada: Mes;
  estado: EstadoEmbarque;
  recepcion: RecepcionEmbarque;
  /** Versión para la concurrencia; cubre también a sus paquetes. */
  revision: number;
  nota: string | null;
  responsable_efectivo: ResponsableEfectivoApi | null;
  totales: {
    paquetes: number;
    compras: number;
    lineas: number;
    /** Unidades asignadas activas. */
    unidades: number;
    /** «Estimado» en 08b-1 (FIFO de M8); exacto desde 08b-2. */
    recibidas: number;
    pendientes: number;
    /** Unidades de asignaciones históricas (compra recibida o cancelada, línea inactiva o recibida al 100 %). */
    historicas: number;
    costo: CostoPorMonedaApi;
  };
  /** Proveedores de las compras del embarque (se derivan, no se guardan). */
  proveedores: ProveedorResumenApi[];
  avisos: AvisoAgrupador[];
  creado_por: PersonaFechaApi;
  modificado_por: PersonaFechaApi | null;
  /** 08f: lo que falta ingresar al stock según «Por recibir», su desglose, la insignia y la huella de contenido. */
  ingreso: IngresoEmbarqueApi;
  /** 08f: la validación abierta contra «Por recibir»; `null` = «Sin validar». */
  validacion: ValidacionEmbarqueApi | null;
} & FechasLogisticasEmbarqueApi;

/** Una asignación: unidades de una entrega que viajan en un embarque (y paquete). */
export type AsignacionApi = {
  id: string;
  entrega_id: string;
  /** Mes de la entrega (alineado con `periodo_llegada` del embarque si no está `desalineada`). */
  periodo: Mes;
  paquete_id: string | null;
  unidades: number;
  recibidas: number;
  /** `true` en 08b-1 (sale del FIFO de M8; se rotula «estimado»). Con recepciones vinculadas (08b-2), `false`. */
  recibidas_estimadas: boolean;
  pendiente: number;
  /** Asignación histórica (§2.6): no se mueve ni cuenta como pendiente. */
  historica: boolean;
  compra: {
    id: string;
    numero: string;
    /** Número de OC de la compra (08b-1b; nulo = sin registrar). Opcional en el tipo hasta que T3a lo llene siempre. */
    numero_oc?: string | null;
    /** Revisión vigente de la compra: la piden asignar, quitar y pasar pendientes (`compra_revision`). */
    revision: number;
    estado: EstadoCompra;
    proveedor: ProveedorResumenApi;
    viaje_id: string | null;
    fecha_compra: string;
  };
  linea: {
    id: string;
    tipo: TipoLinea;
    /** Ruta género · mundo · línea. */
    gml: string | null;
    marca: string | null;
    agrupacion_marca: string | null;
    tallas: TallasCompra;
    costo_unitario: number | null;
    moneda: Moneda;
  };
};

/** 08f: el detalle suma `validaciones`, las últimas `MAX_VALIDACIONES_HISTORIAL` (10), de la más reciente a la más antigua (la abierta incluida). */
export type EmbarqueDetalleApi = EmbarqueApi & {
  paquetes: PaqueteApi[];
  asignaciones: AsignacionApi[];
  validaciones: ValidacionHistorialApi[];
  /**
   * 08e §5.5: el último cierre sin mover stock VIGENTE (no deshecho) del embarque, de tipo `embarque` o `paquete`, que lo pasó a `recibido`
   * (`estado_embarque_despues = 'recibido'`); `null` si no hay.
   */
  cierre: CierreDetalleApi | null;
};

// ─── Tarjetas de embarques y validación (ficha 08f, §2 y §4) ───

/**
 * Lo que falta ingresar al stock de un embarque (08f §2 y §4.1; 08o §4.1). Lo FIRME = Σ `pendiente` de las asignaciones no históricas de
 * compras que cuentan (`confirmada`/`recibida`): `por_ingresar`, `asignadas`, `ocs` y `por_mes[].unidades`. Lo SIN OC EMITIDA (08o, decisión
 * 561) = lo mismo de compras en borrador (cualquier etapa previa a la OC): `borrador`, `por_mes[].posibles`, `por_marca[].posibles` y
 * `compras_sin_oc`. La insignia, el orden, el color, «Entra al stock» y el filtro «Con pendiente» miran firme + sin OC emitida (decisión 560).
 * El mes de cada asignación es `mesDeDestino`.
 */
export type IngresoEmbarqueApi = {
  /** Σ `por_mes.unidades`: solo lo firme (lo que se valida contra «Por recibir»). */
  por_ingresar: number;
  /** Unidades asignadas (no históricas) de compras que cuentan: con `borrador`, el «de 15.000» de «Por ingresar». */
  asignadas: number;
  /** 08o: pendiente sin OC emitida (compras en borrador, no históricas) = Σ `por_mes.posibles`. Mueve el Flujo como posible. */
  borrador: number;
  /**
   * Por mes de ingreso, ordenado por mes; entra un mes si `unidades + posibles > 0` (08o: puede venir con `unidades = 0`). `unidades` = firme;
   * `posibles` = sin OC emitida. `paquetes` = códigos de los paquetes con ingreso propio en ese mes (de lo firme o de lo sin OC emitida).
   */
  por_mes: { mes: Mes; unidades: number; posibles: number; paquetes: string[] }[];
  /**
   * Por `agrupacion_marca ?? marca ?? "Sin marca"`: las 5 mayores por `unidades + posibles` (desc; nombre al empatar) y, si hay más, «Otras»
   * con el resto (suma los dos). `unidades` = firme; `posibles` = sin OC emitida.
   */
  por_marca: { etiqueta: string; unidades: number; posibles: number }[];
  /** Menor mes con `unidades + posibles > 0` («Entra al stock»; si es nulo, la pantalla usa `periodo_llegada`). */
  primer_mes: Mes | null;
  /** La única insignia, sobre firme + sin OC emitida (precedencia: cancelado > ingreso_vencido > retrasado > ingreso_pendiente > sin_pendientes). */
  estado: EstadoTarjetaEmbarque;
  /** Ingreso CD (aaaa-mm-dd), solo si `estado = "retrasado"` («Retrasado · en CD desde 12-mar-2026»). */
  en_cd_desde: string | null;
  /** `numero_oc` (o `numero` si no tiene) de las compras FIRMES con por ingresar > 0, sin repetir y en orden. */
  ocs: string[];
  /**
   * 08o: las compras sin OC emitida (borrador) con pendiente > 0, por número. `numero_oc` puede venir (aprobación JPA o SA con el número ya
   * reservado: «C-000141 (OC 4530, por aprobar)»); `etapa` es una de las previas a la OC.
   */
  compras_sin_oc: CompraSinOcApi[];
  /** Huella de contenido (md5, 32 hex): la que `POST …/validacion` debe reenviar en `huella`. */
  huella: string;
};

/** 08o: una compra sin OC emitida de un embarque (`IngresoEmbarqueApi.compras_sin_oc`). */
export type CompraSinOcApi = { numero: string; numero_oc: string | null; etapa: EtapaCompra };

/** La validación abierta de un embarque (08f §4.1). Vigente si la `revision` y la huella son las de ahora; si no, «cambió después». */
export type ValidacionEmbarqueApi = {
  id: string;
  /** Instante ISO de la validación («Validado por Javier el 4/12»). */
  validado_at: string;
  por: { perfil_id: string | null; nombre: string };
  /** `revision` del embarque al validar. */
  revision: number;
  /** Lo que se vio por ingresar al validar. */
  unidades: number;
  nota: string | null;
  vigente: boolean;
  /** Qué cambió: la revisión del embarque (se mira primero) o el contenido; `null` si está vigente. */
  desactualizada_por: CausaValidacionDesactualizada | null;
};

/** Una validación del historial del detalle (08f §4.2): la abierta (`fin = null`) y las cerradas, con quién y cuándo terminaron. */
export type ValidacionHistorialApi = {
  id: string;
  validado_at: string;
  por: { perfil_id: string | null; nombre: string };
  revision: number;
  unidades: number;
  /** Copia de `ingreso.por_mes` al validar (`{ mes, unidades }`). */
  resumen: { mes: Mes; unidades: number }[];
  nota: string | null;
  fin: FinValidacion | null;
  fin_at: string | null;
  fin_por: { perfil_id: string | null; nombre: string | null } | null;
};

/**
 * La parte sin asignar a ningún embarque de las entregas de compras CONFIRMADAS con línea activa no completa (08f §4.1; misma regla que la
 * pestaña «Sin agrupador», sin borradores). La tarjeta «Sin embarque», no validable.
 */
/**
 * 08e: lo vencido de «Sin embarque», con el MISMO cálculo que «Por cerrar» (pendiente FIFO tras las recepciones, compras confirmadas, entrega
 * `≤ k'`): `compras_vencidas` = las tarjetas «Compra … sin embarque» de esa pestaña y `unidades_vencidas` = su vencido. No depende del filtro
 * de viaje de la lista. Con `k' = null`, ceros. Es lo que pinta «N compras con ingreso vencido · Por cerrar».
 */
export type VencidoSinEmbarqueApi = { compras_vencidas: number; unidades_vencidas: number };

/**
 * «Sin embarque» (08f): `por_ingresar`, `compras` y `por_mes` son lo SIN ASIGNAR de compras confirmadas (la misma regla que «Sin agrupador»;
 * respetan el filtro de viaje). Para lo vencido, usar `compras_vencidas` / `unidades_vencidas` (08e), no `por_mes` filtrado por `k'`: lo sin
 * asignar no descuenta lo recibido.
 */
export type SinEmbarqueApi = { por_ingresar: number; compras: number; por_mes: { mes: Mes; unidades: number }[] } & VencidoSinEmbarqueApi;

/** `GET /api/compras/embarques` (08f): la lista en el orden de las tarjetas, `k'` (último mes publicado) y el resumen «Sin embarque». */
export type RespuestaEmbarquesApi = { embarques: EmbarqueApi[]; k_prima: Mes | null; sin_embarque: SinEmbarqueApi };

/** `GET /api/compras/embarques/[id]`: el detalle y `k'` (08m: el aviso «Elige un mes posterior a …» de Partir, también entrando directo al detalle). */
export type RespuestaEmbarqueApi = { embarque: EmbarqueDetalleApi; k_prima: Mes | null };

/** Cuerpo de `POST /api/compras/embarques/[id]/validacion` (el esquema es `validarEmbarqueSchema`). `huella` = `ingreso.huella` que se vio. */
export type ValidarEmbarqueCuerpo = { revision: number; huella: string; nota?: string };

// ─── Fechas logísticas, línea de tiempo y número de OC (ficha 08b-1b, §2, §3.2 y §3.3) ───

/**
 * Un hito de la línea de tiempo (§3.3). `fecha` y `hora` son lo vigente (en el ingreso al stock sin fijar, la del Ingreso CD con
 * `igual_a_ingreso_cd`); `hora` solo existe en `inicio_operativo`. `fecha_original` es la primera fecha que tuvo (de los eventos) y
 * `retraso_dias` los días entre ella y la vigente (nulo si no hay o no cambió); `reprogramaciones` no cuenta las causas `correccion` ni
 * `programacion`. `manda_el_mes` marca el hito que decide el mes del flujo (el ingreso al stock).
 */
export type HitoApi = {
  hito: Hito;
  fecha: string | null;
  hora: string | null;
  estado: EstadoHito;
  /** Solo `ingreso_stock` sin fijar: muestra la fecha del Ingreso CD con la nota «igual al Ingreso CD». */
  igual_a_ingreso_cd?: boolean;
  /** Solo `ingreso_stock` de un tramo en un paquete con ingreso propio: la nota «del paquete Al barrer». */
  del_paquete?: { codigo: string; nombre: string };
  fecha_original: string | null;
  retraso_dias: number | null;
  reprogramaciones: number;
  manda_el_mes: boolean;
};

/** El hito más urgente de un embarque o de una compra (lista de Embarques y de Compras). */
export type ProximoHitoApi = { hito: Hito; fecha: string | null; hora: string | null; estado: EstadoHito };

/**
 * Lo que 08b-1b suma a `EmbarqueApi` (§3.3). OPCIONAL en el tipo solo mientras T3a no lo llena; `servicio.ts` lo entrega siempre desde
 * T3a y entonces se vuelve obligatorio (como se hizo con `asignaciones` en `EntregaLineaApi`).
 */
export type FechasLogisticasEmbarqueApi = {
  /** Arribo a puerto; no aplica a un `local`. */
  fecha_puerto_estimada?: string | null;
  fecha_inicio_operativo_estimada?: string | null;
  /** `hh:mm`, hora de Lima. */
  hora_inicio_operativo?: string | null;
  /** Ingreso al stock fijado; nulo = el día del Ingreso CD. */
  fecha_ingreso_estimada?: string | null;
  /** Último hito que ya ocurrió. */
  hito_confirmado?: HitoConfirmable | null;
  /** Almacén o ciudad de origen («California»). */
  origen?: string | null;
  /** Los cinco hitos logísticos (zarpe, arribo, ingreso_cd, inicio_operativo, ingreso_stock), en ese orden. */
  hitos?: HitoApi[];
  /** Suma de las reprogramaciones de los cinco hitos y de los ingresos de paquete. */
  reprogramaciones_total?: number;
  proximo_hito?: ProximoHitoApi | null;
};

/** Lo que 08b-1b suma a `PaqueteApi` (§3.3), opcional por la misma razón que `FechasLogisticasEmbarqueApi`. */
export type IngresoPaqueteApi = {
  /** Ingreso al stock propio; nulo = hereda el del embarque. */
  fecha_ingreso?: string | null;
  periodo_ingreso?: Mes | null;
  ingreso_propio?: boolean;
  /** Lotes al barrer (`barrer_marca` y `barrer_mezcla`) con asignaciones activas en el paquete. */
  lotes_al_barrer?: number;
  /** Subido a la llegada del embarque por el piso de §2.5: la fecha que tenía antes. */
  ajustado_desde?: string | null;
};

/** Un tramo de la línea de tiempo de una compra: (embarque, paquete) con sus unidades, o «Sin embarque» (`embarque = null`). */
export type TramoLineaTiempoApi = {
  embarque: { id: string; codigo: string; nombre: string; origen: string | null } | null;
  paquete: { id: string; codigo: string; nombre: string } | null;
  unidades: number;
  /** Mes del tramo: `mesDeDestino` (en «Sin embarque», el mes de su entrega). */
  mes: Mes;
  /** Los seis hitos, con la orden de compra primero. */
  hitos: HitoApi[];
};

/** Un cambio de la vista previa de fechas (§3.3): qué hito (o el ingreso de qué paquete) pasa de qué a qué, y cuántos días. */
export type CambioFechaApi = {
  hito: Hito | "ingreso_paquete" | "hito_confirmado";
  paquete?: { id: string; codigo: string };
  antes: string | null;
  despues: string | null;
  /** Días entre las dos fechas (positivo = se atrasa); nulo si falta alguna. */
  dias: number | null;
};

/**
 * Vista previa de `POST …/fechas`, `POST …/ingreso` y `POST …/paquete`: el plan de movimiento más lo que cambia en las fechas. `meses`
 * lista el traslado de unidades entre meses; `reprograma` dice si pedirá motivo y causa (§2.10, paso 3). Con `reprograma = false` y sin
 * meses que cambien, se aplica sin vista previa (sin `huella_plan`).
 */
export type PlanFechasApi = PlanMovimientoApi & {
  cambios: CambioFechaApi[];
  meses: { de: Mes; a: Mes; unidades: number }[];
  reprograma: boolean;
};

/** Cuerpo de `POST /api/compras/embarques/[id]/fechas` tal como lo arma la pantalla (el esquema es `cambiarFechasSchema`). */
export type CambiarFechasCuerpo = {
  revision: number;
  fecha_zarpe?: string | null;
  fecha_arribo?: string | null;
  fecha_ingreso_cd?: string;
  inicio_operativo?: { fecha: string; hora: string | null } | null;
  fecha_ingreso_stock?: string | null;
  hito_confirmado?: HitoConfirmable | null;
  motivo?: string;
  causa?: CausaFecha;
  huella_plan?: string;
};

/** Cuerpo de `POST /api/compras/paquetes/[id]/ingreso`. `fecha_ingreso_stock = null` = el paquete hereda el del embarque. */
export type IngresoPaqueteCuerpo = { revision_embarque: number; fecha_ingreso_stock: string | null; motivo?: string; causa?: CausaFecha; huella_plan?: string };

// ─── Movimientos (vista previa y resultado; §3, §3.4, §3.5) ───

/** Dónde está una unidad: mes de su entrega, embarque y paquete (nulos = «sin embarque» / «sin paquete»). */
export type UbicacionMovimientoApi = {
  periodo: Mes;
  embarque: { id: string; codigo: string } | null;
  paquete: { id: string; codigo: string } | null;
};

export type MovimientoApi = {
  compra_numero: string;
  /** Texto corto de la línea («DENIM · ALFA»). */
  linea: string;
  de: UbicacionMovimientoApi;
  a: UbicacionMovimientoApi;
  unidades: number;
};

/**
 * Lo que `?previsualizar=1` devuelve de cualquier movimiento, sin escribir. `huella_plan` (hash del resumen: compras, líneas,
 * de → a y unidades) es lo que el cliente reenvía al escribir para que la API pueda reintentar una vez (R19).
 */
export type PlanMovimientoApi = {
  operacion: OperacionMovimiento;
  huella_plan: string;
  compras_afectadas: number;
  lineas: number;
  unidades_movidas: number;
  movimientos: MovimientoApi[];
  avisos: AvisoDetalleApi[];
};

/**
 * Lo que devuelve escribir un movimiento. `compras` son las revisiones nuevas de las compras TOCADAS (las que cambiaron sus entregas,
 * repartos o asignaciones; 0034): puede ser una lista vacía y NO trae una entrada por cada compra del plan. Las que no salen conservan su
 * revisión: quien necesite una revisión vigente de otra compra debe releerla, no suponerla.
 */
export type RespuestaMovimientoApi = {
  embarque: EmbarqueDetalleApi;
  /** Otros embarques que el movimiento tocó (origen y destino, p. ej. al mover un paquete o pasar pendientes). */
  embarques_tocados: { id: string; codigo: string; revision: number }[];
  compras: { id: string; revision: number }[];
  avisos: AvisoDetalleApi[];
};

// ─── 08m · Mover OCs a otro embarque y partir el ingreso (ficha 08m, §3.2) ───

/**
 * Una OC en la vista previa de «Mover OC» o «Partir ingreso». `rotulo` = «OC 4501», o el número interno («C-000204») si la compra no tiene
 * OC (`rotuloOc`, M-11). `unidades_mueven` = lo que pasa al destino (o al agrupador nuevo); `unidades_quedan` = lo que la OC conserva en el
 * embarque de origen después (lo ya ingresado y, en Partir, lo pendiente que no se parte); `quedan_estimadas` = algo de lo ingresado sale
 * del FIFO de M8 (recepciones heredadas: «est.»). `meses_antes`: meses de las entregas de donde salen las unidades; `mes_despues`: el de
 * destino. `paquetes_antes`: códigos de los paquetes del origen de donde salen (vacío = sin paquete).
 */
export type OcMovidaApi = {
  compra_id: string;
  numero: string;
  numero_oc: string | null;
  rotulo: string;
  proveedor: string;
  estado: EstadoCompra;
  /** Líneas de la OC con unidades que se mueven. */
  lineas: number;
  unidades_mueven: number;
  unidades_quedan: number;
  quedan_estimadas: boolean;
  meses_antes: Mes[];
  mes_despues: Mes;
  paquetes_antes: string[];
};

/**
 * Cómo cambia una tarjeta de embarque (08f) con la operación. Se calcula con la MISMA regla de la tarjeta (`ingresoDeEmbarque` sobre el
 * contexto simulado, R-20), así que coincide con lo que se verá después de aplicar. `embarque_id = null` y `codigo = null` = el embarque
 * nuevo de «Partir» en otro contenedor («se numera al aplicar»).
 */
export type EfectoTarjetaApi = {
  embarque_id: string | null;
  codigo: string | null;
  /** Firme (`IngresoEmbarqueApi.por_ingresar`) antes y después. */
  por_ingresar_antes: number;
  por_ingresar_despues: number;
  /** 08o (§4.3): sin OC emitida (`IngresoEmbarqueApi.borrador`) antes y después: «por ingresar 300 → 0 u (de ellas 100 → 0 sin OC emitida)». */
  posibles_antes: number;
  posibles_despues: number;
  /** Meses con `unidades + posibles > 0` después (`unidades` firme, `posibles` sin OC emitida), por mes. */
  por_mes_despues: { mes: Mes; unidades: number; posibles: number }[];
  /** El embarque tiene una validación abierta contra «Por recibir»: quedará desactualizada (su revisión sube). */
  validacion_caduca: boolean;
};

/** Vista previa de `POST /api/compras/embarques/[id]/mover-oc?previsualizar=1`: el plan, el destino, las OCs y el efecto en las tarjetas (origen y destino). */
export type VistaMoverOcApi = PlanMovimientoApi & {
  destino: { id: string; codigo: string; nombre: string; tipo: TipoEmbarque; viaje: string | null; paquete: string | null; mes: Mes };
  ocs: OcMovidaApi[];
  efecto: EfectoTarjetaApi[];
};

/**
 * Vista previa de `POST /api/compras/embarques/[id]/partir?previsualizar=1`. `nuevo` es el agrupador que se creará: en modo `paquete`, un
 * paquete del mismo embarque con su ingreso al stock (`fecha_ingreso`, ya subida al piso si hacía falta: `ingreso_ajustado_desde` es la fecha
 * pedida); en modo `embarque`, un embarque planificado con el tipo y el viaje del origen (`ingreso_cd`, `tipo_embarque`, `viaje`). `codigo`
 * nulo = «se numera al aplicar». `efecto`: el origen y, en modo `embarque`, el nuevo (`embarque_id: null`).
 */
export type VistaPartirApi = PlanMovimientoApi & {
  modo: ModoPartir;
  nuevo: {
    tipo: "paquete" | "embarque";
    codigo: string | null;
    nombre: string;
    fecha_ingreso: string;
    ingreso_ajustado_desde: string | null;
    mes: Mes;
    ingreso_cd?: string;
    tipo_embarque?: TipoEmbarque;
    viaje?: string | null;
  };
  ocs: OcMovidaApi[];
  efecto: EfectoTarjetaApi[];
};

/** Respuesta de aplicar «Partir ingreso»: la de cualquier movimiento más el agrupador creado, con su id y su código reales (R-21). */
export type RespuestaPartirApi = RespuestaMovimientoApi & { creado: { tipo: "paquete" | "embarque"; id: string; codigo: string } };

/** Cuerpo de `POST /api/compras/embarques/[id]/mover-oc` tal como lo arma la pantalla (el esquema es `moverOcSchemaPara(id)`). */
export type MoverOcCuerpo = {
  revision: number;
  compras: string[];
  embarque_destino_id: string;
  revision_destino: number;
  paquete_destino_id: string | null;
  causa: CausaFecha;
  motivo: string;
  /** Obligatoria al aplicar (sin ella, `409 plan_cambio`): la de la vista previa. */
  huella_plan?: string;
};

/** Datos del paquete nuevo de «Partir» en el mismo contenedor. Código vacío = se numera al aplicar; responsable nulo = hereda del embarque. */
export type PaqueteNuevoCuerpo = { codigo?: string; nombre: string; responsable_id: string | null; nota?: string | null; fecha_ingreso_stock: string };

/** Datos del embarque nuevo de «Partir» en otro contenedor: los campos de `ModalEmbarque`, sin tipo ni viaje (se heredan del origen). */
export type EmbarqueNuevoCuerpo = {
  codigo?: string;
  nombre: string;
  responsable_id: string | null;
  referencia_logistica?: string | null;
  puerto_embarque?: string | null;
  origen?: string | null;
  nota?: string | null;
  fecha_salida_estimada?: string | null;
  fecha_puerto_estimada?: string | null;
  /** Ingreso CD, obligatoria. */
  fecha_llegada_estimada: string;
  fecha_inicio_operativo_estimada?: string | null;
  hora_inicio_operativo?: string | null;
  /** Ingreso al stock; vacío = el día del Ingreso CD. */
  fecha_ingreso_estimada?: string | null;
};

/** Cuerpo de `POST /api/compras/embarques/[id]/partir` (el esquema es `partirSchema`). `items`: unidades a partir por asignación (> 0). */
export type PartirCuerpo = {
  revision: number;
  items: { asignacion_id: string; unidades: number }[];
  causa: CausaFecha;
  motivo: string;
  huella_plan?: string;
} & ({ modo: "paquete"; paquete: PaqueteNuevoCuerpo } | { modo: "embarque"; embarque: EmbarqueNuevoCuerpo });

// ─── 08e · «Por cerrar»: llegadas vencidas, cierres sin mover stock y reprogramar (ficha 08e, §4.2) ───

/**
 * Unidades vencidas de una compra dentro de un grupo («C-000031 · OC 4512 · 300 u»). 08o: `sin_oc` = la compra está en borrador (sin OC
 * emitida: sus unidades van en `vencido_posibles`, no se cierran); `etapa` = su etapa comercial (`oc_emitida` en las firmes).
 */
export type CompraLlegadaApi = { id: string; numero: string; numero_oc: string | null; proveedor: string; unidades: number; sin_oc: boolean; etapa: EtapaCompra };

/**
 * Por qué un grupo (o un paquete) no se puede cerrar todavía (08e, B1): alguna compra tiene fecha de un mes POSTERIOR al de su llegada
 * vencida. `texto` es el aviso listo para mostrar («La compra C-000082 tiene fecha 01-dic-2026, posterior al mes en que llegó (nov-2026):
 * corrige la fecha de compra (Registro › compra › Editar cabecera) y vuelve a cerrar.»); `compras`, para enlazar cada una. Reprogramar sigue
 * disponible (si de verdad llegó después).
 */
export type BloqueoCierreApi = {
  /**
   * 08o (§4.2, decisión 563): `sin_oc_vencido` = el grupo tiene vencida alguna compra sin OC emitida (no se cierra; se reprograma o, si es
   * mixto, se usa «Partir ingreso…»). Tiene precedencia: si concurre con `fecha_compra_posterior`, el motivo es `sin_oc_vencido`, `texto`
   * trae las dos frases (primero la de sin OC emitida) y `compras` todas.
   */
  motivo: "fecha_compra_posterior" | "sin_oc_vencido";
  texto: string;
  /** Las compras que enlazar. En una de sin OC emitida, `fecha_compra` es la de la compra y `mes_llegada` el primer mes vencido. */
  compras: { id: string; numero: string; fecha_compra: string; mes_llegada: Mes }[];
};

/**
 * Lo que el mismo embarque tiene por ingresar en un mes posterior a k' (no se cierra: «T2 llega ene-2027»). `unidades` = firme; 08o:
 * `posibles` = sin OC emitida. El mes entra si `unidades + posibles > 0`.
 */
export type NoVencidoApi = { mes: Mes; unidades: number; posibles: number; paquetes: string[] };

/**
 * El vencido de un embarque por paquete (`paquete = null` = «Sin paquete»: las asignaciones directas). Solo se actúa por paquete desde el
 * despliegue. `fija_paquete`: la fecha que el cierre del paquete le fijaría como ingreso propio (si no lo tiene); `null` si ya lo tiene.
 */
export type PaqueteLlegadaApi = {
  paquete: { id: string; codigo: string; nombre: string; ingreso_propio: boolean; fecha_ingreso: string | null } | null;
  meses: Mes[];
  /** Vencido firme (lo que se cerraría). */
  vencido: number;
  /** 08o: vencido sin OC emitida del paquete (no se cierra; bloquea el cierre con `sin_oc_vencido`). */
  vencido_posibles: number;
  compras: CompraLlegadaApi[];
  /** Alguna unidad recibida de una recepción heredada (FIFO, sin dirigir): el vencido es una estimación. */
  estimado: boolean;
  /** Vencidas cuya entrega quedó en un mes posterior a k': no se cierran. Con la regla de vencido (manda la entrega) queda en 0. */
  desalineadas: number;
  fija_paquete: string | null;
  /** Estado del embarque si se cierra SOLO este paquete (`null` = no cambia). */
  estado_embarque_despues: EstadoEmbarque | null;
  /** `null` = se puede cerrar el paquete; si no, por qué no (B1). */
  bloqueo_cierre: BloqueoCierreApi | null;
};

/** Un embarque con algo vencido: la tarjeta de 08f (`embarque`) más lo que «Por cerrar» necesita. Está aquí si y solo si su insignia es «Ingreso vencido». */
export type GrupoEmbarqueLlegadaApi = {
  tipo: "embarque";
  id: string;
  rotulo: string;
  embarque: EmbarqueApi;
  /** Σ por ingresar FIRME vencido (mes de su entrega ≤ k'). */
  vencido: number;
  /** 08o: Σ vencido sin OC emitida. El grupo existe si `vencido + vencido_posibles > 0`. */
  vencido_posibles: number;
  meses: Mes[];
  paquetes: PaqueteLlegadaApi[];
  no_vencido: NoVencidoApi[];
  compras: CompraLlegadaApi[];
  estimado: boolean;
  /**
   * Compras en borrador con algo asignado vencido: no se cierran (y, mientras sigan asignadas, el embarque no pasa a recibido). 08o: la
   * pantalla no muestra su aviso cuando `bloqueo_cierre.motivo = "sin_oc_vencido"` (sería redundante).
   */
  borradores_excluidos: number;
  desalineadas: number;
  /** Estado del embarque tras cerrarlo entero (`recibido` o `null` = no cambia). */
  estado_embarque_despues: EstadoEmbarque | null;
  /** `null` = se puede cerrar; si no, por qué no (B1): sin [Cerrar] ni casilla de bloque, con el aviso y el enlace a cada compra. */
  bloqueo_cierre: BloqueoCierreApi | null;
};

/** Una entrega vencida de una compra sin embarque (su parte suelta). */
export type EntregaLlegadaApi = { linea_id: string; entrega_id: string; periodo: Mes; unidades: number };

/** Una compra sin embarque con algo vencido (todas sus líneas juntas: «Compra C-000052 · OC 4512»). */
export type GrupoCompraLlegadaApi = {
  tipo: "compra";
  id: string;
  rotulo: string;
  compra: { id: string; numero: string; numero_oc: string | null; revision: number; proveedor: ProveedorResumenApi; fecha_compra: string };
  vencido: number;
  meses: Mes[];
  lineas: number;
  entregas: EntregaLlegadaApi[];
  estimado: boolean;
  /** `null` = se puede cerrar; si no, por qué no (B1). */
  bloqueo_cierre: BloqueoCierreApi | null;
};

export type GrupoLlegadaApi = GrupoEmbarqueLlegadaApi | GrupoCompraLlegadaApi;

/** Un embarque vencido (ingreso ≤ k') en planificado o en tránsito sin nada por ingresar: se marca recibido con un cierre de 0 u. */
export type EmbarqueVacioApi = {
  id: string;
  codigo: string;
  nombre: string;
  rotulo: string;
  estado: EstadoEmbarque;
  periodo_llegada: Mes;
  fecha_llegada_estimada: string;
  revision: number;
  responsable_efectivo: ResponsableEfectivoApi | null;
};

/** Un cierre (vigente o deshecho) de los últimos 60 días. */
export type CierreApi = {
  id: string;
  lote_id: string;
  tipo: TipoCierre;
  /** «Embarque 261102», «Paquete T1 de 261101», «Compra C-000052 · OC 4512». */
  rotulo: string;
  embarque: { id: string; codigo: string } | null;
  paquete: { id: string; codigo: string } | null;
  compra: { id: string; numero: string; numero_oc: string | null } | null;
  k_prima: Mes;
  unidades: number;
  compras: { compra_id: string; numero: string; unidades: number }[];
  estado_embarque_antes: EstadoEmbarque | null;
  estado_embarque_despues: EstadoEmbarque | null;
  paquete_ingreso_fijado: string | null;
  nota: string | null;
  por: { perfil_id: string | null; nombre: string };
  at: string;
  /** `null` = vigente (se puede deshacer). */
  revertido: { at: string; por: { perfil_id: string | null; nombre: string | null }; motivo: string | null } | null;
};

export type TotalesLlegadasApi = {
  /** Embarques + compras sin embarque con algo vencido (los paquetes van dentro de su embarque). */
  llegadas: number;
  embarques: number;
  compras: number;
  /** Unidades vencidas firmes. */
  unidades: number;
  /** 08o: unidades vencidas sin OC emitida («850 u, de ellas 300 sin OC emitida» = `unidades + unidades_posibles` y `unidades_posibles`). */
  unidades_posibles: number;
};

/** `GET /api/compras/llegadas`. `grupos` en orden de ingreso al stock (del más antiguo al más reciente). `sin_mes`: aún no hay stock publicado. */
export type LlegadasApi =
  | {
      estado: "ok";
      k_prima: Mes;
      /** `k'+1`: el mes en que el flujo sigue esperando lo vencido. */
      periodo_actual: Mes;
      grupos: GrupoLlegadaApi[];
      vacios: EmbarqueVacioApi[];
      /** Totales de `grupos` (con `?solo=mios`, solo los del usuario): la cabecera de la lista. */
      totales: TotalesLlegadasApi;
      /**
       * Totales de TODO «Por cerrar», sin el filtro `?solo=mios`: el conteo de la pestaña «Por cerrar (n)» (`llegadas`) y sus unidades, que
       * ve también el comprador (el resumen de la alerta exige rol).
       */
      totales_todos: TotalesLlegadasApi;
      /** Cierres de los últimos 60 días, del más reciente al más antiguo (hasta `MAX_CIERRES_RECIENTES`). */
      cierres_recientes: CierreApi[];
      /** `true` si en la ventana de 60 días había más cierres que el tope: la pantalla avisa que no se muestran todos. */
      cierres_truncado: boolean;
    }
  | { estado: "sin_mes" };

/** `GET /api/compras/llegadas/resumen` (la alerta; admin y planner). Nunca `5xx`: si algo falla o no hay mes, `no_disponible`. */
export type ResumenLlegadasApi = ({ estado: "ok"; k_prima: Mes; periodo_actual: Mes } & TotalesLlegadasApi) | { estado: "no_disponible" };

/** Cuerpo de `POST /api/compras/llegadas/cerrar` (esquema `cerrarLlegadasSchema`). */
export type CerrarLlegadasCuerpo = {
  grupos: ({ tipo: "embarque"; embarque_id: string; revision: number } | { tipo: "paquete"; paquete_id: string; revision_embarque: number } | { tipo: "compra"; compra_id: string; revision: number })[];
  k_prima: Mes;
  nota?: string;
  huella_plan?: string;
};

/** Un grupo en la vista previa de cerrar. */
export type GrupoVistaCerrarApi = {
  tipo: TipoCierre;
  objeto_id: string;
  rotulo: string;
  unidades: number;
  meses: Mes[];
  compras: CompraLlegadaApi[];
  no_vencido: NoVencidoApi[];
  borradores_excluidos: number;
  estimado: boolean;
  /** Estado actual del embarque (embarque y paquete); `null` en una compra. */
  estado_embarque: EstadoEmbarque | null;
  /** `recibido` si pasa a recibido; `null` = no cambia. */
  estado_embarque_despues: EstadoEmbarque | null;
  /**
   * Por qué el embarque NO pasa a recibido aunque no le quede nada de compras confirmadas (I2): «El embarque sigue en tránsito porque tiene
   * la compra borrador C-000099: …». `null` en el resto de casos.
   */
  aviso_estado: string | null;
  /** Fecha que se fija como ingreso propio del paquete (solo paquete sin ingreso propio). */
  fija_paquete: string | null;
};

/** `?previsualizar=1` de cerrar: lo que se cerraría y la huella que hay que reenviar al confirmar. */
export type VistaCerrarLlegadasApi = { huella_plan: string; k_prima: Mes; grupos: GrupoVistaCerrarApi[]; unidades: number; texto: string };

/** Cerrar confirmado: un cierre por grupo (mismo `lote_id`), las revisiones nuevas de las compras y el estado de los embarques. */
export type RespuestaCerrarLlegadasApi = {
  lote_id: string;
  cierres: { id: string; tipo: TipoCierre; objeto_id: string; unidades: number }[];
  compras: { id: string; revision: number }[];
  embarques: { id: string; revision: number; estado: EstadoEmbarque }[];
};

/** Cuerpo de `POST /api/compras/llegadas/cierres/[id]/deshacer`. */
export type DeshacerCierreCuerpo = { motivo: string };

export type RespuestaDeshacerCierreApi = {
  cierre_id: string;
  compras: { id: string; revision: number; estado: EstadoCompra }[];
  embarque: { id: string; revision: number; estado: EstadoEmbarque } | null;
};

/** Cuerpo de `POST /api/compras/llegadas/reprogramar` (esquema `reprogramarLlegadaSchema`). */
export type ReprogramarLlegadaCuerpo = (
  | { tipo: "embarque"; embarque_id: string; revision: number; fecha_ingreso_stock: string }
  | { tipo: "paquete"; paquete_id: string; revision_embarque: number; fecha_ingreso_stock: string }
  | { tipo: "compra"; compra_id: string; revision: number; periodo: Mes; /** 08h: modo «previa a la OC» (mover la llegada esperada). */ entregas?: string[] }
) & { motivo: string; causa: CausaFecha; k_prima: Mes; huella_plan?: string };

/** `?previsualizar=1` de reprogramar una compra sin embarque. */
export type VistaReprogramarCompraApi = { huella_plan: string; desde: Mes[]; hacia: Mes; unidades: number; avisos: AvisoDetalleApi[]; texto: string };

/** Reprogramar confirmado. */
export type RespuestaReprogramarLlegadaApi = { tipo: TipoCierre; objeto_id: string; desde: Mes[]; hacia: Mes; unidades: number };

// ─── Sin agrupador, opciones e historial (§3.3, §4.4) ───

/** Una entrega con unidades sin embarque (compras en borrador o confirmadas). */
export type EntregaSinEmbarqueApi = {
  entrega_id: string;
  periodo: Mes;
  unidades: number;
  /** `unidades` menos lo ya asignado a embarques. */
  sin_asignar: number;
  compra: AsignacionApi["compra"];
  linea: AsignacionApi["linea"];
};

export type CompraSinViajeApi = CompraDeViajeApi & { origen: string };

export type SinAgrupadorApi = { entregas: EntregaSinEmbarqueApi[]; compras_sin_viaje: CompraSinViajeApi[] };

export type OpcionViajeApi = { id: string; codigo: string; nombre: string; estado: EstadoViaje; fecha_inicio: string };
export type OpcionEmbarqueApi = {
  id: string;
  codigo: string;
  nombre: string;
  tipo: TipoEmbarque;
  estado: EstadoEmbarque;
  periodo_llegada: Mes;
  viaje_id: string | null;
  revision: number;
  /** Origen del embarque, para el selector («Embarque 261201 · California»; 08b-1b §4.6). */
  origen?: string | null;
};
export type OpcionPaqueteApi = {
  id: string;
  embarque_id: string;
  codigo: string;
  nombre: string;
  estado: EstadoPaquete;
  /** 08m (M-5): mes del ingreso propio del paquete; `null` = entra con su embarque (el mes es el `periodo_llegada` del embarque). */
  periodo_ingreso: Mes | null;
};

/** `GET /api/compras/agrupadores/opciones`: para los selectores (los viajes cerrados van al final, marcados «(cerrado)»: lo hace la pantalla). */
export type OpcionesAgrupadoresApi = {
  viajes: OpcionViajeApi[];
  embarques: OpcionEmbarqueApi[];
  paquetes: OpcionPaqueteApi[];
  asignables: AsignableApi[];
  /** Puertos ya usados en embarques, para la sugerencia del campo Puerto. */
  puertos: string[];
  /** Orígenes ya usados en embarques, para la sugerencia del campo Origen (08b-1b). */
  origenes?: string[];
  /** 08n (I8): todos los códigos de viajes y embarques, también los cancelados (un código no se reutiliza), para proponer el siguiente. */
  codigos?: { viajes: string[]; embarques: string[] };
};

export type EventoAgrupadorApi = {
  id: string;
  viaje_id: string | null;
  embarque_id: string | null;
  paquete_id: string | null;
  accion: AccionAgrupadorEvento;
  antes: unknown | null;
  despues: unknown | null;
  motivo: string | null;
  /** Causa de una reprogramación (08b-1b); nula en los eventos que no reprograman. */
  causa?: CausaFecha | null;
  resumen: string | null;
  /** `[{ compra_id, revision_nueva }]`. */
  compras: { compra_id: string; revision_nueva: number }[];
  usuario_nombre: string | null;
  created_at: string;
};

// ─── Viaje activo (§3.8) ───

/** Un `uuid` de viaje, `todos` o `sin_viaje`. Vive en la cookie `v2_viaje_activo`; nunca da ni quita permisos. */
export type ViajeActivoApi = string;

// ─── Importador de agrupadores (§3.11) ───

export type ModoImportacionAgrupadores = "previsualizar" | "aplicar";

export type ResumenClasificacionApi = { nuevas: number; iguales: number; cambiadas: number; omitidas: number };

export type FilaImportacionAgrupadorApi = {
  /** Número de fila del archivo (1-based). */
  fila: number;
  /** Nulo si la fila no trae un tipo válido (`tipo_invalido`). */
  tipo: TipoAgrupador | null;
  /** Clave normalizada: `tipo|código` o la natural (`tipo|NOMBRE|fecha`, `paquete|EMBARQUE|NOMBRE`). */
  clave: string;
  clasificacion: ClasificacionAgrupadorImportado;
  /** Nulo en `previsualizar` para las nuevas sin código: «se numera al aplicar». */
  codigo_final: string | null;
  /** Solo en `omitida`. */
  motivo?: MotivoOmisionAgrupador;
  /** En `cambiada` y en algunas omisiones: qué difiere («fecha_llegada 2026-11-20 → 2026-11-25»). */
  detalle?: string;
  avisos: AvisoImportacionAgrupador[];
};

export type ReporteImportacionAgrupadoresApi = {
  modo: ModoImportacionAgrupadores;
  resumen: ResumenClasificacionApi & { por_tipo: Record<TipoAgrupador, ResumenClasificacionApi> };
  filas: FilaImportacionAgrupadorApi[];
  /** Solo con `modo = "aplicar"`: los códigos asignados. */
  creados?: { tipo: TipoAgrupador; id: string; codigo: string }[];
};

// ─── Importador de compras: columnas VIAJE, EMBARQUE y PAQUETE (§3.9) ───

/** Lo que el reporte del importador de compras suma por las columnas nuevas (T3b lo cuelga de `ReporteImportacionComprasApi`). */
export type AgrupadorImportacionCompraApi = {
  fila: number;
  viaje: { id: string; codigo: string } | null;
  embarque: { id: string; codigo: string } | null;
  paquete: { id: string; codigo: string } | null;
  /** Qué se hizo: asignó viaje, asignó embarque, no tocó (`igual` ya asignada a otro: `agrupador_distinto`) o se omitió. */
  resultado: "asignado" | "sin_cambio" | "omitido";
  motivo?: MotivoOmisionCompraAgrupador;
  avisos: AvisoImportacionCompraAgrupador[];
  /**
   * Solo con `modo = "aplicar"`: la compra se importó pero la asignación falló (un corte entre las tres transacciones, §3.9 punto 4, o
   * una carrera con otra persona). La compra queda sin ese agrupador; reimportar el archivo lo completa. Aditivo de T3b.
   */
  no_asignado?: { motivo: string; mensaje: string };
};

// ─── Cuerpos de petición (tipos de pantalla; los esquemas están en `esquemas.ts`) ───

export type GuardarViajeCuerpo = {
  revision?: number;
  codigo?: string;
  nombre: string;
  destino?: string | null;
  fecha_inicio: string;
  fecha_fin?: string | null;
  responsable_id: string;
  nota?: string | null;
};

export type GuardarEmbarqueCuerpo = {
  revision?: number;
  codigo?: string;
  nombre: string;
  tipo: TipoEmbarque;
  viaje_id: string | null;
  responsable_id: string | null;
  referencia_logistica?: string | null;
  puerto_embarque?: string | null;
  /** Zarpe. Al crear; al editar no se manda (va por `/fechas`). */
  fecha_salida_estimada?: string | null;
  /** Ingreso CD. Obligatoria al crear; al editar, no se manda (va por `/fechas`). */
  fecha_llegada_estimada?: string;
  /** Arribo, inicio operativo (fecha y hora) e ingreso al stock: solo al crear (08b-1b §3.1). */
  fecha_puerto_estimada?: string | null;
  fecha_inicio_operativo_estimada?: string | null;
  hora_inicio_operativo?: string | null;
  fecha_ingreso_estimada?: string | null;
  /** Almacén o ciudad de origen; sí se edita con PATCH. */
  origen?: string | null;
  nota?: string | null;
};

export type GuardarPaqueteCuerpo = { revision_embarque: number; codigo?: string; nombre: string; responsable_id: string | null; nota?: string | null };

// ─── Etiquetas de pantalla ───

export const ETIQUETA_TIPO_AGRUPADOR: Record<TipoAgrupador, string> = { viaje: "Viaje", embarque: "Embarque", paquete: "Paquete" };

export const ETIQUETA_ESTADO_VIAJE: Record<EstadoViaje, string> = { abierto: "Abierto", cerrado: "Cerrado", cancelado: "Cancelado" };

export const ETIQUETA_ESTADO_EMBARQUE: Record<EstadoEmbarque, string> = {
  planificado: "Planificado",
  en_transito: "En tránsito",
  recibido: "Recibido",
  cancelado: "Cancelado",
};

export const ETIQUETA_ESTADO_PAQUETE: Record<EstadoPaquete, string> = { abierto: "Abierto", cancelado: "Cancelado" };

export const ETIQUETA_TIPO_EMBARQUE: Record<TipoEmbarque, string> = { importacion: "Importación", local: "Local" };

export const ETIQUETA_RECEPCION_EMBARQUE: Record<RecepcionEmbarque, string> = {
  sin_recibir: "Sin recibir",
  parcial: "Recibido parcial",
  completa: "Recibido completo",
  vacio: "Sin mercadería",
};

export const ETIQUETA_ACCION_AGRUPADOR_EVENTO: Record<AccionAgrupadorEvento, string> = {
  mover_oc: "OC movida a otro embarque",
  partir_ingreso: "Ingreso partido",
  crear: "Creó",
  editar: "Editó",
  cambiar_estado: "Cambió el estado",
  asignar_viaje: "Asignó compras al viaje",
  asignar: "Asignó mercadería",
  quitar: "Quitó mercadería",
  mover_a_paquete: "Movió mercadería de paquete",
  cambiar_fecha: "Cambió las fechas",
  pasar_pendientes: "Pasó pendientes a otro embarque",
  mover_paquete: "Movió el paquete a otro embarque",
  recibir: "Recibió el embarque",
  otra_llegada: "Registró otra llegada",
  revertir_recepcion: "Volvió el embarque a en tránsito",
  validar: "Validado contra Por recibir",
  quitar_validacion: "Validación quitada",
  cerrar_llegada: "Cerrado sin mover stock",
  deshacer_cierre: "Deshizo un cierre sin mover stock",
};

/**
 * Texto de la insignia de una tarjeta de embarque (08f §5.1). Siempre texto, nunca solo color. «Retrasado» se completa con «· en CD desde …».
 * 08o (QA H1): si todo lo pendiente es sin OC emitida, `ingreso_pendiente` dice «Ingreso pendiente» a secas (no está en «Por recibir»); lo
 * resuelve `textoEstadoTarjeta`.
 */
export const ETIQUETA_ESTADO_TARJETA: Record<EstadoTarjetaEmbarque, string> = {
  ingreso_pendiente: "Ingreso pendiente (Por recibir)",
  retrasado: "Retrasado",
  ingreso_vencido: "Ingreso vencido",
  sin_pendientes: "Sin pendientes",
  cancelado: "Cancelado",
};

export const ETIQUETA_AVISO_AGRUPADOR: Record<AvisoAgrupador, string> = {
  viaje_cerrado: "El viaje está cerrado: igual se registra.",
  atrasado: "Atrasado",
  sin_responsable: "Sin responsable disponible",
  viaje_distinto: "El viaje de la compra es otro",
  cambia_temporada: "Un lote cambia de temporada",
  fecha_en_mes_cerrado: "La fecha cae en un mes ya cerrado",
  llegada_antes_de_compra: "El ingreso al stock es anterior a la orden de compra: el ingreso se rechazará",
  entregas_fusionadas: "Se fundieron entregas del mismo mes",
  desalineada: "La entrega no está en el mes de ingreso al stock de su embarque o paquete",
  asignaciones_historicas: "Hay mercadería histórica que no se mueve",
  linea_recibida: "La línea ya está recibida al 100 %",
  en_embarque_cancelado: "Mercadería activa en un embarque cancelado",
  pendientes_tras_recibir: "Quedan pendientes tras recibir",
  borradores_excluidos: "Se excluyeron compras en borrador",
  ingreso_paquete_ajustado: "Un paquete se subió a la llegada del embarque",
  orden_de_fechas: "Hay fechas fuera de orden",
  hito_vencido: "Un hito debía ocurrir y todavía no figura como ocurrido",
  pasa_a_en_transito: "El embarque pasa a En tránsito",
  validacion_caduca: "La validación contra Por recibir quedará desactualizada",
  queda_lo_ingresado: "Lo que ya ingresó se queda en el embarque",
  origen_sin_pendiente: "El embarque queda sin nada por ingresar",
  parte_todo: "Se parte todo lo pendiente",
  sin_cambio_de_mes: "Lo partido entra en el mismo mes: el flujo no cambia",
};

/** Nombre de cada hito en pantalla (los de Javier; §4). */
export const ETIQUETA_HITO: Record<Hito, string> = {
  orden_compra: "Orden de compra",
  zarpe: "Zarpe",
  arribo: "Arribo",
  ingreso_cd: "Ingreso CD",
  inicio_operativo: "Inicio operativo",
  ingreso_stock: "Ingreso al stock",
};

/**
 * Marcador de cada hito (los del reporte de Javier: blanco, azul, rojo, negro, cohete y verde). Se dibuja como punto o ícono de color
 * `aria-hidden` y SIEMPRE junto al nombre del hito y al estado en texto: el color nunca es la única señal. Escapes Unicode, no emojis
 * literales en el código.
 */
export const MARCADOR_HITO: Record<Hito, string> = {
  orden_compra: "\u26AA",
  zarpe: "\u{1F535}",
  arribo: "\u{1F534}",
  ingreso_cd: "\u26AB",
  inicio_operativo: "\u{1F680}",
  ingreso_stock: "\u{1F7E2}",
};

/** Texto del estado de un hito, sin fecha («Ocurrió ✓»); el texto con fecha lo arma `textoEstadoHito` en `hitos.ts`. */
export const ETIQUETA_ESTADO_HITO: Record<EstadoHito, string> = {
  real: "Ocurrió ✓",
  sin_registrar: "Ocurrió · sin fecha",
  vencido: "Vencido",
  por_confirmar: "Llegó, falta confirmar el ingreso",
  previsto: "Previsto",
  pendiente: "Pendiente",
  no_aplica: "No aplica",
};

/** Causa de una reprogramación en pantalla (§2.6). */
export const ETIQUETA_CAUSA_FECHA: Record<CausaFecha, string> = {
  pago: "Demora en el pago al proveedor",
  produccion: "El proveedor no terminó a tiempo",
  naviera: "Naviera, zarpe o transbordo",
  aduana: "Aduana",
  transporte: "Transporte local (puerto → CD)",
  cola_conteo: "Cola o capacidad en el CD (conteo, proceso)",
  programacion: "Programación del ingreso",
  correccion: "Corrección de un dato mal puesto",
  otro: "Otra (el motivo lo explica)",
};

/** Los catálogos como listas para selectores y validaciones de pantalla. */
export const LISTA_CAUSAS_FECHA: readonly CausaFecha[] = CAUSAS_FECHA;
export const LISTA_ESTADOS_HITO: readonly EstadoHito[] = ESTADOS_HITO;
export const LISTA_HITOS: readonly Hito[] = HITOS;
