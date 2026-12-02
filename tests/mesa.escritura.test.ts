import { describe, expect, it } from "vitest";
import {
  armarTandas,
  bloquesAEscribir,
  clasificarManual,
  esMesaCopiada,
  claseLamina,
  destinoPorBloque,
  diffConVigente,
  estadoEscrituraDe,
  notaMesa,
  planLamina,
  registrosQueCambian,
  repartirAnioEnCurso,
  repartirEntreGml,
  repartirPorMix,
  totalTiendaTrasMesa,
  traducirCodigoMesa,
  type AprobacionAEscribir,
  type EntradaPlanLamina,
  type GmlLamina,
  type RegistroEscritura,
} from "@/lib/mesa/escritura";
import type { BloquesEscritura, FotoDecision } from "@/lib/mesa/tipos-api";

/**
 * Ficha 07j E2, §5.7 a §5.9 y §5.13 (R22 a R27, R36 a R38): la escritura pura con el caso F de §6.1 (cifras inventadas).
 */

const Y = 2026;
const bloques: BloquesEscritura = { anio: Y, base_cierre: ["T1", "T2", "T3"], nuevas_cierre: ["T4"], base_siguiente: ["T1", "T2", "T3", "T4"], aperturas_siguiente: ["T5"] };
const REC = "ag-rec";
const VAL = "ag-val";
const MID = "ag-mid";

const foto = (extra: Partial<FotoDecision> = {}): FotoDecision => ({
  vector: { cierre: { T1: 1366, T2: 588, T3: 142, T4: 481 }, siguiente: { T1: 1297, T2: 528, T3: 168, T4: 504, T5: 300 } },
  pesos_gml: null,
  pesos_origen: null,
  mix_efectivo: { "ag-pre": 0, [REC]: 9.4118, [VAL]: 20, [MID]: 70.5882, "ag-ult": 0 },
  mix_origen: "mesa",
  mix_normalizado: false,
  mix_por_gml: null,
  eqmix_efectivo: null,
  fuentes_vistas: { cierre: { claudio: 2577, vector2: null, luis: null }, siguiente: { claudio: 2497, vector2: null, luis: null }, aperturas: { T5: 300 } },
  k_prima: "2026-11",
  huella_corrida: "h",
  ...extra,
});

const aprobacion = (extra: Partial<AprobacionAEscribir> = {}): AprobacionAEscribir => ({
  id: "dec-v1",
  version: 1,
  d_cierre: { fuente: "claudio", valor: 2577 },
  d_siguiente: { fuente: "claudio", tiendas: 2497, aperturas: 300, valor: 2797 },
  tiendas: { cierre: {}, siguiente: {} },
  mix: { [VAL]: 20 },
  ...extra,
});

let n = 0;
function reg(p: Partial<RegistroEscritura> & Pick<RegistroEscritura, "id" | "anio" | "agrupacion_marca_id">): RegistroEscritura {
  n++;
  const gml = p.gml_id ?? "G1";
  const tienda = p.tienda_id ?? null;
  const decidido = p.decidido ?? null;
  const propuesto = p.propuesto ?? p.vigente ?? 0;
  return {
    fila_id: `f-${p.id}`,
    clave: `${tienda ?? ""}|${gml}||${p.agrupacion_marca_id}`,
    gml_id: gml,
    tienda_id: tienda,
    vendido: 0,
    propuesto,
    decidido,
    vigente: p.vigente ?? decidido ?? propuesto,
    origen: null,
    decision_lote_id: null,
    decision_ia_fila_id: null,
    decidido_por_id: null,
    decidido_por_nombre: null,
    decidido_at: null,
    nota: null,
    updated_at: `2026-11-01T08:00:00.0000${n % 10}0+00:00`,
    ...p,
  };
}

