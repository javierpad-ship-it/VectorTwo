import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeDesignarAprobadores, puedeVerAprobadores } from "@/lib/auth/roles";
import { AprobadoresPanel } from "./aprobadores-panel";

export const metadata = { title: "Aprobadores de compras" };

/** Administración → Aprobadores de compras (ficha 08h §4.3): el admin designa; el gerente de compras la ve en solo lectura. */
export default async function AprobadoresPage() {
  const r = await perfilActual();
  if (r.estado !== "ok" || !puedeVerAprobadores(r.rol)) redirect("/");
  return <AprobadoresPanel soloLectura={!puedeDesignarAprobadores(r.rol)} />;
}
