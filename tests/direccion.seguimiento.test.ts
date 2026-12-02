import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./direccion.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./direccion.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});
vi.mock("@/lib/direccion/contexto", async (original) => {
  const real = await original<typeof import("@/lib/direccion/contexto")>();
  const fx = await import("./direccion.fixture");
  return { ...real, leerMaestros: async () => ({ data: fx.maestrosCaso(), respuesta: null }), leerNinoDeHoy: async () => ({ data: fx.ninoCaso.valor, respuesta: null }) };
});
vi.mock("@/lib/tiendas/estado", async (original) => {
  const soporte = await import("./direccion.soporte");
  return { ...(await original<typeof import("@/lib/tiendas/estado")>()), hoyLima: () => soporte.relojDePrueba.hoy };
});
/** El resumen del seguimiento que el tablero pediría a la caché (lo controla cada prueba). */
const seguimiento = vi.hoisted(() => ({ resumen: null as unknown, llamadas: [] as unknown[] }));
vi.mock("@/lib/seguimiento/servicio", () => ({
  resumenParaTablero: async (_d: unknown, a: unknown) => {
    seguimiento.llamadas.push(a);
    return seguimiento.resumen;
  },
}));

import { GET as tablero } from "@/app/api/direccion/tablero/route";
import { vaciarCachesDireccion } from "@/lib/direccion/servicio";
import type { TableroApi } from "@/lib/direccion/tipos-api";
import { lectorDeTablero, montarCaso } from "./direccion.montaje";
import { P_EN_TRABAJO, P_MOSTRADA, sembrarProyeccion } from "./direccion.fixture";

/**
 * Ficha 07i §3.6 · `leerTablero` pasa a `armarTablero` el resumen del seguimiento (solo de la caché) y la alerta `desvio_seguimiento` sale solo con la
 * proyección mostrada = la referencia del seguimiento (la que usa Compras). El servicio del seguimiento se sustituye: aquí se prueba el cableado.
 */

const ver = lectorDeTablero(tablero);

beforeEach(() => {
  montarCaso(vaciarCachesDireccion);
  seguimiento.resumen = null;
  seguimiento.llamadas = [];
});

const ok = (referencia: string) => ({ estado: "ok", referencia_id: referencia, referencia_nombre: "Proyección 2026–2027", k_prima: "2026-10", hasta_ventana: "2026-10", meses: ["2026-10"], alertas: 3, sin_revisar: 2, rojas_sin_revisar: 1 });

describe("tablero ← seguimiento mensual", () => {
  it("con la que usa Compras y el resumen en la caché: alerta importante `desvio_seguimiento`, primera de las importantes, y cuenta en `alertas_importantes`", async () => {
    const sin: TableroApi = await ver();
    seguimiento.resumen = ok(P_MOSTRADA);
    vaciarCachesDireccion();
    const t = await ver();
    expect(seguimiento.llamadas.at(-1)).toMatchObject({ ultimoPublicado: "2026-10", huellaMaestros: "maestros-de-prueba" });
    const a = t.alertas.find((x) => x.codigo === "desvio_seguimiento");
    expect(a).toMatchObject({ nivel: "importante", alcance: "proyeccion", titulo: "2 desvíos del plan sin revisar", enlace: "/planificacion/seguimiento" });
    expect(t.alertas.filter((x) => x.nivel === "importante")[0].codigo).toBe("desvio_seguimiento");
    expect(t.decidir.alertas_importantes).toBe(sin.decidir.alertas_importantes + 1);
  });

  it("con `null` (no estaba en la caché o falló), sin alerta; con otra proyección mostrada, ni se pide", async () => {
    expect((await ver()).alertas.some((x) => x.codigo === "desvio_seguimiento")).toBe(false);
    expect(seguimiento.llamadas).toHaveLength(1);
    sembrarProyeccion({ id: P_EN_TRABAJO, nombre: "Proyección 2026–2027 nov", estado: "en_trabajo", creada: "2026-11-08T15:00:00.000Z" });
    seguimiento.resumen = ok(P_MOSTRADA);
    const t = await ver({ proyeccion_id: P_EN_TRABAJO });
    expect(t.alertas.some((x) => x.codigo === "desvio_seguimiento")).toBe(false);
    expect(seguimiento.llamadas).toHaveLength(1);
  });
});
