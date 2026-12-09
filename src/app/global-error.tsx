"use client";

import "./globals.css";
import { PantallaError } from "@/components/layout/pantalla-error";

/**
 * UX 6 (§3.2.2): reemplaza al layout raíz si este falla, así que trae su propio `<html>` y `<body>` y los estilos. Sin `metadata` (no se
 * admite en un componente de cliente): el título va con `<title>`. Mismo mensaje y «Reintentar» (vacía catálogos y `retry()`), sin «Ir al
 * inicio».
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <title>Algo falló · Vector Two</title>
        <PantallaError error={error} retry={retry} conInicio={false} centrada />
      </body>
    </html>
  );
}
