import { describe, expect, it } from "vitest";
import {
  cambioReprogramarEmbarque,
  estadoTrasCerrar,
  fechaFijadaPaquete,
  huellaReprogramarCompra,
  listaMeses,
  llegadasVencidas,
  partesReprogramarCompra,
  planCerrar,
  primerDiaAbierto,
  sigueVencidaTras,
  textoFechaCompraPosterior,
  type LlegadaCompra,
  type LlegadaEmbarque,
} from "@/lib/compras/agrupadores/llegadas";
import { aplicarMovimientos, pendientesPorAsignacion, pendientesPorParte, planCambiarFechas, planMoverSueltas, type ContextoMovimiento } from "@/lib/compras/agrupadores/movimiento";
import { entregasSinAsignar, ingresoDeEmbarque, sinEmbarque } from "@/lib/compras/agrupadores/tarjetas";
import { pendientesPorEntrega } from "@/lib/compras/pendientes";
import { mesCerradoEnRecepciones, validarQuitarRecepcion } from "@/lib/compras/recepciones";
import { cerrarLlegadasSchema, deshacerCierreSchema, reprogramarLlegadaSchema } from "@/lib/compras/agrupadores/llegadas-esquemas";
import { ID, K_PRIMA_EJEMPLO, ctxEjemplo, entradaDe, recepcionDeCierre } from "./llegadas.soporte";

/** Ficha 08e: reglas puras de «Por cerrar» (R-1 a R-20 en lo que no necesita base). Datos del ejemplo de §2 (`tests/llegadas.soporte.ts`). */

const embarqueDe = (grupos: readonly (LlegadaEmbarque | LlegadaCompra)[], id: string) => grupos.find((g): g is LlegadaEmbarque => g.tipo === "embarque" && g.embarque.id === id);
const compraDe = (grupos: readonly (LlegadaEmbarque | LlegadaCompra)[], id: string) => grupos.find((g): g is LlegadaCompra => g.tipo === "compra" && g.compra.id === id);
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error(`se esperaba ok: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
};
const ahora = { fecha: "2026-12-04", hora: "10:00" };

/** El contexto con recepciones añadidas (las de un cierre aplicado, para lo que pasa «después»). */
const con = (ctx: ContextoMovimiento, ...extra: ContextoMovimiento["recepciones"]): ContextoMovimiento => ({ ...ctx, recepciones: [...ctx.recepciones, ...extra] });

describe("R-1 y R-2: vencido respecto de k', por grupos, coherente con la insignia de 08f", () => {
  it("con k' = nov: 261101 (300), 261102 (250, estimado) y C-000052 (300, sus dos líneas juntas); T2 no; la alerta cuenta 3 llegadas y 850 u", () => {
    const ll = llegadasVencidas(entradaDe(ctxEjemplo()));
    expect(ll.periodo_actual).toBe("2026-12");
    expect(ll.totales).toEqual({ llegadas: 3, embarques: 2, compras: 1, unidades: 850 });
    const e1 = embarqueDe(ll.grupos, ID.e261101);
    expect(e1).toMatchObject({ vencido: 300, meses: ["2026-11"], estimado: false, borradores_excluidos: 0 });
    expect(e1?.partes.map((p) => [p.paquete?.codigo ?? "Sin paquete", p.vencido])).toEqual([["Sin paquete", 200], ["T1", 100]]);
    expect(e1?.no_vencido).toEqual([{ mes: "2027-01", unidades: 200, paquetes: ["T2"] }]);
    expect(embarqueDe(ll.grupos, ID.e261102)).toMatchObject({ vencido: 250, meses: ["2026-10"], estimado: true });
    const c = compraDe(ll.grupos, ID.c52);
    expect(c).toMatchObject({ vencido: 300, meses: ["2026-10", "2026-11"], lineas: 2, rotulo: "Compra C-000052 · OC 4512" });
    // Ningún grupo es de línea: dos embarques y una compra.
    expect(ll.grupos.map((g) => g.tipo).sort()).toEqual(["compra", "embarque", "embarque"]);
    // Orden: mes de ingreso y fecha (una compra sin embarque cuenta desde el día 1 de su mes), del más antiguo al más reciente.
    expect(ll.grupos.map((g) => g.rotulo)).toEqual(["Compra C-000052 · OC 4512", "Embarque 261102", "Embarque 261101"]);
  });

  it("con noviembre sin publicar (k' = oct): solo 261102 y la entrega de oct de C-000052", () => {
    const ll = llegadasVencidas(entradaDe(ctxEjemplo(), "2026-10"));
    expect(ll.totales).toEqual({ llegadas: 2, embarques: 1, compras: 1, unidades: 450 });
    expect(embarqueDe(ll.grupos, ID.e261101)).toBeUndefined();
    expect(compraDe(ll.grupos, ID.c52)).toMatchObject({ vencido: 200, meses: ["2026-10"] });
  });

  it("un embarque está en la lista si y solo si su tarjeta de 08f dice «Ingreso vencido», y el vencido es Σ por_mes con mes ≤ k'", () => {
    for (const k of ["2026-09", "2026-10", "2026-11", "2027-01"]) {
      const entrada = entradaDe(ctxEjemplo(), k);
      const ll = llegadasVencidas(entrada);
      for (const x of entrada.embarques) {
        const ingreso = ingresoDeEmbarque({ estado: x.embarque.estado, periodo_llegada: x.embarque.mes, fecha_llegada_estimada: x.embarque.fecha_llegada_estimada }, x.asignaciones, { k_prima: k, hoy: "2026-12-04" });
        const g = embarqueDe(ll.grupos, x.embarque.id);
        expect(g !== undefined, `${x.embarque.codigo} con k' ${k}`).toBe(ingreso.estado === "ingreso_vencido");
        if (g) expect(g.vencido).toBe(ingreso.por_mes.filter((m) => m.mes <= k).reduce((s, m) => s + m.unidades, 0));
      }
    }
  });

  it("un embarque cancelado no aparece; uno vencido sin nada por ingresar (planificado o en tránsito) va a `vacios`", () => {
    const ctx = ctxEjemplo();
    const vacio = { ...ctx.embarques[1], id: "e2000000-0000-4000-8000-000000000009", codigo: "260301", fecha_llegada_estimada: "2026-03-10", periodo_llegada: "2026-03", estado: "planificado" as const };
    const futuro = { ...vacio, id: "e2000000-0000-4000-8000-000000000010", codigo: "270101", fecha_llegada_estimada: "2027-01-10", periodo_llegada: "2027-01" };
    const cancelado = { ...ctx.embarques[1], estado: "cancelado" as const };
    const ll = llegadasVencidas(entradaDe({ ...ctx, embarques: [ctx.embarques[0], cancelado, vacio, futuro] }));
    expect(embarqueDe(ll.grupos, ID.e261102)).toBeUndefined();
    expect(ll.vacios.map((v) => v.embarque.codigo)).toEqual(["260301"]);
  });

  it("R-20: un borrador asignado no cuenta en el vencido; se informa como borradores_excluidos", () => {
    const g = embarqueDe(llegadasVencidas(entradaDe(conBorrador(ctxEjemplo()))).grupos, ID.e261102);
    expect(g).toMatchObject({ vencido: 250, borradores_excluidos: 1, borradores_del_embarque: [{ id: BORRADOR.compra, numero: "C-000099" }] });
    expect(g?.compras_del_embarque.map((c) => c.id).sort()).toEqual([ID.c40, BORRADOR.compra].sort());
  });

  it("M1: una asignación desalineada con ingreso ≤ k' y entrega posterior NO vence (manda la entrega): ni en la lista ni en la insignia", () => {
    const ctx = ctxEjemplo();
    const desalineado = { ...ctx, entregas: ctx.entregas.map((e) => (e.id === ID.e40Oct ? { ...e, periodo: "2026-12" } : e)) };
    const entrada = entradaDe(desalineado);
    expect(embarqueDe(llegadasVencidas(entrada).grupos, ID.e261102)).toBeUndefined();
    const x = entrada.embarques.find((e) => e.embarque.id === ID.e261102);
    const ingreso = x && ingresoDeEmbarque({ estado: x.embarque.estado, periodo_llegada: x.embarque.mes, fecha_llegada_estimada: x.embarque.fecha_llegada_estimada }, x.asignaciones, { k_prima: K_PRIMA_EJEMPLO, hoy: "2026-12-04" });
    // El desglose por mes de ingreso sigue diciendo oct; la insignia no es «Ingreso vencido» (Ingreso CD 15-oct < hoy: «Retrasado»).
    expect(ingreso).toMatchObject({ estado: "retrasado", por_mes: [{ mes: "2026-10", unidades: 250 }] });
    // `cerrar_llegadas` exigiría entrega ≤ k': el plan no la propone (sin_vencido, no un no_vencida de la base).
    expect(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261102, revision: 1 }] }, entrada)).toMatchObject({ ok: false, motivo: "sin_vencido" });
  });

  it("M1: lo no vencido de un embarque con algo vencido se rotula con el mes de su entrega (el que espera el flujo)", () => {
    const ctx = ctxEjemplo();
    // T2 ingresa en nov (≤ k') pero su entrega sigue en ene-2027: no vence y figura como «T2 llega ene-2027».
    const t2Nov = { ...ctx, paquetes: ctx.paquetes.map((p) => (p.id === ID.t2 ? { ...p, fecha_ingreso_estimada: "2026-11-25", periodo_ingreso: "2026-11" } : p)) };
    const g = embarqueDe(llegadasVencidas(entradaDe(t2Nov)).grupos, ID.e261101);
    expect(g).toMatchObject({ vencido: 300, meses: ["2026-11"], desalineadas: 0, no_vencido: [{ mes: "2027-01", unidades: 200, paquetes: ["T2"] }] });
    expect(g?.partes.map((p) => p.paquete?.codigo ?? "Sin paquete")).toEqual(["Sin paquete", "T1"]);
  });
});

