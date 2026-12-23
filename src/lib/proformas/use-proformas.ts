"use client";

import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import type { ProformaInternaApi } from "./tipos-api";

export const URL_PROFORMAS = "/api/compras/proformas";

/** Todas las líneas de Proformas (`GET /api/compras/proformas`, los cuatro roles). Se filtran y se suman en el navegador, con `agregarProforma`. */
export function useProformas() {
  return useLectura<ProformaInternaApi>(URL_PROFORMAS, true);
}
