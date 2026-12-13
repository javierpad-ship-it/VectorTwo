import { beforeEach, describe, expect, it, vi } from "vitest";
import { estado as base, reiniciar, type Fila } from "./aprobacion.fake-db";
import { DECISION, estadoDevolver, reiniciarDevolver } from "./aprobacion.devolver.fake-db";
import { reiniciarCtxIa, ctxIa } from "./ia.contexto-falso";
import { sembrarGM, type EscenarioSembrado, type FilaSemilla } from "./ia.escenario";
import { sembrar } from "./ia.fake-db";
import { aprobarCrecimientosFalsos, reiniciarContexto } from "./proyeccion.contexto-falso";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteDevolverFalso } = await import("./aprobacion.devolver.fake-db");
  return { supabaseAdmin: () => clienteDevolverFalso() };
});
vi.mock("@/lib/proyeccion/contexto", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/contexto")>();
  const c = await import("./ia.contexto-falso");
  const falso = await import("./proyeccion.contexto-falso");
  return {
    ...real,
    cargarCatalogo: async () => ({ data: { catalogo: c.ctxIa.catalogo, equivalencias: [], nodosDb: [], generos: [], agrupacionesEstacionalidad: [] }, respuesta: null }),
    cargarContextoCalculo: async () => ({ data: falso.contextoFalso(), respuesta: null }),
  };
});
// Como en `aprobacion.servicio.test.ts`: el escenario sintético no cuadra con tiendas, marcas ni factores del contexto falso (ruido de `desactualizadaDe`).
vi.mock("@/lib/proyeccion/servicio", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/servicio")>();
  const RUIDO = ["config_cambiada", "tiendas_cambiadas", "factores_cambiados"];
  return {
    ...real,
    desactualizadaDe: async (...args: Parameters<typeof real.desactualizadaDe>) => {
      const r = await real.desactualizadaDe(...args);
      return r.respuesta ? r : { data: r.data.filter((m) => !RUIDO.includes(m.codigo)), respuesta: null };
    },
  };
});
vi.mock("@/lib/ia/entorno", async () => ({ leerEntornoIa: (await import("./ia.contexto-falso")).entornoFalso }));
vi.mock("@/lib/ia/proveedores", async () => ({ adaptadorDelEntorno: (await import("./ia.contexto-falso")).adaptadorFalso, proveedoresRegistrados: () => ["openai"] }));

import { aplicarLote, leerAprobacion, leerLote, listarLotes, revertirConfirmacion, revertirLote } from "@/lib/aprobacion/servicio";
import { devolverColaLarga } from "@/lib/aprobacion/servicio-cola-larga";
import { clasificarColaLarga, planificarDeshacerColaLarga, anteriorDeJson } from "@/lib/aprobacion/cola-larga";
import type { DevolverColaLargaCuerpo } from "@/lib/aprobacion/esquemas";
import { devolverColaLargaSchema } from "@/lib/aprobacion/esquemas";
import type { ResultadoDevolverApi, ResultadoLoteApi } from "@/lib/aprobacion/tipos-api";
import { VERSION_METODO } from "@/lib/proyeccion/tipos-api";

/**
 * RP5–RP7 y la devolución del caso G (ficha 07h §8.1 b y g, §6.1 G; `0.20.0 · M7 i`) contra el servicio real y un modelo de `devolver_cola_larga`
 * (`aprobacion.devolver.fake-db.ts`). Cifras inventadas: las del caso G (vendido 60, propuesta 180 en `revision` y 86 —el avance— bajo el mínimo, decidido «tal cual» 400).
 */

const ACTOR = { id: "99999999-9999-4999-8999-999999999999", nombre: "Javier" };
const ANA = "88888888-8888-4888-8888-888888888888";
const Y = 2026;
const Y1 = 2027;
const LOTE_07G = "00000000-0000-4000-8000-00000000a07a";
const AT_DECISION = "2026-10-20T10:00:00.123456+00:00";
const CURVA = Array.from({ length: 12 }, () => 1 / 12);
let esc: EscenarioSembrado;
let n = 0;
const uuid = (p: string) => `00000000-0000-4000-8000-${p}${String(++n).padStart(11 - p.length, "0")}`.slice(0, 36);
const filas = (t: string): Fila[] => base.tablas[t] ?? [];

type Cuerpo = Record<string, unknown> & { codigo?: string };
async function ok<T>(r: Promise<{ data: T | null; respuesta: Response | null }>): Promise<T> {
  const x = await r;
  if (x.respuesta) throw new Error(`falló con ${x.respuesta.status}: ${JSON.stringify(await x.respuesta.json())}`);
  return x.data as T;
}
async function falla(r: Promise<{ data: unknown; respuesta: Response | null }>): Promise<{ status: number; cuerpo: Cuerpo }> {
  const x = await r;
  if (!x.respuesta) throw new Error("se esperaba un error");
  return { status: x.respuesta.status, cuerpo: (await x.respuesta.json()) as Cuerpo };
}

