import { describe, expect, it } from "vitest";
import type { Rol } from "@/lib/auth/roles";
import {
  argsCambiarEtapa,
  errorDeEtapa,
  etapaCoherente,
  etapaDeCompra,
  interpretarResultadoEtapa,
  MOTIVOS_ETAPA,
  pasoDeAccion,
  pasoPendiente,
  puedeCambiarEtapa,
  puedeEtapa,
  resumenAprobaciones,
  rotuloEtapa,
  transicionEtapa,
  ultimasAprobacionesJpa,
  type AprobadorDesignado,
  type CompraParaEtapa,
  type ContextoEtapa,
  type PedidoEtapa,
} from "@/lib/compras/etapas";
import { ETAPAS_COMPRA, type AccionEtapa, type EtapaCompra } from "@/lib/compras/tipos";
import { MOTIVO_OC_AL_EMITIR, mensajeOcGuardadaSinEmitir, ocAlEmitir } from "@/lib/compras/oc";
import { partesPreviaOc } from "@/lib/compras/agrupadores/llegadas";
import { describirErrorDb } from "@/lib/api/errores-db";
import { cambiarEtapaSchema, comprasQuerySchema, guardarAprobadoresSchema } from "@/lib/compras/esquemas";
import { reprogramarLlegadaSchema } from "@/lib/compras/agrupadores/llegadas-esquemas";

/** Ficha 08h: reglas puras de las etapas (R-1 a R-18, R-29), su traducción a HTTP, la OC al emitir y el modo «previa a la OC». Datos inventados. */

const DUENO = "00000000-0000-4000-8000-000000000001";
const OTRO = "00000000-0000-4000-8000-000000000002";
const JPA = "00000000-0000-4000-8000-000000000003";
const SA = "00000000-0000-4000-8000-000000000004";
const ADMIN = "00000000-0000-4000-8000-000000000005";
const PLANNER = "00000000-0000-4000-8000-000000000006";
const COMPRA = "00000000-0000-4000-8000-000000000010";
const LINEA = "00000000-0000-4000-8000-000000000020";

const aprobadores: AprobadorDesignado[] = [
  { paso: "jpa", perfil_id: JPA, perfil_activo: true },
  { paso: "sa", perfil_id: SA, perfil_activo: true },
];
const ctx = (o: Partial<ContextoEtapa> = {}): ContextoEtapa => ({ aprobadores, ultima_aprobacion_jpa: null, k_prima: "2026-11", ...o });
const compra = (etapa: EtapaCompra, o: Partial<CompraParaEtapa> = {}): CompraParaEtapa => ({
  estado: "borrador",
  etapa,
  perfil_id: DUENO,
  revision: 3,
  lineas_activas: 1,
  entregas: [{ linea_id: LINEA, periodo: "2027-02" }],
  partes_pago: 1,
  ...o,
});
const pedido = (accion: AccionEtapa, o: Partial<PedidoEtapa> = {}): PedidoEtapa => ({ accion, revision: 3, motivo: null, sustitucion: false, ...o });
const u = (id: string, rol: Rol, activo = true) => ({ id, rol, activo });

