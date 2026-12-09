import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, notificarEscritura, suscribirEscrituras } from "@/lib/api-client";
import { apiVentas } from "@/lib/ventas/cliente-api";
import { apiMapeos } from "@/app/(app)/planificacion/venta-stock/api-mapeos";

/**
 * R-10 de la ficha UX 6 (§6.1), la parte de T11: el aviso de escrituras sin importación circular, los dos clientes con `fetch` propio,
 * el vaciado al salir y el aislamiento del módulo de catálogos. Lo de T12 (sin lecturas sueltas de las cinco URL fuera de
 * `src/lib/catalogos/`, `ProveedorCatalogos` en `AppShell`, `revalidarAlMontar` en Árbol y Catálogos, `alDia` en Registro y Flujo y
 * las pruebas de tipos de los ganchos) se suma al adoptar el gancho.
 */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

type Llamada = [metodo: string, url: string];

function escuchar() {
  const llamadas: Llamada[] = [];
  const soltar = suscribirEscrituras((m, u) => llamadas.push([m, u]));
  return { llamadas, soltar };
}

function responder(status: number, cuerpo: unknown) {
  const f = vi.fn(() => Promise.resolve(new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } })));
  vi.stubGlobal("fetch", f);
  return f;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("R-10 · `api-client.ts` avisa de las escrituras correctas", () => {
  it.each([
    ["POST", () => api.post("/api/marcas", { nombre: "ALFA" })],
    ["PUT", () => api.put("/api/compras/1/oc", {})],
    ["PATCH", () => api.patch("/api/lineas/1", {})],
    ["DELETE", () => api.delete("/api/tiendas/1")],
    ["POST", () => api.subir("/api/compras/1/fotos", new FormData())],
  ] as const)("%s correcto avisa con método y URL", async (metodo, llamar) => {
    responder(200, { data: { ok: true } });
    const { llamadas, soltar } = escuchar();
    await llamar();
    soltar();
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0][0]).toBe(metodo);
    expect(llamadas[0][1]).toMatch(/^\/api\//);
  });

  it("un `GET` no avisa", async () => {
    responder(200, { data: [] });
    const { llamadas, soltar } = escuchar();
    await api.get("/api/marcas");
    soltar();
    expect(llamadas).toEqual([]);
  });

  it("una escritura que falla (4xx, 5xx o sin conexión) no avisa", async () => {
    const { llamadas, soltar } = escuchar();
    responder(409, { error: "Ya existe una marca con ese código" });
    await expect(api.post("/api/marcas", {})).rejects.toThrow();
    responder(500, {});
    await expect(api.patch("/api/marcas/1", {})).rejects.toThrow();
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(api.delete("/api/marcas/1")).rejects.toThrow();
    soltar();
    expect(llamadas).toEqual([]);
  });

  it("soltar la suscripción deja de avisar; un oyente que falla no rompe la escritura ni a los demás", async () => {
    responder(200, { data: 1 });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const soltarRoto = suscribirEscrituras(() => {
      throw new Error("oyente roto");
    });
    const { llamadas, soltar } = escuchar();
    await expect(api.post("/api/marcas", {})).resolves.toBe(1);
    expect(llamadas).toEqual([["POST", "/api/marcas"]]);
    soltar();
    soltarRoto();
    await api.post("/api/marcas", {});
    expect(llamadas).toHaveLength(1);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("`notificarEscritura` ignora `GET` y normaliza el método", () => {
    const { llamadas, soltar } = escuchar();
    notificarEscritura("get", "/api/marcas");
    notificarEscritura("post", "/api/marcas");
    soltar();
    expect(llamadas).toEqual([["POST", "/api/marcas"]]);
  });

  it("estática: avisa solo tras `ok` y con método distinto de `GET`, y no importa nada de `src/lib/catalogos/`", () => {
    const t = sinComentarios(fuente("src/lib/api-client.ts"));
    expect(t).not.toMatch(/from\s+["'][^"']*catalogos[^"']*["']/);
    expect(t).not.toMatch(/import\(\s*["'][^"']*catalogos/);
    const cuerpoLlamar = t.slice(t.indexOf("async function llamar<T>"), t.indexOf("export const api"));
    const lanzaSiNoOk = cuerpoLlamar.indexOf("if (!res.ok)");
    const avisa = cuerpoLlamar.indexOf("notificarEscritura(");
    expect(lanzaSiNoOk).toBeGreaterThan(-1);
    expect(avisa).toBeGreaterThan(lanzaSiNoOk);
    expect(cuerpoLlamar).toMatch(/if \(metodo !== "GET"\) notificarEscritura\(metodo, url\)/);
  });
});

describe("R-10 · los dos clientes con `fetch` propio también avisan", () => {
  it("`apiVentas.marcasNuevas` correcto avisa; un `GET` y un fallo no", async () => {
    const { llamadas, soltar } = escuchar();
    responder(200, { data: { creadas: [] } });
    await apiVentas.marcasNuevas({} as Parameters<typeof apiVentas.marcasNuevas>[0]);
    await apiVentas.cargas();
    responder(400, { error: "Cuerpo inválido" });
    await expect(apiVentas.marcasNuevas({} as Parameters<typeof apiVentas.marcasNuevas>[0])).rejects.toThrow();
    responder(200, { data: { ok: true } });
    await apiVentas.descartar("c1");
    soltar();
    expect(llamadas).toEqual([
      ["POST", "/api/ventas/marcas-nuevas"],
      ["DELETE", "/api/ventas/cargas/c1"],
    ]);
  });

  it("`apiMapeos` correcto avisa; `listar` y un fallo no", async () => {
    const { llamadas, soltar } = escuchar();
    responder(200, { data: [] });
    await apiMapeos.listar();
    await apiMapeos.editar("m1", {} as Parameters<typeof apiMapeos.editar>[1]);
    responder(409, { error: "Ese origen ya tiene otro destino", codigo: "origen_repetido" });
    await expect(apiMapeos.crear({} as Parameters<typeof apiMapeos.crear>[0])).rejects.toThrow();
    soltar();
    expect(llamadas).toEqual([["PATCH", "/api/ventas/mapeos/m1"]]);
  });

  it.each(["src/lib/ventas/cliente-api.ts", "src/app/(app)/planificacion/venta-stock/api-mapeos.ts"])(
    "estática: %s avisa tras `ok` y con método distinto de `GET`",
    (ruta) => {
      const t = sinComentarios(fuente(ruta));
      expect(t).toMatch(/import \{ notificarEscritura \} from "@\/lib\/api-client";/);
      const cuerpo = t.slice(t.indexOf("async function llamar<T>"));
      const lanza = cuerpo.indexOf("if (!res.ok)");
      const avisa = cuerpo.indexOf('if (metodo !== "GET") notificarEscritura(metodo, url);');
      expect(lanza).toBeGreaterThan(-1);
      expect(avisa).toBeGreaterThan(lanza);
    }
  );
});

describe("R-10 · vaciado e importaciones del módulo de catálogos", () => {
  it("`BotonSalir` llama a `vaciarCatalogos()` antes de `signOut()`", () => {
    const t = sinComentarios(fuente("src/components/layout/boton-salir.tsx"));
    expect(t).toMatch(/import \{ vaciarCatalogos \} from "@\/lib\/catalogos\/instancia";/);
    const vaciar = t.indexOf("vaciarCatalogos();");
    const salir = t.indexOf(".auth.signOut()");
    expect(vaciar).toBeGreaterThan(-1);
    expect(salir).toBeGreaterThan(vaciar);
  });

  it("`instancia.ts` une caché y `api-client` (una sola dirección), se suscribe a las escrituras y exporta `vaciarCatalogos`", () => {
    const t = sinComentarios(fuente("src/lib/catalogos/instancia.ts"));
    expect(t).toMatch(/import \{ api, suscribirEscrituras \} from "@\/lib\/api-client";/);
    expect(t).toMatch(/deps\.suscribirEscrituras\(\(metodo, url\) => cache\.invalidar\(catalogosInvalidadosPor\(metodo, url\)\)\)/);
    expect(t).toMatch(/enNavegador: typeof window !== "undefined"/);
    expect(t).toMatch(/export function vaciarCatalogos\(\): void/);
    expect(t).not.toMatch(/"use client"/);
  });

  it("la caché pura y la sesión no importan React, `api-client` ni Supabase", () => {
    for (const ruta of ["src/lib/catalogos/cache-catalogos.ts", "src/lib/catalogos/sesion.ts"]) {
      const t = sinComentarios(fuente(ruta));
      const importaciones = [...t.matchAll(/^import\s+(type\s+)?[^;]*from\s+"([^"]+)"/gm)];
      for (const [, soloTipos, origen] of importaciones) {
        expect(origen, ruta).not.toMatch(/^react|api-client|supabase/);
        // Solo tipos: nada de código de otros módulos en tiempo de ejecución.
        expect(soloTipos, `${ruta} importa código de ${origen}`).toBe("type ");
      }
    }
  });

  it("nada del módulo guarda fuera de la memoria (sin `localStorage`, `sessionStorage`, IndexedDB ni Cache API)", () => {
    const dir = path.join(RAIZ, "src/lib/catalogos");
    for (const nombre of readdirSync(dir)) {
      const t = sinComentarios(readFileSync(path.join(dir, nombre), "utf8"));
      expect(t, nombre).not.toMatch(/localStorage|sessionStorage|indexedDB|caches\.|document\.cookie/);
    }
  });
});
