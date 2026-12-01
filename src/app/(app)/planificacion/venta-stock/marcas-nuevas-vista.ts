/**
 * Lógica pura del bloque «Marcas nuevas» del reporte previo (sin React): cada
 * marca nueva no comodín puede llevar su propia agrupación; si no, toma la
 * agrupación por defecto (el selector general). Los comodines (VARIOS, OTROS,
 * SIN MARCA) van siempre a MID VALUE y no se eligen.
 *
 * El mapa por marca usa como clave `MarcaNuevaInforme.nombre` (el mismo texto
 * que viaja en `nombres` de `marcas-nuevas`) y como valor el id de la agrupación.
 */
import { AGRUPACION_COMODINES, type MarcaNuevaInforme } from "@/lib/ventas/tipos";
import type { MarcasNuevasPeticion } from "@/lib/ventas/tipos-api";

type Marca = Pick<MarcaNuevaInforme, "nombre" | "comodin">;
type Agrupacion = { id: string; nombre: string };

/** Nombre de la marca del informe → id de la agrupación elegida en su fila. */
export type AgrupacionesPorMarca = ReadonlyMap<string, string>;

export const SIN_AGRUPACIONES_POR_MARCA: AgrupacionesPorMarca = new Map();

/** Id de la agrupación en la que quedará una marca no comodín: la propia, si no la general; "" si ninguna. */
export function agrupacionEfectivaId(nombre: string, porDefectoId: string, porMarca: AgrupacionesPorMarca): string {
  return porMarca.get(nombre) || porDefectoId || "";
}

/** Marcas no comodín sin agrupación efectiva (ni propia ni por defecto), en el orden del informe. */
export function marcasSinAgrupacion(marcas: readonly Marca[], porDefectoId: string, porMarca: AgrupacionesPorMarca): string[] {
  return marcas.filter((m) => !m.comodin && !agrupacionEfectivaId(m.nombre, porDefectoId, porMarca)).map((m) => m.nombre);
}

/** Cuántas marcas mostrar por nombre en los avisos antes de resumir con «y N más». */
const NOMBRES_EN_AVISO = 5;

/** Aviso de las marcas que faltan (`null` si no falta ninguna). */
export function textoFaltanAgrupacion(faltan: readonly string[]): string | null {
  if (faltan.length === 0) return null;
  const vistos = faltan.slice(0, NOMBRES_EN_AVISO).join(", ");
  const resto = faltan.length - NOMBRES_EN_AVISO;
  const lista = resto > 0 ? `${vistos} y ${resto} más` : vistos;
  const cuantas = faltan.length === 1 ? "1 marca nueva" : `${faltan.length} marcas nuevas`;
  return `Falta la agrupación de ${cuantas} (${lista}): elígela en su fila o elige una agrupación por defecto para poder cargar.`;
}

/**
 * Cuerpo de `marcas-nuevas`: todas las marcas en `nombres`; la general solo si
 * hay una elegida (nunca ""); en `por_marca`, solo las no comodín con agrupación propia.
 */
export function peticionMarcasNuevas(marcas: readonly Marca[], porDefectoId: string, porMarca: AgrupacionesPorMarca): MarcasNuevasPeticion {
  const por_marca = marcas
    .filter((m) => !m.comodin && porMarca.get(m.nombre))
    .map((m) => ({ nombre: m.nombre, agrupacion_marca_id: porMarca.get(m.nombre) as string }));
  return {
    nombres: marcas.map((m) => m.nombre),
    ...(porDefectoId ? { agrupacion_marca_id: porDefectoId } : {}),
    ...(por_marca.length > 0 ? { por_marca } : {}),
  };
}

/** Nombre de la marca → NOMBRE de su agrupación propia (para la descarga); solo marcas no comodín con una agrupación conocida. */
export function nombresAgrupacionPorMarca(marcas: readonly Marca[], porMarca: AgrupacionesPorMarca, agrupaciones: readonly Agrupacion[]): Map<string, string> {
  const nombrePorId = new Map(agrupaciones.map((a) => [a.id, a.nombre]));
  const salida = new Map<string, string>();
  for (const m of marcas) {
    if (m.comodin) continue;
    const nombre = nombrePorId.get(porMarca.get(m.nombre) ?? "");
    if (nombre) salida.set(m.nombre, nombre);
  }
  return salida;
}

/** Cuántas marcas quedarán en cada agrupación (comodines en MID VALUE), en orden de mayor a menor; las sin agrupación no cuentan. */
export function repartoPorAgrupacion(
  marcas: readonly Marca[],
  porDefectoId: string,
  porMarca: AgrupacionesPorMarca,
  agrupaciones: readonly Agrupacion[]
): { agrupacion: string; marcas: number }[] {
  const nombrePorId = new Map(agrupaciones.map((a) => [a.id, a.nombre]));
  const cuenta = new Map<string, number>();
  for (const m of marcas) {
    const nombre = m.comodin ? AGRUPACION_COMODINES : nombrePorId.get(agrupacionEfectivaId(m.nombre, porDefectoId, porMarca));
    if (nombre) cuenta.set(nombre, (cuenta.get(nombre) ?? 0) + 1);
  }
  return [...cuenta].map(([agrupacion, n]) => ({ agrupacion, marcas: n })).sort((a, b) => b.marcas - a.marcas || a.agrupacion.localeCompare(b.agrupacion, "es"));
}

/** Nuevo mapa con la agrupación de una marca (id "" = volver a la de por defecto). */
export function conAgrupacionDeMarca(porMarca: AgrupacionesPorMarca, nombre: string, id: string): AgrupacionesPorMarca {
  const nuevo = new Map(porMarca);
  if (id) nuevo.set(nombre, id);
  else nuevo.delete(nombre);
  return nuevo;
}

/**
 * Tras recalcular o volver a leer: conserva solo lo elegido para marcas no
 * comodín que siguen siendo nuevas y con agrupaciones que siguen disponibles.
 * Devuelve el mismo mapa si no cambia nada (evita repintar).
 */
export function conservarAgrupacionesPorMarca(porMarca: AgrupacionesPorMarca, marcas: readonly Marca[], agrupaciones: readonly Agrupacion[]): AgrupacionesPorMarca {
  if (porMarca.size === 0) return porMarca;
  const nuevas = new Set(marcas.filter((m) => !m.comodin).map((m) => m.nombre));
  const ids = new Set(agrupaciones.map((a) => a.id));
  const salida = new Map([...porMarca].filter(([nombre, id]) => nuevas.has(nombre) && ids.has(id)));
  return salida.size === porMarca.size ? porMarca : salida;
}
