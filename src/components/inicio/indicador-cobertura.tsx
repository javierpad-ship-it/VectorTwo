import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Ayuda } from "@/components/ui/ayuda";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Chips } from "@/components/ui/chips";
import { DataTable, type Columna, type GrupoColumnas } from "@/components/ui/data-table";
import { BANDAS_IMI, type Banda, type FilaAgrupacion, type FilaComprador, type FilaIndicador, type Indicador } from "@/lib/cobertura/calculo";
import type { BandaImi, GrupoCobertura, ParametrosCoberturaApi } from "@/lib/cobertura/tipos-api";
import {
  clasePastilla,
  columnaAgrupacion,
  contar,
  type CruceVista,
  filasTablaAgrupacion,
  FONDO_BANDA,
  mesLargo,
  NOMBRE_BANDA,
  notaSinImi,
  notaRepartoDeGrupo,
  notaSinImiCorta,
  porcentaje,
  rangoBanda,
  rotuloCruce,
  TEXTO_BANDA,
  textoBarraBandas,
  textoConteoAgrupaciones,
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
 * 4. «Desempeño por agrupación de marca» (ficha 16c §4 y §12), solo si llega la prop `agrupacion`: «Todas las agrupaciones», una fila por
 *    agrupación con su «% de la venta» y, con el selector «Cruzar con», subfilas por género o por comprador bajo cada agrupación. Sin la prop, el
 *    indicador es el de la 0.33.6 (tres tarjetas, M2).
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
const AYUDA_LINEAS_AGRUPACION = `${AYUDA_LINEAS} Aquí cada línea cuenta una vez por cada agrupación en la que tiene stock, llegadas o venta.`;
const AYUDA_CRUCE =
  "Abre cada agrupación en sus géneros o en sus compradores. Con «Género», cada parte va en el género de su línea, así que las subfilas suman su agrupación. Con «Comprador», una línea con dos compradores cuenta en los dos, igual que en «Desempeño por comprador», así que las subfilas pueden sumar más que su agrupación; «Sin responsable» sale solo si hay partes sin comprador. Las subfilas cuentan partes, no líneas: no son las filas de «Desempeño por género» ni de «Desempeño por comprador».";
export const SIN_PROYECCION_AGRUPACION = "Sin proyección del Flujo no se puede repartir la venta por agrupación de marca.";

/** «?» del título de la tarjeta por agrupación (16c §4.1, respuesta 6 de Javier), con las partes chicas (I1). */
const AYUDA_AGRUPACION = (
  <>
    <p>
      Cada línea se parte en sus agrupaciones de marca: el stock y las llegadas son los de cada agrupación, y la venta de la línea se reparte con el peso de
      cada agrupación en la proyección del Flujo.
    </p>
    <p className="mt-2">
      <strong>Esta tabla no suma el Total de arriba.</strong> Arriba, cada línea es una sola unidad y el stock de una agrupación cubre la venta de otra. Aquí
      cada agrupación de la línea va por su cuenta: si en una línea VALOR tiene stock de sobra y MID VALUE no tiene, arriba la línea puede salir Sana y aquí
      sale una vez en Exceso y otra en Quiebre. Por eso aquí suele haber más líneas en los extremos. Como cada línea cuenta una vez por agrupación, «Todas
      las agrupaciones» tiene más líneas que el Total. Las filas de las agrupaciones sí suman «Todas las agrupaciones», en líneas y en venta, y la venta que
      pondera los % es la misma del Total, repartida.
    </p>
    <p className="mt-2">
      <strong>Las partes chicas pesan poco.</strong> Cuando una agrupación vende poco en una línea, su parte es chica: si tiene venta y nada de stock sale en
      Quiebre, y si tiene stock sin venta, en Exceso, aunque sean pocas unidades. Una agrupación con poca venta puede salir casi toda en Quiebre por eso. Mira
      el «% de la venta» bajo su nombre y el % de venta de las bandas antes que el % de líneas.
    </p>
  </>
);

/**
 * Lo que necesita la cuarta tarjeta (16c §4, M2): las filas ya calculadas con `indicadorPorAgrupacion` (mes, alcance, interruptor y cruce), el
 * cruce vigente y sus opciones. `datos` `null` = no hay agrupaciones que mostrar (sin proyección del Flujo, R-A7): el aviso, sin selector ni chip.
 */
export type AgrupacionIndicador = {
  datos: { todas: FilaIndicador; filas: readonly FilaAgrupacion[] } | null;
  /** Texto del aviso cuando `datos` es `null` (por defecto, el de «sin proyección del Flujo»). */
  sinDatos?: string;
  cruce: CruceVista;
  /** Opciones del selector («—», «Género» y, si hay compradores en el alcance, «Comprador»); vacío = sin selector. */
  opciones: readonly CruceVista[];
  onCruce?: (c: CruceVista) => void;
  /** Líneas del alcance cuya venta se repartió con el peso de su grupo (`reparto_de_grupo`, I3): la nota bajo la tabla. */
  reparto?: number;
};

export function IndicadorCobertura({
  ind,
  p,
  hasta,
  periodo,
  ambito = "Compañía",
  compradores = [],
  agrupacion,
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
  /** 16c: la cuarta tarjeta, «Desempeño por agrupación de marca». Sin ella, no se pinta (M2). */
  agrupacion?: AgrupacionIndicador;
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
      {agrupacion && <TarjetaAgrupacion a={agrupacion} p={p} hasta={hasta} />}
    </div>
  );
}

// ─── «Desempeño por agrupación de marca» (ficha 16c §4 y §12) ───

const ETIQUETA_CRUCE: Record<CruceVista, ReactNode> = {
  ninguno: (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Sin cruce</span>
    </>
  ),
  genero: "Género",
  comprador: "Comprador",
};

/** La cuarta tarjeta: la misma `TablaCobertura`, con «Todas» arriba, el «% de la venta» de cada agrupación y, con cruce, sus subfilas. */
function TarjetaAgrupacion({ a, p, hasta }: { a: AgrupacionIndicador; p: ParametrosIndicador; hasta: string }) {
  const titulo = "Desempeño por agrupación de marca";
  const comun = { titulo, subtitulo: "Cada línea, partida en sus agrupaciones de marca", ayuda: AYUDA_AGRUPACION, etiqueta: "Cobertura por agrupación de marca", p, hasta };
  if (a.datos === null) {
    return <TablaCobertura {...comun} columnaNombre="Agrupación" filas={[]} vacio={<Alert tono="info">{a.sinDatos ?? SIN_PROYECCION_AGRUPACION}</Alert>} />;
  }
  const cruce = a.opciones.includes(a.cruce) ? a.cruce : "ninguno";
  const nota = notaRepartoDeGrupo(a.reparto ?? 0);
  const controles =
    a.opciones.length > 0 ? (
      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span aria-hidden="true" className="text-sm text-tinta-suave">
          Cruzar con
        </span>
        <Chips<CruceVista>
          etiqueta="Cruzar con"
          items={a.opciones.map((id) => ({ id, label: ETIQUETA_CRUCE[id] }))}
          activo={cruce}
          onCambiar={(id) => a.onCruce?.(id)}
        />
        <Ayuda titulo="Cruzar con">{AYUDA_CRUCE}</Ayuda>
      </div>
    ) : undefined;
  return (
    <TablaCobertura
      {...comun}
      conteo={textoConteoAgrupaciones(a.datos.filas, cruce)}
      columnaNombre={columnaAgrupacion(cruce)}
      ayudaLineas={AYUDA_LINEAS_AGRUPACION}
      filas={filasTablaAgrupacion(a.datos)}
      rotuloSubfilas={cruce === "ninguno" ? undefined : rotuloCruce(cruce)}
      controles={controles}
      pie={nota ? <p className="mt-3 text-xs text-tinta-suave">{nota}</p> : undefined}
    />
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
 * `extra`, si llega, un renglón chico bajo el nombre (el «% de la venta» de una agrupación). 16c §4.2, opcionales: `nivel` `"total"` (la fila
 * «Todas las agrupaciones»: negrita y línea doble debajo) o `"sub"` (subfila de un cruce, con sangría); `padre`, en una subfila, la `clave` de su
 * fila: el celular la pinta dentro de la tarjeta del padre y el lector de pantalla oye el nombre del padre antes que el suyo.
 */
export type FilaTablaCobertura = { clave: string; nombre: string; f: FilaIndicador; extra?: ReactNode; nivel?: "total" | "sub"; padre?: string };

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
/** «Todas las agrupaciones»: negrita y una línea doble debajo que la separa de sus filas (16c §4). */
const CLASE_FILA_TOTAL = `${CLASE_FILA} font-semibold border-b-4 border-double border-tinta-suave/40`;
/** Con cruce, cada agrupación desde la segunda abre su bloque con una línea más marcada encima (16c §12.4). */
const CLASE_FILA_BLOQUE = `${CLASE_FILA} border-t-2 border-tinta-suave/30`;

/**
 * Texto del chip. Con un « · » («5 agrupaciones · 4 compradores», 16c), en el celular va en dos renglones: en una línea no cabe junto al título
 * largo y el «?» de 44 px a 375 px. Sin « · », el texto tal cual (las tarjetas por comprador y por género no cambian).
 */
function ContenidoConteo({ conteo }: { conteo: string }) {
  const [primero, ...resto] = conteo.split(" · ");
  if (resto.length === 0) return conteo;
  return (
    <span className="flex flex-col items-end sm:flex-row sm:gap-1">
      <span>{primero}</span>
      <span>
        <span aria-hidden="true" className="hidden sm:inline">
          ·{" "}
        </span>
        {resto.join(" · ")}
      </span>
    </span>
  );
}

/** Nombre de la primera columna según el nivel de la fila: «Todas» en negrita; una subfila con sangría y el nombre de su padre para el lector. */
function NombreFila({ r, padre }: { r: FilaTablaCobertura; padre?: string }) {
  if (r.nivel === "sub") {
    return (
      <span className="block pl-6 text-tinta">
        {padre !== undefined && <span className="sr-only">{padre} › </span>}
        {r.nombre}
      </span>
    );
  }
  return (
    <>
      <span className={`${r.nivel === "total" ? "font-semibold" : "font-medium"} text-tinta`}>{r.nombre}</span>
      {r.extra !== undefined && <span className="block text-xs text-tinta-suave">{r.extra}</span>}
    </>
  );
}

/**
 * Tabla del indicador dentro de su tarjeta (título, subtítulo, «?» y chip de conteo): nombre (fijo), Líneas, las cuatro bandas en % de líneas,
 * las cuatro en % de venta y la cobertura completa en % de líneas. Reutilizable: comprador, género y agrupación de marca. Las propiedades de la 16c
 * (`controles`, `pie`, `vacio`, `ayudaLineas`, `rotuloSubfilas`, y `nivel` y `padre` en la fila) son opcionales: sin ellas la tabla es la de la 0.33.6.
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
  controles,
  pie,
  vacio,
  ayudaLineas = AYUDA_LINEAS,
  rotuloSubfilas = "Desglose",
}: {
  titulo: string;
  subtitulo: string;
  /** Chip a la derecha del título («2 compradores»). Sin él, no hay chip (M7). */
  conteo?: string;
  /** Nota de la tarjeta (el «?» junto al título): un texto o, si hace falta, varios párrafos. */
  ayuda?: ReactNode;
  /** Encabezado de la primera columna («Comprador», «Género»). */
  columnaNombre: string;
  /** Nombre accesible de la tabla. */
  etiqueta: string;
  filas: readonly FilaTablaCobertura[];
  p: ParametrosIndicador;
  hasta: string;
  /** Lo que va arriba del cuerpo de la tarjeta (el selector «Cruzar con»). */
  controles?: ReactNode;
  /** Lo que va debajo de la tabla y de las tarjetas del celular (la nota de reparto). */
  pie?: ReactNode;
  /** Si llega, reemplaza la tabla y las tarjetas del celular (el aviso sin proyección). */
  vacio?: ReactNode;
  /** `Ayuda` de la columna «Líneas» (por defecto, la de siempre). */
  ayudaLineas?: string;
  /** Rótulo de las subfilas dentro de la tarjeta de su padre en el celular («Por género», «Por comprador»). */
  rotuloSubfilas?: string;
}) {
  const a = ayudasBanda(p);
  const nombrePorClave = new Map(filas.map((r) => [r.clave, r.nombre]));
  const conSub = filas.some((r) => r.nivel === "sub");
  /** Con cruce, las filas padre desde la segunda (la que sigue a «Todas» no: ya la separa la línea doble). */
  const abreBloque = new Set(
    conSub ? filas.filter((r, i) => r.nivel === undefined && i > 0 && filas[i - 1].nivel !== "total").map((r) => r.clave) : []
  );
  const claseFila = (r: FilaTablaCobertura): string => (r.nivel === "total" ? CLASE_FILA_TOTAL : abreBloque.has(r.clave) ? CLASE_FILA_BLOQUE : CLASE_FILA);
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
      render: (r) => <NombreFila r={r} padre={r.padre !== undefined ? nombrePorClave.get(r.padre) : undefined} />,
    },
    { clave: "lineas", titulo: "Líneas", ayuda: ayudaLineas, className: "text-right", render: (r) => <CeldaLineas f={r.f} /> },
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
        conteo !== undefined ? (
          <span className="shrink-0 whitespace-nowrap">
            <Badge tono="marca">
              <ContenidoConteo conteo={conteo} />
            </Badge>
          </span>
        ) : undefined
      }
    >
      {controles}
      {vacio !== undefined ? (
        vacio
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable etiqueta={etiqueta} columnas={columnas} grupos={GRUPOS_TABLA} filas={[...filas]} claveFila={(r) => r.clave} claseFila={claseFila} />
          </div>
          <ul className="space-y-2 md:hidden" aria-label={etiqueta}>
            {filas
              .filter((r) => r.nivel !== "sub")
              .map((r) => (
                <TarjetaFila
                  key={r.clave}
                  r={r}
                  p={p}
                  hasta={hasta}
                  sub={conSub ? filas.filter((s) => s.nivel === "sub" && s.padre === r.clave) : []}
                  rotuloSub={rotuloSubfilas}
                />
              ))}
          </ul>
        </>
      )}
      {pie}
    </Card>
  );
}

