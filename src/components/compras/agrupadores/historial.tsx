"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ETIQUETA_ACCION_AGRUPADOR_EVENTO, ETIQUETA_CAUSA_FECHA, type AccionAgrupadorEvento, type EventoAgrupadorApi } from "@/lib/compras/agrupadores/tipos-api";
import { useHistorial, type RefHistorial } from "@/lib/compras/agrupadores/use-agrupadores";
import { instantePantalla, plural } from "@/lib/formato";
import { fechaLima } from "../formato";
import { cambiosDeEvento, textoCambiosDeEvento } from "./vista-fechas";

/**
 * Historial de un viaje, un embarque o un paquete (ficha 08b §2.9, `compra_agrupador_eventos`): quién hizo qué y cuándo, con el motivo que
 * escribió. Los eventos no se editan ni se borran. Solo se lee cuando la persona lo abre, para no pedir de más al entrar al detalle.
 */
export function HistorialAgrupador({ referencia, titulo = "Historial" }: { referencia: RefHistorial; titulo?: string }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <section className="space-y-2" aria-label={titulo}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{titulo}</h3>
        <Button variante="secundario" tamano="sm" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto}>
          {abierto ? "Ocultar" : "Ver historial"}
        </Button>
      </div>
      {abierto && <ListaEventos referencia={referencia} />}
    </section>
  );
}

function ListaEventos({ referencia }: { referencia: RefHistorial }) {
  const lectura = useHistorial(referencia);
  const [hoy] = useState(() => fechaLima());
  if (lectura.cargando && !lectura.datos) return <p className="py-3 text-sm text-tinta-suave">Cargando el historial…</p>;
  if (lectura.error) return <Alert onCerrar={() => lectura.setError(null)}>{lectura.error}</Alert>;
  // La API los da del más antiguo al más reciente; aquí, como en el historial de una compra, lo último arriba.
  const eventos = [...(lectura.datos?.eventos ?? [])].reverse();
  if (eventos.length === 0) return <p className="py-3 text-sm text-tinta-suave">Todavía no hay movimientos.</p>;
  return (
    <ol className="divide-y divide-borde rounded-lg border border-borde bg-superficie">
      {eventos.map((ev) => (
        <EventoAgrupador key={ev.id} evento={ev} hoy={hoy} />
      ))}
    </ol>
  );
}

/**
 * 08m: los movimientos que cambian de embarque o parten el ingreso se distinguen en el historial (en el origen y en el destino o el
 * agrupador nuevo): su etiqueta («OC movida a otro embarque», «Ingreso partido»), la causa, el motivo y el resumen que nombra qué se movió.
 */
const ACCIONES_MOVER_PARTIR: readonly AccionAgrupadorEvento[] = ["mover_oc", "partir_ingreso"];

/** Un evento del historial: qué, quién y cuándo, la causa, el motivo y los cambios de fechas por hito o, si no, su resumen. */
export function EventoAgrupador({ evento: ev, hoy }: { evento: EventoAgrupadorApi; hoy: string }) {
  // Un cambio de fechas se cuenta por hito, en llano (de las fotos del evento); el resto, con su resumen.
  const cambios = cambiosDeEvento(ev);
  const movio = ev.compras.length > 0 && cambios.some((c) => c.hito === "ingreso_stock" || c.hito === "ingreso_cd" || c.hito === "ingreso_paquete");
  const moverPartir = ACCIONES_MOVER_PARTIR.includes(ev.accion);
  return (
    <li className={`break-words px-3 py-2 text-sm ${moverPartir ? "border-l-4 border-l-marca" : ""}`} data-accion={ev.accion}>
      <p>
        <strong>{ETIQUETA_ACCION_AGRUPADOR_EVENTO[ev.accion]}</strong>
        <span className="text-tinta-suave">
          {" "}
          · {ev.usuario_nombre ?? "—"} · {instantePantalla(ev.created_at)}
        </span>
      </p>
      {ev.causa && <p className="text-xs text-tinta">Causa: {ETIQUETA_CAUSA_FECHA[ev.causa]}</p>}
      {ev.motivo && <p className="text-xs text-tinta-suave">Motivo: “{ev.motivo}”</p>}
      {cambios.length > 0 ? (
        <p className="text-xs text-tinta">
          {textoCambiosDeEvento(cambios, hoy)}
          {movio && ` · movió ${plural(ev.compras.length, "compra", "compras")} de mes`}
        </p>
      ) : (
        ev.resumen && <p className="text-xs text-tinta">{ev.resumen}</p>
      )}
      {moverPartir && ev.compras.length > 0 && <p className="text-xs text-tinta-suave">{plural(ev.compras.length, "compra tocada", "compras tocadas")}</p>}
    </li>
  );
}
