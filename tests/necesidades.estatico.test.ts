import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { cuerpoDeFuncion, limpiar, primeraSentencia } from "./api.guards.analizador";

/**
 * `necesidades.estatico` E-1 (ficha 08l, R26 y §3): lo que se rompe por descuido se vigila leyendo el código.
 *   - Ni la librería ni las rutas de Necesidades escriben tablas directo (`.insert(`, `.update(`, `.upsert(`, `.delete(`); el único `.rpc(` es
 *     `guardar_parametros_necesidades`, en `consultas.ts`, y es lo único que toca `necesidades_parametros` además de su lectura.
 *   - Datos con `supabaseAdmin()`; nunca `supabaseServer()`.
 *   - El cálculo, las entradas y los parámetros son puros: sin Supabase, sin `server-only` y sin reloj.
 *   - Cada handler empieza con su guard: `GET` con `requireUser`, `PUT` con `requirePlanner`.
 */

const RAIZ = path.resolve(__dirname, "..");
const rel = (p: string) => path.relative(RAIZ, p).split(path.sep).join("/");
function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const p = path.join(dir, nombre);
    if (statSync(p).isDirectory()) return archivos(p);
    return /\.(ts|tsx)$/.test(nombre) ? [p] : [];
  });
}
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const leer = (dir: string) => archivos(path.join(RAIZ, dir)).map((p) => ({ ruta: rel(p), texto: sinComentarios(readFileSync(p, "utf8")) }));

const LIB = leer("src/lib/necesidades");
const API = leer("src/app/api/necesidades");
const TODO = [...LIB, ...API];
const importaciones = (texto: string) => [...texto.matchAll(/(?:from|import)\s+["']([^"']+)["']/g)].map((x) => x[1]);

describe("E-1 · Necesidades no escribe fuera de sus predeterminados", () => {
  it("encuentra los archivos que vigila", () => {
    expect(LIB.map((f) => f.ruta)).toEqual(expect.arrayContaining(["src/lib/necesidades/calculo.ts", "src/lib/necesidades/consultas.ts", "src/lib/necesidades/servicio.ts"]));
    expect(API.map((f) => f.ruta).sort()).toEqual(["src/app/api/necesidades/parametros/route.ts", "src/app/api/necesidades/route.ts"]);
  });

  it.each([".insert(", ".update(", ".upsert(", ".delete("])("ningún %s", (patron) => {
    const con = TODO.filter((f) => f.texto.includes(patron)).map((f) => f.ruta);
    expect(con).toEqual([]);
  });

  it("el único .rpc( es guardar_parametros_necesidades, en consultas.ts", () => {
    const llamadas = TODO.flatMap((f) => [...f.texto.matchAll(/\.rpc\(\s*["']([^"']+)["']/g)].map((x) => `${f.ruta}#${x[1]}`));
    expect(llamadas).toEqual(["src/lib/necesidades/consultas.ts#guardar_parametros_necesidades"]);
    const total = TODO.reduce((n, f) => n + (f.texto.match(/\.rpc\(/g)?.length ?? 0), 0);
    expect(total).toBe(1);
  });

  it("necesidades_parametros solo aparece en consultas.ts", () => {
    expect(TODO.filter((f) => f.texto.includes("necesidades_parametros")).map((f) => f.ruta)).toEqual(["src/lib/necesidades/consultas.ts"]);
    const todoSrc = leer("src").filter((f) => !f.ruta.startsWith("src/lib/supabase/") && f.texto.includes('"necesidades_parametros"'));
    expect(todoSrc.map((f) => f.ruta)).toEqual(["src/lib/necesidades/consultas.ts"]);
  });

  it("sin supabaseServer; las rutas abren supabaseAdmin()", () => {
    expect(TODO.filter((f) => /supabaseServer|@\/lib\/supabase\/server/.test(f.texto)).map((f) => f.ruta)).toEqual([]);
    for (const f of API) expect(f.texto).toContain("supabaseAdmin()");
  });

  it.each(["calculo.ts", "insumos.ts", "parametros.ts", "esquemas.ts", "tipos-api.ts"])("%s es puro (sin Supabase, server-only ni reloj)", (nombre) => {
    const f = LIB.find((x) => x.ruta === `src/lib/necesidades/${nombre}`);
    expect(f).toBeDefined();
    const imps = importaciones(f?.texto ?? "");
    expect(imps.filter((i) => i === "server-only" || i.includes("supabase") || i.includes("/servicio") || i.includes("/consultas") || i.includes("tiendas/estado"))).toEqual([]);
    expect(f?.texto).not.toMatch(/new Date\(|Date\.now\(|hoyLima\(/);
  });

  it.each([
    ["src/app/api/necesidades/route.ts", "GET", "requireUser"],
    ["src/app/api/necesidades/parametros/route.ts", "GET", "requireUser"],
    ["src/app/api/necesidades/parametros/route.ts", "PUT", "requirePlanner"],
  ])("%s#%s empieza con %s", (ruta, metodo, guard) => {
    const f = API.find((x) => x.ruta === ruta);
    const cuerpo = cuerpoDeFuncion(limpiar(readFileSync(path.join(RAIZ, ruta), "utf8")), metodo);
    expect(f).toBeDefined();
    expect(cuerpo).not.toBeNull();
    expect(primeraSentencia(cuerpo ?? "")).toEqual({ tipo: "guard", guard });
  });
});
