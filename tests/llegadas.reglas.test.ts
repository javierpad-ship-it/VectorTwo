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
import { bloqueoDeCierre, textoSinOcVencido, type EntradaLlegadas } from "@/lib/compras/agrupadores/llegadas";
import { periodoLlegada } from "@/lib/compras/agrupadores/movimiento";
import { etapaDeCompra } from "@/lib/compras/etapas";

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
    expect(ll.totales).toEqual({ llegadas: 3, embarques: 2, compras: 1, unidades: 850, unidades_posibles: 0 });
    const e1 = embarqueDe(ll.grupos, ID.e261101);
    expect(e1).toMatchObject({ vencido: 300, meses: ["2026-11"], estimado: false, borradores_excluidos: 0 });
    expect(e1?.partes.map((p) => [p.paquete?.codigo ?? "Sin paquete", p.vencido])).toEqual([["Sin paquete", 200], ["T1", 100]]);
    expect(e1?.no_vencido).toEqual([{ mes: "2027-01", unidades: 200, posibles: 0, paquetes: ["T2"] }]);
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
    expect(ll.totales).toEqual({ llegadas: 2, embarques: 1, compras: 1, unidades: 450, unidades_posibles: 0 });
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
    // 08o: `vencido` sigue siendo firme; lo del borrador va en `vencido_posibles`.
    expect(g).toMatchObject({ vencido: 250, vencido_posibles: 50, borradores_excluidos: 1, borradores_del_embarque: [{ id: BORRADOR.compra, numero: "C-000099" }] });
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
    // 08o (decisión 563): con el borrador VENCIDO el embarque ya no se cierra (`sin_oc_vencido`); sigue sin poder pasar a recibido.
    const vencido = entradaDe(conBorrador(ctxEjemplo(), ID.e261102, "2026-10"));
    const gv = embarqueDe(llegadasVencidas(vencido).grupos, ID.e261102) as LlegadaEmbarque;
    expect(estadoTrasCerrar(gv, gv.recepciones)).toBeNull();
    expect(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261102, revision: 1 }] }, vencido)).toMatchObject({ ok: false, motivo: "sin_oc_vencido" });
    for (const periodo of ["2027-02"]) {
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
    // 08o: con la entrega del borrador en un mes futuro no vence; el embarque no es «vacío» y no tiene nada vencido.
    const entrada = entradaDe(conBorrador(base, vacio.id, "2027-02"));
    expect(llegadasVencidas(entrada).vacios).toEqual([]);
    const r = planCerrar({ grupos: [{ tipo: "embarque", embarque_id: vacio.id, revision: 1 }] }, entrada);
    expect(r).toMatchObject({ ok: false, motivo: "sin_vencido" });
    expect(!r.ok && r.detalle).toContain("tiene la compra borrador C-000099");
    // 08o (decisión 563; cambia la expectativa de 08e): con el borrador vencido (mar-2026) el embarque entra en «Por cerrar» y no se cierra.
    const vencido = entradaDe(conBorrador(base, vacio.id, "2026-03"));
    expect(llegadasVencidas(vencido).vacios).toEqual([]);
    expect(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: vacio.id, revision: 1 }] }, vencido)).toMatchObject({ ok: false, motivo: "sin_oc_vencido" });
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
    expect(ll.totales).toEqual({ llegadas: 3, embarques: 2, compras: 1, unidades: 850, unidades_posibles: 0 });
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

// ─── 08o: lo sin OC emitida vence, entra en «Por cerrar» y se reprograma, pero no se cierra (R-5 a R-8) ───

/**
 * Ficha 08o §6: `k' = nov-2026`. 261101 (en tránsito, Ingreso CD 20-nov): C-000031 · OC 4512 (300 u en nov: 200 directas y 100 en T1; 200 en
 * ene en T2) y C-000140 en negociación (100 u en nov, directas). 270901 (planificado): C-000141 · OC 4530 en aprobación JPA, 7,000 u. Sin
 * 261102 ni C-000052 del ejemplo de 08e.
 */
const S = {
  e270901: "e1000000-0000-4000-8000-000000000901",
  t9: "f1000000-0000-4000-8000-000000000009",
  c140: "c1000000-0000-4000-8000-000000000140",
  c141: "c1000000-0000-4000-8000-000000000141",
  l140: "d1000000-0000-4000-8000-000000000140",
  l141: "d1000000-0000-4000-8000-000000000141",
  x140: "aa000000-0000-4000-8000-000000000140",
  x141: "aa000000-0000-4000-8000-000000000141",
  a140: "ab000000-0000-4000-8000-000000000140",
  a141: "ab000000-0000-4000-8000-000000000141",
};

