"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chips } from "@/components/ui/chips";
import { Modal } from "@/components/ui/modal";
import { mensajeError } from "@/lib/formato";
import type { EventoApi, ListaEventosApi } from "@/lib/proyeccion/tipos-viva";
import { etiquetaTipoEvento, momentoCorto, textoRampaEvento } from "@/lib/proyeccion/viva-vista";
import { Cargando } from "./comunes";
import { useLectura } from "./use-proyeccion";
import { enlaceLoteEnContexto, FILTROS_HISTORIAL, TEXTO_HISTORIAL_VACIO, textoEnlaceLote, textoMovimientoEvento, urlEventos, type FiltroHistorial } from "./vista";

/** Dónde está abierto el Historial: la viva (los dos `null`), una foto (`foto`) o una proyección del archivo anterior (`proyeccion`). */
export type ContextoHistorial = { foto: string | null; proyeccion: string | null };

/** Las páginas que se suman con «Mostrar más», de la lista de ESA url (otro filtro empieza de cero). */
type Mas = { url: string; eventos: EventoApi[]; siguiente: string | null };

/**
 * Panel «Historial» (07k E2a, §12.5.2; decisión 432): los eventos de la proyección abierta (la viva, una foto o la `cierre_anio`), del más nuevo al más
 * viejo, de a 50, con el filtro Todos · Decisiones · Lotes · Cálculo · Fotos y «Mostrar más». Se hace con el `Modal` del kit (ancho `max-w-3xl`): el kit
 * no tiene panel lateral y no se inventa uno. SOLO LECTURA en E2a: no hay «Deshacer» ni «Rehacer» (son de E2b); un lote lleva «Ir a su deshacer», que
 * abre ESE lote en su módulo (decisión 439), y un evento que no se puede deshacer, la frase del porqué en gris.
 */
