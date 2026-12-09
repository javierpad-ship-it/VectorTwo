"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Button, clasesBoton } from "@/components/ui/button";

/**
 * UX 6 (§3.2.2, decisión 452): el contenido común de `(app)/error.tsx`, `app/error.tsx` y `app/global-error.tsx`.
 *
 * - **Nunca muestra el mensaje del error** (en producción el de un error del servidor es genérico, pero uno lanzado en el cliente llega tal
 *   cual y podría llevar un dato). Solo el `digest` de Next, si viene, como «Código» para buscar en los registros (pregunta 8).
 * - «Reintentar» llama primero a `antesDeReintentar()` (vaciar los catálogos guardados en el navegador: uno con una forma inesperada podría
 *   ser la causa) y después a `retry()`, que vuelve a pedir y a pintar el segmento.
 * - El foco pasa al título al montar, para que el lector de pantalla lea qué pasó.
 */

export const TITULO_ERROR = "Algo falló al mostrar esta pantalla";
export const DETALLE_ERROR = "Puedes reintentar. Si vuelve a pasar, avisa al administrador con el código de abajo.";

/**
 * Punto de enganche de E2 (caché de catálogos, §3.3.1): antes de reintentar hay que vaciar los catálogos guardados en la memoria de la
 * pestaña.
 *
 * TODO(UX 6 · E2, integrador): cuando exista `src/lib/catalogos/instancia.ts`, importar `vaciarCatalogos` y llamarla aquí
 * (`vaciarCatalogos();`). Es el único sitio que hay que tocar: los tres archivos de error pasan por `crearReintento`.
 */
export function antesDeReintentar(): void {
  // Sin caché de catálogos en esta rama todavía: no hay nada que vaciar.
}

/** El manejador de «Reintentar»: primero `antes` (vaciar catálogos), después `retry`. Separado para probar el orden sin DOM. */
export function crearReintento(retry: () => void, antes: () => void = antesDeReintentar): () => void {
  return () => {
    antes();
    retry();
  };
}

/** El `digest` de Next si `error` es un `Error` que lo trae; si no, `null`. No lee nada más del error. */
export function codigoDeError(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  const digest = (error as Error & { digest?: unknown }).digest;
  return typeof digest === "string" && digest !== "" ? digest : null;
}

export function PantallaError({
  error,
  retry,
  conInicio = true,
  centrada = false,
}: {
  error: unknown;
  retry: () => void;
  /** «Ir al inicio» (no en `global-error`, que reemplaza al layout raíz: un enlace del router no tiene a dónde volver). */
  conInicio?: boolean;
  /** Centrada en la ventana (fuera de `AppShell`: la raíz y `global-error`). */
  centrada?: boolean;
}) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    console.error(error);
  }, [error]);
  useEffect(() => {
    titulo.current?.focus();
  }, []);
  const codigo = codigoDeError(error);
  const contenido = (
    <div className="w-full max-w-md rounded-xl border border-borde bg-superficie p-6 text-center shadow-sm">
      <h1 ref={titulo} tabIndex={-1} className="text-lg font-semibold text-tinta focus:outline-none">
        {TITULO_ERROR}
      </h1>
      <p className="mt-2 text-sm text-tinta-suave">{DETALLE_ERROR}</p>
      {codigo !== null && <p className="mt-3 font-mono text-xs text-tinta-suave">Código: {codigo}</p>}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button onClick={crearReintento(retry)}>Reintentar</Button>
        {conInicio && (
          <Link href="/" className={clasesBoton({ variante: "secundario" })}>
            Ir al inicio
          </Link>
        )}
      </div>
    </div>
  );
  if (centrada) return <main className="flex min-h-full flex-1 items-center justify-center px-4 py-10">{contenido}</main>;
  return <div className="flex justify-center py-10">{contenido}</div>;
}
