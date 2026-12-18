import { describe, expect, it } from "vitest";
import {
  planMoverAPaquete,
  planPasarPendientes,
  pendientesPorAsignacion,
  rotuloOc,
  type ContextoMovimiento,
  type ResultadoPlanMovimiento,
} from "@/lib/compras/agrupadores/movimiento";
import { contextoSimulado, planMoverOc, planPartir, type EntradaMoverOc, type EntradaPartir, type ResultadoMoverOc, type ResultadoPartir } from "@/lib/compras/agrupadores/mover-partir";
import { ID_AGRUPADOR_NUEVO } from "@/lib/compras/agrupadores/tipos";
import { REPARTO_BETA_V2 } from "./compras.fixture";
import { ASIGNACION_M, COMPRA_M, EMBARQUE_M, LINEA_M, PAQUETE_M, ctxM, repartoBetaV2 } from "./agrupadores.mover-partir.fixture";

/**
 * Ficha 08m (§3.5, §5): `planMoverOc` y `planPartir` sobre los casos sintéticos de §5.1 (`k' = nov-2026`), sin base, más la generalización de
 * `planPasarPendientes` y `planMoverAPaquete` (I-1) sin cambiar su comportamiento por defecto. Los casos M y P son los de la ficha.
 */

const E = EMBARQUE_M;
const A = ASIGNACION_M;

const moverOc = (cambios: Partial<EntradaMoverOc> = {}, c: ContextoMovimiento = ctxM()): ResultadoMoverOc =>
  planMoverOc(
    {
      embarque_id: E.e270101,
      revision: 3,
      compras: [COMPRA_M.c201],
      embarque_destino_id: E.e270201,
      revision_destino: 3,
      paquete_destino_id: null,
      causa: "naviera",
      motivo: "La naviera cambió el buque",
      validaciones_abiertas: [E.e270101],
      puede_cancelar: false,
      ...cambios,
    },
    c,
  );

const PAQUETE_TANDA2 = { nombre: "Tanda 2", responsable_id: null, fecha_ingreso_stock: "2027-03-10" };
const EMBARQUE_PARTE2 = { nombre: "Contenedor Norte · parte 2", responsable_id: null, fecha_llegada_estimada: "2027-02-05" };

type ComunPartir = Omit<EntradaPartir, "modo" | "paquete" | "embarque">;
const comun = (cambios: Partial<ComunPartir> = {}): ComunPartir => ({
  embarque_id: E.e270101,
  revision: 3,
  items: [
    { asignacion_id: A.l1Ene270101, unidades: 250 },
    { asignacion_id: A.l2Ene270101, unidades: 400 },
  ],
  causa: "cola_conteo",
  motivo: "El CD procesa en dos tandas",
  validaciones_abiertas: [E.e270101],
  puede_cancelar: false,
  ...cambios,
});
const partirPaquete = (cambios: Partial<ComunPartir> = {}, paquete: Partial<typeof PAQUETE_TANDA2> & { codigo?: string } = {}, c: ContextoMovimiento = ctxM()): ResultadoPartir =>
  planPartir({ ...comun(cambios), modo: "paquete", paquete: { ...PAQUETE_TANDA2, ...paquete } }, c);
const partirEmbarque = (cambios: Partial<ComunPartir> = {}, embarque: Record<string, string | null> = {}, c: ContextoMovimiento = ctxM()): ResultadoPartir =>
  planPartir({ ...comun(cambios), modo: "embarque", embarque: { ...EMBARQUE_PARTE2, ...embarque } }, c);

