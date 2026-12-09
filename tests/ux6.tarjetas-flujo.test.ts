import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { OrdenTarjetas } from "../src/components/ui/orden-tarjetas";
import { claveVigenteOrden, opcionesOrden, textoSentidoOrden } from "../src/components/ui/orden-tarjetas-vista";
import * as vistaCompras from "../src/components/compras/vista-compras";
import { ListaFilas } from "../src/components/compras/lista-filas";
import { filasDeLista, ORDEN_INICIAL, type FilaDeLista } from "../src/components/compras/vista-flujo";
import { ETIQUETA_SENAL } from "../src/lib/flujo/tipos-api";
import { flujoEjemplo } from "./flujo.fixture";
import { vistaTabla, vistaTarjetas } from "./registro.soporte";

/** UX 6 · T7 y T8: `OrdenTarjetas` al kit y la lista del Flujo en tarjetas (ficha §3.4.0 y §3.4.1; R-7). */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};

describe("R-7 · `OrdenTarjetas` en el kit (T7)", () => {
  const opciones = [
    { clave: "a", titulo: "Columna A" },
    { clave: "b", titulo: "Columna B" },
  ] as const;

  it("los puros viven en `orden-tarjetas-vista.ts` y `vista-compras.ts` los sigue ofreciendo", () => {
    const columnas = [
      { clave: "a", titulo: "A", ordenable: true },
      { clave: "x", titulo: "X" },
      { clave: "b", titulo: "B", ordenable: true },
    ];
    expect(opcionesOrden(columnas)).toEqual([
      { clave: "a", titulo: "A" },
      { clave: "b", titulo: "B" },
    ]);
    expect(opcionesOrden(columnas, ["b"] as const)).toEqual([{ clave: "b", titulo: "B" }]);
    expect(textoSentidoOrden({ clave: "a", dir: "desc" })).toBe("▼ Descendente");
    expect(textoSentidoOrden(null)).toBe("▲ Ascendente");
    expect(vistaCompras.textoSentidoOrden).toBe(textoSentidoOrden);
    expect(vistaCompras.opcionesOrden([{ clave: "numero", titulo: "Compra", ordenable: true }, { clave: "otra", titulo: "O", ordenable: true }])).toEqual([
      { clave: "numero", titulo: "Compra" },
    ]);
    expect(claveVigenteOrden(opciones, { clave: "b", dir: "asc" })).toBe("b");
    expect(claveVigenteOrden(opciones, null)).toBe("");
    expect(claveVigenteOrden<string>(opciones, { clave: "z", dir: "asc" })).toBe("");
    expect(fuente("src/components/compras/vista-compras.ts")).toContain('from "@/components/ui/orden-tarjetas-vista"');
  });

  it("pinta el selector con «Orden de la lista» y el botón con el sentido vigente, el mismo HTML que tenía el Registro", () => {
    const sin = html(createElement(OrdenTarjetas<"a" | "b">, { opciones, orden: null, onOrdenar: noop }));
    expect(sin).toContain('<option value="" disabled="" selected="">Orden de la lista</option>');
    expect(sin).toContain("Ordenar por");
    expect(sin).toMatch(/<button[^>]*aria-label="Ascendente: invertir el orden"[^>]*>▲ Ascendente<\/button>/);
    expect(sin).toMatch(/<button[^>]*disabled=""/);
    expect(sin).toContain('title="Elige primero por qué ordenar"');
    const con = html(createElement(OrdenTarjetas<"a" | "b">, { opciones, orden: { clave: "b", dir: "desc" }, onOrdenar: noop, className: "mt-2" }));
    expect(con).toContain('<option value="b" selected="">Columna B</option>');
    expect(con).toMatch(/<button[^>]*aria-label="Descendente: invertir el orden"[^>]*>▼ Descendente<\/button>/);
    expect(con).not.toMatch(/<button[^>]*disabled=""/);
    expect(con).toMatch(/^<div class="flex items-end gap-2 mt-2">/);
  });

  it("el Registro usa el componente del kit y ya no repite el selector", () => {
    const f = fuente("src/components/compras/lista-compras.tsx");
    expect(f).toContain('import { OrdenTarjetas } from "@/components/ui/orden-tarjetas";');
    expect(f).not.toContain("Orden de la lista");
    expect(f).not.toContain("<Select");
  });
});

