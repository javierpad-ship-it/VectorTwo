import type { PrerrequisitosProyeccionApi, ProyeccionApi, RespuestaProyeccionApi } from "./tipos-api";
import type { SaludApi, SaludBarataApi } from "./salud";
import type { Cubre, FuenteCompras, MotivoFoto, TipoFotoApi } from "./viva-reglas";

/**
 * 07k (E1): contratos de la API de la proyección viva (§3.2 y §3.3). Solo tipos: los comparten el servidor y el navegador.
 */

export type { SaludApi, SaludBarataApi, SaludGrupo, SaludGravedad } from "./salud";
export type { Cubre, FuenteCompras, MotivoFoto, TipoFotoApi } from "./viva-reglas";

/** La foto de referencia de `(año de la viva, k')`. `es_la_viva = true` cuando todavía no existe (R6: la viva no cambió desde entonces). */
export type FotoReferenciaApi = { id: string; nombre: string; periodo: string; es_la_viva: boolean };

/** `GET /api/proyeccion/viva`. */
export type ProyeccionVivaApi = ProyeccionApi & {
  es_viva: true;
  revision: number;
  calculo_incompleto: boolean;
  salud: SaludApi[];
  foto_referencia: FotoReferenciaApi | null;
  /** Δ u por año entre la viva y su foto de referencia (`resumen.totales`); vacío si no hay foto (R6). */
  cambios_desde_foto: { anio: number; delta_u: number }[];
  ultimo_evento: { tipo: string; usuario_nombre: string; created_at: string } | null;
  /** Último mes publicado y terminado (`aaaa-mm`); `null` sin meses publicados. */
  k_prima: string | null;
};

/**
 * `GET /api/proyeccion` desde 07k: lo de siempre (sin las fotos en `proyecciones`) más la viva (`null` antes del paso) y, desde E3, si ya se puede
 * abrir el año siguiente (`cambio_de_anio`).
 */
export type RespuestaProyeccionConVivaApi = RespuestaProyeccionApi & { viva: ProyeccionVivaApi | null; cambio_de_anio: CambioDeAnioApi };

// ─── E3: cambio de año (§3.2, §4.5, §5.6) ───

/**
 * `GET /api/proyeccion` → `cambio_de_anio`. `disponible` cuando el último mes publicado y terminado (`k'`) es del año siguiente al de la viva (con
 * enero publicado). `anio_nuevo` es el año que se abriría (`null` sin viva). `motivo` dice en castellano por qué todavía no (`null` si está
 * disponible). `en_preparacion_id`: la proyección del año nuevo que dejó una vista previa (se reutiliza al confirmar si nada cambió), o `null`.
 */
export type CambioDeAnioApi = {
  disponible: boolean;
  anio_nuevo: number | null;
  motivo: string | null;
  en_preparacion_id: string | null;
};

/** `POST /api/proyeccion/cambio-de-anio`. Para abrir (`simular: false`) hace falta `confirmacion: true` (la casilla «Entiendo que Compras pasará a…»). */
export type CambioDeAnioCuerpo = { simular: boolean; confirmacion?: true };

/** Por qué una decisión del año nuevo de la viva no quedó igual en la del año nuevo (los de `registrar_herencia_anio`, 0056). */
export type MotivoNoHeredada = "sin_fila" | "fila_inactiva" | "sin_registro" | "registro_inactivo" | "sin_decidir" | "escalada" | "decidido_distinto";

/** Una decisión que no se heredó. `objetivo = "registro"` lleva `clave`; `"total_tienda"`, `tienda_id`. `nombre`: la fila o la tienda, para leer. */
export type NoHeredadaApi = {
  objetivo: "registro" | "total_tienda";
  clave: string | null;
  tienda_id: string | null;
  nombre: string;
  motivo: MotivoNoHeredada;
  /** Lo decidido en la viva saliente. */
  decidido: number;
  /** Lo que quedó en la nueva (`null` si no hay registro o no está decidido). */
  decidido_nueva: number | null;
};

/** Una decisión heredada que ya quedó por debajo de lo vendido en los meses reales del año nuevo (se avisa; no se rechaza). */
export type BajoVendidoApi = {
  objetivo: "registro" | "total_tienda";
  clave: string | null;
  tienda_id: string | null;
  nombre: string;
  decidido: number;
  vendido: number;
};

