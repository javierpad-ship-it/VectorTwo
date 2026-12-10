/**
 * Texto corto al pie de un modal, junto a sus botones: qué falta para poder seguir o qué pasará al pulsar. En el celular el `title` de un
 * botón no se ve, así que el porqué va escrito aquí. `falta` (la persona pulsó y falta un dato) lo pinta en color de alerta. Se anuncia a
 * los lectores de pantalla (`role="status"`).
 */
export function AvisoPie({
  texto,
  falta = false,
}: {
  texto: string | null | undefined;
  falta?: boolean;
}) {
  if (!texto) return null;
  return (
    <p
      role="status"
      aria-live="polite"
      className={`w-full text-right text-xs ${falta ? "font-medium text-alerta" : "text-tinta-suave"}`}
    >
      {texto}
    </p>
  );
}
