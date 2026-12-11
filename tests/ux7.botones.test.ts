import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { Button, clasesBoton } from "../src/components/ui/button";
import { EnlaceBoton } from "../src/components/ui/enlace-boton";
import { BotonVolver, type PropsVolver } from "../src/components/ui/boton-volver";

/**
 * UX 7 · E2, botones del kit (ficha `docs/modulos/ux7-cifras-botones-ayuda.md`, §3.2 y §6.1 R-6 a R-9; decisiones 463 y 464).
 *
 * R-6 y R-7 renderizan el kit en el servidor (sin DOM). R-8 y R-9 leen el código de `src` con el analizador de TypeScript, sin ejecutarlo
 * (como `tests/ux3.r16-sin-permisos-por-url.test.ts`): los comentarios no cuentan y las cadenas se miran como literales, estén donde estén.
 */

const RAIZ = path.resolve(__dirname, "..");
const leer = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const html = (el: ReactNode) => renderToStaticMarkup(el as Parameters<typeof renderToStaticMarkup>[0]);
/** Las props de `BotonVolver` sin `children`, conservando la unión (un `Omit` simple la aplanaría y perdería `disabled`). */
type SinHijos = PropsVolver extends infer P ? (P extends PropsVolver ? Omit<P, "children"> : never) : never;
const volver = (props: SinHijos, texto: string) => html(createElement(BotonVolver as (p: SinHijos) => ReactNode, props, texto));

function archivos(dir: string): string[] {
  return readdirSync(path.join(RAIZ, dir)).flatMap((n) => {
    const r = `${dir}/${n}`;
    return statSync(path.join(RAIZ, r)).isDirectory() ? archivos(r) : /\.tsx?$/.test(n) ? [r] : [];
  });
}

const analizar = (nombre: string, texto: string) =>
  ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, nombre.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

function recorrer(nodo: ts.Node, visitar: (n: ts.Node) => void): void {
  visitar(nodo);
  ts.forEachChild(nodo, (h) => recorrer(h, visitar));
}

type Hallazgo = { archivo: string; linea: number; texto: string };
const lineaDe = (fuente: ts.SourceFile, nodo: ts.Node) => fuente.getLineAndCharacterOfPosition(nodo.getStart(fuente)).line + 1;

// ─── R-8 · «←» a mano ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** El único archivo que escribe la flecha. */
const ARCHIVO_VOLVER = "src/components/ui/boton-volver.tsx";

/** «← Anterior» es paginación (anterior de una lista), no volver: se queda escrito a mano en estos dos archivos (ficha §0.3). */
const LISTA_BLANCA_FLECHA: Record<string, string> = {
  "src/app/(app)/planificacion/curvas-estacionalidad/navegar-agrupaciones.tsx": "«← Anterior» · «3 de 15» · «Siguiente →»: paginación entre agrupaciones, no volver",
  "src/app/(app)/planificacion/proyeccion/linea-tab.tsx": "«← Anterior»: paginación entre líneas, no volver",
};

/** La entidad HTML o el escape de la flecha, escritos en el código fuente. */
const FLECHA_ESCRITA = /&larr;|&#8592;|&#x0*2190;|\\u2190|\\u\{0*2190\}/i;

/** Los literales de texto que pinta un componente: texto JSX, cadenas, plantillas (cada trozo). */
const esLiteralDeTexto = (n: ts.Node) =>
  ts.isJsxText(n) || ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n);

/** El texto del literal tal como se verá: el de las cadenas ya trae los escapes resueltos; el del JSX, con las entidades de la flecha resueltas. */
function textoVisible(n: ts.Node, fuente: ts.SourceFile): string {
  const crudo = n.getText(fuente);
  const texto = ts.isJsxText(n) ? crudo : (n as ts.LiteralLikeNode).text;
  return texto.replace(new RegExp(FLECHA_ESCRITA.source, "gi"), "←");
}

/** ¿Empieza por la flecha suelta («←» solo, o «←» y un espacio)? */
const empiezaPorFlecha = (t: string) => /^←(\s|$)/.test(t.trimStart());

