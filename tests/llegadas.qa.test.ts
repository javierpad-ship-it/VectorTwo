import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { cierresDelDetalle, llegadasVencidas, planCerrar, recortarCierres, sigueVencidaTras, vencidoSinEmbarque, type LlegadaCompra, type LlegadaEmbarque } from "@/lib/compras/agrupadores/llegadas";
import type { ContextoMovimiento } from "@/lib/compras/agrupadores/movimiento";
import { ingresoDeEmbarque, sinEmbarque } from "@/lib/compras/agrupadores/tarjetas";
import { esEntregaVencida, pendientesPorEntrega } from "@/lib/compras/pendientes";
import { ingresosDeRecepciones } from "@/lib/compras/recepciones";
import { kPrimaDe } from "@/lib/compras/servicio";
import { hastaPorDefecto } from "@/lib/curvas/anios";
import { ID, K_PRIMA_EJEMPLO, ctxEjemplo, entradaDe, recepcionDeCierre } from "./llegadas.soporte";

/**
 * Ficha 08e, hallazgos de QA sobre la lógica pura (sin base; datos inventados del ejemplo de §2, `tests/llegadas.soporte.ts`):
 *  - A: «Sin embarque» cuenta lo vencido con el MISMO pendiente FIFO que «Por cerrar».
 *  - C: una asignación con mes de ingreso > k' y entrega ≤ k' (el flujo la espera en k'+1) está vencida, en la lista y en la insignia.
 *  - D: «Cerradas en los últimos 60 días» sin corte silencioso.
 *  - E: reprogramar un paquete hace la comprobación final `sigueVencidaTras` (sobre las asignaciones de ese paquete).
 *  - §5.5: el cierre del detalle del embarque y de sus paquetes (`cierresDelDetalle`).
 *  - R-11 (TS): k' avanza y k' retrocede con recepciones dirigidas (`pendientesPorEntrega` v4).
 *  - R-13: deshacer con saldo cerrado (la parte TS; el handler y la base, en `llegadas.handlers.test.ts` y `scripts/humo-0050.sql`).
 *  - R-17: `kPrimaDe` = `flujo_k_prima` sobre el mismo juego de cargas.
 */

const embarqueDe = (grupos: readonly (LlegadaEmbarque | LlegadaCompra)[], id: string) => grupos.find((g): g is LlegadaEmbarque => g.tipo === "embarque" && g.embarque.id === id);
const compraDe = (grupos: readonly (LlegadaEmbarque | LlegadaCompra)[], id: string) => grupos.find((g): g is LlegadaCompra => g.tipo === "compra" && g.compra.id === id);
const entradaSinAsignar = (ctx: ContextoMovimiento) => ({ compras: ctx.compras, lineas: ctx.lineas, entregas: ctx.entregas, asignaciones: ctx.asignaciones, recepciones: ctx.recepciones });

// ─── A ───