function ctxSinOc(op: { cd270901?: string; ingreso270901?: string | null; periodo141?: string; enT9?: boolean; fechaC31?: string } = {}): ContextoMovimiento {
  const ctx = ctxEjemplo();
  const e1 = ctx.embarques.find((e) => e.id === ID.e261101)!;
  const cd = op.cd270901 ?? "2026-11-10";
  const ingreso = op.ingreso270901 ?? null;
  const e2 = { ...e1, id: S.e270901, codigo: "270901", nombre: "Embarque 270901", estado: "planificado" as const, fecha_llegada_estimada: cd, fecha_ingreso_estimada: ingreso, periodo_llegada: periodoLlegada(null, ingreso, cd) };
  const c31 = { ...ctx.compras.find((c) => c.id === ID.c31)!, numero_oc: "4512", ...(op.fechaC31 ? { fecha_compra: op.fechaC31 } : {}) };
  const c140 = { ...c31, id: S.c140, numero: "C-000140", numero_oc: null, estado: "borrador" as const, etapa: "negociacion", fecha_compra: "2026-09-01" };
  const c141 = { ...c31, id: S.c141, numero: "C-000141", numero_oc: "4530", estado: "borrador" as const, etapa: "aprobacion_jpa", fecha_compra: "2026-09-01" };
  const l31 = ctx.lineas.find((l) => l.id === ID.l31)!;
  const t9 = { id: S.t9, embarque_id: S.e270901, codigo: "T9", nombre: "Paquete T9", responsable_id: null, estado: "abierto" as const, nota: null, fecha_ingreso_estimada: "2026-11-25", periodo_ingreso: "2026-11" };
  const periodo141 = op.periodo141 ?? "2026-11";
  return {
    ...ctx,
    embarques: [e1, e2],
    paquetes: [...ctx.paquetes, ...(op.enT9 ? [t9] : [])],
    compras: [c31, c140, c141],
    lineas: [l31, { ...l31, id: S.l140, compra_id: S.c140, unidades: 100 }, { ...l31, id: S.l141, compra_id: S.c141, unidades: 7000 }],
    entregas: [
      ...ctx.entregas.filter((x) => x.linea_id === ID.l31),
      { id: S.x140, linea_id: S.l140, periodo: "2026-11", unidades: 100, origen: "manual" },
      { id: S.x141, linea_id: S.l141, periodo: periodo141, unidades: 7000, origen: "manual" },
    ],
    asignaciones: [
      ...ctx.asignaciones.filter((a) => a.embarque_id === ID.e261101),
      { id: S.a140, entrega_id: S.x140, embarque_id: ID.e261101, paquete_id: null, unidades: 100 },
      { id: S.a141, entrega_id: S.x141, embarque_id: S.e270901, paquete_id: op.enT9 ? S.t9 : null, unidades: 7000 },
    ],
    recepciones: [],
  };
}

/** La entrada de «Por cerrar» con la etapa de cada compra (como `compraLlegada` del servicio). */
function entradaSinOc(ctx: ContextoMovimiento): EntradaLlegadas {
  const e = entradaDe(ctx);
  const etapa = new Map(ctx.compras.map((c) => [c.id, etapaDeCompra(c)]));
  return { ...e, compras: e.compras.map((c) => ({ ...c, etapa: etapa.get(c.id) })) };
}

const TEXTO_141 = "La compra C-000141 está por aprobar: si llegó, completa la aprobación, emite la OC y vuelve a cerrar; si no llegó, reprográmala.";
const TEXTO_140 = "La compra C-000140 está en negociación: no puede haber llegado. Reprográmala.";
const TEXTO_PARTIR = "Para mover solo esa compra, usa Partir ingreso… en el detalle del embarque; después cierra el resto.";