/** Los «←» escritos a mano en un archivo (R-8). */
export function flechasAMano(archivo: string, texto: string): Hallazgo[] {
  if (archivo === ARCHIVO_VOLVER) return [];
  const fuente = analizar(archivo, texto);
  const fuera: Hallazgo[] = [];
  recorrer(fuente, (n) => {
    if (!esLiteralDeTexto(n)) return;
    const crudo = n.getText(fuente);
    const visible = textoVisible(n, fuente);
    const entidad = FLECHA_ESCRITA.test(crudo);
    if (!entidad && !empiezaPorFlecha(visible)) return;
    if (!entidad && archivo in LISTA_BLANCA_FLECHA && /^←\s+Anterior\b/.test(visible.trim())) return;
    fuera.push({ archivo, linea: lineaDe(fuente, n), texto: visible.trim() });
  });
  return fuera;
}

// ─── R-9 · clases de botón copiadas ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Fuera del kit, solo estos dos literales llevan las clases de un botón, y ninguno es un enlace (ficha §0.3 y §3.2.5). */
const LISTA_BLANCA_CLASES: Record<string, string> = {
  "src/components/layout/boton-menu.tsx": "el botón ☰ del menú: un <button> propio con su aria-expanded y su aria-controls",
  "src/components/compras/dialogo-respuesta-sa.tsx": "la etiqueta de una opción de radio: no es enlace ni botón",
};

/** ¿Tiene a la vez `inline-flex`, `rounded-md` y (`border` o `bg-marca`)? */
export function pareceBoton(clases: string): boolean {
  const t = new Set(clases.split(/\s+/));
  return t.has("inline-flex") && t.has("rounded-md") && (t.has("border") || t.has("bg-marca"));
}

/** Los literales de texto con clases de botón de un archivo (R-9). Una plantilla se mira entera (sus trozos fijos unidos por espacios). */
export function clasesDeBotonAMano(archivo: string, texto: string): Hallazgo[] {
  const fuente = analizar(archivo, texto);
  const fuera: Hallazgo[] = [];
  recorrer(fuente, (n) => {
    let clases: string | null = null;
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) clases = n.text;
    else if (ts.isTemplateExpression(n)) clases = [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(" ");
    if (clases !== null && pareceBoton(clases)) fuera.push({ archivo, linea: lineaDe(fuente, n), texto: clases.slice(0, 80) });
  });
  return fuera;
}

// ─── Pruebas ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe("R-6 · `EnlaceBoton` y la variante `suave`", () => {
  it("pinta un `<a href>` con las clases de `clasesBoton` (por defecto primario y md)", () => {
    const h = html(createElement(EnlaceBoton, { href: "/compras/huecos" }, "Huecos"));
    expect(h).toBe(`<a class="${clasesBoton()}" href="/compras/huecos">Huecos</a>`);
    expect(h).toContain("bg-marca");
    expect(h).toContain("h-10");
    expect(h).toContain("focus-visible:outline-marca");
    expect(h).toContain("tactil:min-h-11");
  });

  it("respeta `variante`, `tamano` y `className`", () => {
    const h = html(createElement(EnlaceBoton, { href: "/x", variante: "secundario", tamano: "sm", className: "h-11!" }, "X"));
    expect(h).toBe(`<a class="${clasesBoton({ variante: "secundario", tamano: "sm", className: "h-11!" })}" href="/x">X</a>`);
  });

  it("es un `Link` de Next que pasa `prefetch`, `onClick` y `aria-*` tal cual (no fija `prefetch`)", () => {
    const onClick = () => {};
    for (const prefetch of [undefined, false, true, null, "auto" as const]) {
      const el = EnlaceBoton({ href: "/x", prefetch, onClick, "aria-label": "Ir", "aria-describedby": "ayuda", children: "X" }) as ReactElement<Record<string, unknown>>;
      expect(isValidElement(el)).toBe(true);
      expect(el.type).toBe(Link);
      expect(el.props.prefetch).toBe(prefetch);
      expect(el.props).toMatchObject({ href: "/x", onClick, "aria-label": "Ir", "aria-describedby": "ayuda", children: "X" });
      expect(el.props).not.toHaveProperty("variante");
      expect(el.props).not.toHaveProperty("tamano");
    }
  });

  it("los archivos de `EnlaceBoton` y `BotonVolver` no llevan \"use client\" (sirven en componentes de servidor, como `not-found.tsx`)", () => {
    for (const r of ["src/components/ui/enlace-boton.tsx", ARCHIVO_VOLVER]) expect(leer(r), r).not.toMatch(/^\s*["']use client["']/m);
  });

  it("`Button variante=\"suave\"` lleva las clases de «← Volver al hueco» (§3.2.1)", () => {
    const h = html(createElement(Button, { variante: "suave" }, "X"));
    for (const c of ["border", "border-marca/40", "bg-marca-suave", "text-marca-oscura", "hover:bg-marca-suave/70"]) expect(h.split('"')[3].split(" "), c).toContain(c);
    expect(clasesBoton({ variante: "suave" })).toContain("border border-marca/40 bg-marca-suave text-marca-oscura hover:bg-marca-suave/70");
  });
});

