import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_TOTAL_MESA } from "@/lib/mesa/esquemas";
import { MAX_TOTAL } from "@/lib/proyeccion/tipos-api";
import { cuerpoDeFuncion, limpiar, METODOS, primeraSentencia } from "./api.guards.analizador";

/**
 * Ficha 07j §9 · pruebas estáticas de la mesa (E1): guard primero (importar solo admin, nada con `requireUser`); `consultas.ts` es el único archivo
 * que nombra las tablas y funciones de la `0044`; `registrar_decision_lamina` es la única escritura de decisiones; E1 no nombra tablas de
 * escritura de la proyección; sin literales de año en el motor ni en los textos; `MAX_TOTAL_MESA` = `MAX_TOTAL` de M7.
 */

const RAIZ = path.resolve(__dirname, "..");
function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const leer = (p: string) => ({ ruta: path.relative(RAIZ, p).split(path.sep).join("/"), texto: sinComentarios(readFileSync(p, "utf8")) });
const src = archivos(path.join(RAIZ, "src")).map(leer);
const lib = src.filter((f) => f.ruta.startsWith("src/lib/mesa/"));
const api = src.filter((f) => f.ruta.startsWith("src/app/api/mesa/"));
const CONSULTAS = "src/lib/mesa/consultas.ts";

const TABLAS = ["laminas", "lamina_gml", "lamina_grupos_gmle", "lamina_grupo_equivalencias", "plan_luis", "mesa_corridas", "mesa_valores_tienda", "mesa_valores_prototipo", "decisiones_lamina"];
const FUNCIONES = ["mesa_venta_motor", "mesa_vector2", "guardar_corrida_mesa", "mesa_leer_corrida", "mesa_estado_laminas", "registrar_decision_lamina", "aplicar_decision_mesa", "respuesta_decision_mesa"];

describe("guards de /api/mesa", () => {
  it("hay rutas y cada handler empieza con su guard: importar y catálogo con requireAdmin, el resto con requirePlanner; ninguna con requireUser", () => {
    expect(api.length).toBeGreaterThanOrEqual(11);
    for (const f of api) {
      const crudo = readFileSync(path.join(RAIZ, f.ruta), "utf8");
      const limpio = limpiar(crudo);
      let metodos = 0;
      for (const m of METODOS) {
        const cuerpo = cuerpoDeFuncion(limpio, m);
        if (cuerpo === null) continue;
        metodos += 1;
        const esperado = f.ruta.startsWith("src/app/api/mesa/importar/") || f.ruta.startsWith("src/app/api/mesa/catalogo/") ? "requireAdmin" : "requirePlanner";
        expect(primeraSentencia(cuerpo), `${m} ${f.ruta}`).toMatchObject({ tipo: "guard", guard: esperado });
      }
      expect(metodos, f.ruta).toBeGreaterThan(0);
      expect(f.texto, f.ruta).not.toMatch(/requireUser/);
    }
  });
  it("datos solo con supabaseAdmin: nadie en la mesa usa supabaseServer", () => {
    for (const f of [...lib, ...api]) expect(f.texto, f.ruta).not.toMatch(/supabaseServer/);
  });
});

