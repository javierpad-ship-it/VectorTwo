import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ayudaLineas, CATALOGOS_VACIOS, FILTRO_ARBOL_VACIO, FiltrosArbol } from "@/app/(app)/maestros/estacionalidad/comunes";
import type { LineaPlana } from "@/lib/estacionalidad/tipos-api";

/**
 * UX 10 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §14, «Quedan abiertos» 2): «La ayuda "N marcadas" del `SelectorLineas` ya no
 * entra en el nombre accesible y no queda enlazada, porque el control es propio». Ahora el selector lleva su propio rótulo (como
 * `SelectMultiple`), el botón se nombra con el rótulo y el resumen, y se describe con una ayuda clara por `aria-describedby`.
 */
const linea = (id: string, nombre: string, activo = true): LineaPlana => ({ id, codigo: nombre, nombre, temporada: "Invierno", activo });
const LINEAS = [linea("a", "ABRIGOS"), linea("c", "CASACAS"), linea("p", "POLOS", false)];
const pintar = (lineaIds: string[]) =>
  renderToStaticMarkup(createElement(FiltrosArbol, { catalogos: CATALOGOS_VACIOS, lineasDisponibles: LINEAS, filtro: { ...FILTRO_ARBOL_VACIO, lineaIds }, onCambiar: () => {} }));
const textoDeId = (h: string, id: string) => new RegExp(`<span id="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>([^<]*)</span>`).exec(h)?.[1];

describe("SelectorLineas · rótulo propio y ayuda enlazada", () => {
  it("la ayuda dice que se pueden marcar varias, qué pasa sin ninguna y cuántas van", () => {
    expect(ayudaLineas(0)).toBe("Marca una o varias; sin ninguna, se ven todas.");
    expect(ayudaLineas(1)).toBe("1 marcada. Puedes marcar más.");
    expect(ayudaLineas(3)).toBe("3 marcadas.");
  });

  it("el botón se nombra con «Líneas» y el resumen, y se describe con la ayuda", () => {
    for (const [ids, resumen, ayuda] of [
      [[], "Todas", ayudaLineas(0)],
      [["a"], "ABRIGOS", ayudaLineas(1)],
      [["a", "c", "p"], "3 líneas", ayudaLineas(3)],
    ] as const) {
      const h = pintar([...ids]);
      const summary = /<summary([^>]*)>/.exec(h)?.[1] ?? "";
      const [idEtiqueta, idResumen] = (/aria-labelledby="([^"]+)"/.exec(summary)?.[1] ?? "").split(" ");
      const idAyuda = /aria-describedby="([^"]+)"/.exec(summary)?.[1] ?? "";
      expect(textoDeId(h, idEtiqueta)).toBe("Líneas");
      expect(textoDeId(h, idResumen)).toBe(resumen);
      expect(textoDeId(h, idAyuda)).toBe(ayuda);
    }
  });

  it("no va dentro de un `<label>` (que tomaba como control el buscador del menú) y el menú es un grupo rotulado", () => {
    const h = pintar([]);
    for (const l of h.matchAll(/<label\b[\s\S]*?<\/label>/g)) expect(l[0]).not.toContain("<details");
    const idEtiqueta = /<summary[^>]*aria-labelledby="([^" ]+)/.exec(h)?.[1];
    expect(h).toContain(`<div role="group" aria-labelledby="${idEtiqueta}"`);
  });

  it("cada casilla se llama como su texto visible", () => {
    const h = pintar([]);
    expect(h).toContain('aria-label="ABRIGOS"');
    expect(h).toContain('aria-label="POLOS (inactiva)"');
    expect(h).not.toContain('aria-label="Línea ');
  });
});
