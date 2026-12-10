import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { comprasApiEjemplo } from "./compras.fixture";
import { filaDenimEjemplo, flujoEjemplo } from "./flujo.fixture";
import { cierreVigente } from "./llegadas.pantalla.fixture";
import { vistaTabla, vistaTarjetas } from "./registro.soporte";
import { ListaCierres } from "../src/components/compras/agrupadores/panel-por-cerrar";
import { ListaCompras } from "../src/components/compras/lista-compras";
import { ListaFilas } from "../src/components/compras/lista-filas";
import { columnasDetalle, filasMatrizDetalle } from "../src/components/compras/matriz";
import { TablaMatriz } from "../src/components/compras/tabla-matriz";
import { filasDeLista, ORDEN_INICIAL } from "../src/components/compras/vista-flujo";
import { Chips } from "../src/components/ui/chips";
import { TablaAgrupada } from "../src/components/ui/tabla-agrupada";
import type { CompraApi } from "../src/lib/compras/tipos-api";

/**
 * UX 7 · E1 · cifras (ficha `docs/modulos/ux7-cifras-botones-ayuda.md`, §3.1.1, I-4, R-4 y R-5): en Compras, Viajes y embarques,
 * Proveedores, Fotos y los dos conteos del kit, toda cifra va con la utilidad `num` (la letra normal con dígitos tabulares) y ninguna con
 * `font-mono`; la monoespaciada queda solo para los códigos de la lista blanca.
 */

const RAIZ = path.resolve(__dirname, "..");
const rel = (abs: string) => path.relative(RAIZ, abs).split(path.sep).join("/");
const leer = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");

function archivos(dir: string): string[] {
  const abs = path.join(RAIZ, dir);
  if (statSync(abs).isFile()) return [dir];
  const salida: string[] = [];
  for (const n of readdirSync(abs)) {
    const p = path.join(abs, n);
    if (statSync(p).isDirectory()) salida.push(...archivos(rel(p)));
    else if (/\.tsx?$/.test(n) && !n.endsWith(".d.ts")) salida.push(rel(p));
  }
  return salida;
}

const analizar = (nombre: string, texto: string) => ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, nombre.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

/** Los literales de texto de un archivo (cadenas, plantillas y sus trozos, texto JSX), sin comentarios. */
function literales(archivo: string, texto: string): { texto: string; linea: number }[] {
  const f = analizar(archivo, texto);
  const salida: { texto: string; linea: number }[] = [];
  const visitar = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n) || ts.isJsxText(n))
      salida.push({ texto: n.text, linea: f.getLineAndCharacterOfPosition(n.getStart(f)).line + 1 });
    ts.forEachChild(n, visitar);
  };
  visitar(f);
  return salida;
}

const tieneClase = (texto: string, clase: string) => new RegExp(`(^|\\s)${clase.replace(/[-]/g, "\\-")}(\\s|$)`).test(texto);

/** Donde se aplica I-4: las carpetas de Compras, Fotos y los dos conteos del kit. */
const ALCANCE = ["src/components/compras", "src/app/(app)/compras", "src/components/proveedores", "src/components/fotos", "src/components/ui/chips.tsx", "src/components/ui/tabla-agrupada.tsx"];

/** Los códigos siguen en `font-mono` (cuántos por archivo y por qué). Cualquier otro `font-mono` es una cifra que debió pasar a `num`. */
const MONO_PERMITIDO: Record<string, { cuantos: number; motivo: string }> = {
  "src/components/compras/reporte-agrupadores-compras.tsx": { cuantos: 1, motivo: "número de fila del archivo importado" },
  "src/components/compras/importar-compras.tsx": { cuantos: 1, motivo: "número de fila del archivo importado" },
  "src/components/compras/agrupadores/pestana-importar.tsx": { cuantos: 4, motivo: "números de fila del archivo, `codigo_final` y los códigos de viaje o embarque de la lista" },
  "src/components/compras/agrupadores/modal-viaje.tsx": { cuantos: 1, motivo: "campo del código del viaje" },
  "src/components/compras/agrupadores/modal-embarque.tsx": { cuantos: 1, motivo: "campo del código del embarque" },
  "src/components/compras/agrupadores/modal-paquete.tsx": { cuantos: 1, motivo: "campo del código del paquete" },
};

