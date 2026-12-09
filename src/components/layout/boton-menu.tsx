import type { Ref } from "react";

/** id del `<aside>` del menú (`sidebar.tsx`), al que apunta el `aria-controls` del botón ☰. */
export const ID_MENU_PRINCIPAL = "menu-principal";

/**
 * Botón ☰ de la cabecera del celular (UX 5, §3.7; decisión 447). Presentacional y sin ganchos, para probarlo con `renderToStaticMarkup`
 * fuera de `AppShell`.
 *
 * - 44 px siempre que se ve: solo aparece por debajo de 1024 px (la cabecera, `lg:hidden`, mide 56 px), así que no se ata a `tactil:`.
 * - `aria-expanded` dice si el menú está abierto y `aria-controls` apunta al `<aside id="menu-principal">`.
 * - `ref` (React 19 lo recibe como prop) lo usa `AppShell` para devolverle el foco al cerrar el menú con Esc o con el fondo.
 */
export function BotonMenu({ abierto, onAbrir, ref }: { abierto: boolean; onAbrir: () => void; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onAbrir}
      aria-label="Abrir menú"
      aria-expanded={abierto}
      aria-controls={ID_MENU_PRINCIPAL}
      className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-borde text-lg text-tinta hover:bg-neutro-suave focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca"
    >
      <span aria-hidden="true">☰</span>
    </button>
  );
}
