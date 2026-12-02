import { formatearDecimal } from "@/lib/formato";
import { cobertura } from "@/lib/mesa/stock";
import type { AgrupacionLaminaApi, EstadoLogistico, GrupoPantalla, LaminaDetalleApi, LineaLlegadaApi } from "@/lib/mesa/tipos-api";
import { mesCorto, RUTA_API_MESA, SIN_DATO } from "./vista";

/**
 * Vista pura del stock y las llegadas de la lámina (ficha 07j §4.4.5, §4.4.6 y §5.6; E1b): textos de las columnas, cobertura en vivo, las filas de
 * la ventana flotante de «por llegar» (su total es la cifra de la celda, R18), dónde se abre la ventana y la ruta del Excel. Sin React ni red.
 * Ningún texto fija años: `{Y}` y `{Y+1}` salen de los datos.
 */

export type TramoLlegadas = "dic" | "siguiente";

export const ETIQUETA_ESTADO_LOGISTICO: Record<EstadoLogistico, string> = {
  almacen_sin_ingresar: "En almacén, sin ingresar",
  aduana: "Aduana",
  transito: "En tránsito",
  por_embarcar: "Por embarcar",
  estimado: "Estimado (borrador)",
};

export const TEXTO_AVISO_INFANTIL = "Las compras infantiles aún no tienen subgénero en Vector2: no aparecen llegadas.";
/** Texto corto en las celdas de llegadas con el aviso infantil (no ceros). */
export const TEXTO_CELDA_INFANTIL = "sin subgénero";
export const TEXTO_SIN_STOCK = "No se pudo leer el stock publicado: stock hoy, llegadas y cobertura salen «—».";

/** Títulos de las cuatro columnas de stock de la tabla de agrupaciones (§4.4.5). */
export function titulosStock(anio: number): { stock: string; dic: string; siguiente: string; cobertura: string } {
  return { stock: "Stock hoy (est.)", dic: `Por llegar a dic ${anio}`, siguiente: `Por llegar ${anio + 1} en adelante`, cobertura: `Cobertura (meses de venta ${anio + 1})` };
}

/** Cobertura con un decimal; `"inf"` es «∞» y `null` es «—». */
export function textoCobertura(c: number | "inf" | null | undefined): string {
  if (c === "inf") return "∞";
  if (c === null || c === undefined || !Number.isFinite(c)) return SIN_DATO;
  return formatearDecimal(c, 1);
}

/**
 * Cobertura con las unidades de `Y+1` que hay en pantalla (al editar el mix cambian las u y con ellas la cobertura, §4.4.3: todo se recalcula en el
 * navegador). Con el stock sin leer o el aviso infantil (llegadas `null`), la del servidor (`null`). Misma fórmula que el servidor (`stock.ts`).
 */
export function coberturaViva(a: Pick<AgrupacionLaminaApi, "stock_hoy" | "llegadas_dic" | "llegadas_siguiente" | "cobertura">, unidadesSiguiente: number): number | "inf" | null {
  if (a.stock_hoy === null || a.llegadas_dic === null || a.llegadas_siguiente === null) return a.cobertura;
  return cobertura(a.stock_hoy, a.llegadas_dic + a.llegadas_siguiente, unidadesSiguiente);
}

/** Lo mismo para la fila Total, con los totales de la lámina. */
export function coberturaTotalViva(t: NonNullable<LaminaDetalleApi["stock"]>["total"], unidadesSiguiente: number): number | "inf" | null {
  if (t.llegadas_dic === null || t.llegadas_siguiente === null) return t.cobertura;
  return cobertura(t.stock_hoy, t.llegadas_dic + t.llegadas_siguiente, unidadesSiguiente);
}

// ─── Ventana flotante (§4.4.6) ───

export type FilaVentana = {
  clave: string;
  /** «nov-26»; los pasados llevan `porIngresar`. */
  llega: string;
  porIngresar: boolean;
  /** «C-0012 · OC 4410» (o solo la compra). */
  compra: string;
  embarque: string;
  marca: string;
  gml: string;
  /** Solo en la ventana de la fila Total. */
  agrupacion: string | null;
  estado: string;
  unidades: number;
};

