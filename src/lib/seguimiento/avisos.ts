import { lista, mesAnio, miles } from "@/lib/direccion/textos";
import type { AvisoSeguimientoApi } from "./tipos-api";

/**
 * Avisos de la página «Seguimiento mensual» (ficha 07i, §3.2 y §5). Puro: recibe lo ya calculado y devuelve los avisos en un orden fijo (de lo que
 * cambia cómo se lee la página a lo que es solo un dato). Textos en castellano llano, para mostrarse tal cual.
 */
export function avisosSeguimiento(a: {
  anio: number;
  hastaPeriodo: string;
  nombreReferencia: string;
  esPorDefecto: boolean;
  meses: readonly string[];
  /** El primer mes sin carga (§5.1) y los publicados después de él, que no entran. */
  hueco: string | null;
  faltantes: readonly string[];
  anioTerminado: boolean;
  hayEnTrabajo: boolean;
  descuadre: { filas: number; u: number };
  sinFilaU: number;
  /** Códigos de las tiendas de las mismas que cierran dentro de la ventana (no son comparables, I2). */
  cerradasEnVentana: readonly string[];
}): AvisoSeguimientoApi[] {
  const avisos: AvisoSeguimientoApi[] = [];
  if (a.meses.length === 0) {
    avisos.push({
      codigo: "ventana_vacia",
      mensaje: `Todavía no hay meses publicados después del corte de esta proyección (${mesAnio(a.hastaPeriodo)}): no hay nada que comparar.`,
      cifras: { hasta_periodo: a.hastaPeriodo.slice(0, 7) },
    });
  }
  if (a.anioTerminado) {
    avisos.push({ codigo: "anio_terminado", mensaje: `El año ${a.anio} ya terminó: el seguimiento queda como consulta y no pide revisiones.`, cifras: { anio: a.anio } });
  }
  if (!a.esPorDefecto) {
    avisos.push({
      codigo: "otra_referencia",
      mensaje: `Estás comparando con «${a.nombreReferencia}», que no es el plan que usa Compras: las cifras son de consulta y no piden revisión.`,
    });
  }
  if (a.faltantes.length > 0 && a.hueco !== null) {
    avisos.push({
      codigo: "meses_faltantes",
      mensaje: `Falta publicar ${mesAnio(a.hueco)}: ${lista(a.faltantes.map(mesAnio))} ya ${a.faltantes.length === 1 ? "está publicado pero no entra" : "están publicados pero no entran"} hasta que se publique.`,
      cifras: { hueco: a.hueco, meses: a.faltantes.join(",") },
    });
  }
  if (a.esPorDefecto && !a.anioTerminado && a.meses.length > 0 && !a.hayEnTrabajo) {
    avisos.push({
      codigo: "sin_proyeccion_en_trabajo",
      mensaje: `No hay una proyección en trabajo de ${a.anio}: para ajustar el plan crea una copia de la cerrada en Proyección; mientras tanto puedes confirmar el plan con una nota.`,
      cifras: { anio: a.anio },
    });
  }
  if (a.descuadre.filas > 0) {
    avisos.push({
      codigo: "meses_descuadrados",
      mensaje: `En ${miles(a.descuadre.filas)} ${a.descuadre.filas === 1 ? "fila" : "filas"} de este plan los meses no suman su anual vigente (${miles(a.descuadre.u)} u de diferencia): el plan anual del seguimiento es la suma de los meses, que es lo que se compró.`,
      cifras: { filas: a.descuadre.filas, u: a.descuadre.u },
    });
  }
  if (a.sinFilaU !== 0) {
    avisos.push({
      codigo: "sin_fila_en_plan",
      mensaje: `${miles(a.sinFilaU)} u vendidas en estos meses no tienen fila en el plan (una marca cambió de agrupación o una línea cambió de nivel después del cierre): cuentan como venta con plan 0.`,
      cifras: { u: a.sinFilaU },
    });
  }
  if (a.cerradasEnVentana.length > 0) {
    avisos.push({
      codigo: "tienda_cerrada_en_ventana",
      mensaje: `${lista([...a.cerradasEnVentana])} ${a.cerradasEnVentana.length === 1 ? "cerró" : "cerraron"} en estos meses: su venta cuenta en el real, pero no entra en la comparación con el año anterior.`,
      cifras: { tiendas: a.cerradasEnVentana.join(",") },
    });
  }
  return avisos;
}
