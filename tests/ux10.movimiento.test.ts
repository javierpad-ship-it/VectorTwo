import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { comportamientoDesplazamiento, traerALaVista } from "@/components/ui/traer-a-la-vista";

/**
 * UX 10 · B10 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §4.10, decisión 503): transiciones, animaciones y desplazamiento por
 * programa que respetan «reducir movimiento». R10.
 */
const RAIZ = path.resolve(__dirname, "..");
const CSS = readFileSync(path.join(RAIZ, "src/app/globals.css"), "utf8");

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}

function conMovimientoReducido(reducir: boolean) {
  vi.stubGlobal("window", { matchMedia: (q: string) => ({ matches: reducir && q === "(prefers-reduced-motion: reduce)" }) });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("R10 · regla global de `prefers-reduced-motion`", () => {
  it("globals.css la tiene en `@layer base`, con 0,01 ms (no 0) y sin desplazamiento suave", () => {
    const m = /@layer base \{\s*\/\*[\s\S]*?\*\/\s*@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n {2}\}\n\}/.exec(CSS);
    expect(m, "bloque de movimiento reducido").not.toBeNull();
    const cuerpo = m![1];
    expect(cuerpo).toMatch(/\*,\s*::before,\s*::after \{/);
    expect(cuerpo).toContain("animation-duration: 0.01ms !important;");
    expect(cuerpo).toContain("animation-iteration-count: 1 !important;");
    expect(cuerpo).toContain("transition-duration: 0.01ms !important;");
    expect(cuerpo).toContain("scroll-behavior: auto !important;");
  });

  it('en src/ no queda `behavior: "smooth"` literal fuera de `traer-a-la-vista.ts`', () => {
    const con = archivos(path.join(RAIZ, "src"))
      .filter((f) => !f.endsWith(path.join("ui", "traer-a-la-vista.ts")))
      .filter((f) => /behavior:\s*["']smooth["']/.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(RAIZ, f));
    expect(con).toEqual([]);
  });

  it("los siete sitios de antes usan `comportamientoDesplazamiento()`", () => {
    const sitios: [string, number][] = [
      ["src/app/(app)/planificacion/proyeccion/linea-tab.tsx", 1],
      ["src/app/(app)/planificacion/proyeccion/tiendas-tab.tsx", 1],
      ["src/app/(app)/planificacion/curvas-estacionalidad/periodos-tab.tsx", 1],
      ["src/app/(app)/planificacion/curvas-estacionalidad/detalle-agrupacion.tsx", 2],
      ["src/app/(app)/planificacion/mesa/desglose-gml.tsx", 1],
      ["src/app/(app)/planificacion/seguimiento/seguimiento-panel.tsx", 1],
    ];
    for (const [r, n] of sitios) expect(readFileSync(path.join(RAIZ, r), "utf8").match(/behavior: comportamientoDesplazamiento\(\)/g), r).toHaveLength(n);
  });
});

describe("comportamientoDesplazamiento y traerALaVista", () => {
  it("«auto» con movimiento reducido y «smooth» si no", () => {
    conMovimientoReducido(true);
    expect(comportamientoDesplazamiento()).toBe("auto");
    conMovimientoReducido(false);
    expect(comportamientoDesplazamiento()).toBe("smooth");
  });

  it("sin `window` (servidor) da «smooth» y no lanza", () => {
    expect(typeof window).toBe("undefined");
    expect(comportamientoDesplazamiento()).toBe("smooth");
  });

  it("traerALaVista no hace nada sin DOM ni sin `scrollIntoView`", () => {
    expect(() => traerALaVista(null)).not.toThrow();
    expect(() => traerALaVista(undefined)).not.toThrow();
    expect(() => traerALaVista({} as Element)).not.toThrow();
  });

  it("traerALaVista usa el comportamiento y el bloque pedidos («nearest» por defecto)", () => {
    const llamadas: ScrollIntoViewOptions[] = [];
    const el = { scrollIntoView: (o: ScrollIntoViewOptions) => llamadas.push(o) } as unknown as Element;
    conMovimientoReducido(true);
    traerALaVista(el);
    conMovimientoReducido(false);
    traerALaVista(el, { bloque: "start" });
    expect(llamadas).toEqual([
      { block: "nearest", behavior: "auto" },
      { block: "start", behavior: "smooth" },
    ]);
  });
});
