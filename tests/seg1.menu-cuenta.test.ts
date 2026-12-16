import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PerfilCliente, Rol } from "@/lib/auth/roles";
import { NAV_SECTIONS, menuDe, puedeVerRuta } from "@/lib/nav";

/**
 * SEG 1 · la entrada «Mi cuenta» (ficha `docs/modulos/seg1-correcciones-diagnostico.md` §4.1, §4.5 y §6.1; hallazgo M11): en el pie del menú,
 * junto a «Cerrar sesión», con ícono (decorativo, 18 px como los demás) y nombre accesible, para los cuatro roles. La ruta va en `nav.ts` con
 * `enMenu: false`: cuenta para el guard de rutas sin repetirse en la lista.
 */

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
}));

const { Sidebar } = await import("@/components/layout/sidebar");

const ROLES: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];
const perfil = (rol: Rol): PerfilCliente => ({ id: `p-${rol}`, email: `${rol}@ejemplo.test`, nombre: "Ana Ríos", rol });
const render = (rol: Rol, pathname = "/") => {
  nav.pathname = pathname;
  return renderToStaticMarkup(createElement(Sidebar, { perfil: perfil(rol), abierto: false, onCerrar: () => {} }));
};
/** El enlace `<a …href="/cuenta"…>…</a>`. */
const enlaceCuenta = (h: string): string => {
  const m = h.match(/<a [^>]*href="\/cuenta"[^>]*>[\s\S]*?<\/a>/);
  if (!m) throw new Error("no está el enlace a /cuenta");
  return m[0];
};

const CSS = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
const token = (nombre: string): string => {
  const bloque = CSS.match(/\.menu-lateral \{([^}]*)\}/)![1];
  return bloque.match(new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{6});`))![1];
};
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe("la ruta /cuenta", () => {
  it("la abren los cuatro roles, también sus subrutas", () => {
    for (const rol of ROLES) {
      expect(puedeVerRuta(rol, "/cuenta"), rol).toBe(true);
      expect(puedeVerRuta(rol, "/cuentax"), rol).toBe(false);
    }
  });

  it("va en General con enMenu: false y sin pendiente: no se repite en la lista del menú", () => {
    const entrada = NAV_SECTIONS.flatMap((s) => s.links).find((l) => l.href === "/cuenta");
    expect(entrada).toMatchObject({ label: "Mi cuenta", enMenu: false });
    expect(entrada?.pendiente).toBeUndefined();
    for (const rol of ROLES) expect(menuDe(rol).flatMap((b) => b.grupos.flatMap((g) => g.links.map((l) => l.href))), rol).not.toContain("/cuenta");
  });
});

describe("la entrada «Mi cuenta» del pie del menú", () => {
  it.each(ROLES)("%s: enlace con ícono decorativo de 18 px, rótulo visible y title", (rol) => {
    const a = enlaceCuenta(render(rol));
    expect(a).toMatch(/<svg aria-hidden="true" focusable="false"[^>]*class="h-\[18px\] w-\[18px\] shrink-0"/);
    expect(a).toContain("<span>Mi cuenta</span>");
    expect(a).toContain('title="Mi cuenta"');
    // Nombre accesible: el texto visible (el ícono no aporta nombre).
    expect(a.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, "").trim()).toBe("Mi cuenta");
  });

  it("va en el pie, junto a «Cerrar sesión» y antes de la versión", () => {
    const h = render("comprador");
    const pie = h.slice(h.indexOf("menu-fondo-pie"));
    const iCuenta = pie.indexOf('href="/cuenta"');
    const iSalir = pie.indexOf(">Cerrar sesión<");
    const iVersion = pie.indexOf('href="/acerca"');
    expect(iCuenta).toBeGreaterThan(0);
    expect(iCuenta).toBeLessThan(iSalir);
    expect(iSalir).toBeLessThan(iVersion);
  });

  it("marca aria-current en /cuenta y no en otra pantalla", () => {
    expect(enlaceCuenta(render("planner", "/cuenta"))).toContain('aria-current="page"');
    expect(enlaceCuenta(render("planner", "/compras"))).not.toContain("aria-current");
  });

  it("colores del kit del menú con contraste AA sobre el fondo del pie (reposo, puntero encima y activa)", () => {
    const a = enlaceCuenta(render("admin"));
    for (const c of ["text-[var(--menu-secundario)]", "hover:text-[var(--menu-hover-texto)]", "aria-[current=page]:text-[var(--menu-activo-texto)]", "focus-visible:outline-marca", "tactil:min-h-11"]) {
      expect(a, c).toContain(c);
    }
    for (const t of ["menu-secundario", "menu-hover-texto", "menu-activo-texto"]) expect(contraste(token(t), token("menu-fondo-pie")), t).toBeGreaterThanOrEqual(4.5);
  });
});
