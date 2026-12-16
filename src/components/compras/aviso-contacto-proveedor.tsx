"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { traerALaVista } from "@/components/ui/traer-a-la-vista";
import { TEXTO_COMPLETAR_CONTACTO, type TonoContacto } from "./vista-contacto-proveedor";

/** `id` de la caja enfocable del aviso (el texto lleva `id`; la caja, `${id}-caja`). */
export const idCajaAviso = (id: string): string => `${id}-caja`;

/**
 * Lleva el foco al aviso y lo trae a la vista: el clic en un botón bloqueado por la falta de contacto (08k §4.3) no abre su diálogo, explica
 * por qué. No hace nada sin DOM.
 */
export function irAlAvisoContacto(id: string): void {
  if (typeof document === "undefined") return;
  const el = document.getElementById(idCajaAviso(id));
  if (!el) return;
  el.focus({ preventScroll: true });
  traerALaVista(el, { bloque: "center" });
}

/**
 * El aviso de «proveedor sin contacto para compras» (ficha 08k §4.1): el texto (con el nombre del proveedor y lo que pasa mientras falte) con su
 * tono (`alerta` si quien mira tiene la acción bloqueada, `aviso` si no, `info` en una compra exenta) y [Completar contacto], que abre la
 * ficha del proveedor en un diálogo. El TEXTO lleva `id`: los botones bloqueados lo citan con `aria-describedby`. La caja que lo envuelve se
 * enfoca por código (`irAlAvisoContacto`). El botón mide 44 px en pantallas táctiles.
 */
export function AvisoContactoProveedor({
  id,
  tono,
  texto,
  onCompletar,
  className = "",
}: {
  id: string;
  tono: TonoContacto;
  texto: string;
  /** Sin él no hay botón (p. ej. mientras se recarga). */
  onCompletar?: () => void;
  className?: string;
}) {
  return (
    <div id={idCajaAviso(id)} tabIndex={-1} data-aviso-contacto="" className={`rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca ${className}`.trim()}>
      <Alert tono={tono}>
        <span id={id}>{texto}</span>
        {onCompletar && (
          <span className="mt-2 flex">
            <Button variante={tono === "alerta" ? "primario" : "secundario"} tamano="sm" className="tactil:min-h-11" onClick={onCompletar}>
              {TEXTO_COMPLETAR_CONTACTO}
            </Button>
          </span>
        )}
      </Alert>
    </div>
  );
}
