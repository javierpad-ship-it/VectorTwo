import { Suspense } from "react";
import { redirect } from "next/navigation";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { perfilActual } from "@/lib/auth/guard";
import { NecesidadesPanel } from "./necesidades-panel";

export const metadata = { title: "Necesidades de compra" };

/**
 * /compras/necesidades (ficha 08l, §4): qué comprar para mantener cada GMLam entre el punto de reposición y el IMI objetivo. Los cuatro roles la
 * ven (decisión 512); «Guardar como predeterminados» se oculta al comprador en el panel y la API lo exige con `requirePlanner`.
 */
export default async function NecesidadesPage() {
  const r = await perfilActual();
  if (r.estado !== "ok") redirect("/");
  // El panel guarda los parámetros, los filtros y la vista en la URL: `useSearchParams` pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <NecesidadesPanel rol={r.rol} perfilId={r.perfil.id} />
    </Suspense>
  );
}
