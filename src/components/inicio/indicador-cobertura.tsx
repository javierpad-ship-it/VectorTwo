import type { ReactNode } from "react";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { BANDAS_IMI, type Banda, type FilaComprador, type FilaIndicador, type Indicador } from "@/lib/cobertura/calculo";
import type { BandaImi, GrupoCobertura, ParametrosCoberturaApi } from "@/lib/cobertura/tipos-api";
import { FONDO_BANDA, NOMBRE_BANDA, notaSinImi, porcentaje, rangoBanda, rotuloBanda, TEXTO_BANDA, textoLineasIndicador } from "./vista-cobertura";

/**
 * Vista 1 de Inicio (ficha 16 §4.3; spec §5): el indicador del mes elegido para Total, Hombre, Mujer e Infantil, con las cuatro bandas del IMI
 * (quiebre, bajo, sano y exceso; ajuste de Javier del 2026-12-11). Respeta «Mis GM» y el interruptor de llegadas (lo calcula quien lo usa, con
 * `indicador` de `calculo.ts`). Desde 768 px, una tabla; en el celular, una tarjeta por fila con la barra apilada de las cuatro bandas y una tabla
 * corta de bandas × (% líneas, % venta) que cabe en 375 px. Entre Total y el detalle por género, el bloque «Por comprador» (pedido de Javier del
 * 2026-12-11): una fila por responsable con las mismas columnas; una línea de dos responsables cuenta en los dos, así que esas filas no suman el
 * Total. Sin animaciones.
 */

type Fila = { clave: string; tipo: "total" | "comprador" | "grupo"; nombre: string; f: FilaIndicador };
type Seccion = { clave: string; tipo: "seccion"; nombre: string };
type Renglon = Fila | Seccion;

const esFila = (r: Renglon): r is Fila => r.tipo !== "seccion";
type ParametrosIndicador = Banda & Pick<ParametrosCoberturaApi, "meses_promedio">;

const GRUPOS: readonly GrupoCobertura[] = ["hombre", "mujer", "infantil"];
const NOMBRE_GRUPO: Record<GrupoCobertura, string> = { hombre: "Hombre", mujer: "Mujer", infantil: "Infantil" };

/** Total; si hay compradores, «Por comprador» con sus filas y «Por género»; y Hombre, Mujer e Infantil. */
function renglones(ind: Indicador, compradores: readonly FilaComprador[]): Renglon[] {
  const r: Renglon[] = [{ clave: "total", tipo: "total", nombre: "Total", f: ind.total }];
  if (compradores.length > 0) {
    r.push({ clave: "s:compradores", tipo: "seccion", nombre: "Por comprador" });
    for (const c of compradores) r.push({ clave: c.id === null ? "c:sin" : `c:${c.id}`, tipo: "comprador", nombre: c.nombre, f: c.f });
    r.push({ clave: "s:grupos", tipo: "seccion", nombre: "Por género" });
  }
  for (const g of GRUPOS) r.push({ clave: g, tipo: "grupo", nombre: NOMBRE_GRUPO[g], f: ind[g] });
  return r;
}

const CLASE_RENGLON: Record<Renglon["tipo"], string | undefined> = {
  total: "bg-neutro-suave font-semibold",
  seccion: "bg-fondo text-xs font-semibold text-tinta-suave",
  comprador: undefined,
  grupo: undefined,
};

/** Definiciones que se repiten en el indicador y en la leyenda de la grilla. */
export function ayudasBanda(p: ParametrosIndicador): Record<BandaImi | "imi", string> {
  return {
    imi: `Meses de venta que cubre el stock proyectado al cierre de cada mes: stock fin de mes ÷ venta promedio de los ${p.meses_promedio} meses siguientes. No es el IMI del Flujo, que divide por el promedio de los 12 meses siguientes y usa su propia banda.`,
    quiebre: `IMI menor que ${p.banda_quiebre} meses, con el valor redondeado a un decimal (el que se ve): el stock no alcanza para ${p.banda_quiebre} meses de venta.`,
    bajo: `IMI desde ${p.banda_quiebre} hasta menos de ${p.banda_min} meses, con el valor redondeado a un decimal.`,
    sano: `IMI entre ${p.banda_min} y ${p.banda_max} meses, ambos incluidos, con el valor redondeado a un decimal.`,
    exceso: `IMI mayor que ${p.banda_max} meses, o stock sin venta en los meses siguientes («sin venta»).`,
  };
}

