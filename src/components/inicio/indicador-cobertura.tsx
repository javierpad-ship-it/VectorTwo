import type { ReactNode } from "react";
import { Ayuda } from "@/components/ui/ayuda";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DataTable, type Columna, type GrupoColumnas } from "@/components/ui/data-table";
import { BANDAS_IMI, type Banda, type FilaComprador, type FilaIndicador, type Indicador } from "@/lib/cobertura/calculo";
import type { BandaImi, GrupoCobertura, ParametrosCoberturaApi } from "@/lib/cobertura/tipos-api";
import {
  clasePastilla,
  contar,
  FONDO_BANDA,
  mesLargo,
  NOMBRE_BANDA,
  notaSinImi,
  notaSinImiCorta,
  porcentaje,
  rangoBanda,
  TEXTO_BANDA,
  textoBarraBandas,
} from "./vista-cobertura";

/**
 * Vista 1 de Inicio (ficha 16 §4.3; spec §5), rediseñada con la maqueta de Javier del 2026-12-11 («que sean dos tablas separadas y que se vea
 * como en el diseño»): el indicador del mes elegido, con las cuatro bandas del IMI (quiebre, bajo, sano y exceso), en tres tarjetas:
 *
 * 1. «Salud general del inventario»: el Total (de la compañía o de «Mis GM») en cuatro tarjetas (2 × 2 en el celular, en fila desde 768 px)
 *    con el % de líneas grande y el % de venta debajo, y una barra de distribución proporcional con su texto alternativo.
 * 2. «Desempeño por comprador» (solo si hay compradores): una fila por responsable y «Sin responsable» al final. Una línea de dos responsables
 *    cuenta en los dos, así que esas filas no suman el Total.
 * 3. «Desempeño por género»: Hombre, Mujer e Infantil.
 *
 * Las tablas son la misma `TablaCobertura` (lista para una tercera, «Desempeño por agrupación de marca»): encabezados agrupados «Cobertura ·
 * % líneas» y «Cobertura · % venta» (`<th colSpan scope="colgroup">` de `DataTable`), cada cifra en una pastilla de su banda, resaltado azul
 * suave al pasar el puntero. Desde 768 px, la tabla (que desplaza dentro de su tarjeta, con la primera columna fija, si no cabe); en el celular,
 * una tarjeta por fila con una tabla corta de bandas × (% líneas, % venta). Respeta «Mis GM» y el
 * interruptor de llegadas (lo calcula quien lo usa, con `indicador` e `indicadorPorComprador` de `calculo.ts`). Sin animaciones.
 */

type ParametrosIndicador = Banda & Pick<ParametrosCoberturaApi, "meses_promedio">;

const GRUPOS: readonly GrupoCobertura[] = ["hombre", "mujer", "infantil"];
const NOMBRE_GRUPO: Record<GrupoCobertura, string> = { hombre: "Hombre", mujer: "Mujer", infantil: "Infantil" };

/** Definiciones que se repiten en el indicador y en la leyenda de la grilla. */
export function ayudasBanda(p: ParametrosIndicador): Record<BandaImi | "imi", string> {
  return {
    imi: `Meses de venta que cubre el stock proyectado al cierre de cada mes: stock fin de mes ÷ venta promedio de los ${p.meses_promedio} meses siguientes. No es el IMI del Flujo, que divide por el promedio de los 12 meses siguientes y usa su propia banda.`,
    quiebre: `IMI menor que ${p.banda_quiebre} meses: el stock no alcanza para ${p.banda_quiebre} meses de venta.`,
    bajo: `IMI desde ${p.banda_quiebre} hasta menos de ${p.banda_min} meses.`,
    sano: `IMI entre ${p.banda_min} y ${p.banda_max} meses, ambos incluidos. Cuenta el valor real: 8,01 se ve «8,0» pero ya es exceso.`,
    exceso: `IMI mayor que ${p.banda_max} meses, o stock sin venta en los meses siguientes («sin venta»).`,
  };
}

const AYUDA_LINEAS =
  "Líneas con IMI en el mes. Las que no tienen dato («—»: sin stock al cierre ni venta en los meses siguientes) no cuentan en los porcentajes; se dicen aparte («s/c ni v.») y sí suman en «Total (N)» de la grilla cuando no tiene filtros.";
const AYUDA_PCT_LINEAS = "Parte de las líneas con IMI que está en cada banda. Suman 100 en cada fila.";
const AYUDA_PCT_VENTA = "Parte de la venta del año siguiente de las líneas con IMI que está en cada banda (pesa más una línea que vende más). Suman 100 en cada fila.";
const AYUDA_COMPRADORES =
  "Cada comprador responde por las combinaciones género × mundo de sus líneas. Una línea con dos compradores cuenta en los dos, así que las filas pueden sumar más que el resumen; las líneas sin comprador van en «Sin responsable».";
