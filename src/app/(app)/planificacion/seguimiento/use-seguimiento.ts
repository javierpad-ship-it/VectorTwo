"use client";

import { useCallback } from "react";
import type { DetalleGmlApi, OpcionesSeguimientoApi, SeguimientoApi } from "@/lib/seguimiento/tipos-api";
import { useLectura } from "../proyeccion/use-proyeccion";
import { URL_OPCIONES, urlDetalle, urlSeguimiento, type FiltrosSeguimiento } from "./vista";

/**
 * Lecturas del seguimiento mensual (ficha 07i, §3.1), con `useLectura` de Proyección (el estado solo se toca dentro de promesas y las respuestas
 * fuera de orden se descartan):
 *
 * - `opciones`: la referencia por defecto y las elegibles (no lee venta);
 * - `seguimiento`: la referencia y el segmento de la URL. Al cambiar de segmento se sigue viendo lo último leído hasta que llega lo nuevo;
 * - `detalle`: el GML abierto (`?gml=`), aparte: la lista no lo espera.
 *
 * Los filtros de la tabla (diagnóstico, género, búsqueda…) no vuelven a leer nada: se aplican sobre los nodos ya leídos.
 */
export function useSeguimiento(f: FiltrosSeguimiento) {
  const opciones = useLectura<OpcionesSeguimientoApi>(URL_OPCIONES);
  const seguimiento = useLectura<SeguimientoApi>(urlSeguimiento(f), true);
  const detalle = useLectura<DetalleGmlApi>(urlDetalle(f));

  const recargarOpciones = opciones.recargar;
  const recargarSeguimiento = seguimiento.recargar;
  const recargarDetalle = detalle.recargar;
  const recargarTodo = useCallback(async () => {
    await Promise.all([recargarOpciones(), recargarSeguimiento(), recargarDetalle()]);
  }, [recargarOpciones, recargarSeguimiento, recargarDetalle]);

  return { opciones, seguimiento, detalle, recargarTodo };
}
