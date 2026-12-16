import { createHash } from "node:crypto";
import { aCodigo, esEquivalenciaGenerica, esEquivalenciaIgualALinea, normalizarNombre } from "@/lib/arbol/normalizar";
import { buscarEnCatalogo, resolverCatalogo } from "@/lib/arbol/importar";
import type { GeneroEstado, LineaEstado, MundoEstado } from "@/lib/arbol/importar";
import { resolverGml } from "@/lib/arbol/nivel/resolver";
import { reglaIntercompany, type ReglaBase } from "@/lib/intercompany/reglas";
import type { AgrupacionMarcaEstado } from "@/lib/marcas/importar";
import { FECHA_INVALIDA, aIso, esDiaReal, leerFecha } from "@/lib/tiendas/fechas";
import type { FilaImportacionCompra, FilaMezclaImportacion } from "./esquemas";
import { resumenCambios } from "./eventos";
import { ETIQUETA_ETAPA, estaEnAprobacion, etapaDeCompra } from "./etapas";
import { pendientesPorEntrega, esEntregaVencida } from "./pendientes";
import { buscarParecidos } from "@/lib/proveedores/parecidos";
import { compraExentaDeContacto, mensajeProveedorSinContacto } from "./contacto-proveedor";
import { buscarProveedor, claveProveedor, type ProveedorParaCompras } from "./proveedores";
import {
  repartirLinea,
  type AlcanceLinea,
  type FilaRepartoGuardar,
  type NodoAlcance,
  type RepartoParaLinea,
} from "./reparto";
import {
  admiteLote,
  fundirEntregas,
  motivoRechazoLinea,
  primerDiaDelMes,
  resolverUnidadDeMarca,
  ultimoDiaDelMes,
  type EquivalenciaCompra,
  type MarcaCompra,
  type NodoCompra,
  type TiendaCompra,
} from "./reglas";
import {
  MAX_ENTREGAS,
  MAX_NOMBRE_PROVEEDOR,
  MAX_NOTA_LINEA,
  MAX_REFERENCIA,
  MAX_UNIDADES_LINEA,
  PATRON_NUMERO_OC,
  TALLAS_COMPRA,
  TIPOS_LINEA_DISPONIBLES,
  type ActorImportarCompra,
  type DestinoCompra,
  type EstadoCompra,
  type Mes,
  type Moneda,
  type MotivoFuncionCompra,
  type TallasCompra,
  type TipoLinea,
} from "./tipos";
import type {
  AplicadaImportacionApi,
  AvisoImportacionCompra,
  AvisoLineaCompra,
  ClasificacionLineaImportada,
  CompraImportacionApi,
  FilaOmitidaCompra,
  LineaImportacionApi,
  MotivoOmisionCompra,
  NoAplicadaImportacionApi,
  MotivoOcImportacion,
  OcImportacionApi,
  ProveedorPorResolverApi,
  ReporteImportacionComprasApi,
} from "./tipos-api";
import { mensajeOcDeOtroProveedor, mensajeOcRepetida } from "./tipos-api";

/**
 * Importador de la carga inicial de compras (ficha 08, §0.13, 4.7 y regla 18). Funciones puras: leen las celdas (todo texto),
 * validan, normalizan, clasifican cada línea contra lo ya importado y arman los argumentos de `importar_compra` (una llamada por
 * compra). Nunca escriben ni leen la base: el servicio (T3b) les pasa el estado y aplica el plan con `.rpc(...)`.
 *
 *  - CLAVE NATURAL: `clave_importacion = upper(trim(PROVEEDOR)) | upper(trim(REFERENCIA)) | LINEA` (no depende del orden del
 *    archivo: insertar o corregir una fila no duplica nada). La compra son las filas con el mismo `(PROVEEDOR, REFERENCIA)`.
 *  - CLASIFICACIÓN contra las compras NO canceladas: `nueva`, `igual` (misma `huella_importacion`: no hace nada) o `cambiada` (otro
 *    contenido: se omite con `cambiada_requiere_edicion` y se edita a mano en el detalle de la compra; la reimportación como edición
 *    quedó fuera de 08g, §7).
 *  - Una línea de una compra cancelada no bloquea su clave: corregir un error es cancelar y reimportar.
 *  - `UNA_MARCA` sin reparto vigente → omisión `sin_reparto`. `VARIAS_MARCAS` → `tipo_no_disponible` (M9a; la hoja `MEZCLA` se
 *    acepta pero todavía no se lee).
 *  - El aviso `exceso` lo agrega el servicio con el flujo (este archivo no importa nada de `src/lib/flujo/`): `agregarAviso`.
 *  - Sin reloj: `k'` entra en `opciones.k_prima`. Sin fecha por defecto: `FECHA_COMPRA` es obligatoria (con `current_date`, el mismo
 *    archivo crearía compras nuevas otro día).
 */

// ─── Tipos del estado y del plan ───

/** Contenido normalizado de una línea importada: lo que define su `huella_importacion` y lo que se compara para decir qué cambió. */
export type ContenidoLinea = {
  tipo: TipoLinea;
  genero_mundo_linea_id: string | null;
  equivalencia_id: string | null;
  marca_id: string | null;
  agrupacion_marca_id: string | null;
  tallas: TallasCompra;
  unidades: number;
  costo_unitario: number | null;
  destino: DestinoCompra;
  tienda_id: string | null;
  alcance: { generos: string[]; mundos: string[]; lineas: string[] };
  /** Entregas fundidas por mes y ordenadas. */
  entregas: { periodo: Mes; unidades: number }[];
  recibidas: number;
  nota: string | null;
  moneda: Moneda;
  fecha_compra: string;
};

/** Una línea ya importada (de una compra no cancelada) con la clave natural que la identifica. */
export type LineaExistente = {
  clave: string;
  huella: string | null;
  compra_id: string;
  compra_numero: string;
  compra_estado: EstadoCompra;
  /** Si se pasa, `cambios` dice qué cambió campo a campo; si no, un texto genérico. */
  contenido?: ContenidoLinea | null;
};

export type CompraExistente = {
  id: string;
  numero: string;
  proveedor_id: string;
  referencia: string | null;
  estado: EstadoCompra;
  cancelada_at: string | null;
  /** Quién creó la compra (`compras.perfil_id`; nulo si el perfil se borró). Solo lo mira la restricción del comprador. */
  perfil_id?: string | null;
  /**
   * Fecha y moneda de la cabecera. Si vienen, una línea nueva con otra fecha u otra moneda se omite (`cabecera_inconsistente`): la
   * función de la base agrega la línea a la compra sin compararlas. Opcionales para quien no las conozca (no se compara).
   */
  fecha_compra?: string;
  moneda?: Moneda;
  /** Número de OC guardado (08b-1b §3.7): el `antes` de `editar_oc_compra`. Ausente = sin OC. */
  numero_oc?: string | null;
  /** Etapa (08h). Ausente: se deriva de `estado` (`etapaDeCompra`). Solo se agregan líneas a una compra en negociación (R-26 c). */
  etapa?: string | null;
  confirmada_at?: string | null;
  origen?: string | null;
  /**
   * 08k (§2.4): alta de la compra. Si es anterior a `CORTE_CONTACTO_PROVEEDOR`, la compra está exenta y una fila que le agrega una línea entra
   * aunque su proveedor no tenga contacto. Ausente = no exenta (se aplica la regla).
   */
  created_at?: string;
};

/** Una compra viva (no cancelada) que tiene una OC igual a alguna del archivo: para `oc_repetida` (mismo proveedor) y `oc_de_otro_proveedor`. */
export type OcViva = { compra_id: string; compra_numero: string; proveedor_id: string; proveedor_nombre: string; numero_oc: string };

export type RepartoVigenteParaImportar = RepartoParaLinea & { marca_id: string };

/** Todo lo que el importador necesita saber del mundo: catálogos, proveedores, lo ya importado, repartos vigentes y reglas. */
export type EstadoImportacionCompras = {
  generos: GeneroEstado[];
  mundos: MundoEstado[];
  lineas: LineaEstado[];
  nodos: NodoCompra[];
  equivalencias: EquivalenciaCompra[];
  marcas: MarcaCompra[];
  agrupaciones: AgrupacionMarcaEstado[];
  tiendas: TiendaCompra[];
  /** 08k: con `contacto_compras` obligatorio (lo arma `proveedoresParaCompras` en el servicio). */
  proveedores: ProveedorParaCompras[];
  /** Compras existentes; las canceladas se ignoran. */
  compras: CompraExistente[];
  /** Líneas con `clave_importacion`; las de compras canceladas se ignoran (liberan su clave). */
  lineas_existentes: LineaExistente[];
  /** Un reparto vigente por marca (la unidad de marca). */
  repartos: RepartoVigenteParaImportar[];
  /** Reglas intercompany (cualquier vigencia): para `directo_con_regla` / `directo_sin_regla`. */
  reglas: ReglaBase[];
  /**
   * Compras vivas cuya OC es igual (`upper(btrim)`) a alguna del archivo, de cualquier proveedor (se leen con `compras_numero_oc_idx`). Sin
   * ellas no se detecta `oc_repetida` contra la base ni el aviso `oc_de_otro_proveedor` (08b-1b §3.7).
   */
  ocs_vivas?: OcViva[];
};

export type OpcionesImportacion = {
  carga_inicial: boolean;
  /** Último mes publicado (`aaaa-mm`); `null` si no hay ninguno. */
  k_prima: Mes | null;
  /** Por defecto `TIPOS_LINEA_DISPONIBLES` (`especifica` y `barrer_marca`). */
  tipos_disponibles?: readonly TipoLinea[];
  /**
   * Quien importa es COMPRADOR (A1/A2, 0034): solo puede agregar líneas a una compra existente si está en `borrador` y es suya
   * (`perfil_id` = este). Con otra compra existente la fila nueva se omite con `compra_no_borrador`. Admin y planner no lo pasan.
   */
  comprador?: { perfil_id: string } | null;
  /** Nombre del archivo, para el motivo «Importado de <archivo>» del cambio de OC. */
  archivo_nombre?: string;
  /** 08h (decisión 293): el motivo de la carga inicial; viaja en `p_compra.motivo` de cada compra (solo con `carga_inicial`). */
  motivo?: string | null;
  /**
   * 08k (§3.4): lo que la persona eligió o creó para cada nombre del archivo (`resoluciones_proveedor` del cuerpo). Con resolución, el proveedor
   * de la fila es el elegido (tiene que existir y estar activo: si no, `resolucion_invalida`) y las claves se arman con SU nombre.
   */
  resoluciones?: readonly ResolucionProveedor[];
};

