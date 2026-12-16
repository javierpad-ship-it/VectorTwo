"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ETIQUETA_ROL, type PerfilCliente } from "@/lib/auth/roles";
import { hrefConFiltros } from "@/components/compras/filtros-compartidos";
import { esActivo, hrefDe, menuDe, type BloqueMenu, type BloquePlegable, type GrupoMenu } from "@/lib/nav";
import { APP_VERSION } from "@/lib/version";
import { ID_MENU_PRINCIPAL } from "./boton-menu";
import { BotonSalir } from "./boton-salir";
import { IconoBloque, IconoChevron, IconoCuenta } from "./iconos-menu";
import { iniciales } from "./iniciales";
import { useMenuPlegado } from "./menu-plegado";
import { MS_INTENCION_MENU, prefetchDeEnlace } from "./precarga-menu";

export function Sidebar({
  perfil,
  abierto,
  onCerrar,
}: {
  perfil: PerfilCliente;
  abierto: boolean;
  /**
   * Cierra el menú del celular (UX 5, §3.7; decisión 447). `devolverFoco`: `true` con Esc o el fondo (el foco vuelve al ☰), `false` al tocar un
   * enlace (lo lleva la navegación). Siempre desde una función explícita, nunca como manejador directo: el evento llegaría como `devolverFoco`.
   */
  onCerrar: (devolverFoco: boolean) => void;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const pestana = params.get("pestana");
  const enDetalleGm = params.has("gm");
  // UX 3 (§5): bloques plegables por rol. El menú solo esconde; el guard de rutas sigue siendo `puedeVerRuta` (app-shell) y la API.
  const bloques = menuDe(perfil.rol);
  // El bloque activo y la clave de navegación (§5.3: la pestaña solo cuenta en curvas) los calcula el hook.
  const { abiertos, alternar } = useMenuPlegado(perfil.rol, perfil.id, pathname, pestana, enDetalleGm);
  // UX 3 T9 (§3.2.2 punto 4): estando en Huecos, Flujo o Registro, las entradas de las otras dos llevan los filtros compartidos ya validados.
  const leerParametro = (clave: string) => params.get(clave);

  // UX 5 (§3.7): al abrir el menú en el celular, el foco pasa a su primer enlace («Vector Two, inicio»).
  const enlaceInicio = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (abierto) enlaceInicio.current?.focus();
  }, [abierto]);

  // Con el menú abierto en el celular, Esc lo cierra (como el fondo oscuro) y el foco vuelve al ☰.
  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar(true);
    };
    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [abierto, onCerrar]);

  return (
    <>
      {abierto && (
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={() => onCerrar(true)}
          className="fixed inset-0 z-30 bg-black/30 lg:hidden"
        />
      )}
      <aside
        id={ID_MENU_PRINCIPAL}
        // Cerrado en el celular, además de salir de la vista queda `invisible`: el teclado y el lector de pantalla no entran en un menú que no se ve.
        // `visibility` se anima con el desplazamiento solo al cerrar, así que el menú desaparece al terminar de salir. Al abrir pasa a visible
        // en el acto (UX 5): con la transición, el primer enlace seguiría oculto en el instante en que se le da el foco y no lo recibiría.
        // En escritorio (`lg:`) siempre está visible y queda fijo a la altura de la ventana (UX 8): el logo arriba y el perfil abajo no se
        // mueven, y solo la lista de en medio tiene scroll propio. 290 px; en el celular, nunca más del 85 % del ancho (se ve el fondo para cerrar).
        className={`menu-lateral fixed inset-y-0 left-0 z-40 flex w-[290px] max-w-[85vw] shrink-0 flex-col border-r border-[var(--menu-borde)] bg-[var(--menu-fondo)] text-[var(--menu-texto)] shadow-[8px_0_32px_var(--menu-sombra)] lg:visible lg:sticky lg:top-0 lg:bottom-auto lg:h-dvh lg:max-w-none lg:translate-x-0 ${
          abierto ? "visible translate-x-0" : "invisible -translate-x-full"
        } ${abierto ? "transition-[translate]" : "transition-[translate,visibility]"}`}
      >
        <div className="flex shrink-0 items-center border-b border-[var(--menu-borde)] px-5 py-4">
          <EnlaceMenu ref={enlaceInicio} href="/" onClick={() => onCerrar(false)} className="flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca" aria-label="Vector Two, inicio">
            <Image
              src="/marca/logo-horizontal.png"
              alt="Vector Two"
              width={1200}
              height={340}
              priority
              className="h-auto w-40"
            />
          </EnlaceMenu>
        </div>

        {/* UX 8: scroll vertical propio y nunca horizontal (el desplazamiento de 3 px al pasar el puntero no abre una barra). */}
        <nav aria-label="Menú principal" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-[13px] py-3 [scrollbar-width:thin]">
          {bloques.map((b) => {
            const grupos = b.grupos.map((g) => (
              <GrupoDelMenu
                key={g.title}
                bloque={b.id}
                grupo={g}
                etiquetadoPor={b.titulo ? `menu-titulo-${b.id}` : undefined}
                pathname={pathname}
                pestana={pestana}
                enDetalleGm={enDetalleGm}
                leerParametro={leerParametro}
                onCerrar={onCerrar}
              />
            ));
            // General (Inicio) no tiene título ni se pliega.
            if (!b.plegable || !b.titulo || b.id === "general") {
              return (
                <div key={b.id} data-bloque={b.id}>
                  {grupos}
                </div>
              );
            }
            const abierto = abiertos[b.id];
            // UX 3 (§5.4): el título es un botón sin encabezado (no mete cinco <h2> antes del <h1> de la página).
            // UX 8: la lista plegada no se quita del dibujo (así se anima la altura) pero queda `inert`: ni el teclado ni el lector de pantalla
            // entran en lo que no se ve. Plegada, el título dice cuántas entradas tiene el bloque para este rol.
            return (
              <div key={b.id} data-bloque={b.id} className="mt-[15px]">
                <button
                  type="button"
                  aria-expanded={abierto}
                  aria-controls={`menu-bloque-${b.id}`}
                  onClick={() => alternar(b.id as BloquePlegable)}
                  className="flex w-full items-center gap-2.5 rounded-lg bg-[var(--bloque-fondo)] p-2.5 text-left text-[15px] font-[750] text-[var(--bloque-tinta)] transition-[filter,box-shadow,translate] duration-200 ease-out hover:-translate-y-px hover:shadow-[0_3px_12px_var(--menu-sombra-titulo)] hover:saturate-[1.3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca motion-reduce:transition-none motion-reduce:hover:translate-y-0 tactil:min-h-11"
                >
                  <IconoBloque bloque={b.id} />
                  <span id={`menu-titulo-${b.id}`}>{b.titulo}</span>
                  {!abierto && (
                    <span className="text-[11px] font-semibold">
                      {b.total}
                      <span className="sr-only"> entradas</span>
                    </span>
                  )}
                  <IconoChevron abierto={abierto} />
                </button>
                <div
                  id={`menu-bloque-${b.id}`}
                  inert={!abierto}
                  className={`grid transition-[grid-template-rows,opacity] duration-[250ms] ease-out motion-reduce:transition-none ${
                    abierto ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  {/* La sangría y la línea vertical marcan que las entradas cuelgan del título; el `pr-1` deja sitio al desplazamiento de 3 px. */}
                  <div className="min-h-0 overflow-hidden">
                    <div className="mt-1.5 ml-[11px] border-l border-[var(--menu-linea)] pr-1 pl-[9px]">{grupos}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-[var(--menu-borde)] bg-[var(--menu-fondo-pie)] px-[17px] py-3.5">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] bg-[var(--menu-avatar-fondo)] text-xs font-[750] text-[var(--menu-avatar-texto)]"
            >
              {iniciales(perfil.nombre, perfil.email)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-bold" title={perfil.email}>
                {perfil.nombre || perfil.email}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--menu-secundario)]">{ETIQUETA_ROL[perfil.rol]}</div>
            </div>
          </div>
          {/* SEG 1 (QA, hallazgo 6): cada rótulo en una sola línea (`whitespace-nowrap`). En 256 px útiles no caben juntos «Mi cuenta», «Cerrar
              sesión» y una versión larga («v0.36.0 · SEG 1»): la fila se parte (`flex-wrap`) y la versión, con `ml-auto`, baja entera a la
              línea de abajo, a la derecha, en vez de partir los rótulos en dos renglones. Si la versión es corta, cabe todo en una línea. */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
            <div className="flex shrink-0 items-center gap-3">
              {/* SEG 1 (§4.1): «Mi cuenta» con ícono y rótulo, junto a «Cerrar sesión». El ícono es decorativo y el nombre lo da el texto; `title`
                  queda para cuando el menú se pliegue a solo íconos (UX 11). */}
              <EnlaceMenu
                href="/cuenta"
                onClick={() => onCerrar(false)}
                title="Mi cuenta"
                aria-current={pathname === "/cuenta" ? "page" : undefined}
                className="-mx-1 inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-1 py-1 text-xs text-[var(--menu-secundario)] transition-colors duration-200 hover:text-[var(--menu-hover-texto)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca aria-[current=page]:font-semibold aria-[current=page]:text-[var(--menu-activo-texto)] motion-reduce:transition-none tactil:min-h-11"
              >
                <IconoCuenta />
                <span>Mi cuenta</span>
              </EnlaceMenu>
              <BotonSalir variante="menu" className="whitespace-nowrap" />
            </div>
            {/* M16 (ficha 16 §4.2): la versión abre «Acerca de Vector2» (el estado de los módulos, que antes ocupaba Inicio). */}
            <EnlaceMenu
              href="/acerca"
              onClick={() => onCerrar(false)}
              className="inline-flex min-h-6 items-center rounded-sm px-1 font-mono text-[10px] ml-auto whitespace-nowrap text-[var(--menu-secundario)] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11"
            >
              <span className="sr-only">Acerca de Vector2, </span>v{APP_VERSION}
            </EnlaceMenu>
          </div>
        </div>
      </aside>
    </>
  );
}

/** Un grupo de un bloque: su subtítulo (si el bloque tiene varios grupos visibles) y sus entradas. */
function GrupoDelMenu({
  bloque,
  grupo,
  etiquetadoPor,
  pathname,
  pestana,
  enDetalleGm,
  leerParametro,
  onCerrar,
}: {
  bloque: BloqueMenu;
  grupo: GrupoMenu;
  /** id del título del bloque, para etiquetar la lista cuando el grupo no tiene subtítulo. */
  etiquetadoPor: string | undefined;
  pathname: string;
  pestana: string | null;
  enDetalleGm: boolean;
  /** Lee la URL actual; solo lo usa `hrefConFiltros`, que valida cada valor antes de copiarlo (M-12). */
  leerParametro: (clave: string) => string | null;
  onCerrar: (devolverFoco: boolean) => void;
}) {
  const idSubtitulo = grupo.subtitulo ? `menu-grupo-${bloque}-${slug(grupo.subtitulo)}` : undefined;
  return (
    <div>
      {/* Separador visual, no botón: Decidir, Proyección, Datos, Consulta y Configuración solo agrupan. */}
      {grupo.subtitulo && (
        <p id={idSubtitulo} className="px-2.5 pt-3 pb-1 text-[11px] font-bold tracking-[0.055em] text-[var(--menu-secundario)] uppercase">
          {grupo.subtitulo}
        </p>
      )}
      <ul className="space-y-0.5" aria-labelledby={idSubtitulo ?? etiquetadoPor}>
        {grupo.links.map((l) => {
          // `esActivo` mira la entrada, no el `href` con filtros: el aria-current no cambia por los filtros de la URL.
          const activo = esActivo(pathname, l, pestana, enDetalleGm);
          if (l.pendiente) {
            return (
              <li key={hrefDe(l)}>
                <span
                  className="flex min-h-[34px] items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] text-[var(--menu-secundario)]"
                  title={`Se construye en el módulo ${l.pendiente}`}
                >
                  {l.label}
                  <span className="rounded bg-[var(--menu-hover-fondo)] px-1.5 text-[10px] font-medium text-[var(--menu-texto)]">{l.pendiente}</span>
                </span>
              </li>
            );
          }
          return (
            <li key={hrefDe(l)}>
              <EnlaceMenu
                href={hrefConFiltros(l, pathname, leerParametro)}
                onClick={() => onCerrar(false)}
                title={l.ayuda}
                aria-current={activo ? "page" : undefined}
                className={`${CLASES_ENTRADA} ${bloque === "general" ? "gap-2.5" : ""} ${activo ? CLASES_ENTRADA_ACTIVA : CLASES_ENTRADA_REPOSO}`}
              >
                {/* Inicio va con su casa, como los títulos; las entradas de los bloques no llevan icono. */}
                {bloque === "general" && <IconoBloque bloque="general" />}
                {l.label}
              </EnlaceMenu>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Entradas del menú (UX 8). Al pasar el puntero, fondo y texto azules y 3 px a la derecha en 200 ms (sin mover a las vecinas: es un
 * `translate`); la activa, fondo azul claro, seminegrita y la raya de 3 px a la izquierda. Las largas pasan a dos renglones en vez de achicar
 * la letra. Con «Reducir movimiento», cambian los colores sin animar ni desplazar.
 */
const CLASES_ENTRADA =
  "flex min-h-[34px] items-center rounded-lg px-3 py-2 text-[13px] leading-snug break-words transition-[background-color,color,box-shadow,translate] duration-200 ease-out hover:translate-x-[3px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marca motion-reduce:transition-none motion-reduce:hover:translate-x-0 tactil:min-h-11";
const CLASES_ENTRADA_ACTIVA =
  "bg-[var(--menu-activo-fondo)] font-semibold text-[var(--menu-activo-texto)] shadow-[inset_3px_0_0_var(--menu-activo-marca)]";
const CLASES_ENTRADA_REPOSO = "text-[var(--menu-enlace)] hover:bg-[var(--menu-hover-fondo)] hover:text-[var(--menu-hover-texto)]";

/**
 * UX 6 (§3.2.4, decisión 453): un enlace del menú que no precarga hasta que hay intención sostenida (puntero encima, toque o foco durante
 * `MS_INTENCION_MENU` ms); entonces pasa a la precarga automática de Next y ya no vuelve atrás. Si la intención se suelta antes, no precarga.
 * Las demás props van tal cual al `Link` (y los manejadores propios se siguen llamando).
 */
function EnlaceMenu({ onMouseEnter, onMouseLeave, onTouchStart, onFocus, onBlur, ...props }: ComponentProps<typeof Link>) {
  // Cuánto duró la intención que disparó la precarga (`null` = ninguna todavía).
  const [msIntencion, setMsIntencion] = useState<number | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const empezar = () => {
    if (msIntencion !== null || temporizador.current !== null) return;
    const desde = Date.now();
    temporizador.current = setTimeout(() => {
      temporizador.current = null;
      setMsIntencion(Date.now() - desde);
    }, MS_INTENCION_MENU);
  };
  const soltar = () => {
    if (temporizador.current === null) return;
    clearTimeout(temporizador.current);
    temporizador.current = null;
  };
  useEffect(
    () => () => {
      if (temporizador.current !== null) clearTimeout(temporizador.current);
    },
    [],
  );
  return (
    <Link
      {...props}
      prefetch={prefetchDeEnlace(msIntencion !== null, msIntencion ?? 0)}
      onMouseEnter={(e) => {
        onMouseEnter?.(e);
        empezar();
      }}
      onMouseLeave={(e) => {
        onMouseLeave?.(e);
        soltar();
      }}
      onTouchStart={(e) => {
        onTouchStart?.(e);
        empezar();
      }}
      onFocus={(e) => {
        onFocus?.(e);
        empezar();
      }}
      onBlur={(e) => {
        onBlur?.(e);
        soltar();
      }}
    />
  );
}

/** «Proyección» → «proyeccion»: id estable y sin tildes para el subtítulo. */
function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
}
