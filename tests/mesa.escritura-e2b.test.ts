import { describe, expect, it } from "vitest";
import {
  armarTandas,
  avisoLaminasSinEscribir,
  claseLamina,
  estadoEscrituraDe,
  laminasSinEscribir,
  MAX_GML_TANDA,
  MAX_LAMINAS_TANDA,
  planLamina,
  RESULTADO_ESCRITA_PARCIAL,
  type EntradaPlanLamina,
  type GmlLamina,
  type RegistroEscritura,
  type UnidadTanda,
} from "@/lib/mesa/escritura";
import { escribirSchema, simularEscrituraSchema, RESULTADOS_LAMINA_MESA } from "@/lib/mesa/esquemas";
import { esLineaB2 } from "@/lib/mesa/servicio-escribir";
import { vaALasTandas } from "@/lib/mesa/servicio-simular";
import { aAniosApi, decisionesLoteDeFilas, decisionesMesaDeFilas, type FilaConAnios } from "@/lib/proyeccion/persistencia";
import type { FilaModelo, RegistroModelo } from "@/lib/proyeccion/tipos";
import type { BloquesEscritura, FotoDecision } from "@/lib/mesa/tipos-api";

/**
 * 07j E2, segunda tanda de correcciones (cifras inventadas): [D7] con B2 (R22, R37), lámina con los dos años en [D7] (adoptable), topes de las
 * tandas, «Deriva» marcada, escrita a medias, `lamina_desactualizada`, aprobadas sin escribir (Inicio, Cerrar y Archivar) y `decision_mesa` de M7.
 */

const Y = 2026;
const bloques: BloquesEscritura = { anio: Y, base_cierre: ["T1", "T2"], nuevas_cierre: [], base_siguiente: ["T1", "T2"], aperturas_siguiente: [] };
const G1: GmlLamina[] = [{ gml_id: "G1", rol: "propio", destino_gml_id: null, mundo_id: "M", activo: true }];
let n = 0;
const reg = (id: string, anio: number, vigente: number, ag: string, extra: Partial<RegistroEscritura> = {}): RegistroEscritura => ({
  id,
  fila_id: `f-${id}`,
  clave: `|G1||${ag}`,
  gml_id: "G1",
  agrupacion_marca_id: ag,
  tienda_id: null,
  anio,
  vendido: 0,
  propuesto: vigente,
  decidido: null,
  vigente,
  origen: null,
  decision_lote_id: null,
  decision_ia_fila_id: null,
  decidido_por_id: null,
  decidido_por_nombre: null,
  decidido_at: null,
  nota: null,
  updated_at: `2026-11-01T08:00:00.00000${n++ % 10}+00:00`,
  ...extra,
});
const foto: FotoDecision = {
  vector: { cierre: { T1: 600, T2: 400 }, siguiente: { T1: 600, T2: 400 } },
  pesos_gml: null,
  pesos_origen: null,
  mix_efectivo: { a: 60, b: 40 },
  mix_origen: "mesa",
  mix_normalizado: false,
  mix_por_gml: null,
  eqmix_efectivo: null,
  fuentes_vistas: { cierre: { claudio: 1200, vector2: 1000, luis: null }, siguiente: { claudio: null, vector2: 1000, luis: null }, aperturas: {} },
  k_prima: "2026-11",
  huella_corrida: "h",
};
// Y+1: «a» sin decidir (600, sigue el propuesto) y «b» fijada a mano (400). Σ = 1 000 = lo aprobado con fuente Vector2.
const registros = (): RegistroEscritura[] => [
  reg("y-a", Y, 600, "a"),
  reg("y-b", Y, 400, "b"),
  reg("s-a", Y + 1, 600, "a"),
  reg("s-b", Y + 1, 400, "b", { decidido: 400, propuesto: 380, origen: "manual" }),
];
const entrada = (extra: Partial<EntradaPlanLamina> = {}): EntradaPlanLamina => ({
  lamina_id: "L1",
  bloques,
  gml: G1,
  mundosMezclados: false,
  aprobacion: {
    id: "dec-v1",
    version: 1,
    d_cierre: { fuente: "claudio", valor: 1200 },
    d_siguiente: { fuente: "vector2", tiendas: 1000, aperturas: 0, valor: 1000 },
    tiendas: { cierre: {}, siguiente: {} },
    mix: {},
  },
  foto,
  registros: registros(),
  ...extra,
});

