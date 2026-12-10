"use client";

import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { AvisoPie } from "@/components/ui/aviso-pie";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { traerALaVista } from "@/components/ui/traer-a-la-vista";
import { MAX_MOTIVO_CIERRE } from "@/lib/compras/agrupadores/tipos";
import { ETIQUETA_AVISO_AGRUPADOR, ETIQUETA_CAUSA_FECHA, LISTA_CAUSAS_FECHA, type CausaFecha, type PlanFechasApi, type RespuestaReprogramarLlegadaApi, type VistaReprogramarCompraApi } from "@/lib/compras/agrupadores/tipos-api";
import { useAccion } from "@/lib/compras/agrupadores/use-agrupadores";
import { previsualizarReprogramacion, reprogramarLlegada } from "@/lib/compras/agrupadores/use-llegadas";
import type { CompraApi } from "@/lib/compras/tipos-api";
import { textoAvisoDetalle } from "./agrupadores/vista-agrupadores";
import { textoErrorAccion } from "./agrupadores/vista-errores";
import { esVistaCompra, reaccionError } from "./agrupadores/vista-por-cerrar";
import { mesCorto, mesLargo, unidades } from "./formato";
import { cuerpoMoverLlegada, entregasMovibles, mesesParaMoverLlegada } from "./vista-etapas";

/**
 * «Mover llegada esperada…» (ficha 08h §2.9 y §4.2; `puede.mover_llegada`, las cuatro etapas antes de la OC). Lista las entregas con su parte
 * suelta (lo asignado a un embarque o paquete se ve, pero se mueve desde el embarque), un mes desde el siguiente al último publicado, la causa y
 * el motivo. «Revisar» pide la vista previa (`?previsualizar=1`) y «Mover» manda la huella de lo que se vio. Usa la ruta real de 08e con
 * `entregas` (modo «previa a la OC»). No cambia la etapa ni las aprobaciones.
 */