const AYUDA_GENEROS = "Hombre, Mujer e Infantil suman el resumen de arriba: cada línea está en un solo género.";

export function IndicadorCobertura({
  ind,
  p,
  hasta,
  periodo,
  ambito = "Compañía",
  compradores = [],
}: {
  ind: Indicador;
  p: ParametrosIndicador;
  /** Último mes de la cobertura completa («dic-27»). */
  hasta: string;
  /** Mes elegido (`aaaa-mm`): el subtítulo del resumen («Compañía · Diciembre 2026»). */
  periodo: string;
  /** «Compañía» o, con «Mis GM», «Mis GM». */
  ambito?: string;
  compradores?: readonly FilaComprador[];
}) {
  const nCompradores = compradores.filter((c) => c.id !== null).length;
  return (
    <div className="space-y-4">
      <ResumenCobertura f={ind.total} p={p} subtitulo={`${ambito} · ${mesLargo(periodo)}`} />
      {compradores.length > 0 && (
        <TablaCobertura
          titulo="Desempeño por comprador"
          subtitulo="Cobertura de inventario bajo responsabilidad comercial"
          conteo={contar(nCompradores, "comprador", "compradores")}
          ayuda={AYUDA_COMPRADORES}
          columnaNombre="Comprador"
          etiqueta="Cobertura por comprador"
          filas={compradores.map((c) => ({ clave: c.id === null ? "c:sin" : `c:${c.id}`, nombre: c.nombre, f: c.f }))}
          p={p}
          hasta={hasta}
        />
      )}
      <TablaCobertura
        titulo="Desempeño por género"
        subtitulo="Distribución de cobertura por segmento de negocio"
        conteo={contar(GRUPOS.length, "género", "géneros")}
        ayuda={AYUDA_GENEROS}
        columnaNombre="Género"
        etiqueta="Cobertura por género"
        filas={GRUPOS.map((g) => ({ clave: g, nombre: NOMBRE_GRUPO[g], f: ind[g] }))}
        p={p}
        hasta={hasta}
      />
    </div>
  );
}

// ─── Resumen: «Salud general del inventario» ───

