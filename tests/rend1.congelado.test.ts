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
import { leerMaestros } from "@/lib/direccion/contexto";
import { catalogoCacheado, contextoLectura, estadoGmlCacheado } from "@/lib/proyeccion/cache-contexto";
import { filasLigerasCacheadas } from "@/lib/proyeccion/cache-filas";
import { proyeccionOr404 } from "@/lib/proyeccion/servicio-base";
import { vaciarCachesExistentes } from "./rend1.caches";
import { AHORA, HOY, VIVA, montarRend1 } from "./rend1.escenario";
import { congeladoEnProfundidad, huellaProfunda } from "./rend1.huella";
import { EXTRA, PETICIONES } from "./rend1.peticiones";

/**
 * REND 1 · P5 (R5): lo cacheado es inmutable. Se llenan las cachés (contexto, catálogo, estado GML, filas y maestros de dirección), se sirven todas
 * las rutas de §3 de este escenario (Proyección, Seguimiento, marcas y árbol) dos veces y la huella de cada valor guardado —con lo que hay dentro de
 * sus `Map` y `Set`— es la misma antes y después; además, todo está congelado en profundidad. Sintético.
 */

beforeEach(() => {
  vaciarCachesExistentes();
  montarRend1("planner");
  vi.setSystemTime(AHORA);
});
afterEach(() => {
  vi.useRealTimers();
});

async function guardados() {
  const d = supabaseAdmin();
  const p = await proyeccionOr404(d, VIVA);
  if (p.respuesta) throw new Error("sin viva");
  const [ctx, cat, gml, filas, maestros] = await Promise.all([contextoLectura(d, HOY), catalogoCacheado(d), estadoGmlCacheado(d), filasLigerasCacheadas(d, p.data), leerMaestros(d)]);
  return { ctx: ctx.data, cat: cat.data, gml: gml.error ? null : gml.estado, filas: filas.data, maestros: maestros.data };
}

describe("P5 · congelado (R5)", () => {
  it("contexto, catálogo, estado GML, filas y maestros: congelados en profundidad y con la misma huella después de servir todas las rutas", async () => {
    const antes = await guardados();
    for (const [nombre, valor] of Object.entries(antes)) {
      expect(valor, nombre).not.toBeNull();
      expect(congeladoEnProfundidad(valor), nombre).toBe(true);
    }
    const huellas = Object.fromEntries(Object.entries(antes).map(([k, v]) => [k, huellaProfunda(v)]));
    for (let vuelta = 0; vuelta < 2; vuelta++) {
      const r = await Promise.all([...Object.values(PETICIONES), ...Object.values(EXTRA)].map((pedir) => pedir()));
      for (const x of r) expect(x.status).toBeLessThan(500);
    }
    const despues = await guardados();
    for (const k of Object.keys(antes) as (keyof typeof antes)[]) {
      // El mismo objeto (salió de la caché) y la misma huella.
      expect(despues[k], k).toBe(antes[k]);
      expect(huellaProfunda(despues[k]), k).toBe(huellas[k]);
    }
  }, 60_000);

  it("mutar lo guardado lanza (también un valor dentro de un Map)", async () => {
    const { ctx } = await guardados();
    if (!ctx) throw new Error("sin contexto");
    expect(() => (ctx.publicados as string[]).push("2099-01")).toThrow(TypeError);
    const [primero] = [...ctx.catalogo.nodos.values()];
    expect(() => {
      (primero as { linea: string }).linea = "otra";
    }).toThrow(TypeError);
  });
});
