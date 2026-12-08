import { Card } from "@/components/ui/card";
import type { EmbarqueDetalleApi } from "@/lib/compras/agrupadores/tipos-api";
import { mesLargo, unidades } from "../formato";
import { EstadoTarjetaBadge } from "./insignias";
import { CifrasIngreso, DesgloseIngreso } from "./tarjeta-embarque";
import { porIngresarDetalle } from "./vista-tarjetas";

/**
 * Bloque «Por ingresar» del detalle de un embarque (ficha 08f §5.2.1): las cifras de la tarjeta y, debajo, lo que falta ingresar agrupado por
 * paquete («Sin paquete» primero) y dentro por OC, con una fila por línea (GML, marca o agrupación, unidades pendientes y mes). Es lectura,
 * para cotejar con «Por recibir»; para editar están las tablas de asignaciones de abajo. Solo cuentan las compras confirmadas o recibidas.
 */
export function PorIngresar({ embarque }: { embarque: EmbarqueDetalleApi }) {
  const grupos = porIngresarDetalle(embarque);
  return (
    <Card
      titulo="Por ingresar"
      descripcion="Lo que falta entrar al stock según «Por recibir», por paquete y por OC. Solo cuentan las compras con OC emitida."
    >
      <div className="space-y-4">
        <EstadoTarjetaBadge ingreso={embarque.ingreso} />
        <CifrasIngreso embarque={embarque} />
        <DesgloseIngreso ingreso={embarque.ingreso} maxMarcas={5} />
        {grupos.length === 0 ? (
          <p className="text-sm text-tinta-suave">Este embarque no trae nada por ingresar.</p>
        ) : (
          <div className="space-y-3" aria-label="Por ingresar por paquete y OC">
            {grupos.map((g) => (
              <section key={g.clave} className="rounded-md border border-borde" aria-label={g.titulo}>
                <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-borde bg-neutro-suave/50 px-3 py-1.5 text-sm font-semibold">
                  <span className="min-w-0 break-words">{g.titulo}</span>
                  <span className="tabular-nums">{unidades(g.unidades)} u</span>
                </h3>
                <div className="divide-y divide-borde">
                  {g.ocs.map((o) => (
                    <div key={o.clave} className="px-3 py-2">
                      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        <span className="min-w-0 break-words">
                          <strong>OC {o.oc}</strong> <span className="text-tinta-suave">· {o.proveedor}</span>
                        </span>
                        <span className="tabular-nums text-tinta-suave">{unidades(o.unidades)} u</span>
                      </p>
                      <ul className="mt-1 space-y-0.5">
                        {o.filas.map((f) => (
                          <li key={f.clave} className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
                            <span className="min-w-0 break-words">
                              {f.gml} <span className="text-tinta-suave">· {f.marca}</span>
                            </span>
                            <span className="whitespace-nowrap tabular-nums">
                              {unidades(f.unidades)} u · {mesLargo(f.mes)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
