"use client";

import { useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "@/components/ui/modal";
import { formatearNumero } from "@/lib/formato";
import type { CambioDeAnioConfirmadoApi, CambioDeAnioCuerpo, SimulacionCambioDeAnioApi } from "@/lib/proyeccion/tipos-viva";
import {
  agruparNoHeredadas,
  esReintentableCambioDeAnio,
  etiquetaAbrirAnio,
  pideRecargarCambioDeAnio,
  rangoAnios,
  textoBajoVendido,
  textoCalculandoCambioDeAnio,
  textoCalculoConVenta,
  textoCasillaCambioDeAnio,
  textoExitoCambioDeAnio,
  textoFalloAbrir,
  textoHeredadas,
  textoNoHeredadas,
  textoSaliente,
} from "@/lib/proyeccion/cambio-de-anio-vista";
import { mesCorto } from "@/lib/proyeccion/viva-vista";
import { NUM } from "./comunes";
import { useAccion, useOperacionLarga, type ErrorAccion } from "./use-proyeccion";

export const URL_CAMBIO_DE_ANIO = "/api/proyeccion/cambio-de-anio";

type Paso = "simular" | "abrir";

/** Cuerpo de cada paso (el servidor exige `confirmacion: true` para abrir). */
export const cuerpoCambioDeAnio = (paso: Paso): CambioDeAnioCuerpo => (paso === "simular" ? { simular: true } : { simular: false, confirmacion: true });

/**
 * 07k E3 §4.5, modal «Abrir 2027–2028» (`POST /api/proyeccion/cambio-de-anio`), en dos pasos:
 *   1. «Ver qué pasa» (`simular: true`): prepara la proyección del año nuevo heredando lo decidido de ese año y muestra cuántas se heredan, las que
 *      no (agrupadas por motivo, en palabras), las que quedan bajo lo vendido (aviso) y que la viva de hoy queda como foto «Cierre …». Compras
 *      sigue con la de siempre.
 *   2. Casilla obligatoria «Entiendo que Compras pasará a la proyección nueva» y **Abrir Y–Y+1** (`simular: false, confirmacion: true`).
 * Mientras calcula no se puede cerrar (Esc, fondo, X y «Cancelar» quedan inertes) ni volver a enviar. Los `409` se muestran con el texto del
 * servidor; `viva_cambio` y `datos_cambiaron` ofrecen «Reintentar» (repite el paso que falló). Si abrir falla, «Compras sigue con …». Al abrir,
 * el panel vuelve a leer y muestra el aviso con el nombre real de la foto de cierre; el modal queda con el resumen y «Listo».
 *
 * Los años se fijan al montar: tras el pase el panel recarga y la viva ya es la del año nuevo, pero el resumen sigue hablando del cambio hecho.
 */
export function AbrirAnioModal({
  anioViva,
  anioNuevo,
  disponible,
  motivo,
  hayVistaPrevia,
  onCerrar,
  onAbierto,
  onRecargar,
}: {
  /** El año en curso de la viva de hoy (la saliente). */
  anioViva: number;
  /** `cambio_de_anio.anio_nuevo` del contrato. */
  anioNuevo: number;
  disponible: boolean;
  /** `cambio_de_anio.motivo`: por qué todavía no (si no está disponible). */
  motivo: string | null;
  /** `cambio_de_anio.en_preparacion_id !== null`: ya hay una vista previa preparada que se reutiliza si nada cambió. */
  hayVistaPrevia: boolean;
  onCerrar: () => void;
  /** Tras el pase: el panel vuelve a leer y muestra el aviso de éxito. */
  onAbierto: (r: CambioDeAnioConfirmadoApi, aviso: string) => Promise<void> | void;
  /** Ante un código que pide volver a leer (`anio_no_disponible`, `en_preparacion`, `sin_viva`). */
  onRecargar: () => void;
}) {
  const [anios] = useState(() => ({ saliente: anioViva, nuevo: anioNuevo }));
  const accion = useAccion();
  const operacion = useOperacionLarga(accion.ocupado);
  const [paso, setPaso] = useState<Paso>("simular");
  const [vista, setVista] = useState<SimulacionCambioDeAnioApi | null>(null);
  const [entiendo, setEntiendo] = useState(false);
  const [hecho, setHecho] = useState<{ r: CambioDeAnioConfirmadoApi; aviso: string } | null>(null);
  const [fallo, setFallo] = useState<{ paso: Paso; error: ErrorAccion } | null>(null);
  const ocupado = accion.ocupado;
  /** El cuerpo del modal: tras la vista previa el foco pasa a la casilla (el botón que se pulsó se deshabilitó mientras calculaba). */
  const cuerpo = useRef<HTMLDivElement>(null);
  /** Doble clic o Enter repetido antes de que `ocupado` llegue al render: el segundo envío se descarta aquí (el estado aún no cambió). */
  const enCurso = useRef(false);
  const rangoNuevo = rangoAnios(anios.nuevo);

  async function ejecutar(p: Paso) {
    if (enCurso.current || ocupado) return;
    if (p === "abrir" && !entiendo) return;
    enCurso.current = true;
    try {
      await enviarPaso(p);
    } finally {
      enCurso.current = false;
    }
  }

  async function enviarPaso(p: Paso) {
    setPaso(p);
    setFallo(null);
    operacion.empezar();
    if (p === "simular") {
      const r = await accion.ejecutar(() => api.post<SimulacionCambioDeAnioApi>(URL_CAMBIO_DE_ANIO, cuerpoCambioDeAnio("simular")));
      if (!r.ok) {
        setFallo({ paso: p, error: r.error });
        return;
      }
      setVista(r.valor);
      setEntiendo(false);
      requestAnimationFrame(() => cuerpo.current?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus());
      return;
    }
    const r = await accion.ejecutar(() => api.post<CambioDeAnioConfirmadoApi>(URL_CAMBIO_DE_ANIO, cuerpoCambioDeAnio("abrir")));
    if (!r.ok) {
      setFallo({ paso: p, error: r.error });
      return;
    }
    const aviso = textoExitoCambioDeAnio({ anioNuevo: r.valor.cambio_de_anio.anio_nuevo, fotoCierre: r.valor.cambio_de_anio.foto_cierre.nombre, repetida: r.valor.cambio_de_anio.repetida });
    setEntiendo(false);
    setHecho({ r: r.valor, aviso });
    await onAbierto(r.valor, aviso);
  }

  if (hecho) {
    const c = hecho.r.cambio_de_anio;
    return (
      <Modal
        titulo={`Proyección ${rangoAnios(c.anio_nuevo)} abierta`}
        onCerrar={onCerrar}
        ancho="max-w-lg"
        pie={
          <Button onClick={onCerrar} className="h-11! px-5!">
            Listo
          </Button>
        }
      >
        <div className="space-y-3">
          <Alert tono="exito">{hecho.aviso}</Alert>
          <p className="text-sm text-tinta">{textoHeredadas(c.heredadas, c.anio_nuevo)}</p>
          {textoNoHeredadas(c.no_heredadas.length) && <p className="text-sm text-tinta-suave">{textoNoHeredadas(c.no_heredadas.length)}</p>}
          {textoBajoVendido(c.bajo_vendido, c.k) && <Alert tono="aviso">{textoBajoVendido(c.bajo_vendido, c.k)}</Alert>}
        </div>
      </Modal>
    );
  }

  const error = fallo?.error ?? null;
  const reintentable = error !== null && esReintentableCambioDeAnio(error.codigo);
  const recargable = error !== null && pideRecargarCambioDeAnio(error.codigo);

  return (
    <Modal
      titulo={etiquetaAbrirAnio(anios.nuevo)}
      descripcion={`Pasa la proyección viva de ${rangoAnios(anios.saliente)} a ${rangoNuevo}.`}
      onCerrar={onCerrar}
      cerrable={!ocupado}
      ancho="max-w-2xl"
      pie={
        <>
          {ocupado && (
            <span className="mr-auto max-w-md text-sm text-tinta-suave" role="status" aria-live="polite">
              {textoCalculandoCambioDeAnio(paso, operacion.segundos)}
            </span>
          )}
          <Button variante="fantasma" onClick={onCerrar} disabled={ocupado}>
            Cancelar
          </Button>
          {vista === null ? (
            <Button onClick={() => void ejecutar("simular")} disabled={ocupado || !disponible} aria-busy={ocupado} className="h-11! px-5!">
              {ocupado ? "Calculando…" : "Ver qué pasa"}
            </Button>
          ) : (
            <Button onClick={() => void ejecutar("abrir")} disabled={ocupado || !entiendo || vista.prerrequisitos.bloquea.length > 0} aria-busy={ocupado} className="h-11! px-5!">
              {ocupado && paso === "abrir" ? "Abriendo…" : etiquetaAbrirAnio(anios.nuevo)}
            </Button>
          )}
        </>
      }
    >
      <div ref={cuerpo} className="space-y-4" aria-busy={ocupado}>
        {error && (
          <Alert tono="alerta" onCerrar={ocupado ? undefined : () => setFallo(null)} onReintentar={reintentable && fallo ? () => void ejecutar(fallo.paso) : undefined} reintentando={ocupado}>
            <span className="block">{error.mensaje}</span>
            {fallo?.paso === "abrir" && <span className="mt-1 block font-medium">{textoFalloAbrir(anios.saliente)}</span>}
            {recargable && (
              <span className="mt-1 block">
                <button type="button" onClick={onRecargar} className="font-medium underline underline-offset-2 tactil:min-h-11">
                  Actualizar pantalla
                </button>
              </span>
            )}
          </Alert>
        )}

        {!disponible && vista === null && <Alert tono="info">{motivo ?? `La proyección ${rangoNuevo} todavía no se puede abrir.`}</Alert>}

        {vista === null ? (
          <div className="space-y-2 text-sm text-tinta">
            <p>
              Primero mira qué pasa: se prepara la proyección {rangoNuevo} con la venta publicada y heredando lo que ya decidiste de {anios.nuevo}. No cambia nada para Compras hasta
              que confirmes en el paso siguiente.
            </p>
            <p className="text-tinta-suave">{textoSaliente(anios.saliente)}</p>
            {hayVistaPrevia && <p className="text-tinta-suave">Ya hay una vista previa preparada: si nada cambió desde entonces, se reutiliza sin recalcular.</p>}
          </div>
        ) : (
          <VistaPrevia vista={vista} anioSaliente={anios.saliente} />
        )}

        {vista !== null && (
          <label className="flex cursor-pointer items-start gap-3 rounded-md border border-borde bg-neutro-suave px-3 py-3 text-sm font-medium text-tinta tactil:min-h-11">
            <Checkbox checked={entiendo} onChange={setEntiendo} disabled={ocupado} label={textoCasillaCambioDeAnio(anios.nuevo)} className="mt-0.5" />
            <span>{textoCasillaCambioDeAnio(anios.nuevo)}</span>
          </label>
        )}
      </div>
    </Modal>
  );
}

/** El paso 1 resuelto: heredadas, no heredadas por motivo, bajo lo vendido, avisos del cálculo y qué pasa con la saliente. */
export function VistaPrevia({ vista, anioSaliente }: { vista: SimulacionCambioDeAnioApi; anioSaliente: number }) {
  const grupos = agruparNoHeredadas(vista.no_heredadas);
  const bajo = textoBajoVendido(vista.bajo_vendido, vista.k);
  const noHeredadas = textoNoHeredadas(vista.no_heredadas.length);
  return (
    <div className="space-y-3 text-sm text-tinta">
      <ul className="list-disc space-y-1 pl-5">
        <li>{textoCalculoConVenta(vista.k)}</li>
        <li>{textoHeredadas(vista.heredadas, vista.anio_nuevo)}</li>
        <li>{textoSaliente(anioSaliente)}</li>
      </ul>
      {vista.en_preparacion.reutilizada && <p className="text-xs text-tinta-suave">Se reutilizó la vista previa anterior: nada cambió desde entonces.</p>}

      {noHeredadas && (
        <section aria-label="Decisiones que no se heredan" className="space-y-2">
          <p className="font-medium">{noHeredadas}</p>
          <ul className="space-y-2">
            {grupos.map((g) => (
              <li key={g.motivo}>
                <details className="rounded-md border border-borde bg-superficie px-3 py-2">
                  <summary className="flex cursor-pointer items-center justify-between gap-2 tactil:min-h-11">
                    <span>{g.etiqueta}</span>
                    <Badge tono="neutro">{formatearNumero(g.items.length)}</Badge>
                  </summary>
                  <table className="mt-2 w-full text-xs">
                    <caption className="sr-only">{g.etiqueta}</caption>
                    <thead>
                      <tr className="text-left text-tinta-suave">
                        <th scope="col" className="py-1 font-medium">
                          Fila o tienda
                        </th>
                        <th scope="col" className={`py-1 font-medium ${NUM}`}>
                          Decidido
                        </th>
                        <th scope="col" className={`py-1 font-medium ${NUM}`}>
                          En la nueva
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.items.map((x) => (
                        <tr key={`${x.objetivo}|${x.clave ?? x.tienda_id ?? x.nombre}`} className="border-t border-borde">
                          <td className="py-1 pr-2">{x.nombre}</td>
                          <td className={`py-1 ${NUM}`}>{formatearNumero(Math.round(x.decidido))}</td>
                          <td className={`py-1 ${NUM}`}>{x.decidido_nueva === null ? "—" : formatearNumero(Math.round(x.decidido_nueva))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      {bajo && (
        <Alert tono="aviso">
          <span className="block">{bajo}</span>
          <details className="mt-1">
            <summary className="cursor-pointer font-medium tactil:min-h-11">Ver cuáles</summary>
            <ul className="mt-1 space-y-0.5">
              {vista.bajo_vendido.map((x) => (
                <li key={`${x.objetivo}|${x.clave ?? x.tienda_id ?? x.nombre}`}>
                  {x.nombre}: decidido {formatearNumero(Math.round(x.decidido))} u, vendido hasta {mesCorto(vista.k)} {formatearNumero(Math.round(x.vendido))} u
                </li>
              ))}
            </ul>
          </details>
        </Alert>
      )}

      {vista.prerrequisitos.bloquea.length > 0 && (
        <Alert tono="alerta">
          <span className="block font-medium">Esto impide calcular la proyección nueva; resuélvelo antes de abrir:</span>
          <ul className="mt-1 list-disc pl-5">
            {vista.prerrequisitos.bloquea.map((m) => (
              <li key={m.codigo}>{m.mensaje}</li>
            ))}
          </ul>
        </Alert>
      )}

      {vista.prerrequisitos.avisa.length > 0 && (
        <Alert tono="info">
          <span className="block font-medium">Avisos del cálculo de la proyección nueva (no bloquean):</span>
          <ul className="mt-1 list-disc pl-5">
            {vista.prerrequisitos.avisa.map((m) => (
              <li key={m.codigo}>{m.mensaje}</li>
            ))}
          </ul>
        </Alert>
      )}
    </div>
  );
}
