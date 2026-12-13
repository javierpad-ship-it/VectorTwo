import { writeFileSync } from "node:fs";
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

import { vaciarCachesExistentes } from "./rend1.caches";
import { base, conteo, get, grabar, montarRend1, AHORA, type Grabada } from "./rend1.escenario";
import { ARCHIVO_PROYECCION as ARCHIVO, GRUPOS, PETICIONES, ROLES_MARCAS, goldenProyeccion as golden, pedir, rondas, rutaMarcas as marcas, type Conteo, type GoldenProyeccion } from "./rend1.peticiones";

const GRABAR = process.env.REND1_GRABAR === "1";

/**
 * REND 1 · P0 y P1 (§6.1): las respuestas de §3 (Proyección, Seguimiento, marcas y árbol) son idénticas byte a byte a las de la 0.35.2, en frío y
 * en caliente, con el reloj fijo. `REND1_GRABAR=1` las graba con el código de la 0.35.2 (junto con el conteo de llamadas y el pico de consultas en
 * vuelo «antes»); sin la variable, compara. Sintético.
 */

beforeEach(() => {
  vaciarCachesExistentes();
  montarRend1("planner");
  vi.setSystemTime(AHORA);
});
afterEach(() => {
  vi.useRealTimers();
});


describe.runIf(GRABAR)("P0 · grabar las respuestas de referencia (código 0.35.2)", () => {
  it("graba respuestas, conteos y picos", async () => {
    const respuestas: Record<string, Grabada> = {};
    const porRuta: Record<string, Conteo> = {};
    for (const nombre of Object.keys(PETICIONES)) {
      vaciarCachesExistentes();
      montarRend1("planner");
      respuestas[nombre] = await grabar(await pedir(nombre));
      porRuta[nombre] = conteo();
    }
    for (const rol of ROLES_MARCAS) {
      vaciarCachesExistentes();
      montarRend1(rol);
      respuestas[`GET /api/marcas (${rol})`] = await grabar(await marcas(get("/api/marcas")));
    }
    const grupos: GoldenProyeccion["antes"]["grupos"] = {};
    for (const [g, nombres] of Object.entries(GRUPOS)) {
      vaciarCachesExistentes();
      montarRend1("planner");
      await Promise.all(nombres.map(pedir));
      const frio = conteo();
      base.registro = [];
      await Promise.all(nombres.map(pedir));
      const caliente = conteo();
      vaciarCachesExistentes();
      montarRend1("planner");
      grupos[g] = { frio, caliente, rondasFrio: await rondas(nombres) };
    }
    const maxEnVuelo: Record<string, number> = {};
    for (const nombre of Object.keys(PETICIONES)) {
      vaciarCachesExistentes();
      montarRend1("planner");
      base.demoraMs = 5;
      await pedir(nombre);
      maxEnVuelo[nombre] = base.maxEnVuelo;
      base.demoraMs = 0;
    }
    writeFileSync(ARCHIVO, `${JSON.stringify({ respuestas, antes: { porRuta, grupos, maxEnVuelo } }, null, 1)}\n`);
    expect(Object.keys(respuestas).length).toBeGreaterThan(0);
  }, 120_000);
});

describe.skipIf(GRABAR)("P1 · igualdad byte a byte con la 0.35.2 (R7)", () => {
  it("cada respuesta, en frío y en caliente, es la de referencia", async () => {
    const g = golden();
    for (const nombre of Object.keys(PETICIONES)) {
      vaciarCachesExistentes();
      montarRend1("planner");
      const frio = await grabar(await pedir(nombre));
      expect(frio, `${nombre} (frío)`).toEqual(g.respuestas[nombre]);
      const caliente = await grabar(await pedir(nombre));
      expect(caliente, `${nombre} (caliente)`).toEqual(g.respuestas[nombre]);
    }
  }, 120_000);

  it("las peticiones de cada pantalla a la vez, en frío y en caliente, también", async () => {
    const g = golden();
    for (const nombres of Object.values(GRUPOS)) {
      vaciarCachesExistentes();
      montarRend1("planner");
      for (let vuelta = 0; vuelta < 2; vuelta++) {
        const r = await Promise.all(nombres.map(async (n) => [n, await grabar(await pedir(n))] as const));
        for (const [n, x] of r) if (g.respuestas[n]) expect(x, `${n} (vuelta ${vuelta})`).toEqual(g.respuestas[n]);
      }
    }
  }, 120_000);

  it("las respuestas importantes no son errores (el escenario sirve para comparar)", () => {
    const g = golden();
    for (const nombre of ["GET /api/proyeccion", "GET /api/proyeccion/viva", "GET /proyecciones/[viva]", "GET /lineas", "GET /lineas?linea=polos", "GET /lineas?linea=camisas", "GET /matriz", "GET /mensual", "GET /api/seguimiento?referencia=ref", "GET /api/seguimiento/detalle", "GET /api/marcas", "GET /api/marcas/gml-especial", "GET /api/arbol"]) {
      expect(g.respuestas[nombre]?.status, nombre).toBe(200);
    }
  });
});