describe("un solo archivo de base", () => {
  it("fuera de consultas.ts (y de los tipos generados), nadie hace .from() ni .rpc() sobre las tablas o funciones de la 0044", () => {
    const patron = new RegExp(`\\.(from|rpc)\\(\\s*["'\`](${[...TABLAS, ...FUNCIONES].join("|")})["'\`]`);
    const infractores = src.filter((f) => f.ruta !== CONSULTAS && patron.test(f.texto)).map((f) => f.ruta);
    expect(infractores).toEqual([]);
  });
  it("los nombres de las funciones de la 0044 solo aparecen en consultas.ts", () => {
    const patron = new RegExp(`["'\`](${FUNCIONES.join("|")})["'\`]`);
    const infractores = src.filter((f) => f.ruta !== CONSULTAS && f.ruta !== "src/lib/supabase/database.types.ts" && patron.test(f.texto)).map((f) => f.ruta);
    expect(infractores).toEqual([]);
  });
  it("en la mesa (lib y api) solo consultas.ts accede a la base", () => {
    expect([...lib, ...api].filter((f) => /\.from\(\s*["'`]|\.rpc\(/.test(f.texto)).map((f) => f.ruta)).toEqual([CONSULTAS]);
  });
});

describe("escrituras", () => {
  const consultas = lib.find((f) => f.ruta === CONSULTAS)?.texto ?? "";
  it("registrar_decision_lamina es la única escritura de decisiones: decisiones_lamina solo se lee", () => {
    for (const f of src) expect(f.texto, f.ruta).not.toMatch(/from\(\s*"decisiones_lamina"\s*\)[^;]*\.(insert|update|upsert|delete)\(/);
    expect([...consultas.matchAll(/\.rpc\(\s*"([a-z0-9_]+)"/g)].map((m) => m[1]).sort()).toEqual([...FUNCIONES].sort());
  });
  it("escrituras directas de consultas.ts: el update de nota, orden o activo de una lámina, los dos insert de «todo GML en una lámina» y el update de activo de lamina_gml", () => {
    // E1c (sin migración): crear láminas en lote, insertar vínculos con rol, desactivar una lámina, subir `version_composicion` y crear grupos de
    // GMLE «por definir». Nada de delete ni upsert.
    expect(consultas.match(/\.(insert|update|upsert|delete)\(/g)).toEqual([".update(", ".insert(", ".insert(", ".update(", ".insert(", ".insert(", ".update(", ".update(", ".insert("]);
    expect(consultas).toMatch(/from\("lamina_grupos_gmle"\)\.insert\(/);
    expect(consultas).toMatch(/from\("lamina_gml"\)\.update\(\{ activo \}\)/);
    expect(consultas).toMatch(/from\("laminas"\)\.update\(/);
    // Regla de Javier (2026-12-02): crear la «Otras líneas menores» de un género y agregarle GML sin lámina. Nada de delete ni upsert.
    expect(consultas).toMatch(/from\("laminas"\)\.insert\(/);
    expect(consultas).toMatch(/from\("lamina_gml"\)\.insert\(/);
  });
  it("R57 · una sola implementación de «mover un GML»: solo servicio-composicion.ts llama a desactivarVinculos", () => {
    const llaman = src.filter((f) => f.ruta !== CONSULTAS && /\bdesactivarVinculos\(/.test(f.texto)).map((f) => f.ruta);
    expect(llaman).toEqual(["src/lib/mesa/servicio-composicion.ts"]);
    for (const r of ["src/lib/mesa/servicio-catalogo.ts"]) expect(lib.find((f) => f.ruta === r)?.texto ?? "", r).toMatch(/\bmoverGml\(/);
  });
  it("el listado de versiones no trae la foto (solo leerFotoDecision la lee)", () => {
    const columnas = /COLUMNAS_DECISION =\s*"([^"]+)"/.exec(consultas)?.[1] ?? "";
    expect(columnas.split(",").map((c) => c.trim())).not.toContain("foto");
    expect((consultas.match(/select\("foto"\)/g) ?? []).length).toBe(1);
  });
  it("E2: solo consultas.ts lee las tablas de lotes de la proyección y nadie de la mesa las escribe directamente (la escritura es aplicar_decision_mesa)", () => {
    for (const f of [...lib, ...api]) {
      if (f.ruta === CONSULTAS) continue;
      expect(f.texto, f.ruta).not.toMatch(/from\(\s*["'`]proyeccion_(fila_anios|lotes|lote_filas|tiendas)["'`]/);
    }
    const consultas = lib.find((f) => f.ruta === CONSULTAS)?.texto ?? "";
    expect(consultas).not.toMatch(/from\(\s*["'`]proyeccion_fila_anios["'`]/);
  });
});

describe("literales y constantes", () => {
  it("sin años escritos en el motor ni en los textos", () => {
    for (const r of ["src/lib/mesa/motor.ts", "src/lib/mesa/avisos.ts"]) expect(lib.find((f) => f.ruta === r)?.texto ?? "", r).not.toMatch(/\b20\d\d\b/);
  });
  it("MAX_TOTAL_MESA = MAX_TOTAL de M7", () => {
    expect(MAX_TOTAL_MESA).toBe(MAX_TOTAL);
  });
  it("las lecturas de la mesa llevan plazo y las escrituras no", () => {
    const consultas = lib.find((f) => f.ruta === CONSULTAS)?.texto ?? "";
    for (const fn of ["mesa_venta_motor", "mesa_vector2", "mesa_leer_corrida", "mesa_estado_laminas"]) expect(consultas, fn).toMatch(new RegExp(`rpc\\("${fn}"[^;]*abortSignal\\(`));
    for (const fn of ["guardar_corrida_mesa", "registrar_decision_lamina", "aplicar_decision_mesa"]) expect(consultas, fn).not.toMatch(new RegExp(`rpc\\("${fn}"[^;]*abortSignal\\(`));
  });
});
