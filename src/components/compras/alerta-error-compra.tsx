"use client";

import type { ErrorAccion } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { Alert } from "@/components/ui/alert";

/** Códigos que significan «lo que ves ya no es lo que hay»: el aviso ofrece «Recargar» (R4, ficha 08g §4.2). */
export const CODIGOS_CAPTURA_QUE_RELEEN: ReadonlySet<string> = new Set(["compra_cambio", "linea_inactiva", "no_pertenece", "no_editable", "ya_confirmada"]);

/**
 * El error de una escritura de la captura: el texto de la API tal cual (`error`) y, si otra persona cambió la compra mientras editabas
 * (`409 compra_cambio` y parecidos), el botón «Recargar», como en recibir y cancelar. Nunca se traga un error.
 */
export function AlertaErrorCompra({ error, onCerrar, onRecargar }: { error: ErrorAccion; onCerrar?: () => void; onRecargar?: () => void | Promise<void> }) {
  return (
    <Alert onCerrar={onCerrar}>
      {error.mensaje}
      {onRecargar && error.codigo !== null && CODIGOS_CAPTURA_QUE_RELEEN.has(error.codigo) && (
        <>
          {" "}
          <button type="button" className="font-semibold underline underline-offset-2" onClick={() => void onRecargar()}>
            Recargar
          </button>
        </>
      )}
    </Alert>
  );
}