describe("08o · R-5: «Por cerrar» y la alerta con lo sin OC emitida", () => {
  it("con los dos vencidos: 2 grupos; firme y sin OC emitida separados; totales con unidades_posibles; Ingreso vencido ⇔ en la lista", () => {
    const entrada = entradaSinOc(ctxSinOc());
    const ll = llegadasVencidas(entrada);
    expect(ll.totales).toEqual({ llegadas: 2, embarques: 2, compras: 0, unidades: 300, unidades_posibles: 7100 });
    expect(embarqueDe(ll.grupos, ID.e261101)).toMatchObject({ vencido: 300, vencido_posibles: 100, borradores_excluidos: 1 });
    const g2 = embarqueDe(ll.grupos, S.e270901);
    expect(g2).toMatchObject({ vencido: 0, vencido_posibles: 7000, meses: ["2026-11"], desalineadas: 0, recepciones: [] });
    expect(g2?.compras).toEqual([{ id: S.c141, numero: "C-000141", numero_oc: "4530", proveedor: "Proveedor Norte", unidades: 7000, sin_oc: true, etapa: "aprobacion_jpa" }]);
    expect(embarqueDe(ll.grupos, ID.e261101)?.compras.map((c) => [c.numero, c.sin_oc, c.etapa])).toEqual([
      ["C-000031", false, "oc_emitida"],
      ["C-000140", true, "negociacion"],
    ]);
    for (const x of entrada.embarques) {
      const i = ingresoDeEmbarque({ estado: x.embarque.estado, periodo_llegada: x.embarque.mes, fecha_llegada_estimada: x.embarque.fecha_llegada_estimada }, x.asignaciones, { k_prima: K_PRIMA_EJEMPLO, hoy: "2026-12-18" });
      expect(i.estado === "ingreso_vencido", x.embarque.codigo).toBe(embarqueDe(ll.grupos, x.embarque.id) !== undefined);
    }
  });

  it("lo no vencido del mismo embarque separa firme y sin OC emitida; un embarque solo sin OC emitida de un mes futuro no entra", () => {
    const ll = llegadasVencidas(entradaSinOc(ctxSinOc({ cd270901: "2027-01-05", periodo141: "2027-01" })));
    expect(embarqueDe(ll.grupos, S.e270901)).toBeUndefined();
    expect(ll.totales).toEqual({ llegadas: 1, embarques: 1, compras: 0, unidades: 300, unidades_posibles: 100 });
    expect(embarqueDe(ll.grupos, ID.e261101)?.no_vencido).toEqual([{ mes: "2027-01", unidades: 200, posibles: 0, paquetes: ["T2"] }]);
  });
});

describe("08o · R-6: lo sin OC emitida no se cierra", () => {
  it("270901 → sin_oc_vencido con el texto de aprobación, ANTES de la guarda de desalineado (nunca «está desalineado»)", () => {
    const entrada = entradaSinOc(ctxSinOc());
    const g = embarqueDe(llegadasVencidas(entrada).grupos, S.e270901)!;
    expect([g.desalineadas, g.recepciones]).toEqual([0, []]);
    const r = planCerrar({ grupos: [{ tipo: "embarque", embarque_id: S.e270901, revision: 1 }] }, entrada);
    expect(r).toEqual({ ok: false, motivo: "sin_oc_vencido", detalle: TEXTO_141 });
  });

  it("261101 (mixto) → sin_oc_vencido con el texto de negociación más el de Partir ingreso; el paquete T1 (solo C-000031) sí se cierra", () => {
    const entrada = entradaSinOc(ctxSinOc());
    expect(planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261101, revision: 1 }] }, entrada)).toEqual({ ok: false, motivo: "sin_oc_vencido", detalle: `${TEXTO_140} ${TEXTO_PARTIR}` });
    const t1 = ok(planCerrar({ grupos: [{ tipo: "paquete", paquete_id: ID.t1, revision_embarque: 1 }] }, entrada));
    expect(t1.plan.compras.flatMap((c) => (c.recepciones.length > 0 ? [c.id] : []))).toEqual([ID.c31]);
    expect(t1.unidades).toBe(100);
  });

  it("con C-000031 fechada después de nov: motivo sin_oc_vencido y el texto con las dos frases (primero la de sin OC emitida); compras, todas", () => {
    const entrada = entradaSinOc(ctxSinOc({ fechaC31: "2026-12-01" }));
    const g = embarqueDe(llegadasVencidas(entrada).grupos, ID.e261101)!;
    const r = planCerrar({ grupos: [{ tipo: "embarque", embarque_id: ID.e261101, revision: 1 }] }, entrada);
    const fecha = textoFechaCompraPosterior(g.bloqueos);
    expect(fecha).not.toBeNull();
    expect(r).toEqual({ ok: false, motivo: "sin_oc_vencido", detalle: `${TEXTO_140} ${TEXTO_PARTIR} ${fecha}` });
    const b = bloqueoDeCierre(g.sin_oc, g.bloqueos, g.vencido > 0);
    expect(b?.motivo).toBe("sin_oc_vencido");
    expect(b?.compras.map((c) => c.numero)).toEqual(["C-000031", "C-000140"]);
    // Sin lo sin OC emitida, el bloqueo es el de la fecha de compra, como en 08e.
    expect(bloqueoDeCierre([], g.bloqueos, true)).toMatchObject({ motivo: "fecha_compra_posterior", texto: fecha });
    expect(bloqueoDeCierre([], [], true)).toBeNull();
  });

  it("I-E1: ningún plan ni parte lleva una recepción de un borrador", () => {
    const ll = llegadasVencidas(entradaSinOc(ctxSinOc()));
    const borradores = new Set([S.c140, S.c141]);
    for (const g of ll.grupos) {
      if (g.tipo !== "embarque") continue;
      expect(g.recepciones.some((r) => borradores.has(r.compra_id))).toBe(false);
      for (const p of g.partes) expect(p.recepciones.some((r) => borradores.has(r.compra_id))).toBe(false);
    }
  });

  it("textos por etapa: propuesta como negociación; varias compras en plural en Partir ingreso", () => {
    const b = (numero: string, etapa: "propuesta" | "aprobacion_sa") => ({ compra_id: numero, numero, etapa, fecha_compra: "2026-09-01", mes_llegada: "2026-11" });
    expect(textoSinOcVencido([b("C-000201", "propuesta")], false)).toBe("La compra C-000201 está en propuesta: no puede haber llegado. Reprográmala.");
    expect(textoSinOcVencido([b("C-000203", "aprobacion_sa"), b("C-000202", "propuesta")], true)).toBe(
      "La compra C-000202 está en propuesta: no puede haber llegado. Reprográmala. La compra C-000203 está por aprobar: si llegó, completa la aprobación, emite la OC y vuelve a cerrar; si no llegó, reprográmala. Para mover solo esas compras, usa Partir ingreso… en el detalle del embarque; después cierra el resto.",
    );
    expect(textoSinOcVencido([], true)).toBeNull();
  });
});

