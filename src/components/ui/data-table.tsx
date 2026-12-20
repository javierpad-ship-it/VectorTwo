import type { ReactNode } from "react";
import {
  ANCHO_COLUMNA_FIJA_TABLA,
  CLASE_COLUMNA_FIJA,
  CLASE_COLUMNA_FIJA_DERECHA,
  CLASE_CONTENEDOR_FIJO,
  CLASE_ENCABEZADO_FIJO,
  CLASE_ESQUINA_ENCABEZADO,
  CLASE_ESQUINA_ENCABEZADO_DERECHA,
  CLASE_ESQUINA_PIE,
  CLASE_ESQUINA_PIE_DERECHA,
  CLASE_PIE_FIJO,
  LINEA_BAJO_ENCABEZADO,
  LINEA_SOBRE_PIE,
  SCROLL_COLUMNA_FIJA_TABLA,
} from "./tabla-fija";
import { Ayuda, CLASE_ENCABEZADO_AYUDA } from "./ayuda";
import { ContenedorDesplazable } from "./contenedor-desplazable";
import { ContenedorFijo } from "./contenedor-fijo";
import { Esqueleto } from "./esqueleto";

/**
 * Ancla del texto oculto (`sr-only`, que es `position: absolute`) de una celda: sin un ancestro posicionado dentro del contenedor que
 * desplaza en horizontal, su caja se mide contra la página y la ensancha (scroll horizontal de toda la pantalla a 375 px en Usuarios y
 * Tiendas). Va en el `<th>` de un título oculto y en la celda de «Cargando…»; una columna `fija` ya es `sticky` (posicionada) y no la lleva.
 * Misma técnica que `CifraImi` (`compras/senal.tsx`) y la tabla mensual de Aprobación de dirección.
 */
export const ANCLA_SR_ONLY = "relative";

/** Clases de una celda del cuerpo de una columna fija (a la izquierda o, 08p, a la derecha), con su fondo opaco; vacío si no es fija. */
function claseFijaCuerpo(c: { fija?: boolean; fijaDerecha?: boolean }): string {
  if (c.fija) return `${CLASE_COLUMNA_FIJA} bg-superficie`;
  if (c.fijaDerecha) return `${CLASE_COLUMNA_FIJA_DERECHA} bg-superficie`;
  return "";
}

/** Anchos de los bloques de los renglones de carga, en un patrón fijo (sin azar: el HTML del servidor y del cliente es el mismo). */
const ANCHOS_CARGA = ["w-16", "w-24", "w-12", "w-20"] as const;

type ColumnaBase<T> = {
  clave: string;
  titulo: string;
  /** Contenido del encabezado cuando necesita algo más que texto (p. ej. un `Badge`); `titulo` sigue siendo el nombre accesible. Si falta, se muestra `titulo`. */
  encabezado?: ReactNode;
  render: (fila: T) => ReactNode;
  className?: string;
  /**
   * Columna fija a la izquierda al desplazar en horizontal (va primera en `columnas`). Lleva fondo opaco y una línea a la derecha para que
   * lo que pasa por debajo no asome; el resaltado de fila de `claseFila` no la pinta. Con `encabezadoFijo`, su contenido mide como máximo
   * 176 px (`ANCHO_COLUMNA_FIJA_TABLA`) y el contenedor reserva ese ancho más el `px-3` de la celda al llevar el foco (`scroll-pl-52`, 208 px).
   */
  fija?: boolean;
  /**
   * 08p (QA 10): columna fija a la DERECHA al desplazar en horizontal (va última en `columnas`; p. ej. «Total»). Fondo opaco, línea a la
   * izquierda y una sombra en el borde que avisa que la tabla sigue por debajo. No se combina con `fija`.
   */
  fijaDerecha?: boolean;
  /**
   * UX 10 · B4 (decisión 503): el título no se ve (columna de botones o de casillas) pero sí se lee: el `<th>` lleva `titulo` en `sr-only`.
   * Nunca `titulo: ""`: un encabezado vacío no tiene nombre accesible.
   */
  tituloOculto?: boolean;
  /** Unidad de la columna («u», «meses», «filas»…): va en un segundo renglón gris bajo el título, sin mayúsculas. */
  unidad?: string;
  /**
   * UX 5 (§3.1.2): contenido de esta columna en la fila de totales (`<tfoot>`). Basta con que una columna lo traiga para que haya pie. La
   * tabla no suma nada: quien la usa calcula los totales con una función pura y los pasa aquí. En la primera columna, si falta, «Total».
   */
  pie?: ReactNode;
  /**
   * Clave del grupo (`grupos` de la tabla) al que pertenece la columna. Las columnas de un mismo grupo van seguidas: llevan encima un
   * encabezado común (`<th colSpan scope="colgroup">`) y una línea a la izquierda que las separa de lo anterior.
   */
  grupo?: string;
};

