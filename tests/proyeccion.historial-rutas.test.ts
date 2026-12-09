import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { estadoFalso } from "./curvas.fake-db";
import { estado as base, reiniciar, type Fila } from "./proyeccion.fake-db";
import { contexto, reiniciarContexto } from "./proyeccion.contexto-falso";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./curvas.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./proyeccion.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});
vi.mock("@/lib/proyeccion/contexto", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/contexto")>();
  const falso = await import("./proyeccion.contexto-falso");
  return {
    ...real,
    cargarContextoCalculo: async () => ({ data: falso.contextoFalso(), respuesta: null }),
    cargarCatalogo: async () => ({ data: { catalogo: falso.catalogoFalso(), equivalencias: [], nodosDb: [] }, respuesta: null }),
    contarCurvasObsoletas: async () => ({ data: falso.contexto.obsoletas, respuesta: null }),
    leerVentaTiendaMeses: async () => ({ data: falso.ventaTiendaFalsa(), respuesta: null }),
  };
});
vi.mock("@/lib/curvas/lectura", async (original) => {
  const real = await original<typeof import("@/lib/curvas/lectura")>();
  const falso = await import("./proyeccion.contexto-falso");
  return { ...real, calcularEfectoNino: async () => ({ data: falso.contexto.efectoNino, respuesta: null }) };
});

import { POST as crear } from "@/app/api/proyeccion/proyecciones/route";
import { PUT as decidirTienda } from "@/app/api/proyeccion/proyecciones/[id]/tiendas/[tiendaId]/anios/[anio]/route";
import { construirVenta, tiendas as tiendasFixture } from "./proyeccion.fixture";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";

/**
 * 07k E2a por las rutas, con la base falsa en memoria: R36 (el `resumen` de `decision_tienda` lleva `rampa_antes` y `rampa_despues` solo cuando el cuerpo
 * trae rampa, sin cambiar la respuesta de la ruta).
 */

const URL_BASE = "http://localhost/api/proyeccion";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string, extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, ...extra }) }) as never;
const filasDe = (tabla: string): Fila[] => base.tablas[tabla] ?? [];

async function nueva(): Promise<string> {
  const r = await crear(enviar("POST", "/proyecciones", { nombre: "Proyección 2026–2027", parametros: { crecimiento_pct_defecto: 5 } }));
  expect(r.status).toBe(201);
  return (await leer<ProyeccionApi>(r)).data.id;
}
const putTienda = (id: string, tienda: string, anio: number, cuerpo: unknown) => decidirTienda(enviar("PUT", "/x", cuerpo), ctx(id, { tiendaId: tienda, anio: String(anio) }));
const ultimoEvento = (tipo: string) => filasDe("proyeccion_eventos").filter((e) => e.tipo === tipo).at(-1) as Fila & { resumen: Record<string, unknown> };

beforeEach(() => {
  reiniciar();
  reiniciarContexto();
  estadoFalso.rol = "planner";
  base.venta = (args) => {
    const v = construirVenta(contexto.hechos, tiendasFixture(), { detalle: args.p_tiendas_detalle, hasta: "2026-09", desdeW12: args.p_desde_w12.slice(0, 7) });
    const nodos = new Set(args.p_gml_ids);
    return {
      filas: v.filas.filter((f) => nodos.has(f.gml_id)),
      por_tienda: v.por_tienda.filter((f) => nodos.has(f.gml_id)),
      equivalencias: v.equivalencias.filter((f) => nodos.has(f.gml_id)),
      detalle_w12: v.detalle_w12.filter((f) => nodos.has(f.gml_id)),
      disponibilidad: v.disponibilidad.filter((f) => nodos.has(f.gml_id)),
      cargas: v.cargas,
    };
  };
});
afterEach(() => vi.restoreAllMocks());

describe("R36: rampa_antes y rampa_despues en el resumen de decision_tienda (decisión 438)", () => {
  it("con rampa: la de antes (la guardada) y la del cuerpo; la misma rampa otra vez → después null", async () => {
    const id = await nueva();
    const antes = filasDe("proyeccion_tiendas").find((t) => t.tienda_id === "T4" && t.anio === 2027 && t.activo) as Fila;
    const rampaAntes = (antes.rampa as number[]).map(Number);
    const r = await putTienda(id, "T4", 2027, { rampa: [0.5, 0.8, 1] });
    expect(r.status).toBe(200);
    expect(ultimoEvento("decision_tienda").resumen).toMatchObject({ rampa: true, solo_rampa: true, rampa_antes: rampaAntes, rampa_despues: [0.5, 0.8, 1] });
    await putTienda(id, "T4", 2027, { rampa: [0.5, 0.8, 1] });
    expect(ultimoEvento("decision_tienda").resumen).toMatchObject({ rampa_antes: [0.5, 0.8, 1], rampa_despues: null });
  });

  it("sin rampa: el resumen no lleva las claves y la respuesta de la ruta es la misma que antes (sin campos nuevos)", async () => {
    const id = await nueva();
    const r = await putTienda(id, "T4", 2027, { decidido: 7000, origen: "manual" });
    expect(r.status).toBe(200);
    const resumen = ultimoEvento("decision_tienda").resumen;
    expect(resumen).toMatchObject({ rampa: false, decidido_despues: 7000 });
    expect("rampa_antes" in resumen).toBe(false);
    expect("rampa_despues" in resumen).toBe(false);
    const cuerpo = (await leer<Record<string, unknown>>(r)).data;
    expect("rampa_antes" in cuerpo || "rampa_despues" in cuerpo).toBe(false);
  });
});
