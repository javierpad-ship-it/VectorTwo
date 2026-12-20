import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import { crearAlmacenLocal, localStorageDelNavegador } from "@/lib/almacen-local";
import { claveIntro, IntroPantalla, leerIntro, ROTULO_INTRO } from "@/components/ui/intro-pantalla";

/**
 * UX 7 · E3: explicación plegable bajo el título (ficha `docs/modulos/ux7-cifras-botones-ayuda.md`, §3.3; decisión 465 propuesta).
 * R-10 (render de servidor y lectura tolerante), R-11 (almacén local extraído del menú) y R-12 (adopción estática con el analizador de
 * TypeScript). Vitest en `node`, sin DOM.
 */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const html = (el: ReactNode) => renderToStaticMarkup(el as Parameters<typeof renderToStaticMarkup>[0]);
/** `IntroPantalla` con los hijos como tercer argumento de `createElement` (el tipo exige `children` en las props). */
const Intro = IntroPantalla as unknown as (p: Omit<Parameters<typeof IntroPantalla>[0], "children">) => ReactNode;
const intro = (props: Omit<Parameters<typeof IntroPantalla>[0], "children">, resto: ReactNode) => html(createElement(Intro, props, resto));

/** Atributos del primer `<etiqueta …>` del HTML. */
function atributos(h: string, etiqueta: string): Record<string, string> {
  const m = h.match(new RegExp(`<${etiqueta}(?:\\s([^>]*))?>`));
  if (!m) throw new Error(`sin <${etiqueta}>`);
  return Object.fromEntries([...(m[1] ?? "").matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k.toLowerCase(), v]));
}

