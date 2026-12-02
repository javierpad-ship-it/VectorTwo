import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { Importador } from "./importador";

export const metadata = { title: "Migración del prototipo (una vez)" };

export default async function MesaImportarPage() {
  const r = await perfilActual();
  // Solo admin (ficha 07j, §4.6): la API del importador va con `requireAdmin`. El planner y el comprador vuelven a Inicio.
  if (r.estado !== "ok" || r.rol !== "admin") redirect("/");
  return <Importador />;
}
