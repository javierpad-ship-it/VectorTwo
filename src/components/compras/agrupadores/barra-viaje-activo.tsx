"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Select } from "@/components/ui/form";
import type { OpcionViajeApi } from "@/lib/compras/agrupadores/tipos-api";
import { etiquetaViaje, viajesParaSelector, VIAJE_SIN_VIAJE, VIAJE_TODOS } from "./vista-agrupadores";

/** La explicación del viaje activo (la franja la muestra siempre; la variante compacta, detrás del «?»). */
export const TEXTO_AYUDA_VIAJE_ACTIVO =
  "Las listas de Compras y de Viajes y embarques muestran solo este viaje. Huecos y Flujo mensual no cambian: se compra por oportunidad.";

/**
 * Barra del viaje activo (ficha 08b §3.8 y §4): «Todos», «Sin viaje (locales)» y los viajes abiertos y cerrados (los cerrados al final,
 * marcados). Filtra Compras, Viajes y embarques y Sin agrupador; NO filtra Huecos ni Flujo (decisión 2: se compra por oportunidad). Es una
 * preferencia por navegador: no da ni quita permisos. Presentacional: quien la usa le pasa el valor y `onCambiar` (`useViajeActivo`).
 *
 * UX 3 (§4.3, punto 4, y §5.5; decisión 413): la variante `compacta` es un selector más de la fila de campos del Registro de compras, con la
 * etiqueta «Viaje activo» y a su lado un botón «?» (`aria-expanded`, `aria-controls`) que despliega debajo la explicación de siempre. Su único
 * estado propio es esa explicación abierta o plegada (nace plegada). Viajes y embarques sigue con la franja. La variante compacta va DENTRO
 * de una rejilla (la fila de campos de `BarraFiltros`): pinta la celda y, como hermanos, la explicación y el error a todo el ancho.
 */
export function BarraViajeActiva({
  valor,
  viajes,
  onCambiar,
  ocupado = false,
  error,
  onCerrarError,
  compacta = false,
}: {
  valor: string;
  viajes: readonly OpcionViajeApi[];
  onCambiar: (viajeId: string) => void;
  ocupado?: boolean;
  error?: string | null;
  onCerrarError?: () => void;
  /** UX 3: selector de la fila de campos del Registro, con la explicación detrás de un «?». */
  compacta?: boolean;
}) {
  const opciones = viajesParaSelector(viajes);
  const generado = useId().replace(/[^\w-]/g, "");
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  const selector = (describe: string, id?: string) => (
    <Select id={id} value={valor} onChange={(e) => onCambiar(e.target.value)} disabled={ocupado} aria-describedby={describe}>
      <option value={VIAJE_TODOS}>Todos los viajes</option>
      <option value={VIAJE_SIN_VIAJE}>Sin viaje (locales)</option>
      {opciones.map((v) => (
        <option key={v.id} value={v.id}>
          {etiquetaViaje(v)}
        </option>
      ))}
    </Select>
  );

  if (compacta) {
    const idEtiqueta = `viaje-activo-${generado}`;
    const idAyuda = `ayuda-viaje-activo-${generado}`;
    // La celda mide lo mismo que un `Field` (etiqueta de 20 px + 4 px + control): la explicación y el error NO van dentro, sino como hermanos
    // con `order-last col-span-full`, en una fila propia debajo de la rejilla de campos. Así abrir el «?» no mueve los demás controles. En
    // táctil el «?» mide 44 px y la etiqueta baja al pie de su fila (`items-end`): con la rejilla en `items-end`, «Viaje activo» y su selector
    // quedan a la altura de «Proveedor» y el suyo.
    return (
      <>
        <div className="min-w-0">
          <div className="mb-1 flex items-end justify-between gap-2">
            <label htmlFor={idEtiqueta} className="block text-sm font-medium text-tinta">
              Viaje activo
            </label>
            <button
              type="button"
              aria-label="Qué es el viaje activo"
              aria-expanded={ayudaAbierta}
              aria-controls={idAyuda}
              onClick={() => setAyudaAbierta((a) => !a)}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-borde text-xs font-semibold text-tinta-suave hover:bg-neutro-suave hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:h-11 tactil:w-11"
            >
              ?
            </button>
          </div>
          {selector(idAyuda, idEtiqueta)}
        </div>
        <p id={idAyuda} hidden={!ayudaAbierta} className="order-last col-span-full text-xs text-tinta-suave">
          {TEXTO_AYUDA_VIAJE_ACTIVO}
        </p>
        {error && (
          <div className="order-last col-span-full">
            <Alert onCerrar={onCerrarError}>{error}</Alert>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2 rounded-lg border border-borde bg-superficie px-4 py-3">
        <label className="block min-w-0 flex-1 basis-64">
          <span className="mb-1 block text-sm font-medium text-tinta">Viaje activo</span>
          {selector("ayuda-viaje-activo")}
        </label>
        <p id="ayuda-viaje-activo" className="min-w-0 flex-[2] basis-72 text-xs text-tinta-suave">
          {TEXTO_AYUDA_VIAJE_ACTIVO}
        </p>
      </div>
      {error && <Alert onCerrar={onCerrarError}>{error}</Alert>}
    </div>
  );
}
