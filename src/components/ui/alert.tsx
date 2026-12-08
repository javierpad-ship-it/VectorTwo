import type { ReactNode } from "react";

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
}: {
  /** `aviso`: advertencia que no es un error ni un rechazo (ámbar: tokens `aviso` y `aviso-suave`, texto en tinta); `alerta`: error o rechazo. */
  tono?: TonoAlert;
  children: ReactNode;
  onCerrar?: () => void;
}) {
  const estilos = {
    alerta: "border-alerta/30 bg-alerta-suave text-alerta",
    aviso: "border-aviso/40 border-l-4 border-l-aviso bg-aviso-suave text-tinta",
    exito: "border-exito/30 bg-exito-suave text-exito",
    info: "border-marca/30 bg-marca-suave text-marca-oscura",
    neutro: "border-borde bg-neutro-suave text-tinta-suave",
  }[tono];

  return (
    <div role={rolAlert(tono)} className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm ${estilos}`}>
      <span>{children}</span>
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
    </div>
  );
}
