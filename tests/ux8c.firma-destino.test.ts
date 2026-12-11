import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const fuente = (p: string) => readFileSync(p, "utf8");

describe("0.32.9 · UX 8c: la vista previa de «Asignar a embarque» depende del destino", () => {
  it("DialogoMovimiento firma con el destino además del cuerpo", () => {
    const s = fuente("src/components/compras/agrupadores/dialogo-movimiento.tsx");
    expect(s).toContain("JSON.stringify([destino, cuerpo])");
    expect(s).toMatch(/destino\?: string \| null;/);
  });
  it("DialogoAsignar pasa el embarque elegido como destino", () => {
    expect(fuente("src/components/compras/agrupadores/dialogo-asignar.tsx")).toContain("destino={destino?.id ?? null}");
  });
  it("el título de Planificación no usa la tinta que bajaba de 4,5:1 al pasar el puntero", () => {
    expect(fuente("src/app/globals.css")).not.toContain("--bloque-tinta: #087c82;");
  });
});
