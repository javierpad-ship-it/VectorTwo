import type { EstadoLamina } from "@/lib/mesa/tipos-api";

/**
 * Contrato de `GET /api/cobertura` (ficha 16 §3.3, M16 «Inicio: cobertura de líneas con IMI proyectado»). Solo tipos: lo comparten el servidor, la
 * función pura de cálculo (`calculo.ts`, que corre también en el navegador) y la pantalla de Inicio (T2).
 */

/** Sin redondear; `"inf"` = stock > 0 y venta futura 0 («sin venta»); `null` = sin dato («—»). */
export type Imi = number | "inf" | null;
/**
 * Las cuatro bandas del IMI, una sola escala para el indicador, la grilla, la leyenda y el Excel (pedido de Javier, 2026-12-11): `quiebre` < 2,
 * `bajo` de 2 a < 4, `sano` de 4 a 8 (ambos incluidos) y `exceso` > 8 o «sin venta». Los umbrales son `banda_quiebre`, `banda_min` y `banda_max`.
 */
export type BandaImi = "quiebre" | "bajo" | "sano" | "exceso";
/** Llegadas por mes de la grilla, separadas: `firmes` (con OC o recibidas) y `posibles` (compras sin OC). Largo = `meses.length`. */
export type Serie = { firmes: number[]; posibles: number[] };

export const LLEGADAS_COBERTURA = ["firmes_y_posibles", "solo_firmes"] as const;
export type LlegadasCobertura = (typeof LLEGADAS_COBERTURA)[number];

export type ParametrosCoberturaApi = {
  /** `null` mientras los parámetros sean la constante (T1 y T2; la tabla versionada es la T3). */
  version: number | null;
  /** Por debajo (con el IMI real, sin redondear), «Quiebre»; desde aquí hasta `banda_min`, «Bajo». */
  banda_quiebre: number;
  /** Desde aquí (incluido) hasta `banda_max` (incluido), «Sano»; por encima de `banda_max`, «Exceso». */
  banda_min: number;
  banda_max: number;
  meses_promedio: number;
  objetivo_infantil: number | null;
  objetivo_infantil_anio: number | null;
  anio_mesa: number | null;
  /** Cómo abre el interruptor «Incluir compras sin OC». */
  llegadas: LlegadasCobertura;
  nota: string | null;
  usuario_nombre: string | null;
  created_at: string | null;
};

export type GrupoCobertura = "hombre" | "mujer" | "infantil";

/** Un comprador del indicador «Por comprador»: el perfil responsable de alguna combinación género × mundo. */
export type ResponsableCoberturaApi = { id: string; nombre: string };

export type GmlLineaApi = { id: string; genero_id: string; mundo_id: string; linea_id: string; nombre: string; activo: boolean };

export type CodigoAvisoLinea =
  | "sin_plan"
  | "cierre_menor_que_vendido"
  | "apertura_sin_valor"
  /** Tiene aprobación, pero su composición cambió: se usa Claudio. */
  | "aprobacion_desactualizada"
  | "curva_de_grupo"
  | "curva_plana"
  | "gml_inactivo";

// ─── Por agrupación de marca (ficha 16c, decisiones 483 a 487) ───

/** Una agrupación de marca de la tabla «Desempeño por agrupación de marca». `orden` `null` = no está en el maestro (o no se pudo leer). */
export type AgrupacionCoberturaApi = { id: string; nombre: string; orden: number | null; activa: boolean };

/** Llegadas dispersas: solo los meses con algo, como pares [índice del mes en `meses`, unidades]. `null` = ninguna. */
export type LlegadasDispersas = [mes: number, u: number][] | null;

/**
 * La parte de una línea (lámina) en una agrupación de marca, en forma de tupla para no repetir claves (cientos de partes):
 * [índice en `CoberturaApi.agrupaciones`, stock de k', llegadas firmes, llegadas posibles, venta, venta_extra].
 * `firmes` / `posibles` dispersas (casi todas las partes llegan en pocos meses o en ninguno). `venta` y `venta_extra` van a una décima, como las de
 * la línea. Σ de las partes = la línea antes de redondear (R-A1); viaja solo si, ya redondeada, tiene stock, llegadas o venta (R-A5).
 */
export type ParteAgrupacionApi = [
  agrupacion: number,
  stock_ini: number,
  firmes: LlegadasDispersas,
  posibles: LlegadasDispersas,
  venta: number[],
  venta_extra: number[],
];

export type FuenteCierre = "aprobado" | "claudio" | null;
export type FuenteSiguiente = "aprobado" | "claudio" | "claudio_escalado" | null;

