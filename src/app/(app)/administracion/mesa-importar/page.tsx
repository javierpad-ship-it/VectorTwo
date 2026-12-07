import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { esAdmin } from "@/lib/auth/roles";
import { Importador } from "./importador";

export const metadata = { title: "Migración del prototipo (una vez)" };

export default async function MesaImportarPage() {
  const r = await perfilActual();
  // Solo admin (ficha 07j, §4.6): la API del importador va con `requireAdmin`. Los demás roles vuelven a Inicio.
  if (r.estado !== "ok" || !esAdmin(r.rol)) redirect("/");
  return <Importador />;
}
