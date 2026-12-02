"use client";

import { useCallback } from "react";
import type { LaminaDetalleApi, MesaApi, OpcionesMesaApi } from "@/lib/mesa/tipos-api";
import { useLectura } from "../proyeccion/use-proyeccion";
import { urlLamina, urlMesa, urlOpciones, type FiltrosMesa } from "./vista";

/**
 * Lecturas de la mesa de decisión (ficha 07j, §3.1), con `useLectura` de Proyección (patrón `useColeccion`: el estado solo se toca dentro de
 * promesas y las respuestas fuera de orden se descartan):
 *
 * - `opciones`: año, corridas, proyecciones en trabajo, aperturas, parámetros y avisos de la barra;
 * - `mesa`: KPIs y lista del grupo (los filtros de la lista se aplican en el navegador). Al cambiar de grupo se sigue viendo lo último hasta que llega;
 * - `lamina`: la lámina abierta (`?lamina=`), aparte: la lista no la espera. Con «Comparar con la corrida vigente» se relee con `comparar=vigente`
 *   sin dejar de mostrar la anterior (la pantalla solo la usa si es la misma lámina).
 */
export function useMesa(f: FiltrosMesa, compararVigente: boolean) {
  const opciones = useLectura<OpcionesMesaApi>(urlOpciones(f));
  const mesa = useLectura<MesaApi>(urlMesa(f), true);
  const lamina = useLectura<LaminaDetalleApi>(urlLamina(f, compararVigente), true);

  const recargarOpciones = opciones.recargar;
  const recargarMesa = mesa.recargar;
  const recargarLamina = lamina.recargar;
  const recargarTodo = useCallback(async () => {
    await Promise.all([recargarOpciones(), recargarMesa(), recargarLamina()]);
  }, [recargarOpciones, recargarMesa, recargarLamina]);

  return { opciones, mesa, lamina, recargarTodo };
}
