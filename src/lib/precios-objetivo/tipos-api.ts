/**
 * Formas JSON de la API de M15 · Precios objetivo (docs/modulos/15-precios-objetivo.md, §3.4). Describen el JSON que viaja, no las
 * filas de la base: no dependen de `Tables<>`. El backend tipa con esto lo que devuelve y la pantalla lo importa tal cual.
 *
 * Los objetivos por origen NO viajan: la pantalla y el Excel los calculan con `calculo.ts` y `origenes.ts` (decisión 265).
 */

// ─── Parámetros teóricos (versionados, solo inserción) ───

export type ParametrosTeoricosApi = {
  version: number;
  factor_peru: number;
  factor_panama: number;
  factor_usa: number;
  factor_europa: number;
  factor_asia: number;
  /** Soles por dólar. */
  tipo_cambio_usd: number;
  /** Soles por euro. */
  tipo_cambio_eur: number;
  /** 18, no 0,18. */
  igv_pct: number;
  nota: string | null;
  usuario_nombre: string | null;
  created_at: string;
};

// ─── Definiciones (una fila por GML × agrupación de marca) ───

/** Los valores que se guardan de una combinación; son los de `antes` y `despues` del historial. */
export type ValoresPrecioApi = {
  pvp_maximo: number;
  pvp_minimo: number;
  marcaje: number;
  nota: string | null;
  activo: boolean;
};

export type DefinicionApi = {
  id: string;
  /** Soles, con IGV (precio de etiqueta). */
  pvp_maximo: number;
  pvp_minimo: number;
  marcaje: number;
  nota: string | null;
  /** `false` = quitada: se ve como «Sin definir» y se reactiva mandando `revision`. */
  activo: boolean;
  revision: number;
  updated_at: string;
  updated_by_nombre: string | null;
};

/** Género, mundo, línea o agrupación en los catálogos de la tabla. `activo` sirve para pintar las filas fuera de vigencia. */
export type CatalogoPrecioApi = { id: string; codigo: string; nombre: string; activo: boolean };

export type FilaPrecioObjetivoApi = {
  /** Nombres en `catalogos`. */
  gml_id: string;
  genero_id: string;
  mundo_id: string;
  linea_id: string;
  agrupacion_marca_id: string;
  /** GML vigente (nodo, género, mundo y línea activos) y agrupación activa. */
  vigente: boolean;
  /** El par suma unidades en el horizonte de la cerrada que usa Flujo (§2.7). */
  en_plan: boolean;
  /** `null` = nunca definida; `activo = false` = quitada (se ve como sin definir, reactivable). */
  definicion: DefinicionApi | null;
};

export type PlanPreciosApi = { proyeccion_id: string; anio: number; horizonte: { desde: string; hasta: string } };

export type TotalesPreciosApi = {
  combinaciones: number;
  definidas: number;
  sin_definir: number;
  en_plan_sin_definir: number;
  no_vigentes: number;
};

/** `GET /api/precios-objetivo`. */
export type TablaPreciosObjetivoApi = {
  parametros: ParametrosTeoricosApi;
  catalogos: {
    generos: CatalogoPrecioApi[];
    mundos: CatalogoPrecioApi[];
    lineas: CatalogoPrecioApi[];
    agrupaciones: (CatalogoPrecioApi & { orden: number })[];
  };
  /** GML vigentes × agrupaciones activas, más las definidas activas que ya no son vigentes. */
  filas: FilaPrecioObjetivoApi[];
  /** `null` sin cerrada o sin mes publicado: todos los `en_plan` son falsos. */
  plan: PlanPreciosApi | null;
  totales: TotalesPreciosApi;
};

/** Acción que resulta de guardar una combinación. */
export type AccionGuardarPrecio = "crear" | "editar" | "reactivar" | "sin_cambios";

/** `POST /api/precios-objetivo` (`201` al crear; `200` en el resto). */
export type GuardarPrecioObjetivoApi = {
  accion: AccionGuardarPrecio;
  definicion: DefinicionApi;
  /** La vigente si la `parametros_version_vista` ya no lo era (I10); `null` si coincidía. */
  aviso_parametros: ParametrosTeoricosApi | null;
};

/** `POST /api/precios-objetivo/[id]/quitar`. La definición vuelve inactiva. */
export type QuitarPrecioObjetivoApi = { definicion: DefinicionApi };

// ─── Historial (solo inserción) ───

export const ACCIONES_EVENTO_PRECIO = ["crear", "editar", "quitar", "reactivar"] as const;
export type AccionEventoPrecio = (typeof ACCIONES_EVENTO_PRECIO)[number];

