/**
 * Copia un texto al portapapeles con la API del navegador. Hay que llamarla DENTRO del clic que la pide (el navegador solo deja escribir en
 * el portapapeles con un gesto del usuario): por eso el diálogo del correo a SA la llama en el mismo clic de «Abrir en mi correo». Devuelve
 * `false` si el navegador no lo permite (sin HTTPS, permiso negado o sin la API); nunca lanza.
 */
export function copiarTexto(texto: string): Promise<boolean> {
  try {
    const portapapeles = typeof navigator === "undefined" ? undefined : navigator.clipboard;
    if (!portapapeles || typeof portapapeles.writeText !== "function") return Promise.resolve(false);
    return portapapeles.writeText(texto).then(
      () => true,
      () => false,
    );
  } catch {
    return Promise.resolve(false);
  }
}