/**
 * Celular (< 768 px): una tarjeta por fila en vez de la tabla de 12 columnas, que a 375 px solo dejaba ver una banda a la vez. Nombre y líneas
 * arriba; debajo, una tabla corta de bandas (nombre y rango siempre visibles) × % líneas y % venta, con las mismas pastillas, y la cobertura
 * completa. Tres columnas cortas caben en ~300 px sin desbordar.
 */
function TarjetaFila({ r, p, hasta, sub = [], rotuloSub = "Desglose" }: { r: FilaTablaCobertura; p: Banda; hasta: string; sub?: readonly FilaTablaCobertura[]; rotuloSub?: string }) {
  const corta = notaSinImiCorta(r.f);
  return (
    <li className="rounded-lg border border-borde bg-superficie p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 break-words">
          <span className={`${r.nivel === "total" ? "font-semibold" : "font-medium"} text-tinta`}>{r.nombre}</span>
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
      {sub.length > 0 && <SubfilasMovil padre={r.nombre} sub={sub} rotulo={rotuloSub} />}
    </li>
  );
}

/** `sr-only` de una pastilla de subfila: «Quiebre: 33.3% de las líneas, 41.7% de la venta» (el mismo formato que el texto visible). */
function textoPastillaSub(b: BandaImi, f: FilaIndicador): string {
  const x = (v: number | null, de: string) => (v === null ? `sin dato de ${de}` : `${porcentaje(v)}% de ${de}`);
  return `${NOMBRE_BANDA[b]}: ${x(f.pct[b], "las líneas")}, ${x(f.pct_venta[b], "la venta")}`;
}

