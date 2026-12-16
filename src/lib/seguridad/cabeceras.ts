/**
 * Cabeceras de seguridad de todas las respuestas (`next.config.ts` las aplica a `/:path*`).
 * Funciones puras, sin `server-only` y sin importar nada de la app: las lee
 * `next.config.ts` al construir y las prueban los tests.
 *
 * CSP etapa 1 (auditoría de seguridad, S-04): SIN nonce y **aplicada desde `0.36.0 · SEG 1`** (decisión 509, D-07); antes iba en
 * `Content-Security-Policy-Report-Only`. El interruptor de emergencia `CSP_SOLO_OBSERVAR=1` (`soloObservar`) vuelve exactamente a lo de
 * antes: `frame-ancestors 'none'` aplicada y la completa en Report-Only. **El interruptor se lee al construir**: `headers()` de
 * `next.config.ts` se evalúa en `next build` y queda en `.next/routes-manifest.json`; `next start` no vuelve a leer la variable, así que
 * cambiarla exige un build nuevo. Solo vale `"1"`.
 *
 * Limita adónde puede enviar datos una inyección (`connect-src`, `img-src`), bloquea `object`, `base`, `form-action` e iframes, y cierra
 * los manejadores en atributo (`script-src-attr 'none'`), pero NO frena un `<script>` en línea (`'unsafe-inline'`): Next mete sus propios
 * `<script>` en línea (carga de RSC) y sin nonce no hay forma de distinguirlos; el nonce exige render dinámico en todas las páginas
 * (`/login` hoy es estática) y es la etapa 2, con nonce en `src/proxy.ts` y con Report-Only de vuelta para observarla antes de aplicarla.
 * Sin `report-uri`: no se manda nada a ningún tercero; las violaciones solo se ven en la consola. Un receptor propio (`/api/csp-report`)
 * sería la primera ruta de la API sin guard (el navegador no manda sesión) y una puerta anónima para llenar los logs.
 *
 * Supabase: `connect-src` lleva el origen `https://` del proyecto; la app no usa
 * Realtime (ningún `.channel(`), y aun así en CSP3 un origen `https://` también
 * admite `wss://` del mismo host. Las fuentes son de `next/font/google`, que las
 * sirve desde el propio origen (`font-src 'self'`). El `<iframe srcdoc sandbox>`
 * de la vista previa del correo a SA no pasa por `frame-src` (no se descarga) y
 * hereda esta política: su `<style>` en línea entra por `style-src`.
 *
 * `X-Robots-Tag: noindex, nofollow` (D-18) en toda respuesta, `/login` y `/api` incluidos. No hay `robots.txt` público (ficha SEG 1 §3.4).
 *
 * Guía de Next: node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md
 * («Without Nonces»). No se usa `upgrade-insecure-requests` (rompe subrecursos
 * en `http://localhost`; en producción ya manda HSTS).
 */

export type Cabecera = { key: string; value: string };

export type OpcionesCabeceras = {
  /** `NODE_ENV === "development"`: añade `'unsafe-eval'` (React en desarrollo) y `ws:` (HMR). */
  isDev: boolean;
  /** `NEXT_PUBLIC_SUPABASE_URL`; solo se usa su origen. Si falta o no es una URL, `connect-src` queda en `'self'`. */
  supabaseUrl?: string | undefined;
  /**
   * Interruptor de emergencia (`CSP_SOLO_OBSERVAR === "1"` en `next.config.ts`, leído al construir). `false` (lo normal): la CSP completa
   * va aplicada. `true`: solo `frame-ancestors 'none'` aplicada y la completa en Report-Only, como antes de SEG 1.
   */
  soloObservar?: boolean;
};

/** Origen (`https://xxx.supabase.co`) de la URL del proyecto, o `null` si no es una URL http(s) válida. */
export function origenDeSupabase(supabaseUrl: string | undefined): string | null {
  if (!supabaseUrl) return null;
  try {
    const url = new URL(supabaseUrl);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

/** Valor de la CSP de la etapa 1 (una sola línea, directivas separadas por `; `). */
export function construirCsp({ isDev, supabaseUrl }: Pick<OpcionesCabeceras, "isDev" | "supabaseUrl">): string {
  const origenSupabase = origenDeSupabase(supabaseUrl);
  const connect = ["'self'", ...(origenSupabase ? [origenSupabase] : []), ...(isDev ? ["ws://localhost:*", "ws://127.0.0.1:*"] : [])];
  // La foto grande del visor (08c) es una URL firmada de Storage, del mismo origen que el proyecto de Supabase.
  const img = ["'self'", "data:", "blob:", ...(origenSupabase ? [origenSupabase] : [])];
  const directivas = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    // Los manejadores en atributo (`onclick="…"`) no los usa ni React ni Next (React engancha con addEventListener):
    // cerrarlos frena el XSS más típico aunque `script-src` aún admita `<script>` en línea hasta la etapa 2.
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    `img-src ${img.join(" ")}`,
    "font-src 'self'",
    `connect-src ${connect.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "manifest-src 'self'",
    "worker-src 'self'",
  ];
  return directivas.join("; ");
}

/** La app no usa ninguna de estas funciones del navegador; `fullscreen` queda para el propio origen. */
export const PERMISSIONS_POLICY =
  "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), serial=(), accelerometer=(), gyroscope=(), magnetometer=(), midi=(), display-capture=(), fullscreen=(self)";

export function cabecerasDeSeguridad(opciones: OpcionesCabeceras): Cabecera[] {
  return [
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Sin `preload`: es irreversible y no aplica a `*.up.railway.app`; solo con dominio propio ya decidido.
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
    { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ...cabecerasCsp(opciones),
  ];
}

/**
 * La CSP según el interruptor. Aplicada: una sola cabecera con la política completa (ya lleva `frame-ancestors 'none'`). Solo observar:
 * `frame-ancestors 'none'` aplicada (anti clickjacking) y la completa en Report-Only.
 */
function cabecerasCsp(opciones: OpcionesCabeceras): Cabecera[] {
  if (opciones.soloObservar) {
    return [
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "Content-Security-Policy-Report-Only", value: construirCsp(opciones) },
    ];
  }
  return [{ key: "Content-Security-Policy", value: construirCsp(opciones) }];
}

/** `true` solo con el valor exacto `"1"` (`true`, `si` o vacío dejan la CSP aplicada). */
export function cspSoloObservar(valor: string | undefined): boolean {
  return valor === "1";
}