describe("R-7 · la lista del Flujo en tarjetas (T8)", () => {
  const RANGO = { imi_min: 4, imi_max: 8, meses_tarjeta: 6 };
  const flujo = flujoEjemplo();
  const base = filasDeLista(flujo.filas, flujo.catalogo).slice(0, 3);
  const conResumen = (f: FilaDeLista, cambios: Partial<FilaDeLista["fila"]["resumen"]>): FilaDeLista => ({ ...f, fila: { ...f.fila, resumen: { ...f.fila.resumen, ...cambios } } });
  const filas: FilaDeLista[] = [
    conResumen(base[0], { posibles: 25, por_confirmar: 10, posible_doble_conteo: 4 }),
    conResumen(base[1], { posibles: 0, por_confirmar: 0, posible_doble_conteo: 0 }),
    conResumen(base[2], { posibles: 0, por_confirmar: 0, posible_doble_conteo: 0 }),
  ];
  const enlace = (f: FilaDeLista) => `/compras/flujo?fila=${encodeURIComponent(f.clave)}`;
  const props = { filas, parametros: RANGO, orden: ORDEN_INICIAL, onOrdenar: noop, enlace };
  const h = html(createElement(ListaFilas, props));
  const tabla = vistaTabla(h);
  const tarjetas = vistaTarjetas(h);
  const items = [...tarjetas.matchAll(/<li\b[\s\S]*?<\/li>/g)].map((m) => m[0]);

  it("tabla en `hidden md:block` y una tarjeta por fila en `<ul aria-label=\"Filas del flujo\">` dentro de `md:hidden`", () => {
    expect(h.startsWith('<div class="hidden md:block">')).toBe(true);
    expect(tabla).toContain("<table");
    expect(tarjetas).not.toContain("<table");
    expect(tarjetas).toContain('<ul class="space-y-2 md:hidden" aria-label="Filas del flujo">');
    expect(items).toHaveLength(3);
    for (const f of filas) {
      const href = `href="${enlace(f).replace(/&/g, "&amp;")}"`;
      expect(tabla.split(href).length - 1, f.clave).toBe(1);
      expect(tarjetas.split(href).length - 1, f.clave).toBe(1);
    }
  });

  it("el enlace es lo primero de la tarjeta, con 44 px y sin precarga; al lado el sello de estado en texto", () => {
    for (const [i, li] of items.entries()) {
      const primero = li.match(/<a\b[^>]*>/)?.[0] ?? "";
      expect(li.indexOf("<a ")).toBeLessThan(li.indexOf("<dl"));
      expect(li.replace(/^<li[^>]*>(<div[^>]*>)?/, "").startsWith("<a ")).toBe(true);
      expect(primero).toContain("min-h-11");
      expect(primero).toContain(`href="${enlace(filas[i]).replace(/&/g, "&amp;")}"`);
      expect(li).toContain(`>${filas[i].ruta}</a>`);
      expect(li).toMatch(new RegExp(`-rotate-2[^"]*">${ETIQUETA_SENAL[filas[i].fila.resumen.senal]}</span>`));
      expect(li).toContain(filas[i].agrupacion);
    }
    // `EnlaceFila`: precarga apagada (estática, como el resto de §3.2.4).
    expect(fuente("src/components/compras/lista-filas.tsx")).toMatch(/<EnlaceFila href=\{enlace\} className="flex min-h-11/);
  });

  it("cifras con el rótulo y la unidad de su columna: IMI con su flecha, saldo, en camino y stock con CD", () => {
    for (const li of items) {
      for (const t of ["IMI", "meses", "Saldo por comprar", "u · próx. 6 meses", "En camino", "Stock cadena", "CD "]) expect(li, t).toContain(t);
      expect(li).toContain("<dl");
    }
    // La flecha del IMI fuera de rango (▼ o ▲) aparece en la tarjeta igual que en la tabla.
    const flechasTarjetas = [...items.join("").matchAll(/aria-hidden="true" class="ml-0.5[^"]*">([▼▲])/g)].length;
    expect(flechasTarjetas).toBe([...tabla.matchAll(/aria-hidden="true" class="ml-0.5[^"]*">([▼▲])/g)].length);
    expect(items[0]).toContain(`CD ${filas[0].fila.stock_k.cd.toLocaleString("en-US")}`);
  });

  it("«Posibles» y «Por confirmar» solo si no son cero, con el posible doble conteo en texto", () => {
    expect(items[0]).toContain("Posibles");
    expect(items[0]).toContain("Por confirmar");
    expect(items[0]).toContain("⚠ posible doble conteo");
    for (const li of items.slice(1)) {
      expect(li).not.toContain("Posibles");
      expect(li).not.toContain("Por confirmar");
      expect(li).not.toContain("doble conteo");
    }
  });

  it("«Ordenar por» ofrece las columnas ordenables de la tabla (Fila, Estado, IMI, Saldo, En camino, Stock) en su orden", () => {
    const opciones = [...tarjetas.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => m[1]);
    expect(opciones).toEqual(["", "fila", "estado", "imi", "saldo", "camino", "stock"]);
    expect(tarjetas).toContain('<option value="saldo" selected="">Saldo por comprar</option>');
    expect(tarjetas).toContain(">▼ Descendente</button>");
    const ordenablesTabla = [...tabla.matchAll(/title="Ordenar por ([^"]+)"/g)].length;
    expect(opciones.length - 1).toBe(ordenablesTabla);
  });

  it("vacío y carga una sola vez, fuera de las dos vistas", () => {
    const vacio = html(createElement(ListaFilas, { ...props, filas: [] }));
    expect(vacio.split("Ninguna fila con estos filtros.").length - 1).toBe(1);
    expect(vacio).not.toContain("<table");
    expect(vacio).not.toContain("<ul");
    expect(vacio).not.toContain("Ordenar por");
    const carga = html(createElement(ListaFilas, { ...props, cargando: true }));
    expect(carga.split('role="status"').length - 1).toBe(1);
    expect(carga.split("Cargando…").length - 1).toBe(1);
    expect(carga).toContain('<div class="hidden md:block" aria-hidden="true">');
    expect(carga).not.toContain("<ul");
    expect(carga).not.toContain("<a ");
  });

  it("los totales por grupo y la matriz siguen siendo tablas (no se tocan)", () => {
    for (const [r, tabla] of [["src/components/compras/totales-grupo.tsx", "<DataTable"], ["src/components/compras/tabla-matriz.tsx", "<table"]]) {
      const f = fuente(r);
      expect(f, r).toContain(tabla);
      expect(f, r).not.toContain("<ul");
    }
  });
});
