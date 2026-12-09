import type { BloquesAnioApi } from "@/lib/proyeccion/tipos-api";

/**
 * Contratos del seguimiento mensual del año en curso (ficha 07i, §3.2). Solo tipos: los usan el servicio, las rutas y la pantalla. Las cifras en
 * unidades; los `*_pct` son porcentajes de 0 a 100 sin redondear (la pantalla redondea a un decimal al mostrar). Los meses van como `aaaa-mm`.
 */

export type Diagnostico = "plan_inalcanzable" | "venta_floja" | "venta_fuerte" | "plan_corto" | "en_linea" | "poco_volumen" | "sin_plan";
export type DiagnosticoRevisable = Extract<Diagnostico, "plan_inalcanzable" | "venta_floja" | "venta_fuerte" | "plan_corto">;
export type Semaforo = "verde" | "ambar" | "rojo" | "gris";
export type Ambito = "total" | "genero" | "genero_mundo" | "gml";
export type AccionRevision = "confirmar" | "ajustar";

export const DIAGNOSTICOS: readonly Diagnostico[] = ["plan_inalcanzable", "venta_floja", "venta_fuerte", "plan_corto", "en_linea", "poco_volumen", "sin_plan"];
export const DIAGNOSTICOS_REVISABLES: readonly DiagnosticoRevisable[] = ["plan_inalcanzable", "venta_floja", "venta_fuerte", "plan_corto"];
export const AMBITOS: readonly Ambito[] = ["total", "genero", "genero_mundo", "gml"];

export type CifrasSeguimiento = {
  /** Σ meses de la ventana (u). */
  plan_ventana: number;
  /** u netas (incluye la venta sin fila en el plan, I5). */
  real_ventana: number;
  /** Decimal (se redondea al mostrar); fórmula de M7 (§5.2). */
  ritmo_ventana: number;
  /** Filas que aportan su plan en vez de ritmo (§5.2). */
  filas_sin_ritmo: number;
  /** real − plan. */
  desvio_u: number;
  /** ritmo − plan («por el plan»; decimal). */
  desvio_por_plan_u: number;
  /** real − ritmo («por la venta»; decimal). Suma exacta con `desvio_por_plan_u`: `desvio_u`. */
  desvio_por_venta_u: number;
  /** (real/plan − 1) × 100; null si plan = 0. */
  desvio_plan_pct: number | null;
  desvio_ritmo_pct: number | null;
  /** (plan/ritmo − 1) × 100: cuánto pide el plan sobre el ritmo. */
  brecha_plan_pct: number | null;
  /** Real de la ventana de las tiendas comparables del nodo (I2); null si no hay ninguna. */
  real_comparable: number | null;
  /** Mismo periodo de Y−1, mismas tiendas comparables; null si no hay ninguna. */
  real_anterior: number | null;
  tiendas_comparables: number;
  /** (real_comparable/real_anterior − 1) × 100; null si no hay comparables o real_anterior ≤ 0. */
  vs_anterior_pct: number | null;
  /** Σ meses[1..k]. */
  vendido_hasta_k: number;
  /** Σ meses[1..12] (I3): con lo que se compara el cierre. */
  plan_anual: number;
  /** Σ (decidido ?? propuesto): solo se muestra si descuadre_u > 0. */
  anual_vigente: number;
  /** Σ por fila de |anual_vigente_f − plan_anual_f| (≥ 0, aditivo). */
  descuadre_u: number;
  /** Entero, «estimado». */
  cierre_estimado: number;
  /** (cierre/plan_anual − 1) × 100. */
  cierre_vs_plan_pct: number | null;
  /** Venta del nodo cuya clave no tiene fila en la referencia (I5). */
  sin_fila_en_plan_u: number;
};

export type RevisionBreveApi = {
  id: string;
  accion: AccionRevision;
  usuario_nombre: string;
  created_at: string;
  /** I7: la revisión vigente viene del género × mundo o del género que cubre al nodo; `null` si es propia. */
  heredada_de: { ambito: "genero" | "genero_mundo"; clave: string; nombre: string } | null;
};

