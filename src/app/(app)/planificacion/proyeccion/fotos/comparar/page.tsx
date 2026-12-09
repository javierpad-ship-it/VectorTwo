import { Suspense } from "react";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { CompararPanel } from "./comparar-panel";

export const metadata = { title: "Comparar proyecciones" };

/**
 * 07k E2a §12.5.6: Comparar dos proyecciones (la viva, una foto o el archivo anterior) en un año común. Mismo rol que Proyección y Fotos: admin,
 * planner y gerente de compras (la API exige `requirePlanner`); el comprador vuelve a Inicio (decisión 113). Hereda el permiso del menú por
 * prefijo (`/planificacion/proyeccion`), sin item propio.
 */
export default async function CompararProyeccionesPage() {
  const r = await perfilActual();
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  // El panel guarda A, B, año, nivel y filtros en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <CompararPanel />
    </Suspense>
  );
}