/** Las filas de G1 del caso F. */
function registrosF(): RegistroEscritura[] {
  return [
    reg({ id: "s-rec", anio: Y + 1, agrupacion_marca_id: REC, vigente: 250 }),
    reg({ id: "s-val", anio: Y + 1, agrupacion_marca_id: VAL, vigente: 500 }),
    reg({ id: "s-mid", anio: Y + 1, agrupacion_marca_id: MID, vigente: 1800 }),
    reg({ id: "t5-val", anio: Y + 1, agrupacion_marca_id: VAL, tienda_id: "T5", vigente: 120 }),
    reg({ id: "t5-mid", anio: Y + 1, agrupacion_marca_id: MID, tienda_id: "T5", vigente: 150 }),
    reg({ id: "y-rec", anio: Y, agrupacion_marca_id: REC, vigente: 230, vendido: 190 }),
    reg({ id: "y-val", anio: Y, agrupacion_marca_id: VAL, vigente: 490, vendido: 400 }),
    reg({ id: "y-mid", anio: Y, agrupacion_marca_id: MID, vigente: 1490, vendido: 1300 }),
    reg({ id: "t4-mid", anio: Y, agrupacion_marca_id: MID, tienda_id: "T4", vigente: 400, vendido: 380, origen: "escalada", decidido: 400 }),
  ];
}

const G1: GmlLamina[] = [{ gml_id: "G1", rol: "propio", destino_gml_id: null, mundo_id: "M", activo: true }];
const entradaF = (extra: Partial<EntradaPlanLamina> = {}): EntradaPlanLamina => ({
  lamina_id: "L1",
  bloques,
  gml: G1,
  mundosMezclados: false,
  aprobacion: aprobacion(),
  foto: foto(),
  registros: registrosF(),
  ...extra,
});

describe("§5.7 paso 1 · destino por bloque", () => {
  it("con la foto de Claudio, el escalado es la identidad: base Y 2 096, T4 481, base Y+1 2 497, T5 300", () => {
    const d = destinoPorBloque(foto(), aprobacion(), bloques);
    expect(Object.fromEntries(d)).toEqual({ "2026:base": 2096, "2026:T4": 481, "2027:base": 2497, "2027:T5": 300 });
  });
  it("con otro valor aprobado se escala al aprobado y los bloques suman exactamente d_cierre y d_siguiente (R22)", () => {
    const d = destinoPorBloque(foto(), aprobacion({ d_cierre: { fuente: "manual", valor: 3001 }, d_siguiente: { fuente: "manual", tiendas: 2001, aperturas: 7, valor: 2008 } }), bloques);
    expect((d.get("2026:base") ?? 0) + (d.get("2026:T4") ?? 0)).toBe(3001);
    expect(d.get("2027:base")).toBe(2001);
    expect(d.get("2027:T5")).toBe(7);
  });
});