describe("08h · catálogo, coherencia y transiciones (R-1 a R-3, R-6)", () => {
  it("etapaDeCompra respeta la etapa coherente y, sin ella, deriva la que dejaría la migración", () => {
    expect(etapaDeCompra({ estado: "borrador", etapa: "aprobacion_jpa" })).toBe("aprobacion_jpa");
    expect(etapaDeCompra({ estado: "borrador", etapa: null })).toBe("negociacion");
    expect(etapaDeCompra({ estado: "borrador", etapa: "oc_emitida" })).toBe("negociacion"); // incoherente
    expect(etapaDeCompra({ estado: "confirmada" })).toBe("oc_emitida");
    expect(etapaDeCompra({ estado: "recibida", etapa: "basura" })).toBe("oc_emitida");
    expect(etapaDeCompra({ estado: "cancelada", confirmada_at: "2026-10-01T00:00:00Z" })).toBe("oc_emitida");
    expect(etapaDeCompra({ estado: "cancelada", origen: "carga_inicial" })).toBe("oc_emitida");
    expect(etapaDeCompra({ estado: "cancelada", confirmada_at: null, origen: "comprador" })).toBe("desestimada");
    expect(etapaCoherente("cancelada", "oc_emitida")).toBe(true);
    expect(etapaCoherente("confirmada", "propuesta")).toBe(false);
  });

  it("solo se avanza de a un paso; devolver vuelve a negociación desde las tres etapas en aprobación; desestimar desde cualquier pre-OC", () => {
    expect(transicionEtapa("negociacion", "proponer")).toEqual({ ok: true, hacia: "propuesta" });
    expect(transicionEtapa("propuesta", "aprobar_jpa")).toEqual({ ok: true, hacia: "aprobacion_jpa" });
    expect(transicionEtapa("aprobacion_jpa", "aprobar_sa")).toEqual({ ok: true, hacia: "aprobacion_sa" });
    expect(transicionEtapa("aprobacion_sa", "emitir_oc")).toEqual({ ok: true, hacia: "oc_emitida" });
    expect(transicionEtapa("propuesta", "aprobar_sa").ok).toBe(false);
    expect(transicionEtapa("negociacion", "emitir_oc").ok).toBe(false);
    expect(transicionEtapa("negociacion", "devolver").ok).toBe(false);
    for (const e of ["propuesta", "aprobacion_jpa", "aprobacion_sa"] as const) expect(transicionEtapa(e, "devolver")).toEqual({ ok: true, hacia: "negociacion" });
    for (const e of ["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa"] as const) expect(transicionEtapa(e, "desestimar")).toEqual({ ok: true, hacia: "desestimada" });
    for (const a of ["proponer", "aprobar_jpa", "aprobar_sa", "devolver", "desestimar", "emitir_oc"] as const) {
      expect(transicionEtapa("oc_emitida", a).ok).toBe(false);
      expect(transicionEtapa("desestimada", a).ok).toBe(false);
    }
  });

  it("paso pendiente y paso de cada acción", () => {
    expect(ETAPAS_COMPRA.map(pasoPendiente)).toEqual([null, "jpa", "sa", "oc", null, null]);
    expect(pasoDeAccion("aprobar_jpa", "propuesta")).toBe("jpa");
    expect(pasoDeAccion("aprobar_sa", "aprobacion_jpa")).toBe("sa");
    expect(pasoDeAccion("devolver", "propuesta")).toBe("jpa");
    expect(pasoDeAccion("devolver", "aprobacion_jpa")).toBe("sa");
    expect(pasoDeAccion("devolver", "aprobacion_sa")).toBeNull();
    expect(pasoDeAccion("proponer", "negociacion")).toBeNull();
  });
});

