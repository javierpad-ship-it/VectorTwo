"use client";

import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { AvisoPie } from "@/components/ui/aviso-pie";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { traerALaVista } from "@/components/ui/traer-a-la-vista";
import { MAX_MOTIVO_CIERRE } from "@/lib/compras/agrupadores/tipos";
import { ETIQUETA_AVISO_AGRUPADOR, ETIQUETA_CAUSA_FECHA, LISTA_CAUSAS_FECHA, type CausaFecha, type PlanFechasApi, type RespuestaReprogramarLlegadaApi, type VistaReprogramarCompraApi } from "@/lib/compras/agrupadores/tipos-api";
import type { Mes } from "@/lib/compras/tipos";
import { useAccion } from "@/lib/compras/agrupadores/use-agrupadores";
import { previsualizarReprogramacion, reprogramarLlegada } from "@/lib/compras/agrupadores/use-llegadas";
import { mesLargo, sumarMes } from "../formato";
import { textoErrorAccion } from "./vista-errores";
import { textoAvisoDetalle } from "./vista-agrupadores";
import { cuerpoReprogramar, listaMeses, mesesParaReprogramar, primerDiaPeriodo, reaccionError, textoVistaReprogramar, unidadesConSinOc, type ObjetivoReprogramar } from "./vista-por-cerrar";

/**
 * «Reprogramar» de «Por cerrar» (ficha 08e §5.3), uno solo para los tres tipos y simple (no es el diálogo de los seis hitos): un embarque o
 * un paquete piden el **nuevo ingreso al stock** (el selector no ofrece días antes del 1 del periodo actual) y una compra sin embarque el
 * **nuevo mes de llegada**; los tres, motivo y causa. Hay que mirar la vista previa antes de confirmar; si se cambia algo, se vuelve a
 * mirar. Confirmar manda la `huella_plan` de lo que se vio. El Ingreso CD no se toca: el embarque queda «Retrasado» en la pestaña Embarques.
 */
