/**
 * Lógica pura de `useConfirmar()`: guarda la promesa de la confirmación en curso y la resuelve con la respuesta. Sin React, para probarla sin DOM.
 *
 * - `pedir` abre una confirmación (avisa con `alCambiar(opciones)`) y devuelve una promesa que se resuelve con `true` (confirmó) o `false`
 *   (canceló). Si ya había una abierta, esa se resuelve con `false` antes: nunca quedan dos promesas colgadas.
 * - `responder` cierra la abierta (avisa con `alCambiar(null)`) y resuelve su promesa. Responder sin nada abierto no hace nada.
 * - `descartar` resuelve la abierta con `false` sin avisar (para el desmontaje del componente, cuando ya no hay estado que tocar).
 */
export type Confirmador<T> = {
  pedir: (opciones: T) => Promise<boolean>;
  responder: (confirmo: boolean) => void;
  descartar: () => void;
};

export function crearConfirmador<T>(alCambiar: (opciones: T | null) => void): Confirmador<T> {
  let resolver: ((confirmo: boolean) => void) | null = null;

  function soltar(): ((confirmo: boolean) => void) | null {
    const r = resolver;
    resolver = null;
    return r;
  }

  return {
    pedir(opciones) {
      soltar()?.(false);
      return new Promise<boolean>((resolve) => {
        resolver = resolve;
        alCambiar(opciones);
      });
    },
    responder(confirmo) {
      const r = soltar();
      if (!r) return;
      alCambiar(null);
      r(confirmo);
    },
    descartar() {
      soltar()?.(false);
    },
  };
}
