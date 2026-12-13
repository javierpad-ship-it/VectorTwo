import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./direccion.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./direccion.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});
vi.mock("@/lib/tiendas/estado", async (original) => {
  const soporte = await import("./direccion.soporte");
  return { ...(await original<typeof import("@/lib/tiendas/estado")>()), hoyLima: () => soporte.relojDePrueba.hoy };
});

import { GET as bloqueos } from "@/app/api/direccion/bloqueos/route";
import { GET as estado } from "@/app/api/direccion/estado/route";
import { GET as opciones } from "@/app/api/direccion/opciones/route";
import { GET as tablero } from "@/app/api/direccion/tablero/route";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { leerMaestros } from "@/lib/direccion/contexto";
import { vaciarCachesExistentes } from "./rend1.caches";
import { congeladoEnProfundidad, huellaProfunda } from "./rend1.huella";
import { AHORA_DIRECCION, montarDireccion } from "./rend1.direccion";
import { conteo, grabar, type Grabada } from "./rend1.escenario";
import { estado as base } from "./proyeccion.fake-db";
import { pedir } from "./direccion.soporte";
import { AM_A, G_HOMBRE, L1_HU, M_URBANO, MARCA_X, P_EN_TRABAJO, P_MOSTRADA, P_SEGUIMIENTO, T01 } from "./direccion.fixture";

/**
 * REND 1 · P0 y P1 (§6.1) del tablero de dirección: `GET /api/direccion/{bloqueos,tablero,opciones,estado}` idénticas byte a byte a la 0.35.2, en
 * frío y en caliente, con los maestros y el Niño leídos de la base falsa (sin simular `leerMaestros` ni `leerNinoDeHoy`). `REND1_GRABAR=1` graba.
 */

const ARCHIVO = path.join(__dirname, "rend1.igualdad-direccion.golden.json");
const GRABAR = process.env.REND1_GRABAR === "1";

type Conteo = ReturnType<typeof conteo>;
export type GoldenDireccion = { respuestas: Record<string, Grabada>; antes: { porRuta: Record<string, Conteo>; maxEnVuelo: Record<string, number> } };

const PETICIONES: Record<string, () => Promise<Response>> = {
  "GET /api/direccion/opciones": () => opciones(),
  "GET /api/direccion/tablero": () => tablero(pedir("/tablero")),
  "GET /api/direccion/tablero?proyeccion=viva": () => tablero(pedir("/tablero", { proyeccion_id: P_EN_TRABAJO })),
  "GET /api/direccion/tablero?filtros": () => tablero(pedir("/tablero", { generos: G_HOMBRE, mundo_id: M_URBANO, linea_id: L1_HU, am: AM_A, marca: MARCA_X, tiendas: T01 })),
  "GET /api/direccion/tablero?comparar": () => tablero(pedir("/tablero", { proyeccion_id: P_MOSTRADA, comparar_id: P_SEGUIMIENTO })),
  "GET /api/direccion/bloqueos (viva)": () => bloqueos(pedir("/bloqueos", { proyeccion_id: P_EN_TRABAJO })),
  "GET /api/direccion/bloqueos (cerrada)": () => bloqueos(pedir("/bloqueos", { proyeccion_id: P_MOSTRADA })),
  "GET /api/direccion/estado?proyeccion_id=viva": () => estado(pedir("/estado", { proyeccion_id: P_EN_TRABAJO })),
  "GET /api/direccion/estado?para=compras": () => estado(pedir("/estado", { para: "compras" })),
};

beforeEach(() => {
  vaciarCachesExistentes();
  montarDireccion();
  vi.setSystemTime(AHORA_DIRECCION);
});
afterEach(() => {
  vi.useRealTimers();
});

