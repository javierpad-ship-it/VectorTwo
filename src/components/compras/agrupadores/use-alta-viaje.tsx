"use client";

import { Children, cloneElement, isValidElement, useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import type { AsignableApi, ViajeApi } from "@/lib/compras/agrupadores/tipos-api";
import { ModalViaje } from "./modal-viaje";

/** Lo que dice el botón «Nuevo viaje» al pasar el ratón. */
export const TITULO_NUEVO_VIAJE = "Crea el viaje sin salir de aquí; al guardarlo queda elegido";

/**
 * «Nuevo viaje» junto a un selector de viaje (pedido de Javier del 2026-12-11): abre el formulario de Viajes y embarques (`ModalViaje`) encima
 * del formulario de fondo y, al guardarlo, `onCreado` deja el viaje elegido. Los creados quedan en `creados` para que el selector los muestre
 * aunque el padre todavía no haya releído (mézclalos con `conViajesCreados`); después se llama a `onRecargar`.
 *
 * Quien lo usa pinta `modal` como HERMANO de su formulario, no dentro: `ModalViaje` trae su propio `<form>` y no puede quedar anidado en
 * otro. El `<dialog>` nativo abierto después va encima, y al cerrarse el foco vuelve al botón «Nuevo viaje». Lo escrito en el formulario de
 * fondo no se pierde: ese componente sigue montado.
 */
export function useAltaViaje({
  asignables,
  perfilId,
  codigosExistentes,
  onCreado,
  onRecargar,
}: {
  asignables: readonly AsignableApi[];
  /** Quien abre el formulario: si es asignable, es el responsable propuesto. */
  perfilId: string;
  /** Códigos de viaje ya usados, para proponer el siguiente. */
  codigosExistentes: readonly string[];
  /** El viaje recién creado: quien lo usa lo deja elegido en su selector. */
  onCreado: (v: ViajeApi) => void;
  onRecargar?: () => void | Promise<void>;
}): { abrir: () => void; creados: readonly ViajeApi[]; aviso: string | null; modal: ReactNode } {
  const [abierto, setAbierto] = useState(false);
  const [creados, setCreados] = useState<ViajeApi[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);

  async function guardado(v: ViajeApi) {
    setAbierto(false);
    setCreados((c) => [...c.filter((x) => x.id !== v.id), v]);
    setAviso(`Viaje ${v.codigo} creado y elegido.`);
    onCreado(v);
    // Que el resto de la pantalla (otros selectores, la barra del viaje activo) también lo vea.
    await onRecargar?.();
  }

  const modal = abierto ? (
    <ModalViaje
      viaje={null}
      asignables={asignables}
      perfilId={perfilId}
      codigosExistentes={[...new Set([...codigosExistentes, ...creados.map((v) => v.codigo)])]}
      onCerrar={() => setAbierto(false)}
      onRecargar={onRecargar}
      onGuardado={(v) => guardado(v)}
    />
  ) : null;

  return {
    abrir: () => {
      setAviso(null);
      setAbierto(true);
    },
    creados,
    aviso,
    modal,
  };
}

/**
 * El campo de viaje con «Nuevo viaje» al lado: `children` es el `<Select>`. La pista va debajo de la fila (no dentro del `Field`, para que el
 * botón quede alineado con el selector) y, tras crear uno, la reemplaza el aviso «Viaje … creado y elegido.». Con `error` (UX 10 · QA H4), el
 * mensaje en rojo ocupa ese mismo lugar y el `<Select>` gana `aria-invalid`; sea cual sea el texto del pie, el `<Select>` lo enlaza por
 * `aria-describedby`.
 */
export function CampoViajeConAlta({
  label,
  hint,
  aviso,
  error,
  onNuevo,
  deshabilitarNuevo = false,
  claseBoton = "",
  className = "",
  children,
}: {
  label: string;
  hint?: string;
  aviso: string | null;
  /** Mensaje de validación del viaje: se pinta bajo la fila, en lugar del aviso y la pista. */
  error?: string;
  onNuevo: () => void;
  deshabilitarNuevo?: boolean;
  /** Clases extra del botón (p. ej. el alto de los controles del formulario). */
  claseBoton?: string;
  className?: string;
  children: ReactNode;
}) {
  const idPie = useId();
  const hayPie = Boolean(error || aviso || hint);
  const control = hayPie
    ? Children.map(children, (h) => {
        if (!isValidElement<{ "aria-describedby"?: string; "aria-invalid"?: boolean | "true" | "false" }>(h)) return h;
        return cloneElement(h, {
          "aria-describedby": [h.props["aria-describedby"], idPie].filter(Boolean).join(" "),
          ...(error ? { "aria-invalid": h.props["aria-invalid"] ?? true } : {}),
        });
      })
    : children;
  return (
    <div className={className}>
      <div className="flex items-end gap-2">
        <Field label={label} className="min-w-0 flex-1">
          {control}
        </Field>
        <Button variante="secundario" onClick={onNuevo} disabled={deshabilitarNuevo} className={`shrink-0 ${claseBoton}`} title={TITULO_NUEVO_VIAJE}>
          Nuevo viaje
        </Button>
      </div>
      {error ? (
        <p id={idPie} className="mt-1 text-xs font-medium text-alerta">
          {error}
        </p>
      ) : aviso ? (
        <p id={idPie} role="status" className="mt-1 text-xs text-exito">
          {aviso}
        </p>
      ) : (
        hint && (
          <p id={idPie} className="mt-1 text-xs text-tinta-suave">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
