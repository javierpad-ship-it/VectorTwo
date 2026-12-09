import { Suspense } from "react";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { SeguimientoPanel } from "./seguimiento-panel";

export const metadata = { title: "Seguimiento mensual" };

export default async function SeguimientoPage() {
  const r = await perfilActual();
  // Solo admin y planner (ficha 07i, §4.2): compara la venta real con el plan; toda la API va con `requirePlanner`. El comprador vuelve a Inicio.
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  // El panel guarda la referencia, el segmento, la vista, los filtros y el GML abierto en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <SeguimientoPanel />
    </Suspense>
  );
}
