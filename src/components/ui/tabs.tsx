"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { indiceConParada, siguienteIndice, teclaNavegacion } from "./teclado";

export type TabItem<T extends string> = {
  id: T;
  label: ReactNode;
  disabled?: boolean;
};

/** `id` de la pestaña `id` de una barra con `idBase` (el que cita `TabPanel` en `aria-labelledby`). */
export const idPestana = (idBase: string, id: string) => `${idBase}-tab-${id}`;
/** `id` del panel de una barra con `idBase` (el que cita la pestaña activa en `aria-controls`). */
export const idPanel = (idBase: string) => `${idBase}-panel`;

/**
 * Pestañas controladas desde fuera, con el patrón WAI-ARIA «Tabs» de **activación manual** (decisión 443): → y ← mueven el foco a la
 * siguiente o la anterior habilitada (cíclico), Inicio y Fin a la primera y la última, y Enter o Espacio la abren (el clic nativo del botón).
 * Con Alt, Ctrl o Meta no se captura nada. Una sola parada del tabulador: la activa (o, si está deshabilitada o no existe, la primera
 * habilitada). Solo pinta la barra; el contenido lo decide quien la usa según `activa`.
 *
 * Con `idBase`, cada pestaña lleva `id` `{idBase}-tab-{id}` y la activa `aria-controls` hacia `{idBase}-panel`, que es el `TabPanel` que
 * envuelve el contenido (con la misma `activa`, ya normalizada). Sin `idBase`, los ids salen de `useId` y no hay `aria-controls`.
 * `etiqueta` es el nombre de la barra (`aria-label`) y es obligatoria.
 */
export function Tabs<T extends string>({
  items,
  activa,
  onCambiar,
  idBase,
  etiqueta,
  className = "",
}: {
  items: TabItem<T>[];
  activa: T;
  onCambiar: (id: T) => void;
  /** Base de los ids de las pestañas y del panel; con ella la activa apunta a su `TabPanel`. */
  idBase?: string;
  /** Nombre de la barra para el lector de pantalla (`aria-label`). Obligatorio: toda barra lleva nombre (UX 5, decisión 443). */
  etiqueta: string;
  className?: string;
}) {
  const idAuto = useId();
  const base = idBase ?? idAuto;
  const barra = useRef<HTMLDivElement>(null);
  const parada = indiceConParada(items, activa);

  const alPulsarTecla = (e: KeyboardEvent<HTMLDivElement>) => {
    const tecla = teclaNavegacion(e, "horizontal");
    if (!tecla) return;
    const botones = Array.from(barra.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
    const actual = botones.findIndex((b) => b === e.target);
    if (actual < 0) return;
    const destino = siguienteIndice(items.length, actual, tecla, { deshabilitados: items.map((t) => !!t.disabled), ciclico: true });
    if (destino === null) return;
    e.preventDefault();
    botones[destino]?.focus();
  };

  return (
    <div ref={barra} role="tablist" aria-label={etiqueta} onKeyDown={alPulsarTecla} className={`flex gap-1 overflow-x-auto overflow-y-hidden border-b border-borde ${className}`}>
      {items.map((t, i) => {
        const seleccionada = t.id === activa;
        return (
          <button
            key={t.id}
            id={idPestana(base, t.id)}
            type="button"
            role="tab"
            aria-selected={seleccionada}
            aria-controls={idBase !== undefined && seleccionada ? idPanel(idBase) : undefined}
            tabIndex={i === parada ? 0 : -1}
            disabled={t.disabled}
            onClick={() => onCambiar(t.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marca disabled:cursor-not-allowed disabled:opacity-50 tactil:min-h-11 ${
              seleccionada
                ? "border-marca text-marca-oscura"
                : "border-transparent text-tinta-suave hover:border-borde hover:text-tinta"
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Panel de la pestaña activa de una barra `Tabs` con el mismo `idBase`: `role="tabpanel"`, `id` `{idBase}-panel` y nombre tomado de la
 * pestaña activa. Recibe la **misma** `activa` que `Tabs`, ya normalizada (si no, `aria-labelledby` apuntaría a un `id` que no existe). Sin
 * `tabIndex`: los paneles de la app empiezan con algo enfocable.
 */
export function TabPanel({ idBase, activa, children, className }: { idBase: string; activa: string; children?: ReactNode; className?: string }) {
  return (
    <div role="tabpanel" id={idPanel(idBase)} aria-labelledby={idPestana(idBase, activa)} className={className}>
      {children}
    </div>
  );
}