describe("caso F (§6.1) · planLamina de L1", () => {
  const plan = planLamina(entradaF());
  const o = plan.objetivos;
  it("2027 filas base: 235 / 499 / 1 763", () => {
    expect([o.get("s-rec"), o.get("s-val"), o.get("s-mid")]).toEqual([235, 499, 1763]);
  });
  it("2027 filas de T5 (sin Reconocido): 66 / 234 con aviso mix_sin_fila", () => {
    expect([o.get("t5-val"), o.get("t5-mid")]).toEqual([66, 234]);
    expect(plan.avisos).toContain("mix_sin_fila");
  });
  it("2026 filas base con piso de lo vendido: 216 / 458 / 1 422", () => {
    expect([o.get("y-rec"), o.get("y-val"), o.get("y-mid")]).toEqual([216, 458, 1422]);
  });
  it("2026 fila de T4: 481 y el total de T4 pasa de 3 000 a 3 081", () => {
    expect(o.get("t4-mid")).toBe(481);
    expect(totalTiendaTrasMesa({ decidido: 3000, vigenteAntes: 3000, delta: 481 - 400, sumaFijadasDespues: 481 })).toBe(3081);
  });
  it("R22 · cuadre exacto por bloque y año", () => {
    const porBloque = Object.fromEntries(plan.bloques.map((b) => [b.clave, b.despues]));
    expect(porBloque["2026:base"] + porBloque["2026:T4"]).toBe(2577);
    expect(porBloque["2027:base"]).toBe(2497);
    expect(porBloque["2027:T5"]).toBe(300);
    expect(plan.rechazo).toBeNull();
  });
  it("R23 · ningún registro de Y queda bajo su vendido", () => {
    for (const r of registrosF().filter((x) => x.anio === Y)) expect(o.get(r.id) ?? 0).toBeGreaterThanOrEqual(r.vendido);
  });
  it("R24 · la parte de cada agrupación es su cuota del mix (±1 u)", () => {
    expect(Math.abs((o.get("s-val") ?? 0) - 2497 * 0.2)).toBeLessThanOrEqual(1);
  });
  it("R25 · punto fijo: aplicar el plan y volver a planificar da 0 filas distintas", () => {
    const escritos = registrosF().map((r) => ({ ...r, decidido: o.get(r.id) ?? r.decidido, vigente: o.get(r.id) ?? r.vigente, origen: "manual" }));
    const otra = planLamina(entradaF({ registros: escritos }));
    expect(diffConVigente(escritos, otra.objetivos)).toHaveLength(0);
    expect(registrosQueCambian(escritos, otra.objetivos)).toHaveLength(0);
    expect(claseLamina({ plan: otra, distintas: 0, escritaCon: "dec-v1", vigenteId: "dec-v1" })).toBe("sin_cambios");
  });
  it("R26 · los registros de otros GML no reciben objetivo", () => {
    const ajeno = reg({ id: "otro", anio: Y + 1, agrupacion_marca_id: VAL, gml_id: "G9", vigente: 77 });
    const p = planLamina(entradaF({ registros: [...registrosF(), ajeno] }));
    expect(p.objetivos.has("otro")).toBe(false);
    expect(p.objetivos.get("s-val")).toBe(499);
  });
  it("Σ vendido > total ⇒ cada fila en su vendido con aviso menor_que_vendido", () => {
    const p = planLamina(entradaF({ aprobacion: aprobacion({ d_cierre: { fuente: "manual", valor: 1500 } }) }));
    expect(p.avisos).toContain("menor_que_vendido");
    for (const r of registrosF().filter((x) => x.anio === Y && x.tienda_id === null)) expect(p.objetivos.get(r.id)).toBe(r.vendido);
  });
});