export function DialogoReprogramarLlegada({
  objetivo,
  kPrima,
  onReprogramado,
  onCerrar,
  onDatosCambiaron,
  onRecargar,
}: {
  objetivo: ObjetivoReprogramar;
  kPrima: Mes;
  onReprogramado: (r: RespuestaReprogramarLlegadaApi) => void | Promise<void>;
  onCerrar: () => void;
  onDatosCambiaron: () => void | Promise<void>;
  onRecargar: () => void | Promise<void>;
}) {
  const periodoActual = sumarMes(kPrima, 1);
  const minimo = primerDiaPeriodo(periodoActual);
  const meses = mesesParaReprogramar(periodoActual, objetivo.tipo === "compra" ? objetivo.mesCompra : null);
  const accion = useAccion();
  const [fecha, setFecha] = useState(minimo);
  const [periodo, setPeriodo] = useState<string>(meses[0] ?? periodoActual);
  const [motivo, setMotivo] = useState("");
  const [causa, setCausa] = useState<CausaFecha | null>(null);
  const [guardado, setGuardado] = useState<{ firma: string; vista: PlanFechasApi | VistaReprogramarCompraApi } | null>(null);

  const { cuerpo, pista } = cuerpoReprogramar(objetivo, { fecha, periodo, motivo, causa }, kPrima);
  const firma = cuerpo === null ? null : JSON.stringify(cuerpo);
  const vigente = guardado !== null && guardado.firma === firma ? guardado.vista : null;
  const esCompra = objetivo.tipo === "compra";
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

  async function previsualizar() {
    if (cuerpo === null || firma === null) {
      setPidioConFalta(true);
      return;
    }
    const r = await accion.ejecutar(() => previsualizarReprogramacion(cuerpo));
    if (!r.ok) {
      if (reaccionError(r.error.codigo) === "recargar") await onDatosCambiaron();
      return;
    }
    setGuardado({ firma, vista: r.valor });
  }

  async function confirmar() {
    if (cuerpo === null || vigente === null) return;
    const r = await accion.ejecutar(() => reprogramarLlegada({ ...cuerpo, huella_plan: vigente.huella_plan }));
    if (!r.ok) {
      setGuardado(null);
      if (reaccionError(r.error.codigo) === "recargar") await onDatosCambiaron();
      return;
    }
    await onReprogramado(r.valor);
  }

  const ofrecerRecarga = accion.error !== null && reaccionError(accion.error.codigo) === "ofrecer";
  const avisos = vigente?.avisos ?? [];
  const textoPie = cuerpo === null ? (pista ?? "Revisa los datos: falta completar alguno.") : vigente === null && !accion.ocupado && !accion.error ? "Al pulsar «Reprogramar» verás primero la vista previa; revísala y vuelve a pulsarlo." : null;

  return (
    <Modal
      titulo={`Reprogramar · ${objetivo.rotulo}`}
      descripcion={`${unidadesConSinOc(objetivo.unidades - objetivo.posibles, objetivo.posibles)} vencidas de ${listaMeses(objetivo.meses)}. Reprogramar mueve lo pendiente al mes que elijas.`}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-xl"
      pie={
        <>
          <AvisoPie texto={textoPie} falta={cuerpo === null && pidioConFalta} />
          <Button variante="secundario" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button variante="secundario" onClick={() => void previsualizar()} disabled={accion.ocupado}>
            {accion.ocupado && vigente === null ? "Calculando…" : "Ver vista previa"}
          </Button>
          <Button onClick={() => void (vigente === null ? previsualizar() : confirmar())} disabled={accion.ocupado}>
            {accion.ocupado ? (vigente === null ? "Calculando…" : "Reprogramando…") : "Reprogramar"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {accion.error && (
          <div ref={refError}>
            <Alert onCerrar={accion.limpiar}>
              {textoErrorAccion(accion.error)}
              {ofrecerRecarga && (
                <>
                  {" "}
                  <button type="button" className="font-semibold underline underline-offset-2" onClick={() => void onRecargar()}>
                    Recargar
                  </button>
                </>
              )}
            </Alert>
          </div>
        )}
        {esCompra ? (
          <Field label="Nuevo mes de llegada *" hint={`Desde ${mesLargo(meses[0] ?? periodoActual)}: lo que ya está cargado no se puede esperar.`}>
            <Select value={periodo} onChange={(e) => setPeriodo(e.target.value)} aria-required>
              {meses.map((m) => (
                <option key={m} value={m}>
                  {mesLargo(m)}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field label="Nuevo ingreso al stock *" hint={`Desde el 1 de ${mesLargo(periodoActual)}. El Ingreso CD no cambia: el embarque quedará «Retrasado».`}>
            <Input type="date" value={fecha} min={minimo} onChange={(e) => setFecha(e.target.value)} aria-required />
          </Field>
        )}
        <Field label="Causa *">
          <Select value={causa ?? ""} onChange={(e) => setCausa(e.target.value === "" ? null : (e.target.value as CausaFecha))} aria-required>
            <option value="">Elige la causa…</option>
            {LISTA_CAUSAS_FECHA.map((c) => (
              <option key={c} value={c}>
                {ETIQUETA_CAUSA_FECHA[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Motivo *" hint={esCompra ? "Queda en el historial de la compra." : "Queda en el historial del embarque."}>
          <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={MAX_MOTIVO_CIERRE} rows={2} aria-required />
        </Field>
        {guardado !== null && vigente === null && cuerpo !== null && <Alert tono="info">Cambiaste algo: vuelve a mirar la vista previa antes de reprogramar.</Alert>}
        {vigente && (
          <section ref={refVista} aria-label="Vista previa" className="space-y-2 rounded-lg border border-marca/30 bg-marca-suave/40 p-3 text-sm">
            <p className="break-words font-medium text-tinta">{textoVistaReprogramar(objetivo, vigente)}</p>
            {avisos.length > 0 && (
              <ul className="space-y-1 text-xs text-alerta">
                {avisos.map((a, i) => (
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
