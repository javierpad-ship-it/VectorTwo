import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DataTable, tramosColumnas, type Columna, type GrupoColumnas } from "@/components/ui/data-table";

/**
 * `DataTable` con encabezados agrupados (indicador de cobertura de Inicio, 2026-12-11): dos renglones de encabezado, `<th colSpan
 * scope="colgroup">` sobre cada tramo con grupo, `rowSpan={2}` en las columnas sin grupo, un `<colgroup>` por tramo y una línea que separa cada
 * tramo. Sin `grupos`, la tabla de siempre (un renglón, sin `<colgroup>` ni líneas nuevas).
 */
type F = { id: string; a: number; b: number; c: number };
const col = (clave: string, grupo?: string, extra: Partial<Columna<F>> = {}): Columna<F> => ({ clave, titulo: clave.toUpperCase(), grupo, render: (f) => f.id, ...extra });
const columnas = [col("nombre", undefined, { fija: true }), col("a1", "a"), col("a2", "a"), col("b1", "b"), col("b2", "b"), col("total")];
const grupos: GrupoColumnas[] = [
  { clave: "a", titulo: "Grupo A", ayuda: "Qué es A" },
  { clave: "b", titulo: "Grupo B" },
];
const filas: F[] = [{ id: "x", a: 1, b: 2, c: 3 }];
const pinta = (g?: GrupoColumnas[], cols = columnas) =>
  renderToStaticMarkup(createElement(DataTable<F>, { etiqueta: "Prueba", columnas: cols, filas, claveFila: (f: F) => f.id, grupos: g }));

describe("DataTable · encabezados agrupados", () => {
  it("tramos: columnas seguidas con el mismo grupo; un grupo desconocido cuenta como sin grupo", () => {
    expect(tramosColumnas(columnas, grupos).map((t) => [t.grupo?.clave ?? null, t.columnas.map((c) => c.clave)])).toEqual([
      [null, ["nombre"]],
      ["a", ["a1", "a2"]],
      ["b", ["b1", "b2"]],
      [null, ["total"]],
    ]);
    expect(tramosColumnas([col("x", "zzz"), col("y")], grupos).map((t) => t.columnas.length)).toEqual([2]);
  });

  it("dos renglones: grupos con colSpan y scope=colgroup; las sin grupo con rowSpan=2; un colgroup por tramo", () => {
    const h = pinta(grupos);
    const thead = h.slice(h.indexOf("<thead"), h.indexOf("</thead>"));
    expect(thead.match(/<tr>/g)).toHaveLength(2);
    expect(thead).toMatch(/<th scope="colgroup" colSpan="2" class="border-b border-borde px-3 pt-2 pb-1 text-center font-medium border-l border-borde"><button[^>]*>Grupo A<\/button>/);
    expect(thead).toContain("Qué es A");
    expect(thead).toMatch(/<th scope="colgroup" colSpan="2" class="[^"]*">Grupo B<\/th>/);
    expect(thead.match(/<th scope="col" rowSpan="2"/g)).toHaveLength(2);
    expect(thead).toMatch(/<th scope="col" rowSpan="2" class="[^"]*sticky left-0/);
    const segundo = thead.slice(thead.lastIndexOf("<tr>"));
    expect(segundo.match(/<th scope="col" class=/g)).toHaveLength(4);
    expect(h).toContain('<table class="w-full text-sm" aria-label="Prueba"><colgroup></colgroup><colgroup span="2"></colgroup><colgroup span="2"></colgroup><colgroup></colgroup><thead');
  });

  it("separación: la primera columna de cada tramo salvo el primero lleva `border-l`, en el encabezado y en el cuerpo", () => {
    const h = pinta(grupos);
    const tbody = h.slice(h.indexOf("<tbody"), h.indexOf("</tbody>"));
    expect(tbody.match(/border-l border-borde/g)).toHaveLength(3);
    const tds = [...tbody.matchAll(/<td class="([^"]*)"/g)].map((m) => m[1].includes("border-l"));
    expect(tds).toEqual([false, true, false, true, false, true]);
  });

  it("sin grupos (o con grupos que ninguna columna usa): la tabla de siempre, sin colgroup ni líneas nuevas", () => {
    for (const h of [pinta(undefined), pinta(grupos, columnas.map((c) => ({ ...c, grupo: undefined })))]) {
      expect(h.match(/<tr>/g)).toHaveLength(1);
      expect(h).not.toMatch(/colgroup|rowSpan|border-l/);
    }
  });
});
