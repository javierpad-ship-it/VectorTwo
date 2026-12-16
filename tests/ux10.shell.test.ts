import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PerfilCliente, Rol } from "@/lib/auth/roles";

/**
 * UX 10 · M1 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §4.2, decisión 499): «Saltar al contenido» como primer elemento
 * enfocable del shell y `<main id="contenido" tabindex="-1">`. R4.
 */
const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
}));
vi.mock("next/image", () => ({ default: (p: { alt: string }) => createElement("img", { alt: p.alt }) }));

const { AppShell, ID_CONTENIDO } = await import("@/components/layout/app-shell");

const RAIZ = path.resolve(__dirname, "..");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "");
const APP_SHELL = sinComentarios(readFileSync(path.join(RAIZ, "src/components/layout/app-shell.tsx"), "utf8"));
const Shell = AppShell as (p: Omit<Parameters<typeof AppShell>[0], "children">) => ReactNode;
const perfil = (rol: Rol): PerfilCliente => ({ id: `p-${rol}`, email: `${rol}@ejemplo.test`, nombre: "Prueba", rol });

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.(tsx?|css)$/.test(n) ? [p] : [];
  });
}

describe("R4 · salto al contenido", () => {
  it.each<Rol>(["admin", "planner", "comprador", "gerente_compras"])("%s: el primer elemento enfocable es «Saltar al contenido», antes del menú", (rol) => {
    nav.pathname = "/";
    const h = renderToStaticMarkup(createElement(Shell, { perfil: perfil(rol) }, "Contenido"));
    const primero = /<(a|button|input|select|textarea)\b[^>]*>/.exec(h);
    expect(primero?.[0]).toMatch(/^<a href="#contenido"/);
    expect(h).toMatch(/<a href="#contenido" class="[^"]*\bsr-only\b[^"]*\bfocus:not-sr-only\b[^"]*">Saltar al contenido<\/a>/);
    // Antes del menú y del ☰.
    expect(h.indexOf("Saltar al contenido")).toBeLessThan(h.indexOf("<aside"));
    expect(h.indexOf("Saltar al contenido")).toBeLessThan(h.indexOf('aria-label="Abrir menú"'));
    // Un solo destino, en <main>, enfocable por programa y sin contorno.
    expect(h.match(/id="contenido"/g)).toHaveLength(1);
    expect(h).toMatch(/<main id="contenido" tabindex="-1" class="[^"]*\boutline-none\b[^"]*">/);
  });

  it("el relleno va con `focus:` (con `not-sr-only`, un `px-4` sin variante quedaría en 0)", () => {
    const h = renderToStaticMarkup(createElement(Shell, { perfil: perfil("admin") }, "Contenido"));
    const clase = /<a href="#contenido" class="([^"]*)"/.exec(h)?.[1] ?? "";
    const c = clase.split(/\s+/);
    for (const x of ["focus:px-4", "focus:py-2", "focus:fixed", "focus:left-3", "focus:top-3", "focus:z-50", "focus-visible:outline-marca", "tactil:min-h-11"]) expect(c, x).toContain(x);
    expect(c).not.toContain("px-4");
    expect(c).not.toContain("py-2");
  });

  it("con el menú cerrado, el enlace no lleva `inert`", () => {
    const h = renderToStaticMarkup(createElement(Shell, { perfil: perfil("comprador") }, "Contenido"));
    expect(/<a href="#contenido"[^>]*>/.exec(h)?.[0]).not.toContain("inert");
  });

  it("estática: el enlace es un <a> nativo con `inert={menuAbierto}`, no escribe `#` en la URL y enfoca sin desplazar dos veces", () => {
    expect(ID_CONTENIDO).toBe("contenido");
    expect(APP_SHELL).toMatch(/<a\s+href=\{`#\$\{ID_CONTENIDO\}`\}\s+inert=\{menuAbierto\}/);
    expect(APP_SHELL).toContain("e.preventDefault();");
    expect(APP_SHELL).toContain("focus({ preventScroll: true })");
    expect(APP_SHELL).toContain("traerALaVista(");
    expect(APP_SHELL).toMatch(/<main id=\{ID_CONTENIDO\} tabIndex=\{-1\}/);
    expect(APP_SHELL).not.toMatch(/location\.hash|history\.(push|replace)State/);
  });

  it("ningún otro `id=\"contenido\"` en src/", () => {
    const otros = archivos(path.join(RAIZ, "src")).filter((f) => /id=["{]["`]?contenido["`]?\}?/.test(readFileSync(f, "utf8")) && !f.endsWith("app-shell.tsx"));
    expect(otros).toEqual([]);
  });
});