/**
 * Caso G (§6.1) más lo que la vista previa debe separar. 2026: GA `revision` (propuesta 180) decidida tal cual en 400 sin lote; GB bajo el mínimo (86) tal cual en
 * 400 con un lote de 07g; GC fijada a mano en 350; GD tal cual con la cifra ya igual a la propuesta; GE `origen = propuesta` pero editada; GF sin aviso de cola
 * larga; GH otra candidata. 2027: GA tal cual en 430 (candidata); GC con traza de IA.
 */
const FILAS_G: FilaSemilla[] = ["GA", "GB", "GC", "GD", "GE", "GF", "GH"].map((linea, i) => ({ linea, am: ["00000000-0000-4000-8000-00000000e001", "00000000-0000-4000-8000-00000000e002"][i % 2], B: 400, Bc: 400, P: 432 }));

function reg(linea: string, anio: number): Fila {
  const gml = [...esc.catalogo.nodos].find(([, v]) => v.linea === linea)?.[0];
  const fila = filas("proyeccion_filas").find((f) => f.gml_id === gml);
  return filas("proyeccion_fila_anios").find((a) => a.fila_id === fila?.id && a.anio === anio) as Fila;
}
const filaId = (linea: string) => reg(linea, Y).fila_id as string;
const talCual = (v: number, extra: Fila = {}): Fila => ({ decidido: v, origen: "propuesta", propuesta_al_decidir: v, decidido_por_id: ANA, decidido_por_nombre: "Ana Planner", decidido_at: AT_DECISION, nota: null, decision_lote_id: null, decision_ia_fila_id: null, ...extra });
const sinDecidir = { decidido: null, origen: null, propuesta_al_decidir: null, decidido_por_id: null, decidido_por_nombre: null, decidido_at: null, nota: null, decision_lote_id: null, decision_ia_fila_id: null };

function iniciar() {
  esc = sembrarGM(FILAS_G);
  ctxIa.catalogo = esc.catalogo;
  for (const f of filas("proyeccion_filas")) Object.assign(f, { curva: CURVA, curva_origen: [] });
  sembrar("proyeccion_lotes", [{ id: LOTE_07G, confirmacion_id: uuid("2"), proyeccion_id: esc.proyeccionId, tipo: "aprobar", revierte_lote_id: null, anio: Y, huella_cuerpo: "x", calculado_at_proyeccion: "2026-10-01T00:00:00.000Z", filtro: {}, resumen: { pedidas: 1, aplicadas: 1, rechazadas: {}, por_fuente: {} }, efecto_gm_previsto: [], revision_confirmada: false, propuestas_gm: [], nota: null, perfil_id: ANA, usuario_nombre: "Ana Planner" }]);
  const REV = ["revision_cola_larga"];
  const MIN = ["cola_larga", "disponibilidad_bajo_minimo"];
  const ponerY = (linea: string, propuesto: number, avisos: string[], decision: Fila) => {
    Object.assign(reg(linea, Y), { vendido: 60, propuesto, avisos, ...sinDecidir, ...decision });
    // El veredicto del recálculo (método 6) vive en `historico.cola_larga`: B2 lo hereda al reescribir el 2027 de la fila.
    const veredicto = avisos.includes("revision_cola_larga") ? "revision" : avisos.includes("disponibilidad_bajo_minimo") ? "bajo_minimo" : null;
    const fila = filas("proyeccion_filas").find((f) => f.id === reg(linea, Y).fila_id) as Fila;
    if (veredicto) fila.historico = { ...(fila.historico as Fila), cola_larga: { veredicto, disponibilidad: veredicto === "revision" ? 0.4 : 0.1, demanda_corregida: 400 } };
  };
  ponerY("GA", 180, REV, talCual(400));
  ponerY("GB", 86, MIN, talCual(400, { decision_lote_id: LOTE_07G }));
  ponerY("GC", 180, REV, { ...talCual(350), origen: "manual", propuesta_al_decidir: 180 });
  ponerY("GD", 86, MIN, talCual(86));
  ponerY("GE", 180, REV, { ...talCual(420), propuesta_al_decidir: 400 });
  ponerY("GF", 9000, [], talCual(9000));
  ponerY("GH", 180, REV, talCual(500));
  Object.assign(reg("GA", Y1), { avisos: REV, ...sinDecidir, ...talCual(430) });
  Object.assign(reg("GC", Y1), { avisos: REV, ...sinDecidir, ...talCual(470), origen: "manual", propuesta_al_decidir: 432, decision_ia_fila_id: "00000000-0000-4000-8000-0000000001a1" });
  for (const a of filas("proyeccion_fila_anios")) a.updated_at ??= "2026-11-01T10:00:00.000000+00:00";
}