export function HistorialPanel({
  proyeccionId,
  nombre,
  esFoto,
  contexto,
  hoy,
  onCerrar,
}: {
  proyeccionId: string;
  /** Nombre de lo que se mira («Proyección 2026–2027», «Foto de nov-26»), para el título. */
  nombre: string;
  esFoto: boolean;
  contexto: ContextoHistorial;
  /** Fecha de Lima (`aaaa-mm-dd`) para «hoy 20:12». */
  hoy: string;
  onCerrar: () => void;
}) {
  const [filtro, setFiltro] = useState<FiltroHistorial>("todos");
  const url = urlEventos(proyeccionId, filtro);
  const primera = useLectura<ListaEventosApi>(url);
  const [mas, setMas] = useState<Mas | null>(null);
  const [leyendoMas, setLeyendoMas] = useState(false);
  const [errorMas, setErrorMas] = useState<{ url: string; mensaje: string } | null>(null);

  const extra = mas?.url === url ? mas : null;
  const eventos = [...(primera.datos?.eventos ?? []), ...(extra?.eventos ?? [])];
  const siguiente = extra ? extra.siguiente : (primera.datos?.siguiente ?? null);
  const fallaMas = errorMas?.url === url ? errorMas.mensaje : null;

  function mostrarMas() {
    if (!siguiente || leyendoMas) return;
    const deUrl = url;
    setLeyendoMas(true);
    setErrorMas(null);
    api
      .get<ListaEventosApi>(urlEventos(proyeccionId, filtro, siguiente))
      .then((r) => setMas((m) => ({ url: deUrl, eventos: [...(m?.url === deUrl ? m.eventos : []), ...r.eventos], siguiente: r.siguiente })))
      .catch((e: unknown) => setErrorMas({ url: deUrl, mensaje: mensajeError(e) }))
      .finally(() => setLeyendoMas(false));
  }

  return (
    <Modal
      titulo={`Historial · ${nombre}`}
      descripcion={
        esFoto
          ? "Lo que pasó en esta proyección hasta la foto, del más nuevo al más viejo. Es de una foto: solo lectura."
          : "Cada cambio de la proyección, del más nuevo al más viejo: quién, cuándo y qué movió. Los lotes se deshacen desde su historial."
      }
      ancho="max-w-3xl"
      onCerrar={onCerrar}
      pie={
        <Button variante="secundario" onClick={onCerrar}>
          Cerrar
        </Button>
      }
    >
      <div className="min-w-0 space-y-3">
        <Chips<FiltroHistorial> items={FILTROS_HISTORIAL.map((f) => ({ id: f.id, label: f.label }))} activo={filtro} onCambiar={setFiltro} etiqueta="Filtrar el historial" />
        {primera.error && (
          <Alert tono="alerta">
            <span className="block">No se pudo leer el historial: {primera.error}</span>
            <Button variante="secundario" tamano="sm" className="mt-2" onClick={() => void primera.recargar()}>
              Reintentar
            </Button>
          </Alert>
        )}
        {primera.cargando && !primera.datos && !primera.error && <Cargando texto="Leyendo el historial…" />}
        {primera.datos && <ListaEventos eventos={eventos} hoy={hoy} contexto={contexto} viva={primera.datos.viva} onIrALote={onCerrar} />}
        {fallaMas && (
          <Alert tono="alerta">
            <span className="block">No se pudieron leer más eventos: {fallaMas}</span>
            <Button variante="secundario" tamano="sm" className="mt-2" onClick={mostrarMas}>
              Reintentar
            </Button>
          </Alert>
        )}
        {primera.datos && siguiente && !fallaMas && (
          <div className="flex justify-center">
            <Button variante="secundario" onClick={mostrarMas} disabled={leyendoMas}>
              {leyendoMas ? "Leyendo…" : "Mostrar más"}
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

/**
 * La lista del Historial (presentacional; la prueba R32 la pinta): una entrada por evento con cuándo, quién, el tipo y la descripción del servidor; el Δ
 * por año (o «n filas · se ve en su lote»), la rampa de una decisión de tienda (decisión 438), la nota, «Ir a su deshacer» en los lotes («Ver su lote» en una foto) y, en gris, por
 * qué no se deshace. En E2a nunca hay botones de deshacer, aunque un evento llegara `deshacible`.
 */
export function ListaEventos({
  eventos,
  hoy,
  contexto,
  viva,
  onIrALote,
}: {
  eventos: readonly EventoApi[];
  hoy: string;
  contexto: ContextoHistorial;
  /** `viva` de la respuesta: en una foto (`false`) el enlace de un lote dice «Ver su lote» en vez de «Ir a su deshacer». */
  viva: boolean;
  onIrALote?: () => void;
}) {
  if (eventos.length === 0) return <p className="py-6 text-center text-sm text-tinta-suave">{TEXTO_HISTORIAL_VACIO}</p>;
  return (
    <ol className="divide-y divide-borde rounded-lg border border-borde" aria-label="Eventos de la proyección">
      {eventos.map((e) => {
        const movimiento = textoMovimientoEvento(e);
        const rampa = textoRampaEvento(e.rampa);
        return (
          <li key={e.id} className="min-w-0 space-y-1 px-3 py-2.5 text-sm">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="whitespace-nowrap text-tinta-suave">{momentoCorto(e.created_at, hoy)}</span>
              <span aria-hidden className="text-tinta-suave">
                ·
              </span>
              <span className="font-medium text-tinta">{e.usuario_nombre || "Automática"}</span>
              <Badge tono={e.grupo === "lotes" ? "marca" : "neutro"}>{etiquetaTipoEvento(e.tipo)}</Badge>
            </p>
            <p className="break-words text-tinta">{e.descripcion}</p>
            {(movimiento || rampa) && (
              <p className="flex flex-wrap gap-x-3 font-mono text-xs tabular-nums text-tinta-suave">
                {movimiento && <span>{movimiento}</span>}
                {rampa && <span>{rampa}</span>}
              </p>
            )}
            {e.nota && <p className="break-words text-xs text-tinta">Nota: {e.nota}</p>}
            {(e.lote || e.texto_no_deshacible) && (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {e.texto_no_deshacible && <span className="text-tinta-suave">{e.texto_no_deshacible}</span>}
                {e.lote && (
                  <Link
                    href={enlaceLoteEnContexto(e.lote.enlace, contexto)}
                    onClick={onIrALote}
                    className="inline-flex items-center font-medium text-marca-oscura underline underline-offset-2 hover:text-marca tactil:min-h-11"
                  >
                    {textoEnlaceLote(viva)}
                  </Link>
                )}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
