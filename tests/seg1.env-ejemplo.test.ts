import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/** SEG 1 (D-17, R14, decisión 509): `.env.local.example` dice la verdad sobre `URL_PUBLICA` y documenta `CSP_SOLO_OBSERVAR`. */

const texto = readFileSync(path.resolve(__dirname, "..", ".env.local.example"), "utf8");

describe(".env.local.example", () => {
  it("URL_PUBLICA: no dice que se use el origen de la petición; dice que es obligatoria para el envío automático", () => {
    expect(texto).not.toMatch(/Sin ella se usa el origen de la petici[oó]n/i);
    expect(texto).toMatch(/Nunca se usa el origen de la petici[oó]n/);
    expect(texto).toMatch(/OBLIGATORIA para el env[ií]o autom[aá]tico/);
    expect(texto).toMatch(/^URL_PUBLICA=$/m);
  });

  it("CSP_SOLO_OBSERVAR: documentada, vacía, solo vale 1 y exige reconstruir", () => {
    expect(texto).toMatch(/^CSP_SOLO_OBSERVAR=$/m);
    const bloque = texto.slice(texto.indexOf("Interruptor de emergencia de la CSP"), texto.indexOf("CSP_SOLO_OBSERVAR="));
    expect(bloque).toMatch(/Solo vale "1"/);
    expect(bloque).toMatch(/AL CONSTRUIR/);
    expect(bloque).toMatch(/reconstruir/);
  });
});