function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`se esperaba un plan: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}
const rechazo = (r: ResultadoMoverOc | ResultadoPartir | ResultadoPlanMovimiento) => (r.ok ? null : r);
const avisos = (r: { ok: true; vista: { avisos: { aviso: string }[] } }) => r.vista.avisos.map((a) => a.aviso);
const detalleDe = (r: { ok: true; vista: { avisos: { aviso: string; detalle?: string }[] } }, aviso: string) => r.vista.avisos.filter((a) => a.aviso === aviso).map((a) => a.detalle);

/** Unidades por (línea, mes) del contexto después de aplicar los movimientos del plan. */
function entregasTras(c: ContextoMovimiento, r: { aplicable: { movimientos: Parameters<typeof contextoSimulado>[1] } }, lineaId: string) {
  const sim = contextoSimulado(c, r.aplicable.movimientos);
  if (!sim) throw new Error("no se pudo simular");
  return Object.fromEntries(sim.entregas.filter((e) => e.linea_id === lineaId).map((e) => [e.periodo.slice(0, 7), e.unidades]));
}

describe("rotuloOc (M-11)", () => {
  it("«OC 4501» si tiene OC; si no, su número interno", () => {
    expect(rotuloOc({ numero: "C-000201", numero_oc: "4501" })).toBe("OC 4501");
    expect(rotuloOc({ numero: "C-000204", numero_oc: null })).toBe("C-000204");
    expect(rotuloOc({ numero: "C-000204" })).toBe("C-000204");
  });
});

describe("generalización sin cambio por defecto (I-1, §3.5)", () => {
  it("planPasarPendientes con ids sueltos mueve todo lo pendiente y conserva la acción y la ausencia de causa de 08b", () => {
    const r = ok(planPasarPendientes({ embarque_id: E.e270101, revision: 3, embarque_destino_id: E.e270201, revision_destino: 3, paquete_destino_id: null, asignaciones: [A.poloEne270101], motivo: "x" }, ctxM()));
    expect(r.aplicable.accion).toBe("pasar_pendientes");
    expect("causa" in r.aplicable).toBe(false);
    expect(r.vista.unidades_movidas).toBe(200);
  });

  it("planPasarPendientes con `{ id, unidades }` mueve solo esas unidades y rechaza más que lo pendiente", () => {
    const r = ok(planPasarPendientes({ embarque_id: E.e270101, revision: 3, embarque_destino_id: E.e270201, revision_destino: 3, paquete_destino_id: null, asignaciones: [{ id: A.poloEne270101, unidades: 50 }], motivo: "x" }, ctxM()));
    expect(r.vista.unidades_movidas).toBe(50);
    const mal = planPasarPendientes({ embarque_id: E.e270101, revision: 3, embarque_destino_id: E.e270201, revision_destino: 3, paquete_destino_id: null, asignaciones: [{ id: A.poloEne270101, unidades: 201 }], motivo: "x" }, ctxM());
    expect(rechazo(mal)?.motivo).toBe("excede_pendiente");
  });

  it("planMoverAPaquete sin acción descarta la causa si el mes no cambia (08b-1b) y la conserva con una acción explícita (R-23)", () => {
    const entrada = { embarque_id: E.e270101, revision: 3, paquete_id: PAQUETE_M.p270101, asignaciones: [{ id: A.l1Ene270101, unidades: 100 }], motivo: "x", causa: "correccion" as const };
    const viejo = ok(planMoverAPaquete(entrada, ctxM()));
    expect([viejo.aplicable.accion, "causa" in viejo.aplicable]).toEqual(["mover_a_paquete", false]);
    const nuevo = ok(planMoverAPaquete(entrada, ctxM(), { accion: "partir_ingreso" }));
    expect([nuevo.aplicable.accion, nuevo.aplicable.causa]).toEqual(["partir_ingreso", "correccion"]);
  });

  it("planMoverAPaquete conserva por defecto el veto a las asignaciones con recepciones si cambia el mes; `vetoVinculadas: false` lo quita (I-2)", () => {
    const sintetico = { id: ID_AGRUPADOR_NUEVO, embarque_id: E.e261105, codigo: "nuevo", nombre: "Tanda", responsable_id: null, estado: "abierto" as const, nota: null, fecha_ingreso_estimada: "2027-01-10", periodo_ingreso: "2027-01" };
    const entrada = { embarque_id: E.e261105, revision: 3, paquete_id: ID_AGRUPADOR_NUEVO, asignaciones: [{ id: A.pantalonNov261105, unidades: 250 }], motivo: "x", causa: "cola_conteo" as const };
    expect(rechazo(planMoverAPaquete(entrada, ctxM(), { paqueteSintetico: sintetico }))?.motivo).toBe("asignacion_con_recepciones");
    expect(planMoverAPaquete(entrada, ctxM(), { paqueteSintetico: sintetico, vetoVinculadas: false }).ok).toBe(true);
  });
});

describe("planMoverOc (§3.5; casos M de §5.1)", () => {
  it("M1 · la OC 4501 entera de 270101 a 270201: fusión, reparto del lote, avisos, efecto y resumen", () => {
    const c = ctxM();
    const r = ok(moverOc({}, c));
    expect(r.aplicable.operacion).toBe("pasar_pendientes");
    expect(r.aplicable.accion).toBe("mover_oc");
    expect(r.aplicable.causa).toBe("naviera");
    expect(r.vista.unidades_movidas).toBe(1600);
    // R-1: las dos asignaciones de l1 (sin paquete y en P270101) y la del lote; ninguna de otra OC.
    expect(new Set(r.aplicable.movimientos.map((m) => m.asignacion_id))).toEqual(new Set([A.l1Ene270101, A.l1EneP270101, A.l2Ene270101]));
    expect(entregasTras(c, r, LINEA_M.l1)).toEqual({ "2027-02": 700 });
    expect(entregasTras(c, r, LINEA_M.l2)).toEqual({ "2027-02": 1000 });
    expect(r.aplicable.repartos.map((x) => x.periodo)).toEqual(["2027-02"]);
    expect(avisos(r)).toEqual(expect.arrayContaining(["viaje_cerrado", "viaje_distinto", "entregas_fusionadas", "validacion_caduca"]));
    expect(avisos(r)).not.toContain("origen_sin_pendiente");
    expect(detalleDe(r, "validacion_caduca")).toEqual(["La validación de 270101 contra Por recibir quedará desactualizada."]);
    expect(r.vista.efecto).toEqual([
      // 08o (§4.3): el efecto suma lo sin OC emitida (C-000204, borrador, 120 u en ene en 270101) aparte del firme.
      { embarque_id: E.e270101, codigo: "270101", por_ingresar_antes: 1800, por_ingresar_despues: 200, posibles_antes: 120, posibles_despues: 120, por_mes_despues: [{ mes: "2027-01", unidades: 200, posibles: 120 }], validacion_caduca: true },
      { embarque_id: E.e270201, codigo: "270201", por_ingresar_antes: 300, por_ingresar_despues: 1900, posibles_antes: 0, posibles_despues: 0, por_mes_despues: [{ mes: "2027-02", unidades: 1900, posibles: 0 }], validacion_caduca: false },
    ]);
    expect(r.vista.ocs).toEqual([
      expect.objectContaining({ compra_id: COMPRA_M.c201, rotulo: "OC 4501", numero_oc: "4501", proveedor: "Proveedor Norte", lineas: 2, unidades_mueven: 1600, unidades_quedan: 0, meses_antes: ["2027-01"], mes_despues: "2027-02", paquetes_antes: ["P270101"] }),
    ]);
    expect(r.vista.destino).toEqual({ id: E.e270201, codigo: "270201", nombre: "Contenedor Sur", tipo: "importacion", viaje: "260901", paquete: null, mes: "2027-02" });
    expect(r.aplicable.resumen).toBe(`OC 4501 (${(1600).toLocaleString("es-PE")} u) de ene-2027 a feb-2027 · Embarque 270201`);
    expect(r.aplicable.embarques.map((e) => e.id).sort()).toEqual([E.e270101, E.e270201].sort());
  });

  it("M2 · la OC 4502 al paquete P270201 (ingreso propio en mar): pasan 200 y quedan las 100 ingresadas (estimado)", () => {
    const c = ctxM();
    const r = ok(moverOc({ compras: [COMPRA_M.c202], paquete_destino_id: PAQUETE_M.p270201 }, c));
    expect(r.vista.unidades_movidas).toBe(200);
    expect(entregasTras(c, r, LINEA_M.polo)).toEqual({ "2027-01": 100, "2027-03": 200 });
    expect(detalleDe(r, "queda_lo_ingresado")).toEqual(["En 270101 quedan 100 u de OC 4502 que ya ingresaron (estimado)."]);
    expect(r.vista.ocs[0]).toMatchObject({ unidades_mueven: 200, unidades_quedan: 100, quedan_estimadas: true, mes_despues: "2027-03" });
    expect(r.vista.destino.paquete).toBe("P270201");
    expect(r.aplicable.resumen).toContain("· paquete P270201");
  });

  it("M3 · la OC 4503 de 261102 a 270102: pasan 300, las 200 cerradas se quedan y el origen queda sin pendiente (texto por rol)", () => {
    const c = ctxM();
    const comoC1 = ok(moverOc({ embarque_id: E.e261102, compras: [COMPRA_M.c203], embarque_destino_id: E.e270102, validaciones_abiertas: [] }, c));
    expect(comoC1.vista.unidades_movidas).toBe(300);
    expect(entregasTras(c, comoC1, LINEA_M.camisa)).toEqual({ "2026-11": 200, "2027-01": 300 });
    expect(comoC1.vista.avisos.find((a) => a.aviso === "origen_sin_pendiente")).toEqual({
      aviso: "origen_sin_pendiente",
      detalle: "261102 queda sin nada por ingresar: ciérralo en Por cerrar o, si ya no existe, pídele al planner que lo cancele.",
      puede_cancelar: false,
    });
    const comoP = ok(moverOc({ embarque_id: E.e261102, compras: [COMPRA_M.c203], embarque_destino_id: E.e270102, validaciones_abiertas: [], puede_cancelar: true }, c));
    expect(detalleDe(comoP, "origen_sin_pendiente")).toEqual(["261102 queda sin nada por ingresar: ciérralo en Por cerrar o cancélalo si ya no existe."]);
    expect(detalleDe(comoC1, "queda_lo_ingresado")).toEqual(["En 261102 quedan 200 u de OC 4503 que ya ingresaron."]);
    // El destino local no tiene viaje: `viaje_distinto` solo se avisa si los dos tienen viaje (regla de 08b).
    expect(avisos(comoC1)).not.toContain("viaje_distinto");
  });

  it("M4 · C-000204 (borrador, sin OC) se mueve y se nombra por su número interno", () => {
    const r = ok(moverOc({ compras: [COMPRA_M.c204] }));
    expect(r.vista.ocs[0]).toMatchObject({ rotulo: "C-000204", numero_oc: null, estado: "borrador", unidades_mueven: 120 });
    expect(r.aplicable.resumen.startsWith("C-000204 (120 u)")).toBe(true);
    // El borrador no cuenta en «por ingresar» (firme) de la tarjeta; 08o (R-14): sí en `posibles_*` (0 → 120 en el destino, 120 → 0 en el origen).
    expect(r.vista.efecto[1]).toMatchObject({ por_ingresar_antes: 300, por_ingresar_despues: 300, posibles_antes: 0, posibles_despues: 120 });
    expect(r.vista.efecto[0]).toMatchObject({ posibles_antes: 120, posibles_despues: 0 });
  });

  it("M5 · destino cancelado o recibido: `embarque_no_editable` con el texto completo", () => {
    expect(rechazo(moverOc({ embarque_destino_id: E.e261103 }))).toEqual({ ok: false, motivo: "embarque_no_editable", detalle: "El embarque 261103 está cancelado: elige uno planificado o en tránsito.", detalle_completo: true });
    expect(rechazo(moverOc({ embarque_destino_id: E.e261104 }))?.detalle).toBe("El embarque 261104 ya está recibido: elige uno planificado o en tránsito.");
  });

  it("M6 · origen cancelado: sugiere «Quitar del embarque»", () => {
    expect(rechazo(moverOc({ embarque_id: E.e261103 }))).toMatchObject({
      motivo: "embarque_no_editable",
      detalle: "El embarque 261103 está cancelado: usa «Quitar del embarque» y después «Agregar compras» en el otro.",
      detalle_completo: true,
    });
  });

  it("M7 · una OC que no está en el origen: `no_pertenece` con su rótulo (y con el número interno si no tiene OC)", () => {
    expect(rechazo(moverOc({ compras: [COMPRA_M.c201, COMPRA_M.c205], embarque_destino_id: E.e270102 }))).toEqual({
      ok: false,
      motivo: "no_pertenece",
      detalle: "La OC 4505 no tiene mercadería por ingresar en el embarque 270101.",
      detalle_completo: true,
    });
    expect(rechazo(moverOc({ compras: [COMPRA_M.c206] }))?.detalle).toBe("La compra C-000206 no tiene mercadería por ingresar en el embarque 270101.");
  });

  it("M8 · solo una OC que ya ingresó todo: `sin_pendientes`", () => {
    const c = ctxM({ recepciones: ctxM().recepciones.map((r) => (r.linea_id === LINEA_M.polo ? { ...r, unidades: 300 } : r)) });
    expect(rechazo(moverOc({ compras: [COMPRA_M.c202] }, c))).toEqual({ ok: false, motivo: "sin_pendientes", detalle: "Esas OCs ya ingresaron todo: no hay nada que mover.", detalle_completo: true });
    // Con otra OC que sí tiene pendiente, se mueve esa y se avisa la otra.
    const r = ok(moverOc({ compras: [COMPRA_M.c202, COMPRA_M.c201] }, c));
    expect(detalleDe(r, "queda_lo_ingresado")).toContain("OC 4502 ya ingresó todo en 270101: no se mueve nada de ella.");
  });

  it("M9 · una línea con 24 entregas y un destino en un mes nuevo: `max_entregas` con la línea; con 23, se aplica", () => {
    // l1 de la OC 4501: ene (600 en 270101 + 10 sin embarque, que se quedan), feb (100 en 270201) y `extra` entregas de 10 u sin embarque en
    // meses lejanos. Mover la OC a 261201 (dic-26, mes nuevo para l1) deja la de ene con 10 y crea la de dic. l2 queda fuera (histórica).
    const conEntregas = (extra: number): ContextoMovimiento => {
      const base = ctxM();
      const meses = Array.from({ length: extra }, (_, i) => `${2028 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
      return {
        ...base,
        lineas: base.lineas.map((l) => (l.id === LINEA_M.l1 ? { ...l, unidades: 710 + extra * 10 } : l.id === LINEA_M.l2 ? { ...l, activo: false } : l)),
        entregas: [
          ...base.entregas.map((e) => (e.linea_id === LINEA_M.l1 && e.periodo === "2027-01" ? { ...e, unidades: 610 } : e)),
          ...meses.map((periodo, i) => ({ id: `m9-${i}`, linea_id: LINEA_M.l1, periodo, unidades: 10, origen: "manual" as const })),
        ],
      };
    };
    const destino = { embarque_destino_id: E.e261201, validaciones_abiertas: [] };
    const r = rechazo(moverOc(destino, conEntregas(22)));
    expect(r?.motivo).toBe("max_entregas");
    expect((r as { detalle?: string }).detalle).toBe("La línea llegaría a 25 entregas: el máximo es 24.");
    const bien = ok(moverOc(destino, conEntregas(21)));
    expect(bien.vista.unidades_movidas).toBe(600);
  });

  it("M11 · a un destino de un mes ya cargado se permite con `fecha_en_mes_cerrado`", () => {
    const r = ok(moverOc({ embarque_destino_id: E.e261102 }));
    expect(avisos(r)).toContain("fecha_en_mes_cerrado");
    expect(r.vista.destino.mes).toBe("2026-11");
  });

  it("M12 · el lote a un mes cuya temporada no tiene vector: `reparto_sin_vector`", () => {
    const c = ctxM({ repartos_por_id: new Map([[REPARTO_BETA_V2, repartoBetaV2("verano")]]) });
    expect(rechazo(moverOc({}, c))?.motivo).toBe("reparto_sin_vector");
  });

  it("M13 · destino = origen: la regla pura conserva `no_pertenece` como defensa", () => {
    expect(rechazo(moverOc({ embarque_destino_id: E.e270101 }))?.motivo).toBe("no_pertenece");
  });

  it("M15 · al mover a un mes anterior a la recepción heredada, el efecto sale del contexto simulado (R-20, M-9), no de restar", () => {
    const r = ok(moverOc({ compras: [COMPRA_M.c202], embarque_destino_id: E.e261201, validaciones_abiertas: [] }));
    expect(r.vista.unidades_movidas).toBe(200);
    // Con la parte movida en dic, el FIFO de la recepción de dic-26 la carga a ella: el origen recupera 100 de pendiente y el destino muestra 100.
    expect(r.vista.efecto.map((e) => [e.codigo, e.por_ingresar_antes, e.por_ingresar_despues])).toEqual([
      ["270101", 1800, 1700],
      ["261201", 0, 100],
    ]);
  });

  it("revisión vieja del origen o del destino: `agrupador_cambio`", () => {
    expect(rechazo(moverOc({ revision: 2 }))?.motivo).toBe("agrupador_cambio");
    expect(rechazo(moverOc({ revision_destino: 2 }))?.motivo).toBe("agrupador_cambio");
  });

  it("asignaciones históricas de la OC se quedan, con aviso", () => {
    const c = ctxM({ lineas: ctxM().lineas.map((l) => (l.id === LINEA_M.l2 ? { ...l, activo: false } : l)) });
    const r = ok(moverOc({}, c));
    expect(r.vista.unidades_movidas).toBe(600);
    expect(detalleDe(r, "asignaciones_historicas")).toEqual(["1 línea de OC 4501 ya está recibida o cancelada: se queda en 270101."]);
  });
});

