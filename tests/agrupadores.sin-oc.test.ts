import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  cuenta,
  esPosible,
  esVencidaEn,
  huellaContenido,
  ingresoDeEmbarque,
  ordenTarjetas,
  pasaFiltroPendiente,
  posiblesPorPaquete,
  resumenAValidar,
  seEspera,
  sinEmbarque,
  textoComprasSinOc,
  type AsignacionTarjeta,
  type ContextoTarjeta,
  type EmbarqueTarjeta,
} from "@/lib/compras/agrupadores/tarjetas";
import { aplicarMovimientos, planCambiarFechas, type ContextoMovimiento } from "@/lib/compras/agrupadores/movimiento";
import { planMoverOc } from "@/lib/compras/agrupadores/mover-partir";
import type { AsignacionRegistro, EmbarqueRegistro } from "@/lib/compras/agrupadores/tipos";
import { ESTADOS_QUE_CUENTAN, ESTADOS_SIN_OC_EMITIDA, type CompraRegistro, type EntregaRegistro } from "@/lib/compras/tipos";
import { ESTADOS_COMPRA_POSIBLES } from "@/lib/flujo/tipos";
import { ingresosDeFila, ingresosPorFila } from "@/lib/flujo/ingresos";
import { COMPRA, LINEA, registrosC12 } from "./compras.fixture";
import { RESOLVER, claveDenim } from "./flujo.soporte";
import { COMPRA_M, EMBARQUE_M, ctxM } from "./agrupadores.mover-partir.fixture";

/**
 * Ficha 08o (las compras sin OC emitida cuentan en los embarques): reglas puras de backend R-1 a R-4, R-9, R-10, R-11, R-14 y R-15. Datos
 * inventados de la ficha (§6): `k' = nov-2026`, hoy 18-dic-2026.
 *  - 261101: C-000031 (OC 4512, confirmada, 300 u en nov) y C-000140 (en negociación, 100 u en nov).
 *  - 270901: C-000141 (OC 4530, en aprobación JPA, 7,000 u; Ingreso CD 10-dic-2026, ingreso al stock ene-2027).
 */

const CTX: ContextoTarjeta = { k_prima: "2026-11", hoy: "2026-12-18" };
const E261101: EmbarqueTarjeta = { estado: "en_transito", periodo_llegada: "2026-11", fecha_llegada_estimada: "2026-11-20" };
const E270901: EmbarqueTarjeta = { estado: "planificado", periodo_llegada: "2027-01", fecha_llegada_estimada: "2026-12-10" };

const C31 = { id: "c031", estado: "confirmada" as const, revision: 1, numero: "C-000031", numero_oc: "4512" };
const C140 = { id: "c140", estado: "borrador" as const, revision: 1, numero: "C-000140", numero_oc: null, etapa: "negociacion" as const };
const C141 = { id: "c141", estado: "borrador" as const, revision: 1, numero: "C-000141", numero_oc: "4530", etapa: "aprobacion_jpa" as const };

const asig = (id: string, compra: AsignacionTarjeta["compra"], unidades: number, mes: string, extra: Partial<AsignacionTarjeta> = {}): AsignacionTarjeta => ({
  id,
  unidades,
  pendiente: unidades,
  historica: false,
  mes,
  paquete: null,
  compra,
  marca: "ALFA",
  periodo_entrega: mes,
  ...extra,
});

const de261101 = () => [asig("a31", C31, 300, "2026-11"), asig("a140", C140, 100, "2026-11")];
const de270901 = (extra: Partial<AsignacionTarjeta> = {}) => [asig("a141", C141, 7000, "2027-01", extra)];