/** C-000099 en BORRADOR con 50 u de oct asignadas a 261102 (además de C-000040). */
const BORRADOR = { compra: "c2000000-0000-4000-8000-000000000001", linea: "d2000000-0000-4000-8000-000000000001", entrega: "a2000000-0000-4000-8000-000000000001", asignacion: "b2000000-0000-4000-8000-000000000001" };
function conBorrador(ctx: ContextoMovimiento, embarqueId: string = ID.e261102, periodo = "2026-10"): ContextoMovimiento {
  const borrador = { ...ctx.compras[1], id: BORRADOR.compra, numero: "C-000099", estado: "borrador" as const };
  const l = { ...ctx.lineas[1], id: BORRADOR.linea, compra_id: borrador.id, unidades: 50, unidades_recibidas: 0 };
  const e = { id: BORRADOR.entrega, linea_id: l.id, periodo, unidades: 50, origen: "manual" as const };
  const a = { id: BORRADOR.asignacion, entrega_id: e.id, embarque_id: embarqueId, paquete_id: null, unidades: 50 };
  return { ...ctx, compras: [...ctx.compras, borrador], lineas: [...ctx.lineas, l], entregas: [...ctx.entregas, e], asignaciones: [...ctx.asignaciones, a] };
}

describe("I2: un embarque con asignaciones de compras en borrador no pasa a «Recibido» al cerrarlo", () => {
  it("261102 sin el borrador pasa a recibido; con él (vencido o de un mes futuro) queda en su estado y la vista previa lo dice", () => {
    expect(ok(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261102, revision: 1 }] }, entradaDe(ctxEjemplo()))).grupos[0]).toMatchObject({ estado_embarque_despues: "recibido", aviso_estado: null });
    for (const periodo of ["2026-10", "2027-02"]) {
      const entrada = entradaDe(conBorrador(ctxEjemplo(), ID.e261102, periodo));
      const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261102) as LlegadaEmbarque;
      expect(estadoTrasCerrar(g, g.recepciones), periodo).toBeNull();
      const r = ok(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261102, revision: 1 }] }, entrada));
      // Se cierra lo de C-000040 igual; el embarque no cambia de estado (ni en el plan para la base).
      expect(r.plan.grupos[0]).toMatchObject({ unidades: 250, estado_embarque_despues: null });
      expect(r.grupos[0]).toMatchObject({ estado_embarque: "planificado", estado_embarque_despues: null });
      expect(r.grupos[0].aviso_estado).toBe("El embarque sigue planificado porque tiene la compra borrador C-000099: confírmala o quítala del embarque para que pase a Recibido.");
    }
  });

  it("en tránsito y por paquete: cerrar el último paquete vencido tampoco lo pasa a recibido con un borrador asignado", () => {
    const ctx = ctxEjemplo();
    // 261101 sin T2 (ene): cerrar T1 y lo directo lo dejaría sin pendiente.
    const sinT2 = { ...ctx, asignaciones: ctx.asignaciones.filter((a) => a.id !== ID.aT2) };
    expect(ok(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261101, revision: 1 }] }, entradaDe(sinT2))).grupos[0]).toMatchObject({ estado_embarque_despues: "recibido" });
    const r = ok(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261101, revision: 1 }] }, entradaDe(conBorrador(sinT2, ID.e261101, "2027-03"))));
    expect(r.grupos[0]).toMatchObject({ estado_embarque: "en_transito", estado_embarque_despues: null });
    expect(r.grupos[0].aviso_estado).toContain("El embarque sigue en tránsito porque tiene la compra borrador C-000099");
    // Sin el embarque completo (queda lo directo), el paquete solo no habría pasado a recibido: no hay aviso.
    const t1 = ok(planCerrar({ grupos: [{ tipo: "paquete", paquete_id: ID.t1, revision_embarque: 1 }] }, entradaDe(conBorrador(sinT2, ID.e261101, "2027-03"))));
    expect(t1.grupos[0]).toMatchObject({ estado_embarque_despues: null, aviso_estado: null });
  });

  it("un embarque vencido sin nada por ingresar pero con un borrador asignado no es «vacío»: no se marca recibido", () => {
    const ctx = ctxEjemplo();
    const vacio = { ...ctx.embarques[1], id: "e2000000-0000-4000-8000-000000000009", codigo: "260301", fecha_llegada_estimada: "2026-03-10", periodo_llegada: "2026-03", estado: "planificado" as const };
    const base = { ...ctx, embarques: [...ctx.embarques, vacio] };
    expect(llegadasVencidas(entradaDe(base)).vacios.map((v) => v.embarque.codigo)).toEqual(["260301"]);
    const entrada = entradaDe(conBorrador(base, vacio.id, "2026-03"));
    expect(llegadasVencidas(entrada).vacios).toEqual([]);
    const r = planCerrar({ grupos: [{ tipo: "embarque", embarque_id: vacio.id, revision: 1 }] }, entrada);
    expect(r).toMatchObject({ ok: false, motivo: "sin_vencido" });
    expect(!r.ok && r.detalle).toContain("tiene la compra borrador C-000099");
  });
});

