import { MIN_PASSWORD } from "@/lib/usuarios/esquemas";

/**
 * Validación en pantalla de la contraseña nueva (diálogo «Cambiar contraseña» de Usuarios): el mismo mínimo que la API (`MIN_PASSWORD`) y las
 * dos copias iguales. Devuelve el mensaje del primer problema, o `null` si se puede enviar. La API vuelve a validar el mínimo.
 */
export function validarClaveNueva(clave: string, repetida: string): string | null {
  if (clave.length < MIN_PASSWORD) return `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`;
  if (clave !== repetida) return "Las dos contraseñas no coinciden.";
  return null;
}
