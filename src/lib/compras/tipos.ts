import { ACCIONES_EVENTO_COMPRA_AGRUPADORES, ORIGEN_ENTREGA_EMBARQUE } from "./agrupadores/tipos";

/**
 * Constantes y registros de lectura de las compras (M8, ficha 08, secciones 0, 6 y 7). Lógica pura y sin I/O: lo importan
 * `src/lib/compras/**` y, por la regla de independencia (ficha 08, §0.8), `src/lib/flujo/**` (que solo puede importar de compras
 * `pendientes.ts` y los `tipos*.ts`).
 *
 * Los catálogos (`origen`, `estado`, `moneda`, `tallas`, `destino`, `tipo`, `accion`) los valida zod y no la base (criterio I9:
 * ampliarlos no exige `DROP constraint`). Los registros de lectura NO dependen de `Tables<>`: son lo mínimo que las funciones puras
 * necesitan, con los meses ya como `aaaa-mm`; `consultas.ts` (T3b) convierte las fechas de la base.
 */

/** Mes de calendario como `aaaa-mm` (así viajan y así se comparan: el orden alfabético es el cronológico). */
export type Mes = string;

// ─── Catálogos ───

export const ORIGENES_COMPRA = ["comprador", "carga_inicial", "intercompany_cd"] as const;
export type OrigenCompra = (typeof ORIGENES_COMPRA)[number];

export const ESTADOS_COMPRA = ["borrador", "confirmada", "recibida", "cancelada"] as const;
export type EstadoCompra = (typeof ESTADOS_COMPRA)[number];
/** Solo las compras en estos estados cuentan en el flujo (un borrador y una cancelada sin recepciones aportan 0). */
export const ESTADOS_QUE_CUENTAN: readonly EstadoCompra[] = ["confirmada", "recibida"];
/**
 * 08o: estados de las compras SIN OC EMITIDA (las cuatro etapas previas a la OC): el Flujo las suma como posibles. Es el mismo valor que
 * `ESTADOS_COMPRA_POSIBLES` de `src/lib/flujo/tipos.ts` (una prueba lo fija), definido aquí porque `src/lib/compras/**` no importa el flujo.
 */
export const ESTADOS_SIN_OC_EMITIDA: readonly EstadoCompra[] = ["borrador"];

/**
 * Etapas comerciales de una compra (ficha 08h §2.1, decisiones 283 y 284; columna `compras.etapa` de la `0054`, validada por zod, sin `check`).
 * Van AL LADO de `estado`, que no cambia de valores: las cuatro primeras son un `borrador`; `oc_emitida` es `confirmada`, `recibida` o
 * `cancelada` (cancelada después de la OC); `desestimada` es `cancelada`. «Aprobación JPA» y «Aprobación SA» son HITOS ALCANZADOS (JPA ya
 * aprobó; espera a SA), no «esperando a».
 */
export const ETAPAS_COMPRA = ["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa", "oc_emitida", "desestimada"] as const;
export type EtapaCompra = (typeof ETAPAS_COMPRA)[number];
/** Las cuatro etapas antes de la OC (todas son `borrador`; se ven como llegadas «posibles» y nunca suman). */
export const ETAPAS_PREVIAS_A_OC = ["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa"] as const satisfies readonly EtapaCompra[];
export type EtapaPreviaOc = (typeof ETAPAS_PREVIAS_A_OC)[number];
/** En estas etapas el contenido de la compra está congelado (R-5: lo que se aprueba es lo que se ve). */
export const ETAPAS_EN_APROBACION = ["propuesta", "aprobacion_jpa", "aprobacion_sa"] as const satisfies readonly EtapaCompra[];

/** Acciones de `POST /api/compras/[id]/etapa` (`cambiar_etapa_compra`). Emitir la OC es el «Confirmar» de 08g (decisión 287). */
export const ACCIONES_ETAPA = ["proponer", "aprobar_jpa", "aprobar_sa", "devolver", "desestimar"] as const;
export type AccionEtapa = (typeof ACCIONES_ETAPA)[number];

/** `compra_etapa_cambios.accion`: las de la ruta más las que escriben otras funciones (crear, importar, emitir la OC) y la migración. */
export const ACCIONES_HISTORIAL_ETAPA = ["crear", "importar", ...ACCIONES_ETAPA, "emitir_oc", "migracion"] as const;
export type AccionHistorialEtapa = (typeof ACCIONES_HISTORIAL_ETAPA)[number];

