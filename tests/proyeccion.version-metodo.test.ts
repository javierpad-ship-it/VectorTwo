import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { estadoFalso } from "./curvas.fake-db";
import { estado as base, reiniciar } from "./proyeccion.fake-db";
import { aprobarCrecimientosFalsos, contexto, reiniciarContexto } from "./proyeccion.contexto-falso";

/**
 * RP9 (ficha 07h §8.1 d y g, `0.20.0 · M7 i`): `VERSION_METODO = 6` sin romper lo que asumía «anterior a 5 = sin Niño». Con el método 6 vigente:
 * una cerrada de método 5 sigue mostrando sus crecimientos y su Total; ningún texto del servidor le dice «antes de 0.14.0» ni «sin base corregida del
 * Niño»; una proyección en trabajo de método 5 está desactualizada (`version_metodo`) y la aprobación en bloque la bloquea. Cifras sintéticas.
 */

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
    cargarCatalogo: async () => ({ data: { catalogo: falso.catalogoFalso(), equivalencias: [], nodosDb: [], generos: [], agrupacionesEstacionalidad: [] }, respuesta: null }),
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
import { GET as leerUna } from "@/app/api/proyeccion/proyecciones/[id]/route";
import { GET as crecimientos } from "@/app/api/proyeccion/proyecciones/[id]/crecimientos/route";
import { construirVenta, GEN, MUN, tiendas as tiendasFixture } from "./proyeccion.fixture";
import { VERSION_METODO, VERSION_METODO_MIN_M8, VERSION_METODO_MIN_NINO, type ProyeccionApi, type ResumenCrecimientosProyeccionApi } from "@/lib/proyeccion/tipos-api";
import { esMetodoVigente, tieneBaseSinNino } from "@/lib/proyeccion/servicio";
import { alertaMetodoAnterior } from "@/lib/direccion/alertas";
import { bloqueosDeLote } from "@/lib/aprobacion/reglas";
import { esMetodoAnterior } from "@/app/(app)/planificacion/proyeccion/crecimientos-vista";

const URL_BASE = "http://localhost/api/proyeccion";
const get = (ruta: string) => new NextRequest(`${URL_BASE}${ruta}`);
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string };
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const proyecciones = () => base.tablas.proyecciones ?? [];

async function nueva(): Promise<string> {
  const r = await crear(enviar("POST", "/proyecciones", { nombre: "Proyección método 5", parametros: { crecimiento_pct_defecto: 5 } }));
  expect(r.status).toBe(201);
  return (await leer<ProyeccionApi>(r)).data.id;
}
/** Deja la proyección como si la hubiera calculado el método `v` (lo demás del resumen, igual). */
const conMetodo = (v: number, estado?: "cerrada") => {
  const p = proyecciones()[0];
  p.resumen = { ...(p.resumen as Record<string, unknown>), version_metodo: v };
  if (estado) p.estado = estado;
};

beforeEach(() => {
  reiniciar();
  reiniciarContexto();
  estadoFalso.rol = "planner";
  base.tablas.generos = [
    { id: GEN.hombre, nombre: "HOMBRE", orden: 1, activo: true },
    { id: GEN.mujer, nombre: "MUJER", orden: 2, activo: true },
  ];
  base.tablas.mundos = [
    { id: MUN.urbano, nombre: "URBANO", orden: 1, activo: true },
    { id: MUN.casual, nombre: "CASUAL", orden: 2, activo: true },
  ];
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

describe("RP9 · las constantes", () => {
  it("VERSION_METODO sube a 6; VERSION_METODO_MIN_NINO y VERSION_METODO_MIN_M8 quedan en 5", () => {
    expect(VERSION_METODO).toBe(6);
    expect(VERSION_METODO_MIN_NINO).toBe(5);
    expect(VERSION_METODO_MIN_M8).toBe(5);
  });

  it("tieneBaseSinNino separa «base sin Niño» (≥ 5) de «método vigente» (≥ 6)", () => {
    expect(tieneBaseSinNino({ version_metodo: 5 })).toBe(true);
    expect(tieneBaseSinNino({ version_metodo: 6 })).toBe(true);
    expect(tieneBaseSinNino({ version_metodo: 4 })).toBe(false);
    expect(tieneBaseSinNino(null)).toBe(false);
    expect(esMetodoVigente({ version_metodo: 5 })).toBe(false);
    expect(esMetodoVigente({ version_metodo: 6 })).toBe(true);
    // La vista de crecimientos usa el mismo corte (cambio mínimo de 0.20.0): la de método 5 no es «método anterior».
    expect(esMetodoAnterior({ version_metodo: 5 })).toBe(false);
    expect(esMetodoAnterior({ version_metodo: 4 })).toBe(true);
  });
});

describe("RP9 · una cerrada de método 5 sigue sirviendo", () => {
  it("GET …/crecimientos de una cerrada de método 5 trae su Total (no `null`)", async () => {
    aprobarCrecimientosFalsos(2027, { pct: 12, resto: 5 });
    const id = await nueva();
    conMetodo(VERSION_METODO_MIN_NINO, "cerrada");
    const g = (await leer<ResumenCrecimientosProyeccionApi>(await crecimientos(get("/c"), ctx(id)))).data;
    expect(g.version_metodo).toBe(5);
    expect(g.total).not.toBeNull();
    expect(g.filas.length).toBeGreaterThan(0);
    // Una de método 4 sí se queda sin Total (sin base corregida del Niño), como siempre.
    conMetodo(4);
    expect((await leer<ResumenCrecimientosProyeccionApi>(await crecimientos(get("/c"), ctx(id)))).data.total).toBeNull();
  });

  it("ningún texto del servidor dice «antes de 0.14.0» ni «sin base corregida del Niño» a una de método 5 (alerta de M14 por versión)", () => {
    const [a] = alertaMetodoAnterior(5);
    expect(a.nivel).toBe("importante");
    expect(a.detalle).toBe("Calculada con el método 5: la corrección de cola larga no tenía mínimo y corregía el año entero.");
    expect(a.detalle).not.toContain("antes de 0.14.0");
    expect(a.detalle).not.toContain("sin base corregida del Niño");
    expect(alertaMetodoAnterior(4)[0].detalle).toContain("sin base corregida del Niño");
    expect(alertaMetodoAnterior(VERSION_METODO)).toEqual([]);
  });
});

describe("RP9 · una en trabajo de método 5 exige recalcular", () => {
  it("queda desactualizada por `version_metodo` (el recálculo conserva las decisiones; aquí solo se mira el motivo)", async () => {
    aprobarCrecimientosFalsos(2027, { pct: 12, resto: 5 });
    const id = await nueva();
    expect((await leer<ProyeccionApi>(await leerUna(get("/p"), ctx(id)))).data.desactualizada.map((m) => m.codigo)).not.toContain("version_metodo");
    conMetodo(5);
    const p = (await leer<ProyeccionApi>(await leerUna(get("/p"), ctx(id)))).data;
    expect(p.desactualizada.map((m) => m.codigo)).toContain("version_metodo");
  });

  it("la aprobación en bloque (07g D14) la bloquea hasta recalcular", () => {
    const comunes = { estado: "en_trabajo" as const, calculandoDesde: null, ahora: "2026-11-25T12:00:00.000Z", anioEnCurso: 2026, desactualizada: [] };
    expect(bloqueosDeLote({ ...comunes, versionMetodo: 5 }).map((b) => b.codigo)).toContain("version_metodo");
    expect(bloqueosDeLote({ ...comunes, versionMetodo: 6 }).map((b) => b.codigo)).not.toContain("version_metodo");
  });
});