describe("R-7 · `BotonVolver`", () => {
  const FLECHA = '<span aria-hidden="true">←</span>';
  /** El nombre accesible: el texto sin lo `aria-hidden`. */
  const nombreAccesible = (h: string) => h.replace(/<span aria-hidden="true">[^<]*<\/span>/g, "").replace(/<[^>]+>/g, "").trim();

  it("con `href`: un `<a>` secundario sm por defecto, con la flecha oculta antes del texto", () => {
    const h = volver({ href: "/compras/flujo" }, "Volver a la lista");
    expect(h).toBe(`<a class="${clasesBoton({ variante: "secundario", tamano: "sm" })}" href="/compras/flujo">${FLECHA}Volver a la lista</a>`);
    expect(nombreAccesible(h)).toBe("Volver a la lista");
  });

  it("con `href` y `onClick`: el `onClick` llega al enlace (el Registro suelta su «volver» al pulsar)", () => {
    const onClick = () => {};
    const el = BotonVolver({ href: "/x", onClick, children: "Volver" }) as ReactElement<Record<string, unknown>>;
    expect(el.type).toBe(EnlaceBoton);
    expect(el.props).toMatchObject({ href: "/x", onClick, variante: "secundario", tamano: "sm" });
  });

  it("con `onClick` sin `href`: un `<button type=\"button\">` que respeta `disabled`", () => {
    const h = volver({ onClick: () => {} }, "Volver a Compras");
    expect(h).toBe(`<button type="button" class="${clasesBoton({ variante: "secundario", tamano: "sm" })}">${FLECHA}Volver a Compras</button>`);
    expect(nombreAccesible(h)).toBe("Volver a Compras");
    expect(volver({ onClick: () => {}, disabled: true }, "Volver")).toMatch(/^<button type="button"[^>]* disabled="">/);
    expect(volver({ onClick: () => {}, disabled: false }, "Volver")).not.toContain("disabled=");
  });

  it("`variante`, `tamano` y `className` llegan a las clases", () => {
    expect(volver({ href: "/r", variante: "suave" }, "Volver al hueco")).toContain(`class="${clasesBoton({ variante: "suave", tamano: "sm" })}"`);
    expect(volver({ onClick: () => {}, variante: "fantasma", tamano: "md" }, "Marcas al barrer")).toContain(`class="${clasesBoton({ variante: "fantasma", tamano: "md" })}"`);
    expect(volver({ onClick: () => {}, tamano: "md", className: "h-11! lg:hidden" }, "Volver")).toContain(`class="${clasesBoton({ variante: "secundario", tamano: "md", className: "h-11! lg:hidden" })}"`);
  });
});

