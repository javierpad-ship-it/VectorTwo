import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataTable, type Columna } from "../src/components/ui/data-table";
import { Esqueleto, EsqueletoPagina, EsqueletoTabla, EsqueletoTarjetas } from "../src/components/ui/esqueleto";

/** UX 6 · T1 y T3: esqueletos del kit, `DataTable` cargando y esqueletos en Compras (ficha §3.2.1, R-1 y R-2). */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const html = (el: ReactNode) => renderToStaticMarkup(el as Parameters<typeof renderToStaticMarkup>[0]);
const cuenta = (s: string, sub: string) => s.split(sub).length - 1;

describe("R-1 · esqueletos del kit", () => {
  it("`Esqueleto` es un bloque `aria-hidden` que late, sin animación con movimiento reducido, con el tamaño de `className`", () => {
    const h = html(createElement(Esqueleto, { className: "h-4 w-10" }));
    expect(h).toMatch(/^<div aria-hidden="true" class="[^"]*\banimate-pulse\b[^"]*">/);
    expect(h).toContain("motion-reduce:animate-none");
    expect(h).toContain("bg-neutro-suave");
    expect(h).toContain("h-4 w-10");
    expect(html(createElement(Esqueleto, { tono: "borde" }))).toContain("bg-borde");
  });

  const piezas: [string, (anunciar: boolean, etiqueta?: string) => ReactNode][] = [
    ["EsqueletoTabla", (anunciar, etiqueta) => createElement(EsqueletoTabla, { columnas: 4, anunciar, etiqueta })],
    ["EsqueletoTarjetas lista", (anunciar, etiqueta) => createElement(EsqueletoTarjetas, { variante: "lista", anunciar, etiqueta })],
    ["EsqueletoTarjetas rejilla", (anunciar, etiqueta) => createElement(EsqueletoTarjetas, { variante: "rejilla", anunciar, etiqueta })],
  ];

  for (const [nombre, pieza] of piezas) {
    it(`${nombre}: con \`anunciar\`, la región que carga (role, aria-busy y la etiqueta oculta); sin él, ni role ni texto`, () => {
      const con = html(pieza(true, "Cargando huecos…"));
      expect(con).toMatch(/^<div[^>]* role="status" aria-busy="true">/);
      expect(cuenta(con, 'role="status"')).toBe(1);
      expect(con).toContain('<span class="sr-only">Cargando huecos…</span>');
      expect(html(pieza(true))).toContain('<span class="sr-only">Cargando…</span>');
      // El relleno va `aria-hidden` (el contenedor de los bloques y cada bloque).
      expect(con).toMatch(/<\/span><div aria-hidden="true"/);
      expect(con).toContain("motion-reduce:animate-none");

      const sin = html(pieza(false, "Cargando huecos…"));
      expect(sin).not.toContain("role=");
      expect(sin).not.toContain("aria-busy");
      expect(sin).not.toContain("sr-only");
      expect(sin).not.toContain("Cargando");
    });

    it(`${nombre}: el HTML es el mismo en dos pintados (sin azar)`, () => {
      expect(html(pieza(true))).toBe(html(pieza(true)));
    });
  }

  it("`EsqueletoTabla` pinta el encabezado y `filas` renglones de `columnas` bloques", () => {
    const h = html(createElement(EsqueletoTabla, { columnas: 3, filas: 2, anunciar: false }));
    expect(h.startsWith('<div class="overflow-hidden rounded-lg border border-borde">')).toBe(true);
    // 3 del encabezado (tono borde) y 2 × 3 del cuerpo.
    expect(cuenta(h, "bg-borde animate-pulse")).toBe(3);
    expect(cuenta(h, "bg-neutro-suave animate-pulse")).toBe(6);
  });

  it("`EsqueletoTarjetas`: `cantidad` tarjetas, en una columna o en rejilla `sm:grid-cols-2 xl:grid-cols-3`", () => {
    const rejilla = html(createElement(EsqueletoTarjetas, { variante: "rejilla", cantidad: 3 }));
    expect(rejilla).toContain("sm:grid-cols-2 xl:grid-cols-3");
    expect(cuenta(rejilla, "rounded-lg border border-borde bg-superficie p-3")).toBe(3);
    const lista = html(createElement(EsqueletoTarjetas, { variante: "lista", cantidad: 2 }));
    expect(lista).not.toContain("grid-cols-2");
    expect(cuenta(lista, "rounded-lg border border-borde bg-superficie p-3")).toBe(2);
  });

  it("`EsqueletoPagina`: un solo `role=\"status\"` en todo su HTML, con título, barra y tabla o tarjetas", () => {
    for (const variante of ["tabla", "tarjetas"] as const) {
      const h = html(createElement(EsqueletoPagina, { variante }));
      expect(cuenta(h, 'role="status"'), variante).toBe(1);
      expect(cuenta(h, "aria-busy"), variante).toBe(1);
      expect(cuenta(h, "sr-only"), variante).toBe(1);
      expect(h).toMatch(/^<div class="space-y-5" role="status" aria-busy="true"><span class="sr-only">Cargando…<\/span>/);
      expect(h).toContain("h-7 w-64");
      expect(h).toBe(html(createElement(EsqueletoPagina, { variante })));
    }
    expect(html(createElement(EsqueletoPagina, {}))).toContain("overflow-hidden rounded-lg border border-borde");
    expect(html(createElement(EsqueletoPagina, { variante: "tarjetas" }))).toContain("sm:grid-cols-2 xl:grid-cols-3");
  });

  it("el módulo no es de cliente (lo pintan los `loading.tsx`)", () => {
    expect(fuente("src/components/ui/esqueleto.tsx")).not.toMatch(/^["']use client["']/m);
  });
});

describe("R-1 · `DataTable` con `cargando`", () => {
  type F = { id: string };
  const columnas: Columna<F>[] = [
    { clave: "a", titulo: "A", fija: true, className: "min-w-28", render: (f) => f.id, pie: "T" },
    { clave: "b", titulo: "B", className: "text-right", render: (f) => `${f.id}!` },
    { clave: "c", titulo: "C", render: (f) => f.id },
  ];
  const tabla = (props: Partial<Parameters<typeof DataTable<F>>[0]>) =>
    html(createElement(DataTable<F>, { columnas, filas: [{ id: "x" }, { id: "y" }], claveFila: (f: F) => f.id, ...props } as Parameters<typeof DataTable<F>>[0]));
  const renglones = (h: string) => [...h.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/g)].map((m) => m[0]).slice(1); // sin el del encabezado

  it("tres renglones de bloques, con el `className` de cada columna, «Cargando…» una vez y `aria-busy` en el `<tbody>`", () => {
    const h = tabla({ cargando: true });
    expect(h).toContain('<tbody class="divide-y divide-borde" aria-busy="true">');
    expect(cuenta(h, "Cargando…")).toBe(1);
    const rs = renglones(h);
    expect(rs).toHaveLength(3);
    for (const r of rs) {
      const celdas = [...r.matchAll(/<td class="([^"]*)"/g)].map((m) => m[1]);
      expect(celdas).toHaveLength(3);
      expect(celdas[0]).toContain("min-w-28");
      expect(celdas[0]).toContain("sticky");
      expect(celdas[1]).toContain("text-right");
      expect(cuenta(r, "animate-pulse")).toBe(3);
      expect(r).not.toContain(">x<");
    }
    expect(rs[0]).toMatch(/^<tr><td[^>]*><span class="sr-only">Cargando…<\/span>/);
    expect(rs[1].startsWith('<tr aria-hidden="true">')).toBe(true);
    expect(rs[2].startsWith('<tr aria-hidden="true">')).toBe(true);
  });

  it("cargando no pinta el pie, ni con encabezado fijo; el encabezado sigue igual", () => {
    const h = tabla({ cargando: true, encabezadoFijo: true, etiqueta: "E" });
    expect(h).not.toContain("<tfoot");
    expect(h).toContain('role="region" aria-label="E (desplazable)"');
    expect(h).toContain('<th scope="col"');
    expect(cuenta(h, "Cargando…")).toBe(1);
  });

  it("sin `cargando`, el HTML de antes: sin `aria-busy`, las filas y el pie", () => {
    const h = tabla({});
    expect(h).toContain('<tbody class="divide-y divide-borde"><tr class="hover:bg-fondo/60">');
    expect(h).not.toContain("aria-busy");
    expect(h).not.toContain("animate-pulse");
    expect(h).toContain("<tfoot");
    expect(renglones(h).filter((r) => !r.includes("<th scope=\"row\""))).toHaveLength(2);
  });
});
