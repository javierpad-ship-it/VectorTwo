import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { formatearPct, formatearPorcentaje } from "@/app/(app)/planificacion/venta-stock/comunes";
import { formatearDecimal } from "@/lib/formato";

/**
 * Convención de la app: los números que se LEEN llevan punto decimal (formato `es-PE`: `4.0`, `0.89`, `1,234.5`). Lo que se ESCRIBE
 * (celdas, campos) sigue admitiendo la coma decimal; esto solo vigila lo que se pinta.
 */

const RAIZ = path.resolve(__dirname, "..");

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const p = path.join(dir, nombre);
    if (statSync(p).isDirectory()) return archivos(p);
    return /\.(ts|tsx)$/.test(nombre) && !/\.test\./.test(nombre) ? [p] : [];
  });
}

describe("punto decimal en pantalla", () => {
  it("el formateador compartido usa punto decimal y coma de miles", () => {
    expect(formatearDecimal(0.86, 2)).toBe("0.86");
    expect(formatearDecimal(1234.5, 1)).toBe("1,234.5");
  });

  it("Venta y stock: los porcentajes se leen con punto, también el «<0.1 %» de los muy chicos", () => {
    expect(formatearPct(0.0213)).toBe("2.1 %");
    expect(formatearPct(0.0004)).toBe("<0.1 %");
    expect(formatearPct(-0.0004)).toBe("-<0.1 %");
    expect(formatearPorcentaje(2.13)).toBe("2.1 %");
  });

  it("ningún archivo de src convierte el punto en coma decimal para pintar un número", () => {
    const culpables = archivos(path.join(RAIZ, "src"))
      .filter((p) => /\.replace\(\s*(["'`])\.\1\s*,\s*(["'`]),\2\s*\)/.test(readFileSync(p, "utf8")))
      .map((p) => path.relative(RAIZ, p));
    expect(culpables).toEqual([]);
  });
});
