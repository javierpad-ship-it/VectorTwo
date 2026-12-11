/**
 * Constantes del flujo de M8 (docs/modulos/08-flujo-y-compras.md, §0.6 y sección 7) y la forma de lo que devuelven las funciones de
 * lectura de la base. Puro y sin I/O. `VERSION_METODO_MIN_M8` NO se define aquí: se importa de `src/lib/proyeccion/tipos-api.ts`.
 * `temporadaDe` y `motivoTemporadasInvalidas` se importan de `src/lib/marcas-barrer/temporadas.ts` (no se redefinen).
 */
import type { EstadoCompra, Mes } from "@/lib/compras/tipos";

export { TEMPORADAS_DEFECTO } from "@/lib/marcas-barrer/tipos-api";

// ─── Método ───

/** Rango IMI por defecto (decisión 26): `flujo_parametros.imi_min` / `imi_max` lo editan. */
export const IMI_MIN = 4;
export const IMI_MAX = 8;
/** Los doce meses siguientes de la demanda que promedia el VPM; más allá del horizonte se repiten los últimos doce (`extendido`). */
export const MESES_VPM = 12;
export const MESES_TARJETA = 6;
export const MESES_EXTENSION = 12;
/** Meses cerrados que concilia la pestaña Conciliación (`k'−11 … k'`). */
export const MESES_CONCILIACION = 12;
/** Techo del horizonte: de `k'+1` hasta diciembre del año siguiente, con `k'` = diciembre. */
export const MAX_MESES_HORIZONTE = 24;
export const UMBRAL_CONCILIACION_U = 10;
export const UMBRAL_CONCILIACION_PCT = 20;
/**
 * Se suma a `huellaCalculoFlujo`: súbela si cambia la aritmética o la forma del resultado guardado del flujo. 4 = recepciones dirigidas (08e,
 * `pendientesPorEntrega` v4). 5 = llegadas posibles (08h T3b): el resultado gana `posibles` por fila y en los totales, las recepciones y lo
 * «sin fila» por parte, y la lectura de compras suma los borradores. Las cifras firmes no cambian (R-20). 6 = proyección viva (07k §5.8): la demanda
 * sale de la viva (o de su foto de referencia con un cálculo en curso) y el resultado gana `proyeccion` y, por fila, `cambio_vs_foto_u` y
 * `sin_decidir`. 7 = etapas de compra (08h): `entrada.compras[].etapa` es nueva en la entrada guardada (las dos ramas subieron a 6 por su
 * lado; al mezclar, 07k conserva el 6 y 08h toma el 7). 8 = 08j: las compras sin OC suman por defecto al stock, al IMI, al saldo, al exceso y a la
 * señal (decisión 468), y `MesProyectado` gana `posibles`.
 */
export const VERSION_METODO_FLUJO = 8;

/**
 * Estados de compra cuyas entregas son LLEGADAS POSIBLES, las «compras sin OC» (08h §2.10; 08j, decisión 468): con «Incluir compras sin OC»
 * encendido (el defecto) suman, en su mes de llegada, a `S_m`, al IMI, a `C_m`, a `X_m` y a las señales; apagado, se ven aparte y no suman.
 * Nunca suman a «En camino», «Por confirmar», «Por recibir», embarques ni «Por cerrar». Antes de 08h, «posible» = `borrador`; 08h no cambia
 * `estado` (los borradores siguen siendo borradores en cualquier etapa previa a la OC), así que esta lista no cambia con las etapas. Las
 * desestimadas y canceladas (`cancelada`) no están: nunca suman.
 */
export const ESTADOS_COMPRA_POSIBLES: readonly EstadoCompra[] = ["borrador"];

// ─── Caché y tamaño (§0.6) ───

export const MESES_CACHE_STOCK = 26;
export const PARALELO_STOCK = 3;
/** Respuesta de `GET /api/flujo` sin comprimir: ≤ 1,5 MB con el horizonte típico (15 meses) y ≤ 2,5 MB con el máximo (24). */
export const TAMANO_FLUJO_TIPICO = 1.5 * 1024 * 1024;
export const TAMANO_FLUJO_MAXIMO = 2.5 * 1024 * 1024;
export const TAMANO_HUECOS_MAXIMO = 0.4 * 1024 * 1024;
export const TAMANO_FILA_MAXIMO = 60 * 1024;

// ─── Límites de los parámetros (los valida zod, no la base: criterio I9) ───

export const IMI_LIMITE_MIN = 0.5;
export const IMI_LIMITE_MAX = 24;
export const MESES_TARJETA_MIN = 1;
export const MESES_TARJETA_MAX = 24;
export const UMBRAL_CONCILIACION_U_MAX = 1000;
export const UMBRAL_CONCILIACION_PCT_MAX = 100;

// ─── Lo que devuelven las funciones de lectura de `0025` (§6.9 y §6.10) ───

/**
 * `stock_flujo(p_carga_id)`: un mes por llamada, por `(equivalencia, unidad de marca)`, sin talla. `filas[i]` =
 * `[i_equivalencia, i_marca, stock_cd, stock_tiendas, unidades, stock_inactivas, unidades_inactivas]` (índices en `equivalencias` y
 * `marcas`). Con una carga no publicada, `publicada = false` y `filas` vacío. `periodo` llega como la fecha de la base.
 */
export type StockFlujoJson = {
  carga_id: string;
  periodo: string;
  publicada: boolean;
  equivalencias: string[];
  marcas: string[];
  filas: [number, number, number, number, number, number, number][];
  excluido: { stock: number; unidades: number };
};

type ConteoMaximo = [number, string | null];

/** `flujo_huella_base()`: una sola llamada barata que dice si algo de lo que usa el flujo cambió. */
export type HuellaBaseJson = {
  cargas: { periodo: string; carga_id: string; publicada_at: string }[];
  cerradas: { id: string; anio_en_curso: number; updated_at: string }[];
  /** 07k (0055): la viva (con su revisión y el estado del cálculo) y su foto de referencia de `k'`; `viva = null` antes del paso de los datos. */
  proyeccion_compras: {
    /** `updated_at` cubre los cambios de la fila de la viva que no mueven `revision` (nombre, `parametros.umbral_cola_larga`): sin él, la caché del Flujo quedaría con el origen y «Sin decidir» viejos. */
    viva: { id: string; anio_en_curso: number; revision: number; updated_at: string | null; calculando: boolean; calculo_incompleto: boolean } | null;
    foto_referencia: { id: string } | null;
  };
  compras: { eventos: number; ultimo: string | null; revision: number; actualizada: string | null };
  parametros: string | null;
  repartos: { vigentes: number; ultima: string | null };
  reglas: { n: number; ultima: string | null };
  config: {
    marcas: ConteoMaximo;
    marca_gml_especial: ConteoMaximo;
    agrupaciones_marca: ConteoMaximo;
    genero_mundo_linea: ConteoMaximo;
    equivalencias: ConteoMaximo;
    tiendas: ConteoMaximo;
    responsables_genero_mundo: ConteoMaximo;
  };
};

/** Cronología de un cálculo: lo que entra como parámetro (`k'`, `k`, `hoy`) porque la lógica no lee el reloj. */
export type RelojFlujo = { k_prima: Mes; k: Mes; hoy_lima: Mes };
