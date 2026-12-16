/**
 * SEG 1 (§3.5.3 y §4.1, decisión 509): los avisos de sesiones de los cambios de contraseña, en un solo lugar para que el hito los pueda
 * corregir sin buscar. Si el hito BC-E1 muestra que cambiar la contraseña de otra persona NO cierra sus sesiones, `AVISO_SESIONES_OTRO` pasa
 * a «Sus sesiones abiertas siguen activas. Para sacarlo ya, desactiva la cuenta.» antes de cerrar el hito.
 */

/** Diálogo «Cambiar contraseña» del admin sobre otra persona (efecto de Auth: `admin.updateUserById` con contraseña). */
export const AVISO_SESIONES_OTRO = "Se cerrarán sus sesiones abiertas.";

/** «Mi cuenta»: aviso fijo, sin casilla, encima del botón. */
export const AVISO_SESIONES_PROPIAS = "Se cerrarán tus sesiones en otros dispositivos; este equipo sigue conectado.";

/** «Mi cuenta»: aviso de éxito. La pantalla no navega ni cierra la sesión. */
export const EXITO_CLAVE_PROPIA = "Listo: tu contraseña cambió. Este equipo sigue conectado; tus sesiones en otros dispositivos se cerraron.";

/** «Mi cuenta», `400 clave_actual_incorrecta`. */
export const MENSAJE_CLAVE_ACTUAL_INCORRECTA = "La contraseña actual no es correcta.";