describe("R-8 · ningún «←» escrito a mano fuera de `BotonVolver`", () => {
  it("casos sintéticos positivos", () => {
    const casos = [
      "const A = () => <span>← Volver</span>;",
      'const B = ({ h }: { h: boolean }) => <button>{h ? "← Volver al hueco" : "← Volver a Compras"}</button>;',
      "const C = () => <a>&larr; Volver</a>;",
      'const D = () => <a>{"\\u2190 Volver"}</a>;',
      'const E = () => <a>{"←"} Volver</a>;',
      "const F = (x: string) => <a>{`← ${x}`}</a>;",
      "const G = () => <a>\n          ← Volver a la lista\n        </a>;",
    ];
    for (const c of casos) expect(flechasAMano("src/x.tsx", c).length, c).toBeGreaterThan(0);
    // La ternaria cae por sus dos ramas.
    expect(flechasAMano("src/x.tsx", casos[1]).map((h) => h.texto)).toEqual(["← Volver al hueco", "← Volver a Compras"]);
  });

  it("casos sintéticos negativos", () => {
    const casos = [
      "// ← Volver\nconst A = 1;",
      "/** «← Volver a la lista» del detalle */\nconst B = 2;",
      "const C = () => <a>{/* ← Volver */}Volver</a>;",
      "const D = () => <a title={`Anterior (tecla ←)`}>Anterior</a>;",
      'const E = () => <a>Siguiente →</a>;',
    ];
    for (const c of casos) expect(flechasAMano("src/x.tsx", c), c).toEqual([]);
    const anterior = "const A = () => <button>\n  ← Anterior\n</button>;";
    for (const r of Object.keys(LISTA_BLANCA_FLECHA)) expect(flechasAMano(r, anterior), r).toEqual([]);
    expect(flechasAMano("src/otro.tsx", anterior)).toHaveLength(1);
    expect(flechasAMano(ARCHIVO_VOLVER, "const A = () => <span>←</span>;")).toEqual([]);
  });

  it("en `src` no queda ninguno (los 15 «←» pasaron a `BotonVolver`)", () => {
    const fuera = archivos("src").flatMap((r) => flechasAMano(r, leer(r)));
    expect(fuera).toEqual([]);
  }, 30_000);

  it("las dos entradas de la lista blanca siguen existiendo y usándose (si una deja de hacer falta, se quita)", () => {
    for (const [r, motivo] of Object.entries(LISTA_BLANCA_FLECHA)) {
      expect(motivo.length).toBeGreaterThan(10);
      expect(leer(r), r).toMatch(/←\s+Anterior/);
    }
  });
});

describe("R-9 · ningún literal con clases de botón copiadas fuera del kit", () => {
  it("casos sintéticos positivos", () => {
    const casos = [
      'const A = () => <a className="inline-flex h-8 items-center rounded-md border border-borde bg-superficie px-3">X</a>;',
      'const BOTON = "inline-flex h-11 items-center rounded-md bg-marca px-4 text-sm font-medium text-white";',
      "const C = (x: string) => <a className={`inline-flex ${x} rounded-md border px-3`}>X</a>;",
      "const D = `inline-flex rounded-md bg-marca`;",
    ];
    for (const c of casos) expect(clasesDeBotonAMano("src/x.tsx", c), c).toHaveLength(1);
  });

  it("casos sintéticos negativos", () => {
    const casos = [
      'import { clasesBoton } from "@/components/ui/button";\nconst A = () => <a className={clasesBoton({ variante: "secundario", tamano: "sm" })}>X</a>;',
      'const B = () => <span className="inline-flex items-center rounded-md px-2 text-xs">X</span>;',
      'const C = () => <span className="inline-flex rounded-md border-borde">X</span>;',
      'const D = () => <span className="flex rounded-md border">X</span>;',
      "// inline-flex rounded-md border\nconst E = 1;",
    ];
    for (const c of casos) expect(clasesDeBotonAMano("src/x.tsx", c), c).toEqual([]);
  });

  it("fuera de `src/components/ui/` solo quedan los dos sitios de la lista blanca", () => {
    const fuera = archivos("src")
      .filter((r) => !r.startsWith("src/components/ui/"))
      .flatMap((r) => clasesDeBotonAMano(r, leer(r)));
    const enLista = fuera.filter((h) => h.archivo in LISTA_BLANCA_CLASES);
    expect(fuera.filter((h) => !(h.archivo in LISTA_BLANCA_CLASES))).toEqual([]);
    // Cada entrada de la lista blanca se usa (si deja de hacer falta, se quita) y tiene su motivo.
    expect(new Set(enLista.map((h) => h.archivo))).toEqual(new Set(Object.keys(LISTA_BLANCA_CLASES)));
    for (const motivo of Object.values(LISTA_BLANCA_CLASES)) expect(motivo.length).toBeGreaterThan(10);
  });
});

