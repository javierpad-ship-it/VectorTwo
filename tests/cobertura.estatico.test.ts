import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TTL_STOCK_MESA_MS } from "@/lib/cobertura/servicio";
import { VERSION_METODO_FLUJO } from "@/lib/flujo/tipos";

/**
 * M16 · ficha 16 §10.1, pruebas estáticas: C-7 (la serie se decide con `ESTADOS_COMPRA_POSIBLES`, nunca con literales de estado), C-12 (M16 no elige
 * proyección ni toca el Flujo ni la proyección), `calculo.ts` sin imports de servidor (corre en el navegador), `servicio.ts` con `server-only` y
 * ningún `.from(` en `src/lib/cobertura/` (los datos los leen los servicios de la mesa, del Flujo y de 07k).
 */

const RAIZ = path.resolve(__dirname, "..");
const DIR = path.join(RAIZ, "src", "lib", "cobertura");
const leer = (rel: string) => readFileSync(path.join(RAIZ, rel), "utf8");
/** Sin comentarios, para no confundir una mención en la documentación con código. */
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const archivos = readdirSync(DIR).filter((f) => f.endsWith(".ts"));
const fuente = (f: string) => sinComentarios(readFileSync(path.join(DIR, f), "utf8"));

describe("C-7 · la serie de llegadas no compara con estados literales", () => {
  it("insumos.ts, calculo.ts y servicio.ts no comparan con «estimado» ni con «borrador»", () => {
    for (const f of ["insumos.ts", "calculo.ts", "servicio.ts"]) {
      const t = fuente(f);
      expect(t, f).not.toMatch(/["'`]estimado["'`]/);
      expect(t, f).not.toMatch(/["'`]borrador["'`]/);
    }
  });
  it("insumos.ts decide «posible» con ESTADOS_COMPRA_POSIBLES del Flujo sobre estado_compra", () => {
    const t = fuente("insumos.ts");
    expect(t).toMatch(/import\s*\{[^}]*\bESTADOS_COMPRA_POSIBLES\b[^}]*\}\s*from\s*"@\/lib\/flujo\/tipos"/);
    expect(t).toMatch(/ESTADOS_COMPRA_POSIBLES\.includes\(/);
    expect(t).toMatch(/esPosible\(c\.estado_compra\)/);
  });
});

describe("C-12 · M16 no elige la proyección ni cambia el Flujo, la proyección o la mesa", () => {
  it("src/lib/cobertura/ no nombra leerCerradaDeAnio, destinosDeEscritura, proyeccionMirada, listarProyeccionesDb ni vivaDeLista", () => {
    for (const f of archivos) for (const prohibido of ["leerCerradaDeAnio", "destinosDeEscritura", "proyeccionMirada", "listarProyeccionesDb", "vivaDeLista"]) expect(fuente(f), `${f}: ${prohibido}`).not.toContain(prohibido);
  });
  it("la proyección sale de proyeccionDeCompras con el año de planHorizonte(k', aniosDeCompras(huella))", () => {
    const t = fuente("servicio.ts");
    expect(t).toMatch(/planHorizonte\(kPrima, aniosDeCompras\(huella\)\)/);
    expect(t).toMatch(/proyeccionDeCompras\(d, plan\.anio\)/);
  });
  it("el Flujo está en VERSION_METODO_FLUJO 8 (subió por 08j, no por M16) y ni el Flujo ni la proyección importan nada de M16", () => {
    expect(VERSION_METODO_FLUJO).toBe(8);
    for (const dir of ["flujo", "proyeccion", "mesa"]) {
      for (const f of readdirSync(path.join(RAIZ, "src", "lib", dir)).filter((x) => x.endsWith(".ts"))) {
        expect(leer(`src/lib/${dir}/${f}`), `${dir}/${f}`).not.toMatch(/@\/lib\/cobertura/);
      }
    }
  });
  it("ningún commit de M16 toca src/lib/flujo/ ni src/lib/proyeccion/ (si hay git con la historia desde ac2c806)", () => {
    let log: string;
    try {
      log = execFileSync("git", ["log", "--format=%H%x09%s", "ac2c806..HEAD"], { cwd: RAIZ, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return; // Sin git o sin la base (clon superficial): la prueba no aplica.
    }
    const tocados: string[] = [];
    for (const linea of log.split("\n").filter(Boolean)) {
      const [sha, asunto] = linea.split("\t");
      if (!asunto?.startsWith("M16:")) continue;
      const cambios = execFileSync("git", ["diff-tree", "--no-commit-id", "--name-only", "-r", sha], { cwd: RAIZ, encoding: "utf8" });
      tocados.push(...cambios.split("\n").filter((f) => f.startsWith("src/lib/flujo/") || f.startsWith("src/lib/proyeccion/")));
    }
    expect(tocados).toEqual([]);
  });
  it("la ventana del resultado reciente es la misma que la caché del contexto de stock de la mesa (60 s)", () => {
    expect(TTL_STOCK_MESA_MS).toBe(60_000);
    expect(leer("src/lib/mesa/servicio-stock.ts")).toMatch(/new CacheDireccion<ContextoStock>\(60_000,/);
  });
});

describe("dónde corre cada archivo", () => {
  it("calculo.ts no importa nada de servidor (solo tipos de ./tipos-api): lo usa el navegador", () => {
    const t = fuente("calculo.ts");
    const imports = [...t.matchAll(/^import\s+(type\s+)?[^;]*?from\s+"([^"]+)";/gm)].map((m) => [m[1] ?? "", m[2]]);
    expect(imports.length).toBeGreaterThan(0);
    for (const [tipo, desde] of imports) expect(`${tipo}${desde}`).toBe("type ./tipos-api");
    expect(t).not.toMatch(/server-only|node:|@\/lib\/supabase/);
  });
  it("tipos-api.ts y parametros.ts solo importan tipos", () => {
    for (const f of ["tipos-api.ts", "parametros.ts"]) for (const m of fuente(f).matchAll(/^import\s+(type\s+)?/gm)) expect(m[1], f).toBe("type ");
  });
  it("16c: reparto.ts es puro (solo tipos de ./tipos-api, sin servidor ni base) y el maestro se lee con los lectores de 07k sin cambiarlos", () => {
    const t = fuente("reparto.ts");
    for (const m of t.matchAll(/^import\s+(type\s+)?[^;]*?from\s+"([^"]+)";/gm)) expect(`${m[1] ?? ""}${m[2]}`).toBe("type ./tipos-api");
    expect(t).not.toMatch(/server-only|node:|@\/lib\/supabase/);
    const s = fuente("servicio.ts");
    expect(s).toMatch(/leerNombresAgrupacionesMarca\(d\)/);
    expect(s).toMatch(/leerAgrupacionesMarcaTodas\(d\)/);
    expect(s).not.toMatch(/leerAgrupacionesActivas/);
  });
  it("servicio.ts empieza con import \"server-only\"", () => {
    expect(fuente("servicio.ts").trimStart().startsWith('import "server-only";')).toBe(true);
  });
  it("ningún .from( en src/lib/cobertura/ (los datos se leen por los servicios de la mesa, del Flujo y de 07k, con supabaseAdmin)", () => {
    for (const f of archivos) expect(fuente(f).replace(/Array\.from\(/g, ""), f).not.toMatch(/\.from\(/);
  });
  it("la ruta abre con requireUser y lee la consulta con leerConsultaDireccion", () => {
    const t = sinComentarios(leer("src/app/api/cobertura/route.ts"));
    expect(t).toMatch(/export async function GET\(request: NextRequest\) \{\s*const \{ perfil, rol, response \} = await requireUser\(\);\s*if \(response\) return response;/);
    expect(t).toMatch(/leerConsultaDireccion\(request, coberturaQuerySchema\)/);
  });
});
