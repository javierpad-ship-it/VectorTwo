import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DetalleCompra } from "../src/components/compras/detalle-compra";
import { camposTarjeta, ordenarCampos, TarjetasDeColumnas } from "../src/components/ui/tarjetas-columnas";
import type { Columna } from "../src/components/ui/data-table";
import type { CompraApi } from "../src/lib/compras/tipos-api";
import { compraApiC12, compraApiC12Parcial } from "./compras.fixture";

/** UX 6 · T9: entregas e ingresos del detalle de compra en tarjetas en el celular (ficha §3.4.2; R-8). */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const cuenta = (s: string, sub: string) => s.split(sub).length - 1;
const noop = () => {};

/** C-000012 con dos entregas (nov con pendiente: «Confirmar ingreso»; dic ya recibida entera: sin acción) y un ingreso («Quitar»). */
function compraDeR8(): CompraApi {
  const c = compraApiC12Parcial();
  const l = c.lineas[0];
  const [nov, dic] = l.entregas;
  return { ...c, lineas: [{ ...l, entregas: [nov, { ...dic, asignadas: dic.unidades, pendiente: 0, vencida: false }] }, ...c.lineas.slice(1)] };
}

const detalle = (c: CompraApi, puedeEscribir: boolean) => html(createElement(DetalleCompra, { compra: c, puedeEscribir, onConfirmarIngreso: noop, onQuitarIngreso: noop, onCancelar: noop }));

/** Las dos vistas de un bloque («Entregas» o «Ingresos confirmados») de la línea 1. */
function vistas(h: string, bloque: "Entregas" | "Ingresos") {
  const titulo = bloque === "Entregas" ? ">Entregas</h5>" : ">Ingresos confirmados</h5>";
  const desde = h.indexOf(titulo);
  const ul = `<ul class="space-y-2 md:hidden" aria-label="${bloque} de la línea 1">`;
  const iUl = h.indexOf(ul, desde);
  const finBloque = h.indexOf("</h5>", desde + titulo.length);
  const tabla = h.slice(desde, iUl < 0 ? (finBloque < 0 ? undefined : finBloque) : iUl);
  const tarjetas = iUl < 0 ? "" : h.slice(iUl, h.indexOf("</ul>", iUl) + 5);
  return { tabla, tarjetas, items: [...tarjetas.matchAll(/<li\b[\s\S]*?<\/li>/g)].map((m) => m[0]) };
}

/** El pie de acción de una tarjeta: el `div` con `[&>*]:w-full [&>*]:min-h-11` (en el HTML, con `&amp;` y `&gt;`). */
const PIE = /<div class="mt-3 \[&amp;&gt;\*\]:w-full \[&amp;&gt;\*\]:min-h-11[^"]*">/;

describe("R-8 · `camposTarjeta` separa la acción", () => {
  const columnas: Columna<{ id: string }>[] = [
    { clave: "mes", titulo: "Mes", render: () => "m" },
    { clave: "accion", titulo: "", render: () => "a" },
    { clave: "unidades", titulo: "Unidades", render: () => "u" },
    { clave: "estado", titulo: "Estado", render: () => "e" },
  ];

  it("datos en el orden de la tabla y la de `accion` aparte; sin ella, `null`", () => {
    const { datos, accion } = camposTarjeta(columnas);
    expect(datos.map((c) => c.clave)).toEqual(["mes", "unidades", "estado"]);
    expect(accion?.clave).toBe("accion");
    expect(camposTarjeta(columnas.filter((c) => c.clave !== "accion")).accion).toBeNull();
    expect(ordenarCampos(datos, ["estado", "falta"]).map((c) => c.clave)).toEqual(["estado", "mes", "unidades"]);
  });

  it("rótulos con el `titulo` de la columna en 11 px; sin filas no pinta nada; acción `null` = sin pie", () => {
    const h = html(createElement(TarjetasDeColumnas<{ id: string }>, { columnas, filas: [{ id: "1" }], claveFila: (f) => f.id, etiqueta: "Prueba" }));
    expect(h).toContain('<ul class="space-y-2" aria-label="Prueba">');
    for (const t of ["Mes", "Unidades", "Estado"]) expect(h).toContain(`<dt class="text-[11px] leading-tight text-tinta-suave">${t}</dt>`);
    expect(h).toMatch(PIE);
    const sinPie = html(
      createElement(TarjetasDeColumnas<{ id: string }>, {
        columnas: columnas.map((c) => (c.clave === "accion" ? { ...c, render: () => null } : c)),
        filas: [{ id: "1" }],
        claveFila: (f) => f.id,
        etiqueta: "Prueba",
      }),
    );
    expect(sinPie).not.toMatch(PIE);
    expect(html(createElement(TarjetasDeColumnas<{ id: string }>, { columnas, filas: [], claveFila: (f) => f.id, etiqueta: "Prueba" }))).toBe("");
  });
});