/** Pasos de aprobación (`compra_aprobadores.paso`). */
export const PASOS_APROBACION = ["jpa", "sa"] as const;
export type PasoAprobacion = (typeof PASOS_APROBACION)[number];
/** Aprobadores designados por paso (titular y suplentes): el `PUT` admite de 0 a 10. */
export const MAX_APROBADORES_POR_PASO = 10;

export const MONEDAS = ["PEN", "USD"] as const;
export type Moneda = (typeof MONEDAS)[number];

export const TALLAS_COMPRA = ["centrales", "extremas", "ambas"] as const;
export type TallasCompra = (typeof TALLAS_COMPRA)[number];

export const DESTINOS_COMPRA = ["cd", "tienda", "intercompany_directo"] as const;
export type DestinoCompra = (typeof DESTINOS_COMPRA)[number];

export const TIPOS_LINEA = ["especifica", "barrer_marca", "barrer_mezcla"] as const;
export type TipoLinea = (typeof TIPOS_LINEA)[number];
/** En `0.13.0` existen `especifica` y `barrer_marca`; `barrer_mezcla` entra con M9a. */
export const TIPOS_LINEA_DISPONIBLES: readonly TipoLinea[] = ["especifica", "barrer_marca"];

/** `embarque` es el origen de las entregas que crea un movimiento de agrupadores (ficha 08b, §2.7); el valor vive en `agrupadores/tipos.ts`. */
export const ORIGENES_ENTREGA = ["manual", "estacionalidad", "importada", ORIGEN_ENTREGA_EMBARQUE] as const;
export type OrigenEntrega = (typeof ORIGENES_ENTREGA)[number];

/**
 * `cierre` (08e, decisión 249): recepción que escribe `cerrar_llegadas` al cerrar sin mover stock un embarque, un paquete o una compra sin
 * embarque; siempre DIRIGIDA (`entrega_id`) y con `cierre_id`. Se conserva `sugerencia`: hay recepciones guardadas con ese origen.
 */
export const ORIGENES_RECEPCION = ["manual", "sugerencia", "importada", "cierre"] as const;
export type OrigenRecepcion = (typeof ORIGENES_RECEPCION)[number];

export const ACCIONES_EVENTO = [
  "crear",
  "editar_cabecera",
  "agregar_linea",
  "editar_linea",
  "quitar_linea",
  "confirmar",
  "recibir",
  "quitar_recepcion",
  "cancelar",
  "aplicar_reparto",
  "importar",
  // Ficha 08b-1b (§2.11): registrar, cambiar o quitar el número de OC de una compra (`editar_oc_compra`).
  "editar_oc",
  // Ficha 08b (§2.7): asignar viaje, asignar o mover entregas de un embarque y (08b-2) recibir un embarque.
  ...ACCIONES_EVENTO_COMPRA_AGRUPADORES,
  // Ficha 08e (§3.3): cerrar sin mover stock, deshacer ese cierre y reprogramar una compra sin embarque.
  "cerrar_llegada",
  "deshacer_cierre",
  "reprogramar_suelta",
  // Ficha 08h (§2.7): proponer, aprobar (JPA o SA), devolver a negociación o desestimar (`cambiar_etapa_compra`).
  "cambiar_etapa",
  // Ficha 08h §12.3.5 (decisión 367): un intento de envío del correo a SA (`registrar_envio_correo_sa`); no cambia la etapa ni la revisión.
  "enviar_sa_correo",
  // Ficha 08p (§2.4, decisión 575): la forma de pago (`definir_pagos` la primera vez, `editar_pagos` después) y la marca de pagado de una parte.
  // Ninguna sube `compras.revision`: suben `compras.pagos_revision`.
  "definir_pagos",
  "editar_pagos",
  "marcar_pago",
  "desmarcar_pago",
] as const;
export type AccionEvento = (typeof ACCIONES_EVENTO)[number];

// ─── Forma de pago (ficha 08p, §2.1 y §3.1) ───

/** Tipos de una parte de pago: antes de la llegada, al recibir o facturar, y después. Catálogo en zod, sin `check` (criterio I9). */
export const TIPOS_PAGO = ["adelanto", "contado", "credito"] as const;
export type TipoPago = (typeof TIPOS_PAGO)[number];

