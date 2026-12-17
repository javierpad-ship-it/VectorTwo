"use client";

import { useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Ayuda } from "@/components/ui/ayuda";
import { Button } from "@/components/ui/button";
import { Chips } from "@/components/ui/chips";
import { itemsResumen, type CampoFormulario } from "@/components/ui/errores-formulario";
import { Input, Select } from "@/components/ui/form";
import { ResumenErrores } from "@/components/ui/resumen-errores";
import { useFocoAlFallar } from "@/components/ui/use-foco-al-fallar";
import { InterruptorSinOc } from "@/components/compras/interruptor-sin-oc";
import { instantePantalla } from "@/lib/formato";
import { useTextoDiferido } from "@/lib/use-texto-diferido";
import { BASES_VENTA, type BaseVenta, type Mes, type PredeterminadosApi } from "@/lib/necesidades/tipos-api";
import type { Ventana } from "@/lib/necesidades/parametros";
import {
  AYUDA_OBJETIVO,
  AYUDA_PRIMER_MES,
  AYUDA_REPOSICION,
  ETIQUETA_BASE,
  ETIQUETA_CAMPO,
  combinarErrores,
  hayErrores,
  leerCampoDecimal,
  sinError,
  mesCortoAnio,
  resumenParametros,
  type CampoCalculo,
  type ErroresCalculo,
  type UrlNecesidades,
} from "@/lib/necesidades/vista";

/** Los `id` de los controles de la barra: destino del resumen de errores y del foco al fallar (patrón A5 de UX 10). */
export const ID_CAMPO: Record<CampoCalculo, string> = {
  objetivo: "necesidades-objetivo",
  reposicion: "necesidades-reposicion",
  desde: "necesidades-desde",
  hasta: "necesidades-hasta",
  primer_mes: "necesidades-primer-mes",
  fin_ver: "necesidades-fin-verano",
  fin_inv: "necesidades-fin-invierno",
  obj_fuera: "necesidades-objetivo-fuera",
};
const CAMPOS: CampoFormulario[] = (Object.keys(ID_CAMPO) as CampoCalculo[]).map((c) => ({ clave: c, etiqueta: ETIQUETA_CAMPO[c], destino: ID_CAMPO[c] }));

/** Espera de los campos numéricos antes de recalcular (§4.2). */
const ESPERA_NUMERO_MS = 300;

/** Los botones rápidos de cada campo (§4.2). */
const RAPIDOS: Record<"objetivo" | "reposicion", readonly number[]> = { objetivo: [6, 7, 8], reposicion: [3, 4] };

export type CambiosCalculo = Partial<Pick<UrlNecesidades, "objetivo" | "reposicion" | "desde" | "hasta" | "primer_mes" | "base" | "incluyeSinOc">>;

type Locales = Partial<Record<"objetivo" | "reposicion", string>>;

/**
 * Barra de parámetros de Necesidades de compra (ficha 08l, §4.2 y §4.8). Controlada desde fuera: el panel guarda todo en la URL. Los botones,
 * los `select`, la base y el interruptor cambian al instante (`push`); los campos «Otro» esperan 300 ms (`replace`). Con un error de §3.2
 * (patrón A5 de UX 10) el campo queda con `aria-invalid` y su mensaje, sale el resumen arriba, el foco va al campo y la tabla sigue con el
 * último cálculo válido. En el celular se pliega en un `<details>` con el resumen («objetivo 6.0 · reposición 3.0 · ene–jul»).
 */
