import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { EstacionalidadPanel } from "./estacionalidad-panel";

export const metadata = { title: "Agrupaciones de estacionalidad" };

export default async function EstacionalidadPage() {
  const r = await perfilActual();
  // Admin y planner (M3: la estacionalidad es trabajo del planner; el comprador no la ve ni por URL).
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  // UX 6 (§3.5.2): el panel lee la pestaña de la URL (`?pestana=faltantes`, el enlace desde el árbol, abre lo mismo): useSearchParams pide
  // Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <EstacionalidadPanel rol={r.rol} />
    </Suspense>
  );
}