/**
 * Modalidades admitidas (decisión 570): no se guardan, se derivan del conjunto de tipos presentes (`modalidadDePagos`). Cualquier otro
 * conjunto (`contado` + `credito`, o los tres) es `modalidad_no_admitida`. Ampliar la lista es una regla de zod, sin migración.
 */
export const MODALIDADES_PAGO = ["adelanto", "contado", "credito", "adelanto_contado", "adelanto_credito"] as const;
export type ModalidadPago = (typeof MODALIDADES_PAGO)[number];

/** Partes por compra (también lo exige `compra_escribir_pagos`). */
export const MAX_PARTES_PAGO = 24;
/** 08p E2 (§4.3): el filtro «Forma de pago» del Registro (`?forma_pago=`), siempre sobre compras no canceladas. */
export const FILTROS_FORMA_PAGO = ["sin", "no_cuadra", "con_avisos"] as const;
export type FiltroFormaPago = (typeof FILTROS_FORMA_PAGO)[number];

/** ±1.00 en la moneda de la compra: SOLO decide el aviso `pagos_no_cuadran`; el cuadre nunca bloquea (decisión 572). */
export const TOLERANCIA_CUADRE_PAGOS = 1;
/** [E2] Aviso de crédito a más de estos días de la última llegada. */
export const DIAS_CREDITO_LEJOS = 180;
/** 08p E2: cuántos meses de pagos ya hechos trae la hoja con `?pagados=1`. */
export const MESES_PAGADOS_HOJA = 12;
/** Nota de una parte (también el `check` de la base). */
export const MAX_NOTA_PAGO = 120;
/** Tope del monto de una parte (`numeric(14,2)` admite hasta 999 999 999 999.99). */
export const MAX_MONTO_PAGO = 100_000_000_000;
/** La fecha probable de una parte va de `FECHA_MIN_PAGO` a hoy + `ANIOS_MAX_PAGO` años; la de pagado, de `FECHA_MIN_PAGO` a hoy. */
export const FECHA_MIN_PAGO = "2020-01-01";
export const ANIOS_MAX_PAGO = 5;
/** Ventanas de la hoja «Pagos comprometidos» (meses desde el actual); por defecto 12. */
export const VENTANAS_HOJA_PAGOS = [6, 12, 18] as const;
export type VentanaHojaPagos = (typeof VENTANAS_HOJA_PAGOS)[number];
export const VENTANA_HOJA_PAGOS_DEFECTO: VentanaHojaPagos = 12;

// ─── Límites (los valida zod) ───

/** Entregas por línea (una por mes: dos años). */
export const MAX_ENTREGAS = 24;
/** Tolerancia de la suma de porcentajes de un lote de varias marcas (M9a): 100 ± 0,05. */
export const TOLERANCIA_MEZCLA = 0.05;
export const MAX_RECEPCIONES_POR_LLAMADA = 50;
export const MAX_FILAS_IMPORTACION = 10_000;
export const MAX_FILAS_MEZCLA = 20_000;
/** 08p E2: filas de la hoja `PAGOS` (una por parte). */
export const MAX_FILAS_PAGOS = 20_000;
export const MAX_UNIDADES_LINEA = 10_000_000;
export const MAX_NOMBRE_PROVEEDOR = 120;
export const MAX_NOTA_PROVEEDOR = 300;
export const MAX_REFERENCIA = 80;
export const MAX_NOTA_COMPRA = 500;
export const MAX_NOTA_LINEA = 200;
export const MAX_NOTA_RECEPCION = 200;
export const MAX_MOTIVO_CANCELACION = 200;
export const MAX_JUSTIFICACION_EXCESO = 300;
export const MAX_MOTIVO_EVENTO = 300;
/** Cabecera del evento: lo que se muestra en el historial en una línea. */
export const MAX_RESUMEN_EVENTO = 300;
/** Líneas de una compra nueva capturada a mano (08g, `crearCompraSchema`). */
export const MAX_LINEAS_COMPRA = 50;

// ─── Quién escribe ───

/** `p_actor` de las funciones de escritura. `perfil_id` es nulo solo en procesos sin sesión (nunca en la API). */
export type ActorCompra = { perfil_id: string | null; nombre: string };