export type ParametrosSeguimientoApi = {
  umbral_pct: number;
  rojo_pct: number;
  volumen_min_gml: number;
  min_desvio_u_gml: number;
  factor_min: number;
  factor_max: number;
  version_seguimiento: number;
};

export type PorSegmentoApi = { segmento: "mismas" | string; nombre: string; desvio_plan_pct: number | null; diagnostico: Diagnostico };

export type NodoSeguimientoApi = CifrasSeguimiento & {
  ambito: Ambito;
  clave: string;
  /** «H · Urbano · Polos». */
  nombre: string;
  /** Clave del nodo de arriba. */
  padre: string | null;
  genero_id: string | null;
  mundo_id: string | null;
  gml_id: string | null;
  diagnostico: Diagnostico;
  semaforo: Semaforo;
  /** §5.5: referencia por defecto, segmento "red", año no terminado, diagnóstico revisable y mínimo de u en GML. */
  alerta: boolean;
  /** GML fuera del 5 % pero con |Δ u| < MIN_DESVIO_U_GML: sin alerta (I6). */
  bajo_minimo_u: boolean;
  /** [P2]: solo en "red" (vacío en los demás segmentos). */
  por_segmento: PorSegmentoApi[];
  /** La vigente propia o heredada (§5.5) o null. */
  revision: RevisionBreveApi | null;
  /**
   * 07k E2a (§12.3.6), columna «Plan vivo»: Σ `meses[1..12]` del año de la referencia de los registros activos de la VIVA en el nodo, con la misma regla de
   * segmento que el plan (`tienda_id` de la fila de la viva, o «mismas»). `null` si la referencia es la viva, si la viva es de otro año o si no hay viva.
   */
  plan_vivo: number | null;
  /** `plan_vivo − plan_anual` (lo que cambió la viva desde la referencia); `null` cuando `plan_vivo` lo es. */
  delta_vivo_u: number | null;
};

export type TipoSegmento = "red" | "mismas" | "nueva" | "cierre";

export type CodigoAvisoSeguimiento =
  | "meses_faltantes"
  | "ventana_vacia"
  | "anio_terminado"
  | "otra_referencia"
  | "sin_proyeccion_en_trabajo"
  | "meses_descuadrados"
  | "sin_fila_en_plan"
  | "tienda_cerrada_en_ventana";

export type AvisoSeguimientoApi = { codigo: CodigoAvisoSeguimiento; mensaje: string; cifras?: Record<string, number | string> };

export type ReferenciaSeguimientoApi = {
  id: string;
  nombre: string;
  estado: "cerrada" | "archivada";
  anio: number;
  hasta_periodo: string;
  k: number;
  cerrada_at: string;
  cerrada_por_nombre: string | null;
  usa_compras: boolean;
  es_por_defecto: boolean;
  /** 07k: la referencia es la viva (todavía sin foto de `(año, k')`; al guardar una revisión se toma la foto y la revisión queda atada a ella). */
  es_viva?: boolean;
  /** 07k: con valor, la referencia es una foto (`mensual`, `manual`, `aprobacion`, `cierre_anio` o `cerrada_anterior`). */
  foto_motivo?: string | null;
  foto_tomada_at?: string | null;
};

export type VentanaSeguimientoApi = {
  /** `[]` → no hay nada que seguir. */
  meses: string[];
  k_prima: string;
  hasta_ventana: string | null;
  huella_cargas: string;
  meses_faltantes: string[];
  anio_terminado: boolean;
};