describe("B1: compra con fecha posterior al mes en que llegó (carga inicial)", () => {
  /** C-000031 con fecha 01-dic-2026 y su entrega vencida en nov-2026; C-000052 con fecha 15-nov (su entrega de oct queda antes). */
  const ctxB1 = (): ContextoMovimiento => {
    const ctx = ctxEjemplo();
    return { ...ctx, compras: ctx.compras.map((c) => (c.id === ID.c31 ? { ...c, fecha_compra: "2026-12-01", numero: "C-000082" } : c.id === ID.c52 ? { ...c, fecha_compra: "2026-11-15" } : c)) };
  };
  const TEXTO_82 = "La compra C-000082 tiene fecha 01-dic-2026, posterior al mes en que llegó (nov-2026): corrige la fecha de compra (Registro › compra › Editar cabecera) y vuelve a cerrar.";

  it("sigue en «Por cerrar» (vencida) pero marcada: el embarque, su paquete y la compra suelta traen el bloqueo", () => {
    const ll = llegadasVencidas(entradaDe(ctxB1()));
    expect(ll.totales).toEqual({ llegadas: 3, embarques: 2, compras: 1, unidades: 850 });
    const e1 = embarqueDe(ll.grupos, ID.e261101);
    expect(e1?.bloqueos).toEqual([{ compra_id: ID.c31, numero: "C-000082", fecha_compra: "2026-12-01", mes_llegada: "2026-11" }]);
    expect(e1?.partes.map((p) => p.bloqueos.length)).toEqual([1, 1]);
    expect(embarqueDe(ll.grupos, ID.e261102)?.bloqueos).toEqual([]);
    // La compra suelta: solo la entrega de oct queda antes de nov (la de nov no).
    expect(compraDe(ll.grupos, ID.c52)?.bloqueos).toEqual([{ compra_id: ID.c52, numero: "C-000052", fecha_compra: "2026-11-15", mes_llegada: "2026-10" }]);
  });

  it("planCerrar lo rechaza antes de la base con `fecha_compra_posterior` y el texto que dice qué corregir (no «reprograma»)", () => {
    const entrada = entradaDe(ctxB1());
    for (const grupo of [
      { tipo: "embarque" as const, embarque_id: ID.e261101, revision: 1 },
      { tipo: "paquete" as const, paquete_id: ID.t1, revision_embarque: 1 },
    ]) {
      const r = planCerrar({ grupos: [grupo] }, entrada);
      expect(r).toEqual({ ok: false, motivo: "fecha_compra_posterior", detalle: TEXTO_82 });
    }
    const c = planCerrar({ grupos: [{ tipo: "compra", compra_id: ID.c52, revision: 1 }] }, entrada);
    expect(c).toMatchObject({ ok: false, motivo: "fecha_compra_posterior" });
    expect(!c.ok && c.detalle).toBe("La compra C-000052 tiene fecha 15-nov-2026, posterior al mes en que llegó (oct-2026): corrige la fecha de compra (Registro › compra › Editar cabecera) y vuelve a cerrar.");
    expect(!c.ok && c.detalle).not.toMatch(/reprogram/i);
    // En bloque, todo o nada: con un grupo bloqueado no se arma el plan; lo demás se cierra solo.
    expect(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261102, revision: 1 }, { tipo: "embarque", embarque_id: ID.e261101, revision: 1 }] }, entrada)).toMatchObject({ ok: false, motivo: "fecha_compra_posterior" });
    expect(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261102, revision: 1 }] }, entrada)).toMatchObject({ ok: true, unidades: 250 });
  });

  it("corregida la fecha (al mes de la llegada o antes), se cierra en el mes de la entrega: el mes de la recepción no se toca", () => {
    const ctx = ctxB1();
    const corregida = { ...ctx, compras: ctx.compras.map((c) => (c.id === ID.c31 ? { ...c, fecha_compra: "2026-11-01" } : c)) };
    const r = ok(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261101, revision: 1 }] }, entradaDe(corregida)));
    expect(r.grupos[0].meses).toEqual(["2026-11"]);
    expect(embarqueDe(llegadasVencidas(entradaDe(corregida)).grupos, ID.e261101)?.recepciones.map((x) => x.periodo)).toEqual(["2026-11", "2026-11"]);
  });

  it("con varias compras bloqueadas, una frase con todas", () => {
    expect(
      textoFechaCompraPosterior([
        { compra_id: "a", numero: "C-000082", fecha_compra: "2026-12-01", mes_llegada: "2026-11" },
        { compra_id: "b", numero: "C-000083", fecha_compra: "2026-12-01", mes_llegada: "2026-10" },
      ]),
    ).toBe(
      "Las compras C-000082 (fecha 01-dic-2026, llegó en nov-2026) y C-000083 (fecha 01-dic-2026, llegó en oct-2026) tienen fecha posterior al mes en que llegaron: corrige la fecha de compra (Registro › compra › Editar cabecera) y vuelve a cerrar.",
    );
    expect(textoFechaCompraPosterior([])).toBeNull();
  });
});