describe("planPartir · mismo contenedor (modo paquete)", () => {
  it("P1 · 250 de l1 y 400 de l2 al paquete «Tanda 2» del 10-mar-27: entregas, efecto, resumen y plan de la función", () => {
    const c = ctxM();
    const r = ok(partirPaquete({}, {}, c));
    expect(r.aplicable.operacion).toBe("mover_a_paquete");
    expect(r.aplicable.accion).toBe("partir_ingreso");
    expect(r.aplicable.causa).toBe("cola_conteo");
    expect(r.aplicable.movimientos.every((m) => m.destino.embarque_id === E.e270101 && m.destino.paquete_id === ID_AGRUPADOR_NUEVO && m.destino.periodo === "2027-03")).toBe(true);
    expect(r.aplicable.embarques).toEqual([{ id: E.e270101, revision: 3 }]);
    expect(entregasTras(c, r, LINEA_M.l1)).toEqual({ "2027-01": 350, "2027-02": 100, "2027-03": 250 });
    expect(entregasTras(c, r, LINEA_M.l2)).toEqual({ "2027-01": 600, "2027-03": 400 });
    expect(r.aplicable.repartos.map((x) => [x.periodo, x.filas.reduce((s, f) => s + f.unidades, 0)])).toEqual([
      ["2027-01", 600],
      ["2027-03", 400],
    ]);
    expect(r.vista.efecto).toEqual([
      {
        embarque_id: E.e270101,
        codigo: "270101",
        por_ingresar_antes: 1800,
        por_ingresar_despues: 1800,
        // 08o: C-000204 (borrador, 120 u en ene) va aparte, como sin OC emitida.
        posibles_antes: 120,
        posibles_despues: 120,
        por_mes_despues: [
          { mes: "2027-01", unidades: 1150, posibles: 120 },
          { mes: "2027-03", unidades: 650, posibles: 0 },
        ],
        validacion_caduca: true,
      },
    ]);
    expect(r.vista.nuevo).toEqual({ tipo: "paquete", codigo: null, nombre: "Tanda 2", fecha_ingreso: "2027-03-10", ingreso_ajustado_desde: null, mes: "2027-03" });
    expect(avisos(r)).toEqual(["validacion_caduca"]);
    expect(r.aplicable.resumen).toBe("Ingreso partido: 650 u de 1 OC al paquete nuevo «Tanda 2», entra el 10-mar-27");
    expect(r.planFuncion).toEqual({
      modo: "paquete",
      embarque_origen: { id: E.e270101, revision: 3 },
      nuevo: { nombre: "Tanda 2", responsable_id: null, nota: null, fecha_ingreso_estimada: "2027-03-10" },
      movimiento: r.aplicable,
    });
    expect(r.vista.ocs[0]).toMatchObject({ rotulo: "OC 4501", lineas: 2, unidades_mueven: 650, unidades_quedan: 950, meses_antes: ["2027-01"], mes_despues: "2027-03" });
  });

  it("P2 · fecha antes del Ingreso CD: sube al piso con aviso; mismo mes: hay movimientos y la causa se conserva (M-1, R-23)", () => {
    const r = ok(partirPaquete({ causa: "correccion" }, { fecha_ingreso_stock: "2027-01-05" }));
    expect(detalleDe(r, "ingreso_paquete_ajustado")).toEqual(["Pediste el 05-ene-27, pero el embarque llega al CD el 20-ene-27: queda el 20-ene-27."]);
    expect(detalleDe(r, "sin_cambio_de_mes")).toEqual(["Lo partido entra en el mismo mes: el flujo no cambia."]);
    expect(r.vista.nuevo).toMatchObject({ fecha_ingreso: "2027-01-20", ingreso_ajustado_desde: "2027-01-05", mes: "2027-01" });
    expect(r.aplicable.movimientos.length).toBeGreaterThan(0);
    expect(r.aplicable.causa).toBe("correccion");
    expect(r.planFuncion.nuevo.fecha_ingreso_estimada).toBe("2027-01-20");
  });

  it("P3 · en 261102 (vencido): un mes ya cargado da `sigue_vencida`; ene-27 pasa las 300 pendientes", () => {
    const base = { embarque_id: E.e261102, items: [{ asignacion_id: A.camisaNov261102, unidades: 300 }], validaciones_abiertas: [] };
    expect(rechazo(partirPaquete(base, { fecha_ingreso_stock: "2026-11-20" }))?.motivo).toBe("sigue_vencida");
    const c = ctxM();
    const r = ok(partirPaquete(base, { fecha_ingreso_stock: "2027-01-10" }, c));
    expect(entregasTras(c, r, LINEA_M.camisa)).toEqual({ "2026-11": 200, "2027-01": 300 });
  });

  it("P7 · unidades de más, asignación histórica o de otro embarque", () => {
    expect(rechazo(partirPaquete({ items: [{ asignacion_id: A.l1Ene270101, unidades: 450 }] }))).toEqual({
      ok: false,
      motivo: "excede_pendiente",
      detalle: "La línea DENIM de la OC 4501 tiene 400 u por ingresar; pediste 450.",
      detalle_completo: true,
    });
    const inactiva = ctxM({ lineas: ctxM().lineas.map((l) => (l.id === LINEA_M.l1 ? { ...l, activo: false } : l)) });
    expect(rechazo(partirPaquete({}, {}, inactiva))).toMatchObject({ motivo: "compra_no_asignable", detalle_completo: true });
    expect(rechazo(partirPaquete({ items: [{ asignacion_id: A.l1Feb270201, unidades: 50 }] }))).toMatchObject({ motivo: "no_pertenece", detalle_completo: true });
    // Defensa de la regla pura: zod ya rechaza 0 u con 400.
    expect(rechazo(partirPaquete({ items: [{ asignacion_id: A.l1Ene270101, unidades: 0 }] }))?.motivo).toBe("sin_unidades");
  });

  it("P8 · origen recibido o cancelado: `embarque_no_editable`", () => {
    expect(rechazo(partirPaquete({ embarque_id: E.e261104 }))).toMatchObject({ motivo: "embarque_no_editable", detalle: "El embarque 261104 ya está recibido: solo se puede partir un embarque planificado o en tránsito." });
    expect(rechazo(partirPaquete({ embarque_id: E.e261103 }))?.motivo).toBe("embarque_no_editable");
  });

  it("P9 · todo lo pendiente de 270101: aviso `parte_todo` con el texto del modo paquete y sin `origen_sin_pendiente`", () => {
    const todo = [
      { asignacion_id: A.l1Ene270101, unidades: 400 },
      { asignacion_id: A.l1EneP270101, unidades: 200 },
      { asignacion_id: A.l2Ene270101, unidades: 1000 },
      { asignacion_id: A.poloEne270101, unidades: 200 },
      { asignacion_id: A.casacaEne270101, unidades: 120 },
    ];
    const r = ok(partirPaquete({ items: todo }));
    expect(detalleDe(r, "parte_todo")).toEqual(["Estás partiendo todo lo pendiente al paquete nuevo: es lo mismo que cambiar el ingreso del embarque con «Fechas»."]);
    expect(avisos(r)).not.toContain("origen_sin_pendiente");
  });

  it("P12 (a) · recepción dirigida parcial: se parten las 250 pendientes sin `asignacion_con_recepciones`; con 251, `excede_pendiente`", () => {
    const base = { embarque_id: E.e261105, items: [{ asignacion_id: A.pantalonNov261105, unidades: 250 }], validaciones_abiertas: [] };
    const c = ctxM();
    const r = ok(partirPaquete(base, { fecha_ingreso_stock: "2027-01-10" }, c));
    expect(entregasTras(c, r, LINEA_M.pantalon)).toEqual({ "2026-11": 150, "2027-01": 250 });
    expect(rechazo(partirPaquete({ ...base, items: [{ asignacion_id: A.pantalonNov261105, unidades: 251 }] }, { fecha_ingreso_stock: "2027-01-10" }))?.motivo).toBe("excede_pendiente");
  });

  it("R-14 · la huella cambia con la fecha aunque el mes y los movimientos sean los mismos, y con el modo", () => {
    const a = ok(partirPaquete()).vista.huella_plan;
    expect(ok(partirPaquete()).vista.huella_plan).toBe(a);
    expect(ok(partirPaquete({}, { fecha_ingreso_stock: "2027-03-12" })).vista.huella_plan).not.toBe(a);
    expect(ok(partirPaquete({}, { nombre: "Tanda B" })).vista.huella_plan).not.toBe(a);
    expect(ok(partirEmbarque({}, { fecha_llegada_estimada: "2027-03-10" })).vista.huella_plan).not.toBe(a);
  });

  it("R-14 · la huella cubre TODOS los datos del agrupador nuevo: cambiar cualquiera (código, fechas, Zarpe, Arribo, hora, responsable, nota, origen, puerto, referencia) la cambia", () => {
    const responsable = "c0000000-0000-4000-8000-000000000001";
    const paquete = ok(partirPaquete()).vista.huella_plan;
    const cambiosPaquete: Record<string, string>[] = [{ codigo: "TANDA-2" }, { nota: "Segunda tanda" }, { responsable_id: responsable }];
    for (const c of cambiosPaquete) expect(ok(partirPaquete({}, c)).vista.huella_plan, JSON.stringify(c)).not.toBe(paquete);

    const embarque = ok(partirEmbarque()).vista.huella_plan;
    expect(ok(partirEmbarque()).vista.huella_plan).toBe(embarque);
    const cambiosEmbarque: Record<string, string>[] = [
      { codigo: "PARTE-2" },
      { nombre: "Otro nombre" },
      { fecha_salida_estimada: "2027-01-10" },
      { fecha_puerto_estimada: "2027-01-30" },
      { fecha_inicio_operativo_estimada: "2027-02-06" },
      { fecha_inicio_operativo_estimada: "2027-02-06", hora_inicio_operativo: "09:30" },
      { fecha_ingreso_estimada: "2027-02-07" },
      { responsable_id: responsable },
      { nota: "Va en el buque siguiente" },
      { origen: "Almacén Callao" },
      { puerto_embarque: "Ningbo" },
      { referencia_logistica: "BL-0002" },
    ];
    const vistas = new Set([embarque]);
    for (const c of cambiosEmbarque) {
      const h = ok(partirEmbarque({}, c)).vista.huella_plan;
      expect(h, JSON.stringify(c)).not.toBe(embarque);
      vistas.add(h);
    }
    // Cada cambio da una huella distinta (la hora suma a la fecha del inicio operativo).
    expect(vistas.size).toBe(cambiosEmbarque.length + 1);
    // El orden de las claves del cuerpo no cambia la huella.
    const conOrden = ok(partirEmbarque({}, { referencia_logistica: "BL-0002", origen: "Almacén Callao" })).vista.huella_plan;
    expect(ok(partirEmbarque({}, { origen: "Almacén Callao", referencia_logistica: "BL-0002" })).vista.huella_plan).toBe(conOrden);
  });

  it("el código pedido viaja en el plan de la función y se muestra en la vista", () => {
    const r = ok(partirPaquete({}, { codigo: "TANDA-2" }));
    expect(r.planFuncion.nuevo.codigo).toBe("TANDA-2");
    expect(r.vista.nuevo.codigo).toBe("TANDA-2");
    expect(r.aplicable.resumen).toContain("al paquete TANDA-2 «Tanda 2»");
  });
});