const cuerpo = (anio: number, extra: Partial<DevolverColaLargaCuerpo> = {}): DevolverColaLargaCuerpo => ({ lote_id: uuid("1"), confirmacion_id: uuid("2"), anio, simular: true, ...extra });
const simular = (anio: number, extra: Partial<DevolverColaLargaCuerpo> = {}) => ok<ResultadoDevolverApi>(devolverColaLarga(esc.proyeccionId, cuerpo(anio, extra), ACTOR));
/** Aplica lo simulado (todas las candidatas del año en una tanda) con su huella. */
async function devolverAnio(anio: number, sim?: ResultadoDevolverApi, extra: Partial<DevolverColaLargaCuerpo> = {}) {
  const s = sim ?? (await simular(anio));
  const items = (s.cola_larga?.candidatas ?? []).map((c) => ({ fila_id: c.fila_id, decidido_esperado: c.decidido }));
  const porTanda = await simular(anio, { items });
  const c = cuerpo(anio, { simular: false, items, huella_simulacion: porTanda.huella_simulacion, ...extra });
  return { c, r: devolverColaLarga(esc.proyeccionId, c, ACTOR) };
}

beforeEach(() => {
  reiniciar();
  reiniciarDevolver();
  reiniciarContexto();
  reiniciarCtxIa();
  n = 0;
  aprobarCrecimientosFalsos(2027, { pct: 8, resto: 5 });
  iniciar();
  // S2: los autores de las decisiones existen (una prueba borra a Ana para ver el «Deshacer» con el autor borrado).
  base.tablas.perfiles = [
    { id: ANA, nombre: "Ana Planner", activo: true },
    { id: ACTOR.id, nombre: ACTOR.nombre, activo: true },
  ];
});

