"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, codigoDeError, ErrorApi } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { mensajeError } from "@/lib/formato";
import type { NoRestaurableApi, ResultadoDeshacerApi, SimulacionDeshacerApi, UnidadDeshacerApi } from "@/lib/proyeccion/tipos-viva";
import { etiquetaTipoEvento, momentoCorto } from "@/lib/proyeccion/viva-vista";
import type { ErrorAccion } from "./use-proyeccion";
import {
  accionErrorDeshacer,
  cuerpoDeshacer,
  decisionesQueSeRestauran,
  enlaceLoteDeError,
  ETIQUETA_ACCION_ERROR_DESHACER,
  ETIQUETA_MOTIVO_NO_RESTAURABLE,
  lineasUnidadDeshacer,
  MAX_NOTA_DESHACER,
  puedeConfirmarDeshacer,
  quienCuandoNoRestaurable,
  TEXTO_DESHACER_REPETIDA,
  TEXTO_NADA_QUE_DESHACER,
  textoDeltaDeshacer,
  textoListoDeshacer,
  textoResumenDeshecho,
  tituloNoRestaurables,
  tituloRestaurables,
  urlDeshacer,
  verboDeshacer,
} from "./vista";

/**
 * Lo que muestra el modal en cada momento. `sim` es la última vista previa (se conserva bajo un error al confirmar, para que se siga viendo qué se iba
 * a deshacer); `error` dice si falló al simular o al confirmar; `aviso`, la frase de «la proyección cambió mientras mirabas» tras volver a simular.
 */
export type EstadoDeshacer = {
  simulando: boolean;
  enviando: boolean;
  sim: SimulacionDeshacerApi | null;
  error: { de: "simular" | "confirmar"; e: ErrorAccion } | null;
  aviso: string | null;
  resultado: ResultadoDeshacerApi | null;
};

export const ESTADO_INICIAL_DESHACER: EstadoDeshacer = { simulando: true, enviando: false, sim: null, error: null, aviso: null, resultado: null };

const comoErrorAccion = (e: unknown): ErrorAccion => ({ mensaje: mensajeError(e), codigo: codigoDeError(e), detalle: e instanceof ErrorApi ? e.cuerpo : null });

/**
 * Modal «Deshacer» / «Rehacer» (07k E2b, §12.5.3). Al abrir simula (`simular: true`) y muestra qué vuelve a qué y lo que no se puede restaurar con su
 * motivo; con la nota opcional, confirmar manda la huella de esa vista previa (`simular: false`). Mientras envía no se cierra (`cerrable = false`) y el
 * botón evita el doble envío. Si la proyección cambió mientras se miraba (`vista_previa_vieja`, `datos_cambiaron`) vuelve a simular sola y lo dice, sin
 * confirmar nada por su cuenta (§12.4.5). Al terminar (también con `repetida`) llama a `onCambio`, que relee el historial, la viva y la pestaña.
 */
