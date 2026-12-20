"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { MAX_MOTIVO_EVENTO, type AccionEtapa } from "@/lib/compras/tipos";
import type { CompraApi, RespuestaEtapaApi } from "@/lib/compras/tipos-api";
import { cambiarEtapa, useAccion } from "@/lib/compras/use-compras";
import { AlertaErrorCompra } from "./alerta-error-compra";
import { errorMotivoEtapa, resumenParaAprobar, textoPropuestaPor, textosDialogoEtapa } from "./vista-etapas";

/**
 * Diálogo de un cambio de etapa (ficha 08h §4.2): enviar a aprobación, aprobar como JPA o SA (también en sustitución, solo el admin),
 * devolver a negociación o desestimar. Muestra lo que se manda o se aprueba (líneas, unidades, costo y llegada esperada) y, al aprobar, quién
 * la propuso. Devolver, desestimar y toda sustitución piden **Motivo** (1 a 300, R-11). Desestimar avisa que no se puede deshacer y pide una
 * confirmación más (`useConfirmar`). El permiso lo decide la API: un rechazo se muestra tal cual, con «Recargar» si la compra cambió.
 */
export function DialogoEtapa({
  compra,
  accion,
  sustitucion = false,
  onHecho,
  onRecargar,
  onCerrar,
  onCompletarFormaPago,
}: {
  compra: CompraApi;
  /** 08p (§4.2): proponer responde `409 sin_forma_de_pago`: «Completar forma de pago» cierra el diálogo y abre el editor. */
  onCompletarFormaPago?: () => void;
  accion: AccionEtapa;
  sustitucion?: boolean;
  /** La compra releída; al aprobar como JPA trae además `envio_correo_sa` (08h §12.4.1) para el aviso del panel. */
  onHecho: (compra: RespuestaEtapaApi, accion: AccionEtapa) => void | Promise<void>;
  onRecargar: () => void | Promise<void>;
  onCerrar: () => void;
}) {
  const t = textosDialogoEtapa(accion, sustitucion, compra.numero);
  const peticion = useAccion();
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  const [motivo, setMotivo] = useState("");
  const [intento, setIntento] = useState(false);
  const error = errorMotivoEtapa(t.pideMotivo, motivo);
  const propuesta = accion === "aprobar_jpa" || accion === "aprobar_sa" ? textoPropuestaPor(compra) : null;

  async function enviar() {
    setIntento(true);
    if (error !== null || peticion.ocupado) return;
    if (accion === "desestimar" && !(await confirmar({ titulo: t.titulo, mensaje: `${t.aviso}\n\nMotivo: «${motivo.trim()}».`, confirmar: "Desestimar", cancelar: "Volver" }))) return;
    const m = motivo.trim();
    const r = await peticion.ejecutar(() => cambiarEtapa(compra.id, { revision: compra.revision, accion, sustitucion, ...(m !== "" ? { motivo: m } : {}) }));
    if (r.ok) await onHecho(r.valor, accion);
  }

  const recargar = async () => {
    await onRecargar();
    onCerrar();
  };

  return (
    <Modal
      titulo={t.titulo}
      onCerrar={onCerrar}
      cerrable={!peticion.ocupado}
      ancho="max-w-lg"
      pie={
        <>
          <Button variante="secundario" className="h-11! px-5! sm:h-10!" onClick={onCerrar} disabled={peticion.ocupado}>
            Volver
          </Button>
          <Button variante={t.peligro ? "peligro" : "primario"} className="h-11! px-5! sm:h-10!" onClick={() => void enviar()} disabled={peticion.ocupado}>
            {peticion.ocupado ? t.enviando : t.boton}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1 text-sm">
          <p className="text-tinta">
            <strong>{compra.numero}</strong> · {compra.proveedor.nombre}
          </p>
          <p className="text-tinta-suave">{resumenParaAprobar(compra)}</p>
          {propuesta && <p className="text-tinta-suave">{propuesta}</p>}
        </div>
        {t.aviso && <Alert tono={t.peligro ? "alerta" : "aviso"}>{t.aviso}</Alert>}
        {t.pideMotivo && (
          <Field label={`${t.etiquetaMotivo}*`} hint={`Obligatorio; queda en el historial (hasta ${MAX_MOTIVO_EVENTO} caracteres).`} error={intento && error ? error : undefined}>
            <Textarea rows={3} value={motivo} maxLength={MAX_MOTIVO_EVENTO} onChange={(e) => setMotivo(e.target.value)} aria-invalid={intento && error !== null} aria-required />
          </Field>
        )}
        {peticion.error && peticion.error.codigo === "sin_forma_de_pago" ? (
          <Alert>
            {peticion.error.mensaje}
            {onCompletarFormaPago && (
              <span className="mt-2 flex">
                <Button tamano="sm" variante="secundario" onClick={onCompletarFormaPago}>
                  Completar forma de pago
                </Button>
              </span>
            )}
          </Alert>
        ) : (
          peticion.error && <AlertaErrorCompra error={peticion.error} onCerrar={peticion.limpiar} onRecargar={recargar} />
        )}
      </div>
      {dialogoConfirmar}
    </Modal>
  );
}
