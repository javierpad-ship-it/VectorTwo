import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * UX 3 · R-16, mitad estática (ficha `docs/modulos/ux3-filtros-y-menu.md`, §6 R-16 primer punto y §7): los filtros de la URL nunca dan
 * permisos. Ninguno de los parámetros compartidos (`mio`, `genero`, `mundo`, `linea`, `agrupacion`) se lee en `src/lib/auth/`, ni llega a un
 * guard o predicado de rol, ni decide si se ve o se habilita un botón de escritura. La otra mitad (con y sin `mio=1` el comprador nunca
 * recibe filas que no lea ya) está en `tests/compras.handlers.test.ts`.
 *
 * Como `tests/api.guards.analizador.ts`, lee el código como texto sin ejecutarlo, pero con el analizador de TypeScript (sin comentarios, con
 * las cadenas como literales), para no confundir el `linea` de una línea de compra con el parámetro de la URL: solo mira dónde se decide un
 * permiso.
 */

const raiz = process.cwd();
const leer = (r: string) => readFileSync(path.join(raiz, r), "utf8");

/** Los parámetros compartidos de §3.1. */
export const PARAMETROS_COMPARTIDOS = ["mio", "genero", "mundo", "linea", "agrupacion"] as const;
/** Lo que delata que una expresión sale de la URL o del alcance: los compartidos, el `alcance=` viejo y quien lee la consulta. */
const DE_LA_URL = new Set<string>([...PARAMETROS_COMPARTIDOS, "alcance", "parametros", "search", "searchParams", "useSearchParams", "URLSearchParams", "nextUrl"]);
const CONSULTA = new RegExp(`(^|[?&])(${[...PARAMETROS_COMPARTIDOS, "alcance"].join("|")})=`);

const analizar = (nombre: string, texto: string) =>
  ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, nombre.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

function recorrer(nodo: ts.Node, visitar: (n: ts.Node) => void): void {
  visitar(nodo);
  ts.forEachChild(nodo, (h) => recorrer(h, visitar));
}

/** Si este nodo, por sí solo, menciona la URL: un identificador o propiedad de `DE_LA_URL`, o una cadena que es un compartido o una consulta. */
function mencion(n: ts.Node): string | null {
  if (ts.isIdentifier(n) && DE_LA_URL.has(n.text)) return n.text;
  if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && ((PARAMETROS_COMPARTIDOS as readonly string[]).includes(n.text) || CONSULTA.test(n.text))) return JSON.stringify(n.text);
  if ((ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) && CONSULTA.test(n.text)) return JSON.stringify(n.text);
  return null;
}

/** La primera mención de la URL dentro de `nodo` (incluido), o `null`. */
export function mencionDeUrl(nodo: ts.Node): string | null {
  let hallada: string | null = null;
  recorrer(nodo, (n) => {
    hallada ??= mencion(n);
  });
  return hallada;
}

export type Hallazgo = { archivo: string; linea: number; motivo: string };

const lineaDe = (fuente: ts.SourceFile, nodo: ts.Node) => fuente.getLineAndCharacterOfPosition(nodo.getStart(fuente)).line + 1;

/** Parte A: en `src/lib/auth/` no se lee ningún parámetro compartido ni la consulta de la URL. */
export function lecturasEnAuth(archivo: string, texto: string): Hallazgo[] {
  const fuente = analizar(archivo, texto);
  const fuera: Hallazgo[] = [];
  recorrer(fuente, (n) => {
    const m = mencion(n);
    if (m) fuera.push({ archivo, linea: lineaDe(fuente, n), motivo: `lee ${m}` });
  });
  return fuera;
}

