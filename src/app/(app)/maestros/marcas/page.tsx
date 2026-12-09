import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { MarcasPanel } from "./marcas-panel";

export const metadata = { title: "Marcas y agrupaciones" };

export default async function MarcasPage() {
  const r = await perfilActual();
  // Admin y planner (decisión M2: el comprador no ve marcas; pregunta abierta 7).
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  // UX 6 (§3.5.2): el panel lee la pestaña y el foco de la URL (`?pestana=gml&nodo=<id>` desde el árbol sigue abriendo lo mismo):
  // useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <MarcasPanel rol={r.rol} />
    </Suspense>
  );
}
