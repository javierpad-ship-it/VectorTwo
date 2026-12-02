/**
 * Contratos de la aprobación en bloque (docs/modulos/07g-aprobacion-en-bloque.md, §3.2). Autocontenido: describe el JSON que viaja y las
 * constantes de las reglas; lo usan igual el servidor y la pantalla. Sin imports de `@supabase/*`, de React, de Next ni de `node:*`
 * (solo tipos de `proyeccion/tipos-api` y `ia/tipos-api`, que se borran al compilar).
 *
 * Convenciones: los `*_pct` son porcentajes (8,91 = 8,91 %), sin redondear; las unidades son enteros.
 *
 * Congelado al cerrar la tanda 1: la tanda 2 lo importa y nadie lo cambia.
 */
import type { EstadoPropuestaGM, AvisoIa } from "@/lib/ia/tipos-api";
import type { AvisoFila } from "@/lib/proyeccion/tipos-api";

// ─── Constantes de las reglas ───

/** D17: tope de filas por petición (una tanda). Las tandas no parten un GM (`trocear.ts`). */
export const MAX_FILAS_LOTE = 300;
/** §4.4: desde más de estas filas la confirmación exige «Revisé el resumen por GM». */
export const REVISION_OBLIGATORIA_DESDE = 100;
/** §4.4: un GM que queda a más de este % de su meta (en valor absoluto) también exige la revisión. */
export const REVISION_DESVIO_PCT = 1;
export const MAX_NOTA_LOTE = 300;
/** Tandas de una confirmación que se revierten en una sola petición. */
export const MAX_LOTES_CONFIRMACION = 100;
/** §4.4: las filas con más unidades y con mayor |brecha| que se muestran en la confirmación. */
export const MAX_MAYORES = 10;

/**
 * `devolver_cola_larga` y `revertir_cola_larga` (ficha 07h §8.1 b, `0.20.0`): devolver a la propuesta la cola larga decidida «tal cual» y deshacerlo. Los escribe la
 * función hermana `devolver_cola_larga` (migración 0042); `revertir_cola_larga` lleva `deshace_lote_id`, no `revierte_lote_id`.
 */
export const TIPOS_LOTE = ["aprobar", "reaprobar", "revertir", "devolver_cola_larga", "revertir_cola_larga"] as const;
export type TipoLote = (typeof TIPOS_LOTE)[number];
/** Tipos que se piden en el cuerpo de `POST …/lotes`; los demás tienen sus propias rutas. */
export type TipoLoteAprobar = Extract<TipoLote, "aprobar" | "reaprobar">;
/** Lotes que deshacen otro (no se revierten ni se deshacen a su vez). */
export const esLoteDeReversion = (t: TipoLote): boolean => t === "revertir" || t === "revertir_cola_larga";
export type FuenteAprobacion = "ia" | "metodo";
/** Fuente que queda en la traza de una fila del lote (`proyeccion_lote_filas.fuente`). `devolver`: cola larga devuelta a la propuesta (07h §8.1 b). */
export type FuenteFilaLote = FuenteAprobacion | "revertir" | "devolver";
export type ModoAprobacion = "aprobar" | "reaprobar";

// ─── Filtro (contexto de pantalla que se guarda con el lote) ───

/** §4.3. Todo opcional; los arreglos con los nombres o las claves que muestra la pantalla. Se guarda tal cual en `proyeccion_lotes.filtro`. */
export type FiltroLote = {
  generos?: string[];
  mundos?: string[];
  lineas?: string[];
  agrupaciones?: string[];
  /** Claves de género × mundo (`gm_clave`), p. ej. «Aprobar este GM» desde Propuesta IA. */
  gms?: string[];
  solo_sin_avisos_fuertes?: boolean;
  /** «Para revisión» (cola larga con quiebres) incluidas. */
  incluir_revision?: boolean;
  confianza?: ("alta" | "media")[];
  estado_ia?: EstadoPropuestaGM[];
  brecha_max_pct?: number;
};

// ─── Filas elegibles (GET …/aprobacion) ───

