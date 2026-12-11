"use client";

import { useCallback, useEffect, useRef, type FocusEvent, type RefObject } from "react";

/**
 * Foco no tapado en el contenedor fijo (UX 5, ficha `docs/modulos/ux4-kit-y-accesibilidad.md` §3.1.1, decisión 440 *(QA)*). Complemento
 * cliente de `tabla-fija.ts`, que es solo de constantes.
 *
 * Las clases `scroll-p*` que lleva cada contenedor son un valor inicial (lo que vale antes de hidratar): el alto real del encabezado y del
 * pie cambia con los datos (códigos de tienda, columnas de la IA, notas del total). `useContenedorFijo` lo mide y lo escribe en
 * `style.scrollPadding*`, y además desplaza el contenedor al enfocar algo que ya se ve en parte, porque Chromium solo desplaza al enfocar
 * cuando el elemento no se ve nada y entonces el `scroll-padding` no actúa.
 *
 * Las funciones de cálculo son puras (se prueban en Node, sin DOM); el hook solo mide y aplica.
 */

/** Desde dónde quedan fijos el encabezado y el pie (`md:` de `CLASE_ENCABEZADO_FIJO` y `CLASE_PIE_FIJO`; Tailwind 4: 48rem = 768 px). */
export const MEDIA_ENCABEZADO_FIJO = "(min-width: 48rem)";

/** Margen que se suma a cada medida: el contorno del foco (`outline-2` con `outline-offset-2`) sobresale 4 px del elemento. */
export const MARGEN_FOCO_PX = 4;

/** Opciones de `scrollIntoView` al enfocar: el desplazamiento mínimo, que respeta el `scroll-padding` del contenedor. */
export const OPCIONES_DESPLAZAMIENTO_FOCO: ScrollIntoViewOptions = { block: "nearest", inline: "nearest" };

export type MedidasContenedorFijo = {
  /** Si el ancho de la ventana alcanza `MEDIA_ENCABEZADO_FIJO` (encabezado y pie fijos). */
  encabezadoFijo: boolean;
  /** Alto del `<thead>` en px (0 si no hay). */
  altoEncabezado: number;
  /** Alto del `<tfoot>` en px (0 si no hay). */
  altoPie: number;
  /** Ancho de la columna fija a la izquierda en px (0 si no hay). */
  anchoColumnaFija: number;
};

export type PaddingContenedorFijo = { scrollPaddingTop: string; scrollPaddingBottom: string; scrollPaddingLeft: string };

/** Medida a px con el margen del foco; 0, negativa o no finita queda en 0. */
function px(medida: number): string {
  return Number.isFinite(medida) && medida > 0 ? `${Math.ceil(medida) + MARGEN_FOCO_PX}px` : "0px";
}

/**
 * `scroll-padding` del contenedor a partir de lo medido. Arriba y abajo solo con el encabezado fijo (desde 768 px); por debajo quedan en
 * `""`, que borra el estilo en línea y deja la clase `md:` (que ahí no aplica). A la izquierda, a cualquier ancho: la columna queda fija
 * siempre.
 */
export function paddingContenedorFijo(m: MedidasContenedorFijo): PaddingContenedorFijo {
  return {
    scrollPaddingTop: m.encabezadoFijo ? px(m.altoEncabezado) : "",
    scrollPaddingBottom: m.encabezadoFijo ? px(m.altoPie) : "",
    scrollPaddingLeft: px(m.anchoColumnaFija),
  };
}

export type ModoDesplazamientoFoco = "ninguno" | "ambos" | "vertical" | "horizontal" | "quieto";

