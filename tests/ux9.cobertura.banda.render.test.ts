import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Rol } from "@/lib/auth/roles";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { apiPantalla, linea } from "./cobertura.pantalla.fixture";

/**
 * UX 9 · casillas de banda de IMI en la grilla de Inicio (ficha `ux9-filtro-banda-cobertura.md` §4.3, §4.4 y §6.1; decisión 496): `CoberturaVista`
 * pintada en el servidor con `next/navigation` simulado (como en `cobertura.render.test.ts`). Un render de servidor sale como en un teléfono: las
 * clases `sm:` y `tactil:` se comprueban por su presencia.
 *
 * Fixture en dic-26 con el interruptor en el defecto: Quiebre a y f, Bajo ninguna, Sano d, Exceso b (∞) y e, y c sin IMI («—»).
 */
const estado = vi.hoisted(() => ({ query: "" }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(estado.query),
  usePathname: () => "/",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  redirect: () => {},
}));

const { CoberturaVista, CoberturaCargando } = await import("@/components/inicio/cobertura");
const { escribirParametros } = await import("@/lib/url/use-parametros-url");
const { Checkbox } = await import("@/components/ui/checkbox");
const { cambiosVerCobertura } = await import("@/components/inicio/vista-cobertura");

function pinta(query = "", api: CoberturaApi = apiPantalla(), rol: Rol = "admin"): string {
  estado.query = query;
  return renderToStaticMarkup(createElement(CoberturaVista, { api, rol }));
}

/** Texto visible sin etiquetas, con los espacios juntos (y sin las entidades de `<`, `>` y comillas). */
const texto = (h: string) =>
  h
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

/** El `<fieldset>` de las bandas. */
const fieldset = (h: string): string => {
  const m = /<fieldset[^>]*>[\s\S]*?<\/fieldset>/.exec(h);
  if (!m) throw new Error("no está el fieldset de bandas");
  return m[0];
};

/** Las cuatro casillas: el `<label>` entero, su `<input>`, el nombre visible (sin el conteo) y el conteo. */
const casillas = (h: string) =>
  [...fieldset(h).matchAll(/<label class="([^"]*)">([\s\S]*?)<\/label>/g)].map((m) => {
    const input = /<input [^>]*>/.exec(m[2])?.[0] ?? "";
    const spans = [...m[2].matchAll(/<span(?: class="([^"]*)")?>([^<]*)<\/span>/g)].map((s) => ({ clase: s[1] ?? "", texto: texto(s[2]) }));
    return {
      clase: m[1],
      input,
      aria: texto(/aria-label="([^"]*)"/.exec(input)?.[1] ?? ""),
      marcada: /\schecked=""/.test(input),
      nombre: spans.find((s) => s.clase === "")?.texto ?? "",
      conteo: spans.find((s) => s.clase.includes("num"))?.texto ?? "",
      muestra: /<span aria-hidden="true" class="[^"]*h-3 w-5[^"]*">/.test(m[2]),
    };
  });

