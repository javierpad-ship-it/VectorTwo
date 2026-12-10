import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ListaCompras } from "../src/components/compras/lista-compras";
import { unidades } from "../src/components/compras/formato";
import { rotuloCompra } from "../src/components/compras/vista-etapas";
import {
  CLAVES_ORDEN_COMPRAS,
  opcionesOrden,
  textoCosto,
  textoSentidoOrden,
  textoTotalesTarjetas,
  totalesCompras,
  type OrdenCompras,
} from "../src/components/compras/vista-compras";
import { fechaPantalla } from "../src/lib/formato";
import type { CompraApi } from "../src/lib/compras/tipos-api";
import { comprasApiEjemplo } from "./compras.fixture";
import { vistaTabla, vistaTarjetas } from "./registro.soporte";

/** UX 5 · T8: tarjetas del Registro de compras en el celular (ficha §3.9, decisión 448; R-10). */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const cuenta = (s: string, sub: string) => s.split(sub).length - 1;
const noop = () => {};
const enlace = (c: CompraApi) => `/compras/registro?compra=${c.id}`;
const TRES = () => comprasApiEjemplo().slice(0, 3);
const tarjetas = (h: string) => [...vistaTarjetas(h).matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
const opcionesDe = (h: string) => [...vistaTarjetas(h).matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => ({ valor: m[1], texto: m[2] }));
/** Los títulos de los encabezados ordenables de la tabla, en su orden. */
const ordenablesTabla = (h: string) => [...vistaTabla(h).matchAll(/<button[^>]*title="Ordenar por [^"]*"[^>]*>([^<]+)</g)].map((m) => m[1]);

describe("R-10 · tarjetas del Registro", () => {
  it("la tabla va en `hidden md:block` y las tarjetas en un `<ul aria-label=\"Compras\">` con `md:hidden`, una por compra", () => {
    const cs = TRES();
    const h = html(createElement(ListaCompras, { compras: cs, enlace }));
    expect(h.startsWith('<div class="hidden md:block">')).toBe(true);
    expect(vistaTabla(h)).toContain('role="region" aria-label="Compras (desplazable)"');
    expect(vistaTabla(h)).toContain("<table");
    expect(vistaTarjetas(h)).not.toContain("<table");
    expect(vistaTarjetas(h)).toMatch(/<ul class="[^"]*\bmd:hidden\b[^"]*" aria-label="Compras">/);
    expect(tarjetas(h)).toHaveLength(cs.length);
  });

  it("cada tarjeta empieza por el enlace al detalle (44 px) y trae etapa en texto, unidades, recibidas, costo, fecha y número de líneas", () => {
    const cs = TRES();
    const h = html(createElement(ListaCompras, { compras: cs, enlace }));
    tarjetas(h).forEach((t, i) => {
      const c = cs[i];
      expect(t, c.numero).toMatch(new RegExp(`^<a class="[^"]*\\bmin-h-11\\b[^"]*" href="${enlace(c).replace(/[?]/g, "\\?")}">${c.numero}</a>`));
      expect(t).toContain(`>${rotuloCompra(c).texto}<`);
      expect(t).toContain(">Unidades</dt>");
      expect(t).toContain(`>${unidades(c.totales.unidades)}</dd>`);
      expect(t).toContain(">Recibidas</dt>");
      expect(t).toContain(`>${unidades(c.totales.recibidas)}</dd>`);
      expect(t).toContain(">Costo</dt>");
      expect(t).toContain(`>${textoCosto(c)}</dd>`);
      expect(t).toContain(`>${fechaPantalla(c.fecha_compra)}<`);
      expect(t).toContain(`>${c.lineas.length} ${c.lineas.length === 1 ? "línea" : "líneas"}<`);
      expect(t).toContain(`>${c.proveedor.nombre}<`);
    });
  });

  it("los rótulos de las cifras van en 11 px y los datos no bajan de 12 px", () => {
    const t = tarjetas(html(createElement(ListaCompras, { compras: TRES(), enlace })))[0];
    expect(cuenta(t, '<dt class="text-[11px] text-tinta-suave">')).toBe(3);
    expect(t).not.toMatch(/text-\[(?:9|10)px\]/);
  });

  it("con «Más columnas», la tarjeta suma el último cambio y quién creó la compra", () => {
    const corta = vistaTarjetas(html(createElement(ListaCompras, { compras: TRES(), enlace })));
    const larga = vistaTarjetas(html(createElement(ListaCompras, { compras: TRES(), enlace, masColumnas: true })));
    expect(corta).not.toContain("Creada por");
    expect(cuenta(larga, "Creada por")).toBe(3);
  });

  it("«Cargando…» y el vacío salen una sola vez, fuera de las dos vistas (el vacío con su botón, una sola vez)", () => {
    const cargando = html(createElement(ListaCompras, { compras: TRES(), enlace, cargando: true }));
    expect(cuenta(cargando, "Cargando…")).toBe(1);
    expect(vistaTabla(cargando)).toBe("");
    expect(vistaTarjetas(cargando)).toBe("");

    const vacio = createElement("span", null, "Ninguna compra con esos filtros.", createElement("button", { type: "button" }, "Quitar filtros"));
    const h = html(createElement(ListaCompras, { compras: [], enlace, vacio, onOrdenar: noop, totales: totalesCompras([]) }));
    expect(cuenta(h, "Ninguna compra con esos filtros.")).toBe(1);
    expect(cuenta(h, ">Quitar filtros</button>")).toBe(1);
    expect(h).not.toContain("<table");
    expect(h).not.toContain("<ul");
    expect(h).not.toContain("Ordenar por");
  });
});

describe("R-10 · orden en el celular", () => {
  it("`opcionesOrden` deja las ordenables con clave válida, en el orden de las columnas", () => {
    const columnas = [
      { clave: "numero", titulo: "Compra", ordenable: true },
      { clave: "proximo_hito", titulo: "Próximo hito" },
      { clave: "fecha", titulo: "Fecha", ordenable: true },
      { clave: "otra", titulo: "No es clave de orden", ordenable: true },
      { clave: "lineas", titulo: "Líneas", ordenable: true },
    ];
    expect(opcionesOrden(columnas)).toEqual([
      { clave: "numero", titulo: "Compra" },
      { clave: "fecha", titulo: "Fecha" },
      { clave: "lineas", titulo: "Líneas" },
    ]);
    expect(opcionesOrden([])).toEqual([]);
  });

  it("el selector ofrece las mismas columnas ordenables que la tabla, en su orden, y «Último cambio» solo con «Más columnas»", () => {
    const corta = html(createElement(ListaCompras, { compras: TRES(), enlace, onOrdenar: noop }));
    const larga = html(createElement(ListaCompras, { compras: TRES(), enlace, onOrdenar: noop, masColumnas: true }));
    for (const h of [corta, larga]) {
      const [primera, ...resto] = opcionesDe(h);
      expect(primera).toEqual({ valor: "", texto: "Orden de la lista" });
      expect(resto.map((o) => o.texto)).toEqual(ordenablesTabla(h));
      expect(resto.every((o) => (CLAVES_ORDEN_COMPRAS as readonly string[]).includes(o.valor))).toBe(true);
    }
    expect(opcionesDe(corta).map((o) => o.texto)).not.toContain("Último cambio");
    expect(opcionesDe(larga).map((o) => o.texto)).toContain("Último cambio");
    expect(opcionesDe(larga)).toHaveLength(CLAVES_ORDEN_COMPRAS.length + 1);
    // «Fecha» y «Líneas» son ordenables: por eso la tarjeta las muestra.
    expect(opcionesDe(corta).map((o) => o.valor)).toEqual(expect.arrayContaining(["fecha", "lineas"]));
  });

  it("sin orden: «Orden de la lista» elegida (deshabilitada) e «Invertir el orden» deshabilitado", () => {
    const h = vistaTarjetas(html(createElement(ListaCompras, { compras: TRES(), enlace, onOrdenar: noop, orden: null })));
    expect(h).toContain('<option value="" disabled="" selected="">Orden de la lista</option>');
    // WCAG 2.5.3: el nombre accesible empieza por el texto visible.
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Ascendente: invertir el orden"|<button[^>]*aria-label="Ascendente: invertir el orden"[^>]*disabled=""/);
    expect(h).toContain(">▲ Ascendente</button>");
  });

  it("con orden: la columna elegida en el selector y el botón dice el sentido vigente, habilitado", () => {
    const orden: OrdenCompras = { clave: "fecha", dir: "desc" };
    const h = vistaTarjetas(html(createElement(ListaCompras, { compras: TRES(), enlace, onOrdenar: noop, orden })));
    expect(h).toContain('<option value="fecha" selected="">Fecha</option>');
    const boton = h.match(/<button[^>]*aria-label="Descendente: invertir el orden"[^>]*>[^<]*<\/button>/)?.[0] ?? "";
    expect(boton).toContain(">▼ Descendente</button>");
    expect(boton).not.toContain('disabled=""');
    expect(textoSentidoOrden({ clave: "fecha", dir: "asc" })).toBe("▲ Ascendente");
    expect(textoSentidoOrden(null)).toBe("▲ Ascendente");
  });

  it("sin `onOrdenar`, ni selector ni «Invertir el orden»", () => {
    const h = html(createElement(ListaCompras, { compras: TRES(), enlace }));
    expect(h).not.toContain("Ordenar por");
    expect(h).not.toContain("invertir el orden");
    expect(h).not.toContain("<select");
  });

  it("el selector y el botón llaman al mismo `onOrdenar` que los encabezados (estática)", () => {
    const f = fuente("src/components/compras/lista-compras.tsx");
    // UX 6 §3.4.0: el selector y el botón viven en el kit (`OrdenTarjetas`), que recibe el mismo `onOrdenar`.
    expect(f).toContain("<OrdenTarjetas opciones={opcionesOrden(columnas)} orden={orden ?? null} onOrdenar={onOrdenar} />");
    const kit = fuente("src/components/ui/orden-tarjetas.tsx");
    expect(kit).toContain("onChange={(e) => onOrdenar(e.target.value as C)}");
    expect(kit).toMatch(/if \(claveVigente !== ""\) onOrdenar\(claveVigente\);/);
    // El estado de la compra es un solo componente para la columna y la tarjeta.
    expect(cuenta(f, "<EstadoCompra compra={c} hoy={hoy} />")).toBe(2);
  });
});

describe("R-10 · totales en el celular", () => {
  const ej = comprasApiEjemplo()[0];
  const lista: CompraApi[] = [
    { ...ej, id: "a", numero: "C-1", estado: "confirmada", moneda: "USD", totales: { unidades: 100, recibidas: 10, costo: 1000 } },
    { ...ej, id: "b", numero: "C-2", estado: "borrador", moneda: "PEN", totales: { unidades: 50, recibidas: 0, costo: null } },
    { ...ej, id: "c", numero: "C-3", estado: "cancelada", moneda: "USD", totales: { unidades: 7, recibidas: 0, costo: 70 } },
  ];

  it("la línea de totales va encima de las tarjetas, con borradores, canceladas y «sin costo» si hay", () => {
    const h = vistaTarjetas(html(createElement(ListaCompras, { compras: lista.slice(0, 1), enlace, totales: totalesCompras(lista) })));
    const linea = h.match(/<p class="text-xs font-medium text-tinta">([\s\S]*?)<\/p>/)?.[1] ?? "";
    expect(linea).toContain("Total · 2 compras · 150 u · 10 recibidas · US$ 1,000.00 · 1 sin costo");
    expect(linea).toContain("de ellas 1 en borrador · sin 1 cancelada");
    expect(h.indexOf("Total · 2 compras")).toBeLessThan(h.indexOf("<ul"));
  });

  it("sin compras sin costo, sin borradores ni canceladas: ninguna de esas notas", () => {
    const h = vistaTarjetas(html(createElement(ListaCompras, { compras: lista.slice(0, 1), enlace, totales: totalesCompras(lista.slice(0, 1)) })));
    expect(h).toContain("Total · 1 compra · 100 u · 10 recibidas · US$ 1,000.00<");
    for (const t of ["sin costo", "en borrador", "cancelada"]) expect(h, t).not.toContain(t);
  });

  it("sin `totales`, sin línea de totales", () => {
    expect(vistaTarjetas(html(createElement(ListaCompras, { compras: lista.slice(0, 1), enlace })))).not.toContain("Total ·");
  });

  it("`textoTotalesTarjetas` omite el costo cuando no hay nada que decir", () => {
    const soloCanceladas = totalesCompras([lista[2]]);
    expect(textoTotalesTarjetas(soloCanceladas)).toBe("Total · 0 compras · 0 u · 0 recibidas");
    expect(textoTotalesTarjetas(totalesCompras([lista[1]]))).toBe("Total · 1 compra · 50 u · 0 recibidas · 1 sin costo");
  });
});