/**
 * Qué desplazar al enfocar algo dentro del contenedor. Ojo: con `scroll-padding`, Chromium (al tabular o con `focus()`) desplaza la
 * tabla al enfocar algo dentro de una celda `sticky`, porque esa celda siempre queda «dentro» del padding: un botón del encabezado la
 * lleva arriba del todo y un enlace de la columna fija la corre cientos de px a la izquierda. En esos casos el hook repone la posición de
 * antes del salto (la del último evento `scroll`) y corrige solo el eje que no está fijo.
 * - `"ninguno"`: el foco está en el propio contenedor o no es foco visible (un clic con el ratón: desplazar al pulsar haría que el botón
 *   se moviera bajo el puntero y el clic se perdiera).
 * - `"ambos"`: celda normal del cuerpo: `scrollIntoView(OPCIONES_DESPLAZAMIENTO_FOCO)`, que respeta el `scroll-padding`.
 * - `"vertical"`: dentro de la columna fija (se ve siempre en horizontal): se repone la posición horizontal y se corrige solo la vertical.
 * - `"horizontal"`: dentro del encabezado o del pie fijos (se ven siempre en vertical): se repone la vertical y se corrige la horizontal.
 * - `"quieto"`: en la esquina (fija en las dos direcciones): se repone la posición.
 */
export function modoDesplazamientoFoco(o: { esContenedor: boolean; focoVisible: boolean; fijoVertical: boolean; fijoHorizontal: boolean }): ModoDesplazamientoFoco {
  if (o.esContenedor || !o.focoVisible) return "ninguno";
  if (o.fijoVertical && o.fijoHorizontal) return "quieto";
  if (o.fijoVertical) return "horizontal";
  if (o.fijoHorizontal) return "vertical";
  return "ambos";
}

/**
 * Cuánto desplazar en un eje (px, negativo hacia el inicio) para que el elemento quede entre el `scroll-padding` del inicio y el del
 * final de la vista, con el mínimo movimiento (como `"nearest"`). Si no cabe entero, se alinea al inicio.
 */
export function desplazamientoEje(
  elemento: { inicio: number; fin: number },
  vista: { inicio: number; fin: number },
  padding: { inicio: number; fin: number },
): number {
  const desde = vista.inicio + padding.inicio;
  const hasta = vista.fin - padding.fin;
  if (elemento.inicio < desde) return elemento.inicio - desde;
  if (elemento.fin > hasta) return Math.min(elemento.fin - hasta, elemento.inicio - desde);
  return 0;
}

/**
 * Recorrido de Cowork (planner, paso 6): el `<thead>` queda fijo arriba **del contenedor**, no de la ventana. Si la página se desplazó de
 * más (con la rueda fuera de la tabla, o al seguir la rueda con la página al llegar al final de la tabla) y el borde superior del contenedor
 * quedó por encima de la ventana, el encabezado fijo se ve cortado: la fila Compañía (su último renglón) a la vista y los títulos fuera.
 * Al desplazar la tabla **en vertical** por dentro, se devuelve la página lo justo para que el contenedor empiece en el borde de la ventana.
 * Devuelve cuánto desplazar la ventana (px, negativo = hacia arriba) o 0: sin encabezado fijo (por debajo de 768 px), sin cambio vertical
 * dentro de la tabla, o con el contenedor ya entero arriba. Nunca baja la página. QA de 0.33.3: solo corrige un desfase de a lo más el alto
 * del encabezado (`altoEncabezado`); si el contenedor quedó más arriba (la persona está leyendo lo de abajo de la tabla), no salta.
 */
export function ajusteVentanaParaEncabezado(o: { encabezadoFijo: boolean; cambioVertical: boolean; bordeSuperior: number; altoEncabezado: number }): number {
  if (!o.encabezadoFijo || !o.cambioVertical || !Number.isFinite(o.bordeSuperior) || o.bordeSuperior >= 0) return 0;
  if (!Number.isFinite(o.altoEncabezado) || o.altoEncabezado <= 0 || -o.bordeSuperior > o.altoEncabezado) return 0;
  return Math.floor(o.bordeSuperior);
}

