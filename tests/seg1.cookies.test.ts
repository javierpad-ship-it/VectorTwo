import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { opcionesCookieSesion } from "@/lib/supabase/cookies";

/**
 * SEG 1 (D-04, R1, decisión 509): la cookie de sesión lleva `Secure` en producción. Las tres creaciones de cliente de Supabase (servidor,
 * navegador y proxy) pasan `cookieOptions: opcionesCookieSesion()`. Nunca `httpOnly: true` (rompe el login y «Cerrar sesión», ficha §3.1.4),
 * nunca otro `maxAge` y nunca otro `sameSite`.
 */

const RAIZ = path.resolve(__dirname, "..");
const leer = (rel: string) => readFileSync(path.join(RAIZ, rel), "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

const CLIENTES = ["src/lib/supabase/server.ts", "src/lib/supabase/browser.ts", "src/proxy.ts"] as const;

describe("opcionesCookieSesion (pura)", () => {
  it("en producción solo suma secure: true", () => {
    expect(opcionesCookieSesion("production")).toEqual({ secure: true });
  });

  it("en desarrollo, en pruebas o sin entorno no cambia nada (http://localhost sigue entrando)", () => {
    for (const e of ["development", "test", undefined, "", "Production"]) expect(opcionesCookieSesion(e), String(e)).toEqual({});
  });

  it("nunca httpOnly, maxAge, sameSite, domain ni path: se conservan los de @supabase/ssr", () => {
    for (const e of ["production", "development"]) {
      const o: Record<string, unknown> = opcionesCookieSesion(e);
      for (const clave of ["httpOnly", "maxAge", "sameSite", "domain", "path", "expires", "name"]) expect(o, `${e}: ${clave}`).not.toHaveProperty(clave);
    }
  });
});

describe("estática: las tres creaciones de cliente pasan las mismas opciones", () => {
  for (const archivo of CLIENTES) {
    it(`${archivo} pasa cookieOptions: opcionesCookieSesion() y lo importa de supabase/cookies`, () => {
      const codigo = sinComentarios(leer(archivo));
      expect(codigo).toMatch(/cookieOptions:\s*opcionesCookieSesion\(\)/);
      expect(codigo).toMatch(/import\s*\{\s*opcionesCookieSesion\s*\}\s*from\s*["'](?:\.\/cookies|@\/lib\/supabase\/cookies)["']/);
      expect(codigo.match(/create(?:Server|Browser)Client(?:<[^>]*>)?\(/g)?.length, "una sola creación de cliente").toBe(1);
    });
  }

  it("nadie en src/lib/supabase ni en el proxy fija httpOnly, maxAge ni sameSite a mano", () => {
    for (const archivo of [...CLIENTES, "src/lib/supabase/cookies.ts"]) {
      const codigo = sinComentarios(leer(archivo));
      expect(codigo, archivo).not.toMatch(/httpOnly\s*:/);
      expect(codigo, archivo).not.toMatch(/maxAge\s*:/);
      expect(codigo, archivo).not.toMatch(/sameSite\s*:/);
    }
  });

  it("cookies.ts no lleva server-only (lo usan el navegador y el proxy)", () => {
    expect(leer("src/lib/supabase/cookies.ts")).not.toMatch(/import\s+"server-only"/);
  });
});
