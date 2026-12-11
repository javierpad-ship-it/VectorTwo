import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PerfilCliente, Rol } from "@/lib/auth/roles";
import { menuDe } from "@/lib/nav";

/**
 * UX 8 · rediseño del menú lateral (pedido de Javier del 2026-12-11). Solo presentación: estructura, rutas, roles y plegado son los de UX 3
 * (tests/ux3.menu.test.ts sigue cubriéndolos). Aquí: los tokens con alcance y su contraste, el aspecto de títulos, subtítulos y entradas, el
 * pie con iniciales, nombre, rol, salir y versión, y que nada se escape a otras pantallas.
 */

const nav = vi.hoisted(() => ({ pathname: "/", busqueda: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.busqueda),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
}));

const { Sidebar } = await import("@/components/layout/sidebar");
const { iniciales } = await import("@/components/layout/iniciales");
const { APP_VERSION } = await import("@/lib/version");

const fuente = (r: string) => readFileSync(path.join(process.cwd(), r), "utf8");
const CSS = fuente("src/app/globals.css");
const SIDEBAR = fuente("src/components/layout/sidebar.tsx");

const perfil = (rol: Rol, nombre: string | null = "Javier Pérez"): PerfilCliente => ({ id: `p-${rol}`, email: `${rol}@ejemplo.test`, nombre, rol });
const render = (rol: Rol, pathname = "/", nombre: string | null = "Javier Pérez") => {
  nav.pathname = pathname;
  nav.busqueda = "";
  return renderToStaticMarkup(createElement(Sidebar, { perfil: perfil(rol, nombre), abierto: false, onCerrar: () => {} }));
};

