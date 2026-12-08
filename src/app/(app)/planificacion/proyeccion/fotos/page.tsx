import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { FotosPanel } from "./fotos-panel";

export const metadata = { title: "Fotos de la proyección" };

/**
 * 07k §4.2: las fotos de la proyección viva (mensuales, guardadas a mano, de aprobación y de cierre de año) y el archivo anterior. Mismo rol que
 * Proyección: admin, planner y gerente de compras (la API exige `requirePlanner`); el comprador vuelve a Inicio (decisión 113).
 */
export default async function FotosProyeccionPage() {
  const r = await perfilActual();
  if (r.estado !== "ok" || !puedeEditarMaestros(r.rol)) redirect("/");
  return <FotosPanel />;
}
