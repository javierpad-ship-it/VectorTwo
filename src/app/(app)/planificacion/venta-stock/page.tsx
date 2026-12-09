import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { VentaStockPanel } from "./venta-stock-panel";

export const metadata = { title: "Carga de venta y stock" };

export default async function VentaStockPage() {
  const r = await perfilActual();
  // Solo admin y planner: venta y costo son cifras de planificación (M5, requirePlanner en toda la API).
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  // UX 6 (§3.5.2): la pestaña va en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <VentaStockPanel />
    </Suspense>
  );
}
