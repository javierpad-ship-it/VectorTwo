import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { estadoFalso } from "./curvas.fake-db";
import { clienteFalso, estado as base, reiniciar, type Fila } from "./proyeccion.fake-db";
import { aprobarCrecimientosFalsos, catalogoFalso, contexto, reiniciarContexto } from "./proyeccion.contexto-falso";

/**
 * 07k E2b, tarea B1 (R33): extraer la parte pura de `propagarTienda` y mudar `restaurarDecisionTienda` de la mesa a `decision.ts` no cambia NADA.
 * `decidirTienda` y `decidirFila` (fila de tienda) deben escribir exactamente lo mismo que la versión anterior (cada escritura, en orden, con su carga, y
 * cada respuesta) sobre el fixture sintético, y `restaurarDecisionTienda` (lo que usa `revertir_mesa`) debe dar el mismo registro. La referencia es el
 * resultado guardado de la versión anterior al refactor (`proyeccion.tienda-plan.golden.json`, generado sobre 9ea870f). Datos sintéticos.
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
import { PUT as decidirFilaRuta } from "@/app/api/proyeccion/proyecciones/[id]/filas/[filaId]/anios/[anio]/route";
import { PUT as decidirTiendaRuta } from "@/app/api/proyeccion/proyecciones/[id]/tiendas/[tiendaId]/anios/[anio]/route";
import { aplicarDecision, registroDe, restaurarDecision, restaurarDecisionTienda, type DecisionRestaurada } from "@/lib/proyeccion/decision";
import { basesSiguienteDeTienda, estadoFinalTienda, planTienda } from "@/lib/proyeccion/tienda-plan";
import { leerFilasConAnios, leerProyeccionDb, leerTiendasProyeccion } from "@/lib/proyeccion/consultas";
import { aFilaModelo } from "@/lib/proyeccion/persistencia";
import { cargarMatriz, contextoModelo, kDe, parametrosDe } from "@/lib/proyeccion/servicio-base";
import { construirVenta, AM, MARCA, N, tiendas as tiendasFixture } from "./proyeccion.fixture";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";

const GOLDEN = new URL("./proyeccion.tienda-plan.golden.json", import.meta.url);
const golden = JSON.parse(readFileSync(GOLDEN, "utf8")) as Record<string, unknown>;

/** Compara con lo guardado de la versión anterior al refactor (la referencia se generó una vez sobre 9ea870f y no se regenera). */
function igualQueAntes(nombre: string, actual: unknown) {
  expect(golden[nombre], `falta «${nombre}» en la referencia`).toBeDefined();
  expect(JSON.parse(JSON.stringify(actual)) as unknown).toEqual(golden[nombre]);
}

const URL_BASE = "http://localhost/api/proyeccion";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const ctxRuta = (id: string, extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, ...extra }) }) as never;
const filasDe = (tabla: string): Fila[] => base.tablas[tabla] ?? [];
const claveDe = (tienda: string, am: string) => `${tienda}|${N.denim}||${am}`;
const idFila = (clave: string) => filasDe("proyeccion_filas").find((f) => f.clave === clave)?.id as string;

async function nueva() {
  const r = await crear(enviar("POST", "/proyecciones", { nombre: "Proyección 2026–2027", parametros: { crecimiento_pct_defecto: 5 } }));
  expect(r.status).toBe(201);
  const cuerpo = (await r.json()) as { data: ProyeccionApi };
  base.tablas.marcas = [
    { id: MARCA.alfa, nombre: "ALFA" },
    { id: MARCA.delta, nombre: "DELTA" },
    { id: MARCA.beta, nombre: "BETA" },
  ];
  return cuerpo.data.id;
}

type Escritura = { tabla: string; modo: string; carga: Fila | Fila[] };
const TABLAS_DE_PROYECCION = new Set(["proyeccion_fila_anios", "proyeccion_tiendas", "proyeccion_filas", "proyecciones", "proyeccion_eventos"]);

/** Corre un paso y devuelve lo que se compara: estado, cuerpo de la respuesta y cada escritura de las tablas de la proyección, en orden. */
async function paso(fn: () => Promise<Response>) {
  const escrituras: Escritura[] = [];
  base.falloDeEscritura = (tabla, modo, carga) => {
    if (TABLAS_DE_PROYECCION.has(tabla)) escrituras.push({ tabla, modo, carga: structuredClone(carga) });
    return null;
  };
  const r = await fn();
  base.falloDeEscritura = null;
  return { status: r.status, cuerpo: (await r.json()) as unknown, escrituras };
}