/** `cola_larga_revision` (ficha 07h §8.1 c, `0.20.0`): cola larga corregida por quiebres; se decide en Por línea. */
export type CodigoExclusion = "confianza_baja" | "sin_cifra_ia" | "ia_desactualizada" | "ia_no_aceptable" | "cola_larga_revision";

export type FilaAprobacionApi = {
  fila_id: string;
  anio: number;
  gm_clave: string;
  genero: string;
  mundo: string;
  es_resto: boolean;
  linea: string;
  linea_id: string;
  equivalencia: string | null;
  agrupacion_marca: string;
  agrupacion_marca_id: string;
  motivo_cierre: "umbral" | "revision_cola_larga";
  vendido: number;
  base: number | null;
  base_corregida: number | null;
  metodo: { valor: number; pct_propio: number | null; avisos: AvisoFila[] };
  ia: null | {
    propuesta_fila_id: string;
    valor: number | null;
    natural: number | null;
    brecha_u: number | null;
    brecha_pct: number | null;
    contra_metodo_u: number | null;
    absorbido_pct: number | null;
    confianza: "alta" | "media" | "baja" | null;
    avisos: AvisoIa[];
    razon: string | null;
    aceptable: boolean;
    motivo: string | null;
  };
  /** Solo en modo reaprobar: lo aprobado en bloque. */
  decidido: number | null;
  fuente_sugerida: FuenteAprobacion | null;
  badge: "ia" | "metodo" | "metodo_gm_sin_ia" | null;
  excluida: CodigoExclusion | null;
  motivo_exclusion: string | null;
  avisos_fuertes: boolean;
};

export type GMAprobacionApi = {
  gm_clave: string;
  genero: string;
  mundo: string;
  es_resto: boolean;
  meta: number | null;
  fuente_meta: "gm" | "resto" | "resto_provisional" | null;
  base_total: number | null;
  vigente_total: number;
  crecimiento_implicito_pct: number | null;
  desvio_u: number | null;
  desvio_pct: number | null;
  libres: number;
  pendientes: number;
  estado_ia: EstadoPropuestaGM | null;
  propuesta_gm_id: string | null;
};

export type BloqueoLoteApi = { codigo: string; mensaje: string; detalle?: Record<string, unknown> };

export type PendientesCierreApi = { filas_y: number; filas_y1: number; para_revision: number; tiendas: number };

export type AprobacionApi = {
  anio: number;
  anio_en_curso: number;
  modo: ModoAprobacion;
  calculado_at: string;
  editable: boolean;
  bloqueos: BloqueoLoteApi[];
  ia: { disponible: boolean; motivo: string | null; corrida_en_curso: boolean; gms_con_propuesta: number };
  filas: FilaAprobacionApi[];
  gms: GMAprobacionApi[];
  pendientes_cierre: PendientesCierreApi;
  /** Aviso de la cabecera (D13). */
  reaprobables: { y: number; y1: number };
  umbral_cola_larga: number;
  /**
   * Ficha 07h §8.1 b (`0.20.0`): registros de cola larga decididos «tal cual» que hoy se pueden devolver a la propuesta, por año (con la propuesta guardada; la de
   * `Y+1` puede moverse al devolver `Y`). Con alguno, la pestaña muestra «Devolver a la propuesta la cola larga heredada».
   */
  cola_larga_heredada: { y: number; y1: number };
};

// ─── Resultado de un lote ───

export type CodigoRechazoFila =
  | "ya_decidida"
  | "no_bloquea_cierre"
  | "no_reaprobable"
  | "sin_cambio"
  | "fila_inactiva"
  | "fila_no_encontrada"
  | "propuesta_cambio"
  | "ia_valor_cambio"
  | "ia_no_vigente"
  | "ia_desactualizada"
  | "ia_fila_ajena"
  | "fila_no_libre"
  | "ia_sin_valor"
  | "sin_cifra_ia"
  | "metodo_en_gm_con_ia"
  | "confianza_baja"
  | "grupo_rechazado"
  | "cambio_concurrente"
  | "cambiada_despues"
  | "menor_que_vendido"
  /** Ficha 07h §8.1 c: el registro lleva `revision_cola_larga` («decídela en Por línea»). */
  | "cola_larga_revision"
  /** Ficha 07h §8.1 b: el registro no es cola larga decidida «tal cual» (manual, con IA, editada, sin aviso de cola larga o sin decidir). */
  | "no_devolvible"
  /** Ficha 07h §8.1 b: otro «Deshacer» del mismo lote ya restauró este registro. */
  | "ya_revertida";