describe("[D7] con B2 (R22, R37): escribir Y no mueve el vigente de un Y+1 que [D7] no escribe", () => {
  const p = planLamina(entrada());
  it("Y se escribe (1 200) y la base de Y+1 se fija en su vigente: el registro sin decidir recibe su vigente de hoy (600) como decidido", () => {
    expect(p.rechazo).toBeNull();
    expect(p.objetivos.get("y-a")! + p.objetivos.get("y-b")!).toBe(1200);
    expect(p.objetivos.get("s-a")).toBe(600);
    // El fijado a mano no se toca (B2 conserva su decidido).
    expect(p.objetivos.has("s-b")).toBe(false);
  });
  it("el bloque de Y+1 sale «fija_vigente» (escribe, sin cambiar la cifra) y Y+1 ya no está en anios_sin_escribir", () => {
    const b = p.bloques.find((x) => x.clave === `${Y + 1}:base`);
    expect(b).toMatchObject({ escribe: true, fija_vigente: true, antes: 1000, despues: 1000, total: 1000 });
    expect(p.anios_sin_escribir).toEqual([]);
  });
  it("R22: Σ vigente de la base de Y+1 tras escribir = d_siguiente.tiendas; la lámina nunca escrita es nueva (no adoptable)", () => {
    const tras = registros().map((r) => (p.objetivos.has(r.id) ? { ...r, decidido: p.objetivos.get(r.id)!, vigente: p.objetivos.get(r.id)!, origen: "manual" } : r));
    expect(tras.filter((r) => r.anio === Y + 1).reduce((s, r) => s + r.vigente, 0)).toBe(1000);
    expect(claseLamina({ plan: p, distintas: 0, escritaCon: null, vigenteId: "dec-v1", sinDecidir: 1 })).toBe("nueva");
    // Punto fijo: con todo escrito, volver a planificar no pide nada nuevo en Y+1 (ningún registro sin decidir) ni rechaza con vector2_cambio.
    const otra = planLamina(entrada({ registros: tras }));
    expect(otra.rechazo).toBeNull();
    expect(otra.objetivos.has("s-a")).toBe(false);
    expect(otra.anios_sin_escribir).toEqual([Y + 1]);
  });
  it("si todos los registros de Y+1 ya están decididos, no hace falta fijar: Y+1 sigue sin escribir", () => {
    const decididos = registros().map((r) => (r.id === "s-a" ? { ...r, decidido: 600, origen: "manual" } : r));
    const q = planLamina(entrada({ registros: decididos }));
    expect(q.anios_sin_escribir).toEqual([Y + 1]);
    expect(q.bloques.find((x) => x.clave === `${Y + 1}:base`)).toMatchObject({ escribe: false, fija_vigente: false });
  });
});

describe("lámina con los dos años en [D7]: se adopta para que conste escrita", () => {
  it("nunca escrita ⇒ adoptable (antes salía «sin cambios» y el contador no bajaba); ningún objetivo", () => {
    const p = planLamina(entrada({ aprobacion: { ...entrada().aprobacion, d_cierre: { fuente: "vector2", valor: 1000 } } }));
    expect(p.anios_sin_escribir).toEqual([Y, Y + 1]);
    expect(p.objetivos.size).toBe(0);
    expect(claseLamina({ plan: p, distintas: 0, escritaCon: null, vigenteId: "dec-v1", sinDecidir: 0 })).toBe("adoptable");
  });
});

describe("lamina_desactualizada (E3, E1c): la composición de hoy no es la de la aprobación", () => {
  it("con un GML de más o de menos se rechaza; con los mismos (otro orden, repetidos) no", () => {
    expect(planLamina(entrada({ composicionAprobada: ["G1", "G2"] })).rechazo).toBe("lamina_desactualizada");
    expect(planLamina(entrada({ composicionAprobada: [] })).rechazo).toBe("lamina_desactualizada");
    expect(planLamina(entrada({ composicionAprobada: ["G1", "G1"] })).rechazo).toBeNull();
    expect(planLamina(entrada({ composicionAprobada: ["G1", "G2"] })).objetivos.size).toBe(0);
  });
});

