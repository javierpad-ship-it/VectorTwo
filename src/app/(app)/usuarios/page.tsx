import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { puedeGestionarUsuarios, puedeVerUsuarios } from "@/lib/auth/roles";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { UsuariosPanel } from "./usuarios-panel";

export const metadata = { title: "Usuarios" };

export default async function UsuariosPage() {
  const r = await perfilActual();
  // El admin gestiona; el gerente de compras entra en solo lectura (00b, decisión 277).
  if (r.estado !== "ok" || !puedeVerUsuarios(r.rol)) redirect("/");
  // SEG 1 (§4.3): la pestaña «Historial» (solo admin) va en la URL (`?pestana=historial`): useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <UsuariosPanel actorId={r.perfil.id} soloLectura={!puedeGestionarUsuarios(r.rol)} />
    </Suspense>
  );
}
