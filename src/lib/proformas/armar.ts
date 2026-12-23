import type { IndiceNodos } from "@/lib/arbol/nivel/indice";
import { etapaDeCompra } from "@/lib/compras/etapas";
import { fundirEntregas } from "@/lib/compras/reglas";
import { ESTADOS_COMPRA, TALLAS_COMPRA, TIPOS_LINEA, type EstadoCompra, type Moneda } from "@/lib/compras/tipos";
import { urlMiniatura } from "@/lib/fotos/rutas";
import type { Tables } from "@/lib/supabase/database.types";
import { compararFilas } from "./agregar";
import type { CompraProformaApi, EntregaProformaApi, FilaProformaApi } from "./tipos-api";

/**
 * De las filas de la base a `FilaProformaApi` (ficha 08q §4.1; R-1, R-3, R-5, R-6 y R-8). Puro. Los tipos de entrada son, columna por columna,
 * lo que `consultas.ts` pide: ni notas, ni contactos, ni identificación, ni formas de pago.
 */

export type CompraLeida = Pick<
  Tables<"compras">,
  "id" | "numero" | "numero_oc" | "referencia" | "fecha_compra" | "estado" | "etapa" | "confirmada_at" | "origen" | "moneda" | "proveedor_id" | "viaje_id"
>;
export type LineaLeida = Pick<
  Tables<"compra_lineas">,
  | "id"
  | "compra_id"
  | "tipo"
  | "genero_mundo_linea_id"
  | "equivalencia_id"
  | "marca_id"
  | "agrupacion_marca_id"
  | "tallas"
  | "unidades"
  | "unidades_canceladas"
  | "costo_unitario"
  | "descripcion"
  | "modelo"
>;
export type EntregaLeida = Pick<Tables<"compra_linea_entregas">, "id" | "linea_id" | "periodo" | "unidades">;
export type FotoLeida = Pick<Tables<"compra_linea_fotos">, "id" | "linea_id" | "created_at">;
export type ProveedorLeido = Pick<Tables<"proveedores">, "id" | "nombre" | "pais">;
export type ViajeLeido = Pick<Tables<"compra_viajes">, "id" | "codigo" | "nombre">;
export type MarcaAgrupacionLeida = Pick<Tables<"marcas">, "id" | "agrupacion_marca_id">;

export type DatosProformas = {
  compras: readonly CompraLeida[];
  lineas: readonly LineaLeida[];
  entregas: readonly EntregaLeida[];
  fotos: readonly FotoLeida[];
  proveedores: readonly ProveedorLeido[];
  viajes: readonly ViajeLeido[];
  marcas: readonly MarcaAgrupacionLeida[];
};

export type NombresProformas = {
  marcas: ReadonlyMap<string, string>;
  agrupaciones: ReadonlyMap<string, string>;
  equivalencias: ReadonlyMap<string, string>;
  nodos: IndiceNodos;
};

const elegir = <T extends string>(validos: readonly T[], v: string, defecto: T): T => ((validos as readonly string[]).includes(v) ? (v as T) : defecto);
const estadoDe = (e: string): EstadoCompra => elegir(ESTADOS_COMPRA, e, "confirmada");
const monedaDe = (m: string): Moneda => (m === "USD" ? "USD" : "PEN");
/** Un texto vacío cuenta como ausente. */
const textoO = (t: string | null): string | null => (t === null || t.trim() === "" ? null : t.trim());

/** Lo comprado de verdad: sin las canceladas. */
export const unidadesNetas = (l: Pick<LineaLeida, "unidades" | "unidades_canceladas">): number => l.unidades - l.unidades_canceladas;

/**
 * R-3: `unidades × costo`, redondeado a 2 decimales con la mitad hacia arriba. El costo (`numeric(12,4)`) se lleva a diezmilésimas enteras y la
 * cuenta es entera: 3 × 1,1150 da 3,35 y no el 3,34 de la coma flotante. Sin costo, `null` (R-5); costo 0, 0.
 */
export function totalDeLinea(unidades: number, costo: number | null): number | null {
  if (costo === null) return null;
  const diezmilesimas = BigInt(unidades) * BigInt(Math.round(costo * 10_000));
  return Number((diezmilesimas + BigInt(50)) / BigInt(100)) / 100;
}

/** R-1: las líneas de las compras dadas que conservan unidades (`lineas` ya viene sin las inactivas y `compras` sin las canceladas). */
export function lineasQueEntran(compras: readonly CompraLeida[], lineas: readonly LineaLeida[]): LineaLeida[] {
  const vivas = new Set(compras.filter((c) => c.estado !== "cancelada").map((c) => c.id));
  return lineas.filter((l) => vivas.has(l.compra_id) && unidadesNetas(l) > 0);
}

