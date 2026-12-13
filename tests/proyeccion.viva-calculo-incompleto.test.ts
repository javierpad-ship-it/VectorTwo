import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { estadoFalso } from "./curvas.fake-db";
import { clienteFalso, estado as base, reiniciar, sembrar, type Fila } from "./proyeccion.fake-db";
import { aprobarCrecimientosFalsos, contexto, contextoFalso, reiniciarContexto } from "./proyeccion.contexto-falso";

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

import { POST as calcular } from "@/app/api/proyeccion/proyecciones/[id]/calcular/route";
import { GET as leerViva } from "@/app/api/proyeccion/viva/route";
import { POST as guardarFoto } from "@/app/api/proyeccion/fotos/route";
import { POST as crear } from "@/app/api/proyeccion/proyecciones/route";
import { POST as avanzarCorte } from "@/app/api/proyeccion/proyecciones/[id]/avanzar-corte/route";
import { construirVenta, tiendas as tiendasFixture } from "./proyeccion.fixture";
import { ejecutarCalculo } from "@/lib/proyeccion/servicio";
import { vaciarCacheSalud } from "@/lib/proyeccion/servicio-viva";
import type { ProyeccionDb } from "@/lib/proyeccion/consultas";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { ProyeccionVivaApi } from "@/lib/proyeccion/tipos-viva";

/**
 * 07k (R11), hallazgo de QA de E1: `calculo_incompleto` se enciende recién antes de la primera escritura del cálculo. Un `calcular` o un
 * «Avanzar el corte» que se retira ANTES de escribir (mes sin cargar, `409 prerrequisitos`, otro cálculo que pasa antes) no deja la bandera
 * encendida: si la dejara, Compras leería la foto, la salud saldría crítica y `tomar_foto_proyeccion` respondería FT001 (sin fotos, sin
 * aprobación de M14 ni revisiones de 07i). Y «Avanzar el corte» es todo o nada: si el cálculo no termina, el corte no se mueve.
 */

const URL_BASE = "http://localhost/api/proyeccion";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const proyecciones = (): Fila[] => base.tablas.proyecciones ?? [];
const fila = (id: string) => proyecciones().find((x) => x.id === id) as Fila;

async function nueva(): Promise<string> {
  const r = await crear(enviar("POST", "/proyecciones", { nombre: "Proyección 2026–2027", parametros: { crecimiento_pct_defecto: 5 } }));
  expect(r.status).toBe(201);
  return (await leer<ProyeccionApi>(r)).data.id;
}

/** Una proyección creada como siempre y marcada viva a mano (lo que hace el paso 07K2 en la base). */
async function conViva(): Promise<string> {
  const id = await nueva();
  fila(id).es_viva = true;
  return id;
}

/** Como la base: `tomar_foto_proyeccion` responde FT001 con un cálculo vivo o con `calculo_incompleto`; si no, la foto (manual o mensual). */
function tomarFotoComoLaBase() {
  base.rpcViva = (_nombre, args) => {
    const p = (args as { p: Record<string, unknown> }).p;
    const viva = fila(p.proyeccion_id as string);
    if (viva.calculo_incompleto === true) return { data: null, error: { code: "FT001", message: "calculo_en_curso", details: null, hint: null } };
    const copia = Object.fromEntries(Object.entries(viva).filter(([k]) => k !== "id"));
    const [foto] = sembrar("proyecciones", [
      { ...copia, nombre: (p.nombre as string | undefined) ?? "Foto", estado: "archivada", foto_motivo: p.motivo, foto_tomada_at: "2026-12-07T15:00:00Z", foto_por_nombre: "Javier", es_viva: false },
    ]);
    return { data: { foto_id: foto.id, repetida: false, reutilizada: false, huella: "h", anio: null, periodo: null }, error: null };
  };
}

/** Un mes del año en curso sin publicar: `bloqueos()` responde `409 prerrequisitos` (meses_faltantes) antes de escribir. */
const sinMarzo = () => {
  contexto.mesesPublicados = contexto.mesesPublicados.filter((m) => m !== "2026-03");
};

