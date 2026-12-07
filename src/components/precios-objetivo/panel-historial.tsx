"use client";

import { useState } from "react";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { api } from "@/lib/api-client";
import { formatearNumero, mensajeError } from "@/lib/formato";
import type { EventoPrecioApi, HistorialPreciosApi } from "@/lib/precios-objetivo/tipos-api";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ETIQUETA_ACCION_EVENTO, formatearFechaHora, textoOrigenEvento, textoValores, urlHistorial } from "./vista";

export type FiltroHistorial = { precio: string | null; lote: string | null };

/**
 * Pestaña «Historial» (ficha 15 §4.4): los cambios de todas las combinaciones, de 200 en 200 con [Ver más] (cursor `siguiente`), los
 * más recientes primero. Se filtra por combinación (desde [Historial] de una fila, `?precio=`) o por lote («Ver esta importación»,
 * `?lote=`), con «Quitar filtro». Lo ven los tres roles. Quien lo monta le pone `key` con el filtro: cambiar de filtro vuelve a empezar.
 */
export function PanelHistorial({
  filtro,
  nombrePrecio,
  onFiltrar,
}: {
  filtro: FiltroHistorial;
  /** Nombre de la combinación filtrada, si la tabla la conoce. */
  nombrePrecio: string | null;
  onFiltrar: (f: FiltroHistorial) => void;
}) {
  const primera = useLectura<HistorialPreciosApi>(urlHistorial(filtro));
  const [mas, setMas] = useState<{ eventos: EventoPrecioApi[]; siguiente: string | null } | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [errorMas, setErrorMas] = useState<string | null>(null);

  const eventos = [...(primera.datos?.eventos ?? []), ...(mas?.eventos ?? [])];
  const siguiente = mas ? mas.siguiente : (primera.datos?.siguiente ?? null);

  async function verMas() {
    if (!siguiente) return;
    setLeyendo(true);
    setErrorMas(null);
    try {
      const r = await api.get<HistorialPreciosApi>(urlHistorial(filtro, siguiente));
      setMas((m) => ({ eventos: [...(m?.eventos ?? []), ...r.eventos], siguiente: r.siguiente }));
    } catch (e) {
      setErrorMas(mensajeError(e));
    } finally {
      setLeyendo(false);
    }
  }

  const combinacionFiltrada = nombrePrecio ?? (filtro.precio ? (eventos[0]?.combinacion ?? "esta combinación") : null);
  const archivoFiltrado = filtro.lote ? (eventos[0]?.archivo_nombre ?? "esta importación") : null;

  const columnas: Columna<EventoPrecioApi>[] = [
    { clave: "fecha", titulo: "Fecha y hora", render: (e) => <span className="whitespace-nowrap text-xs">{formatearFechaHora(e.created_at)}</span> },
    { clave: "quien", titulo: "Quién", render: (e) => <span className="whitespace-nowrap">{e.usuario_nombre ?? "—"}</span> },
    { clave: "combinacion", titulo: "Combinación", render: (e) => <span className="font-medium">{e.combinacion}</span> },
    { clave: "accion", titulo: "Acción", render: (e) => <Badge tono={e.accion === "quitar" ? "alerta" : e.accion === "crear" ? "exito" : "marca"}>{ETIQUETA_ACCION_EVENTO[e.accion]}</Badge> },
    {
      clave: "resumen",
      titulo: "Resumen",
      render: (e) => (
        <span className="text-xs">
          {e.resumen ?? (
            <>
              {textoValores(e.antes)} → {textoValores(e.despues)}
            </>
          )}
        </span>
      ),
    },
    {
      clave: "origen",
      titulo: "Origen",
      render: (e) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs">{textoOrigenEvento(e)}</span>
          {e.lote_id && e.lote_id !== filtro.lote && (
            <Button variante="fantasma" tamano="sm" onClick={() => onFiltrar({ precio: null, lote: e.lote_id })}>
              Ver esta importación
            </Button>
          )}
        </span>
      ),
    },
    { clave: "parametros", titulo: "Parámetros", render: (e) => <span className="font-mono text-xs">v{e.parametros_version}</span> },
  ];

  return (
    <div className="space-y-4">
      {(combinacionFiltrada || archivoFiltrado) && (
        <Alert tono="info">
          {combinacionFiltrada ? `Cambios de ${combinacionFiltrada}.` : `Cambios de la importación ${archivoFiltrado}.`}{" "}
          <button type="button" onClick={() => onFiltrar({ precio: null, lote: null })} className="font-medium underline underline-offset-2">
            Quitar filtro
          </button>
        </Alert>
      )}
      {primera.error && <Alert onCerrar={() => primera.setError(null)}>{primera.error}</Alert>}
      {errorMas && <Alert onCerrar={() => setErrorMas(null)}>{errorMas}</Alert>}
      {primera.cargando && !primera.datos ? (
        <p className="py-6 text-center text-sm text-tinta-suave">Cargando…</p>
      ) : eventos.length === 0 && !primera.error ? (
        <EmptyState titulo="Todavía no hay cambios" detalle="Cada vez que se define, edita, quita o reactiva un precio queda aquí." />
      ) : (
        <>
          <DataTable etiqueta="Historial de precios objetivo" columnas={columnas} filas={eventos} claveFila={(e) => e.id} />
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-tinta-suave">{formatearNumero(eventos.length)} cambios a la vista</span>
            {siguiente && (
              <Button variante="secundario" onClick={() => void verMas()} disabled={leyendo}>
                {leyendo ? "Leyendo…" : "Ver más"}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
