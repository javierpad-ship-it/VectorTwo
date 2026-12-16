import type { ReactNode } from "react";
import type { Columna } from "./data-table";

/**
 * UX 6 (§3.4.2): separa las columnas de una tabla en las de datos y la de acción (`clave === "accion"`), para pintar la misma fila como
 * tarjeta en el celular sin repetir definiciones. Puro.
 */
export function camposTarjeta<T>(columnas: readonly Columna<T>[]): { datos: Columna<T>[]; accion: Columna<T> | null } {
  return {
    datos: columnas.filter((c) => c.clave !== "accion"),
    accion: columnas.find((c) => c.clave === "accion") ?? null,
  };
}

/** Las columnas de datos con las de `primero` delante (en ese orden) y el resto en el orden de la tabla. Puro. */
export function ordenarCampos<T>(datos: readonly Columna<T>[], primero: readonly string[] = []): Columna<T>[] {
  const delante = primero.map((k) => datos.find((c) => c.clave === k)).filter((c): c is Columna<T> => c !== undefined);
  return [...delante, ...datos.filter((c) => !primero.includes(c.clave))];
}

const SPAN: Record<1 | 2 | 3, string> = { 1: "", 2: "col-span-2", 3: "col-span-3" };

/**
 * UX 6 (§3.4.2, decisión 448): las filas de una `DataTable` como tarjetas, armadas desde **las mismas columnas**. Cada dato lleva de rótulo
 * el `titulo` de su columna (11 px) y su `render`; la acción va al pie, ocupando el ancho y con 44 px de alto. Si el `render` de la acción
 * da `null` (la fila no admite acción), no hay pie. Sin filas no pinta nada: el vacío lo pinta quien la usa, una sola vez.
 */
export function TarjetasDeColumnas<T>({
  columnas,
  filas,
  claveFila,
  etiqueta,
  primero,
  ancho,
  className = "space-y-2",
}: {
  columnas: readonly Columna<T>[];
  filas: readonly T[];
  claveFila: (fila: T) => string;
  /** Nombre accesible de la lista (`aria-label`). */
  etiqueta: string;
  /** Claves que van delante, en ese orden (p. ej. el mes y el estado). */
  primero?: readonly string[];
  /** Cuántas de las tres columnas de la rejilla ocupa cada dato (por defecto una). */
  ancho?: Partial<Record<string, 1 | 2 | 3>>;
  className?: string;
}) {
  if (filas.length === 0) return null;
  const { datos, accion } = camposTarjeta(columnas);
  const campos = ordenarCampos(datos, primero);
  return (
    <ul className={className} aria-label={etiqueta}>
      {filas.map((fila) => {
        const pie = accion ? accion.render(fila) : null;
        return (
          <li key={claveFila(fila)} className="rounded-lg border border-borde bg-superficie p-3">
            <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
              {campos.map((c) => (
                <div key={c.clave} className={`min-w-0 ${SPAN[ancho?.[c.clave] ?? 1]}`.trim()}>
                  {c.tituloOculto ? (
                    // UX 10 · B4: la tarjeta se ve como antes (sin rótulo) y el dato conserva su nombre para el lector.
                    <dt className="sr-only">{c.titulo}</dt>
                  ) : (
                    <dt className="text-[11px] leading-tight text-tinta-suave">
                      {c.titulo}
                      {c.unidad && <span> · {c.unidad}</span>}
                    </dt>
                  )}
                  <dd className="mt-0.5 break-words text-sm text-tinta">{c.render(fila)}</dd>
                </div>
              ))}
            </dl>
            {hayContenido(pie) && <div className="mt-3 [&>*]:w-full [&>*]:min-h-11 [&>*]:flex [&>*]:items-center [&>*]:justify-center">{pie}</div>}
          </li>
        );
      })}
    </ul>
  );
}

const hayContenido = (n: ReactNode): boolean => n !== null && n !== undefined && n !== false && n !== "";
