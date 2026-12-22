"use client";

import { Badge } from "@/components/ui/badge";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { Modal } from "@/components/ui/modal";
import { fechaPantalla } from "@/lib/formato";
import type { BloqueMonedaHojaPagos, ProveedorHojaAgregado } from "@/lib/compras/pagos-hoja";
import {
  estadoParteHoja,
  hrefCompraHoja,
  montoConMoneda,
  rotuloCompraHoja,
  rotuloParteHoja,
  tarjetasMesPagos,
  textoAvisosParte,
  textoCelda,
  textoQuienMarco,
} from "@/lib/compras/pagos-vista";
import { ETIQUETA_TIPO_PAGO } from "@/lib/compras/tipos-api";
import type { Mes, Moneda } from "@/lib/compras/tipos";
import { CLASE_AMBAR, colorDeColumna, MontoOriginal } from "./celdas-pagos";
import { AccionesParte, type AccionesParteHoja } from "./cuadro-pagos";

/** Total de una tarjeta o de un renglón: el monto y lo sin OC emitida entre paréntesis, en el tono claro del mes. */
function TotalTarjeta({ celda, color, ambar = false, gris = false }: { celda: Parameters<typeof textoCelda>[0]; color: string; ambar?: boolean; gris?: boolean }) {
  const t = textoCelda(celda);
  if (!t) return <span className="text-tinta-suave">—</span>;
  return (
    <span className="num inline-flex flex-wrap items-baseline justify-end gap-1 text-right">
      <span className={`whitespace-nowrap ${ambar ? CLASE_AMBAR : gris ? "text-tinta-suave" : ""}`}>{t.total}</span>
      {t.sinOc && (
        <span data-color-mes={color} data-sin-oc-emitida="" className="whitespace-nowrap rounded bg-mes-claro px-1 text-xs text-tinta">
          ({t.sinOc})
        </span>
      )}
    </span>
  );
}

/**
 * Celular (390 px, §4.5): en lugar del cuadro, una tarjeta por mes (primero «Vencido»), con el total, el desglose por tipo y los proveedores
 * ordenados por monto (hasta 5, con «+N»). Tocar un proveedor abre su detalle (`DetalleProveedorModal`). Con «Mostrar
 * pagados» (E2), la última tarjeta es «Pagado», en gris y aparte: no suma en lo comprometido. Sin scroll horizontal.
 */
