import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROLES } from "@/lib/auth/roles";
import { puedeExportarProveedores } from "@/lib/proveedores/reglas";

const panel = readFileSync(path.resolve(__dirname, "..", "src", "app", "(app)", "compras", "proveedores", "proveedores-panel.tsx"), "utf8");

describe("0.35.6 · el Excel del directorio de proveedores es solo del admin", () => {
  it("solo el admin puede exportar", () => {
    expect(ROLES.filter(puedeExportarProveedores)).toEqual(["admin"]);
  });

  it("el botón «Excel» se pinta solo con el permiso y la descarga lo vuelve a comprobar", () => {
    expect(panel).toContain("const puedeExportar = puedeExportarProveedores(rol);");
    expect(panel).toMatch(/\{puedeExportar && \(\s*<Button[^>]*onClick=\{\(\) => void exportar\(\)\}/);
    expect(panel).toContain("if (!puedeExportar) return;");
  });
});
