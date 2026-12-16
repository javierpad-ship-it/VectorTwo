"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import type { ResumenAprobacionesApi } from "@/lib/compras/tipos-api";
import { useResumenAprobaciones } from "@/lib/compras/use-compras";
import { MarcaPendiente } from "@/components/inicio/marca-pendiente";
import { avisosAprobacion } from "./vista-etapas";

/**
 * Los avisos ya resueltos (ficha 08h §4.3): «Tienes 3 compras esperando tu aprobación como JPA» y «2 compras aprobadas por SA esperan su OC»,
 * cada uno con «Ver» hacia la lista ya filtrada. Sin nada pendiente no pinta nada. No bloquea nada.
 */
export function AvisoAprobacionesVista({ resumen }: { resumen: ResumenAprobacionesApi | null | undefined }) {
  const avisos = avisosAprobacion(resumen);
  if (avisos.length === 0) return null;
  return (
    <div data-aviso-aprobaciones="" className="space-y-2">
      {avisos.map((a) => (
        <Alert key={a.texto} tono="info">
          <span className="break-words">
            <strong>{a.texto}.</strong>{" "}
            <Link href={a.enlace} className="inline-flex items-center font-semibold underline underline-offset-2 tactil:min-h-11">
              Ver
            </Link>
          </span>
        </Alert>
      ))}
    </div>
  );
}

/**
 * Lee `GET /api/compras/aprobaciones/resumen` (todos los roles: la API responde 0 a quien no aprueba ni emite) y pinta los avisos en Inicio.
 * Si la lectura falla, lo dice con un `Alert` y «Reintentar» (nunca rompe la pantalla). UX 10 · M10: mientras carga deja la marca `cargando`, y
 * lo que muestra (también el error) lleva `data-pendiente`, para que «Pendientes» de Inicio sepa si decir «Sin pendientes».
 */
export function AvisoAprobaciones() {
  const lectura = useResumenAprobaciones(true);
  if (lectura.error) {
    return (
      <div data-pendiente="">
        <Alert tono="aviso" onCerrar={() => lectura.setError(null)} onReintentar={() => void lectura.recargar()}>
          No pudimos revisar si tienes compras por aprobar: {lectura.error}
        </Alert>
      </div>
    );
  }
  if (!lectura.datos) return <MarcaPendiente estado="cargando" />;
  if (avisosAprobacion(lectura.datos).length === 0) return null;
  return (
    <div data-pendiente="">
      <AvisoAprobacionesVista resumen={lectura.datos} />
    </div>
  );
}
