"use client";

import { useRef, useState } from "react";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { u } from "./vista";
import { posicionVentana, type FilaVentana, type Ventana } from "./vista-stock";

type Fila = { tipo: "linea"; f: FilaVentana } | { tipo: "mas"; n: number } | { tipo: "total" };

const NUM = "text-right font-mono tabular-nums whitespace-nowrap";
const ANCHO_PANEL = 640;
const ALTO_PANEL = 420;
/** Líneas que muestra la vista previa: el resto se resume en una fila y el Total (= la celda) y el pie siempre se ven. */
export const LINEAS_VISTA_PREVIA = 6;

/**
 * Las líneas de compra de la ventana con su fila Total (= la cifra de la celda, R18). Con `maxLineas` (vista previa) muestra solo las primeras y
 * una fila «y k líneas más · clic para ver todas»; el Total sigue siendo el de TODAS las líneas.
 */
export function TablaVentana({ v, conGml, maxLineas }: { v: Ventana; conGml: boolean; maxLineas?: number }) {
  const conAgrupacion = v.filas.some((f) => f.agrupacion !== null);
  const visibles = maxLineas !== undefined && v.filas.length > maxLineas ? v.filas.slice(0, maxLineas) : v.filas;
  const resto = v.filas.length - visibles.length;
  const filas: Fila[] = [...visibles.map((f) => ({ tipo: "linea" as const, f })), ...(resto > 0 ? [{ tipo: "mas" as const, n: resto }] : []), { tipo: "total" as const }];
  const texto = (r: Fila, g: (f: FilaVentana) => string) => (r.tipo === "linea" ? g(r.f) : "");
  const columnas: Columna<Fila>[] = [
    {
      clave: "llega",
      titulo: "Llega",
      className: "whitespace-nowrap",
      render: (r) =>
        r.tipo === "total" ? (
          <span className="font-semibold">Total</span>
        ) : r.tipo === "mas" ? (
          <span className="text-xs text-tinta-suave">
            y {r.n === 1 ? "1 línea más" : `${r.n} líneas más`} · clic para ver todas
          </span>
        ) : (
          <span>
            {r.f.llega}
            {r.f.porIngresar && <span className="ml-1 text-xs font-medium text-alerta">por ingresar</span>}
          </span>
        ),
    },
    { clave: "compra", titulo: "Compra / OC", className: "whitespace-nowrap", render: (r) => texto(r, (f) => f.compra) },
    { clave: "embarque", titulo: "Embarque", className: "whitespace-nowrap", render: (r) => texto(r, (f) => f.embarque) },
    ...(conAgrupacion ? [{ clave: "agrupacion", titulo: "Agrupación", render: (r: Fila) => texto(r, (f) => f.agrupacion ?? "") }] : []),
    { clave: "marca", titulo: "Marca", render: (r) => texto(r, (f) => f.marca) },
    ...(conGml ? [{ clave: "gml", titulo: "GML", render: (r: Fila) => texto(r, (f) => f.gml) }] : []),
    { clave: "estado", titulo: "Estado", className: "whitespace-nowrap", render: (r) => texto(r, (f) => f.estado) },
    { clave: "u", titulo: "Unidades", className: NUM, render: (r) => (r.tipo === "linea" ? u(r.f.unidades) : r.tipo === "total" ? <span className="font-semibold">{u(v.total)}</span> : "") },
  ];
  return <DataTable etiqueta={v.titulo} columnas={columnas} filas={filas} claveFila={(r) => (r.tipo === "linea" ? r.f.clave : r.tipo)} claseFila={(r) => (r.tipo === "total" ? "bg-neutro-suave/60" : undefined)} />;
}

/**
 * Una cifra de «por llegar» con su ventana flotante (ficha 07j §4.4.6): al pasar el mouse o enfocar con el teclado se abre una vista previa con las
 * líneas de compra (en posición fija, para que el scroll de la tabla no la recorte); un clic o un toque la fija como diálogo (`Modal`: foco atrapado,
 * Esc o clic fuera la cierran). La ventana sale de la misma lista que la cifra: su total es la cifra de la celda (R18). Sin líneas, solo la cifra.
 */
export function CeldaLlegadas({ valor, ventana, conGml }: { valor: number; ventana: Ventana | null; conGml: boolean }) {
  const [vista, setVista] = useState<{ top: number; left: number; ancho: number } | null>(null);
  const [fija, setFija] = useState(false);
  /** Al cerrar el diálogo, el foco vuelve a la cifra: esa vuelta no reabre la vista previa. */
  const volviendo = useRef(false);

  if (!ventana || valor <= 0 || ventana.filas.length === 0) return <>{u(valor)}</>;

  const abrir = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setVista(posicionVentana(r, { ancho: window.innerWidth, alto: window.innerHeight }, { ancho: ANCHO_PANEL, alto: ALTO_PANEL }));
  };
  const n = ventana.filas.length;
  return (
    <>
      <button
        type="button"
        className="min-h-11 rounded px-1 font-mono tabular-nums text-marca-oscura underline decoration-dotted underline-offset-4 hover:bg-marca-suave focus-visible:outline-2 focus-visible:outline-marca md:min-h-0"
        aria-haspopup="dialog"
        aria-expanded={fija}
        aria-label={`${u(valor)}: ver ${n === 1 ? "la línea de compra" : `las ${n} líneas de compra`} de ${ventana.titulo}`}
        onMouseEnter={(e) => abrir(e.currentTarget)}
        onMouseLeave={() => setVista(null)}
        onFocus={(e) => {
          if (volviendo.current) {
            volviendo.current = false;
            return;
          }
          abrir(e.currentTarget);
        }}
        onBlur={() => setVista(null)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setVista(null);
        }}
        onClick={() => {
          setVista(null);
          setFija(true);
        }}
      >
        {u(valor)}
      </button>
      {vista && !fija && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-50 rounded-lg border border-borde bg-superficie p-3 text-left text-tinta shadow-xl"
          style={{ top: vista.top, left: vista.left, width: vista.ancho }}
        >
          <p className="mb-2 text-sm font-semibold">{ventana.titulo}</p>
          <TablaVentana v={ventana} conGml={conGml} maxLineas={LINEAS_VISTA_PREVIA} />
          <p className="mt-2 text-xs text-tinta-suave">Clic para fijar la ventana.</p>
        </div>
      )}
      {fija && (
        <Modal
          titulo={ventana.titulo}
          ancho="max-w-3xl"
          onCerrar={() => {
            volviendo.current = true;
            setFija(false);
          }}
        >
          <TablaVentana v={ventana} conGml={conGml} />
        </Modal>
      )}
    </>
  );
}
