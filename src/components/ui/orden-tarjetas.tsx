import { Button } from "./button";
import { Field, Select } from "./form";
import { claveVigenteOrden, textoSentidoOrden, type OpcionOrden, type OrdenLista } from "./orden-tarjetas-vista";

/**
 * «Ordenar por» y el botón que invierte el sentido, encima de una lista en tarjetas del celular (UX 5 §3.9; al kit en UX 6 §3.4.0). Llama al
 * mismo `onOrdenar` que los encabezados de la tabla: la misma columna invierte el sentido. Sin orden elegido, el botón queda deshabilitado.
 */
export function OrdenTarjetas<C extends string>({
  opciones,
  orden,
  onOrdenar,
  className,
}: {
  opciones: readonly OpcionOrden<C>[];
  orden: OrdenLista<C> | null;
  onOrdenar: (clave: C) => void;
  className?: string;
}) {
  const claveVigente = claveVigenteOrden(opciones, orden);
  const sentido = textoSentidoOrden(claveVigente === "" ? null : orden);
  return (
    <div className={`flex items-end gap-2 ${className ?? ""}`.trim()}>
      <Field label="Ordenar por" className="min-w-0 flex-1">
        <Select value={claveVigente} onChange={(e) => onOrdenar(e.target.value as C)}>
          <option value="" disabled>
            Orden de la lista
          </option>
          {opciones.map((o) => (
            <option key={o.clave} value={o.clave}>
              {o.titulo}
            </option>
          ))}
        </Select>
      </Field>
      <Button
        variante="secundario"
        className="shrink-0"
        aria-label={`${sentido.slice(2)}: invertir el orden`}
        title={claveVigente === "" ? "Elige primero por qué ordenar" : undefined}
        disabled={claveVigente === ""}
        onClick={() => {
          if (claveVigente !== "") onOrdenar(claveVigente);
        }}
      >
        {sentido}
      </Button>
    </div>
  );
}