/**
 * Celular, con cruce (16c §12.4, I2): las subfilas dentro de la tarjeta de su agrupación, cada una en dos renglones para caber en ~275 px útiles:
 * arriba «Hombre · 12 líneas» (el nombre se parte si es largo); abajo las cuatro pastillas del % de líneas, con el % de venta debajo de cada una,
 * en una rejilla de cuatro columnas iguales (`minmax(0, 1fr)`: nunca desborda). Sin columna «Líneas» ni «Completa hasta» (ya están en la tarjeta).
 * Encima, una sola vez, los nombres de las bandas alineados con las pastillas y la leyenda; para el lector, cada pastilla dice sus dos cifras.
 */
function SubfilasMovil({ padre, sub, rotulo }: { padre: string; sub: readonly FilaTablaCobertura[]; rotulo: string }) {
  return (
    <div className="mt-3 border-t border-borde pt-2">
      <p className="text-xs font-medium text-tinta">{rotulo}</p>
      <div aria-hidden="true" className="mt-1 text-[11px] text-tinta-suave">
        <div className="grid grid-cols-4 gap-1 text-center">
          {BANDAS_IMI.map((b) => (
            <span key={b} className="min-w-0 truncate">
              {NOMBRE_BANDA[b]}
            </span>
          ))}
        </div>
        <p className="mt-0.5">Arriba, % de líneas; abajo, % de venta.</p>
      </div>
      <ul className="mt-1 divide-y divide-borde" aria-label={`${padre}, ${rotulo.toLowerCase()}`}>
        {sub.map((s) => {
          const corta = notaSinImiCorta(s.f);
          return (
            <li key={s.clave} className="py-2">
              <p className="min-w-0 text-sm break-words">
                <span className="sr-only">{padre} › </span>
                <span className="font-medium text-tinta">{s.nombre}</span>
                <span className="text-tinta-suave">
                  {" · "}
                  <span className="num">{s.f.lineas}</span> {s.f.lineas === 1 ? "línea" : "líneas"}
                </span>
                {corta && (
                  <span className="text-xs whitespace-nowrap text-tinta-suave">
                    {" "}
                    <span aria-hidden="true">{corta}</span>
                    <span className="sr-only">{notaSinImi(s.f)}</span>
                  </span>
                )}
              </p>
              <ul className="mt-1 grid grid-cols-4 gap-1 text-center" aria-label={`Cobertura de ${padre} › ${s.nombre} por banda`}>
                {BANDAS_IMI.map((b) => (
                  <li key={b} className="min-w-0">
                    <span className="sr-only">{textoPastillaSub(b, s.f)}</span>
                    <span aria-hidden="true" className="block">
                      <Pastilla x={s.f.pct[b]} banda={b} />
                      <span className="num block text-[11px] text-tinta-suave">{porcentaje(s.f.pct_venta[b])}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
