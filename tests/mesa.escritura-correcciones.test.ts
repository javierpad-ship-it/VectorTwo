import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { bloquesDistintos, claseLamina, planLamina, registrosSinDecidir, traducirCodigoMesa, type GmlLamina, type RegistroEscritura } from "@/lib/mesa/escritura";
import { escribirSchema, adoptarSchema, deshacerSchema } from "@/lib/mesa/esquemas";
import type { BloquesEscritura, FotoDecision } from "@/lib/mesa/tipos-api";

/**
 * 07j E2, correcciones tras QA y seguridad (cifras inventadas): [D7] con apertura ajustada (R37 y R22), `bloques_distintos`, adoptable solo con
 * registros decididos (§5.9), esquemas de escribir, adoptar y deshacer, y que cada URL que llama la pantalla tiene su ruta (§3.2).
 */

const Y = 2026;
const bloques: BloquesEscritura = { anio: Y, base_cierre: ["T1", "T2"], nuevas_cierre: [], base_siguiente: ["T1", "T2"], aperturas_siguiente: ["T5"] };
const G1: GmlLamina[] = [{ gml_id: "G1", rol: "propio", destino_gml_id: null, mundo_id: "M", activo: true }];
let n = 0;
const reg = (id: string, anio: number, tienda: string | null, vigente: number, ag = "ag-a", extra: Partial<RegistroEscritura> = {}): RegistroEscritura => ({
  id,
  fila_id: `f-${id}`,
  clave: `${tienda ?? ""}|G1||${ag}`,
  gml_id: "G1",
  agrupacion_marca_id: ag,
  tienda_id: tienda,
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
const foto = (extra: Partial<FotoDecision> = {}): FotoDecision => ({
  vector: { cierre: { T1: 600, T2: 400 }, siguiente: { T1: 600, T2: 400, T5: 300 } },
  pesos_gml: null,
  pesos_origen: null,
  mix_efectivo: { "ag-a": 100 },
  mix_origen: "mesa",
  mix_normalizado: false,
  mix_por_gml: null,
  eqmix_efectivo: null,
  fuentes_vistas: { cierre: { claudio: null, vector2: 1000, luis: null }, siguiente: { claudio: null, vector2: 1000, luis: null }, aperturas: { T5: 300 } },
  k_prima: "2026-11",
  huella_corrida: "h",
  ...extra,
});

describe("[D7] con una apertura ajustada (R37, R22)", () => {
  const registros = [reg("y", Y, null, 1000), reg("s", Y + 1, null, 1000), reg("t5", Y + 1, "T5", 300)];
  const plan = planLamina({
    lamina_id: "L1",
    bloques,
    gml: G1,
    mundosMezclados: false,
    aprobacion: {
      id: "d1",
      version: 1,
      d_cierre: { fuente: "vector2", valor: 1000 },
      d_siguiente: { fuente: "vector2", tiendas: 1000, aperturas: 360, valor: 1360 },
      tiendas: { cierre: {}, siguiente: { T5: 360 } },
      mix: {},
    },
    foto: foto({ vector: { cierre: { T1: 600, T2: 400 }, siguiente: { T1: 600, T2: 400, T5: 360 } } }),
    registros,
  });
  it("los años sin cambios no se tocan, pero el bloque de la apertura ajustada SÍ se escribe con lo aprobado", () => {
    expect(plan.rechazo).toBeNull();
    expect(plan.anios_sin_escribir).toEqual([Y, Y + 1]);
    const t5 = plan.bloques.find((b) => b.clave === `${Y + 1}:T5`);
    expect(t5).toMatchObject({ escribe: true, total: 360, antes: 300, despues: 360 });
    expect(plan.bloques.find((b) => b.clave === `${Y + 1}:base`)?.escribe).toBe(false);
    expect(plan.objetivos.get("t5")).toBe(360);
    expect(plan.objetivos.has("s")).toBe(false);
  });
  it("R22: Σ de lo escrito en las aperturas = d_siguiente.aperturas, y la lámina no sale «sin cambios»", () => {
    const sumaT5 = [...plan.objetivos].filter(([id]) => id === "t5").reduce((s, [, v]) => s + v, 0);
    expect(sumaT5).toBe(360);
    expect(claseLamina({ plan, distintas: 1, escritaCon: null, vigenteId: "1" })).toBe("nueva");
  });
});

describe("bloques_distintos", () => {
  const tiendasMesa = { cierre: ["T1", "T2"], siguiente: ["T1", "T2"], aperturas: ["T5"] };
  it("iguales: no rechaza", () => {
    expect(bloquesDistintos({ foto: foto(), bloques, tiendasMesa, proyeccion: null })).toBe(false);
  });
  it("la foto trae una tienda con cifra que hoy no es de la mesa (T9) ⇒ rechaza", () => {
    expect(bloquesDistintos({ foto: foto({ vector: { cierre: { T1: 600, T2: 400 }, siguiente: { T1: 600, T2: 400, T9: 50 } } }), bloques, tiendasMesa, proyeccion: null })).toBe(true);
  });
  it("una tienda de los bloques de hoy no está en la foto ⇒ rechaza", () => {
    expect(bloquesDistintos({ foto: foto({ vector: { cierre: { T1: 600 }, siguiente: { T1: 600, T2: 400 } } }), bloques, tiendasMesa, proyeccion: null })).toBe(true);
  });
  it("la proyección tiene otras aperturas que la mesa ⇒ rechaza; con las mismas, no", () => {
    const mismas = [{ tienda_id: "T1" }, { tienda_id: "T2" }];
    expect(bloquesDistintos({ foto: foto(), bloques, tiendasMesa, proyeccion: { Y: { mismas, nuevas: [] }, Y1: { mismas, nuevas: [{ tienda_id: "T5", subbloque: "aperturas" }] } } })).toBe(false);
    expect(bloquesDistintos({ foto: foto(), bloques, tiendasMesa, proyeccion: { Y: { mismas, nuevas: [] }, Y1: { mismas, nuevas: [{ tienda_id: "T6", subbloque: "aperturas" }] } } })).toBe(true);
  });
});

describe("§5.9 · adoptable solo con lo decidido a mano", () => {
  const plan = { rechazo: null, bloques: [{ clave: "2027:base", anio: 2027, tienda_id: null, apertura: false, total: 10, antes: 10, despues: 10, escribe: true }] };
  it("0 filas distintas pero registros sin decidir ⇒ nueva (no adoptable)", () => {
    const regs = [reg("a", Y + 1, null, 10)];
    const objetivos = new Map([["a", 10]]);
    expect(registrosSinDecidir(regs, objetivos)).toBe(1);
    expect(claseLamina({ plan, distintas: 0, escritaCon: null, vigenteId: "1", sinDecidir: 1 })).toBe("nueva");
    expect(claseLamina({ plan, distintas: 0, escritaCon: null, vigenteId: "1", sinDecidir: 0 })).toBe("adoptable");
    expect(registrosSinDecidir([reg("b", Y + 1, null, 10, "ag-a", { decidido: 10, origen: "manual" })], new Map([["b", 10]]))).toBe(0);
  });
});

describe("esquemas de escribir, adoptar y deshacer", () => {
  const U = (i: number) => `00000000-0000-4000-8000-00000000000${i}`;
  const h = "a".repeat(64);
  const base = { confirmacion_id: U(1), lote_id: U(2), proyeccion_id: U(3), huella_simulacion: h, gml_ids: [U(4)], huellas: [{ lamina_id: "polos", gml_id: U(4), huella: h }], confirmo: true, nota: null };
  it("escribir exige huellas por GML y no admite láminas repetidas", () => {
    expect(escribirSchema.safeParse({ ...base, laminas: [{ lamina_id: "polos", decision_id: U(5), sobrescribir_manual: "no" }] }).success).toBe(true);
    const { huellas: _h, ...sinHuellas } = base;
    void _h;
    expect(escribirSchema.safeParse({ ...sinHuellas, laminas: [{ lamina_id: "polos", decision_id: U(5), sobrescribir_manual: "no" }] }).success).toBe(false);
    const dup = { lamina_id: "polos", decision_id: U(5), sobrescribir_manual: "no" };
    expect(escribirSchema.safeParse({ ...base, laminas: [dup, dup] }).success).toBe(false);
  });
  it("adoptar no admite láminas repetidas (antes daba 500 en la base)", () => {
    const l = { lamina_id: "polos", decision_id: U(5) };
    expect(adoptarSchema.safeParse({ confirmacion_id: U(1), lote_id: U(2), proyeccion_id: U(3), huella_simulacion: h, laminas: [l, l] }).success).toBe(false);
  });
  it("deshacer: lote nuevo, confirmación y simular", () => {
    expect(deshacerSchema.safeParse({ lote_id: U(1), confirmacion_id: U(2), simular: false }).success).toBe(true);
    expect(deshacerSchema.safeParse({ lote_id: U(1), confirmacion_id: U(2) }).success).toBe(false);
  });
  it("un 23505 de la escritura es «vuelve a intentarlo», no un 500", () => {
    expect(traducirCodigoMesa("23505", "duplicate key", { rol: "planner" })).toMatchObject({ status: 409, codigo: "conflicto_reintentar" });
  });
});

describe("§3.2 · cada URL que llama la pantalla de escritura tiene su ruta", () => {
  const raiz = process.cwd();
  const vista = readFileSync(path.join(raiz, "src/app/(app)/planificacion/mesa/vista-escritura.ts"), "utf8");
  const rutas = [
    ["URL_SIMULAR", "escritura/simular"],
    ["URL_ESCRIBIR", "escritura"],
    ["URL_ADOPTAR", "escritura/adoptar"],
    ["urlEscrituras", "escrituras"],
    ["urlDeshacer", "lotes/[loteId]/deshacer"],
  ] as const;
  for (const [nombre, ruta] of rutas) {
    it(`${nombre} → src/app/api/mesa/${ruta}/route.ts con POST o GET y requirePlanner`, () => {
      expect(vista).toContain(nombre);
      const archivo = path.join(raiz, "src/app/api/mesa", ruta, "route.ts");
      expect(existsSync(archivo), archivo).toBe(true);
      const texto = readFileSync(archivo, "utf8");
      expect(texto).toMatch(/export async function (POST|GET)/);
      expect(texto).toMatch(/await requirePlanner\(\)/);
    });
  }
  it("las URL de la vista son las de esas rutas", () => {
    expect(vista).toMatch(/URL_ESCRIBIR = `\$\{RUTA_API_MESA\}\/escritura`/);
    expect(vista).toMatch(/\/lotes\/\$\{encodeURIComponent\(loteId\)\}\/deshacer/);
  });
});
