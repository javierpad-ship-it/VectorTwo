import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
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

import { conEpocaMaestros, epocaMaestros, RUTAS_QUE_INVALIDAN, tieneEpoca } from "@/lib/api/epoca-maestros";
import { PATCH as editarGenero } from "@/app/api/generos/[id]/route";
import { GET as listarMarcas, POST as crearMarca } from "@/app/api/marcas/route";
import { POST as publicar } from "@/app/api/ventas/cargas/[id]/publicar/route";
import { GET as leerFactoresRuta, PUT as guardarFactoresRuta } from "@/app/api/proyeccion/factores/route";
import { PUT as decidirFila } from "@/app/api/proyeccion/proyecciones/[id]/filas/[filaId]/anios/[anio]/route";
import { vaciarCachesExistentes } from "./rend1.caches";
import { AHORA, VIVA, base, ctxId, estadoRol, get, montarRend1 } from "./rend1.escenario";
import { sembrar } from "./proyeccion.fake-db";
import { PETICIONES } from "./rend1.peticiones";
import { ALFA, GEN_H, POLOS } from "./seguimiento.fixture";

/**
 * REND 1 · P3 (R1, R10): toda escritura de los maestros por una ruta de §2.4 sube la época, y la siguiente lectura ya trae el dato nuevo; un 401 o
 * un 403 no la sube. (a) estática: cada exportación de escritura de cada ruta de `RUTAS_QUE_INVALIDAN` es un envoltorio `conEpocaMaestros` (por
 * su marca); (b) handlers representativos; (c) una decisión sobre una fila de la proyección se ve en el siguiente `/lineas` (por la revisión).
 */

type Json = { data?: unknown; error?: string };
const RAIZ_API = path.join(__dirname, "..", "src", "app", "api");
const ESCRITURAS = ["POST", "PATCH", "PUT", "DELETE"] as const;

