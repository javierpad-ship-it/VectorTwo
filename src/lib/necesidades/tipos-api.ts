import type { Mes } from "@/lib/compras/tipos";
import type { TemporadasConfig } from "@/lib/marcas-barrer/tipos-api";
import type { MezclaTemporada } from "./temporada";

/**
 * Contratos de la API de M8 · Necesidades de compra por IMI (ficha 08l, §3). Los usan el servidor y el navegador: aquí no hay lógica.
 *
 * Decisión 514: el servidor entrega SOLO las entradas por GMLam (GML × agrupación de marca) para todo el horizonte del Flujo, una vez, y el
 * navegador corre `calcularNecesidad` (`calculo.ts`). Ninguna cifra de esta respuesta está calculada con objetivo, reposición o ventana.
 *
 * Errores: `{ error, codigo }` (`CodigoErrorNecesidades` o los del Flujo: `sin_proyeccion`, `sin_mes`).
 */

export type { Mes, TemporadasConfig };

// ─── Valores fijos ───

export const BASES_VENTA = ["decidido_o_propuesto", "solo_decididas"] as const;
/** Base de la venta: «Decidido, o si no hay, propuesto» (la del Flujo) o «Solo decididas» (R17). */
export type BaseVenta = (typeof BASES_VENTA)[number];

export const GRUPOS_NECESIDADES = ["hombre", "mujer", "infantil", "otros"] as const;
/** Grupo de pantalla de la GML (`grupoPantallaDe` del código de género; lo demás es «otros», R23). */
export type GrupoNecesidades = (typeof GRUPOS_NECESIDADES)[number];

export const ESTADOS_DECISION = ["decidida", "pendiente", "sin_proyeccion"] as const;
/** Estado de decisión de una GMLam en un año (R16). */
export type EstadoDecisionNecesidades = (typeof ESTADOS_DECISION)[number];

/** Origen común de los registros de cadena decididos del año, o `mixto` si difieren (R16). */
export type OrigenDecisionNecesidades = "manual" | "propuesta" | "escalada" | "mixto";

/**
 * Serie dispersa: pares `[índice, unidades]` solo con valor ≠ 0, en orden de índice. El índice es el de `NecesidadesApi.meses`
 * (0 = `k'+1`). Las llegadas casi siempre son ceros: así la respuesta queda chica.
 */
export type Dispersa = [number, number][];

// ─── Predeterminados (`necesidades_parametros`, §2.3) ───

/**
 * Una versión de los predeterminados. Los offsets son meses desde el mes actual de Lima (`mes_actual`): `desde_offset` y `hasta_offset` dan
 * la ventana y `lead_meses` el primer mes en que se puede sugerir. `usuario_nombre` solo viaja a admin, planner y gerente de compras (Q2).
 */
export type PredeterminadosApi = {
  version: number;
  objetivo: number;
  reposicion: number;
  desde_offset: number;
  hasta_offset: number;
  lead_meses: number;
  base_venta: BaseVenta;
  /** 08l2: mes (1–12) en que se agotan las líneas de verano (abril por defecto). */
  fin_verano: number;
  /** 08l2: mes (1–12) en que se agotan las líneas de invierno (septiembre por defecto). */
  fin_invierno: number;
  /** 08l2: IMI objetivo fuera de temporada, medido con la venta baja (R36; 5.0 por defecto). */
  objetivo_fuera: number;
  created_at: string;
  usuario_nombre?: string;
};

/**
 * Una versión del historial: los predeterminados más la nota con que se guardó. La nota, como `usuario_nombre`, solo viaja a admin, planner y
 * gerente de compras (seguridad H2): puede nombrar a personas o razones internas que el comprador no necesita.
 */
export type VersionPredeterminadosApi = PredeterminadosApi & { nota?: string | null };

/** `GET /api/necesidades/parametros`: la vigente y las últimas `MAX_HISTORIAL_PARAMETROS` versiones, de la más nueva a la más vieja. */
export type ParametrosNecesidadesApi = { vigente: VersionPredeterminadosApi; historial: VersionPredeterminadosApi[] };

/** `PUT /api/necesidades/parametros` (200). `sin_cambios`: los valores ya eran los vigentes y no se creó versión. */
export type GuardarParametrosNecesidadesApi = { vigente: VersionPredeterminadosApi; accion: "guardada" | "sin_cambios" };

/** Versiones del historial que devuelve el `GET` de parámetros. */
export const MAX_HISTORIAL_PARAMETROS = 20;

// ─── Entradas (`GET /api/necesidades`, §3.1) ───

/** La decisión de una GMLam en un año del horizonte (R16). `origen`, `por` y `fecha` no viajan al comprador. */
export type DecisionAnioApi = {
  estado: EstadoDecisionNecesidades;
  origen?: OrigenDecisionNecesidades;
  /** Quién decidió el registro de cadena decidido más reciente. */
  por?: string;
  /** Cuándo (ISO). */
  fecha?: string;
  /** Venta vigente del año (base y tiendas, con la base de venta que sea): `Σ total` de los registros de la proyección. */
  venta_anio: number;
};

/**
 * Una GMLam con sus entradas para todo el horizonte. Las series tienen el largo de `NecesidadesApi.meses` (las dispersas, sus índices) y
 * las unidades van con hasta 3 decimales (la venta proyectada y la reposición intercompany traen decimales; la sugerida que calcula el
 * navegador es entera).
 */
