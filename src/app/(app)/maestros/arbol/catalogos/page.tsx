import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { CatalogosPanel } from "./catalogos-panel";

export const metadata = { title: "Catálogos del árbol" };

export default async function CatalogosPage() {
  const r = await perfilActual();
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  // UX 6 (§3.5.2): la pestaña va en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <CatalogosPanel rol={r.rol} />
    </Suspense>
  );
}
