"use client";

import { useId } from "react";
import { ContenedorDesplazable } from "@/components/ui/contenedor-desplazable";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import type { GrupoNecesidades } from "@/lib/necesidades/tipos-api";
import {
  etiquetaEje,
  etiquetaGrupo,
  GEOMETRIA_POR_DEFECTO,
  geometriaSugerido,
  gruposDelGrafico,
  mesCortoAnio,
  nombreMesCorto,
  resumenGrafico,
  TEXTO_SIN_SUGERIDO,
  totalesPorGrupo,
  unidadesU,
  type ColumnaSugerido,
} from "@/lib/necesidades/vista";

/**
 * Color y trama de cada grupo (§4.4): el color nunca va solo. Solo tokens del tema (`fill-*`/`stroke-*` sobre las variables de `globals.css`).
 * Hombre liso, Mujer con rayas, Infantil con puntos y Otros con cuadrícula.
 */
const ESTILO_GRUPO: Record<GrupoNecesidades, { fondo: string; trama: "liso" | "rayas" | "puntos" | "cuadricula" }> = {
  hombre: { fondo: "fill-marca", trama: "liso" },
  mujer: { fondo: "fill-mes-1", trama: "rayas" },
  infantil: { fondo: "fill-mes-3", trama: "puntos" },
  otros: { fondo: "fill-tinta-suave", trama: "cuadricula" },
};

function Tramas({ base }: { base: string }) {
  return (
    <defs>
      {(Object.keys(ESTILO_GRUPO) as GrupoNecesidades[]).map((g) => {
        const e = ESTILO_GRUPO[g];
        return (
          <pattern key={g} id={`${base}-${g}`} width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" className={e.fondo} />
            {e.trama === "rayas" && <line x1="0" y1="6" x2="6" y2="0" className="stroke-superficie" strokeWidth="1.2" />}
            {e.trama === "puntos" && <circle cx="3" cy="3" r="1.1" className="fill-superficie" />}
            {e.trama === "cuadricula" && (
              <>
                <line x1="0" y1="3" x2="6" y2="3" className="stroke-superficie" strokeWidth="0.9" />
                <line x1="3" y1="0" x2="3" y2="6" className="stroke-superficie" strokeWidth="0.9" />
              </>
            )}
          </pattern>
        );
      })}
    </defs>
  );
}

/**
 * Lo sugerido por mes de la ventana, en barras apiladas por grupo (ficha 08l, §4.4). SVG propio con la geometría pura de `vista.ts`: la app no
 * tiene librería de gráficos. Accesible: `role="img"` con un resumen, leyenda en texto con el total de cada grupo y «Ver como tabla». En el
 * celular desplaza en horizontal dentro de su recuadro.
 */
export function GraficoSugerido({ columnas }: { columnas: ColumnaSugerido[] }) {
  const base = useId().replace(/[^\w-]/g, "");
  const total = columnas.reduce((s, c) => s + c.total, 0);
  if (total <= 0) return <EmptyState titulo={TEXTO_SIN_SUGERIDO} detalle="Prueba con otro objetivo, otro punto de reposición u otra ventana." />;

  const grupos = gruposDelGrafico(columnas);
  const g = geometriaSugerido(columnas, grupos);
  const totales = totalesPorGrupo(columnas);
  const columnasTabla: Columna<ColumnaSugerido>[] = [
    { clave: "mes", titulo: "Mes", render: (c) => mesCortoAnio(c.mes) },
    ...grupos.map((gr) => ({ clave: gr, titulo: etiquetaGrupo(gr), unidad: "u", className: "text-right", render: (c: ColumnaSugerido) => <span className="num">{unidadesU(c.valores[gr])}</span> })),
    { clave: "total", titulo: "Total", unidad: "u", className: "text-right font-medium", render: (c) => <span className="num">{unidadesU(c.total)}</span> },
  ];

  return (
    <section aria-labelledby={`${base}-titulo`} className="space-y-3 rounded-xl border border-borde bg-superficie px-4 py-4 shadow-sm">
      <h2 id={`${base}-titulo`} className="text-base font-semibold text-tinta">
        Sugerido por mes
      </h2>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Leyenda del gráfico">
        {grupos.map((gr) => (
          <li key={gr} className="inline-flex items-center gap-1.5">
            <svg width="14" height="14" aria-hidden="true">
              <Tramas base={`${base}-l`} />
              <rect width="14" height="14" rx="2" fill={`url(#${base}-l-${gr})`} />
            </svg>
            <span className="text-tinta">{etiquetaGrupo(gr)}</span>
            <span className="num text-tinta-suave">{unidadesU(totales[gr])}</span>
          </li>
        ))}
      </ul>
      {/* QA 5: a 375 px el gráfico desborda; la región que se desplaza tiene nombre y recibe el foco (flechas), como las tablas. */}
      <ContenedorDesplazable etiqueta="Sugerido por mes" clase="overflow-x-auto rounded-md">
        <svg role="img" aria-label={resumenGrafico(columnas)} width={g.ancho} height={g.alto} viewBox={`0 0 ${g.ancho} ${g.alto}`} className="block text-tinta-suave">
          <Tramas base={base} />
          {g.marcas.map((m) => (
            <g key={m.valor}>
              <line x1={GEOMETRIA_POR_DEFECTO.margenIzq} x2={g.ancho - GEOMETRIA_POR_DEFECTO.margenDer} y1={m.y} y2={m.y} className="stroke-borde" strokeWidth="1" />
              <text x={GEOMETRIA_POR_DEFECTO.margenIzq - 6} y={m.y + 4} textAnchor="end" className="fill-tinta-suave text-[11px]">
                {etiquetaEje(m.valor)}
              </text>
            </g>
          ))}
          {g.barras.map((b) => (
            <g key={b.mes}>
              {b.segmentos.map((s) => (
                <rect key={s.grupo} x={b.x} y={s.y} width={b.ancho} height={Math.max(s.alto, 0.5)} fill={`url(#${base}-${s.grupo})`} />
              ))}
              {b.total > 0 && (
                <text x={b.x + b.ancho / 2} y={b.yTotal - 4} textAnchor="middle" className="fill-tinta text-[10px]">
                  {etiquetaEje(b.total)}
                </text>
              )}
              <text x={b.x + b.ancho / 2} y={g.y0 + 16} textAnchor="middle" className="fill-tinta-suave text-[11px]">
                {nombreMesCorto(b.mes)}
              </text>
            </g>
          ))}
        </svg>
      </ContenedorDesplazable>
      <details>
        <summary className="inline-flex cursor-pointer items-center rounded text-sm font-medium text-marca-oscura underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11">
          Ver como tabla
        </summary>
        <div className="mt-2">
          <DataTable etiqueta="Sugerido por mes y grupo" columnas={columnasTabla} filas={columnas} claveFila={(c) => c.mes} />
        </div>
      </details>
    </section>
  );
}
