/**
 * UX 10 · M10 (decisión 502): la marca que deja un aviso de «Pendientes» mientras su lectura carga o si falló sin decirlo. Es `hidden` e inocua
 * fuera de Inicio; en Inicio, la franja la usa (con `:has()`) para no afirmar «Sin pendientes» mientras no se sabe.
 */
export function MarcaPendiente({ estado }: { estado: "cargando" | "error" }) {
  return <span hidden data-pendiente-estado={estado} />;
}
