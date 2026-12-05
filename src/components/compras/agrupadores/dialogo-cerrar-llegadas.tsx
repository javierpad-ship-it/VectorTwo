"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { MAX_NOTA_CIERRE } from "@/lib/compras/agrupadores/tipos";
import type { RespuestaCerrarLlegadasApi, VistaCerrarLlegadasApi } from "@/lib/compras/agrupadores/tipos-api";
import { useAccion } from "@/lib/compras/agrupadores/use-agrupadores";
import { cerrarLlegadas } from "@/lib/compras/agrupadores/use-llegadas";
import { textoErrorAccion } from "./vista-errores";
import { avisosLlegada, cuerpoCerrar, lineaVistaCerrar, reaccionError, textoFijaPaquete, textoNoMueveStock, tituloVistaCerrar, type GrupoCerrarCuerpo } from "./vista-por-cerrar";

/**
 * «Cerrar» (uno, en bloque, un paquete o embarques vacíos; ficha 08e §5.3) sobre la vista previa que ya trajo el panel con
 * `?previsualizar=1`: qué se cierra, que **no mueve stock**, cómo queda cada embarque y la nota opcional. Confirmar manda la `huella_plan`
 * de lo que se vio; el botón se desactiva al primer clic. Si los datos cambiaron (`periodo_cambio`, `plan_cambio`, `compra_cambio`,
 * `agrupador_cambio`) avisa al panel, que cierra el diálogo y relee; el resto de errores se muestran aquí con «Recargar» cuando sirve.
 */
export function DialogoCerrarLlegadas({
  grupos,
  vista,
  onCerrado,
  onCerrar,
  onDatosCambiaron,
  onRecargar,
}: {
  grupos: readonly GrupoCerrarCuerpo[];
  vista: VistaCerrarLlegadasApi;
  onCerrado: (r: RespuestaCerrarLlegadasApi, vista: VistaCerrarLlegadasApi) => void | Promise<void>;
  onCerrar: () => void;
  onDatosCambiaron: () => void | Promise<void>;
  onRecargar: () => void | Promise<void>;
}) {
  const accion = useAccion();
  const [nota, setNota] = useState("");
  const [enviado, setEnviado] = useState(false);
  const vacios = vista.unidades === 0;

  async function confirmar() {
    if (enviado) return;
    setEnviado(true);
    const r = await accion.ejecutar(() => cerrarLlegadas({ ...cuerpoCerrar(grupos, vista.k_prima, nota), huella_plan: vista.huella_plan }));
    if (!r.ok) {
      if (reaccionError(r.error.codigo) === "recargar") await onDatosCambiaron();
      else setEnviado(false);
      return;
    }
    await onCerrado(r.valor, vista);
  }

  const ofrecerRecarga = accion.error !== null && reaccionError(accion.error.codigo) === "ofrecer";
  const avisos = vista.grupos.flatMap((g) => [
    ...avisosLlegada({ estimado: false, desalineadas: 0, borradores_excluidos: g.borradores_excluidos }).map((a) => `${g.rotulo}: ${a}`),
    // I2: por qué un embarque sin nada más por ingresar no pasa a Recibido (tiene compras en borrador asignadas).
    ...(g.aviso_estado ? [`${g.rotulo}: ${g.aviso_estado}`] : []),
  ]);
  const fijados = vista.grupos.map(textoFijaPaquete).filter((t): t is string => t !== null);

  return (
    <Modal
      titulo={vacios ? "Marcar como recibidos" : "Cerrar sin mover stock"}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-2xl"
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button onClick={() => void confirmar()} disabled={accion.ocupado || enviado}>
            {accion.ocupado ? "Cerrando…" : vacios ? "Marcar como recibidos" : "Cerrar sin mover stock"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {accion.error && (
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
        )}
        <p className="font-semibold text-tinta">{tituloVistaCerrar(vista)}</p>
        <p className="text-tinta">
          <strong>No mueve stock</strong>: {textoNoMueveStock(vista)}
        </p>
        <ul className="list-disc space-y-1 pl-5 break-words" aria-label="Qué se cierra">
          {vista.grupos.map((g) => (
            <li key={`${g.tipo}:${g.objeto_id}`}>{lineaVistaCerrar(g)}</li>
          ))}
        </ul>
        {fijados.map((t) => (
          <p key={t} className="text-xs text-tinta-suave">
            {t}
          </p>
        ))}
        {avisos.length > 0 && (
          <ul className="space-y-0.5 text-xs text-tinta-suave">
            {avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}
        {!vacios && <p className="text-xs text-tinta-suave">Si algo no llegó, cancela y reprográmalo antes: cerrar es todo lo vencido de cada uno, sin cierre parcial.</p>}
        <Field label="Nota (opcional)" hint="Queda en el historial de cada compra y embarque.">
          <Textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={MAX_NOTA_CIERRE} rows={2} disabled={accion.ocupado || enviado} />
        </Field>
      </div>
    </Modal>
  );
}
