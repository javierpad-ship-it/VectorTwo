"use client";

import { ContenedorDesplazable } from "@/components/ui/contenedor-desplazable";
import type { ResultadoNecesidad } from "@/lib/necesidades/calculo";
import type { Mes } from "@/lib/necesidades/tipos-api";
import { etiquetaEjeFlujo, geometriaFlujo, mesCorto, resumenGraficoFlujo, textoBandaFlujo, textoUnidades } from "@/lib/necesidades/vista-panel";
import { formatearDecimal } from "@/lib/formato";

/** Props del gráfico del flujo de una GMLam (ficha 08l, §4.6). Solo los meses del Flujo: los extra no tienen stock. */
export type GraficoFlujoProps = {
  resultado: Pick<ResultadoNecesidad, "stock_fin" | "imi" | "sugerida" | "total_sugerido" | "n_llegadas" | "meses_quiebre"> & Partial<Pick<ResultadoNecesidad, "en_temporada">>;
  /** Los meses que se dibujan (índice 0 = `k'+1`), normalmente los del panel que caen dentro del horizonte. */
  meses: readonly Mes[];
  objetivo: number;
  reposicion: number;
  /** 08l2 (R36): el IMI objetivo fuera de temporada; con él, los meses fuera de temporada dibujan su propia banda. */
  objetivoFuera?: number;
  /** Título visible (y comienzo del `aria-label`). */
  titulo?: string;
};

export const TITULO_GRAFICO_FLUJO = "Stock final e IMI a 3 meses";

/**
 * SVG propio con geometría pura (`geometriaFlujo`, decisión 522): barras del stock final (eje izquierdo), la línea del IMI a 3 meses (eje
 * derecho), la banda entre la reposición y el objetivo y un ▲ en los meses con llegada sugerida. `role="img"` con un resumen; la leyenda va
 * en texto y la tabla del panel es la alternativa accesible. Se desplaza en horizontal en el celular.
 */
export function GraficoFlujo({ resultado, meses, objetivo, reposicion, objetivoFuera, titulo = TITULO_GRAFICO_FLUJO }: GraficoFlujoProps) {
  const g = geometriaFlujo(resultado, meses, { objetivo, reposicion, ...(objetivoFuera !== undefined ? { temporada: { objetivo_fuera: objetivoFuera } } : {}) });
  const base = g.area.y + g.area.alto;
  return (
    <figure className="space-y-2">
      <figcaption className="text-sm font-semibold text-tinta">{titulo}</figcaption>
      <ContenedorDesplazable etiqueta={`${titulo}, gráfico`}>
        <svg role="img" aria-label={resumenGraficoFlujo(titulo, resultado, meses)} width={g.ancho} height={g.alto} viewBox={`0 0 ${g.ancho} ${g.alto}`} className="block">
          {/* Banda entre la reposición y el objetivo (eje derecho), con trama para que no dependa del color. */}
          <defs>
            <pattern id="necesidades-banda" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" className="fill-exito-suave" />
              <line x1="0" y1="0" x2="0" y2="6" className="stroke-exito/30" strokeWidth="2" />
            </pattern>
          </defs>
          {g.bandas.map((b) => (
            <rect key={`b${b.x}`} x={b.x} y={b.y} width={b.ancho} height={Math.max(b.alto, 1)} fill="url(#necesidades-banda)" />
          ))}
          {g.marcasIzq.map((m) => (
            <g key={`i${m.valor}`}>
              <line x1={g.area.x} x2={g.area.x + g.area.ancho} y1={m.y} y2={m.y} className="stroke-borde" strokeWidth="1" />
              <text x={g.area.x - 6} y={m.y + 4} textAnchor="end" className="fill-tinta-suave text-[10px]">
                {etiquetaEjeFlujo(m.valor)}
              </text>
            </g>
          ))}
          {g.marcasDer.map((m) => (
            <text key={`d${m.valor}`} x={g.area.x + g.area.ancho + 6} y={m.y + 4} className="fill-tinta-suave text-[10px]">
              {formatearDecimal(m.valor, 0)}
            </text>
          ))}
          {g.barras.map((b) => (
            <g key={b.j}>
              <rect x={b.x} y={b.y} width={b.ancho} height={Math.max(b.alto, 0)} className="fill-tinta-suave/35" />
              <text x={b.x + b.ancho / 2} y={base + 16} textAnchor="middle" className="fill-tinta-suave text-[10px]">
                {mesCorto(b.mes)}
              </text>
            </g>
          ))}
          {g.lineas.map((tramo, i) => (
            <g key={`l${i}`}>
              <polyline points={tramo.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" className="stroke-tinta" strokeWidth="2" />
              {tramo.map((p) => (
                <circle key={p.j} cx={p.x} cy={p.y} r={p.recortado ? 4 : 3} className={p.recortado ? "fill-superficie stroke-tinta" : "fill-tinta"} strokeWidth="2" />
              ))}
            </g>
          ))}
          {g.sugeridas.map((s) => (
            <text key={`s${s.j}`} x={s.x} y={s.y + 2} textAnchor="middle" className="fill-tinta text-[12px] font-bold">
              ▲
            </text>
          ))}
        </svg>
      </ContenedorDesplazable>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-tinta-suave">
        <li>
          <span aria-hidden="true" className="mr-1 inline-block h-2.5 w-3 bg-tinta-suave/35 align-middle" />
          Barras: stock final (eje izquierdo, unidades)
        </li>
        <li>
          <span aria-hidden="true" className="mr-1 inline-block h-0.5 w-4 bg-tinta align-middle" />
          Línea: IMI a 3 meses (eje derecho, meses; el círculo hueco pasa del tope del eje)
        </li>
        <li>
          <span aria-hidden="true" className="mr-1 inline-block h-2.5 w-3 bg-exito-suave align-middle ring-1 ring-inset ring-exito/30" />
          {textoBandaFlujo(objetivo, reposicion, g.hayFuera ? objetivoFuera : undefined)}
        </li>
        <li>
          <span aria-hidden="true" className="mr-1 font-bold text-tinta">
            ▲
          </span>
          Mes con llegada sugerida{resultado.total_sugerido > 0 ? ` (en total ${textoUnidades(resultado.total_sugerido)})` : ""}
        </li>
      </ul>
    </figure>
  );
}
