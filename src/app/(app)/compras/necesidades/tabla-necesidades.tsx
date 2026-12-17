import type { MouseEvent, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { formatearNumero, instantePantalla } from "@/lib/formato";
import type { Imi } from "@/lib/necesidades/calculo";
import type { DecisionAnioApi, Mes } from "@/lib/necesidades/tipos-api";
import {
  AYUDA_IMI_3,
  bandaNecesidad,
  celdaMes,
  CLASE_BANDA_NECESIDAD,
  decisionDe,
  ETIQUETA_DECISION,
  ETIQUETA_ORIGEN,
  ETIQUETA_TEMPORADA,
  GLIFO_BANDA_NECESIDAD,
  lecturaTemporada,
  mesCortoAnio,
  NOMBRE_BANDA_NECESIDAD,
  textoImi,
  TONO_DECISION,
  TONO_TEMPORADA,
  type Agregado,
  type Calculada,
  type BandaNecesidad,
  type CeldaMes,
  type ClaveOrden,
  type FilaTabla,
  type OrdenNecesidades,
  type ValoresTemporada,
} from "@/lib/necesidades/vista";

/**
 * Tabla principal de Necesidades de compra (ficha 08l, §4.5): una sola `DataTable` con encabezado y primera columna fijos, el total general y
 * los subtotales ARRIBA de lo que suman (filas ya armadas por `agruparFilas`), y una celda doble por mes de la ventana: arriba el IMI a 3 meses
 * de cierre con su banda (glifo y nombre para el lector: el color nunca va solo) y, en los meses que reponen, «IMI base → cierre»; abajo la
 * sugerida en negrita. Presentacional. 08l2: columna «Temporada» (chip con el porqué para el lector) y, en las líneas que se agotan, el estado del
 * mes debajo de la cifra: «fuera de temp.», «cubre hasta abr» (◆, sin color de alerta) o «hasta abr» (sugerida recortada).
 *
 * El nombre de la GMLam es un botón que abre el panel del flujo (§4.5 y §4.6); un clic con el mouse en cualquier parte de la fila es su atajo
 * (`abrirDesdeClic`). La fila no es un botón entero: con teclado se usa el botón.
 */

/** Lo que ya es interactivo: un clic ahí no abre el panel. */
const INTERACTIVO = "a, button, input, select, textarea, summary, label, [role=button], [data-no-abrir]";

/**
 * Atajo de mouse (§4.5): un clic en la fila (o la tarjeta) que no cayó en un control busca el botón `data-abrir-nl` de ese renglón, le da el
 * foco (así el panel lo devuelve al cerrar) y lo pulsa. Con texto seleccionado no hace nada (se estaba copiando).
 */
export function abrirDesdeClic(e: MouseEvent<HTMLElement>, contenedor: "tr" | "[data-tarjeta-gmlam]"): void {
  const objetivo = e.target as HTMLElement;
  if (objetivo.closest(INTERACTIVO)) return;
  if ((window.getSelection?.()?.toString() ?? "") !== "") return;
  const boton = objetivo.closest(contenedor)?.querySelector<HTMLButtonElement>("button[data-abrir-nl]");
  if (!boton) return;
  boton.focus();
  boton.click();
}

/** El botón que abre el panel del flujo de una GMLam (lleva `data-abrir-nl` para el atajo y para devolverle el foco). */
export function BotonAbrirPanel({ clave, onAbrir, children, className = "" }: { clave: string; onAbrir: (clave: string) => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      data-abrir-nl={clave}
      aria-haspopup="dialog"
      onClick={() => onAbrir(clave)}
      className={`rounded-sm text-left font-medium text-tinta underline decoration-borde underline-offset-2 hover:text-marca-oscura hover:decoration-marca focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11 ${className}`}
    >
      {children}
    </button>
  );
}

const unidades = (n: number): string => formatearNumero(Math.round(n) || 0);

const CLASE_FILA = (f: FilaTabla): string | undefined => {
  if (f.tipo === "total") return "bg-neutro-suave font-semibold";
  if (f.tipo === "grupo") return f.nivel === 1 ? "bg-fondo font-semibold" : "bg-fondo/60 font-medium";
  return "cursor-pointer hover:bg-fondo/60";
};

/** La pastilla del IMI: el número (o «base → cierre») con su banda y su glifo; el nombre de la banda va en `lectura` para el lector de pantalla. */
export function PastillaImi({ texto, banda, lectura }: { texto: string; banda: BandaNecesidad | null; lectura: string }) {
  const glifo = banda ? GLIFO_BANDA_NECESIDAD[banda] : "";
  return (
    <span className={`num relative inline-block whitespace-nowrap rounded px-1.5 py-0.5 ${banda ? CLASE_BANDA_NECESIDAD[banda] : ""}`}>
      <span aria-hidden="true" className="select-none">
        {texto}
        {glifo && <span className="-mr-1 ml-px text-[0.6em] tracking-[-0.1em]">{glifo}</span>}
      </span>
      <span className="sr-only">{lectura}</span>
    </span>
  );
}

function CeldaGmlam({ celda }: { celda: CeldaMes }) {
  return (
    <div className="flex flex-col items-end gap-0.5">
      <PastillaImi texto={celda.texto} banda={celda.banda} lectura={celda.lectura} />
      {celda.repone && (
        <span aria-hidden="true" className={`num text-xs ${celda.atenuada ? "text-tinta-suave" : "font-semibold text-tinta"}`}>
          {unidades(celda.sugerida)}
        </span>
      )}
      {celda.nota && (
        <span aria-hidden="true" className="whitespace-nowrap text-[0.7rem] text-tinta-suave">
          {celda.nota}
        </span>
      )}
      {celda.quiebre && (
        <span aria-hidden="true">
          <Badge tono="alerta">Quiebre</Badge>
        </span>
      )}
    </div>
  );
}

/**
 * 08l2 (§4.4): el chip de la temporada de una línea, con «mixta» (sus agrupaciones tienen marcas distintas) o «cambiada» (corrección de esta
 * sesión) y el porqué en `sr-only`. `fines`: solo si la línea se calcula con temporada (dice cuándo se agota).
 */
export function ChipTemporada({ c, fines }: { c: Pick<Calculada, "fila" | "temporada" | "cambiada" | "rango">; fines?: Pick<ValoresTemporada, "fin_verano" | "fin_invierno"> }) {
  const extra = c.cambiada ? "cambiada" : c.fila.temporada_mezcla ? "mixta" : null;
  return (
    <span className="relative inline-flex flex-col items-start gap-0.5">
      <span aria-hidden="true" className="whitespace-nowrap">
        <Badge tono={TONO_TEMPORADA[c.temporada]}>{ETIQUETA_TEMPORADA[c.temporada]}</Badge>
      </span>
      {extra && (
        <span aria-hidden="true" className="text-[0.7rem] text-tinta-suave">
          {extra}
        </span>
      )}
      <span className="sr-only">{lecturaTemporada(c, c.rango ? fines : undefined)}</span>
    </span>
  );
}

function CeldaAgregada({ agg, k, p }: { agg: Agregado; k: number; p: { objetivo: number; reposicion: number } }) {
  const imi: Imi = agg.imi[k] ?? null;
  const banda = bandaNecesidad(imi, p);
  const sugerida = agg.sugerida[k] ?? 0;
  const quiebre = agg.quiebre[k] ?? 0;
  const lectura = [
    imi === null ? "sin IMI" : `IMI ${textoImi(imi)}`,
    banda ? NOMBRE_BANDA_NECESIDAD[banda] : null,
    sugerida > 0 ? `sugerido ${unidades(sugerida)} u` : null,
    quiebre > 0 ? `${quiebre} en quiebre` : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="flex flex-col items-end gap-0.5">
      <PastillaImi texto={textoImi(imi)} banda={banda} lectura={lectura} />
      {sugerida > 0 && (
        <span aria-hidden="true" className="num text-xs font-semibold text-tinta">
          {unidades(sugerida)}
        </span>
      )}
      {quiebre > 0 && (
        <span aria-hidden="true" className="text-xs font-medium text-quiebre">
          {quiebre} en quiebre
        </span>
      )}
    </div>
  );
}

/** «origen manual, por Ana, el 16-dic-26»: solo lo que llega (al comprador no le viajan, Q2). */
export function detalleDecision(d: DecisionAnioApi): string | null {
  const partes = [d.origen ? `origen ${ETIQUETA_ORIGEN[d.origen]}` : null, d.por ? `por ${d.por}` : null, d.fecha ? `el ${instantePantalla(d.fecha, false)}` : null].filter(Boolean);
  return partes.length > 0 ? partes.join(", ") : null;
}

export function BadgeDecision({ d }: { d: DecisionAnioApi }) {
  const detalle = detalleDecision(d);
  // `relative`: el texto oculto (absoluto) queda dentro de la celda y no estira la página fuera del contenedor que desplaza.
  return (
    <span className="relative">
      <Badge tono={TONO_DECISION[d.estado]}>{ETIQUETA_DECISION[d.estado]}</Badge>
      {detalle && <span className="sr-only">, {detalle}</span>}
    </span>
  );
}

function CeldaNombre({ fila, onAlternar, onAbrir }: { fila: FilaTabla; onAlternar: (clave: string, abierto: boolean) => void; onAbrir: (clave: string) => void }) {
  if (fila.tipo === "total") {
    return (
      <span>
        Total <span className="num text-xs font-normal text-tinta-suave">({formatearNumero(fila.agg.n)})</span>
      </span>
    );
  }
  if (fila.tipo === "grupo") {
    return (
      <button
        type="button"
        aria-expanded={fila.abierto}
        onClick={() => onAlternar(fila.clave, !fila.abierto)}
        className={`inline-flex items-start gap-1 rounded-sm text-left text-tinta hover:text-marca-oscura focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11 ${fila.nivel === 2 ? "pl-3" : ""}`}
      >
        <span aria-hidden="true">{fila.abierto ? "▾" : "▸"}</span>
        <span>
          {fila.titulo} <span className="num text-xs font-normal text-tinta-suave">({formatearNumero(fila.agg.n)})</span>
        </span>
      </button>
    );
  }
  const n = fila.nombres;
  const sangria = fila.nivel === 2 ? "pl-7" : fila.nivel === 1 ? "pl-4" : "";
  return (
    <div className={`space-y-0.5 ${sangria}`}>
      <p>
        <BotonAbrirPanel clave={fila.c.fila.clave} onAbrir={onAbrir}>
          {n.linea} · {n.agrupacion}
        </BotonAbrirPanel>
      </p>
      <p className="text-xs text-tinta-suave">
        {n.genero} · {n.mundo}
      </p>
      {n.equivalencias.length > 0 && <p className="text-xs text-tinta-suave">Suma {textoEquivalencias(n.equivalencias)}</p>}
      {fila.c.conAjustes && (
        <p className="whitespace-nowrap">
          <Badge tono="aviso">con ajustes</Badge>
        </p>
      )}
    </div>
  );
}

/** «MANGA LARGA y MANGA CORTA», «A, B y C». */
export function textoEquivalencias(xs: readonly string[]): string {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;
}

const cifra = (n: number): ReactNode => <span className="num">{unidades(n)}</span>;

export function TablaNecesidades({
  filas,
  meses,
  iDesde,
  kPrima,
  anio,
  parametros,
  minLlegada,
  orden,
  onOrdenar,
  onAlternar,
  onAbrir,
  vacio,
}: {
  filas: FilaTabla[];
  /** Los meses de la ventana, en orden («desde» … «hasta»). */
  meses: readonly Mes[];
  /** Índice de «desde» en el horizonte (el `j` del primer mes). */
  iDesde: number;
  kPrima: Mes;
  anio: number;
  parametros: { objetivo: number; reposicion: number; temporada?: ValoresTemporada };
  minLlegada: number | null;
  orden: OrdenNecesidades;
  onOrdenar: (clave: ClaveOrden) => void;
  onAlternar: (clave: string, abierto: boolean) => void;
  /** Abre el panel del flujo de la GMLam (botón del nombre y clic en la fila). */
  onAbrir: (clave: string) => void;
  vacio: ReactNode;
}) {
  const agregado = (f: FilaTabla): Agregado | null => (f.tipo === "gmlam" ? null : f.agg);
  const columnas: Columna<FilaTabla>[] = [
    { clave: "gmlam", titulo: "Línea · agrupación", fija: true, ordenable: true, render: (f) => <CeldaNombre fila={f} onAlternar={onAlternar} onAbrir={onAbrir} /> },
    {
      clave: "decision",
      titulo: `Decisión ${anio}`,
      ayuda: `Estado de la proyección del ${anio} de la línea: decidida, pendiente (con registros sin decidir que bloquean el cierre) o sin proyección.`,
      render: (f) => (f.tipo === "gmlam" ? <BadgeDecision d={decisionDe(f.c.fila, anio)} /> : f.agg.enQuiebre > 0 ? <span className="text-xs font-medium text-quiebre">{formatearNumero(f.agg.enQuiebre)} en quiebre</span> : null),
    },
    {
      clave: "temporada",
      titulo: "Temporada",
      ayuda:
        "La temporada de la línea: la marca de sus agrupaciones de estacionalidad (Maestros); si mezcla marcas, la que tiene más de la mitad de su venta proyectada. «cambiada»: la cambiaste en el panel en esta sesión.",
      render: (f) => (f.tipo === "gmlam" ? <ChipTemporada c={f.c} fines={parametros.temporada} /> : null),
    },
    {
      clave: "stock",
      titulo: "Stock hoy",
      unidad: "u",
      ayuda: `Stock de la cadena (CD y tiendas) al cierre de ${mesCortoAnio(kPrima)}, el último mes publicado.`,
      className: "text-right whitespace-nowrap",
      render: (f) => cifra(f.tipo === "gmlam" ? f.resumen.stockHoy : f.agg.stockHoy),
    },
    {
      clave: "stock-inicio",
      titulo: "Stock al inicio de la ventana",
      unidad: "u",
      ayuda: "El stock con que empieza el primer mes de la ventana, después de los meses anteriores (con lo que llega y se vende en ellos). Igual al de hoy si la ventana empieza en el primer mes del Flujo.",
      className: "text-right whitespace-nowrap",
      render: (f) => cifra(f.tipo === "gmlam" ? f.resumen.stockInicio : f.agg.stockInicio),
    },
    {
      clave: "llegadas",
      titulo: "Llegadas registradas",
      unidad: "u",
      ayuda: "Compras registradas que llegan dentro de la ventana: con OC y, con «Incluir compras sin OC», también las que aún no tienen OC.",
      className: "text-right whitespace-nowrap",
      render: (f) => cifra(f.tipo === "gmlam" ? f.resumen.llegadas : f.agg.llegadas),
    },
    {
      clave: "venta",
      titulo: "Venta",
      unidad: "u",
      ayuda: "Venta proyectada dentro de la ventana, con la base de venta elegida.",
      className: "text-right whitespace-nowrap",
      render: (f) => cifra(f.tipo === "gmlam" ? f.resumen.venta : f.agg.venta),
    },
    ...meses.map(
      (m, k): Columna<FilaTabla> => ({
        clave: `mes-${m}`,
        titulo: `IMI y sugerida ${mesCortoAnio(m)}`,
        encabezado: mesCortoAnio(m),
        unidad: "IMI · u",
        grupo: "meses",
        className: "text-right whitespace-nowrap",
        render: (f) => {
          const a = agregado(f);
          if (a) return <CeldaAgregada agg={a} k={k} p={parametros} />;
          if (f.tipo !== "gmlam") return null;
          return <CeldaGmlam celda={celdaMes(f.c, iDesde + k, m, parametros, minLlegada)} />;
        },
      })
    ),
    {
      clave: "total",
      titulo: "Total sugerido",
      unidad: "u",
      ordenable: true,
      className: "text-right whitespace-nowrap font-semibold",
      render: (f) => cifra(f.tipo === "gmlam" ? f.c.r.total_sugerido : f.agg.total),
    },
    {
      clave: "llegadas-n",
      titulo: "Nº de llegadas",
      ordenable: true,
      className: "text-right whitespace-nowrap",
      render: (f) => <span className="num">{formatearNumero(f.tipo === "gmlam" ? f.c.r.n_llegadas : f.agg.nLlegadas)}</span>,
    },
  ];
  const claveOrden: Record<string, ClaveOrden> = { gmlam: "gmlam", total: "total", "llegadas-n": "llegadas" };
  const columnaOrden = Object.entries(claveOrden).find(([, v]) => v === orden.clave)?.[0] ?? "total";
  return (
    // Atajo de mouse: el clic en la fila abre el panel (el teclado usa el botón del nombre, que es el control real).
    <div onClick={(e) => abrirDesdeClic(e, "tr")}>
      <DataTable
        etiqueta="Necesidades de compra por línea y agrupación"
        encabezadoFijo
        columnas={columnas}
        grupos={[{ clave: "meses", titulo: "IMI a 3 meses y llegada sugerida", ayuda: AYUDA_IMI_3 }]}
        filas={filas}
        claveFila={(f) => f.clave}
        claseFila={CLASE_FILA}
        ordenActual={{ clave: columnaOrden, dir: orden.dir }}
        onOrdenar={(c) => {
          const clave = claveOrden[c];
          if (clave) onOrdenar(clave);
        }}
        vacio={vacio}
      />
    </div>
  );
}
