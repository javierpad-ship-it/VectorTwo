import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeGestionarUsuarios, puedeVerUsuarios } from "@/lib/auth/roles";
import { UsuariosPanel } from "./usuarios-panel";

export const metadata = { title: "Usuarios" };

export default async function UsuariosPage() {
  const r = await perfilActual();
  // El admin gestiona; el gerente de compras entra en solo lectura (00b, decisión 277).
  if (r.estado !== "ok" || !puedeVerUsuarios(r.rol)) redirect("/");
  return <UsuariosPanel actorId={r.perfil.id} soloLectura={!puedeGestionarUsuarios(r.rol)} />;
}