/** 08k: `nombre` del archivo → proveedor elegido. */
export type ResolucionProveedor = { nombre: string; proveedor_id: string };

/** Una línea de `p_compra.lineas` de `importar_compra`. */
export type PayloadLineaImportar = {
  clave_importacion: string;
  huella_importacion: string;
  tipo: TipoLinea;
  genero_mundo_linea_id: string | null;
  equivalencia_id: string | null;
  marca_id: string | null;
  agrupacion_marca_id: string | null;
  tallas: TallasCompra;
  unidades: number;
  costo_unitario: number | null;
  destino: DestinoCompra;
  tienda_id: string | null;
  /** Solo las claves con ids (`{}` si no hay alcance). */
  alcance: { generos?: string[]; mundos?: string[]; lineas?: string[] };
  nota: string | null;
  avisos: AvisoLineaCompra[];
  entregas: { periodo: string; unidades: number; origen: "importada" }[];
  repartos: FilaRepartoGuardar[];
  recepciones: { recibida_periodo: string; unidades: number; fecha_recepcion: string; nota: string | null }[];
};

/** `p_compra` de `importar_compra`. */
export type PayloadImportarCompra = {
  proveedor_id?: string;
  proveedor_nombre?: string;
  proveedor_es_intercompany?: boolean;
  referencia: string;
  fecha_compra: string;
  moneda: Moneda;
  nota: string | null;
  origen: "carga_inicial" | "comprador";
  estado: "confirmada" | "borrador";
  /** 08h: obligatorio en la carga inicial (1 a 300; `importar_compra` responde `motivo_requerido` sin él); ausente en el importador normal. */
  motivo?: string;
  lineas: PayloadLineaImportar[];
};

export type LineaPlanImportar = { fila: number; clave: string; linea: PayloadLineaImportar };

/** Una compra a aplicar: una llamada a `importar_compra`. Solo trae las líneas `nueva`. */
export type PlanCompraImportar = {
  clave: string;
  proveedor: string;
  referencia: string;
  fecha_compra: string;
  moneda: Moneda;
  /** 08k: siempre un proveedor que ya existe (el importador ya no crea proveedores). */
  proveedor_id: string;
  /** 08k: siempre `false` (se conserva por compatibilidad del tipo). */
  proveedor_es_nuevo: boolean;
  origen: PayloadImportarCompra["origen"];
  estado: PayloadImportarCompra["estado"];
  /** 08h: el motivo de la carga inicial (nulo en el importador normal). */
  motivo: string | null;
  lineas: LineaPlanImportar[];
};

/**
 * Una OC a registrar o cambiar (08b-1b §3.7): UNA llamada más por compra, a `editar_oc_compra`, en su propia transacción, DESPUÉS de
 * `importar_compra` y antes de las llamadas de agrupador. `compra_id` nulo = la compra la crea este archivo: el servicio toma su id del
 * resultado de `importar_compra` por `compra_clave`. Un corte deja la compra sin OC; reimportar el archivo la completa.
 */
export type PlanOcImportar = {
  compra_clave: string;
  compra_id: string | null;
  numero_oc: string;
  /** `p_antes`: la OC que leyó la previsualización (nulo = sin OC). */
  antes: string | null;
  /** `p_motivo`: «Importado de <archivo>». */
  motivo: string;
};

export type ResultadoPrevisualizacion = {
  reporte: ReporteImportacionComprasApi;
  /** Compras con líneas nuevas, en el orden de su primera aparición en el archivo. */
  compras: PlanCompraImportar[];
  /** OC a aplicar con `editar_oc_compra`, en el orden de su primera aparición en el archivo (también de compras que ya existían). */
  ocs: PlanOcImportar[];
};

/** `p_*` de `editar_oc_compra(p_compra, p_antes, p_numero_oc, p_motivo, p_actor)`. */
export const argsEditarOcCompra = (plan: PlanOcImportar, compraId: string, actor: ActorImportarCompra): { p_compra: string; p_antes: string | null; p_numero_oc: string; p_motivo: string; p_actor: ActorImportarCompra } => ({
  p_compra: compraId,
  p_antes: plan.antes,
  p_numero_oc: plan.numero_oc,
  p_motivo: plan.motivo,
  p_actor: actor,
});

// ─── Clave natural y huella ───

const mayusculas = (t: string) => t.trim().toUpperCase();

/** `upper(trim(PROVEEDOR)) | upper(trim(REFERENCIA))`: la compra. */
export const claveCompraImportacion = (f: { proveedor: string; referencia: string }): string => `${mayusculas(f.proveedor)}|${mayusculas(f.referencia)}`;

/** `upper(trim(PROVEEDOR)) | upper(trim(REFERENCIA)) | LINEA`: la línea (§0.13). `linea_ordinal` es el entero ≥ 1 ya leído. */
export const claveImportacion = (f: { proveedor: string; referencia: string; linea_ordinal: number | string }): string =>
  `${claveCompraImportacion(f)}|${typeof f.linea_ordinal === "number" ? f.linea_ordinal : Number(f.linea_ordinal)}`;

const ordenAlfa = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function normalizarContenido(c: ContenidoLinea): ContenidoLinea {
  return {
    ...c,
    costo_unitario: c.costo_unitario === null ? null : Math.round(c.costo_unitario * 10_000) / 10_000,
    alcance: { generos: [...c.alcance.generos].sort(ordenAlfa), mundos: [...c.alcance.mundos].sort(ordenAlfa), lineas: [...c.alcance.lineas].sort(ordenAlfa) },
    entregas: fundirEntregas(c.entregas),
    nota: c.nota === null || c.nota.trim() === "" ? null : c.nota.trim(),
  };
}

/** Hash del contenido normalizado de la línea (32 caracteres hexadecimales): distingue `igual` de `cambiada`. */
export function huellaContenido(contenido: ContenidoLinea): string {
  const c = normalizarContenido(contenido);
  const texto = JSON.stringify([
    c.tipo,
    c.genero_mundo_linea_id,
    c.equivalencia_id,
    c.marca_id,
    c.agrupacion_marca_id,
    c.tallas,
    c.unidades,
    c.costo_unitario,
    c.destino,
    c.tienda_id,
    c.alcance.generos,
    c.alcance.mundos,
    c.alcance.lineas,
    c.entregas.map((e) => [e.periodo, e.unidades]),
    c.recibidas,
    c.nota,
    c.moneda,
    c.fecha_compra,
  ]);
  return createHash("sha256").update(texto).digest("hex").slice(0, 32);
}

/**
 * Clasifica una línea contra lo ya importado: `nueva` (la clave no existe), `igual` (existe con la misma huella: no hace nada) o
 * `cambiada` (existe con otra; una línea sin huella guardada también cuenta como cambiada: no se puede probar que sea igual).
 */
export function clasificarFila(
  clave: string,
  huella: string,
  existentes: ReadonlyMap<string, LineaExistente>,
): { clasificacion: ClasificacionLineaImportada; existente: LineaExistente | null } {
  const existente = existentes.get(clave) ?? null;
  if (!existente) return { clasificacion: "nueva", existente: null };
  return { clasificacion: existente.huella !== null && existente.huella === huella ? "igual" : "cambiada", existente };
}

// ─── Lectores de celdas ───

/** Entero ≥ 0 (acepta `500`, `500.0`, `500,00` y espacios; `1,000` NO: es ambiguo y se rechaza). */
function leerEntero(texto: string): number | null {
  const t = texto.trim().replace(/\s+/g, "");
  if (!/^\d+(?:[.,]0{1,2})?$/.test(t)) return null;
  const n = Number(t.replace(/[.,]0{1,2}$/, ""));
  return Number.isSafeInteger(n) ? n : null;
}

/** Decimal ≥ 0 con hasta cuatro decimales (`38`, `22.5`, `22,5`, `1,234.56`). */
function leerCosto(texto: string): number | null | "invalido" {
  const t = texto.trim().replace(/\s+/g, "");
  if (t === "") return null;
  let limpio = t;
  if (t.includes(".") && t.includes(",")) limpio = t.replace(/,/g, "");
  else if (/^\d+,\d{1,4}$/.test(t)) limpio = t.replace(",", ".");
  if (!/^\d+(?:\.\d{1,4})?$/.test(limpio)) return "invalido";
  const n = Number(limpio);
  return Number.isFinite(n) && n >= 0 && n < 100_000_000 ? Math.round(n * 10_000) / 10_000 : "invalido";
}

/** `aaaa-mm` (o `aaaa-mm-dd`, que se lleva a su mes). */
function leerMes(texto: string): Mes | null {
  const m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(texto.trim());
  if (!m) return null;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  if (anio < 2000 || anio > 2100 || mes < 1 || mes > 12) return null;
  return `${m[1]}-${m[2]}`;
}

const ORIGEN_EXCEL_MS = Date.UTC(1899, 11, 30);
const MS_POR_DIA = 86_400_000;

/** `aaaa-mm-dd` (o el número de serie de Excel, origen 1899-12-30); `null` si vacío; `"invalida"` si no es una fecha real. */
function leerFechaCompra(texto: string): string | null | "invalida" {
  const t = texto.trim();
  if (t === "") return null;
  if (/^\d{5}(?:\.0+)?$/.test(t)) {
    const d = new Date(ORIGEN_EXCEL_MS + Math.floor(Number(t)) * MS_POR_DIA);
    const anio = d.getUTCFullYear();
    if (anio < 2000 || anio > 2100) return "invalida";
    return aIso(anio, d.getUTCMonth() + 1, d.getUTCDate());
  }
  const f = leerFecha(t);
  if (f === FECHA_INVALIDA) return "invalida";
  if (f === null) return null;
  const [a, m, d] = f.split("-").map(Number);
  return a >= 2000 && a <= 2100 && esDiaReal(a, m, d) ? f : "invalida";
}

const sinAcentos = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "");

function leerTipo(texto: string): TipoLinea | "invalido" {
  const c = aCodigo(texto);
  if (c === "" || c === "ESPECIFICA") return "especifica";
  if (c === "UNA_MARCA" || c === "UNAMARCA") return "barrer_marca";
  if (c === "VARIAS_MARCAS" || c === "VARIASMARCAS") return "barrer_mezcla";
  return "invalido";
}

function leerTallas(texto: string): TallasCompra | "invalida" {
  const t = sinAcentos(texto.trim().toLowerCase());
  if (t === "") return "ambas";
  return (TALLAS_COMPRA as readonly string[]).includes(t) ? (t as TallasCompra) : "invalida";
}

