"use client";

import { useSearchParams } from "next/navigation";
import { consultaCon, normalizarOpcion, planCambioPestana, type CambiosUrl } from "./parametros-url";

/**
 * UX 6 (§3.5.1, decisión 459): pestañas y focos en la URL. **Lee** con `useSearchParams` y **escribe** con `window.history.pushState` /
 * `replaceState`, que Next integra con el router sin pedir nada al servidor (como Intercompany y Precios objetivo). Nunca `router.push`.
 * Quien lo use va dentro de un `<Suspense>` (lo pide `useSearchParams`).
 */

/** La búsqueda vigente del navegador, sin `?`. */
const busquedaActual = () => window.location.search.slice(1);

/** Escribe la búsqueda `consulta` (sin `?`) en la URL, conservando la ruta y el `#`. */
function escribir(consulta: string, modo: "push" | "replace"): void {
  const url = `${window.location.pathname}${consulta === "" ? "" : `?${consulta}`}${window.location.hash}`;
  if (modo === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

export function useParametrosUrl(): {
  valor: (clave: string) => string | null;
  cambiar: (cambios: CambiosUrl, modo: "push" | "replace", porDefecto?: Record<string, string>) => void;
} {
  const params = useSearchParams();
  return {
    valor: (clave) => params.get(clave),
    cambiar: (cambios, modo, porDefecto) => {
      const actual = busquedaActual();
      const consulta = consultaCon(actual, cambios, porDefecto);
      if (consulta !== consultaCon(actual, {})) escribir(consulta, modo);
    },
  };
}

/**
 * La pestaña de la URL (`?pestana=`), normalizada por rol con `visibles` sin reescribir la URL, y cómo cambiarla: otra pestaña hace `push`
 * y borra los parámetros `propios` de las demás; la misma con `extra` (un foco), `replace`. La por defecto no se escribe.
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
  return {
    pestana,
    cambiarPestana: (destino, extra) => {
      const plan = planCambioPestana({ actual: busquedaActual(), destino, porDefecto, propios, extra, vigente: pestana });
      if (plan.modo !== null) escribir(plan.consulta, plan.modo);
    },
  };
}
