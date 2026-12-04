"use client";

import { useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { MAX_JUSTIFICACION_EXCESO } from "@/lib/compras/tipos";
import type { CompraApi, VistaPreviaConfirmarApi } from "@/lib/compras/tipos-api";
import { confirmarCompra, useAccion, useVistaPreviaConfirmar } from "@/lib/compras/use-compras";
import { AlertaErrorCompra } from "./alerta-error-compra";
import { estadoConfirmar, textoAvisoCaptura, textoEntraAlFlujo, textoExcesoFila, textoRepartoActualizado, textoSinReparto } from "./vista-captura";

/**
 * «Confirmar compra» (ficha 08g §4.2; solo admin y planner): al abrir pide la vista previa (`?previsualizar=1`, no escribe) y muestra cuánto
 * entra al flujo, el exceso por fila y mes (con él, **Justificación*** de 1 a 300: sin ella no se habilita confirmar; decisión 26), si no se
 * pudo evaluar el exceso (se confirma igual), los lotes sin reparto aprobado (botón deshabilitado) y los repartos que cambian de versión. El
 * servidor vuelve a calcular todo al confirmar: si entretanto aparece exceso (`409 exceso_sin_justificar`), la vista se actualiza con lo que
 * mandó la API.
 */
export function DialogoConfirmarCompra({
  compra,
  onConfirmada,
  onRecargar,
  onCerrar,
}: {
  compra: CompraApi;
  onConfirmada: (compra: CompraApi) => void | Promise<void>;
  onRecargar: () => void | Promise<void>;
  onCerrar: () => void;
}) {
  const previa = useVistaPreviaConfirmar(compra.id, compra.revision);
  const accion = useAccion();
  const [justificacion, setJustificacion] = useState("");
  const vista = vistaConRechazo(previa.datos, accion.error?.codigo ?? null, accion.error?.detalle ?? null);
  const estado = estadoConfirmar(vista, justificacion);

  async function confirmar() {
    if (!estado.habilitado || accion.ocupado) return;
    const t = justificacion.trim();
    const r = await accion.ejecutar(() => confirmarCompra(compra.id, { revision: compra.revision, ...(t !== "" ? { justificacion_exceso: t } : {}) }));
    if (r.ok) await onConfirmada(r.valor);
  }

  const recargar = async () => {
    await onRecargar();
    onCerrar();
  };

  return (
    <Modal
      titulo={`Confirmar ${compra.numero}`}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-2xl"
      pie={
        <>
          <Button variante="secundario" className="h-11! sm:h-10!" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button className="h-11! sm:h-10!" onClick={() => void confirmar()} disabled={accion.ocupado || !estado.habilitado}>
            {accion.ocupado ? "Confirmando…" : "Confirmar compra"}
          </Button>
        </>
      }
    >
      <CuerpoConfirmar compra={compra} vista={vista} cargando={previa.cargando}>
        {previa.error && <AlertaErrorCompra error={previa.error} onRecargar={recargar} />}
        {previa.error && previa.error.codigo === null && (
          <Button variante="secundario" tamano="sm" onClick={() => void previa.recargar()}>
            Reintentar
          </Button>
        )}
        {accion.error && <AlertaErrorCompra error={accion.error} onCerrar={accion.limpiar} onRecargar={recargar} />}
        {vista && estado.pideJustificacion && (
          <Field label="Justificación*" hint={`Por qué se compra igual sobre el tope (1 a ${MAX_JUSTIFICACION_EXCESO} caracteres). Queda registrada en la compra.`} error={estado.error ?? undefined}>
            <Textarea rows={3} value={justificacion} maxLength={MAX_JUSTIFICACION_EXCESO} onChange={(e) => setJustificacion(e.target.value)} />
          </Field>
        )}
      </CuerpoConfirmar>
    </Modal>
  );
}

/**
 * Si confirmar respondió `409 exceso_sin_justificar` (el flujo cambió desde la vista previa) o `409 sin_reparto`, la vista toma las listas que
 * trajo el error: la pantalla nunca decide sola si hay exceso.
 */
export function vistaConRechazo(v: VistaPreviaConfirmarApi | null, codigo: string | null, detalle: Record<string, unknown> | null): VistaPreviaConfirmarApi | null {
  if (v === null || detalle === null) return v;
  if (codigo === "exceso_sin_justificar" && Array.isArray(detalle.excede_tope)) return { ...v, excede_tope: detalle.excede_tope as VistaPreviaConfirmarApi["excede_tope"], exceso_evaluado: true };
  if (codigo === "sin_reparto" && Array.isArray(detalle.sin_reparto)) return { ...v, sin_reparto: detalle.sin_reparto as VistaPreviaConfirmarApi["sin_reparto"] };
  return v;
}

/** El contenido de la vista previa (sin estado: lo prueba el render). `children` va entre los avisos y el pie. */
export function CuerpoConfirmar({ compra, vista, cargando, children }: { compra: Pick<CompraApi, "numero" | "lineas">; vista: VistaPreviaConfirmarApi | null; cargando: boolean; children?: ReactNode }) {
  const avisos = (vista?.avisos ?? []).filter((a) => a.aviso !== "exceso_no_evaluado");
  return (
    <div className="space-y-3">
      {cargando && !vista && <p className="py-4 text-center text-sm text-tinta-suave">Calculando qué pasa al confirmar…</p>}
      {vista && (
        <>
          <p className="text-sm text-tinta">{textoEntraAlFlujo(compra.numero, vista)}</p>
          {vista.sin_reparto.map((s) => (
            <Alert key={s.linea_id}>{textoSinReparto(compra, s)}</Alert>
          ))}
          {vista.excede_tope.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-tinta">Esta compra deja estos meses sobre el tope:</p>
              {vista.excede_tope.map((f) => (
                <Alert key={`${f.linea_id}|${f.periodo}|${f.fila}`} tono="aviso">
                  {textoExcesoFila(f)}
                </Alert>
              ))}
            </div>
          )}
          {!vista.exceso_evaluado && <Alert tono="info">No pudimos calcular el exceso: no hay proyección cerrada para el flujo. Se confirma igual.</Alert>}
          {vista.reparto_actualizado.map((r) => (
            <Alert key={r.linea_id} tono="info">
              {textoRepartoActualizado(compra, r)}
            </Alert>
          ))}
          {avisos.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-tinta-suave">
              {avisos.map((a, i) => (
                <li key={i}>{textoAvisoCaptura(a)}</li>
              ))}
            </ul>
          )}
        </>
      )}
      {children}
    </div>
  );
}