function leerMoneda(texto: string): Moneda | "invalida" {
  const t = texto.trim().toUpperCase();
  if (t === "") return "PEN";
  return t === "PEN" || t === "USD" ? t : "invalida";
}

type EntregasLeidas = { ok: true; entregas: { periodo: Mes; unidades: number }[] } | { ok: false; detalle: string };

/** `2026-11:300;2026-12:200` → entregas (los meses repetidos se funden). */
function leerEntregas(texto: string): EntregasLeidas {
  const partes = texto
    .split(";")
    .map((p) => p.trim())
    .filter((p) => p !== "");
  if (partes.length === 0) return { ok: false, detalle: "Las entregas están vacías." };
  const salida: { periodo: Mes; unidades: number }[] = [];
  for (const p of partes) {
    const m = /^(\S+?)\s*:\s*(.+)$/.exec(p);
    if (!m) return { ok: false, detalle: `«${p}» no tiene la forma aaaa-mm:unidades.` };
    const mes = leerMes(m[1]);
    if (!mes) return { ok: false, detalle: `«${m[1]}» no es un mes válido (aaaa-mm).` };
    const u = leerEntero(m[2]);
    if (u === null || u <= 0) return { ok: false, detalle: `«${m[2].trim()}» no es una cantidad válida de unidades.` };
    salida.push({ periodo: mes, unidades: u });
  }
  const fundidas = fundirEntregas(salida);
  if (fundidas.length > MAX_ENTREGAS) return { ok: false, detalle: `Una línea admite hasta ${MAX_ENTREGAS} entregas.` };
  return { ok: true, entregas: fundidas };
}

// ─── Fila procesada ───

type DatosFila = {
  fila: number;
  compra_clave: string;
  clave: string;
  proveedor_txt: string;
  referencia_txt: string;
  ordinal: number;
  fecha_compra: string;
  moneda: Moneda;
  contenido: ContenidoLinea;
  huella: string;
  ruta: string | null;
  marca: string | null;
  agrupacion_marca: string | null;
  recepcion: { periodo: Mes; unidades: number; fecha: string } | null;
  repartos: FilaRepartoGuardar[];
  avisos: { aviso: AvisoImportacionCompra; detalle?: string }[];
  proveedor: ProveedorParaCompras | null;
  /**
   * 08k: el nombre traía una resolución que ya no vale y no hay un proveedor con ese nombre. Si la fila es `nueva`, se omite con
   * `resolucion_invalida` (y el nombre vuelve a «por resolver»); si es `igual` o `cambiada`, sigue su camino de siempre.
   */
  resolucion_invalida: boolean;
  nota: string | null;
  /** Columna `OC` de la fila, sin espacios al borde; `""` si no viene (no entra en la huella ni en la clave). */
  oc: string;
};

/** `true` si la compra es un borrador cuyo dueño es `perfilId`: lo único a lo que el comprador puede agregar líneas. */
export const esBorradorPropio = (compra: Pick<CompraExistente, "estado" | "perfil_id">, perfilId: string): boolean =>
  compra.estado === "borrador" && compra.perfil_id != null && compra.perfil_id === perfilId;

/** Texto de la omisión `compra_con_oc` (08h): también lo usa el servicio cuando la base la rechaza bajo candado. */
export const detalleCompraConOc = (numero: string): string =>
  `La compra ${numero} ya tiene la OC emitida: agrégale la línea desde el detalle de la compra, con motivo.`;

/** Texto de la omisión `compra_en_aprobacion` (08h). */
export const detalleCompraEnAprobacion = (numero: string, etapa?: string): string =>
  `La compra ${numero} está en ${etapa ? `«${etapa}»` : "aprobación"}: su contenido no se edita. Devuélvela a negociación para agregarle líneas.`;

/** Texto de la omisión `compra_no_borrador` (también lo usa el servicio cuando la base la rechaza bajo candado). */
export const detalleCompraNoBorrador = (numero: string): string =>
  `La compra ${numero} ya está confirmada o es de otra persona; usa otra referencia o agrégale líneas desde la compra (0.13.1).`;

type Omision = { motivo: MotivoOmisionCompra; detalle?: string };
type Resultado = { ok: true; datos: DatosFila } | { ok: false; omision: Omision };

const falla = (motivo: MotivoOmisionCompra, detalle?: string): Resultado => ({ ok: false, omision: detalle === undefined ? { motivo } : { motivo, detalle } });

const ETIQUETAS_CAMBIO: Record<string, string> = {
  tipo: "tipo",
  ruta: "GML",
  marca: "marca",
  agrupacion_marca: "agrupación",
  tallas: "tallas",
  unidades: "unidades",
  costo_unitario: "costo",
  destino: "destino",
  entregas: "entregas",
  recibidas: "recibidas",
  alcance: "alcance",
  nota: "nota",
  moneda: "moneda",
  fecha_compra: "fecha de compra",
};

/** Lista de cambios en castellano entre lo ya importado y lo que trae el archivo («unidades 500 → 600»). */
export function cambiosEntre(
  antes: ContenidoLinea,
  despues: ContenidoLinea,
  nombres: { nodo: (c: ContenidoLinea) => string; marca: (id: string | null) => string; agrupacion: (id: string | null) => string; tienda: (id: string | null) => string },
): string[] {
  const legible = (c0: ContenidoLinea) => {
    const c = normalizarContenido(c0);
    return {
      tipo: c.tipo,
      ruta: nombres.nodo(c),
      marca: nombres.marca(c.marca_id),
      agrupacion_marca: nombres.agrupacion(c.agrupacion_marca_id),
      tallas: c.tallas,
      unidades: c.unidades,
      costo_unitario: c.costo_unitario,
      destino: c.destino === "tienda" ? nombres.tienda(c.tienda_id) : c.destino,
      entregas: c.entregas.map((e) => `${e.periodo}:${e.unidades}`).join("; "),
      recibidas: c.recibidas,
      alcance: [...c.alcance.generos, ...c.alcance.mundos, ...c.alcance.lineas].join(", "),
      nota: c.nota,
      moneda: c.moneda,
      fecha_compra: c.fecha_compra,
    } satisfies Record<string, unknown>;
  };
  const a = legible(antes);
  const d = legible(despues);
  const cambios: string[] = [];
  for (const k of Object.keys(d) as (keyof typeof d)[]) {
    const resumen = resumenCambios({ [k]: a[k] }, { [k]: d[k] }, ETIQUETAS_CAMBIO);
    if (resumen !== "Sin cambios") cambios.push(resumen);
  }
  return cambios;
}

// ─── Proveedor de cada fila (08k, §3.4) ───

/** `claveProveedor(nombre)` → `proveedor_id` de las resoluciones (el esquema ya garantiza que no se repiten). */
export const indiceResoluciones = (resoluciones: readonly ResolucionProveedor[] = []): ReadonlyMap<string, string> =>
  new Map(resoluciones.map((r) => [claveProveedor(r.nombre), r.proveedor_id]));

export type ProveedorDeFila =
  | { tipo: "resuelto"; proveedor: ProveedorParaCompras }
  /** La resolución ya no vale (el elegido no existe o está inactivo): se ignora y `proveedor` es el que se llama así, o `null`. */
  | { tipo: "resolucion_invalida"; proveedor: ProveedorParaCompras | null }
  | { tipo: "por_nombre"; proveedor: ProveedorParaCompras | null };

/**
 * El proveedor de un nombre del archivo: si hay resolución para ese nombre (sin distinguir mayúsculas ni espacios de los bordes), el elegido,
 * que tiene que existir y estar activo; si no, el que se llama así (como siempre), o `null`. El importador nunca crea un proveedor.
 *
 * Una resolución que ya no vale no decide nada por sí sola (QA 08k): se busca por nombre como si no la hubiera. Si el nombre existe, la fila
 * sigue con ese proveedor (y, si no tiene contacto, sale `sin_contacto`); si no, la omisión `resolucion_invalida` se decide DESPUÉS de
 * clasificar la fila, y solo si es `nueva` (§3.4: una fila `igual` no escribe y no se omite).
 */
export function proveedorDeFila(nombre: string, proveedores: readonly ProveedorParaCompras[], resoluciones: ReadonlyMap<string, string>): ProveedorDeFila {
  const elegido = resoluciones.get(claveProveedor(nombre));
  if (elegido !== undefined) {
    const p = proveedores.find((x) => x.id === elegido);
    return p && p.activo ? { tipo: "resuelto", proveedor: p } : { tipo: "resolucion_invalida", proveedor: buscarProveedor(nombre, proveedores) };
  }
  return { tipo: "por_nombre", proveedor: buscarProveedor(nombre, proveedores) };
}

/** Texto de la omisión `proveedor_no_registrado`. */
export const detalleProveedorNoRegistrado = (nombre: string): string =>
  `«${nombre}» no está en Proveedores: elige el proveedor correcto o créalo con su contacto (nombre, teléfono y correo).`;

/** Texto de la omisión `resolucion_invalida`. */
export const detalleResolucionInvalida = (nombre: string): string => `El proveedor elegido para «${nombre}» ya no existe o está inactivo: vuelve a elegirlo.`;

/** Hasta tres proveedores ACTIVOS parecidos al nombre del archivo (sin el propio, si existe), cada uno con su `contacto_compras`. */
function parecidosParaResolver(nombre: string, proveedores: readonly ProveedorParaCompras[], propioId: string | undefined): ProveedorPorResolverApi["parecidos"] {
  const porId = new Map(proveedores.map((p) => [p.id, p]));
  return buscarParecidos(nombre, proveedores, propioId).map((x) => ({ ...x, contacto_compras: porId.get(x.id)?.contacto_compras ?? false }));
}

// ─── Previsualización ───

const TEXTOS = {
  marca_y_agrupacion: "Elige la marca o la agrupación, no las dos.",
  tipo_no_disponible: "Los lotes de varias marcas se activan con M9a.",
} as const;

type GrupoCompra = {
  clave: string;
  proveedor_txt: string;
  referencia_txt: string;
  fecha_compra: string;
  moneda: Moneda;
  proveedor: ProveedorParaCompras | null;
  existente: CompraExistente | null;
  validas: number;
  nuevas: LineaPlanImportar[];
};

/**
 * Lee y valida el archivo de compras y devuelve el reporte de previsualización más el plan por compra (una `importar_compra` por
 * compra, solo con sus líneas `nueva`). `mezcla` (hoja `MEZCLA`, M9a) se acepta pero no se usa todavía. Determinista: el orden de las
 * compras y de las líneas es el del archivo.
 */
