"use client";

import { api } from "@/lib/api-client";
import { useAccion, useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import type {
  ConciliacionApi,
  FiltrosConciliacion,
  FiltrosFlujo,
  FilaFlujoDetalleApi,
  FlujoApi,
  HuecosApi,
  IncluirLlegadas,
  LlegadasApi,
  ParametrosFlujoApi,
  ParametrosFlujoCuerpo,
} from "./tipos-api";

/**
 * Lecturas y acciones de las pantallas de flujo de M8 (ficha 08, §7). Reutilizan `useLectura` y `useAccion` de M7 (descarte de
 * respuestas fuera de orden, estado tocado solo dentro de promesas y el código de negocio de los `409`): no se vuelven a escribir. Nunca
 * se habla con Supabase desde aquí: todo va por `/api/flujo/**` (T3b). Los errores de las lecturas (`404 sin_proyeccion`, `404 sin_mes`, `404
 * fila_no_encontrada`) llegan como mensaje en `error`; los de las escrituras, con su `codigo` en `useAccion`.
 */
export { useAccion };

function consulta(valores: Record<string, string | number | boolean | undefined | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(valores)) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    q.set(k, v === true ? "1" : String(v));
  }
  const s = q.toString();
  return s === "" ? "" : `?${s}`;
}

/** 08j: `sin_oc=0` solo con «Incluir compras sin OC» apagado; encendido (el defecto) no se escribe. */
const sinOc = (incluye: boolean | undefined): string | undefined => (incluye === false ? "0" : undefined);

/** `GET /api/flujo` con los filtros en el servidor (los totales siguen al filtro). */
export const urlFlujo = (f: FiltrosFlujo): string =>
  `/api/flujo${consulta({ genero_id: f.genero_id, mundo_id: f.mundo_id, linea_id: f.linea_id, agrupacion_marca_id: f.agrupacion_marca_id, solo: f.solo, mio: f.mio, meses: f.meses, sin_oc: sinOc(f.incluye_sin_oc) })}`;

/**
 * `GET /api/flujo/huecos`: todas las tarjetas, con el saldo de los próximos `meses` (por defecto, los de Parámetros) y, con `incluyeSinOc =
 * false`, solo con OC (08j). `useHuecos(1)` de Registro y de la cabecera del Flujo no lo pasan: solo leen la cabecera.
 */
export const urlHuecos = (meses?: number | null, incluyeSinOc = true): string => `/api/flujo/huecos${consulta({ meses: meses ?? undefined, sin_oc: sinOc(incluyeSinOc) })}`;

export type ClaveFila = { gml_id: string; equivalencia_id: string | null; agrupacion_marca_id: string };
/** La fila y, opcional, el modo de «Incluir compras sin OC» con que se pide (08j; ausente = encendido). */
export type ClaveFilaConModo = ClaveFila & { incluye_sin_oc?: boolean };

/** `GET /api/flujo/fila`: el detalle de una fila (con la historia de doce meses, que la lista no trae), con el modo de la pantalla (08j). */
export const urlFila = (c: ClaveFilaConModo): string =>
  `/api/flujo/fila${consulta({ gml_id: c.gml_id, equivalencia_id: c.equivalencia_id ?? undefined, agrupacion_marca_id: c.agrupacion_marca_id, sin_oc: sinOc(c.incluye_sin_oc) })}`;

/** `GET /api/flujo/conciliacion`: sin `periodo`, el último mes publicado. */
export const urlConciliacion = (f: FiltrosConciliacion): string =>
  `/api/flujo/conciliacion${consulta({ periodo: f.periodo, genero_id: f.genero_id, mundo_id: f.mundo_id, linea_id: f.linea_id, solo: f.solo, mio: f.mio })}`;

/**
 * `GET /api/flujo/llegadas` (08h T3b): los MISMOS filtros de la lista más el grupo de los totales (`genero:<id>`, `mundo:<g>|<m>`, `linea:<id>` o
 * `linea:<g>|<m>|<l>`) o una fila, e `incluir` (canceladas, recibidas de meses publicados).
 */
export const urlLlegadas = (a: { filtros?: FiltrosFlujo; grupo?: string | null; fila?: ClaveFila | null; incluir?: readonly IncluirLlegadas[] }): string => {
  const f = a.filtros ?? {};
  return `/api/flujo/llegadas${consulta({
    genero_id: f.genero_id,
    mundo_id: f.mundo_id,
    linea_id: f.linea_id,
    agrupacion_marca_id: a.fila ? a.fila.agrupacion_marca_id : f.agrupacion_marca_id,
    solo: f.solo,
    mio: f.mio,
    grupo: a.grupo ?? undefined,
    gml_id: a.fila?.gml_id,
    equivalencia_id: a.fila?.equivalencia_id ?? undefined,
    incluir: a.incluir && a.incluir.length > 0 ? a.incluir.join(",") : undefined,
  })}`;
};

export const URL_PARAMETROS = "/api/flujo/parametros";

/** La lista del flujo (con `activo = false` no lee nada). Conserva la última mientras llega la del filtro nuevo (la tabla no parpadea al filtrar). */
export function useFlujo(filtros: FiltrosFlujo, activo = true) {
  return useLectura<FlujoApi>(activo ? urlFlujo(filtros) : null, true);
}

/** Las tarjetas de Huecos (con `activo = false` no lee nada); `incluyeSinOc = false` las pide solo con OC (08j). */
export function useHuecos(meses?: number | null, activo = true, incluyeSinOc = true) {
  return useLectura<HuecosApi>(activo ? urlHuecos(meses, incluyeSinOc) : null, true);
}

/** El detalle de una fila; sin clave no lee nada (`datos = null`). Con `incluye_sin_oc: false`, solo con OC (08j). */
export function useFilaFlujo(clave: ClaveFilaConModo | null) {
  return useLectura<FilaFlujoDetalleApi>(clave === null ? null : urlFila(clave));
}

/** La conciliación de un mes cerrado; con `activo = false` no lee nada (la pestaña no está abierta). */
export function useConciliacion(filtros: FiltrosConciliacion, activo: boolean) {
  return useLectura<ConciliacionApi>(activo ? urlConciliacion(filtros) : null, true);
}

/** Las llegadas de un grupo o de una fila; sin url no lee nada. Conserva las últimas mientras llegan las nuevas (los chips no parpadean). */
export function useLlegadas(url: string | null) {
  return useLectura<LlegadasApi>(url, true);
}

export function useParametros(activo = true) {
  return useLectura<ParametrosFlujoApi>(activo ? URL_PARAMETROS : null);
}

/** `PUT /api/flujo/parametros` (planner o admin): la fila es única y se reemplaza entera. */
export const guardarParametros = (cuerpo: ParametrosFlujoCuerpo) => api.put<ParametrosFlujoApi>(URL_PARAMETROS, cuerpo);

// «Aceptar sugerencia» (`POST /api/flujo/conciliacion/aceptar`) se retiró en 08e (decisión 246): la Conciliación queda de lectura.