export const ORIGENES_EVENTO_PRECIO = ["pantalla", "importacion"] as const;
export type OrigenEventoPrecio = (typeof ORIGENES_EVENTO_PRECIO)[number];

export type EventoPrecioApi = {
  id: string;
  precio_objetivo_id: string;
  /** Foto del nombre al escribir: «HOMBRE · URBANO · DENIM × RECONOCIDO». */
  combinacion: string;
  accion: AccionEventoPrecio;
  origen: OrigenEventoPrecio;
  lote_id: string | null;
  archivo_nombre: string | null;
  antes: ValoresPrecioApi | null;
  despues: ValoresPrecioApi | null;
  resumen: string | null;
  parametros_version: number;
  usuario_nombre: string | null;
  created_at: string;
};

/** `GET /api/precios-objetivo/historial`: los más recientes primero; `siguiente` es el cursor `<created_at>|<id>` de la página siguiente. */
export type HistorialPreciosApi = { eventos: EventoPrecioApi[]; siguiente: string | null };

// ─── Importación ───

export type AccionFilaImportacion = "crear" | "editar" | "reactivar" | "sin_cambios" | "sin_valores" | "error";

/** Motivo de error de una fila del archivo, en el orden de clasificación de §4.2 (I5). */
export const MOTIVOS_FILA_IMPORTACION = [
  "fila_incompleta",
  "numero_invalido",
  "minimo_mayor_que_maximo",
  "marcaje_fuera_de_rango",
  "pvp_fuera_de_rango",
  "nota_larga",
  "gml_desconocido",
  "agrupacion_desconocida",
  "duplicada",
  "gml_no_vigente",
  "agrupacion_inactiva",
] as const;
export type MotivoFilaImportacion = (typeof MOTIVOS_FILA_IMPORTACION)[number];

/** Avisos que no bloquean. */
export const AVISOS_PRECIO = ["marcaje_menor_que_uno"] as const;
export type AvisoPrecio = (typeof AVISOS_PRECIO)[number];

export type FilaReporteImportacionPreciosApi = {
  /** Número de fila, 1-based sobre las `filas` enviadas (como en los demás importadores). */
  fila_archivo: number;
  /** Clave de la combinación (`<gml_id>|<agrupacion_marca_id>`); `null` si no se pudo resolver. */
  clave: string | null;
  accion: AccionFilaImportacion;
  motivo?: MotivoFilaImportacion;
  /** Texto en castellano del motivo, con su detalle («La combinación está repetida en el archivo (filas 12 y 40)»). */
  mensaje?: string;
  antes?: ValoresPrecioApi;
  despues?: ValoresPrecioApi;
  avisos: AvisoPrecio[];
};

export type ResumenImportacionPreciosApi = {
  crear: number;
  editar: number;
  reactivar: number;
  sin_cambios: number;
  sin_valores: number;
  errores: number;
};

/** `POST /api/precios-objetivo/importar`. */
export type ReporteImportacionPreciosApi = {
  modo: "previsualizar" | "aplicar";
  /** md5 de (clave, revisión) ordenados de las filas que cambiarían. */
  huella: string;
  parametros_version: number;
  resumen: ResumenImportacionPreciosApi;
  filas: FilaReporteImportacionPreciosApi[];
  aviso_parametros: ParametrosTeoricosApi | null;
  /** Solo con `aplicar`: el lote de los eventos escritos (filtro «Ver esta importación»); `null` si no hubo nada que escribir. */
  lote_id?: string | null;
};

// ─── Parámetros: rutas ───

/** `GET /api/precios-objetivo/parametros`: las versiones, la más reciente primero. */
export type ParametrosPreciosApi = {
  vigente: ParametrosTeoricosApi;
  versiones: ParametrosTeoricosApi[];
  proveedores_sin_pais: number;
};

/** `POST /api/precios-objetivo/parametros` (`201` si guarda; `200` si `sin_cambios`). */
export type GuardarParametrosApi = { vigente: ParametrosTeoricosApi; accion: "guardada" | "sin_cambios" };

// ─── Códigos de los 4xx que la pantalla distingue (`codigo` de `errorConCodigo`) ───

export type CodigoErrorPrecios =
  | "gml_no_encontrado"
  | "agrupacion_no_encontrada"
  | "combinacion_no_vigente"
  | "precio_cambio"
  | "no_encontrado"
  | "ya_quitado"
  | "precios_cambiaron"
  | "parametros_cambiaron";