export function previsualizarImportacionCompras(
  filas: readonly FilaImportacionCompra[],
  _mezcla: readonly FilaMezclaImportacion[],
  estado: EstadoImportacionCompras,
  opciones: OpcionesImportacion,
): ResultadoPrevisualizacion {
  void _mezcla;
  const tiposDisponibles = opciones.tipos_disponibles ?? TIPOS_LINEA_DISPONIBLES;

  const omitidas: FilaOmitidaCompra[] = [];
  const lineasApi: LineaImportacionApi[] = [];
  const avisosPlanos: { fila: number; aviso: AvisoImportacionCompra; detalle?: string }[] = [];
  const grupos = new Map<string, GrupoCompra>();
  const vistos = new Map<string, number>();
  const cabeceras = new Map<string, { fila: number; fecha: string; moneda: Moneda }>();
  /** Columna `OC` por compra: las filas `nueva` o `igual` que la traen (vacía = «no dice nada»). Una `cambiada` se omite y no cuenta. */
  const ocsDelArchivo = new Map<string, { valores: { fila: number; oc: string }[] }>();
  /** 08k: nombre del archivo (`claveProveedor`) → lo que hace falta para resolverlo, en el orden de su primera fila. */
  const porResolver = new Map<string, { nombre: string; filas: number; motivo: ProveedorPorResolverApi["motivo"]; proveedor: ProveedorParaCompras | null }>();
  const anotarPorResolver = (nombre: string, motivo: ProveedorPorResolverApi["motivo"], proveedor: ProveedorParaCompras | null) => {
    const clave = claveProveedor(nombre);
    const previo = porResolver.get(clave);
    if (previo) previo.filas += 1;
    else porResolver.set(clave, { nombre, filas: 1, motivo, proveedor });
  };
  const resoluciones = indiceResoluciones(opciones.resoluciones);
  let nuevas = 0;
  let iguales = 0;
  let cambiadas = 0;

  const existentes = new Map(estado.lineas_existentes.filter((l) => l.compra_estado !== "cancelada").map((l) => [l.clave, l]));
  const comprasVivas = estado.compras.filter((c) => c.estado !== "cancelada");
  const nodosPorId = new Map(estado.nodos.map((n) => [n.id, n]));
  const nodosAlcance = new Map<string, NodoAlcance>(estado.nodos.map((n) => [n.id, { genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: n.linea_id }]));
  const nombreAgrupacion = (id: string | null) => (id ? (estado.agrupaciones.find((a) => a.id === id)?.nombre ?? null) : null);
  const nombreMarca = (id: string | null) => (id ? (estado.marcas.find((m) => m.id === id)?.nombre ?? null) : null);
  const codigoTienda = (id: string | null) => (id ? (estado.tiendas.find((t) => t.id === id)?.codigo ?? "—") : "—");

  const rutaDe = (nodoId: string | null, equivalenciaId: string | null): string | null => {
    if (nodoId === null) return null;
    const n = nodosPorId.get(nodoId);
    if (!n) return null;
    const g = estado.generos.find((x) => x.id === n.genero_id)?.nombre ?? "?";
    const m = estado.mundos.find((x) => x.id === n.mundo_id)?.nombre ?? "?";
    const l = estado.lineas.find((x) => x.id === n.linea_id)?.nombre ?? "?";
    const eq = equivalenciaId ? estado.equivalencias.find((e) => e.id === equivalenciaId) : undefined;
    return `${g} · ${m} · ${l}${eq && !eq.es_generica ? ` › ${eq.nombre}` : ""}`;
  };

  const nombresCambio = {
    nodo: (c: ContenidoLinea) => rutaDe(c.genero_mundo_linea_id, c.equivalencia_id) ?? "—",
    marca: (id: string | null) => nombreMarca(id) ?? "—",
    agrupacion: (id: string | null) => nombreAgrupacion(id) ?? "—",
    tienda: codigoTienda,
  };

  filas.forEach((cruda, i) => {
    const fila = i + 1;
    const base = {
      proveedor: cruda.proveedor.trim(),
      referencia: cruda.referencia.trim(),
      linea_ordinal: cruda.linea_ordinal.trim(),
    };
    const omitir = (o: Omision, extra: Pick<FilaOmitidaCompra, "fila_original"> = {}) => {
      omitidas.push({ fila, motivo: o.motivo, ...(o.detalle === undefined ? {} : { detalle: o.detalle }), ...base, ...extra });
    };

    const r = procesarFila(cruda, fila, estado, opciones, tiposDisponibles, {
      nodosAlcance,
      rutaDe,
      nombreAgrupacion,
      nombreMarca,
      resoluciones,
    });
    if (!r.ok) return omitir(r.omision);
    const d = r.datos;

    // Proveedor desactivado.
    if (d.proveedor && !d.proveedor.activo) return omitir({ motivo: "proveedor_inactivo", detalle: d.proveedor.nombre });

    // La misma clave dos veces: manda la primera fila válida.
    const previa = vistos.get(d.clave);
    if (previa !== undefined) {
      return omitir({ motivo: "linea_repetida", detalle: `La clave ${d.clave} ya está en la fila ${previa}.` }, { fila_original: previa });
    }

    // Filas de una misma compra con otra FECHA_COMPRA o MONEDA: manda la primera fila válida de la compra.
    const cab = cabeceras.get(d.compra_clave);
    if (cab && (cab.fecha !== d.fecha_compra || cab.moneda !== d.moneda)) {
      const que = cab.fecha !== d.fecha_compra ? `FECHA_COMPRA ${d.fecha_compra} ≠ ${cab.fecha}` : `MONEDA ${d.moneda} ≠ ${cab.moneda}`;
      return omitir({ motivo: "cabecera_inconsistente", detalle: `${que} de la fila ${cab.fila}: una compra tiene una sola fecha y una sola moneda.` });
    }

    vistos.set(d.clave, fila);
    if (!cab) cabeceras.set(d.compra_clave, { fila, fecha: d.fecha_compra, moneda: d.moneda });

    const { clasificacion, existente } = clasificarFila(d.clave, d.huella, existentes);

    // Compra existente (sin cancelar) de ese proveedor y referencia.
    const compraExistente =
      d.proveedor === null
        ? null
        : (comprasVivas.find((c) => c.proveedor_id === d.proveedor?.id && c.referencia !== null && mayusculas(c.referencia) === mayusculas(d.referencia_txt)) ?? null);

    if (clasificacion === "nueva" && compraExistente && compraExistente.cancelada_at !== null) {
      vistos.delete(d.clave);
      return omitir({ motivo: "cabecera_inconsistente", detalle: `La compra ${compraExistente.numero} ya cerró su saldo: no admite líneas nuevas.` });
    }

    // 08h (R-26 c): solo se agregan líneas a una compra en NEGOCIACIÓN, para todos los roles y también en la carga inicial (el mismo orden que
    // `importar_compra`: saldo cerrado, OC emitida, en aprobación, borrador ajeno del comprador).
    if (clasificacion === "nueva" && compraExistente) {
      const etapa = etapaDeCompra(compraExistente);
      if (etapa === "oc_emitida") {
        vistos.delete(d.clave);
        if (!cab) cabeceras.delete(d.compra_clave);
        return omitir({ motivo: "compra_con_oc", detalle: detalleCompraConOc(compraExistente.numero) });
      }
      if (estaEnAprobacion(etapa)) {
        vistos.delete(d.clave);
        if (!cab) cabeceras.delete(d.compra_clave);
        return omitir({ motivo: "compra_en_aprobacion", detalle: detalleCompraEnAprobacion(compraExistente.numero, ETIQUETA_ETAPA[etapa]) });
      }
    }

    // El comprador solo agrega líneas a su propio borrador (misma regla que `importar_compra`, que vuelve a comprobarla bajo candado).
    if (clasificacion === "nueva" && compraExistente && opciones.comprador && !esBorradorPropio(compraExistente, opciones.comprador.perfil_id)) {
      vistos.delete(d.clave);
      if (!cab) cabeceras.delete(d.compra_clave);
      return omitir({ motivo: "compra_no_borrador", detalle: detalleCompraNoBorrador(compraExistente.numero) });
    }

    // Una línea nueva que se agrega a una compra existente hereda su cabecera: otra fecha u otra moneda es otra compra.
    if (clasificacion === "nueva" && compraExistente) {
      const fechaExistente = compraExistente.fecha_compra?.slice(0, 10);
      const difiereFecha = fechaExistente !== undefined && fechaExistente !== d.fecha_compra;
      const difiereMoneda = compraExistente.moneda !== undefined && compraExistente.moneda !== d.moneda;
      if (difiereFecha || difiereMoneda) {
        vistos.delete(d.clave);
        if (!cab) cabeceras.delete(d.compra_clave);
        const que = difiereFecha ? `FECHA_COMPRA ${d.fecha_compra} ≠ ${fechaExistente}` : `MONEDA ${d.moneda} ≠ ${compraExistente.moneda}`;
        return omitir({ motivo: "cabecera_inconsistente", detalle: `${que} de la compra ${compraExistente.numero}, que ya existe: una compra tiene una sola fecha y una sola moneda.` });
      }
    }

    // 08k (§3.4, paso 2): solo las filas `nueva`, después de los motivos de cabecera y etapa y antes de agregar la fila al grupo. El importador
    // nunca crea un proveedor: un nombre sin proveedor espera su resolución; un proveedor sin contacto para compras, también, salvo que la fila
    // agregue a una compra exenta (§2.4). Así una compra entra entera o no entra (todas sus filas comparten nombre y resolución).
    if (clasificacion === "nueva") {
      if (d.proveedor === null) {
        vistos.delete(d.clave);
        if (!cab) cabeceras.delete(d.compra_clave);
        // Una resolución que ya no vale vuelve a «por resolver» (como un nombre sin proveedor) para que la pantalla la pida de nuevo.
        anotarPorResolver(d.proveedor_txt, "no_registrado", null);
        return omitir(
          d.resolucion_invalida
            ? { motivo: "resolucion_invalida", detalle: detalleResolucionInvalida(d.proveedor_txt) }
            : { motivo: "proveedor_no_registrado", detalle: detalleProveedorNoRegistrado(d.proveedor_txt) },
        );
      }
      const exenta = compraExistente?.created_at !== undefined && compraExentaDeContacto({ created_at: compraExistente.created_at });
      if (!d.proveedor.contacto_compras && !exenta) {
        vistos.delete(d.clave);
        if (!cab) cabeceras.delete(d.compra_clave);
        anotarPorResolver(d.proveedor_txt, "sin_contacto", d.proveedor);
        return omitir({ motivo: "proveedor_sin_contacto", detalle: mensajeProveedorSinContacto(d.proveedor.nombre, "importar") });
      }
    }

    let grupo = grupos.get(d.compra_clave);
    if (!grupo) {
      grupo = {
        clave: d.compra_clave,
        proveedor_txt: d.proveedor?.nombre ?? d.proveedor_txt,
        referencia_txt: d.referencia_txt,
        fecha_compra: d.fecha_compra,
        moneda: d.moneda,
        proveedor: d.proveedor,
        existente: compraExistente,
        validas: 0,
        nuevas: [],
      };
      grupos.set(d.compra_clave, grupo);
    }
    grupo.validas += 1;
    if (clasificacion !== "cambiada" && d.oc !== "") {
      const previas = ocsDelArchivo.get(d.compra_clave);
      if (previas) previas.valores.push({ fila, oc: d.oc });
      else ocsDelArchivo.set(d.compra_clave, { valores: [{ fila, oc: d.oc }] });
    }

    let cambios: string[] = [];
    if (clasificacion === "igual") iguales += 1;
    else if (clasificacion === "cambiada") {
      cambiadas += 1;
      cambios = existente?.contenido ? cambiosEntre(existente.contenido, d.contenido, nombresCambio) : [];
      omitir({
        motivo: "cambiada_requiere_edicion",
        detalle:
          cambios.length > 0
            ? `La línea ya existe en ${existente?.compra_numero ?? "otra compra"} con otro contenido (${cambios.join("; ")}). Edítala a mano en el detalle de ${existente?.compra_numero ?? "esa compra"}.`
            : `La línea ya existe en ${existente?.compra_numero ?? "otra compra"} con otro contenido. Edítala a mano en el detalle de ${existente?.compra_numero ?? "esa compra"}.`,
      });
    } else {
      nuevas += 1;
      grupo.nuevas.push({ fila, clave: d.clave, linea: payloadLinea(d) });
    }

    // Los avisos solo importan en lo que se va a crear.
    const avisosLinea = clasificacion === "nueva" ? d.avisos : [];
    for (const a of avisosLinea) avisosPlanos.push({ fila, aviso: a.aviso, ...(a.detalle === undefined ? {} : { detalle: a.detalle }) });
    lineasApi.push({
      fila,
      clave: d.clave,
      compra_clave: d.compra_clave,
      linea_ordinal: d.ordinal,
      clasificacion,
      tipo: d.contenido.tipo,
      ruta: d.ruta,
      marca: d.marca,
      agrupacion_marca: d.agrupacion_marca,
      unidades: d.contenido.unidades,
      recibidas: d.contenido.recibidas,
      entregas: d.contenido.entregas,
      avisos: avisosLinea.map((a) => a.aviso),
      cambios,
    });
  });

  const compras: PlanCompraImportar[] = [];
  const comprasApi: CompraImportacionApi[] = [];
  for (const g of grupos.values()) {
    // 08k: una fila `nueva` sin proveedor ya se omitió (`proveedor_no_registrado`): toda compra con líneas nuevas tiene proveedor.
    if (g.nuevas.length === 0 || g.proveedor === null) continue;
    compras.push({
      clave: g.clave,
      proveedor: g.proveedor_txt,
      referencia: g.referencia_txt,
      fecha_compra: g.fecha_compra,
      moneda: g.moneda,
      proveedor_id: g.proveedor.id,
      proveedor_es_nuevo: false,
      origen: opciones.carga_inicial ? "carga_inicial" : "comprador",
      estado: opciones.carga_inicial ? "confirmada" : "borrador",
      motivo: opciones.carga_inicial ? (opciones.motivo ?? null) : null,
      lineas: g.nuevas,
    });
    comprasApi.push({
      clave: g.clave,
      proveedor: g.proveedor_txt,
      referencia: g.referencia_txt,
      fecha_compra: g.fecha_compra,
      moneda: g.moneda,
      lineas: g.validas,
      lineas_nuevas: g.nuevas.length,
      existente: g.existente ? { compra_id: g.existente.id, numero: g.existente.numero } : null,
    });
  }

  // Número de OC por compra (08b-1b §3.7): no entra en la huella ni cambia la clasificación de las líneas.
  const { ocsApi, ocsPlan } = evaluarOcs(ocsDelArchivo, [...grupos.values()], estado, opciones);

  const proveedoresPorResolver: ProveedorPorResolverApi[] = [...porResolver.values()].map((x) => ({
    nombre: x.nombre,
    filas: x.filas,
    motivo: x.motivo,
    proveedor: x.proveedor ? { id: x.proveedor.id, nombre: x.proveedor.nombre } : null,
    parecidos: parecidosParaResolver(x.nombre, estado.proveedores, x.proveedor?.id),
  }));

  return {
    compras,
    ocs: ocsPlan,
    reporte: {
      modo: "previsualizar",
      carga_inicial: opciones.carga_inicial,
      k_prima: opciones.k_prima,
      totales: { recibidas: filas.length, procesadas: nuevas + iguales + cambiadas, omitidas: omitidas.length, nuevas, iguales, cambiadas },
      compras_a_crear: comprasApi,
      // 08k: el importador ya no crea proveedores; el campo se conserva vacío para no romper clientes.
      proveedores_a_crear: [],
      proveedores_por_resolver: proveedoresPorResolver,
      lineas: lineasApi,
      omitidas,
      avisos: avisosPlanos,
      aplicadas: [],
      no_aplicadas: [],
      oc: ocsApi,
    },
  };
}

