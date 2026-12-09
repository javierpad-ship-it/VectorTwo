import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { TiendasPanel } from "./tiendas-panel";

export const metadata = { title: "Tiendas y aperturas" };

export default async function TiendasPage() {
  const r = await perfilActual();
  // Admin y planner (decisión M2–M4: el comprador no ve tiendas; pregunta abierta 9 de la ficha).
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  // UX 6 (§3.5.2): la pestaña y el filtro de estado van en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <TiendasPanel rol={r.rol} />
    </Suspense>
  );
}
