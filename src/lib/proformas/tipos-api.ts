import type { EtapaCompra, Mes, Moneda, TallasCompra, TipoLinea } from "@/lib/compras/tipos";

/**
 * Contratos de Proformas y Compras por viaje (M8, ficha 08q §4.1). Solo tipos y constantes, sin I/O: los comparten la ruta, la pantalla, el
 * Excel y las pruebas. `GET /api/compras/proformas` responde `{ data: ProformaInternaApi }` con TODAS las líneas; la pantalla filtra y suma con
 * `agregarProforma` (`agregar.ts`), y nadie más suma.
 *
 * Los importes van siempre en la moneda de la compra, tal como están guardados: soles y dólares nunca se suman ni se convierten (R-2).
 */

export type { EtapaCompra, Mes, Moneda, TallasCompra, TipoLinea };

/** Valor del filtro `viaje` para las compras que no tienen viaje (no son «locales»: decisión 604). */
export const SIN_VIAJE = "sin_viaje";

/** Con más líneas que estas, la ruta responde `409 demasiadas_lineas` en vez de truncar (R-11, decisión 603). */
export const MAX_LINEAS_PROFORMAS = 10_000;

export type CodigoErrorProforma = "demasiadas_lineas";
export const MENSAJE_ERROR_PROFORMA: Record<CodigoErrorProforma, string> = {
  demasiadas_lineas: "Son demasiadas líneas para esta pantalla. Avisa a un administrador.",
};

// ─── Respuesta de la API ───

export type CompraProformaApi = {
  id: string;
  numero: string;
  /** `null` si no tiene número, aunque la OC ya se haya emitido: para saber eso está `con_oc`. */
  numero_oc: string | null;
  referencia: string | null;
  /** `aaaa-mm-dd`. */
  fecha_compra: string;
  etapa: EtapaCompra;
  /** `etapaDeCompra(...) === "oc_emitida"` (R-6). */
  con_oc: boolean;
  /** Vino del archivo «Por recibir» (R-13). */
  carga_inicial: boolean;
};

export type ProveedorProformaApi = { id: string; nombre: string; pais: string | null };
export type ViajeProformaApi = { id: string; codigo: string; nombre: string };

/** Una llegada de la línea. `unidades` es `null` si la línea tiene canceladas: las cantidades no sumarían lo comprado (R-8). */
export type EntregaProformaApi = { periodo: Mes; unidades: number | null };

export type FilaProformaApi = {
  linea_id: string;
  compra: CompraProformaApi;
  proveedor: ProveedorProformaApi;
  /** `null` = «Sin viaje». */
  viaje: ViajeProformaApi | null;
  /** Miniatura de la foto activa más antigua. */
  foto_url: string | null;
  tipo: TipoLinea;
  /** `null` en género, mundo, línea y equivalencia si la línea no tiene árbol («Lote al barrer»). */
  genero: string | null;
  mundo: string | null;
  linea: string | null;
  equivalencia: string | null;
  /** La agrupación de la línea o, si se compró por marca, la vigente de esa marca. */
  agrupacion_marca: string | null;
  marca: string | null;
  tallas: TallasCompra;
  descripcion: string | null;
  modelo: string | null;
  moneda: Moneda;
  /** `unidades − unidades_canceladas`: siempre mayor que 0 (R-1). */
  unidades: number;
  /** Como está guardado, en `moneda`. `null` = sin costo, que no es 0 (R-5). */
  costo_unitario: number | null;
  /** `unidades × costo_unitario`, redondeado a 2 decimales (R-3). `null` si no hay costo. */
  total: number | null;
  /** Una por mes, en orden. */
  entregas: EntregaProformaApi[];
};

export type ProformaInternaApi = {
  /** Fecha de Lima, `aaaa-mm-dd`. */
  hoy: string;
  filas: FilaProformaApi[];
};

// ─── Agregado (`agregarProforma`) ───

export type FiltrosProforma = {
  /** Un uuid, `"sin_viaje"` o `null` = todos. */
  viaje: string | null;
  proveedor_id: string | null;
  /** Sobre `fecha_compra`, `aaaa-mm-dd`, inclusive. */
  desde: string | null;
  hasta: string | null;
  /** Busca en proveedor, compra, OC, marca, descripción y modelo, sin mirar tildes ni mayúsculas. */
  q: string;
  incluir_sin_oc: boolean;
};

/** Un total por moneda. `null` = no hay líneas con costo en esa moneda (se muestra «—», nunca 0,00). */
export type Importes = { USD: number | null; PEN: number | null };

/** De ello, sin OC emitida (ya está dentro de las cifras que lo contienen). */
export type CifrasSinOc = { compras: number; lineas: number; unidades: number; importe: Importes };

export type Cifras = {
  /** Compras y proveedores distintos: los proveedores NO se suman entre bloques (R-4). */
  compras: number;
  proveedores: number;
  lineas: number;
  unidades: number;
  importe: Importes;
  lineas_sin_costo: number;
  sin_oc: CifrasSinOc;
};

export type GrupoViaje = {
  viaje: FilaProformaApi["viaje"];
  cifras: Cifras;
  proveedores: { proveedor: FilaProformaApi["proveedor"]; cifras: Cifras }[];
};

export type GrupoProveedor = {
  proveedor: FilaProformaApi["proveedor"];
  cifras: Cifras;
  viajes: { viaje: FilaProformaApi["viaje"]; cifras: Cifras }[];
};

/** Conteos de COMPRAS (no de líneas) entre lo filtrado (R-9 y R-13). */
export type AvisosProforma = {
  compras_carga_inicial: number;
  compras_exterior_en_soles: number;
  compras_en_soles_sin_pais: number;
};

export type ProformaAgregada = {
  /** Filtradas y en el orden de la ficha §5.3. */
  filas: FilaProformaApi[];
  /** Antes de filtrar. */
  lineas_en_total: number;
  total: Cifras;
  en_viajes: Cifras;
  sin_viaje: Cifras;
  /** Por código de mayor a menor, y «Sin viaje» al final. */
  por_viaje: GrupoViaje[];
  /** Por nombre. Dentro, los viajes en el mismo orden que `por_viaje`. */
  por_proveedor: GrupoProveedor[];
  avisos: AvisosProforma;
  /** `false` = ninguna fila filtrada la tiene (R-12). */
  columnas: { foto: boolean; descripcion_modelo: boolean };
};

/** La firma de `agregarProforma` (`src/lib/proformas/agregar.ts`). */
export type AgregarProforma = (filas: readonly FilaProformaApi[], filtros: FiltrosProforma) => ProformaAgregada;
