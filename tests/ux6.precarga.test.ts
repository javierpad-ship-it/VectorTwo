import { createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { describe, expect, it, vi } from "vitest";
import { EnlaceFila } from "../src/components/ui/enlace-fila";
import { MS_INTENCION_MENU, prefetchDeEnlace } from "../src/components/layout/precarga-menu";

/** UX 6 · T4: política de precarga (ficha §3.2.4, decisión 453; R-6). La medición en `next start` es de QA. */

vi.mock("next/navigation", () => ({
  usePathname: () => "/compras/registro",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));

const RAIZ = path.resolve(__dirname, "..");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const fuente = (ruta: string) => sinComentarios(readFileSync(path.join(RAIZ, ruta), "utf8"));

/** Los archivos de la tabla de §3.2.4 cuyos enlaces van dentro de una lista, una tabla o una tarjeta. */
const ARCHIVOS_FILA: [string, number][] = [
  ["src/components/compras/lista-compras.tsx", 5],
  ["src/components/compras/lista-filas.tsx", 1],
  ["src/components/compras/tarjeta-hueco.tsx", 2],
  ["src/components/compras/agrupadores/tarjeta-embarque.tsx", 4],
  ["src/components/compras/agrupadores/lista-viajes.tsx", 1],
  ["src/components/compras/tabla-llegadas.tsx", 3],
  ["src/components/compras/pestana-conciliacion.tsx", 3],
  ["src/components/compras/detalle-compra.tsx", 5],
  ["src/components/fotos/tarjeta-linea-fotos.tsx", 1],
  // La medición en `next start` (§3.2.4) señaló la lista de módulos de Inicio: 7 rutas precargadas al abrirla sin tocar nada. M16 (ficha 16
  // §4.2): la lista pasó a «Acerca de Vector2».
  ["src/app/(app)/acerca/page.tsx", 1],
];

describe("R-6 · `EnlaceFila`", () => {
  it("pinta un `Link` con `prefetch={false}` aunque le pasen otro valor, y las demás props tal cual", () => {
    for (const prefetch of [undefined, true, null, "auto" as const, false]) {
      const el = EnlaceFila({ href: "/compras/registro?compra=1", prefetch, className: "c", title: "t", children: "X1" }) as ReactElement<Record<string, unknown>>;
      expect(isValidElement(el)).toBe(true);
      expect(el.type).toBe(Link);
      expect(el.props.prefetch).toBe(false);
      expect(el.props).toMatchObject({ href: "/compras/registro?compra=1", className: "c", title: "t", children: "X1" });
    }
  });

  it("el HTML es el de un enlace normal (sin atributos de más)", () => {
    const h = renderToStaticMarkup(createElement(EnlaceFila, { href: "/x", className: "c" }, "X"));
    expect(h).toBe('<a class="c" href="/x">X</a>');
  });

  it("todos los `<Link>` de los archivos de la tabla de §3.2.4 pasan a `EnlaceFila` (ninguno importa `next/link`)", () => {
    for (const [ruta, minimo] of ARCHIVOS_FILA) {
      const codigo = fuente(ruta);
      expect(codigo, ruta).not.toContain('from "next/link"');
      expect(codigo, ruta).not.toMatch(/<Link\b/);
      expect(codigo, ruta).toContain('import { EnlaceFila } from "@/components/ui/enlace-fila";');
      expect((codigo.match(/<EnlaceFila\b/g) ?? []).length, ruta).toBeGreaterThanOrEqual(minimo);
    }
  });
});

describe("R-6 · precarga del menú por intención sostenida", () => {
  it("`prefetchDeEnlace`: sin intención → `false`; con menos de 100 ms → `false`; desde 100 ms → `null` (automático)", () => {
    expect(MS_INTENCION_MENU).toBe(100);
    expect(prefetchDeEnlace(false, 0)).toBe(false);
    expect(prefetchDeEnlace(false, 5000)).toBe(false);
    expect(prefetchDeEnlace(true, 0)).toBe(false);
    expect(prefetchDeEnlace(true, 99)).toBe(false);
    expect(prefetchDeEnlace(true, 100)).toBeNull();
    expect(prefetchDeEnlace(true, 450)).toBeNull();
  });

  it("el menú usa `EnlaceMenu` (logo y entradas): ningún `<Link>` suelto; empieza sin precarga y decide con `prefetchDeEnlace`", () => {
    const sidebar = fuente("src/components/layout/sidebar.tsx");
    expect(sidebar).not.toMatch(/<Link\b(?![^>]*\{\.\.\.props\})/);
    // Logo, entradas, (M16, ficha 16 §4.2) la versión al pie, que abre «Acerca de Vector2», y (SEG 1 §4.1) «Mi cuenta», también al pie.
    expect(sidebar.match(/<EnlaceMenu\b/g)).toHaveLength(4);
    expect(sidebar).toMatch(/<EnlaceMenu\s+href="\/acerca"/);
    expect(sidebar).toMatch(/<EnlaceMenu\s+href="\/cuenta"/);
    expect(sidebar).toMatch(/<EnlaceMenu ref=\{enlaceInicio\} href="\/"/);
    expect(sidebar).toMatch(/<EnlaceMenu\s+href=\{hrefConFiltros\(l, pathname, leerParametro\)\}/);
    expect(sidebar).toContain("useState<number | null>(null)");
    expect(sidebar).toContain("prefetch={prefetchDeEnlace(msIntencion !== null, msIntencion ?? 0)}");
    // Intención: puntero encima, toque o foco; soltar el puntero o el foco antes de tiempo cancela.
    for (const evento of ["onMouseEnter", "onTouchStart", "onFocus"]) expect(sidebar).toMatch(new RegExp(`${evento}=\\{\\(e\\) => \\{\\s*${evento}\\?\\.\\(e\\);\\s*empezar\\(\\);`));
    for (const evento of ["onMouseLeave", "onBlur"]) expect(sidebar).toMatch(new RegExp(`${evento}=\\{\\(e\\) => \\{\\s*${evento}\\?\\.\\(e\\);\\s*soltar\\(\\);`));
    expect(sidebar).toContain("setTimeout(() => {");
    expect(sidebar).toContain("}, MS_INTENCION_MENU);");
  });

  it("pintado, el menú del Registro sigue con sus enlaces de siempre (el `prefetch` no sale en el HTML)", async () => {
    const { Sidebar } = await import("../src/components/layout/sidebar");
    const h = renderToStaticMarkup(
      createElement(Sidebar, { perfil: { id: "p", email: "a@ejemplo.test", nombre: "A", rol: "admin" }, abierto: false, onCerrar: () => {} }),
    );
    expect(h).toContain('aria-label="Vector Two, inicio"');
    expect(h).toMatch(/<a [^>]*href="\/compras\/flujo[^"]*"/);
    expect(h).not.toContain("prefetch");
  });
});
