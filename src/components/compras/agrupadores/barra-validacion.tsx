"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useConfirmar } from "@/components/ui/use-confirmar";
import type { Rol } from "@/lib/auth/roles";
import { permisosAgrupadores } from "@/lib/compras/agrupadores/permisos";
import type { EmbarqueDetalleApi } from "@/lib/compras/agrupadores/tipos-api";
import { quitarValidacion, useAccion } from "@/lib/compras/agrupadores/use-agrupadores";
import type { ErrorAccion } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import type { MensajeAgrupador } from "./detalle-embarque";
import { DialogoValidar } from "./dialogo-validar";
import { ValidacionTexto } from "./insignias";
import { CODIGOS_RELEER_VALIDACION, puedeValidar, TEXTO_NADA_QUE_VALIDAR, textoErrorValidacion, textoHistorialValidacion, textoValidacion } from "./vista-tarjetas";

/**
 * Barra de validación del detalle (ficha 08f §5.2.2): «Sin validar» + [Validar contra Por recibir]; o «Validado por X el d/m · nota» +
 * [Volver a validar] (en ámbar si está desactualizada) + [Quitar validación]. Validar, volver a validar y quitar son de admin y planner
 * (`permisosAgrupadores(rol).validar`; la API exige `requirePlanner`): el comprador ve el texto, sin botones. Un embarque cancelado no se
 * valida, pero su validación abierta se puede quitar. Ante un `409` se muestra qué pasó, se relee el detalle y queda un botón «Recargar».
 * Debajo, el historial de las últimas validaciones. 08o (decisión 564): si el firme es 0 y hay algo sin OC emitida no se ofrece [Validar]
 * ni [Volver a validar] (`puedeValidar`): la barra dice «Nada con OC emitida que validar contra Por recibir.». Quitar sigue disponible.
 */
export function BarraValidacion({
  embarque,
  rol,
  onRecargar,
  onMensaje,
}: {
  embarque: EmbarqueDetalleApi;
  rol: Rol;
  onRecargar: () => void | Promise<void>;
  onMensaje: (m: MensajeAgrupador | null) => void;
}) {
  const accion = useAccion();
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  const [validando, setValidando] = useState(false);
  const [conflicto, setConflicto] = useState<string | null>(null);
  const [verHistorial, setVerHistorial] = useState(false);
  const puede = permisosAgrupadores(rol).validar;
  const v = embarque.validacion;
  const cancelado = embarque.estado === "cancelado";
  const validable = puedeValidar(embarque);

  async function trasConflicto(operacion: "validar" | "quitar", error: ErrorAccion) {
    setValidando(false);
    accion.limpiar();
    setConflicto(textoErrorValidacion(operacion, error));
    await onRecargar();
  }

  async function quitar() {
    if (!v) return;
    if (!(await confirmar({ titulo: "Quitar la validación", mensaje: `¿Quitar la validación del embarque ${embarque.codigo}? Queda en el historial.`, confirmar: "Quitar validación" }))) return;
    setConflicto(null);
    onMensaje(null);
    const r = await accion.ejecutar(() => quitarValidacion(embarque.id, v.id));
    if (!r.ok) {
      if (r.error.codigo !== null && CODIGOS_RELEER_VALIDACION.includes(r.error.codigo)) await trasConflicto("quitar", r.error);
      return;
    }
    onMensaje({ tono: "exito", texto: `Validación del embarque ${embarque.codigo} quitada.` });
    await onRecargar();
  }

  async function recargar() {
    setConflicto(null);
    await onRecargar();
  }

  return (
    <Card titulo="Validación contra Por recibir" descripcion="Marca que alguien revisó este embarque contra «Por recibir». Caduca sola si después cambia el embarque o sus compras.">
      <div className="space-y-3">
        {conflicto && (
          <Alert tono="aviso" onCerrar={() => setConflicto(null)}>
            <span className="block">{conflicto}</span>
            <Button tamano="sm" variante="secundario" className="mt-2" onClick={() => void recargar()}>
              Recargar
            </Button>
          </Alert>
        )}
        {accion.error && <Alert onCerrar={accion.limpiar}>{textoErrorValidacion("quitar", accion.error)}</Alert>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p>
              <ValidacionTexto validacion={v} cancelado={cancelado} />
            </p>
            {v?.nota && <p className="break-words text-xs text-tinta-suave">Nota: “{v.nota}”</p>}
            {v && !v.vigente && <p className="text-xs text-tinta">{textoValidacion(v).motivo}{cancelado || !validable ? "" : " Revisa las cifras y vuelve a validar."}</p>}
            {!cancelado && !validable && (
              <p className="text-xs text-tinta-suave" data-nada-que-validar="">
                {TEXTO_NADA_QUE_VALIDAR}
              </p>
            )}
          </div>
          {puede && (
            <div className="flex flex-wrap gap-2">
              {!cancelado && validable && (
                <Button
                  variante={v ? "secundario" : "primario"}
                  disabled={accion.ocupado}
                  onClick={() => {
                    setConflicto(null);
                    onMensaje(null);
                    setValidando(true);
                  }}
                >
                  {v ? "Volver a validar" : "Validar contra Por recibir"}
                </Button>
              )}
              {v && (
                <Button variante="peligro" disabled={accion.ocupado} onClick={() => void quitar()}>
                  {accion.ocupado ? "Quitando…" : "Quitar validación"}
                </Button>
              )}
            </div>
          )}
        </div>

        {embarque.validaciones.length > 0 && (
          <section className="space-y-2" aria-label="Historial de validaciones">
            <Button variante="fantasma" tamano="sm" onClick={() => setVerHistorial((x) => !x)} aria-expanded={verHistorial}>
              {verHistorial ? "Ocultar el historial de validaciones" : `Ver el historial de validaciones (${embarque.validaciones.length})`}
            </Button>
            {verHistorial && (
              <ol className="divide-y divide-borde rounded-md border border-borde">
                {embarque.validaciones.map((h) => {
                  const t = textoHistorialValidacion(h);
                  return (
                    <li key={h.id} className="break-words px-3 py-2 text-sm">
                      <p className="font-medium">{t.titulo}</p>
                      <p className="text-xs text-tinta">{t.detalle}</p>
                      <p className="text-xs text-tinta-suave">{t.fin}</p>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        )}
      </div>

      {validando && (
        <DialogoValidar
          embarque={embarque}
          revalidar={v !== null}
          onCerrar={() => setValidando(false)}
          onConflicto={(e) => trasConflicto("validar", e)}
          onValidado={async () => {
            setValidando(false);
            onMensaje({ tono: "exito", texto: `Embarque ${embarque.codigo} validado contra Por recibir.` });
            await onRecargar();
          }}
        />
      )}
      {dialogoConfirmar}
    </Card>
  );
}