describe("R-3 a R-10: el plan de cerrar_llegadas", () => {
  it("R-3: cerrar 261101 = 2 recepciones dirigidas (directa 200 y T1 100) en nov; sigue en tránsito por T2; compras con revisión", () => {
    const r = ok(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261101, revision: 1 }] }, entradaDe(ctxEjemplo())));
    expect(r.plan.k_prima).toBe(K_PRIMA_EJEMPLO);
    expect(r.plan.grupos).toEqual([{ tipo: "embarque", embarque_id: ID.e261101, revision_embarque: 1, unidades: 300, estado_embarque_despues: null }]);
    expect(r.plan.compras).toEqual([
      {
        id: ID.c31,
        revision: 1,
        recepciones: [
          { linea_id: ID.l31, entrega_id: ID.e31Nov, asignacion_id: ID.aDirecta, unidades: 200, grupo: 0 },
          { linea_id: ID.l31, entrega_id: ID.e31Nov, asignacion_id: ID.aT1, unidades: 100, grupo: 0 },
        ].sort((a, b) => (a.asignacion_id < b.asignacion_id ? -1 : 1)),
      },
    ]);
    expect(r.grupos[0]).toMatchObject({ rotulo: "Embarque 261101", unidades: 300, estado_embarque: "en_transito", estado_embarque_despues: null, no_vencido: [{ mes: "2027-01", unidades: 200, paquetes: ["T2"] }] });
    expect(r.huella_plan).toMatch(/^[0-9a-f]{32}$/);
    expect(r.texto).toBe("Cerrar 1 llegada · 300 u sin mover stock: ya están en el stock cargado (nov-2026).");
  });

  it("R-4: 261102 con heredada de 150: una dirigida de 250 y el embarque pasa a recibido", () => {
    const r = ok(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261102, revision: 1 }] }, entradaDe(ctxEjemplo())));
    expect(r.plan.compras).toEqual([{ id: ID.c40, revision: 1, recepciones: [{ linea_id: ID.l40, entrega_id: ID.e40Oct, asignacion_id: ID.a40, unidades: 250, grupo: 0 }] }]);
    expect(r.plan.grupos[0].estado_embarque_despues).toBe("recibido");
    expect(r.grupos[0]).toMatchObject({ estimado: true, estado_embarque_despues: "recibido" });
  });

  it("R-5: compra sin embarque: 2 recepciones con entrega y sin asignación (oct 200, nov 100)", () => {
    const r = ok(planCerrar({ grupos: [{ tipo: "compra", compra_id: ID.c52, revision: 1 }] }, entradaDe(ctxEjemplo())));
    expect(r.plan.grupos).toEqual([{ tipo: "compra", compra_id: ID.c52, unidades: 300, estado_embarque_despues: null }]);
    expect(r.plan.compras[0].recepciones).toEqual([
      { linea_id: ID.l52a, entrega_id: ID.e52Oct, asignacion_id: null, unidades: 200, grupo: 0 },
      { linea_id: ID.l52b, entrega_id: ID.e52Nov, asignacion_id: null, unidades: 100, grupo: 0 },
    ]);
  });

  it("R-6: en bloque, un solo plan con los tres grupos (índices 0, 1, 2) y todas las compras; la huella cambia si cambia una revisión", () => {
    const pedido = { grupos: [{ tipo: "embarque" as const, embarque_id: ID.e261102, revision: 1 }, { tipo: "embarque" as const, embarque_id: ID.e261101, revision: 1 }, { tipo: "compra" as const, compra_id: ID.c52, revision: 1 }] };
    const r = ok(planCerrar(pedido, entradaDe(ctxEjemplo())));
    expect(r.unidades).toBe(850);
    expect(r.plan.compras.map((c) => c.id)).toEqual([ID.c31, ID.c40, ID.c52].sort());
    expect(r.plan.compras.flatMap((c) => c.recepciones.map((x) => x.grupo)).sort()).toEqual([0, 1, 1, 2, 2]);
    expect(r.texto).toContain("Cerrar 3 llegadas · 850 u");
    const otraRevision = ctxEjemplo();
    otraRevision.compras = otraRevision.compras.map((c) => (c.id === ID.c52 ? { ...c, revision: 2 } : c));
    // La vista previa se hizo con revisión 1: ahora el pedido de la compra ya no coincide.
    expect(planCerrar(pedido, entradaDe(otraRevision))).toMatchObject({ ok: false, motivo: "compra_cambio" });
    const huella2 = ok(planCerrar({ grupos: [pedido.grupos[0], pedido.grupos[1], { tipo: "compra", compra_id: ID.c52, revision: 2 }] }, entradaDe(otraRevision))).huella_plan;
    expect(huella2).not.toBe(r.huella_plan);
  });

  it("R-7: un paquete sin ingreso propio: solo sus recepciones, le fija la fecha efectiva y el embarque no cambia", () => {
    const r = ok(planCerrar({ grupos: [{ tipo: "paquete", paquete_id: ID.t1, revision_embarque: 1 }] }, entradaDe(ctxEjemplo())));
    expect(r.plan.grupos).toEqual([{ tipo: "paquete", paquete_id: ID.t1, revision_embarque: 1, unidades: 100, estado_embarque_despues: null }]);
    expect(r.plan.compras).toEqual([{ id: ID.c31, revision: 1, recepciones: [{ linea_id: ID.l31, entrega_id: ID.e31Nov, asignacion_id: ID.aT1, unidades: 100, grupo: 0 }] }]);
    expect(r.grupos[0]).toMatchObject({ rotulo: "Paquete T1 de 261101", fija_paquete: "2026-11-20" });
  });

  it("R-9: nada vencido → sin_vencido (T2; 261101 ya cerrado); revisiones viejas → agrupador_cambio / compra_cambio; inexistente → no_encontrado", () => {
    const entrada = entradaDe(ctxEjemplo());
    expect(planCerrar({ grupos: [{ tipo: "paquete", paquete_id: ID.t2, revision_embarque: 1 }] }, entrada)).toMatchObject({ ok: false, motivo: "sin_vencido" });
    const cerrado = con(ctxEjemplo(), recepcionDeCierre(1, ID.l31, ID.e31Nov, ID.aDirecta, 200, "2026-11"), recepcionDeCierre(2, ID.l31, ID.e31Nov, ID.aT1, 100, "2026-11"));
    cerrado.lineas = cerrado.lineas.map((l) => (l.id === ID.l31 ? { ...l, unidades_recibidas: 300 } : l));
    expect(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261101, revision: 1 }] }, entradaDe(cerrado))).toMatchObject({ ok: false, motivo: "sin_vencido" });
    expect(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261101, revision: 7 }] }, entrada)).toMatchObject({ ok: false, motivo: "agrupador_cambio" });
    expect(planCerrar({ grupos: [{ tipo: "compra", compra_id: ID.c52, revision: 7 }] }, entrada)).toMatchObject({ ok: false, motivo: "compra_cambio" });
    expect(planCerrar({ grupos: [{ tipo: "compra", compra_id: "c9000000-0000-4000-8000-000000000001", revision: 1 }] }, entrada)).toMatchObject({ ok: false, motivo: "no_encontrado" });
  });

  it("R-10: embarque vacío vencido → cierre de 0 u que lo pasa a recibido; con ingreso posterior a k' → no_vencida", () => {
    const ctx = ctxEjemplo();
    const vacio = { ...ctx.embarques[1], id: "e2000000-0000-4000-8000-000000000009", codigo: "260301", fecha_llegada_estimada: "2026-03-10", periodo_llegada: "2026-03" };
    const futuro = { ...vacio, id: "e2000000-0000-4000-8000-000000000010", codigo: "270101", fecha_llegada_estimada: "2027-01-10", periodo_llegada: "2027-01" };
    const entrada = entradaDe({ ...ctx, embarques: [...ctx.embarques, vacio, futuro] });
    const r = ok(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: vacio.id, revision: 1 }] }, entrada));
    expect(r.plan.grupos).toEqual([{ tipo: "embarque", embarque_id: vacio.id, revision_embarque: 1, unidades: 0, estado_embarque_despues: "recibido" }]);
    expect(r.plan.compras).toEqual([]);
    expect(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: futuro.id, revision: 1 }] }, entrada)).toMatchObject({ ok: false, motivo: "no_vencida" });
  });

  it("la fecha que se fija a un paquete nunca baja del piso; con fechas incoherentes (otro mes) → fechas_incoherentes", () => {
    expect(fechaFijadaPaquete({ fecha_llegada_real: null, fecha_ingreso_estimada: null, fecha_llegada_estimada: "2026-11-20" })).toBe("2026-11-20");
    expect(fechaFijadaPaquete({ fecha_llegada_real: null, fecha_ingreso_estimada: "2026-11-02", fecha_llegada_estimada: "2026-11-20" })).toBe("2026-11-20");
    expect(fechaFijadaPaquete({ fecha_llegada_real: null, fecha_ingreso_estimada: "2026-11-25", fecha_llegada_estimada: "2026-11-20" })).toBe("2026-11-25");
    const ctx = ctxEjemplo();
    // Ingreso al stock en octubre con el Ingreso CD en noviembre: el embarque es de oct, pero el paquete quedaría en nov.
    ctx.embarques = ctx.embarques.map((e) => (e.id === ID.e261101 ? { ...e, fecha_ingreso_estimada: "2026-10-30", periodo_llegada: "2026-10" } : e));
    ctx.entregas = ctx.entregas.map((e) => (e.id === ID.e31Nov ? { ...e, periodo: "2026-10" } : e));
    expect(planCerrar({ grupos: [{ tipo: "paquete", paquete_id: ID.t1, revision_embarque: 1 }] }, entradaDe(ctx))).toMatchObject({ ok: false, motivo: "fechas_incoherentes" });
  });
});

