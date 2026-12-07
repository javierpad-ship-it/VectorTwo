"use client";

import { useId, useState } from "react";
import { useAccion } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { api } from "@/lib/api-client";
import { calcularObjetivos, MENSAJE_MARCAJE_BAJO, marcajeBajo } from "@/lib/precios-objetivo/calculo";
import { LIMITES_PRECIO } from "@/lib/precios-objetivo/esquemas";
import { SIMBOLO_MONEDA } from "@/lib/precios-objetivo/origenes";
import type { GuardarPrecioObjetivoApi, ParametrosTeoricosApi } from "@/lib/precios-objetivo/tipos-api";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  CODIGOS_RECARGAR,
  definicionParaVistaPrevia,
  FORMULARIO_VACIO,
  formatearCv,
  formatearMarcaje,
  formatearMonto,
  textoError,
  validarFormulario,
  valoresDeDefinicion,
  type CampoFormulario,
  type FilaVista,
  type ValoresFormulario,
} from "./vista";

/** Definir (nunca tuvo fila), Editar (activa) o Reactivar (quitada: prellena los últimos valores y manda su revisión, I4). */
export type ModoFormulario = { tipo: "definir" | "editar" | "reactivar"; fila: FilaVista };

const TITULO: Record<ModoFormulario["tipo"], string> = { definir: "Definir precio objetivo", editar: "Editar precio objetivo", reactivar: "Volver a definir precio objetivo" };

/**
 * Formulario «Definir / Editar» (ficha 15 §4.2). Estado controlado; vista previa en vivo con `calculo.ts` y los parámetros que la
 * pantalla muestra (su versión viaja como `parametros_version_vista`, I10). Los errores que bloquean son los textos de zod; el marcaje
 * menor que 1 avisa sin bloquear. El botón se deshabilita mientras envía y todo error de la API se muestra con `Alert`.
 */
export function FormularioPrecio({
  modo,
  parametros,
  onGuardado,
  onRecargar,
  onCerrar,
}: {
  modo: ModoFormulario;
  parametros: ParametrosTeoricosApi;
  onGuardado: (r: GuardarPrecioObjetivoApi, modo: ModoFormulario) => void;
  /** [Recargar] tras un `409 precio_cambio`: relee la tabla y cierra. */
  onRecargar: () => void;
  onCerrar: () => void;
}) {
  const idForm = useId();
  const accion = useAccion();
  const def = modo.fila.fila.definicion;
  const [valores, setValores] = useState<ValoresFormulario>(() => (modo.tipo !== "definir" && def ? valoresDeDefinicion(def) : FORMULARIO_VACIO));
  const [intentado, setIntentado] = useState(false);

  const validacion = validarFormulario(valores);
  const errores = intentado && !validacion.ok ? validacion.errores : {};
  const previa = definicionParaVistaPrevia(valores);
  const objetivos = previa ? calcularObjetivos(previa, parametros) : null;

  const cambiar = (campo: CampoFormulario, valor: string) => setValores((v) => ({ ...v, [campo]: valor }));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setIntentado(true);
    if (!validacion.ok) return;
    const cuerpo = {
      genero_mundo_linea_id: modo.fila.fila.gml_id,
      agrupacion_marca_id: modo.fila.fila.agrupacion_marca_id,
      // Nunca tuvo fila: null. Editar y reactivar mandan la revisión de la fila (activa o inactiva, I4).
      revision: modo.tipo === "definir" ? null : (def?.revision ?? null),
      ...validacion.definicion,
      parametros_version_vista: parametros.version,
    };
    const r = await accion.ejecutar(() => api.post<GuardarPrecioObjetivoApi>("/api/precios-objetivo", cuerpo));
    if (r.ok) onGuardado(r.valor, modo);
  }

  return (
    <Modal
      titulo={TITULO[modo.tipo]}
      descripcion={modo.fila.combinacion}
      ancho="max-w-2xl"
      cerrable={!accion.ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button type="submit" form={idForm} disabled={accion.ocupado}>
            {accion.ocupado ? "Guardando…" : "Guardar"}
          </Button>
        </>
      }
    >
      <form id={idForm} onSubmit={(e) => void guardar(e)} className="space-y-4" noValidate>
        {accion.error && (
          <Alert onCerrar={accion.limpiar}>
            {textoError(accion.error)}
            {accion.error.codigo && CODIGOS_RECARGAR.has(accion.error.codigo) && (
              <>
                {" "}
                <button type="button" onClick={onRecargar} className="font-medium underline underline-offset-2">
                  Recargar
                </button>
              </>
            )}
          </Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="PVP máximo (S/, con IGV)" error={errores.pvp_maximo}>
            <Input inputMode="decimal" autoComplete="off" value={valores.pvp_maximo} onChange={(e) => cambiar("pvp_maximo", e.target.value)} placeholder="99.90" />
          </Field>
          <Field label="PVP mínimo (S/, con IGV)" error={errores.pvp_minimo}>
            <Input inputMode="decimal" autoComplete="off" value={valores.pvp_minimo} onChange={(e) => cambiar("pvp_minimo", e.target.value)} placeholder="49.90" />
          </Field>
          <Field label="Marcaje" error={errores.marcaje} hint="PVP sin IGV ÷ costo puesto sin IGV">
            <Input inputMode="decimal" autoComplete="off" value={valores.marcaje} onChange={(e) => cambiar("marcaje", e.target.value)} placeholder="2.5" />
          </Field>
        </div>
        <Field label="Nota (opcional)" error={errores.nota} hint={`${valores.nota.trim().length} de ${LIMITES_PRECIO.notaMaxima} caracteres`}>
          <Textarea rows={2} value={valores.nota} onChange={(e) => cambiar("nota", e.target.value)} placeholder="PVP según competencia" />
        </Field>

        {previa && marcajeBajo(previa.marcaje) && <Alert tono="aviso">{MENSAJE_MARCAJE_BAJO}</Alert>}

        <section aria-label="Vista previa de los objetivos" className="rounded-lg border border-borde bg-fondo p-3">
          <h3 className="text-sm font-semibold text-tinta">Vista previa · parámetros v{parametros.version}</h3>
          {objetivos && previa ? (
            <>
              <p className="mt-1 text-xs text-tinta-suave">
                Marcaje {formatearMarcaje(previa.marcaje)} · CV esperado {formatearCv(previa.marcaje)}
              </p>
              <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                {objetivos.map((o) => (
                  <div key={o.clave} className="contents">
                    <dt className="text-tinta-suave">
                      {o.nombre} ({SIMBOLO_MONEDA[o.moneda]})
                    </dt>
                    <dd className="text-right font-mono tabular-nums text-tinta">
                      {formatearMonto(o.max)} – {formatearMonto(o.min)}
                      {o.max_con_igv !== null && o.min_con_igv !== null && (
                        <span className="block text-xs text-tinta-suave">
                          con IGV {formatearMonto(o.max_con_igv)} – {formatearMonto(o.min_con_igv)}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p className="mt-1 text-xs text-tinta-suave">Escribe los dos PVP y el marcaje para ver el objetivo máximo y mínimo en los cinco orígenes.</p>
          )}
        </section>
      </form>
    </Modal>
  );
}