/**
 * Qué hace la columna `OC` con cada compra del archivo (§3.7). La OC nunca sirve para encontrar ni crear una compra. Por compra:
 *  - Varias OC distintas en sus filas: `oc_distinta_en_compra`, no se aplica (una OC equivocada es peor que ninguna).
 *  - Formato inválido (más de 40, o caracteres que no admite): `oc_invalida`, no se aplica.
 *  - Compra cancelada, o un COMPRADOR sobre una compra que no es su borrador (decisión 109): `oc_no_editable`; las compras NUEVAS siempre.
 *  - Igual a la guardada: `sin_cambio`. Otra compra viva del mismo proveedor ya la tiene (en la base o antes en el archivo): `oc_repetida`.
 *  - Si no: `registrada` (no tenía) o `cambiada`, con el aviso `oc_de_otro_proveedor` por cada compra viva de otro proveedor con la misma OC.
 * Vacía no cuenta (no borra nunca una OC: para quitarla, la pantalla).
 */
function evaluarOcs(
  ocsDelArchivo: ReadonlyMap<string, { valores: { fila: number; oc: string }[] }>,
  grupos: readonly GrupoCompra[],
  estado: EstadoImportacionCompras,
  opciones: OpcionesImportacion,
): { ocsApi: OcImportacionApi[]; ocsPlan: PlanOcImportar[] } {
  const ocsApi: OcImportacionApi[] = [];
  const ocsPlan: PlanOcImportar[] = [];
  const clave = (oc: string) => oc.trim().toUpperCase();
  const vivas = estado.ocs_vivas ?? [];
  /** OC (por proveedor) que una compra del archivo ya se quedó: la segunda compra del mismo proveedor con la misma OC es `oc_repetida`. */
  const tomadasEnArchivo = new Map<string, string>();
  const motivoCambio = `Importado de ${opciones.archivo_nombre && opciones.archivo_nombre.trim() !== "" ? opciones.archivo_nombre.trim() : "archivo"}`;

  for (const g of grupos) {
    const info = ocsDelArchivo.get(g.clave);
    if (!info) continue;
    if (g.existente === null && g.nuevas.length === 0) continue; // no hay compra donde ponerla
    const existente = g.existente;
    const antes = existente?.numero_oc ?? null;
    const base = { compra_clave: g.clave, proveedor: g.proveedor_txt, referencia: g.referencia_txt, compra: existente ? { id: existente.id, numero: existente.numero } : null, antes, avisos: [] as OcImportacionApi["avisos"] };
    const distintas = new Set(info.valores.map((v) => clave(v.oc)));
    const oc = info.valores[0].oc;
    if (distintas.size > 1) {
      ocsApi.push({ ...base, numero_oc: null, accion: "omitida", motivo: "oc_distinta_en_compra", detalle: `Las filas de esta compra traen OC distintas (${info.valores.map((v) => `fila ${v.fila}: ${v.oc}`).join("; ")}): no se aplica ninguna.` });
      continue;
    }
    if (!PATRON_NUMERO_OC.test(oc)) {
      ocsApi.push({ ...base, numero_oc: oc, accion: "omitida", motivo: "oc_invalida", detalle: `«${oc}» no es una OC válida (letras, números, guiones, barras, puntos y espacios; hasta 40 caracteres).` });
      continue;
    }
    const noEditable =
      (existente !== null && (existente.estado === "cancelada" || (opciones.comprador != null && !esBorradorPropio(existente, opciones.comprador.perfil_id)))) ||
      false;
    if (noEditable && existente) {
      ocsApi.push({
        ...base,
        numero_oc: oc,
        accion: "omitida",
        motivo: "oc_no_editable",
        detalle: existente.estado === "cancelada" ? `La compra ${existente.numero} está cancelada: su OC no se edita.` : `Pide a quien registró ${existente.numero} o a un planner que ponga la OC, o hazlo desde la compra.`,
      });
      continue;
    }
    if (antes !== null && clave(antes) === clave(oc)) {
      ocsApi.push({ ...base, numero_oc: oc, accion: "sin_cambio" });
      tomadasEnArchivo.set(`${g.proveedor?.id ?? claveProveedor(g.proveedor_txt)}|${clave(oc)}`, g.clave);
      continue;
    }
    const llaveProveedor = `${g.proveedor?.id ?? claveProveedor(g.proveedor_txt)}|${clave(oc)}`;
    const enBase = g.proveedor ? vivas.find((v) => v.proveedor_id === g.proveedor?.id && clave(v.numero_oc) === clave(oc) && v.compra_id !== existente?.id) : undefined;
    if (enBase) {
      ocsApi.push({ ...base, numero_oc: oc, accion: "omitida", motivo: "oc_repetida", detalle: mensajeOcRepetida(oc, enBase.compra_numero) });
      continue;
    }
    if (tomadasEnArchivo.has(llaveProveedor)) {
      ocsApi.push({ ...base, numero_oc: oc, accion: "omitida", motivo: "oc_repetida", detalle: `La OC ${oc} ya está en otra compra de este proveedor en este mismo archivo. Una OC es de una sola compra.` });
      continue;
    }
    tomadasEnArchivo.set(llaveProveedor, g.clave);
    const otros = vivas.filter((v) => clave(v.numero_oc) === clave(oc) && v.proveedor_id !== g.proveedor?.id);
    ocsApi.push({
      ...base,
      numero_oc: oc,
      accion: antes === null ? "registrada" : "cambiada",
      avisos: otros.map((v) => ({ aviso: "oc_de_otro_proveedor" as const, detalle: mensajeOcDeOtroProveedor(oc, v.compra_numero, v.proveedor_nombre) })),
    });
    ocsPlan.push({ compra_clave: g.clave, compra_id: existente?.id ?? null, numero_oc: oc, antes, motivo: motivoCambio });
  }
  return { ocsApi, ocsPlan };
}

