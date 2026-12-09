import { Suspense } from "react";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { esAdmin, puedeEditarMaestros } from "@/lib/auth/roles";
import { TableroPanel } from "./tablero-panel";

export const metadata = { title: "Aprobación de dirección" };

export default async function AprobacionDireccionPage() {
  const r = await perfilActual();
  // Admin, planner y gerente de compras (decisión 113): el tablero muestra venta, soles y proyección; toda la API va con `requirePlanner` y decidir,
  // con `requireAdmin`: el gerente lo ve en solo lectura, sin el botón de decidir (00b, decisión 280).
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  // El panel guarda la proyección, la comparada y los filtros en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <TableroPanel esAdmin={esAdmin(r.rol)} />
    </Suspense>
  );
}
