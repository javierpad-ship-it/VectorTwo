/**
 * SEG 1 (D-04, decisión 509): opciones de la cookie de sesión de Supabase. Sin `server-only`: lo usan el navegador (`browser.ts`), el
 * servidor (`server.ts`) y el proxy (`src/proxy.ts`), y los tres tienen que pasar exactamente lo mismo para que los atributos no alternen.
 *
 * Solo se suma `secure: true` en producción. `@supabase/ssr` mezcla `{ ...DEFAULT_COOKIE_OPTIONS, ...cookieOptions }`, así que se conservan
 * `path: "/"`, `sameSite: "lax"`, `httpOnly: false` y `maxAge` de 400 días. Nunca `httpOnly: true` (el cliente del navegador guarda y lee la
 * sesión con `document.cookie`: el login y «Cerrar sesión» dejarían de funcionar, ficha SEG 1 §3.1.4), nunca otro `maxAge` ni otro `sameSite`
 * (`Strict` rompería el enlace «Ver en Vector2» del correo). En el navegador, `process.env.NODE_ENV` queda fijado al construir.
 *
 * Cambiar estos atributos no cierra ninguna sesión: la cookie se reescribe con el mismo nombre, path y dominio en el siguiente refresco del
 * token y el navegador la reemplaza (ficha §3.1.1).
 */
export function opcionesCookieSesion(entorno: string | undefined = process.env.NODE_ENV): { secure?: true } {
  return entorno === "production" ? { secure: true } : {};
}