/** Recorre de `desde` hasta el contenedor (sin incluirlo) buscando antecesores `sticky`: si los hay en vertical y en horizontal. */
function fijacion(desde: Element, contenedor: Element): { fijoVertical: boolean; fijoHorizontal: boolean } {
  let fijoVertical = false;
  let fijoHorizontal = false;
  for (let n: Element | null = desde; n && n !== contenedor; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.position !== "sticky") continue;
    if (s.top !== "auto" || s.bottom !== "auto") fijoVertical = true;
    if (s.left !== "auto" || s.right !== "auto") fijoHorizontal = true;
  }
  return { fijoVertical, fijoHorizontal };
}

function esFocoVisible(el: Element): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true; // Navegador sin `:focus-visible`: mejor desplazar de más que dejar el foco tapado.
  }
}

/** Ancho de la primera celda del encabezado si es fija a la izquierda (`sticky` con `left`); 0 si no. */
function anchoColumnaFija(tabla: HTMLTableElement | null): number {
  const celda = tabla?.tHead?.rows[0]?.cells[0];
  if (!celda) return 0;
  const s = getComputedStyle(celda);
  return s.position === "sticky" && s.left !== "auto" ? celda.getBoundingClientRect().width : 0;
}

/**
 * Para el contenedor fijo (el `div` con `CLASE_CONTENEDOR_FIJO`): devuelve `ref` y `onFocus`, que se ponen en ese `div`.
 * - Mide con `ResizeObserver` el alto del `<thead>` y del `<tfoot>` y el ancho de la columna fija de la primera `<table>` del contenedor, y
 *   los escribe como `scroll-padding` en línea (arriba y abajo solo desde 768 px).
 * - Al desplazar la tabla en vertical por dentro, si el borde superior del contenedor quedó por encima de la ventana, sube la página lo justo
 *   para que el encabezado fijo se vea entero (`ajusteVentanaParaEncabezado`).
 * - `onFocus` (en React burbujea, como `focusin`) desplaza lo mínimo para que el elemento enfocado no quede bajo el encabezado, el pie o la
 *   columna fijos, y evita el salto de Chromium al enfocar algo dentro de una celda fija (`modoDesplazamientoFoco`).
 * Sin `window` (SSR) no hace nada; sin `ResizeObserver`, mide al montar y al cambiar el tamaño de la ventana.
 */
