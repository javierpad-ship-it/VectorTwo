"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Marca del estado de la entrada «centinela» del historial (la que absorbe el primer Atrás mientras hay cambios sin guardar). */
const MARCA = "v2_guardia_salida";

/** Lo que se mira de un clic sobre un enlace para decidir si sale de la pantalla. */
export type ClicEnlace = { href: string | null; target: string | null; descarga: boolean; boton: number; modificadores: boolean; yaCancelado: boolean };

/**
 * El destino interno (`/ruta?consulta#hash`) de un clic que hay que frenar, o `null` si no sale de la pantalla: otra pestaña, una descarga,
 * con teclas modificadoras o botón no principal, otro origen, un `mailto:`, un enlace solo de ancla o la misma URL. Pura: la prueban los tests.
 */
export function destinoInterceptable(c: ClicEnlace, actual: string): string | null {
  if (c.yaCancelado || c.href === null || c.boton !== 0 || c.modificadores || c.descarga) return null;
  if (c.target !== null && c.target !== "" && c.target !== "_self") return null;
  let destino: URL;
  let aqui: URL;
  try {
    aqui = new URL(actual);
    destino = new URL(c.href, aqui);
  } catch {
    return null;
  }
  if (destino.origin !== aqui.origin || (destino.protocol !== "http:" && destino.protocol !== "https:")) return null;
  if (destino.pathname === aqui.pathname && destino.search === aqui.search) return null;
  return `${destino.pathname}${destino.search}${destino.hash}`;
}

export type PedidoSalida = { tipo: "atras" } | { tipo: "enlace"; href: string };

/**
 * Pide confirmación antes de salir de una pantalla con cambios sin guardar (ficha 08g §4.1), por los tres caminos:
 *  - **cerrar o recargar la pestaña**: `beforeunload` (el navegador muestra su propio aviso);
 *  - **Atrás del navegador**: mientras haya cambios se agrega una entrada «centinela» con la MISMA URL; el primer Atrás la consume sin salir
 *    (el router de Next solo «restaura» la misma URL) y deja `pedido = { tipo: "atras" }`. «Seguir editando» la repone; «Salir sin guardar»
 *    retrocede una vez más;
 *  - **enlaces internos** (el menú, cualquier `<a>` de la app): un clic en fase de captura en `window`, antes que el de `next/link`, se frena
 *    y deja `pedido = { tipo: "enlace", href }`; confirmar vuelve a pulsar ese mismo enlace con la guardia apagada (así navega `next/link` con
 *    su precarga, sin depender de `useRouter`), o carga la URL si el enlace ya no está en la página.
 * Next 16 no trae un bloqueo de navegación del App Router (solo `onNavigate` por cada `<Link>`, que obligaría a tocar el menú): por eso se
 * hace con eventos del navegador. Antes de navegar por el propio código (guardar, «Volver»), `retirar()` quita la centinela para que el
 * historial quede como si no hubiera existido.
 */
export function useGuardiaSalida(hayCambios: boolean) {
  const [pedido, setPedido] = useState<PedidoSalida | null>(null);
  const centinela = useRef(false);
  const ignorar = useRef<(() => void) | null>(null);
  const cambios = useRef(hayCambios);
  /** El enlace frenado (para volver a pulsarlo al confirmar) y el permiso de dejar pasar ese segundo clic. */
  const enlace = useRef<HTMLAnchorElement | null>(null);
  const dejarPasar = useRef(false);

  useEffect(() => {
    cambios.current = hayCambios;
  }, [hayCambios]);

  const ponerCentinela = useCallback(() => {
    if (centinela.current) return;
    window.history.pushState({ [MARCA]: true }, "", window.location.href);
    centinela.current = true;
  }, []);

  // Con el primer cambio, la centinela (no es setState: escribe el historial del navegador).
  useEffect(() => {
    if (hayCambios) ponerCentinela();
  }, [hayCambios, ponerCentinela]);

  // Cerrar la pestaña o recargar.
  useEffect(() => {
    if (!hayCambios) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [hayCambios]);

  // Atrás del navegador.
  useEffect(() => {
    const alVolver = () => {
      const fin = ignorar.current;
      if (fin) {
        ignorar.current = null;
        fin();
        return;
      }
      if (!centinela.current) return;
      const estado = window.history.state as Record<string, unknown> | null;
      if (estado?.[MARCA] === true) return; // «Adelante» de vuelta a la centinela: nada que hacer.
      centinela.current = false;
      if (cambios.current) setPedido({ tipo: "atras" });
      else window.history.back(); // Ya no hay cambios: el Atrás que consumió la centinela sigue su camino.
    };
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, []);

  // Enlaces internos (fase de captura en `window`: llega antes que el manejador de `next/link`).
  useEffect(() => {
    if (!hayCambios) return;
    const alClic = (e: MouseEvent) => {
      if (dejarPasar.current) {
        dejarPasar.current = false;
        return;
      }
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(a instanceof HTMLAnchorElement)) return;
      const destino = destinoInterceptable(
        { href: a.getAttribute("href"), target: a.getAttribute("target"), descarga: a.hasAttribute("download"), boton: e.button, modificadores: e.metaKey || e.ctrlKey || e.shiftKey || e.altKey, yaCancelado: e.defaultPrevented },
        window.location.href,
      );
      if (destino === null) return;
      e.preventDefault();
      e.stopPropagation();
      enlace.current = a;
      setPedido({ tipo: "enlace", href: destino });
    };
    window.addEventListener("click", alClic, true);
    return () => window.removeEventListener("click", alClic, true);
  }, [hayCambios]);

  /** Retrocede una entrada sin que la guardia lo tome como un intento de salir; resuelve al llegar (o a los 600 ms si el navegador no avisa). */
  const retroceder = useCallback(
    () =>
      new Promise<void>((resolver) => {
        const t = setTimeout(() => {
          ignorar.current = null;
          resolver();
        }, 600);
        ignorar.current = () => {
          clearTimeout(t);
          resolver();
        };
        window.history.back();
      }),
    [],
  );

  /** Quita la centinela (si sigue arriba) antes de que el propio código navegue: guardar, «Volver», confirmar un enlace. */
  const retirar = useCallback(async () => {
    if (!centinela.current) return;
    centinela.current = false;
    const estado = window.history.state as Record<string, unknown> | null;
    if (estado?.[MARCA] === true) await retroceder();
  }, [retroceder]);

  /** «Seguir editando»: cierra el aviso y, si venía del Atrás, repone la centinela. */
  const seguir = useCallback(() => {
    const p = pedido;
    setPedido(null);
    if (p?.tipo === "atras") ponerCentinela();
  }, [pedido, ponerCentinela]);

  /** «Salir sin guardar»: completa la salida que se había frenado. */
  const salir = useCallback(async () => {
    const p = pedido;
    setPedido(null);
    if (p?.tipo === "atras") {
      await retroceder();
    } else if (p?.tipo === "enlace") {
      await retirar();
      const a = enlace.current;
      enlace.current = null;
      if (a && a.isConnected) {
        dejarPasar.current = true;
        a.click();
      } else {
        window.location.assign(p.href);
      }
    }
  }, [pedido, retroceder, retirar]);

  return { pedido, seguir, salir, retirar };
}
