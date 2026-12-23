import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_VIAJE_ACTIVO, parsearViajeActivo } from "@/components/compras/agrupadores/vista-agrupadores";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { perfilActual } from "@/lib/auth/guard";
import { ProformasPanel } from "./proformas-panel";

export const metadata = { title: "Proformas" };

/**
 * /compras/proformas (ficha 08q, E1): Compras por viaje y Proforma interna. Solo lectura, para los cuatro roles, con costos y descarga. El guard
 * de la ruta es el de la sección Compras (`puedeVerRuta`, `nav.ts`); la API lo exige con `requireUser`.
 */
export default async function ProformasPage() {
  const r = await perfilActual();
  if (r.estado !== "ok") redirect("/");
  // El viaje activo es una preferencia por navegador: aquí solo se valida su formato y ninguna ruta de la API lo lee (decisión 130).
  const viajeActivo = parsearViajeActivo((await cookies()).get(COOKIE_VIAJE_ACTIVO)?.value);
  // El panel guarda los filtros en la URL: `useSearchParams` pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <ProformasPanel perfilId={r.perfil.id} viajeActivoInicial={viajeActivo} />
    </Suspense>
  );
}