describe("R-18: pendientes v4 con recepciones dirigidas", () => {
  it("sin dirigidas, igual que el FIFO de siempre (regresión); las dirigidas consumen primero su entrega", () => {
    const entregas = [
      { id: "sep", periodo: "2026-09", unidades: 200 },
      { id: "nov", periodo: "2026-11", unidades: 300 },
    ];
    const fifo = pendientesPorEntrega({ unidades: 500, unidades_canceladas: 0 }, entregas, [{ id: "h", recibida_periodo: "2026-10", unidades: 100 }]);
    expect(fifo.entregas.map((e) => [e.id, e.pendiente])).toEqual([["sep", 100], ["nov", 300]]);
    const conCierre = pendientesPorEntrega({ unidades: 500, unidades_canceladas: 0 }, entregas, [
      { id: "h", recibida_periodo: "2026-10", unidades: 100 },
      { id: "c", recibida_periodo: "2026-11", unidades: 300, entrega_id: "nov" },
    ]);
    expect(conCierre.entregas.map((e) => [e.id, e.pendiente])).toEqual([["sep", 100], ["nov", 0]]);
    // Una dirigida a la entrega de nov ANTES que la heredada no la desplaza: la heredada sigue yendo a sep.
    const dirigidaPrimero = pendientesPorEntrega({ unidades: 500, unidades_canceladas: 0 }, entregas, [
      { id: "c", recibida_periodo: "2026-11", unidades: 300, entrega_id: "nov" },
      { id: "h", recibida_periodo: "2026-12", unidades: 100 },
    ]);
    expect(dirigidaPrimero.entregas.map((e) => [e.id, e.pendiente])).toEqual([["sep", 100], ["nov", 0]]);
  });

  it("línea de 500 (sep 200 en A, nov 300 en B) con heredada de 100: cerrar B deja A con 100 vencido y B fuera de la lista", () => {
    const ctx = ctxEjemplo();
    const a = { ...ctx.embarques[1], id: "e3000000-0000-4000-8000-000000000001", codigo: "260901", fecha_llegada_estimada: "2026-09-10", periodo_llegada: "2026-09" };
    const b = { ...ctx.embarques[1], id: "e3000000-0000-4000-8000-000000000002", codigo: "261103", fecha_llegada_estimada: "2026-11-10", periodo_llegada: "2026-11" };
    const l = { ...ctx.lineas[0], id: "d3000000-0000-4000-8000-000000000001", compra_id: ID.c31, unidades: 500, unidades_recibidas: 100 };
    const sep = { id: "a3000000-0000-4000-8000-000000000001", linea_id: l.id, periodo: "2026-09", unidades: 200, origen: "manual" as const };
    const nov = { id: "a3000000-0000-4000-8000-000000000002", linea_id: l.id, periodo: "2026-11", unidades: 300, origen: "manual" as const };
    const asA = { id: "b3000000-0000-4000-8000-000000000001", entrega_id: sep.id, embarque_id: a.id, paquete_id: null, unidades: 200 };
    const asB = { id: "b3000000-0000-4000-8000-000000000002", entrega_id: nov.id, embarque_id: b.id, paquete_id: null, unidades: 300 };
    const heredada = { id: "c3000000-0000-4000-8000-000000000001", linea_id: l.id, recibida_periodo: "2026-10", unidades: 100, fecha_recepcion: "2026-10-05", origen: "manual" as const };
    const base: ContextoMovimiento = { ...ctx, embarques: [a, b], paquetes: [], compras: [ctx.compras[0]], lineas: [l], entregas: [sep, nov], asignaciones: [asA, asB], recepciones: [heredada] };
    expect([...pendientesPorAsignacion(base).values()].map((p) => [p.asignacion_id, p.pendiente, p.estimada])).toEqual([
      [asA.id, 100, true],
      [asB.id, 300, false],
    ]);
    const tras = { ...base, lineas: [{ ...l, unidades_recibidas: 400 }], recepciones: [heredada, recepcionDeCierre(9, l.id, nov.id, asB.id, 300, "2026-11")] };
    const p = pendientesPorAsignacion(tras);
    expect(p.get(asA.id)).toMatchObject({ pendiente: 100, estimada: true });
    expect(p.get(asB.id)).toMatchObject({ pendiente: 0, recibidas: 300, estimada: false });
    const ll = llegadasVencidas(entradaDe(tras));
    expect(embarqueDe(ll.grupos, a.id)?.vencido).toBe(100);
    expect(embarqueDe(ll.grupos, b.id)).toBeUndefined();
  });

  it("la parte suelta: lo dirigido a ella la cubre exacto y deja de estar «sin embarque» (tarjeta y pestaña)", () => {
    const tras = con(ctxEjemplo(), recepcionDeCierre(3, ID.l52a, ID.e52Oct, null, 200, "2026-10"));
    tras.lineas = tras.lineas.map((l) => (l.id === ID.l52a ? { ...l, unidades_recibidas: 200 } : l));
    const suelta = pendientesPorParte(tras).sueltas.get(ID.e52Oct);
    expect(suelta).toMatchObject({ unidades: 200, recibidas: 200, pendiente: 0, estimada: false });
    const entrada = { compras: tras.compras, lineas: tras.lineas, entregas: tras.entregas, asignaciones: tras.asignaciones, recepciones: tras.recepciones };
    expect(entregasSinAsignar(entrada).map((e) => e.entrega_id)).not.toContain(ID.e52Oct);
    expect(sinEmbarque(entrada).por_ingresar).toBe(100);
  });
});