describe("08o · R-1: firme y sin OC emitida siempre separados", () => {
  it("261101: por_ingresar 300 = Σ por_mes.unidades; borrador 100 = Σ por_mes.posibles; ocs y compras_sin_oc", () => {
    const i = ingresoDeEmbarque(E261101, de261101(), CTX);
    expect(i.por_ingresar).toBe(300);
    expect(i.por_ingresar).toBe(i.por_mes.reduce((s, m) => s + m.unidades, 0));
    expect(i.borrador).toBe(100);
    expect(i.borrador).toBe(i.por_mes.reduce((s, m) => s + m.posibles, 0));
    expect(i.asignadas).toBe(300);
    expect(i.ocs).toEqual(["4512"]);
    expect(i.compras_sin_oc).toEqual([{ numero: "C-000140", numero_oc: null, etapa: "negociacion" }]);
    expect(i.por_mes).toEqual([{ mes: "2026-11", unidades: 300, posibles: 100, paquetes: [] }]);
    expect(i.por_marca).toEqual([{ etiqueta: "ALFA", unidades: 300, posibles: 100 }]);
  });

  it("un borrador histórico no suma a nada (ni borrador, ni posibles, ni compras_sin_oc)", () => {
    const i = ingresoDeEmbarque(E261101, [...de261101(), asig("ah", { ...C140, id: "c150", numero: "C-000150" }, 500, "2026-11", { historica: true, pendiente: 0 })], CTX);
    expect(i.borrador).toBe(100);
    expect(i.compras_sin_oc.map((c) => c.numero)).toEqual(["C-000140"]);
  });

  it("sin etapa leída, la de un borrador se deriva del estado (negociación)", () => {
    const { etapa: _omitida, ...sinEtapa } = C140;
    void _omitida;
    expect(ingresoDeEmbarque(E261101, [asig("x", sinEtapa, 10, "2027-02")], CTX).compras_sin_oc).toEqual([{ numero: "C-000140", numero_oc: null, etapa: "negociacion" }]);
  });
});

describe("08o · R-2: solo sin OC emitida = con pendiente", () => {
  const futuro: EmbarqueTarjeta = { ...E270901, fecha_llegada_estimada: "2027-01-05" };

  it("270901 con Ingreso CD futuro: Ingreso pendiente, primer mes ene-2027, por_mes con unidades 0 y la OC reservada", () => {
    const i = ingresoDeEmbarque(futuro, de270901(), CTX);
    expect(i).toMatchObject({ estado: "ingreso_pendiente", primer_mes: "2027-01", por_ingresar: 0, borrador: 7000, ocs: [], en_cd_desde: null });
    expect(i.por_mes).toEqual([{ mes: "2027-01", unidades: 0, posibles: 7000, paquetes: [] }]);
    expect(i.compras_sin_oc[0].numero_oc).toBe("4530");
    expect(i.compras_sin_oc[0].etapa).toBe("aprobacion_jpa");
  });

  it("pasaFiltroPendiente: «con» sí y «sin» no; ordenTarjetas lo pone en el grupo con pendiente", () => {
    const i = ingresoDeEmbarque(futuro, de270901(), CTX);
    const t = { id: "e2", codigo: "270901", estado: "planificado" as const, periodo_llegada: "2027-01", ingreso: i };
    expect(pasaFiltroPendiente(t, "con")).toBe(true);
    expect(pasaFiltroPendiente(t, "sin")).toBe(false);
    // Un embarque sin pendiente con un periodo anterior queda después (grupo 1).
    const vacio = { id: "e1", codigo: "261001", estado: "planificado" as const, periodo_llegada: "2026-10", ingreso: { por_ingresar: 0, borrador: 0, primer_mes: null } };
    expect([vacio, t].sort(ordenTarjetas).map((x) => x.codigo)).toEqual(["270901", "261001"]);
  });

  it("la búsqueda `q` mira el número y la OC de las compras sin OC emitida (q=4530 lo encuentra)", () => {
    const texto = textoComprasSinOc(ingresoDeEmbarque(futuro, de270901(), CTX));
    expect(texto).toContain("4530");
    expect(texto).toContain("C-000141");
  });
});