describe("A: «Sin embarque» cuenta lo vencido igual que «Por cerrar» (pendiente FIFO)", () => {
  /** C-000052 solo con su línea 1 (200 u en oct, sin embarque) y una recepción MANUAL heredada de 150 en oct. */
  const ctxA = (): ContextoMovimiento => {
    const ctx = ctxEjemplo();
    return {
      ...ctx,
      lineas: ctx.lineas.filter((l) => l.id !== ID.l52b).map((l) => (l.id === ID.l52a ? { ...l, unidades_recibidas: 150 } : l)),
      entregas: ctx.entregas.filter((e) => e.id !== ID.e52Nov),
      recepciones: [...ctx.recepciones, { id: "ac000000-0000-4000-8000-000000000099", linea_id: ID.l52a, recibida_periodo: "2026-10", unidades: 150, fecha_recepcion: "2026-10-12", origen: "manual" }],
    };
  };

  it("línea de 200 u en oct con 150 recibidas a mano en oct: lo sin asignar sigue en 200, pero lo vencido es 50 en la tarjeta y en la pestaña", () => {
    const ctx = ctxA();
    const entrada = entradaDe(ctx);
    const porCerrar = compraDe(llegadasVencidas(entrada).grupos, ID.c52);
    expect(porCerrar).toMatchObject({ vencido: 50, meses: ["2026-10"] });
    const vencido = vencidoSinEmbarque(entrada);
    expect(vencido).toEqual({ compras_vencidas: 1, unidades_vencidas: 50 });
    const tarjeta = sinEmbarque(entradaSinAsignar(ctx), vencido);
    // Lo sin asignar (regla de «Sin agrupador», 08f) no descuenta lo recibido: 200 en oct.
    expect(tarjeta.por_mes).toEqual([{ mes: "2026-10", unidades: 200 }]);
    // Lo vencido sale de «Por cerrar»: 1 compra, 50 u (no 200).
    expect([tarjeta.compras_vencidas, tarjeta.unidades_vencidas]).toEqual([1, 50]);
  });

  it("equivalencia: para cualquier k', compras_vencidas = tarjetas de compra en «Por cerrar» y unidades_vencidas = su vencido", () => {
    for (const ctx of [ctxEjemplo(), ctxA()]) {
      for (const k of ["2026-09", "2026-10", "2026-11", "2027-01"]) {
        const entrada = entradaDe(ctx, k);
        const compras = llegadasVencidas(entrada).grupos.filter((g): g is LlegadaCompra => g.tipo === "compra");
        expect(vencidoSinEmbarque(entrada), `k' ${k}`).toEqual({ compras_vencidas: compras.length, unidades_vencidas: compras.reduce((s, g) => s + g.vencido, 0) });
      }
    }
  });

  it("sin nada vencido (o sin pasarle lo vencido), ceros", () => {
    expect(vencidoSinEmbarque(entradaDe(ctxEjemplo(), "2026-09"))).toEqual({ compras_vencidas: 0, unidades_vencidas: 0 });
    expect(sinEmbarque(entradaSinAsignar(ctxEjemplo()))).toMatchObject({ compras_vencidas: 0, unidades_vencidas: 0 });
  });
});

// ─── C ───

