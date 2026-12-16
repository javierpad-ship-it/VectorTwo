import type { NextConfig } from "next";
import { cabecerasDeSeguridad, cspSoloObservar } from "./src/lib/seguridad/cabeceras";

/**
 * Cabeceras de seguridad para todas las rutas (`/:path*`, también `/api` y los
 * estáticos). Su definición y el porqué de cada una viven en
 * `src/lib/seguridad/cabeceras.ts`. La CSP completa (sin nonce) va aplicada desde
 * `0.36.0 · SEG 1` (decisión 509); el interruptor `CSP_SOLO_OBSERVAR=1` vuelve a
 * solo observar y se lee AL CONSTRUIR (`headers()` queda en el routes-manifest:
 * cambiarlo exige un build nuevo). La etapa 2 (nonce en `src/proxy.ts`, `/login`
 * dinámica) está en `docs/seguridad/`.
 */
const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: cabecerasDeSeguridad({
          isDev: process.env.NODE_ENV === "development",
          supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
          soloObservar: cspSoloObservar(process.env.CSP_SOLO_OBSERVAR),
        }),
      },
    ];
  },
};

export default nextConfig;