export type Ventana = { titulo: string; filas: FilaVentana[]; total: number };

const textoCompra = (l: Pick<LineaLlegadaApi, "compra_numero" | "numero_oc">): string => (l.numero_oc ? `${l.compra_numero} · OC ${l.numero_oc}` : l.compra_numero);

function fila(l: LineaLlegadaApi, i: number, agrupacion: string | null, prefijo: string): FilaVentana {
  return {
    clave: `${prefijo}-${i}`,
    llega: mesCorto(l.periodo),
    porIngresar: l.por_ingresar,
    compra: textoCompra(l),
    embarque: l.embarque ?? SIN_DATO,
    marca: l.marca ?? SIN_DATO,
    gml: l.gml ?? SIN_DATO,
    agrupacion,
    estado: ETIQUETA_ESTADO_LOGISTICO[l.estado] ?? l.estado,
    unidades: l.unidades,
  };
}

export const tituloVentana = (tramo: TramoLlegadas, anio: number, nombre: string): string =>
  `${tramo === "dic" ? `Por llegar a dic ${anio}` : `Por llegar ${anio + 1} en adelante`} · ${nombre}`;

/** La ventana de una agrupación: sus líneas del tramo en el orden del servidor y su total (= la cifra de la celda, R18). `null` sin detalle. */
export function ventanaAgrupacion(a: Pick<AgrupacionLaminaApi, "agrupacion_marca_id" | "nombre" | "detalle">, tramo: TramoLlegadas, anio: number): Ventana | null {
  if (!a.detalle) return null;
  const filas = a.detalle[tramo].map((l, i) => fila(l, i, null, `${a.agrupacion_marca_id}-${tramo}`));
  return { titulo: tituloVentana(tramo, anio, a.nombre), filas, total: filas.reduce((s, f) => s + f.unidades, 0) };
}

/** La ventana de la fila Total: las líneas de todas las agrupaciones, con su agrupación. `null` si ninguna trae detalle. */
export function ventanaTotal(agrupaciones: readonly Pick<AgrupacionLaminaApi, "agrupacion_marca_id" | "nombre" | "detalle">[], tramo: TramoLlegadas, anio: number): Ventana | null {
  if (!agrupaciones.some((a) => a.detalle)) return null;
  const filas = agrupaciones.flatMap((a) => (a.detalle ? a.detalle[tramo].map((l, i) => fila(l, i, a.nombre, `${a.agrupacion_marca_id}-${tramo}`)) : []));
  return { titulo: tituloVentana(tramo, anio, "todas las agrupaciones"), filas, total: filas.reduce((s, f) => s + f.unidades, 0) };
}

/**
 * Dónde se abre la vista previa (posición fija en la pantalla, para que el `overflow` de la tabla no la recorte): debajo de la cifra y alineada a su
 * borde derecho; si no cabe debajo, encima; nunca fuera de la pantalla (margen de 8 px).
 */
export function posicionVentana(
  celda: { top: number; bottom: number; right: number },
  pantalla: { ancho: number; alto: number },
  panel: { ancho: number; alto: number }
): { top: number; left: number; ancho: number } {
  const M = 8;
  const ancho = Math.min(panel.ancho, Math.max(0, pantalla.ancho - 2 * M));
  const left = Math.max(M, Math.min(celda.right - ancho, pantalla.ancho - ancho - M));
  const abajo = celda.bottom + 4;
  const top = abajo + panel.alto <= pantalla.alto - M ? abajo : Math.max(M, celda.top - 4 - panel.alto);
  return { top, left, ancho };
}

// ─── Excel (§8) ───

export function urlExportar(f: { anio: number | null; grupo: GrupoPantalla | null; proyeccion: string | null }): string {
  const q = new URLSearchParams();
  if (f.anio !== null) q.set("anio", String(f.anio));
  if (f.grupo) q.set("grupo", f.grupo);
  if (f.proyeccion) q.set("proyeccion", f.proyeccion);
  const s = q.toString();
  return `${RUTA_API_MESA}/exportar${s ? `?${s}` : ""}`;
}
