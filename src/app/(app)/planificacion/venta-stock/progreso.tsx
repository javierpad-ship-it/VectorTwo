"use client";

import { BarraProgreso as BarraDelKit } from "@/components/ui/barra-progreso";

/** Barra de avance accesible (role="progressbar"): la del kit, con el avance como fracción 0–1. */
export function BarraProgreso({ fraccion, etiqueta }: { fraccion: number; etiqueta: string }) {
  return <BarraDelKit porcentaje={fraccion * 100} etiqueta={etiqueta} />;
}
