import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PerfilCliente } from "@/lib/auth/roles";
import { AppShell } from "@/components/layout/app-shell";
import { BotonMenu, ID_MENU_PRINCIPAL } from "@/components/layout/boton-menu";
import { Sidebar } from "@/components/layout/sidebar";

/**
 * UX 5 · R-9, botón ☰ y menú del celular (ficha `docs/modulos/ux4-kit-y-accesibilidad.md`, §3.7; decisión 447).
 * Sin DOM: `BotonMenu` y el `<aside>` se pintan con `renderToStaticMarkup`; el foco, `inert` y el cierre a 1024 px se comprueban en el código.
 */
const nav = vi.hoisted(() => ({ pathname: "/", busqueda: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.busqueda),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));

const RAIZ = path.resolve(__dirname, "..");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const fuente = (ruta: string) => sinComentarios(readFileSync(path.join(RAIZ, ruta), "utf8"));
const SIDEBAR = fuente("src/components/layout/sidebar.tsx");
const APP_SHELL = fuente("src/components/layout/app-shell.tsx");
const PERFIL: PerfilCliente = { id: "p-c1", email: "c1@ejemplo.test", nombre: "C1", rol: "comprador" };
const nada = () => {};

/** La etiqueta de apertura del primer elemento `<etiqueta …>` que contiene `marca`. */
function etiquetaCon(html: string, etiqueta: string, marca: string): string {
  const m = html.match(new RegExp(`<${etiqueta}\\b[^>]*${marca}[^>]*>`));
  expect(m, `<${etiqueta}> con ${marca}`).not.toBeNull();
  return m![0];
}

describe("R-9 · BotonMenu", () => {
  it("44 px, nombre «Abrir menú», aria-controls al menú y foco visible", () => {
    const h = renderToStaticMarkup(createElement(BotonMenu, { abierto: false, onAbrir: nada }));
    const boton = etiquetaCon(h, "button", 'aria-label="Abrir menú"');
    expect(boton).toContain('type="button"');
    expect(boton).toContain("h-11 w-11");
    expect(boton).toContain('aria-controls="menu-principal"');
    expect(boton).toContain("focus-visible:outline-marca");
    // Sin el tamaño viejo de unos 30 px.
    expect(boton).not.toMatch(/\bpx-2 py-1\b/);
    // El símbolo no se lee: el nombre es el `aria-label`.
    expect(h).toContain('<span aria-hidden="true">☰</span>');
  });

  it("aria-expanded según abierto", () => {
    expect(renderToStaticMarkup(createElement(BotonMenu, { abierto: false, onAbrir: nada }))).toContain('aria-expanded="false"');
    expect(renderToStaticMarkup(createElement(BotonMenu, { abierto: true, onAbrir: nada }))).toContain('aria-expanded="true"');
  });
});

describe("R-9 · el <aside> del menú", () => {
  it("lleva id=\"menu-principal\", el mismo que cita el ☰", () => {
    expect(ID_MENU_PRINCIPAL).toBe("menu-principal");
    expect(SIDEBAR).toMatch(/<aside\s+id=\{ID_MENU_PRINCIPAL\}/);
    const h = renderToStaticMarkup(createElement(Sidebar, { perfil: PERFIL, abierto: false, onCerrar: nada }));
    expect(etiquetaCon(h, "aside", 'id="menu-principal"')).toContain("invisible -translate-x-full");
  });

  it("abierto: visible al instante (sin animar visibility) para que su primer enlace reciba el foco; cerrado, visibility se anima al salir", () => {
    const abierto = renderToStaticMarkup(createElement(Sidebar, { perfil: PERFIL, abierto: true, onCerrar: nada }));
    const aside = etiquetaCon(abierto, "aside", 'id="menu-principal"');
    expect(aside).toContain("visible translate-x-0");
    expect(aside).toContain("transition-[translate]");
    expect(aside).not.toContain("transition-[translate,visibility]");
    const cerrado = etiquetaCon(renderToStaticMarkup(createElement(Sidebar, { perfil: PERFIL, abierto: false, onCerrar: nada })), "aside", 'id="menu-principal"');
    expect(cerrado).toContain("transition-[translate,visibility]");
  });

  it("al abrir, el foco pasa al primer enlace del menú («Vector Two, inicio»)", () => {
    expect(SIDEBAR).toMatch(/<EnlaceMenu ref=\{enlaceInicio\}[^\n]*aria-label="Vector Two, inicio"/);
    expect(SIDEBAR).toMatch(/useEffect\(\(\) => \{\s*if \(abierto\) enlaceInicio\.current\?\.focus\(\);\s*\}, \[abierto\]\);/);
  });
});