export function DialogoMoverLlegada({
  compra,
  kPrima,
  onMovida,
  onRecargar,
  onCerrar,
}: {
  compra: CompraApi;
  /** Último mes publicado; sin él no se puede armar el pedido (la API lo exige). */
  kPrima: string | null;
  onMovida: (r: RespuestaReprogramarLlegadaApi) => void | Promise<void>;
  onRecargar: () => void | Promise<void>;
  onCerrar: () => void;
}) {
  const movibles = entregasMovibles(compra);
  const meses = kPrima ? mesesParaMoverLlegada(kPrima, compra.fecha_compra) : [];
  const accion = useAccion();
  const [elegidas, setElegidas] = useState<string[]>(() => movibles.filter((e) => e.sueltas > 0).map((e) => e.entrega_id).slice(0, 1));
  const [periodo, setPeriodo] = useState(meses[0] ?? "");
  const [causa, setCausa] = useState<CausaFecha | null>(null);
  const [motivo, setMotivo] = useState("");
  const [guardado, setGuardado] = useState<{ firma: string; vista: VistaReprogramarCompraApi } | null>(null);

  const { cuerpo, pista } = kPrima ? cuerpoMoverLlegada(compra, { entregas: elegidas, periodo, causa, motivo }, kPrima) : { cuerpo: null, pista: "Todavía no hay un mes publicado: no se puede mover la llegada." };
  const firma = cuerpo === null ? null : JSON.stringify(cuerpo);
  const vigente = guardado !== null && guardado.firma === firma ? guardado.vista : null;
  // Como en `DialogoMovimiento` (0.32.6): el botón solo se desactiva mientras trabaja; con un dato que falta, pulsarlo lo dice en rojo al
  // pie; la vista previa y el error se traen a la vista (en el celular quedan fuera de la pantalla).
  const [pidioConFalta, setPidioConFalta] = useState(false);
  const refVista = useRef<HTMLElement>(null);
  const refError = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (vigente !== null) traerALaVista(refVista.current);
  }, [vigente]);
  useEffect(() => {
    if (accion.error) traerALaVista(refError.current);
  }, [accion.error]);

  async function revisar() {
    if (cuerpo === null || firma === null) {
      setPidioConFalta(true);
      return;
    }
    const r = await accion.ejecutar(() => previsualizarReprogramacion(cuerpo));
    if (!r.ok) {
      if (reaccionError(r.error.codigo) === "recargar") await onRecargar();
      return;
    }
    const v: PlanFechasApi | VistaReprogramarCompraApi = r.valor;
    if (esVistaCompra(v)) setGuardado({ firma, vista: v });
    else accion.setError({ mensaje: "La revisión no devolvió cómo quedan las entregas. Vuelve a intentarlo o recarga la compra.", codigo: null, detalle: null });
  }

  async function mover() {
    if (cuerpo === null || vigente === null) return;
    const r = await accion.ejecutar(() => reprogramarLlegada({ ...cuerpo, huella_plan: vigente.huella_plan }));
    if (!r.ok) {
      setGuardado(null);
      if (reaccionError(r.error.codigo) === "recargar") await onRecargar();
      return;
    }
    await onMovida(r.valor);
  }

  const alternar = (id: string, marcar: boolean) => setElegidas((xs) => (marcar ? [...xs, id] : xs.filter((x) => x !== id)));

  return (
    <Modal
      titulo={`Mover la llegada esperada de ${compra.numero}`}
      descripcion="No pierde las aprobaciones: cambia el mes en que se espera, no lo que se compra."
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-xl"
      pie={
        <>
          <AvisoPie
            texto={cuerpo === null ? (pista ?? "Revisa los datos: falta completar alguno.") : vigente === null && !accion.ocupado && !accion.error ? "Al pulsar «Mover» verás primero cómo quedan las entregas; revísalo y vuelve a pulsarlo." : null}
            falta={cuerpo === null && pidioConFalta}
          />
          <Button variante="secundario" className="h-11! sm:h-10!" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button variante="secundario" className="h-11! sm:h-10!" onClick={() => void revisar()} disabled={accion.ocupado}>
            {accion.ocupado && vigente === null ? "Calculando…" : "Revisar"}
          </Button>
          <Button className="h-11! sm:h-10!" onClick={() => void (vigente === null ? revisar() : mover())} disabled={accion.ocupado}>
            {accion.ocupado ? (vigente === null ? "Calculando…" : "Moviendo…") : "Mover"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {accion.error && (
          <div ref={refError}>
            <Alert onCerrar={accion.limpiar}>{textoErrorAccion(accion.error)}</Alert>
          </div>
        )}
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium text-tinta">Llegadas que mueves*</legend>
          {movibles.length === 0 && <p className="text-sm text-tinta-suave">La compra no tiene entregas.</p>}
          <ul className="space-y-2">
            {movibles.map((e) => {
              const marcada = elegidas.includes(e.entrega_id);
              return (
                <li key={e.entrega_id} className="rounded-md border border-borde px-3 py-2 text-sm">
                  {e.sueltas > 0 ? (
                    <label className="flex cursor-pointer items-start gap-2 tactil:min-h-11">
                      <input type="checkbox" className="mt-1 h-4 w-4 accent-marca" checked={marcada} onChange={(ev) => alternar(e.entrega_id, ev.target.checked)} />
                      <span>
                        <strong>{mesCorto(e.periodo)}</strong> · {e.rotulo} · {unidades(e.sueltas)} u sin embarque
                      </span>
                    </label>
                  ) : (
                    <p className="text-tinta-suave">
                      <strong>{mesCorto(e.periodo)}</strong> · {e.rotulo}: está entera en un embarque, se mueve desde el embarque.
                    </p>
                  )}
                  {e.enEmbarque.length > 0 && <p className="mt-0.5 text-xs text-tinta-suave">{e.enEmbarque.join(" · ")}: no se mueve desde aquí.</p>}
                </li>
              );
            })}
          </ul>
        </fieldset>
        {kPrima && (
          <Field label="Nuevo mes de llegada esperada*" hint={`Desde ${mesLargo(meses[0] ?? "")}: lo ya publicado no se puede esperar.`}>
            <Select value={periodo} onChange={(e) => setPeriodo(e.target.value)} aria-required>
              {meses.map((m) => (
                <option key={m} value={m}>
                  {mesLargo(m)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Causa*">
          <Select value={causa ?? ""} onChange={(e) => setCausa(e.target.value === "" ? null : (e.target.value as CausaFecha))} aria-required>
            <option value="">Elige la causa…</option>
            {LISTA_CAUSAS_FECHA.map((c) => (
              <option key={c} value={c}>
                {ETIQUETA_CAUSA_FECHA[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Motivo*" hint="Queda en el historial de la compra.">
          <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={MAX_MOTIVO_CIERRE} rows={2} aria-required />
        </Field>
        {guardado !== null && vigente === null && cuerpo !== null && <Alert tono="info">Cambiaste algo: vuelve a revisar antes de mover.</Alert>}
        {vigente && (
          <section ref={refVista} aria-label="Vista previa" className="space-y-2 rounded-lg border border-marca/30 bg-marca-suave/40 p-3 text-sm">
            <p className="break-words font-medium text-tinta">{vigente.texto || `${unidades(vigente.unidades)} u pasan a ${mesLargo(vigente.hacia)}.`}</p>
            {vigente.avisos.length > 0 && (
              <ul className="space-y-1 text-xs text-alerta">
                {vigente.avisos.map((a, i) => (
                  <li key={`${a.aviso}-${i}`}>⚠ {textoAvisoDetalle(a, ETIQUETA_AVISO_AGRUPADOR)}</li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}
