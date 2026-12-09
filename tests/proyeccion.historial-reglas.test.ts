import { describe, expect, it } from "vitest";
import {
  CURSOR_EVENTOS,
  cambiosDeResumen,
  cursorDeEvento,
  describirEvento,
  deshacibleEvento,
  enlaceDeshacerLote,
  estadoDecisionDe,
  filtroEventos,
  grupoDeEvento,
  leerCursorEventos,
  loteDeEvento,
  marcarUltimos,
  cambioLaRampa,
  rampaDeEvento,
  rampasDelResumen,
  resumenCambiosPorEvento,
  TEXTOS_NO_DESHACIBLE,
  TIPOS_EVENTO,
  type CambioFila,
  type EventoFila,
  type NombresHistorial,
} from "@/lib/proyeccion/historial-reglas";
import { compararQuerySchema, eventosQuerySchema, TIPOS_EVENTO_API } from "@/lib/proyeccion/esquemas";
import { comoDecidido, ETIQUETA_TIPO_EVENTO, etiquetaTipoEvento, textoRampaEvento } from "@/lib/proyeccion/viva-vista";
import type { Json } from "@/lib/supabase/database.types";

/**
 * 07k E2a (§12.3, §12.4.1): las reglas puras del Historial. R19 (tabla de §12.4.1 con `deshacerDisponible` en false y en true), la parte pura de R27
 * (cursor estricto, un solo `.or()`, `grupo` y `tipo` excluyentes, `descripcion` con resúmenes de E1 incompletos, cambios del resumen en lotes, rampa) y
 * R36 (lo que suma la rampa al resumen de `decision_tienda`). Datos inventados.
 */

const ID = "11111111-2222-4333-8444-555555555555";
const LOTE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

function ev(tipo: string, extra: Partial<EventoFila> = {}): EventoFila {
  return { id: ID, proyeccion_id: ID, tipo, lote_id: null, deshace_evento_id: null, foto_id: null, resumen: {}, nota: null, usuario_nombre: "Javier", rol: "planner", created_at: "2026-12-09T15:00:00.123456+00:00", ...extra };
}

const nombres: NombresHistorial = {
  fila: (c) => (c === "|g1||am1" ? "HOMBRE · URBANO · DENIM · RECONOCIDO" : null),
  tienda: (t) => (t === "t1" ? "R511" : null),
  foto: (f) => (f === "f1" ? "Foto de nov-26" : null),
};

const base = { viva: true, deshecho: null, cambios: 3, deshacerDisponible: true };