export function useContenedorFijo<E extends HTMLElement = HTMLDivElement>(): { ref: RefObject<E | null>; onFocus: (e: FocusEvent<E>) => void } {
  const ref = useRef<E | null>(null);
  /**
   * Posición del contenedor en el último evento `scroll`. Al tabular, Chromium desplaza **antes** del evento `focus` (con `focus()`,
   * después); el evento `scroll` de ese salto se despacha recién en el cuadro siguiente, así que aquí queda la posición de antes del salto.
   */
  const posicion = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const contenedor = ref.current;
    if (!contenedor || typeof window === "undefined") return;
    const media = typeof window.matchMedia === "function" ? window.matchMedia(MEDIA_ENCABEZADO_FIJO) : null;
    const observador = typeof ResizeObserver === "function" ? new ResizeObserver(() => medir()) : null;
    // Volver a observar un elemento ya observado dispara otra notificación (y otra medida): se lleva la cuenta para no entrar en bucle.
    const observados = new WeakSet<Element>();
    const observar = (el: Element | null) => {
      if (!el || !observador || observados.has(el)) return;
      observados.add(el);
      observador.observe(el);
    };

    function medir() {
      if (!contenedor) return;
      const tabla = contenedor.querySelector("table");
      const thead = tabla?.tHead ?? null;
      const tfoot = tabla?.tFoot ?? null;
      // Así se suman el pie que aparece después (al llegar las filas) o una tabla nueva.
      observar(tabla);
      observar(thead);
      observar(tfoot);
      const p = paddingContenedorFijo({
        encabezadoFijo: media?.matches ?? true,
        altoEncabezado: thead?.getBoundingClientRect().height ?? 0,
        altoPie: tfoot?.getBoundingClientRect().height ?? 0,
        anchoColumnaFija: anchoColumnaFija(tabla),
      });
      contenedor.style.scrollPaddingTop = p.scrollPaddingTop;
      contenedor.style.scrollPaddingBottom = p.scrollPaddingBottom;
      contenedor.style.scrollPaddingLeft = p.scrollPaddingLeft;
    }

    const guardarPosicion = () => {
      posicion.current = { x: contenedor.scrollLeft, y: contenedor.scrollTop };
    };
    const alDesplazar = () => {
      const cambioVertical = contenedor.scrollTop !== posicion.current.y;
      guardarPosicion();
      const altoEncabezado = contenedor.querySelector("thead")?.getBoundingClientRect().height ?? 0;
      const dy = ajusteVentanaParaEncabezado({ encabezadoFijo: media?.matches ?? true, cambioVertical, bordeSuperior: contenedor.getBoundingClientRect().top, altoEncabezado });
      if (dy !== 0) window.scrollBy({ top: dy, behavior: "instant" });
    };
    guardarPosicion();
    contenedor.addEventListener("scroll", alDesplazar, { passive: true });
    observar(contenedor);
    medir();
    media?.addEventListener?.("change", medir);
    if (!observador) window.addEventListener("resize", medir);
    return () => {
      contenedor.removeEventListener("scroll", alDesplazar);
      observador?.disconnect();
      media?.removeEventListener?.("change", medir);
      if (!observador) window.removeEventListener("resize", medir);
    };
  }, []);

  const onFocus = useCallback((e: FocusEvent<E>) => {
    const contenedor = e.currentTarget;
    const objetivo = e.target;
    // En React, `onFocus` también llega desde un portal: solo cuenta lo que está dentro del contenedor en el DOM.
    if (!(objetivo instanceof HTMLElement) || !contenedor.contains(objetivo)) return;
    const modo = modoDesplazamientoFoco({
      esContenedor: objetivo === contenedor,
      focoVisible: esFocoVisible(objetivo),
      ...fijacion(objetivo, contenedor),
    });
    if (modo === "ninguno") return;
    if (modo === "ambos") {
      objetivo.scrollIntoView?.(OPCIONES_DESPLAZAMIENTO_FOCO);
      // Si en la misma tarea se enfoca después una celda fija, debe reponer esta posición y no la del último evento `scroll`.
      posicion.current = { x: contenedor.scrollLeft, y: contenedor.scrollTop };
      return;
    }
    const { x: x0, y: y0 } = posicion.current;
    const corregir = () => {
      contenedor.scrollLeft = x0;
      contenedor.scrollTop = y0;
      if (modo === "quieto") return;
      const caja = contenedor.getBoundingClientRect();
      const el = objetivo.getBoundingClientRect();
      const s = getComputedStyle(contenedor);
      if (modo === "vertical") {
        const inicio = caja.top + contenedor.clientTop;
        contenedor.scrollTop += desplazamientoEje(
          { inicio: el.top, fin: el.bottom },
          { inicio, fin: inicio + contenedor.clientHeight },
          { inicio: parseFloat(s.scrollPaddingTop) || 0, fin: parseFloat(s.scrollPaddingBottom) || 0 },
        );
      } else {
        const inicio = caja.left + contenedor.clientLeft;
        contenedor.scrollLeft += desplazamientoEje(
          { inicio: el.left, fin: el.right },
          { inicio, fin: inicio + contenedor.clientWidth },
          { inicio: parseFloat(s.scrollPaddingLeft) || 0, fin: parseFloat(s.scrollPaddingRight) || 0 },
        );
      }
    };
    corregir();
    // Con `focus()` el salto llega después de este evento (y antes de pintar): se vuelve a corregir en el cuadro siguiente, sin que se vea.
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(corregir);
  }, []);

  return { ref, onFocus };
}