describe("C: asignación con mes de ingreso > k' y entrega ≤ k' (el flujo la espera en k'+1)", () => {
  /** 261102 pasa a ingresar en dic-2026 (> k'), pero su asignación de C-000040 sigue en la entrega de oct (desalineada). */
  const ctxC = (): ContextoMovimiento => {
    const ctx = ctxEjemplo();
    return { ...ctx, embarques: ctx.embarques.map((e) => (e.id === ID.e261102 ? { ...e, fecha_llegada_estimada: "2026-12-10", periodo_llegada: "2026-12" } : e)) };
  };

  it("está en «Por cerrar» con el mes de su entrega, se puede cerrar en ese mes y no figura como «no vencido»", () => {
    const entrada = entradaDe(ctxC());
    const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261102);
    // 400 asignadas − 150 heredadas (FIFO) = 250.
    expect(g).toMatchObject({ vencido: 250, meses: ["2026-10"], desalineadas: 0, no_vencido: [] });
    expect(g?.recepciones).toEqual([{ compra_id: ID.c40, linea_id: ID.l40, entrega_id: ID.e40Oct, asignacion_id: ID.a40, unidades: 250, periodo: "2026-10" }]);
    const plan = planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261102, revision: 1 }] }, entrada);
    expect(plan).toMatchObject({ ok: true, unidades: 250 });
  });

  it("la insignia de 08f dice «Ingreso vencido» (misma regla): el embarque está en la lista si y solo si su tarjeta lo dice", () => {
    for (const k of ["2026-09", "2026-10", "2026-11", "2027-01"]) {
      const entrada = entradaDe(ctxC(), k);
      const ll = llegadasVencidas(entrada);
      for (const x of entrada.embarques) {
        const ingreso = ingresoDeEmbarque({ estado: x.embarque.estado, periodo_llegada: x.embarque.mes, fecha_llegada_estimada: x.embarque.fecha_llegada_estimada }, x.asignaciones, { k_prima: k, hoy: "2026-12-04" });
        expect(embarqueDe(ll.grupos, x.embarque.id) !== undefined, `${x.embarque.codigo} con k' ${k}`).toBe(ingreso.estado === "ingreso_vencido");
      }
    }
    const x = entradaDe(ctxC()).embarques.find((e) => e.embarque.id === ID.e261102);
    const ingreso = x && ingresoDeEmbarque({ estado: x.embarque.estado, periodo_llegada: x.embarque.mes, fecha_llegada_estimada: x.embarque.fecha_llegada_estimada }, x.asignaciones, { k_prima: K_PRIMA_EJEMPLO, hoy: "2026-12-04" });
    // El desglose por mes de ingreso no cambia (dic); la insignia sí.
    expect(ingreso).toMatchObject({ estado: "ingreso_vencido", por_mes: [{ mes: "2026-12", unidades: 250, paquetes: [] }] });
  });

  it("QA H1: reprogramar a una fecha del MISMO mes de destino no mueve la entrega → sigue_vencida; a un mes posterior, no", () => {
    const entrada = entradaDe(ctxC());
    const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261102) as LlegadaEmbarque;
    const asignaciones = entrada.embarques.find((x) => x.embarque.id === ID.e261102)?.asignaciones ?? [];
    const mismoMes = sigueVencidaTras(g, asignaciones, { fecha_ingreso_stock: "2026-12-20", paquetes: [] }, K_PRIMA_EJEMPLO);
    expect(mismoMes).toMatchObject({ motivo: "sigue_vencida" });
    expect(mismoMes?.detalle).toContain("por la fecha de su entrega (oct-2026)");
    expect(sigueVencidaTras(g, asignaciones, { fecha_ingreso_stock: "2027-01-05", paquetes: [] }, K_PRIMA_EJEMPLO)).toBeNull();
  });

  it("sin la entrega en un mes ≤ k' (alineada en dic), no está vencida", () => {
    const ctx = ctxC();
    const alineada = { ...ctx, entregas: ctx.entregas.map((e) => (e.id === ID.e40Oct ? { ...e, periodo: "2026-12" } : e)) };
    expect(embarqueDe(llegadasVencidas(entradaDe(alineada)).grupos, ID.e261102)).toBeUndefined();
  });
  /** El caso inverso (M1, «manda la entrega»): T2 de 261101 ingresa en nov (≤ k') pero su entrega sigue en ene-2027. */
  const ctxInverso = (): ContextoMovimiento => {
    const ctx = ctxEjemplo();
    return { ...ctx, paquetes: ctx.paquetes.map((p) => (p.id === ID.t2 ? { ...p, fecha_ingreso_estimada: "2026-11-25", periodo_ingreso: "2026-11" } : p)) };
  };

  it("M1: con ingreso ≤ k' y entrega > k' NO vence (la base respondería no_vencida): fuera del vencido, de la insignia y del plan", () => {
    for (const k of ["2026-09", "2026-10", "2026-11", "2027-01"]) {
      const entrada = entradaDe(ctxInverso(), k);
      const ll = llegadasVencidas(entrada);
      for (const x of entrada.embarques) {
        const ingreso = ingresoDeEmbarque({ estado: x.embarque.estado, periodo_llegada: x.embarque.mes, fecha_llegada_estimada: x.embarque.fecha_llegada_estimada }, x.asignaciones, { k_prima: k, hoy: "2026-12-04" });
        expect(embarqueDe(ll.grupos, x.embarque.id) !== undefined, `${x.embarque.codigo} con k' ${k}`).toBe(ingreso.estado === "ingreso_vencido");
      }
    }
    const entrada = entradaDe(ctxInverso());
    const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261101) as LlegadaEmbarque;
    expect(g).toMatchObject({ vencido: 300, desalineadas: 0, no_vencido: [{ mes: "2027-01", unidades: 200, paquetes: ["T2"] }] });
    // Ninguna recepción de cierre de T2: todas en una entrega ≤ k'.
    expect(g.recepciones.every((r) => r.periodo <= K_PRIMA_EJEMPLO && r.asignacion_id !== ID.aT2)).toBe(true);
    const plan = planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261101, revision: 1 }] }, entrada);
    expect(plan).toMatchObject({ ok: true, unidades: 300 });
    // El paquete solo: nada vencido (no un no_vencida de la base).
    expect(planCerrar({ grupos: [{ tipo: "paquete", paquete_id: ID.t2, revision_embarque: 1 }] }, entrada)).toMatchObject({ ok: false, motivo: "sin_vencido" });
  });

  it("QA H1 + M1: reprogramar el embarque no exige mover lo que no vence (T2 con ingreso propio en nov y entrega en ene)", () => {
    const entrada = entradaDe(ctxInverso());
    const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261101) as LlegadaEmbarque;
    const asignaciones = entrada.embarques.find((x) => x.embarque.id === ID.e261101)?.asignaciones ?? [];
    expect(sigueVencidaTras(g, asignaciones, { fecha_ingreso_stock: "2026-12-05", paquetes: [] }, K_PRIMA_EJEMPLO)).toBeNull();
  });
});

