"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { IrA } from "./cuadro-compras";
import { hrefProformas, leerLugarCuadro, LUGAR_CUADRO, type LugarCuadro } from "./vista-proformas";

const lugarGuardado = (): LugarCuadro | null => (typeof window === "undefined" ? null : leerLugarCuadro(window.history.state));

/**
 * Los grupos abiertos del cuadro de Compras por viaje y, al volver atrás desde [Ver líneas], el mismo sitio: grupos, posición y foco (QA de la E1).
 * Se guarda en la entrada del historial de la que se sale, así que sirve también si después se abrió una compra o se recargó, y una visita nueva
 * empieza de cero. El cuadro solo se monta con las compras ya leídas: leer el historial al montar no choca con el HTML del servidor.
 */
export function useLugarCuadro(onIr: IrA) {
  const marco = useRef<HTMLDivElement>(null);
  const [inicial] = useState(lugarGuardado);
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(() => new Set(inicial?.abiertas));

  useLayoutEffect(() => {
    if (inicial === null || !marco.current) return;
    const region = marco.current.querySelector("[role=region]");
    [...marco.current.querySelectorAll("a")].find((a) => a.getAttribute("href") === inicial.href)?.focus({ preventScroll: true });
    const colocar = () => {
      if (region) region.scrollTop = inicial.tabla;
      window.scrollTo({ top: inicial.pagina });
    };
    colocar();
    // Con foco de teclado, el contenedor fijo recoloca la tabla en el cuadro siguiente (`useContenedorFijo`): se vuelve a poner después.
    const cuadro = requestAnimationFrame(colocar);
    return () => cancelAnimationFrame(cuadro);
  }, [inicial]);

  const alternar = (clave: string) =>
    setAbiertas((a) => {
      const n = new Set(a);
      if (!n.delete(clave)) n.add(clave);
      return n;
    });

  const ir: IrA = (destino) => {
    const lugar: LugarCuadro = { abiertas: [...abiertas], pagina: window.scrollY, tabla: marco.current?.querySelector("[role=region]")?.scrollTop ?? 0, href: hrefProformas(destino) };
    window.history.replaceState({ ...(window.history.state as object | null), [LUGAR_CUADRO]: lugar }, "");
    onIr(destino);
  };

  return { marco, abiertas, alternar, ir };
}
