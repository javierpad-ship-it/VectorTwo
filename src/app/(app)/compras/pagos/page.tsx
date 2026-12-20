import { Suspense } from "react";
import { redirect } from "next/navigation";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { perfilActual } from "@/lib/auth/guard";
import { PagosPanel } from "./pagos-panel";

export const metadata = { title: "Pagos comprometidos" };

/**
 * /compras/pagos (ficha 08p, §4.5): lo que falta pagar a los proveedores por moneda, tipo y mes. Los cuatro roles la ven, descargan su Excel y
 * marcan pagado en las compras con OC emitida; [Desmarcar] solo sale a admin, planner y gerente (la API lo exige con `requirePlanner`). El guard
 * de la ruta es el de la sección Compras (`puedeVerRuta`, `nav.ts`).
 */
export default async function PagosPage() {
  const r = await perfilActual();
  if (r.estado !== "ok") redirect("/");
  // El panel guarda los filtros en la URL: `useSearchParams` pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <PagosPanel rol={r.rol} perfilId={r.perfil.id} />
    </Suspense>
  );
}
