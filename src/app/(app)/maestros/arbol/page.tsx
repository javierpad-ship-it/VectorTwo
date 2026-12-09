import { Suspense } from "react";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { ArbolPanel } from "./arbol-panel";

export const metadata = { title: "Árbol de producto" };

export default async function ArbolPage() {
  const r = await perfilActual();
  if (r.estado !== "ok") redirect("/");
  // UX 6 (§3.5.2): la pestaña y el filtro de nivel van en la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <ArbolPanel rol={r.rol} />
    </Suspense>
  );
}
