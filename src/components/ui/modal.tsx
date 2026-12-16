"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Diálogo modal sobre el elemento nativo `<dialog>`: el navegador atrapa el
 * foco, pone el fondo inerte y cierra con Esc. Se monta cuando hay que
 * mostrarlo y se desmonta al cerrar (`onCerrar`). Con `cerrable=false` (por
 * ejemplo mientras se envía algo) Esc, el fondo y la X no lo cierran. Al
 * cerrarse devuelve el foco al elemento que lo abrió; un arrastre que empieza
 * dentro y termina en el fondo no lo cierra (hace falta pulsar y soltar en el
 * fondo); con `descripcion`, el diálogo la anuncia (`aria-describedby`). Si
 * el elemento que lo abrió ya no existe al cerrarse (p. ej. el botón de una
 * fila que desapareció al releer la lista), `focoAlCerrar` dice adónde va el
 * foco en su lugar, para que no caiga en `<body>`.
 *
 * 08k: `pantallaCompleta` lo pone a pantalla completa en el celular (barra de botones fija abajo); `enPortal` lo monta en `<body>` (para
 * abrir un diálogo con su propio `<form>` desde dentro de otro formulario sin anidar formularios). Sin DOM (render de prueba en node) se pinta
 * en su sitio.
 *
 * 08l (decisión 521): `lateral` lo convierte en un panel pegado a la derecha, de alto completo, con el 60 % del ancho en escritorio y a
 * pantalla completa en el celular. Es el mismo `<dialog>` nativo (foco atrapado, fondo inerte, Esc y título iguales); `ancho` y
 * `pantallaCompleta` no aplican. Sin la prop, el marcado no cambia.
 */
/**
 * Clases del `<dialog>` lateral: pegado a la derecha (`ml-auto mr-0` sobre el `inset: 0` del diálogo modal), de alto completo y sin el
 * máximo de alto del navegador; toda la pantalla por debajo de 768 px, 75 % en tableta y 60 % desde 1024 px.
 */
export const CLASE_LATERAL =
  "my-0 ml-auto mr-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-superficie p-0 text-tinta shadow-xl backdrop:bg-black/40 md:w-[75%] md:border-l md:border-borde lg:w-[60%]";

export function Modal({
  titulo,
  descripcion,
  onCerrar,
  cerrable = true,
  ancho = "max-w-4xl",
  pie,
  focoAlCerrar,
  pantallaCompleta = false,
  enPortal = false,
  lateral = false,
  children,
}: {
  titulo: string;
  descripcion?: string;
  onCerrar: () => void;
  cerrable?: boolean;
  /** Clase de ancho máximo (Tailwind). */
  ancho?: string;
  /** Barra de botones fija al pie, fuera del área con scroll. */
  pie?: ReactNode;
  /** Adónde va el foco al cerrar si el elemento que lo abrió ya no está en la página; se llama al cerrar (lee el DOM de ese momento). */
  focoAlCerrar?: () => HTMLElement | null | undefined;
  /** En el celular (< 640 px) ocupa toda la pantalla, sin bordes redondeados. */
  pantallaCompleta?: boolean;
  /** Se monta en `<body>` (fuera del formulario de quien lo abre). */
  enPortal?: boolean;
  /** Panel lateral derecho de alto completo: 60 % del ancho en escritorio, toda la pantalla en el celular. */
  lateral?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const idDescripcion = useId();
  /** Dónde estaba el foco al abrir (el botón que lo pidió): se lee en el primer render, antes de que el diálogo lo tome. */
  const [abridor] = useState<Element | null>(() => (typeof document === "undefined" ? null : document.activeElement));
  /** El botón del ratón se pulsó sobre el fondo (no solo se soltó allí tras un arrastre). */
  const pulsoEnFondo = useRef(false);
  /** El último `focoAlCerrar` (la limpieza del efecto corre con el de la última pintada, no con el de la primera). */
  const alternativa = useRef(focoAlCerrar);
  useEffect(() => {
    alternativa.current = focoAlCerrar;
  });

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
      // `autoFocus` de React corre antes de abrir el <dialog> y el navegador deja el foco en la X:
      // se pasa al primer campo del cuerpo (si no hay, queda donde el navegador lo puso).
      const primero = d.querySelector<HTMLElement>("[data-modal-cuerpo] input:not([type=hidden]):not([disabled]), [data-modal-cuerpo] select:not([disabled]), [data-modal-cuerpo] textarea:not([disabled])");
      primero?.focus();
    }
    const ultimaAlternativa = alternativa;
    return () => {
      if (abridor instanceof HTMLElement && abridor.isConnected) abridor.focus();
      else ultimaAlternativa.current?.()?.focus();
    };
  }, [abridor]);

  const dialogo = (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      aria-describedby={descripcion ? idDescripcion : undefined}
      onCancel={(e) => {
        // React propaga `onCancel` por el árbol: el Esc de un diálogo apilado dentro de este (p. ej. el de `useConfirmar`) no lo cierra.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (cerrable) onCerrar();
      }}
      onMouseDown={(e) => {
        pulsoEnFondo.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        // Un clic en el fondo cae sobre el propio <dialog> (el contenido está en un div hijo). Un arrastre
        // (p. ej. seleccionar texto) que termina en el fondo también dispara `click` sobre él: se exige que
        // el botón también se haya pulsado en el fondo.
        const pulsoAhi = pulsoEnFondo.current;
        pulsoEnFondo.current = false;
        if (cerrable && pulsoAhi && e.target === e.currentTarget) onCerrar();
      }}
      className={
        lateral
          ? CLASE_LATERAL
          : `m-auto w-[calc(100%-2rem)] ${ancho} overflow-hidden rounded-xl border border-borde bg-superficie p-0 text-tinta shadow-xl backdrop:bg-black/40${
              pantallaCompleta ? " max-sm:m-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:rounded-none max-sm:border-0" : ""
            }`
      }
    >
      <div className={lateral ? "flex h-full flex-col" : `flex max-h-[90vh] flex-col${pantallaCompleta ? " max-sm:h-full max-sm:max-h-none" : ""}`}>
        <header className="flex items-start justify-between gap-4 border-b border-borde px-5 py-4">
          <div>
            <h2 id={idTitulo} className="text-base font-semibold text-tinta">
              {titulo}
            </h2>
            {descripcion && (
              <p id={idDescripcion} className="mt-0.5 text-sm text-tinta-suave">
                {descripcion}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={!cerrable}
            aria-label="Cerrar"
            className="-mr-1 inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-lg font-bold leading-none text-tinta-suave hover:bg-neutro-suave hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca disabled:cursor-not-allowed disabled:opacity-50 tactil:-my-1.5 tactil:h-11 tactil:min-w-11"
          >
            ×
          </button>
        </header>
        <div data-modal-cuerpo className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {pie && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-borde px-5 py-3">{pie}</footer>}
      </div>
    </dialog>
  );
  return enPortal && typeof document !== "undefined" ? createPortal(dialogo, document.body) : dialogo;
}
