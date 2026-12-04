"use client";

import { api } from "@/lib/api-client";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import type {
  CerrarLlegadasCuerpo,
  DeshacerCierreCuerpo,
  LlegadasApi,
  PlanFechasApi,
  ReprogramarLlegadaCuerpo,
  RespuestaCerrarLlegadasApi,
  RespuestaDeshacerCierreApi,
  RespuestaReprogramarLlegadaApi,
  ResumenLlegadasApi,
  VistaCerrarLlegadasApi,
  VistaReprogramarCompraApi,
} from "./tipos-api";

/**
 * Lecturas y acciones de «Por cerrar» (ficha 08e, §4.2) contra `/api/compras/llegadas/**`. Lecturas con `useLectura` (descarta respuestas
 * fuera de orden); las escrituras devuelven la promesa de `api` para que el diálogo las pase por `useAccion`. Nunca se habla con Supabase.
 * El permiso lo decide la API: cerrar y deshacer son de admin y planner (`requirePlanner`), reprogramar de los tres roles.
 */

export const URL_LLEGADAS = "/api/compras/llegadas";
export const URL_RESUMEN_LLEGADAS = "/api/compras/llegadas/resumen";
export const URL_CERRAR_LLEGADAS = "/api/compras/llegadas/cerrar";
export const URL_REPROGRAMAR_LLEGADA = "/api/compras/llegadas/reprogramar";
export const urlDeshacerCierre = (id: string): string => `/api/compras/llegadas/cierres/${id}/deshacer`;

const ruta = (base: string, previsualizar: boolean) => (previsualizar ? `${base}?previsualizar=1` : base);

/** Todo lo vencido (los filtros «Mis embarques» y el tipo se aplican en el navegador para contar cada chip); `activo = false` no lee nada. */
export function useLlegadas(activo = true) {
  return useLectura<LlegadasApi>(activo ? URL_LLEGADAS : null, true);
}

/** El resumen de la alerta (solo admin y planner: el comprador recibiría `403`, así que no se pide). Nunca `5xx`. */
export function useResumenLlegadas(activo: boolean) {
  return useLectura<ResumenLlegadasApi>(activo ? URL_RESUMEN_LLEGADAS : null);
}

/** Vista previa de cerrar (con su `huella_plan`). */
export const previsualizarCierre = (cuerpo: CerrarLlegadasCuerpo) => api.post<VistaCerrarLlegadasApi>(ruta(URL_CERRAR_LLEGADAS, true), cuerpo);
/** Cerrar confirmado: el cuerpo lleva la `huella_plan` de la vista previa (`409 plan_cambio` si falta o cambió). */
export const cerrarLlegadas = (cuerpo: CerrarLlegadasCuerpo) => api.post<RespuestaCerrarLlegadasApi>(URL_CERRAR_LLEGADAS, cuerpo);

export const deshacerCierre = (id: string, cuerpo: DeshacerCierreCuerpo) => api.post<RespuestaDeshacerCierreApi>(urlDeshacerCierre(id), cuerpo);

/** Vista previa de reprogramar: `PlanFechasApi` en embarque y paquete, `VistaReprogramarCompraApi` en una compra sin embarque. */
export const previsualizarReprogramacion = (cuerpo: ReprogramarLlegadaCuerpo) => api.post<PlanFechasApi | VistaReprogramarCompraApi>(ruta(URL_REPROGRAMAR_LLEGADA, true), cuerpo);
export const reprogramarLlegada = (cuerpo: ReprogramarLlegadaCuerpo) => api.post<RespuestaReprogramarLlegadaApi>(URL_REPROGRAMAR_LLEGADA, cuerpo);
