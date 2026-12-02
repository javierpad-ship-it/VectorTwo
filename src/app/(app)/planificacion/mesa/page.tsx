import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { MesaPanel } from "./mesa-panel";

export const metadata = { title: "Mesa de decisión anual" };

export default async function MesaPage() {
  const r = await perfilActual();
  // Solo admin y planner (ficha 07j, §4.1; decisión 113): toda la API va con `requirePlanner`. El comprador vuelve a Inicio.
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  // Año, grupo, filtros, lámina, proyección y pestaña viven en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<p className="py-10 text-center text-sm text-tinta-suave">Cargando…</p>}>
      <MesaPanel />
    </Suspense>
  );
}