/** Estado de los botones de los subtotales de la grilla (no el de «¿Cómo se lee esta pantalla?», que también lleva `aria-expanded`). */
const subtotales = (h: string): boolean[] => [...h.matchAll(/<button type="button" aria-expanded="(true|false)" class="inline-flex items-start/g)].map((m) => m[1] === "true");

const NOTA = "Solo líneas con IMI en dic-26: las «—» se ven sin banda marcada. El Total y los subtotales suman solo las líneas que se ven, y su IMI puede caer en otra banda.";

beforeEach(() => {
  estado.query = "";
});

describe("sin banda", () => {
  it("las cuatro casillas desmarcadas, en orden, con nombre, rango, muestra y conteo; el rótulo nombra `meses[0]`; sin nota", () => {
    const h = pinta();
    const f = fieldset(h);
    expect(f).toContain('<legend class="mb-1 block text-sm font-medium text-tinta">Banda al cierre de dic-26</legend>');
    const c = casillas(h);
    expect(c.map((x) => x.nombre)).toEqual(["Quiebre (< 2)", "Bajo (2 a < 4)", "Sano (4 a 8)", "Exceso (> 8 o sin venta)"]);
    expect(c.map((x) => x.conteo)).toEqual(["· 2", "· 0", "· 1", "· 2"]);
    expect(c.every((x) => !x.marcada)).toBe(true);
    expect(c.every((x) => x.muestra)).toBe(true);
    expect(texto(h)).not.toContain("Solo líneas con IMI en");
    expect(texto(h)).not.toContain("Quitar filtros");
    // Todas las líneas, «—» incluida.
    expect(texto(h)).toContain("Total (6)");
    expect(texto(h)).toContain("Blusas");
  });

  it("el fieldset va entre «Buscar línea» y la grilla, a todo el ancho en el celular y de su contenido desde `sm:`, con las casillas que bajan de renglón", () => {
    const h = pinta();
    expect(h.indexOf("Buscar línea")).toBeLessThan(h.indexOf("<fieldset"));
    expect(h).toMatch(/<fieldset class="[^"]*\bw-full\b[^"]*\bsm:w-auto\b[^"]*">/);
    expect(fieldset(h)).toContain('<div class="flex flex-wrap gap-x-4 gap-y-1">');
  });

  it("el rótulo no sigue el mes del indicador (`?mes=`)", () => {
    const h = pinta("mes=2027-02");
    expect(h).toContain('<option value="2027-02" selected="">');
    expect(fieldset(h)).toContain("Banda al cierre de dic-26");
    expect(casillas(pinta("mes=2027-02&banda=exceso")).map((x) => x.conteo)).toEqual(["· 2", "· 0", "· 1", "· 2"]);
  });
});

describe("con `banda=quiebre,exceso`", () => {
  it("las dos marcadas, la nota, «Total (4)» = quiebre + exceso, subtotales abiertos y «Quitar filtros»", () => {
    const h = pinta("banda=quiebre%2Cexceso");
    expect(casillas(h).map((x) => x.marcada)).toEqual([true, false, false, true]);
    const t = texto(h);
    expect(t).toContain(NOTA);
    expect(t).toContain("Total (4)");
    expect(t).toContain("Quitar filtros");
    expect(subtotales(h)).toEqual([true, true, true]);
    for (const v of ["Polos", "Casacas", "Faldas", "Niñas urbano"]) expect(t).toContain(v);
    for (const no of ["Shorts", "Blusas"]) expect(t).not.toContain(no);
    // Los conteos son los de antes del filtro por banda (cuántas traería cada casilla).
    expect(casillas(h).map((x) => x.conteo)).toEqual(["· 2", "· 0", "· 1", "· 2"]);
  });

  it("los conteos siguen a género, mundo y búsqueda", () => {
    const c = casillas(pinta("banda=quiebre,exceso&genero=hombre"));
    expect(c.map((x) => x.conteo)).toEqual(["· 1", "· 0", "· 1", "· 1"]);
    expect(texto(pinta("banda=quiebre,exceso&genero=hombre"))).toContain("Total Hombre (2)");
  });

  it(`con más de 40 líneas en la banda, los subtotales abren igual (y sin banda, no)`, () => {
    const base = apiPantalla();
    const a = linea(base, "a");
    const muchas = { ...base, lineas: Array.from({ length: 41 }, (_, i) => ({ ...a, lamina_id: `a${i}`, titulo: `Polos ${i}` })) };
    const con = pinta("banda=quiebre", muchas);
    expect(subtotales(con)).toEqual([true]);
    expect(texto(con)).toContain("Polos 40");
    const sin = pinta("", muchas);
    expect(subtotales(sin)).toEqual([false]);
    expect(texto(sin)).not.toContain("Polos 40");
  });
});

describe("una banda que no deja líneas", () => {
  it("«Ninguna línea con este filtro.»", () => {
    const h = pinta("banda=bajo");
    expect(casillas(h).map((x) => x.marcada)).toEqual([false, true, false, false]);
    expect(texto(h)).toContain("Ninguna línea con este filtro.");
    expect(texto(h)).toContain("Quitar filtros");
  });
});

describe("accesibilidad y táctil", () => {
  it("cada casilla lleva un `aria-label` igual a su nombre visible y el `<label>` lleva `tactil:min-h-11`", () => {
    const c = casillas(pinta("banda=sano"));
    expect(c).toHaveLength(4);
    for (const x of c) {
      expect(x.input).toContain('type="checkbox"');
      expect(x.aria).toBe(x.nombre);
      expect(x.clase.split(" ")).toContain("tactil:min-h-11");
      expect(x.clase).toContain("inline-flex items-center gap-2");
    }
  });

  it("QA 2: el `<label>` es el objetivo de toque; la casilla va sin su área de 44 px, que sobresalía hacia la vecina", () => {
    const f = fieldset(pinta());
    expect(f).not.toContain("tactil:-m-3");
    expect(f).not.toContain("tactil:p-3");
    expect(f.match(/<span data-area-casilla="true" class="inline-flex shrink-0 items-center justify-center tactil:cursor-pointer">/g)).toHaveLength(4);
  });

  it("QA 2: el `Checkbox` del kit conserva su área de 44 px por defecto (los demás usos no cambian) y la quita solo con `areaTactil={false}`", () => {
    const con = renderToStaticMarkup(createElement(Checkbox, { checked: false, onChange: () => {}, label: "x" }));
    expect(con).toContain('class="inline-flex shrink-0 items-center justify-center tactil:-m-3 tactil:p-3 tactil:cursor-pointer"');
    const sin = renderToStaticMarkup(createElement(Checkbox, { checked: false, onChange: () => {}, label: "x", areaTactil: false }));
    expect(sin).not.toContain("tactil:-m-3");
    expect(sin).toContain('aria-label="x"');
  });

  it("QA 1: el ancla de «Ver cobertura» es el `<h3>` «Cobertura por línea», justo antes de las casillas, con foco por programa y sin anillo", () => {
    const h = pinta("banda=quiebre,exceso");
    expect(h).toMatch(/<h3 id="cobertura-por-linea" tabindex="-1" class="[^"]*\boutline-none\b[^"]*">Cobertura por línea<\/h3>/);
    const h3 = h.indexOf('id="cobertura-por-linea"');
    expect(h3).toBeGreaterThan(h.indexOf("Por género"));
    expect(h3).toBeLessThan(h.indexOf("<fieldset"));
    expect(h.indexOf("<fieldset")).toBeLessThan(h.indexOf('>Total<span class="num text-xs font-normal text-tinta-suave">'));
    // El `<h2>` de la sección sigue siendo el rótulo de la sección (y está en el esqueleto), sin recibir foco.
    expect(h).toContain('<h2 id="titulo-cobertura" class="text-lg font-semibold text-tinta">');
    expect(renderToStaticMarkup(createElement(CoberturaCargando))).toContain('id="titulo-cobertura"');
  });
});

describe("cada rol ve las casillas sobre su alcance", () => {
  it("comprador con combinaciones: conteos de «Mis GM»", () => {
    const api = apiPantalla({ mias: ["a", "b", "c"] });
    expect(casillas(pinta("", api, "comprador")).map((x) => x.conteo)).toEqual(["· 1", "· 0", "· 0", "· 1"]);
    expect(casillas(pinta("mio=0", api, "comprador")).map((x) => x.conteo)).toEqual(["· 2", "· 0", "· 1", "· 2"]);
  });

  it("los cuatro roles ven el fieldset", () => {
    for (const rol of ["admin", "planner", "comprador", "gerente_compras"] as Rol[]) expect(casillas(pinta("", apiPantalla(), rol))).toHaveLength(4);
  });
});

describe("«Ver cobertura» escribe la URL sin navegar (§4.5)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Una ventana mínima: la ruta, la búsqueda, el `#` y lo que se escribió en el historial. */
  function ventana(search: string, hash = "") {
    const escrito: { modo: string; url: string }[] = [];
    const location = { pathname: "/", search, hash };
    const fijar = (modo: string) => (_: unknown, __: string, url: string) => {
      escrito.push({ modo, url });
      const u = new URL(url, "http://x");
      location.search = u.search;
      location.hash = u.hash;
    };
    vi.stubGlobal("window", { location, history: { pushState: fijar("push"), replaceState: fijar("replace") } });
    return escrito;
  }

  it("`escribirParametros` con ancla: `push` de la consulta de «Ver cobertura» más `#cobertura-por-linea`, conservando `mes` y `cruce`", () => {
    const escrito = ventana("?mes=2027-02&genero=hombre&q=polo&cruce=genero&mio=1");
    escribirParametros(cambiosVerCobertura("gerente_compras"), "push", { ancla: "cobertura-por-linea" });
    expect(escrito).toEqual([{ modo: "push", url: "/?mes=2027-02&cruce=genero&mio=0&banda=quiebre%2Cexceso#cobertura-por-linea" }]);
    // Ya filtrada y en el ancla: no escribe otra entrada.
    escribirParametros(cambiosVerCobertura("gerente_compras"), "push", { ancla: "cobertura-por-linea" });
    expect(escrito).toHaveLength(1);
  });

  it("sin ancla, conserva el `#` (lo que hace `cambiar` del gancho)", () => {
    const escrito = ventana("?banda=sano", "#otra");
    escribirParametros({ banda: null }, "replace");
    expect(escrito).toEqual([{ modo: "replace", url: "/#otra" }]);
    escribirParametros({ banda: null }, "replace");
    expect(escrito).toHaveLength(1);
  });

  it("QA 3: con `ancla: \"\"` (lo que usan los filtros de la sección) el `#` de «Ver cobertura» no se arrastra", () => {
    const escrito = ventana("?banda=quiebre%2Cexceso", "#cobertura-por-linea");
    // Una casilla: `replace` sin el `#`.
    escribirParametros({ banda: "quiebre" }, "replace", { ancla: "" });
    expect(escrito).toEqual([{ modo: "replace", url: "/?banda=quiebre" }]);
    // «Quitar filtros» tras «Ver cobertura»: `push` sin el `#` ni la banda.
    const otra = ventana("?banda=quiebre%2Cexceso&mes=2027-02", "#cobertura-por-linea");
    escribirParametros({ genero: null, mundo: null, q: null, banda: null }, "push", { ancla: "" });
    expect(otra).toEqual([{ modo: "push", url: "/?mes=2027-02" }]);
  });

  it("QA 3: todos los cambios de la sección pasan por el `cambiar` que quita el `#` (no por el del gancho)", () => {
    const f = readFileSync(path.resolve(__dirname, "../src/components/inicio/cobertura.tsx"), "utf8");
    expect(f).toContain('escribirParametros(cambios, modo, { ancla: "" });');
    expect(f).toContain("const { valor } = useParametrosUrl();");
    expect(f).not.toMatch(/\{\s*valor,\s*cambiar\s*\}\s*=\s*useParametrosUrl\(\)/);
  });

  it("el enlace corta solo el clic principal sin teclas, escribe con `push` y lleva el foco al título; no lee `useSearchParams` ni usa el router", () => {
    const f = readFileSync(path.resolve(__dirname, "../src/components/inicio/linea-descuadre.tsx"), "utf8");
    expect(f).toContain("if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;");
    expect(f).toContain('escribirParametros(cambiosVerCobertura(rol), "push", { ancla: ID_GRILLA_COBERTURA });');
    expect(f).toContain('titulo.scrollIntoView({ block: "start" });');
    expect(f).toContain("titulo.focus({ preventScroll: true });");
    expect(f).toContain("href={enlaceVerCobertura(rol)}");
    const codigo = f.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(codigo).not.toMatch(/useSearchParams|useRouter|router\.(push|replace)/);
  });
});