export type FilaEntradaApi = {
  /** `${gml_id}|${agrupacion_marca_id}`. */
  clave: string;
  gml_id: string;
  agrupacion_marca_id: string;
  /** Índices en `catalogo.generos`, `catalogo.mundos`, `catalogo.lineas` y `catalogo.agrupaciones`. */
  g: number;
  m: number;
  l: number;
  a: number;
  /** Índices en `catalogo.equivalencias` de los componentes, si es un GMLE (Q10: una GMLam suma sus equivalencias). */
  eqs?: number[];
  /** Solo con `eqs`: además de las equivalencias, la GMLam tiene una fila del Flujo sin equivalencia (un enlace más al Flujo). */
  con_fila_gml?: true;
  grupo: GrupoNecesidades;
  /** Por año del horizonte (los años de `meses`). */
  decision: Record<number, DecisionAnioApi>;
  /** Stock al cierre de `k'` (`stock_k.total` del Flujo sumado). */
  stock_ini: number;
  /** Venta por mes de `meses`, con la base pedida. */
  venta: number[];
  /** Venta de los 3 meses de `extra` (`extenderDemanda` sobre `venta`, R2). */
  venta_extra: [number, number, number];
  /** Llegadas con OC (`ingresos` del Flujo, por entrega, con lo vencido en la primera columna). */
  con_oc: Dispersa;
  /** Llegadas sin OC (`posibles_por_mes`): suman solo con «Incluir compras sin OC». */
  posibles: Dispersa;
  /** Reposición directa intercompany (M13), con el signo con que entra en el stock del Flujo. */
  reposicion_ic: Dispersa;
  /**
   * Solo con base «Solo decididas»: índices de meses con venta excluida por registros pendientes (R17). Los índices `meses.length`,
   * `meses.length + 1` y `meses.length + 2` son los de `extra`.
   */
  sin_decidir?: number[];
  /** 08l2 (R30): temporada de la GMLam por la marca de sus agrupaciones de estacionalidad. Ausente = todo el año. */
  temporada?: "verano" | "invierno";
  /**
   * 08l2 (R30): solo si sus filas del Flujo con venta tienen marcas distintas: el porcentaje entero (0–100) de su venta proyectada del
   * horizonte que corresponde a cada marca. Suma 100 (el redondeo lo absorbe la mayor). Explica la mayoría en pantalla.
   */
  temporada_mezcla?: MezclaTemporada;
};

/** Un nombre del catálogo con su id. `id` es `null` en el nombre de reemplazo «—» de un nodo que no está en el árbol. */
export type EntradaCatalogoNecesidadesApi = { id: string | null; nombre: string };

/** Los nombres una sola vez, solo de lo que aparece en `filas`; las filas los citan por índice. */
export type CatalogoNecesidadesApi = {
  generos: EntradaCatalogoNecesidadesApi[];
  mundos: EntradaCatalogoNecesidadesApi[];
  lineas: EntradaCatalogoNecesidadesApi[];
  agrupaciones: EntradaCatalogoNecesidadesApi[];
  equivalencias: { id: string; nombre: string }[];
};

export const CODIGOS_AVISO_NECESIDADES = ["descuadre_flujo", "proyeccion_no_viva", "horizonte_corto", "sin_fila", "fuera_de_horizonte", "sin_curva", "gmlam_vacias"] as const;
export type CodigoAvisoNecesidades = (typeof CODIGOS_AVISO_NECESIDADES)[number];

/** Aviso de la respuesta, con su texto para la pantalla y, si aplica, una cantidad (unidades o GMLam, según el código). */
export type AvisoNecesidades = { codigo: CodigoAvisoNecesidades; mensaje: string; n?: number };

export type ProyeccionNecesidadesApi = {
  id: string;
  nombre: string;
  /** `false` si el Flujo usa la foto de referencia o, antes del paso a la viva, la cerrada (aviso `proyeccion_no_viva`). */
  es_viva: boolean;
  /** Revisión de la viva (0 sin viva). */
  revision: number;
};

/** `GET /api/necesidades?base=`. */
export type NecesidadesApi = {
  base: BaseVenta;
  predeterminados: PredeterminadosApi;
  /** Mes actual de Lima, para convertir los offsets de los predeterminados. */
  mes_actual: Mes;
  /** Último mes cerrado (el del stock inicial). */
  k_prima: Mes;
  /** `k'+1 … H`: el horizonte completo del Flujo. */
  meses: Mes[];
  /** Los 3 meses posteriores a `H` (venta extendida). */
  extra: [Mes, Mes, Mes];
  /** Menos de 12 meses en `meses`: la venta extra cicla (R2). */
  horizonte_corto: boolean;
  proyeccion: ProyeccionNecesidadesApi;
  catalogo: CatalogoNecesidadesApi;
  /** `${genero_id}|${mundo_id}` de las combinaciones de quien pide (para «Mis líneas»). */
  mis_combinaciones: string[];
  /** `gml_id → lamina_id` de las láminas activas; solo para quien ve la Mesa. */
  laminas?: Record<string, string>;
  filas: FilaEntradaApi[];
  avisos: AvisoNecesidades[];
  /** 08l2: temporadas globales del Flujo (`f.parametros.temporadas`): el mes de inicio de cada temporada (R32). */
  temporadas: TemporadasConfig;
};

// ─── Errores ───

export type CodigoErrorNecesidades = "parametros_invalidos" | "parametros_cambiaron";

export const MENSAJE_ERROR_NECESIDADES: Record<CodigoErrorNecesidades, string> = {
  parametros_invalidos: "Los parámetros no son válidos.",
  parametros_cambiaron: "Otra persona guardó predeterminados mientras tanto.",
};