/** Tarjeta del Total: líneas activas, cuatro tarjetas por banda y la barra de distribución. */
export function ResumenCobertura({ f, p, subtitulo }: { f: FilaIndicador; p: ParametrosIndicador; subtitulo: string }) {
  const a = ayudasBanda(p);
  const nota = notaSinImi(f);
  return (
    <Card
      nivel={3}
      titulo="Salud general del inventario"
      descripcion={subtitulo}
      ayuda={<Ayuda titulo="IMI a 3 meses">{a.imi}</Ayuda>}
      acciones={
        <div className="shrink-0 text-right">
          <p className="num text-3xl leading-none font-semibold text-tinta">{f.lineas}</p>
          <Ayuda titulo="Líneas activas" forma="linea" className="text-xs text-tinta-suave" disparador={<span>líneas activas</span>}>
            {AYUDA_LINEAS}
          </Ayuda>
        </div>
      }
    >
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Líneas por banda de IMI">
        {BANDAS_IMI.map((b) => (
          <li key={b} data-banda={b} className="overflow-hidden rounded-lg border border-borde bg-superficie">
            <div aria-hidden="true" className={`h-1.5 ${FONDO_BANDA[b]}`} />
            <div className="p-3">
              <Ayuda titulo={NOMBRE_BANDA[b]} forma="linea" className="text-sm font-semibold text-tinta" disparador={<span>{NOMBRE_BANDA[b]}</span>}>
                {a[b]}
              </Ayuda>
              <span className="num block text-xs text-tinta-suave">{rangoBanda(b, p)} meses</span>
              <p className={`num mt-1 text-2xl font-semibold ${f.pct[b] === null ? "text-tinta-suave" : TEXTO_BANDA[b]}`}>
                {f.pct[b] === null ? "—" : `${porcentaje(f.pct[b])}%`}
                <span className="sr-only"> de las líneas</span>
              </p>
              <p className="num text-xs text-tinta-suave">{f.pct_venta[b] === null ? "Sin venta en el año siguiente" : `${porcentaje(f.pct_venta[b])}% de la venta`}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <BarraBandas f={f} p={p} />
        <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs text-tinta-suave">
          <span>Distribución del total de líneas</span>
          {nota && <span className="num">{nota}</span>}
        </div>
      </div>
    </Card>
  );
}

/**
 * Barra proporcional del % de líneas por banda. Es una imagen con texto alternativo (`role="img"`, las cuatro cifras con su rango); los tramos
 * son decorativos. El tramo de exceso va rayado para no confundirlo con el quiebre.
 */
function BarraBandas({ f, p }: { f: FilaIndicador; p: Banda }) {
  return (
    <div role="img" aria-label={textoBarraBandas(f, p)} className="flex h-3 overflow-hidden rounded-full bg-neutro-suave">
      {f.lineas > 0 &&
        BANDAS_IMI.map((b) => {
          const x = f.pct[b] ?? 0;
          return x > 0 ? <div key={b} data-banda={b} className={FONDO_BANDA[b]} style={{ width: `${x}%` }} /> : null;
        })}
    </div>
  );
}

// ─── Tablas: por comprador, por género (y, más adelante, por agrupación de marca) ───

/**
 * Una fila de `TablaCobertura`: `nombre` va en la primera columna (fija), `f` es la fila del indicador (`indicador`, `filaDeLineas`…) y
 * `extra`, si llega, un renglón chico bajo el nombre (p. ej. cuántas marcas tiene una agrupación).
 */
export type FilaTablaCobertura = { clave: string; nombre: string; f: FilaIndicador; extra?: ReactNode };

/** Un porcentaje de banda en su pastilla de color suave (un 0,0, neutra); sin dato, «—» sin pastilla. */
function Pastilla({ x, banda }: { x: number | null; banda: BandaImi }) {
  if (x === null) return <span className="num text-tinta-suave">—</span>;
  return (
    <span data-banda={banda} className={`num inline-block min-w-11 rounded px-1.5 py-0.5 text-center font-medium ${clasePastilla(x, banda)}`}>
      {porcentaje(x)}
    </span>
  );
}

/** Cifra de la columna «Líneas»: las líneas con IMI en negrita y, debajo, las que no lo tienen en el mes («+1 s/c ni v.», si hay). */
function CeldaLineas({ f }: { f: FilaIndicador }) {
  const corta = notaSinImiCorta(f);
  return (
    <>
      <span className="num font-semibold text-tinta">{f.lineas}</span>
      {corta && (
        <span className="block text-xs whitespace-nowrap text-tinta-suave">
          <span aria-hidden="true">{corta}</span>
          <span className="sr-only">{notaSinImi(f)}</span>
        </span>
      )}
    </>
  );
}

const GRUPOS_TABLA: GrupoColumnas[] = [
  { clave: "lineas", titulo: "Cobertura · % líneas", ayuda: AYUDA_PCT_LINEAS },
  { clave: "venta", titulo: "Cobertura · % venta", ayuda: AYUDA_PCT_VENTA },
];

/** Resaltado azul suave de la fila al pasar el puntero; la primera columna (fija, con fondo propio) lo toma con `group-hover`. */
const CLASE_FILA = "group hover:bg-marca-suave";

/**
 * Tabla del indicador dentro de su tarjeta (título, subtítulo, «?» y chip de conteo): nombre (fijo), Líneas, las cuatro bandas en % de líneas,
 * las cuatro en % de venta y la cobertura completa en % de líneas. Reutilizable: comprador, género y, después, agrupación de marca.
 */
export function TablaCobertura({
  titulo,
  subtitulo,
  conteo,
  ayuda,
  columnaNombre,
  etiqueta,
  filas,
  p,
  hasta,
}: {
  titulo: string;
  subtitulo: string;
  /** Chip a la derecha del título («2 compradores»). */
  conteo: string;
  /** Nota de la tarjeta (el «?» junto al título). */
  ayuda?: string;
  /** Encabezado de la primera columna («Comprador», «Género»). */
  columnaNombre: string;
  /** Nombre accesible de la tabla. */
  etiqueta: string;
  filas: readonly FilaTablaCobertura[];
  p: ParametrosIndicador;
  hasta: string;
}) {
  const a = ayudasBanda(p);
  const bandas = (grupo: "lineas" | "venta", valor: (f: FilaIndicador, b: BandaImi) => number | null): Columna<FilaTablaCobertura>[] =>
    BANDAS_IMI.map((b) => ({
      clave: `${grupo}:${b}`,
      grupo,
      titulo: `${NOMBRE_BANDA[b]} (${rangoBanda(b, p)}), % de ${grupo === "lineas" ? "líneas" : "venta"}`,
      // Solo el nombre (el rango va debajo, como unidad): el color lo dan las pastillas, y así las 8 columnas caben a 1280 px.
      encabezado: (
        <>
          {NOMBRE_BANDA[b]}
          <span className="sr-only">, % de {grupo === "lineas" ? "líneas" : "venta"}</span>
        </>
      ),
      unidad: rangoBanda(b, p),
      ayuda: a[b],
      className: "text-center",
      render: (r) => <Pastilla x={valor(r.f, b)} banda={b} />,
    }));
  const columnas: Columna<FilaTablaCobertura>[] = [
    {
      clave: "nombre",
      titulo: columnaNombre,
      fija: true,
      className: "group-hover:bg-marca-suave",
      render: (r) => (
        <>
          <span className="font-medium text-tinta">{r.nombre}</span>
          {r.extra !== undefined && <span className="block text-xs text-tinta-suave">{r.extra}</span>}
        </>
      ),
    },
    { clave: "lineas", titulo: "Líneas", ayuda: AYUDA_LINEAS, className: "text-right", render: (r) => <CeldaLineas f={r.f} /> },
    ...bandas("lineas", (f, b) => f.pct[b]),
    ...bandas("venta", (f, b) => f.pct_venta[b]),
    {
      clave: "completa",
      titulo: `Cobertura completa hasta ${hasta}, % de líneas`,
      encabezado: <span className="whitespace-nowrap">Hasta {hasta}</span>,
      unidad: "% líneas",
      ayuda: `Líneas con venta en el año siguiente que tienen stock al cierre de todos los meses, hasta ${hasta}.`,
      className: "text-right",
      render: (r) => <span className="num text-tinta">{porcentaje(r.f.completa.pct_lineas)}</span>,
    },
  ];
  return (
    <Card
      nivel={3}
      titulo={titulo}
      descripcion={subtitulo}
      ayuda={ayuda ? <Ayuda titulo={titulo}>{ayuda}</Ayuda> : undefined}
      acciones={
        <span className="shrink-0 whitespace-nowrap">
          <Badge tono="marca">{conteo}</Badge>
        </span>
      }
    >
      <div className="hidden md:block">
        <DataTable etiqueta={etiqueta} columnas={columnas} grupos={GRUPOS_TABLA} filas={[...filas]} claveFila={(r) => r.clave} claseFila={() => CLASE_FILA} />
      </div>
      <ul className="space-y-2 md:hidden" aria-label={etiqueta}>
        {filas.map((r) => (
          <TarjetaFila key={r.clave} r={r} p={p} hasta={hasta} />
        ))}
      </ul>
    </Card>
  );
}

/**
 * Celular (< 768 px): una tarjeta por fila en vez de la tabla de 12 columnas, que a 375 px solo dejaba ver una banda a la vez. Nombre y líneas
 * arriba; debajo, una tabla corta de bandas (nombre y rango siempre visibles) × % líneas y % venta, con las mismas pastillas, y la cobertura
 * completa. Tres columnas cortas caben en ~300 px sin desbordar.
 */
function TarjetaFila({ r, p, hasta }: { r: FilaTablaCobertura; p: Banda; hasta: string }) {
  const corta = notaSinImiCorta(r.f);
  return (
    <li className="rounded-lg border border-borde bg-superficie p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 break-words">
          <span className="font-medium text-tinta">{r.nombre}</span>
          {r.extra !== undefined && <span className="block text-xs text-tinta-suave">{r.extra}</span>}
        </div>
        <div className="shrink-0 text-right text-xs text-tinta-suave">
          <span className="num text-sm font-semibold text-tinta">{r.f.lineas}</span> {r.f.lineas === 1 ? "línea" : "líneas"}
          {corta && (
            <span className="block whitespace-nowrap">
              <span aria-hidden="true">{corta}</span>
              <span className="sr-only">{notaSinImi(r.f)}</span>
            </span>
          )}
        </div>
      </div>
      <table className="mt-2 w-full text-xs" aria-label={`Cobertura de ${r.nombre} por banda`}>
        <thead>
          <tr className="text-tinta-suave">
            <th scope="col" className="py-0.5 text-left font-normal">
              <span className="sr-only">Banda</span>
            </th>
            <th scope="col" className="py-0.5 pl-2 text-center font-normal whitespace-nowrap">
              % líneas
            </th>
            <th scope="col" className="py-0.5 pl-2 text-center font-normal whitespace-nowrap">
              % venta
            </th>
          </tr>
        </thead>
        <tbody>
          {BANDAS_IMI.map((b) => (
            <tr key={b}>
              <th scope="row" className="py-0.5 text-left font-normal text-tinta">
                {NOMBRE_BANDA[b]} <span className="num text-tinta-suave">{rangoBanda(b, p)}</span>
              </th>
              <td className="py-0.5 pl-2 text-center">
                <Pastilla x={r.f.pct[b]} banda={b} />
              </td>
              <td className="py-0.5 pl-2 text-center">
                <Pastilla x={r.f.pct_venta[b]} banda={b} />
              </td>
            </tr>
          ))}
          <tr className="border-t border-borde">
            <th scope="row" className="py-0.5 pt-1 text-left font-normal text-tinta-suave">
              Completa hasta {hasta}
            </th>
            <td className="num py-0.5 pt-1 pl-2 text-center text-tinta">{porcentaje(r.f.completa.pct_lineas)}</td>
            <td className="py-0.5 pt-1 pl-2" />
          </tr>
        </tbody>
      </table>
    </li>
  );
}
