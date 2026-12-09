import type { ReactNode } from "react";

export type Columna<T> = {
  clave: string;
  titulo: string;
  /** Contenido del encabezado cuando necesita algo más que texto (p. ej. un `Badge`); `titulo` sigue siendo el nombre accesible. Si falta, se muestra `titulo`. */
  encabezado?: ReactNode;
  render: (fila: T) => ReactNode;
  className?: string;
  /** Con `ordenActual` y `onOrdenar`, el encabezado se vuelve un botón que ordena por esta columna. */
  ordenable?: boolean;
  /**
   * Columna fija a la izquierda al desplazar en horizontal (va primera en `columnas`). Lleva fondo opaco y una línea a la derecha para que
   * lo que pasa por debajo no asome; el resaltado de fila de `claseFila` no la pinta.
   */
  fija?: boolean;
  /** Unidad de la columna («u», «meses», «filas»…): va en un segundo renglón gris bajo el título, sin mayúsculas. */
  unidad?: string;
};

/** Fija a la izquierda, por encima del resto de las celdas, con la línea del borde como sombra (con `border-collapse` un borde no viaja con la celda). */
const CLASE_FIJA = "sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--color-borde)]";

export type OrdenTabla = { clave: string; dir: "asc" | "desc" };

export function DataTable<T>({
  columnas,
  filas,
  claveFila,
  vacio = "Sin registros.",
  cargando = false,
  claseFila,
  filaActual,
  ordenActual,
  onOrdenar,
  etiqueta,
}: {
  columnas: Columna<T>[];
  filas: T[];
  claveFila: (fila: T) => string;
  /** Texto (o contenido, p. ej. con un botón «Ver todas») cuando no hay filas. */
  vacio?: ReactNode;
  cargando?: boolean;
  /** Clase extra por fila (p. ej. para resaltar las que hay que corregir). */
  claseFila?: (fila: T) => string | undefined;
  /** Fila «actual» (p. ej. la que viene de un enlace): lleva `aria-current="true"`; el resaltado visual va en `claseFila`. */
  filaActual?: (fila: T) => boolean;
  /** Orden vigente; las columnas `ordenable` lo muestran con una flecha. */
  ordenActual?: OrdenTabla;
  /** Se llama con la clave de la columna pulsada; quien usa la tabla decide el sentido. */
  onOrdenar?: (clave: string) => void;
  /** Nombre accesible de la tabla (`aria-label`), para quien lee con lector de pantalla y salta de tabla en tabla. */
  etiqueta?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-borde">
      <table className="w-full text-sm" aria-label={etiqueta}>
        <thead className="bg-neutro-suave text-left text-xs uppercase tracking-wide text-tinta-suave">
          <tr>
            {columnas.map((c) => {
              const ordenable = Boolean(c.ordenable && onOrdenar);
              const activa = ordenable && ordenActual?.clave === c.clave;
              return (
                <th
                  key={c.clave}
                  scope="col"
                  className={`px-3 py-2 font-medium ${c.fija ? `${CLASE_FIJA} bg-neutro-suave` : ""} ${c.className ?? ""}`}
                  aria-sort={activa ? (ordenActual?.dir === "asc" ? "ascending" : "descending") : ordenable ? "none" : undefined}
                >
                  {ordenable ? (
                    <button
                      type="button"
                      onClick={() => onOrdenar?.(c.clave)}
                      className="inline-flex items-center gap-1 rounded-sm uppercase tracking-wide hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca"
                      title={`Ordenar por ${c.titulo.toLowerCase()}`}
                    >
                      {c.titulo}
                      <span aria-hidden className={activa ? "text-tinta" : "opacity-40"}>
                        {activa ? (ordenActual?.dir === "asc" ? "▲" : "▼") : "↕"}
                      </span>
                    </button>
                  ) : (
                    (c.encabezado ?? c.titulo)
                  )}
                  {c.unidad && <span className="block text-[11px] font-normal normal-case tracking-normal">{c.unidad}</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-borde">
          {cargando && (
            <tr>
              <td colSpan={columnas.length} className="px-3 py-6 text-center text-tinta-suave">
                Cargando…
              </td>
            </tr>
          )}
          {!cargando && filas.length === 0 && (
            <tr>
              <td colSpan={columnas.length} className="px-3 py-6 text-center text-tinta-suave">
                {vacio}
              </td>
            </tr>
          )}
          {!cargando &&
            filas.map((fila) => (
              <tr key={claveFila(fila)} className={claseFila?.(fila) ?? "hover:bg-fondo/60"} aria-current={filaActual?.(fila) ? "true" : undefined}>
                {columnas.map((c) => (
                  <td key={c.clave} className={`px-3 py-2 align-middle ${c.fija ? `${CLASE_FIJA} bg-superficie` : ""} ${c.className ?? ""}`}>
                    {c.render(fila)}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