export function DeshacerModal({
  eventoId,
  esRehacer,
  hoy,
  onCerrar,
  onCambio,
  onIrALote,
}: {
  eventoId: string;
  /** Lo que dice la lista (`es_rehacer`), para el título antes de que llegue la vista previa; después manda la de la simulación. */
  esRehacer: boolean;
  hoy: string;
  onCerrar: () => void;
  /** Tras escribir, o si el evento ya estaba deshecho: relee lo que se ve debajo. */
  onCambio: () => Promise<void> | void;
  /** «Ir a su deshacer» de un lote: además de navegar, cierra lo que haga falta. */
  onIrALote?: () => void;
}) {
  const url = urlDeshacer(eventoId);
  const [estado, setEstado] = useState<EstadoDeshacer>(ESTADO_INICIAL_DESHACER);
  const [nota, setNota] = useState("");
  // Una simulación vieja que responde tarde no pisa a la nueva.
  const secuencia = useRef(0);
  // Doble clic: el segundo no sale aunque React no haya pintado todavía el botón deshabilitado.
  const enviando = useRef(false);

  const pedirSimulacion = useCallback(
    (aviso: string | null) => {
      const n = ++secuencia.current;
      return api.post<SimulacionDeshacerApi>(url, cuerpoDeshacer(true)).then(
        (sim) => {
          if (n === secuencia.current) setEstado((s) => ({ ...s, simulando: false, sim, error: null, aviso }));
        },
        (e: unknown) => {
          if (n === secuencia.current) setEstado((s) => ({ ...s, simulando: false, sim: null, error: { de: "simular", e: comoErrorAccion(e) }, aviso: null }));
        }
      );
    },
    [url]
  );

  // Abrir el modal lanza la simulación (el estado inicial ya dice «simulando»: el efecto no cambia estado de forma síncrona).
  useEffect(() => {
    void pedirSimulacion(null);
  }, [pedirSimulacion]);

  function volverASimular(aviso: string | null = null) {
    setEstado((s) => ({ ...s, simulando: true, error: null, aviso }));
    void pedirSimulacion(aviso);
  }

  async function confirmar() {
    const sim = estado.sim;
    if (!puedeConfirmarDeshacer(sim, estado.simulando || estado.enviando) || !sim || enviando.current) return;
    enviando.current = true;
    setEstado((s) => ({ ...s, enviando: true, error: null, aviso: null }));
    try {
      const resultado = await api.post<ResultadoDeshacerApi>(url, cuerpoDeshacer(false, sim.huella, nota));
      setEstado((s) => ({ ...s, enviando: false, resultado }));
      await onCambio();
    } catch (e) {
      const err = comoErrorAccion(e);
      const r = accionErrorDeshacer(err.codigo, true);
      if (r.auto) {
        // La vista previa ya no es la de ahora: se vuelve a simular y se explica; Javier confirma otra vez lo que ve (sin reintento automático).
        setEstado((s) => ({ ...s, enviando: false, simulando: true, error: null, aviso: err.mensaje }));
        void pedirSimulacion(err.mensaje);
      } else {
        setEstado((s) => ({ ...s, enviando: false, error: { de: "confirmar", e: err } }));
        if (r.refrescar) await onCambio();
      }
    } finally {
      enviando.current = false;
    }
  }

  return (
    <VistaDeshacerModal
      estado={estado}
      esRehacer={estado.sim?.es_rehacer ?? esRehacer}
      hoy={hoy}
      nota={nota}
      onNota={setNota}
      onConfirmar={() => void confirmar()}
      onVolverASimular={() => volverASimular()}
      onCerrar={onCerrar}
      onIrALote={onIrALote ?? onCerrar}
    />
  );
}

/**
 * El modal pintado a partir de su estado (presentacional; la prueba `proyeccion.deshacer-pantalla` lo pinta en cada estado sin DOM). No hace nada por su
 * cuenta: todo lo que escribe lo hace `DeshacerModal`.
 */
