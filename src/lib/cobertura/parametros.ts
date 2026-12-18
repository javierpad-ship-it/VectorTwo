import type { ParametrosCoberturaApi } from "./tipos-api";

/**
 * Parámetros de la cobertura de líneas de Inicio (ficha 16 §2.1). En la T1 y la T2 son una constante con los valores de la spec de Javier; la tabla
 * versionada `parametros_cobertura` es la T3 (condicional, decisión 309). Puro: lo importan el servidor y la pantalla.
 */

/** Se sube si cambia la aritmética o la forma de `CoberturaApi`: entra en la clave de la caché del resultado. */
/** 2 (2026-12-11): cuatro bandas (quiebre < 2, bajo, sano, exceso) y `banda_quiebre` en los parámetros. */
/** 3 (2026-12-11): la banda se decide con el IMI real, no con el redondeado (decisión 480). */
/** 4 (2026-12-12, ficha 16c): suma `agrupaciones`, `reparto_de_grupo` y `lineas[].por_agrupacion` (cambia la forma del resultado cacheado). */
/** 5 (2026-12-18, ficha 08o): el aviso de posibles vencidas se parte en `vencidas_posibles_en_embarques` (a «Por cerrar») y el de Registro. */
export const VERSION_METODO_COBERTURA = 5;

/**
 * Pregunta 3 de §11 (defecto «sí»): el comprador ve las cifras del plan por línea (cierre, vendido, total del año siguiente, aperturas, fuente, estado,
 * aprobada e infantil). Si Javier dice que no, se pone en `false` y el servidor las omite para ese rol (`recortarParaRol`), junto con lo que delata el
 * plan: `curva_origen`, los avisos de línea `sin_plan`, `cierre_menor_que_vendido`, `apertura_sin_valor` y `aprobacion_desactualizada`, los avisos
 * generales `k_infantil_extremo` e `infantil_sin_subgenero`, y el objetivo de Infantil, su año, la nota y el autor de los parámetros. Con `false`,
 * la pantalla recibe `curva_origen` ausente aunque `tipos-api.ts` lo declare obligatorio (ver `CoberturaSinPlan` en `servicio.ts`).
 */
export const COMPRADOR_VE_CIFRAS_PLAN = true;

/** Tope de columnas de la grilla (§5.1): si `k'+1 … dic(Y+1)` pasa de 15 meses, se muestran los 13 siguientes al corte. */
export const TOPE_COLUMNAS = 15;
export const COLUMNAS_SI_SE_RECORTA = 13;

/**
 * Valores de la spec (2026-12-07): banda sana 4–8, promedio de 3 meses, Infantil 120 000 u en 2027 (con Benavides), firmes y posibles. El umbral
 * de quiebre (2 meses) es del ajuste de Javier del 2026-12-11: < 2 quiebre, 2–4 bajo, 4–8 sano, > 8 exceso.
 */
export const COBERTURA_POR_DEFECTO: ParametrosCoberturaApi = {
  version: null,
  banda_quiebre: 2,
  banda_min: 4,
  banda_max: 8,
  meses_promedio: 3,
  objetivo_infantil: 120_000,
  objetivo_infantil_anio: 2027,
  anio_mesa: null,
  llegadas: "firmes_y_posibles",
  nota: "Valores por defecto acordados (2026-12-07; quiebre < 2 del 2026-12-11)",
  usuario_nombre: null,
  created_at: null,
};
