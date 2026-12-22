import { Ayuda } from "@/components/ui/ayuda";
import { colorDeMes } from "@/components/compras/agrupadores/vista-tarjetas";
import type { BloqueMonedaHojaPagos, CeldaHojaPagos } from "@/lib/compras/pagos-hoja";
import { AYUDAS_KPI_PAGOS, montoConMoneda, montoOriginal, textoCelda, textoKpi, TITULOS_KPI_PAGOS, type ClaveColumnaPagos } from "@/lib/compras/pagos-vista";
import type { PagoHojaApi } from "@/lib/compras/tipos-api";

/** El color del mes de una columna (08o): el mes de la ventana o `neutro` en Pagado, Vencido, Más adelante y Total. */
export const colorDeColumna = (clave: ClaveColumnaPagos | "total"): string => (clave === "pagado" || clave === "vencido" || clave === "mas_adelante" || clave === "total" ? "neutro" : colorDeMes(clave));

/** Clase de la marca ámbar de «Vencido» (la del `Badge` de aviso: fondo suave, texto en tinta y borde ámbar). */
export const CLASE_AMBAR = "rounded bg-aviso-suave px-1.5 py-0.5 text-tinta ring-1 ring-inset ring-aviso/50";

/**
 * Una celda del cuadro: el total y, si hay, lo sin OC emitida entre paréntesis en el tono claro del color del mes (`--mes-N-claro`, 08o) y
 * en tinta: «12,000 (4,000 sin OC emitida)». Sin partes, «—». En «Vencido», el total va en ámbar; en «Pagado» (E2), en gris.
 */
export function CeldaPagos({ celda, clave, fuerte = false }: { celda: CeldaHojaPagos; clave: ClaveColumnaPagos | "total"; fuerte?: boolean }) {
  const t = textoCelda(celda);
  if (!t) return <span className="text-tinta-suave">—</span>;
  return (
    <span className="num inline-flex flex-col items-end gap-0.5 text-right" data-celda-pagos={clave}>
      <span className={`whitespace-nowrap ${fuerte ? "font-semibold" : ""} ${clave === "vencido" ? CLASE_AMBAR : clave === "pagado" ? "text-tinta-suave" : ""}`}>{t.total}</span>
      {t.sinOc && (
        <span data-color-mes={colorDeColumna(clave)} data-sin-oc-emitida="" className="whitespace-nowrap rounded bg-mes-claro px-1 text-xs text-tinta">
          ({t.sinOc})
        </span>
      )}
    </span>
  );
}

/** E2: el monto que de verdad se gira cuando la hoja está en soles: «US$ 1,000.00». No sale en las partes que ya eran en soles. */
export function MontoOriginal({ p }: { p: PagoHojaApi }) {
  const o = montoOriginal(p);
  return o ? <span className="num whitespace-nowrap text-xs text-tinta-suave">{montoConMoneda(o.monto, o.moneda)}</span> : null;
}

/** Los cuatro KPIs de un bloque de moneda (§4.5). Se apilan en el celular; «Vencido sin marcar como pagado» va en ámbar. */
export function KpisPagos({ bloque }: { bloque: BloqueMonedaHojaPagos }) {
  const claves = ["vencido", "este_mes", "proximos_3_meses", "total_comprometido"] as const;
  return (
    <ul aria-label={`Resumen en ${bloque.moneda}`} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {claves.map((k) => {
        const t = textoKpi(bloque.kpis[k], bloque.moneda);
        const ambar = k === "vencido" && bloque.kpis.vencido.partes > 0;
        return (
          <li key={k} data-kpi-pagos={k} className={`rounded-xl border px-4 py-3 shadow-sm ${ambar ? "border-aviso bg-aviso-suave" : "border-borde bg-superficie"}`}>
            <div className="flex items-center gap-1 text-xs font-medium text-tinta-suave">
              <Ayuda titulo={TITULOS_KPI_PAGOS[k]} forma="linea" disparador={<span>{TITULOS_KPI_PAGOS[k]}</span>}>
                {AYUDAS_KPI_PAGOS[k]}
              </Ayuda>
            </div>
            <p className="num mt-1 text-xl font-semibold text-tinta">{t.cifra}</p>
            <p className="mt-0.5 text-xs text-tinta-suave">{t.nota}</p>
          </li>
        );
      })}
    </ul>
  );
}
