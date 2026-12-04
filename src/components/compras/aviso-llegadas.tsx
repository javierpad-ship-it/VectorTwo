"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import type { ResumenLlegadasApi } from "@/lib/compras/agrupadores/tipos-api";
import { useResumenLlegadas } from "@/lib/compras/agrupadores/use-llegadas";
import { vistaAvisoLlegadas } from "./agrupadores/vista-por-cerrar";

/**
 * La alerta ya resuelta (ficha 08e §5.1): `Alert` ámbar con la frase de Javier en negrita, las cifras y «Revisar». «Revisar» abre la
 * pestaña «Por cerrar» (`href`) o, dentro de Viajes y embarques, cambia de pestaña (`onRevisar`). Sin llegadas vencidas no pinta nada.
 */
export function AvisoLlegadasVencidasVista({ resumen, onRevisar }: { resumen: ResumenLlegadasApi | null | undefined; onRevisar?: () => void }) {
  const v = vistaAvisoLlegadas(resumen);
  if (v.tipo === "nada") return null;
  const clase = "inline-flex min-h-11 items-center font-semibold underline underline-offset-2 sm:min-h-0";
  return (
    <div data-aviso-llegadas="">
      <Alert tono="aviso">
        <strong className="block">{v.titulo}</strong>
        <span className="block break-words">
          {v.detalle}{" "}
          {onRevisar ? (
            <button type="button" onClick={onRevisar} className={clase}>
              Revisar
            </button>
          ) : (
            <Link href={v.enlace} className={clase}>
              Revisar
            </Link>
          )}
        </span>
      </Alert>
    </div>
  );
}

/**
 * Lee `GET /api/compras/llegadas/resumen` y pinta la alerta «Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar».
 * Solo se monta para admin y planner (la ruta va con `requirePlanner`): en Inicio y en las cabeceras de Huecos, Flujo mensual y Compras.
 * Mientras carga no ocupa lugar; con 0 llegadas, con `no_disponible` o si la lectura falla no pinta nada (nunca rompe la pantalla).
 */
export function AvisoLlegadasVencidas() {
  const lectura = useResumenLlegadas(true);
  if (lectura.error || !lectura.datos) return null;
  return <AvisoLlegadasVencidasVista resumen={lectura.datos} />;
}