describe("Adopción (§3.2.4)", () => {
  /** [archivo, `<BotonVolver` mínimos, `<EnlaceBoton` mínimos, `<EnlaceFila` mínimos] */
  const ADOPCION: [string, number, number, number][] = [
    ["src/app/(app)/compras/flujo/flujo-panel.tsx", 1, 1, 0],
    ["src/app/(app)/compras/huecos-panel.tsx", 0, 1, 0],
    ["src/app/(app)/compras/registro/registro-panel.tsx", 3, 1, 0],
    ["src/components/compras/agrupadores/panel-embarques.tsx", 1, 0, 0],
    ["src/components/compras/agrupadores/panel-viajes.tsx", 1, 0, 0],
    ["src/components/compras/nueva-compra.tsx", 1, 0, 0],
    ["src/components/compras/detalle-fila.tsx", 0, 1, 0],
    ["src/components/proveedores/detalle-proveedor.tsx", 1, 1, 0],
    ["src/app/(app)/planificacion/mesa/lamina.tsx", 1, 0, 0],
    ["src/app/(app)/planificacion/mesa/pestana-laminas.tsx", 0, 1, 0],
    ["src/app/(app)/planificacion/curvas-estacionalidad/detalle-agrupacion.tsx", 1, 0, 0],
    ["src/app/(app)/planificacion/curvas-estacionalidad/genero-mundo/detalle-gm.tsx", 2, 0, 0],
    ["src/app/(app)/planificacion/marcas-barrer/detalle-marca.tsx", 1, 0, 0],
    ["src/app/(app)/planificacion/proyeccion/gm-ia-detalle.tsx", 2, 0, 0],
    ["src/app/(app)/planificacion/proyeccion/cabecera-viva.tsx", 0, 1, 0],
    ["src/app/(app)/planificacion/proyeccion/fotos/fotos-panel.tsx", 0, 2, 4],
    ["src/app/(app)/planificacion/proyeccion/fotos/comparar/comparar-panel.tsx", 0, 1, 0],
    ["src/app/(app)/planificacion/aprobacion-direccion/tablero-panel.tsx", 0, 2, 0],
    ["src/app/(app)/planificacion/seguimiento/detalle-gml.tsx", 0, 1, 0],
    ["src/app/(app)/planificacion/seguimiento/seguimiento-panel.tsx", 0, 1, 0],
    ["src/app/(app)/maestros/arbol/arbol-panel.tsx", 0, 1, 0],
    ["src/app/(app)/maestros/arbol/catalogos/catalogos-panel.tsx", 0, 1, 0],
    ["src/components/proyeccion/barra-anio-nuevo.tsx", 0, 1, 0],
    ["src/components/layout/pantalla-error.tsx", 0, 1, 0],
    ["src/app/not-found.tsx", 0, 1, 0],
  ];
  const cuenta = (t: string, re: RegExp) => (t.match(re) ?? []).length;

  it("los 15 «←» pasan a `BotonVolver`, 19 enlaces a `EnlaceBoton` y los 4 de las listas de Fotos a `EnlaceFila`", () => {
    let volveres = 0;
    let enlaces = 0;
    for (const [r, v, e, f] of ADOPCION) {
      const t = leer(r);
      expect(cuenta(t, /<BotonVolver\b/g), `${r} · BotonVolver`).toBe(v);
      expect(cuenta(t, /<EnlaceBoton\b/g), `${r} · EnlaceBoton`).toBe(e);
      expect(cuenta(t, /<EnlaceFila\b/g), `${r} · EnlaceFila`).toBe(f);
      volveres += v;
      enlaces += e;
    }
    expect(volveres).toBe(15);
    expect(enlaces).toBe(19);
  });

  it("ningún `Link` con `clasesBoton()`: el único `clasesBoton` fuera del kit es de un `<a mailto>`, un `span` o un `EnlaceFila` (§3.2.2)", () => {
    for (const r of archivos("src").filter((x) => !x.startsWith("src/components/ui/"))) {
      const fuente = analizar(r, leer(r));
      recorrer(fuente, (n) => {
        if (!ts.isJsxOpeningElement(n) && !ts.isJsxSelfClosingElement(n)) return;
        if (n.tagName.getText(fuente) !== "Link") return;
        const clase = n.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText(fuente) === "className");
        expect(clase?.getText(fuente) ?? "", `${r}:${lineaDe(fuente, n)}`).not.toContain("clasesBoton");
      });
    }
  });

  it("la tarjeta de hueco imita el botón «Ver flujo» con `clasesBoton`, no con clases copiadas", () => {
    expect(leer("src/components/compras/tarjeta-hueco.tsx")).toContain('<span aria-hidden className={clasesBoton({ variante: "secundario", tamano: "sm" })}>');
  });
});