describe("08h · puedeCambiarEtapa (mismo orden que cambiar_etapa_compra)", () => {
  it("revisión vieja antes que todo; luego la transición (también si la compra no es borrador)", () => {
    expect(puedeCambiarEtapa(compra("negociacion"), u(OTRO, "comprador"), pedido("aprobar_sa", { revision: 2 }), ctx())).toMatchObject({ motivo: "compra_cambio" });
    expect(puedeCambiarEtapa(compra("negociacion"), u(DUENO, "comprador"), pedido("aprobar_jpa"), ctx())).toEqual({
      ok: false,
      motivo: "transicion_invalida",
      detalle: { etapa: "negociacion", accion: "aprobar_jpa" },
    });
    expect(puedeCambiarEtapa(compra("negociacion", { estado: "confirmada" }), u(DUENO, "comprador"), pedido("proponer"), ctx())).toMatchObject({ motivo: "transicion_invalida" });
  });

  it("proponer: el dueño y los gestores; un comprador con una ajena, solo_compra_propia", () => {
    expect(puedeCambiarEtapa(compra("negociacion"), u(DUENO, "comprador"), pedido("proponer"), ctx())).toEqual({ ok: true, hacia: "propuesta", en_sustitucion: false });
    for (const rol of ["admin", "planner", "gerente_compras"] as const) expect(puedeCambiarEtapa(compra("negociacion"), u(PLANNER, rol), pedido("proponer"), ctx()).ok).toBe(true);
    expect(puedeCambiarEtapa(compra("negociacion"), u(OTRO, "comprador"), pedido("proponer"), ctx())).toMatchObject({ motivo: "solo_compra_propia" });
    expect(puedeCambiarEtapa(compra("negociacion", { perfil_id: null }), u(OTRO, "comprador"), pedido("proponer"), ctx())).toMatchObject({ motivo: "solo_compra_propia" });
  });

  it("proponer exige líneas y ninguna llegada en un mes ≤ k' (R-19), con los meses ordenados en el detalle", () => {
    expect(puedeCambiarEtapa(compra("negociacion", { lineas_activas: 0 }), u(DUENO, "comprador"), pedido("proponer"), ctx())).toMatchObject({ motivo: "sin_lineas" });
    const vencida = compra("negociacion", {
      entregas: [
        { linea_id: "b", periodo: "2026-11" },
        { linea_id: "a", periodo: "2026-12" },
        { linea_id: "a", periodo: "2026-10" },
      ],
    });
    expect(puedeCambiarEtapa(vencida, u(DUENO, "comprador"), pedido("proponer"), ctx())).toEqual({
      ok: false,
      motivo: "llegada_vencida",
      detalle: { k_prima: "2026-11", entregas: [{ linea_id: "a", periodo: "2026-10" }, { linea_id: "b", periodo: "2026-11" }] },
    });
    expect(puedeCambiarEtapa(vencida, u(DUENO, "comprador"), pedido("proponer"), ctx({ k_prima: null })).ok).toBe(true);
  });

  it("aprobar: solo el designado del paso; un gestor no designado, no_es_aprobador; cuatro ojos en SA (R-8)", () => {
    expect(puedeCambiarEtapa(compra("propuesta"), u(JPA, "comprador"), pedido("aprobar_jpa"), ctx())).toEqual({ ok: true, hacia: "aprobacion_jpa", en_sustitucion: false });
    expect(puedeCambiarEtapa(compra("propuesta"), u(PLANNER, "planner"), pedido("aprobar_jpa"), ctx())).toMatchObject({ motivo: "no_es_aprobador" });
    expect(puedeCambiarEtapa(compra("propuesta"), u(SA, "comprador"), pedido("aprobar_jpa"), ctx())).toMatchObject({ motivo: "no_es_aprobador" });
    expect(puedeCambiarEtapa(compra("aprobacion_jpa"), u(SA, "comprador"), pedido("aprobar_sa"), ctx()).ok).toBe(true);
    expect(puedeCambiarEtapa(compra("aprobacion_jpa"), u(SA, "comprador"), pedido("aprobar_sa"), ctx({ ultima_aprobacion_jpa: SA }))).toMatchObject({ motivo: "mismo_aprobador" });
    // el dueño no se aprueba a sí mismo si no está designado
    expect(puedeCambiarEtapa(compra("propuesta"), u(DUENO, "comprador"), pedido("aprobar_jpa"), ctx())).toMatchObject({ motivo: "no_es_aprobador" });
  });

  it("perfil inactivo: aprobador_inactivo si está designado para el paso; si no, sin_permiso", () => {
    expect(puedeCambiarEtapa(compra("propuesta"), u(JPA, "comprador", false), pedido("aprobar_jpa"), ctx())).toMatchObject({ motivo: "aprobador_inactivo" });
    expect(puedeCambiarEtapa(compra("negociacion"), u(DUENO, "comprador", false), pedido("proponer"), ctx())).toMatchObject({ motivo: "sin_permiso" });
  });

  it("sustitución: solo el admin, solo para aprobar y siempre con motivo; respeta los cuatro ojos", () => {
    expect(puedeCambiarEtapa(compra("propuesta"), u(ADMIN, "admin"), pedido("aprobar_jpa", { sustitucion: true, motivo: "JPA de vacaciones" }), ctx())).toEqual({
      ok: true,
      hacia: "aprobacion_jpa",
      en_sustitucion: true,
    });
    expect(puedeCambiarEtapa(compra("propuesta"), u(ADMIN, "admin"), pedido("aprobar_jpa", { sustitucion: true, motivo: "  " }), ctx())).toMatchObject({ motivo: "motivo_requerido" });
    expect(puedeCambiarEtapa(compra("propuesta"), u(PLANNER, "planner"), pedido("aprobar_jpa", { sustitucion: true, motivo: "x" }), ctx())).toMatchObject({ motivo: "sin_permiso" });
    expect(puedeCambiarEtapa(compra("propuesta"), u(ADMIN, "admin"), pedido("devolver", { sustitucion: true, motivo: "x" }), ctx())).toMatchObject({ motivo: "datos_invalidos" });
    expect(puedeCambiarEtapa(compra("aprobacion_jpa"), u(ADMIN, "admin"), pedido("aprobar_sa", { sustitucion: true, motivo: "x" }), ctx({ ultima_aprobacion_jpa: ADMIN }))).toMatchObject({
      motivo: "mismo_aprobador",
    });
    // el admin designado aprueba sin sustitución aunque mande la bandera
    const conAdmin = [...aprobadores, { paso: "jpa" as const, perfil_id: ADMIN, perfil_activo: true }];
    expect(puedeCambiarEtapa(compra("propuesta"), u(ADMIN, "admin"), pedido("aprobar_jpa", { sustitucion: true, motivo: "x" }), ctx({ aprobadores: conAdmin }))).toMatchObject({
      ok: true,
      en_sustitucion: false,
    });
  });

  it("devolver: dueño, gestores o el designado del paso pendiente, siempre con motivo (≤ 300)", () => {
    expect(puedeCambiarEtapa(compra("propuesta"), u(JPA, "comprador"), pedido("devolver", { motivo: "Precio alto" }), ctx())).toEqual({ ok: true, hacia: "negociacion", en_sustitucion: false });
    expect(puedeCambiarEtapa(compra("propuesta"), u(JPA, "comprador"), pedido("devolver"), ctx())).toMatchObject({ motivo: "motivo_requerido" });
    expect(puedeCambiarEtapa(compra("propuesta"), u(JPA, "comprador"), pedido("devolver", { motivo: "x".repeat(301) }), ctx())).toMatchObject({ motivo: "motivo_requerido" });
    // el SA no devuelve en propuesta (no es su paso), el dueño sí
    expect(puedeCambiarEtapa(compra("propuesta"), u(SA, "comprador"), pedido("devolver", { motivo: "x" }), ctx())).toMatchObject({ motivo: "solo_compra_propia" });
    expect(puedeCambiarEtapa(compra("aprobacion_jpa"), u(SA, "comprador"), pedido("devolver", { motivo: "x" }), ctx()).ok).toBe(true);
    expect(puedeCambiarEtapa(compra("aprobacion_sa"), u(DUENO, "comprador"), pedido("devolver", { motivo: "x" }), ctx()).ok).toBe(true);
  });

  it("desestimar: dueño o gestores, con motivo; un aprobador designado con una ajena, sin_permiso por_aprobador (R-29)", () => {
    expect(puedeCambiarEtapa(compra("negociacion"), u(DUENO, "comprador"), pedido("desestimar", { motivo: "No va" }), ctx())).toEqual({ ok: true, hacia: "desestimada", en_sustitucion: false });
    expect(puedeCambiarEtapa(compra("aprobacion_sa"), u(PLANNER, "gerente_compras"), pedido("desestimar", { motivo: "No va" }), ctx()).ok).toBe(true);
    expect(puedeCambiarEtapa(compra("propuesta"), u(JPA, "comprador"), pedido("desestimar", { motivo: "No va" }), ctx())).toEqual({ ok: false, motivo: "sin_permiso", por_aprobador: true });
    expect(puedeCambiarEtapa(compra("propuesta"), u(OTRO, "comprador"), pedido("desestimar", { motivo: "No va" }), ctx())).toMatchObject({ motivo: "solo_compra_propia" });
    expect(puedeCambiarEtapa(compra("propuesta"), u(DUENO, "comprador"), pedido("desestimar"), ctx())).toMatchObject({ motivo: "motivo_requerido" });
  });
});

