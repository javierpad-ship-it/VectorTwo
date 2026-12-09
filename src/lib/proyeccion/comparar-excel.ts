import type { Celda, Hoja } from "./excel";
import type { ComparacionApi, FilaComparacionApi, LadoComparacionApi, NivelComparacion } from "./tipos-viva";
import { ETIQUETA_TIPO_FOTO } from "./viva-reglas";
import { fechaLima } from "./viva-vista";

/**
 * 07k E2a (§12.5.6): la hoja «Comparar» de la pantalla Comparar y los textos que comparten la pantalla y el Excel. PURO: arma filas y textos con lo
 * que ya cargó la pantalla (`GET /api/proyeccion/fotos/comparar`); SheetJS la convierte en el navegador (`descargarLibro`, patrón de
 * `src/lib/proyeccion/excel.ts`). Nunca llama a una ruta nueva.
 */

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"] as const;

/** Qué es cada nivel de la tabla, en castellano (migas, Excel). */
export const ETIQUETA_NIVEL_COMPARAR: Record<NivelComparacion, string> = {
  total: "Total",
  genero: "Género",
  genero_mundo: "Género × mundo",
  gml: "Línea",
  fila: "Fila",
};

/** Día y mes cortos en Lima: `2026-12-03T15:00:00Z` → `3-dic`; `null` si no es una fecha. */
export function diaMesCorto(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const f = fechaLima(d);
  return `${Number(f.slice(8, 10))}-${MESES[Number(f.slice(5, 7)) - 1] ?? "?"}`;
}

/** Qué es un lado, en castellano: «viva», el tipo de foto («Mensual»…) o «archivo anterior». */
export function tipoDeLado(tipo: LadoComparacionApi["tipo"]): string {
  if (tipo === "viva") return "viva";
  if (tipo === "archivo") return "archivo anterior";
  return ETIQUETA_TIPO_FOTO[tipo];
}

/** «Foto de nov-26 (Mensual, 3-dic)» o «Proyección 2026–2027 (viva)» (encabezado de la pantalla y del Excel). */
export function textoLado(l: Pick<LadoComparacionApi, "nombre" | "tipo" | "foto_tomada_at">): string {
  const fecha = l.tipo === "viva" ? null : diaMesCorto(l.foto_tomada_at);
  return `${l.nombre} (${tipoDeLado(l.tipo)}${fecha ? `, ${fecha}` : ""})`;
}

/** El nombre de una fila tal como lo muestra la pantalla: con «(inactiva)» si el nodo está inactivo hoy. */
export function nombreFilaComparar(f: Pick<FilaComparacionApi, "nombre" | "inactiva">): string {
  return f.inactiva ? `${f.nombre} (inactiva)` : f.nombre;
}

const dos = (n: number) => String(n).padStart(2, "0");
const redondear1 = (x: number | null): number | null => (x === null ? null : Math.round(x * 10) / 10);

/** Las columnas de la hoja «Comparar» (§12.5.6): nombre, de qué lado es, A, B, Δ u, Δ % y los 24 meses (doce de A y doce de B). */
export function cabeceraComparar(anio: number): string[] {
  const meses = (lado: "A" | "B") => Array.from({ length: 12 }, (_, i) => `${lado} ${anio}-${dos(i + 1)}`);
  return ["NOMBRE", "SOLO EN", "A", "B", "Δ U", "Δ %", ...meses("A"), ...meses("B")];
}

const filaHoja = (nombre: string, soloEn: Celda, f: Omit<FilaComparacionApi, "clave_nivel" | "nombre" | "inactiva" | "solo_en">): Celda[] => [
  nombre,
  soloEn,
  f.total_a,
  f.total_b,
  f.delta_u,
  redondear1(f.delta_pct),
  ...Array.from({ length: 12 }, (_, i) => f.meses_a[i] ?? 0),
  ...Array.from({ length: 12 }, (_, i) => f.meses_b[i] ?? 0),
];

/**
 * La hoja «Comparar»: las filas del nivel y los filtros a la vista, en el orden en que se ven (`filas`; por defecto el de la API), la fila TOTAL (Σ de
 * todo el alcance del filtro, también con «Solo lo que cambió», como el pie de la pantalla) y, tras una fila vacía, qué se comparó (A, B, año, nivel,
 * migas y si se ven solo los cambios). Las cifras van sin redondear (son sumas de lo guardado); el Δ % con un decimal.
 */
export function hojaComparar(c: ComparacionApi, filas: readonly FilaComparacionApi[], soloCambios: boolean): Hoja {
  const hoja: Hoja = [cabeceraComparar(c.anio)];
  for (const f of filas) hoja.push(filaHoja(nombreFilaComparar(f), f.solo_en === null ? null : f.solo_en.toUpperCase(), f));
  hoja.push(filaHoja("TOTAL", null, c.totales));
  hoja.push([]);
  hoja.push(["A", textoLado(c.a)]);
  hoja.push(["B", textoLado(c.b)]);
  hoja.push(["AÑO", c.anio]);
  hoja.push(["NIVEL", ETIQUETA_NIVEL_COMPARAR[c.nivel]]);
  if (c.ruta.genero) hoja.push(["GÉNERO", c.ruta.genero.nombre]);
  if (c.ruta.mundo) hoja.push(["MUNDO", c.ruta.mundo.nombre]);
  if (c.ruta.gml) hoja.push(["LÍNEA", c.ruta.gml.nombre]);
  hoja.push(["SOLO LO QUE CAMBIÓ", soloCambios ? "Sí" : "No"]);
  hoja.push(["DATOS HASTA", `A ${c.a.hasta_periodo} · B ${c.b.hasta_periodo}`]);
  return hoja;
}

/** `comparar-2026-genero.xlsx`. */
export function nombreArchivoComparar(c: Pick<ComparacionApi, "anio" | "nivel">): string {
  return `comparar-${c.anio}-${c.nivel.replace(/_/g, "-")}.xlsx`;
}