function porLinea<T extends { linea_id: string }>(filas: readonly T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const f of filas) {
    const lista = m.get(f.linea_id);
    if (lista) lista.push(f);
    else m.set(f.linea_id, [f]);
  }
  return m;
}

/** R-8: los meses en orden, con unidades; si la línea tiene canceladas, solo los meses. */
function entregasDe(l: LineaLeida, entregas: readonly EntregaLeida[]): EntregaProformaApi[] {
  return fundirEntregas(entregas).map((e) => ({ periodo: e.periodo, unidades: l.unidades_canceladas > 0 ? null : e.unidades }));
}

const masAntigua = (fotos: readonly FotoLeida[]): FotoLeida | null =>
  fotos.reduce<FotoLeida | null>((a, f) => (a === null || f.created_at < a.created_at || (f.created_at === a.created_at && f.id < a.id) ? f : a), null);

function compraApi(c: CompraLeida): CompraProformaApi {
  const etapa = etapaDeCompra({ estado: estadoDe(c.estado), etapa: c.etapa, confirmada_at: c.confirmada_at, origen: c.origen });
  return {
    id: c.id,
    numero: c.numero,
    numero_oc: textoO(c.numero_oc),
    referencia: textoO(c.referencia),
    fecha_compra: c.fecha_compra,
    etapa,
    con_oc: etapa === "oc_emitida",
    carga_inicial: c.origen === "carga_inicial",
  };
}

/** Todas las filas de la respuesta, en el orden de §5.3. */
export function armarFilas(d: DatosProformas, n: NombresProformas): FilaProformaApi[] {
  const compras = new Map(d.compras.map((c) => [c.id, { leida: c, api: compraApi(c) }]));
  const proveedores = new Map(d.proveedores.map((p) => [p.id, p]));
  const viajes = new Map(d.viajes.map((v) => [v.id, v]));
  const agrupacionDeMarca = new Map(d.marcas.map((m) => [m.id, m.agrupacion_marca_id]));
  const entregas = porLinea(d.entregas);
  const fotos = porLinea(d.fotos);

  const filas: FilaProformaApi[] = [];
  for (const l of lineasQueEntran(d.compras, d.lineas)) {
    const c = compras.get(l.compra_id);
    if (!c) continue;
    const proveedor = proveedores.get(c.leida.proveedor_id);
    const viaje = c.leida.viaje_id === null ? undefined : viajes.get(c.leida.viaje_id);
    const nodo = l.genero_mundo_linea_id === null ? undefined : n.nodos.get(l.genero_mundo_linea_id);
    // Una línea lleva marca O agrupación (0049): si lleva marca, se muestra la agrupación vigente de esa marca (§11, riesgo 8).
    const agrupacionId = l.agrupacion_marca_id ?? (l.marca_id === null ? null : (agrupacionDeMarca.get(l.marca_id) ?? null));
    const foto = masAntigua(fotos.get(l.id) ?? []);
    const unidades = unidadesNetas(l);
    const costo = l.costo_unitario === null ? null : Number(l.costo_unitario);
    filas.push({
      linea_id: l.id,
      compra: c.api,
      proveedor: { id: c.leida.proveedor_id, nombre: proveedor?.nombre ?? "Proveedor", pais: textoO(proveedor?.pais ?? null) },
      viaje: viaje ? { id: viaje.id, codigo: viaje.codigo, nombre: viaje.nombre } : null,
      foto_url: foto ? urlMiniatura(foto.id) : null,
      tipo: elegir(TIPOS_LINEA, l.tipo, "especifica"),
      genero: nodo?.genero ?? null,
      mundo: nodo?.mundo ?? null,
      linea: nodo?.linea ?? null,
      equivalencia: l.equivalencia_id === null ? null : (n.equivalencias.get(l.equivalencia_id) ?? null),
      agrupacion_marca: agrupacionId === null ? null : (n.agrupaciones.get(agrupacionId) ?? null),
      marca: l.marca_id === null ? null : (n.marcas.get(l.marca_id) ?? null),
      tallas: elegir(TALLAS_COMPRA, l.tallas, "ambas"),
      descripcion: textoO(l.descripcion),
      modelo: textoO(l.modelo),
      moneda: monedaDe(c.leida.moneda),
      unidades,
      costo_unitario: costo,
      total: totalDeLinea(unidades, costo),
      entregas: entregasDe(l, entregas.get(l.id) ?? []),
    });
  }
  return filas.sort(compararFilas);
}
