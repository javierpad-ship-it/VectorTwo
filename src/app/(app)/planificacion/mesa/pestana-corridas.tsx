"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { Field, Textarea } from "@/components/ui/form";
import { fechaHora } from "@/components/direccion/formato";
import type { CorridaResumenApi, OpcionesMesaApi, ParametrosMotorMesa } from "@/lib/mesa/tipos-api";
import { corridasDelMotor, leerParametrosJson, mesCorto, parametrosCambiados, puedeRepetir, textoParametros, textoTotalesCorrida } from "./vista";

/**
 * Pestaña «Corridas» (§4.2, §5.1.5): corte, parámetros, huella, quién, totales por grupo y versión del motor de las corridas del año (solo motor:
 * E1c retiró la corrida del prototipo y su comparación). «Repetir con los mismos parámetros» (con otros que los vigentes, solo el admin) y, solo para el admin, «Recalcular con otros
 * parámetros» [D8]: el planner recalcula con los vigentes desde la barra.
 */
export function PestanaCorridas({
  opciones,
  ocupado,
  onRecalcular,
}: {
  opciones: OpcionesMesaApi;
  ocupado: boolean;
  onRecalcular: (parametros: Partial<ParametrosMotorMesa> | null) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState(() => JSON.stringify(opciones.parametros_vigentes, null, 2));
  const leido = leerParametrosJson(texto);
  const cambios = leido.valor ? parametrosCambiados(opciones.parametros_vigentes as unknown as Record<string, unknown>, leido.valor) : null;

  const repetir = (c: CorridaResumenApi) => {
    if (!c.parametros) return;
    const p = parametrosCambiados(opciones.parametros_vigentes as unknown as Record<string, unknown>, c.parametros as unknown as Record<string, unknown>);
    onRecalcular(Object.keys(p).length === 0 ? null : (p as Partial<ParametrosMotorMesa>));
  };

  return (
    <div className="space-y-4">
      <Card titulo="Corridas de Claudio" descripcion={`Motor v${opciones.version_motor}. Una corrida nueva pasa a ser la vigente para todos; las láminas aprobadas conservan su foto.`} nivel={3}>
        <DataTable
          etiqueta="Corridas de Claudio"
          columnas={[
            {
              clave: "corte",
              titulo: "Corte",
              className: "whitespace-nowrap",
              render: (c) => (
                <span className="inline-flex items-center gap-1.5">
                  {mesCorto(c.k_prima)}
                  {c.vigente && <Badge tono="exito">vigente</Badge>}
                </span>
              ),
            },
            { clave: "motor", titulo: "Motor", className: "whitespace-nowrap", render: (c) => `v${c.version_motor}` },
            { clave: "quien", titulo: "Quién y cuándo", render: (c) => `${c.usuario_nombre ?? "—"} · ${fechaHora(c.created_at)}` },
            { clave: "totales", titulo: "Totales (cierre / siguiente)", render: (c) => <span className="text-xs">{textoTotalesCorrida(c)}</span> },
            { clave: "parametros", titulo: "Parámetros", render: (c) => <span className="block max-w-xs break-words text-xs text-tinta-suave">{textoParametros(c.parametros as unknown as Record<string, unknown> | null)}</span> },
            { clave: "huella", titulo: "Huella", render: (c) => <span className="font-mono text-xs">{c.huella.slice(0, 10)}</span> },
            {
              clave: "accion",
              titulo: "Acción",
              render: (c) =>
                puedeRepetir(c, opciones) ? (
                  <Button variante="secundario" className="h-11! whitespace-nowrap" onClick={() => repetir(c)} disabled={ocupado}>
                    Repetir con los mismos parámetros
                  </Button>
                ) : null,
            },
          ]}
          filas={corridasDelMotor(opciones.corridas)}
          claveFila={(c) => c.id}
          vacio="Todavía no hay corridas en este año."
        />
      </Card>

      {opciones.puede_cambiar_parametros && !opciones.solo_lectura ? (
        <Card titulo="Recalcular con otros parámetros" descripcion="Solo admin. La corrida nueva cambia todas las láminas pendientes." nivel={3}>
          {!abierto ? (
            <Button variante="secundario" className="h-11!" onClick={() => setAbierto(true)}>
              Recalcular con otros parámetros
            </Button>
          ) : (
            <div className="space-y-3">
              <Field label="Parámetros (JSON)" error={leido.error ?? undefined} hint="Se mandan solo las claves que cambian frente a la corrida vigente; el servidor valida los rangos.">
                <Textarea rows={12} className="font-mono text-xs" value={texto} onChange={(e) => setTexto(e.target.value)} spellCheck={false} />
              </Field>
              {cambios && Object.keys(cambios).length === 0 && <Alert tono="neutro">Son los parámetros vigentes: recalcular con ellos da la misma corrida si nada cambió en la venta.</Alert>}
              <div className="flex flex-wrap gap-2">
                <Button className="h-11! px-5!" disabled={ocupado || cambios === null} onClick={() => cambios && onRecalcular(Object.keys(cambios).length === 0 ? null : (cambios as Partial<ParametrosMotorMesa>))}>
                  {ocupado ? "Recalculando…" : "Recalcular Claudio"}
                </Button>
                <Button
                  variante="fantasma"
                  className="h-11!"
                  onClick={() => {
                    setAbierto(false);
                    setTexto(JSON.stringify(opciones.parametros_vigentes, null, 2));
                  }}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          )}
        </Card>
      ) : (
        <p className="text-xs text-tinta-suave">Solo un admin puede recalcular Claudio con otros parámetros. Puedes recalcular con los vigentes desde la barra superior.</p>
      )}
    </div>
  );
}
