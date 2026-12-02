"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chips, type ChipItem } from "@/components/ui/chips";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/form";
import type { LaminaResumenApi } from "@/lib/mesa/tipos-api";
import { badgeEscritura } from "./vista-escritura";
import { chipEstado, ESTADOS_FILTRO, ETIQUETA_ESTADO_FILTRO, hayFiltrosLista, lineaCifrasItem, type AccionUrlMesa, type EstadoFiltro, type FiltrosMesa } from "./vista";
import { esIncompleta, gmlCoincidentes, MAX_CONTIENE, TEXTO_INCOMPLETA, textoMasContiene, textoMotivoLaminaPropia } from "./vista-composicion";

/**
 * Columna izquierda de la mesa (§4.3): filtros (estado, mundo, búsqueda por título, mundo o GML) y la lista ya ordenada por el servidor (de mayor a
 * menor `Y+1` de tiendas actuales, «Otras» al final). En el teléfono es la primera vista; al elegir una lámina se oculta y la lámina ocupa la pantalla.
 *
 * E1c (§4.4 punto 1): una «Otras» que aparece por un GML muestra «contiene: …» (hasta 3 y «+n») y, junto a cada GML, «Darle lámina propia» (abre la
 * «Otras» con `&gml=…&accion=lamina-propia`), deshabilitado con su motivo si no se puede. Elegir esa «Otras» la abre con el primer GML resaltado.
 * Una lámina activa sin GML (intento cortado) sale «incompleta: repite la acción», sin cifras.
 */
export function ListaLaminas({
  laminas,
  total,
  mundos,
  filtros,
  texto,
  anio,
  soloLectura = false,
  cargando,
  onTexto,
  onCambiar,
  onLimpiar,
  onElegir,
}: {
  laminas: readonly LaminaResumenApi[];
  /** Láminas del grupo sin filtrar. */
  total: number;
  mundos: readonly { id: string; nombre: string }[];
  filtros: FiltrosMesa;
  texto: string;
  anio: number;
  /** Año de solo lectura: «Darle lámina propia» deshabilitado. */
  soloLectura?: boolean;
  cargando: boolean;
  onTexto: (t: string) => void;
  onCambiar: (c: Partial<FiltrosMesa>) => void;
  onLimpiar: () => void;
  onElegir: (id: string, gml?: string | null, accion?: AccionUrlMesa | null) => void;
}) {
  const itemsEstado: ChipItem<EstadoFiltro>[] = ESTADOS_FILTRO.map((e) => ({ id: e, label: ETIQUETA_ESTADO_FILTRO[e] }));
  return (
    <section aria-label="Láminas" className="min-w-0 space-y-3">
      <Chips etiqueta="Filtrar por estado" items={itemsEstado} activo={filtros.estado} onCambiar={(e) => onCambiar({ estado: e })} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
        <Field label="Mundo">
          <Select className="h-11" value={filtros.mundo ?? ""} onChange={(e) => onCambiar({ mundo: e.target.value || null })}>
            <option value="">Todos</option>
            {mundos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Buscar">
          <Input className="h-11" type="search" value={texto} maxLength={80} placeholder="Título, mundo o GML" onChange={(e) => onTexto(e.target.value)} />
        </Field>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-tinta-suave">
        <span aria-live="polite">
          {laminas.length} de {total} láminas{cargando ? " · actualizando…" : ""}
        </span>
        {hayFiltrosLista(filtros) && (
          <Button variante="fantasma" tamano="sm" className="h-11! md:h-8!" onClick={onLimpiar}>
            Limpiar filtros
          </Button>
        )}
      </div>
      {laminas.length === 0 ? (
        <EmptyState titulo={total === 0 ? "No hay láminas en este grupo" : "Ninguna lámina cumple los filtros"} detalle={total === 0 ? "El admin crea las láminas con «Crear láminas desde Vector2», en la pestaña Láminas." : undefined} />
      ) : (
        <ul className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie">
          {laminas.map((l) => {
            const chip = chipEstado(l.estado);
            const escrita = badgeEscritura(l.escritura);
            const activa = l.id === filtros.lamina;
            const incompleta = esIncompleta(l);
            const contiene = gmlCoincidentes(l, filtros.q, soloLectura);
            const mas = textoMasContiene(contiene.length);
            return (
              <li key={l.id} className={activa ? "bg-marca-suave" : undefined}>
                <button
                  type="button"
                  onClick={() => onElegir(l.id, contiene[0]?.gml_id ?? null)}
                  aria-current={activa ? "true" : undefined}
                  className={`block min-h-11 w-full px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marca ${activa ? "bg-marca-suave" : "hover:bg-neutro-suave"}`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words text-sm font-medium text-tinta">{l.titulo}</span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      {incompleta ? <Badge tono="aviso">{TEXTO_INCOMPLETA}</Badge> : <Badge tono={chip.tono}>{chip.texto}</Badge>}
                      {escrita && <Badge tono={escrita.tono}>{escrita.texto}</Badge>}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-tinta-suave">{l.es_otras ? "Otras líneas menores" : (l.mundo ?? "—")}</span>
                  {!incompleta && <span className="mt-0.5 block font-mono text-xs tabular-nums text-tinta">{lineaCifrasItem(l, anio)}</span>}
                </button>
                {contiene.length > 0 && (
                  <div className="space-y-1 px-3 pb-2.5">
                    <p className="text-xs text-tinta-suave">
                      contiene: {contiene.slice(0, MAX_CONTIENE).map((g) => g.nombre).join(", ")}
                      {mas ? ` ${mas}` : ""}
                    </p>
                    <ul className="space-y-1" aria-label={`GML de ${l.titulo} que casan con la búsqueda`}>
                      {contiene.slice(0, MAX_CONTIENE).map((g) => {
                        const motivo = textoMotivoLaminaPropia(g.lamina_propia, l.titulo);
                        return (
                          <li key={g.gml_id} className="flex flex-wrap items-center gap-2">
                            <span className="min-w-0 break-words text-xs font-medium text-tinta">{g.nombre}</span>
                            <Button
                              variante="secundario"
                              tamano="sm"
                              className="h-11! md:h-8!"
                              disabled={!g.lamina_propia.puede}
                              title={motivo ?? undefined}
                              aria-label={`Darle lámina propia a ${g.nombre}`}
                              onClick={() => onElegir(l.id, g.gml_id, "lamina-propia")}
                            >
                              Darle lámina propia
                            </Button>
                            {motivo && <span className="basis-full text-xs text-tinta-suave">{motivo}</span>}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
