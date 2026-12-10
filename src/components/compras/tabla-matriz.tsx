import type { ReactNode } from "react";
import { Ayuda } from "@/components/ui/ayuda";
import { ETIQUETA_SENAL, type Senal } from "@/lib/flujo/tipos-api";
import { AYUDA_SENAL } from "./formato";
import { encabezadoColumna, type CeldaMatriz, type ColumnaMatriz, type FilaMatriz, type TonoCelda } from "./matriz";

const CLASE_TONO: Record<TonoCelda, string> = {
  normal: "text-tinta",
  alerta: "font-semibold text-alerta",
  marca: "font-semibold text-marca-oscura",
  exito: "text-exito",
  suave: "text-tinta-suave",
};

/**
 * Franja de la señal de cada mes (informe de UX, A4): rojo = falta, rojo con trama = quiebre, azul = exceso, gris = sin demanda o sin curva,
 * sin color = al día. Solo tokens del tema (la trama mezcla `alerta` y `tinta`).
 */
const CLASE_FRANJA: Record<Senal, string> = {
  falta: "bg-alerta/70",
  quiebre: "bg-[repeating-linear-gradient(135deg,var(--color-alerta)_0_3px,var(--color-tinta)_3px_5px)]",
  exceso: "bg-marca",
  al_dia: "",
  sin_demanda: "bg-neutro-suave ring-1 ring-inset ring-borde",
  sin_curva: "bg-neutro-suave ring-1 ring-inset ring-borde",
};

const LEYENDA: readonly Senal[] = ["falta", "quiebre", "exceso"];

const CLASE_PUNTO = { alerta: "bg-alerta", marca: "bg-marca" } as const;

/**
 * Ancho y relleno de la columna fija (UX 5, ficha `ux4-kit-y-accesibilidad.md` §3.8; decisión 446): 120 px con `px-2` en el celular, para que
 * la columna no se coma medio teléfono; desde 768 px, como antes (256 a 288 px con `px-3`). La misma clase va en el encabezado y en cada fila.
 */
export const CLASE_COLUMNA_MAGNITUD = "w-30 min-w-30 max-w-30 px-2 md:w-64 md:min-w-64 md:max-w-72 md:px-3";

/**
 * Rótulo de un renglón. Con `ayuda` o con `etiquetaCorta`, el rótulo es el disparador de una `Ayuda` (§3.6.2): el recuadro lleva el rótulo
 * completo como título y la definición como texto, y se abre con clic o toque (sustituye al `title=` de antes, que no existe en táctil). Con
 * corta, la corta se ve por debajo de 768 px y la completa desde ahí. Sin una ni otra, el rótulo queda como texto.
 */
