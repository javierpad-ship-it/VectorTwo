"use client";

import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { consultaCon, normalizarOpcion, planCambioPestana, type CambiosUrl } from "./parametros-url";

/**
 * UX 6 (§3.5.1, decisión 459): pestañas y focos en la URL. **Lee** con `useSearchParams` y **escribe** con `window.history.pushState` /
 * `replaceState`, que Next integra con el router sin pedir nada al servidor (como Intercompany y Precios objetivo). Nunca `router.push`.
 * Quien lo use va dentro de un `<Suspense>` (lo pide `useSearchParams`).
 */

/** La búsqueda vigente del navegador, sin `?`. */
const busquedaActual = () => window.location.search.slice(1);

/** Escribe la búsqueda `consulta` (sin `?`) en la URL, conservando la ruta y el `#` (o con el `hash` dado, `#…` incluido). */
function escribir(consulta: string, modo: "push" | "replace", hash: string = window.location.hash): void {
  const url = `${window.location.pathname}${consulta === "" ? "" : `?${consulta}`}${hash}`;
  if (modo === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

/**
 * Aplica `cambios` a la búsqueda vigente del navegador y la escribe con la History API (sin router ni viaje al servidor). No es un gancho: la usa
 * `cambiar` de `useParametrosUrl` y quien escribe fuera del `<Suspense>` de la página (UX 9 §4.5, «Ver cobertura», que además fija el `ancla`,
 * con o sin `#`). No escribe nada si ni la búsqueda ni el ancla cambian.
 */
export function escribirParametros(cambios: CambiosUrl, modo: "push" | "replace", opciones: { ancla?: string; porDefecto?: Record<string, string> } = {}): void {
  const actual = busquedaActual();
  const consulta = consultaCon(actual, cambios, opciones.porDefecto);
  const hash = opciones.ancla === undefined ? window.location.hash : opciones.ancla === "" ? "" : `#${opciones.ancla.replace(/^#/, "")}`;
  if (consulta !== consultaCon(actual, {}) || hash !== window.location.hash) escribir(consulta, modo, hash);
}

export function useParametrosUrl(): {
  valor: (clave: string) => string | null;
  cambiar: (cambios: CambiosUrl, modo: "push" | "replace", porDefecto?: Record<string, string>) => void;
} {
  // Fuera del router de Next (p. ej. una prueba que pinta el panel suelto) no hay contexto y llega `null`: se lee como una URL vacía.
  const params = useSearchParams() as URLSearchParams | null;
  const valor = useCallback((clave: string) => params?.get(clave) ?? null, [params]);
  // Estable: lee la búsqueda del navegador en el momento de escribir, no la del último pintado.
  const cambiar = useCallback((cambios: CambiosUrl, modo: "push" | "replace", porDefecto?: Record<string, string>) => {
    escribirParametros(cambios, modo, { porDefecto });
  }, []);
  return { valor, cambiar };
}

/**
 * La pestaña de la URL (`?pestana=`), normalizada por rol con `visibles` sin reescribir la URL, y cómo cambiarla: otra pestaña hace `push`
 * y borra los parámetros `propios` de las demás; la misma con `extra` (un foco), `replace`. La por defecto no se escribe. `cambiarPestana`
 * es estable (se puede pasar a un componente con `memo`): lee las opciones vigentes y la URL del navegador al llamarse.
 */
export function usePestanaUrl<T extends string>({
  visibles,
  porDefecto,
  propios,
}: {
  visibles: readonly T[];
  porDefecto: T;
  propios?: Partial<Record<T, readonly string[]>>;
}): { pestana: T; cambiarPestana: (p: T, extra?: Record<string, string | null>) => void } {
  const { valor } = useParametrosUrl();
  const pestana = normalizarOpcion(valor("pestana"), visibles, porDefecto);
  const opciones = useRef({ visibles, porDefecto, propios });
  useEffect(() => {
    opciones.current = { visibles, porDefecto, propios };
  });
  const cambiarPestana = useCallback((destino: T, extra?: Record<string, string | null>) => {
    const { visibles, porDefecto, propios } = opciones.current;
    const actual = busquedaActual();
    const vigente = normalizarOpcion(new URLSearchParams(actual).get("pestana"), visibles, porDefecto);
    const plan = planCambioPestana({ actual, destino, porDefecto, propios, extra, vigente });
    if (plan.modo !== null) escribir(plan.consulta, plan.modo);
  }, []);
  return { pestana, cambiarPestana };
}
