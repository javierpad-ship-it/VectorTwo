"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import type { ResumenSeguimientoApi } from "@/lib/seguimiento/tipos-api";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { URL_RESUMEN_SEGUIMIENTO, vistaAvisoSeguimiento } from "./vista-aviso";

/** El aviso ya resuelto: `Alert` ámbar con el texto y «Revisar»; nada si no hay desvíos sin revisar. */
export function AvisoSeguimientoVista({ resumen }: { resumen: ResumenSeguimientoApi | null }) {
  const v = vistaAvisoSeguimiento(resumen);
  if (v.tipo === "nada") return null;
  return (
    <Alert tono="aviso">
      {v.texto}{" "}
      <Link href={v.enlace} className="font-medium underline underline-offset-2">
        Revisar
      </Link>
    </Alert>
  );
}

/**
 * Lee `GET /api/seguimiento/resumen` (ficha 07i, §4.3) y pinta el aviso «N desvíos del plan sin revisar». Solo se monta para admin y planner. Mientras
 * carga no ocupa lugar; si la lectura falla no pinta nada (el resumen nunca da `5xx` y el aviso no debe romper ni tapar la pantalla que lo aloja).
 */
export function AvisoSeguimiento() {
  const lectura = useLectura<ResumenSeguimientoApi>(URL_RESUMEN_SEGUIMIENTO);
  if (lectura.error || !lectura.datos) return null;
  return <AvisoSeguimientoVista resumen={lectura.datos} />;
}