/** Los guards y predicados de rol: las funciones exportadas de `src/lib/auth/` y de los permisos de Compras (no las de «mía», que son un filtro). */
export function predicadosDeRol(fuentes: readonly { archivo: string; texto: string }[]): Set<string> {
  const nombres = new Set<string>();
  for (const { archivo, texto } of fuentes) {
    const fuente = analizar(archivo, texto);
    for (const s of fuente.statements) {
      const exportada = ts.canHaveModifiers(s) && ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (!exportada) continue;
      if (ts.isFunctionDeclaration(s) && s.name) nombres.add(s.name.text);
      if (ts.isVariableStatement(s))
        for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) nombres.add(d.name.text);
    }
  }
  // «Mis…» es un filtro de presentación (decisiones 28, 279 y 406): `lineaEsMia` y `compraEsMia` deciden `mia`, nunca un permiso.
  for (const n of [...nombres]) if (/EsMia$/.test(n)) nombres.delete(n);
  return nombres;
}

/**
 * Parte B: dónde se decide un permiso, nada sale de la URL:
 *  - los argumentos de cada llamada a un guard o predicado de rol;
 *  - el valor de cada variable `puede…` / `esAdmin…` / `esPlanner…`;
 *  - el valor de cada prop JSX `puede…` (la que muestra u oculta los botones de escritura de un componente).
 */
export function decisionesConUrl(archivo: string, texto: string, predicados: ReadonlySet<string>): Hallazgo[] {
  const fuente = analizar(archivo, texto);
  const fuera: Hallazgo[] = [];
  const PERMISO = /^(puede[A-Z]\w*|esAdmin\w*|esPlanner\w*)$/;
  recorrer(fuente, (n) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && predicados.has(n.expression.text)) {
      for (const a of n.arguments) {
        const m = mencionDeUrl(a);
        if (m) fuera.push({ archivo, linea: lineaDe(fuente, n), motivo: `${n.expression.text}(…) recibe ${m}` });
      }
    } else if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && PERMISO.test(n.name.text) && n.initializer) {
      const m = mencionDeUrl(n.initializer);
      if (m) fuera.push({ archivo, linea: lineaDe(fuente, n), motivo: `${n.name.text} sale de ${m}` });
    } else if (ts.isJsxAttribute(n) && ts.isIdentifier(n.name) && PERMISO.test(n.name.text) && n.initializer) {
      const m = mencionDeUrl(n.initializer);
      if (m) fuera.push({ archivo, linea: lineaDe(fuente, n), motivo: `prop ${n.name.text} sale de ${m}` });
    }
  });
  return fuera;
}

function archivos(dir: string): string[] {
  const abs = path.join(raiz, dir);
  const fuera: string[] = [];
  for (const nombre of readdirSync(abs)) {
    const r = path.join(dir, nombre);
    if (statSync(path.join(raiz, r)).isDirectory()) fuera.push(...archivos(r));
    else if (/\.(ts|tsx)$/.test(nombre) && !/\.test\.tsx?$/.test(nombre)) fuera.push(r);
  }
  return fuera;
}

const describir = (hs: readonly Hallazgo[]) => hs.map((h) => `${h.archivo}:${h.linea} ${h.motivo}`).join("\n");

const AUTH = archivos("src/lib/auth");
const FUENTES_PREDICADOS = [...AUTH, "src/lib/compras/permisos.ts"].map((archivo) => ({ archivo, texto: leer(archivo) }));
const PREDICADOS = predicadosDeRol(FUENTES_PREDICADOS);

