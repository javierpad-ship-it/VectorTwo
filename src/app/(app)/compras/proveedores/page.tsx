import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { ProveedoresPanel } from "./proveedores-panel";

export const metadata = { title: "Proveedores" };

export default async function ProveedoresPage() {
  const r = await perfilActual();
  // Los tres roles ven y editan proveedores (decisión 28 de la ficha 08c); desactivar, eliminar y marcar intercompany son del planner y se
  // ocultan al comprador en el panel. La API los exige con requirePlanner / 403: ocultarlos es comodidad, no seguridad.
  if (r.estado !== "ok") redirect("/");
  // UX 6 (§3.5.2): el proveedor abierto y su pestaña van en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <ProveedoresPanel rol={r.rol} />
    </Suspense>
  );
}