describe("tandas: también los topes del esquema (≤ 60 láminas, ≤ 200 GML)", () => {
  it("70 láminas de 1 GML y 3 registros ⇒ ninguna tanda pasa de 60 láminas, y cada tanda pasa escribirSchema", () => {
    const u: UnidadTanda[] = Array.from({ length: 70 }, (_, i) => ({ lamina_id: `l${String(i).padStart(3, "0")}`, gml_id: `g${i}`, registros: 3 }));
    const t = armarTandas(u);
    expect(t.tandas.length).toBe(2);
    for (const x of t.tandas) expect(new Set(x.unidades.map((y) => y.lamina_id)).size).toBeLessThanOrEqual(MAX_LAMINAS_TANDA);
    expect(t.tandas.flatMap((x) => x.unidades)).toHaveLength(70);
  });
  it("250 GML de una lámina con 1 registro ⇒ ninguna tanda pasa de 200 GML", () => {
    const u: UnidadTanda[] = Array.from({ length: 250 }, (_, i) => ({ lamina_id: "otras", gml_id: `g${String(i).padStart(3, "0")}`, registros: 1 }));
    const t = armarTandas(u);
    expect(t.tandas.map((x) => x.unidades.length)).toEqual([200, 50]);
  });
  it("los topes de armarTandas son los de escribirSchema (61 láminas o 201 GML no pasan)", () => {
    const uuid = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    const cuerpo = (laminas: number, gml: number) => ({
      confirmacion_id: uuid(1),
      lote_id: uuid(2),
      proyeccion_id: uuid(3),
      huella_simulacion: "a".repeat(64),
      laminas: Array.from({ length: laminas }, (_, i) => ({ lamina_id: `l-${i}`, decision_id: uuid(100 + i), sobrescribir_manual: "no" })),
      gml_ids: Array.from({ length: gml }, (_, i) => uuid(1000 + i)),
      huellas: [{ lamina_id: "l-0", gml_id: uuid(1000), huella: "b".repeat(64) }],
      confirmo: true,
      nota: null,
    });
    expect(escribirSchema.safeParse(cuerpo(MAX_LAMINAS_TANDA, MAX_GML_TANDA)).success).toBe(true);
    expect(escribirSchema.safeParse(cuerpo(MAX_LAMINAS_TANDA + 1, 1)).success).toBe(false);
    expect(escribirSchema.safeParse(cuerpo(1, MAX_GML_TANDA + 1)).success).toBe(false);
  });
});

describe("«Deriva» marcada y lámina escrita a medias", () => {
  it("incluir_deriva: por defecto vacío, sin repetidos; una lámina en Deriva va a las tandas solo si viene marcada y no está omitida por [D4]", () => {
    const base = { proyeccion_id: "00000000-0000-4000-8000-000000000001", laminas: "pendientes" as const };
    expect(simularEscrituraSchema.parse(base).incluir_deriva).toEqual([]);
    expect(simularEscrituraSchema.safeParse({ ...base, incluir_deriva: ["l1", "l1"] }).success).toBe(false);
    const marcadas = new Set(["l1"]);
    expect(vaALasTandas({ lamina_id: "l1", clase: "deriva", omitida_manual_ajeno: false }, marcadas)).toBe(true);
    expect(vaALasTandas({ lamina_id: "l2", clase: "deriva", omitida_manual_ajeno: false }, marcadas)).toBe(false);
    expect(vaALasTandas({ lamina_id: "l1", clase: "deriva", omitida_manual_ajeno: true }, marcadas)).toBe(false);
    expect(vaALasTandas({ lamina_id: "l3", clase: "nueva", omitida_manual_ajeno: false }, new Set())).toBe(true);
    expect(vaALasTandas({ lamina_id: "l3", clase: "sin_cambios", omitida_manual_ajeno: false }, marcadas)).toBe(false);
  });
  it("una línea escrita_parcial no cuenta como escrita: la lámina sigue sin escribir (o con la versión anterior), no en Deriva", () => {
    const parcial = { lote_id: "t1", lamina_id: "L", decision_lamina_id: "2", resultado: RESULTADO_ESCRITA_PARCIAL, created_at: "2026-12-02T10:00:00Z" };
    expect(estadoEscrituraDe([parcial], new Set(), "2").estado).toBe("sin_escribir");
    const vieja = { lote_id: "t0", lamina_id: "L", decision_lamina_id: "1", resultado: "escrita", created_at: "2026-12-01T10:00:00Z" };
    expect(estadoEscrituraDe([vieja, parcial], new Set(), "2").estado).toBe("escrita_otra_version");
    const completa = { ...parcial, lote_id: "t2", resultado: "escrita", created_at: "2026-12-02T10:01:00Z" };
    expect(estadoEscrituraDe([vieja, parcial, completa], new Set(), "2").estado).toBe("escrita");
    expect(RESULTADOS_LAMINA_MESA).toContain(RESULTADO_ESCRITA_PARCIAL);
  });
});