describe("RP5 · solo se devuelve lo decidido «tal cual»", () => {
  it("clasificarColaLarga: candidata, sin_cambio y las que no se tocan (manual, IA, escalada, editada); sin aviso o sin decidir, nada", () => {
    const r = { activo: true, avisos: ["revision_cola_larga"], decidido: 400, origen: "propuesta" as const, propuesta_al_decidir: 400, decision_ia_fila_id: null, propuesto: 180 };
    expect(clasificarColaLarga(r)).toEqual({ clase: "candidata", aviso: "revision_cola_larga" });
    expect(clasificarColaLarga({ ...r, avisos: ["cola_larga", "disponibilidad_bajo_minimo"] })).toEqual({ clase: "candidata", aviso: "disponibilidad_bajo_minimo" });
    expect(clasificarColaLarga({ ...r, propuesto: 400 })?.clase).toBe("sin_cambio");
    expect(clasificarColaLarga({ ...r, origen: "manual" })).toMatchObject({ clase: "no_se_toca", motivo: "manual" });
    expect(clasificarColaLarga({ ...r, origen: "escalada" })).toMatchObject({ clase: "no_se_toca", motivo: "escalada" });
    expect(clasificarColaLarga({ ...r, origen: "manual", decision_ia_fila_id: "x" })).toMatchObject({ clase: "no_se_toca", motivo: "ia" });
    expect(clasificarColaLarga({ ...r, propuesta_al_decidir: 380 })).toMatchObject({ clase: "no_se_toca", motivo: "editada" });
    expect(clasificarColaLarga({ ...r, avisos: ["cola_larga"] })).toBeNull();
    expect(clasificarColaLarga({ ...r, decidido: null })).toBeNull();
    expect(clasificarColaLarga({ ...r, activo: false })).toBeNull();
  });

  it("la vista previa de 2026 (caso G): candidatas GA, GB y GH (con y sin lote); GC y GE en «no se tocan» con quién y cuándo; GD sin cambio; GF fuera", async () => {
    const a = await ok(leerAprobacion(esc.proyeccionId, { anio: Y, modo: "aprobar" }, ACTOR));
    expect(a.cola_larga_heredada).toEqual({ y: 3, y1: 1 });
    const s = await simular(Y);
    expect(s.simulado).toBe(true);
    expect(s.efecto_gm).toEqual([]);
    const cl = s.cola_larga;
    expect(cl?.anio).toBe(Y);
    expect(cl?.candidatas.map((c) => [c.linea, c.decidido, c.propuesto, c.con_lote, c.aviso])).toEqual([
      ["GA", 400, 180, false, "revision_cola_larga"],
      ["GB", 400, 86, true, "disponibilidad_bajo_minimo"],
      ["GH", 500, 180, false, "revision_cola_larga"],
    ]);
    expect(cl?.no_se_tocan.map((c) => [c.linea, c.motivo, c.decidido, c.decidido_por_nombre])).toEqual([
      ["GC", "manual", 350, "Ana Planner"],
      ["GE", "editada", 420, "Ana Planner"],
    ]);
    expect(cl?.no_se_tocan[0].decidido_at).toBe(AT_DECISION);
    expect(cl?.sin_cambio).toBe(1);
    expect(s.filas.map((f) => [f.resultado, f.fuente, f.valor])).toEqual([["aplicada", "devolver", null], ["aplicada", "devolver", null], ["aplicada", "devolver", null]]);
    // Simular no escribe nada.
    expect(estadoDevolver.llamadas).toBe(0);
    expect(reg("GA", Y).decidido).toBe(400);
  });

  it("devolver 2026 deja GA y GB sin decidir (vigente 180 y 86) y GC intacta; el objetivo lleva las nueve columnas en null y el 2027 que B2 reescribe, ninguna", async () => {
    const { r } = await devolverAnio(Y);
    const res = await ok(r);
    expect(res.repetido).toBe(false);
    expect(res.lote?.tipo).toBe("devolver_cola_larga");
    expect(res.totales).toMatchObject({ pedidas: 3, aplicadas: 3, rechazadas: 0, unidades: 0 });
    for (const l of ["GA", "GB", "GH"]) expect(reg(l, Y)).toMatchObject(sinDecidir);
    expect(reg("GA", Y).propuesto).toBe(180);
    expect(reg("GB", Y).propuesto).toBe(86);
    expect(reg("GC", Y)).toMatchObject({ decidido: 350, origen: "manual" });
    expect(reg("GE", Y)).toMatchObject({ decidido: 420, origen: "propuesta" });
    expect(reg("GD", Y).decidido).toBe(86);
    const payload = estadoDevolver.payloads[0] as { lote: Fila; filas: { fila_clave: string; registros: { objetivo: boolean; set: Fila }[] }[] };
    expect(payload.lote).toMatchObject({ tipo: "devolver_cola_larga", anio: Y, efecto_gm_previsto: [] });
    expect(payload.lote.deshace_lote_id).toBeUndefined();
    const [objetivo, siguiente] = payload.filas[0].registros;
    expect(objetivo.objetivo).toBe(true);
    for (const c of DECISION) expect(objetivo.set[c]).toBeNull();
    expect(siguiente.objetivo).toBe(false);
    for (const c of [...DECISION, "crecimiento_pct"]) expect(Object.keys(siguiente.set)).not.toContain(c);
    // B2: al bajar `Y` de 400 a 180, la propuesta de 2027 de GA baja (su decisión de 2027 se conserva).
    expect(reg("GA", Y1).decidido).toBe(430);
    expect(reg("GA", Y1).propuesto as number).toBeLessThan(432);
  });

  it("los dos años en una confirmación: 2027 se simula sobre 2026 ya devuelto en memoria y se aplica después con la misma huella; antes de 2026, simulacion_distinta", async () => {
    const conf = uuid("2");
    const sim26 = await simular(Y, { confirmacion_id: conf });
    const sim27 = await simular(Y1, { confirmacion_id: conf });
    expect(sim27.cola_larga?.candidatas.map((c) => [c.linea, c.decidido])).toEqual([["GA", 430]]);
    expect(sim27.cola_larga?.no_se_tocan.map((c) => [c.linea, c.motivo])).toEqual([["GC", "ia"]]);
    const propuesta27 = sim27.cola_larga?.candidatas[0].propuesto as number;
    expect(propuesta27).toBeLessThan(432);
    const items27 = [{ fila_id: filaId("GA"), decidido_esperado: 430 }];
    const huella27 = (await simular(Y1, { confirmacion_id: conf, items: items27 })).huella_simulacion;
    // Aplicar 2027 primero: la base aún no tiene 2026 devuelto → otra propuesta → no se escribe.
    const antes = await falla(devolverColaLarga(esc.proyeccionId, cuerpo(Y1, { confirmacion_id: conf, simular: false, items: items27, huella_simulacion: huella27 }), ACTOR));
    expect(antes).toMatchObject({ status: 409, cuerpo: { codigo: "simulacion_distinta" } });
    expect(estadoDevolver.llamadas).toBe(0);
    await ok((await devolverAnio(Y, sim26, { confirmacion_id: conf })).r);
    const r27 = await ok(devolverColaLarga(esc.proyeccionId, cuerpo(Y1, { confirmacion_id: conf, simular: false, items: items27, huella_simulacion: huella27 }), ACTOR));
    expect(r27.totales.aplicadas).toBe(1);
    expect(reg("GA", Y1)).toMatchObject({ ...sinDecidir, propuesto: propuesta27 });
    expect(reg("GC", Y1)).toMatchObject({ decidido: 470, origen: "manual" });
    const lotes = (await ok(listarLotes(esc.proyeccionId))).lotes.filter((l) => l.tipo === "devolver_cola_larga");
    expect(lotes.map((l) => [l.anio, l.confirmacion_id, l.estado]).sort()).toEqual([[Y, conf, "vigente"], [Y1, conf, "vigente"]]);
  });

  it("un registro `manual` que llega en el cuerpo nunca cambia: TypeScript lo rechaza (`no_devolvible`) y, si llegara a la función, queda `cambiada_despues`", async () => {
    const items = [{ fila_id: filaId("GA"), decidido_esperado: 400 }, { fila_id: filaId("GC"), decidido_esperado: 350 }];
    const sim = await simular(Y, { items });
    expect(sim.filas.map((f) => f.codigo)).toEqual([null, "no_devolvible"]);
    const r = await ok(devolverColaLarga(esc.proyeccionId, cuerpo(Y, { simular: false, items, huella_simulacion: sim.huella_simulacion }), ACTOR));
    expect(r.filas.find((f) => f.fila_id === filaId("GC"))).toMatchObject({ resultado: "rechazada", codigo: "no_devolvible" });
    expect(reg("GC", Y)).toMatchObject({ decidido: 350, origen: "manual" });
  });

  it("con un método anterior: 409 proyeccion_desactualizada; cerrada: 409 cerrada; año fuera: anio_no_admitido", async () => {
    const p = filas("proyecciones")[0];
    p.resumen = { ...(p.resumen as Fila), version_metodo: VERSION_METODO - 1 };
    expect(await falla(devolverColaLarga(esc.proyeccionId, cuerpo(Y), ACTOR))).toMatchObject({ status: 409, cuerpo: { codigo: "proyeccion_desactualizada" } });
    p.resumen = { ...(p.resumen as Fila), version_metodo: VERSION_METODO };
    expect(await falla(devolverColaLarga(esc.proyeccionId, cuerpo(2029), ACTOR))).toMatchObject({ status: 409, cuerpo: { codigo: "anio_no_admitido" } });
    p.estado = "cerrada";
    expect((await falla(devolverColaLarga(esc.proyeccionId, cuerpo(Y), ACTOR))).status).toBe(409);
  });

  it("el esquema: al aplicar exige ítems y huella; ≤ 300 ítems sin repetir", () => {
    const u = (k: number) => `00000000-0000-4000-8000-${String(k).padStart(12, "0")}`;
    const base = { lote_id: u(1), confirmacion_id: u(2), anio: Y };
    expect(devolverColaLargaSchema.safeParse({ ...base, simular: true }).success).toBe(true);
    expect(devolverColaLargaSchema.safeParse({ ...base, simular: false }).success).toBe(false);
    const item = { fila_id: u(3), decidido_esperado: 400 };
    expect(devolverColaLargaSchema.safeParse({ ...base, items: [item, item], huella_simulacion: "a".repeat(64) }).success).toBe(false);
    expect(devolverColaLargaSchema.safeParse({ ...base, items: Array.from({ length: 301 }, (_, i) => ({ fila_id: u(100 + i), decidido_esperado: 1 })), simular: true }).success).toBe(false);
    expect(devolverColaLargaSchema.safeParse({ ...base, items: [item], huella_simulacion: "a".repeat(64) }).success).toBe(true);
  });
});