type Ayudas = {
  nodosAlcance: Map<string, NodoAlcance>;
  rutaDe: (nodoId: string | null, equivalenciaId: string | null) => string | null;
  nombreAgrupacion: (id: string | null) => string | null;
  nombreMarca: (id: string | null) => string | null;
  /** 08k: `indiceResoluciones(opciones.resoluciones)`, armado una vez por archivo. */
  resoluciones: ReadonlyMap<string, string>;
};

function procesarFila(
  cruda: FilaImportacionCompra,
  fila: number,
  estado: EstadoImportacionCompras,
  opciones: OpcionesImportacion,
  tiposDisponibles: readonly TipoLinea[],
  ayudas: Ayudas,
): Resultado {
  const proveedorTxt = cruda.proveedor.trim();
  const referenciaTxt = cruda.referencia.trim();

  // (1) Fila de totales o vacía.
  if ([cruda.proveedor, cruda.genero, cruda.marca].some((v) => normalizarNombre(v) === "TOTAL")) return falla("fila_total");
  if (proveedorTxt === "") return falla("proveedor_requerido", "Indica el proveedor.");
  if (proveedorTxt.length > MAX_NOMBRE_PROVEEDOR) return falla("proveedor_largo", `El proveedor no puede superar ${MAX_NOMBRE_PROVEEDOR} caracteres.`);

  // (2) Cabecera: fecha, referencia y número de línea (la clave natural no existe sin ellos).
  const fecha = leerFechaCompra(cruda.fecha_compra);
  if (fecha === null) return falla("fecha_requerida", "La fecha de compra es obligatoria (aaaa-mm-dd).");
  if (fecha === "invalida") return falla("fecha_invalida", `«${cruda.fecha_compra.trim()}» no es una fecha válida (aaaa-mm-dd).`);
  if (referenciaTxt === "") return falla("referencia_requerida", "La referencia es obligatoria: agrupa las líneas de una compra.");
  if (referenciaTxt.length > MAX_REFERENCIA) return falla("referencia_larga", `La referencia no puede superar ${MAX_REFERENCIA} caracteres.`);
  const ordinal = leerEntero(cruda.linea_ordinal);
  if (ordinal === null || ordinal < 1) {
    return falla("linea_requerida", cruda.linea_ordinal.trim() === "" ? "El número de línea es obligatorio." : `«${cruda.linea_ordinal.trim()}» no es un número de línea válido (entero desde 1).`);
  }
  const moneda = leerMoneda(cruda.moneda);
  if (moneda === "invalida") return falla("moneda_invalida", `«${cruda.moneda.trim()}» no es una moneda válida (PEN o USD).`);

  // (3) Tipo.
  const tipo = leerTipo(cruda.tipo);
  if (tipo === "invalido") return falla("tipo_invalido", `«${cruda.tipo.trim()}» no es un tipo válido (ESPECIFICA, UNA_MARCA o VARIAS_MARCAS).`);
  if (!tiposDisponibles.includes(tipo) || tipo === "barrer_mezcla") return falla("tipo_no_disponible", TEXTOS.tipo_no_disponible);

  // (4) Marca o agrupación.
  const marcaTxt = normalizarNombre(cruda.marca);
  const agrupTxt = normalizarNombre(cruda.agrupacion_marca);
  if (marcaTxt !== "" && agrupTxt !== "") return falla("marca_y_agrupacion", TEXTOS.marca_y_agrupacion);

  let unidadMarca: MarcaCompra | null = null;
  let miembroResuelto = false;
  let agrupacionId: string | null = null;

  if (tipo === "barrer_marca") {
    if (marcaTxt === "") return falla("sin_marca_ni_agrupacion", "Un lote de una marca necesita la columna MARCA.");
    if (agrupTxt !== "") return falla("marca_y_agrupacion", "Un lote de una marca no lleva agrupación.");
    if ([cruda.genero, cruda.mundo, cruda.linea, cruda.equivalencia].some((v) => v.trim() !== "")) {
      return falla("tipo_invalido", "Un lote de una marca no lleva género, mundo, línea ni equivalencia: usa ALCANCE o el tipo ESPECIFICA.");
    }
  } else {
    if (marcaTxt === "" && agrupTxt === "") return falla("sin_marca_ni_agrupacion", "Indica la marca o la agrupación de marcas.");
  }

  if (marcaTxt !== "") {
    const codigo = aCodigo(cruda.marca);
    const marca =
      estado.marcas.find((m) => normalizarNombre(m.nombre) === marcaTxt) ?? (codigo ? estado.marcas.find((m) => m.codigo !== null && m.codigo.toUpperCase() === codigo) : undefined);
    if (!marca) return falla("marca_desconocida", marcaTxt);
    if (!marca.activo) return falla("marca_inactiva", marca.nombre);
    const u = resolverUnidadDeMarca(marca, estado.marcas);
    unidadMarca = u.unidad;
    miembroResuelto = u.miembro_resuelto;
  } else if (agrupTxt !== "") {
    const a = buscarEnCatalogo(estado.agrupaciones, agrupTxt);
    if (!a) return falla("agrupacion_desconocida", agrupTxt);
    if (!a.activo) return falla("agrupacion_desconocida", `${a.nombre} está desactivada.`);
    agrupacionId = a.id;
  }

  // (5) GML y equivalencia (específica) o alcance (lote).
  let nodoId: string | null = null;
  let equivalenciaId: string | null = null;
  let alcance: AlcanceLinea = null;

  if (tipo === "especifica") {
    if ([cruda.genero, cruda.mundo, cruda.linea].every((v) => v.trim() === "")) return falla("gml_requerido", "Indica el género, el mundo y la línea.");
    const resuelto = resolverGml(cruda, estado);
    if (!resuelto.ok) return falla(resuelto.motivo, resuelto.detalle);
    nodoId = resuelto.nodo.id;
    const nodo = estado.nodos.find((n) => n.id === nodoId);
    const esGmle = nodo?.nivel_planificacion === "GMLE";
    const eqEscrita = cruda.equivalencia;

    if (esEquivalenciaGenerica(eqEscrita)) {
      if (esGmle) {
        const generica = estado.equivalencias.find((e) => e.genero_mundo_linea_id === nodoId && e.es_generica && e.activo);
        if (!generica) return falla("equivalencia_desconocida", `${resuelto.linea.nombre} se planifica por equivalencia: indica cuál.`);
        equivalenciaId = generica.id;
      }
    } else {
      const nombreEq = esEquivalenciaIgualALinea(eqEscrita) ? resuelto.linea.nombre : eqEscrita;
      const delNodo = estado.equivalencias.filter((e) => e.genero_mundo_linea_id === nodoId);
      const hallada = buscarEnCatalogo(delNodo, nombreEq);
      if (!esGmle) return falla("equivalencia_requiere_gmle", `${resuelto.linea.nombre} se planifica como GML: no lleva equivalencia.`);
      if (hallada) {
        if (!hallada.activo) return falla("equivalencia_desconocida", `${hallada.nombre} está desactivada.`);
        equivalenciaId = hallada.id;
      } else if (buscarEnCatalogo(estado.equivalencias, nombreEq)) {
        return falla("equivalencia_de_otro_nodo", `«${normalizarNombre(nombreEq)}» es de otro nodo.`);
      } else {
        return falla("equivalencia_desconocida", normalizarNombre(nombreEq));
      }
    }
    if (cruda.alcance.trim() !== "") return falla("alcance_invalido", "El alcance solo se usa en los lotes de una marca.");
  } else {
    const leido = leerAlcance(cruda.alcance, estado);
    if (leido.ok === false) return falla("alcance_invalido", leido.detalle);
    alcance = leido.alcance;
  }

  // (6) Tallas, unidades y costo.
  const tallas = leerTallas(cruda.tallas);
  if (tallas === "invalida") return falla("tallas_invalida", `«${cruda.tallas.trim()}» no es válido (centrales, extremas o ambas).`);
  const unidades = leerEntero(cruda.unidades);
  if (unidades === null || unidades < 1 || unidades > MAX_UNIDADES_LINEA) {
    return falla("unidades_invalida", cruda.unidades.trim() === "" ? "Indica las unidades." : `«${cruda.unidades.trim()}» no es una cantidad válida (entero mayor que cero).`);
  }
  const costo = leerCosto(cruda.costo_unitario);
  if (costo === "invalido") return falla("costo_invalido", `«${cruda.costo_unitario.trim()}» no es un costo válido.`);

  // (7) Entregas: ENTREGAS manda sobre LLEGADA.
  let entregas: { periodo: Mes; unidades: number }[];
  if (cruda.entregas.trim() !== "") {
    const e = leerEntregas(cruda.entregas);
    if (!e.ok) return falla("entregas_invalidas", e.detalle);
    entregas = e.entregas;
  } else {
    if (cruda.llegada.trim() === "") return falla("llegada_invalida", "Indica LLEGADA (aaaa-mm) o ENTREGAS (aaaa-mm:unidades;…).");
    const mes = leerMes(cruda.llegada);
    if (!mes) return falla("llegada_invalida", `«${cruda.llegada.trim()}» no es un mes válido (aaaa-mm).`);
    entregas = [{ periodo: mes, unidades }];
  }
  const sumaEntregas = entregas.reduce((a, e) => a + e.unidades, 0);
  if (sumaEntregas !== unidades) return falla("entregas_invalidas", `Las entregas suman ${sumaEntregas} y la línea es de ${unidades}.`);

  // (8) Recibidas.
  let recibidas = 0;
  if (cruda.recibidas.trim() !== "") {
    const r = leerEntero(cruda.recibidas);
    if (r === null) return falla("recibidas_invalida", `«${cruda.recibidas.trim()}» no es una cantidad válida.`);
    if (r > unidades) return falla("recibidas_invalida", `Se declararon ${r} recibidas y la línea es de ${unidades}.`);
    if (r > 0 && !opciones.carga_inicial) return falla("recibidas_invalida", "RECIBIDAS solo se usa en la carga inicial de compras ya hechas.");
    recibidas = r;
  }

  // (9) Destino.
  const destino = leerDestino(cruda.destino, estado);
  if (destino.ok === false) return falla("destino_desconocido", destino.detalle);

  // (10) Reparto de un lote (UNA_MARCA).
  let repartos: FilaRepartoGuardar[] = [];
  if (tipo === "barrer_marca" && unidadMarca) {
    if (!admiteLote(unidadMarca)) {
      return falla("modalidad_no_barrer", `${unidadMarca.nombre} no se compra al barrer: registra la compra con su género, mundo y línea.`);
    }
    const vigente = estado.repartos.find((r) => r.marca_id === unidadMarca?.id) ?? null;
    const resultado = repartirLinea({ marca_id: unidadMarca.id, alcance }, entregas, vigente, ayudas.nodosAlcance);
    if (resultado.ok === false) return falla(resultado.motivo, resultado.detalle);
    repartos = resultado.por_entrega.flatMap((p) => p.filas);
  }

  // (11) Reglas de línea (regla 15): coherencia entre campos y catálogos.
  const marcaId = unidadMarca?.id ?? null;
  const rechazo = motivoRechazoLinea(
    {
      tipo,
      genero_mundo_linea_id: nodoId,
      equivalencia_id: equivalenciaId,
      marca_id: marcaId,
      agrupacion_marca_id: agrupacionId,
      unidades,
      destino: destino.destino,
      tienda_id: destino.tienda_id,
      entregas,
    },
    estado,
    tiposDisponibles,
  );
  if (rechazo) return falla(rechazo.motivo === "tienda_requerida" ? "destino_desconocido" : rechazo.motivo, rechazo.detalle);

  // (12) Avisos.
  const avisos: { aviso: AvisoImportacionCompra; detalle?: string }[] = [];
  if (miembroResuelto && unidadMarca) avisos.push({ aviso: "miembro_resuelto", detalle: `${normalizarNombre(cruda.marca)} cuenta como ${unidadMarca.nombre}.` });

  const kPrima = opciones.k_prima;
  let recepcion: DatosFila["recepcion"] = null;
  if (recibidas > 0) {
    const pasadas = kPrima ? entregas.filter((e) => e.periodo <= kPrima) : [];
    const mes = pasadas.length > 0 ? pasadas[pasadas.length - 1].periodo : (kPrima ?? entregas[entregas.length - 1].periodo);
    recepcion = { periodo: mes, unidades: recibidas, fecha: ultimoDiaDelMes(mes) };
  }
  if (kPrima) {
    const pend = pendientesPorEntrega(
      { unidades, unidades_canceladas: 0 },
      entregas.map((e) => ({ id: e.periodo, periodo: e.periodo, unidades: e.unidades })),
      recepcion ? [{ id: "recibidas", recibida_periodo: recepcion.periodo, unidades: recepcion.unidades }] : [],
    );
    const vencidas = pend.entregas.filter((e) => esEntregaVencida(e, kPrima));
    if (vencidas.length > 0) {
      avisos.push({
        aviso: "entrega_pasada",
        detalle: vencidas.map((e) => `${e.periodo}: faltan ${e.pendiente} u`).join("; ") + `. Es de un mes ya cargado: al confirmar quedará en Por cerrar.`,
      });
    }
  }
  if (destino.destino === "intercompany_directo" && marcaId) {
    const mes = entregas[0].periodo;
    const gmls = tipo === "barrer_marca" ? [...new Set(repartos.map((r) => r.genero_mundo_linea_id))] : nodoId ? [nodoId] : [];
    const equivalencias = tipo === "barrer_marca" ? null : equivalenciaId;
    const conRegla = gmls.some((g) => reglaIntercompany(estado.reglas, marcaId, g, equivalencias, mes) !== null);
    avisos.push({ aviso: conRegla ? "directo_con_regla" : "directo_sin_regla" });
  }

  // (13) Contenido, clave y huella.
  const alcanceIds = {
    generos: [...(alcance?.generos ?? [])],
    mundos: [...(alcance?.mundos ?? [])],
    lineas: [...(alcance?.lineas ?? [])],
  };
  const nota = cruda.nota.trim() === "" ? null : cruda.nota.trim().slice(0, MAX_NOTA_LINEA);
  const contenido: ContenidoLinea = normalizarContenido({
    tipo,
    genero_mundo_linea_id: nodoId,
    equivalencia_id: equivalenciaId,
    marca_id: marcaId,
    agrupacion_marca_id: agrupacionId,
    tallas,
    unidades,
    costo_unitario: costo,
    destino: destino.destino,
    tienda_id: destino.tienda_id,
    alcance: alcanceIds,
    entregas,
    recibidas,
    nota,
    moneda,
    fecha_compra: fecha,
  });

  // (14) Proveedor (08k, §3.4, paso 1): la resolución manda; si no, el nombre exacto. Con resolución, las claves se arman con el nombre del
  // proveedor ELEGIDO (claves canónicas, R22): reimportar después el archivo corregido da `igual`, no líneas duplicadas. Una resolución que
  // ya no vale se ignora aquí: la omisión `resolucion_invalida` se decide después de clasificar, solo para filas `nueva` sin proveedor.
  const deFila = proveedorDeFila(proveedorTxt, estado.proveedores, ayudas.resoluciones);
  const proveedor = deFila.proveedor;
  const nombreClave = deFila.tipo === "resuelto" ? deFila.proveedor.nombre : proveedorTxt;
  const agrupacionVisible = agrupacionId ?? unidadMarca?.agrupacion_marca_id ?? null;

  return {
    ok: true,
    datos: {
      fila,
      compra_clave: claveCompraImportacion({ proveedor: nombreClave, referencia: referenciaTxt }),
      clave: claveImportacion({ proveedor: nombreClave, referencia: referenciaTxt, linea_ordinal: ordinal }),
      proveedor_txt: proveedorTxt,
      referencia_txt: referenciaTxt,
      ordinal,
      fecha_compra: fecha,
      moneda,
      contenido,
      huella: huellaContenido(contenido),
      ruta: tipo === "especifica" ? ayudas.rutaDe(nodoId, equivalenciaId) : null,
      marca: unidadMarca?.nombre ?? null,
      agrupacion_marca: ayudas.nombreAgrupacion(agrupacionVisible),
      recepcion,
      repartos,
      avisos,
      proveedor,
      resolucion_invalida: deFila.tipo === "resolucion_invalida" && proveedor === null,
      nota,
      oc: (cruda.oc ?? "").trim(),
    },
  };
}

