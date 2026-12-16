"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import type { PerfilCliente } from "@/lib/auth/roles";
import { ProveedorCatalogos } from "@/lib/catalogos/contexto";
import { traerALaVista } from "@/components/ui/traer-a-la-vista";
import { anchoDeRuta, puedeVerRuta } from "@/lib/nav";
import { BotonMenu } from "./boton-menu";
import { Sidebar } from "./sidebar";

/** UX 10 · M1: el destino de «Saltar al contenido». Es el único `id="contenido"` de `src/`. */
export const ID_CONTENIDO = "contenido";

/** Enfoca `<main>` sin desplazar dos veces ni escribir `#contenido` en la URL, y después lo trae a la vista. */
function saltarAlContenido(e: MouseEvent<HTMLAnchorElement>) {
  e.preventDefault();
  const main = document.getElementById(ID_CONTENIDO);
  main?.focus({ preventScroll: true });
  traerALaVista(main, { bloque: "start" });
}

/** Desde este ancho el menú es la columna fija del escritorio (`lg:`): si la ventana llega a él con el menú del celular abierto, se cierra. */
const CONSULTA_ESCRITORIO = "(min-width: 1024px)";

export function AppShell({ perfil, children }: { perfil: PerfilCliente; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuAbierto, setMenuAbierto] = useState(false);
  // UX 5 (§3.7; decisión 447): al cerrar con Esc o con el fondo, el foco vuelve al ☰; al cerrar por un enlace, lo lleva la navegación.
  const botonMenu = useRef<HTMLButtonElement>(null);
  const devolverFoco = useRef(false);
  const cerrarMenu = useCallback((devolver: boolean) => {
    devolverFoco.current = devolver;
    setMenuAbierto(false);
  }, []);

  // El foco vuelve en un efecto, tras el render con el menú cerrado: hasta entonces la columna del ☰ está `inert` y no lo recibe.
  useEffect(() => {
    if (menuAbierto || !devolverFoco.current) return;
    devolverFoco.current = false;
    botonMenu.current?.focus();
  }, [menuAbierto]);

  // Si la ventana se ensancha a 1024 px con el menú abierto, se cierra: si no, el contenido quedaría `inert` en el escritorio.
  // El ☰ no se ve desde ese ancho, así que no se le devuelve el foco.
  useEffect(() => {
    if (!menuAbierto) return;
    const consulta = window.matchMedia(CONSULTA_ESCRITORIO);
    const alCambiar = (e: MediaQueryListEvent) => {
      if (e.matches) cerrarMenu(false);
    };
    consulta.addEventListener("change", alCambiar);
    return () => consulta.removeEventListener("change", alCambiar);
  }, [menuAbierto, cerrarMenu]);

  // Guard de navegación: si el rol no puede ver la ruta, vuelve al inicio.
  // Es comodidad de UI; la seguridad real está en los guards de /api.
  const permitida = puedeVerRuta(perfil.rol, pathname);
  useEffect(() => {
    if (!permitida) router.replace("/");
  }, [permitida, router]);

  return (
    // UX 6 (§3.3.2): el dueño (perfil y rol del layout) de los catálogos que guarda la caché de la pestaña, para el menú y la página.
    <ProveedorCatalogos perfil={perfil}>
      <div className="flex min-h-full flex-1">
        {/* UX 10 · M1 (decisión 499): el primer elemento enfocable de la app, antes del menú. Es un `<a>` nativo (un ancla de la misma página, no
            una navegación): el clic enfoca `<main>` sin escribir `#contenido` en la URL (las pantallas guardan su estado en ella, decisión 459).
            Con el menú del celular abierto queda inerte, como la columna a la que apunta (447). El relleno va con `focus:`: `not-sr-only`
            pone `padding: 0` después de `px-4`/`py-2`. */}
        <a
          href={`#${ID_CONTENIDO}`}
          inert={menuAbierto}
          onClick={saltarAlContenido}
          className="sr-only rounded-md bg-superficie text-sm font-medium text-marca-oscura shadow-lg focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:px-4 focus:py-2 focus-visible:outline-2 focus-visible:outline-marca tactil:min-h-11"
        >
          Saltar al contenido
        </a>
        <Suspense fallback={null}>
          <Sidebar perfil={perfil} abierto={menuAbierto} onCerrar={cerrarMenu} />
        </Suspense>
        {/* Con el menú abierto, la columna de contenido (cabecera y página) queda inerte: el tabulador no se escapa detrás del menú y el lector
            no lee lo tapado. El fondo «Cerrar menú» y el <aside> son hermanos de esta columna, así que siguen activos. */}
        <div className="flex min-w-0 flex-1 flex-col" inert={menuAbierto}>
          <header className="flex h-14 shrink-0 items-center gap-3 border-b border-borde bg-superficie px-4 lg:hidden">
            <BotonMenu ref={botonMenu} abierto={menuAbierto} onAbrir={() => setMenuAbierto(true)} />
            <Image src="/marca/logo-horizontal.png" alt="Vector Two" width={1200} height={340} className="h-7 w-auto" />
          </header>
          <main id={ID_CONTENIDO} tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none lg:px-8">
            {/* Informe de UX (A1): las pantallas de tablas (`ancho: "amplio"` en nav.ts) usan todo el ancho con tope de 1800 px; el resto, la columna de 1152 px. */}
            <div className={`mx-auto w-full ${anchoDeRuta(pathname) === "amplio" ? "max-w-[1800px]" : "max-w-6xl"}`}>
              {/* UX 6 (§3.2.2): en una ruta que el rol no ve, un aviso breve hasta que el efecto de arriba lleva a Inicio (antes, la columna en
                  blanco). Sigue sin pintar la página. */}
              {permitida ? children : <AvisoRutaNoPermitida />}
            </div>
          </main>
        </div>
      </div>
    </ProveedorCatalogos>
  );
}

/** UX 6 (§3.2.2): lo que se ve, en vez de la página, en una ruta que el rol no puede ver, mientras se vuelve al inicio. */
export function AvisoRutaNoPermitida() {
  return (
    <p role="status" className="py-10 text-center text-sm text-tinta-suave">
      Esta pantalla no está disponible para tu rol. Volviendo al inicio…
    </p>
  );
}
