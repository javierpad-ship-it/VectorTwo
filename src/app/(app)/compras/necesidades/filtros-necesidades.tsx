"use client";

import { useState } from "react";
import { ChipsMultiples } from "@/components/ui/chips-multiples";
import { Field, Input } from "@/components/ui/form";
import { BotonQuitarFiltros, FiltrosArbol, SelectFiltroId } from "@/components/compras/barra-filtros";
import { useTextoDiferido } from "@/lib/use-texto-diferido";
import { ESTADOS_DECISION, type EstadoDecisionNecesidades, type GrupoNecesidades } from "@/lib/necesidades/tipos-api";
import type { TemporadaNecesidades } from "@/lib/necesidades/temporada";
import { ETIQUETA_DECISION, GRUPOS_VISTA, leerMinimoLlegada, TEMPORADAS_VISTA, type OpcionId, type UrlNecesidades } from "@/lib/necesidades/vista";

/** El id de la rejilla de filtros: «Quitar filtros» devuelve el foco a su primer control. */
export const ID_FILTROS_NECESIDADES = "filtros-necesidades";

export type CambiosFiltros = Partial<Pick<UrlNecesidades, "genero" | "mundo" | "linea" | "agrupacion" | "grupos" | "decisiones" | "minLlegada" | "temporadas">>;

/** Cuántos filtros de vista están aplicados (el alcance, la búsqueda y «Solo las que piden» no cuentan). 08l2: la temporada cuenta. */
export function filtrosAplicados(
  v: Pick<UrlNecesidades, "genero" | "mundo" | "linea" | "agrupacion" | "grupos" | "decisiones" | "minLlegada"> & { temporadas?: readonly TemporadaNecesidades[] },
): number {
  return (
    [v.genero, v.mundo, v.linea, v.agrupacion].filter((x) => x !== null).length +
    (v.grupos.length > 0 ? 1 : 0) +
    (v.decisiones.length > 0 ? 1 : 0) +
    (v.minLlegada !== null ? 1 : 0) +
    ((v.temporadas?.length ?? 0) > 0 ? 1 : 0)
  );
}

export const SIN_FILTROS: CambiosFiltros = { genero: null, mundo: null, linea: null, agrupacion: null, grupos: [], decisiones: [], minLlegada: null, temporadas: [] };

/**
 * Filtros de vista de Necesidades de compra (ficha 08l, §4.2), en un `<details>` «Filtros»: género, mundo, línea y agrupación con selección
 * única (los compartidos de Compras, por id), Grupo y «Decisión {año}» (propios), «Temporada» (08l2, la de la línea con la corrección de sesión) y «Mínimo por llegada» (Q4: solo atenúa, no cambia ninguna
 * cifra). Controlado desde fuera: el panel guarda todo en la URL.
 */
export function FiltrosNecesidades({
  valores,
  opciones,
  anio,
  onCambiar,
}: {
  valores: UrlNecesidades;
  opciones: { generos: OpcionId[]; mundos: OpcionId[]; lineas: OpcionId[]; agrupaciones: OpcionId[] };
  anio: number;
  onCambiar: (c: CambiosFiltros, modo: "push" | "replace") => void;
}) {
  const aplicados = filtrosAplicados(valores);
  const [abierto, setAbierto] = useState(aplicados > 0);
  const [errorMinimo, setErrorMinimo] = useState<string | null>(null);
  const [textoMinimo, escribirMinimo] = useTextoDiferido(valores.minLlegada === null ? "" : String(valores.minLlegada), (t) => {
    if (t.trim() === "") {
      setErrorMinimo(null);
      onCambiar({ minLlegada: null }, "replace");
      return;
    }
    const n = leerMinimoLlegada(t);
    if (n === null) {
      setErrorMinimo("Escribe un número entero de unidades, mayor que 0.");
      return;
    }
    setErrorMinimo(null);
    onCambiar({ minLlegada: n }, "replace");
  });

  return (
    <details open={abierto} onToggle={(e) => setAbierto(e.currentTarget.open)} className="rounded-lg border border-borde bg-superficie">
      <summary className="flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11">
        Filtros{aplicados > 0 ? ` (${aplicados})` : ""}
      </summary>
      <div className="space-y-4 border-t border-borde px-4 py-4">
        <div id={`${ID_FILTROS_NECESIDADES}-campos`} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FiltrosArbol valor={valores} opciones={opciones} onCambiar={(c) => onCambiar(c, "push")} />
          <SelectFiltroId etiqueta="Agrupación de marca" valor={valores.agrupacion} opciones={opciones.agrupaciones} textoTodos="Todas" onCambiar={(agrupacion) => onCambiar({ agrupacion }, "push")} />
          <Field label="Mínimo por llegada" hint={errorMinimo ? undefined : "Atenúa las sugeridas menores (no cambia el cálculo)."} error={errorMinimo ?? undefined}>
            <Input value={textoMinimo} onChange={(e) => escribirMinimo(e.target.value)} inputMode="numeric" autoComplete="off" placeholder="unidades" className="num" />
          </Field>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <div>
            <p className="mb-1 text-sm font-medium text-tinta">Grupo</p>
            <ChipsMultiples
              etiqueta="Grupo"
              items={GRUPOS_VISTA.map((g) => ({ id: g.id, label: g.label }))}
              valor={valores.grupos}
              onCambiar={(ids) => onCambiar({ grupos: ids as GrupoNecesidades[] }, "push")}
            />
          </div>
          <div>
            <p className="mb-1 text-sm font-medium text-tinta">Decisión {anio}</p>
            <ChipsMultiples
              etiqueta={`Decisión ${anio}`}
              items={ESTADOS_DECISION.map((d) => ({ id: d, label: ETIQUETA_DECISION[d] }))}
              valor={valores.decisiones}
              onCambiar={(ids) => onCambiar({ decisiones: ids as EstadoDecisionNecesidades[] }, "push")}
            />
          </div>
          <div>
            <p className="mb-1 text-sm font-medium text-tinta">Temporada</p>
            <ChipsMultiples
              etiqueta="Temporada"
              items={TEMPORADAS_VISTA.map((t) => ({ id: t.id, label: t.label }))}
              valor={valores.temporadas}
              onCambiar={(ids) => onCambiar({ temporadas: ids as TemporadaNecesidades[] }, "push")}
            />
          </div>
        </div>
        <BotonQuitarFiltros
          hay={aplicados > 0}
          idBarra={ID_FILTROS_NECESIDADES}
          onQuitar={() => {
            setErrorMinimo(null);
            onCambiar(SIN_FILTROS, "push");
          }}
        />
      </div>
    </details>
  );
}