type DestinoLeido = { ok: true; destino: DestinoCompra; tienda_id: string | null } | { ok: false; detalle: string };

function leerDestino(texto: string, estado: EstadoImportacionCompras): DestinoLeido {
  const t = normalizarNombre(texto);
  if (t === "" || t === "CD") return { ok: true, destino: "cd", tienda_id: null };
  if (t === "DIRECTO" || t === "INTERCOMPANY DIRECTO" || t === "INTERCOMPANY_DIRECTO") return { ok: true, destino: "intercompany_directo", tienda_id: null };
  const codigo = aCodigo(texto);
  const tienda = estado.tiendas.find((x) => x.codigo.toUpperCase() === t || x.codigo.toUpperCase() === codigo);
  if (!tienda) return { ok: false, detalle: `«${t}» no es CD, DIRECTO ni el código de una tienda.` };
  if (!tienda.activo) return { ok: false, detalle: `La tienda ${tienda.codigo} está desactivada.` };
  if (tienda.tipo !== "Tienda") return { ok: false, detalle: `${tienda.codigo} es un centro de distribución: usa CD.` };
  return { ok: true, destino: "tienda", tienda_id: tienda.id };
}

type AlcanceLeido =
  | { ok: true; alcance: { generos: string[]; mundos: string[]; lineas: string[] } }
  | { ok: false; detalle: string };

/** `HOMBRE;URBANO,CASUAL;DENIM`: géneros; mundos; líneas (cada lista separada por comas, por nombre o código). Vacío = todo. */
function leerAlcance(texto: string, estado: EstadoImportacionCompras): AlcanceLeido {
  const vacio = { generos: [], mundos: [], lineas: [] };
  if (texto.trim() === "") return { ok: true, alcance: vacio };
  const segmentos = texto.split(";");
  if (segmentos.length > 3) return { ok: false, detalle: "El alcance tiene la forma GENEROS;MUNDOS;LINEAS (hasta tres partes)." };
  const catalogos = [
    { nombre: "género", cat: estado.generos },
    { nombre: "mundo", cat: estado.mundos },
    { nombre: "línea", cat: estado.lineas },
  ];
  const listas: string[][] = [[], [], []];
  for (let i = 0; i < segmentos.length; i++) {
    const valores = segmentos[i]
      .split(",")
      .map((v) => v.trim())
      .filter((v) => v !== "");
    for (const v of valores) {
      const { nombre, cat } = catalogos[i];
      const hallado = resolverCatalogo(cat, v);
      if (!hallado) {
        return { ok: false, detalle: buscarEnCatalogo(cat, v) ? `El ${nombre} «${normalizarNombre(v)}» está desactivado.` : `«${normalizarNombre(v)}» no es un ${nombre} conocido.` };
      }
      if (!listas[i].includes(hallado.id)) listas[i].push(hallado.id);
    }
  }
  return { ok: true, alcance: { generos: listas[0], mundos: listas[1], lineas: listas[2] } };
}

// ─── Plan → argumentos de la función SQL ───

function payloadLinea(d: DatosFila): PayloadLineaImportar {
  const c = d.contenido;
  const alcance: PayloadLineaImportar["alcance"] = {};
  if (c.alcance.generos.length > 0) alcance.generos = c.alcance.generos;
  if (c.alcance.mundos.length > 0) alcance.mundos = c.alcance.mundos;
  if (c.alcance.lineas.length > 0) alcance.lineas = c.alcance.lineas;
  return {
    clave_importacion: d.clave,
    huella_importacion: d.huella,
    tipo: c.tipo,
    genero_mundo_linea_id: c.genero_mundo_linea_id,
    equivalencia_id: c.equivalencia_id,
    marca_id: c.marca_id,
    agrupacion_marca_id: c.agrupacion_marca_id,
    tallas: c.tallas,
    unidades: c.unidades,
    costo_unitario: c.costo_unitario,
    destino: c.destino,
    tienda_id: c.tienda_id,
    alcance,
    nota: c.nota,
    avisos: d.avisos.map((a) => a.aviso),
    entregas: c.entregas.map((e) => ({ periodo: primerDiaDelMes(e.periodo), unidades: e.unidades, origen: "importada" as const })),
    repartos: d.repartos.map((r) => ({ ...r, entrega_periodo: primerDiaDelMes(r.entrega_periodo) })),
    recepciones: d.recepcion
      ? [{ recibida_periodo: primerDiaDelMes(d.recepcion.periodo), unidades: d.recepcion.unidades, fecha_recepcion: d.recepcion.fecha, nota: null }]
      : [],
  };
}

