import { Suspense } from "react";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { FlujoPanel } from "./flujo-panel";

export const metadata = { title: "Flujo mensual" };

export default async function FlujoPage() {
  const r = await perfilActual();
  // Los tres roles leen el flujo; los Parámetros y la alerta de llegadas vencidas se ocultan al comprador en el panel (la API los exige con requirePlanner).
  if (r.estado !== "ok") redirect("/");
  // El panel guarda la pestaña, los filtros y la fila abierta en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <FlujoPanel rol={r.rol} perfilId={r.perfil.id} />
    </Suspense>
  );
}