/** Valor hex de un token del bloque CSS dado. */
function token(bloque: string, nombre: string): string {
  const m = CSS.match(new RegExp(`${bloque.replace(/[[\]"=]/g, "\\$&")} \\{([^}]*)\\}`));
  if (!m) throw new Error(`falta el bloque ${bloque}`);
  const v = m[1].match(new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{6});`));
  if (!v) throw new Error(`falta --${nombre} en ${bloque}`);
  return v[1];
}
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe("UX 8 · tokens del menú con alcance y contraste AA", () => {
  it("los tokens viven en .menu-lateral (y por bloque en [data-bloque]), no en :root", () => {
    const raiz = CSS.match(/:root \{([^}]*)\}/)![1];
    expect(raiz).not.toContain("--menu-");
    expect(raiz).not.toContain("--bloque-");
    for (const b of ["compras", "planificacion", "maestros", "administracion"]) {
      expect(CSS).toContain(`.menu-lateral [data-bloque="${b}"] {`);
    }
  });

  it("colores de la especificación por bloque", () => {
    expect(token('.menu-lateral [data-bloque="compras"]', "bloque-tinta")).toBe("#175bc2");
    expect(token('.menu-lateral [data-bloque="planificacion"]', "bloque-tinta")).toBe("#087c82");
    expect(token('.menu-lateral [data-bloque="maestros"]', "bloque-tinta")).toBe("#7751b0");
    expect(token('.menu-lateral [data-bloque="administracion"]', "bloque-tinta")).toBe("#53657c");
    expect(token(".menu-lateral", "menu-activo-fondo")).toBe("#e4efff");
    expect(token(".menu-lateral", "menu-activo-marca")).toBe("#2876ed");
    expect(token(".menu-lateral", "menu-hover-fondo")).toBe("#edf5ff");
  });

  const M = ".menu-lateral";
  it.each([
    ["entrada en reposo", "menu-enlace", "menu-fondo"],
    ["entrada activa", "menu-activo-texto", "menu-activo-fondo"],
    ["entrada con el puntero encima", "menu-hover-texto", "menu-hover-fondo"],
    ["subtítulo (Decidir, Consulta…)", "menu-secundario", "menu-fondo"],
    ["rol, salir y versión en el pie", "menu-secundario", "menu-fondo-pie"],
    ["salir con el puntero encima", "menu-salir-hover", "menu-fondo-pie"],
    ["nombre en el pie", "menu-texto", "menu-fondo-pie"],
    ["iniciales del avatar", "menu-avatar-texto", "menu-avatar-fondo"],
  ])("%s ≥ 4,5:1", (_n, texto, fondo) => {
    expect(contraste(token(M, texto), token(M, fondo))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["compras", "planificacion", "maestros", "administracion"])("título de %s sobre su fondo ≥ 4,5:1", (b) => {
    const sel = `.menu-lateral [data-bloque="${b}"]`;
    expect(contraste(token(sel, "bloque-tinta"), token(sel, "bloque-fondo"))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("UX 8 · aspecto del menú", () => {
  it("<aside> de 290 px con los tokens, fijo a la altura de la ventana en escritorio y con scroll propio solo en la lista", () => {
    const h = render("admin");
    const aside = h.match(/<aside[^>]*>/)![0];
    for (const c of ["menu-lateral", "w-[290px]", "max-w-[85vw]", "lg:sticky", "lg:top-0", "lg:h-dvh", "lg:max-w-none", "bg-[var(--menu-fondo)]"]) expect(aside, c).toContain(c);
    const navegacion = h.match(/<nav aria-label="Menú principal"[^>]*>/)![0];
    for (const c of ["overflow-y-auto", "overflow-x-hidden", "min-h-0", "flex-1", "px-[13px]", "py-3"]) expect(navegacion, c).toContain(c);
  });

  it("cada bloque lleva data-bloque para sus colores; el título, 15 px, peso 750, icono de 18 px y chevrón", () => {
    const h = render("admin");
    for (const b of menuDe("admin").map((x) => x.id)) expect(h).toContain(`data-bloque="${b}"`);
    const titulo = h.match(/<button type="button" aria-expanded="true" aria-controls="menu-bloque-compras"[^>]*>/)![0];
    for (const c of ["text-[15px]", "font-[750]", "rounded-lg", "p-2.5", "bg-[var(--bloque-fondo)]", "text-[var(--bloque-tinta)]", "hover:-translate-y-px", "hover:saturate-[1.3]", "motion-reduce:transition-none"]) {
      expect(titulo, c).toContain(c);
    }
    expect(h).toMatch(/<svg aria-hidden="true" focusable="false"[^>]*class="h-\[18px\] w-\[18px\] shrink-0"/);
  });

  it("subtítulos en mayúsculas de 11 px, peso 700 y espaciado 0.055em; separadores, no botones", () => {
    const h = render("admin");
    const p = h.match(/<p id="menu-grupo-planificacion-decidir"[^>]*>/)![0];
    for (const c of ["text-[11px]", "font-bold", "uppercase", "tracking-[0.055em]", "text-[var(--menu-secundario)]"]) expect(p, c).toContain(c);
    expect(h).not.toMatch(/<button[^>]*>Decidir</);
  });

  it("entradas de 13 px y 34 px de alto, con hover azul y 3 px a la derecha; la activa con raya de 3 px y seminegrita", () => {
    const h = render("admin", "/compras/flujo");
    const activa = h.match(/<a[^>]*aria-current="page"[^>]*>Flujo mensual<\/a>/)![0];
    for (const c of ["text-[13px]", "min-h-[34px]", "px-3", "py-2", "rounded-lg", "font-semibold", "bg-[var(--menu-activo-fondo)]", "text-[var(--menu-activo-texto)]", "shadow-[inset_3px_0_0_var(--menu-activo-marca)]"]) {
      expect(activa, c).toContain(c);
    }
    const reposo = h.match(/<a[^>]*>Huecos<\/a>/)![0];
    for (const c of ["hover:translate-x-[3px]", "hover:bg-[var(--menu-hover-fondo)]", "hover:text-[var(--menu-hover-texto)]", "duration-200", "motion-reduce:hover:translate-x-0", "break-words"]) {
      expect(reposo, c).toContain(c);
    }
    expect(reposo).not.toContain("font-semibold");
  });

  it("las entradas cuelgan del título con sangría y línea vertical, y Inicio lleva su casa", () => {
    const h = render("admin");
    expect(h).toContain("ml-[11px] border-l border-[var(--menu-linea)] pr-1 pl-[9px]");
    expect(h).toMatch(/<a[^>]*href="\/"[^>]*><svg aria-hidden="true"[^>]*>.*?<\/svg>Inicio<\/a>/);
  });

  it("plegar anima la altura (grid-rows) y la opacidad en 250 ms, salvo con «Reducir movimiento»", () => {
    const h = render("admin");
    const lista = h.match(/<div id="menu-bloque-maestros"[^>]*>/)![0];
    for (const c of ["grid", "transition-[grid-template-rows,opacity]", "duration-[250ms]", "motion-reduce:transition-none", "grid-rows-[0fr]", "opacity-0"]) expect(lista, c).toContain(c);
    expect(lista).toContain('inert=""');
  });
});

describe("UX 8 · pie del menú", () => {
  it("avatar de 34 px con las iniciales del perfil, nombre, rol, «Cerrar sesión» y la versión, nada fijo", () => {
    const h = render("planner", "/", "Ana María Ríos");
    expect(h).toMatch(/<span aria-hidden="true" class="[^"]*h-\[34px\] w-\[34px\][^"]*rounded-\[10px\][^"]*">AR<\/span>/);
    expect(h).toContain("Ana María Ríos");
    expect(h).toContain("Planner");
    expect(h).toContain(`v${APP_VERSION}`);
    expect(h).toMatch(/<button type="button"[^>]*hover:text-\[var\(--menu-salir-hover\)\][^>]*>Cerrar sesión<\/button>/);
    expect(SIDEBAR).not.toMatch(/Javier|Administrador"/);
  });

  it("sin nombre, el pie muestra el correo y la inicial del correo", () => {
    const h = render("comprador", "/", null);
    expect(h).toMatch(/>C<\/span>/);
    expect(h).toContain("comprador@ejemplo.test");
  });
});

describe("iniciales", () => {
  it.each([
    ["Javier Pérez", null, "JP"],
    ["javier pérez albela", null, "JA"],
    ["Ana", null, "A"],
    ["  Ñandú   Óscar ", null, "ÑÓ"],
    ["", "jperez@ejemplo.test", "J"],
    [null, "  ", ""],
    ["(Lukers) Equipo", null, "LE"],
  ])("%s / %s → %s", (nombre, email, esperado) => {
    expect(iniciales(nombre, email)).toBe(esperado);
  });
});
