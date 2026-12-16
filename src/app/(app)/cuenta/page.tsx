import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { CuentaPanel } from "./cuenta-panel";

export const metadata = { title: "Mi cuenta" };

/**
 * SEG 1 (§4.1, decisión 509): «Mi cuenta», para los cuatro roles. Los datos propios en solo lectura y el cambio de la propia contraseña
 * (`POST /api/cuenta/clave`). La ruta entra en `NAV_SECTIONS` con `enMenu: false` (todos los roles) y su entrada va en el pie del menú.
 */
export default async function CuentaPage() {
  const r = await perfilActual();
  if (r.estado !== "ok") redirect("/");
  return <CuentaPanel perfil={{ nombre: r.perfil.nombre, email: r.perfil.email, rol: r.rol }} />;
}
