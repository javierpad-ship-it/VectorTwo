import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PARALELO, TANDA_GML } from "@/lib/proyeccion/tipos-api";
import { PLAZO_AVANCE_MS } from "@/lib/api/plazos";

const RAIZ = path.resolve(__dirname, "..");

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const src = archivos(path.join(RAIZ, "src")).map((p) => ({ ruta: path.relative(RAIZ, p), texto: sinComentarios(readFileSync(p, "utf8")) }));

/** Las lecturas pesadas con plazo (informe de rendimiento, §4). */
const LECTURAS = new Set([
  "venta_proyeccion",
  "venta_tienda_nodos",
  "venta_genero_mundo",
  "venta_mensual_tienda",
  "venta_estacionalidad_agrupacion",
  "venta_composicion_agrupacion",
  "venta_lineas_ia",
  "venta_marca_gml",
  "venta_marca_gml_resumen",
  "unidades_mensuales",
  "stock_flujo",
  // M14 (tablero de dirección): las dos agregaciones pesadas. `huella_proyeccion` (≈ 30 ms) va sin plazo y `registrar_aprobacion_direccion` es escritura.
  "tablero_proyeccion",
  "tablero_venta",
  // 07i (seguimiento mensual): la venta de la ventana y del mismo periodo del año anterior.
  "venta_seguimiento",
  // 07j (mesa de decisión): la venta del motor, Vector2 de la proyección mirada, los valores de una corrida y el estado de las láminas.
  "mesa_venta_motor",
  "mesa_vector2",
  "mesa_leer_corrida",
  "mesa_estado_laminas",
]);

describe("plazo de 7,5 s: solo en lecturas", () => {
  it("cada `.abortSignal(` cuelga de un `.rpc(` de la lista de lecturas, y las 18 la llevan", () => {
    const usados = new Set<string>();
    let total = 0;
    for (const f of src) {
      total += (f.texto.match(/\.abortSignal\(/g) ?? []).length;
      for (const m of f.texto.matchAll(/\.rpc\(\s*"([a-z0-9_]+)"[^;]*?\.abortSignal\(/g)) {
        expect(LECTURAS.has(m[1]), `${f.ruta}: ${m[1]}`).toBe(true);
        usados.add(m[1]);
      }
    }
    // Una por función de lectura, más la única escritura con plazo: el avance del cálculo (0058, `escribirAvanceCalculo`, ver el caso siguiente).
    expect(total).toBe(18 + 1);
    expect([...usados].sort()).toEqual([...LECTURAS].sort());
  });
  it("ninguna escritura lleva plazo ni `AbortSignal.timeout` (solo la IA lo usa, fuera de la base)", () => {
    for (const f of src) {
      if (!/\.(insert|update|upsert|delete)\(/.test(f.texto) && !/\.rpc\(\s*"(registrar_|aplicar_|guardar_|importar_|publicar_|cancelar_|quitar_|cambiar_|asignar_)/.test(f.texto)) continue;
      for (const m of f.texto.matchAll(/\.rpc\(\s*"(registrar_|aplicar_|guardar_|importar_|publicar_|cancelar_|quitar_|cambiar_|asignar_)[a-z_]*"[^;]*?;/g)) {
        expect(m[0], f.ruta).not.toMatch(/abortSignal|AbortSignal/);
      }
    }
    const conTimeout = src.filter((f) => /AbortSignal\.timeout\(/.test(f.texto)).map((f) => f.ruta);
    expect(conTimeout.sort()).toEqual(["src/lib/api/plazos.ts", "src/lib/ia/proveedor-openai.ts"]);
  });
  it("0058: la única escritura con plazo es la del avance del cálculo (perderla no importa), con `plazoAvanceCalculo` de 3 s", () => {
    // Cada `.abortSignal(` que no cuelga de un `.rpc(` de lectura es de una escritura: solo `escribirAvanceCalculo` puede tenerlo.
    const fuera: string[] = [];
    for (const f of src) {
      const total = (f.texto.match(/\.abortSignal\(/g) ?? []).length;
      const deLecturas = [...f.texto.matchAll(/\.rpc\(\s*"([a-z0-9_]+)"[^;]*?\.abortSignal\(/g)].length;
      for (let i = deLecturas; i < total; i++) fuera.push(f.ruta);
    }
    expect(fuera).toEqual(["src/lib/proyeccion/consultas.ts"]);
    const consultas = src.find((f) => f.ruta === "src/lib/proyeccion/consultas.ts")?.texto ?? "";
    const i = consultas.indexOf("export async function escribirAvanceCalculo(");
    expect(i).toBeGreaterThan(-1);
    const cuerpo = consultas.slice(i, consultas.indexOf("\n}", i));
    expect(cuerpo).toMatch(/\.update\(\{ calculo_avance: avance \}\)[\s\S]*\.eq\("calculando_desde", valorTomado\)[\s\S]*\.abortSignal\(plazoAvanceCalculo\(\)\)/);
    expect(PLAZO_AVANCE_MS).toBe(3000);
  });
});

describe("tandas de venta_proyeccion", () => {
  it("PARALELO es 2 (con 3 la media por llamada subía a 4,4 s) y el cálculo y la IA lo usan, con el reintento de `leerPorTandas`", () => {
    expect(PARALELO).toBe(2);
    expect(TANDA_GML).toBe(30);
    for (const ruta of ["src/lib/proyeccion/servicio.ts", "src/lib/ia/servicio-evaluacion.ts"]) {
      const texto = src.find((f) => f.ruta === ruta)?.texto;
      expect(texto, ruta).toMatch(/enTandas\(ctx\.nodos\.map\(\(n\) => n\.gml_id\), TANDA_GML\)/);
      expect(texto, ruta).toMatch(/leerPorTandas\(tandas, PARALELO, \(gmlIds\) => leerVentaTanda\(/);
    }
    // `leerVentaTanda` solo se llama a través de `leerPorTandas` (con su reintento): nadie más lee la venta del cálculo sin él.
    const llamadas = src.filter((f) => /\bleerVentaTanda\(d,/.test(f.texto)).map((f) => f.ruta).sort();
    expect(llamadas).toEqual(["src/lib/ia/servicio-evaluacion.ts", "src/lib/proyeccion/servicio.ts"]);
  });
  it("el reintento solo envuelve lecturas: `conReintentoLecturaLenta` no aparece junto a ninguna escritura", () => {
    for (const f of src) {
      for (const m of f.texto.matchAll(/conReintentoLecturaLenta\(([^;]*?);/g)) {
        expect(m[1], f.ruta).not.toMatch(/\.(insert|update|upsert|delete)\(|\.rpc\(\s*"(registrar_|aplicar_|guardar_|importar_|publicar_|cancelar_|quitar_|cambiar_|asignar_)/);
      }
    }
  });
});
