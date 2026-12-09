import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { ResponsablesPanel } from "./responsables-panel";

export const metadata = { title: "Responsables género-mundo" };

export default async function ResponsablesPage() {
  const r = await perfilActual();
  // Todos los roles entran (el comprador ve todo: el responsable es un filtro, no un permiso).
  if (r.estado !== "ok") redirect("/");
  // UX 6 (§3.5.2): el panel lee el filtro de la URL (`?responsable=<id>`, el enlace desde /usuarios, abre la matriz filtrada por ese
  // usuario): useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <ResponsablesPanel rol={r.rol} usuarioId={r.perfil.id} />
    </Suspense>
  );
}
