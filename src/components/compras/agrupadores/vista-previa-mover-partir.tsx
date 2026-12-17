"use client";

import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { DataTable, type Columna } from "@/components/ui/data-table";
import type { AvisoDetalleApi, EfectoTarjetaApi, OcMovidaApi, PlanMovimientoApi } from "@/lib/compras/agrupadores/tipos-api";
import { plural } from "@/lib/formato";
import { mesLargo, unidades } from "../formato";
import { MovimientosPlan } from "./dialogo-movimiento";
import { avisosParaPantalla, textoEfecto, textoMeses } from "./vista-mover-partir";

const deA = (o: OcMovidaApi) => `${textoMeses(o.meses_antes)} → ${mesLargo(o.mes_despues)}`;
const quedaTexto = (o: OcMovidaApi) => `${unidades(o.unidades_quedan)} u${o.quedan_estimadas && o.unidades_quedan > 0 ? " est." : ""}`;

/**
 * La vista previa de «Mover OC» y «Partir ingreso» (08m §4.3 y §4.4): el titular, los avisos que piden atención (partir todo, el origen que
 * queda vacío) destacados arriba, una fila por OC (mueve, queda y de qué mes a cuál), el efecto en las tarjetas (calculado por el servidor con
 * la misma regla de la tarjeta), el resto de los avisos, uno por línea, y el detalle por línea plegado (una OC puede tener cientos).
 */
export function VistaPreviaMoverPartir({
  titular,
  plan,
  ocs,
  efecto,
  avisos,
  codigoOrigen,
  extra,
}: {
  titular: string;
  plan: Pick<PlanMovimientoApi, "movimientos">;
  ocs: readonly OcMovidaApi[];
  efecto: readonly EfectoTarjetaApi[];
  avisos: readonly AvisoDetalleApi[];
  codigoOrigen: string;
  extra?: ReactNode;
}) {
  const { destacados, resto } = avisosParaPantalla(avisos, codigoOrigen);
  const columnas: Columna<OcMovidaApi>[] = [
    { clave: "oc", titulo: "OC", render: (o) => <span className="whitespace-nowrap font-medium">{o.rotulo}</span> },
    { clave: "proveedor", titulo: "Proveedor", render: (o) => <span className="text-xs">{o.proveedor}</span> },
    { clave: "lineas", titulo: "Líneas", className: "text-right", render: (o) => <span className="num">{o.lineas}</span> },
    { clave: "mueve", titulo: "Mueve", className: "text-right", render: (o) => <span className="num font-medium">{unidades(o.unidades_mueven)} u</span> },
    { clave: "queda", titulo: "Queda", className: "text-right", render: (o) => <span className="num">{quedaTexto(o)}</span> },
    { clave: "mes", titulo: "De → a", render: (o) => <span className="whitespace-nowrap text-xs">{deA(o)}</span> },
  ];
  return (
    <section aria-label="Vista previa" className="space-y-3 rounded-lg border border-marca/30 bg-marca-suave/40 p-3" data-vista-mover-partir="">
      <p className="text-sm font-medium text-tinta">{titular}.</p>
      {extra}
      {destacados.length > 0 && (
        <Alert tono="aviso">
          {destacados.map((t) => (
            <span key={t} className="block" data-aviso-destacado="">
              {t}
            </span>
          ))}
        </Alert>
      )}
      {ocs.length > 0 && (
        <div className="space-y-1">
          <ul className="divide-y divide-borde rounded-md border border-borde bg-superficie md:hidden" aria-label="OCs de la vista previa">
            {ocs.map((o) => (
              <li key={o.compra_id} className="px-3 py-2 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{o.rotulo}</span>
                  <span className="num shrink-0 font-medium">mueve {unidades(o.unidades_mueven)} u</span>
                </div>
                <div className="text-tinta-suave">
                  {o.proveedor} · {plural(o.lineas, "línea", "líneas")} · queda {quedaTexto(o)}
                </div>
                <div>{deA(o)}</div>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
            <DataTable etiqueta="OCs de la vista previa" columnas={columnas} filas={ocs as OcMovidaApi[]} claveFila={(o) => o.compra_id} />
          </div>
        </div>
      )}
      {efecto.length > 0 && (
        <p className="break-words text-sm text-tinta" data-efecto-tarjetas="">
          <span className="font-medium">Efecto en las tarjetas:</span> {textoEfecto(efecto)}
        </p>
      )}
      {resto.length > 0 && (
        <Alert tono="aviso">
          {resto.map((t, i) => (
            <span key={`${t}-${i}`} className="block">
              {t}
            </span>
          ))}
        </Alert>
      )}
      {plan.movimientos.length > 0 && (
        <details className="rounded-md border border-borde bg-superficie px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium text-tinta tactil:min-h-11 tactil:py-2">Ver el detalle por línea ({plural(plan.movimientos.length, "movimiento", "movimientos")})</summary>
          <div className="mt-2">
            <MovimientosPlan plan={plan} />
          </div>
        </details>
      )}
    </section>
  );
}