describe("R19: qué es deshacible a nivel de evento (§12.4.1)", () => {
  it("decision e ia: sí (E2b); con deshacerDisponible = false, ni deshacible ni frase (E2a)", () => {
    for (const t of ["decision", "ia"]) {
      expect(deshacibleEvento(ev(t), base)).toEqual({ deshacible: true, es_rehacer: false, motivo: null, texto: null });
      expect(deshacibleEvento(ev(t), { ...base, deshacerDisponible: false })).toEqual({ deshacible: false, es_rehacer: false, motivo: null, texto: null });
    }
  });

  it("decision_tienda: sí, salvo con rampa (y la frase dice la rampa de antes si la hay)", () => {
    expect(deshacibleEvento(ev("decision_tienda", { resumen: { rampa: false } }), base).deshacible).toBe(true);
    const conRampa = deshacibleEvento(ev("decision_tienda", { resumen: { rampa: true } }), base);
    expect(conRampa).toMatchObject({ deshacible: false, motivo: "rampa", texto: TEXTOS_NO_DESHACIBLE.rampa });
    const conAntes = deshacibleEvento(ev("decision_tienda", { resumen: { rampa: true, rampa_antes: [0.7, 0.85, 1], rampa_despues: [1, 1, 1] } }), { ...base, deshacerDisponible: false });
    expect(conAntes.motivo).toBe("rampa");
    expect(conAntes.texto).toContain("0.7 · 0.85 · 1");
  });

  it("QA E2a H3: con `rampa_antes` en el resumen, `rampa` solo si `rampa_despues` no es null (una rampa reenviada igual no bloquea); sin esas claves (E1), `rampa: true`", () => {
    const igual = ev("decision_tienda", { resumen: { rampa: true, rampa_antes: [1, 1, 1], rampa_despues: null } });
    expect(cambioLaRampa(igual)).toBe(false);
    expect(deshacibleEvento(igual, base)).toEqual({ deshacible: true, es_rehacer: false, motivo: null, texto: null });
    expect(deshacibleEvento(igual, { ...base, cambios: 0 }).motivo).toBe("sin_cambios");
    expect(deshacibleEvento(igual, { ...base, deshacerDisponible: false })).toEqual({ deshacible: false, es_rehacer: false, motivo: null, texto: null });
    const sinAntes = ev("decision_tienda", { resumen: { rampa: true, rampa_antes: null, rampa_despues: [0.5, 1] } });
    expect(cambioLaRampa(sinAntes)).toBe(true);
    expect(deshacibleEvento(sinAntes, base).motivo).toBe("rampa");
    expect(cambioLaRampa(ev("decision_tienda", { resumen: { rampa: true } }))).toBe(true);
    expect(cambioLaRampa(ev("decision_tienda", { resumen: { rampa: false } }))).toBe(false);
    expect(cambioLaRampa(ev("decision", { resumen: { rampa: true, rampa_antes: [1], rampa_despues: [0.5] } }))).toBe(false);
    expect(describirEvento(ev("decision_tienda", { resumen: { tienda_id: "t1", anio: 2027, solo_rampa: true, rampa: true, rampa_antes: [1, 1], rampa_despues: null } }), nombres)).toBe(
      "Tienda R511 2027: rampa sin cambio"
    );
    expect(describirEvento(ev("decision_tienda", { resumen: { tienda_id: "t1", anio: 2027, solo_rampa: true, rampa: true, rampa_antes: [1, 1], rampa_despues: [0.5, 1] } }), nombres)).toBe(
      "Tienda R511 2027: cambió la rampa"
    );
  });

  it("deshacer con deshace_evento_id (E2b): es Rehacer", () => {
    expect(deshacibleEvento(ev("deshacer", { deshace_evento_id: ID }), base)).toEqual({ deshacible: true, es_rehacer: true, motivo: null, texto: null });
  });

  it("lotes y deshacer de lote: motivo lote con su frase (también en E2a)", () => {
    for (const t of ["lote_aprobacion", "lote_cola_larga", "lote_mesa"]) {
      expect(deshacibleEvento(ev(t, { lote_id: LOTE }), { ...base, deshacerDisponible: false })).toMatchObject({ deshacible: false, motivo: "lote", texto: TEXTOS_NO_DESHACIBLE.lote });
    }
    expect(deshacibleEvento(ev("deshacer", { lote_id: LOTE }), { ...base, deshacerDisponible: false })).toMatchObject({ motivo: "lote", texto: TEXTOS_NO_DESHACIBLE.lote_deshacer });
  });

  it("tipo: cálculo («no cambia decisiones») y sistema («registro del sistema»)", () => {
    for (const t of ["recalcular", "avanzar_corte", "aplicar_curva", "parametros"]) expect(deshacibleEvento(ev(t), base)).toMatchObject({ motivo: "tipo", texto: TEXTOS_NO_DESHACIBLE.tipo_calculo });
    for (const t of ["foto", "cambio_de_anio", "paso_a_viva"]) expect(deshacibleEvento(ev(t), base)).toMatchObject({ motivo: "tipo", texto: TEXTOS_NO_DESHACIBLE.tipo_sistema });
  });

  it("no_es_viva (foto, cierre_anio, en preparación): manda sobre lote, rampa y sin_cambios; el tipo va antes", () => {
    const fuera = { ...base, viva: false };
    expect(deshacibleEvento(ev("decision"), fuera)).toMatchObject({ motivo: "no_es_viva", texto: TEXTOS_NO_DESHACIBLE.no_es_viva });
    expect(deshacibleEvento(ev("lote_mesa", { lote_id: LOTE }), fuera).motivo).toBe("no_es_viva");
    expect(deshacibleEvento(ev("decision_tienda", { resumen: { rampa: true } }), fuera).motivo).toBe("no_es_viva");
    expect(deshacibleEvento(ev("recalcular"), fuera).motivo).toBe("tipo");
  });

  it("ya_deshecho con quién y cuándo; sin_cambios con 0 cambios (no con null: no se sabe)", () => {
    const d = deshacibleEvento(ev("decision"), { ...base, deshecho: { usuario_nombre: "Ana", created_at: "2026-12-05T15:00:00Z" } });
    expect(d).toMatchObject({ motivo: "ya_deshecho", texto: "Ya se deshizo el 5-dic por Ana." });
    expect(deshacibleEvento(ev("decision"), { ...base, cambios: 0 })).toMatchObject({ motivo: "sin_cambios", texto: TEXTOS_NO_DESHACIBLE.sin_cambios });
    expect(deshacibleEvento(ev("decision"), { ...base, cambios: 0, deshacerDisponible: false }).motivo).toBe("sin_cambios");
    expect(deshacibleEvento(ev("decision"), { ...base, cambios: null }).deshacible).toBe(true);
  });
});

