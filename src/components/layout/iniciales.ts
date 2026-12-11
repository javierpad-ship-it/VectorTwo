/**
 * Iniciales del avatar del menú (UX 8): primera letra del primer y del último nombre («Javier Pérez» → «JP»; «Ana» → «A»). Sin nombre, la
 * primera letra del correo («jperez@…» → «J»). Siempre en mayúsculas; vacío solo si no hay ni nombre ni correo.
 */
export function iniciales(nombre: string | null | undefined, email: string | null | undefined): string {
  const palabras = (nombre ?? "")
    .trim()
    .split(/\s+/)
    .filter((p) => /\p{L}/u.test(p));
  const primeraLetra = (p: string) => p.match(/\p{L}/u)?.[0] ?? "";
  if (palabras.length > 0) {
    const primera = primeraLetra(palabras[0]);
    const ultima = palabras.length > 1 ? primeraLetra(palabras[palabras.length - 1]) : "";
    return (primera + ultima).toLocaleUpperCase("es");
  }
  const correo = (email ?? "").trim();
  return correo ? primeraLetra(correo).toLocaleUpperCase("es") : "";
}
