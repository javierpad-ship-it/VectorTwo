"use client";

import { useEffect, useId, useState, type MouseEvent, type Ref } from "react";
import { tituloResumen, type ItemResumen } from "./errores-formulario";
import { traerALaVista } from "./traer-a-la-vista";

/** ¿Existe el control en la página y se puede enfocar (no `disabled`)? Sin DOM, sí (el render del servidor pinta los enlaces). */
export function destinoEnfocable(id: string): boolean {
  if (typeof document === "undefined") return true;
  const el = document.getElementById(id) as (HTMLElement & { disabled?: boolean }) | null;
  return el !== null && el.disabled !== true && el.getAttribute("aria-disabled") !== "true";
}

/** Lleva el foco al control y lo trae a la vista, sin escribir `#` en la URL (decisión 459). */
export function irAlCampo(e: MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault();
  const el = document.getElementById(id);
  if (!el) return;
  el.focus({ preventScroll: true });
  traerALaVista(el, { bloque: "center" });
}

/**
 * UX 10 · A5 (decisión 498): el resumen de los datos por corregir de un formulario, con el estilo del `Alert` de tono `alerta`. Es un grupo con
 * nombre (`role="group"` + `aria-labelledby` al título) que se enfoca por código (`tabIndex={-1}`); **no** lleva `role="alert"`: el foco es lo
 * que lo anuncia, y una región viva más el foco lo leería dos veces. Cada ítem con destino es un enlace al control; los destinos que no están
 * en la página o están deshabilitados se pintan como texto (se comprueba después de cada render). Sin ítems no pinta nada.
 */
export function ResumenErrores({ items, ref, className = "" }: { items: readonly ItemResumen[]; ref?: Ref<HTMLDivElement>; className?: string }) {
  const idTitulo = useId();
  // Destinos que NO se pueden enfocar ahora (texto sin enlace). Una cadena, para que medir dos veces lo mismo no vuelva a pintar.
  const [ausentes, setAusentes] = useState("");
  useEffect(() => {
    const medida = items
      .map((i) => i.destino)
      .filter((d): d is string => d !== null && !destinoEnfocable(d))
      .join(" ");
    // Fuera del cuerpo del efecto (reglas de hooks de React 19): se aplica en el cuadro siguiente.
    const id = requestAnimationFrame(() => setAusentes(medida));
    return () => cancelAnimationFrame(id);
  });
  if (items.length === 0) return null;
  const sinEnlace = new Set(ausentes.split(" ").filter(Boolean));
  return (
    <div ref={ref} role="group" tabIndex={-1} aria-labelledby={idTitulo} className={`rounded-md border border-alerta/30 bg-alerta-suave px-3 py-2 text-sm text-alerta outline-none ${className}`.trim()}>
      <p id={idTitulo} className="font-semibold">
        {tituloResumen(items.length)}
      </p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {items.map((i) => {
          return (
            <li key={i.clave}>
              {i.destino && !sinEnlace.has(i.destino) ? (
                <a
                  href={`#${i.destino}`}
                  onClick={(e) => irAlCampo(e, i.destino ?? "")}
                  className="font-medium underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-alerta"
                >
                  {i.etiqueta || i.mensaje}
                </a>
              ) : (
                <span className="font-medium">{i.etiqueta || i.mensaje}</span>
              )}
              {i.etiqueta && <span>: {i.mensaje}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