export type ResultadoFilaLoteApi = {
  fila_id: string;
  anio: number;
  gm_clave: string;
  fuente: FuenteFilaLote;
  resultado: "aplicada" | "rechazada";
  codigo: CodigoRechazoFila | null;
  /** Lo que se escribe como decidido; `null` si se rechazó y en toda reversión (vuelve a la propuesta). */
  valor: number | null;
  /** Lo que valía hoy (con `propuesta_cambio` o `ia_valor_cambio`); `null` en el resto. */
  valor_actual: number | null;
  /** `valor − natural` de la IA (solo filas de IA con natural); para la lista de las 10 mayores brechas. */
  brecha_u: number | null;
  /**
   * 07g §13.1 S2 (`0.21.0`), solo en un «Deshacer» aplicado: el perfil del autor de la decisión restaurada ya no existe, así que se restauró `decidido_por_id = null`
   * conservando su nombre. Ausente en el resto.
   */
  autor_borrado?: true;
};

export type EfectoGMApi = {
  gm_clave: string;
  total_antes: number;
  total_despues: number;
  crecimiento_implicito_antes_pct: number | null;
  crecimiento_implicito_despues_pct: number | null;
  meta_antes: number | null;
  meta_despues: number | null;
  desvio_antes_u: number | null;
  desvio_despues_u: number | null;
  libres_antes: number;
  libres_despues: number;
};

/** `proyeccion_lotes.resumen`: lo calcula la función SQL con lo que de verdad escribió (D11). */
export type ResumenLoteApi = {
  pedidas: number;
  aplicadas: number;
  rechazadas: Record<string, number>;
  por_fuente: Partial<Record<FuenteFilaLote, { filas: number; unidades: number }>>;
};

export type EstadoLote = "vigente" | "revertido_en_parte" | "revertido";

export type LoteApi = {
  id: string;
  confirmacion_id: string;
  proyeccion_id: string | null;
  tipo: TipoLote;
  revierte_lote_id: string | null;
  /** Ficha 07h §8.1 b: en un `revertir_cola_larga`, el `devolver_cola_larga` que deshace; `null` en el resto. */
  deshace_lote_id: string | null;
  anio: number;
  created_at: string;
  usuario_nombre: string | null;
  perfil_id: string | null;
  filtro: FiltroLote;
  nota: string | null;
  revision_confirmada: boolean;
  resumen: ResumenLoteApi;
  efecto_gm_previsto: EfectoGMApi[];
  propuestas_gm: string[];
  /** Derivados al leer: filas aplicadas de este lote que otro lote de reversión (o de «Deshacer») ya devolvió. `0` en un lote `revertir` o `revertir_cola_larga`. */
  filas_revertidas: number;
  /** Derivado: `null` en un lote `revertir` o `revertir_cola_larga`. */
  estado: EstadoLote | null;
};

export type FilaLoteApi = {
  id: string;
  fila_id: string | null;
  fila_clave: string;
  gm_clave: string;
  anio: number;
  fuente: FuenteFilaLote;
  resultado: "aplicada" | CodigoRechazoFila;
  valor: number | null;
  valor_esperado: number | null;
  valor_actual: number | null;
  decidido_anterior: number | null;
  propuesta_fila_id: string | null;
};

export type TotalesLoteApi = {
  pedidas: number;
  aplicadas: number;
  rechazadas: number;
  unidades: number;
  por_fuente: Record<FuenteAprobacion, { filas: number; unidades: number }>;
};

export type CrecimientoAReaprobarApi = { gm_clave: string; genero: string; mundo: string };