beforeEach(() => {
  reiniciar();
  reiniciarContexto();
  vaciarCacheSalud();
  aprobarCrecimientosFalsos(2027, { pct: 5, resto: 5 });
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

describe("calcular que se retira antes de escribir no enciende calculo_incompleto", () => {
  for (const conV of [true, false]) {
    it(`mes sin cargar (409 hasta_periodo_sin_cargar), ${conV ? "en la viva" : "antes del paso"}: bandera y candado como estaban`, async () => {
      const id = conV ? await conViva() : await nueva();
      tomarFotoComoLaBase();
      const p = fila(id);
      const hasta = p.hasta_periodo;
      p.hasta_periodo = "2026-12-01";
      const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
      expect(r.status).toBe(409);
      expect((await leer(r)).codigo).toBe("hasta_periodo_sin_cargar");
      expect(p.calculo_incompleto ?? false).toBe(false);
      expect(p.calculando_desde).toBeNull();
      p.hasta_periodo = hasta;
    });
  }

  it("409 prerrequisitos en la viva: sin bandera; la salud no marca calculo_incompleto y la foto manual se puede tomar", async () => {
    const id = await conViva();
    tomarFotoComoLaBase();
    sinMarzo();
    const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("prerrequisitos");
    expect(fila(id).calculo_incompleto ?? false).toBe(false);
    expect(fila(id).calculando_desde).toBeNull();

    const v = (await leer<ProyeccionVivaApi>(await leerViva())).data;
    expect(v.calculo_incompleto).toBe(false);
    expect(v.salud.flatMap((s) => s.codigos)).not.toContain("calculo_incompleto");
    const f = await guardarFoto(enviar("POST", "/fotos", { nombre: "Tras el rechazo" }));
    expect(f.status).toBe(201);
  });

  it("otro cálculo que pasa antes (carrera `pasanAntes`): 409 calculo_en_curso sin encender la bandera", async () => {
    const id = await conViva();
    // Otra proyección tomó su candado un instante antes (otra instancia): `ejecutarCalculo` toma el suyo, ve que la otra pasa antes y se retira.
    sembrar("proyecciones", [{ ...Object.fromEntries(Object.entries(fila(id)).filter(([k]) => k !== "id")), nombre: "Otra", es_viva: false, anio_en_curso: 2025, calculando_desde: new Date(Date.now() - 60_000).toISOString() }]);
    const r = await ejecutarCalculo(clienteFalso() as never, fila(id) as unknown as ProyeccionDb, contextoFalso(), { previasDe: null });
    expect(r.respuesta?.status).toBe(409);
    expect(((await r.respuesta?.json()) as { codigo: string }).codigo).toBe("calculo_en_curso");
    expect(fila(id).calculo_incompleto ?? false).toBe(false);
    expect(fila(id).calculando_desde).toBeNull();
  });

  it("una bandera que ya estaba encendida (un cálculo anterior a medias) sigue encendida si el nuevo se retira antes de escribir; uno que termina la apaga", async () => {
    const id = await conViva();
    tomarFotoComoLaBase();
    fila(id).calculo_incompleto = true;
    sinMarzo();
    const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    expect((await leer(r)).codigo).toBe("prerrequisitos");
    expect(fila(id).calculo_incompleto).toBe(true);

    reiniciarContexto();
    const ok = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    expect(ok.status).toBe(201);
    expect(fila(id).calculo_incompleto).toBe(false);
  });
});

describe("«Avanzar el corte» es todo o nada", () => {
  it("si el cálculo se retira (409 prerrequisitos), la viva queda como estaba: corte, parámetros y bandera", async () => {
    const id = await conViva();
    tomarFotoComoLaBase();
    const p = fila(id);
    p.hasta_periodo = "2026-08-01";
    const antes = { hasta: p.hasta_periodo, parametros: JSON.stringify(p.parametros), resumen: JSON.stringify(p.resumen) };
    sinMarzo();
    const r = await avanzarCorte(enviar("POST", `/proyecciones/${id}/avanzar-corte`, { hasta_periodo: "2026-09" }), ctx(id));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("prerrequisitos");
    expect(p.hasta_periodo).toBe(antes.hasta);
    expect(JSON.stringify(p.parametros)).toBe(antes.parametros);
    expect(JSON.stringify(p.resumen)).toBe(antes.resumen);
    expect(p.calculo_incompleto ?? false).toBe(false);
    expect(p.calculando_desde).toBeNull();
    expect((base.tablas.proyeccion_eventos ?? []).filter((e) => e.tipo === "avanzar_corte")).toHaveLength(0);
  });

  it("si termina, mueve el corte en el mismo guardado que apaga la bandera y deja el evento avanzar_corte", async () => {
    const id = await conViva();
    tomarFotoComoLaBase();
    const p = fila(id);
    p.hasta_periodo = "2026-08-01";
    const r = await avanzarCorte(enviar("POST", `/proyecciones/${id}/avanzar-corte`, {}), ctx(id));
    expect(r.status).toBe(201);
    expect((await leer<ProyeccionApi>(r)).data.hasta_periodo).toBe("2026-09");
    expect(String(p.hasta_periodo).slice(0, 7)).toBe("2026-09");
    expect(p.calculo_incompleto).toBe(false);
    expect(p.calculando_desde).toBeNull();
    expect((p.parametros as { recalculo_pendiente?: boolean }).recalculo_pendiente).toBeUndefined();
    const ev = (base.tablas.proyeccion_eventos ?? []).filter((e) => e.tipo === "avanzar_corte");
    expect(ev).toHaveLength(1);
    expect(ev[0].resumen).toMatchObject({ hasta_antes: "2026-08", hasta_despues: "2026-09" });
  });
});
