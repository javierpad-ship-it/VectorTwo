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
        // En escritorio (`lg:`) siempre está visible.
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-borde bg-superficie lg:visible lg:static lg:translate-x-0 ${
          abierto ? "visible translate-x-0" : "invisible -translate-x-full"
        } ${abierto ? "transition-[translate]" : "transition-[translate,visibility]"}`}
      >
        <div className="flex h-14 items-center border-b border-borde px-4">
          <EnlaceMenu ref={enlaceInicio} href="/" onClick={() => onCerrar(false)} className="flex items-center" aria-label="Vector Two, inicio">
            <Image
              src="/marca/logo-horizontal.png"
              alt="Vector Two"
              width={1200}
              height={340}
              priority
              className="h-9 w-auto"
            />
          </EnlaceMenu>
        </div>

        <nav aria-label="Menú principal" className="flex-1 overflow-y-auto px-3 py-4">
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
                <div key={b.id} className="mb-4">
                  {grupos}
                </div>
              );
            }
            const abierto = abiertos[b.id];
            // UX 3 (§5.4): el título es un botón sin encabezado (no mete cinco <h2> antes del <h1> de la página); la lista plegada lleva `hidden`,
            // así ni el teclado ni el lector de pantalla entran en lo que no se ve.
            return (
              <div key={b.id} className="mb-3">
                <button
                  type="button"
                  aria-expanded={abierto}
                  aria-controls={`menu-bloque-${b.id}`}
                  onClick={() => alternar(b.id as BloquePlegable)}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-wider text-tinta-suave transition-colors hover:bg-neutro-suave focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marca tactil:min-h-11"
                >
                  <span aria-hidden="true" className="w-3 shrink-0 text-center">
                    {abierto ? "▾" : "▸"}
                  </span>
                  <span id={`menu-titulo-${b.id}`}>{b.titulo}</span>
                  {!abierto && <span className="font-normal normal-case tracking-normal text-tinta-suave/80">· {b.total}</span>}
                </button>
                <div id={`menu-bloque-${b.id}`} hidden={!abierto} className="mt-1 space-y-3">
                  {grupos}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-borde px-4 py-3">
          <div className="truncate text-sm font-medium" title={perfil.email}>
            {perfil.nombre || perfil.email}
          </div>
          <div className="mb-2 text-xs text-tinta-suave">{ETIQUETA_ROL[perfil.rol]}</div>
          <div className="flex items-center justify-between">
            <BotonSalir />
            <span className="font-mono text-[10px] text-tinta-suave">v{APP_VERSION}</span>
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
      {grupo.subtitulo && (
        <p id={idSubtitulo} className="mb-0.5 px-2 pl-6 text-[11px] font-medium text-tinta-suave">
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
                  className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm text-tinta-suave/60"
                  title={`Se construye en el módulo ${l.pendiente}`}
                >
                  {l.label}
                  <span className="rounded bg-neutro-suave px-1.5 text-[10px] font-medium">{l.pendiente}</span>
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
                className={`flex items-center rounded-md px-2 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marca tactil:min-h-11 ${
                  activo ? "bg-marca-suave font-medium text-marca-oscura" : "text-tinta hover:bg-neutro-suave"
                }`}
              >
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