/** `p_compra` de `importar_compra` para una compra del plan. */
export function payloadImportarCompra(plan: PlanCompraImportar): PayloadImportarCompra {
  return {
    // 08k: nunca `proveedor_nombre` (la función conserva su capacidad de crear, pero el servicio ya no la usa).
    proveedor_id: plan.proveedor_id,
    referencia: plan.referencia,
    fecha_compra: plan.fecha_compra,
    moneda: plan.moneda,
    nota: null,
    origen: plan.origen,
    estado: plan.estado,
    ...(plan.motivo ? { motivo: plan.motivo } : {}),
    lineas: plan.lineas.map((l) => l.linea),
  };
}

/** `rpc("importar_compra", args)`. */
export function argsImportarCompra(plan: PlanCompraImportar, actor: ActorImportarCompra): { p_compra: PayloadImportarCompra; p_actor: ActorImportarCompra } {
  return { p_compra: payloadImportarCompra(plan), p_actor: actor };
}

/** Agrega un aviso a una línea del reporte y del plan (lo usa el servicio para `exceso`, que se calcula con el flujo). */
export function agregarAviso(
  resultado: ResultadoPrevisualizacion,
  fila: number,
  aviso: AvisoImportacionCompra,
  detalle?: string,
): ResultadoPrevisualizacion {
  const compras = resultado.compras.map((c) => ({
    ...c,
    lineas: c.lineas.map((l) => (l.fila === fila && !l.linea.avisos.includes(aviso) ? { ...l, linea: { ...l.linea, avisos: [...l.linea.avisos, aviso] } } : l)),
  }));
  const lineas = resultado.reporte.lineas.map((l) => (l.fila === fila && !l.avisos.includes(aviso) ? { ...l, avisos: [...l.avisos, aviso] } : l));
  return {
    compras,
    ocs: resultado.ocs,
    reporte: { ...resultado.reporte, lineas, avisos: [...resultado.reporte.avisos, { fila, aviso, ...(detalle === undefined ? {} : { detalle }) }] },
  };
}

// ─── Columnas VIAJE, EMBARQUE y PAQUETE (ficha 08b, §3.9): filas que se quitan del plan ───

/** Una fila que las columnas de agrupador omiten: no se manda a `importar_compra`. */
export type OmisionDeFila = { fila: number; motivo: MotivoOmisionCompra; detalle?: string };

/**
 * Quita del plan las filas que las columnas `VIAJE`, `EMBARQUE` y `PAQUETE` omiten (código desconocido, viaje cancelado, llegada
 * distinta del embarque…; §3.9, punto 3) y las pasa a `omitidas` del reporte, con el mismo proveedor, referencia y línea. Una fila
 * `nueva` sale del plan y de las cuentas de nuevas y procesadas, y su compra desaparece si se queda sin líneas nuevas; una `igual` no
 * está en el plan (solo se anota la omisión). Los avisos de las filas omitidas se descartan. No toca nada más: el resto del reporte queda
 * como lo calculó `previsualizarImportacionCompras`.
 */
export function omitirFilasDelPlan(resultado: ResultadoPrevisualizacion, omisiones: readonly OmisionDeFila[]): ResultadoPrevisualizacion {
  if (omisiones.length === 0) return resultado;
  const porFila = new Map(omisiones.map((o) => [o.fila, o]));
  const rep = resultado.reporte;

  const omitidas: FilaOmitidaCompra[] = [];
  const quitadasNuevas = new Set<number>();
  const menosPorCompra = new Map<string, number>();
  for (const l of rep.lineas) {
    const o = porFila.get(l.fila);
    if (!o) continue;
    const compra = rep.compras_a_crear.find((c) => c.clave === l.compra_clave);
    const plan = resultado.compras.find((c) => c.clave === l.compra_clave);
    omitidas.push({
      fila: l.fila,
      motivo: o.motivo,
      ...(o.detalle === undefined ? {} : { detalle: o.detalle }),
      proveedor: compra?.proveedor ?? plan?.proveedor ?? "",
      referencia: compra?.referencia ?? plan?.referencia ?? "",
      linea_ordinal: String(l.linea_ordinal),
    });
    if (l.clasificacion === "nueva") {
      quitadasNuevas.add(l.fila);
      menosPorCompra.set(l.compra_clave, (menosPorCompra.get(l.compra_clave) ?? 0) + 1);
    }
  }

  const compras = resultado.compras
    .map((c) => ({ ...c, lineas: c.lineas.filter((l) => !quitadasNuevas.has(l.fila)) }))
    .filter((c) => c.lineas.length > 0);
  const quedan = new Set(compras.map((c) => c.clave));
  const comprasApi = rep.compras_a_crear
    .filter((c) => quedan.has(c.clave))
    .map((c) => {
      const menos = menosPorCompra.get(c.clave) ?? 0;
      return menos === 0 ? c : { ...c, lineas: c.lineas - menos, lineas_nuevas: c.lineas_nuevas - menos };
    });

  const n = quitadasNuevas.size;
  // Una compra que este archivo iba a crear y que se quedó sin líneas nuevas no existe: su OC tampoco se aplica ni se reporta.
  const existeLaCompra = (o: { compra_id?: string | null; compra?: { id: string } | null; compra_clave: string }) => (o.compra_id ?? o.compra?.id ?? null) !== null || quedan.has(o.compra_clave);
  return {
    compras,
    ocs: resultado.ocs.filter(existeLaCompra),
    reporte: {
      ...rep,
      ...(rep.oc === undefined ? {} : { oc: rep.oc.filter(existeLaCompra) }),
      totales: { ...rep.totales, omitidas: rep.totales.omitidas + omitidas.length, nuevas: rep.totales.nuevas - n, procesadas: rep.totales.procesadas - n },
      compras_a_crear: comprasApi,
      // 08k: siempre vacío (el importador ya no crea proveedores); `proveedores_por_resolver` no cambia (sus filas ya estaban omitidas).
      proveedores_a_crear: [],
      lineas: rep.lineas.filter((l) => !quitadasNuevas.has(l.fila)),
      omitidas: [...rep.omitidas, ...omitidas].sort((a, b) => a.fila - b.fila),
      avisos: rep.avisos.filter((a) => !quitadasNuevas.has(a.fila)),
    },
  };
}

// ─── Resultado de aplicar ───

/** Lo que respondió `editar_oc_compra` (ya interpretado) para una compra del plan de OC. */
export type ResultadoAplicacionOc =
  | { compra_clave: string; ok: true; sin_cambios: boolean; avisos: OcImportacionApi["avisos"] }
  | { compra_clave: string; ok: false; motivo: MotivoOcImportacion; detalle: string };

/**
 * `reporte.oc` de `aplicar`: parte del de la previsualización y lo corrige con lo que pasó. Una OC del plan que `editar_oc_compra` aceptó
 * conserva su acción (`registrada` o `cambiada`; `sin_cambios` pasa a `sin_cambio`) con los avisos que dio la función; una que rechazó
 * (o que no llegó a aplicarse) queda `omitida` con su motivo. La compra recién creada trae ahora su número. `compras` mapea la clave de
 * cada compra creada o existente tocada por este archivo a su id y número.
 */
export function reporteOcAplicada(
  oc: readonly OcImportacionApi[] | undefined,
  plan: readonly PlanOcImportar[],
  respuestas: readonly ResultadoAplicacionOc[],
  compras: ReadonlyMap<string, { id: string; numero: string }>,
): OcImportacionApi[] | undefined {
  if (oc === undefined) return undefined;
  const enPlan = new Set(plan.map((p) => p.compra_clave));
  return oc.map((o) => {
    const compra = o.compra ?? compras.get(o.compra_clave) ?? null;
    if (!enPlan.has(o.compra_clave)) return { ...o, compra };
    const r = respuestas.find((x) => x.compra_clave === o.compra_clave);
    if (!r) return { ...o, compra, accion: "omitida", motivo: "oc_no_aplicada", detalle: "La OC no se aplicó: reimporta el archivo para completarla." };
    if (!r.ok) return { ...o, compra, accion: "omitida", motivo: r.motivo, detalle: r.detalle };
    return { ...o, compra, accion: r.sin_cambios ? "sin_cambio" : o.accion, avisos: r.avisos };
  });
}

export type ResultadoAplicacionCompra =
  | { clave: string; ok: true; compra_id: string; numero: string }
  | { clave: string; ok: false; motivo: MotivoFuncionCompra | "saldo_cerrado" | "compra_no_borrador" | "compra_con_oc" | "compra_en_aprobacion" | "error"; mensaje: string };

/**
 * Pasa el reporte a `modo = "aplicar"` con lo que respondió cada `importar_compra`: `aplicadas` (con el número de compra y las
 * líneas enviadas) y `no_aplicadas` (con el motivo). Una compra sin resultado se cuenta como no aplicada (`error`).
 */
export function reporteAplicado(
  resultado: ResultadoPrevisualizacion,
  respuestas: readonly ResultadoAplicacionCompra[],
): ReporteImportacionComprasApi {
  const aplicadas: AplicadaImportacionApi[] = [];
  const noAplicadas: NoAplicadaImportacionApi[] = [];
  for (const c of resultado.compras) {
    const r = respuestas.find((x) => x.clave === c.clave);
    if (r?.ok) aplicadas.push({ clave: c.clave, compra_id: r.compra_id, numero: r.numero, lineas: c.lineas.length });
    else {
      noAplicadas.push({
        clave: c.clave,
        proveedor: c.proveedor,
        referencia: c.referencia,
        motivo: r && !r.ok ? r.motivo : "error",
        mensaje: r && !r.ok ? r.mensaje : "La compra no se aplicó.",
      });
    }
  }
  return { ...resultado.reporte, modo: "aplicar", aplicadas, no_aplicadas: noAplicadas };
}
