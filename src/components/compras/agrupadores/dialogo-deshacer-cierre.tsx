"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { MAX_MOTIVO_CIERRE } from "@/lib/compras/agrupadores/tipos";
import type { CierreApi, RespuestaDeshacerCierreApi } from "@/lib/compras/agrupadores/tipos-api";
import type { Mes } from "@/lib/compras/tipos";
import { useAccion } from "@/lib/compras/agrupadores/use-agrupadores";
import { deshacerCierre } from "@/lib/compras/agrupadores/use-llegadas";
import { textoErrorAccion } from "./vista-errores";
import { reaccionError, textoConfirmarDeshacer } from "./vista-por-cerrar";

/**
 * «Deshacer» un cierre (ficha 08e §5.4; solo admin y planner, la API lo exige con `requirePlanner`): dice qué se borra y cómo queda, pide
 * el motivo (obligatorio) y confirma con el botón en rojo. Es la confirmación de la acción destructiva. Un bloque se deshace grupo por grupo.
 */
export function DialogoDeshacerCierre({
  cierre,
  periodoActual,
  onDeshecho,
  onCerrar,
  onRecargar,
}: {
  cierre: CierreApi;
  periodoActual: Mes | null;
  onDeshecho: (r: RespuestaDeshacerCierreApi) => void | Promise<void>;
  onCerrar: () => void;
  onRecargar: () => void | Promise<void>;
}) {
  const accion = useAccion();
  const [motivo, setMotivo] = useState("");
  const valido = motivo.trim().length > 0;

  async function confirmar() {
    if (!valido) return;
    const r = await accion.ejecutar(() => deshacerCierre(cierre.id, { motivo: motivo.trim() }));
    if (!r.ok) return;
    setMotivo("");
    await onDeshecho(r.valor);
  }

  const reaccion = accion.error ? reaccionError(accion.error.codigo) : "mostrar";
  return (
    <Modal
      titulo={`Deshacer el cierre · ${cierre.rotulo}`}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-lg"
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button variante="peligro" onClick={() => void confirmar()} disabled={accion.ocupado || !valido} title={valido ? undefined : "Escribe el motivo."}>
            {accion.ocupado ? "Deshaciendo…" : "Deshacer el cierre"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {accion.error && (
          <Alert onCerrar={accion.limpiar}>
            {textoErrorAccion(accion.error)}
            {reaccion !== "mostrar" && (
              <>
                {" "}
                <button type="button" className="font-semibold underline underline-offset-2" onClick={() => void onRecargar()}>
                  Recargar
                </button>
              </>
            )}
          </Alert>
        )}
        <p className="break-words text-tinta">{textoConfirmarDeshacer(cierre, periodoActual)}</p>
        <Field label="Motivo *" hint="Queda en el historial de cada compra y del embarque.">
          <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={MAX_MOTIVO_CIERRE} rows={2} aria-required />
        </Field>
      </div>
    </Modal>
  );
}