describe("R-8 · entregas e ingresos del detalle en tarjetas", () => {
  const compra = compraDeR8();
  const h = detalle(compra, true);
  const entregas = vistas(h, "Entregas");
  const ingresos = vistas(h, "Ingresos");

  it("cada vista tiene las dos entregas y el ingreso; la tabla en `hidden md:block` y las tarjetas en `md:hidden`", () => {
    expect(entregas.tabla).toContain('<div class="hidden md:block">');
    expect(cuenta(entregas.tabla, "<tbody")).toBe(1);
    expect(entregas.tabla.match(/<tr class=/g)?.length).toBe(2);
    expect(entregas.items).toHaveLength(2);
    expect(ingresos.tabla).toContain('<div class="hidden md:block">');
    expect(ingresos.tabla.match(/<tr class=/g)?.length).toBe(1);
    expect(ingresos.items).toHaveLength(1);
  });

  it("la acción aparece una vez por vista, en la tarjeta dentro del pie a todo el ancho y 44 px; la entrega sin acción no pinta pie", () => {
    expect(cuenta(entregas.tabla, ">Confirmar ingreso</button>")).toBe(1);
    expect(cuenta(entregas.tarjetas, ">Confirmar ingreso</button>")).toBe(1);
    expect(entregas.items[0]).toMatch(PIE);
    expect(entregas.items[0]).toMatch(/min-h-11[^"]*">\s*<button[^>]*>Confirmar ingreso<\/button><\/div>/);
    expect(entregas.items[1]).not.toMatch(PIE);
    expect(entregas.items[1]).not.toContain("<button");
    expect(cuenta(ingresos.tabla, ">Quitar</button>")).toBe(1);
    expect(cuenta(ingresos.tarjetas, ">Quitar</button>")).toBe(1);
    expect(ingresos.items[0]).toMatch(PIE);
  });

  it("los datos llevan el título de su columna: llegada esperada y estado arriba; unidades, recibidas y pendiente; en el ingreso, mes, fecha, unidades, origen y quién", () => {
    const e = entregas.items[0];
    const rotulos = (li: string) => [...li.matchAll(/<dt class="text-\[11px\][^"]*">([^<]+)/g)].map((m) => m[1]);
    expect(rotulos(e).slice(0, 2)).toEqual(["Llegada esperada", "Estado"]);
    for (const t of ["Unidades", "Recibidas", "Pendiente", "Temporada"]) expect(rotulos(e)).toContain(t);
    expect(rotulos(ingresos.items[0]).slice(0, 2)).toEqual(["Mes", "Fecha"]);
    for (const t of ["Unidades", "Origen", "Quién", "Avisos"]) expect(rotulos(ingresos.items[0])).toContain(t);
    expect(e).toContain("nov-26");
  });

  it("un rol sin permiso de recibir ni de quitar no ve la acción en ninguna vista ni el pie", () => {
    const sin = detalle(compra, false);
    expect(sin).not.toContain("Confirmar ingreso");
    expect(sin).not.toContain(">Quitar</button>");
    expect(sin).not.toMatch(PIE);
    expect(vistas(sin, "Entregas").items).toHaveLength(2);
    expect(vistas(sin, "Ingresos").items).toHaveLength(1);
  });

  it("los vacíos una sola vez, fuera de las dos vistas", () => {
    const sinIngresos = detalle(compraApiC12(), true);
    expect(cuenta(sinIngresos, "Todavía no se confirmó ningún ingreso de esta línea.")).toBe(1);
    expect(sinIngresos).not.toContain('aria-label="Ingresos de la línea 1"');
    const l = compra.lineas[0];
    const sinEntregas = detalle({ ...compra, lineas: [{ ...l, entregas: [] }] }, true);
    expect(cuenta(sinEntregas, "Sin cronograma de entregas.")).toBe(1);
    expect(sinEntregas).not.toContain('aria-label="Entregas de la línea 1"');
  });

  it("las tarjetas salen de las mismas columnas que la tabla (estática)", () => {
    const f = fuente("src/components/compras/detalle-compra.tsx");
    expect(f).toContain("columnas={columnasEntregas}");
    expect(cuenta(f, "columnas={columnasEntregas}")).toBe(2);
    expect(cuenta(f, "columnas={columnasIngresos}")).toBe(2);
    expect(f).toContain("etiqueta={`Entregas de la línea ${numero}`}");
    expect(f).toContain("etiqueta={`Ingresos de la línea ${numero}`}");
  });
});
