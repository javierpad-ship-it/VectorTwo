import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * UX 6 · T2: archivos especiales de Next, `perfilActual()` y `AppShell` (ficha §3.2.2 y §3.2.3, R-3 a R-5). Sin DOM: los componentes se
 * pintan con `renderToStaticMarkup` y lo demás se lee en el código.
 */

const nav = vi.hoisted(() => ({ pathname: "/", busqueda: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.busqueda),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));

/** Cliente de Supabase falso para `perfilActual()`: qué devuelve `getUser` y la consulta a `perfiles`. */
const sb = vi.hoisted(() => ({
  usuario: null as null | { id: string; email: string },
  perfil: { data: null as unknown, error: null as unknown },
  getUser: 0,
}));
vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: async () => ({
    auth: {
      getUser: async () => {
        sb.getUser += 1;
        return { data: { user: sb.usuario } };
      },
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => sb.perfil }) }) }),
  }),
}));

/** `vaciarCatalogos` falso: registra el orden de las llamadas de «Reintentar». */
const registro = vi.hoisted(() => ({ llamadas: [] as string[] }));
vi.mock("@/lib/catalogos/instancia", () => ({ vaciarCatalogos: () => registro.llamadas.push("vaciarCatalogos") }));

import { perfilActual } from "@/lib/auth/guard";
import { AppShell } from "@/components/layout/app-shell";
import { codigoDeError, crearReintento, DETALLE_ERROR, DETALLE_ERROR_SIN_CODIGO, PantallaError, TITULO_ERROR } from "@/components/layout/pantalla-error";
import ErrorApp from "@/app/(app)/error";
import ErrorRaiz from "@/app/error";
import GlobalError from "@/app/global-error";
import NoEncontrada, { metadata as metadataNoEncontrada } from "@/app/not-found";
import CargaPantalla from "@/components/layout/carga-pantalla";