/**
 * `p_actor` de `importar_compra`. `restringido: true` lo manda el backend cuando quien importa es COMPRADOR: la función solo le deja
 * agregar líneas a una compra existente si es un borrador suyo (`compra_no_borrador` si no). Admin y planner no lo mandan; la función
 * además se restringe sola si el perfil es comprador (la clave solo puede añadir restricción, nunca quitarla).
 */
export type ActorImportarCompra = ActorCompra & { restringido?: true };

/**
 * `p_actor` de las cinco funciones de la captura manual (08g, `0049`): `crear_compra`, `editar_compra`, `guardar_linea`, `quitar_linea` y
 * `confirmar_compra`. Igual que en `importar_compra`: `restringido: true` cuando quien llama es comprador (solo sus borradores; no confirma).
 */
export type ActorCapturaCompra = ActorImportarCompra;

// ─── Registros de lectura (lo mínimo que usan las funciones puras; los arma `consultas.ts`) ───

export type CompraRegistro = {
  id: string;
  numero: string;
  proveedor_id: string;
  proveedor_nombre: string;
  origen: OrigenCompra;
  estado: EstadoCompra;
  fecha_compra: string;
  moneda: Moneda;
  /** `cancelada_at` no nulo con `estado = 'recibida'` ⇒ saldo cerrado (§0.11). */
  cancelada_at: string | null;
  revision: number;
  /** Número de OC (08b-1b); ausente o nulo = sin registrar. Solo lo muestra la lista de asignaciones de un embarque. */
  numero_oc?: string | null;
  /**
   * Etapa comercial (08h, `0054`); ausente o nula antes de la migración: quien la lea la deriva de `estado` (`etapaDeCompra` en `etapas.ts`).
   * El flujo la usa solo para el estado de las llegadas posibles (Negociación … Aprobación SA); nunca para sus cifras.
   */
  etapa?: string | null;
};

export type LineaRegistro = {
  id: string;
  compra_id: string;
  tipo: TipoLinea;
  genero_mundo_linea_id: string | null;
  equivalencia_id: string | null;
  marca_id: string | null;
  agrupacion_marca_id: string | null;
  tallas: TallasCompra;
  unidades: number;
  unidades_recibidas: number;
  unidades_canceladas: number;
  costo_unitario: number | null;
  destino: DestinoCompra;
  tienda_id: string | null;
  alcance: { generos?: string[]; mundos?: string[]; lineas?: string[] };
  activo: boolean;
};

export type EntregaRegistro = { id: string; linea_id: string; periodo: Mes; unidades: number; origen: OrigenEntrega };

/** Reparto GUARDADO de un lote, por entrega (el flujo lo escala con `repartirEntero`, no lo recalcula). */
export type RepartoRegistro = {
  linea_id: string;
  entrega_id: string;
  marca_id: string;
  genero_mundo_linea_id: string;
  equivalencia_id: string | null;
  unidades: number;
  /** Nulo en un lote de varias marcas (porcentajes del comprador). */
  reparto_id: string | null;
  reparto_version: number | null;
  temporada: string | null;
  error_reparto_pp: number | null;
};

export type RecepcionRegistro = {
  id: string;
  linea_id: string;
  recibida_periodo: Mes;
  unidades: number;
  fecha_recepcion: string;
  origen: OrigenRecepcion;
  /**
   * 08e (recepción DIRIGIDA): la entrega a la que pertenece. Sola = la parte suelta (sin embarque) de esa entrega; con `asignacion_id`, esa
   * asignación. Ausente o nula = heredada (FIFO al leer, como siempre).
   */
  entrega_id?: string | null;
  asignacion_id?: string | null;
  /** 08e: el cierre sin mover stock que la escribió (`compra_cierres_llegada`); no se quita suelta. */
  cierre_id?: string | null;
};

// ─── Pendientes por entrega (compras/pendientes.ts) ───

export type LineaParaPendientes = { unidades: number; unidades_canceladas: number };
export type EntregaParaPendientes = { id: string; periodo: Mes; unidades: number };
/** `entrega_id` (08e): recepción dirigida a esa entrega; consume primero su entrega (`pendientesPorEntrega` v4). Ausente o nula = heredada (FIFO). */
export type RecepcionParaPendientes = { id: string; recibida_periodo: Mes; unidades: number; fecha_recepcion?: string; entrega_id?: string | null };