describe("R-19: lo cerrado de una parte suelta no se mueve ni se asigna", () => {
  it("asignar o mover unidades sin asignación de una entrega cerrada → excede_entrega con el detalle", () => {
    const tras = con(ctxEjemplo(), recepcionDeCierre(4, ID.l52a, ID.e52Oct, null, 200, "2026-10"));
    const r = aplicarMovimientos(tras, [{ asignacion_id: null, entrega_id: ID.e52Oct, linea_id: ID.l52a, compra_id: ID.c52, unidades: 50, destino: { periodo: "2026-10", embarque_id: ID.e261102, paquete_id: null } }]);
    expect(r).toMatchObject({ ok: false, motivo: "excede_entrega" });
    expect(r.ok ? "" : r.detalle).toContain("cerradas sin mover stock");
    // Sin el cierre, se podía.
    expect(aplicarMovimientos(ctxEjemplo(), [{ asignacion_id: null, entrega_id: ID.e52Oct, linea_id: ID.l52a, compra_id: ID.c52, unidades: 50, destino: { periodo: "2026-10", embarque_id: ID.e261102, paquete_id: null } }]).ok).toBe(true);
  });
});

describe("R-15 y R-16: reprogramar", () => {
  it("R-15: una compra sin embarque: oct y nov se funden en una entrega de feb-2027 de 300 u (con su aviso) y la huella es estable", () => {
    const ctx = ctxEjemplo();
    const g = compraDe(llegadasVencidas(entradaDe(ctx)).grupos, ID.c52) as LlegadaCompra;
    const partes = partesReprogramarCompra(g);
    expect(partes).toEqual([
      { linea_id: ID.l52a, entrega_id: ID.e52Oct, unidades: 200 },
      { linea_id: ID.l52b, entrega_id: ID.e52Nov, unidades: 100 },
    ]);
    const r = ok(planMoverSueltas(ctx, ID.c52, "2027-02", partes));
    expect(r.movimientos.every((m) => m.asignacion_id === null && m.destino.embarque_id === null && m.destino.periodo === "2027-02")).toBe(true);
    expect(r.entregas.sort((a, b) => (a.linea_id + a.periodo < b.linea_id + b.periodo ? -1 : 1))).toEqual([
      { linea_id: ID.l52a, periodo: "2026-10", unidades: 0 },
      { linea_id: ID.l52a, periodo: "2027-02", unidades: 200 },
      { linea_id: ID.l52b, periodo: "2026-11", unidades: 0 },
      { linea_id: ID.l52b, periodo: "2027-02", unidades: 100 },
    ]);
    const h = huellaReprogramarCompra({ compra_id: ID.c52, revision: 1, periodo: "2027-02", movimientos: partes, entregas: r.entregas });
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(huellaReprogramarCompra({ compra_id: ID.c52, revision: 1, periodo: "2027-02", movimientos: [...partes].reverse(), entregas: [...r.entregas].reverse() })).toBe(h);
    expect(huellaReprogramarCompra({ compra_id: ID.c52, revision: 2, periodo: "2027-02", movimientos: partes, entregas: r.entregas })).not.toBe(h);
    expect(listaMeses(g.meses)).toBe("oct-2026 y nov-2026");
  });

  it("R-16: un embarque: solo el ingreso al stock (no el Ingreso CD); al 05-dic no queda vencido; al 28-nov sí (sigue_vencida)", () => {
    const ctx = ctxEjemplo();
    const entrada = entradaDe(ctx);
    const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261102) as LlegadaEmbarque;
    const cambio = ok(cambioReprogramarEmbarque(g, "2026-12-05"));
    expect(cambio).toEqual({ ok: true, fecha_ingreso_stock: "2026-12-05", paquetes: [] });
    const asignaciones = entrada.embarques.find((x) => x.embarque.id === ID.e261102)?.asignaciones ?? [];
    expect(sigueVencidaTras(g, asignaciones, cambio, K_PRIMA_EJEMPLO)).toBeNull();
    const plan = ok(planCambiarFechas({ embarque_id: ID.e261102, revision: 1, fecha_ingreso_stock: "2026-12-05", motivo: "Llega tarde", causa: "naviera", ahora }, ctx));
    expect(plan.aplicable.embarques[0]).toEqual({ id: ID.e261102, revision: 1, fecha_ingreso_estimada: "2026-12-05" });
    expect(plan.aplicable.movimientos.map((m) => [m.asignacion_id, m.destino.periodo])).toEqual([[ID.a40, "2026-12"]]);
    const tarde = ok(cambioReprogramarEmbarque(g, "2026-11-28"));
    expect(sigueVencidaTras(g, asignaciones, tarde, K_PRIMA_EJEMPLO)).toMatchObject({ motivo: "sigue_vencida" });
    expect(primerDiaAbierto(K_PRIMA_EJEMPLO)).toBe("2026-12-01");
  });

  it("R-8 y §7: tras cerrar T1 (fijado), reprogramar 261101 mueve solo las 200 directas; un paquete de ingreso propio vencido va en `paquetes`", () => {
    const ctx = ctxEjemplo();
    // T1 cerrado: recepción dirigida de 100 y su ingreso propio fijado el 20-nov.
    const tras = con(ctx, recepcionDeCierre(5, ID.l31, ID.e31Nov, ID.aT1, 100, "2026-11"));
    tras.lineas = tras.lineas.map((l) => (l.id === ID.l31 ? { ...l, unidades_recibidas: 100 } : l));
    tras.paquetes = tras.paquetes.map((p) => (p.id === ID.t1 ? { ...p, fecha_ingreso_estimada: "2026-11-20", periodo_ingreso: "2026-11" } : p));
    const entrada = entradaDe(tras);
    const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261101) as LlegadaEmbarque;
    expect(g.partes.map((p) => [p.paquete?.codigo ?? "Sin paquete", p.vencido])).toEqual([["Sin paquete", 200]]);
    const cambio = ok(cambioReprogramarEmbarque(g, "2026-12-05"));
    expect(cambio).toEqual({ ok: true, fecha_ingreso_stock: "2026-12-05", paquetes: [] });
    const plan = ok(planCambiarFechas({ embarque_id: ID.e261101, revision: 1, fecha_ingreso_stock: "2026-12-05", motivo: "No llegó", causa: "naviera", ahora }, { ...tras, recepciones_vinculadas: new Map([[ID.aT1, 100]]) }));
    expect(plan.aplicable.movimientos.map((m) => m.asignacion_id)).toEqual([ID.aDirecta]);
    expect(sigueVencidaTras(g, entrada.embarques.find((x) => x.embarque.id === ID.e261101)?.asignaciones ?? [], cambio, K_PRIMA_EJEMPLO)).toBeNull();

    // Un paquete con ingreso propio vencido (oct) y nada directo: solo el paquete pasa a la fecha nueva.
    const conPropio = ctxEjemplo();
    conPropio.paquetes = conPropio.paquetes.map((p) => (p.id === ID.t1 ? { ...p, fecha_ingreso_estimada: "2026-11-25", periodo_ingreso: "2026-11" } : p));
    conPropio.asignaciones = conPropio.asignaciones.filter((a) => a.id !== ID.aDirecta);
    conPropio.entregas = conPropio.entregas.map((e) => (e.id === ID.e31Nov ? { ...e, unidades: 100 } : e));
    conPropio.lineas = conPropio.lineas.map((l) => (l.id === ID.l31 ? { ...l, unidades: 300 } : l));
    conPropio.embarques = conPropio.embarques.map((e) => (e.id === ID.e261101 ? { ...e, fecha_llegada_estimada: "2026-11-20" } : e));
    const g2 = embarqueDe(llegadasVencidas(entradaDe(conPropio)).grupos, ID.e261101) as LlegadaEmbarque;
    expect(ok(cambioReprogramarEmbarque(g2, "2026-12-05"))).toEqual({ ok: true, paquetes: [{ id: ID.t1, fecha_ingreso: "2026-12-05" }] });
  });

  it("una llegada real fija el mes del embarque: reprogramar el ingreso estimado no lo saca de lo vencido", () => {
    const ctx = ctxEjemplo();
    ctx.embarques = ctx.embarques.map((e) => (e.id === ID.e261102 ? { ...e, fecha_llegada_real: "2026-10-16", periodo_llegada: "2026-10" } : e));
    const entrada = entradaDe(ctx);
    const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261102) as LlegadaEmbarque;
    const cambio = ok(cambioReprogramarEmbarque(g, "2026-12-05"));
    const r = sigueVencidaTras(g, entrada.embarques.find((x) => x.embarque.id === ID.e261102)?.asignaciones ?? [], cambio, K_PRIMA_EJEMPLO);
    expect(r?.detalle).toContain("llegada real");
  });
});

