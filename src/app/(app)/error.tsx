"use client";

import { PantallaError } from "@/components/layout/pantalla-error";

/**
 * UX 6 (§3.2.2): un fallo al pintar una pantalla de `(app)`. Sale dentro de `AppShell` (el menú sigue). «Reintentar» vacía los catálogos y
 * llama a `retry()`; nunca se muestra el mensaje del error, solo el `digest` como código. No ve los fallos de `(app)/layout.tsx` ni de
 * `AppShell`: esos suben a `src/app/error.tsx`.
 */
export default function ErrorApp({ error, retry }: { error: unknown; retry: () => void }) {
  return <PantallaError error={error} retry={retry} />;
}
