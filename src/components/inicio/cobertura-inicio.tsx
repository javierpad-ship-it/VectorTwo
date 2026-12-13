"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { URL_COBERTURA } from "./vista-cobertura";

/**
 * La cobertura de Inicio, leída UNA vez por visita (UX 8, §3.1; regla 6): `CoberturaInicioProvider` hace el único `useLectura` de
 * `/api/cobertura` y lo reparte por contexto a la línea de descuadre de la cabecera y a la sección «Cobertura de líneas». `page.tsx` lo pone
 * alrededor de todo Inicio (los componentes de servidor pasan como `children`). `recargar` («Reintentar» de la sección) refresca a los dos.
 */

/** Más que el presupuesto en frío de la ruta (4 s, ficha 16 §5.10): si no responde en este plazo, se ofrece «Reintentar» en vez de un esqueleto eterno. */
export const PLAZO_COBERTURA_MS = 45_000;

export type CoberturaInicio = {
  datos: CoberturaApi | null;
  error: string | null;
  recargar: () => Promise<void>;
};

const Contexto = createContext<CoberturaInicio | null>(null);

/** `activo={false}` (sin perfil válido) no pide nada. */
export function CoberturaInicioProvider({ activo = true, children }: { activo?: boolean; children: ReactNode }) {
  const { datos, error, recargar } = useLectura<CoberturaApi>(activo ? URL_COBERTURA : null, false, PLAZO_COBERTURA_MS);
  return <Contexto.Provider value={{ datos, error, recargar }}>{children}</Contexto.Provider>;
}

/** La lectura compartida. Fuera del proveedor es un error de programación (habría dos lecturas o ninguna). */
export function useCoberturaInicio(): CoberturaInicio {
  const c = useContext(Contexto);
  if (c === null) throw new Error("useCoberturaInicio va dentro de <CoberturaInicioProvider>");
  return c;
}
