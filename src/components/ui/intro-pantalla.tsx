"use client";

import { useId, useSyncExternalStore, type ReactNode } from "react";
import { crearAlmacenLocal, localStorageDelNavegador } from "@/lib/almacen-local";

/**
 * Explicación plegable bajo el título de una pantalla (UX 7, §3.3; decisión 465 propuesta).
 *
 * - Deja a la vista la primera frase del párrafo de hoy (`resumen`) y pliega el resto (`children`) tras «¿Cómo se lee esta pantalla?». Los dos
 *   textos van TAL CUAL: partir el párrafo no cambia ninguna palabra.
 * - El resto va en un `div` hermano del `<p>`, siempre en el DOM con `hidden`: `aria-controls` apunta a algo que existe, el botón no se mueve
 *   al abrir y el resto admite cualquier contenido.
 * - Cerrada por defecto. Se recuerda por pantalla y navegador (sin perfil) en `localStorage` (`vector2.intro.v1.<pantalla>`, `"1"` o `"0"`),
 *   leído tras montar con `useSyncExternalStore` y foto del servidor `null`: el servidor y la hidratación pintan cerrada, sin desajuste; justo
 *   después React vuelve a pintar con lo guardado (el parpadeo aceptado del menú, 417).
 * - No va dentro de otro `<p>` ni de un botón (pinta un `<p>` y un `<div>`), ni con un párrafo de una sola frase.
 */

export const ROTULO_INTRO = "¿Cómo se lee esta pantalla?";

/** Clave de `localStorage` de la explicación de una pantalla (por navegador, no por perfil: §3.3.2). */
export function claveIntro(pantalla: string): string {
  return `vector2.intro.v1.${pantalla}`;
}

/** Lectura tolerante de lo guardado: `"1"` abierta, `"0"` cerrada; cualquier otra cosa (nada, basura), `null` = el defecto (cerrada). */
export function leerIntro(texto: string | null | undefined): boolean | null {
  if (texto === "1") return true;
  if (texto === "0") return false;
  return null;
}

const almacen = crearAlmacenLocal(localStorageDelNavegador);

const CLASE_TEXTO = "mt-1 text-sm text-tinta-suave";
/**
 * UX 8 (§3.4): el área táctil de 44 px (20 de renglón con `text-sm` + 12 + 12) la da un pseudo-elemento absoluto, que no cuenta en el renglón;
 * con `tactil:py-3` la caja del botón (inline-block) crecía 24 px y abría un hueco entre las líneas del `<p>` en el celular.
 */
const CLASE_BOTON =
  "relative font-medium text-marca-oscura underline underline-offset-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:after:absolute tactil:after:inset-x-0 tactil:after:-inset-y-3 tactil:after:content-['']";

export function IntroPantalla({
  pantalla,
  resumen,
  children,
  className,
}: {
  /** Id estable y único de la pantalla («compras.huecos», «planificacion.proyeccion»…); arma la clave de `localStorage`. */
  pantalla: string;
  /** La primera frase del párrafo de hoy, tal cual (con su punto final). */
  resumen: ReactNode;
  /** El resto del párrafo, tal cual. */
  children: ReactNode;
  /** Se suma a las clases del `<p>` y del `<div>` (p. ej. un ancho máximo). */
  className?: string;
}) {
  const id = useId();
  const clave = claveIntro(pantalla);
  const crudo = useSyncExternalStore(
    almacen.suscribir,
    () => almacen.leer(clave),
    () => null
  );
  const abierta = leerIntro(crudo) ?? false;
  const extra = className ? ` ${className}` : "";

  function alternar() {
    // Antes de leer no hay nada que guardar; en la práctica el botón no responde hasta hidratar.
    if (crudo === null) return;
    almacen.escribir(clave, abierta ? "0" : "1");
  }

  return (
    <>
      <p className={`${CLASE_TEXTO}${extra}`}>
        {resumen}{" "}
        <button type="button" aria-expanded={abierta} aria-controls={id} onClick={alternar} className={CLASE_BOTON}>
          {ROTULO_INTRO}
          <span aria-hidden="true">{abierta ? " ▾" : " ▸"}</span>
        </button>
      </p>
      <div id={id} hidden={!abierta} className={`${CLASE_TEXTO}${extra}`}>
        {children}
      </div>
    </>
  );
}
