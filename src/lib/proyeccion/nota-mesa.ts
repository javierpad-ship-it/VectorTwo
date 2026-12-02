/**
 * La nota «Mesa de decisión…» que la escritura de la mesa (07j E2) deja en cada registro que escribe. Puro y sin dependencias: lo usan el servidor
 * (`escritura.ts` de la mesa y `servicio-edicion.ts` de Por línea) y la pantalla de Por línea (`bloque-decision.tsx`).
 *
 * Tras la QA final de E2: una edición a mano en Por línea sobre una fila escrita por la mesa NO conserva esa nota (salvo que quien edita la escriba
 * distinta); si la conservara, la fila seguiría pareciendo escrita por la mesa aunque ya la fijó una persona.
 */

export const PREFIJO_NOTA_MESA = "Mesa de decisión";

/** ¿Es la nota que deja la escritura de la mesa? */
export const esNotaMesa = (nota: string | null | undefined): boolean => (nota ?? "").startsWith(PREFIJO_NOTA_MESA);

/** Lo que Por línea precarga en el campo «Nota» al editar una fila: la nota de la mesa no se precarga (queda vacío). */
export const notaParaEditar = (nota: string | null | undefined): string => (nota && !esNotaMesa(nota) ? nota : "");

/**
 * La nota que queda tras decidir a mano una fila en Por línea.
 *   - `pedida` ausente: volver a la propuesta la borra; si no, se conserva la anterior SALVO que sea la de la mesa (se borra).
 *   - `pedida` presente: la que se pide, salvo que sea la misma nota de la mesa que ya tenía la fila (la precargó una pantalla vieja): se borra.
 *   - `soloCrecimiento` (no cambia la decisión, la fila sigue escrita por quien la escribió): como antes, la pedida o la anterior.
 */
export function notaTrasEdicionManual(a: { anterior: string | null; pedida: string | null | undefined; volver: boolean; soloCrecimiento: boolean }): string | null {
  if (a.soloCrecimiento) return a.pedida === undefined ? a.anterior : a.pedida;
  if (a.pedida === undefined) return a.volver || esNotaMesa(a.anterior) ? null : a.anterior;
  if (a.pedida !== null && esNotaMesa(a.pedida) && a.pedida === a.anterior) return null;
  return a.pedida;
}