describe("R-16 (estática) · los filtros de la URL nunca dan permisos", () => {
  it("los predicados de rol que se vigilan incluyen los guards y los que deciden los botones de escritura", () => {
    for (const n of ["requireUser", "requirePlanner", "requireAdmin", "esAdmin", "puedeEditarMaestros", "puedeSerResponsableGm", "limitaComprarASusGm", "puedeImportar", "puedeEditarCompra", "puede", "esPlanner"])
      expect(PREDICADOS.has(n), n).toBe(true);
    expect(PREDICADOS.has("compraEsMia")).toBe(false);
    expect(PREDICADOS.has("lineaEsMia")).toBe(false);
  });

  it("`src/lib/auth/` no lee `mio`, `genero`, `mundo`, `linea` ni `agrupacion` (ni la consulta de la URL)", () => {
    expect(AUTH.length).toBeGreaterThanOrEqual(4);
    const hallazgos = AUTH.flatMap((a) => lecturasEnAuth(a, leer(a)));
    expect(hallazgos, describir(hallazgos)).toEqual([]);
  });

  it("en `src/` ningún guard, predicado de rol, variable `puede…` ni prop `puede…` sale de la URL o del alcance", () => {
    const todos = ["src/app", "src/components", "src/lib"].flatMap(archivos);
    const hallazgos = todos.flatMap((a) => decisionesConUrl(a, leer(a), PREDICADOS));
    expect(hallazgos, describir(hallazgos)).toEqual([]);
  });

  it("no es vacía: las tres pantallas de la barra común deciden sus botones de escritura con el rol", () => {
    const llamadas = (archivo: string) => {
      const fuente = analizar(archivo, leer(archivo));
      const xs: string[] = [];
      recorrer(fuente, (n) => {
        if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && PREDICADOS.has(n.expression.text)) xs.push(n.getText(fuente));
      });
      return xs;
    };
    expect(llamadas("src/app/(app)/compras/registro/registro-panel.tsx")).toEqual(expect.arrayContaining(["puedeEditarMaestros(rol)", "puedeImportar(rol, false)"]));
    expect(llamadas("src/app/(app)/compras/flujo/flujo-panel.tsx")).toContain("puedeEditarMaestros(rol)");
    expect(llamadas("src/app/(app)/compras/huecos-panel.tsx").length).toBeGreaterThan(0);
  });
});

describe("R-16 (estática) · el analizador detecta los casos positivos sintéticos", () => {
  it("parte A: un guard de `src/lib/auth/` que lee `mio` o la consulta", () => {
    const casos = [
      'export function esAdmin(rol: Rol, get: (k: string) => string | null) { return rol === "admin" || get("mio") === "1"; }',
      "export function veTodo(rol: Rol, p: { genero: string | null }) { return rol !== \"comprador\" || p.genero !== null; }",
      "export async function requireUser(req: Request) { const u = new URL(req.url); return u.searchParams.has(\"x\"); }",
      'export const destino = (q: string) => (q.includes("linea=") ? "/" : q);',
    ];
    for (const c of casos) expect(lecturasEnAuth("src/lib/auth/sintetico.ts", c).length, c).toBeGreaterThan(0);
    // Y lo de hoy en `src/lib/auth/` no da falsos positivos por mencionar «línea» o «género» en un texto.
    expect(lecturasEnAuth("src/lib/auth/sintetico.ts", 'export const M = "Género, mundo y línea."; export const esRol = (v: unknown) => v === "admin";')).toEqual([]);
  });

  it("parte B: un predicado de rol, una variable `puede…` o una prop `puede…` que sale de la URL", () => {
    const casos: [string, string][] = [
      ["variable", "const puedeEscribir = puedeEditarMaestros(rol) && parametros.mio !== true;"],
      ["argumento", 'const x = <div>{puedeEditarMaestros(alcance === "mias" ? "admin" : rol) && <Button>Guardar</Button>}</div>;'],
      ["prop", '<DetalleCompra puedeEscribir={search.get("genero") !== null} />;'],
      ["guard", "const { response } = await requireUser(searchParams);"],
      ["consulta", 'const esAdminVista = window.location.search.includes("agrupacion=");'],
    ];
    for (const [nombre, c] of casos) expect(decisionesConUrl("src/app/sintetico.tsx", c, PREDICADOS).length, nombre).toBeGreaterThan(0);
  });

  it("parte B: lo legítimo no salta (el rol decide; «mía» y los filtros fuera de un permiso)", () => {
    const limpios = [
      "const puedeEscribir = puedeEditarMaestros(rol);",
      "const puedeImportarCompras = puedeImportar(rol, false);",
      "const mia = lineaEsMia(linea, nodos, combinaciones);",
      "const lista = filtrarPorAlcance(compras, parametros.mio ? \"mias\" : \"todas\");",
      "<DetalleCompra puedeEscribir={puedeEscribir} compra={compra} />;",
      "const ofrece = puedeSerResponsableGm(rol) && combinaciones > 0;",
    ];
    for (const c of limpios) expect(decisionesConUrl("src/app/sintetico.tsx", c, PREDICADOS), c).toEqual([]);
  });
});