describe("grupos y lotes (§12.3.1, decisión 439)", () => {
  it("cada tipo cae en su grupo; un deshacer va a lotes solo con lote_id", () => {
    expect(TIPOS_EVENTO).toEqual([...TIPOS_EVENTO_API]);
    const grupos = Object.fromEntries(TIPOS_EVENTO.map((t) => [t, grupoDeEvento({ tipo: t, lote_id: t.startsWith("lote_") ? LOTE : null })]));
    expect(grupos).toEqual({
      decision: "decisiones",
      decision_tienda: "decisiones",
      ia: "decisiones",
      deshacer: "decisiones",
      lote_aprobacion: "lotes",
      lote_cola_larga: "lotes",
      lote_mesa: "lotes",
      recalcular: "calculo",
      avanzar_corte: "calculo",
      aplicar_curva: "calculo",
      parametros: "calculo",
      foto: "fotos",
      cambio_de_anio: "fotos",
      paso_a_viva: "fotos",
    });
    expect(grupoDeEvento({ tipo: "deshacer", lote_id: LOTE })).toBe("lotes");
  });

  it("«Ir a su deshacer» abre el lote concreto: 07g y cola larga en Proyección, la mesa en la Mesa", () => {
    expect(enlaceDeshacerLote("aprobacion", LOTE)).toBe(`/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}`);
    expect(enlaceDeshacerLote("cola_larga", LOTE)).toBe(`/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}`);
    expect(enlaceDeshacerLote("mesa", LOTE)).toBe(`/planificacion/mesa?pestana=mesa&escritura=${LOTE}`);
    expect(loteDeEvento(ev("lote_mesa", { lote_id: LOTE }))).toEqual({ id: LOTE, tipo: "mesa", enlace: `/planificacion/mesa?pestana=mesa&escritura=${LOTE}` });
    expect(loteDeEvento(ev("deshacer", { lote_id: LOTE, resumen: { tipo_lote: "revertir_cola_larga" } }))?.tipo).toBe("cola_larga");
    expect(loteDeEvento(ev("deshacer", { lote_id: LOTE, resumen: { tipo_lote: "revertir" } }))?.tipo).toBe("aprobacion");
    expect(loteDeEvento(ev("deshacer", { lote_id: LOTE, resumen: { deshace_lote_id: ID } }))?.tipo).toBe("mesa");
    expect(loteDeEvento(ev("decision"))).toBeNull();
  });

  it("I4: los cambios de un lote salen del resumen (filas; registros + tiendas en la mesa)", () => {
    expect(cambiosDeResumen(ev("lote_aprobacion", { resumen: { filas: 1840 } }))).toBe(1840);
    expect(cambiosDeResumen(ev("lote_mesa", { resumen: { registros: 30, tiendas: 2 } }))).toBe(32);
    expect(cambiosDeResumen(ev("lote_mesa", { resumen: {} }))).toBeNull();
  });
});

describe("rampa (decisión 438, R36)", () => {
  it("rampasDelResumen: con rampa en el cuerpo suma antes y después; igual → después null; sin rampa no suma nada", () => {
    expect(rampasDelResumen([0.7, 0.85, 1], [1, 1, 1])).toEqual({ rampa_antes: [0.7, 0.85, 1], rampa_despues: [1, 1, 1] });
    expect(rampasDelResumen([1, 1, 1], [1, 1, 1])).toEqual({ rampa_antes: [1, 1, 1], rampa_despues: null });
    expect(rampasDelResumen([], [0.5, 1])).toEqual({ rampa_antes: null, rampa_despues: [0.5, 1] });
    expect(rampasDelResumen([0.7, 1], undefined)).toEqual({});
  });

  it("rampaDeEvento: solo decision_tienda con las claves; los de E1 no muestran rampa", () => {
    expect(rampaDeEvento(ev("decision_tienda", { resumen: { rampa: true, rampa_antes: [0.7, 1], rampa_despues: [1, 1] } }))).toEqual({ antes: [0.7, 1], despues: [1, 1] });
    expect(rampaDeEvento(ev("decision_tienda", { resumen: { rampa: true } }))).toBeNull();
    expect(rampaDeEvento(ev("decision", { resumen: { rampa_antes: [1] } }))).toBeNull();
    expect(textoRampaEvento({ antes: [0.7, 0.85, 1], despues: [1, 1, 1] })).toBe("Rampa 0.7 · 0.85 · 1 → 1 · 1 · 1");
    expect(textoRampaEvento({ antes: [1, 1], despues: null })).toBe("Rampa 1 · 1 (sin cambio)");
    expect(textoRampaEvento(null)).toBeNull();
  });
});

