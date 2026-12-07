/** Ayuda de la columna «Posibles» (ficha 08h §4.5): compras antes de la OC, que se muestran en gris y no entran en ninguna cifra firme. */
export const AYUDA_POSIBLES = "compras antes de la OC: no suman al stock ni al IMI";

/**
 * Encabezado «Posibles» en gris, con la ayuda en el `title` y para el lector de pantalla. El `relative` es necesario: el texto `sr-only` va en
 * `position: absolute` y, sin un ancestro posicionado, se escapa del `overflow-x-auto` de la tabla y ensancha la página en el celular.
 */
export function EncabezadoPosibles() {
  return (
    <span className="relative cursor-help text-tinta-suave underline decoration-dotted underline-offset-2" title={`Posibles: ${AYUDA_POSIBLES}`}>
      Posibles<span className="sr-only"> ({AYUDA_POSIBLES})</span>
    </span>
  );
}