export function VistaDeshacerModal({
  estado,
  esRehacer,
  hoy,
  nota,
  onNota,
  onConfirmar,
  onVolverASimular,
  onCerrar,
  onIrALote,
}: {
  estado: EstadoDeshacer;
  esRehacer: boolean;
  hoy: string;
  nota: string;
  onNota: (v: string) => void;
  onConfirmar: () => void;
  onVolverASimular: () => void;
  onCerrar: () => void;
  onIrALote: () => void;
}) {
  const verbo = verboDeshacer(esRehacer);
  const { sim, simulando, enviando, error, aviso, resultado } = estado;
  const titulo = `${verbo} este cambio`;

  if (resultado) {
    return (
      <Modal
        titulo={titulo}
        ancho="max-w-2xl"
        onCerrar={onCerrar}
        pie={
          <Button onClick={onCerrar} className="px-5">
            Listo
          </Button>
        }
      >
        <div className="space-y-3">
          <Alert tono="exito">
            <span className="block">{textoListoDeshacer(esRehacer)}</span>
            {resultado.repetida && <span className="mt-1 block">{TEXTO_DESHACER_REPETIDA}</span>}
          </Alert>
          <p className="text-sm text-tinta-suave">{textoResumenDeshecho(resultado.resumen)}</p>
          <p className="text-sm text-tinta-suave">Queda en el Historial; si hace falta, se puede {esRehacer ? "volver a deshacer" : "rehacer"} desde ahí.</p>
        </div>
      </Modal>
    );
  }

  const hayRestaurables = sim !== null && sim.restaurables.length > 0;
  const puede = puedeConfirmarDeshacer(sim, simulando || enviando);
  const accionError = error ? accionErrorDeshacer(error.e.codigo, error.de === "confirmar") : null;
  const enlaceLote = error && accionError?.accion === "ir_al_lote" ? enlaceLoteDeError(error.e.detalle) : null;

  return (
    <Modal
      titulo={titulo}
      descripcion={esRehacer ? "Vuelve a poner lo que el deshacer quitó. Mira qué cambia antes de confirmar." : "Vuelve las decisiones de este cambio a como estaban antes. Mira qué cambia antes de confirmar."}
      ancho="max-w-2xl"
      onCerrar={onCerrar}
      cerrable={!enviando}
      pie={
        <>
          {sim !== null && !hayRestaurables && !simulando && <span className="mr-auto text-sm text-tinta-suave">{TEXTO_NADA_QUE_DESHACER}</span>}
          <Button variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Button>
          <Button onClick={onConfirmar} disabled={!puede}>
            {enviando ? (esRehacer ? "Rehaciendo…" : "Deshaciendo…") : verbo}
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        {simulando && (
          <p role="status" className="py-6 text-center text-sm text-tinta-suave">
            Mirando qué se puede {verbo.toLowerCase()}…
          </p>
        )}

        {aviso && !simulando && (
          <Alert tono="aviso">
            <span className="block">{aviso}</span>
            <Button variante="secundario" tamano="sm" className="mt-2" onClick={onVolverASimular}>
              Volver a simular
            </Button>
          </Alert>
        )}

        {error && accionError && (
          <Alert tono="alerta">
            <span className="block">{error.de === "simular" ? `No se pudo ver qué se puede ${verbo.toLowerCase()}: ${error.e.mensaje}` : error.e.mensaje}</span>
            {accionError.accion === "resimular" && (
              <Button variante="secundario" tamano="sm" className="mt-2" onClick={onVolverASimular}>
                {ETIQUETA_ACCION_ERROR_DESHACER.resimular}
              </Button>
            )}
            {accionError.accion === "reintentar" && (
              <Button variante="secundario" tamano="sm" className="mt-2" onClick={onConfirmar} disabled={!puede}>
                {ETIQUETA_ACCION_ERROR_DESHACER.reintentar}
              </Button>
            )}
            {enlaceLote && (
              <Link href={enlaceLote} onClick={onIrALote} className="mt-2 inline-flex items-center font-medium underline underline-offset-2 tactil:min-h-11">
                {ETIQUETA_ACCION_ERROR_DESHACER.ir_al_lote}
              </Link>
            )}
          </Alert>
        )}

        {sim && !simulando && (
          <>
            <div className="space-y-1 rounded-md border border-borde bg-fondo px-3 py-2 text-sm">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="whitespace-nowrap text-tinta-suave">{momentoCorto(sim.evento.created_at, hoy)}</span>
                <span aria-hidden className="text-tinta-suave">
                  ·
                </span>
                <span className="font-medium text-tinta">{sim.evento.usuario_nombre || "Automática"}</span>
                <Badge>{etiquetaTipoEvento(sim.evento.tipo)}</Badge>
              </p>
              <p className="break-words text-tinta">{sim.evento.descripcion}</p>
            </div>

            {hayRestaurables && (
              <section aria-label="Lo que se restaura" className="space-y-2">
                <h3 className="text-sm font-semibold text-tinta">{tituloRestaurables(decisionesQueSeRestauran(sim.restaurables))}</h3>
                <ul className="divide-y divide-borde rounded-lg border border-borde">
                  {sim.restaurables.map((u, i) => (
                    <UnidadRestaurable key={`${u.forma}-${u.clave ?? u.tienda_id ?? ""}-${u.anio}-${i}`} u={u} />
                  ))}
                </ul>
                <p className="text-sm text-tinta">
                  <span className="text-tinta-suave">Cambio en los totales:</span> <span className="font-mono tabular-nums">{textoDeltaDeshacer(sim.resumen.delta_por_anio)}</span>
                </p>
              </section>
            )}

            {sim.no_restaurables.length > 0 && (
              <section aria-label="Lo que no se puede restaurar" className="space-y-2">
                <h3 className="text-sm font-semibold text-tinta">{tituloNoRestaurables(sim.no_restaurables.length)}</h3>
                <ul className="divide-y divide-borde rounded-lg border border-borde">
                  {sim.no_restaurables.map((n, i) => (
                    <NoRestaurable key={`${n.objetivo}-${n.clave ?? n.tienda_id ?? ""}-${n.anio}-${i}`} n={n} hoy={hoy} />
                  ))}
                </ul>
                {hayRestaurables && <p className="text-xs text-tinta-suave">Esto se queda como está; lo demás sí vuelve.</p>}
              </section>
            )}

            {!hayRestaurables && (
              <p role="status" className="text-sm text-tinta">
                {TEXTO_NADA_QUE_DESHACER}
              </p>
            )}

            {hayRestaurables && (
              <Field label="Nota (opcional)" hint={`Queda en el Historial junto al ${verbo.toLowerCase()}. Hasta ${MAX_NOTA_DESHACER} caracteres.`}>
                <Textarea value={nota} onChange={(e) => onNota(e.target.value)} maxLength={MAX_NOTA_DESHACER} rows={2} disabled={enviando} placeholder="Por qué lo deshaces" />
              </Field>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

/** Una unidad que vuelve: su nombre y cada «ahora → vuelve a», con lo que pasa además en la tienda. */
function UnidadRestaurable({ u }: { u: UnidadDeshacerApi }) {
  const { lineas, extra } = lineasUnidadDeshacer(u);
  return (
    <li className="min-w-0 space-y-1 px-3 py-2 text-sm">
      <p className="break-words font-medium text-tinta">{u.nombre}</p>
      <ul className="space-y-0.5">
        {lineas.map((l, i) => (
          <li key={i} className="break-words">
            {l.etiqueta && <span className="text-tinta-suave">{l.etiqueta}: </span>}
            <span className="text-tinta-suave">{l.ahora}</span> <span aria-hidden>→</span>
            <span className="sr-only">vuelve a</span> <span className="font-medium text-tinta">{l.vuelve}</span>
          </li>
        ))}
      </ul>
      {extra && <p className="text-xs text-tinta-suave">{extra}</p>}
    </li>
  );
}

/** Una pieza que no vuelve, con el motivo en pocas palabras, la frase del servidor y quién y cuándo la dejó así. */
function NoRestaurable({ n, hoy }: { n: NoRestaurableApi; hoy: string }) {
  const quien = quienCuandoNoRestaurable(n, hoy);
  return (
    <li className="min-w-0 space-y-1 px-3 py-2 text-sm">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="break-words font-medium text-tinta">{n.nombre}</span>
        <Badge tono="aviso">{ETIQUETA_MOTIVO_NO_RESTAURABLE[n.motivo]}</Badge>
      </p>
      <p className="break-words text-tinta">{n.texto}</p>
      {quien && <p className="text-xs text-tinta-suave">{quien}</p>}
    </li>
  );
}