describe("08h · puedeEtapa, rótulo y resumen (R-17, R-18, decisión 292)", () => {
  const c = (etapa: EtapaCompra, o: { estado?: "borrador" | "confirmada"; perfil_id?: string | null; lineas_activas?: number } = {}) => ({
    estado: o.estado ?? "borrador",
    etapa,
    perfil_id: o.perfil_id === undefined ? DUENO : o.perfil_id,
    lineas_activas: o.lineas_activas ?? 1,
  });
  const x = { aprobadores, ultima_aprobacion_jpa: null };

  it("el dueño propone, devuelve, desestima y mueve la llegada; no aprueba ni emite", () => {
    expect(puedeEtapa(c("negociacion"), { id: DUENO, rol: "comprador" }, x)).toEqual({
      proponer: true,
      aprobar: false,
      aprobar_en_sustitucion: false,
      emitir_oc: false,
      devolver: false,
      desestimar: true,
      mover_llegada: true,
    });
    expect(puedeEtapa(c("negociacion", { lineas_activas: 0 }), { id: DUENO, rol: "comprador" }, x).proponer).toBe(false);
    expect(puedeEtapa(c("aprobacion_sa"), { id: DUENO, rol: "comprador" }, x)).toMatchObject({ devolver: true, emitir_oc: false });
  });

  it("el aprobador designado ve aprobar y devolver en su paso, nunca desestimar ni mover la llegada de una ajena", () => {
    expect(puedeEtapa(c("propuesta"), { id: JPA, rol: "comprador" }, x)).toMatchObject({ aprobar: true, devolver: true, desestimar: false, mover_llegada: false });
    expect(puedeEtapa(c("propuesta"), { id: SA, rol: "comprador" }, x)).toMatchObject({ aprobar: false, devolver: false });
    expect(puedeEtapa(c("aprobacion_jpa"), { id: SA, rol: "comprador" }, { aprobadores, ultima_aprobacion_jpa: SA }).aprobar).toBe(false);
  });

  it("el admin no designado aprueba en sustitución; los gestores emiten la OC en Aprobación SA; con OC no hay acciones de etapa", () => {
    expect(puedeEtapa(c("propuesta"), { id: ADMIN, rol: "admin" }, x)).toMatchObject({ aprobar: false, aprobar_en_sustitucion: true });
    expect(puedeEtapa(c("propuesta"), { id: PLANNER, rol: "planner" }, x).aprobar_en_sustitucion).toBe(false);
    expect(puedeEtapa(c("aprobacion_sa"), { id: PLANNER, rol: "planner" }, x).emitir_oc).toBe(true);
    expect(puedeEtapa(c("aprobacion_sa"), { id: ADMIN, rol: "admin" }, x).aprobar_en_sustitucion).toBe(false);
    expect(Object.values(puedeEtapa(c("oc_emitida", { estado: "confirmada" }), { id: ADMIN, rol: "admin" }, x)).some(Boolean)).toBe(false);
  });

  it("rotuloEtapa: saldo cerrado > desestimada > cancelada > recibida > OC emitida > etapa", () => {
    expect(rotuloEtapa({ estado: "recibida", etapa: "oc_emitida", cancelada_at: "2026-10-01" }).codigo).toBe("saldo_cerrado");
    expect(rotuloEtapa({ estado: "cancelada", etapa: "desestimada", cancelada_at: "2026-10-01" })).toEqual({ codigo: "desestimada", texto: "Desestimada" });
    expect(rotuloEtapa({ estado: "cancelada", etapa: "oc_emitida", cancelada_at: "2026-10-01" }).codigo).toBe("cancelada");
    expect(rotuloEtapa({ estado: "recibida", etapa: "oc_emitida", cancelada_at: null }).codigo).toBe("recibida");
    expect(rotuloEtapa({ estado: "confirmada", etapa: "oc_emitida", cancelada_at: null })).toEqual({ codigo: "oc_emitida", texto: "OC emitida" });
    expect(rotuloEtapa({ estado: "borrador", etapa: "aprobacion_jpa", cancelada_at: null })).toEqual({ codigo: "aprobacion_jpa", texto: "Aprobación JPA" });
  });

  it("resumen: lo mío por paso (solo aprobadores válidos, sin lo que aprobé como JPA), por emitir para gestores y el conteo por etapa", () => {
    const compras = [
      { id: "1", estado: "borrador" as const, etapa: "propuesta" as const },
      { id: "2", estado: "borrador" as const, etapa: "aprobacion_jpa" as const },
      { id: "3", estado: "borrador" as const, etapa: "aprobacion_jpa" as const },
      { id: "4", estado: "borrador" as const, etapa: "aprobacion_sa" as const },
      { id: "5", estado: "confirmada" as const, etapa: "oc_emitida" as const },
    ];
    const doble: AprobadorDesignado[] = [...aprobadores, { paso: "jpa", perfil_id: SA, perfil_activo: true }];
    const ultimas = new Map([["3", SA]]);
    const r = resumenAprobaciones(compras, { id: SA, rol: "comprador" }, doble, ultimas);
    expect(r.mias).toEqual({ jpa: 1, sa: 1 });
    expect(r.por_emitir).toBe(0);
    expect(r.por_etapa).toEqual({ negociacion: 0, propuesta: 1, aprobacion_jpa: 2, aprobacion_sa: 1, oc_emitida: 1, desestimada: 0 });
    expect(resumenAprobaciones(compras, { id: PLANNER, rol: "planner" }, aprobadores, ultimas)).toMatchObject({ mias: { jpa: 0, sa: 0 }, por_emitir: 1 });
    const inactivo: AprobadorDesignado[] = [{ paso: "jpa", perfil_id: JPA, perfil_activo: false }];
    expect(resumenAprobaciones(compras, { id: JPA, rol: "comprador" }, inactivo, ultimas).mias.jpa).toBe(0);
  });

  it("ultimasAprobacionesJpa: la fila de mayor revisión (a igual, la más reciente); sin perfil no cuenta", () => {
    const m = ultimasAprobacionesJpa([
      { compra_id: "a", perfil_id: JPA, revision: 2, created_at: "2026-10-01T10:00:00Z" },
      { compra_id: "a", perfil_id: SA, revision: 5, created_at: "2026-10-01T09:00:00Z" },
      { compra_id: "b", perfil_id: JPA, revision: 4, created_at: "2026-10-01T10:00:00Z" },
      { compra_id: "b", perfil_id: ADMIN, revision: 4, created_at: "2026-10-01T11:00:00Z" },
      { compra_id: "c", perfil_id: null, revision: 1, created_at: "2026-10-01T10:00:00Z" },
    ]);
    expect(Object.fromEntries(m)).toEqual({ a: SA, b: ADMIN });
  });
});

