import Link from "next/link";
import type { ComponentProps } from "react";

/**
 * UX 6 (§3.2.4, decisión 453): el enlace de una fila, una tarjeta o una lista. Es un `Link` de Next con `prefetch={false}` **fijo** (aunque
 * quien lo use pase otro valor) y las demás props tal cual.
 *
 * Con los `loading.tsx`, Next precarga toda ruta dinámica cuyo enlace entra en la vista, y cada precarga pasa por el proxy y por
 * `perfilActual()`. Estos enlaces se repiten por decenas (60 filas del Registro o del Flujo) y casi siempre abren la misma ruta: la precarga
 * no adelanta nada y multiplica las peticiones. El clic navega igual; el `loading.tsx` de la sección da la señal.
 */
export function EnlaceFila(props: ComponentProps<typeof Link>) {
  return <Link {...props} prefetch={false} />;
}
