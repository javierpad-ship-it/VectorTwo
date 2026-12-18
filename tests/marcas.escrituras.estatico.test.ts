import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 08n · R24 (estática, QA H3): fuera de `src/app/api/marcas/**` y de `src/app/api/ventas/marcas-nuevas/**`, ningún archivo de `src/` escribe en
 * `marcas` (`.from("marcas")` seguido de `insert`, `upsert`, `update` o `delete`). El importador de compras crea marcas solo a través de
 * `POST /api/marcas/alta-rapida`. Única excepción: `src/lib/marcas/consultas.ts`, que guarda los ayudantes de escritura de esas mismas rutas
 * (`marcarPorGml`, `fijarConjunto`, `escribirConjuntos`); se comprueba que solo los importan rutas de `src/app/api/marcas/**`.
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
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const src = archivos(path.join(RAIZ, "src")).map((p) => ({ ruta: rel(p), texto: sinComentarios(readFileSync(p, "utf8")) }));

const PERMITIDOS = ["src/app/api/marcas/", "src/app/api/ventas/marcas-nuevas/"];
const AYUDANTES = "src/lib/marcas/consultas.ts";
const ESCRITORES_AYUDANTES = ["marcarPorGml", "fijarConjunto", "escribirConjuntos"];

/** Cada `.from("marcas")` con su cadena hasta el fin de la instrucción, si escribe. */
function escriturasEnMarcas(texto: string): string[] {
  const salida: string[] = [];
  for (const m of texto.matchAll(/\.from\(\s*["'`]marcas["'`]\s*\)/g)) {
    const resto = texto.slice(m.index, m.index + 600);
    const fin = resto.indexOf(";");
    const cadena = fin === -1 ? resto : resto.slice(0, fin);
    if (/\.(insert|upsert|update|delete)\s*\(/.test(cadena)) salida.push(cadena.replace(/\s+/g, " ").slice(0, 120));
  }
  return salida;
}

describe("R24 · nadie escribe en `marcas` fuera de sus rutas", () => {
  it("el detector encuentra las escrituras que sí existen (alta rápida, alta, edición, borrado, importación y marcas nuevas de venta)", () => {
    const conEscritura = src.filter((f) => escriturasEnMarcas(f.texto).length > 0).map((f) => f.ruta);
    expect(conEscritura).toEqual(
      expect.arrayContaining([
        "src/app/api/marcas/alta-rapida/route.ts",
        "src/app/api/marcas/route.ts",
        "src/app/api/marcas/[id]/route.ts",
        "src/app/api/marcas/importar/route.ts",
        "src/app/api/ventas/marcas-nuevas/route.ts",
      ]),
    );
  });

  it("fuera de `src/app/api/marcas/**` y `src/app/api/ventas/marcas-nuevas/**` no hay escrituras (salvo los ayudantes de esas rutas)", () => {
    const fuera = src
      .filter((f) => !PERMITIDOS.some((p) => f.ruta.startsWith(p)) && f.ruta !== AYUDANTES)
      .flatMap((f) => escriturasEnMarcas(f.texto).map((e) => `${f.ruta}: ${e}`));
    expect(fuera).toEqual([]);
  });

  it("los ayudantes que escriben en `marcas` solo los importan rutas de `src/app/api/marcas/**`", () => {
    const importadores = src.filter((f) => f.ruta !== AYUDANTES && /from\s+["']@\/lib\/marcas\/consultas["']/.test(f.texto));
    const conEscritor = importadores.filter((f) => ESCRITORES_AYUDANTES.some((n) => new RegExp(`\\b${n}\\b`).test(f.texto)));
    expect(conEscritor.length).toBeGreaterThan(0);
    for (const f of conEscritor) expect(f.ruta.startsWith("src/app/api/marcas/"), f.ruta).toBe(true);
  });

  it("el importador de compras no toca `marcas`: ni el servicio ni las correcciones ni la pantalla", () => {
    for (const f of src.filter((x) => x.ruta.startsWith("src/lib/compras/") || x.ruta.startsWith("src/components/compras/") || x.ruta.startsWith("src/app/api/compras/"))) {
      expect(escriturasEnMarcas(f.texto), f.ruta).toEqual([]);
    }
  });
});
