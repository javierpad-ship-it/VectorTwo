import { DataTable, type Columna } from "./data-table";

/** Agrupa filas por una clave conservando el orden de llegada de los grupos y de las filas. */
export function agruparFilas<T>(filas: readonly T[], clave: (f: T) => string): { grupo: string; filas: T[] }[] {
  const m = new Map<string, T[]>();
  for (const f of filas) {
    const k = clave(f);
    const l = m.get(k);
    if (l) l.push(f);
    else m.set(k, [f]);
  }
  return [...m.entries()].map(([grupo, f]) => ({ grupo, filas: f }));
}

/**
 * Tabla agrupada y plegada: un `<details>` por grupo con el conteo en el resumen (en 390 px cada grupo se abre a demanda, con teclado o toque) y,
 * dentro, un `DataTable` con scroll horizontal. El primer grupo sale abierto. La primera columna fija la pone quien la usa (`className` de la columna).
 */
export function TablaAgrupada<T>({
  etiqueta,
  filas,
  grupo,
  columnas,
  claveFila,
  vacio,
  claseFila,
}: {
  etiqueta: string;
  filas: readonly T[];
  grupo: (f: T) => string;
  columnas: Columna<T>[];
  claveFila: (f: T) => string;
  vacio: string;
  claseFila?: (f: T) => string | undefined;
}) {
  const grupos = agruparFilas(filas, grupo);
  if (grupos.length === 0) return <p className="text-sm text-tinta-suave">{vacio}</p>;
  return (
    <div className="space-y-2">
      {grupos.map((g, i) => (
        <details key={g.grupo} open={i === 0} className="rounded-lg border border-borde">
          <summary className="min-h-11 cursor-pointer px-3 py-2.5 text-sm font-medium text-tinta">
            {g.grupo} <span className="font-mono tabular-nums text-tinta-suave">({g.filas.length})</span>
          </summary>
          <div className="px-2 pb-2">
            <DataTable etiqueta={`${etiqueta} · ${g.grupo}`} columnas={columnas} filas={g.filas} claveFila={claveFila} claseFila={claseFila} />
          </div>
        </details>
      ))}
    </div>
  );
}