describe.runIf(GRABAR)("P0 · grabar (código 0.35.2)", () => {
  it("graba respuestas, conteos y picos", async () => {
    const respuestas: Record<string, Grabada> = {};
    const porRuta: Record<string, Conteo> = {};
    const maxEnVuelo: Record<string, number> = {};
    for (const [nombre, llamar] of Object.entries(PETICIONES)) {
      vaciarCachesExistentes();
      montarDireccion();
      respuestas[nombre] = await grabar(await llamar());
      porRuta[nombre] = conteo();
      vaciarCachesExistentes();
      montarDireccion();
      base.demoraMs = 5;
      await llamar();
      maxEnVuelo[nombre] = base.maxEnVuelo;
      base.demoraMs = 0;
    }
    writeFileSync(ARCHIVO, `${JSON.stringify({ respuestas, antes: { porRuta, maxEnVuelo } }, null, 1)}\n`);
    expect(Object.keys(respuestas).length).toBeGreaterThan(0);
  }, 60_000);
});

const golden = (): GoldenDireccion => JSON.parse(readFileSync(ARCHIVO, "utf8")) as GoldenDireccion;

describe.skipIf(GRABAR)("P1 · igualdad byte a byte con la 0.35.2 (R7)", () => {
  it("cada respuesta, en frío y en caliente, es la de referencia", async () => {
    const g = golden();
    for (const [nombre, llamar] of Object.entries(PETICIONES)) {
      vaciarCachesExistentes();
      montarDireccion();
      expect(await grabar(await llamar()), `${nombre} (frío)`).toEqual(g.respuestas[nombre]);
      expect(await grabar(await llamar()), `${nombre} (caliente)`).toEqual(g.respuestas[nombre]);
    }
  }, 60_000);

  it("todas a la vez, dos veces, también", async () => {
    const g = golden();
    for (let vuelta = 0; vuelta < 2; vuelta++) {
      const r = await Promise.all(Object.entries(PETICIONES).map(async ([n, llamar]) => [n, await grabar(await llamar())] as const));
      for (const [n, x] of r) expect(x, `${n} (vuelta ${vuelta})`).toEqual(g.respuestas[n]);
    }
  }, 60_000);

  it("las respuestas importantes no son errores", () => {
    const g = golden();
    for (const n of ["GET /api/direccion/opciones", "GET /api/direccion/tablero", "GET /api/direccion/bloqueos (viva)", "GET /api/direccion/estado?proyeccion_id=viva"]) expect(g.respuestas[n]?.status, n).toBe(200);
  });
});

describe.skipIf(GRABAR)("P9 · concurrencia (R11): con 5 ms de demora, ningún GET de dirección sube su pico en vuelo en más de 3", () => {
  it("cada ruta sola", async () => {
    const antes = golden().antes.maxEnVuelo;
    for (const [nombre, llamar] of Object.entries(PETICIONES)) {
      vaciarCachesExistentes();
      montarDireccion();
      base.demoraMs = 5;
      expect((await llamar()).status, nombre).toBeLessThan(500);
      base.demoraMs = 0;
      expect(base.maxEnVuelo, nombre).toBeLessThanOrEqual(antes[nombre] + 3);
    }
  }, 60_000);
});

describe.skipIf(GRABAR)("P5 · congelado (R5): los maestros de dirección se sirven de la caché sin que nadie los toque", () => {
  it("opciones, tablero, bloqueos y estado leen el mismo valor congelado, y su huella (con los Map y Set) no cambia", async () => {
    const d = supabaseAdmin();
    const primero = await leerMaestros(d);
    expect(primero.respuesta).toBeNull();
    const valor = primero.data;
    expect(congeladoEnProfundidad(valor)).toBe(true);
    const antes = huellaProfunda(valor);
    for (let vuelta = 0; vuelta < 2; vuelta++) await Promise.all(Object.values(PETICIONES).map((llamar) => llamar()));
    const despues = await leerMaestros(d);
    expect(despues.data).toBe(valor);
    expect(huellaProfunda(despues.data)).toBe(antes);
    // Con `fresco`, un valor nuevo (no el de la caché) e igual.
    const fresco = await leerMaestros(d, { fresco: true });
    expect(fresco.data).not.toBe(valor);
    expect(huellaProfunda(fresco.data)).toBe(antes);
  }, 60_000);
});

