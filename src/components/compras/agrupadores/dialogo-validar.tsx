"use client";

import { useState } from "react";
import { Field, Textarea } from "@/components/ui/form";
import { MAX_NOTA_VALIDACION } from "@/lib/compras/agrupadores/tipos";
import type { EmbarqueApi } from "@/lib/compras/agrupadores/tipos-api";
import { useAccion, validarEmbarque } from "@/lib/compras/agrupadores/use-agrupadores";
import type { ErrorAccion } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { ModalFormulario } from "./modal-formulario";
import { CODIGOS_RELEER_VALIDACION, textoConfirmarValidacion, textoErrorValidacion } from "./vista-tarjetas";

/**
 * Validar (o volver a validar) un embarque contra «Por recibir» (ficha 08f §5.2.2): confirma las cifras que se ven, con una nota opcional.
 * La `revision` y la huella se fijan al abrir el diálogo: se manda lo que la persona vio, aunque el detalle se relea detrás. El botón se
 * desactiva al primer clic. Un `409` (cambió el embarque, su contenido, está cancelado, o hubo un choque) cierra el diálogo y lo maneja la
 * barra (aviso con «Recargar» y relectura); el resto de errores se muestra aquí con `Alert`.
 */
export function DialogoValidar({
  embarque,
  revalidar,
  onValidado,
  onConflicto,
  onCerrar,
}: {
  embarque: Pick<EmbarqueApi, "id" | "codigo" | "revision" | "ingreso">;
  /** «Volver a validar»: la anterior queda reemplazada. */
  revalidar: boolean;
  onValidado: () => void | Promise<void>;
  onConflicto: (error: ErrorAccion) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const accion = useAccion();
  const [visto] = useState(() => ({ revision: embarque.revision, huella: embarque.ingreso.huella, texto: textoConfirmarValidacion(embarque) }));
  const [nota, setNota] = useState("");

  async function validar() {
    const n = nota.trim();
    const r = await accion.ejecutar(() => validarEmbarque(embarque.id, { revision: visto.revision, huella: visto.huella, ...(n !== "" ? { nota: n } : {}) }));
    if (r.ok) {
      setNota("");
      await onValidado();
      return;
    }
    if (r.error.codigo !== null && CODIGOS_RELEER_VALIDACION.includes(r.error.codigo)) await onConflicto(r.error);
  }

  return (
    <ModalFormulario
      titulo={`${revalidar ? "Volver a validar" : "Validar"} el embarque ${embarque.codigo}`}
      descripcion="Queda registrado quién validó y cuándo. Si después cambia el embarque o sus compras, la validación se marca como desactualizada."
      onCerrar={onCerrar}
      onEnviar={() => void validar()}
      ocupado={accion.ocupado}
      textoGuardar="Validar"
      textoOcupado="Validando…"
      error={accion.error ? textoErrorValidacion("validar", accion.error) : null}
      onCerrarError={accion.limpiar}
      ancho="max-w-lg"
    >
      <p className="text-sm text-tinta">{visto.texto}</p>
      <Field label="Nota (opcional)" hint={`Hasta ${MAX_NOTA_VALIDACION} caracteres. Queda en el historial.`}>
        <Textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={MAX_NOTA_VALIDACION} rows={2} />
      </Field>
    </ModalFormulario>
  );
}
