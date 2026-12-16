import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ANCLA_SR_ONLY, DataTable, type Columna } from "@/components/ui/data-table";

/**
 * El texto oculto de `DataTable` (`sr-only`, posición absoluta) no se sale del contenedor que desplaza en horizontal. Sin un ancestro
 * posicionado, el «Acciones» del encabezado oculto se medía contra la página y la ensanchaba: scroll horizontal de toda la pantalla a 375 px
 * en Usuarios y en Tiendas. La celda que lo lleva va en `relative`; una columna fija ya es `sticky` (posicionada).
 */
type Fila = { id: string; nombre: string };
const filas: Fila[] = [{ id: "1", nombre: "Uno" }];
const html = (columnas: Columna<Fila>[], extra: { cargando?: boolean; encabezadoFijo?: boolean } = {}) =>
  renderToStaticMarkup(
    createElement(DataTable<Fila>, extra.encabezadoFijo ? { columnas, filas, claveFila: (f) => f.id, encabezadoFijo: true, etiqueta: "Prueba" } : { columnas, filas, claveFila: (f) => f.id, etiqueta: "Prueba", cargando: extra.cargando }),
  );
/** Clase del elemento que envuelve directamente al primer `sr-only`. */
const claseDelPadre = (h: string, etiqueta: "th" | "td") => new RegExp(`<${etiqueta}[^>]*class="([^"]*)"[^>]*><span class="sr-only">`).exec(h)?.[1] ?? "";

describe("DataTable · el texto oculto queda anclado dentro de la tabla", () => {
  const nombre: Columna<Fila> = { clave: "nombre", titulo: "Nombre", render: (f) => f.nombre };
  const acciones: Columna<Fila> = { clave: "acciones", titulo: "Acciones", tituloOculto: true, render: () => "Editar" };

  it("el ancla es `relative`", () => {
    expect(ANCLA_SR_ONLY).toBe("relative");
  });

  it("el `<th>` de un título oculto lleva el ancla, con y sin encabezado fijo", () => {
    for (const encabezadoFijo of [false, true]) {
      const h = html([nombre, acciones], { encabezadoFijo });
      expect(claseDelPadre(h, "th").split(/\s+/), `encabezadoFijo=${encabezadoFijo}`).toContain("relative");
    }
  });

  it("la red de seguridad (`titulo` vacío, se lee «Acciones») también", () => {
    const h = html([nombre, { clave: "x", titulo: "", render: () => "·" }]);
    expect(h).toMatch(/<th scope="col" class="[^"]*\brelative\b[^"]*"><span class="sr-only">Acciones<\/span><\/th>/);
  });

  it("un `<th>` con título visible no cambia (sin `relative`)", () => {
    const h = html([nombre, acciones]);
    const thNombre = /<th scope="col" class="([^"]*)">Nombre<\/th>/.exec(h)?.[1] ?? "";
    expect(thNombre).not.toMatch(/\brelative\b/);
  });

  it("una columna fija con título oculto ya es `sticky` y no suma `relative` (dos `position` chocarían)", () => {
    const h = html([{ ...acciones, fija: true }, nombre]);
    const clase = claseDelPadre(h, "th").split(/\s+/);
    expect(clase).toContain("sticky");
    expect(clase).not.toContain("relative");
  });

  it("la celda con «Cargando…» oculto lleva el ancla", () => {
    const h = html([nombre, acciones], { cargando: true });
    expect(h).toMatch(/<td class="[^"]*\brelative\b[^"]*"><span class="sr-only">Cargando…<\/span>/);
  });
});

describe("DataTable · el texto oculto del pie también queda anclado", () => {
  it("las celdas del pie que no son la esquina fija llevan el ancla", () => {
    const columnas: Columna<Fila>[] = [
      { clave: "nombre", titulo: "Nombre", render: (f) => f.nombre, pie: "Total" },
      { clave: "imi", titulo: "IMI", render: () => "—", pie: createElement("span", { className: "sr-only" }, "sin total") },
    ];
    const h = renderToStaticMarkup(createElement(DataTable<Fila>, { columnas, filas, claveFila: (f) => f.id, etiqueta: "Prueba" }));
    const pie = h.slice(h.indexOf("<tfoot"));
    expect(/<td[^>]*class="([^"]*)"[^>]*><span class="sr-only">/.exec(pie)?.[1] ?? "").toMatch(/\brelative\b/);
  });

  it("la esquina fija del pie sigue en sticky, sin el ancla", () => {
    const columnas: Columna<Fila>[] = [
      { clave: "nombre", titulo: "Nombre", render: (f) => f.nombre, pie: "Total", fija: true },
      { clave: "imi", titulo: "IMI", render: () => "—", pie: "x" },
    ];
    const h = renderToStaticMarkup(createElement(DataTable<Fila>, { columnas, filas, claveFila: (f) => f.id, etiqueta: "Prueba" }));
    const th = /<tfoot[\s\S]*?<th[^>]*class="([^"]*)"/.exec(h)?.[1] ?? "";
    expect(th).toMatch(/\bsticky\b/);
    expect(th).not.toMatch(/\brelative\b/);
  });
});
