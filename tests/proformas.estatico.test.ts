import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Pruebas estáticas de Proformas (ficha 08q §7.2): solo lectura (R-21), sin conversiones (R-2), sin cookie (R-7) y `agregar.ts` sin servidor. */

const RAIZ = path.resolve(__dirname, "..");
const LIB = "src/lib/proformas";
const RUTAS = "src/app/api/compras/proformas";
const leer = (rel: string) => readFileSync(path.join(RAIZ, rel), "utf8");
const sinComentarios = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

function archivos(dir: string): string[] {
  return readdirSync(path.join(RAIZ, dir)).flatMap((nombre) => {
    const rel = `${dir}/${nombre}`;
    return statSync(path.join(RAIZ, rel)).isDirectory() ? archivos(rel) : [rel];
  });
}

const TODO = [...archivos(LIB), ...archivos(RUTAS)];
const SERVIDOR = [...["tipos-api", "esquemas", "armar", "agregar", "consultas", "servicio"].map((n) => `${LIB}/${n}.ts`), `${RUTAS}/route.ts`];

describe("proformas · estático", () => {
  it("los archivos del servidor existen", () => {
    for (const f of SERVIDOR) expect(TODO).toContain(f);
  });

  it.each([...new Set([...SERVIDOR, ...archivos(RUTAS)])])("R-21 · %s no escribe", (f) => {
    expect(sinComentarios(leer(f))).not.toMatch(/\.(?:rpc|insert|update|upsert|delete)\(/);
  });

  it("R-21 · lo demás de la carpeta (Excel, hooks) no habla con la base", () => {
    for (const f of TODO) if (!SERVIDOR.includes(f) && !f.startsWith(RUTAS)) expect(sinComentarios(leer(f)), f).not.toMatch(/supabase/i);
  });

  it.each(TODO)("R-2 · %s no lee tipos de cambio ni parámetros teóricos", (f) => {
    expect(sinComentarios(leer(f))).not.toMatch(/tipo_cambio|tc_usd|parametros_teoricos|precios-objetivo/);
  });

  it.each(SERVIDOR)("§8.1 · %s no calcula PVP, CV, margen ni FOB", (f) => {
    expect(sinComentarios(leer(f))).not.toMatch(/pvp|\bcv\b|margen|markup|\bfob|igv/i);
  });

  it.each(SERVIDOR)("R-7 · %s no lee la cookie del viaje activo", (f) => {
    expect(sinComentarios(leer(f))).not.toMatch(/cookie|viaje-activo/i);
  });

  it("la base solo se toca en consultas.ts, por columnas con nombre, con páginas y orden estable", () => {
    for (const f of SERVIDOR) if (!f.endsWith("consultas.ts")) expect(sinComentarios(leer(f)), f).not.toMatch(/\.from\(/);
    const src = sinComentarios(leer(`${LIB}/consultas.ts`));
    const lecturas = src.split(/\bleerTodo</).slice(1);
    expect(lecturas).toHaveLength(7);
    expect(src.match(/\.from\(/g)).toHaveLength(7);
    for (const l of lecturas) expect(l).toMatch(/\.order\("id"\)\s*\.range\(d, h\)/);
    expect(src).not.toMatch(/select\(\s*["'`][^"'`]*\*/);
  });

  it("agregar.ts sirve en el navegador: ni él ni lo que importa con código traen nada de servidor", () => {
    const vistos = new Set<string>();
    const revisar = (rel: string) => {
      if (vistos.has(rel)) return;
      vistos.add(rel);
      const src = sinComentarios(leer(rel));
      for (const m of src.matchAll(/^(?:import|export)\s+(type\s+)?(?:[^;]*?\sfrom\s+)?["']([^"']+)["']/gm)) {
        if (m[1]) continue; // `import type` no llega al navegador
        const origen = m[2];
        expect(origen, `${rel} importa ${origen}`).toMatch(/^(?:\.|@\/)/);
        const base = origen.startsWith("@/") ? `src/${origen.slice(2)}` : path.posix.join(path.posix.dirname(rel), origen);
        const archivo = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((x) => existsSync(path.join(RAIZ, x)));
        expect(archivo, `${rel} importa ${origen}`).toBeDefined();
        revisar(archivo as string);
      }
      expect(src, rel).not.toMatch(/new Date\(|Date\.now\(|process\.env|supabase/);
    };
    revisar(`${LIB}/agregar.ts`);
    expect([...vistos]).toEqual([`${LIB}/agregar.ts`, `${LIB}/tipos-api.ts`]);
  });
});