export function BarraParametros({
  pedidos,
  base,
  incluyeSinOc,
  meses,
  errores,
  validar,
  onCambiar,
  ultimoValido,
  abierto,
  onAlternar,
  predeterminados,
  difiere,
  onRestablecer,
  puedeGuardar,
  onGuardar,
}: {
  pedidos: { objetivo: number; reposicion: number; ventana: Ventana };
  base: BaseVenta;
  incluyeSinOc: boolean;
  /** Los meses que ofrecen los selectores (`k'+1 … H`). */
  meses: readonly Mes[];
  /** Errores de los valores de la URL (cruzados, §3.2). */
  errores: ErroresCalculo;
  /** Los errores que tendría la barra con estos cambios (para llevar el foco al campo, A5). */
  validar: (c: CambiosCalculo) => ErroresCalculo;
  onCambiar: (c: CambiosCalculo, modo: "push" | "replace") => void;
  /** «Mostrando el último cálculo válido (…)» mientras hay errores; `null` sin errores. */
  ultimoValido: string | null;
  abierto: boolean;
  onAlternar: (abierto: boolean) => void;
  predeterminados: PredeterminadosApi;
  difiere: boolean;
  onRestablecer: () => void;
  puedeGuardar: boolean;
  onGuardar: () => void;
}) {
  const { ref: refResumen, fallo } = useFocoAlFallar();
  const [locales, setLocales] = useState<Locales>({});
  const todos: ErroresCalculo = combinarErrores(errores, locales);
  const items = itemsResumen(todos, CAMPOS);

  const cambiar = (c: CambiosCalculo, modo: "push" | "replace") => {
    const e = validar(c);
    if (hayErrores(e)) fallo(combinarErrores(e, locales), CAMPOS);
    onCambiar(c, modo);
  };
  // Borra la clave: dejarla en `undefined` pisaba el error de la URL y dejaba «Guardar» deshabilitado para siempre (QA 3).
  const soltarLocal = (campo: "objetivo" | "reposicion") => setLocales((l) => sinError(l, campo));
  const confirmarDecimal = (campo: "objetivo" | "reposicion", texto: string) => {
    const r = leerCampoDecimal(texto, campo);
    if ("error" in r) {
      setLocales((l) => ({ ...l, [campo]: r.error }));
      fallo(combinarErrores(errores, locales, { [campo]: r.error }), CAMPOS);
      return;
    }
    soltarLocal(campo);
    if (r.valor !== pedidos[campo]) cambiar({ [campo]: r.valor }, "replace");
  };
  const elegirRapido = (campo: "objetivo" | "reposicion", valor: number) => {
    soltarLocal(campo);
    cambiar({ [campo]: valor }, "push");
  };

  return (
    <details open={abierto} onToggle={(e) => onAlternar(e.currentTarget.open)} className="rounded-lg border border-borde bg-superficie">
      <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11">
        <span className="font-medium text-tinta">Parámetros</span>
        <span className="num text-sm text-tinta-suave">{resumenParametros(pedidos)}</span>
      </summary>
      <div className="space-y-4 border-t border-borde px-4 py-4">
        <ResumenErrores ref={refResumen} items={items} />
        {ultimoValido && <Alert tono="aviso">{ultimoValido}</Alert>}

        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <CampoImi
            campo="objetivo"
            titulo={ETIQUETA_CAMPO.objetivo}
            ayuda={AYUDA_OBJETIVO}
            valor={pedidos.objetivo}
            error={todos.objetivo}
            onRapido={(v) => elegirRapido("objetivo", v)}
            onConfirmar={(t) => confirmarDecimal("objetivo", t)}
          />
          <CampoImi
            campo="reposicion"
            titulo={ETIQUETA_CAMPO.reposicion}
            ayuda={AYUDA_REPOSICION}
            valor={pedidos.reposicion}
            error={todos.reposicion}
            onRapido={(v) => elegirRapido("reposicion", v)}
            onConfirmar={(t) => confirmarDecimal("reposicion", t)}
          />

          <fieldset className="min-w-0">
            <legend className="mb-1 text-sm font-medium text-tinta">Horizonte</legend>
            <div className="flex flex-wrap gap-3">
              <SelectMes id={ID_CAMPO.desde} etiqueta={ETIQUETA_CAMPO.desde} valor={pedidos.ventana.desde} meses={meses} error={todos.desde} onCambiar={(desde) => cambiar({ desde }, "push")} />
              <SelectMes id={ID_CAMPO.hasta} etiqueta={ETIQUETA_CAMPO.hasta} valor={pedidos.ventana.hasta} meses={meses} error={todos.hasta} onCambiar={(hasta) => cambiar({ hasta }, "push")} />
            </div>
          </fieldset>

          <SelectMes
            id={ID_CAMPO.primer_mes}
            etiqueta={ETIQUETA_CAMPO.primer_mes}
            ayuda={<Ayuda titulo={ETIQUETA_CAMPO.primer_mes}>{AYUDA_PRIMER_MES}</Ayuda>}
            valor={pedidos.ventana.primer_mes}
            meses={meses}
            error={todos.primer_mes}
            onCambiar={(primer_mes) => cambiar({ primer_mes }, "push")}
          />

          <fieldset className="min-w-0">
            <legend className="mb-1 text-sm font-medium text-tinta">Base de venta</legend>
            <div className="flex flex-col gap-1">
              {BASES_VENTA.map((b) => (
                <label key={b} className="inline-flex cursor-pointer items-center gap-2 text-sm text-tinta tactil:min-h-11">
                  <input
                    type="radio"
                    name="necesidades-base"
                    value={b}
                    checked={base === b}
                    onChange={() => cambiar({ base: b }, "push")}
                    className="h-4 w-4 accent-marca focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca"
                  />
                  {ETIQUETA_BASE[b]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="pt-6">
            <InterruptorSinOc incluye={incluyeSinOc} onCambiar={(incluye) => onCambiar({ incluyeSinOc: incluye }, "push")} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borde pt-3">
          <p className="text-xs text-tinta-suave">{textoPredeterminados(predeterminados)}</p>
          <div className="flex flex-wrap gap-2">
            {difiere && (
              <Button
                variante="secundario"
                tamano="sm"
                onClick={() => {
                  setLocales({});
                  onRestablecer();
                }}
              >
                Volver a los predeterminados
              </Button>
            )}
            {puedeGuardar && (
              <Button variante="secundario" tamano="sm" onClick={onGuardar} disabled={hayErrores(todos)}>
                Guardar como predeterminados
              </Button>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}

/** «Predeterminados: versión 3 del 16-dic-26 de Ana» (el autor solo llega a quien lo ve, Q2; la semilla no lleva fecha). */
export function textoPredeterminados(p: Pick<PredeterminadosApi, "version" | "created_at" | "usuario_nombre">): string {
  const conFecha = Number(p.created_at.slice(0, 4)) >= 2000;
  return `Predeterminados: versión ${p.version}${conFecha ? ` del ${instantePantalla(p.created_at, false)}` : ""}${p.usuario_nombre ? ` de ${p.usuario_nombre}` : ""}.`;
}

/** IMI objetivo o punto de reposición: los botones rápidos y el campo «Otro», con su mensaje debajo. */
function CampoImi({
  campo,
  titulo,
  ayuda,
  valor,
  error,
  onRapido,
  onConfirmar,
}: {
  campo: "objetivo" | "reposicion";
  titulo: string;
  ayuda: string;
  valor: number;
  error?: string;
  onRapido: (v: number) => void;
  onConfirmar: (texto: string) => void;
}) {
  const id = ID_CAMPO[campo];
  const idError = `${id}-error`;
  const [texto, escribir] = useTextoDiferido(String(valor), onConfirmar, ESPERA_NUMERO_MS);
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 flex items-center gap-1 text-sm font-medium text-tinta">
        {titulo}
        <Ayuda titulo={titulo}>{ayuda}</Ayuda>
      </legend>
      <div className="flex flex-wrap items-center gap-3">
        <Chips etiqueta={`${titulo}: valores rápidos`} items={RAPIDOS[campo].map((v) => ({ id: String(v), label: String(v) }))} activo={String(valor)} onCambiar={(v) => onRapido(Number(v))} />
        <label className="inline-flex items-center gap-2 text-sm text-tinta-suave">
          <span>
            Otro<span className="sr-only"> {titulo.toLowerCase()}</span>
          </span>
          <Input
            id={id}
            value={texto}
            onChange={(e) => escribir(e.target.value)}
            inputMode="decimal"
            autoComplete="off"
            className="num h-8 w-20"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? idError : undefined}
          />
        </label>
      </div>
      {error && (
        <span id={idError} className="mt-1 block max-w-xs text-xs font-medium text-alerta">
          {error}
        </span>
      )}
    </fieldset>
  );
}

/** Un selector de mes con su rótulo (y, si viene, una `Ayuda` al lado) y su mensaje de error. */
function SelectMes({
  id,
  etiqueta,
  ayuda,
  valor,
  meses,
  error,
  onCambiar,
}: {
  id: string;
  etiqueta: string;
  ayuda?: ReactNode;
  valor: Mes;
  meses: readonly Mes[];
  error?: string;
  onCambiar: (m: Mes) => void;
}) {
  const idError = `${id}-error`;
  const fuera = !meses.includes(valor);
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center gap-1">
        <label htmlFor={id} className="text-sm font-medium text-tinta">
          {etiqueta}
        </label>
        {ayuda}
      </div>
      <Select
        id={id}
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
        className="num h-8 w-28"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? idError : undefined}
      >
        {fuera && <option value={valor}>{mesCortoAnio(valor)}</option>}
        {meses.map((m) => (
          <option key={m} value={m}>
            {mesCortoAnio(m)}
          </option>
        ))}
      </Select>
      {error && (
        <span id={idError} className="mt-1 block max-w-xs text-xs font-medium text-alerta">
          {error}
        </span>
      )}
    </div>
  );
}