// ─── D ───

describe("D: «Cerradas en los últimos 60 días» sin corte silencioso", () => {
  const filas = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `cierre-${i}` }));

  it("por debajo del tope van todas (también las que pasan de 100) y no hay marca", () => {
    const r = recortarCierres(filas(150), 1000);
    expect(r.filas).toHaveLength(150);
    expect(r.filas.at(-1)?.id).toBe("cierre-149");
    expect(r.truncado).toBe(false);
    expect(recortarCierres(filas(1000), 1000)).toMatchObject({ truncado: false });
  });

  it("por encima del tope se cortan las más viejas y `truncado` lo dice", () => {
    const r = recortarCierres(filas(1001), 1000);
    expect(r.filas).toHaveLength(1000);
    expect(r.filas[0].id).toBe("cierre-0");
    expect(r.truncado).toBe(true);
    expect(recortarCierres([], 1000)).toEqual({ filas: [], truncado: false });
  });
});

// ─── E ───

describe("E: reprogramar un paquete termina con `sigueVencidaTras` sobre SUS asignaciones", () => {
  it("T1 de 261101 al 05-dic: nada de T1 sigue vencido; lo directo del embarque (no se mueve) no cuenta para el paquete", () => {
    const entrada = entradaDe(ctxEjemplo());
    const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261101) as LlegadaEmbarque;
    const todas = entrada.embarques.find((x) => x.embarque.id === ID.e261101)?.asignaciones ?? [];
    const delPaquete = todas.filter((a) => a.paquete?.id === ID.t1);
    const cambio = { paquetes: [{ id: ID.t1, fecha_ingreso: "2026-12-05" }] };
    expect(sigueVencidaTras(g, delPaquete, cambio, K_PRIMA_EJEMPLO)).toBeNull();
    // Con todas las del embarque, las 200 directas (nov) seguirían vencidas: por eso el servicio filtra por paquete.
    expect(sigueVencidaTras(g, todas, cambio, K_PRIMA_EJEMPLO)).toMatchObject({ motivo: "sigue_vencida" });
  });

  it("con llegada real en un mes ≤ k', una fecha bajo el piso no saca al paquete de k' (sigue_vencida)", () => {
    const ctx = ctxEjemplo();
    const real = { ...ctx, embarques: ctx.embarques.map((e) => (e.id === ID.e261101 ? { ...e, fecha_llegada_real: "2026-11-25", periodo_llegada: "2026-11" } : e)) };
    const entrada = entradaDe(real);
    const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261101) as LlegadaEmbarque;
    const delPaquete = (entrada.embarques.find((x) => x.embarque.id === ID.e261101)?.asignaciones ?? []).filter((a) => a.paquete?.id === ID.t1);
    expect(sigueVencidaTras(g, delPaquete, { paquetes: [{ id: ID.t1, fecha_ingreso: "2026-11-01" }] }, K_PRIMA_EJEMPLO)).toMatchObject({ motivo: "sigue_vencida" });
    expect(sigueVencidaTras(g, delPaquete, { paquetes: [{ id: ID.t1, fecha_ingreso: "2026-12-05" }] }, K_PRIMA_EJEMPLO)).toBeNull();
  });
});