describe("R-9 · onCerrar(devolverFoco) siempre desde funciones explícitas", () => {
  it("Esc y el fondo llaman a onCerrar(true)", () => {
    expect(SIDEBAR).toMatch(/if \(e\.key === "Escape"\) onCerrar\(true\);/);
    expect(SIDEBAR).toMatch(/aria-label="Cerrar menú"\s+onClick=\{\(\) => onCerrar\(true\)\}/);
  });

  it("los enlaces (el del logo y los de cada grupo) llaman a onCerrar(false)", () => {
    expect(SIDEBAR).toMatch(/aria-label="Vector Two, inicio"/);
    expect(SIDEBAR).toMatch(/<EnlaceMenu ref=\{enlaceInicio\} href="\/" onClick=\{\(\) => onCerrar\(false\)\}/);
    expect(SIDEBAR).toMatch(/href=\{hrefConFiltros\(l, pathname, leerParametro\)\}\s+onClick=\{\(\) => onCerrar\(false\)\}/);
  });

  it("no queda ningún onClick={onCerrar} ni otra llamada sin argumento", () => {
    expect(SIDEBAR).not.toMatch(/onClick=\{\s*onCerrar\s*\}/);
    expect(SIDEBAR).not.toMatch(/onCerrar\(\s*\)/);
    // Cada llamada lleva un booleano literal.
    const llamadas = SIDEBAR.match(/onCerrar\([^)]*\)/g) ?? [];
    expect(llamadas.length).toBeGreaterThanOrEqual(4);
    for (const l of llamadas) expect(l).toMatch(/^onCerrar\((true|false)\)$/);
    // El tipo de la prop, en Sidebar y en su hijo.
    expect(SIDEBAR.match(/onCerrar: \(devolverFoco: boolean\) => void;/g)).toHaveLength(2);
  });
});

describe("R-9 · AppShell: ☰, inert y cierre a 1024 px", () => {
  it("pinta BotonMenu cerrado y la columna de contenido sin inert", () => {
    nav.pathname = "/";
    const h = renderToStaticMarkup(createElement(AppShell as (p: Omit<Parameters<typeof AppShell>[0], "children">) => ReactNode, { perfil: PERFIL }, "Contenido"));
    const boton = etiquetaCon(h, "button", 'aria-label="Abrir menú"');
    expect(boton).toContain('aria-expanded="false"');
    expect(boton).toContain('aria-controls="menu-principal"');
    expect(boton).toContain("h-11 w-11");
    // La columna de contenido no lleva inert con el menú cerrado (UX 8: las listas plegadas del menú sí, y son las únicas).
    const columna = h.match(/<div class="flex min-w-0 flex-1 flex-col"([^>]*)>/);
    expect(columna, "columna de contenido").not.toBeNull();
    expect(columna![1]).not.toContain("inert");
    const conInert = [...h.matchAll(/<div id="(menu-bloque-[a-z]+)"[^>]*inert=""/g)].map((m) => m[1]);
    expect(h.match(/inert=""/g) ?? []).toHaveLength(conInert.length);
  });

  it("usa BotonMenu con la referencia y ya no tiene el botón a mano", () => {
    expect(APP_SHELL).toMatch(/<BotonMenu ref=\{botonMenu\} abierto=\{menuAbierto\} onAbrir=\{\(\) => setMenuAbierto\(true\)\} \/>/);
    expect(APP_SHELL).not.toContain('aria-label="Abrir menú"');
    expect(APP_SHELL).toMatch(/<Sidebar perfil=\{perfil\} abierto=\{menuAbierto\} onCerrar=\{cerrarMenu\} \/>/);
  });

  it("la columna de contenido (cabecera y <main>) lleva inert según menuAbierto; el <aside> y el fondo quedan fuera", () => {
    // UX 6 (§3.3.2): todo va dentro de `ProveedorCatalogos`.
    const columna = APP_SHELL.match(/<div className="flex min-w-0 flex-1 flex-col" inert=\{menuAbierto\}>([\s\S]*)<\/div>\s*<\/div>\s*<\/ProveedorCatalogos>\s*\);/);
    expect(columna).not.toBeNull();
    expect(columna![1]).toContain("<header");
    expect(columna![1]).toContain("<main");
    expect(columna![1]).toContain("<BotonMenu");
    expect(columna![1]).not.toContain("<Sidebar");
  });

  it("devuelve el foco al ☰ en un efecto tras cerrar, solo si se pidió", () => {
    expect(APP_SHELL).toMatch(/const cerrarMenu = useCallback\(\(devolver: boolean\) => \{\s*devolverFoco\.current = devolver;\s*setMenuAbierto\(false\);\s*\}, \[\]\);/);
    expect(APP_SHELL).toMatch(
      /useEffect\(\(\) => \{\s*if \(menuAbierto \|\| !devolverFoco\.current\) return;\s*devolverFoco\.current = false;\s*botonMenu\.current\?\.focus\(\);\s*\}, \[menuAbierto\]\);/,
    );
  });

  it("cierra el menú (sin devolver el foco) al pasar a 1024 px", () => {
    expect(APP_SHELL).toContain('"(min-width: 1024px)"');
    expect(APP_SHELL).toMatch(/window\.matchMedia\(CONSULTA_ESCRITORIO\)/);
    expect(APP_SHELL).toMatch(/if \(e\.matches\) cerrarMenu\(false\);/);
    expect(APP_SHELL).toMatch(/addEventListener\("change", alCambiar\)/);
    expect(APP_SHELL).toMatch(/removeEventListener\("change", alCambiar\)/);
  });
});
