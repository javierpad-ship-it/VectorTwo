import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Chips } from "@/components/ui/chips";
import { ChipsMultiples } from "@/components/ui/chips-multiples";
import { clasesControl, Input, Select, Textarea } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";

/**
 * UX 10 · M2 y B2 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §4.3 y §4.5, decisiones 500 y 503). R5 (borde de los controles con
 * 3:1 o más, calculado leyendo `globals.css`, como `tests/ux8.menu.test.ts`) y R7 (conteo del chip activo).
 */
const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const CSS = fuente("src/app/globals.css");
const RAIZ_CSS = CSS.match(/:root \{([^}]*)\}/)![1];

function token(nombre: string): string {
  const v = RAIZ_CSS.match(new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{6});`));
  if (!v) throw new Error(`falta --${nombre} en :root`);
  return v[1];
}
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const html = (e: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(e);

describe("R5 · `--borde-control`", () => {
  it("existe en :root y en @theme inline, y contrasta 3:1 o más con superficie, fondo y neutro-suave", () => {
    expect(token("borde-control")).toBe("#8a8478");
    expect(CSS).toContain("--color-borde-control: var(--borde-control);");
    expect(contraste(token("borde-control"), token("superficie"))).toBeGreaterThanOrEqual(3);
    expect(contraste(token("borde-control"), token("fondo"))).toBeGreaterThanOrEqual(3);
    expect(contraste(token("borde-control"), token("neutro-suave"))).toBeGreaterThanOrEqual(3);
  });

  it("`--borde` no cambia de valor (tarjetas, tablas y separadores)", () => {
    expect(token("borde")).toBe("#e3dfd6");
  });

  it("`alerta` (campo con error) contrasta 3:1 o más con superficie", () => {
    expect(contraste(token("alerta"), token("superficie"))).toBeGreaterThanOrEqual(3);
  });

  it("COLOR_Y_FORMA: `border-borde-control` y `aria-invalid:border-alerta`, nunca `border-borde` a secas", () => {
    for (const c of [clasesControl(), clasesControl("h-8 w-44")]) {
      const clases = c.split(/\s+/);
      expect(clases).toContain("border-borde-control");
      expect(clases).toContain("aria-invalid:border-alerta");
      expect(clases).not.toContain("border-borde");
    }
    for (const e of [createElement(Input), createElement(Select), createElement(Textarea)]) {
      const h = html(e);
      expect(h).toContain("border-borde-control");
      expect(h).toContain("aria-invalid:border-alerta");
      expect(h).not.toMatch(/\bborder-borde(?!-)/);
    }
  });

  it("el interruptor apagado usa `bg-borde-control` (la perilla blanca 3,72:1); encendido, `bg-marca`", () => {
    const apagado = html(createElement(Switch, { checked: false, onChange: () => {}, label: "Mostrar inactivos" }));
    expect(apagado).toContain("bg-borde-control");
    expect(apagado).not.toMatch(/\bbg-borde(?!-)/);
    expect(html(createElement(Switch, { checked: true, onChange: () => {}, label: "Mostrar inactivos" }))).toContain("bg-marca");
  });

  it("la mini-casilla dibujada de ChipsMultiples sin marcar usa `border-borde-control`", () => {
    const h = html(createElement(ChipsMultiples, { etiqueta: "Estado", items: [{ id: "a", label: "A" }], valor: [], onCambiar: () => {} }));
    expect(h).toMatch(/<span aria-hidden="true" class="inline-flex h-3\.5 w-3\.5 [^"]*border-borde-control"/);
  });

  it("los controles hechos a mano con `focus:border-marca` usan `border-borde-control`", () => {
    for (const r of [
      "src/app/(app)/planificacion/curvas-estacionalidad/curva-usuario-editor.tsx",
      "src/app/(app)/planificacion/marcas-barrer/bloque-reparto.tsx",
      "src/app/(app)/planificacion/marcas-barrer/celda-porcentaje.tsx",
    ]) {
      const t = fuente(r);
      expect(t, r).toContain("border-borde-control");
      expect(t, r).not.toMatch(/"[^"]*\bborder-borde(?!-)[^"]*focus:border-marca/);
    }
    expect(fuente("src/app/(app)/planificacion/marcas-barrer/celda-porcentaje.tsx")).not.toMatch(/"border-borde bg-/);
  });
});

describe("R7 · conteo del chip activo", () => {
  it("seleccionado: `bg-marca-oscura text-white` (blanco sobre #00539b, 4,5:1 o más); sin seleccionar, como antes", () => {
    const h = html(
      createElement(Chips, {
        etiqueta: "Estado",
        items: [
          { id: "a", label: "Activas", conteo: 3 },
          { id: "b", label: "Todas", conteo: 9 },
        ],
        activo: "a",
        onCambiar: () => {},
      })
    );
    expect(h).toContain('class="rounded-full px-1.5 num text-xs bg-marca-oscura text-white">3</span>');
    expect(h).toContain('class="rounded-full px-1.5 num text-xs bg-neutro-suave text-tinta">9</span>');
    expect(h).not.toContain("bg-white/20");
    expect(contraste("#ffffff", token("marca-oscura"))).toBeGreaterThanOrEqual(4.5);
  });
});
