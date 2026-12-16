/**
 * SEG 1 (D-08, decisión 509): de dónde llega una petición a `/api`. Puro, sin `server-only` y sin importar nada de la app: lo usan los
 * guards (`src/lib/auth/guard.ts`, con `headers()`) y la subida de fotos (`src/lib/fotos/validar.ts`, segunda barrera), y lo prueban los
 * tests sin servidor.
 *
 * El chequeo va en los guards y NO en el matcher de `src/proxy.ts`: si el proxy corriera sobre `/api`, Next clonaría y guardaría en memoria
 * el cuerpo de cada petición antes de autenticar, con un tope de 10 MB y corte silencioso (`proxyClientMaxBodySize`). Ficha SEG 1 §3.3.
 */

/** Datos de la petición para decidir el `Origin` (las cabeceras que pone el proxy de Railway y, si se tiene, la URL). */
export type CabecerasOrigen = { origin: string | null; host: string | null; forwardedHost: string | null; urlHost?: string };

export type DatosOrigen = CabecerasOrigen & { secFetchSite: string | null };

/** Sin `Origin` (clientes que no son navegador) pasa; con `Origin`, su host debe ser el del propio sitio. `"null"` o mal formado: no. */
export function origenPermitido(c: CabecerasOrigen): boolean {
  if (c.origin === null || c.origin === "") return true;
  let host: string;
  try {
    host = new URL(c.origin).host;
  } catch {
    return false;
  }
  const propios = [c.forwardedHost?.split(",")[0]?.trim(), c.host, c.urlHost].filter((h): h is string => !!h);
  return propios.includes(host);
}

/** Valores de `Sec-Fetch-Site` que pasan. `same-site` NO: no se sabe si `up.railway.app` está en la Public Suffix List. */
const SEC_FETCH_SITE_PERMITIDOS: ReadonlySet<string> = new Set(["same-origin", "none"]);

/**
 * `null` = pasa; `"origen_no_permitido"` = se rechaza. No depende del método. En este orden:
 *   1. con `Sec-Fetch-Site`: solo `same-origin` y `none` pasan (`same-site`, `cross-site` o cualquier otro valor se rechazan);
 *   2. sin ella, con `Origin`: tiene que pasar `origenPermitido` (ajeno, mal formado o `"null"` se rechazan);
 *   3. sin ninguna de las dos: pasa (curl, scripts, el chequeo de salud; no traen la cookie solos).
 */
export function rechazoPorOrigen(d: DatosOrigen): null | "origen_no_permitido" {
  if (d.secFetchSite !== null && d.secFetchSite !== "") {
    return SEC_FETCH_SITE_PERMITIDOS.has(d.secFetchSite.trim().toLowerCase()) ? null : "origen_no_permitido";
  }
  if (d.origin !== null && d.origin !== "") {
    return origenPermitido(d) ? null : "origen_no_permitido";
  }
  return null;
}

/** El host del `Origin` para el log (nunca la URL completa ni cookies); `null` si falta o no es una URL. */
export function hostDeOrigen(origin: string | null): string | null {
  if (!origin) return null;
  try {
    return new URL(origin).host || null;
  } catch {
    return null;
  }
}