describe("08o · R-3 y R-4: Retrasado y vencido igual que uno firme", () => {
  it("R-3: 270901 tal cual (Ingreso CD 10-dic < hoy, ingreso ene-2027): Retrasado en CD desde el 10-dic", () => {
    expect(ingresoDeEmbarque(E270901, de270901(), CTX)).toMatchObject({ estado: "retrasado", en_cd_desde: "2026-12-10" });
  });

  it("R-4: con la entrega en nov-2026, esVencidaEn e «Ingreso vencido»; desalineada (ingreso ene, entrega nov), también (manda la entrega)", () => {
    const nov = de270901({ mes: "2026-11", periodo_entrega: "2026-11" });
    expect(esVencidaEn(nov[0], CTX.k_prima)).toBe(true);
    expect(ingresoDeEmbarque({ ...E270901, periodo_llegada: "2026-11" }, nov, CTX).estado).toBe("ingreso_vencido");
    const desalineada = de270901({ mes: "2027-01", periodo_entrega: "2026-11" });
    expect(esVencidaEn(desalineada[0], CTX.k_prima)).toBe(true);
    expect(ingresoDeEmbarque(E270901, desalineada, CTX).estado).toBe("ingreso_vencido");
  });

  it("los tres predicados: cuenta = firme (ESTADOS_QUE_CUENTAN), esPosible = borrador no histórico, seEspera = los dos", () => {
    const [a31, a140] = de261101();
    expect([cuenta(a31), esPosible(a31), seEspera(a31)]).toEqual([true, false, true]);
    expect([cuenta(a140), esPosible(a140), seEspera(a140)]).toEqual([false, true, true]);
    const historico = { ...a140, historica: true };
    expect([cuenta(historico), esPosible(historico), seEspera(historico)]).toEqual([false, false, false]);
    expect(seEspera({ historica: false, compra: { ...C31, estado: "cancelada" } })).toBe(false);
  });
});

describe("08o · R-11: la validación sigue firme", () => {
  it("validar 261101 manda unidades 300 y el resumen solo con meses con unidades > 0", () => {
    const i = ingresoDeEmbarque(E261101, [...de261101(), asig("a142", { ...C140, id: "c142", numero: "C-000142" }, 50, "2027-02")], CTX);
    expect(i.por_mes.map((m) => m.mes)).toEqual(["2026-11", "2027-02"]);
    expect(i.por_ingresar).toBe(300);
    expect(resumenAValidar(i)).toEqual([{ mes: "2026-11", unidades: 300 }]);
    // Solo sin OC emitida: no hay nada firme que validar.
    expect(resumenAValidar(ingresoDeEmbarque(E270901, de270901(), CTX))).toEqual([]);
  });

  it("huellaContenido: no cambia con la revisión o la etapa de C-000140; sí con sus unidades, su mes o al confirmarla", () => {
    const base = huellaContenido(E261101, de261101());
    const con = (c: Partial<AsignacionTarjeta["compra"]>, a: Partial<AsignacionTarjeta> = {}) => huellaContenido(E261101, [de261101()[0], { ...de261101()[1], ...a, compra: { ...C140, ...c } }]);
    expect(con({ revision: 7 })).toBe(base);
    expect(con({ etapa: "propuesta" })).toBe(base);
    expect(con({}, { unidades: 90, pendiente: 90 })).not.toBe(base);
    expect(con({}, { mes: "2026-12" })).not.toBe(base);
    expect(con({ estado: "confirmada" })).not.toBe(base);
    // Lo firme sí lleva su revisión, como antes.
    expect(huellaContenido(E261101, [{ ...de261101()[0], compra: { ...C31, revision: 2 } }, de261101()[1]])).not.toBe(base);
  });

  it("un embarque sin borradores tiene la misma huella que en 0.39.0 (misma fórmula con la revisión en cada fila)", () => {
    const asignaciones = [asig("a2", { ...C31, revision: 4 }, 200, "2026-12", { paquete: { id: "p1", codigo: "T1", ingreso_propio: true } }), asig("a1", C31, 300, "2026-11")];
    const filas = [...asignaciones].sort((a, b) => (a.id < b.id ? -1 : 1)).map((a) => [a.id, a.unidades, a.pendiente, a.mes, a.paquete?.id ?? "", a.compra.estado, a.compra.revision].join("|"));
    const v0390 = createHash("md5").update([`embarque|${E261101.periodo_llegada}|${E261101.estado}`, ...filas].join("\n")).digest("hex");
    expect(huellaContenido(E261101, asignaciones)).toBe(v0390);
  });
});