describe("08h · argumentos, interpretación y mensajes", () => {
  it("argsCambiarEtapa recorta el motivo, manda null si va vacío y nunca envía el rol", () => {
    expect(argsCambiarEtapa(COMPRA, pedido("devolver", { motivo: "  Precio alto  " }), { perfil_id: JPA, nombre: "Ana" })).toEqual({
      p_compra: COMPRA,
      p_revision: 3,
      p_accion: "devolver",
      p_motivo: "Precio alto",
      p_sustitucion: false,
      p_actor: { perfil_id: JPA, nombre: "Ana" },
    });
    expect(argsCambiarEtapa(COMPRA, pedido("proponer", { motivo: "   " }), { perfil_id: JPA, nombre: "Ana" }).p_motivo).toBeNull();
  });

  it("interpretarResultadoEtapa lee el éxito y el rechazo sin confiar en la forma", () => {
    expect(interpretarResultadoEtapa({ ok: true, compra_id: COMPRA, revision: 4, etapa: "propuesta", etapa_anterior: "negociacion", en_sustitucion: false })).toEqual({
      ok: true,
      compra_id: COMPRA,
      revision: 4,
      etapa: "propuesta",
      etapa_anterior: "negociacion",
      en_sustitucion: false,
    });
    expect(interpretarResultadoEtapa({ ok: true, compra_id: COMPRA, revision: 4, etapa: "otra" })).toMatchObject({ ok: false, motivo: "desconocido" });
    expect(interpretarResultadoEtapa(null)).toMatchObject({ ok: false, motivo: "desconocido" });
    expect(interpretarResultadoEtapa({ ok: false, motivo: "inventado" })).toMatchObject({ motivo: "desconocido" });
    expect(
      interpretarResultadoEtapa({ ok: false, motivo: "llegada_vencida", detalle: { k_prima: "2026-11", entregas: [{ linea_id: LINEA, periodo: "2026-10-01" }, { basura: 1 }] } }),
    ).toEqual({ ok: false, motivo: "llegada_vencida", detalle: { k_prima: "2026-11", entregas: [{ linea_id: LINEA, periodo: "2026-10" }] } });
  });

  it("errorDeEtapa: cada motivo tiene status y mensaje en castellano", () => {
    const status = Object.fromEntries(MOTIVOS_ETAPA.map((m) => [m, errorDeEtapa(m).status]));
    expect(status).toEqual({
      datos_invalidos: 400,
      no_encontrada: 404,
      compra_cambio: 409,
      transicion_invalida: 409,
      sin_permiso: 403,
      solo_compra_propia: 403,
      no_es_aprobador: 403,
      aprobador_inactivo: 409,
      mismo_aprobador: 409,
      motivo_requerido: 400,
      sin_lineas: 409,
      sin_forma_de_pago: 409,
      llegada_vencida: 409,
    });
    for (const m of MOTIVOS_ETAPA) expect(errorDeEtapa(m).mensaje.length).toBeGreaterThan(10);
    expect(errorDeEtapa("no_encontrada").codigo).toBe("compra_no_encontrada");
    expect(errorDeEtapa("desconocido")).toMatchObject({ status: 500, codigo: "error_interno" });
    expect(errorDeEtapa("transicion_invalida", { accion: "aprobar_sa", detalle: { etapa: "propuesta" } }).mensaje).toBe(
      "La compra está en «Propuesta»: no se puede aprobar como SA. Recarga la pantalla para ver su estado actual.",
    );
    expect(errorDeEtapa("no_es_aprobador", { accion: "aprobar_sa" }).mensaje).toContain("aprobador SA");
    expect(errorDeEtapa("sin_permiso", { por_aprobador: true }).mensaje).toContain("no desestimarla");
    expect(errorDeEtapa("sin_permiso", { sustitucion: true }).mensaje).toBe("Solo el administrador aprueba en sustitución.");
    expect(errorDeEtapa("llegada_vencida", { detalle: { k_prima: "2026-11", entregas: [{ linea_id: "a", periodo: "2026-11" }, { linea_id: "b", periodo: "2026-10" }, { linea_id: "c", periodo: "2026-11" }] } }).mensaje).toBe(
      "Alguna llegada esperada es de un mes ya publicado (oct-2026, nov-2026): nov-2026 ya está publicado. Actualízala a un mes posterior antes de enviar a aprobación.",
    );
  });

  it("describirErrorDb traduce el trigger ET001 por su motivo", () => {
    expect(describirErrorDb("ET001", "etapa_sin_aprobar")).toMatchObject({ status: 409, codigo: "sin_aprobacion" });
    expect(describirErrorDb("ET001", "alta_sin_borrador")).toMatchObject({ status: 409, codigo: "alta_sin_borrador" });
    expect(describirErrorDb("ET001", "etapa_incoherente")).toMatchObject({ status: 409, codigo: "etapa_incoherente" });
    expect(describirErrorDb("ET001", "otra cosa")).toMatchObject({ status: 409, codigo: "etapa_incoherente" });
  });
});

