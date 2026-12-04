"use client";

import { Button } from "@/components/ui/button";
import { Chips } from "@/components/ui/chips";
import { Field, Input, Select } from "@/components/ui/form";
import { mesLargo } from "../formato";
import { hayFiltrosEmbarques, PARAMETROS_AGRUPADORES_VACIOS, type ParametrosAgrupadores } from "./vista-agrupadores";
import { ETIQUETA_FILTRO_PENDIENTE, FILTROS_PENDIENTE_PANTALLA, type FiltroPendientePantalla } from "./vista-tarjetas";

/**
 * Filtros de las tarjetas de embarques (ficha 08f §5.1): «Mis embarques» o «Todos» (un filtro, nunca un permiso), los chips Con pendiente
 * (por defecto) · Sin pendiente · Cancelados · Todos (con cuántas tarjetas tendría cada uno), el mes de ingreso al stock y el texto (código,
 * nombre, OC, proveedor, origen). El viaje activo lo pone la barra de arriba. Controlado desde fuera: el panel guarda todo en la URL. `mio` es
 * el valor efectivo (ya resuelto el valor por defecto del comprador).
 */
export function FiltrosEmbarques({
  parametros,
  mio,
  onCambiar,
  meses = [],
  conteos,
}: {
  parametros: ParametrosAgrupadores;
  mio: boolean;
  onCambiar: (c: Partial<ParametrosAgrupadores>) => void;
  /** Meses de ingreso de la lista, para el selector. */
  meses?: readonly string[];
  /** Cuántas tarjetas tendría cada chip con el resto de filtros. */
  conteos?: Record<FiltroPendientePantalla, number>;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Chips
          etiqueta="Pendiente de ingresar"
          items={FILTROS_PENDIENTE_PANTALLA.map((f) => ({ id: f, label: ETIQUETA_FILTRO_PENDIENTE[f], conteo: conteos?.[f] }))}
          activo={parametros.pendiente}
          onCambiar={(id) => onCambiar({ pendiente: id })}
        />
        <Chips
          etiqueta="Responsable"
          items={[
            { id: "mios", label: "Mis embarques" },
            { id: "todos", label: "Todos" },
          ]}
          activo={mio ? "mios" : "todos"}
          onCambiar={(id) => onCambiar({ mio: id === "mios" })}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-3xl">
        <Field label="Buscar">
          <Input value={parametros.q} onChange={(e) => onCambiar({ q: e.target.value })} placeholder="Código, nombre, OC, proveedor u origen" />
        </Field>
        <Field label="Mes de ingreso al stock">
          <Select value={parametros.mesIngreso ?? ""} onChange={(e) => onCambiar({ mesIngreso: e.target.value || null })}>
            <option value="">Todos los meses</option>
            {meses.map((m) => (
              <option key={m} value={m}>
                {mesLargo(m)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {hayFiltrosEmbarques(parametros) && (
        <Button variante="fantasma" tamano="sm" onClick={() => onCambiar({ ...PARAMETROS_AGRUPADORES_VACIOS, pestana: parametros.pestana, mio: false })}>
          Quitar filtros
        </Button>
      )}
    </div>
  );
}