describe("Seguridad B2 · el confirmacion_id de devolver no se mezcla con el de 07g", () => {
  const MENSAJE = "Ese identificador de confirmación ya se usó en otra operación: vuelve a abrir la vista previa.";

  it("reutilizar el confirmacion_id de un lote `aprobar` → 409 confirmacion_ajena al simular y al aplicar, sin escribir nada", async () => {
    const confAprobar = filas("proyeccion_lotes").find((l) => l.id === LOTE_07G)?.confirmacion_id as string;
    const sim = await falla(devolverColaLarga(esc.proyeccionId, cuerpo(Y, { confirmacion_id: confAprobar }), ACTOR));
    expect(sim).toEqual({ status: 409, cuerpo: { error: MENSAJE, codigo: "confirmacion_ajena" } });
    const s = await simular(Y);
    const items = (s.cola_larga?.candidatas ?? []).map((c) => ({ fila_id: c.fila_id, decidido_esperado: c.decidido }));
    const h = (await simular(Y, { items })).huella_simulacion;
    const lotesAntes = filas("proyeccion_lotes").length;
    const real = await falla(devolverColaLarga(esc.proyeccionId, cuerpo(Y, { confirmacion_id: confAprobar, simular: false, items, huella_simulacion: h }), ACTOR));
    expect(real).toMatchObject({ status: 409, cuerpo: { codigo: "confirmacion_ajena" } });
    expect(estadoDevolver.llamadas).toBe(0);
    expect(filas("proyeccion_lotes")).toHaveLength(lotesAntes);
    expect(reg("GA", Y).decidido).toBe(400);
  });

  it("simétrico en 07g: un lote `aprobar` con el confirmacion_id de un devolver → 409 confirmacion_ajena", async () => {
    const conf = uuid("2");
    await ok((await devolverAnio(Y, undefined, { confirmacion_id: conf })).r);
    const r = await falla(
      aplicarLote(esc.proyeccionId, { lote_id: uuid("1"), confirmacion_id: conf, tipo: "aprobar", anio: Y, simular: true, revision_confirmada: false, filas: [{ fila_id: filaId("GF"), fuente: "metodo", valor_esperado: 9000 }] }, ACTOR)
    );
    expect(r).toEqual({ status: 409, cuerpo: { error: MENSAJE, codigo: "confirmacion_ajena" } });
  });

  it("varias tandas de devolver con el mismo confirmacion_id siguen funcionando (los dos años y tandas sueltas)", async () => {
    const conf = uuid("2");
    const s = await simular(Y, { confirmacion_id: conf });
    const todos = (s.cola_larga?.candidatas ?? []).map((c) => ({ fila_id: c.fila_id, decidido_esperado: c.decidido }));
    for (const tanda of [todos.slice(0, 1), todos.slice(1)]) {
      const h = (await simular(Y, { confirmacion_id: conf, items: tanda })).huella_simulacion;
      await ok(devolverColaLarga(esc.proyeccionId, cuerpo(Y, { confirmacion_id: conf, simular: false, items: tanda, huella_simulacion: h }), ACTOR));
    }
    const s27 = await simular(Y1, { confirmacion_id: conf });
    expect(s27.cola_larga?.candidatas.map((c) => c.linea)).toEqual(["GA"]);
    expect(filas("proyeccion_lotes").filter((l) => l.confirmacion_id === conf && l.tipo === "devolver_cola_larga")).toHaveLength(2);
    for (const l of ["GA", "GB", "GH"]) expect(reg(l, Y).decidido).toBeNull();
  });
});