describe("08h · la OC al emitir (desvío c) y el modo previa a la OC (R-28)", () => {
  it("mensajeOcGuardadaSinEmitir: avisa que la OC quedó guardada y suma el motivo del rechazo si lo hay", () => {
    expect(mensajeOcGuardadaSinEmitir("OC-9", "La compra cambió.")).toBe("La OC quedó guardada como OC-9 pero la compra no se emitió: La compra cambió.");
    expect(mensajeOcGuardadaSinEmitir("OC-9", null)).toBe("La OC quedó guardada como OC-9 pero la compra no se emitió.");
    expect(mensajeOcGuardadaSinEmitir("OC-9", "  ")).toBe("La OC quedó guardada como OC-9 pero la compra no se emitió.");
  });

  it("ocAlEmitir: falta si no hay ninguna; guarda la del diálogo si es nueva o distinta (con motivo automático solo si reemplaza)", () => {
    expect(ocAlEmitir(null, null)).toEqual({ falta: true, guardar: null });
    expect(ocAlEmitir(null, "   ")).toEqual({ falta: true, guardar: null });
    expect(ocAlEmitir("OC-1", undefined)).toEqual({ falta: false, guardar: null });
    expect(ocAlEmitir("OC-1", " OC-1 ")).toEqual({ falta: false, guardar: null });
    expect(ocAlEmitir(null, " OC-2 ")).toEqual({ falta: false, guardar: { antes: null, numero_oc: "OC-2", motivo: null } });
    expect(ocAlEmitir("OC-1", "OC-2")).toEqual({ falta: false, guardar: { antes: "OC-1", numero_oc: "OC-2", motivo: MOTIVO_OC_AL_EMITIR } });
  });

  it("partesPreviaOc mueve la parte suelta entera de cada llegada pedida; ajena → no_pertenece, entera en embarque → sin_suelto", () => {
    const entregas = [
      { entrega_id: "e1", linea_id: "l1", periodo: "2027-03", suelto: 40 },
      { entrega_id: "e2", linea_id: "l2", periodo: "2027-01", suelto: 60 },
      { entrega_id: "e3", linea_id: "l2", periodo: "2027-02", suelto: 0 },
    ];
    expect(partesPreviaOc(["e1", "e2"], entregas)).toEqual({
      ok: true,
      partes: [
        { linea_id: "l1", entrega_id: "e1", unidades: 40 },
        { linea_id: "l2", entrega_id: "e2", unidades: 60 },
      ],
      meses: ["2027-01", "2027-03"],
      unidades: 100,
    });
    expect(partesPreviaOc(["zz"], entregas)).toMatchObject({ ok: false, motivo: "no_pertenece" });
    const sinSuelto = partesPreviaOc(["e3"], entregas);
    expect(sinSuelto).toMatchObject({ ok: false, motivo: "sin_suelto" });
    if (!sinSuelto.ok) expect(sinSuelto.detalle).toMatch(/está entera en un embarque/);
  });
});

