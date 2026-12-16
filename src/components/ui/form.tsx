import { Children, cloneElement, Fragment, isValidElement, useId, type InputHTMLAttributes, type ReactElement, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

/**
 * Forma y color comunes de `Input`, `Select` y `Textarea`. `tactil:min-h-11`: en el celular y en pantallas táctiles el control mide al menos
 * 44 px (objetivo de toque, informe UX · M11); con ratón en escritorio conserva su alto. `placeholder` sin opacidad y anillo de foco al 40 %
 * (contraste, M12 y B4).
 */
/**
 * UX 10: el contorno es `borde-control` (3,72:1 sobre blanco, WCAG 1.4.11; decisión 500) y, con `aria-invalid`, el rojo de `alerta` (decisión
 * 498). Como `aria-invalid:` es una variante, Tailwind la emite después de `border-borde-control` y gana sin depender del orden.
 */
const COLOR_Y_FORMA =
  "rounded-md border border-borde-control aria-invalid:border-alerta bg-superficie px-3 text-sm text-tinta placeholder:text-tinta-suave focus:border-marca focus:outline-none focus:ring-2 focus:ring-marca/40 disabled:bg-neutro-suave tactil:min-h-11";

/** Una clase de ancho (`w-44`, `w-[4.75rem]`, `w-auto!`) o de alto (`h-8`, `h-9!`), con variantes (`md:w-1/2`) permitidas. */
const TRAE_ANCHO = /(^|\s)(?:[\w-]+:)*!?w-/;
const TRAE_ALTO = /(^|\s)(?:[\w-]+:)*!?h-/;

/**
 * Clases de un control de formulario. Por defecto ocupa todo el ancho y mide
 * `h-10`; si quien lo usa ya pide ancho (`w-…`) o alto (`h-…`) se omite el
 * valor por defecto correspondiente: Tailwind ordena las utilidades del mismo
 * grupo por nombre, no por el orden en `className`, así que dejar los dos hacía
 * ganar a `w-full` sobre `w-44` (y a `h-10` sobre `h-8` según el valor).
 */
export function clasesControl(className = ""): string {
  const ancho = TRAE_ANCHO.test(className) ? "" : "w-full";
  const alto = TRAE_ALTO.test(className) ? "" : "h-10";
  return [alto, ancho, COLOR_Y_FORMA, className].filter(Boolean).join(" ");
}

type ControlAria = {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-required"?: boolean | "true" | "false";
  id?: string;
};

/** UX 10 · A5 (decisión 498): la leyenda de los campos obligatorios, arriba de cada formulario que marca sus campos con `obligatorio`. */
export const TEXTO_OBLIGATORIOS = "Los campos con * son obligatorios.";

export function LeyendaObligatorios({ className = "" }: { className?: string }) {
  return <p className={`text-xs text-tinta-suave ${className}`.trim()}>{TEXTO_OBLIGATORIOS}</p>;
}

/** El «*» de un campo obligatorio, después del rótulo. `aria-hidden`: el control ya dice «obligatorio» con `aria-required`. */
export function MarcaObligatorio() {
  return (
    <span aria-hidden="true" className="ml-0.5 text-alerta">
      *
    </span>
  );
}

/** ¿Es un control al que `Field` puede pasarle `id` y los `aria-*`? (`Input`, `Select`, `Textarea` o su etiqueta nativa; un `<datalist>` no). */
const esControl = (h: ReactNode): h is ReactElement<ControlAria> =>
  isValidElement(h) && (h.type === Input || h.type === Select || h.type === Textarea || h.type === "input" || h.type === "select" || h.type === "textarea");

export function Field({
  label,
  hint,
  error,
  obligatorio = false,
  id,
  idMensaje: idMensajeExterno,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  /** UX 10 · A5: pinta un «*» (`aria-hidden`) después del rótulo y pone `aria-required="true"` en el control. */
  obligatorio?: boolean;
  /** UX 10 · A5: `id` del control si este no trae uno: el destino del enlace del resumen de errores y del foco. */
  id?: string;
  /**
   * Mensaje de validación del campo (en rojo, debajo del control, fuera del `<label>`). `Field` pone `aria-invalid` y
   * `aria-describedby` (apuntando al mensaje, o a la ayuda si no hay error) en los controles `Input`, `Select` y `Textarea` que
   * lleve dentro; en otros hijos, quien lo pasa lo hace a mano.
   */
  error?: string;
  /**
   * QA H1: `id` del mensaje (el error o, sin error, la ayuda; nunca se pintan los dos). Para cuando el control no es hijo directo del
   * `Field` (va dentro de un `div` con un botón al lado) y quien lo usa pone a mano su `aria-describedby`. Sin él, `Field` genera uno.
   */
  idMensaje?: string;
  children: ReactNode;
  className?: string;
}) {
  const idPropio = useId();
  const idMensaje = idMensajeExterno ?? idPropio;
  // La ayuda solo se pinta sin error (el mensaje la reemplaza): los dos usan el mismo `id` y el control apunta al que se ve.
  const idDescripcion = error || hint ? idMensaje : undefined;
  // Solo los controles (`Input`, `Select`, `Textarea` o su etiqueta nativa) reciben el enlace al mensaje; un `<datalist>` hermano no. Entra en
  // los fragmentos (`<>{control}{mensaje}</>`), pero no en otros envoltorios: ahí quien lo usa enlaza a mano con `idMensaje`.
  const marcar = (nodos: ReactNode): ReactNode =>
    Children.map(nodos, (h) => {
      if (isValidElement<{ children?: ReactNode }>(h) && h.type === Fragment) return <>{marcar(h.props.children)}</>;
      if (!esControl(h)) return h;
      const props = h.props;
      const extra: ControlAria = {};
      if (error) extra["aria-invalid"] = props["aria-invalid"] ?? true;
      if (idDescripcion) extra["aria-describedby"] = [props["aria-describedby"], idDescripcion].filter(Boolean).join(" ");
      if (obligatorio) extra["aria-required"] = props["aria-required"] ?? true;
      if (id && !props.id) extra.id = id;
      return cloneElement(h, extra);
    });
  const hijo = idDescripcion || obligatorio || id ? marcar(children) : children;
  // UX 10 · QA H1: el `<label>` envuelve solo el rótulo y el control (clic en el rótulo enfoca el control); el mensaje y la ayuda van
  // fuera, enlazados por `aria-describedby`. Dentro del `<label>` entraban también en el nombre accesible y se leían dos veces.
  return (
    <div className={`block ${className}`}>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-tinta">
          {label}
          {obligatorio && <MarcaObligatorio />}
        </span>
        {hijo}
      </label>
      {error ? (
        <span id={idMensaje} className="mt-1 block text-xs font-medium text-alerta">
          {error}
        </span>
      ) : (
        hint && (
          <span id={idMensaje} className="mt-1 block text-xs text-tinta-suave">
            {hint}
          </span>
        )
      )}
    </div>
  );
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={clasesControl(className)} {...props} />;
}

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={clasesControl(className)} {...props} />;
}

/** Área de texto de varias líneas; sin alto fijo (`h-10` no aplica), con la misma forma y color que `Input`. */
export function Textarea({ className = "", rows = 3, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ancho = TRAE_ANCHO.test(className) ? "" : "w-full";
  return <textarea rows={rows} className={[ancho, "py-2", COLOR_Y_FORMA, className].filter(Boolean).join(" ")} {...props} />;
}