/** Un `Storage` falso que anota las llamadas. */
function almacenFalso(datos: Map<string, string>, llamadas: string[]) {
  return {
    getItem: (k: string) => {
      llamadas.push("getItem");
      return datos.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      llamadas.push("setItem");
      datos.set(k, v);
    },
  } as unknown as Storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("R-10 · IntroPantalla en el servidor", () => {
  const RESUMEN = "Qué filas necesitan compra, cuáles tienen de más y qué viene en camino.";
  const RESTO = "El estado es la peor señal de los próximos meses. El sistema propone y avisa: tú decides qué hueco atacar.";
  const h = intro({ pantalla: "compras.prueba", resumen: RESUMEN }, RESTO);

  it("el resumen va dentro del `<p>`, seguido de un espacio y del botón; ningún `div` dentro del `<p>`", () => {
    const p = h.match(/^<p class="([^"]*)">([\s\S]*?)<\/p>/);
    expect(p).not.toBeNull();
    expect(p![1]).toBe("mt-1 text-sm text-tinta-suave");
    expect(p![2].startsWith(`${RESUMEN} <button `)).toBe(true);
    expect(p![2]).not.toContain("<div");
    expect(p![2]).not.toContain(RESTO);
  });

  it("botón nativo con el rótulo exacto, `aria-expanded=false`, `aria-controls` igual al `id` del `div`, y el triángulo cerrado oculto al lector", () => {
    const boton = atributos(h, "button");
    const div = atributos(h, "div");
    expect(boton.type).toBe("button");
    expect(boton["aria-expanded"]).toBe("false");
    expect(div.id).toBeTruthy();
    expect(boton["aria-controls"]).toBe(div.id);
    expect(h).toMatch(new RegExp(`<button [^>]*>${ROTULO_INTRO.replace(/\?/g, "\\?")}<span aria-hidden="true"> ▸</span></button>`));
    expect(ROTULO_INTRO).toBe("¿Cómo se lee esta pantalla?");
    // UX 8 (§3.4): el área táctil la da el pseudo-elemento (`tactil:after:-inset-y-3`), no `tactil:py-3`.
    for (const c of ["underline", "text-marca-oscura", "focus-visible:outline-marca", "relative", "tactil:after:-inset-y-3"]) expect(boton.class.split(" "), c).toContain(c);
  });

  it("el resto va en el `div` hermano, en el DOM con `hidden` y entero", () => {
    expect(h).toMatch(/<\/p><div [^>]*>[\s\S]*<\/div>$/);
    const div = atributos(h, "div");
    expect(div.hidden).toBe("");
    expect(div.class).toBe("mt-1 text-sm text-tinta-suave");
    expect(h.endsWith(`>${RESTO}</div>`)).toBe(true);
  });

  it("acepta elementos en el resumen y en el resto, y `className` llega a los dos elementos", () => {
    const h2 = intro({ pantalla: "compras.prueba", resumen: createElement("strong", null, "Una."), className: "max-w-3xl" }, createElement("em", null, "Dos."));
    expect(atributos(h2, "p").class).toBe("mt-1 text-sm text-tinta-suave max-w-3xl");
    expect(atributos(h2, "div").class).toBe("mt-1 text-sm text-tinta-suave max-w-3xl");
    expect(h2).toContain("<strong>Una.</strong> <button ");
    expect(h2).toMatch(/<div [^>]*><em>Dos\.<\/em><\/div>$/);
  });

  it("con «abierta» guardada, el servidor (y la hidratación) pinta cerrada y no toca el navegador", () => {
    const datos = new Map([[claveIntro("compras.prueba"), "1"]]);
    const llamadas: string[] = [];
    vi.stubGlobal("window", { localStorage: almacenFalso(datos, llamadas) });
    const h3 = intro({ pantalla: "compras.prueba", resumen: RESUMEN }, RESTO);
    expect(h3).toBe(h);
    expect(atributos(h3, "button")["aria-expanded"]).toBe("false");
    expect(llamadas).toEqual([]);
  });

  it("dos explicaciones en la misma página tienen `id` distintos", () => {
    const doble = html(createElement("main", null, createElement(Intro, { pantalla: "a.uno", resumen: "Uno." }, "x"), createElement(Intro, { pantalla: "a.dos", resumen: "Dos." }, "y")));
    const ids = [...doble.matchAll(/<div id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it("leerIntro: «1» abierta, «0» cerrada, lo demás el defecto (null)", () => {
    expect(leerIntro("1")).toBe(true);
    expect(leerIntro("0")).toBe(false);
    for (const t of ["", null, undefined, "true", "false", "abierta", " 1", "{}", "10"]) expect(leerIntro(t), String(t)).toBeNull();
  });

  it("la clave es por pantalla y navegador, sin perfil", () => {
    expect(claveIntro("compras.huecos")).toBe("vector2.intro.v1.compras.huecos");
  });

  it("estático: lee con useSyncExternalStore (foto del servidor null), sin `window` ni `localStorage` en el render, y solo escribe «1» o «0» tras leer", () => {
    const s = fuente("src/components/ui/intro-pantalla.tsx");
    expect(s.startsWith('"use client";')).toBe(true);
    expect(s).toMatch(/useSyncExternalStore\(\s*almacen\.suscribir,\s*\(\) => almacen\.leer\(clave\),\s*\(\) => null\s*\)/);
    const codigo = s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(codigo).not.toMatch(/\bwindow\b|\blocalStorage\b|\.getItem\(|\.setItem\(/);
    expect(s).toMatch(/function alternar\(\) \{[^}]*if \(crudo === null\) return;\s*almacen\.escribir\(clave, abierta \? "0" : "1"\);/);
    expect(s.match(/almacen\.escribir\(/g)).toHaveLength(1);
  });
});

describe("R-11 · crearAlmacenLocal", () => {
  it("lee y escribe en el Storage, y avisa a los suscriptores hasta que se suelta", () => {
    const datos = new Map<string, string>();
    const llamadas: string[] = [];
    const almacen = crearAlmacenLocal(() => almacenFalso(datos, llamadas));
    expect(almacen.leer("k")).toBe("");
    let avisos = 0;
    const soltar = almacen.suscribir(() => avisos++);
    almacen.escribir("k", "1");
    expect(datos.get("k")).toBe("1");
    expect(almacen.leer("k")).toBe("1");
    expect(avisos).toBe(1);
    soltar();
    almacen.escribir("k", "0");
    expect(avisos).toBe(1);
    expect(llamadas).toEqual(["getItem", "setItem", "setItem"]);
  });

  it("lee lo que ya había en el Storage", () => {
    const almacen = crearAlmacenLocal(() => almacenFalso(new Map([["k", "0"]]), []));
    expect(almacen.leer("k")).toBe("0");
    expect(almacen.leer("otra")).toBe("");
  });

  it("con un Storage que lanza en getItem o setItem (o al pedirlo), o sin Storage, no lanza y sirve desde la memoria", () => {
    const lanza = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("lleno");
      },
    } as unknown as Storage;
    const obtenedores: (() => Storage | null | undefined)[] = [
      () => lanza,
      () => {
        throw new Error("SecurityError");
      },
      () => undefined,
      () => null,
    ];
    for (const obtener of obtenedores) {
      const almacen = crearAlmacenLocal(obtener);
      expect(() => almacen.leer("k")).not.toThrow();
      expect(almacen.leer("k")).toBe("");
      let avisos = 0;
      almacen.suscribir(() => avisos++);
      expect(() => almacen.escribir("k", "1")).not.toThrow();
      expect(avisos).toBe(1);
      expect(almacen.leer("k")).toBe("1");
    }
  });

  it("localStorageDelNavegador: nada en el servidor, el del navegador si hay `window`", () => {
    expect(localStorageDelNavegador()).toBeUndefined();
    const storage = almacenFalso(new Map(), []);
    vi.stubGlobal("window", { localStorage: storage });
    expect(localStorageDelNavegador()).toBe(storage);
  });

  it("el menú usa el almacén extraído y no toca `localStorage` por su cuenta", () => {
    const menu = fuente("src/components/layout/menu-plegado.ts");
    expect(menu).toMatch(/import \{ crearAlmacenLocal, localStorageDelNavegador \} from "@\/lib\/almacen-local";/);
    expect(menu).not.toMatch(/\.getItem\(|\.setItem\(/);
    const local = fuente("src/lib/almacen-local.ts");
    expect(local).not.toMatch(/^"use client"/);
    expect(local).toMatch(/try \{\s*return obtener\(\)\?\.getItem\(clave\)/);
    expect(local).toMatch(/try \{\s*obtener\(\)\?\.setItem\(clave, texto\)/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// R-12 · adopción estática

const PANTALLAS: Record<string, string> = {
  "src/app/(app)/compras/huecos-panel.tsx": "compras.huecos",
  "src/app/(app)/compras/proveedores/proveedores-panel.tsx": "compras.proveedores",
  "src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx": "planificacion.proyeccion",
  "src/app/(app)/planificacion/seguimiento/seguimiento-panel.tsx": "planificacion.seguimiento",
  "src/app/(app)/planificacion/aprobacion-direccion/tablero-panel.tsx": "planificacion.aprobacion-direccion",
  "src/app/(app)/planificacion/curvas-estacionalidad/curvas-panel.tsx": "planificacion.curvas",
  "src/app/(app)/planificacion/marcas-barrer/marcas-barrer-panel.tsx": "planificacion.marcas-barrer",
  "src/app/(app)/planificacion/proyeccion/fotos/comparar/comparar-panel.tsx": "planificacion.comparar",
  "src/app/(app)/maestros/intercompany/intercompany-panel.tsx": "maestros.intercompany",
  "src/app/(app)/maestros/marcas/marcas-panel.tsx": "maestros.marcas",
  "src/app/(app)/maestros/precios-objetivo/precios-objetivo-panel.tsx": "maestros.precios-objetivo",
  "src/app/(app)/administracion/aprobadores/aprobadores-panel.tsx": "administracion.aprobadores",
  "src/app/(app)/administracion/ia/ia-panel.tsx": "administracion.ia",
  // M16 (ficha 16 §4.3): la cobertura de líneas de Inicio, bajo su título de sección (`<h2>`; el `<h1>` de Inicio es el saludo).
  "src/components/inicio/cobertura.tsx": "inicio.cobertura",
  // M8 (ficha 08l §4.1): Necesidades de compra, posterior a la UX 7; explica en qué se diferencia de Huecos y del Flujo.
  "src/app/(app)/compras/necesidades/necesidades-panel.tsx": "compras.necesidades",
  "src/app/(app)/compras/pagos/pagos-panel.tsx": "compras.pagos",
};

/** Pantallas cuya explicación va bajo el título de una sección (`<h2>`) y no bajo el `<h1>` de la página. */
const BAJO_H2 = new Set(["src/components/inicio/cobertura.tsx"]);

/** Una sola frase (Viajes y embarques), importadores (§3.4.4) y las cuatro cuya primera frase pasa del 60 % (preguntas 7 y 14). */
const SIN_PLEGAR: Record<string, string> = {
  "src/app/(app)/compras/agrupadores/agrupadores-panel.tsx": "una sola frase",
  "src/app/(app)/compras/registro/registro-panel.tsx": "Registro (una frase) e Importar compras (importador)",
  "src/app/(app)/administracion/mesa-importar/importador.tsx": "importador",
  "src/app/(app)/compras/flujo/flujo-panel.tsx": "primera frase del 75 %",
  "src/app/(app)/planificacion/mesa/mesa-panel.tsx": "primera frase del 75 %",
  "src/app/(app)/planificacion/proyeccion/fotos/fotos-panel.tsx": "primera frase del 70 %",
  "src/app/(app)/maestros/agrupacion-gmle/agrupacion-gmle-panel.tsx": "primera frase del 69 %",
};

type Uso = { archivo: string; pantalla: string | null; resumen: string | null; resto: string | null; anterior: string | null };

function archivosTsx(dir: string): string[] {
  return readdirSync(path.join(RAIZ, dir)).flatMap((nombre) => {
    const rel = path.posix.join(dir, nombre);
    if (statSync(path.join(RAIZ, rel)).isDirectory()) return archivosTsx(rel);
    return rel.endsWith(".tsx") ? [rel] : [];
  });
}

/** Texto de los hijos JSX tal como lo pinta React (solo texto; `null` si hay expresiones o elementos). */
function textoJsx(hijos: ts.NodeArray<ts.JsxChild>): string | null {
  let texto = "";
  for (const h of hijos) {
    if (!ts.isJsxText(h)) return null;
    texto += h.text;
  }
  const lineas = texto.split("\n").map((l) => l.trim()).filter(Boolean);
  return lineas.join(" ");
}

function usosDeIntro(): Uso[] {
  const usos: Uso[] = [];
  for (const archivo of archivosTsx("src")) {
    if (archivo === "src/components/ui/intro-pantalla.tsx") continue;
    const texto = fuente(archivo);
    if (!texto.includes("IntroPantalla")) continue;
    const sf = ts.createSourceFile(archivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visitar = (n: ts.Node) => {
      const apertura = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
      if (apertura && apertura.tagName.getText(sf) === "IntroPantalla") {
        const literal = (nombre: string) => {
          const a = apertura.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === nombre);
          return a && ts.isJsxAttribute(a) && a.initializer && ts.isStringLiteral(a.initializer) ? a.initializer.text : null;
        };
        // El elemento JSX anterior entre los hermanos (sin contar espacios en blanco).
        let anterior: string | null = null;
        if (ts.isJsxElement(n) && ts.isJsxElement(n.parent)) {
          const hermanos = n.parent.children.filter((h) => !(ts.isJsxText(h) && h.containsOnlyTriviaWhiteSpaces));
          const previo = hermanos[hermanos.indexOf(n) - 1];
          if (previo && ts.isJsxElement(previo)) anterior = previo.openingElement.tagName.getText(sf);
        }
        usos.push({ archivo, pantalla: literal("pantalla"), resumen: literal("resumen"), resto: ts.isJsxElement(n) ? textoJsx(n.children) : null, anterior });
      }
      ts.forEachChild(n, visitar);
    };
    visitar(sf);
  }
  return usos;
}

describe("R-12 · adopción de IntroPantalla", () => {
  const usos = usosDeIntro();

  it("exactamente las 13 pantallas de §3.3.3 (y la cobertura de Inicio, M16) la usan, una vez cada una, con su `pantalla` literal", () => {
    expect(usos.map((u) => u.archivo).sort()).toEqual(Object.keys(PANTALLAS).sort());
    for (const u of usos) expect(u.pantalla, u.archivo).toBe(PANTALLAS[u.archivo]);
  });

  it("cada `pantalla` es literal, única en todo `src` y con la forma `seccion.nombre`", () => {
    const ids = usos.map((u) => u.pantalla);
    for (const id of ids) expect(id).toMatch(/^[a-z]+\.[a-z]+(?:-[a-z]+)*$/);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("va justo debajo del `<h1>`, con el resumen como texto literal de una frase y el resto como texto: el párrafo cumple el criterio de §3.3.3", () => {
    for (const u of usos) {
      expect(u.anterior, u.archivo).toBe(BAJO_H2.has(u.archivo) ? "h2" : "h1");
      expect(u.resumen, u.archivo).toMatch(/^[^.]+\.$/);
      expect(u.resto, u.archivo).toBeTruthy();
      const parrafo = `${u.resumen} ${u.resto}`;
      expect(parrafo.length, u.archivo).toBeGreaterThan(180);
      expect(u.resumen!.length / parrafo.length, u.archivo).toBeLessThanOrEqual(0.6);
    }
  });

  for (const [archivo, motivo] of Object.entries(SIN_PLEGAR)) {
    it(`no se usa en ${path.basename(archivo)} (${motivo})`, () => {
      expect(fuente(archivo)).not.toContain("IntroPantalla");
    });
  }

  it("nadie más escribe la clave de la explicación", () => {
    const fuera = archivosTsx("src").filter((a) => a !== "src/components/ui/intro-pantalla.tsx" && fuente(a).includes("vector2.intro"));
    expect(fuera).toEqual([]);
  });
});