const RAIZ = path.resolve(__dirname, "..");
const leer = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const html = (el: ReactNode) => renderToStaticMarkup(el as Parameters<typeof renderToStaticMarkup>[0]);
const cuenta = (s: string, sub: string) => s.split(sub).length - 1;
const esCliente = (ruta: string) => /^\s*["']use client["']/.test(leer(ruta));

const LOADINGS = [
  "src/app/(app)/loading.tsx",
  "src/app/(app)/compras/loading.tsx",
  "src/app/(app)/planificacion/loading.tsx",
  "src/app/(app)/maestros/loading.tsx",
  "src/app/(app)/administracion/loading.tsx",
  "src/app/(app)/maestros/arbol/loading.tsx",
  "src/app/(app)/planificacion/proyeccion/loading.tsx",
  "src/app/(app)/planificacion/proyeccion/fotos/loading.tsx",
];

/** Los módulos propios (`@/…` o relativos, dentro de `src/`) que importa `ruta`, directa o indirectamente. */
function importsPropios(ruta: string, vistos = new Set<string>()): Set<string> {
  const codigo = sinComentarios(leer(ruta));
  for (const m of codigo.matchAll(/(?:^|\n)\s*(?:import|export)\b[^;]*?from\s+["']([^"']+)["']|(?:^|\n)\s*import\s+["']([^"']+)["']/g)) {
    const espec = m[1] ?? m[2];
    let base: string | null = null;
    if (espec.startsWith("@/")) base = path.join("src", espec.slice(2));
    else if (espec.startsWith(".")) base = path.join(path.dirname(ruta), espec);
    if (base === null) continue;
    const candidato = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((e) => base + e).find((c) => /\.(ts|tsx|css)$/.test(c) && existsSync(path.join(RAIZ, c)));
    if (!candidato || candidato.endsWith(".css") || vistos.has(candidato)) continue;
    vistos.add(candidato);
    importsPropios(candidato, vistos);
  }
  return vistos;
}

describe("R-3 · `loading.tsx` por sección y `not-found.tsx`", () => {
  it("existen los ocho `loading.tsx` de §3.2.2, sin `\"use client\"`, y todos reexportan `@/components/layout/carga-pantalla`", () => {
    for (const r of LOADINGS) {
      expect(existsSync(path.join(RAIZ, r)), r).toBe(true);
      expect(esCliente(r), r).toBe(false);
      expect(leer(r).trim(), r).toBe('export { default } from "@/components/layout/carga-pantalla";');
    }
  });

  it("no hay `loading.tsx` en `compras/registro/nueva` (solo redirige) ni `not-found.tsx` dentro de `(app)`", () => {
    expect(existsSync(path.join(RAIZ, "src/app/(app)/compras/registro/nueva/loading.tsx"))).toBe(false);
    expect(existsSync(path.join(RAIZ, "src/app/(app)/not-found.tsx"))).toBe(false);
  });

  it("`carga-pantalla` es un Server Component que pinta `EsqueletoPagina` (un solo estado anunciado)", () => {
    expect(esCliente("src/components/layout/carga-pantalla.tsx")).toBe(false);
    const h = html(createElement(CargaPantalla));
    expect(cuenta(h, 'role="status"')).toBe(1);
    expect(h).toContain('aria-busy="true"');
    expect(h).toContain('<span class="sr-only">Cargando…</span>');
  });

  it("`not-found`: logo, «No encontramos esta página», el enlace a `/` y el título «Página no encontrada»", () => {
    const h = html(createElement(NoEncontrada));
    expect(h).toContain("No encontramos esta página");
    expect(h).toContain("Puede que el enlace esté mal escrito o que la pantalla ya no exista.");
    expect(h).toMatch(/<a [^>]*href="\/"[^>]*>Volver al inicio<\/a>/);
    expect(h).toContain('alt="Vector Two"');
    expect(metadataNoEncontrada.title).toBe("Página no encontrada");
  });

  it("`not-found` no es de cliente y ninguno de los módulos propios que importa (directa o indirectamente) tiene `\"use client\"`", () => {
    expect(esCliente("src/app/not-found.tsx")).toBe(false);
    const propios = importsPropios("src/app/not-found.tsx");
    expect(propios.size).toBeGreaterThan(0);
    for (const r of propios) expect(esCliente(r), r).toBe(false);
  });
});

describe("R-4 · `error.tsx` y `global-error.tsx`", () => {
  const ARCHIVOS_ERROR = ["src/app/(app)/error.tsx", "src/app/error.tsx", "src/app/global-error.tsx"];
  const conDigest = Object.assign(new Error("secreto-123"), { digest: "abc123" });
  const pantallas: [string, (error: unknown) => ReactNode, boolean][] = [
    ["(app)/error", (error) => createElement(ErrorApp, { error, retry: () => {} }), true],
    ["error", (error) => createElement(ErrorRaiz, { error, retry: () => {} }), true],
    ["global-error", (error) => createElement(GlobalError, { error, retry: () => {} }), false],
  ];

  it("los tres son de cliente y reciben `{ error, retry }`", () => {
    for (const r of ARCHIVOS_ERROR) {
      expect(esCliente(r), r).toBe(true);
      expect(sinComentarios(leer(r)), r).toMatch(/\(\{ error, retry \}: \{ error: unknown; retry: \(\) => void \}\)/);
    }
    expect(esCliente("src/components/layout/pantalla-error.tsx")).toBe(true);
  });

  for (const [nombre, pantalla, conInicio] of pantallas) {
    it(`${nombre}: título, «Reintentar», ${conInicio ? "«Ir al inicio», " : "sin «Ir al inicio», "}«Código: …» y «avisa al administrador»; nunca el mensaje`, () => {
      const h = html(pantalla(conDigest));
      expect(h).toContain(`<h1 tabindex="-1"`);
      expect(h).toContain(`>${TITULO_ERROR}</h1>`);
      expect(h).toContain(DETALLE_ERROR);
      expect(h).toContain("avisa al administrador");
      expect(h).toMatch(/<button[^>]*>Reintentar<\/button>/);
      expect(h).toContain('<p class="mt-3 font-mono text-xs text-tinta-suave">Código: abc123</p>');
      expect(h).not.toContain("secreto-123");
      if (conInicio) expect(h).toMatch(/<a [^>]*href="\/"[^>]*>Ir al inicio<\/a>/);
      else expect(h).not.toContain("Ir al inicio");
    });

    it(`${nombre}: con un valor que no es \`Error\` (o un \`Error\` sin digest), sin código y sin romper`, () => {
      for (const valor of ["texto suelto", null, 42, { digest: "no-es-error" }, new Error("secreto-123")]) {
        const h = html(pantalla(valor));
        expect(h).toContain(TITULO_ERROR);
        expect(h).not.toContain("Código:");
        expect(h).not.toContain("secreto-123");
        expect(h).not.toContain("no-es-error");
        // QA H4: sin código, el texto no lo menciona.
        expect(h).toContain(DETALLE_ERROR_SIN_CODIGO);
        expect(h).not.toContain("código");
      }
    });
  }

  it("`global-error` trae `<html lang=\"es\">`, `<body>`, los estilos y su `<title>`; sin `metadata`", () => {
    const h = html(createElement(GlobalError, { error: conDigest, retry: () => {} }));
    expect(h).toMatch(/^<html lang="es"[^>]*>/);
    expect(h).toMatch(/<body[^>]*><main/);
    expect(h).toContain("<title>Algo falló · Vector Two</title>");
    const codigo = sinComentarios(leer("src/app/global-error.tsx"));
    expect(codigo).toContain('import "./globals.css";');
    expect(codigo).not.toMatch(/export const metadata/);
  });

  it("seguridad M4: `console.error` del error solo fuera de producción", () => {
    const codigo = sinComentarios(leer("src/components/layout/pantalla-error.tsx"));
    expect(codigo).toContain('if (process.env.NODE_ENV !== "production") console.error(error);');
    expect(codigo.match(/console\.error\(/g)).toHaveLength(1);
  });

  it("estática: ninguno usa `dangerouslySetInnerHTML` ni lee `.message`", () => {
    for (const r of [...ARCHIVOS_ERROR, "src/components/layout/pantalla-error.tsx"]) {
      const codigo = sinComentarios(leer(r));
      expect(codigo, r).not.toContain("dangerouslySetInnerHTML");
      expect(codigo, r).not.toMatch(/\.message\b/);
    }
  });

  it("«Reintentar» llama primero a `antesDeReintentar` (`vaciarCatalogos()`) y después a `retry()`", () => {
    const orden: string[] = [];
    crearReintento(
      () => orden.push("retry"),
      () => orden.push("vaciar"),
    )();
    expect(orden).toEqual(["vaciar", "retry"]);
    // Sin `antes`, usa `antesDeReintentar`: vacía los catálogos y después llama a `retry`.
    registro.llamadas = [];
    crearReintento(() => registro.llamadas.push("retry"))();
    expect(registro.llamadas).toEqual(["vaciarCatalogos", "retry"]);
    const codigo = sinComentarios(leer("src/components/layout/pantalla-error.tsx"));
    expect(codigo).toMatch(/antes: \(\) => void = antesDeReintentar/);
    expect(codigo).toMatch(/antes\(\);\s*retry\(\);/);
    expect(codigo).toContain("onClick={crearReintento(retry)}");
    // `antesDeReintentar` vacía la caché de catálogos (E2) y ya no queda ningún TODO del enganche.
    expect(codigo).toContain('import { vaciarCatalogos } from "@/lib/catalogos/instancia";');
    expect(codigo).toMatch(/export function antesDeReintentar\(\): void \{\s*vaciarCatalogos\(\);\s*\}/);
    expect(leer("src/components/layout/pantalla-error.tsx")).not.toContain("TODO");
  });

  it("el foco va al título al montar y el error se registra en la consola fuera de producción (no en pantalla)", () => {
    const codigo = sinComentarios(leer("src/components/layout/pantalla-error.tsx"));
    expect(codigo).toMatch(/useEffect\(\(\) => \{\s*if \(process\.env\.NODE_ENV !== "production"\) console\.error\(error\);\s*\}, \[error\]\);/);
    expect(codigo).toMatch(/useEffect\(\(\) => \{\s*titulo\.current\?\.focus\(\);\s*\}, \[\]\);/);
  });

  it("`codigoDeError` solo lee el `digest` de un `Error`", () => {
    expect(codigoDeError(conDigest)).toBe("abc123");
    expect(codigoDeError(new Error("x"))).toBeNull();
    expect(codigoDeError(Object.assign(new Error("x"), { digest: "" }))).toBeNull();
    expect(codigoDeError(Object.assign(new Error("x"), { digest: 7 }))).toBeNull();
    expect(codigoDeError({ digest: "d" })).toBeNull();
    expect(codigoDeError(undefined)).toBeNull();
  });

  it("`PantallaError` dentro de `AppShell` no se centra en la ventana; en la raíz, sí", () => {
    expect(html(createElement(PantallaError, { error: null, retry: () => {} }))).toMatch(/^<div class="flex justify-center py-10">/);
    expect(html(createElement(PantallaError, { error: null, retry: () => {}, centrada: true }))).toMatch(/^<main class="flex min-h-full flex-1/);
  });
});

describe("R-5 · `perfilActual()` con `cache()` y error de lectura visible", () => {
  beforeEach(() => {
    sb.usuario = { id: "u-c1", email: "c1@ejemplo.test" };
    sb.perfil = { data: null, error: null };
    sb.getUser = 0;
  });

  it("estática: `guard.ts` importa `cache` de `react` y envuelve `perfilActual`; `requireUser` no", () => {
    const codigo = sinComentarios(leer("src/lib/auth/guard.ts"));
    expect(codigo).toContain('import { cache } from "react";');
    expect(codigo).toMatch(/export const perfilActual = cache\(async \(\)/);
    expect(codigo).toMatch(/export async function requireUser\(\)/);
    expect(codigo).not.toMatch(/requireUser = cache/);
    expect(codigo).not.toMatch(/unstable_cache|"use cache"|force-cache|revalidate/);
  });

  it("si la consulta a `perfiles` devuelve `error`, lanza, y el texto no lleva el correo ni el id", async () => {
    sb.perfil = { data: null, error: { message: "timeout", code: "57014" } };
    const e = await perfilActual().then(
      () => null,
      (x: unknown) => x,
    );
    expect(e).toBeInstanceOf(Error);
    const texto = String((e as Error).message);
    expect(texto).toBe("No se pudo leer el perfil");
    expect(texto).not.toContain("c1@ejemplo.test");
    expect(texto).not.toContain("u-c1");
    expect(texto).not.toContain("timeout");
  });

  it("`data` nula sin error → `sin_perfil` (como hoy); usuario nulo → `sin_sesion`", async () => {
    await expect(perfilActual()).resolves.toEqual({ estado: "sin_perfil", email: "c1@ejemplo.test" });
    sb.usuario = null;
    await expect(perfilActual()).resolves.toEqual({ estado: "sin_sesion" });
  });

  it("perfil activo → `ok` con el rol normalizado; inactivo → `inactivo`", async () => {
    const perfil = { id: "u-c1", email: "c1@ejemplo.test", nombre: "C1", rol: "comprador", activo: true };
    sb.perfil = { data: perfil, error: null };
    await expect(perfilActual()).resolves.toMatchObject({ estado: "ok", rol: "comprador", perfil });
    sb.perfil = { data: { ...perfil, activo: false }, error: null };
    await expect(perfilActual()).resolves.toEqual({ estado: "inactivo", email: "c1@ejemplo.test" });
  });
});

describe("R-5 · `AppShell` en una ruta que el rol no ve", () => {
  const PERFIL = { id: "p-c1", email: "c1@ejemplo.test", nombre: "C1", rol: "comprador" as const };
  const hijo = createElement("p", null, "contenido-de-la-pagina");
  /** `AppShell` con su hijo (las props exigen `children`; la regla `react/no-children-prop` pide pasarlo aparte). */
  const Shell = AppShell as unknown as (p: { perfil: typeof PERFIL }) => ReactNode;

  it("pinta el aviso con `role=\"status\"` y no los `children`; el menú sigue", () => {
    nav.pathname = "/maestros/agrupacion-gmle";
    const h = html(createElement(Shell, { perfil: PERFIL }, hijo));
    expect(h).toContain('<p role="status" class="py-10 text-center text-sm text-tinta-suave">Esta pantalla no está disponible para tu rol. Volviendo al inicio…</p>');
    expect(h).not.toContain("contenido-de-la-pagina");
    expect(h).toContain('id="menu-principal"');
  });

  it("en una ruta permitida pinta los `children` y no el aviso", () => {
    nav.pathname = "/compras/registro";
    const h = html(createElement(Shell, { perfil: PERFIL }, hijo));
    expect(h).toContain("contenido-de-la-pagina");
    expect(h).not.toContain("no está disponible para tu rol");
  });

  it("estática: ya no devuelve `null` al negar la ruta y sigue llevando a Inicio", () => {
    const codigo = sinComentarios(leer("src/components/layout/app-shell.tsx"));
    expect(codigo).not.toContain("if (!permitida) return null;");
    expect(codigo).toContain('if (!permitida) router.replace("/");');
  });
});