// ─── §5.5 · el cierre en el detalle del embarque ───

describe("§5.5: el cierre vigente del embarque y de sus paquetes (cierresDelDetalle)", () => {
  const cierre = (id: string, tipo: string, at: string, extra: { paquete_id?: string | null; estado_embarque_despues?: string | null } = {}) => ({
    id,
    tipo,
    paquete_id: extra.paquete_id ?? null,
    estado_embarque_despues: extra.estado_embarque_despues ?? null,
    created_at: at,
    perfil_id: `perfil-${id}`,
    usuario_nombre: `Persona ${id}`,
  });
  const paqueteDeAsignacion = new Map<string, string | null>([
    ["a-directa", null],
    ["a-t1", "t1"],
    ["a-t2", "t2"],
  ]);

  it("embarque: el más reciente que lo pasó a recibido (de tipo embarque o paquete); los que no lo pasaron no cuentan", () => {
    const r = cierresDelDetalle({
      cierres: [
        cierre("k1", "paquete", "2026-12-01T10:00:00.000Z", { paquete_id: "t1" }),
        cierre("k2", "embarque", "2026-12-03T10:00:00.000Z", { estado_embarque_despues: "recibido" }),
        cierre("k3", "paquete", "2026-12-04T10:00:00.000Z", { paquete_id: "t2", estado_embarque_despues: null }),
      ],
      recepciones: [],
      paqueteDeAsignacion,
      sinPendiente: new Set(),
    });
    expect(r.embarque).toEqual({ at: "2026-12-03T10:00:00.000Z", por: { perfil_id: "perfil-k2", nombre: "Persona k2" } });
    expect(cierresDelDetalle({ cierres: [cierre("k1", "paquete", "2026-12-01T10:00:00.000Z", { paquete_id: "t1", estado_embarque_despues: "recibido" })], recepciones: [], paqueteDeAsignacion, sinPendiente: new Set() }).embarque?.por.nombre).toBe("Persona k1");
    expect(cierresDelDetalle({ cierres: [], recepciones: [], paqueteDeAsignacion, sinPendiente: new Set() })).toEqual({ embarque: null, paquetes: new Map() });
  });

  it("paquete: uno de tipo paquete suyo o uno de tipo embarque con recepciones en sus asignaciones; solo si ya no le queda pendiente", () => {
    const r = cierresDelDetalle({
      cierres: [
        cierre("k1", "paquete", "2026-12-01T10:00:00.000Z", { paquete_id: "t1" }),
        cierre("k2", "embarque", "2026-12-03T10:00:00.000Z", { estado_embarque_despues: "recibido" }),
      ],
      recepciones: [
        { cierre_id: "k2", asignacion_id: "a-directa" },
        { cierre_id: "k2", asignacion_id: "a-t2" },
        { cierre_id: null, asignacion_id: "a-t1" },
      ],
      paqueteDeAsignacion,
      sinPendiente: new Set(["t1", "t2", "t3"]),
    });
    expect(r.paquetes.get("t1")?.por.nombre).toBe("Persona k1");
    // El de tipo embarque solo marca los paquetes donde cayeron sus recepciones.
    expect(r.paquetes.get("t2")?.por.nombre).toBe("Persona k2");
    expect(r.paquetes.has("t3")).toBe(false);
    // Con pendiente, no hay rótulo aunque haya un cierre suyo.
    const conPendiente = cierresDelDetalle({ cierres: [cierre("k1", "paquete", "2026-12-01T10:00:00.000Z", { paquete_id: "t1" })], recepciones: [], paqueteDeAsignacion, sinPendiente: new Set() });
    expect(conPendiente.paquetes.size).toBe(0);
  });

  it("si un paquete tiene dos cierres vigentes, manda el más reciente", () => {
    const r = cierresDelDetalle({
      cierres: [cierre("k1", "paquete", "2026-12-01T10:00:00.000Z", { paquete_id: "t1" }), cierre("k2", "embarque", "2026-12-05T10:00:00.000Z")],
      recepciones: [{ cierre_id: "k2", asignacion_id: "a-t1" }],
      paqueteDeAsignacion,
      sinPendiente: new Set(["t1"]),
    });
    expect(r.paquetes.get("t1")?.at).toBe("2026-12-05T10:00:00.000Z");
  });
});

