import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { cuerpoDeFuncion, limpiar, primeraSentencia } from "./api.guards.analizador";

/**
 * Pruebas estáticas de M15 (docs/modulos/15-precios-objetivo.md): R19 (sin escritura directa: solo `.rpc(`), R17 (los derivados no se
 * guardan), R18 (guard de cada handler), datos solo con `supabaseAdmin()` en las rutas, y `proyeccionDeCompras` exportada y usada por Flujo y por
 * «Del plan» (I3).
 */

const RAIZ = path.resolve(__dirname, "..");
const DIRS = ["src/lib/precios-objetivo", "src/app/api/precios-objetivo"];

function archivos(dir: string): string[] {
  const salida: string[] = [];
  for (const nombre of readdirSync(path.join(RAIZ, dir))) {
    const rel = `${dir}/${nombre}`;
    if (statSync(path.join(RAIZ, rel)).isDirectory()) salida.push(...archivos(rel));
    else if (/\.tsx?$/.test(nombre)) salida.push(rel);
  }
  return salida;
}

const fuente = (rel: string) => limpiar(readFileSync(path.join(RAIZ, rel), "utf8"));
const TODOS = DIRS.flatMap(archivos);

describe("R19 · M15 escribe solo por .rpc(", () => {
  it("ningún archivo del módulo ni de sus rutas llama a .insert(, .update(, .upsert( ni .delete(", () => {
    expect(TODOS.length).toBeGreaterThan(8);
    // `createHash("md5").update(` (la huella de la importación) no es una escritura.
    const ofensores = TODOS.filter((rel) => /\.(insert|update|upsert|delete)\s*\(/.test(fuente(rel).replace(/createHash\([^)]*\)\.update\(/g, "")));
    expect(ofensores).toEqual([]);
  });

  it("las cuatro funciones de escritura se llaman solo desde consultas.ts", () => {
    const conRpc = TODOS.filter((rel) => /\.rpc\s*\(/.test(fuente(rel)));
    expect(conRpc).toEqual(["src/lib/precios-objetivo/consultas.ts"]);
    const c = readFileSync(path.join(RAIZ, "src/lib/precios-objetivo/consultas.ts"), "utf8");
    for (const f of ["guardar_precio_objetivo", "quitar_precio_objetivo", "importar_precios_objetivo", "guardar_parametros_teoricos"]) expect(c).toContain(`"${f}"`);
  });
});

describe("R17 · los objetivos por origen y la moneda no se guardan", () => {
  const tipos = readFileSync(path.join(RAIZ, "src/lib/supabase/database.types.ts"), "utf8");
  const columnasDe = (tabla: string) => {
    const m = new RegExp(`\\n      ${tabla}: \\{\\n        Row: \\{([^}]*)\\}`).exec(tipos);
    expect(m, tabla).not.toBeNull();
    return [...(m?.[1] ?? "").matchAll(/(\w+)\??:/g)].map((x) => x[1]);
  };
  it("precios_objetivo solo guarda PVP, marcaje y nota (sin columnas de objetivo ni de origen)", () => {
    const cols = columnasDe("precios_objetivo");
    expect(cols).toContain("pvp_maximo");
    expect(cols.filter((c) => /objetivo|peru|panama|usa|europa|asia|usd|eur|pen|moneda/.test(c))).toEqual([]);
  });
  it("parametros_teoricos no tiene moneda por origen", () => {
    const cols = columnasDe("parametros_teoricos");
    expect(cols).toContain("factor_peru");
    expect(cols.filter((c) => /moneda/.test(c))).toEqual([]);
  });
});

describe("R18 · cada handler abre con su guard: requireUser para leer, requirePlanner para escribir", () => {
  const RUTAS: Record<string, Record<string, string>> = {
    "src/app/api/precios-objetivo/route.ts": { GET: "requireUser", POST: "requirePlanner" },
    "src/app/api/precios-objetivo/[id]/quitar/route.ts": { POST: "requirePlanner" },
    "src/app/api/precios-objetivo/historial/route.ts": { GET: "requireUser" },
    "src/app/api/precios-objetivo/importar/route.ts": { POST: "requirePlanner" },
    "src/app/api/precios-objetivo/parametros/route.ts": { GET: "requireUser", POST: "requirePlanner" },
  };
  for (const [rel, metodos] of Object.entries(RUTAS)) {
    for (const [metodo, guard] of Object.entries(metodos)) {
      it(`${metodo} ${rel}: ${guard}`, () => {
        const cuerpo = cuerpoDeFuncion(fuente(rel), metodo);
        expect(cuerpo).not.toBeNull();
        expect(primeraSentencia(cuerpo ?? "")).toEqual({ tipo: "guard", guard });
      });
    }
  }
  it("las rutas del módulo son exactamente esas cinco y sin otros métodos", () => {
    const rutas = archivos("src/app/api/precios-objetivo").filter((r) => r.endsWith("/route.ts")).sort();
    expect(rutas).toEqual(Object.keys(RUTAS).sort());
    for (const rel of rutas) {
      const declarados = [...fuente(rel).matchAll(/export\s+async\s+function\s+(\w+)/g)].map((m) => m[1]).sort();
      expect(declarados, rel).toEqual(Object.keys(RUTAS[rel]).sort());
    }
  });
  it("las rutas leen datos solo con supabaseAdmin() (supabaseServer solo identifica, dentro del guard)", () => {
    for (const rel of archivos("src/app/api/precios-objetivo")) {
      const texto = readFileSync(path.join(RAIZ, rel), "utf8");
      expect(texto, rel).toContain('from "@/lib/supabase/admin"');
      expect(texto, rel).not.toContain("supabase/server");
    }
  });
});

describe("I3 · «Del plan» usa la misma búsqueda de proyección que Flujo (07k: `proyeccionDeCompras`)", () => {
  it("proyeccionDeCompras se exporta y la usan leerCerradaParaFlujo y paresDelPlan (con plan.anio)", () => {
    const viva = fuente("src/lib/proyeccion/viva.ts");
    expect(viva).toMatch(/export async function proyeccionDeCompras\(d: Db, anio: number\)/);
    const proyeccion = fuente("src/lib/proyeccion/servicio.ts");
    expect(cuerpoDeFuncion(proyeccion, "leerCerradaParaFlujo")).toContain("proyeccionDeCompras(d, anio)");
    const consultas = fuente("src/lib/precios-objetivo/consultas.ts");
    const cuerpo = cuerpoDeFuncion(consultas, "paresDelPlan") ?? "";
    for (const pieza of ["leerHuellaBase(d)", "hastaPorDefecto(", "planHorizonte(", "aniosDeCompras(", "proyeccionDeCompras(d, plan.anio)", "plan.anios_a_leer", "plan.horizonte"]) expect(cuerpo).toContain(pieza);
    expect(consultas).not.toContain("obtenerFlujo");
  });
});