export type SeguimientoApi = {
  referencia: ReferenciaSeguimientoApi;
  ventana: VentanaSeguimientoApi;
  segmento: "red" | "mismas" | string;
  segmentos: { clave: "red" | "mismas" | string; nombre: string; tipo: TipoSegmento }[];
  parametros: ParametrosSeguimientoApi;
  /** I6: cuántas alertas GML saldrían con cada volumen mínimo (mismo mínimo de u). */
  sensibilidad: { volumen_min_gml: 300 | 600 | 1000; alertas_gml: number }[];
  /** Total, géneros, GM y GML; orden §5.7. */
  nodos: NodoSeguimientoApi[];
  /** Tiendas tipo Tienda sin bloque o en "fuera": no entran al desvío. */
  fuera_del_plan: { real_ventana: number; tiendas: number };
  /**
   * Registros sin `meses` (sin curva) o con un mes de la ventana que no es «proyectado»: fuera del seguimiento. `real_ventana`: u vendidas en la ventana
   * con la identidad de esas filas (GML, equivalencia, agrupación, tienda), que tampoco entran al real ni al desvío.
   */
  excluidas: { filas_sin_reparto: number; anual: number; real_ventana: number };
  resumen: { alertas: number; sin_revisar: number; rojas_sin_revisar: number; por_diagnostico: Record<Diagnostico, number> };
  /** Con `sin_proyeccion_en_trabajo` el botón «Ajustar» va deshabilitado (M4). */
  avisos: AvisoSeguimientoApi[];
};

export type PorAgrupacionApi = CifrasSeguimiento & {
  agrupacion_marca_id: string;
  nombre: string;
  equivalencia_id: string | null;
  diagnostico: Diagnostico;
  semaforo: Semaforo;
};

export type PorTiendaApi = {
  tienda_id: string;
  codigo: string;
  nombre: string;
  tipo: "mismas" | "nueva" | "cierre" | "fuera";
  comparable: boolean;
  real_ventana: number;
  /** null si la tienda no es comparable (I2). */
  real_anterior: number | null;
  vs_anterior_pct: number | null;
  participacion_pct: number | null;
  participacion_anterior_pct: number | null;
  /** Plan y ritmo solo en tiendas con filas propias. */
  plan_ventana: number | null;
  ritmo_ventana: number | null;
  /** `aaaa-mm-dd` de `tiendas` (las de HOY, I2), para «no comparable: abrió el {fecha}» / «cerró el {fecha}»; null si no tiene o no está en maestros. */
  fecha_apertura: string | null;
  fecha_cierre: string | null;
};

export type PorMesApi = { mes: string; plan: number; real: number; real_comparable: number | null; real_anterior: number | null };

export type FotoRevisionApi = CifrasSeguimiento & { meses: string[]; k_prima: string; hasta_periodo: string; parametros: ParametrosSeguimientoApi };

export type RevisionApi = Omit<RevisionBreveApi, "heredada_de"> & {
  ambito: Ambito;
  clave: string;
  nombre: string;
  hasta_ventana: string;
  nota: string | null;
  diagnostico: DiagnosticoRevisable;
  semaforo: "ambar" | "rojo";
  foto: FotoRevisionApi;
  /** Es la revisión vigente de su propio nodo (misma referencia, `hasta_ventana` y huella de hoy, la más reciente). */
  vigente: boolean;
};

export type DetalleGmlApi = {
  nodo: NodoSeguimientoApi;
  por_agrupacion: PorAgrupacionApi[];
  por_tienda: PorTiendaApi[];
  por_mes: PorMesApi[];
  revisiones: RevisionApi[];
  enlace_ajustar: string | null;
  /** Por qué `enlace_ajustar` es null (sin proyección en trabajo del año, o el GML sin línea en el catálogo); null si hay enlace. */
  enlace_ajustar_motivo: string | null;
};

export type ResumenSeguimientoApi =
  | {
      estado: "ok";
      referencia_id: string;
      referencia_nombre: string;
      k_prima: string;
      hasta_ventana: string;
      meses: string[];
      alertas: number;
      sin_revisar: number;
      rojas_sin_revisar: number;
    }
  | { estado: "sin_referencia" | "ventana_vacia" | "anio_terminado" | "no_disponible" };