// ─── R-11 (lado TS) ───

describe("R-11: k' que cambia, con recepciones dirigidas (pendientesPorEntrega v4)", () => {
  // Línea de 500: nov 300 (cerrada sin mover stock con k' = nov: recepción dirigida de 300 en nov) y dic 200.
  const linea = { unidades: 500, unidades_canceladas: 0 };
  const entregas = [
    { id: "nov", periodo: "2026-11", unidades: 300 },
    { id: "dic", periodo: "2026-12", unidades: 200 },
  ];
  const cierreNov = { id: "c", recibida_periodo: "2026-11", unidades: 300, fecha_recepcion: "2026-11-30", entrega_id: "nov" };
  const pendientes = pendientesPorEntrega(linea, entregas, [cierreNov]);
  const pendienteDe = (id: string) => pendientes.entregas.find((e) => e.id === id) as (typeof pendientes.entregas)[number];

  it("el pendiente no depende de k': la entrega cerrada queda en 0 y la otra intacta", () => {
    expect(pendientes.entregas.map((e) => [e.id, e.pendiente])).toEqual([["nov", 0], ["dic", 200]]);
  });

  it("k' avanza (nov → dic): el cierre sigue valiendo (nov no vuelve a vencer ni suma al flujo); solo vence lo nuevo (dic)", () => {
    expect(esEntregaVencida(pendienteDe("nov"), "2026-11")).toBe(false);
    expect(esEntregaVencida(pendienteDe("dic"), "2026-11")).toBe(false);
    expect(esEntregaVencida(pendienteDe("nov"), "2026-12")).toBe(false);
    expect(esEntregaVencida(pendienteDe("dic"), "2026-12")).toBe(true);
    expect(ingresosDeRecepciones([cierreNov], "2026-11")).toEqual([]);
    expect(ingresosDeRecepciones([cierreNov], "2026-12")).toEqual([]);
  });

  it("k' retrocede (se retira nov: k' = oct): la recepción de cierre de nov suma 300 u en nov como ingreso; nada se reabre solo", () => {
    expect(ingresosDeRecepciones([cierreNov], "2026-10")).toEqual([{ periodo: "2026-11", unidades: 300 }]);
    expect(pendienteDe("nov").pendiente).toBe(0);
    expect(esEntregaVencida(pendienteDe("nov"), "2026-10")).toBe(false);
  });

  it("con el ejemplo de §2: cerrar 261101 con k' = nov; con k' = dic sigue fuera de la lista y con k' = oct tampoco reaparece", () => {
    const ctx = ctxEjemplo();
    const tras: ContextoMovimiento = {
      ...ctx,
      lineas: ctx.lineas.map((l) => (l.id === ID.l31 ? { ...l, unidades_recibidas: 300 } : l)),
      recepciones: [...ctx.recepciones, recepcionDeCierre(1, ID.l31, ID.e31Nov, ID.aDirecta, 200, "2026-11"), recepcionDeCierre(2, ID.l31, ID.e31Nov, ID.aT1, 100, "2026-11")],
    };
    expect(embarqueDe(llegadasVencidas(entradaDe(ctx, "2026-11")).grupos, ID.e261101)?.vencido).toBe(300);
    expect(embarqueDe(llegadasVencidas(entradaDe(tras, "2026-11")).grupos, ID.e261101)).toBeUndefined();
    // k' avanza a ene-2027: lo único que vence de 261101 es T2 (ene, 200); lo cerrado de nov no vuelve.
    const avanza = embarqueDe(llegadasVencidas(entradaDe(tras, "2027-01")).grupos, ID.e261101);
    expect(avanza).toMatchObject({ vencido: 200, meses: ["2027-01"] });
    expect(embarqueDe(llegadasVencidas(entradaDe(tras, "2026-10")).grupos, ID.e261101)).toBeUndefined();
  });
});

