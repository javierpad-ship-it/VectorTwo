"use client";

import { useEffect, useId, useRef, type FocusEvent } from "react";
import { clasesControl } from "./form";
import { accionTeclaSelect, debeCerrarAlSalirFoco, FOCO_TRAS_LIMPIAR, type DestinoFocoSelect, type PosicionFocoSelect } from "./teclado";

export type OpcionSelectMultiple = { id: string; nombre: string; title?: string };

/** Mueve el foco al resumen o a la opción de ese índice. */
function enfocarDestino(destino: DestinoFocoSelect, resumen: HTMLElement | null, opciones: readonly HTMLElement[]) {
  if (destino === "resumen") resumen?.focus();
  else opciones[destino]?.focus();
}

/**
 * Selector de varias opciones con el aspecto de un `Select` (para ir en una grilla de filtros junto a los `Select` de un solo valor): el
 * botón resume lo elegido («Todos», «Borrador, Confirmada» o «3 elegidos») y abre una lista de casillas. Controlado desde fuera; sin nada
 * elegido equivale a «todos». Cierra al pulsar fuera, con Escape (y el foco vuelve al resumen) o cuando el foco pasa a otro control fuera
 * (no cuando queda en el cuerpo de la página, por Safari: `debeCerrarAlSalirFoco`). Lleva su propia etiqueta (no va dentro de `Field`: un
 * `<label>` que envuelve casillas las marcaría al pulsar el resumen). Hermano de `ChipsMultiples`, que muestra todas las opciones a la vista.
 *
 * Teclado (UX 5, decisión 444; `accionTeclaSelect`): en el resumen, ↓ abre y da la primera casilla y ↑ abre y da la última opción; dentro,
 * ↓ y ↑ recorren sin dar la vuelta e Inicio y Fin van a la primera y la última. «Limpiar selección» cuenta como la última opción y, al
 * pulsarla, devuelve el foco al resumen. Las casillas siguen siendo nativas (Espacio marca) y paradas del tabulador.
 */
export function SelectMultiple({
  label,
  opciones,
  valor,
  onCambiar,
  textoTodos = "Todos",
  textoElegidos = (n: number) => `${n} elegidos`,
  className = "",
}: {
  label: string;
  opciones: readonly OpcionSelectMultiple[];
  valor: readonly string[];
  onCambiar: (ids: string[]) => void;
  /** Lo que dice el resumen sin nada elegido. */
  textoTodos?: string;
  /** Resumen con más de dos elegidos. */
  textoElegidos?: (n: number) => string;
  className?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLDetailsElement>(null);
  const refResumen = useRef<HTMLElement>(null);

  useEffect(() => {
    /** Casillas y «Limpiar selección», en orden: las opciones que recorren las flechas. */
    const opcionesDe = (d: HTMLDetailsElement) => Array.from(d.querySelectorAll<HTMLElement>("[data-opcion-select]"));
    const cerrarFuera = (e: PointerEvent) => {
      const d = ref.current;
      if (d?.open && e.target instanceof Node && !d.contains(e.target)) d.open = false;
    };
    const alPulsarTecla = (e: KeyboardEvent) => {
      const d = ref.current;
      if (!d) return;
      const opciones = opcionesDe(d);
      const activo = document.activeElement;
      const indice = opciones.findIndex((o) => o === activo);
      const donde: PosicionFocoSelect = activo !== null && activo === refResumen.current ? "resumen" : indice >= 0 ? indice : "fuera";
      const accion = accionTeclaSelect(e, { donde, total: opciones.length, abierta: d.open });
      if (!accion) return;
      e.preventDefault();
      if (accion.tipo === "abrir") d.open = true;
      if (accion.tipo === "cerrar") d.open = false;
      // Las opciones están en el DOM aunque la lista esté cerrada; se enfocan después de abrirla.
      enfocarDestino(accion.foco, refResumen.current, opciones);
    };
    document.addEventListener("pointerdown", cerrarFuera);
    document.addEventListener("keydown", alPulsarTecla);
    return () => {
      document.removeEventListener("pointerdown", cerrarFuera);
      document.removeEventListener("keydown", alPulsarTecla);
    };
  }, []);

  /** `focusout` del `<details>`: cierra solo si el foco pasa a otro control fuera (`relatedTarget` no nulo y fuera). */
  const alSalirFoco = (e: FocusEvent<HTMLDetailsElement>) => {
    const d = ref.current;
    if (d?.open && debeCerrarAlSalirFoco(e.relatedTarget, (n) => d.contains(n))) d.open = false;
  };

  const elegidas = opciones.filter((o) => valor.includes(o.id));
  const resumen = elegidas.length === 0 ? textoTodos : elegidas.length <= 2 ? elegidas.map((o) => o.nombre).join(", ") : textoElegidos(elegidas.length);
  const idEtiqueta = `${id}-etiqueta`;
  const idResumen = `${id}-resumen`;

  return (
    <div className={`block ${className}`}>
      <span id={idEtiqueta} className="mb-1 block text-sm font-medium text-tinta">
        {label}
      </span>
      <details ref={ref} onBlur={alSalirFoco} className="relative">
        <summary
          ref={refResumen}
          aria-labelledby={`${idEtiqueta} ${idResumen}`}
          className={clasesControl("flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden")}
        >
          <span id={idResumen} className={`truncate ${elegidas.length === 0 ? "text-tinta-suave" : ""}`}>
            {resumen}
          </span>
          <span aria-hidden className="text-xs text-tinta-suave">
            ▾
          </span>
        </summary>
        <div role="group" aria-labelledby={idEtiqueta} className="absolute left-0 z-30 mt-1 max-h-72 w-full min-w-48 overflow-y-auto rounded-md border border-borde bg-superficie p-1 shadow-lg">
          {opciones.map((o) => (
            <label key={o.id} title={o.title} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-tinta hover:bg-neutro-suave">
              <input
                type="checkbox"
                data-opcion-select=""
                checked={valor.includes(o.id)}
                onChange={(e) => onCambiar(e.target.checked ? [...valor, o.id] : valor.filter((v) => v !== o.id))}
                className="h-4 w-4 rounded border-borde accent-marca"
              />
              {o.nombre}
            </label>
          ))}
          {valor.length > 0 && (
            <button
              type="button"
              data-opcion-select=""
              onClick={() => {
                onCambiar([]);
                enfocarDestino(FOCO_TRAS_LIMPIAR, refResumen.current, []);
              }}
              className="mt-1 w-full rounded border-t border-borde px-2 py-1.5 text-left text-xs font-medium text-marca-oscura hover:bg-neutro-suave"
            >
              Limpiar selección ({textoTodos.toLowerCase()})
            </button>
          )}
        </div>
      </details>
    </div>
  );
}
