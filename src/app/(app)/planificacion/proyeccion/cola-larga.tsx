"use client";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { DISPONIBILIDAD_MINIMA, type ColaLargaApi } from "@/lib/proyeccion/tipos-api";
import { ADVERTENCIA_SURTIDO_PARCIAL, datosColaLarga, ETIQUETA_VEREDICTO, formatearAvance, textoAvisoBajoMinimo } from "./vista";

/**
 * Validación de disponibilidad de una fila de cola larga (0.10.1): cuánto de lo que se debió vender estuvo con stock, y la
 * venta corregida `A_f` por disponibilidad y estacionalidad. Con veredicto «para revisión» la propuesta (método 6) aplica la demanda corregida solo
 * a los meses que faltan, con piso del avance normal, que va al lado; «bajo el mínimo» no corrige y `A_f` solo informa. La disponibilidad es un proxy mensual: una
 * tienda sin stock puede ser un quiebre o una línea que no se surte en esa tienda.
 */
export function ColaLargaDetalle({ cola, minima = DISPONIBILIDAD_MINIMA }: { cola: ColaLargaApi; /** `disponibilidad_minima` de la proyección (07h §8.1 a). */ minima?: number }) {
  const revision = cola.veredicto === "revision";
  const bajoMinimo = cola.veredicto === "bajo_minimo";
  return (
    <section className="space-y-3 rounded-lg border border-borde bg-superficie p-4" aria-label="Validación de disponibilidad de la cola larga">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Cola larga · disponibilidad</h3>
        <Badge tono={revision || bajoMinimo ? "alerta" : cola.veredicto === "cierra_con_quiebres" ? "marca" : "neutro"}>{ETIQUETA_VEREDICTO[cola.veredicto]}</Badge>
      </header>
      {cola.veredicto === "sin_dato" ? (
        <p className="text-sm text-tinta-suave">No hay stock cargado de esta fila en los últimos doce meses: no se pudo medir la disponibilidad, así que se trata como cola larga normal.</p>
      ) : (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-5">
          {datosColaLarga(cola).map((d) => (
            <div key={d.rotulo}>
              <dt className="text-xs text-tinta-suave">{d.rotulo}</dt>
              <dd className="font-mono tabular-nums">{d.valor}</dd>
            </div>
          ))}
        </dl>
      )}
      {revision && (
        <p className="text-sm">
          La propuesta de esta fila corrige <span className="font-medium">solo los meses que faltan</span> del año con la demanda corregida (la venta anual corregida por disponibilidad y estacionalidad), sin bajar nunca del avance normal. En «Tu decisión», al lado de la propuesta, va la cifra que saldría con el avance normal, solo como referencia.
        </p>
      )}
      {bajoMinimo && (
        <p className="text-sm">
          {textoAvisoBajoMinimo(cola, minima)}. La propuesta es la del avance normal; la demanda corregida solo informa lo que habría propuesto la corrección. Esta fila no bloquea el cierre por sí sola.
        </p>
      )}
      {(revision || cola.veredicto === "cierra_con_quiebres") && <Alert tono="info">{ADVERTENCIA_SURTIDO_PARCIAL}</Alert>}
      <p className="text-xs text-tinta-suave">Disponibilidad = tienda-meses con stock al cierre del mes ÷ tienda-meses totales (proxy mensual: la carga de venta y stock no trae días con stock). Bajo la disponibilidad mínima ({formatearAvance(minima)}) no se corrige.</p>
    </section>
  );
}