describe("§5.7 paso 6 · manual ajeno [D4] (R27) y proyección copiada (I9, R38)", () => {
  const conManual = registrosF().map((r) =>
    r.id === "s-val" ? { ...r, decidido: 520, vigente: 520, origen: "manual", decidido_por_id: "planner-b", decidido_por_nombre: "Planner B" } : r
  );
  const plan = planLamina(entradaF({ registros: conManual }));
  it("Valor 2027 fijada a mano en 520 por Planner B: ajena para otro planner, 1 fila", () => {
    const m = clasificarManual(conManual, plan.objetivos, "planner-a", new Set(["admin-1"]), null);
    expect(m.ajenas).toEqual([{ nombre: "Planner B", perfil_id: "planner-b", filas: 1, unidades: 520 }]);
    expect(plan.objetivos.get("s-val")).toBe(499);
  });
  it("propia para Planner B", () => {
    const m = clasificarManual(conManual, plan.objetivos, "planner-b", new Set(), null);
    expect(m.propias).toBe(1);
    expect(m.ajenas).toHaveLength(0);
  });
  // QA final de E2: `mesa_copiada` solo en una proyección COPIADA y con `decidido_at` anterior a la creación de la copia.
  const COPIA = { creada_at: "2026-11-30T12:00:00.000000+00:00" };
  const deLaMesa = (decidido_at: string) =>
    conManual.map((r) => (r.id === "s-val" ? { ...r, nota: "Mesa de decisión 2027 · L1 · aprobada por X", decidido_por_id: "admin-1", decidido_por_nombre: "Admin", decidido_at } : r));
  it("escrita por la mesa en el origen y copiada (proyección copiada, decidida antes de crear la copia, nota y autor de una aprobación): mesa_copiada", () => {
    const m = clasificarManual(deLaMesa("2026-11-28T10:00:00.123456+00:00"), plan.objetivos, "planner-a", new Set(["admin-1"]), COPIA);
    expect(m.mesa_copiada).toBe(1);
    expect(m.ajenas).toHaveLength(0);
  });
  it("la misma nota y el mismo autor en una proyección que NO es copia: ajena (una edición a mano del admin en Por línea que conservó la nota)", () => {
    const m = clasificarManual(deLaMesa("2026-11-28T10:00:00.123456+00:00"), plan.objetivos, "planner-a", new Set(["admin-1"]), null);
    expect(m.mesa_copiada).toBe(0);
    expect(m.ajenas).toEqual([{ nombre: "Admin", perfil_id: "admin-1", filas: 1, unidades: 520 }]);
  });
  it("en una copia, decidida DESPUÉS de crearla (o en el mismo instante): ajena aunque lleve la nota de la mesa", () => {
    expect(clasificarManual(deLaMesa("2026-12-01T08:00:00.000000+00:00"), plan.objetivos, "planner-a", new Set(["admin-1"]), COPIA).ajenas).toHaveLength(1);
    expect(clasificarManual(deLaMesa(COPIA.creada_at), plan.objetivos, "planner-a", new Set(["admin-1"]), COPIA).ajenas).toHaveLength(1);
  });
  it("en una copia, sin la nota de la mesa o de alguien que no aprobó: ajena", () => {
    const sinNota = deLaMesa("2026-11-28T10:00:00Z").map((r) => (r.id === "s-val" ? { ...r, nota: "fijada a mano" } : r));
    expect(clasificarManual(sinNota, plan.objetivos, "planner-a", new Set(["admin-1"]), COPIA).ajenas).toHaveLength(1);
    expect(clasificarManual(deLaMesa("2026-11-28T10:00:00Z"), plan.objetivos, "planner-a", new Set(["otro"]), COPIA).ajenas).toHaveLength(1);
  });
  it("esMesaCopiada: sin decidido_at o con fechas ilegibles, no", () => {
    const r = { nota: "Mesa de decisión 2027", decidido_por_id: "admin-1" };
    expect(esMesaCopiada({ ...r, decidido_at: null }, new Set(["admin-1"]), COPIA)).toBe(false);
    expect(esMesaCopiada({ ...r, decidido_at: "no es fecha" }, new Set(["admin-1"]), COPIA)).toBe(false);
    expect(esMesaCopiada({ ...r, decidido_at: "2026-11-28T10:00:00Z" }, new Set(["admin-1"]), { creada_at: "x" })).toBe(false);
  });
  it("una fila fijada a mano que ya coincide no es conflicto", () => {
    const igual = conManual.map((r) => (r.id === "s-val" ? { ...r, decidido: 499, vigente: 499 } : r));
    expect(clasificarManual(igual, plan.objetivos, "planner-a", new Set(), null).ajenas).toHaveLength(0);
  });
});

describe("§5.8 y §5.9 · no cambió nada, adopción y deriva", () => {
  const plan = planLamina(entradaF());
  const escritos = registrosF().map((r) => ({ ...r, decidido: plan.objetivos.get(r.id) ?? null, vigente: plan.objetivos.get(r.id) ?? r.vigente, origen: "manual" }));
  it("escrita a mano igual (una fila con 1 u de diferencia) ⇒ adoptable", () => {
    const aMano = escritos.map((r) => (r.id === "s-mid" ? { ...r, vigente: r.vigente + 1, decidido: (r.decidido ?? 0) + 1 } : r));
    const distintas = diffConVigente(aMano, planLamina(entradaF({ registros: aMano })).objetivos).length;
    expect(distintas).toBe(0);
    expect(claseLamina({ plan, distintas, escritaCon: null, vigenteId: "dec-v1" })).toBe("adoptable");
  });
  it("una fila cambiada en Por línea después de escribir ⇒ deriva", () => {
    const cambiada = escritos.map((r) => (r.id === "s-val" ? { ...r, vigente: 600, decidido: 600 } : r));
    const distintas = diffConVigente(cambiada, plan.objetivos).length;
    expect(distintas).toBe(1);
    expect(claseLamina({ plan, distintas, escritaCon: "dec-v1", vigenteId: "dec-v1" })).toBe("deriva");
  });
  it("escrita con otra versión ⇒ cambiada; nunca escrita y distinta ⇒ nueva; con rechazo ⇒ rechazada", () => {
    expect(claseLamina({ plan, distintas: 0, escritaCon: "dec-v0", vigenteId: "dec-v1" })).toBe("cambiada");
    expect(claseLamina({ plan, distintas: 5, escritaCon: null, vigenteId: "dec-v1" })).toBe("nueva");
    expect(claseLamina({ plan: { rechazo: "sin_filas", bloques: [] }, distintas: 0, escritaCon: null, vigenteId: "dec-v1" })).toBe("rechazada");
  });
});