const enviar = (metodo: string, ruta: string, cuerpo: unknown) =>
  new NextRequest(`http://localhost${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const cuerpoDe = async (r: Response) => (await r.json()) as Json;

/** Los `route.ts` (relativos a `src/app/api/`) que cubre un prefijo de `RUTAS_QUE_INVALIDAN` (`x/**` = `x` y todo lo que cuelga de él). */
function rutasCubiertas(): string[] {
  const todas: string[] = [];
  const recorrer = (d: string) => {
    for (const n of readdirSync(d).sort()) {
      const p = path.join(d, n);
      if (statSync(p).isDirectory()) recorrer(p);
      else if (n === "route.ts") todas.push(path.relative(RAIZ_API, d).split(path.sep).join("/"));
    }
  };
  recorrer(RAIZ_API);
  return todas.filter((r) => RUTAS_QUE_INVALIDAN.some((x) => (x.endsWith("/**") ? r === x.slice(0, -3) || r.startsWith(x.slice(0, -2)) : r === x)));
}

beforeEach(() => {
  vaciarCachesExistentes();
  montarRend1("planner");
  vi.setSystemTime(AHORA);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("P3a · cada exportación de escritura de las rutas de §2.4 va envuelta en `conEpocaMaestros` (R10)", () => {
  it("se importa cada route.ts y se mira la marca de cada POST, PATCH, PUT y DELETE", async () => {
    const rutas = rutasCubiertas();
    // Cada prefijo de la lista existe (no hay entradas muertas).
    for (const x of RUTAS_QUE_INVALIDAN) {
      const base = x.endsWith("/**") ? x.slice(0, -3) : x;
      expect(
        rutas.some((r) => r === base || r.startsWith(`${base}/`)),
        x
      ).toBe(true);
    }
    let escrituras = 0;
    for (const r of rutas) {
      const modulo = (await import(path.join(RAIZ_API, r, "route.ts"))) as Record<string, unknown>;
      for (const metodo of ESCRITURAS) {
        if (!(metodo in modulo)) continue;
        escrituras += 1;
        expect(tieneEpoca(modulo[metodo]), `${r} ${metodo}`).toBe(true);
      }
      // Las lecturas no se envuelven.
      if ("GET" in modulo) expect(tieneEpoca(modulo.GET), `${r} GET`).toBe(false);
    }
    expect(escrituras).toBeGreaterThan(50);
  }, 60_000);

  it("el envoltorio sube la época al terminar, salvo con 401 o 403; si el handler lanza, la sube igual", async () => {
    const con = (status: number) => conEpocaMaestros(async () => NextResponse.json({}, { status }));
    for (const [status, sube] of [
      [200, true],
      [201, true],
      [400, true],
      [404, true],
      [409, true],
      [500, true],
      [401, false],
      [403, false],
    ] as const) {
      const antes = epocaMaestros();
      await con(status)();
      expect(epocaMaestros() - antes, String(status)).toBe(sube ? 1 : 0);
    }
    const antes = epocaMaestros();
    await expect(
      conEpocaMaestros(async () => {
        throw new Error("se cayó");
      })()
    ).rejects.toThrow("se cayó");
    expect(epocaMaestros()).toBe(antes + 1);
  });
});

describe("P3b · escribir y después leer da el dato nuevo; un 403 no sube la época (R1)", () => {
  it("PATCH /api/generos/[id] (el guard va dentro de `editarEnCatalogo`): «Por línea» muestra el nombre nuevo", async () => {
    const lineas = PETICIONES["GET /lineas"];
    expect(JSON.stringify(await cuerpoDe(await lineas()))).toContain('"HOMBRE"');
    // El planner no edita géneros (requireAdmin): 403 y la época no se mueve.
    const antes = epocaMaestros();
    expect((await editarGenero(enviar("PATCH", `/api/generos/${GEN_H}`, { nombre: "CABALLERO" }), ctxId(GEN_H))).status).toBe(403);
    expect(epocaMaestros()).toBe(antes);
    estadoRol.rol = "admin";
    const r = await editarGenero(enviar("PATCH", `/api/generos/${GEN_H}`, { nombre: "CABALLERO" }), ctxId(GEN_H));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(epocaMaestros()).toBe(antes + 1);
    const despues = JSON.stringify(await cuerpoDe(await lineas()));
    expect(despues).toContain('"CABALLERO"');
    expect(despues).not.toContain('"HOMBRE"');
  });

  it("POST /api/marcas: la lista de marcas (cacheada) trae la nueva; el comprador recibe 403 y no mueve la época", async () => {
    // Con las inactivas: la base falsa no pone los valores por defecto de las columnas (`activo`).
    const ids = async () => ((await cuerpoDe(await listarMarcas(get("/api/marcas", { incluir_inactivos: "1" })))).data as { id: string }[]).map((m) => m.id);
    const antesIds = await ids();
    estadoRol.rol = "comprador";
    const antes = epocaMaestros();
    expect((await crearMarca(enviar("POST", "/api/marcas", { nombre: "MARCA NUEVA REND", agrupacion_marca_id: ALFA }))).status).toBe(403);
    expect(epocaMaestros()).toBe(antes);
    estadoRol.rol = "planner";
    const r = await crearMarca(enviar("POST", "/api/marcas", { nombre: "MARCA NUEVA REND", agrupacion_marca_id: ALFA }));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const nueva = ((await cuerpoDe(r)).data as { id: string }).id;
    expect(antesIds).not.toContain(nueva);
    expect(await ids()).toContain(nueva);
  });

  it("POST /api/ventas/cargas/[id]/publicar: el mes publicado aparece en el estado de Proyección", async () => {
    const meses = async () => ((await cuerpoDe(await PETICIONES["GET /api/proyeccion"]())).data as { datos: { meses_publicados: string[] } }).datos.meses_publicados;
    expect(await meses()).not.toContain("2026-12");
    const id = "c0000000-0000-4000-8000-000000002612";
    (base.tablas.cargas_venta_stock ??= []).push({ id, periodo: "2026-12-01", estado: "en_curso" });
    // Sigue sirviéndose lo guardado: la carga en curso no cuenta.
    expect(await meses()).not.toContain("2026-12");
    const esperado = { filas: 1, unidades: 1, venta_soles: 1, costo_vendido: 1, stock_unidades: 1, stock_valorizado: 1 };
    estadoRol.rol = "comprador";
    const antes = epocaMaestros();
    expect((await publicar(enviar("POST", `/api/ventas/cargas/${id}/publicar`, { esperado }), ctxId(id))).status).toBe(403);
    expect(epocaMaestros()).toBe(antes);
    estadoRol.rol = "planner";
    const r = await publicar(enviar("POST", `/api/ventas/cargas/${id}/publicar`, { esperado }), ctxId(id));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(await meses()).toContain("2026-12");
  });

  it("PUT /api/proyeccion/factores: el factor aplicado nuevo sale en el estado de Proyección (cacheado) y en GET factores (fresco)", async () => {
    // Un año atípico con meses publicados (las cargas del escenario empiezan en 2025) y su factor.
    sembrar("periodos_atipicos", [{ id: "45000000-0000-4000-8000-000000000025", desde: "2025-03-01", hasta: "2025-08-01", alcance: "temporadas", temporadas: ["invierno"], motivo: "nino", descripcion: "Niño 2025", activo: true }]);
    sembrar("factores_volumen_atipico", [{ anio: 2025, temporada: "invierno", ratio_calculado: 0.8, ratio_aplicado: 0.8, huella_cargas: "x", huella_composicion: "y", calculado_at: "2026-10-01T15:00:00.000Z" }]);
    const aplicado = async () =>
      ((await cuerpoDe(await PETICIONES["GET /api/proyeccion"]())).data as { factores: { anio: number; temporada: string; ratio_aplicado: number | null }[] }).factores.find(
        (f) => f.anio === 2025 && f.temporada === "invierno"
      )?.ratio_aplicado;
    expect(await aplicado()).toBe(0.8);
    estadoRol.rol = "comprador";
    const antes = epocaMaestros();
    expect((await guardarFactoresRuta(enviar("PUT", "/api/proyeccion/factores", { factores: [{ anio: 2025, temporada: "invierno", ratio_aplicado: 0.9 }] }))).status).toBe(403);
    expect(epocaMaestros()).toBe(antes);
    estadoRol.rol = "planner";
    const r = await guardarFactoresRuta(enviar("PUT", "/api/proyeccion/factores", { factores: [{ anio: 2025, temporada: "invierno", ratio_aplicado: 0.9 }] }));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(await aplicado()).toBe(0.9);
    const fresco = (await cuerpoDe(await leerFactoresRuta())).data as { anio: number; temporada: string; ratio_aplicado: number | null }[];
    expect(fresco.find((f) => f.anio === 2025 && f.temporada === "invierno")?.ratio_aplicado).toBe(0.9);
  });
});

describe("P3c · una decisión sobre una fila de la proyección se ve en el siguiente `/lineas` (la revisión la sube el trigger)", () => {
  it("PUT …/filas/[filaId]/anios/[anio]", async () => {
    const fila = (base.tablas.proyeccion_filas ?? []).find((f) => f.proyeccion_id === VIVA && f.tienda_id === null && f.gml_id === POLOS && f.activo);
    if (!fila) throw new Error("sin fila");
    const filaId = String(fila.id);
    const decidido = (cuerpo: Json) => {
      const filas = (cuerpo.data as { filas: { id: string; anios: { anio: number; decidido: number | null }[] }[] }).filas;
      return filas.find((f) => f.id === filaId)?.anios.find((a) => a.anio === 2027)?.decidido;
    };
    const lineas = PETICIONES["GET /lineas?linea=polos"];
    const antes = decidido(await cuerpoDe(await lineas()));
    expect(antes).not.toBe(4321);
    // Una segunda lectura sale de la caché de filas.
    expect(decidido(await cuerpoDe(await lineas()))).toBe(antes);
    const r = await decidirFila(enviar("PUT", "/x", { decidido: 4321, origen: "manual" }), { params: Promise.resolve({ id: VIVA, filaId, anio: "2027" }) } as never);
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(decidido(await cuerpoDe(await lineas()))).toBe(4321);
  });
});