describe("describirEvento (§12.3.2): una línea, tolerante con los resúmenes de E1", () => {
  it("decisión con nombre, sin nombre y con resumen vacío", () => {
    expect(describirEvento(ev("decision", { resumen: { clave: "|g1||am1", anio: 2027, decidido_antes: 4300, decidido_despues: 4650 } }), nombres)).toBe(
      "HOMBRE · URBANO · DENIM · RECONOCIDO 2027: 4,300 → 4,650"
    );
    expect(describirEvento(ev("decision", { resumen: { clave: "|zz||zz", anio: 2027, decidido_antes: null, decidido_despues: 10 } }), nombres)).toBe("decisión · 2027: sin decidir → 10");
    expect(describirEvento(ev("decision", { resumen: {} }), nombres)).toBe("decisión");
    expect(describirEvento(ev("decision", { resumen: { clave: "|g1||am1", anio: 2027, solo_crecimiento: true } }), nombres)).toContain("crecimiento propio");
    expect(describirEvento(ev("ia", { resumen: { anio: 2026 } }), nombres)).toBe("propuesta IA aceptada · 2026");
  });

  it("decisión de tienda, curva, parámetros, cálculo y corte", () => {
    expect(describirEvento(ev("decision_tienda", { resumen: { tienda_id: "t1", anio: 2027, decidido_antes: null, decidido_despues: 1200 } }), nombres)).toBe("Tienda R511 2027: total sin decidir → 1,200");
    expect(describirEvento(ev("decision_tienda", { resumen: { tienda_id: "t1", anio: 2027, solo_rampa: true } }), nombres)).toBe("Tienda R511 2027: cambió la rampa");
    expect(describirEvento(ev("decision_tienda", { resumen: {} }), nombres)).toBe("Tienda");
    expect(describirEvento(ev("aplicar_curva", { resumen: { registros: 12 } }), nombres)).toBe("Curva aplicada a 12 registros");
    expect(describirEvento(ev("parametros", { resumen: { campos: ["nombre", "nota"], hasta_antes: "2026-10", hasta_despues: "2026-10" } }), nombres)).toBe("Cambió nombre, nota");
    expect(describirEvento(ev("parametros", { resumen: { hasta_antes: "2026-10", hasta_despues: "2026-11" } }), nombres)).toBe("Datos hasta oct-26 → nov-26");
    expect(describirEvento(ev("recalcular", { resumen: { hasta_despues: "2026-11" } }), nombres)).toBe("Recálculo con datos hasta nov-26");
    expect(describirEvento(ev("avanzar_corte", { resumen: { hasta_antes: "2026-10", hasta_despues: "2026-11" } }), nombres)).toBe("Datos hasta oct-26 → nov-26");
    expect(describirEvento(ev("avanzar_corte"), nombres)).toBe("Corte avanzado");
  });

  it("lotes, deshacer de lote, fotos, cambio de año y paso", () => {
    expect(describirEvento(ev("lote_aprobacion", { lote_id: LOTE, resumen: { tipo_lote: "aprobar", anio: 2027, filas: 1840 } }), nombres)).toBe("Aprobación en bloque 2027 · 1,840 filas");
    expect(describirEvento(ev("lote_mesa", { lote_id: LOTE, resumen: { anio: 2027, laminas: 2, registros: 30, tiendas: 2 } }), nombres)).toBe("Mesa de decisión 2027 · 2 láminas · 32 filas");
    expect(describirEvento(ev("deshacer", { lote_id: LOTE, resumen: { tipo_lote: "revertir_cola_larga", anio: 2026, filas: 1 } }), nombres)).toBe("Deshacer devolución de cola larga 2026 · 1 fila");
    expect(describirEvento(ev("foto", { foto_id: "f1", resumen: { motivo: "mensual", periodo: "2026-11-01" } }), nombres)).toBe("Foto de nov-26");
    expect(describirEvento(ev("foto", { foto_id: "f1", resumen: { motivo: "manual", reutilizada: true } }), nombres)).toBe("Foto «Foto de nov-26» (sin cambios: reutiliza la anterior)");
    expect(describirEvento(ev("cambio_de_anio", { resumen: { accion: "heredar", anio_nuevo: 2027, heredadas: 120 } }), nombres)).toBe("Herencia del año 2027: 120 decisiones");
    expect(describirEvento(ev("cambio_de_anio", { resumen: { accion: "pasar" } }), nombres)).toBe("Abrió el año nuevo");
    expect(describirEvento(ev("paso_a_viva", { resumen: { accion: "revertir" } }), nombres)).toContain("Vuelta atrás");
  });

  it("la tabla única de etiquetas cubre los 14 tipos", () => {
    expect(Object.keys(ETIQUETA_TIPO_EVENTO).sort()).toEqual([...TIPOS_EVENTO].sort());
    expect(etiquetaTipoEvento("decision")).toBe("decisión");
    expect(etiquetaTipoEvento("otro_tipo")).toBe("otro tipo");
    expect(comoDecidido({ origen: "propuesta", decidido: 1 })).toBe("Propuesta aceptada");
    expect(comoDecidido({ origen: null, decidido: null })).toBe("Sin decidir");
  });
});