describe("[D7] fuente Vector2 sin cambios (R37)", () => {
  const regsV2 = registrosF();
  const vig = (anio: number, tienda: string | null) => regsV2.filter((r) => r.anio === anio && (tienda === null ? r.tienda_id === null : r.tienda_id === tienda)).reduce((s, r) => s + r.vigente, 0);
  const apV2 = aprobacion({
    d_cierre: { fuente: "vector2", valor: vig(Y, null) + vig(Y, "T4") },
    d_siguiente: { fuente: "vector2", tiendas: vig(Y + 1, null), aperturas: vig(Y + 1, "T5"), valor: vig(Y + 1, null) + vig(Y + 1, "T5") },
    mix: {},
  });
  const fotoV2 = foto({ vector: { cierre: { T1: 1000, T2: 700, T3: 310, T4: 400 }, siguiente: { T1: 1000, T2: 800, T3: 500, T4: 250, T5: 270 } } });
  it("igual que al aprobar ⇒ 0 registros con objetivo y, nunca escrita, la lámina sale adoptable (para registrarla); escrita, sin_cambios", () => {
    const p = planLamina(entradaF({ aprobacion: apV2, foto: fotoV2 }));
    expect(p.rechazo).toBeNull();
    expect(p.anios_sin_escribir).toEqual([Y, Y + 1]);
    expect(p.aperturas_sin_escribir).toEqual(["T5"]);
    expect(p.objetivos.size).toBe(0);
    expect(claseLamina({ plan: p, distintas: 0, escritaCon: null, vigenteId: "dec-v1" })).toBe("adoptable");
    expect(claseLamina({ plan: p, distintas: 0, escritaCon: "dec-v1", vigenteId: "dec-v1" })).toBe("sin_cambios");
  });
  it("una fila subida en Por línea ⇒ vector2_cambio", () => {
    const subida = regsV2.map((r) => (r.id === "s-val" ? { ...r, vigente: r.vigente + 10 } : r));
    expect(planLamina(entradaF({ aprobacion: apV2, foto: fotoV2, registros: subida })).rechazo).toBe("vector2_cambio");
  });
  it("con agrupaciones fijadas, Y+1 se escribe aunque la fuente sea Vector2", () => {
    const r = bloquesAEscribir({ aprobacion: { ...apV2, mix: { [VAL]: 20 } }, bloques, vigentePorBloque: new Map([["2027:base", apV2.d_siguiente.tiendas], ["2026:base", 2210], ["2026:T4", 400]]), destino: new Map() });
    expect(r.aniosSinEscribir).toEqual([Y]);
  });
});