describe("08o · R-7 (parte pura): lo sin OC emitida que le queda a cada paquete", () => {
  it("«Cerrado sin mover stock (quedan 100 u sin OC emitida)»: 100 en T1; lo firme y lo histórico no suman", () => {
    const t1 = { id: "p1", codigo: "T1", ingreso_propio: false };
    const m = posiblesPorPaquete([
      asig("a31", C31, 300, "2026-11", { paquete: t1 }),
      asig("a140", C140, 100, "2026-11", { paquete: t1 }),
      asig("ah", C140, 40, "2026-11", { paquete: t1, historica: true, pendiente: 0 }),
      asig("a141", C141, 70, "2027-01"),
    ]);
    expect([...m]).toEqual([["p1", 100]]);
  });
});

// ─── R-9 y R-10: las fechas mueven lo sin OC emitida y el Flujo lo ve como posible ───

const AHORA = { fecha: "2026-12-18", hora: "10:00" };
const E270901_ID = "e7000000-0000-4000-8000-000000000901";
const ASIG_141 = "b7000000-0000-4000-8000-000000000141";

const embarque270901 = (p: Partial<EmbarqueRegistro> = {}): EmbarqueRegistro => ({
  id: E270901_ID,
  codigo: "270901",
  nombre: "Embarque 270901",
  tipo: "importacion",
  viaje_id: null,
  responsable_id: null,
  referencia_logistica: null,
  puerto_embarque: null,
  fecha_salida_estimada: null,
  fecha_puerto_estimada: null,
  fecha_llegada_estimada: "2026-12-10",
  fecha_inicio_operativo_estimada: null,
  hora_inicio_operativo: null,
  fecha_ingreso_estimada: null,
  fecha_llegada_real: null,
  periodo_llegada: "2026-12",
  hito_confirmado: null,
  origen: null,
  estado: "planificado",
  nota: null,
  revision: 1,
  ...p,
});

/** C-000012 del fixture de compras en BORRADOR (como C-000141), con 7,000 u en una entrega asignada entera a 270901. */
function ctx270901(e: EmbarqueRegistro, periodoEntrega: string, opciones: { historica?: boolean } = {}): ContextoMovimiento {
  const r = registrosC12({ estado: "borrador", entregas: [[periodoEntrega, 7000]] });
  const lineas = r.lineas.map((l) => ({ ...l, unidades: 7000, activo: !opciones.historica }));
  const asignaciones: AsignacionRegistro[] = [{ id: ASIG_141, entrega_id: r.entregas[0].id, embarque_id: e.id, paquete_id: null, unidades: 7000 }];
  return {
    k_prima: "2026-11",
    viajes: [],
    embarques: [e],
    paquetes: [],
    asignaciones,
    compras: r.compras,
    lineas,
    entregas: r.entregas,
    repartos: [],
    recepciones: [],
    viaje_de_compra: {},
    repartos_por_id: new Map(),
    nodos: new Map(),
  };
}