/**
 * Encabezado agrupado (p. ej. «Cobertura · % líneas» sobre cuatro columnas). `titulo` es el texto (y el nombre de la `Ayuda`); `encabezado`, si
 * llega, lo reemplaza en pantalla; `ayuda` lo vuelve el disparador de una `Ayuda`, como en las columnas.
 */
export type GrupoColumnas = { clave: string; titulo: string; encabezado?: ReactNode; ayuda?: string };

/**
 * Una columna. `ordenable` y `ayuda` se excluyen (UX 7 §3.4.2, decisión 466): el botón de ordenar y el de la `Ayuda` no caben uno dentro del
 * otro, y ningún sitio necesita hoy las dos cosas. Si un día hace falta, el diseño es un «?» hermano del botón de ordenar, nunca dentro.
 */
export type Columna<T> = ColumnaBase<T> &
  (
    | {
        /** Con `ordenActual` y `onOrdenar`, el encabezado se vuelve un botón que ordena por esta columna. */
        ordenable: true;
        ayuda?: never;
      }
    | {
        ordenable?: false;
        /**
         * UX 7 (§3.4.2): definición de la columna. El contenido del encabezado (`encabezado ?? titulo`) se vuelve el disparador de una `Ayuda`
         * del kit (subrayado punteado, se abre con clic, toque, Enter o Espacio) con `titulo` como título del recuadro; la `unidad` sigue
         * debajo, fuera del botón. Solo en columnas no ordenables.
         */
        ayuda?: string;
      }
  );

export type OrdenTabla = { clave: string; dir: "asc" | "desc" };

type PropsComunes<T> = {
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
  /**
   * Encabezados agrupados (indicador de cobertura de Inicio, 2026-12-11). Con alguno en uso, el `<thead>` tiene dos renglones: arriba, un
   * `<th colSpan scope="colgroup">` por cada tramo de columnas seguidas con el mismo `grupo` (y un `<colgroup>` por tramo, para que el `scope`
   * sea exacto); las columnas sin grupo ocupan los dos renglones (`rowSpan={2}`). Cada tramo salvo el primero empieza con una línea a la
   * izquierda (`border-l`) en el encabezado, el cuerpo y el pie. La línea es un borde: con `encabezadoFijo` no viaja con el encabezado.
   */
  grupos?: GrupoColumnas[];
};

/** Un tramo de columnas seguidas: las de un mismo grupo, o las sin grupo que van juntas. */
export type TramoColumnas<T> = { grupo: GrupoColumnas | null; columnas: Columna<T>[] };

/** Tramos de las columnas, en orden. Una clave de `grupo` que no está en `grupos` cuenta como sin grupo. */
export function tramosColumnas<T>(columnas: readonly Columna<T>[], grupos: readonly GrupoColumnas[] = []): TramoColumnas<T>[] {
  const porClave = new Map(grupos.map((g) => [g.clave, g]));
  const tramos: TramoColumnas<T>[] = [];
  for (const c of columnas) {
    const g = (c.grupo !== undefined ? porClave.get(c.grupo) : undefined) ?? null;
    const ultimo = tramos.at(-1);
    if (ultimo && (ultimo.grupo?.clave ?? null) === (g?.clave ?? null)) ultimo.columnas.push(c);
    else tramos.push({ grupo: g, columnas: [c] });
  }
  return tramos;
}