describe("deshacer: líneas B2", () => {
  it("una línea sin valor_esperado es la del Y+1 que B2 reescribió sin objetivo; la de un objetivo trae su cifra", () => {
    expect(esLineaB2({ valor_esperado: null })).toBe(true);
    expect(esLineaB2({ valor_esperado: 0 })).toBe(false);
  });
});

describe("aprobadas sin escribir (Inicio, Cerrar y Archivar de M7)", () => {
  const laminas = [
    { id: "a", titulo: "Polos", activo: true },
    { id: "b", titulo: "Casacas", activo: true },
    { id: "c", titulo: "Jeans", activo: true },
    { id: "d", titulo: "Inactiva", activo: false },
    { id: "e", titulo: "Pendiente", activo: true },
  ];
  it("cuenta las activas con aprobación vigente sin escribir o escritas con otra versión; no las escritas, adoptadas ni sin aprobar", () => {
    const r = laminasSinEscribir({
      laminas,
      aprobadas: new Set(["a", "b", "c", "d"]),
      escrituras: new Map([
        ["a", "escrita"],
        ["b", "escrita_otra_version"],
      ]),
    });
    expect(r).toEqual([
      { lamina_id: "b", titulo: "Casacas", estado_escritura: "escrita_otra_version" },
      { lamina_id: "c", titulo: "Jeans", estado_escritura: "sin_escribir" },
    ]);
  });
  it("aviso en castellano llano, singular y plural; sin pendientes no hay aviso", () => {
    expect(avisoLaminasSinEscribir(0)).toBeNull();
    expect(avisoLaminasSinEscribir(1)).toBe("1 lámina aprobada en la mesa de decisión no está escrita en esta proyección.");
    expect(avisoLaminasSinEscribir(3)).toBe("3 láminas aprobadas en la mesa de decisión no están escritas en esta proyección.");
  });
});

describe("Por línea: decision_mesa (Badge «Mesa · lámina»)", () => {
  const anio = (id: string, a: number, lote: string | null) => ({ id, fila_id: "f1", anio: a, decision_lote_id: lote }) as unknown as FilaConAnios["proyeccion_fila_anios"][number];
  const fila = { id: "f1", proyeccion_fila_anios: [anio("r26", 2026, "lm"), anio("r27", 2027, "lb")] } as unknown as FilaConAnios;
  const lotes = new Map([
    ["lm", { id: "lm", tipo: "mesa", created_at: "2026-12-02T10:00:00Z", usuario_nombre: "Ana" }],
    ["lb", { id: "lb", tipo: "aprobar", created_at: "2026-12-01T10:00:00Z", usuario_nombre: "Beto" }],
  ]);
  const lineas = new Map([
    ["lm#f1#2026", { fuente: "mesa", decision_lamina_id: "dec-1" }],
    ["lb#f1#2027", { fuente: "ia", decision_lamina_id: null }],
  ]);
  it("pide la lámina solo de las decisiones de la mesa y arma decision_mesa (no decision_lote) para su registro", () => {
    expect(decisionesMesaDeFilas([fila], lotes, lineas)).toEqual(["dec-1"]);
    const m = decisionesLoteDeFilas([fila], lotes, lineas, new Map([["dec-1", { lamina_id: "lam-polos", titulo: "Polos básicos", version: 3 }]]));
    expect(m.get("r26")).toEqual({ lote_id: "lm", created_at: "2026-12-02T10:00:00Z", usuario_nombre: "Ana", lamina_id: "lam-polos", lamina_titulo: "Polos básicos", version: 3 });
    expect(m.get("r27")).toMatchObject({ lote_id: "lb", tipo: "aprobar", fuente: "ia" });
    const registro = (id: string, a: number) => ({ id, anio: a }) as unknown as RegistroModelo;
    const modelo = { tienda_id: "t", registros: [registro("r26", 2026), registro("r27", 2027)], historico: null } as unknown as FilaModelo;
    const api = aAniosApi(modelo, 2026, undefined, undefined, m);
    expect(api[0]).toMatchObject({ decision_lote: null, decision_mesa: { lamina_id: "lam-polos", lamina_titulo: "Polos básicos" } });
    expect(api[1]).toMatchObject({ decision_lote: { tipo: "aprobar" }, decision_mesa: null });
  });
});
