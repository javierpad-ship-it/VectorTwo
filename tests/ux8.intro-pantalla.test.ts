import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IntroPantalla } from "@/components/ui/intro-pantalla";

/** UX 8 · §3.4: el área táctil del botón de `IntroPantalla` crece con un pseudo-elemento y no estira el renglón del `<p>`. */

const Intro = IntroPantalla as unknown as (p: Omit<Parameters<typeof IntroPantalla>[0], "children">) => ReactNode;

describe("IntroPantalla · área táctil", () => {
  const h = renderToStaticMarkup(createElement(Intro, { pantalla: "ux8.prueba", resumen: "Primera frase." }, "El resto."));
  const clase = (h.match(/<button [^>]*class="([^"]*)"/)?.[1] ?? "").replaceAll("&#x27;", "'").split(" ");

  it("el botón no lleva `tactil:py-3` (ni ningún padding vertical) y sí `relative` y el pseudo-elemento de 12 px arriba y abajo", () => {
    expect(clase).not.toContain("tactil:py-3");
    expect(clase.filter((c) => /(^|:)p[ty]?-/.test(c))).toEqual([]);
    for (const c of ["relative", "tactil:after:absolute", "tactil:after:inset-x-0", "tactil:after:-inset-y-3", "tactil:after:content-['']"]) expect(clase, c).toContain(c);
  });

  it("el `<p>` conserva su interlineado (sin clases nuevas)", () => {
    expect(h).toMatch(/^<p class="mt-1 text-sm text-tinta-suave">Primera frase\. <button /);
  });
});