export type ResultadoLoteApi = {
  lote: LoteApi | null;
  simulado: boolean;
  repetido: boolean;
  huella_simulacion: string;
  filas: ResultadoFilaLoteApi[];
  totales: TotalesLoteApi;
  efecto_gm: EfectoGMApi[];
  /** Las `MAX_MAYORES` filas aplicadas con más unidades. */
  mayores_unidades: ResultadoFilaLoteApi[];
  /** Las `MAX_MAYORES` filas aplicadas con mayor `|brecha_u|`. */
  mayores_brechas: ResultadoFilaLoteApi[];
  /** D15: GM que un lote de `Y` dejaría con crecimientos que reaprobar. Vacío en lotes de `Y+1`. */
  crecimientos_a_reaprobar: CrecimientoAReaprobarApi[];
  revision_requerida: boolean;
  pendientes_cierre: PendientesCierreApi;
};

/** `AnioFilaApi.decision_lote` (la lectura de M7 lo define con esta misma forma; `src/lib/proyeccion/` no importa este archivo). */
export type DecisionLoteApi = {
  lote_id: string;
  /** Solo un lote de 07g deja `decision_lote_id` (aprobar o reaprobar; «Deshacer» de 07h restaura ese mismo). */
  tipo: Extract<TipoLote, "aprobar" | "reaprobar" | "revertir">;
  created_at: string;
  usuario_nombre: string | null;
  fuente: FuenteAprobacion | null;
};

// ─── Devolver a la propuesta la cola larga heredada (ficha 07h §8.1 b, `0.20.0`) ───

/** Aviso de cola larga del registro que lo hace candidato (los del recálculo con el método 6). */
export type AvisoColaLargaDevolvible = "revision_cola_larga" | "disponibilidad_bajo_minimo";

/** Identidad de un registro en las listas de la vista previa. */
type RegistroColaLargaBase = {
  fila_id: string;
  anio: number;
  gm_clave: string;
  genero: string;
  mundo: string;
  linea: string;
  agrupacion_marca: string;
  equivalencia: string | null;
  /** Lo decidido hoy. */
  decidido: number;
  /** La propuesta de hoy (en `Y+1`, la que queda tras devolver `Y` en la misma confirmación). */
  propuesto: number | null;
  aviso: AvisoColaLargaDevolvible;
};

/** Un registro que se devuelve a la propuesta. `con_lote`: lo aprobó en bloque un lote de 07g de esta proyección (sin lote: aceptado tal cual o heredado de la cerrada). */
export type CandidataColaLargaApi = RegistroColaLargaBase & { con_lote: boolean };

/**
 * «Fijadas a mano: no se tocan» (§8.1 b): cola larga decidida que NO se devuelve. `motivo`: `manual` (cifra escrita por el planner), `ia` (con traza de IA),
 * `escalada` (reparto de un total de tienda) o `editada` (`origen = propuesta` con `decidido ≠ propuesta_al_decidir`).
 */
export type NoSeTocaColaLargaApi = RegistroColaLargaBase & {
  motivo: "manual" | "ia" | "escalada" | "editada";
  decidido_por_nombre: string | null;
  decidido_at: string | null;
};

/** Lo que trae la simulación de «Devolver»: las candidatas (con `gm_clave` para trocear, `trocear.ts`), las que no se tocan y cuántas ya coinciden con la propuesta. */
export type ColaLargaDevolverApi = {
  anio: number;
  candidatas: CandidataColaLargaApi[];
  no_se_tocan: NoSeTocaColaLargaApi[];
  /** Decididas tal cual cuya cifra ya es la propuesta de hoy: no hay nada que devolver (`sin_cambio`). */
  sin_cambio: number;
};

/**
 * Respuesta de `POST …/aprobacion/devolver-cola-larga`: la de un lote de 07g (`efecto_gm` vacío: devolver no se compara con la meta) más `cola_larga`, que
 * solo viene al simular (`null` al aplicar).
 */
export type ResultadoDevolverApi = ResultadoLoteApi & { cola_larga: ColaLargaDevolverApi | null };