export type LineaCoberturaApi = {
  lamina_id: string;
  titulo: string;
  grupo: GrupoCobertura;
  /** Infantil: nombre del género (subgénero) de la lámina; `null` en Hombre y Mujer. */
  subgenero: string | null;
  /** Orden del género en el maestro, para ordenar los subtotales de Infantil; `null` en Hombre y Mujer. */
  subgenero_orden: number | null;
  /** `"VARIOS"` en «Otras» y con mundos mezclados. */
  mundo: string;
  /** `null` en VARIOS. */
  mundo_id: string | null;
  es_otras: boolean;
  /** Solo los GML de rol «propio» (los mal clasificados suman stock, llegadas y venta, pero no definen la línea). */
  gml: GmlLineaApi[];
  /** Por usuario, después de la caché (§5.10). */
  mia: boolean;
  /**
   * Compradores de la línea (ids de perfil): los responsables de las combinaciones género × mundo ACTIVAS que contienen alguno de sus GML propios
   * (la misma regla de `mia`). Dos si la línea cruza combinaciones de dos responsables; vacío si ninguna tiene responsable. Se aplica después de la
   * caché, con las asignaciones leídas en cada petición (unas 40 filas): cambiar un responsable se ve al instante.
   */
  responsables: string[];
  stock_ini: number;
  llegadas: Serie;
  /** Parte de `llegadas[0]` que viene de meses ≤ k', por serie. */
  llegadas_vencidas: { firmes: number; posibles: number };
  avisos: CodigoAvisoLinea[];
  // ── Cifras del plan: viajan para todos los roles (defecto de la pregunta 3); si Javier dice «no», el servidor las omite al comprador ──
  /** Aprobación vigente y estado `aprobada` o `aprobada_con_cambios` (una desactualizada no cuenta). */
  aprobada?: boolean;
  estado?: EstadoLamina;
  fuente?: { cierre: FuenteCierre; siguiente: FuenteSiguiente };
  cierre?: number | null;
  vendido?: number;
  /** Con aperturas y, si aplica, escalado. */
  total_siguiente?: number | null;
  aperturas?: number;
  /** Venta por mes de la grilla (siempre viaja: sin ella no hay IMI). */
  venta: number[];
  /** Los `meses_promedio` meses posteriores al último de la grilla (§5.2). */
  venta_extra: number[];
  curva_origen: "proyeccion" | "grupo" | "plana";
  /**
   * Las partes de la línea por agrupación de marca (ficha 16c §3.1): solo las que tienen algo (R-A5); `[]` sin proyección del Flujo. Opcional en el
   * tipo y siempre presente en producción (el servicio siempre arma la entrada por agrupación); ausente = `[]`.
   */
  por_agrupacion?: ParteAgrupacionApi[];
};

export type CodigoAvisoCobertura =
  /** Corrida de referencia de un k' anterior: recalcular Claudio. */
  | "corrida_desactualizada"
  /** Compras con OC de meses ≤ k': cerrar o reprogramar (08e, «Por cerrar»). */
  | "vencidas_firmes_al_primer_mes"
  /** Compras sin OC con llegada esperada vencida y SIN embarque: mover la fecha esperada (08h). */
  | "vencidas_posibles_al_primer_mes"
  /** 08o (§5.4): compras sin OC emitida vencidas asignadas a un embarque: reprogramarlas en «Por cerrar» (enlace `ENLACE_POR_CERRAR`). */
  | "vencidas_posibles_en_embarques"
  /** §0.3 y §5.9 (solo si Javier confirma la pregunta 10). */
  | "infantil_sin_subgenero"
  | "llegadas_sin_lamina"
  | "stock_sin_lamina"
  | "sin_reparto"
  | "sin_clave"
  | "llegadas_fuera"
  /** `k` fuera de [0,5; 2] o `k` = 0 (§5.5). */
  | "k_infantil_extremo"
  | "anio_anterior"
  | "grilla_recortada"
  | "proyeccion_ausente";

export type AvisoCoberturaApi = { codigo: CodigoAvisoCobertura; texto: string; unidades?: number; por_mes?: number[]; enlace?: string };

export type InfantilCoberturaApi = {
  objetivo: number;
  anio: number;
  aprobado: number;
  claudio_sin_decision: number;
  k: number | null;
  aplicado: boolean;
  motivo: "sin_objetivo" | "otro_anio" | "sin_claudio" | null;
};

export type CoberturaApi = {
  /** `VERSION_METODO_COBERTURA`. */
  version_metodo: number;
  estado: "ok" | "sin_laminas" | "sin_corrida";
  /** `Y`: el año que decide la mesa. */
  anio: number;
  anio_origen: "derivado" | "parametro" | "anterior";
  /** `aaaa-mm`. */
  k_prima: string;
  meses: string[];
  /** Último mes de la grilla (rótulo de «cobertura completa»). */
  cobertura_hasta: string;
  parametros: ParametrosCoberturaApi;
  corrida: { id: string; k_prima: string; vigente: boolean } | null;
  /** La del Flujo (§0.4). */
  proyeccion: { id: string; nombre: string } | null;
  /** El usuario tiene combinaciones (abre en «Mis GM»); por usuario. */
  mis_gm: boolean;
  /** Los compradores que aparecen en `lineas[].responsables`, ordenados por nombre (el indicador «Por comprador»). Después de la caché. */
  responsables: ResponsableCoberturaApi[];
  infantil?: InfantilCoberturaApi;
  lineas: LineaCoberturaApi[];
  avisos: AvisoCoberturaApi[];
  calculado_at: string;
  /**
   * Las agrupaciones a las que apuntan las partes (`ParteAgrupacionApi[0]` es un índice aquí), solo las que tienen alguna parte: activas primero,
   * después por `orden` (nulos al final), por nombre y por id; un id que no está en el maestro va al final, inactivo, `orden` `null` y «Sin nombre»
   * (R-A6). Si no se pudo leer el maestro, todas «Sin nombre», activas, `orden` `null` y por id. `[]` sin proyección. Opcional en el tipo, siempre
   * presente en producción.
   */
  agrupaciones?: AgrupacionCoberturaApi[];
  /**
   * `lamina_id` de las láminas cuya venta se repartió con los pasos 4 a 7 de la cadena de §2.2 (subtotal, grupo, stock y llegadas, partes iguales)
   * en algún mes con venta. Va aquí y no en `avisos` de la línea, para no cambiar la grilla (R-A10). `[]` sin proyección.
   */
  reparto_de_grupo?: string[];
};