describe("planPartir · otro contenedor (modo embarque)", () => {
  it("P4 · POLO 200 y 100 de l1 a «Contenedor Norte · parte 2» (Ingreso CD 05-feb-27)", () => {
    const c = ctxM();
    const r = ok(
      partirEmbarque(
        {
          items: [
            { asignacion_id: A.poloEne270101, unidades: 200 },
            { asignacion_id: A.l1Ene270101, unidades: 100 },
          ],
        },
        {},
        c,
      ),
    );
    expect(r.aplicable.operacion).toBe("pasar_pendientes");
    expect(r.aplicable.accion).toBe("partir_ingreso");
    expect(r.aplicable.embarques.map((e) => e.id).sort()).toEqual([E.e270101, ID_AGRUPADOR_NUEVO].sort());
    expect(r.aplicable.embarques.find((e) => e.id === ID_AGRUPADOR_NUEVO)?.revision).toBe(0);
    expect(r.aplicable.movimientos.every((m) => m.destino.embarque_id === ID_AGRUPADOR_NUEVO && m.destino.paquete_id === null && m.destino.periodo === "2027-02")).toBe(true);
    expect(entregasTras(c, r, LINEA_M.polo)).toEqual({ "2027-01": 100, "2027-02": 200 });
    expect(entregasTras(c, r, LINEA_M.l1)).toEqual({ "2027-01": 500, "2027-02": 200 });
    expect(avisos(r)).toContain("entregas_fusionadas");
    expect(r.vista.nuevo).toEqual({ tipo: "embarque", codigo: null, nombre: "Contenedor Norte · parte 2", fecha_ingreso: "2027-02-05", ingreso_ajustado_desde: null, mes: "2027-02", ingreso_cd: "2027-02-05", tipo_embarque: "importacion", viaje: "261001" });
    expect(r.vista.efecto).toEqual([
      expect.objectContaining({ embarque_id: E.e270101, por_ingresar_antes: 1800, por_ingresar_despues: 1500 }),
      { embarque_id: null, codigo: null, por_ingresar_antes: 0, por_ingresar_despues: 300, posibles_antes: 0, posibles_despues: 0, por_mes_despues: [{ mes: "2027-02", unidades: 300, posibles: 0 }], validacion_caduca: false },
    ]);
    expect(r.planFuncion.modo).toBe("embarque");
    expect(r.planFuncion.nuevo).toEqual({ nombre: "Contenedor Norte · parte 2", responsable_id: null, referencia_logistica: null, puerto_embarque: null, nota: null, fecha_llegada_estimada: "2027-02-05" });
    expect("tipo" in r.planFuncion.nuevo || "viaje_id" in r.planFuncion.nuevo).toBe(false);
    expect(r.aplicable.resumen).toBe("Ingreso partido: 300 u de 2 OCs al embarque nuevo «Contenedor Norte · parte 2», Ingreso CD 05-feb-27, entra feb-2027");
  });

  it("P5 · zarpe posterior al Ingreso CD; Arribo en un local; hora sin fecha", () => {
    expect(rechazo(partirEmbarque({}, { fecha_salida_estimada: "2027-02-10" }))?.motivo).toBe("salida_despues_de_llegada");
    const local = ctxM({ embarques: ctxM().embarques.map((e) => (e.id === E.e270101 ? { ...e, tipo: "local" as const, viaje_id: null } : e)) });
    expect(rechazo(partirEmbarque({}, { fecha_puerto_estimada: "2027-02-01" }, local))?.motivo).toBe("puerto_en_local");
    expect(rechazo(partirEmbarque({}, { hora_inicio_operativo: "09:00" }))?.motivo).toBe("hora_sin_fecha");
  });

  it("ingreso al stock antes del Ingreso CD avisa `orden_de_fechas` y manda el mes", () => {
    const r = ok(partirEmbarque({}, { fecha_llegada_estimada: "2027-03-10", fecha_ingreso_estimada: "2027-02-20" }));
    expect(avisos(r)).toContain("orden_de_fechas");
    expect(r.vista.nuevo).toMatchObject({ mes: "2027-02", fecha_ingreso: "2027-02-20", ingreso_cd: "2027-03-10" });
    expect(r.planFuncion.nuevo.fecha_ingreso_estimada).toBe("2027-02-20");
  });

  it("mes nuevo ya cargado: `sigue_vencida` (decisión 533)", () => {
    expect(rechazo(partirEmbarque({ embarque_id: E.e261105, items: [{ asignacion_id: A.pantalonNov261105, unidades: 100 }] }, { fecha_llegada_estimada: "2026-11-30" }))?.motivo).toBe("sigue_vencida");
  });

  it("P12 (b) · recepción dirigida parcial: 250 a un embarque nuevo de ene-27; con 251, `excede_pendiente`", () => {
    const base = { embarque_id: E.e261105, items: [{ asignacion_id: A.pantalonNov261105, unidades: 250 }], validaciones_abiertas: [] };
    const c = ctxM();
    const r = ok(partirEmbarque(base, { fecha_llegada_estimada: "2027-01-10" }, c));
    expect(entregasTras(c, r, LINEA_M.pantalon)).toEqual({ "2026-11": 150, "2027-01": 250 });
    expect(rechazo(partirEmbarque({ ...base, items: [{ asignacion_id: A.pantalonNov261105, unidades: 251 }] }, { fecha_llegada_estimada: "2027-01-10" }))?.motivo).toBe("excede_pendiente");
  });

  it("P14 · todo lo pendiente a otro contenedor: `parte_todo` (modo embarque) y `origen_sin_pendiente` con el texto del rol", () => {
    const todo = [
      { asignacion_id: A.l1Ene270101, unidades: 400 },
      { asignacion_id: A.l1EneP270101, unidades: 200 },
      { asignacion_id: A.l2Ene270101, unidades: 1000 },
      { asignacion_id: A.poloEne270101, unidades: 200 },
      { asignacion_id: A.casacaEne270101, unidades: 120 },
    ];
    const c1 = ok(partirEmbarque({ items: todo }));
    expect(detalleDe(c1, "parte_todo")).toEqual(["Estás pasando todo lo pendiente a un embarque nuevo y 270101 queda vacío. Si es el mismo contenedor con otra fecha, usa «Fechas» en vez de partir."]);
    expect(c1.vista.avisos.find((a) => a.aviso === "origen_sin_pendiente")).toMatchObject({ puede_cancelar: false, detalle: expect.stringContaining("pídele al planner que lo cancele") });
    const p = ok(partirEmbarque({ items: todo, puede_cancelar: true }));
    expect(detalleDe(p, "origen_sin_pendiente")[0]).toContain("cancélalo si ya no existe");
    expect(c1.vista.efecto[0]).toMatchObject({ por_ingresar_despues: 0 });
  });
});

describe("contexto simulado (R-20)", () => {
  it("las entregas nuevas reciben ids sintéticos y los pendientes cuadran con aplicar", () => {
    const c = ctxM();
    const r = ok(moverOc({ compras: [COMPRA_M.c202], paquete_destino_id: PAQUETE_M.p270201 }, c));
    const sim = contextoSimulado(c, r.aplicable.movimientos);
    if (!sim) throw new Error("sin simular");
    const pend = pendientesPorAsignacion(sim);
    expect(pend.get(A.poloEne270101)).toMatchObject({ unidades: 100, pendiente: 0, estimada: true });
    const nueva = sim.asignaciones.find((a) => a.embarque_id === E.e270201 && a.paquete_id === PAQUETE_M.p270201);
    expect(nueva?.id.startsWith("simulada:")).toBe(true);
    expect(pend.get(nueva?.id ?? "")?.pendiente).toBe(200);
  });
});