/** Línea que separa un tramo del anterior. */
const SEPARADOR_TRAMO = "border-l border-borde";

/** Una celda del encabezado: un grupo (sobre `n` columnas) o una columna (`filas` = 2 si ocupa los dos renglones de una tabla agrupada). */
type CeldaEncabezado<T> = { tipo: "grupo"; grupo: GrupoColumnas; n: number; primero: boolean; tramo: number } | { tipo: "columna"; c: Columna<T>; filas?: number };

/**
 * Props de `DataTable`. `encabezadoFijo: true` exige `etiqueta`, porque con ella se arma el nombre de la región que desplaza
 * («{etiqueta} (desplazable)», distinto del de la tabla).
 */
export type PropsDataTable<T> = PropsComunes<T> &
  (
    | {
        /** Sin encabezado fijo (por defecto): la tabla de siempre, que desplaza solo en horizontal. */
        encabezadoFijo?: false;
        /** Nombre accesible de la tabla (`aria-label`), para quien lee con lector de pantalla y salta de tabla en tabla. */
        etiqueta?: string;
      }
    | {
        /**
         * UX 5 (§3.1.2, decisión 440): desde 768 px la tabla desplaza también en vertical dentro de un contenedor de alto casi de pantalla
         * completa, con el `<thead>` (y el `<tfoot>`, si hay `pie`) fijos. El contenedor es una región con nombre que recibe el foco.
         */
        encabezadoFijo: true;
        /** Nombre accesible de la tabla (`aria-label`); la región que desplaza se llama «{etiqueta} (desplazable)». */
        etiqueta: string;
      }
  );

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
  encabezadoFijo = false,
  grupos,
}: PropsDataTable<T>) {
  const conPie = columnas.some((c) => c.pie !== undefined) && !cargando && filas.length > 0;
  const conFija = columnas.some((c) => c.fija);
  const tramos = tramosColumnas(columnas, grupos);
  const agrupada = tramos.some((t) => t.grupo !== null);
  /** Primera columna de cada tramo salvo el primero: lleva la línea a la izquierda (solo en una tabla agrupada). */
  const inicios = new Set(agrupada ? tramos.slice(1).map((t) => t.columnas[0].clave) : []);
  const sep = (c: Columna<T>): string => (inicios.has(c.clave) ? ` ${SEPARADOR_TRAMO}` : "");
  /** Con encabezado fijo, el contenido de la columna fija va en un `div` de 176 px como máximo (un `max-w-*` en la celda no limita). */
  const contenidoFijo = (c: Columna<T>, contenido: ReactNode): ReactNode =>
    encabezadoFijo && c.fija ? <div className={ANCHO_COLUMNA_FIJA_TABLA}>{contenido}</div> : contenido;
  /**
   * Renglones del encabezado: uno con todas las columnas o, en una tabla agrupada, dos (arriba los grupos y las columnas sin grupo, que ocupan
   * los dos renglones; abajo las columnas de cada grupo).
   */
  const renglonesEncabezado: CeldaEncabezado<T>[][] = agrupada
    ? [
        tramos.flatMap((t, i): CeldaEncabezado<T>[] =>
          t.grupo ? [{ tipo: "grupo", grupo: t.grupo, n: t.columnas.length, primero: i === 0, tramo: i }] : t.columnas.map((c) => ({ tipo: "columna", c, filas: 2 })),
        ),
        tramos.flatMap((t): CeldaEncabezado<T>[] => (t.grupo ? t.columnas.map((c) => ({ tipo: "columna", c })) : [])),
      ]
    : [columnas.map((c) => ({ tipo: "columna", c }))];
  const tabla = (
    <table className="w-full text-sm" aria-label={etiqueta}>
      {/* En una tabla agrupada, un `<colgroup>` por tramo con grupo y uno por columna sin grupo: el `scope="colgroup"` de cada grupo es exacto. */}
      {agrupada && tramos.flatMap((t, i) => (t.grupo ? [<colgroup key={`cg:g:${i}`} span={t.columnas.length} />] : t.columnas.map((c) => <colgroup key={`cg:c:${c.clave}`} />)))}
      <thead className={`bg-neutro-suave text-left text-xs uppercase tracking-wide text-tinta-suave${encabezadoFijo ? ` ${CLASE_ENCABEZADO_FIJO}` : ""}`}>
        {renglonesEncabezado.map((renglon, r) => (
          <tr key={r}>
            {renglon.map((celda) => {
              if (celda.tipo === "grupo") {
                const g = celda.grupo;
                // El grupo, centrado sobre sus columnas, con una línea debajo que lo une a ellas.
                return (
                  <th
                    key={`g:${celda.tramo}`}
                    scope="colgroup"
                    colSpan={celda.n}
                    className={`border-b border-borde px-3 pt-2 pb-1 text-center font-medium${encabezadoFijo ? " bg-neutro-suave" : ""}${celda.primero ? "" : ` ${SEPARADOR_TRAMO}`}`}
                  >
                    {g.ayuda !== undefined ? (
                      <Ayuda titulo={g.titulo} alineacion="heredada" className={CLASE_ENCABEZADO_AYUDA} disparador={g.encabezado ?? g.titulo}>
                        {g.ayuda}
                      </Ayuda>
                    ) : (
                      (g.encabezado ?? g.titulo)
                    )}
                  </th>
                );
              }
              const c = celda.c;
              const ordenable = Boolean(c.ordenable && onOrdenar);
              const activa = ordenable && ordenActual?.clave === c.clave;
              // Con encabezado fijo, cada `th` lleva fondo opaco y la línea de abajo; el de la fija, la esquina (las dos líneas en una sombra).
              const clase = encabezadoFijo
                ? `px-3 py-2 font-medium bg-neutro-suave ${c.fija ? CLASE_ESQUINA_ENCABEZADO : c.fijaDerecha ? CLASE_ESQUINA_ENCABEZADO_DERECHA : LINEA_BAJO_ENCABEZADO} ${c.className ?? ""}`
                : `px-3 py-2 font-medium ${c.fija ? `${CLASE_COLUMNA_FIJA} bg-neutro-suave` : c.fijaDerecha ? `${CLASE_COLUMNA_FIJA_DERECHA} bg-neutro-suave` : ""} ${c.className ?? ""}`;
              const oculto = c.tituloOculto || !c.titulo.trim();
              return (
                <th
                  key={c.clave}
                  scope="col"
                  rowSpan={celda.filas}
                  className={`${clase}${sep(c)}${oculto && !c.fija && !c.fijaDerecha ? ` ${ANCLA_SR_ONLY}` : ""}`}
                  aria-sort={activa ? (ordenActual?.dir === "asc" ? "ascending" : "descending") : ordenable ? "none" : undefined}
                >
                  {oculto ? (
                    // Red de seguridad: un `titulo` vacío se lee «Acciones».
                    <span className="sr-only">{c.titulo.trim() || "Acciones"}</span>
                  ) : contenidoFijo(
                    c,
                    <>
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
                      ) : c.ayuda !== undefined ? (
                        // Un `<button>` no hereda el `text-transform` ni el `letter-spacing` del `<thead>` ni la alineación de su `th`: se los da la clase.
                        <Ayuda titulo={c.titulo} alineacion="heredada" className={CLASE_ENCABEZADO_AYUDA} disparador={c.encabezado ?? c.titulo}>
                          {c.ayuda}
                        </Ayuda>
                      ) : (
                        (c.encabezado ?? c.titulo)
                      )}
                      {c.unidad && <span className="block text-[11px] font-normal normal-case tracking-normal">{c.unidad}</span>}
                    </>,
                  )}
                </th>
              );
            })}
          </tr>
        ))}
      </thead>
      <tbody className="divide-y divide-borde" aria-busy={cargando ? "true" : undefined}>
        {/* UX 6 (§3.2.1): mientras carga, tres renglones de bloques con el `className` de cada columna (los números quedan a la derecha). El
            primero lleva «Cargando…» oculto en su primera celda; los otros dos, `aria-hidden`. */}
        {cargando &&
          [0, 1, 2].map((r) => (
            <tr key={`cargando-${r}`} aria-hidden={r > 0 ? "true" : undefined}>
              {columnas.map((c, i) => (
                <td
                  key={c.clave}
                  className={`px-3 py-3 align-middle ${claseFijaCuerpo(c)} ${c.className ?? ""}${sep(c)}${r === 0 && i === 0 && !c.fija ? ` ${ANCLA_SR_ONLY}` : ""}`}
                >
                  {r === 0 && i === 0 && <span className="sr-only">Cargando…</span>}
                  <Esqueleto className={`inline-block h-3.5 align-middle ${ANCHOS_CARGA[(r + i) % ANCHOS_CARGA.length]}`} />
                </td>
              ))}
            </tr>
          ))}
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
                <td key={c.clave} className={`px-3 py-2 align-middle ${claseFijaCuerpo(c)} ${c.className ?? ""}${sep(c)}`}>
                  {contenidoFijo(c, c.render(fila))}
                </td>
              ))}
            </tr>
          ))}
      </tbody>
      {conPie && (
        <tfoot className={`bg-neutro-suave font-medium${encabezadoFijo ? ` ${CLASE_PIE_FIJO}` : ""}`}>
          <tr>
            {columnas.map((c, i) => {
              // Una sola sombra por celda: la primera, si es fija, lleva la esquina (línea derecha y de arriba); el resto, la línea de arriba.
              // Las celdas del pie que no son la esquina fija llevan el ancla: un texto sr-only del pie (p. ej. el IMI sin total de «Totales
              // por grupo») se mediría contra la página y la ensancharía en el celular.
              const clase = `px-3 py-2 align-middle bg-neutro-suave ${i === 0 && c.fija ? CLASE_ESQUINA_PIE : c.fijaDerecha ? CLASE_ESQUINA_PIE_DERECHA : `${LINEA_SOBRE_PIE} ${ANCLA_SR_ONLY}`} ${c.className ?? ""}${sep(c)}`;
              if (i === 0) {
                return (
                  <th key={c.clave} scope="row" className={`${/\btext-(right|center)\b/.test(c.className ?? "") ? "" : "text-left "}font-medium ${clase}`}>
                    {contenidoFijo(c, c.pie ?? "Total")}
                  </th>
                );
              }
              return (
                <td key={c.clave} className={clase}>
                  {c.pie}
                </td>
              );
            })}
          </tr>
        </tfoot>
      )}
    </table>
  );
  // Con encabezado fijo, el contenedor mide el encabezado, el pie y la columna fija y ajusta su `scroll-padding` (`useContenedorFijo`); las
  // clases `scroll-p*` son el valor de antes de hidratar: `md:scroll-pt-12` (un renglón con unidad), `md:scroll-pb-20` (el pie del Registro
  // con dos notas) y `scroll-pl-52` (la columna fija de 176 px).
  if (encabezadoFijo) {
    return (
      <ContenedorFijo
        className={`${CLASE_CONTENEDOR_FIJO} md:scroll-pt-12${conPie ? " md:scroll-pb-20" : ""}${conFija ? ` ${SCROLL_COLUMNA_FIJA_TABLA}` : ""}`}
        etiqueta={etiqueta ?? ""}
      >
        {tabla}
      </ContenedorFijo>
    );
  }
  // UX 10 · B5: sin encabezado fijo, el contenedor de siempre, que se vuelve enfocable solo si desborda (`ContenedorDesplazable`).
  return <ContenedorDesplazable etiqueta={etiqueta}>{tabla}</ContenedorDesplazable>;
}