describe("RP6 · el lote es auditable", () => {
  it("un lote devolver_cola_larga con una línea por registro, `fuente = devolver` y `anterior` con las nueve columnas; resumen con la forma de 07g", async () => {
    const res = await ok((await devolverAnio(Y)).r);
    const loteId = res.lote?.id as string;
    const lineas = filas("proyeccion_lote_filas").filter((f) => f.lote_id === loteId);
    expect(lineas).toHaveLength(3);
    expect(lineas.every((l) => l.fuente === "devolver" && l.resultado === "aplicada" && l.valor === null)).toBe(true);
    const ga = lineas.find((l) => l.fila_id === filaId("GA")) as Fila;
    expect(Object.keys(ga.anterior as Fila).sort()).toEqual([...DECISION].sort());
    expect(ga.anterior).toMatchObject({ decidido: 400, origen: "propuesta", propuesta_al_decidir: 400, decidido_por_id: ANA, decidido_por_nombre: "Ana Planner", decidido_at: AT_DECISION, decision_lote_id: null });
    expect((lineas.find((l) => l.fila_id === filaId("GB")) as Fila).anterior).toMatchObject({ decision_lote_id: LOTE_07G });
    const lote = filas("proyeccion_lotes").find((l) => l.id === loteId) as Fila;
    expect(lote.resumen).toEqual({ pedidas: 3, aplicadas: 3, rechazadas: {}, por_fuente: { ia: { filas: 0, unidades: 0 }, metodo: { filas: 0, unidades: 0 }, devolver: { filas: 3, unidades: 0 } } });
    const detalle = await ok(leerLote(esc.proyeccionId, loteId));
    expect(detalle).toMatchObject({ tipo: "devolver_cola_larga", deshace_lote_id: null, estado: "vigente", filas_revertidas: 0 });
    expect(detalle.filas.every((f) => f.fuente === "devolver")).toBe(true);
  });

  it("reintento con el mismo lote_id y cuerpo → repetido (sin otro lote); otro cuerpo con ese lote_id → lote_ajeno", async () => {
    const { c, r } = await devolverAnio(Y);
    await ok(r);
    const otra = await ok(devolverColaLarga(esc.proyeccionId, c, ACTOR));
    expect(otra).toMatchObject({ repetido: true, cola_larga: null });
    expect(filas("proyeccion_lotes").filter((l) => l.tipo === "devolver_cola_larga")).toHaveLength(1);
    const ajeno = await falla(devolverColaLarga(esc.proyeccionId, { ...c, items: c.items?.slice(0, 1) }, ACTOR));
    expect(ajeno).toMatchObject({ status: 409, cuerpo: { codigo: "lote_ajeno" } });
  });

  it("un registro que cambia entre la simulación y la escritura queda cambiada_despues (decidido) o cambio_concurrente (updated_at); los demás se escriben", async () => {
    estadoDevolver.antesDeRpc = () => {
      Object.assign(reg("GA", Y), { origen: "manual", decidido: 400 });
      reg("GB", Y).updated_at = "2026-11-21T09:00:00.000001+00:00";
    };
    const res = await ok((await devolverAnio(Y)).r);
    const cod = new Map(res.filas.map((f) => [f.fila_id, f.codigo]));
    expect(cod.get(filaId("GA"))).toBe("cambiada_despues");
    expect(cod.get(filaId("GB"))).toBe("cambio_concurrente");
    expect(cod.get(filaId("GH"))).toBeNull();
    expect(reg("GA", Y).decidido).toBe(400);
    expect(reg("GB", Y).decidido).toBe(400);
    expect(reg("GH", Y).decidido).toBeNull();
  });

  it("los SQLSTATE de la función se traducen: DC003 datos_cambiaron, 40P01 conflicto_reintentar, DC001 archivada", async () => {
    for (const [code, message, codigo] of [["DC003", "datos_cambiaron", "datos_cambiaron"], ["40P01", "deadlock", "conflicto_reintentar"], ["DC001", "proyeccion_archivada", "archivada"]] as const) {
      estadoDevolver.falloRpc = { code, message };
      const { r } = await devolverAnio(Y);
      expect(await falla(r)).toMatchObject({ status: 409, cuerpo: { codigo } });
    }
  });
});

