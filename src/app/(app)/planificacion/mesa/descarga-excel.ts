import { descargarLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { hojasMesa, nombreArchivoMesa } from "@/lib/mesa/excel";
import type { MesaExportarApi } from "@/lib/mesa/tipos-api";

/**
 * Excel de la mesa (ficha 07j §8): las cinco hojas de `hojasMesa` con lo que devolvió `GET /api/mesa/exportar`. Solo en el navegador: SheetJS se
 * carga bajo demanda dentro de `descargarLibro` (patrón de M7, M8, M11 a M13). Archivo `mesa-decision-{Y+1}.xlsx`.
 */
export async function descargarExcelMesa(e: MesaExportarApi): Promise<void> {
  await descargarLibro(hojasMesa(e), nombreArchivoMesa(e.anio));
}