describe("R-4 · la utilidad `num` y su adopción", () => {
  it("globals.css define `@utility num`: la letra normal y `@apply tabular-nums`", () => {
    const css = leer("src/app/globals.css");
    const bloque = /@utility num\s*\{([^}]*)\}/.exec(css);
    expect(bloque, "falta @utility num").not.toBeNull();
    expect(bloque?.[1]).toMatch(/font-family:\s*var\(--font-sans\);/);
    expect(bloque?.[1]).toMatch(/@apply tabular-nums;/);
  });

  it("en Compras, Fotos y los conteos del kit no queda ningún `tabular-nums`, y `font-mono` solo en los códigos de la lista blanca", () => {
    const todos = ALCANCE.flatMap(archivos);
    expect(todos.length).toBeGreaterThan(120);
    const conTabular: string[] = [];
    const mono: Record<string, number[]> = {};
    for (const a of todos)
      for (const l of literales(a, leer(a))) {
        if (tieneClase(l.texto, "tabular-nums")) conTabular.push(`${a}:${l.linea}`);
        if (tieneClase(l.texto, "font-mono")) (mono[a] ??= []).push(l.linea);
      }
    expect(conTabular).toEqual([]);
    const fuera = Object.entries(mono)
      .filter(([a, lineas]) => MONO_PERMITIDO[a]?.cuantos !== lineas.length)
      .map(([a, lineas]) => `${a}: ${lineas.join(", ")}`);
    expect(fuera).toEqual([]);
    // Cada excepción de la lista blanca sigue existiendo (si un código deja de ir en mono, sobra).
    for (const [a, { cuantos, motivo }] of Object.entries(MONO_PERMITIDO)) expect(mono[a]?.length ?? 0, `${a} (${motivo})`).toBe(cuantos);
  });

  it("los conteos del kit (chip y grupo) llevan `num`; el campo de unidades de «Asignar» también", () => {
    const chips = renderToStaticMarkup(createElement(Chips<"a">, { items: [{ id: "a", label: "Todas", conteo: 12 }], activo: "a", onCambiar: () => {} }));
    expect(chips).toMatch(/class="[^"]*\bnum\b[^"]*">12/);
    expect(chips).not.toContain("font-mono");
    type F = { id: string; g: string };
    const grupos = renderToStaticMarkup(
      createElement(TablaAgrupada<F>, {
        etiqueta: "Filas",
        filas: [{ id: "1", g: "DENIM" }, { id: "2", g: "DENIM" }],
        grupo: (f: F) => f.g,
        columnas: [{ clave: "id", titulo: "Id", render: (f: F) => f.id }],
        claveFila: (f: F) => f.id,
        vacio: "Sin filas",
      }),
    );
    expect(grupos).toMatch(/<span class="num text-tinta-suave">\(2\)<\/span>/);
    expect(leer("src/components/compras/agrupadores/dialogo-asignar.tsx")).toContain('className="h-8 w-24 text-right num"');
  });
});

const sinMono = (h: string) => expect(h).not.toContain("font-mono");

describe("R-5 · render: las cifras de Compras llevan `num` y no `font-mono`", () => {
  it("una celda de la matriz del Flujo", () => {
    const denim = filaDenimEjemplo();
    const columnas = columnasDetalle(denim, 3);
    const h = renderToStaticMarkup(createElement(TablaMatriz, { columnas, filas: filasMatrizDetalle(denim, columnas, { imiMin: 4, imiMax: 8 }), titulo: "Flujo" }));
    expect(h).toMatch(/<td [^>]*class="[^"]*text-right num\b/);
    sinMono(h);
  });

  it("una fila de la lista del Flujo", () => {
    const flujo = flujoEjemplo();
    const h = renderToStaticMarkup(
      createElement(ListaFilas, { filas: filasDeLista(flujo.filas, flujo.catalogo), parametros: { imi_min: 4, imi_max: 8, meses_tarjeta: 6 }, orden: ORDEN_INICIAL, onOrdenar: () => {}, enlace: () => "#" }),
    );
    expect(h).toMatch(/<span class="num">[\d,]+<\/span>/);
    sinMono(h);
  });

  it("una fila del Registro, en la tabla y en la tarjeta", () => {
    const enlace = (c: CompraApi) => `/compras/registro?compra=${c.id}`;
    const h = renderToStaticMarkup(createElement(ListaCompras, { compras: comprasApiEjemplo().slice(0, 3), enlace }));
    const tabla = vistaTabla(h);
    const tarjetas = vistaTarjetas(h);
    expect(tabla).toMatch(/<span class="num">[\d,]+<\/span>/);
    expect(tarjetas).toMatch(/<dd class="num">[\d,]+<\/dd>/);
    sinMono(tabla);
    sinMono(tarjetas);
  });

  it("una fila de «Por cerrar» (cerradas recientemente)", () => {
    const h = renderToStaticMarkup(createElement(ListaCierres, { cierres: [cierreVigente()], puedeDeshacer: false, onDeshacer: () => {} }));
    expect(h).toContain('<span class="num">120 u · stock de nov-2026</span>');
    sinMono(h);
  });
});