describe("§5.7 paso 2 · entre GML, mal clasificados y mundos mezclados (R36)", () => {
  it("pesos de la foto por bloque (caso B): base 900 ⇒ Ga 375 · Gb 525", () => {
    const g: GmlLamina[] = ["Ga", "Gb"].map((x) => ({ gml_id: x, rol: "propio", destino_gml_id: null, mundo_id: "M", activo: true }));
    const r = repartirEntreGml({ total: 900, anioEnCurso: false, gml: g, pesos: { Ga: 375, Gb: 525 }, vigentePorGml: new Map(), vendidoPorGml: new Map() });
    expect(Object.fromEntries(r.porGml)).toEqual({ Ga: 375, Gb: 525 });
  });
  it("un GML desactivado redistribuye su peso", () => {
    const g: GmlLamina[] = [
      { gml_id: "Ga", rol: "propio", destino_gml_id: null, mundo_id: "M", activo: true },
      { gml_id: "Gb", rol: "propio", destino_gml_id: null, mundo_id: "M", activo: false },
    ];
    expect(repartirEntreGml({ total: 900, anioEnCurso: false, gml: g, pesos: { Ga: 375, Gb: 525 }, vigentePorGml: new Map(), vendidoPorGml: new Map() }).porGml.get("Ga")).toBe(900);
  });
  it("L5 = Gr + Gu (mal clasificado → Gr): en Y+1 Gr recibe 1 000 y Gu 0; en Y, Gu queda en su vendido", () => {
    const g: GmlLamina[] = [
      { gml_id: "Gr", rol: "propio", destino_gml_id: null, mundo_id: "M", activo: true },
      { gml_id: "Gu", rol: "mal_clasificado", destino_gml_id: "Gr", mundo_id: "N", activo: true },
    ];
    const s = repartirEntreGml({ total: 1000, anioEnCurso: false, gml: g, pesos: { Gr: 800, Gu: 200 }, vigentePorGml: new Map(), vendidoPorGml: new Map() });
    expect(Object.fromEntries(s.porGml)).toEqual({ Gr: 1000, Gu: 0 });
    const y = repartirEntreGml({ total: 1000, anioEnCurso: true, gml: g, pesos: { Gr: 800, Gu: 200 }, vigentePorGml: new Map(), vendidoPorGml: new Map([["Gu", 70]]) });
    expect(Object.fromEntries(y.porGml)).toEqual({ Gr: 930, Gu: 70 });
  });
  it("pesos todos 0 y Vector2 0 ⇒ partes iguales con aviso", () => {
    const g: GmlLamina[] = ["Ga", "Gb"].map((x) => ({ gml_id: x, rol: "propio", destino_gml_id: null, mundo_id: "M", activo: true }));
    const r = repartirEntreGml({ total: 11, anioEnCurso: false, gml: g, pesos: { Ga: 0, Gb: 0 }, vigentePorGml: new Map(), vendidoPorGml: new Map() });
    expect(r.redistribuidos).toBe(true);
    expect((r.porGml.get("Ga") ?? 0) + (r.porGml.get("Gb") ?? 0)).toBe(11);
  });
  it("L6 con dos mundos sin resolver ⇒ lamina_por_resolver", () => {
    expect(planLamina(entradaF({ mundosMezclados: true })).rechazo).toBe("lamina_por_resolver");
  });
});

describe("§5.7 paso 3 · mix y piso", () => {
  it("sin filas y total > 0 ⇒ sin_filas", () => {
    expect(repartirPorMix(10, { a: 100 }, []).rechazo).toBe("sin_filas");
    expect(repartirAnioEnCurso(10, []).rechazo).toBe("sin_filas");
  });
  it("ninguna agrupación con mix > 0 tiene fila ⇒ por lo vigente con aviso", () => {
    const r = repartirPorMix(100, { a: 100 }, [reg({ id: "x", anio: Y + 1, agrupacion_marca_id: "b", vigente: 30 }), reg({ id: "z", anio: Y + 1, agrupacion_marca_id: "c", vigente: 10 })]);
    expect(r.aviso).toBe("mix_sin_filas_validas");
    expect([r.cifras.get("x"), r.cifras.get("z")]).toEqual([75, 25]);
  });
});