export type OpcionesSeguimientoApi = {
  k_prima: string;
  por_defecto: { proyeccion_id: string; motivo: "usa_compras" } | null;
  elegibles: {
    id: string;
    nombre: string;
    estado: "cerrada" | "archivada";
    hasta_periodo: string;
    cerrada_at: string;
    usa_compras: boolean;
    /** 07k: la referencia por defecto es la viva (todavía sin foto de `(año, k')`). */
    es_viva?: boolean;
    /** 07k: con valor, es una foto (`mensual`, `manual`, `aprobacion`, `cierre_anio` o `cerrada_anterior`). */
    foto_motivo?: string | null;
    foto_tomada_at?: string | null;
  }[];
};

/** `enlace_ajustar` y su motivo solo con `ajustar` (con `confirmar`, los dos null). */
export type RevisarRespuestaApi = { revision: RevisionApi; enlace_ajustar: string | null; enlace_ajustar_motivo: string | null };

// ─── Internos (servidor) ───

/** Umbrales de una evaluación; por defecto, las constantes de `reglas.ts`. Cada revisión guarda los que se usaron. */
export type UmbralesSeguimiento = {
  umbral_pct: number;
  rojo_pct: number;
  venta_fuerte_pct: number;
  volumen_min_gml: number;
  min_desvio_u_gml: number;
  factor_min: number;
  factor_max: number;
};

/** El registro activo del año `Y` de una fila de la referencia, con las columnas que lee el seguimiento. */
export type RegistroPlan = {
  bloque: string;
  subbloque: string | null;
  vendido: number;
  propuesto: number | null;
  decidido: number | null;
  metodo: string | null;
  meses: number[] | null;
  origen_meses: string[] | null;
};

/** Una fila activa de la referencia con su registro de `Y` (sin `historico`). `phi` = `factores_mes[Y]` o unos. */
export type FilaPlan = {
  id: string;
  clave: string;
  tienda_id: string | null;
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  curva: number[] | null;
  phi: number[];
  registro: RegistroPlan;
};

/** `proyeccion_tiendas` de `Y` de la referencia: la fecha y la rampa con que M7 repartió los meses de una tienda (B1, M3). */
export type TiendaPlan = { tienda_id: string; bloque: string; subbloque: string | null; fecha_usada: string | null; rampa: number[] };

/** Lo que se cachea del plan (clave `plan|id|huella|vN`). Solo objetos planos (la caché los congela). */
export type ReferenciaPlan = {
  id: string;
  anio: number;
  k: number;
  umbralAvance: number;
  bloques: BloquesAnioApi;
  filas: FilaPlan[];
  tiendas: TiendaPlan[];
};

/** Respuesta de `venta_seguimiento` (§2.3). */
export type VentaSeguimiento = {
  cargas: Record<string, string>;
  claves: [string, string | null, string][];
  grupos: string[];
  u: [number, number, number, number, number][];
};

export type ParamsVentaSeguimientoSql = {
  proyeccion_id: string;
  desde: string;
  hasta: string;
  desde_ant: string;
  hasta_ant: string;
  gml_ids: string[] | null;
  tiendas_mismas: string[] | null;
  por_mes: boolean;
};

/** Nombres y relaciones del árbol (de los maestros). */
export type CatalogoNodos = {
  /** `gml_id → género, mundo y nombre de la línea`. */
  gml: ReadonlyMap<string, { genero_id: string; mundo_id: string; linea: string }>;
  genero: ReadonlyMap<string, string>;
  mundo: ReadonlyMap<string, string>;
  agrupacionMarca: ReadonlyMap<string, string>;
};

/** Una tienda tipo Tienda de los maestros (fechas de HOY: la venta real es lo que se compara, I2). */
export type TiendaMaestra = { id: string; codigo: string; nombre: string; fecha_apertura: string | null; fecha_cierre: string | null };
