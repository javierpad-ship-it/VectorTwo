import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { apiBordes } from "./cobertura.pantalla.fixture";

/**
 * UX 10 · A2 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §4.1 y §6.1, decisión 497): `CoberturaVista` pintada en el servidor con
 * `next/navigation` simulado (como `cobertura.render.test.ts`) sobre el fixture con los bordes 1.99, 2, 8 y 8.01, más ∞ (B) y «—» (C).
 * R2: cada celda de IMI con su `sr-only` y el glifo `aria-hidden`, los dos con `select-none`.
 */
const estado = vi.hoisted(() => ({ query: "" }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(estado.query),
  usePathname: () => "/",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  redirect: () => {},
}));

const { CoberturaVista } = await import("@/components/inicio/cobertura");
const { CLASE_BANDA } = await import("@/components/inicio/vista-cobertura");

function pinta(api: CoberturaApi = apiBordes()): string {
  return renderToStaticMarkup(createElement(CoberturaVista, { api, rol: "admin" }));
}

type Celda = { clase: string; cuerpo: string; lectura: string };

/** Las celdas de IMI de la grilla: su clase de banda, lo que hay antes del `sr-only` y la lectura. */
function celdas(h: string): Celda[] {
  const re = /<span class="num relative block rounded px-1\.5 py-0\.5 text-center ?([^"]*)" title="[^"]*">([\s\S]*?)<span class="sr-only select-none">([^<]*)<\/span><\/span>/g;
  return [...h.matchAll(re)].map((m) => ({ clase: m[1], cuerpo: m[2], lectura: m[3] }));
}

const glifoDe = (cuerpo: string): string | null => /<span aria-hidden="true" class="-mr-1 ml-px select-none text-\[0\.6em\] tracking-\[-0\.1em\]">([^<]*)<\/span>/.exec(cuerpo)?.[1] ?? null;

beforeEach(() => {
  estado.query = "";
});

