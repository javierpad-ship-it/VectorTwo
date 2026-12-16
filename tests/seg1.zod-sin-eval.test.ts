import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * SEG 1 (hallazgo bloqueante de QA sobre D-07): con la CSP aplicada (sin `'unsafe-eval'`), zod v4 probaba `new Function("")` al construir
 * el primer `z.object` en el navegador y cada página con sesión registraba un `securitypolicyviolation` (`script-src eval`).
 * `src/lib/seguridad/zod-sin-eval.ts` apaga el JIT de zod y `src/instrumentation-client.ts` lo importa antes que cualquier otra cosa.
 *
 * La prueba de comportamiento corre en un proceso de Node aparte: zod guarda en caché si `eval` está permitido la primera vez que alguien
 * construye un `z.object`, y dentro de vitest otro módulo (o un archivo de configuración) podría haberlo hecho ya. En el proceso aparte se
 * cambia `globalThis.Function` por un proxy que cuenta cuántas veces se usa, y se construye y valida un `z.object`.
 */
const RAIZ = path.resolve(__dirname, "..");
const leer = (rel: string) => readFileSync(path.join(RAIZ, rel), "utf8");

function usosDeFunction(conModulo: boolean): { usos: number; jitless: boolean; valido: boolean } {
  const modulo = pathToFileURL(path.join(RAIZ, "src/lib/seguridad/zod-sin-eval.ts")).href;
  const codigo = `
    let usos = 0;
    const F0 = globalThis.Function;
    globalThis.Function = new Proxy(F0, {
      construct(t, a, n) { usos++; return Reflect.construct(t, a, n); },
      apply(t, self, a) { usos++; return Reflect.apply(t, self, a); },
    });
    if (${conModulo}) await import(${JSON.stringify(modulo)});
    const { z } = await import("zod");
    const esquema = z.object({ a: z.string(), b: z.object({ c: z.number() }) });
    const valido = esquema.safeParse({ a: "x", b: { c: 1 } }).success && !esquema.safeParse({ a: 1 }).success;
    globalThis.Function = F0;
    console.log(JSON.stringify({ usos, jitless: z.config().jitless === true, valido }));
  `;
  const salida = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", codigo], {
    cwd: RAIZ,
    encoding: "utf8",
  });
  return JSON.parse(salida.trim().split("\n").at(-1) ?? "{}");
}

describe("SEG 1 · zod sin eval en el navegador (CSP sin 'unsafe-eval')", () => {
  it("control: sin el módulo, zod usa Function al construir y validar un z.object (la prueba detecta el problema)", () => {
    const r = usosDeFunction(false);
    expect(r.jitless).toBe(false);
    expect(r.usos).toBeGreaterThan(0);
    expect(r.valido).toBe(true);
  });

  it("con zod-sin-eval cargado antes, zod no toca Function y valida igual", () => {
    const r = usosDeFunction(true);
    expect(r.jitless).toBe(true);
    expect(r.usos).toBe(0);
    expect(r.valido).toBe(true);
  });

  it("instrumentation-client.ts existe en src/ y su PRIMER import es zod-sin-eval (corre antes que el código de la app)", () => {
    const fuente = leer("src/instrumentation-client.ts");
    const imports = [...fuente.matchAll(/^\s*import\s+(?:[^"';]+\s+from\s+)?["']([^"']+)["']/gm)].map((m) => m[1]);
    expect(imports[0]).toBe("@/lib/seguridad/zod-sin-eval");
    expect(leer("src/lib/seguridad/zod-sin-eval.ts")).toMatch(/z\.config\(\{\s*jitless:\s*true\s*\}\)/);
  });

  it("la CSP de producción sigue sin 'unsafe-eval' (no se arregla abriendo la política)", async () => {
    const { construirCsp } = await import("@/lib/seguridad/cabeceras");
    const csp = construirCsp({ isDev: false, supabaseUrl: "https://ejemplo.supabase.co" });
    expect(csp).not.toMatch(/unsafe-eval/);
  });
});