function RotuloFila({ fila }: { fila: FilaMatriz }) {
  const punto = fila.punto && <span aria-hidden className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${CLASE_PUNTO[fila.punto]}`} />;
  if (fila.ayuda === undefined && fila.etiquetaCorta === undefined) {
    return (
      <>
        {punto}
        {fila.etiqueta}
      </>
    );
  }
  const texto: ReactNode =
    fila.etiquetaCorta === undefined ? (
      fila.etiqueta
    ) : (
      <>
        <span className="md:hidden">{fila.etiquetaCorta}</span>
        <span className="hidden md:inline">{fila.etiqueta}</span>
      </>
    );
  return (
    <Ayuda
      titulo={fila.etiqueta}
      disparador={
        <>
          {punto}
          {texto}
        </>
      }
    >
      {fila.ayuda}
    </Ayuda>
  );
}

/**
 * Leyenda única de la franja de señal, arriba de la tabla. UX 7 (§3.4.3): cada ítem (franja + palabra) es el disparador de una `Ayuda` en línea
 * con la definición de la señal, que se abre con clic o toque. Es un `div` y no un `<p>`: el recuadro de la `Ayuda` es un `div`.
 */
function LeyendaSenal() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-tinta-suave">
      <span>Señal del mes:</span>
      {LEYENDA.map((s) => (
        <Ayuda
          key={s}
          forma="linea"
          titulo={ETIQUETA_SENAL[s]}
          disparador={
            <>
              <span aria-hidden className={`inline-block h-2 w-5 rounded-sm ${CLASE_FRANJA[s]}`} />
              {ETIQUETA_SENAL[s]}
            </>
          }
        >
          {AYUDA_SENAL[s]}
        </Ayuda>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="inline-block h-2 w-5 rounded-sm ring-1 ring-inset ring-borde" />
        sin color: al día
      </span>
    </div>
  );
}

/**
 * Tabla de meses en columnas y magnitudes en filas (ficha 08 §4.3). La primera columna queda fija al desplazar en horizontal, así en el
 * celular el nombre de la magnitud no se pierde; el scroll es del contenedor, nunca de la página. Los meses cerrados llevan un fondo
 * suave y el último mes publicado (`k'`) cierra el bloque con una línea más gruesa. El renglón «Señal» se pinta como una franja de color
 * por mes con su leyenda arriba (el texto queda para el lector de pantalla), y el IMI fuera de rango lleva flecha (▼ / ▲) además del color.
 */
export function TablaMatriz({ columnas, filas, titulo }: { columnas: readonly ColumnaMatriz[]; filas: readonly FilaMatriz[]; titulo: string }) {
  const esCerrado = (c: ColumnaMatriz) => c.fase !== "horizonte";
  const claseColumna = (c: ColumnaMatriz) => `${esCerrado(c) ? "bg-neutro-suave/60" : ""} ${c.fase === "k" ? "border-r-2 border-borde" : ""}`;
  const conSenal = filas.some((f) => f.celdas.some((c) => c.senal !== undefined));
  const celda = (c: CeldaMatriz) => {
    if (c.senal !== undefined) {
      return (
        // `relative`: el `sr-only` es absoluto y, sin un ancestro posicionado, se saldría del contenedor que desplaza y ensancharía la página.
        <span className="relative block" title={`${ETIQUETA_SENAL[c.senal]}: ${AYUDA_SENAL[c.senal]}`}>
          <span aria-hidden className={`block h-2 min-w-8 rounded-sm ${CLASE_FRANJA[c.senal]}`} />
          <span className="sr-only">{c.texto}</span>
        </span>
      );
    }
    return (
      <span title={c.ayuda} className={`relative ${CLASE_TONO[c.tono ?? "normal"]}`}>
        {c.texto}
        {c.indicador && (
          <>
            <span aria-hidden className="ml-0.5 text-[0.7em]">
              {c.indicador.simbolo}
            </span>
            <span className="sr-only">, {c.indicador.lectura}</span>
          </>
        )}
      </span>
    );
  };
  return (
    <div className="space-y-2">
      {conSenal && <LeyendaSenal />}
      <div className="overflow-x-auto rounded-lg border border-borde">
        <table className="w-max min-w-full text-sm">
          <caption className="sr-only">{titulo}</caption>
          <thead className="text-xs text-tinta-suave">
            <tr>
              <th scope="col" className={`sticky left-0 z-10 border-b border-borde bg-neutro-suave py-2 text-left font-medium ${CLASE_COLUMNA_MAGNITUD}`}>
                <span className="uppercase tracking-wide">Magnitud</span>
                <span className="block text-[11px] font-normal md:hidden">u · IMI en meses</span>
                <span className="hidden text-[11px] font-normal md:block">en unidades, salvo el IMI (meses)</span>
              </th>
              {columnas.map((c) => (
                <th key={c.periodo} scope="col" className={`whitespace-nowrap border-b border-borde px-3 py-2 text-right font-medium ${esCerrado(c) ? "bg-neutro-suave" : "bg-neutro-suave/40"} ${c.fase === "k" ? "border-r-2" : ""}`}>
                  {encabezadoColumna(c)}
                  {c.fase === "k" && <span className="block text-[10px] font-normal normal-case">último publicado</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-borde">
            {filas.map((f) => {
              const franja = f.celdas.some((c) => c.senal !== undefined);
              return (
                <tr key={f.clave} className={f.fuerte ? "bg-superficie" : "bg-superficie/60"}>
                  <th
                    scope="row"
                    className={`sticky left-0 z-10 break-words border-r border-borde bg-superficie text-left text-xs leading-snug ${CLASE_COLUMNA_MAGNITUD} ${franja ? "py-1" : "py-1.5"} ${f.fuerte ? "font-semibold text-tinta" : "font-normal text-tinta-suave"}`}
                  >
                    <RotuloFila fila={f} />
                  </th>
                  {f.celdas.map((c, i) => (
                    <td key={columnas[i]?.periodo ?? i} className={`whitespace-nowrap px-3 text-right num ${franja ? "py-1 align-middle" : "py-1.5"} ${claseColumna(columnas[i])}`}>
                      {celda(c)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