/** Lo que dice la herencia (vista previa y resultado del pase). */
export type HerenciaApi = {
  /** El año que se abre (`Y+1` de la viva). */
  anio_nuevo: number;
  /** El último mes publicado (`aaaa-mm`): la nueva se calcula con la venta hasta ese mes. */
  k: string;
  heredadas: number;
  no_heredadas: NoHeredadaApi[];
  bajo_vendido: BajoVendidoApi[];
  /** Cuántas no heredadas hay por motivo. */
  por_motivo: Partial<Record<MotivoNoHeredada, number>>;
};

/**
 * Respuesta de la vista previa (`simular: true`, `200`): la herencia calculada y lo que avisa el cálculo del año nuevo. `prerrequisitos.bloquea`
 * llega siempre vacío (si algo bloquea, la ruta responde `409 prerrequisitos`). Deja preparada la proyección del año nuevo (`en_preparacion`, sin
 * `es_viva`): Compras sigue leyendo la viva hasta confirmar.
 */
export type SimulacionCambioDeAnioApi = HerenciaApi & {
  simulado: true;
  /** Nombre de la viva de hoy, que pasará a foto «Cierre Y–Y+1». */
  viva: { id: string; nombre: string; anio_en_curso: number };
  en_preparacion: { id: string; nombre: string; hasta_periodo: string; calculado_at: string | null; reutilizada: boolean };
  prerrequisitos: PrerrequisitosProyeccionApi;
};

/** Respuesta de abrir el año (`simular: false`, `201`): la viva nueva (como `GET /api/proyeccion/viva`) más el resumen del pase. */
export type CambioDeAnioConfirmadoApi = ProyeccionVivaApi & {
  cambio_de_anio: HerenciaApi & {
    /** La viva saliente, ahora foto de solo lectura «Cierre Y–Y+1». */
    foto_cierre: { id: string; nombre: string };
    /** La foto de referencia del año nuevo para `k'` (su estado de partida). */
    foto_referencia_id: string | null;
    /** `true` si el pase ya se había hecho (reintento): no se cambió nada. */
    repetida: boolean;
  };
};

/** Los `409` (y dos `500`) con código de la ruta de cambio de año. */
export type CodigoCambioDeAnio =
  | "sin_viva"
  | "anio_no_disponible"
  | "en_preparacion"
  | "prerrequisitos"
  | "calculo_en_curso"
  | "datos_cambiaron"
  | "viva_cambio"
  | "payload_invalido"
  | "poscondicion"
  | "operacion_cruzada";

/** Una foto en la lista (`GET /api/proyeccion/fotos`) y la respuesta de «Guardar foto». */
export type FotoApi = {
  id: string;
  nombre: string;
  /** Uno de los cuatro tipos que ve Javier («Mensual» incluye la cerrada anterior). */
  motivo: TipoFotoApi;
  /** El motivo guardado en la base (`cerrada_anterior` se distingue para la nota «cerrada del 7-nov»). */
  motivo_db: string;
  /** Los meses (`aaaa-mm`) de los que es foto de referencia. */
  meses_referencia: string[];
  foto_tomada_at: string;
  /** «Automática» en las mensuales que toma el sistema. */
  foto_por_nombre: string;
  hasta_periodo: string;
  anio_en_curso: number;
  nota: string | null;
  totales: { anio: number; total: number }[];
};

export type ListaFotosApi = {
  fotos: FotoApi[];
  /** El «Archivo anterior»: archivadas y cerradas sin `foto_motivo` (de antes de 07k), solo en la primera página. */
  archivadas: ProyeccionApi[];
  /** Cursor de la página siguiente (`foto_tomada_at|id`), o `null`. */
  siguiente: string | null;
};

/** `POST /api/proyeccion/fotos` (foto manual). */
export type GuardarFotoCuerpo = { nombre: string; nota?: string | null };

/** §3.3: el origen de la demanda que ven Flujo, Huecos y Compras. */
export type OrigenProyeccionFlujoApi = {
  id: string;
  nombre: string;
  fuente: FuenteCompras;
  motivo_foto: MotivoFoto;
  cubre: Cubre;
  /** Revisión de la viva (sube una vez por transacción que la escribe); `null` sin viva (modo de transición). */
  revision: number | null;
  /** Cuándo cambió por última vez lo que lee Compras (`proyeccion_revision.cambiada_at`, o `updated_at`). */
  actualizada_at: string | null;
  hasta_periodo: string;
  foto_referencia: { id: string; nombre: string; periodo: string } | null;
  cambio_vs_foto_u: { anio: number; delta_u: number }[];
  salud_barata: SaludBarataApi;
};