describe("R-14 y R-22: recepciones a mano", () => {
  it("R-22: con k' = nov, un ingreso de nov o antes es de mes cerrado; uno de dic, no", () => {
    expect(mesCerradoEnRecepciones([{ recibida_periodo: "2026-12" }], "2026-11")).toBeNull();
    expect(mesCerradoEnRecepciones([{ recibida_periodo: "2026-12" }, { recibida_periodo: "2026-11" }, { recibida_periodo: "2026-10" }], "2026-11")).toBe("2026-10");
    expect(mesCerradoEnRecepciones([{ recibida_periodo: "2026-01" }], null)).toBeNull();
  });

  it("R-14: una recepción de cierre no se quita suelta", () => {
    const compra = { revision: 3, estado: "confirmada", recepciones: [{ id: "r1", cierre_id: "c1" }, { id: "r2", cierre_id: null }] } as unknown as Parameters<typeof validarQuitarRecepcion>[0];
    expect(validarQuitarRecepcion(compra, 3, "r1")).toEqual({ motivo: "recepcion_de_cierre" });
    expect(validarQuitarRecepcion(compra, 3, "r2")).toBeNull();
  });
});

describe("esquemas de 08e (§4.1)", () => {
  const uuid = "00000000-0000-4000-8000-000000000001";
  const uuid2 = "00000000-0000-4000-8000-000000000002";
  it("cerrar: un paquete va solo, sin grupos repetidos, hasta 50, huella md5 opcional y claves desconocidas fuera", () => {
    expect(cerrarLlegadasSchema.safeParse({ grupos: [{ tipo: "embarque", embarque_id: uuid, revision: 1 }], k_prima: "2026-11" }).success).toBe(true);
    expect(cerrarLlegadasSchema.safeParse({ grupos: [{ tipo: "paquete", paquete_id: uuid, revision_embarque: 1 }, { tipo: "compra", compra_id: uuid2, revision: 1 }], k_prima: "2026-11" }).success).toBe(false);
    expect(cerrarLlegadasSchema.safeParse({ grupos: [{ tipo: "compra", compra_id: uuid, revision: 1 }, { tipo: "compra", compra_id: uuid, revision: 1 }], k_prima: "2026-11" }).success).toBe(false);
    expect(cerrarLlegadasSchema.safeParse({ grupos: [], k_prima: "2026-11" }).success).toBe(false);
    expect(cerrarLlegadasSchema.safeParse({ grupos: Array.from({ length: 51 }, (_, i) => ({ tipo: "compra", compra_id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, revision: 1 })), k_prima: "2026-11" }).success).toBe(false);
    expect(cerrarLlegadasSchema.safeParse({ grupos: [{ tipo: "compra", compra_id: uuid, revision: 1 }], k_prima: "2026-11-01" }).success).toBe(false);
    expect(cerrarLlegadasSchema.safeParse({ grupos: [{ tipo: "compra", compra_id: uuid, revision: 1 }], k_prima: "2026-11", huella_plan: "x" }).success).toBe(false);
    expect(cerrarLlegadasSchema.safeParse({ grupos: [{ tipo: "compra", compra_id: uuid, revision: 1, extra: 1 }], k_prima: "2026-11" }).success).toBe(false);
    expect(cerrarLlegadasSchema.safeParse({ grupos: [{ tipo: "compra", compra_id: uuid, revision: 1 }], k_prima: "2026-11", nota: "x".repeat(201) }).success).toBe(false);
  });
  it("deshacer exige motivo (1–300); reprogramar exige motivo, causa del catálogo y k'", () => {
    expect(deshacerCierreSchema.safeParse({ motivo: "  " }).success).toBe(false);
    expect(deshacerCierreSchema.safeParse({ motivo: "Se cerró por error" }).success).toBe(true);
    const base = { motivo: "Llega tarde", causa: "produccion", k_prima: "2026-11" };
    expect(reprogramarLlegadaSchema.safeParse({ tipo: "compra", compra_id: uuid, revision: 1, periodo: "2027-02", ...base }).success).toBe(true);
    expect(reprogramarLlegadaSchema.safeParse({ tipo: "compra", compra_id: uuid, revision: 1, periodo: "2027-02", ...base, causa: undefined }).success).toBe(false);
    expect(reprogramarLlegadaSchema.safeParse({ tipo: "compra", compra_id: uuid, revision: 1, periodo: "2027-02", ...base, causa: "lluvia" }).success).toBe(false);
    expect(reprogramarLlegadaSchema.safeParse({ tipo: "embarque", embarque_id: uuid, revision: 1, fecha_ingreso_stock: "2026-12-05", ...base }).success).toBe(true);
    expect(reprogramarLlegadaSchema.safeParse({ tipo: "paquete", paquete_id: uuid, revision_embarque: 1, fecha_ingreso_stock: "2026-12-05", ...base, huella_plan: "a".repeat(64) }).success).toBe(true);
    expect(reprogramarLlegadaSchema.safeParse({ tipo: "embarque", embarque_id: uuid, revision: 1, periodo: "2027-02", ...base }).success).toBe(false);
  });
});