describe("R27 (puro): cursor estricto y un solo `.or()`", () => {
  const F = "2026-12-09T15:00:00.123456+00:00";
  it("acepta lo que devuelve PostgREST y rechaza todo lo que podría inyectar", () => {
    expect(leerCursorEventos(`${F}|${ID}`)).toEqual({ created_at: F, id: ID });
    expect(leerCursorEventos(`2026-12-09T15:00:00Z|${ID}`)).not.toBeNull();
    expect(cursorDeEvento({ created_at: F, id: ID })).toBe(`${F}|${ID}`);
    for (const malo of [
      `${F},id.gt.0|${ID}`,
      `${F}|${ID},x`,
      `(${F})|${ID}`,
      `${F} |${ID}`,
      `2026-12-09T15:00:00.12.3+00:00|${ID}`,
      `2026-12-09T15:00:00.1234567+00:00|${ID}`,
      `${F}|${ID.replace(/-/g, "")}`,
      `x${F}|${ID}`,
      `${F}|${ID}x`,
      `${F}|${ID}\n`,
      `2026-12-09|${ID}`,
    ]) {
      expect(CURSOR_EVENTOS.test(malo), malo).toBe(false);
      expect(leerCursorEventos(malo), malo).toBeNull();
    }
  });

  it("decisiones, cálculo y fotos van sin disyunción propia; lotes con cursor van en UNA rama and(or(grupo),or(cursor))", () => {
    const cursor = { created_at: F, id: ID };
    const c = `created_at.lt.${F},and(created_at.eq.${F},id.lt.${ID})`;
    expect(filtroEventos({})).toEqual({ tipos: null, loteNulo: false, or: null });
    expect(filtroEventos({ cursor })).toEqual({ tipos: null, loteNulo: false, or: c });
    expect(filtroEventos({ grupo: "decisiones", cursor })).toEqual({ tipos: ["decision", "decision_tienda", "ia", "deshacer"], loteNulo: true, or: c });
    expect(filtroEventos({ grupo: "calculo" }).tipos).toEqual(["recalcular", "avanzar_corte", "aplicar_curva", "parametros"]);
    expect(filtroEventos({ grupo: "fotos" }).tipos).toEqual(["foto", "cambio_de_anio", "paso_a_viva"]);
    expect(filtroEventos({ grupo: "lotes" }).or).toBe("tipo.in.(lote_aprobacion,lote_cola_larga,lote_mesa),and(tipo.eq.deshacer,lote_id.not.is.null)");
    expect(filtroEventos({ grupo: "lotes", cursor }).or).toBe(`and(or(tipo.in.(lote_aprobacion,lote_cola_larga,lote_mesa),and(tipo.eq.deshacer,lote_id.not.is.null)),or(${c}))`);
    expect(filtroEventos({ tipo: "foto", cursor })).toEqual({ tipos: ["foto"], loteNulo: false, or: c });
  });

  it("esquema: grupo y tipo excluyentes; desde aaaa-mm-dd; comparar con nivel fila exige gml_id", () => {
    expect(eventosQuerySchema.safeParse({ grupo: "lotes", tipo: "foto" }).success).toBe(false);
    expect(eventosQuerySchema.safeParse({ grupo: "lotes" }).success).toBe(true);
    expect(eventosQuerySchema.safeParse({ tipo: "otro" }).success).toBe(false);
    expect(eventosQuerySchema.safeParse({ desde: "2026-13-01" }).success).toBe(false);
    expect(eventosQuerySchema.safeParse({ desde: "2026-12-01" }).success).toBe(true);
    expect(compararQuerySchema.safeParse({ nivel: "fila" }).success).toBe(false);
    const ok = compararQuerySchema.parse({ nivel: "fila", gml_id: ID, solo_cambios: "1", anio: "2027" });
    expect(ok).toMatchObject({ nivel: "fila", gml_id: ID, solo_cambios: true, anio: 2027 });
    expect(compararQuerySchema.parse({})).toMatchObject({ nivel: "total", solo_cambios: false });
    expect(compararQuerySchema.safeParse({ a: "no-uuid" }).success).toBe(false);
  });
});

