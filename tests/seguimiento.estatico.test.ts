import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cuerpoDeFuncion, limpiar, primeraSentencia } from "./api.guards.analizador";

/**
 * Ficha 07i · pruebas estáticas del seguimiento mensual: SG13 (solo escribe `revisiones_seguimiento`, y solo `consultas.ts` nombra la tabla y la
 * función nuevas), SG14 sobre la migración, guards primero y el ritmo reutiliza M7 (B1).
 */

const RAIZ = path.resolve(__dirname, "..");
const LIB = path.join(RAIZ, "src", "lib", "seguimiento");
const API = path.join(RAIZ, "src", "app", "api", "seguimiento");

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const leer = (p: string) => ({ ruta: path.relative(RAIZ, p).split(path.sep).join("/"), texto: sinComentarios(readFileSync(p, "utf8")) });
const lib = archivos(LIB).map(leer);
const api = archivos(API).map(leer);
const src = archivos(path.join(RAIZ, "src")).map(leer);
const CONSULTAS = "src/lib/seguimiento/consultas.ts";

describe("SG13 · solo escribe `revisiones_seguimiento`", () => {
  it("fuera de `consultas.ts` (y de los tipos generados), nadie nombra `venta_seguimiento` ni `revisiones_seguimiento`", () => {
    const PERMITIDOS = new Set([CONSULTAS, "src/lib/supabase/database.types.ts"]);
    const infractores = src.filter((f) => !PERMITIDOS.has(f.ruta) && /\b(venta_seguimiento|revisiones_seguimiento)\b/.test(f.texto)).map((f) => f.ruta);
    expect(infractores).toEqual([]);
  });

  it("solo `consultas.ts` accede a la base; su única escritura es el `insert` en `revisiones_seguimiento`, y su único `rpc` es `venta_seguimiento`", () => {
    const conAcceso = [...lib, ...api].filter((f) => /\.from\(\s*["'`]|\.rpc\(/.test(f.texto)).map((f) => f.ruta);
    expect(conAcceso).toEqual([CONSULTAS]);
    const consultas = lib.find((f) => f.ruta === CONSULTAS)?.texto ?? "";
    expect([...consultas.matchAll(/\.from\(\s*"([a-z_]+)"/g)].map((m) => m[1]).every((t) => t === "revisiones_seguimiento")).toBe(true);
    expect([...consultas.matchAll(/\.rpc\(\s*"([a-z_]+)"/g)].map((m) => m[1])).toEqual(["venta_seguimiento"]);
    expect(consultas.match(/\.(insert|update|upsert|delete)\(/g)).toEqual([".insert("]);
    // Las dos excepciones no son tablas: el `Set` de las tiendas propias y el `createHash(...).update(...)` de las claves de caché.
    const NO_SON_TABLAS: Record<string, RegExp> = {
      "src/lib/seguimiento/filas.ts": /\bs\.delete\(/g,
      "src/lib/seguimiento/servicio.ts": /createHash\("md5"\)\.update\(/g,
    };
    for (const f of [...lib, ...api]) {
      if (f.ruta === CONSULTAS) continue;
      const texto = NO_SON_TABLAS[f.ruta] ? f.texto.replace(NO_SON_TABLAS[f.ruta], "") : f.texto;
      expect(texto, f.ruta).not.toMatch(/\.(insert|update|upsert|delete)\(/);
    }
  });

  it("no importa funciones de escritura de otros módulos (el plan y los maestros se leen con sus lecturas)", () => {
    const ESCRITURA = /^(insertar|actualizar|upsert|borrar|eliminar|guardar|escribir|desactivar|cambiar|tomar|soltar|reemplazar|restaurar|registrar|aplicar|publicar|importar)/;
    let revisados = 0;
    for (const f of lib) {
      for (const m of f.texto.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*"(@\/lib\/(?!seguimiento\/)[^"]+)"/g)) {
        for (const n of m[1].split(",").map((x) => x.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]).filter(Boolean)) {
          revisados += 1;
          expect(ESCRITURA.test(n), `${f.ruta} importa ${n} de ${m[2]}`).toBe(false);
        }
      }
    }
    expect(revisados).toBeGreaterThan(20);
  });

  it("solo el servicio abre el cliente; nadie usa `supabaseServer`", () => {
    expect(lib.filter((f) => /supabaseAdmin\(/.test(f.texto)).map((f) => f.ruta)).toEqual(["src/lib/seguimiento/servicio.ts"]);
    for (const f of [...lib, ...api]) {
      expect(f.texto, f.ruta).not.toMatch(/supabaseServer/);
      if (f.ruta.startsWith("src/app/")) expect(f.texto, f.ruta).not.toMatch(/supabaseAdmin/);
    }
  });
});

describe("SG14 · la venta es solo de tiendas tipo Tienda (migración 0043)", () => {
  it("`venta_seguimiento` lee `venta_stock_vigente` unida a `tiendas` con `tipo = 'Tienda'`, sin costos ni escrituras", () => {
    const sql = readFileSync(path.join(RAIZ, "supabase", "migrations", "0043_seguimiento_mensual.sql"), "utf8");
    const desde = sql.lastIndexOf("create or replace function public.venta_seguimiento(");
    const inicio = sql.indexOf("as $$", desde);
    const cuerpo = sql.slice(inicio, sql.indexOf("$$;", inicio));
    expect(desde).toBeGreaterThan(0);
    expect(cuerpo).toContain("venta_stock_vigente");
    expect(cuerpo.replace(/\s+/g, " ")).toMatch(/join public\.tiendas t on t\.id = v\.tienda_id and t\.tipo = 'Tienda'/);
    expect(cuerpo).not.toMatch(/costo|stock_valorizado/);
    expect(cuerpo).not.toMatch(/\b(insert\s+into|update\s+public|delete\s+from|truncate)\b/i);
  });
});

describe("guards", () => {
  const ESPERADO: Record<string, string[]> = {
    "route.ts": ["GET"],
    "opciones/route.ts": ["GET"],
    "detalle/route.ts": ["GET"],
    "resumen/route.ts": ["GET"],
    "revisiones/route.ts": ["GET", "POST"],
  };

  it("cinco archivos con seis handlers, todos con `requirePlanner` como primera sentencia; sin PUT, PATCH ni DELETE; el POST con `leerCuerpo`", () => {
    expect(api.map((f) => f.ruta.replace("src/app/api/seguimiento/", "")).sort()).toEqual(Object.keys(ESPERADO).sort());
    for (const [ruta, metodos] of Object.entries(ESPERADO)) {
      const limpio = limpiar(readFileSync(path.join(API, ruta), "utf8"));
      for (const metodo of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
        const cuerpo = cuerpoDeFuncion(limpio, metodo);
        if (!metodos.includes(metodo)) {
          expect(cuerpo, `${ruta} ${metodo}`).toBeNull();
          continue;
        }
        expect(primeraSentencia(cuerpo ?? ""), `${ruta} ${metodo}`).toMatchObject({ tipo: "guard", guard: "requirePlanner" });
        if (metodo === "POST") expect(cuerpo).toMatch(/\bleerCuerpo\s*\(/);
      }
    }
  });
});

describe("B1 · el ritmo es la cuenta de M7", () => {
  const ritmo = lib.find((f) => f.ruta === "src/lib/seguimiento/ritmo.ts")?.texto ?? "";

  it("`ritmo.ts` importa `avancePropio`, `sumaCurva`, `rampaMensual` y `mesesCompletos` de M7 y no los redefine", () => {
    expect(ritmo).toMatch(/import \{[^}]*\bavancePropio\b[^}]*\} from "@\/lib\/proyeccion\/tiendas-nuevas"/);
    for (const n of ["sumaCurva", "rampaMensual", "mesesCompletos"]) expect(ritmo, n).toMatch(new RegExp(`\\b${n}\\b`));
    for (const f of lib) expect(f.texto, f.ruta).not.toMatch(/function\s+(avancePropio|sumaCurva|rampaMensual|mesesCompletos|avanceAcumulado)\b/);
  });

  it("no toca los archivos de cálculo de M7 (solo importa de ellos)", () => {
    for (const f of lib) expect(f.texto, f.ruta).not.toMatch(/from "@\/lib\/proyeccion\/(calculo|persistencia)"/);
  });
});
