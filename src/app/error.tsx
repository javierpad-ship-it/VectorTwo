"use client";

import { PantallaError } from "@/components/layout/pantalla-error";

/**
 * UX 6 (§3.2.2): lo que `(app)/error.tsx` no ve: un fallo en `(app)/layout.tsx` (p. ej. `perfilActual()` no pudo leer `perfiles`), en
 * `AppShell` o en `/login`. Mismo contenido, centrado y sin menú.
 */
export default function ErrorRaiz({ error, retry }: { error: unknown; retry: () => void }) {
  return <PantallaError error={error} retry={retry} centrada />;
}