export function TarjetasPorMes({ bloque, proveedores, meses, onAbrirProveedor }: { bloque: BloqueMonedaHojaPagos; proveedores?: readonly ProveedorHojaAgregado[]; meses: readonly Mes[]; onAbrirProveedor: (proveedorId: string) => void }) {
  const tarjetas = tarjetasMesPagos(bloque, meses, proveedores);
  if (tarjetas.length === 0) return <p className="text-sm text-tinta-suave">Nada por pagar con estos filtros.</p>;
  return (
    <ul className="space-y-3" aria-label={`Pagos por mes en ${bloque.moneda}`}>
      {tarjetas.map((t) => {
        const color = colorDeColumna(t.clave);
        const ambar = t.clave === "vencido";
        const gris = t.clave === "pagado";
        return (
          <li
            key={t.clave}
            data-tarjeta-mes-pagos={t.clave}
            data-color-mes={color}
            className={`min-w-0 rounded-xl border p-3 shadow-sm ${gris ? "bg-neutro-suave" : "bg-superficie"} ${ambar ? "border-aviso" : "border-borde"}`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <h4 className={`text-base font-semibold ${ambar ? "text-tinta" : ""}`}>{ambar ? <span className={CLASE_AMBAR}>{t.titulo}</span> : t.titulo}</h4>
              <TotalTarjeta celda={t.celda} color={color} ambar={ambar} gris={gris} />
            </div>
            <dl className="mt-2 space-y-1 text-sm">
              {t.porTipo.map((x) => (
                <div key={x.tipo} className="flex items-baseline justify-between gap-2">
                  <dt className="text-tinta-suave">{ETIQUETA_TIPO_PAGO[x.tipo]}</dt>
                  <dd>
                    <TotalTarjeta celda={x.celda} color={color} gris={gris} />
                  </dd>
                </div>
              ))}
            </dl>
            <ul className="mt-2 divide-y divide-borde border-t border-borde" aria-label={`Proveedores de ${t.titulo}`}>
              {t.proveedores.map((p) => (
                <li key={p.proveedor.id}>
                  <button
                    type="button"
                    onClick={() => onAbrirProveedor(p.proveedor.id)}
                    className="flex min-h-11 w-full items-center justify-between gap-2 py-1.5 text-left text-sm hover:text-marca-oscura focus-visible:outline-2 focus-visible:outline-marca"
                  >
                    <span className="min-w-0 truncate font-medium">{p.proveedor.nombre}</span>
                    <TotalTarjeta celda={p.celda} color={color} gris={gris} />
                  </button>
                </li>
              ))}
            </ul>
            {t.mas > 0 && <p className="mt-1 text-xs text-tinta-suave">+{t.mas} {t.mas === 1 ? "proveedor más" : "proveedores más"} (en el Excel o en una pantalla más ancha)</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** El detalle de un proveedor en el celular (§4.5): sus compras y sus partes, con [Marcar pagado] o [Desmarcar]. */
export function DetalleProveedorModal({
  proveedor,
  moneda,
  hoy,
  acciones,
  onCerrar,
}: {
  proveedor: ProveedorHojaAgregado;
  moneda: Moneda;
  hoy: string;
  acciones: AccionesParteHoja;
  onCerrar: () => void;
}) {
  return (
    <Modal titulo={proveedor.proveedor.nombre} descripcion={`Pagos comprometidos en ${moneda}, por compra.`} onCerrar={onCerrar} pantallaCompleta ancho="max-w-2xl">
      <div className="space-y-4">
        {proveedor.compras.map((c) => (
          <section key={c.compra.id} className="space-y-2" data-compra-hoja={c.compra.numero}>
            <div>
              <h3 className="text-sm font-semibold">{rotuloCompraHoja(c.compra)}</h3>
              <p className="text-xs text-tinta-suave">Registrada por {c.compra.registrada_por ?? "—"}</p>
              <EnlaceFila href={hrefCompraHoja(c.compra.id)} className="inline-flex min-h-11 items-center text-sm font-medium text-marca-oscura underline underline-offset-2">
                Ver compra
              </EnlaceFila>
            </div>
            <ul className="divide-y divide-borde rounded-lg border border-borde">
              {c.partes.map((p) => {
                const e = estadoParteHoja(p, hoy);
                const avisos = textoAvisosParte(p.avisos);
                const quien = textoQuienMarco(p);
                return (
                  <li key={p.id} className="space-y-1 p-3 text-sm" data-parte-hoja={p.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium">{rotuloParteHoja(p)}</span>
                      <span className={`num whitespace-nowrap ${p.pagado ? "text-tinta-suave line-through" : "font-semibold"}`}>{montoConMoneda(p.monto, moneda)}</span>
                    </div>
                    <div className="text-right empty:hidden">
                      <MontoOriginal p={p} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-tinta-suave">
                      <span>Fecha probable {fechaPantalla(p.fecha)}</span>
                      <Badge tono={e.tono}>{e.texto}</Badge>
                      {!c.compra.firme && !c.compra.cancelada && <Badge tono="neutro">Sin OC emitida</Badge>}
                    </div>
                    {quien && <p className="text-xs text-tinta-suave">{quien}</p>}
                    {p.nota && <p className="text-xs text-tinta-suave">{p.nota}</p>}
                    {avisos !== "" && <p className="text-xs text-tinta">{avisos}</p>}
                    <AccionesParte p={p} acciones={acciones} />
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
