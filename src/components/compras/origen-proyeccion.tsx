"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import type { OrigenProyeccionFlujoApi } from "@/lib/proyeccion/tipos-viva";
import { bandaFotoEnUso, bandaMesesNoSuman, fechaLima, textoOrigenProyeccion } from "@/lib/proyeccion/viva-vista";

/**
 * 07k §4.4: la línea de origen de la demanda de Flujo, Huecos y Compras, siempre visible. «Proyección 2026–2027 · datos hasta set-26 · actualizada
 * hoy 20:12 · 2027 +64,440 u desde la foto de nov-26». Con enlace a Proyección para admin, planner y gerente; sin enlace para el comprador
 * (decisión 113). Antes del paso a la viva dice «Proyección cerrada «…»», como siempre. Los enlaces miden 44 px de alto en el celular y en
 * pantallas táctiles (`tactil:`), como el resto de objetivos de toque.
 */
export function LineaOrigenProyeccion({ origen, planifica, children }: { origen: OrigenProyeccionFlujoApi; planifica: boolean; children?: ReactNode }) {
  const [hoy] = useState(() => fechaLima(new Date()));
  return (
    <p className="mt-1 text-xs text-tinta-suave">
      {textoOrigenProyeccion(origen, hoy)}
      {children}
      {planifica && (
        <>
          {" · "}
          <Link href="/planificacion/proyeccion" className="font-medium text-marca-oscura underline underline-offset-2 hover:text-marca tactil:inline-flex tactil:min-h-11 tactil:items-center">
            Ver la proyección
          </Link>
        </>
      )}
    </p>
  );
}

/**
 * 07k §4.4: las bandas de la demanda. Ámbar si se lee la foto porque la viva se está recalculando (R14); roja si hay meses que no suman (barato):
 * con el conteo para quien planifica, y «Planificación tiene pendientes en la proyección» para el comprador. Nada antes del paso a la viva.
 */
export function BandasOrigenProyeccion({ origen, planifica }: { origen: OrigenProyeccionFlujoApi; planifica: boolean }) {
  const foto = bandaFotoEnUso(origen);
  const meses = bandaMesesNoSuman(origen, planifica);
  if (!foto && !meses) return null;
  return (
    <div className="space-y-2">
      {foto && <Alert tono="aviso">{foto}</Alert>}
      {meses && (
        <Alert tono={planifica ? "alerta" : "neutro"}>
          {meses}
          {planifica && (
            <>
              {" "}
              <Link href="/planificacion/proyeccion?pestana=mensual" className="font-medium underline underline-offset-2 tactil:inline-flex tactil:min-h-11 tactil:items-center">
                Ir a Proyección
              </Link>
            </>
          )}
        </Alert>
      )}
    </div>
  );
}
