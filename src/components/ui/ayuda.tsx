"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type ToggleEvent } from "react";

/**
 * `Ayuda` del kit (UX 5, ficha `docs/modulos/ux4-kit-y-accesibilidad.md` §3.6; decisión 445). Un botón que, con clic, toque, Enter o
 * Espacio, abre un recuadro de SOLO TEXTO con una definición. No se abre al pasar el ratón y no lleva `title`.
 *
 * ── API (estable; la usan el viaje activo del Registro, la matriz de una fila del Flujo y, después, 07k E2) ──
 *
 *   <Ayuda titulo="Viaje activo">Las listas de Compras… muestran solo este viaje.</Ayuda>
 *     → un «?» redondo (20 px; 44 px en táctil) con `aria-label` «Qué es: Viaje activo».
 *
 *   <Ayuda titulo="Saldo por comprar (debe llegar)" disparador={<span>Saldo por comprar</span>}>Lo que falta comprar…</Ayuda>
 *     → el propio rótulo es el botón: subrayado punteado y cursor de ayuda; su nombre accesible es el texto visible (sin `aria-label`).
 *
 *   <Ayuda id={idAyuda} titulo="Viaje activo">…</Ayuda> + `aria-describedby={idAyuda}` en otro control
 *     → el recuadro lleva ese `id`, así otro control lo cita como descripción (está en el DOM aunque oculto).
 *
 * Props:
 * - `titulo` (obligatorio): título del recuadro; arma también el nombre del «?» si no llega `etiqueta`.
 * - `children`: la definición (texto). Puede faltar si basta el título (p. ej. un rótulo corto cuyo recuadro muestra el completo).
 * - `disparador`: si llega, el botón muestra esto en vez de «?» (por defecto ocupa todo el ancho de su celda: `block w-full`; ver `forma`).
 * - `etiqueta`: nombre accesible del «?»; por defecto «Qué es: {titulo}». Se ignora con `disparador`.
 * - `id`: id del recuadro; por defecto, el de `useId`.
 * - `className`: clases extra del BOTÓN (p. ej. `shrink-0` dentro de una fila flex).
 * - `forma` (UX 7, decisión 466; solo con `disparador`): `"bloque"` (por defecto, `block w-full`, ocupa su celda) o `"linea"`
 *   (`inline-flex w-auto items-center gap-1.5`, para un disparador que va en una fila: un ítem de leyenda, un sello, un `Badge`).
 * - `alineacion` (UX 7, decisión 466; solo con `disparador`): `"izquierda"` (por defecto, `text-left`) o `"heredada"`
 *   (`[text-align:inherit]`, para el rótulo de un encabezado numérico alineado a la derecha: un `<button>` no hereda la alineación).
 *   La clase del disparador se ARMA por partes (`claseDisparadorAyuda`), no se le agregan clases al final: en Tailwind 4 dos utilidades de la
 *   misma propiedad no se resuelven por su orden en el atributo. Con los valores por defecto es idéntica a `CLASE_DISPARADOR_AYUDA`.
 *
 * Marcado: devuelve dos hermanos, el `<button>` y justo después el recuadro (`<div popover="auto">`), sin envoltorio; así el orden de lectura
 * no cambia y el componente cabe en una celda (`th`, `td`), en una fila flex o junto a una etiqueta. Como el recuadro es un `div`, no lo
 * pongas dentro de un `<p>`, de un `<span>` ni de otro botón. El recuadro anula la letra heredada (negrita, mayúsculas de un encabezado).
 * No metas enlaces ni botones en `children`: el foco se queda en el botón y nadie lo gestiona dentro del recuadro.
 *
 * Comportamiento:
 * - El recuadro usa la API nativa `popover`: sube a la capa superior y no lo recorta el contenedor que desplaza (una tabla, una matriz). Esc
 *   y el toque fuera lo cierran (nativos), y abrir otra `Ayuda` cierra esta.
 * - Se coloca al abrirse, en el evento `toggle` (antes no tiene tamaño): debajo del botón y alineado a su izquierda, arriba si abajo no
 *   cabe, sin salirse de la ventana (`posicionAyuda`). Nace `invisible` y se hace visible ya colocado.
 * - Como la posición es fija, se cierra al desplazar cualquier contenedor (escucha en `document` con captura, porque `scroll` no sube) o al
 *   cambiar el tamaño de la ventana. Solo escucha mientras está abierto.
 * - El recuadro se lee y se mueve por referencia (`useRef`), nunca buscándolo por su `id` (los de `useId` no son selectores válidos).
 * - Sin la API `popover` (navegador viejo), el botón abre y cierra el recuadro en línea, debajo del botón, con un estado propio.
 */