const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error(`se esperaba ok: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
};

describe("08o · R-9: las fechas mueven lo sin OC emitida (regresión, dos variantes)", () => {
  it("(a) Ingreso al stock sin fijar: el Ingreso CD al 15-feb-2027 mueve la entrega de la compra en borrador a feb-2027", () => {
    const ctx = ctx270901(embarque270901(), "2026-12");
    const plan = ok(planCambiarFechas({ embarque_id: E270901_ID, revision: 1, fecha_ingreso_cd: "2027-02-15", motivo: "El proveedor se demora", causa: "produccion", ahora: AHORA }, ctx));
    expect(plan.aplicable.movimientos).toEqual([expect.objectContaining({ asignacion_id: ASIG_141, compra_id: COMPRA.c12, unidades: 7000, destino: expect.objectContaining({ periodo: "2027-02", embarque_id: E270901_ID }) })]);
  });

  it("(b) Ingreso al stock fijado el 20-ene-2027: solo el Ingreso CD al 15-ene no mueve nada y la insignia sigue el CD", () => {
    const e = embarque270901({ fecha_ingreso_estimada: "2027-01-20", periodo_llegada: "2027-01" });
    const ctx = ctx270901(e, "2027-01");
    const plan = ok(planCambiarFechas({ embarque_id: E270901_ID, revision: 1, fecha_ingreso_cd: "2027-01-15", motivo: "Llega más tarde al CD", causa: "produccion", ahora: AHORA }, ctx));
    expect(plan.aplicable.movimientos).toEqual([]);
    // Antes Retrasado (CD 10-dic < hoy); con el CD el 15-ene, Ingreso pendiente.
    expect(ingresoDeEmbarque({ estado: "planificado", periodo_llegada: "2027-01", fecha_llegada_estimada: "2026-12-10" }, de270901(), CTX).estado).toBe("retrasado");
    expect(ingresoDeEmbarque({ estado: "planificado", periodo_llegada: "2027-01", fecha_llegada_estimada: "2027-01-15" }, de270901(), CTX).estado).toBe("ingreso_pendiente");
  });

  it("con la asignación histórica (línea inactiva), ninguna variante la mueve", () => {
    const ctx = ctx270901(embarque270901(), "2026-12", { historica: true });
    const plan = ok(planCambiarFechas({ embarque_id: E270901_ID, revision: 1, fecha_ingreso_cd: "2027-02-15", motivo: "El proveedor se demora", causa: "produccion", ahora: AHORA }, ctx));
    expect(plan.aplicable.movimientos).toEqual([]);
  });
});

describe("08o · R-10: el Flujo se mueve como posible", () => {
  const MESES = ["2026-12", "2027-01", "2027-02", "2027-03"];

  it("con el movimiento de R-9 (a) aplicado, los posibles pasan de su mes a feb-2027; con los estados firmes no aparecen", () => {
    const ctx = ctx270901(embarque270901(), "2027-01");
    const plan = ok(planCambiarFechas({ embarque_id: E270901_ID, revision: 1, fecha_ingreso_cd: "2027-02-15", motivo: "El proveedor se demora", causa: "produccion", ahora: AHORA }, ctx));
    const aplicado = aplicarMovimientos({ entregas: ctx.entregas, asignaciones: ctx.asignaciones }, plan.aplicable.movimientos);
    if (!aplicado.ok) throw new Error(aplicado.detalle);
    const entregasDespues: EntregaRegistro[] = aplicado.entregas
      .filter((x) => x.unidades > 0)
      .map((x, i) => ({ id: x.id ?? `nueva-${i}`, linea_id: x.linea_id, periodo: x.periodo, unidades: x.unidades, origen: "embarque" }));
    const registros = (entregas: readonly EntregaRegistro[]) => ({ compras: ctx.compras as CompraRegistro[], lineas: [...ctx.lineas], entregas: [...entregas], repartos: [], recepciones: [], kPrima: "2026-11", hasta: "2027-12", resolver: RESOLVER });
    const antes = ingresosPorFila({ ...registros(ctx.entregas), estados: ESTADOS_COMPRA_POSIBLES });
    const despues = ingresosPorFila({ ...registros(entregasDespues), estados: ESTADOS_COMPRA_POSIBLES });
    expect(ingresosDeFila(antes.filas.get(claveDenim), MESES)).toEqual([0, 7000, 0, 0]);
    expect(ingresosDeFila(despues.filas.get(claveDenim), MESES)).toEqual([0, 0, 7000, 0]);
    expect(ingresosPorFila(registros(entregasDespues)).filas.size).toBe(0);
  });

  it("con la entrega en nov-2026 (vencida) y antes de reprogramar, la pasada de posibles la pone en dic-2026 (k'+1)", () => {
    const ctx = ctx270901(embarque270901(), "2026-11");
    const r = ingresosPorFila({ compras: ctx.compras as CompraRegistro[], lineas: [...ctx.lineas], entregas: [...ctx.entregas], repartos: [], recepciones: [], kPrima: "2026-11", hasta: "2027-12", resolver: RESOLVER, estados: ESTADOS_COMPRA_POSIBLES });
    expect(ingresosDeFila(r.filas.get(claveDenim), MESES)).toEqual([7000, 0, 0, 0]);
    expect(LINEA.c12).toBe(ctx.lineas[0].id);
  });
});

describe("08o · R-14: Mover o partir cuenta lo sin OC emitida antes y después", () => {
  it("mover C-000204 (borrador, 120 u) de 270101 a 270201: posibles 120 → 0 en el origen y 0 → 120 en el destino; el firme no cambia", () => {
    const r = planMoverOc(
      {
        embarque_id: EMBARQUE_M.e270101,
        revision: 3,
        compras: [COMPRA_M.c204],
        embarque_destino_id: EMBARQUE_M.e270201,
        revision_destino: 3,
        paquete_destino_id: null,
        causa: "naviera",
        motivo: "La naviera cambió el buque",
        validaciones_abiertas: [],
        puede_cancelar: false,
      },
      ctxM(),
    );
    if (!r.ok) throw new Error(JSON.stringify(r));
    const [origen, destino] = r.vista.efecto;
    expect(origen).toMatchObject({ codigo: "270101", posibles_antes: 120, posibles_despues: 0 });
    expect(origen.por_ingresar_antes).toBe(origen.por_ingresar_despues);
    expect(destino).toMatchObject({ codigo: "270201", posibles_antes: 0, posibles_despues: 120, por_ingresar_antes: 300, por_ingresar_despues: 300 });
    expect(destino.por_mes_despues.reduce((s, m) => s + m.posibles, 0)).toBe(120);
    expect(origen.por_mes_despues.every((m) => m.unidades + m.posibles > 0)).toBe(true);
  });
});

describe("08o · R-15: lo que no cambia", () => {
  it("«Sin embarque» no cuenta un borrador sin embarque", () => {
    const s = sinEmbarque({
      compras: [
        { id: "c1", estado: "confirmada" },
        { id: "c2", estado: "borrador" },
      ],
      lineas: [
        { id: "l1", compra_id: "c1", activo: true, unidades: 100, unidades_recibidas: 0, unidades_canceladas: 0 },
        { id: "l2", compra_id: "c2", activo: true, unidades: 900, unidades_recibidas: 0, unidades_canceladas: 0 },
      ],
      entregas: [
        { id: "x1", linea_id: "l1", periodo: "2027-01", unidades: 100 },
        { id: "x2", linea_id: "l2", periodo: "2027-01", unidades: 900 },
      ],
      asignaciones: [],
    });
    expect(s).toMatchObject({ por_ingresar: 100, compras: 1 });
  });

  it("`cuenta` sigue siendo ESTADOS_QUE_CUENTAN; ESTADOS_SIN_OC_EMITIDA es el mismo valor que ESTADOS_COMPRA_POSIBLES del Flujo", () => {
    for (const estado of ["borrador", "confirmada", "recibida", "cancelada"] as const) expect(cuenta({ historica: false, compra: { ...C31, estado } })).toBe(ESTADOS_QUE_CUENTAN.includes(estado));
    expect([...ESTADOS_SIN_OC_EMITIDA]).toEqual([...ESTADOS_COMPRA_POSIBLES]);
  });
});
