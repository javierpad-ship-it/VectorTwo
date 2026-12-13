"use client";

import { useRef, type InputHTMLAttributes } from "react";
import { clasesControl } from "./form";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
  /** Lo que se ve en el campo (controlado). */
  valor: string;
  onCambiar: (valor: string) => void;
  /** La «×»: vaciar el campo (y lo que dependa de él, p. ej. la URL). El foco vuelve solo al campo. */
  onBorrar: () => void;
};

/** ¿Se ofrece la «×»? Solo si hay algo escrito (también si son solo espacios: el campo no está vacío). */
export const muestraBorrarBusqueda = (valor: string): boolean => valor !== "";

/**
 * Campo de búsqueda con un botón «Borrar búsqueda» (×) dentro, a la derecha, que solo aparece con texto. Al pulsarlo llama a `onBorrar` y
 * devuelve el foco al campo. En el celular y en táctil el botón mide 44 × 44 px (`tactil:`), como el campo. La «×» nativa de
 * `type="search"` se oculta para no tener dos.
 */
export function CampoBusqueda({ valor, onCambiar, onBorrar, className = "", ...props }: Props) {
  const campo = useRef<HTMLInputElement>(null);
  const hay = muestraBorrarBusqueda(valor);
  return (
    <div className="relative">
      <input
        ref={campo}
        type="search"
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
        className={clasesControl(`${hay ? "pr-10 tactil:pr-12" : ""} [&::-webkit-search-cancel-button]:appearance-none ${className}`.trim())}
        {...props}
      />
      {hay && (
        <button
          type="button"
          aria-label="Borrar búsqueda"
          title="Borrar búsqueda"
          onClick={() => {
            onBorrar();
            campo.current?.focus();
          }}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-lg leading-none text-tinta-suave hover:text-tinta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca/40 tactil:min-h-11 tactil:w-11"
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </div>
  );
}