describe("R2 · cada celda de IMI lleva su lectura y su glifo", () => {
  it("todas las celdas de la grilla llevan exactamente un `sr-only` y el glifo que toca a su banda", () => {
    const h = pinta();
    const c = celdas(h);
    expect(c.length).toBeGreaterThan(20);
    // Ninguna celda de IMI fuera del patrón (mismo número de celdas que de clases de celda).
    expect(h.match(/class="num relative block rounded px-1\.5 py-0\.5 text-center/g)).toHaveLength(c.length);
    const esperado: Record<string, { glifo: string | null; lectura: string }> = {
      [CLASE_BANDA.quiebre]: { glifo: "▼▼", lectura: ", Quiebre" },
      [CLASE_BANDA.bajo]: { glifo: "▼", lectura: ", Bajo" },
      [CLASE_BANDA.sano]: { glifo: null, lectura: ", Sano" },
      [CLASE_BANDA.exceso]: { glifo: "▲", lectura: ", Exceso" },
      "": { glifo: null, lectura: "sin IMI" },
    };
    const vistas = new Set<string>();
    for (const x of c) {
      const e = esperado[x.clase];
      expect(e, x.clase).toBeDefined();
      expect(glifoDe(x.cuerpo), x.clase).toBe(e.glifo);
      expect(x.lectura, x.clase).toBe(e.lectura);
      expect(x.cuerpo.match(/sr-only/g), "un solo sr-only por celda").toBeNull();
      vistas.add(x.clase);
    }
    // El fixture cubre las cuatro bandas y la celda sin IMI.
    expect(vistas.size).toBe(5);
  });

  it("bordes de dic-26: 1.99 «2.0 ▼▼» (Quiebre), 2 «2.0 ▼» (Bajo), 8 «8.0» sin glifo (Sano) y 8.01 «8.0 ▲» (Exceso)", () => {
    const h = pinta();
    const fila = (titulo: string) => {
      const i = h.indexOf(`>${titulo}</a>`);
      expect(i, titulo).toBeGreaterThan(-1);
      return celdas(h.slice(i))[0];
    };
    expect(fila("Borde 1.99").cuerpo.startsWith("2.0")).toBe(true);
    expect(glifoDe(fila("Borde 1.99").cuerpo)).toBe("▼▼");
    expect(fila("Borde 1.99").lectura).toBe(", Quiebre");
    expect(fila("Borde 2").cuerpo.startsWith("2.0")).toBe(true);
    expect(glifoDe(fila("Borde 2").cuerpo)).toBe("▼");
    expect(fila("Borde 2").lectura).toBe(", Bajo");
    expect(glifoDe(fila("Borde 8").cuerpo)).toBeNull();
    expect(fila("Borde 8").lectura).toBe(", Sano");
    expect(glifoDe(fila("Borde 8.01").cuerpo)).toBe("▲");
    expect(fila("Borde 8.01").lectura).toBe(", Exceso");
  });

  it("«sin venta ▲» y «99+ ▲» en exceso", () => {
    const c = celdas(pinta());
    const sinVenta = c.find((x) => x.cuerpo.startsWith("sin venta"));
    const mas = c.find((x) => x.cuerpo.startsWith("99+"));
    expect(sinVenta && glifoDe(sinVenta.cuerpo)).toBe("▲");
    expect(mas && glifoDe(mas.cuerpo)).toBe("▲");
  });

  it("la celda «—» lleva «sin IMI» (sin coma) y el guion `aria-hidden`", () => {
    const c = celdas(pinta()).filter((x) => x.clase === "");
    expect(c.length).toBeGreaterThan(0);
    for (const x of c) {
      expect(x.cuerpo).toBe('<span aria-hidden="true">—</span>');
      expect(x.lectura).toBe("sin IMI");
    }
  });

  it("el glifo y el `sr-only` llevan `select-none` (copiar la columna da solo la cifra)", () => {
    const h = pinta();
    expect(h).not.toMatch(/<span class="sr-only">, (Quiebre|Bajo|Sano|Exceso)</);
    expect(h).not.toMatch(/<span aria-hidden="true" class="ml-0\.5 text-\[0\.7em\]">/);
  });
});

describe("leyenda y casillas de banda", () => {
  it("la leyenda muestra «▼▼», «▼» y «▲» junto a Quiebre, Bajo y Exceso (y nada junto a Sano)", () => {
    const h = pinta();
    const leyenda = h.slice(h.indexOf('aria-label="Colores del IMI"'), h.indexOf("</ul>", h.indexOf('aria-label="Colores del IMI"')));
    expect(leyenda).toMatch(/Quiebre \(&lt; 2\)<\/span><span aria-hidden="true" class="ml-1">▼▼<\/span>/);
    expect(leyenda).toMatch(/Bajo \(2 a &lt; 4\)<\/span><span aria-hidden="true" class="ml-1">▼<\/span>/);
    expect(leyenda).toMatch(/Exceso \(&gt; 8 o sin venta\)<\/span><span aria-hidden="true" class="ml-1">▲<\/span>/);
    expect(leyenda).toMatch(/Sano \(4 a 8\)<\/span><\/button>/);
  });

  it("las casillas de banda llevan el glifo `aria-hidden` y conservan su `aria-label`", () => {
    const h = pinta();
    const f = /<fieldset[^>]*>[\s\S]*?<\/fieldset>/.exec(h)?.[0] ?? "";
    for (const [nombre, glifo] of [
      ["Quiebre (&lt; 2)", "▼▼"],
      ["Bajo (2 a &lt; 4)", "▼"],
      ["Exceso (&gt; 8 o sin venta)", "▲"],
    ] as const) {
      expect(f).toContain(`aria-label="${nombre}"`);
      expect(f).toContain(`<span aria-hidden="true" class="text-[0.7em]">${glifo}</span><span>${nombre}</span>`);
    }
    expect(f).toContain('aria-label="Sano (4 a 8)"');
    expect(f).toMatch(/h-3 w-5 shrink-0 rounded-sm bg-exito-suave text-exito"><\/span><span>Sano \(4 a 8\)<\/span>/);
  });
});