describe("tandas, estado de escritura, nota y códigos MD", () => {
  it("tandas de ≤ 300 sin partir un GML; un GML grande va solo; más de 2 000 excede", () => {
    const t = armarTandas([
      { lamina_id: "L", gml_id: "a", registros: 200 },
      { lamina_id: "L", gml_id: "b", registros: 150 },
      { lamina_id: "L", gml_id: "c", registros: 450 },
      { lamina_id: "L", gml_id: "d", registros: 100 },
    ]);
    expect(t.tandas.map((x) => x.unidades.map((u) => u.gml_id))).toEqual([["a"], ["b"], ["c"], ["d"]]);
    expect(armarTandas([{ lamina_id: "L", gml_id: "a", registros: 120 }, { lamina_id: "L", gml_id: "b", registros: 150 }]).tandas).toHaveLength(1);
    expect(armarTandas([{ lamina_id: "L", gml_id: "a", registros: 2001 }]).excede?.gml_id).toBe("a");
  });
  it("estado: escrita, adoptada, escrita otra versión, y un lote deshecho no cuenta", () => {
    const l = (lote: string, dec: string, resultado: string, at: string) => ({ lote_id: lote, lamina_id: "L1", decision_lamina_id: dec, resultado, created_at: at });
    expect(estadoEscrituraDe([l("a", "v1", "escrita", "1")], new Set(), "v1").estado).toBe("escrita");
    expect(estadoEscrituraDe([l("a", "v1", "adoptada", "1")], new Set(), "v1").estado).toBe("adoptada");
    expect(estadoEscrituraDe([l("a", "v1", "escrita", "1")], new Set(), "v2").estado).toBe("escrita_otra_version");
    expect(estadoEscrituraDe([l("a", "v1", "escrita", "1")], new Set(["a"]), "v1").estado).toBe("sin_escribir");
    expect(estadoEscrituraDe([l("a", "v1", "omitida_manual_ajeno", "1")], new Set(), "v1").estado).toBe("sin_escribir");
  });
  it("nota con el prefijo que reconoce la copia (I9) y con tope", () => {
    expect(notaMesa({ anioSiguiente: 2027, titulo: "L1", aprobadaPor: "A", aprobadaEl: "02/12/2026", escritaPor: "B" })).toMatch(/^Mesa de decisión 2027 · L1/);
    expect(notaMesa({ anioSiguiente: 2027, titulo: "x".repeat(400), aprobadaPor: "A", aprobadaEl: "f", escritaPor: "B" }).length).toBeLessThanOrEqual(300);
  });
  it("MD001 a MD012 y los de concurrencia se traducen; MD009 depende del rol; MD007 en adopción es no_adoptable", () => {
    expect(traducirCodigoMesa("MD001", "proyeccion_cerrada", { rol: "planner" })).toMatchObject({ status: 409, codigo: "proyeccion_no_editable" });
    expect(traducirCodigoMesa("MD001", "proyeccion_no_encontrada", { rol: "planner" })).toMatchObject({ status: 404 });
    expect(traducirCodigoMesa("MD003", "datos_cambiaron", { rol: "planner" })?.codigo).toBe("datos_cambiaron");
    expect(traducirCodigoMesa("MD006", "filas_cambiaron: g", { rol: "planner" })?.codigo).toBe("filas_cambiaron");
    expect(traducirCodigoMesa("MD007", "cambio_concurrente: x", { rol: "planner" })?.codigo).toBe("cambio_concurrente");
    expect(traducirCodigoMesa("MD007", "cambio_concurrente: x", { rol: "planner", adopcion: true })?.codigo).toBe("no_adoptable");
    expect(traducirCodigoMesa("MD009", "manual_ajeno_sin_confirmar: L1", { rol: "planner" })).toMatchObject({ status: 403, codigo: "manual_ajeno_requiere_admin" });
    expect(traducirCodigoMesa("MD009", "manual_ajeno_sin_confirmar: L1", { rol: "admin" })).toMatchObject({ status: 409, codigo: "manual_ajeno_sin_confirmar" });
    for (const c of ["MD010", "MD011", "MD012"]) expect(traducirCodigoMesa(c, "x", { rol: "admin" })?.status).toBe(500);
    for (const c of ["40P01", "55P03", "57014"]) expect(traducirCodigoMesa(c, "x", { rol: "admin" })?.codigo).toBe("conflicto_reintentar");
    expect(traducirCodigoMesa("23505", "x", { rol: "admin" })?.codigo).toBe("conflicto_reintentar");
    expect(traducirCodigoMesa("22P02", "x", { rol: "admin" })).toBeNull();
  });
});
