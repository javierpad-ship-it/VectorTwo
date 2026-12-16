"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { destinoDelFoco, itemsResumen, itemsVisibles, type CampoFormulario, type ErroresFormulario, type ItemResumen } from "./errores-formulario";
import { destinoEnfocable } from "./resumen-errores";
import { traerALaVista } from "./traer-a-la-vista";

/**
 * UX 10 · A5 (decisión 498): el foco al fallar la validación de un formulario.
 * - `fallo(errores, campos)` se llama en el camino de la validación fallida (antes del `return`): guarda la **foto** de las claves que fallaron
 *   en ese intento y sube un contador.
 * - Un efecto, tras pintar el resumen, decide adónde va el foco (`destinoDelFoco`): con un solo dato por corregir y un control enfocable, a ese
 *   control; si no, al resumen (`ref`). Y lo trae a la vista.
 * - `visibles(errores, campos)` da lo que se pinta: las claves de la foto que siguen fallando con la validación viva (`itemsVisibles`). Al
 *   corregir un dato, su ítem sale del resumen a la vez que el campo pierde su rojo; el resumen desaparece cuando no queda ninguno.
 * - `reiniciar()` vacía la foto (p. ej. al guardar bien).
 */
export function useFocoAlFallar() {
  const ref = useRef<HTMLDivElement>(null);
  const [foto, setFoto] = useState<readonly string[]>([]);
  const [intentos, setIntentos] = useState(0);
  const items = useRef<ItemResumen[]>([]);

  const fallo = useCallback((errores: ErroresFormulario, campos: readonly CampoFormulario[]) => {
    const lista = itemsResumen(errores, campos);
    items.current = lista;
    setFoto(lista.map((i) => i.clave));
    setIntentos((n) => n + 1);
  }, []);

  const reiniciar = useCallback(() => {
    items.current = [];
    setFoto([]);
  }, []);

  useEffect(() => {
    if (intentos === 0) return;
    const destino = destinoDelFoco(items.current, destinoEnfocable);
    const el = destino === "resumen" ? ref.current : document.getElementById(destino);
    if (!el) return;
    el.focus({ preventScroll: true });
    traerALaVista(el, { bloque: "center" });
  }, [intentos]);

  const visibles = useCallback((errores: ErroresFormulario, campos: readonly CampoFormulario[]) => itemsVisibles(foto, itemsResumen(errores, campos)), [foto]);

  return { ref, foto, fallo, visibles, reiniciar };
}