describe("RP7 · «Deshacer» restaura lo que había, no la propuesta de hoy", () => {
  it("tras devolver y recalcular, deshacer deja decidido, origen, propuesta_al_decidir, autor, fecha y el lote de 07g de `anterior` (caso G: 400 y GB con su lote)", async () => {
    const res = await ok((await devolverAnio(Y)).r);
    // «Recalcular»: cambia `calculado_at` (las decisiones se conservan; las devueltas siguen sin decidir).
    filas("proyecciones")[0].calculado_at = "2026-11-22T08:00:00.000Z";
    const loteDeshacer = uuid("5");
    const sim = await ok<ResultadoLoteApi>(revertirLote(esc.proyeccionId, res.lote?.id as string, { lote_id: loteDeshacer, simular: true }, ACTOR));
    expect(sim.filas.map((f) => [f.fuente, f.resultado, f.valor])).toEqual([["revertir", "aplicada", 400], ["revertir", "aplicada", 400], ["revertir", "aplicada", 500]]);
    expect(estadoDevolver.llamadas).toBe(1);
    const des = await ok<ResultadoLoteApi>(revertirLote(esc.proyeccionId, res.lote?.id as string, { lote_id: loteDeshacer, simular: false, huella_simulacion: sim.huella_simulacion }, ACTOR));
    expect(des.lote).toMatchObject({ tipo: "revertir_cola_larga", deshace_lote_id: res.lote?.id, revierte_lote_id: null, estado: null });
    const anterior = { origen: "propuesta", propuesta_al_decidir: 400, decidido_por_id: ANA, decidido_por_nombre: "Ana Planner", nota: null, decision_ia_fila_id: null };
    expect(reg("GA", Y)).toMatchObject({ decidido: 400, ...anterior, decision_lote_id: null });
    expect(reg("GB", Y)).toMatchObject({ decidido: 400, ...anterior, decision_lote_id: LOTE_07G });
    expect(Date.parse(reg("GA", Y).decidido_at as string)).toBe(Date.parse(AT_DECISION));
    // La propuesta de hoy no se copia: GA sigue proponiendo 180 y queda con `propuesta_cambio`.
    expect(reg("GA", Y).propuesto).toBe(180);
    expect(reg("GA", Y).avisos).toContain("propuesta_cambio");
    const payload = estadoDevolver.payloads[1] as { lote: Fila; filas: { registros: { objetivo: boolean; set: Fila }[] }[] };
    expect(payload.lote).toMatchObject({ tipo: "revertir_cola_larga", deshace_lote_id: res.lote?.id });
    const lotes = (await ok(listarLotes(esc.proyeccionId))).lotes;
    expect(lotes.find((l) => l.id === res.lote?.id)).toMatchObject({ estado: "revertido", filas_revertidas: 3 });
    expect((await ok(leerLote(esc.proyeccionId, res.lote?.id as string))).estado).toBe("revertido");
  });

  it("S2 (07g §13.1): con el perfil del autor borrado, el `set` de deshacer manda `decidido_por_id = null` con su nombre y la línea lleva `autor_borrado: true`", async () => {
    const res = await ok((await devolverAnio(Y)).r);
    // Se borra el perfil de Ana (la FK de la foto es `on delete set null`; la foto `anterior` conserva su id).
    base.tablas.perfiles = base.tablas.perfiles.filter((x) => x.id !== ANA);
    const sim = await ok<ResultadoLoteApi>(revertirLote(esc.proyeccionId, res.lote?.id as string, { lote_id: uuid("5"), simular: true }, ACTOR));
    expect(sim.filas.filter((f) => f.resultado === "aplicada").every((f) => f.autor_borrado === true)).toBe(true);
    const des = await ok<ResultadoLoteApi>(revertirLote(esc.proyeccionId, res.lote?.id as string, { lote_id: uuid("6"), simular: false, huella_simulacion: sim.huella_simulacion }, ACTOR));
    expect(des.filas.map((f) => [f.resultado, f.autor_borrado ?? null])).toEqual([
      ["aplicada", true],
      ["aplicada", true],
      ["aplicada", true],
    ]);
    expect(reg("GA", Y)).toMatchObject({ decidido: 400, origen: "propuesta", decidido_por_id: null, decidido_por_nombre: "Ana Planner" });
    const objetivo = (estadoDevolver.payloads.at(-1) as { filas: { registros: { objetivo: boolean; set: Fila }[] }[] }).filas[0].registros.find((r) => r.objetivo);
    expect(objetivo?.set).toMatchObject({ decidido_por_id: null, decidido_por_nombre: "Ana Planner" });
  });

  it("S2: con el perfil vivo se restaura su id y ninguna línea lleva `autor_borrado`", async () => {
    const res = await ok((await devolverAnio(Y)).r);
    const des = await ok<ResultadoLoteApi>(revertirLote(esc.proyeccionId, res.lote?.id as string, { lote_id: uuid("5"), simular: false }, ACTOR));
    expect(des.filas.some((f) => "autor_borrado" in f)).toBe(false);
    expect(reg("GA", Y).decidido_por_id).toBe(ANA);
  });

  it("lo decidido después no cambia (`cambiada_despues`); un segundo «Deshacer» no tiene nada que restaurar; un «Deshacer» no se deshace", async () => {
    const res = await ok((await devolverAnio(Y)).r);
    Object.assign(reg("GH", Y), { decidido: 520, origen: "manual", propuesta_al_decidir: 180, updated_at: "2026-11-21T10:00:00.000002+00:00" });
    const des = await ok<ResultadoLoteApi>(revertirLote(esc.proyeccionId, res.lote?.id as string, { lote_id: uuid("5"), simular: false }, ACTOR));
    const cod = new Map(des.filas.map((f) => [f.fila_id, f.codigo]));
    expect(cod.get(filaId("GH"))).toBe("cambiada_despues");
    expect(cod.get(filaId("GA"))).toBeNull();
    expect(reg("GH", Y)).toMatchObject({ decidido: 520, origen: "manual" });
    expect((await ok(listarLotes(esc.proyeccionId))).lotes.find((l) => l.id === res.lote?.id)?.estado).toBe("revertido_en_parte");
    // Otra vez: GA y GB ya restaurados (`ya_revertida`), GH decidida → nada que escribir.
    const otra = await falla(revertirLote(esc.proyeccionId, res.lote?.id as string, { lote_id: uuid("6"), simular: false }, ACTOR));
    expect(otra).toMatchObject({ status: 409, cuerpo: { codigo: "sin_filas_aplicables" } });
    const noRev = await falla(revertirLote(esc.proyeccionId, des.lote?.id as string, { lote_id: uuid("7"), simular: false }, ACTOR));
    expect(noRev).toMatchObject({ status: 409, cuerpo: { codigo: "no_revertible" } });
  });

  it("deshacer la confirmación entera (los dos años) por la ruta de confirmaciones", async () => {
    const conf = uuid("2");
    const sim27 = await simular(Y1, { confirmacion_id: conf });
    await ok((await devolverAnio(Y, undefined, { confirmacion_id: conf })).r);
    const items27 = (sim27.cola_larga?.candidatas ?? []).map((c) => ({ fila_id: c.fila_id, decidido_esperado: c.decidido }));
    const h27 = (await simular(Y1, { confirmacion_id: conf, items: items27 })).huella_simulacion;
    await ok(devolverColaLarga(esc.proyeccionId, cuerpo(Y1, { confirmacion_id: conf, simular: false, items: items27, huella_simulacion: h27 }), ACTOR));
    const r = await ok(revertirConfirmacion(esc.proyeccionId, conf, { lote_ids: [uuid("8"), uuid("9")], simular: false }, ACTOR));
    expect(r.map((x) => x.lote?.tipo)).toEqual(["revertir_cola_larga", "revertir_cola_larga"]);
    expect(reg("GA", Y)).toMatchObject({ decidido: 400, origen: "propuesta" });
    expect(reg("GA", Y1)).toMatchObject({ decidido: 430, origen: "propuesta", propuesta_al_decidir: 430 });
  });

  it("planificarDeshacerColaLarga y anteriorDeJson (puros): sin foto o fila ajena → fila_no_encontrada; foto con forma rara → null", () => {
    expect(anteriorDeJson({ decidido: 1 })).toBeNull();
    expect(anteriorDeJson(null)).toBeNull();
    const foto = { decidido: 400, origen: "propuesta", nota: null, propuesta_al_decidir: 400, decidido_por_id: ANA, decidido_por_nombre: "Ana", decidido_at: AT_DECISION, decision_lote_id: null, decision_ia_fila_id: null };
    expect(anteriorDeJson(foto)).toEqual(foto);
    expect(anteriorDeJson({ ...foto, origen: "otro" })).toBeNull();
    const registro = { id: "r1", updated_at: "t", activo: true, avisos: [], decidido: null, origen: null, propuesta_al_decidir: null, decision_ia_fila_id: null, propuesto: 180 };
    const filasMap = new Map([["f1", { fila_id: "f1", clave: "k1", gm_clave: "g", activa: true, es_base: true, registro }]]);
    const plan = planificarDeshacerColaLarga({ anio: Y, lineas: [{ fila_id: "f1", fila_clave: "k1", gm_clave: "g", anio: Y, anterior: anteriorDeJson(foto) }], seleccion: ["f1", "f9"], yaRevertidas: new Set(), filas: filasMap });
    expect(plan.map((p) => [p.resultado, p.codigo, p.valor])).toEqual([["aplicada", null, 400], ["rechazada", "fila_no_encontrada", null]]);
  });
});
