import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { esAdmin } from "@/lib/auth/roles";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { IaPanel } from "./ia-panel";

export const metadata = { title: "Motor de IA" };

export default async function MotorIaPage() {
  const r = await perfilActual();
  // Solo admin: la configuración, las evaluaciones y el uso del proveedor son del administrador (`requireAdmin` en `/api/ia/*`).
  if (r.estado !== "ok" || !esAdmin(r.rol)) redirect("/");
  // UX 6 (§3.5.2): la pestaña va en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <IaPanel />
    </Suspense>
  );
}
