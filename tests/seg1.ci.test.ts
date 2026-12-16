import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/** SEG 1 (D-14, R12, decisión 509): las acciones de la CI van fijadas por SHA y Dependabot revisa npm y github-actions cada semana. Sin YAML. */

const RAIZ = path.resolve(__dirname, "..");
const WORKFLOWS = path.join(RAIZ, ".github", "workflows");

describe("workflows", () => {
  const archivos = readdirSync(WORKFLOWS).filter((n) => /\.ya?ml$/.test(n));

  it("hay al menos un workflow", () => {
    expect(archivos.length).toBeGreaterThan(0);
  });

  it("todo uses: está fijado a un SHA de 40 caracteres hexadecimales (con la versión en comentario)", () => {
    const usos = archivos.flatMap((n) =>
      readFileSync(path.join(WORKFLOWS, n), "utf8")
        .split("\n")
        .filter((l) => /^\s*-?\s*uses:/.test(l))
        .map((l) => ({ archivo: n, linea: l.trim() }))
    );
    expect(usos.length).toBeGreaterThanOrEqual(4);
    for (const u of usos) {
      expect(u.linea, u.archivo).toMatch(/uses:\s*[\w.-]+\/[\w./-]+@[0-9a-f]{40}\s+#\s*v\d+(?:\.\d+)*\s*$/);
    }
  });
});

describe(".github/dependabot.yml", () => {
  const texto = readFileSync(path.join(RAIZ, ".github", "dependabot.yml"), "utf8");

  it("versión 2 con npm y github-actions semanales", () => {
    expect(texto).toMatch(/^version:\s*2\s*$/m);
    for (const eco of ["npm", "github-actions"]) {
      const i = texto.indexOf(`package-ecosystem: ${eco}`);
      expect(i, eco).toBeGreaterThan(-1);
      const bloque = texto.slice(i, texto.indexOf("package-ecosystem:", i + 1) === -1 ? undefined : texto.indexOf("package-ecosystem:", i + 1));
      expect(bloque, eco).toMatch(/interval:\s*weekly/);
    }
  });

  it("npm: límite de 5 PR, grupo de desarrollo, xlsx ignorado y sin saltos mayores", () => {
    expect(texto).toMatch(/open-pull-requests-limit:\s*5/);
    expect(texto).toMatch(/dependency-type:\s*development/);
    expect(texto).toMatch(/dependency-name:\s*"xlsx"/);
    expect(texto).toMatch(/version-update:semver-major/);
  });
});
