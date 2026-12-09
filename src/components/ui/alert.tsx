import type { ReactNode, Ref } from "react";

export type TonoAlert = "alerta" | "aviso" | "exito" | "info" | "neutro";

/**
 * Rol accesible según el tono: un error o rechazo (`alerta`) se anuncia en el acto (`role="alert"`, interrumpe al lector de pantalla); el
 * resto (avisos, éxitos, notas informativas que muchas veces están siempre en pantalla) es `role="status"`, que se lee sin interrumpir.
 */
export function rolAlert(tono: TonoAlert): "alert" | "status" {
  return tono === "alerta" ? "alert" : "status";
}

export function Alert({
  tono = "alerta",
  children,
  onCerrar,
  onReintentar,
  reintentando = false,
  ref,
  tabIndex,
}: {
  /** `aviso`: advertencia que no es un error ni un rechazo (ámbar: tokens `aviso` y `aviso-suave`, texto en tinta); `alerta`: error o rechazo. */
  tono?: TonoAlert;
  children: ReactNode;
  onCerrar?: () => void;
  /** Botón «Reintentar» (p. ej. en un error de carga o de red): vuelve a pedir lo que falló. */
  onReintentar?: () => void;
  /** Deshabilita «Reintentar» mientras se vuelve a pedir. */
  reintentando?: boolean;
  /** Para enfocarlo por código (p. ej. tras un error al enviar, para que el foco no caiga en `<body>`); va con `tabIndex={-1}`. */
  ref?: Ref<HTMLDivElement>;
  /** `-1`: enfocable por código, fuera del orden del tabulador. */
  tabIndex?: number;
}) {
  const estilos = {
    alerta: "border-alerta/30 bg-alerta-suave text-alerta",
    aviso: "border-aviso/40 border-l-4 border-l-aviso bg-aviso-suave text-tinta",
    exito: "border-exito/30 bg-exito-suave text-exito",
    info: "border-marca/30 bg-marca-suave text-marca-oscura",
    neutro: "border-borde bg-neutro-suave text-tinta-suave",
  }[tono];

  return (
    <div
      ref={ref}
      tabIndex={tabIndex}
      role={rolAlert(tono)}
      className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm ${estilos}${tabIndex !== undefined ? " outline-none" : ""}`}
    >
      <span>{children}</span>
      {(onReintentar || onCerrar) && (
        <span className="flex shrink-0 items-center gap-2">
          {onReintentar && (
            <button
              type="button"
              onClick={onReintentar}
              disabled={reintentando}
              className="rounded-md border border-current/30 px-2 py-0.5 text-xs font-medium hover:bg-superficie/60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current disabled:opacity-50 tactil:min-h-11 tactil:px-3"
            >
              {reintentando ? "Reintentando…" : "Reintentar"}
            </button>
          )}
          {onCerrar && (
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar"
              className="-my-1 -mr-1.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded font-bold opacity-70 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current tactil:-my-2.5 tactil:-mr-2.5 tactil:h-11 tactil:w-11"
            >
              ×
            </button>
          )}
        </span>
      )}
    </div>
  );
}