// ─── R-13 (lado TS) ───

describe("R-13: deshacer con saldo cerrado", () => {
  it("cerrar el saldo de una compra con un cierre deja sus recepciones de cierre valiendo (no vuelve a «Por cerrar» al cancelar el saldo)", () => {
    // 261102 cerrado (dirigida de 250 a su asignación) y después C-000040 cancela el saldo: `recibida` con `cancelada_at`.
    const ctx = ctxEjemplo();
    const cerrado: ContextoMovimiento = {
      ...ctx,
      compras: ctx.compras.map((c) => (c.id === ID.c40 ? { ...c, estado: "recibida" as const, cancelada_at: "2026-12-05T15:00:00.000Z" } : c)),
      lineas: ctx.lineas.map((l) => (l.id === ID.l40 ? { ...l, unidades_recibidas: 400 } : l)),
      recepciones: [...ctx.recepciones, recepcionDeCierre(5, ID.l40, ID.e40Oct, ID.a40, 250, "2026-10")],
    };
    expect(embarqueDe(llegadasVencidas(entradaDe(cerrado)).grupos, ID.e261102)).toBeUndefined();
    // La regla que la 0050 usa para `saldo_cerrado` (estado recibida + `cancelada_at`) es la de `tieneSaldoCerrado` de la 08 (0.11 d).
    const sql = readFileSync(join(process.cwd(), "supabase/migrations/0050_cierre_llegadas.sql"), "utf8").replace(/\s+/g, " ");
    expect(sql).toContain("c.cancelada_at is not null and c.estado <> 'cancelada') then return jsonb_build_object('ok', false, 'motivo', 'saldo_cerrado')");
  });
});

// ─── R-17 ───

/**
 * Transcripción LITERAL a TS de `public.flujo_k_prima(p_hoy)` (0050 §3.1): `max(periodo)` de `cargas_venta_stock` con `estado = 'publicada'`
 * y `periodo < date_trunc('month', p_hoy)`; nulo si no hay. La prueba de abajo comprueba que el SQL sigue diciendo exactamente eso (si la
 * migración cambia, esta prueba falla y hay que revisar la transcripción) y que, sobre los MISMOS juegos de cargas, `kPrimaDe` devuelve lo
 * mismo. Los casos son los del humo (`scripts/humo-0050.sql`, sección 2) y los de la ficha (R-17).
 */
function flujoKPrimaSql(cargas: readonly { periodo: string; estado: string }[], hoy: string): string | null {
  const primerDiaDelMes = `${hoy.slice(0, 7)}-01`;
  const periodos = cargas.filter((c) => c.estado === "publicada" && c.periodo < primerDiaDelMes).map((c) => c.periodo);
  return periodos.length === 0 ? null : periodos.reduce((a, b) => (b > a ? b : a)).slice(0, 7);
}

type Carga = { id: string; periodo: string; estado: string };

/** Una base mínima para `leerMesesPublicados` (`select → eq → order → order → range`), sobre `cargas`. */
function baseDeCargas(cargas: readonly Carga[]) {
  return {
    from: () => {
      let filas = [...cargas];
      const q = {
        select: () => q,
        eq: (columna: "estado", valor: string) => {
          filas = filas.filter((f) => f[columna] === valor);
          return q;
        },
        order: () => q,
        range: (desde: number, hasta: number) => Promise.resolve({ data: [...filas].sort((a, b) => (a.periodo < b.periodo ? -1 : a.periodo > b.periodo ? 1 : 0)).slice(desde, hasta + 1), error: null }),
      };
      return q;
    },
  } as never;
}

