import type Link from "next/link";
import type { ComponentProps, MouseEventHandler, ReactNode } from "react";
import { Button, type Tamano } from "@/components/ui/button";
import { EnlaceBoton } from "@/components/ui/enlace-boton";

type BaseVolver = {
  /** El texto **sin** la flecha: «Volver a la lista». */
  children: ReactNode;
  /** Por defecto `secundario`. */
  variante?: "secundario" | "suave" | "fantasma";
  /** Por defecto `sm` (32 px; 44 en táctil). */
  tamano?: Tamano;
  className?: string;
};

/** Enlace: volver es cambiar la URL. */
type VolverEnlace = BaseVolver & { href: ComponentProps<typeof Link>["href"]; onClick?: MouseEventHandler<HTMLAnchorElement> };
/** Acción: volver tiene lógica (preguntar antes de salir sin guardar, llamar a `onVolver`). */
type VolverAccion = BaseVolver & { href?: undefined; onClick: () => void; disabled?: boolean };

export type PropsVolver = VolverEnlace | VolverAccion;

/**
 * UX 7 (§3.2.3, decisión 464): el «← Volver…» del kit. Pinta la flecha en un `span aria-hidden` seguido del texto: lo visible sigue siendo
 * «← Volver a la lista» y el nombre accesible pasa a ser «Volver a la lista» (sin «flecha izquierda»). Con `href` es un `EnlaceBoton`; sin
 * él, un `Button`. Por defecto `secundario` y `sm`, el aspecto de los «Volver» de Compras.
 *
 * Es el único sitio de `src` donde se escribe la flecha (prueba R-8 de `tests/ux7.botones.test.ts`).
 */
export function BotonVolver(props: PropsVolver) {
  const { children, variante = "secundario", tamano = "sm", className = "" } = props;
  const contenido = (
    <>
      <span aria-hidden="true">←</span>
      {children}
    </>
  );
  if (props.href !== undefined)
    return (
      <EnlaceBoton href={props.href} onClick={props.onClick} variante={variante} tamano={tamano} className={className}>
        {contenido}
      </EnlaceBoton>
    );
  return (
    <Button onClick={props.onClick} disabled={props.disabled} variante={variante} tamano={tamano} className={className}>
      {contenido}
    </Button>
  );
}
