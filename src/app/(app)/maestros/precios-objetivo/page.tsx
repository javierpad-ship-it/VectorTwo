import { Suspense } from "react";
import { EsqueletoPagina } from "@/components/ui/esqueleto";
import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";
import { PreciosObjetivoPanel } from "./precios-objetivo-panel";

export const metadata = { title: "Precios objetivo" };

export default async function PreciosObjetivoPage() {
  const r = await perfilActual();
  // Los tres roles entran (decisión 270): el comprador consulta para negociar; definir, importar y guardar parámetros se le ocultan en el
  // panel y la API los exige con requirePlanner (ocultarlos es comodidad, no seguridad).
  if (r.estado !== "ok") redirect("/");
  // El panel lee la pestaña y los filtros del historial de la URL: useSearchParams pide Suspense.
  return (
    <Suspense fallback={<EsqueletoPagina />}>
      <PreciosObjetivoPanel rol={r.rol} />
    </Suspense>
  );
}
