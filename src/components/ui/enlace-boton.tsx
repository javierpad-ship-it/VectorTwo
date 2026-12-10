import Link from "next/link";
import type { ComponentProps } from "react";
import { clasesBoton, type Tamano, type Variante } from "@/components/ui/button";

/**
 * UX 7 (§3.2.2, decisión 463): un enlace que se ve y se toca como un botón del kit. Es un `Link` de Next con las clases de `clasesBoton`
 * (foco visible con teclado y 44 px en táctil) y las demás props tal cual: **no fija `prefetch`**, así que se comporta igual que el `<Link>`
 * que reemplaza. Mismos valores por defecto que `Button` (`primario`, `md`).
 *
 * No va dentro de listas, tablas ni tarjetas: ahí sigue `EnlaceFila` con `clasesBoton()` (decisión 453). Un `<a>` que no es navegación
 * interna (un `mailto:`) sigue con `clasesBoton()`.
 */
export function EnlaceBoton({ variante = "primario", tamano = "md", className = "", ...props }: ComponentProps<typeof Link> & { variante?: Variante; tamano?: Tamano }) {
  return <Link {...props} className={clasesBoton({ variante, tamano, className })} />;
}
