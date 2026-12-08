"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { FotoApi, ProyeccionVivaApi } from "@/lib/proyeccion/tipos-viva";
import { conSigno, fraseAvanzarCorte, MAX_NOMBRE_FOTO, MAX_NOTA_FOTO, mesCorto, nombreFotoPorDefecto, resumenAvance, type FilaResumenAvance } from "@/lib/proyeccion/viva-vista";
import { formatearNumero } from "@/lib/formato";
import { AlertaError, BotonCancelarOCerrar, TextoOperacionEnCurso } from "./comunes";
import { textoFalloTrasCerrar } from "./operacion-larga-vista";
import { rutaProyeccion, useAccion, useOperacionLarga } from "./use-proyeccion";

/**
 * 07k §4.1, «Actualizar con la venta hasta …» (avanzar el corte de la viva, `POST …/[id]/avanzar-corte`). Explica en una frase qué pasa, muestra el
 * progreso (el servidor no lo deja cancelar: cerrar la ventana no lo corta) y, al terminar, el resumen por año. No es destructivo: lo decidido no
 * cambia; por eso no pide una confirmación aparte del propio botón del modal.
 */
export function AvanzarCorteModal({
  viva,
  onCerrar,
  onAvanzada,
  onFalloTrasCerrar,
  onEnCurso,
}: {
  viva: ProyeccionVivaApi;
  onCerrar: () => void;
  /** Al terminar bien (antes de mostrar el resumen): el panel vuelve a leer. */
  onAvanzada: (p: ProyeccionApi) => Promise<void> | void;
  onFalloTrasCerrar?: (mensaje: string) => void;
  /** Mientras corre (también con la ventana cerrada), el panel bloquea la edición como en un recálculo. */
  onEnCurso?: (enCurso: boolean) => void;
}) {
  const accion = useAccion();
  const operacionLarga = useOperacionLarga(accion.ocupado);
  const [resumen, setResumen] = useState<{ hasta: string; filas: FilaResumenAvance[] } | null>(null);
  const kPrima = viva.k_prima;

  async function avanzar() {
    operacionLarga.empezar();
    onEnCurso?.(true);
    const r = await accion.ejecutar(() => api.post<ProyeccionApi>(`${rutaProyeccion(viva.id)}/avanzar-corte`, {}));
    onEnCurso?.(false);
    if (!r.ok) {
      if (operacionLarga.seCerro()) onFalloTrasCerrar?.(textoFalloTrasCerrar("avanzar_corte", r.error.mensaje));
      return;
    }
    await onAvanzada(r.valor);
    if (!operacionLarga.seCerro()) setResumen({ hasta: r.valor.hasta_periodo, filas: resumenAvance(viva.resumen, r.valor.resumen) });
  }

  function cerrarEnCurso() {
    operacionLarga.cerrarEnCurso();
    onCerrar();
  }

  if (resumen) {
    return (
      <Modal
        titulo="Proyección actualizada"
        onCerrar={onCerrar}
        ancho="max-w-lg"
        pie={
          <Button onClick={onCerrar} className="h-11! px-5!">
            Listo
          </Button>
        }
      >
        <div className="space-y-3">
          <Alert tono="exito">Ahora tiene los datos hasta {mesCorto(resumen.hasta)}. Lo decidido no cambió; Compras ya lee estas cifras.</Alert>
          {resumen.filas.length > 0 && (
            <table className="w-full text-sm">
              <caption className="sr-only">Total por año antes y después de actualizar</caption>
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-tinta-suave">
                  <th scope="col" className="py-1 font-medium">
                    Año
                  </th>
                  <th scope="col" className="py-1 text-right font-medium">
                    Antes
                  </th>
                  <th scope="col" className="py-1 text-right font-medium">
                    Después
                  </th>
                  <th scope="col" className="py-1 text-right font-medium">
                    Δ u
                  </th>
                </tr>
              </thead>
              <tbody>
                {resumen.filas.map((f) => (
                  <tr key={f.anio} className="border-t border-borde">
                    <td className="py-1">{f.anio}</td>
                    <td className="py-1 text-right font-mono tabular-nums">{f.antes === null ? "—" : formatearNumero(Math.round(f.antes))}</td>
                    <td className="py-1 text-right font-mono tabular-nums">{f.despues === null ? "—" : formatearNumero(Math.round(f.despues))}</td>
                    <td className="py-1 text-right font-mono tabular-nums">{conSigno(f.delta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="text-xs text-tinta-suave">Las filas decididas que quedaron por debajo de lo ya vendido se avisan en la salud («Filas sin decidir»).</p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      titulo={kPrima ? `Actualizar con la venta hasta ${mesCorto(kPrima)}` : "Actualizar con la venta nueva"}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-lg"
      pie={
        <>
          {accion.ocupado && <TextoOperacionEnCurso operacion="avanzar_corte" segundos={operacionLarga.segundos} />}
          <BotonCancelarOCerrar enCurso={accion.ocupado} onCancelar={onCerrar} onCerrarEnCurso={cerrarEnCurso} />
          <Button disabled={accion.ocupado} onClick={() => void avanzar()} className="h-11! px-5!">
            {accion.ocupado ? "Actualizando…" : "Actualizar"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {accion.error && <AlertaError error={accion.error} onCerrar={accion.limpiar} />}
        <p className="text-sm text-tinta">{fraseAvanzarCorte(viva.hasta_periodo, kPrima)}</p>
        <p className="text-sm text-tinta-suave">
          Antes de recalcular se guarda la foto de {mesCorto(kPrima)} con las cifras de ahora, para poder comparar. Datos hasta: {mesCorto(viva.hasta_periodo)} → {mesCorto(kPrima)}.
        </p>
      </div>
    </Modal>
  );
}

/**
 * 07k §4.1, «Guardar foto» (`POST /api/proyeccion/fotos`): una copia de solo lectura de la viva tal como está, con nombre (1 a 60) y nota (hasta 300).
 * Estado controlado, botón deshabilitado mientras envía; los `409` (`nombre_repetido`, `calculo_en_curso`, `sin_viva`) se muestran con su texto.
 */
export function GuardarFotoModal({
  hoy,
  onCerrar,
  onGuardada,
  onFalloTrasCerrar,
}: {
  hoy: string;
  onCerrar: () => void;
  onGuardada: (f: FotoApi) => Promise<void> | void;
  onFalloTrasCerrar?: (mensaje: string) => void;
}) {
  const accion = useAccion();
  const operacionLarga = useOperacionLarga(accion.ocupado);
  const [nombre, setNombre] = useState(() => nombreFotoPorDefecto(hoy));
  const [nota, setNota] = useState("");
  const nombreLimpio = nombre.trim();
  const errorNombre = nombreLimpio.length === 0 ? "Ponle un nombre a la foto." : nombreLimpio.length > MAX_NOMBRE_FOTO ? `Hasta ${MAX_NOMBRE_FOTO} caracteres.` : undefined;
  const errorNota = nota.length > MAX_NOTA_FOTO ? `Hasta ${MAX_NOTA_FOTO} caracteres.` : undefined;

  async function guardar() {
    if (errorNombre || errorNota) return;
    operacionLarga.empezar();
    const r = await accion.ejecutar(() => api.post<FotoApi>("/api/proyeccion/fotos", { nombre: nombreLimpio, nota: nota.trim() || null }));
    if (!r.ok) {
      if (operacionLarga.seCerro()) onFalloTrasCerrar?.(textoFalloTrasCerrar("foto", r.error.mensaje));
      return;
    }
    setNombre("");
    setNota("");
    await onGuardada(r.valor);
    if (!operacionLarga.seCerro()) onCerrar();
  }

  function cerrarEnCurso() {
    operacionLarga.cerrarEnCurso();
    onCerrar();
  }

  return (
    <Modal
      titulo="Guardar foto"
      descripcion="Una copia de solo lectura de la proyección tal como está ahora."
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-lg"
      pie={
        <>
          {accion.ocupado && <TextoOperacionEnCurso operacion="foto" segundos={operacionLarga.segundos} />}
          <BotonCancelarOCerrar enCurso={accion.ocupado} onCancelar={onCerrar} onCerrarEnCurso={cerrarEnCurso} />
          <Button disabled={accion.ocupado || Boolean(errorNombre || errorNota)} onClick={() => void guardar()} className="h-11! px-5!">
            {accion.ocupado ? "Guardando…" : "Guardar foto"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        {accion.error && <AlertaError error={accion.error} onCerrar={accion.limpiar} />}
        <p className="text-sm text-tinta-suave">Queda en Fotos, no cambia nunca y no la lee Compras: sirve para conservar este momento y comparar después.</p>
        <Field label="Nombre" error={errorNombre} hint={`Hasta ${MAX_NOMBRE_FOTO} caracteres; único en el año.`}>
          <Input value={nombre} maxLength={MAX_NOMBRE_FOTO + 10} onChange={(e) => setNombre(e.target.value)} disabled={accion.ocupado} />
        </Field>
        <Field label="Nota (opcional)" error={errorNota} hint={`Hasta ${MAX_NOTA_FOTO} caracteres.`}>
          <Textarea value={nota} rows={3} onChange={(e) => setNota(e.target.value)} disabled={accion.ocupado} />
        </Field>
      </form>
    </Modal>
  );
}
