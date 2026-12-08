"use client";

import { useEffect, useState, type ReactNode } from "react";
import { crearConfirmador } from "./confirmador";
import { DialogoConfirmar } from "./dialogo-confirmar";

export type OpcionesConfirmar = {
  titulo: string;
  /** Texto del cuerpo; respeta los saltos de línea. */
  mensaje: string;
  /** Texto del botón de confirmar (por defecto «Confirmar»). */
  confirmar?: string;
  cancelar?: string;
  /** Variante destructiva: el botón de confirmar va en rojo. Por defecto sí, como en `DialogoConfirmar`; pasar `false` para lo que no destruye nada. */
  peligro?: boolean;
};

/**
 * Confirmación con el diálogo del kit en lugar del `confirm()` nativo, con el mismo uso de una línea:
 *
 *   const { confirmar, dialogo } = useConfirmar();
 *   if (!(await confirmar({ titulo: "Quitar línea", mensaje: "¿Quitar…?", confirmar: "Quitar" }))) return;
 *   …
 *   return <>{…}{dialogo}</>;
 *
 * `confirmar` devuelve una promesa con `true` si se confirmó y `false` si se canceló (botón, ✕, Esc o fondo). Quien lo usa tiene que pintar
 * `dialogo` en algún lugar de su árbol (también vale dentro de otro `Modal`: el diálogo se apila encima y, al cerrarse, el foco vuelve al
 * botón que lo pidió). Si el componente se desmonta con una confirmación abierta, la promesa se resuelve con `false`.
 */
export function useConfirmar(): { confirmar: (opciones: OpcionesConfirmar) => Promise<boolean>; dialogo: ReactNode } {
  const [opciones, setOpciones] = useState<OpcionesConfirmar | null>(null);
  const [confirmador] = useState(() => crearConfirmador<OpcionesConfirmar>(setOpciones));

  useEffect(() => () => confirmador.descartar(), [confirmador]);

  const dialogo = opciones ? (
    <DialogoConfirmar
      titulo={opciones.titulo}
      mensaje={opciones.mensaje}
      confirmar={opciones.confirmar}
      cancelar={opciones.cancelar}
      peligro={opciones.peligro}
      onConfirmar={() => confirmador.responder(true)}
      onCancelar={() => confirmador.responder(false)}
    />
  ) : null;

  return { confirmar: confirmador.pedir, dialogo };
}