export type EntregaConPendiente = {
  id: string;
  periodo: Mes;
  unidades: number;
  /** Unidades recibidas que le tocan por FIFO (de la entrega más antigua a la más reciente). */
  asignadas: number;
  /** Unidades de saldo cerrado que le tocan (de la última entrega hacia atrás, §0.11). */
  canceladas: number;
  /** `max(0, unidades − asignadas − canceladas)`: lo que el flujo espera de esta entrega. */
  pendiente: number;
};

/** Cuántas unidades de UNA recepción caen en UNA entrega: un lote usa el vector de la entrega a la que se asigna (§0.15). */
export type AsignacionRecepcion = { recepcion_id: string; entrega_id: string; unidades: number };

export type ResultadoPendientes = {
  /** Ordenadas por periodo (y, a igualdad, por id). */
  entregas: EntregaConPendiente[];
  asignaciones: AsignacionRecepcion[];
  /** `Σ` de las unidades de las recepciones. */
  recibidas: number;
  canceladas: number;
  /** `Σ pendiente`. Con datos coherentes es `unidades − recibidas − canceladas`. */
  pendiente: number;
  /** Unidades de recepciones o de saldo cerrado que no cupieron en las entregas (datos incoherentes; 0 si todo cuadra). */
  sin_asignar: number;
};

// ─── Funciones de escritura (rpc de `0025`, §6.11) ───

/** Motivos con los que una función de escritura rechaza sin escribir; la API los traduce a `404` o `409` con el mismo código. */
export const MOTIVOS_FUNCION_COMPRA = [
  "compra_cambio",
  "no_pertenece",
  "no_editable",
  "excede_pendiente",
  "recepcion_antes_de_compra",
  "recibida",
  "clave_existente",
  "proveedor_inactivo",
] as const;
export type MotivoFuncionCompra = (typeof MOTIVOS_FUNCION_COMPRA)[number];

// ─── Número de OC (ficha 08b-1b §2.11, decisión 121) ───

/** Largo máximo de `compras.numero_oc` (también el `check` de la base). */
export const MAX_NUMERO_OC = 40;
/** `^[A-Za-z0-9][A-Za-z0-9\-/_. ]{0,39}$`: lo que admite el esquema de `PUT /api/compras/[id]/oc` y la columna `OC` del importador. */
export const PATRON_NUMERO_OC = /^[A-Za-z0-9][A-Za-z0-9\-/_. ]{0,39}$/;
/** Motivo máximo del evento `editar_oc`. */
export const MAX_MOTIVO_OC = 300;

/**
 * Motivos con los que `editar_oc_compra` rechaza sin escribir (`{ ok: false, motivo }`; en `oc_repetida` además `compra`, el número de la
 * compra del mismo proveedor que ya tiene la OC). La API los traduce a `404` (`no_encontrado`), `400` (`oc_invalida`: más de 40
 * caracteres, que el esquema ya impide) o `409`.
 */
export const MOTIVOS_FUNCION_OC = ["no_encontrado", "no_editable", "sin_cambios", "oc_cambio", "oc_repetida", "oc_invalida"] as const;
export type MotivoFuncionOc = (typeof MOTIVOS_FUNCION_OC)[number];

/** Aviso de `PUT …/oc` y de la previsualización del importador: la misma OC está en una compra viva de OTRO proveedor. */
export const AVISOS_OC = ["oc_de_otro_proveedor"] as const;
export type AvisoOc = (typeof AVISOS_OC)[number];

/** Lo que devuelve `editar_oc_compra` (0038): `avisos` trae `{ codigo: 'oc_de_otro_proveedor', compra, proveedor }` por cada compra viva de OTRO proveedor con la misma OC. */
export type ResultadoEditarOc =
  | { ok: true; numero_oc: string | null; avisos: { codigo: AvisoOc; compra: string; proveedor: string }[] }
  | { ok: false; motivo: Exclude<MotivoFuncionOc, "oc_repetida"> }
  | { ok: false; motivo: "oc_repetida"; compra: string | null };

export type ResultadoFuncionCompra =
  | { ok: true; compra_id: string; revision: number }
  | { ok: false; motivo: MotivoFuncionCompra };

/** Elemento de `p_recepciones` de `registrar_recepciones` (fechas ya como `aaaa-mm-dd`). */
export type RecepcionNueva = {
  linea_id: string;
  recibida_periodo: string;
  unidades: number;
  fecha_recepcion: string;
  nota: string | null;
  origen: Extract<OrigenRecepcion, "manual" | "sugerencia">;
};
