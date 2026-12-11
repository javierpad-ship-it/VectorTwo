import { DataTable, type Columna } from "@/components/ui/data-table";
import type { FilaIndicador, Indicador } from "@/lib/cobertura/calculo";
import type { GrupoCobertura, ParametrosCoberturaApi } from "@/lib/cobertura/tipos-api";
import { notaSinImi, porcentaje, textoLineasIndicador } from "./vista-cobertura";

/**
 * Vista 1 de Inicio (ficha 16 §4.3; spec §5): el indicador del mes elegido para Total, Hombre, Mujer e Infantil. Respeta «Mis GM» y el interruptor
 * de llegadas (lo calcula quien lo usa, con `indicador` de `calculo.ts`). Desde 768 px, una tabla; en el celular, una tarjeta por fila con la
 * barra apilada de las tres bandas. Sin animaciones.
 */

type Fila = { id: "total" | GrupoCobertura; nombre: string; f: FilaIndicador };

const NOMBRES: readonly Fila["id"][] = ["total", "hombre", "mujer", "infantil"];
const NOMBRE: Record<Fila["id"], string> = { total: "Total", hombre: "Hombre", mujer: "Mujer", infantil: "Infantil" };

/** Colores del texto por banda (§4.3): corto en alerta, sano en éxito, sobrestock en marca oscura. */
const TEXTO_BANDA = { corto: "text-alerta", sano: "text-exito", sobrestock: "text-marca-oscura" } as const;
const FONDO_BANDA = { corto: "bg-alerta", sano: "bg-exito", sobrestock: "bg-marca" } as const;

/** Definiciones que se repiten en el indicador y en la leyenda de la grilla. */
export function ayudasBanda(p: Pick<ParametrosCoberturaApi, "banda_min" | "banda_max" | "meses_promedio">) {
  return {
    imi: `Meses de venta que cubre el stock proyectado al cierre de cada mes: stock fin de mes ÷ venta promedio de los ${p.meses_promedio} meses siguientes. No es el IMI del Flujo, que divide por el promedio de los 12 meses siguientes y usa su propia banda.`,
    corto: `IMI menor que ${p.banda_min} meses, con el valor redondeado a un decimal (el que se ve). Por debajo de 1 mes se marca como quiebre.`,
    sano: `IMI entre ${p.banda_min} y ${p.banda_max} meses, ambos incluidos, con el valor redondeado a un decimal.`,
    sobrestock: `IMI mayor que ${p.banda_max} meses, o stock sin venta en los meses siguientes («sin venta»).`,
    quiebre: "IMI menor que 1 mes: el stock no alcanza para un mes de venta.",
  };
}

