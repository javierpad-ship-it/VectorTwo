import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Regla 33 (test estático) y el tope de `.in(...)` de la regla 32: reglas
 * que se rompen por descuido y no por un caso de uso, así que se vigilan
 * leyendo el código.
 */

const RAIZ = path.resolve(__dirname, "..");

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const p = path.join(dir, nombre);
    if (statSync(p).isDirectory()) return archivos(p);
    return /\.(ts|tsx)$/.test(nombre) ? [p] : [];
  });
}

const rel = (p: string) => path.relative(RAIZ, p).split(path.sep).join("/");
const src = archivos(path.join(RAIZ, "src")).map((p) => ({ ruta: rel(p), texto: readFileSync(p, "utf8") }));

// Los únicos que nombran la tabla de hechos: sus consultas, el tipo generado y los nombres de FK.
const PERMITIDOS = new Set(["src/lib/ventas/consultas.ts", "src/lib/supabase/database.types.ts", "src/lib/api/errores-db.ts"]);

describe("regla 33: la tabla de hechos solo se toca desde consultas.ts", () => {
  it("ningún otro archivo menciona la tabla (leerla sin la vista cuenta doble los meses recargados)", () => {
    const infractores = src.filter((f) => f.texto.includes("venta_stock_mensual") && !PERMITIDOS.has(f.ruta)).map((f) => f.ruta);
    expect(infractores).toEqual([]);
  });

  it("errores-db.ts solo nombra constraints (`venta_stock_mensual_*_fkey`), nunca la tabla", () => {
    const f = src.find((x) => x.ruta === "src/lib/api/errores-db.ts");
    const menciones = f?.texto.match(/venta_stock_mensual\w*/g) ?? [];
    expect(menciones.length).toBeGreaterThan(0);
    for (const m of menciones) expect(m).toMatch(/^venta_stock_mensual_\w+_fkey$/);
  });

  it("consultas.ts es el único que la usa con `.from(...)`", () => {
    const f = src.filter((x) => /from\(\s*["'`]venta_stock_mensual["'`]/.test(x.texto)).map((x) => x.ruta);
    expect(f).toEqual(["src/lib/ventas/consultas.ts"]);
  });

  it("ningún archivo de src hace `leerTodo` sobre las tablas de hechos, de cargas ni sobre la vista", () => {
    for (const f of src) {
      if (!f.texto.includes("leerTodo")) continue;
      const lecturas = f.texto.match(/leerTodo[\s\S]{0,400}?\.from\(\s*["'`](\w+)["'`]/g) ?? [];
      for (const l of lecturas) {
        expect(l, f.ruta).not.toMatch(/venta_stock_mensual|venta_stock_vigente/);
      }
    }
  });

  it("la vista solo se lee con conteos, nunca para traer filas a Node", () => {
    const usos = src.filter((x) => x.texto.includes("venta_stock_vigente") && !PERMITIDOS.has(x.ruta));
    expect(usos.map((u) => u.ruta)).toEqual([]);
    const consultas = src.find((x) => x.ruta === "src/lib/ventas/consultas.ts")?.texto ?? "";
    for (const m of consultas.matchAll(/from\(\s*["'`]venta_stock_vigente["'`]\)([\s\S]{0,200})/g)) {
      expect(m[1]).toMatch(/count:\s*["']exact["'],\s*head:\s*true/);
    }
  });
});

describe("regla 32: ninguna ruta de M5 pasa más de 150 ids a `.in(...)`", () => {
  const ventas = src.filter((f) => f.ruta.startsWith("src/lib/ventas/") || f.ruta.startsWith("src/app/api/ventas/"));

  it("cada `.in(...)` de M5 recibe una lista literal corta", () => {
    for (const f of ventas) {
      for (const m of f.texto.matchAll(/\.in\(\s*([^,]+),\s*([^)]*)\)/g)) {
        expect(m[2].trim().startsWith("["), `${f.ruta}: ${m[0]}`).toBe(true);
        expect(m[2].split(",").length, `${f.ruta}: ${m[0]}`).toBeLessThanOrEqual(150);
      }
    }
  });

  it("todo ruta de M5 empieza con requirePlanner", () => {
    const rutas = src.filter((f) => f.ruta.startsWith("src/app/api/ventas/") && f.ruta.endsWith("route.ts"));
    expect(rutas.length).toBeGreaterThanOrEqual(7);
    for (const f of rutas) {
      const handlers = f.texto.match(/export (?:async|const \w+ = conEpocaMaestros\(async) function (GET|POST|PUT|PATCH|DELETE)\([^)]*\)\s*\{\s*(?:const \{[^}]*\} = await (\w+)\(\);)?/g) ?? [];
      expect(handlers.length, f.ruta).toBeGreaterThan(0);
      for (const h of handlers) expect(h, `${f.ruta}: ${h}`).toContain("await requirePlanner()");
    }
  });

  it("ninguna ruta de M5 usa supabaseServer para datos", () => {
    for (const f of ventas) expect(f.texto, f.ruta).not.toContain("supabaseServer");
  });
});

describe("M5b regla 14: mapeos de combinación", () => {
  const rutas = src.filter((f) => f.ruta.startsWith("src/app/api/ventas/mapeos/") && f.ruta.endsWith("route.ts"));

  it("existen las cuatro rutas de la ficha con sus métodos", () => {
    const metodos = (ruta: string) =>
      [...(rutas.find((f) => f.ruta === ruta)?.texto.matchAll(/export (?:async|const \w+ = conEpocaMaestros\(async) function (GET|POST|PUT|PATCH|DELETE)\(/g) ?? [])].map((m) => m[1]).sort();
    expect(rutas.map((f) => f.ruta).sort()).toEqual([
      "src/app/api/ventas/mapeos/[id]/route.ts",
      "src/app/api/ventas/mapeos/importar/route.ts",
      "src/app/api/ventas/mapeos/route.ts",
      "src/app/api/ventas/mapeos/sugerir/route.ts",
    ]);
    expect(metodos("src/app/api/ventas/mapeos/route.ts")).toEqual(["GET", "POST"]);
    expect(metodos("src/app/api/ventas/mapeos/[id]/route.ts")).toEqual(["DELETE", "PATCH"]);
    expect(metodos("src/app/api/ventas/mapeos/sugerir/route.ts")).toEqual(["POST"]);
    expect(metodos("src/app/api/ventas/mapeos/importar/route.ts")).toEqual(["POST"]);
  });

  it("todo handler bajo src/app/api/ventas/mapeos/ empieza con requirePlanner (nunca requireUser ni requireAdmin)", () => {
    for (const f of rutas) {
      const handlers = f.texto.match(/export (?:async|const \w+ = conEpocaMaestros\(async) function (GET|POST|PUT|PATCH|DELETE)\([^)]*\)\s*\{\s*(?:const \{[^}]*\} = await (\w+)\(\);)?/g) ?? [];
      expect(handlers.length, f.ruta).toBeGreaterThan(0);
      for (const h of handlers) expect(h, `${f.ruta}: ${h}`).toContain("await requirePlanner()");
      expect(f.texto, f.ruta).not.toMatch(/requireUser|requireAdmin/);
    }
  });

  it("`previsualizar` carga los mapeos activos y se los pasa al resolutor", () => {
    const f = src.find((x) => x.ruta === "src/app/api/ventas/previsualizar/route.ts")?.texto ?? "";
    expect(f).toContain("leerMapeosActivos");
    expect(f).toMatch(/crearResolutorCombinaciones\(\s*arbol\.estado,/);
    expect(f).toContain("mapeos_no_aplicables");
  });

  it("la lógica pura (sugerir-mapeo, mapeos, origen-mapeo, resolver, informe, recalcular) no importa de @supabase/* ni de src/components/", () => {
    for (const ruta of [
      "src/lib/ventas/sugerir-mapeo.ts",
      "src/lib/ventas/mapeos.ts",
      "src/lib/ventas/origen-mapeo.ts",
      "src/lib/ventas/resolver.ts",
      "src/lib/ventas/informe.ts",
      "src/lib/ventas/recalcular.ts",
      "src/lib/ventas/tipos-mapeo.ts",
    ]) {
      const f = src.find((x) => x.ruta === ruta);
      expect(f, ruta).toBeDefined();
      const imports = [...(f?.texto.matchAll(/(?:import|export)[^;]*?from\s+["']([^"']+)["']/g) ?? [])].map((m) => m[1]);
      for (const origen of imports) {
        expect(origen, `${ruta} importa ${origen}`).not.toMatch(/^@supabase\//);
        expect(origen, `${ruta} importa ${origen}`).not.toMatch(/components/);
        expect(origen, `${ruta} importa ${origen}`).not.toMatch(/supabase\/(admin|server)/);
      }
      expect(f?.texto, ruta).not.toContain("supabaseAdmin");
      expect(f?.texto, ruta).not.toMatch(/^\s*["']use client["']/);
    }
  });

  it("solo consultas.ts (más los tipos generados y los nombres de constraint de errores-db) nombra la tabla `mapeos_combinacion`", () => {
    const permitidos = new Set(["src/lib/ventas/consultas.ts", "src/lib/supabase/database.types.ts", "src/lib/api/errores-db.ts"]);
    const infractores = src.filter((f) => f.texto.includes("mapeos_combinacion") && !permitidos.has(f.ruta)).map((f) => f.ruta);
    expect(infractores).toEqual([]);
    const consultas = src.find((x) => x.ruta === "src/lib/ventas/consultas.ts")?.texto ?? "";
    expect(consultas).toContain("mapeos_combinacion");
    // errores-db solo menciona constraints (`mapeos_combinacion_*`), nunca la tabla sola.
    const errores = src.find((x) => x.ruta === "src/lib/api/errores-db.ts")?.texto ?? "";
    for (const m of errores.match(/mapeos_combinacion\w*/g) ?? []) expect(m).toMatch(/^mapeos_combinacion_\w+$/);
  });

  it("los tipos del frontend son autocontenidos: tipos-mapeo.ts y tipos-api.ts solo importan tipos entre ellos", () => {
    for (const ruta of ["src/lib/ventas/tipos-mapeo.ts", "src/lib/ventas/tipos-api.ts"]) {
      const f = src.find((x) => x.ruta === ruta);
      const imports = [...(f?.texto.matchAll(/^import[^;]*?from\s+["']([^"']+)["']/gm) ?? [])];
      for (const m of imports) {
        expect(m[0], ruta).toMatch(/^import type /);
        expect(m[1], ruta).toMatch(/^\.\/tipos-(api|mapeo)$/);
      }
    }
  });
});

describe("M5c regla 13: ubicaciones ignoradas", () => {
  const dir = "src/app/api/tiendas/ubicaciones-ignoradas/";
  const rutas = src.filter((f) => f.ruta.startsWith(dir) && f.ruta.endsWith("route.ts"));
  const metodos = (ruta: string) =>
    [...(rutas.find((f) => f.ruta === ruta)?.texto.matchAll(/export (?:async|const \w+ = conEpocaMaestros\(async) function (GET|POST|PUT|PATCH|DELETE)\(/g) ?? [])].map((m) => m[1]).sort();

  it("existen las dos rutas de la ficha (cuatro handlers) con sus métodos", () => {
    expect(rutas.map((f) => f.ruta).sort()).toEqual([`${dir}[id]/route.ts`, `${dir}route.ts`]);
    expect(metodos(`${dir}route.ts`)).toEqual(["GET", "POST"]);
    expect(metodos(`${dir}[id]/route.ts`)).toEqual(["DELETE", "PATCH"]);
  });

  it("todo handler empieza con requirePlanner (lecturas incluidas; nunca requireUser ni requireAdmin) y usa supabaseAdmin, no supabaseServer", () => {
    for (const f of rutas) {
      const handlers = f.texto.match(/export (?:async|const \w+ = conEpocaMaestros\(async) function (GET|POST|PUT|PATCH|DELETE)\([^)]*\)\s*\{\s*(?:const \{[^}]*\} = await (\w+)\(\);)?/g) ?? [];
      expect(handlers.length, f.ruta).toBeGreaterThan(0);
      for (const h of handlers) expect(h, `${f.ruta}: ${h}`).toContain("await requirePlanner()");
      expect(f.texto, f.ruta).not.toMatch(/requireUser|requireAdmin|supabaseServer/);
      expect(f.texto, f.ruta).toContain("supabaseAdmin");
    }
  });

  it("solo consultas.ts toca la tabla `ubicaciones_ignoradas` (tipos generados, constraints de errores-db y tipos `Tables<...>` aparte)", () => {
    const permitidos = new Set(["src/lib/tiendas/consultas.ts", "src/lib/supabase/database.types.ts", "src/lib/api/errores-db.ts"]);
    const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    for (const f of src) {
      if (permitidos.has(f.ruta) || !f.texto.includes("ubicaciones_ignoradas")) continue;
      const resto = sinComentarios(f.texto).replace(/Tables(?:Insert|Update)?<"ubicaciones_ignoradas">/g, "").replace(/["'`/]ubicaciones-ignoradas["'`/]?/g, "");
      expect(resto, `${f.ruta} nombra la tabla`).not.toContain("ubicaciones_ignoradas");
    }
    const consultas = src.find((f) => f.ruta === "src/lib/tiendas/consultas.ts")?.texto ?? "";
    expect(consultas).toContain('from("ubicaciones_ignoradas")');
    expect(src.filter((f) => /from\(\s*["'`]ubicaciones_ignoradas["'`]/.test(f.texto)).map((f) => f.ruta)).toEqual(["src/lib/tiendas/consultas.ts"]);
    const errores = src.find((x) => x.ruta === "src/lib/api/errores-db.ts")?.texto ?? "";
    for (const m of errores.match(/ubicaciones_ignoradas\w*/g) ?? []) expect(m).toMatch(/^ubicaciones_ignoradas_\w+$/);
  });

  it("`previsualizar` lee las ubicaciones ignoradas y se las pasa al resolutor de tiendas", () => {
    const f = src.find((x) => x.ruta === "src/app/api/ventas/previsualizar/route.ts")?.texto ?? "";
    expect(f).toContain("leerUbicacionesIgnoradas");
    expect(f).toMatch(/crearResolutorTiendas\(\s*tiendas\.data,\s*indiceUbicacionesIgnoradas\(/);
  });

  it("`tienda_excluida` y el resultado `excluida` ya no existen en src/", () => {
    const viejos = src.filter((f) => /tienda_excluida|resultado:\s*"excluida"|=== "excluida"\) return "tienda/.test(f.texto)).map((f) => f.ruta);
    expect(viejos).toEqual([]);
  });

  it("la lógica pura nueva no importa de @supabase/*, de components ni de módulos con acceso a la base", () => {
    for (const ruta of ["src/lib/tiendas/ubicaciones.ts", "src/lib/ventas/conciliacion.ts"]) {
      const f = src.find((x) => x.ruta === ruta);
      expect(f, ruta).toBeDefined();
      const imports = [...(f?.texto.matchAll(/(?:import|export)[^;]*?from\s+["']([^"']+)["']/g) ?? [])].map((m) => m[1]);
      for (const origen of imports) {
        expect(origen, `${ruta} importa ${origen}`).not.toMatch(/^@supabase\//);
        expect(origen, `${ruta} importa ${origen}`).not.toMatch(/components/);
        expect(origen, `${ruta} importa ${origen}`).not.toMatch(/supabase\/(admin|server)/);
      }
      expect(f?.texto, ruta).not.toContain("supabaseAdmin");
      expect(f?.texto, ruta).not.toMatch(/^\s*["']use client["']/);
    }
  });

  it("los tipos de contrato de tiendas (tipos-api.ts) no importan nada de la base ni de componentes que no sean tipos", () => {
    const f = src.find((x) => x.ruta === "src/lib/tiendas/tipos-api.ts");
    const imports = [...(f?.texto.matchAll(/^import[^;]*?from\s+["']([^"']+)["']/gm) ?? [])];
    for (const m of imports) expect(m[0], m[0]).toMatch(/^import type /);
    expect(f?.texto).not.toMatch(/supabase/);
  });

  it("TOLERANCIA_UNIDADES se define en un único lugar (tipos.ts)", () => {
    const definiciones = src.filter((f) => /export const TOLERANCIA_UNIDADES\b/.test(f.texto)).map((f) => f.ruta);
    expect(definiciones).toEqual(["src/lib/ventas/tipos.ts"]);
  });
});
