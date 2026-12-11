import { descargarLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { hojaCobertura } from "@/lib/cobertura/excel";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { hojasMesa, nombreArchivoMesa } from "@/lib/mesa/excel";
import type { MesaExportarApi } from "@/lib/mesa/tipos-api";
import type { Hoja } from "@/lib/proyeccion/excel";

/** Lo que la descarga de la Mesa espera a `GET /api/cobertura` (M16): con caché responde en ≤ 300 ms; en frío, el libro sale sin la hoja. */
export const PLAZO_COBERTURA_EXCEL_MS = 3_000;
export const TEXTO_COBERTURA_SIN_TIEMPO = "la cobertura tardó más de 3 s y no se esperó; descárgala desde Inicio.";

/**
 * Las hojas del libro de la mesa: las cinco de `hojasMesa` y, si se pudo leer `GET /api/cobertura` y hay láminas, la hoja `cobertura` de Inicio
 * (M16, ficha 16 §4.6, pregunta 8 con su defecto «sí»), con la misma `hojaCobertura` de Inicio y las llegadas como abre el interruptor. Pura.
 */
export function hojasLibroMesa(e: MesaExportarApi, cobertura: CoberturaApi | null): Record<string, Hoja> {
  const hojas: Record<string, Hoja> = { ...hojasMesa(e) };
  if (cobertura && cobertura.estado !== "sin_laminas") hojas.cobertura = hojaCobertura(cobertura, { incluirPosibles: cobertura.parametros.llegadas === "firmes_y_posibles" });
  return hojas;
}

/**
 * Excel de la mesa (ficha 07j §8): las hojas de `hojasLibroMesa` con lo que devolvieron `GET /api/mesa/exportar` y `GET /api/cobertura`. Solo en el
 * navegador: SheetJS se carga bajo demanda dentro de `descargarLibro` (patrón de M7, M8, M11 a M13). Archivo `mesa-decision-{Y+1}.xlsx`.
 */
export async function descargarExcelMesa(e: MesaExportarApi, cobertura: CoberturaApi | null = null): Promise<void> {
  await descargarLibro(hojasLibroMesa(e, cobertura), nombreArchivoMesa(e.anio));
}