const putFila = (id: string, clave: string, anio: number, cuerpo: unknown) => decidirFilaRuta(enviar("PUT", "/x", cuerpo), ctxRuta(id, { filaId: idFila(clave), anio: String(anio) }));
const putTienda = (id: string, tienda: string, anio: number, cuerpo: unknown) => decidirTiendaRuta(enviar("PUT", "/x", cuerpo), ctxRuta(id, { tiendaId: tienda, anio: String(anio) }));

/** Lo que lee el servicio, armado igual que él: proyección, filas activas en el modelo, totales de tienda y `ContextoModelo`. */
async function leerModelo(id: string) {
  const d = clienteFalso() as unknown as Parameters<typeof leerProyeccionDb>[0];
  const p = (await leerProyeccionDb(d, id)).data;
  if (!p) throw new Error("sin proyección");
  const Y = p.anio_en_curso;
  const k = kDe(p);
  const filas = (await leerFilasConAnios(d, id, { columnas: "completas", soloActivas: true })).data;
  const tiendas = (await leerTiendasProyeccion(d, id)).data;
  const foto = await cargarMatriz(d, p);
  if (foto.respuesta) throw new Error("sin foto");
  const modelos = filas.map((f) => aFilaModelo(f, k, Y));
  const ctx = contextoModelo(p, parametrosDe(p.parametros), catalogoFalso(), tiendas, modelos, foto.data);
  return { p, Y, modelos, tiendas, ctx };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T15:00:00.000Z"));
  reiniciar();
  reiniciarContexto();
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
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("R33 · decidirTienda da lo mismo que antes de extraer la función pura de propagarTienda", () => {
  it("total de una tienda nueva en Y (con B2), volver a la propuesta y aceptar la propuesta", async () => {
    const id = await nueva();
    igualQueAntes("tienda.T2.Y.manual", await paso(() => putTienda(id, "T2", 2026, { decidido: 400, origen: "manual", nota: "Tomo la de la tienda" })));
    igualQueAntes("tienda.T2.Y.volver", await paso(() => putTienda(id, "T2", 2026, { decidido: null })));
    igualQueAntes("tienda.T2.Y.propuesta", await paso(() => putTienda(id, "T2", 2026, { origen: "propuesta" })));
  });

  it("total en Y+1 con el total de Y decidido (otros años), y en Y después con el de Y+1 decidido", async () => {
    const id = await nueva();
    igualQueAntes("tienda.T3.Y.manual", await paso(() => putTienda(id, "T3", 2026, { decidido: 300, origen: "manual" })));
    igualQueAntes("tienda.T3.Y1.manual", await paso(() => putTienda(id, "T3", 2027, { decidido: 900, origen: "manual", nota: "Y+1" })));
    igualQueAntes("tienda.T3.Y.otra", await paso(() => putTienda(id, "T3", 2026, { decidido: 350, origen: "manual" })));
  });

  it("solo la rampa, y rampa con total", async () => {
    const id = await nueva();
    igualQueAntes("tienda.T3.Y.rampa", await paso(() => putTienda(id, "T3", 2026, { rampa: [0.5, 0.8] })));
    igualQueAntes("tienda.T4.Y1.rampa_total", await paso(() => putTienda(id, "T4", 2027, { decidido: 500, origen: "manual", rampa: [0.4, 0.7, 0.9] })));
  });
});

describe("R33 · decidirFila (fila de tienda) da lo mismo que antes", () => {
  it("fijar una fila sin total de la tienda, volver a la propuesta y aceptar la propuesta", async () => {
    const id = await nueva();
    igualQueAntes("fila.T2.Y.manual", await paso(() => putFila(id, claveDe("T2", AM.rec), 2026, { decidido: 300, origen: "manual" })));
    igualQueAntes("fila.T2.Y.volver", await paso(() => putFila(id, claveDe("T2", AM.rec), 2026, { decidido: null })));
    igualQueAntes("fila.T2.Y.propuesta", await paso(() => putFila(id, claveDe("T2", AM.rec), 2026, { origen: "propuesta" })));
  });

  it("fijar una fila con total decidido mueve el total sin reescalar las demás (mover), en Y y en Y+1", async () => {
    const id = await nueva();
    igualQueAntes("mover.T2.Y.total", await paso(() => putTienda(id, "T2", 2026, { decidido: 400, origen: "manual" })));
    igualQueAntes("mover.T2.Y.fila", await paso(() => putFila(id, claveDe("T2", AM.rec), 2026, { decidido: 380, origen: "manual", nota: "a mano" })));
    igualQueAntes("mover.T3.Y1.total", await paso(() => putTienda(id, "T3", 2027, { decidido: 700, origen: "manual" })));
    igualQueAntes("mover.T3.Y1.fila", await paso(() => putFila(id, claveDe("T3", AM.rec), 2027, { decidido: 600, origen: "manual" })));
    igualQueAntes("mover.T2.Y.fila_volver", await paso(() => putFila(id, claveDe("T2", AM.rec), 2026, { decidido: null })));
  });
});

describe("R33 · restaurarDecisionTienda (la que usa revertir_mesa) da lo mismo tras mudarse a decision.ts", () => {
  it("la mesa ya no la define: la importa de decision.ts (una sola copia para la mesa y el deshacer)", () => {
    const mesa = readFileSync(new URL("../src/lib/mesa/servicio-escribir.ts", import.meta.url), "utf8");
    expect(mesa).not.toMatch(/function restaurarDecisionTienda\b/);
    expect(mesa).toMatch(/import \{[^}]*\brestaurarDecisionTienda\b[^}]*\} from "@\/lib\/proyeccion\/decision"/);
    expect(mesa.match(/restaurarDecisionTienda\(/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it("sin decisión, con una cifra manual, con una propuesta aceptada vieja y con una escalada, en Y y en Y+1", async () => {
    const id = await nueva();
    // Un total en T2 deja escaladas y una fila fijada: así se restaura sobre registros con decisión.
    await putTienda(id, "T2", 2026, { decidido: 400, origen: "manual" });
    await putFila(id, claveDe("T3", AM.rec), 2027, { decidido: 250, origen: "manual" });
    const { Y, modelos, ctx } = await leerModelo(id);
    const anteriores: Record<string, DecisionRestaurada> = {
      nulo: { decidido: null, origen: null, nota: null, propuesta_al_decidir: null, decidido_por_nombre: null, decidido_at: null },
      manual: { decidido: 123.6, origen: "manual", nota: "a mano", propuesta_al_decidir: 99, decidido_por_nombre: "Ana", decidido_at: "2026-09-01T10:00:00.000Z" },
      propuesta: { decidido: 77, origen: "propuesta", nota: null, propuesta_al_decidir: 77, decidido_por_nombre: "Luis", decidido_at: "2026-08-01T10:00:00.000Z" },
      escalada: { decidido: 55, origen: "escalada", nota: "n", propuesta_al_decidir: 60, decidido_por_nombre: null, decidido_at: null },
      sin_origen: { decidido: -4, origen: null, nota: null, propuesta_al_decidir: null, decidido_por_nombre: null, decidido_at: null },
    };
    const deTienda = modelos.filter((f) => f.tienda_id === "T2" || f.tienda_id === "T3").sort((a, b) => a.clave.localeCompare(b.clave));
    expect(deTienda.length).toBeGreaterThan(0);
    const resultado: Record<string, unknown> = {};
    for (const f of deTienda) {
      for (const anio of [Y, Y + 1]) {
        for (const [nombre, ant] of Object.entries(anteriores)) {
          const r = restaurarDecisionTienda(f, anio, ant, ctx);
          resultado[`${f.clave}#${anio}#${nombre}`] = { registro: registroDe(r, anio) ?? null, otros: r.registros.filter((x) => x.anio !== anio) };
        }
      }
    }
    // Una fila base no es de tienda: la función la trata igual (no mira `tienda_id`); se guarda también para que la mudanza no cambie eso.
    const unaBase = modelos.find((f) => f.tienda_id === null);
    if (unaBase) resultado.base = registroDe(restaurarDecisionTienda(unaBase, Y, anteriores.manual, ctx), Y) ?? null;
    igualQueAntes("restaurarDecisionTienda", resultado);
  });
});

describe("B1 · restaurarDecision y restaurarDecisionTienda con crecimiento_pct opcional (I2, §12.4.4)", () => {
  const SIN: DecisionRestaurada = { decidido: null, origen: null, nota: null, propuesta_al_decidir: null, decidido_por_nombre: null, decidido_at: null };
  const MANUAL: DecisionRestaurada = { decidido: 2400, origen: "manual", nota: "a mano", propuesta_al_decidir: 2300, decidido_por_nombre: "Ana", decidido_at: "2026-09-01T10:00:00.000Z" };

  it("fila base en Y+1: sin crecimiento no rehace la propuesta; con crecimiento lo repone y rehace la propuesta como aplicarDecision", async () => {
    const id = await nueva();
    const { Y, modelos, ctx } = await leerModelo(id);
    const baseRec = modelos.find((f) => f.clave === `|${N.denim}||${AM.rec}`);
    if (!baseRec) throw new Error("sin fila base");
    const tiendasDeLaFila = modelos.filter((f) => f.tienda_id !== null && f.clave.endsWith(`|${N.denim}||${AM.rec}`));
    const antes = registroDe(baseRec, Y + 1);
    if (!antes) throw new Error("sin Y+1");

    const igual = restaurarDecision(baseRec, tiendasDeLaFila, Y + 1, SIN, ctx);
    expect(registroDe(igual, Y + 1)).toMatchObject({ propuesto: antes.propuesto, crecimiento_pct: antes.crecimiento_pct, decidido: null });
    expect(registroDe(igual, Y)).toEqual(registroDe(baseRec, Y));

    const conPct = restaurarDecision(baseRec, tiendasDeLaFila, Y + 1, SIN, ctx, 25);
    const comoAplicar = aplicarDecision(baseRec, tiendasDeLaFila, Y + 1, { decidido: null, origen: "propuesta", crecimiento_pct: 25 }, ctx);
    const r = registroDe(conPct, Y + 1);
    expect(r?.crecimiento_pct).toBe(25);
    expect(r?.propuesto).toBe(registroDe(comoAplicar, Y + 1)?.propuesto);
    expect(r?.propuesto).not.toBe(antes.propuesto);
    // El año en curso no se toca.
    expect(registroDe(conPct, Y)).toEqual(registroDe(baseRec, Y));

    // Con una cifra decidida se conserva tal cual (su propuesta_al_decidir de la foto), aunque la propuesta se rehaga; `null` repone «sin crecimiento propio».
    const decidida = registroDe(restaurarDecision(baseRec, tiendasDeLaFila, Y + 1, MANUAL, ctx, 25), Y + 1);
    expect(decidida).toMatchObject({ decidido: 2400, origen: "manual", nota: "a mano", propuesta_al_decidir: 2300, crecimiento_pct: 25, decidido_por_nombre: "Ana" });
    expect(decidida?.meses?.reduce((a, b) => a + b, 0)).toBe(2400);
    const conPctNulo = registroDe(restaurarDecision(restaurarDecision(baseRec, tiendasDeLaFila, Y + 1, SIN, ctx, 25), tiendasDeLaFila, Y + 1, SIN, ctx, null), Y + 1);
    expect(conPctNulo?.crecimiento_pct).toBeNull();
    expect(conPctNulo?.propuesto).toBe(antes.propuesto);
  });

  it("fila base en Y: el crecimiento se repone y la base de Y+1 se rehace como siempre (B2)", async () => {
    const id = await nueva();
    const { Y, modelos, ctx } = await leerModelo(id);
    const baseRec = modelos.find((f) => f.clave === `|${N.denim}||${AM.rec}`);
    if (!baseRec) throw new Error("sin fila base");
    const tiendasDeLaFila = modelos.filter((f) => f.tienda_id !== null && f.clave.endsWith(`|${N.denim}||${AM.rec}`));
    const sin = restaurarDecision(baseRec, tiendasDeLaFila, Y, MANUAL, ctx);
    const con = restaurarDecision(baseRec, tiendasDeLaFila, Y, MANUAL, ctx, 7);
    expect(registroDe(con, Y)?.crecimiento_pct).toBe(7);
    expect(registroDe(sin, Y)?.crecimiento_pct).toBe(registroDe(baseRec, Y)?.crecimiento_pct);
    expect(registroDe(con, Y + 1)).toEqual(registroDe(sin, Y + 1));
  });

  it("fila de tienda: sin crecimiento conserva el del registro; con él lo repone y no toca los otros años", async () => {
    const id = await nueva();
    const { Y, modelos, ctx } = await leerModelo(id);
    const t3 = modelos.find((f) => f.clave === claveDe("T3", AM.rec));
    if (!t3) throw new Error("sin fila de T3");
    const sin = restaurarDecisionTienda(t3, Y + 1, MANUAL, ctx);
    const con = restaurarDecisionTienda(t3, Y + 1, MANUAL, ctx, 12);
    expect(registroDe(sin, Y + 1)?.crecimiento_pct).toBe(registroDe(t3, Y + 1)?.crecimiento_pct);
    expect(registroDe(con, Y + 1)).toEqual({ ...registroDe(sin, Y + 1), crecimiento_pct: 12 });
    expect(registroDe(con, Y)).toEqual(registroDe(t3, Y));
    expect(registroDe(restaurarDecisionTienda(con, Y + 1, MANUAL, ctx, null), Y + 1)?.crecimiento_pct).toBeNull();
    // Un año sin registro deja la fila igual.
    expect(restaurarDecisionTienda(t3, Y + 5, MANUAL, ctx, 12)).toBe(t3);
  });
});

describe("B1 · planTienda (la parte pura de propagarTienda) y el estado final por (tienda, año)", () => {
  const FIRMA = { id: "00000000-0000-4000-8000-0000000000aa", nombre: "Ana", at: "2026-10-15T15:00:00.000Z", evento_id: "00000000-0000-4000-8000-0000000000ee" };

  it("reescalar: el total queda en lo decidido, las escaladas suman el resto y no se muta lo leído", async () => {
    const id = await nueva();
    const { Y, modelos, tiendas, ctx } = await leerModelo(id);
    const congelado = JSON.stringify({ modelos, tiendas });
    const plan = planTienda({ modelos: modelos.filter((f) => f.tienda_id === "T3"), totales: tiendas, ctx, tiendaId: "T3", anio: Y, decision: { decidido: 300, origen: "manual", nota: "n" }, firma: FIRMA });
    expect(JSON.stringify({ modelos, tiendas })).toBe(congelado);
    expect(plan.anios).toEqual([Y, Y + 1]);
    expect(plan.maduras).toBeNull();
    const total = plan.totales.find((t) => t.anio === Y)?.cambio;
    expect(total).toMatchObject({ decidido: 300, origen: "manual", nota: "n", decidido_at: FIRMA.at, decidido_por_id: FIRMA.id, decidido_por_nombre: "Ana", evento_id: FIRMA.evento_id });
    // El total de Y+1 solo cambia vendido/propuesto (no su decisión).
    expect(Object.keys(plan.totales.find((t) => t.anio === Y + 1)?.cambio ?? {}).sort()).toEqual(["propuesto", "vendido"]);
    expect(estadoFinalTienda(plan, tiendas, "T3", Y)).toEqual({ decidido: 300, suma_fijadas: 0, suma_vigente: 300 });
    // Sin total en ese año (la tienda no está): null.
    expect(estadoFinalTienda(plan, tiendas, "T3", Y + 7)).toBeNull();
  });

  it("mover: el total pasa al valor movido y las demás filas no se reescalan; el estado final cumple Σ fijadas ≤ D", async () => {
    const id = await nueva();
    await putTienda(id, "T2", 2026, { decidido: 400, origen: "manual" });
    await putFila(id, claveDe("T2", AM.rec), 2026, { decidido: 380, origen: "manual" });
    const { Y, modelos, tiendas, ctx } = await leerModelo(id);
    const deT2 = modelos.filter((f) => f.tienda_id === "T2");
    const plan = planTienda({ modelos: deT2, totales: tiendas, ctx, tiendaId: "T2", anio: Y, decision: null, mover: { decidido: 450, nota: "m" }, firma: FIRMA });
    for (const f of deT2) expect(registroDe(plan.filas.find((x) => x.clave === f.clave) ?? f, Y)).toEqual(registroDe(f, Y));
    const e = estadoFinalTienda(plan, tiendas, "T2", Y);
    expect(e?.decidido).toBe(450);
    expect(e && e.decidido !== null && e.suma_fijadas <= e.decidido).toBe(true);
    expect(e?.suma_fijadas).toBe(380);
  });

  it("sin decisión (fila_tienda): conserva el total leído y su firma, y B2 rehace la base de Y+1 de las claves de la tienda", async () => {
    const id = await nueva();
    await putTienda(id, "T2", 2026, { decidido: 400, origen: "manual" });
    const { Y, modelos, tiendas, ctx } = await leerModelo(id);
    const deT2 = modelos.filter((f) => f.tienda_id === "T2");
    const plan = planTienda({ modelos: deT2, totales: tiendas, ctx, tiendaId: "T2", anio: Y, decision: null, firma: FIRMA });
    const total = plan.totales.find((t) => t.anio === Y)?.cambio ?? {};
    expect(Object.keys(total).sort()).toEqual(["propuesto", "vendido"]);
    expect(estadoFinalTienda(plan, tiendas, "T2", Y)?.decidido).toBe(400);
    expect(plan.clavesBase).toContain(`|${N.denim}||${AM.rec}`);
    expect(plan.gmlIdsBase).toEqual([...new Set(plan.clavesBase.map((c) => c.split("|")[1]))]);
    const bases = basesSiguienteDeTienda(modelos, plan.filas, plan.clavesBase, ctx);
    expect(bases.length).toBeGreaterThan(0);
    for (const b of bases) expect(plan.clavesBase).toContain(b.clave);
    for (const b of bases) expect(registroDe(b, Y + 1)).toBeDefined();
  });
});