describe("08h · esquemas", () => {
  it("cambiarEtapaSchema: acción del catálogo, sustitución por defecto false, motivo ≤ 300, sin claves extra", () => {
    expect(cambiarEtapaSchema.parse({ revision: 1, accion: "proponer" })).toMatchObject({ revision: 1, accion: "proponer", sustitucion: false });
    expect(cambiarEtapaSchema.safeParse({ revision: 1, accion: "emitir_oc" }).success).toBe(false);
    expect(cambiarEtapaSchema.safeParse({ revision: 1, accion: "devolver", motivo: "x".repeat(301) }).success).toBe(false);
    expect(cambiarEtapaSchema.safeParse({ revision: 1, accion: "devolver", sustitucion: "si" }).success).toBe(false);
    expect(cambiarEtapaSchema.safeParse({ revision: 1, accion: "devolver", rol: "admin" }).success).toBe(false);
    expect(cambiarEtapaSchema.safeParse({ accion: "proponer" }).success).toBe(false);
  });

  it("guardarAprobadoresSchema: paso jpa o sa, uuids sin repetir, hasta 10, lista vacía permitida", () => {
    expect(guardarAprobadoresSchema.parse({ paso: "jpa", perfil_ids: [] })).toEqual({ paso: "jpa", perfil_ids: [] });
    expect(guardarAprobadoresSchema.safeParse({ paso: "sa", perfil_ids: [JPA, SA] }).success).toBe(true);
    expect(guardarAprobadoresSchema.safeParse({ paso: "gg", perfil_ids: [] }).success).toBe(false);
    expect(guardarAprobadoresSchema.safeParse({ paso: "sa", perfil_ids: [JPA, JPA] }).success).toBe(false);
    expect(guardarAprobadoresSchema.safeParse({ paso: "sa", perfil_ids: ["no-es-uuid"] }).success).toBe(false);
    const once = Array.from({ length: 11 }, (_, i) => `00000000-0000-4000-8000-${String(i + 100).padStart(12, "0")}`);
    expect(guardarAprobadoresSchema.safeParse({ paso: "sa", perfil_ids: once }).success).toBe(false);
  });

  it("comprasQuerySchema: etapa por comas (sin repetir), por_aprobar=mias, sin_aprobacion y con_etapas", () => {
    expect(comprasQuerySchema.parse({ etapa: "negociacion, propuesta,negociacion" }).etapa).toEqual(["negociacion", "propuesta"]);
    expect(comprasQuerySchema.safeParse({ etapa: "borrador" }).success).toBe(false);
    expect(comprasQuerySchema.safeParse({ etapa: " , " }).success).toBe(false);
    expect(comprasQuerySchema.parse({ por_aprobar: "mias" }).por_aprobar).toBe("mias");
    expect(comprasQuerySchema.safeParse({ por_aprobar: "todas" }).success).toBe(false);
    expect(comprasQuerySchema.parse({ sin_aprobacion: "1", con_etapas: "1" })).toMatchObject({ sin_aprobacion: true, con_etapas: true });
  });

  it("reprogramar una compra admite entregas (modo previa a la OC): 1 a 24 uuids sin repetir", () => {
    const base = { tipo: "compra", compra_id: COMPRA, revision: 1, periodo: "2027-02", motivo: "El proveedor adelanta", causa: "produccion", k_prima: "2026-11" };
    expect(reprogramarLlegadaSchema.safeParse({ ...base, entregas: [LINEA] }).success).toBe(true);
    expect(reprogramarLlegadaSchema.safeParse(base).success).toBe(true);
    expect(reprogramarLlegadaSchema.safeParse({ ...base, entregas: [] }).success).toBe(false);
    expect(reprogramarLlegadaSchema.safeParse({ ...base, entregas: [LINEA, LINEA] }).success).toBe(false);
    expect(reprogramarLlegadaSchema.safeParse({ ...base, entregas: Array.from({ length: 25 }, (_, i) => `00000000-0000-4000-8000-${String(i + 300).padStart(12, "0")}`) }).success).toBe(false);
  });
});