/** Muestra del color de la banda (la de la barra; el exceso, rayado). Decorativa: el nombre de la banda va siempre al lado. */
function Muestra({ banda }: { banda: BandaImi }) {
  return <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 shrink-0 rounded-sm ${FONDO_BANDA[banda]}`} />;
}

/** Encabezado de una columna de banda: muestra, nombre y rango («▪ Quiebre < 2»). */
function EncabezadoBanda({ banda, p }: { banda: BandaImi; p: Banda }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <Muestra banda={banda} />
      {rotuloBanda(banda, p)}
    </span>
  );
}

export function IndicadorCobertura({ ind, p, hasta, compradores = [] }: { ind: Indicador; p: ParametrosIndicador; hasta: string; compradores?: readonly FilaComprador[] }) {
  const filas = renglones(ind, compradores);
  const a = ayudasBanda(p);
  const ayudaLineas =
    "Líneas con IMI en el mes. Las que no tienen dato («—»: sin stock al cierre ni venta en los meses siguientes) no cuentan en los porcentajes; se dicen aparte y sí suman en «Total (N)» de la grilla cuando no tiene filtros.";
  const ayudaVenta = `Parte de la venta de las líneas con IMI que está en cada banda (pesa más una línea que vende más).`;
  const ayudaCompleta = `Líneas con venta en el año siguiente que tienen stock al cierre de todos los meses, hasta ${hasta}.`;
  const celda = (x: number | null, banda?: BandaImi) => <span className={`num ${banda && x !== null ? TEXTO_BANDA[banda] : ""}`}>{porcentaje(x)}</span>;
  const ayudaGrupo =
    "Total, cada comprador (responsable de las combinaciones género × mundo de la línea) y cada género. Una línea con dos compradores cuenta en los dos, así que las filas por comprador pueden sumar más que el Total.";
  /** Las columnas de cifras no pintan nada en los renglones de sección. */
  const deFila = (render: (r: Fila) => ReactNode) => (r: Renglon) => (esFila(r) ? render(r) : null);
  const columnas: Columna<Renglon>[] = [
    { clave: "grupo", titulo: "Grupo", fija: true, ayuda: compradores.length > 0 ? ayudaGrupo : undefined, render: (r) => r.nombre },
    { clave: "lineas", titulo: "Líneas", ayuda: ayudaLineas, className: "text-right", render: deFila((r) => <CeldaLineas f={r.f} />) },
    ...BANDAS_IMI.map(
      (b): Columna<Renglon> => ({
        clave: b,
        titulo: `${NOMBRE_BANDA[b]} (${rangoBanda(b, p)}), % de líneas`,
        encabezado: <EncabezadoBanda banda={b} p={p} />,
        unidad: "% líneas",
        ayuda: a[b],
        className: "text-right",
        render: deFila((r) => celda(r.f.pct[b], b)),
      })
    ),
    ...BANDAS_IMI.map(
      (b): Columna<Renglon> => ({
        clave: `${b}_v`,
        titulo: `${NOMBRE_BANDA[b]} (${rangoBanda(b, p)}), % de venta`,
        encabezado: <EncabezadoBanda banda={b} p={p} />,
        unidad: "% venta",
        ayuda: ayudaVenta,
        className: "text-right",
        render: deFila((r) => celda(r.f.pct_venta[b], b)),
      })
    ),
    { clave: "completa", titulo: `Cobertura completa hasta ${hasta}, % de líneas`, encabezado: `Hasta ${hasta}`, unidad: "% líneas", ayuda: ayudaCompleta, className: "text-right", render: deFila((r) => celda(r.f.completa.pct_lineas)) },
    { clave: "completa_v", titulo: `Cobertura completa hasta ${hasta}, % de venta`, encabezado: `Hasta ${hasta}`, unidad: "% venta", ayuda: ayudaCompleta, className: "text-right", render: deFila((r) => celda(r.f.completa.pct_venta)) },
  ];

  return (
    <div>
      <div className="hidden md:block">
        <DataTable
          etiqueta="Indicador de cobertura por grupo"
          columnas={columnas}
          filas={filas}
          claveFila={(r) => r.clave}
          claseFila={(r) => CLASE_RENGLON[r.tipo]}
        />
      </div>
      <ul className="space-y-2 md:hidden" aria-label="Indicador de cobertura por grupo">
        {filas.map((r) =>
          esFila(r) ? (
            <TarjetaFila key={r.clave} r={r} p={p} hasta={hasta} />
          ) : (
            <li key={r.clave} className="pt-2">
              <h4 className="text-xs font-semibold text-tinta-suave">{r.nombre}</h4>
            </li>
          )
        )}
      </ul>
    </div>
  );
}

/** Tarjeta del celular: nombre y líneas, la barra de cuatro tramos y la tabla corta de bandas. */
function TarjetaFila({ r, p, hasta }: { r: Fila; p: Banda; hasta: string }) {
  return (
    <li className="rounded-lg border border-borde bg-superficie p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className={`min-w-0 break-words ${r.tipo === "total" ? "font-semibold text-tinta" : "font-medium text-tinta"}`}>{r.nombre}</span>
        <span className="num shrink-0 text-right text-xs text-tinta-suave">{textoLineasIndicador(r.f)}</span>
      </div>
      <BarraBandas f={r.f} />
      <TablaTarjeta f={r.f} p={p} hasta={hasta} nombre={r.nombre} />
    </li>
  );
}

/** Cifra de la columna «Líneas»: las líneas con IMI y, debajo, las que no lo tienen en el mes (si hay). */
function CeldaLineas({ f }: { f: FilaIndicador }) {
  const nota = notaSinImi(f);
  return (
    <>
      <span className="num">{f.lineas}</span>
      {nota && <span className="block whitespace-nowrap text-xs font-normal text-tinta-suave">{nota}</span>}
    </>
  );
}

/** Un porcentaje de la tarjeta («12.5 %» o «—»), con el color de su banda si tiene. */
function Pct({ x, banda }: { x: number | null; banda?: BandaImi }) {
  return <td className={`num py-0.5 pl-2 text-right font-medium ${banda && x !== null ? TEXTO_BANDA[banda] : ""}`}>{x === null ? "—" : `${porcentaje(x)} %`}</td>;
}

/**
 * Celular (375 px): una fila por banda con su muestra, nombre y rango siempre visibles, y dos columnas cortas (% líneas, % venta); al final, la
 * cobertura completa. Tres columnas de texto corto caben sin desbordar en una tarjeta de ~310 px de ancho útil.
 */
function TablaTarjeta({ f, p, hasta, nombre }: { f: FilaIndicador; p: Banda; hasta: string; nombre: string }) {
  return (
    <table className="mt-2 w-full text-xs" aria-label={`Indicador de ${nombre} por banda`}>
      <thead>
        <tr className="text-tinta-suave">
          <th scope="col" className="py-0.5 text-left font-normal">
            <span className="sr-only">Banda</span>
          </th>
          <th scope="col" className="py-0.5 pl-2 text-right font-normal whitespace-nowrap">
            % líneas
          </th>
          <th scope="col" className="py-0.5 pl-2 text-right font-normal whitespace-nowrap">
            % venta
          </th>
        </tr>
      </thead>
      <tbody>
        {BANDAS_IMI.map((b) => (
          <tr key={b}>
            <th scope="row" className="py-0.5 text-left font-normal text-tinta">
              <span className="inline-flex items-center gap-1.5">
                <Muestra banda={b} />
                <span>
                  {NOMBRE_BANDA[b]} <span className="num text-tinta-suave">{rangoBanda(b, p)}</span>
                </span>
              </span>
            </th>
            <Pct x={f.pct[b]} banda={b} />
            <Pct x={f.pct_venta[b]} banda={b} />
          </tr>
        ))}
        <tr className="border-t border-borde">
          <th scope="row" className="py-0.5 pt-1 text-left font-normal text-tinta-suave">
            Completa hasta {hasta}
          </th>
          <Pct x={f.completa.pct_lineas} />
          <Pct x={f.completa.pct_venta} />
        </tr>
      </tbody>
    </table>
  );
}

/** Barra apilada del % de líneas por banda (decorativa: las cifras van debajo, en texto). El tramo de exceso va rayado para no confundirlo con el quiebre. */
function BarraBandas({ f }: { f: FilaIndicador }) {
  if (f.lineas === 0) return <div aria-hidden="true" className="mt-2 h-3 rounded-full bg-neutro-suave" />;
  return (
    <div aria-hidden="true" className="mt-2 flex h-3 overflow-hidden rounded-full bg-neutro-suave">
      {BANDAS_IMI.map((b) => {
        const x = f.pct[b] ?? 0;
        return x > 0 ? <div key={b} data-banda={b} className={FONDO_BANDA[b]} style={{ width: `${x}%` }} /> : null;
      })}
    </div>
  );
}
