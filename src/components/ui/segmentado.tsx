/**
 * Selector segmentado: dos o tres opciones excluyentes pegadas, cada una un botón con `aria-pressed` (08p, el «monto / %» de una parte de pago).
 * Para elegir CÓMO se escribe un dato junto al campo, no para filtrar (eso son los `Chips`). Cada opción mide 40 px de alto y al menos 44 de
 * ancho; en el celular y en pantallas táctiles, 44 px de alto (`tactil:`). Una opción deshabilitada dice por qué en `titulo`.
 */
export type OpcionSegmentada<T extends string> = { id: T; texto: string; deshabilitada?: boolean; titulo?: string };

export function Segmentado<T extends string>({
  opciones,
  valor,
  onCambiar,
  etiqueta,
  deshabilitado = false,
  className = "",
}: {
  opciones: readonly OpcionSegmentada<T>[];
  valor: T;
  onCambiar: (v: T) => void;
  /** Nombre accesible del grupo. */
  etiqueta: string;
  deshabilitado?: boolean;
  className?: string;
}) {
  return (
    <div role="group" aria-label={etiqueta} className={`flex shrink-0 rounded-md border border-borde-control ${className}`}>
      {opciones.map((o) => {
        const activo = o.id === valor;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={activo}
            disabled={deshabilitado || o.deshabilitada}
            title={o.titulo}
            onClick={() => onCambiar(o.id)}
            className={`h-10 min-w-11 px-3 text-sm font-medium first:rounded-l-md last:rounded-r-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca disabled:cursor-not-allowed disabled:opacity-50 tactil:min-h-11 ${
              activo ? "bg-marca text-white" : "bg-superficie text-tinta hover:bg-neutro-suave"
            }`}
          >
            {o.texto}
          </button>
        );
      })}
    </div>
  );
}
