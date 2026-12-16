import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * SEG 1 (§3.11, R15, decisión 509): «Cerrar sesión» cierra solo este dispositivo. `boton-salir.tsx` llama a `signOut({ scope: "local" })` y
 * en `src/` no queda ninguna llamada `signOut()` sin `scope` (la prueba mira código, no comentarios).
 */

const RAIZ = path.resolve(__dirname, "..");
const archivos = (dir: string): string[] =>
  readdirSync(path.join(RAIZ, dir)).flatMap((n) => {
    const rel = `${dir}/${n}`;
    return statSync(path.join(RAIZ, rel)).isDirectory() ? archivos(rel) : /\.(ts|tsx)$/.test(n) ? [rel] : [];
  });
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("cerrar sesión solo en este dispositivo", () => {
  it('boton-salir.tsx llama a signOut({ scope: "local" })', () => {
    const codigo = sinComentarios(readFileSync(path.join(RAIZ, "src/components/layout/boton-salir.tsx"), "utf8"));
    expect(codigo).toContain('.auth.signOut({ scope: "local" })');
  });

  it("ninguna llamada signOut() sin scope en src/ (ni en comentarios, que ya se corrigieron)", () => {
    const sinScope: string[] = [];
    for (const a of archivos("src").filter((x) => x !== "src/lib/supabase/database.types.ts")) {
      const texto = readFileSync(path.join(RAIZ, a), "utf8");
      if (/\bsignOut\(\s*\)/.test(sinComentarios(texto))) sinScope.push(`${a} (código)`);
      if (/\bsignOut\(\s*\)/.test(texto)) sinScope.push(`${a} (texto)`);
    }
    expect(sinScope).toEqual([]);
  });

  it("toda llamada signOut( de src/ lleva scope local", () => {
    for (const a of archivos("src").filter((x) => x !== "src/lib/supabase/database.types.ts")) {
      const codigo = sinComentarios(readFileSync(path.join(RAIZ, a), "utf8"));
      for (const m of codigo.matchAll(/\bsignOut\(([^)]*)\)/g)) expect(m[1], a).toMatch(/scope\s*:\s*["']local["']/);
    }
  });
});
