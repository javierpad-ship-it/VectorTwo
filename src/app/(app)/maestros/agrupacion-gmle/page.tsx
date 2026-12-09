import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { AgrupacionGmlePanel } from "./agrupacion-gmle-panel";

export const metadata = { title: "Revisión de estacionalidad por línea" };

export default async function AgrupacionGmlePage() {
  const r = await perfilActual();
  // Admin y planner (M11: revisión de la planificación; el comprador no la ve ni por URL).
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  // UX 6 (§3.5.2): la pestaña y los filtros van en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <AgrupacionGmlePanel />
    </Suspense>
  );
}
