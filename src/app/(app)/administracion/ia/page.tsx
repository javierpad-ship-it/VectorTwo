import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { esAdmin } from "@/lib/auth/roles";
import { IaPanel } from "./ia-panel";

export const metadata = { title: "Motor de IA" };

export default async function MotorIaPage() {
  const r = await perfilActual();
  // Solo admin: la configuración, las evaluaciones y el uso del proveedor son del administrador (`requireAdmin` en `/api/ia/*`).
  if (r.estado !== "ok" || !esAdmin(r.rol)) redirect("/");
  return <IaPanel />;
}
