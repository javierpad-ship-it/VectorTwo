import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./direccion.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteRend1 } = await import("./rend1.escenario");
  return { supabaseAdmin: () => clienteRend1() };
});
vi.mock("@/lib/tiendas/estado", async (original) => {
  const soporte = await import("./direccion.soporte");
  return { ...(await original<typeof import("@/lib/tiendas/estado")>()), hoyLima: () => soporte.relojDePrueba.hoy };
});

import { supabaseAdmin } from "@/lib/supabase/admin";
import { RUTAS_QUE_INVALIDAN } from "@/lib/api/epoca-maestros";
import { huellaTemporada } from "@/lib/curvas/huellas";
import { huellaComposicionDeFilas, leerAgrupacionesDeTemporada } from "@/lib/curvas/consultas";
import { leerMaestros } from "@/lib/direccion/contexto";
import { contextoLectura } from "@/lib/proyeccion/cache-contexto";
import { cargarCatalogo, cargarContextoCalculo, huellasComposicionDeCatalogo } from "@/lib/proyeccion/contexto";
import { leerFactores } from "@/lib/proyeccion/servicio";
import { cuerpoDeFuncion, limpiar } from "./api.guards.analizador";
import { sembrar } from "./proyeccion.fake-db";
import { vaciarCachesExistentes } from "./rend1.caches";
import { AG_INACT, AG_TODO, AHORA, HOY, base, montarRend1 } from "./rend1.escenario";
import { PETICIONES } from "./rend1.peticiones";
import { URB } from "./seguimiento.fixture";

/**
 * REND 1 · P6 (R4): todo lo que calcula y guarda cifras, o decide si se puede escribir, lee fresco. Dinámica: con las cachés llenas se cambia un
 * maestro directamente en la base falsa (sin subir la época, como un cambio hecho fuera de la app) y el camino fresco lo ve mientras el cacheado
 * sigue sirviendo lo guardado. Estática: ningún servicio ni handler de escritura llama a las lecturas cacheadas, y los de la Mesa y `aprobar` piden
 * los maestros con `fresco: true`. P7 (R8): la huella de composición en memoria es la misma que la de la base en los casos borde. Sintético.
 */