export function IndicadorCobertura({ ind, p, hasta }: { ind: Indicador; p: Pick<ParametrosCoberturaApi, "banda_min" | "banda_max" | "meses_promedio">; hasta: string }) {
  const filas: Fila[] = NOMBRES.map((id) => ({ id, nombre: NOMBRE[id], f: ind[id] }));
  const a = ayudasBanda(p);
  const corto = `< ${p.banda_min}`;
  const sano = `Sano ${p.banda_min}–${p.banda_max}`;
  const sobre = `> ${p.banda_max}`;
  const ayudaLineas =
    "Líneas con IMI en el mes. Las que no tienen dato («—»: sin stock al cierre ni venta en los meses siguientes) no cuentan en los porcentajes; se dicen aparte y sí suman en «Total (N)» de la grilla cuando no tiene filtros.";
  const ayudaVenta = `Parte de la venta de las líneas con IMI que está en cada banda (pesa más una línea que vende más).`;
  const ayudaCompleta = `Líneas con venta en el año siguiente que tienen stock al cierre de todos los meses, hasta ${hasta}.`;
  const celda = (x: number | null, banda?: keyof typeof TEXTO_BANDA) => <span className={`num ${banda && x !== null ? TEXTO_BANDA[banda] : ""}`}>{porcentaje(x)}</span>;
  const columnas: Columna<Fila>[] = [
    { clave: "grupo", titulo: "Grupo", render: (r) => r.nombre },
    { clave: "lineas", titulo: "Líneas", ayuda: ayudaLineas, className: "text-right", render: (r) => <CeldaLineas f={r.f} /> },
    { clave: "corto", titulo: `Corto (${corto}), % de líneas`, encabezado: corto, unidad: "% líneas", ayuda: a.corto, className: "text-right", render: (r) => celda(r.f.pct.corto, "corto") },
    { clave: "sano", titulo: `${sano}, % de líneas`, encabezado: sano, unidad: "% líneas", ayuda: a.sano, className: "text-right", render: (r) => celda(r.f.pct.sano, "sano") },
    { clave: "sobre", titulo: `Sobrestock (${sobre}), % de líneas`, encabezado: sobre, unidad: "% líneas", ayuda: a.sobrestock, className: "text-right", render: (r) => celda(r.f.pct.sobrestock, "sobrestock") },
    { clave: "corto_v", titulo: `Corto (${corto}), % de venta`, encabezado: corto, unidad: "% venta", ayuda: ayudaVenta, className: "text-right", render: (r) => celda(r.f.pct_venta.corto, "corto") },
    { clave: "sano_v", titulo: `${sano}, % de venta`, encabezado: "Sano", unidad: "% venta", ayuda: ayudaVenta, className: "text-right", render: (r) => celda(r.f.pct_venta.sano, "sano") },
    { clave: "sobre_v", titulo: `Sobrestock (${sobre}), % de venta`, encabezado: sobre, unidad: "% venta", ayuda: ayudaVenta, className: "text-right", render: (r) => celda(r.f.pct_venta.sobrestock, "sobrestock") },
    { clave: "completa", titulo: `Cobertura completa hasta ${hasta}, % de líneas`, encabezado: `Hasta ${hasta}`, unidad: "% líneas", ayuda: ayudaCompleta, className: "text-right", render: (r) => celda(r.f.completa.pct_lineas) },
    { clave: "completa_v", titulo: `Cobertura completa hasta ${hasta}, % de venta`, encabezado: `Hasta ${hasta}`, unidad: "% venta", ayuda: ayudaCompleta, className: "text-right", render: (r) => celda(r.f.completa.pct_venta) },
  ];

  return (
    <div>
      <div className="hidden md:block">
        <DataTable
          etiqueta="Indicador de cobertura por grupo"
          columnas={columnas}
          filas={filas}
          claveFila={(r) => r.id}
          claseFila={(r) => (r.id === "total" ? "bg-neutro-suave font-semibold" : undefined)}
        />
      </div>
      <ul className="space-y-2 md:hidden" aria-label="Indicador de cobertura por grupo">
        {filas.map((r) => (
          <li key={r.id} className="rounded-lg border border-borde bg-superficie p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className={r.id === "total" ? "font-semibold text-tinta" : "font-medium text-tinta"}>{r.nombre}</span>
              <span className="num text-right text-xs text-tinta-suave">{textoLineasIndicador(r.f)}</span>
            </div>
            <BarraBandas f={r.f} />
            <dl className="mt-2 grid grid-cols-3 gap-x-2 gap-y-1 text-xs">
              <Dato titulo={`${corto} · líneas`} x={r.f.pct.corto} banda="corto" />
              <Dato titulo={`${sano} · líneas`} x={r.f.pct.sano} banda="sano" />
              <Dato titulo={`${sobre} · líneas`} x={r.f.pct.sobrestock} banda="sobrestock" />
              <Dato titulo={`${corto} · venta`} x={r.f.pct_venta.corto} banda="corto" />
              <Dato titulo="Sano · venta" x={r.f.pct_venta.sano} banda="sano" />
              <Dato titulo={`${sobre} · venta`} x={r.f.pct_venta.sobrestock} banda="sobrestock" />
              <Dato titulo={`Hasta ${hasta} · líneas`} x={r.f.completa.pct_lineas} />
              <Dato titulo={`Hasta ${hasta} · venta`} x={r.f.completa.pct_venta} />
            </dl>
          </li>
        ))}
      </ul>
    </div>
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

function Dato({ titulo, x, banda }: { titulo: string; x: number | null; banda?: keyof typeof TEXTO_BANDA }) {
  return (
    <div>
      <dt className="text-tinta-suave">{titulo}</dt>
      <dd className={`num font-medium ${banda && x !== null ? TEXTO_BANDA[banda] : ""}`}>{x === null ? "—" : `${porcentaje(x)} %`}</dd>
    </div>
  );
}

/** Barra apilada del % de líneas por banda (decorativa: las cifras van debajo, en texto). */
function BarraBandas({ f }: { f: FilaIndicador }) {
  if (f.lineas === 0) return <div aria-hidden="true" className="mt-2 h-2 rounded-full bg-neutro-suave" />;
  return (
    <div aria-hidden="true" className="mt-2 flex h-2 overflow-hidden rounded-full bg-neutro-suave">
      {(["corto", "sano", "sobrestock"] as const).map((b) => {
        const x = f.pct[b] ?? 0;
        return x > 0 ? <div key={b} className={FONDO_BANDA[b]} style={{ width: `${x}%` }} /> : null;
      })}
    </div>
  );
}