const publicada = (periodo: string, n = 0): Carga => ({ id: `carga-${periodo}-${n}`, periodo: `${periodo}-01`, estado: "publicada" });
const reemplazada = (periodo: string): Carga => ({ id: `carga-${periodo}-r`, periodo: `${periodo}-01`, estado: "reemplazada" });

/** [caso, cargas, hoy en Lima (aaaa-mm-dd), k' esperado]. */
const CASOS: [string, Carga[], string, string | null][] = [
  // Ficha R-17.
  ["sep, oct y nov publicadas; hoy 04-dic → nov", [publicada("2026-09"), publicada("2026-10"), publicada("2026-11")], "2026-12-04", "2026-11"],
  ["sep, oct y nov publicadas; hoy 30-nov → oct (nov aún no cerró)", [publicada("2026-09"), publicada("2026-10"), publicada("2026-11")], "2026-11-30", "2026-10"],
  ["sin cargas → nulo", [], "2026-12-04", null],
  // Humo 0050 §2 (relativo a hoy: k'-2, k'-1 y k' publicadas; k'+1 reemplazada).
  ["la carga reemplazada de k'+1 no cuenta", [publicada("2026-09"), publicada("2026-10"), publicada("2026-11"), reemplazada("2026-12")], "2026-12-15", "2026-11"],
  ["hoy = día 4 del mes siguiente a k' → k'", [publicada("2026-09"), publicada("2026-10"), publicada("2026-11")], "2026-12-04", "2026-11"],
  ["hoy = último día de k' → k'-1", [publicada("2026-09"), publicada("2026-10"), publicada("2026-11")], "2026-11-30", "2026-10"],
  ["sin cargas publicadas antes del mes de hoy → nulo", [publicada("2026-09"), publicada("2026-10")], "1990-01-15", null],
  // Bordes: una publicada del mes en curso no cuenta; huecos; cambio de año; dos cargas del mismo mes.
  ["una publicada del mes en curso no cuenta", [publicada("2026-11"), publicada("2026-12")], "2026-12-20", "2026-11"],
  ["con huecos, el mayor publicado cerrado", [publicada("2026-06"), publicada("2026-09")], "2026-12-04", "2026-09"],
  ["cambio de año: hoy 02-ene-2027 con dic publicado → dic", [publicada("2026-11"), publicada("2026-12")], "2027-01-02", "2026-12"],
  ["solo reemplazadas → nulo", [reemplazada("2026-10"), reemplazada("2026-11")], "2026-12-04", null],
  ["dos publicadas del mismo mes", [publicada("2026-10", 1), publicada("2026-10", 2)], "2026-12-04", "2026-10"],
];

describe("R-17: kPrimaDe = flujo_k_prima sobre el mismo juego de cargas", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("el SQL de la 0050 sigue siendo la regla transcrita (publicada y periodo < primer día del mes de hoy en Lima)", () => {
    const sql = readFileSync(join(process.cwd(), "supabase/migrations/0050_cierre_llegadas.sql"), "utf8").replace(/\s+/g, " ");
    expect(sql).toContain(
      "select max(c.periodo) from public.cargas_venta_stock c where c.estado = 'publicada' and c.periodo < date_trunc('month', coalesce(p_hoy, (now() at time zone 'America/Lima')::date))::date;",
    );
  });

  it.each(CASOS)("%s", async (_caso, cargas, hoy, esperado) => {
    expect(flujoKPrimaSql(cargas, hoy)).toBe(esperado);
    // El núcleo puro de `kPrimaDe`, con los meses que lee `leerMesesPublicados` (solo publicadas, `aaaa-mm`).
    expect(hastaPorDefecto(cargas.filter((c) => c.estado === "publicada").map((c) => c.periodo.slice(0, 7)), hoy)).toBe(esperado);
    // `kPrimaDe` entero, con el reloj en ese día (mediodía en Lima = 17:00 UTC).
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${hoy}T17:00:00.000Z`));
    const k = await kPrimaDe(baseDeCargas(cargas));
    expect(k.respuesta).toBeNull();
    expect(k.data).toBe(esperado);
  });
});