const RAIZ = path.join(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const CACHEADAS = /\b(contextoLectura|catalogoCacheado|catalogoConExpira|estadoGmlCacheado|filasLigerasCacheadas|comoContexto)\b/;

/** El cuerpo de `[export] [async] function nombre(...)` (sin comentarios ni cadenas), o `null`. */
function cuerpoDe(texto: string, nombre: string): string | null {
  const limpio = limpiar(texto);
  const m = new RegExp(`(?:export\\s+)?(?:async\\s+)?function\\s+${nombre}\\s*\\(`).exec(limpio);
  if (!m) return null;
  let i = m.index + m[0].length - 1;
  let nivel = 0;
  // Saltar los parámetros.
  for (; i < limpio.length; i++) {
    if (limpio[i] === "(") nivel++;
    else if (limpio[i] === ")" && --nivel === 0) break;
  }
  // Primera llave del cuerpo que no sea de un tipo de retorno (`): Promise<{ … }> {`).
  let j = i + 1;
  for (; j < limpio.length; j++) {
    if (limpio[j] !== "{") continue;
    const previo = limpio.slice(i + 1, j).trimEnd().slice(-1);
    if (!previo || !/[:|&<,(]/.test(previo)) break;
    let n = 0;
    for (; j < limpio.length; j++) {
      if (limpio[j] === "{") n++;
      else if (limpio[j] === "}" && --n === 0) break;
    }
  }
  let n = 0;
  for (let k = j; k < limpio.length; k++) {
    if (limpio[k] === "{") n++;
    else if (limpio[k] === "}" && --n === 0) return limpio.slice(j + 1, k);
  }
  return null;
}

beforeEach(() => {
  vaciarCachesExistentes();
  montarRend1("planner");
  vi.setSystemTime(AHORA);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("P6 · camino fresco (R4), dinámico", () => {
  it("un periodo atípico nuevo, sin invalidar: el estado de Proyección (cacheado) no lo ve; los factores y el contexto frescos, sí", async () => {
    const d = supabaseAdmin();
    const pendiente2025 = (lista: { anio: number; temporada: string }[]) => lista.some((f) => f.anio === 2025 && f.temporada === "invierno");
    const estado = async () => ((await (await PETICIONES["GET /api/proyeccion"]()).json()) as { data: { factores: { anio: number; temporada: string }[] } }).data.factores;
    expect(pendiente2025(await estado())).toBe(false);
    sembrar("periodos_atipicos", [{ id: "45000000-0000-4000-8000-000000000025", desde: "2025-03-01", hasta: "2025-08-01", alcance: "temporadas", temporadas: ["invierno"], motivo: "nino", descripcion: "Niño 2025", activo: true }]);
    // Lo cacheado sigue sirviendo lo de antes (hasta su TTL)…
    expect(pendiente2025(await estado())).toBe(false);
    expect((await contextoLectura(d, HOY)).data?.periodos.some((p) => p.desde.startsWith("2025"))).toBe(false);
    // …y lo que decide si se puede escribir lee fresco.
    const factores = await leerFactores();
    expect(factores.respuesta).toBeNull();
    expect(pendiente2025(factores.data ?? [])).toBe(true);
    const fresco = await cargarContextoCalculo(d, { conEat: false, conFlujo: true });
    expect(fresco.data?.periodos.some((p) => p.desde.startsWith("2025"))).toBe(true);
  });

  it("los maestros de dirección: `leerMaestros(d)` sirve lo guardado y `leerMaestros(d, { fresco: true })` (aprobar y los POST de la Mesa) ve el cambio", async () => {
    const d = supabaseAdmin();
    expect((await PETICIONES["GET /api/seguimiento/opciones"]()).status).toBe(200);
    const mundo = (base.tablas.mundos ?? []).find((m) => m.id === URB);
    if (!mundo) throw new Error("sin mundo");
    mundo.nombre = "CALLE";
    expect((await leerMaestros(d)).data?.mundos.find((m) => m.id === URB)?.nombre).toBe("URBANO");
    expect((await leerMaestros(d, { fresco: true })).data?.mundos.find((m) => m.id === URB)?.nombre).toBe("CALLE");
  });
});

describe("P6 · camino fresco (R4), estático", () => {
  it("los servicios de escritura de Proyección no llaman a ninguna lectura cacheada", () => {
    const servicio = fuente("src/lib/proyeccion/servicio.ts");
    const escrituras = [
      "crearProyeccion",
      "crearEnPreparacion",
      "recalcularEnPreparacion",
      "calcularServicio",
      "avanzarCorte",
      "ejecutarCalculo",
      "calcularYGuardar",
      "guardarCalculo",
      "cerrarProyeccion",
      "pendientesDeCierre",
      "archivarProyeccion",
      "leerFactores",
      "guardarFactores",
      "sincronizarFactores",
      "bloqueos",
    ];
    for (const f of escrituras) {
      const cuerpo = cuerpoDe(servicio, f);
      expect(cuerpo, f).not.toBeNull();
      expect(cuerpo, f).not.toMatch(CACHEADAS);
    }
    // Editar decide y escribe con el contexto fresco; solo la respuesta final usa `leerProyeccion` (§2.3).
    const editar = cuerpoDe(servicio, "editarProyeccion") ?? "";
    expect(editar).toContain("cargarContextoCalculo(d, { conEat: false, conFlujo: false })");
    expect(editar).not.toMatch(CACHEADAS);
  });

  it("los archivos de servicios de escritura no importan `cache-contexto` ni `cache-filas`", () => {
    const archivos = [
      "src/lib/proyeccion/servicio-cambio-de-anio.ts",
      "src/lib/proyeccion/servicio-edicion.ts",
      "src/lib/proyeccion/servicio-deshacer.ts",
      "src/lib/aprobacion/servicio.ts",
      "src/lib/mesa/servicio-catalogo.ts",
      "src/lib/mesa/servicio-importar.ts",
      "src/lib/mesa/servicio-simular.ts",
      "src/lib/mesa/servicio-composicion.ts",
      ...readdirSync(path.join(RAIZ, "src/lib/ia")).filter((n) => n.endsWith(".ts")).map((n) => `src/lib/ia/${n}`),
      ...readdirSync(path.join(RAIZ, "src/lib/marcas-barrer")).filter((n) => n.endsWith(".ts")).map((n) => `src/lib/marcas-barrer/${n}`),
    ];
    for (const a of archivos) expect(fuente(a), a).not.toMatch(/proyeccion\/cache-(contexto|filas)|from "\.\/cache-(contexto|filas)"/);
  });

  it("ningún handler de escritura de §2.4 llama a una lectura cacheada (los GET de marcas, sí)", () => {
    const api = path.join(RAIZ, "src/app/api");
    const rutas: string[] = [];
    const recorrer = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = path.join(d, n);
        if (statSync(p).isDirectory()) recorrer(p);
        else if (n === "route.ts") rutas.push(path.relative(api, d).split(path.sep).join("/"));
      }
    };
    recorrer(api);
    const cubiertas = rutas.filter((r) => RUTAS_QUE_INVALIDAN.some((x) => (x.endsWith("/**") ? r === x.slice(0, -3) || r.startsWith(x.slice(0, -2)) : r === x)));
    let revisados = 0;
    for (const r of cubiertas) {
      const limpio = limpiar(fuente(`src/app/api/${r}/route.ts`));
      for (const metodo of ["POST", "PATCH", "PUT", "DELETE"]) {
        const cuerpo = cuerpoDeFuncion(limpio, metodo);
        if (cuerpo === null) continue;
        revisados += 1;
        expect(cuerpo, `${r} ${metodo}`).not.toMatch(CACHEADAS);
      }
    }
    expect(revisados).toBeGreaterThan(50);
    expect(cuerpoDeFuncion(limpiar(fuente("src/app/api/marcas/route.ts")), "GET")).toContain("estadoGmlCacheado(");
  });

  it("la Mesa pide el contexto fresco en todas sus escrituras, y `aprobar` los maestros y el Niño frescos", () => {
    const escrituras: [string, string[]][] = [
      ["src/lib/mesa/servicio.ts", ["crearCorrida", "decidir", "retirarAprobacion"]],
      ["src/lib/mesa/servicio-importar.ts", ["previsualizarDecisiones", "importarDecisiones"]],
      ["src/lib/mesa/servicio-catalogo.ts", ["previsualizarCatalogo", "crearCatalogo", "deshacerCatalogo"]],
      ["src/lib/mesa/servicio-simular.ts", ["evaluar"]],
      ["src/lib/mesa/servicio-composicion.ts", ["darLaminaPropia"]],
    ];
    let llamadas = 0;
    for (const [archivo, funciones] of escrituras) {
      const texto = fuente(archivo);
      for (const f of funciones) {
        const cuerpo = cuerpoDe(texto, f);
        expect(cuerpo, `${archivo} ${f}`).not.toBeNull();
        for (const m of (cuerpo ?? "").matchAll(/leerCtx\(([^()]*(?:\([^()]*\))?[^()]*)\)/g)) {
          llamadas += 1;
          expect(m[1], `${archivo} ${f}`).toContain("{ fresco: true }");
        }
      }
    }
    expect(llamadas).toBeGreaterThanOrEqual(12);
    // Los GET de la Mesa, sin `fresco` (de la caché).
    const mesa = fuente("src/lib/mesa/servicio.ts");
    for (const f of ["leerOpciones", "leerMesa", "leerLaminaDetalle", "leerVersiones", "leerEstado"]) expect(cuerpoDe(mesa, f), f).toMatch(/leerCtx\([^)]*\)/);
    const direccion = fuente("src/lib/direccion/servicio.ts");
    const aprobar = cuerpoDe(direccion, "aprobar") ?? "";
    expect(aprobar).toContain("leerMaestros(d, { fresco: true })");
    expect(aprobar).toMatch(/leerEntera\([^;]*\{ fresco: true \}\)/);
    expect(cuerpoDe(direccion, "leerEntera")).toContain("leerNinoDeHoy(d, p, panorama.cargas, panorama.hoy, { fresco: o.fresco })");
  });
});

describe("P7 · composición en memoria (R8)", () => {
  /** La huella de la 0.35.2: `huellaTemporada` de `leerAgrupacionesDeTemporada` (las dos lecturas filtradas en la base). */
  async function deLaBase(temporada: "invierno" | "verano" | "todo_el_ano"): Promise<string> {
    const r = await leerAgrupacionesDeTemporada(supabaseAdmin(), temporada);
    if (r.error) throw new Error(r.error.message);
    return huellaTemporada(r.data);
  }
  async function comparar(caso: string) {
    const cat = await cargarCatalogo(supabaseAdmin());
    if (cat.respuesta) throw new Error("sin catálogo");
    const enMemoria = huellasComposicionDeCatalogo(cat.data);
    for (const t of ["invierno", "verano"] as const) expect(enMemoria[t], `${caso} · ${t}`).toBe(await deLaBase(t));
    expect(huellaComposicionDeFilas(cat.data.agrupacionesEstacionalidad, cat.data.equivalencias, "todo_el_ano"), `${caso} · todo_el_ano`).toBe(await deLaBase("todo_el_ano"));
  }
  const agrupaciones = () => base.tablas.agrupaciones_estacionalidad ?? [];
  const equivalencias = () => base.tablas.equivalencias ?? [];

  it("el escenario: una agrupación inactiva, equivalencias sin agrupación (nula) y una de todo el año", async () => {
    expect(agrupaciones().some((a) => a.id === AG_INACT && a.activo === false)).toBe(true);
    expect(agrupaciones().some((a) => a.id === AG_TODO && a.temporada === "todo_el_ano")).toBe(true);
    expect(equivalencias().some((e) => e.agrupacion_estacionalidad_id === null)).toBe(true);
    await comparar("escenario");
  });

  it("equivalencias inactivas (también de la agrupación de todo el año)", async () => {
    equivalencias().forEach((e, i) => {
      if (i % 3 === 0) e.activo = false;
    });
    await comparar("equivalencias inactivas");
  });

  it("solo la agrupación de todo el año activa", async () => {
    for (const a of agrupaciones()) if (a.id !== AG_TODO) a.activo = false;
    await comparar("solo todo el año");
  });

  it("ninguna agrupación", async () => {
    base.tablas.agrupaciones_estacionalidad = [];
    for (const e of equivalencias()) e.agrupacion_estacionalidad_id = null;
    await comparar("ninguna agrupación");
  });
});
