"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import type { ProyeccionVivaApi } from "@/lib/proyeccion/tipos-viva";
import { tituloViva } from "@/lib/proyeccion/viva-vista";
import { ChipsSalud } from "./chips-salud";

export const URL_VIVA = "/api/proyeccion/viva";

/** La línea ya resuelta (presentacional): título de la viva, sus chips de salud (con el `enlace` del servidor) y «Abrir la proyección». */
export function SaludVivaInicioVista({ viva }: { viva: ProyeccionVivaApi }) {
  return (
    <section className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-borde bg-superficie px-3 py-2 text-sm" aria-label="Salud de la proyección viva">
      <span className="font-medium text-tinta">{tituloViva(viva)}</span>
      <ChipsSalud salud={viva.salud} calculando={viva.calculando} etiqueta="Salud de la proyección viva" />
      <Link href="/planificacion/proyeccion" className="inline-flex min-h-11 items-center font-medium text-marca-oscura underline underline-offset-2 sm:min-h-0">
        Abrir la proyección
      </Link>
    </section>
  );
}

/**
 * Inicio (07k §4.6): una línea con la salud de la proyección viva, solo para quien planifica (admin, planner y gerente; Inicio no la monta para el
 * comprador, que no ve el detalle: decisión 113). Lee `GET /api/proyeccion/viva` (`requirePlanner`). Antes del paso a la viva (`404 sin_viva`)
 * no ocupa lugar; mientras carga, tampoco. Cualquier otro error se dice, con «Reintentar», sin tapar el resto de Inicio.
 */
export function SaludVivaInicio() {
  const lectura = useLectura<ProyeccionVivaApi>(URL_VIVA);
  if (lectura.codigo === "sin_viva") return null;
  if (lectura.error) {
    return (
      <Alert tono="neutro" onReintentar={() => void lectura.recargar()}>
        No se pudo leer la salud de la proyección viva: {lectura.error}
      </Alert>
    );
  }
  if (!lectura.datos) return null;
  return <SaludVivaInicioVista viva={lectura.datos} />;
}
