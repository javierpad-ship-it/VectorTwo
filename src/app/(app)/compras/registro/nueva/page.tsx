import { redirect } from "next/navigation";
import { perfilActual } from "@/lib/auth/guard";

export const metadata = { title: "Nueva compra" };

/**
 * `/compras/registro/nueva` (ficha 08g §4.1, los tres roles): la captura vive en el panel de Compras con `?nueva=1`, como el importador
 * (`?importar=1`), para que al guardar abra el detalle de la compra creada con su mensaje y sus avisos sin perderlos al navegar. Esta ruta
 * existe para el enlace de la ficha y redirige.
 */
export default async function NuevaCompraPage() {
  const r = await perfilActual();
  if (r.estado !== "ok") redirect("/");
  redirect("/compras/registro?nueva=1");
}
