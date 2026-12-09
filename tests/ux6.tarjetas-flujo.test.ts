import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { OrdenTarjetas } from "../src/components/ui/orden-tarjetas";
import { claveVigenteOrden, opcionesOrden, textoSentidoOrden } from "../src/components/ui/orden-tarjetas-vista";
import * as vistaCompras from "../src/components/compras/vista-compras";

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
