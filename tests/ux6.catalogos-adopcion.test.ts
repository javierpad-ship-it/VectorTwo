import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { api, notificarEscritura, suscribirEscrituras, suscribirRechazos } from "@/lib/api-client";
import { CATALOGOS, EDAD_MAXIMA_MS, FRESCURA_MS, type Entrada } from "@/lib/catalogos/cache-catalogos";
import { decidirMontaje, derivarEstadoCatalogo, faltaEntrada, type EntradaEstado } from "@/lib/catalogos/estado-catalogo";
import { useCatalogo } from "@/lib/catalogos/use-catalogo";
import { ProveedorCatalogos } from "@/lib/catalogos/contexto";
import { arbolAMostrar, useArbol } from "@/lib/arbol/use-arbol";
import { useAgrupacionesMarca, useMarcas, useTiendasDestino } from "@/lib/compras/use-compras";
import type { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import type { ArbolRespuesta } from "@/lib/arbol/tipos-api";
import type { AgrupacionMarcaFila, MarcaFila } from "@/lib/marcas/tipos-api";
import type { TiendaFila } from "@/lib/tiendas/tipos-api";
import { apiVentas } from "@/lib/ventas/cliente-api";
import { apiMapeos } from "@/app/(app)/planificacion/venta-stock/api-mapeos";

/**
 * R-10 de la ficha UX 6 (§6.1). T11: el aviso de escrituras sin importación circular, los dos clientes con `fetch` propio, el vaciado
 * al salir y el aislamiento del módulo de catálogos. T12: sin lecturas sueltas de las cinco URL fuera de `src/lib/catalogos/` (con las
 * excepciones y su motivo), `ProveedorCatalogos` en `AppShell`, `revalidarAlMontar` en Árbol y Catálogos, `alDia` en Registro y Flujo,
 * lo puro del gancho (`estado-catalogo.ts`) y las pruebas de tipos de los ganchos públicos.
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

  it("seguridad M2: un 401 o 403 de cualquier ruta y método avisa a los suscriptores de rechazos; otros errores y los `ok`, no", async () => {
    const rechazos: [number, string, string][] = [];
    const soltar = suscribirRechazos((st, m, u) => rechazos.push([st, m, u]));
    responder(403, { error: "No tienes permiso" });
    await expect(api.get("/api/compras/aprobadores")).rejects.toThrow();
    responder(401, { error: "Sin sesión" });
    await expect(api.post("/api/mesa/corridas", {})).rejects.toThrow();
    responder(404, { error: "No existe" });
    await expect(api.get("/api/compras/x")).rejects.toThrow();
    responder(500, {});
    await expect(api.get("/api/arbol")).rejects.toThrow();
    responder(200, { data: [] });
    await api.get("/api/arbol");
    soltar();
    responder(403, {});
    await expect(api.get("/api/arbol")).rejects.toThrow();
    expect(rechazos).toEqual([
      [403, "GET", "/api/compras/aprobadores"],
      [401, "POST", "/api/mesa/corridas"],
    ]);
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
  it("`BotonSalir` llama a `cerrarCatalogos()` (vacía y cierra, seguridad M1) antes de `signOut({ scope: \"local\" })` (SEG 1)", () => {
    const t = sinComentarios(fuente("src/components/layout/boton-salir.tsx"));
    expect(t).toMatch(/import \{ cerrarCatalogos \} from "@\/lib\/catalogos\/instancia";/);
    const vaciar = t.indexOf("cerrarCatalogos();");
    const salir = t.indexOf('.auth.signOut({ scope: "local" })');
    expect(vaciar).toBeGreaterThan(-1);
    expect(salir).toBeGreaterThan(vaciar);
  });

  it("`instancia.ts` une caché y `api-client` (una sola dirección), se suscribe a las escrituras y exporta `vaciarCatalogos`", () => {
    const t = sinComentarios(fuente("src/lib/catalogos/instancia.ts"));
    expect(t).toMatch(/import \{ api, suscribirEscrituras, suscribirRechazos \} from "@\/lib\/api-client";/);
    // Seguridad M2: cada 401/403 de `api-client` vacía la caché entera; la instancia de la app se suscribe.
    expect(t).toMatch(/deps\.suscribirRechazos\(\(\) => cache\.vaciar\(\)\)/);
    expect(t).toMatch(/^\s*suscribirRechazos,$/m);
    expect(t).toMatch(/export function cerrarCatalogos\(\): void/);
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

// ─── T12 · adopción del gancho ───

const URLS_CATALOGO = Object.values(CATALOGOS) as readonly string[];

/** Lecturas de las cinco URL exactas que se quedan fuera de la caché, cada una con su motivo. */
const EXCEPCIONES_LECTURA: readonly { archivo: string; url: string; motivo: string }[] = [
  {
    archivo: "src/app/(app)/maestros/intercompany/intercompany-panel.tsx",
    url: "/api/marcas",
    motivo: "Intercompany sigue con su `useColeccion(\"/api/marcas\")` (ficha §3.3.3 y §7).",
  },
  {
    archivo: "src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx",
    url: "/api/agrupaciones-marca",
    motivo: "Proyección no está en la tabla de adopción de §3.3.3 (§7: la proyección queda fuera de la caché); candidata a adoptar en otra tanda.",
  },
];

function archivosFuente(dir: string): string[] {
  const salida: string[] = [];
  for (const nombre of readdirSync(dir, { withFileTypes: true })) {
    const ruta = path.join(dir, nombre.name);
    if (nombre.isDirectory()) salida.push(...archivosFuente(ruta));
    else if (/\.(ts|tsx)$/.test(nombre.name)) salida.push(ruta);
  }
  return salida;
}

describe("R-10 · ninguna lectura suelta de las cinco URL fuera de `src/lib/catalogos/` (regla 5)", () => {
  const usos: { archivo: string; url: string; linea: string }[] = [];
  for (const absoluta of archivosFuente(path.join(RAIZ, "src"))) {
    const archivo = path.relative(RAIZ, absoluta).split(path.sep).join("/");
    if (archivo.startsWith("src/lib/catalogos/") || archivo.startsWith("src/app/api/")) continue;
    for (const linea of sinComentarios(readFileSync(absoluta, "utf8")).split("\n")) {
      for (const url of URLS_CATALOGO) {
        const literal = new RegExp(`["'\`]${url.replace(/[?]/g, "\\?")}["'\`]`);
        if (literal.test(linea)) usos.push({ archivo, url, linea: linea.trim() });
      }
    }
  }

  it("cada literal de las cinco URL fuera del módulo es una escritura o una excepción con motivo", () => {
    const sueltas = usos.filter((u) => !/api\.(post|put|patch|delete)\b/.test(u.linea) && !EXCEPCIONES_LECTURA.some((e) => e.archivo === u.archivo && e.url === u.url));
    expect(sueltas).toEqual([]);
  });

  it("las lecturas que cuentan son las de `useLectura(`, `useColeccion(` y `api.get(`: las excepciones existen y no sobran", () => {
    for (const e of EXCEPCIONES_LECTURA) {
      expect(e.motivo.length, e.archivo).toBeGreaterThan(20);
      const uso = usos.find((u) => u.archivo === e.archivo && u.url === e.url);
      expect(uso, `${e.archivo} ya no lee ${e.url}: quitar la excepción`).toBeDefined();
      expect(uso!.linea).toMatch(/useLectura|useColeccion|api\.get/);
    }
  });

  it("los ganchos adoptados leen por la caché (árbol, marcas, agrupaciones, tiendas, captura y Flujo)", () => {
    const arbol = sinComentarios(fuente("src/lib/arbol/use-arbol.ts"));
    expect(arbol).toContain('useCatalogo(incluirInactivos ? "arbol_inactivos" : "arbol", opciones)');
    const compras = sinComentarios(fuente("src/lib/compras/use-compras.ts"));
    expect(compras).toContain('return useCatalogo(activo ? "marcas" : null);');
    expect(compras).toContain('return useCatalogo(activo ? "agrupaciones_marca" : null);');
    expect(compras).toContain('return useCatalogo(activo ? "tiendas_destino" : null);');
    const captura = sinComentarios(fuente("src/components/compras/use-catalogo-captura.ts"));
    expect(captura).toContain('const arbol = useCatalogo(activo ? "arbol_inactivos" : null);');
    const flujo = sinComentarios(fuente("src/app/(app)/compras/flujo/flujo-panel.tsx"));
    expect(flujo).toContain("const agrupacionesCatalogo = useAgrupacionesMarca();");
    expect(flujo).not.toContain("useColeccion");
  });
});

describe("R-10 · proveedor, revalidación y `alDia`", () => {
  it("`AppShell` envuelve el menú y la columna de contenido con `ProveedorCatalogos` (perfil del layout)", () => {
    const t = sinComentarios(fuente("src/components/layout/app-shell.tsx"));
    expect(t).toContain('import { ProveedorCatalogos } from "@/lib/catalogos/contexto";');
    const abre = t.indexOf("<ProveedorCatalogos perfil={perfil}>");
    const cierra = t.indexOf("</ProveedorCatalogos>");
    expect(abre).toBeGreaterThan(-1);
    for (const parte of ["<Sidebar", "<main"]) {
      expect(t.indexOf(parte), parte).toBeGreaterThan(abre);
      expect(t.indexOf(parte), parte).toBeLessThan(cierra);
    }
  });

  it("la vigilancia de `onAuthStateChange` la hace la instancia (una sola suscripción); el proveedor solo da el dueño", () => {
    const instancia = sinComentarios(fuente("src/lib/catalogos/instancia.ts"));
    expect(instancia).toMatch(/vigilarSesion\(deps\.auth\(\)/);
    expect(instancia).toContain("auth: () => supabaseBrowser().auth");
    const contexto = sinComentarios(fuente("src/lib/catalogos/contexto.tsx"));
    expect(contexto).toMatch(/^"use client";/);
    expect(contexto).not.toContain("onAuthStateChange");
    expect(contexto).toContain("useMemo<Dueno>(() => ({ perfilId: perfil.id, rol: perfil.rol }), [perfil.id, perfil.rol])");
  });

  it("el gancho lee con `useSyncExternalStore` sobre `instantanea`, decide la edad al montar y borra ante 401 o 403", () => {
    const t = sinComentarios(fuente("src/lib/catalogos/use-catalogo.ts"));
    expect(t).toMatch(/^"use client";/);
    expect(t).toContain("useSyncExternalStore(cacheCatalogos.suscribir, instantanea, sinInstantanea)");
    expect(t).toContain("decidirMontaje(llave, entrada, reloj())");
    expect(t).toMatch(/e instanceof ErrorApi && \(e\.status === 401 \|\| e\.status === 403\)/);
    expect(t).toContain("cacheCatalogos.borrar(dueno, clave)");
    expect(t).toContain("visible: explicita || sinPermiso, sinPermiso });");
    expect(t).toContain("const rechazada = fallo !== null && fallo.llave === llave && fallo.sinPermiso === true;");
    expect(t).toContain("const falta = faltaEntrada(dueno !== null, clave !== null, entrada, rechazada);");
    expect(t).toContain("void pedir(revalidarAlMontar || vieja, false);");
    expect(t).toMatch(/if \(!falta \|\| cacheCatalogos\.dueno\(\) === null\) return;\s*void pedir\(false, false\);/);
  });

  it("solo Árbol y Catálogos pasan `revalidarAlMontar: true`", () => {
    expect(sinComentarios(fuente("src/app/(app)/maestros/arbol/arbol-panel.tsx"))).toContain("useArbol(mostrarInactivos, { revalidarAlMontar: true })");
    expect(sinComentarios(fuente("src/app/(app)/maestros/arbol/catalogos/catalogos-panel.tsx"))).toContain("useArbol(true, { revalidarAlMontar: true })");
    const conRevalidar = archivosFuente(path.join(RAIZ, "src/app")).filter((f) => sinComentarios(readFileSync(f, "utf8")).includes("revalidarAlMontar: true"));
    expect(conRevalidar.map((f) => path.basename(f)).sort()).toEqual(["arbol-panel.tsx", "catalogos-panel.tsx"]);
  });

  it("Registro y Flujo solo quitan una línea de la URL con un árbol `alDia`", () => {
    const registro = sinComentarios(fuente("src/app/(app)/compras/registro/registro-panel.tsx"));
    expect(registro).toMatch(/enLista && catalogo !== null && arbol\.alDia && !arbol\.cargando && arbol\.error === null/);
    const flujo = sinComentarios(fuente("src/app/(app)/compras/flujo/flujo-panel.tsx"));
    expect(flujo).toContain("resolverUrlFlujo((k) => search.get(k), arbol.alDia ? catalogo : null,");
  });
});

// ─── Lo puro del gancho ───

const AHORA = 10_000_000;
const ARBOL = { generos: [], resumen: {} } as unknown as ArbolRespuesta;
const ARBOL_NUEVO = { generos: [], resumen: { nuevo: true } } as unknown as ArbolRespuesta;
const entrada = (edadMs: number, vencida = false, datos: ArbolRespuesta = ARBOL): Entrada<"arbol"> => ({ datos, leidoEn: AHORA - edadMs, version: 1, vencida });
const LLAVE = "p-a|planner|arbol";

function estado(cambios: Partial<EntradaEstado<"arbol">> & { montajeCon?: Entrada<"arbol"> | undefined }): EntradaEstado<"arbol"> {
  const { montajeCon, ...resto } = cambios;
  const e = "entrada" in cambios ? cambios.entrada : undefined;
  return {
    llave: LLAVE,
    entrada: e,
    montaje: decidirMontaje(LLAVE, "montajeCon" in cambios ? montajeCon : e, AHORA),
    resuelto: null,
    fallo: null,
    terminado: null,
    enCurso: 0,
    recargas: 0,
    ...resto,
  };
}

describe("R-10 · `decidirMontaje` (edad al montar, una sola vez)", () => {
  it("sin entrada no hay nada que decidir; fresca: se usa y está al día; entre 2 y 30 min: se usa pero no al día; pasada la máxima: se ignora", () => {
    expect(decidirMontaje(LLAVE, undefined, AHORA)).toEqual({ llave: LLAVE, inicial: undefined, inicialFresca: false, ignorar: null });
    const fresca = entrada(FRESCURA_MS - 1);
    expect(decidirMontaje(LLAVE, fresca, AHORA)).toMatchObject({ inicial: fresca, inicialFresca: true, ignorar: null });
    expect(decidirMontaje(LLAVE, entrada(10 * 60 * 1000), AHORA)).toMatchObject({ inicialFresca: false, ignorar: null });
    const vieja = entrada(EDAD_MAXIMA_MS + 1);
    expect(decidirMontaje(LLAVE, vieja, AHORA).ignorar).toBe(vieja);
    expect(decidirMontaje(LLAVE, entrada(10, true), AHORA).inicialFresca).toBe(false);
  });
});

describe("R-10 · `derivarEstadoCatalogo`", () => {
  it("sin clave: nada", () => {
    expect(derivarEstadoCatalogo({ ...estado({}), llave: null })).toEqual({ datos: null, cargando: false, actualizando: false, alDia: false, error: null, codigo: null });
  });

  it("al montar sin nada guardado: cargando hasta que termina la primera lectura", () => {
    expect(derivarEstadoCatalogo(estado({}))).toMatchObject({ datos: null, cargando: true, alDia: false, actualizando: false });
    expect(derivarEstadoCatalogo(estado({ enCurso: 1 }))).toMatchObject({ cargando: true });
  });

  it("volver a una pantalla con lo guardado fresco: datos al primer pintado, sin cargar y al día", () => {
    expect(derivarEstadoCatalogo(estado({ entrada: entrada(30_000) }))).toEqual({ datos: ARBOL, cargando: false, actualizando: false, alDia: true, error: null, codigo: null });
  });

  it("guardado fuera de su frescura: se muestra mientras relee (actualizando, no al día); al llegar lo nuevo, al día", () => {
    const vieja = entrada(10 * 60 * 1000);
    expect(derivarEstadoCatalogo(estado({ entrada: vieja, enCurso: 1 }))).toMatchObject({ datos: ARBOL, cargando: false, actualizando: true, alDia: false });
    const nueva = { ...entrada(0, false, ARBOL_NUEVO) };
    expect(derivarEstadoCatalogo(estado({ entrada: nueva, montajeCon: vieja, resuelto: { llave: LLAVE, datos: ARBOL_NUEVO }, terminado: LLAVE }))).toMatchObject({ datos: ARBOL_NUEVO, alDia: true, actualizando: false });
  });

  it("una escritura en la pestaña lo deja vencido: no al día hasta releer", () => {
    const fresca = entrada(1000);
    expect(derivarEstadoCatalogo(estado({ entrada: { ...fresca, vencida: true }, montajeCon: fresca }))).toMatchObject({ datos: ARBOL, alDia: false });
  });

  it("pasada la edad máxima no se muestra: cargando hasta la lectura nueva", () => {
    const vieja = entrada(EDAD_MAXIMA_MS + 60_000);
    expect(derivarEstadoCatalogo(estado({ entrada: vieja, enCurso: 1 }))).toMatchObject({ datos: null, cargando: true, alDia: false });
    const nueva = entrada(0, false, ARBOL_NUEVO);
    expect(derivarEstadoCatalogo(estado({ entrada: nueva, montajeCon: vieja, terminado: LLAVE }))).toMatchObject({ datos: ARBOL_NUEVO, cargando: false, alDia: true });
  });

  it("sin caché (fuera del proveedor o generación vieja): usa el valor resuelto de su lectura, al día", () => {
    expect(derivarEstadoCatalogo(estado({ resuelto: { llave: LLAVE, datos: ARBOL }, terminado: LLAVE }))).toMatchObject({ datos: ARBOL, cargando: false, alDia: true });
    // El valor de otra clave (interruptor de inactivos) no se muestra: cargando hasta tener la de esta.
    expect(derivarEstadoCatalogo(estado({ resuelto: { llave: "p-a|planner|arbol_inactivos", datos: ARBOL }, terminado: "p-a|planner|arbol_inactivos" }))).toMatchObject({ datos: null, cargando: true });
  });

  it("errores: sin datos se ven; con datos, la relectura en segundo plano que falla no; `recargar()` y 401/403 sí", () => {
    const fallo = (visible: boolean) => ({ llave: LLAVE, mensaje: "No se pudo leer el árbol", codigo: "x", visible });
    expect(derivarEstadoCatalogo(estado({ fallo: fallo(false), terminado: LLAVE }))).toMatchObject({ datos: null, cargando: false, error: "No se pudo leer el árbol", codigo: "x" });
    expect(derivarEstadoCatalogo(estado({ entrada: entrada(1000), fallo: fallo(false), terminado: LLAVE }))).toMatchObject({ datos: ARBOL, error: null, codigo: null });
    expect(derivarEstadoCatalogo(estado({ entrada: entrada(1000), fallo: fallo(true), terminado: LLAVE }))).toMatchObject({ datos: ARBOL, error: "No se pudo leer el árbol" });
    expect(derivarEstadoCatalogo(estado({ fallo: { ...fallo(true), llave: "otra" }, terminado: LLAVE }))).toMatchObject({ error: null });
  });

  it("`recargar()` en curso pone `cargando` aunque haya datos (es lo que pinta «Actualizando…» el Árbol); la relectura de fondo, no", () => {
    expect(derivarEstadoCatalogo(estado({ entrada: entrada(1000), enCurso: 1, recargas: 1 }))).toMatchObject({ cargando: true, actualizando: true });
    expect(derivarEstadoCatalogo(estado({ entrada: entrada(1000), enCurso: 1 }))).toMatchObject({ cargando: false, actualizando: true });
  });

  it("`faltaEntrada`: solo dentro del proveedor y con clave, si no hay entrada o está vencida", () => {
    expect(faltaEntrada(true, true, undefined)).toBe(true);
    expect(faltaEntrada(true, true, { vencida: true })).toBe(true);
    expect(faltaEntrada(true, true, { vencida: false })).toBe(false);
    expect(faltaEntrada(false, true, undefined)).toBe(false);
    expect(faltaEntrada(true, false, undefined)).toBe(false);
    // QA H3: tras un 401/403 de esa llave no se vuelve a pedir.
    expect(faltaEntrada(true, true, undefined, true)).toBe(false);
    expect(faltaEntrada(true, true, { vencida: true }, true)).toBe(false);
  });
});

describe("R-10 · el gancho en el servidor (sin guardar ni pedir)", () => {
  function Sonda({ clave }: { clave: "marcas" | null }) {
    const c = useCatalogo(clave);
    return createElement("pre", null, JSON.stringify({ datos: c.datos, cargando: c.cargando, alDia: c.alDia, error: c.error }));
  }
  const leer = (h: string) => JSON.parse(h.replace(/^<pre>|<\/pre>$/g, "").replace(/&quot;/g, '"'));

  it("sin clave no lee nada; con clave, el HTML del servidor sale «cargando» y sin datos, dentro y fuera del proveedor", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(leer(renderToStaticMarkup(createElement(Sonda, { clave: null })))).toEqual({ datos: null, cargando: false, alDia: false, error: null });
    expect(leer(renderToStaticMarkup(createElement(Sonda, { clave: "marcas" })))).toEqual({ datos: null, cargando: true, alDia: false, error: null });
    const dentro = renderToStaticMarkup(createElement(ProveedorCatalogos as (p: { perfil: { id: string; rol: "planner" } }) => ReactNode, { perfil: { id: "p-a", rol: "planner" } }, createElement(Sonda, { clave: "marcas" })));
    expect(leer(dentro)).toEqual({ datos: null, cargando: true, alDia: false, error: null });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("QA H1 · `useArbol` conserva el último árbol al cambiar de clave (alternar «Mostrar inactivos»)", () => {
  const DUENO = "p-a|planner";
  it("mientras se lee la clave nueva sin datos, el último árbol del mismo dueño (con `cargando`, que pinta «Actualizando…»)", () => {
    expect(arbolAMostrar({ datos: ARBOL_NUEVO, cargando: false }, { dueno: DUENO, arbol: ARBOL }, DUENO)).toBe(ARBOL_NUEVO);
    expect(arbolAMostrar({ datos: null, cargando: true }, { dueno: DUENO, arbol: ARBOL }, DUENO)).toBe(ARBOL);
    expect(arbolAMostrar({ datos: null, cargando: true }, null, DUENO)).toBeNull();
  });

  it("nunca el de otro dueño (perfil o rol), ni tras un error o sin lectura en curso", () => {
    expect(arbolAMostrar({ datos: null, cargando: true }, { dueno: DUENO, arbol: ARBOL }, "p-b|planner")).toBeNull();
    expect(arbolAMostrar({ datos: null, cargando: true }, { dueno: DUENO, arbol: ARBOL }, "p-a|comprador")).toBeNull();
    expect(arbolAMostrar({ datos: null, cargando: false }, { dueno: DUENO, arbol: ARBOL }, DUENO)).toBeNull();
  });

  it("estática: estado derivado (sin efecto), con el dueño en el previo", () => {
    const t = sinComentarios(fuente("src/lib/arbol/use-arbol.ts"));
    expect(t).toContain("if (c.datos !== null && (previo === null || previo.arbol !== c.datos || previo.dueno !== duenoClave)) {");
    expect(t).toContain("const arbol = arbolAMostrar(c, previo, duenoClave);");
    expect(t).not.toContain("useEffect");
  });
});

// ─── Tipos (regla 9): `tsc --noEmit` revisa estas funciones, que nunca se ejecutan ───

export function usePruebasDeTipos() {
  // @ts-expect-error: solo las cinco claves de la lista cerrada.
  useCatalogo("proveedores");
  expectTypeOf(useCatalogo("marcas").datos).toEqualTypeOf<MarcaFila[] | null>();
  expectTypeOf(useCatalogo("tiendas_destino").datos).toEqualTypeOf<TiendaFila[] | null>();
  expectTypeOf(useCatalogo(null as "arbol" | null).datos).toEqualTypeOf<ArbolRespuesta | null>();

  // `useArbol` sigue devolviendo `arbol`, `cargando`, `error`, `setError` y `recargar` con sus tipos (I5).
  const arbol = useArbol(false);
  expectTypeOf(arbol.arbol).toEqualTypeOf<ArbolRespuesta | null>();
  expectTypeOf(arbol.cargando).toEqualTypeOf<boolean>();
  expectTypeOf(arbol.error).toEqualTypeOf<string | null>();
  expectTypeOf(arbol.setError).toBeCallableWith(null);
  expectTypeOf(arbol.setError).toBeCallableWith("mensaje");
  expectTypeOf(arbol.recargar).returns.toEqualTypeOf<Promise<void>>();
  expectTypeOf(arbol.alDia).toEqualTypeOf<boolean>();
  expectTypeOf(useArbol).toBeCallableWith(true, { revalidarAlMontar: true });

  // Los de Compras conservan la forma de `useLectura` (más `actualizando` y `alDia`).
  expectTypeOf(useMarcas()).toExtend<ReturnType<typeof useLectura<MarcaFila[]>>>();
  expectTypeOf(useAgrupacionesMarca(false)).toExtend<ReturnType<typeof useLectura<AgrupacionMarcaFila[]>>>();
  expectTypeOf(useTiendasDestino()).toExtend<ReturnType<typeof useLectura<TiendaFila[]>>>();
  expectTypeOf(useMarcas().datos).toEqualTypeOf<MarcaFila[] | null>();
}

describe("R-10 · pruebas de tipos", () => {
  it("existen (las revisa `tsc --noEmit`)", () => {
    expect(typeof usePruebasDeTipos).toBe("function");
  });
});