describe("cambios: estado, Δ por año y es_ultimo (M2)", () => {
  it("estadoDecisionDe tolera lo que falte", () => {
    expect(estadoDecisionDe({ decidido: 10, origen: "manual", vigente: 10, nota: "x", crecimiento_pct: 5, decidido_por_nombre: "Ana" })).toEqual({
      decidido: 10,
      origen: "manual",
      vigente: 10,
      nota: "x",
      crecimiento_pct: 5,
      decidido_por_nombre: "Ana",
    });
    expect(estadoDecisionDe(null)).toEqual({ decidido: null, origen: null, vigente: null, nota: null, crecimiento_pct: null, decidido_por_nombre: null });
    expect(estadoDecisionDe({ origen: "raro" }).origen).toBeNull();
  });

  it("resumenCambiosPorEvento: cuenta y Σ despues − antes por año, ignora los cambios sin evento", () => {
    const r = resumenCambiosPorEvento([
      { evento_id: "e1", anio: 2027, antes_vigente: 100, despues_vigente: 150 },
      { evento_id: "e1", anio: 2026, antes_vigente: 10, despues_vigente: 5 },
      { evento_id: "e1", anio: 2027, antes_vigente: null, despues_vigente: 20 as Json },
      { evento_id: null, anio: 2027, antes_vigente: 0, despues_vigente: 99 },
    ]);
    expect(r.get("e1")).toEqual({ cambios: 3, delta_por_anio: [{ anio: 2026, delta_u: -5 }, { anio: 2027, delta_u: 70 }] });
    expect(r.size).toBe(1);
  });

  it("marcarUltimos: el más nuevo de su evento y sin cambio posterior de otro evento (también sin evento)", () => {
    const c = (id: string, evento: string | null, at: string, reg = "r1"): CambioFila => ({ id, evento_id: evento, objetivo: "registro", fila_anio_id: reg, proyeccion_tienda_id: null, anio: 2027, created_at: at, antes: {}, despues: {} });
    const t1 = "2026-12-09T10:00:00.000001+00:00";
    const t2 = "2026-12-09T11:00:00.000001+00:00";
    const t3 = "2026-12-09T12:00:00.000001+00:00";
    // X escribe dos veces r1 (t1 y t2); nadie más: solo el de t2 es el último.
    expect(Object.fromEntries(marcarUltimos([c("a", "X", t1), c("b", "X", t2)]))).toEqual({ a: false, b: true });
    // A → B → A: el de B no es el último aunque el valor vuelva.
    expect(Object.fromEntries(marcarUltimos([c("a", "X", t1), c("b", "Y", t2), c("c", "X", t3)]))).toEqual({ a: false, b: false, c: true });
    // Un camino sin evento posterior quita el «último» al evento.
    expect(Object.fromEntries(marcarUltimos([c("a", "X", t1), c("b", null, t2)]))).toEqual({ a: false, b: true });
    // Registros distintos no se mezclan.
    expect(Object.fromEntries(marcarUltimos([c("a", "X", t1, "r1"), c("b", "Y", t2, "r2")]))).toEqual({ a: true, b: true });
  });
});