export function Ayuda({
  titulo,
  children,
  disparador,
  etiqueta,
  id,
  className = "",
  forma = "bloque",
  alineacion = "izquierda",
}: {
  titulo: string;
  children?: ReactNode;
  disparador?: ReactNode;
  etiqueta?: string;
  id?: string;
  className?: string;
  forma?: FormaAyuda;
  alineacion?: AlineacionAyuda;
}) {
  const generado = useId();
  const idRecuadro = id ?? generado;
  const botonRef = useRef<HTMLButtonElement>(null);
  const recuadroRef = useRef<HTMLDivElement>(null);
  const [abierta, setAbierta] = useState(false);
  /** `null` mientras no está colocado: el recuadro sigue `invisible`. */
  const [posicion, setPosicion] = useState<PosicionAyuda | null>(null);
  /** Modo sin `popover`: el recuadro se muestra en línea. */
  const [enLinea, setEnLinea] = useState(false);

  // Cierre al desplazar o al cambiar el tamaño, solo abierta y en la capa superior (en línea, el recuadro se mueve con la página).
  useEffect(() => {
    if (!abierta || enLinea) return;
    const cerrar = (e: Event) => {
      const recuadro = recuadroRef.current;
      if (!recuadro) return;
      // Desplazar dentro del propio recuadro (un texto largo) no lo cierra.
      if (e.target instanceof Node && recuadro.contains(e.target)) return;
      if (recuadro.matches(":popover-open")) recuadro.hidePopover();
    };
    document.addEventListener("scroll", cerrar, { capture: true, passive: true });
    window.addEventListener("resize", cerrar);
    return () => {
      document.removeEventListener("scroll", cerrar, { capture: true });
      window.removeEventListener("resize", cerrar);
    };
  }, [abierta, enLinea]);

  const alCambiar = (e: ToggleEvent<HTMLDivElement>) => {
    if (e.newState !== "open") {
      setAbierta(false);
      setPosicion(null);
      return;
    }
    const boton = botonRef.current;
    const recuadro = recuadroRef.current;
    if (!boton || !recuadro) return;
    const b = boton.getBoundingClientRect();
    const r = recuadro.getBoundingClientRect();
    setPosicion(
      posicionAyuda({
        boton: { top: b.top, bottom: b.bottom, left: b.left },
        recuadro: { ancho: r.width, alto: r.height },
        ventana: { ancho: document.documentElement.clientWidth, alto: window.innerHeight },
      }),
    );
    setAbierta(true);
  };

  const alPulsar = () => {
    // Con `popover`, abre y cierra `popoverTarget` (nativo); el estado lo sincroniza `toggle`.
    if (soportaPopover()) return;
    setEnLinea(true);
    setAbierta((a) => !a);
  };

  const visible = enLinea || posicion !== null;

  return (
    <>
      <button
        ref={botonRef}
        type="button"
        popoverTarget={idRecuadro}
        aria-controls={idRecuadro}
        aria-expanded={abierta}
        aria-label={disparador === undefined ? (etiqueta ?? etiquetaAyuda(titulo)) : undefined}
        onClick={alPulsar}
        className={`${disparador === undefined ? CLASE_BOTON_AYUDA : claseDisparadorAyuda(forma, alineacion)} ${className}`.trim()}
      >
        {disparador === undefined ? "?" : disparador}
      </button>
      <div
        ref={recuadroRef}
        id={idRecuadro}
        popover="auto"
        onToggle={alCambiar}
        data-abierta={enLinea && abierta ? "" : undefined}
        style={!enLinea && posicion ? { top: posicion.top, left: posicion.left } : undefined}
        className={`${CLASE_RECUADRO_AYUDA}${visible ? "" : " invisible"}`}
      >
        <p className="font-medium">{titulo}</p>
        {children !== undefined && children !== null && <div className="mt-1">{children}</div>}
      </div>
    </>
  );
}

/** Nombre accesible por defecto del «?». */
export function etiquetaAyuda(titulo: string): string {
  return `Qué es: ${titulo}`;
}

/** El «?»: las clases del «?» local del viaje activo (UX 3) más `cursor-help`; 44 px en táctil. */
export const CLASE_BOTON_AYUDA =
  "inline-flex h-5 w-5 cursor-help items-center justify-center rounded-full border border-borde text-xs font-semibold text-tinta-suave hover:bg-neutro-suave hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:h-11 tactil:w-11";

/** Cómo ocupa su sitio el disparador (UX 7): `bloque` llena su celda; `linea` va en una fila con sus vecinos. */
export type FormaAyuda = "bloque" | "linea";
/** Alineación del texto del disparador (UX 7): `izquierda` o la de su contenedor (`heredada`, para un encabezado numérico). */
export type AlineacionAyuda = "izquierda" | "heredada";

const CLASE_FORMA_AYUDA: Record<FormaAyuda, string> = {
  bloque: "block w-full",
  linea: "inline-flex w-auto items-center gap-1.5",
};
const CLASE_ALINEACION_AYUDA: Record<AlineacionAyuda, string> = {
  izquierda: "text-left",
  heredada: "[text-align:inherit]",
};

