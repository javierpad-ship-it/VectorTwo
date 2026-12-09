/**
 * Vaciado de la caché de catálogos por cambios de la sesión de Supabase en la misma pestaña (ficha UX 6, §3.3.2, menor 7). Sin React:
 * recibe el cliente de autenticación, a quién pertenece hoy lo guardado y cómo vaciar.
 *
 * La defensa de fondo sigue siendo la clave por perfil y rol (lo de otro usuario nunca se entrega); esto además suelta la memoria en
 * cuanto la sesión deja de ser la del dueño.
 */

/** Lo mínimo del cliente de Supabase Auth que se usa (`supabaseBrowser().auth`). */
export type AuthSesion = {
  onAuthStateChange(oyente: (evento: string, sesion: { user: { id: string } } | null) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
};

/**
 * ¿Hay que vaciar? Siempre al salir (`SIGNED_OUT`). Con un dueño en la caché, también ante cualquier evento cuya sesión sea de otro
 * usuario o no tenga usuario (p. ej. `SIGNED_IN` de otra cuenta en la misma pestaña). `perfiles.id` es el id del usuario de Auth.
 */
export function debeVaciarPorSesion(evento: string, usuarioSesion: string | null, perfilDueno: string | null): boolean {
  if (evento === "SIGNED_OUT") return true;
  if (perfilDueno === null) return false;
  return usuarioSesion !== perfilDueno;
}

/**
 * Se suscribe a los cambios de sesión y vacía cuando corresponde. Devuelve la función para soltar la suscripción.
 *
 * Seguridad M1: con `cerrar`, `SIGNED_OUT` cierra la caché (vacía y no deja guardar al dueño que salió) en vez de solo vaciarla; con
 * `abrir`, `SIGNED_IN` la vuelve a abrir (después de vaciar si la sesión es de otro usuario).
 */
export function vigilarSesion(
  auth: AuthSesion,
  perfilDueno: () => string | null,
  vaciar: () => void,
  acciones: { cerrar?: () => void; abrir?: () => void } = {},
): () => void {
  const { data } = auth.onAuthStateChange((evento, sesion) => {
    if (evento === "SIGNED_OUT" && acciones.cerrar) acciones.cerrar();
    else if (debeVaciarPorSesion(evento, sesion?.user.id ?? null, perfilDueno())) vaciar();
    if (evento === "SIGNED_IN") acciones.abrir?.();
  });
  return () => data.subscription.unsubscribe();
}