describe("08o · R-7: lo sin OC emitida no pasa a Recibido", () => {
  it("cerrado todo lo firme de 261101 (con un borrador asignado), estadoTrasCerrar da null; un embarque con borrador nunca está en vacíos", () => {
    const ctx = ctxSinOc();
    const sinT2 = { ...ctx, asignaciones: ctx.asignaciones.filter((a) => a.id !== ID.aT2) };
    const ll = llegadasVencidas(entradaSinOc(sinT2));
    const g = embarqueDe(ll.grupos, ID.e261101)!;
    expect(g.recepciones.reduce((s, r) => s + r.unidades, 0)).toBe(300);
    expect(estadoTrasCerrar(g, g.recepciones)).toBeNull();
    expect(ll.vacios.map((v) => v.embarque.id)).not.toContain(ID.e261101);
    expect(ll.vacios.map((v) => v.embarque.id)).not.toContain(S.e270901);
  });
});

describe("08o · R-8: reprogramar desde «Por cerrar»", () => {
  it("cambioReprogramarEmbarque(270901, 05-ene-2027) → ok; con 20-nov sigue vencida por C-000141; mueve 7,000 u", () => {
    const entrada = entradaSinOc(ctxSinOc());
    const g = embarqueDe(llegadasVencidas(entrada).grupos, S.e270901)!;
    expect(cambioReprogramarEmbarque(g, "2027-01-05")).toEqual({ ok: true, fecha_ingreso_stock: "2027-01-05", paquetes: [] });
    const asignaciones = entrada.embarques.find((x) => x.embarque.id === S.e270901)!.asignaciones;
    expect(sigueVencidaTras(g, asignaciones, { fecha_ingreso_stock: "2027-01-05", paquetes: [] }, K_PRIMA_EJEMPLO)).toBeNull();
    expect(sigueVencidaTras(g, asignaciones, { fecha_ingreso_stock: "2026-11-20", paquetes: [] }, K_PRIMA_EJEMPLO)).toMatchObject({ motivo: "sigue_vencida" });
    // Lo que responde reprogramar (`servicio.ts`): firme + sin OC emitida.
    expect(g.vencido + g.vencido_posibles).toBe(7000);
  });

  it("un paquete con ingreso propio con solo lo sin OC emitida vencido no da sin_vencido: se reprograma el paquete", () => {
    const g = embarqueDe(llegadasVencidas(entradaSinOc(ctxSinOc({ enT9: true }))).grupos, S.e270901)!;
    expect(g.partes.map((p) => [p.paquete?.codigo, p.vencido, p.vencido_posibles])).toEqual([["T9", 0, 7000]]);
    expect(cambioReprogramarEmbarque(g, "2027-01-05")).toEqual({ ok: true, paquetes: [{ id: S.t9, fecha_ingreso: "2027-01-05" }] });
    expect(planCerrar({ grupos: [{ tipo: "paquete", paquete_id: S.t9, revision_embarque: 1 }] }, entradaSinOc(ctxSinOc({ enT9: true })))).toEqual({ ok: false, motivo: "sin_oc_vencido", detalle: TEXTO_141 });
  });
});