/**
 * El rótulo que hace de botón: subrayado punteado y cursor de ayuda («esto se toca»); 44 px de alto en táctil. Se arma por partes (UX 7 §3.4.2):
 * `forma` aporta el `display` y el ancho, `alineacion` la alineación del texto, y el resto es común. Así ninguna utilidad pisa a otra de la
 * misma propiedad.
 */
export function claseDisparadorAyuda(forma: FormaAyuda = "bloque", alineacion: AlineacionAyuda = "izquierda"): string {
  return `${CLASE_FORMA_AYUDA[forma]} cursor-help ${CLASE_ALINEACION_AYUDA[alineacion]} underline decoration-dotted underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11`;
}

/**
 * Clases extra (`className`) del rótulo-botón de un encabezado de tabla con `Ayuda` (UX 7 §3.4.2): un `<button>` no hereda el `text-transform`
 * del `<thead>`, así que se las da esta clase para que se vea como sus vecinos (y como el botón de ordenar de `DataTable`). Va con
 * `alineacion="heredada"`, que respeta la alineación del `th`.
 */
export const CLASE_ENCABEZADO_AYUDA = "uppercase tracking-wide hover:text-tinta";

/** El disparador con los valores por defecto (`bloque`, `izquierda`): la cadena de UX 5, carácter por carácter. */
export const CLASE_DISPARADOR_AYUDA = claseDisparadorAyuda();

/**
 * El recuadro. Nace oculto (`hidden`) y lo muestran `:popover-open` o, sin `popover`, `data-abierta`: en un navegador viejo el selector
 * `:popover-open` se descarta entero y el recuadro sigue oculto hasta que se abre a mano. `m-0 inset-auto` anulan el centrado del navegador.
 * En la capa superior el recuadro sigue heredando la letra de su sitio en el DOM: por eso anula también el `whitespace-nowrap`, la letra
 * monoespaciada y las cifras tabulares de una celda numérica (QA E2a H1: dentro de un `th` con `nowrap` el texto no partía y se salía de la
 * pantalla). `wrap-break-word` parte una palabra que no cabe; el alto máximo y `overflow-y-auto` lo mantienen dentro de la ventana.
 */
export const CLASE_RECUADRO_AYUDA =
  "hidden [&:popover-open]:block data-[abierta]:block m-0 inset-auto w-max max-w-[min(20rem,calc(100vw-1rem))] max-h-[calc(100vh-1rem)] overflow-y-auto rounded-md border border-borde bg-superficie p-3 text-left font-sans text-sm font-normal normal-case normal-nums tracking-normal whitespace-normal wrap-break-word text-tinta shadow-lg";

/** Margen mínimo entre el recuadro y el borde de la ventana. */
export const MARGEN_AYUDA = 8;
/** Separación entre el botón y el recuadro. */
export const SEPARACION_AYUDA = 4;

export type PosicionAyuda = { top: number; left: number; lado: "abajo" | "arriba" };

/**
 * Dónde va el recuadro (coordenadas fijas, de la ventana): debajo del botón y alineado a su izquierda; arriba si abajo no cabe y arriba sí;
 * si no cabe en ninguno de los dos, del lado con más sitio, sin pasar del margen de arriba. En horizontal, corrido a la izquierda para no
 * salirse por la derecha y nunca a menos de `MARGEN_AYUDA` del borde izquierdo (un recuadro más ancho que la ventana queda en `left = 8`).
 */
export function posicionAyuda({
  boton,
  recuadro,
  ventana,
}: {
  boton: { top: number; bottom: number; left: number };
  recuadro: { ancho: number; alto: number };
  ventana: { ancho: number; alto: number };
}): PosicionAyuda {
  const abajo = boton.bottom + SEPARACION_AYUDA;
  const arriba = boton.top - SEPARACION_AYUDA - recuadro.alto;
  const cabeAbajo = abajo + recuadro.alto <= ventana.alto - MARGEN_AYUDA;
  const cabeArriba = arriba >= MARGEN_AYUDA;
  const sitioAbajo = ventana.alto - boton.bottom;
  const lado: PosicionAyuda["lado"] = cabeAbajo || (!cabeArriba && sitioAbajo >= boton.top) ? "abajo" : "arriba";
  const top = lado === "abajo" ? abajo : Math.max(MARGEN_AYUDA, arriba);
  const left = Math.max(MARGEN_AYUDA, Math.min(boton.left, ventana.ancho - MARGEN_AYUDA - recuadro.ancho));
  return { top, left, lado };
}

/** Si el navegador tiene la API `popover`. En el servidor, `false` (no se llama al pintar: solo al pulsar). */
export function soportaPopover(): boolean {
  return typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype;
}
