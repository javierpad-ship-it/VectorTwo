import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  anioDeClaves,
  clasificarCodigos,
  claveTexto,
  duplicadas,
  esDatosJson,
  malClasificadoD9,
  MAL_CLASIFICADOS_D9,
  repartoImportado,
  resolverDecision,
  normalizarArchivoDecisiones,
  eqmixImportado,
  gruposDeEqmix,
  mixImportado,
  notaDecisionImportada,
  planImportacion,
  planImportacionVacio,
  usuariosDelArchivo,
  validarDocumento,
  valoresImportados,
  type DecisionPrototipo,
  type GmlResolver,
  type TiendasImportar,
} from "@/lib/mesa/importar-decisiones";
import { decisionPrototipo, importarDecisionesSchema } from "@/lib/mesa/esquemas";
import { fotoDe, repartidasAlImportar } from "@/lib/mesa/decisiones";

/**
 * E1c · importación SOLO de decisiones (ficha «Láminas desde Vector2», §5.2): reglas puras R44 (resolución sin el id), R45 y R46 (reparto exacto y
 * piso del cierre), R49 (sin datos.json), R61 ([D9]) y el año por las claves (R-I10). Cifras y maestros inventados.
 */

const GEN = [
  { id: "g-h", codigo: "H", nombre: "HOMBRE" },
  { id: "g-m", codigo: "M", nombre: "MUJER" },
  { id: "g-ninas", codigo: "NINAS", nombre: "NIÑAS" },
  { id: "g-otros", codigo: "OTROS", nombre: "OTROS" },
];
const MUN = [
  { id: "m-u", codigo: "URBANO", nombre: "URBANO", activo: true },
  { id: "m-ri", codigo: "RI", nombre: "ROPA INTERIOR", activo: true },
  { id: "m-c", codigo: "CASUAL", nombre: "CASUAL", activo: true },
];
const gml = (gml_id: string, genero_id: string, mundo_id: string, linea: string, activo = true): GmlResolver => ({ gml_id, genero_id, mundo_id, linea: { codigo: linea, nombre: linea }, nombre: `${mundo_id} · ${linea}`, activo });
const GML: GmlResolver[] = [
  gml("h-u-polos", "g-h", "m-u", "POLOS"),
  gml("h-u-jean", "g-h", "m-u", "JEAN"),
  gml("h-u-casaca", "g-h", "m-u", "CASACAS"),
  gml("h-u-casaca-b", "g-h", "m-u", "CASACA"),
  gml("h-u-viejo", "g-h", "m-u", "CHALECOS", false),
  gml("m-ri-pij", "g-m", "m-ri", "PIJAMAS"),
  gml("m-u-pij", "g-m", "m-u", "PIJAMAS"),
  gml("m-u-polos", "g-m", "m-u", "POLOS"),
  gml("m-c-polos", "g-m", "m-c", "POLOS"),
  gml("n-u-polos", "g-ninas", "m-u", "POLOS"),
];
const M = { generos: GEN, mundos: MUN, gml: GML };

describe("claveTexto y año del archivo (R-I1, R-I10)", () => {
  it("normaliza acentos, Ñ, mayúsculas y signos", () => {
    expect(claveTexto("Pólos")).toBe("POLOS");
    expect(claveTexto("  niñas · urbano ")).toBe("NINAS URBANO");
    expect(claveTexto("Jean-denim/2")).toBe("JEAN DENIM 2");
  });
  it("el año sale de las claves por patrón, no de años fijos", () => {
    // El `d{aa+1}` trae `tiendas` y `benavides`; el `d{aa}`, `src` y `val`.
    expect(anioDeClaves([{ d26: { src: "claudio", val: 10 }, d27: { src: "claudio", tiendas: 9, benavides: 1, val: 10 } }, { tiendas: { c26: {}, p27: {} } }])).toEqual({ anio: 2026 });
    expect(anioDeClaves([{ d31: {}, d32: { tiendas: 1, benavides: 0 } }])).toEqual({ anio: 2031 });
    expect(anioDeClaves([{ d27: { tiendas: 1, benavides: 0 } }])).toEqual({ anio: 2026 });
    expect(anioDeClaves([{ d26: {}, d27: {} }])).toMatchObject({ error: "anios_distintos" });
    expect(anioDeClaves([{ nota: "x" }])).toMatchObject({ error: "sin_anio" });
    expect(anioDeClaves([{ d26: {} }, { d28: {} }])).toMatchObject({ error: "anios_distintos" });
  });
});

describe("R44 · resolución por (gen, mundo, título), nunca por el id", () => {
  it("exacta, sin acentos ni mayúsculas; cambiar el id del archivo no cambia el destino (el id no entra)", () => {
    expect(resolverDecision({ gen: "HOMBRE", mundo: "URBANO", titulo: "Pólos" }, M)).toMatchObject({ tipo: "ok", gml_id: "h-u-polos", resolucion: "exacta" });
    expect(resolverDecision({ gen: "MUJER", mundo: "Ropa interior", titulo: "pijamas" }, M)).toMatchObject({ tipo: "ok", gml_id: "m-ri-pij" });
  });
  it("«Niñas · URBANO» con INFANTIL → subgénero NINAS", () => {
    expect(resolverDecision({ gen: "INFANTIL", mundo: "Niñas · URBANO", titulo: "POLOS" }, M)).toMatchObject({ tipo: "ok", gml_id: "n-u-polos", genero_id: "g-ninas" });
    expect(resolverDecision({ gen: "INFANTIL", mundo: "URBANO", titulo: "POLOS" }, M)).toMatchObject({ tipo: "huerfana", motivo: "genero_desconocido" });
  });
  it("plural «JEANS» ↔ «JEAN» resuelve como plural (verificar)", () => {
    expect(resolverDecision({ gen: "HOMBRE", mundo: "URBANO", titulo: "JEANS" }, M)).toMatchObject({ tipo: "ok", gml_id: "h-u-jean", resolucion: "plural" });
  });
  it("dos candidatos → varios_candidatos con los dos", () => {
    const amb = resolverDecision({ gen: "HOMBRE", mundo: "URBANO", titulo: "CASACAS" }, { ...M, gml: [gml("a", "g-h", "m-u", "CASACAS"), gml("b", "g-h", "m-u", "CASACAS")] });
    expect(amb).toMatchObject({ tipo: "huerfana", motivo: "varios_candidatos" });
    if (amb.tipo === "huerfana") expect(amb.candidatos.map((c) => c.gml_id).sort()).toEqual(["a", "b"]);
  });
  it("mundo con «+» → mundo_compuesto sin candidatos; otros motivos", () => {
    expect(resolverDecision({ gen: "MUJER", mundo: "CASUAL + FORMAL + URBANO", titulo: "CHALECOS" }, M)).toEqual({ tipo: "huerfana", motivo: "mundo_compuesto", candidatos: [] });
    expect(resolverDecision({ gen: "HOMBRE", mundo: "URBANO" }, M)).toMatchObject({ motivo: "sin_titulo" });
    expect(resolverDecision({ gen: "OTROS", mundo: "URBANO", titulo: "X" }, M)).toMatchObject({ motivo: "genero_fuera_de_mesa" });
    expect(resolverDecision({ gen: "HOMBRE", mundo: "MARTE", titulo: "POLOS" }, M)).toMatchObject({ motivo: "mundo_desconocido" });
    expect(resolverDecision({ gen: "HOMBRE", mundo: "URBANO", titulo: "Otras líneas menores" }, M)).toMatchObject({ motivo: "otras_sin_equivalente" });
    expect(resolverDecision({ gen: "HOMBRE", mundo: "URBANO", titulo: "CHALECOS" }, M)).toMatchObject({ motivo: "gml_inactivo" });
    const nf = resolverDecision({ gen: "HOMBRE", mundo: "URBANO", titulo: "BUZOS" }, M);
    expect(nf).toMatchObject({ motivo: "linea_no_encontrada" });
    if (nf.tipo === "huerfana") expect(nf.candidatos.map((c) => c.gml_id)).not.toContain("h-u-viejo");
  });
  it("dos decisiones al mismo GML: gana la más reciente", () => {
    expect([...duplicadas([{ id: "a", gml_id: "g", fecha: "2026-10-01T00:00:00Z" }, { id: "b", gml_id: "g", fecha: "2026-11-01T00:00:00Z" }, { id: "c", gml_id: "h", fecha: null }])]).toEqual(["a"]);
  });
});

describe("R61 · [D9] mal clasificado explícito", () => {
  it("pijamas RI de Mujer trae el GML urbano de pijamas; una línea en dos mundos fuera de la lista no", () => {
    expect(MAL_CLASIFICADOS_D9).toHaveLength(1);
    expect(malClasificadoD9("m-ri-pij", M)).toBe("m-u-pij");
    expect(malClasificadoD9("m-u-polos", M)).toBeNull();
    expect(malClasificadoD9("m-c-polos", M)).toBeNull();
    // Sin el GML urbano activo, no hay mal clasificado.
    expect(malClasificadoD9("m-ri-pij", { ...M, gml: GML.map((g) => (g.gml_id === "m-u-pij" ? { ...g, activo: false } : g)) })).toBeNull();
  });
});

describe("R45 / R46 · reparto de las tiendas no ajustadas", () => {
  const T = ["T1", "T2", "T3", "T4"];
  const C = new Map([["T1", 100], ["T2", 300], ["T3", 0], ["T4", 600]]);
  it("Y+1: Σ = aprobado, ajustadas exactas, repartidas a ±1 de su cuota, enteros ≥ 0 y deterministas", () => {
    const r = repartoImportado({ tiendas: T, ajustes: { T2: 500 }, total: 1500, claudio: C });
    expect(r.vector.T2).toBe(500);
    expect(Object.values(r.vector).reduce((s, x) => s + x, 0)).toBe(1500);
    // R = 1000 entre T1, T3, T4 por Claudio 100 : 0 : 600.
    expect(Math.abs(r.vector.T1 - 1000 / 7)).toBeLessThanOrEqual(1);
    expect(r.vector.T3).toBe(0);
    expect(Object.values(r.vector).every((x) => Number.isInteger(x) && x >= 0)).toBe(true);
    expect(repartoImportado({ tiendas: T, ajustes: { T2: 500 }, total: 1500, claudio: C })).toEqual(r);
    expect(r.metodo).toBe("claudio");
  });
  it("R = 0 → repartidas en 0 con aviso; ajustes que exceden → Claudio sin escalar con aviso", () => {
    const cero = repartoImportado({ tiendas: T, ajustes: { T1: 700, T2: 800 }, total: 1500, claudio: C });
    expect([cero.vector.T3, cero.vector.T4, cero.avisos]).toEqual([0, 0, ["repartidas_en_cero"]]);
    const exc = repartoImportado({ tiendas: T, ajustes: { T1: 2000 }, total: 1500, claudio: C });
    expect(exc.avisos).toContain("ajustes_exceden_total");
    expect(exc.vector.T4).toBe(600);
  });
  it("sin Claudio: venta de 12 meses y, si no hay, partes iguales (reparto_sin_claudio)", () => {
    const sin = new Map<string, number>();
    const v12 = repartoImportado({ tiendas: T, ajustes: {}, total: 100, claudio: sin, venta12: new Map([["T1", 1], ["T2", 3]]) });
    expect([v12.metodo, v12.vector.T1, v12.vector.T2, v12.avisos]).toEqual(["venta_12_meses", 25, 75, ["reparto_sin_claudio"]]);
    const iguales = repartoImportado({ tiendas: T, ajustes: {}, total: 100, claudio: sin });
    expect([iguales.metodo, Object.values(iguales.vector)]).toEqual(["partes_iguales", [25, 25, 25, 25]]);
  });
  it("R46 cierre: ninguna no ajustada bajo su vendido; aprobado menor que lo vendido → cada una en su vendido; ajustada bajo su vendido conserva el ajuste", () => {
    const piso = new Map([["T1", 80], ["T2", 50], ["T3", 10], ["T4", 400]]);
    const r = repartoImportado({ tiendas: T, ajustes: { T2: 40 }, total: 1000, claudio: C, piso });
    expect(r.vector.T2).toBe(40);
    expect(r.avisos).toContain("ajuste_menor_que_vendido");
    for (const t of ["T1", "T3", "T4"]) expect(r.vector[t]).toBeGreaterThanOrEqual(piso.get(t)!);
    expect(Object.values(r.vector).reduce((s, x) => s + x, 0)).toBe(1000);
    const bajo = repartoImportado({ tiendas: T, ajustes: {}, total: 300, claudio: C, piso });
    expect(bajo.avisos).toEqual(["cierre_menor_que_vendido"]);
    expect(bajo.vector).toEqual({ T1: 80, T2: 50, T3: 10, T4: 400 });
  });
  it("la apertura se reconoce antes que nada (nunca ajuste_tienda_fuera); cerradas fuera; códigos desconocidos", () => {
    const porCodigo = new Map([["B01", "T1"], ["B09", "T9"], ["B07", "T7"]]);
    const c = clasificarCodigos({ B01: 10, B09: 50, B07: 5, ZZ: 1 }, { porCodigo, bloque: new Set(["T1", "T9"]), aperturas: new Set(["T9"]) });
    expect(c).toEqual({ enBloque: { T1: 10 }, aperturas: { T9: 50 }, fuera: ["B07"], desconocidas: ["ZZ"] });
  });
});

describe("R49 · sin datos.json", () => {
  it("un archivo con lam, laminas o meta → error de datos.json", () => {
    for (const k of ["lam", "laminas", "meta"]) {
      expect(esDatosJson({ [k]: [] })).toBe(true);
      const r = normalizarArchivoDecisiones("datos.json", { [k]: [] });
      expect(r).toHaveLength(1);
      expect("error" in r[0].resultado && r[0].resultado.error).toContain("ya no se importa");
    }
    expect(esDatosJson({ "polos-casacas": { d26: {} } })).toBe(false);
  });
  it("ningún archivo de la mesa (lib y rutas) llama a importar_mesa_prototipo ni escribe plan_luis, mesa_valores_prototipo ni corridas prototipo", () => {
    const leerDir = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? leerDir(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
    const archivos = [...leerDir(join(process.cwd(), "src/lib/mesa")), ...leerDir(join(process.cwd(), "src/app/api/mesa"))];
    expect(archivos.length).toBeGreaterThan(20);
    for (const f of archivos) {
      const t = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
      expect(t, f).not.toMatch(/importarPrototipo|importar_mesa_prototipo|existeCorridaPrototipo|leerOrigenesDecisiones|normalizarPrototipo|resolverPrototipo|fotoDePrototipo/);
      // plan_luis y mesa_valores_prototipo solo se leen; ninguna escritura a corridas `prototipo`.
      expect(t, f).not.toMatch(/from\(\s*"(plan_luis|mesa_valores_prototipo|mesa_corridas)"\s*\)\s*\.(insert|update|upsert|delete)\b/);
      expect(t, f).not.toMatch(/\borigen:\s*"prototipo"/);
    }
    // El importador viejo ya no existe.
    expect(readdirSync(join(process.cwd(), "src/lib/mesa"))).not.toContain("importar.ts");
  });
});

// ─── Forma del documento y reglas del plan (R-I2, R-I4, R-I5, R-I7, R-I8, R-I10) ───

const doc = (o: Record<string, unknown>): DecisionPrototipo => {
  const r = decisionPrototipo.safeParse({ id: "h-x", gen: "HOMBRE", mundo: "URBANO", titulo: "POLOS", por: "javier", at: "2026-11-20T15:00:00Z", ...o });
  if (!r.success) throw new Error(JSON.stringify(r.error.issues));
  return r.data;
};
const APROB = { d26: { src: "claudio", val: 100 }, d27: { src: "claudio", tiendas: 90, benavides: 10, val: 100 } };
const TI: TiendasImportar = { porCodigo: new Map([["T1", "t1"], ["T2", "t2"], ["T3", "t3"], ["T5", "t5"], ["T8", "t8"]]), cierre: ["t1", "t2", "t3"], siguiente: ["t1", "t2", "t3"], aperturas: ["t5"] };
const AG = [
  { id: "am-mid", codigo: "MID", nombre: "Mid Value" },
  { id: "am-val", codigo: "VAL", nombre: "Valor" },
];

describe("decisionPrototipo: claves de año por patrón (R-I10)", () => {
  it("lee d{aa} como cierre y el d{aa+1} con tiendas y benavides como siguiente; c{aa}/p{aa+1} son los ajustes", () => {
    const d = doc({ ...APROB, tiendas: { c26: { T1: 5 }, p27: { T2: 7 } } });
    expect(d).toMatchObject({ aa: 26, cierre: { fuente: "claudio", valor: 100 }, siguiente: { fuente: "claudio", tiendas: 90, benavides: 10, valor: 100 }, ajustes: { cierre: { T1: 5 }, siguiente: { T2: 7 } } });
    expect(doc({ d31: { src: "luis", val: 1 }, d32: { src: "luis", tiendas: 1, benavides: 0, val: 1 } }).aa).toBe(31);
    expect(doc({ tiendas: { p27: { T1: 1 } } })).toMatchObject({ aa: 26, cierre: null, siguiente: null });
  });
  it("años que no son aa y aa+1 → incidencia con código archivo_no_admitido; clave desconocida → incidencia sin código", () => {
    const mal = decisionPrototipo.safeParse({ id: "h-x", d26: { src: "claudio", val: 1 }, tiendas: { p29: { T1: 1 } } });
    expect(mal.success).toBe(false);
    if (!mal.success) expect(mal.error.issues.some((i) => (i as { params?: { codigo?: string } }).params?.codigo === "archivo_no_admitido")).toBe(true);
    const raro = decisionPrototipo.safeParse({ id: "h-x", lam: [] });
    expect(raro.success).toBe(false);
    if (!raro.success) expect(raro.error.issues[0].message).toMatch(/clave que no existe \(lam\)/);
  });
  it("el cuerpo: asignaciones con exactamente un propio y sin GML repetidos; ≤ 400 decisiones", () => {
    const base = { simular: true, archivo: { nombre: "d.json", huella: "a".repeat(64) }, decisiones: [{ id: "h-x", ...APROB }], usuarios: [] };
    expect(importarDecisionesSchema.safeParse(base).success).toBe(true);
    const g = "00000000-0000-4000-8000-000000000001";
    const h = "00000000-0000-4000-8000-000000000002";
    expect(importarDecisionesSchema.safeParse({ ...base, asignaciones: [{ decision_id: "h-x", gmls: [{ gml_id: g, rol: "mal_clasificado" }] }] }).success).toBe(false);
    expect(importarDecisionesSchema.safeParse({ ...base, asignaciones: [{ decision_id: "h-x", gmls: [{ gml_id: g, rol: "propio" }, { gml_id: g, rol: "mal_clasificado" }] }] }).success).toBe(false);
    expect(importarDecisionesSchema.safeParse({ ...base, asignaciones: [{ decision_id: "h-x", gmls: [{ gml_id: g, rol: "propio" }, { gml_id: h, rol: "mal_clasificado" }] }] }).success).toBe(true);
    expect(importarDecisionesSchema.safeParse({ ...base, otra: 1 }).success).toBe(false);
  });
  it("el cuerpo: ids de decisión y de asignación únicos (los valores se guardan por id: uno repetido mezclaría dos láminas)", () => {
    const base = { simular: true, archivo: { nombre: "d.json", huella: "a".repeat(64) }, usuarios: [] };
    const rep = importarDecisionesSchema.safeParse({
      ...base,
      decisiones: [
        { id: "h-a", titulo: "POLOS", d26: { val: 100 }, d27: { tiendas: 90, benavides: 10, val: 100 } },
        { id: "h-a", titulo: "JEAN", d26: { val: 900 }, d27: { tiendas: 900, benavides: 0, val: 900 } },
      ],
    });
    expect(rep.success).toBe(false);
    if (!rep.success) expect(rep.error.issues.map((i) => i.message)).toContain("Hay dos decisiones con el id «h-a»: cada decisión va una sola vez.");
    const g = "00000000-0000-4000-8000-000000000001";
    const asig = importarDecisionesSchema.safeParse({
      ...base,
      decisiones: [{ id: "h-a", ...APROB }],
      asignaciones: [
        { decision_id: "h-a", gmls: null },
        { decision_id: "h-a", gmls: [{ gml_id: g, rol: "propio" }] },
      ],
    });
    expect(asig.success).toBe(false);
    if (!asig.success) expect(asig.error.issues.map((i) => i.message)).toContain("Hay dos asignaciones para la decisión «h-a»: cada decisión se asigna una sola vez.");
  });
});

describe("validarDocumento (R-I3, R-I4)", () => {
  it("aprobación con los dos años; solo ajustes con ajustado_por/ajustado_at; sin autor o sin fecha no se importa", () => {
    expect(validarDocumento(doc(APROB), TI, AG)).toMatchObject({ tipo: "aprobacion", autor: "javier", fecha_origen: "2026-11-20T15:00:00Z" });
    expect(validarDocumento(doc({ at: undefined, por: undefined, ajustado_por: "luisa", ajustado_at: "2026-11-22T10:00:00Z", tiendas: { p27: { T1: 3 } } }), TI, AG)).toMatchObject({ tipo: "ajustes", autor: "luisa", fecha_origen: "2026-11-22T10:00:00Z" });
    expect(validarDocumento(doc({ ...APROB, por: undefined }), TI, AG)).toEqual({ motivo: "sin_autor" });
    expect(validarDocumento(doc({ ...APROB, at: undefined }), TI, AG)).toEqual({ motivo: "decision_invalida" });
    // Solo ajustes vacío: nada que importar.
    expect(validarDocumento(doc({ tiendas: { p27: {} } }), TI, AG)).toEqual({ motivo: "decision_invalida" });
  });
  it("d27.val ≠ tiendas + benavides → decision_invalida; tienda desconocida; agrupación desconocida; tienda cerrada → aviso", () => {
    expect(validarDocumento(doc({ ...APROB, d27: { src: "claudio", tiendas: 90, benavides: 10, val: 99 } }), TI, AG)).toEqual({ motivo: "decision_invalida" });
    expect(validarDocumento(doc({ ...APROB, tiendas: { p27: { ZZ: 1 } } }), TI, AG)).toEqual({ motivo: "tienda_desconocida" });
    expect(validarDocumento(doc({ ...APROB, mix: { Lujo: 10 } }), TI, AG)).toEqual({ motivo: "agrupacion_desconocida" });
    const v = validarDocumento(doc({ ...APROB, tiendas: { c26: { T8: 4 } }, mix: { "mid value": 70, Valor: 50 } }), TI, AG);
    expect(v).toMatchObject({ mix: { "am-mid": 70, "am-val": 50 }, avisos: ["ajuste_tienda_fuera", "mix_normalizado"] });
  });
  it("la apertura ajustada en p27 se reconoce antes que nada; fuente luis, eqmix que no suma 100 y ajustada después avisan", () => {
    const v = validarDocumento(
      doc({ ...APROB, d26: { src: "luis", val: 100 }, tiendas: { p27: { T5: 10, T1: 3 } }, eqmix: { A: 50 }, ajustado_at: "2026-11-28T10:00:00Z", ajustado_por: "luisa" }),
      TI,
      AG
    );
    expect(v).toMatchObject({ ajustes: { cierre: {}, siguiente: { t1: 3 }, aperturas: { t5: 10 } }, avisos: ["ajustada_despues", "eqmix_por_definir", "fuente_luis"] });
  });
});

describe("planImportacion (R-I2, R-I6, R-I8)", () => {
  const GEN2 = [...GEN];
  const arbol = { generos: GEN2, mundos: MUN, gml: GML };
  const lamC = (id: string, genero_id: string, mundo_id: string | null, es_otras = false, activo = true) => ({ id, genero_id, mundo_id, titulo: id, es_otras, nota: null, activo, origen: "mesa" });
  const entrada = (o: Partial<Parameters<typeof planImportacion>[0]> = {}) =>
    planImportacion({
      anio: 2026,
      decisiones: [doc({ id: "a", ...APROB }), doc({ id: "b", gen: "MUJER", mundo: "ROPA INTERIOR", titulo: "PIJAMAS", ...APROB })],
      asignaciones: [],
      arbol,
      laminas: [lamC("h-otras", "g-h", null, true), lamC("m-otras", "g-m", null, true), lamC("m-ri-vieja", "g-m", "m-ri")],
      vinculos: [
        { id: "v1", lamina_id: "h-otras", gml_id: "h-u-polos" },
        { id: "v2", lamina_id: "m-otras", gml_id: "m-u-pij" },
      ],
      decisionesBase: [],
      tiendas: TI,
      agrupaciones: AG,
      ...o,
    });
  it("promueve desde la «Otras» sin versiones, crea la propia nueva con el [D9] premarcado y vacía las «Otras»", () => {
    const p = entrada();
    expect(p.decisiones.map((x) => [x.doc.id, x.lamina_id, x.lamina_nueva, x.gml_ids])).toEqual([
      ["a", "h-urbano-polos", true, ["h-u-polos"]],
      ["b", "m-ri-pijamas", true, ["m-ri-pij", "m-u-pij"]],
    ]);
    expect(p.decisiones[1].mal_vista).toEqual({ gml_id: "m-u-pij", premarcado: true });
    expect(p.movimientos).toEqual([
      { gml_id: "h-u-polos", vinculo_id: "v1", desde: "h-otras", hacia: "h-urbano-polos", rol: "propio", destino_gml_id: null },
      { gml_id: "m-ri-pij", vinculo_id: null, desde: null, hacia: "m-ri-pijamas", rol: "propio", destino_gml_id: null },
      { gml_id: "m-u-pij", vinculo_id: "v2", desde: "m-otras", hacia: "m-ri-pijamas", rol: "mal_clasificado", destino_gml_id: "m-ri-pij" },
    ]);
    expect(p.vaciables).toEqual(["h-otras", "m-otras"]);
    expect(p.crear.map((c) => c.id)).toEqual(["h-urbano-polos", "m-ri-pijamas"]);
    expect(p.crear.every((c) => c.nota.startsWith("Creada al importar la decisión del prototipo"))).toBe(true);
  });
  it("«Otras» con versiones en Y → huérfana; propia con importada → ya importada; propia con versiones de la mesa → con versiones posteriores", () => {
    const conVers = entrada({ decisionesBase: [{ lamina_id: "h-otras", anio: 2026, version: 1, tipo: "ajustes", origen: "mesa", fecha_origen: null }] });
    expect(conVers.huerfanas.map((h) => [h.id, h.motivo])).toEqual([["a", "gml_en_lamina_con_decisiones"]]);
    const vinculos = [{ id: "v1", lamina_id: "h-u-polos-l", gml_id: "h-u-polos" }];
    const laminas = [lamC("h-u-polos-l", "g-h", "m-u")];
    const imp = entrada({ decisiones: [doc({ id: "a", ...APROB })], laminas, vinculos, decisionesBase: [{ lamina_id: "h-u-polos-l", anio: 2026, version: 1, tipo: "aprobacion", origen: "mesa", fecha_origen: "2026-11-20T15:00:00Z" }] });
    expect([imp.ya_importadas, imp.decisiones.length, planImportacionVacio(imp)]).toEqual([["a"], 0, true]);
    const mesa = entrada({ decisiones: [doc({ id: "a", ...APROB })], laminas, vinculos, decisionesBase: [{ lamina_id: "h-u-polos-l", anio: 2026, version: 1, tipo: "ajustes", origen: "mesa", fecha_origen: null }] });
    expect(mesa.con_versiones_posteriores).toEqual(["a"]);
    // Una versión de un año cerrado no cuenta: la propia recibe la decisión.
    const viejo = entrada({ decisiones: [doc({ id: "a", ...APROB })], laminas, vinculos, decisionesBase: [{ lamina_id: "h-u-polos-l", anio: 2025, version: 1, tipo: "aprobacion", origen: "mesa", fecha_origen: null }] });
    expect(viejo.decisiones.map((x) => [x.lamina_id, x.lamina_nueva])).toEqual([["h-u-polos-l", false]]);
  });
  it("[D9] no movible (su lámina tiene versiones en Y) → desmarcado con aviso; asignado → destino_invalido; desmarcado por asignación → no se mueve", () => {
    const noMov = entrada({ decisionesBase: [{ lamina_id: "m-otras", anio: 2026, version: 1, tipo: "ajustes", origen: "mesa", fecha_origen: null }] });
    const b = noMov.decisiones.find((x) => x.doc.id === "b")!;
    expect([b.mal_vista, b.gml_ids, b.avisos]).toEqual([{ gml_id: "m-u-pij", premarcado: false }, ["m-ri-pij"], ["mal_clasificado_no_movible"]]);
    const asig = entrada({
      decisionesBase: [{ lamina_id: "m-otras", anio: 2026, version: 1, tipo: "ajustes", origen: "mesa", fecha_origen: null }],
      asignaciones: [{ decision_id: "b", gmls: [{ gml_id: "m-ri-pij", rol: "propio" }, { gml_id: "m-u-pij", rol: "mal_clasificado" }] }],
    });
    expect(asig.destino_invalido).toEqual({ decision_id: "b", gml_id: "m-u-pij", nombre: "m-u · PIJAMAS" });
    const des = entrada({ asignaciones: [{ decision_id: "b", gmls: [{ gml_id: "m-ri-pij", rol: "propio" }] }] });
    const bd = des.decisiones.find((x) => x.doc.id === "b")!;
    expect([bd.resolucion, bd.mal_vista, bd.gml_ids]).toEqual(["asignada", { gml_id: "m-u-pij", premarcado: false }, ["m-ri-pij"]]);
    expect(des.movimientos.some((m) => m.gml_id === "m-u-pij")).toBe(false);
    expect(des.vaciables).toEqual(["h-otras"]);
  });
  it("asignaciones inválidas → asignacion_invalida (decisión inexistente, GML inactivo, otro género)", () => {
    expect(entrada({ asignaciones: [{ decision_id: "zz", gmls: null }] }).asignacion_invalida).toMatch(/no corresponde/);
    expect(entrada({ asignaciones: [{ decision_id: "a", gmls: [{ gml_id: "h-u-viejo", rol: "propio" }] }] }).asignacion_invalida).toMatch(/inactivo/);
    expect(entrada({ asignaciones: [{ decision_id: "a", gmls: [{ gml_id: "m-u-polos", rol: "propio" }] }] }).asignacion_invalida).toMatch(/otro género/);
  });
  it("R41: una decisión de Otros o de género desconocido no se asigna a ningún GML (tampoco a uno de Otros) → asignacion_invalida, sin lámina", () => {
    const conOtros = { ...arbol, gml: [...GML, gml("o-u-bolsas", "g-otros", "m-u", "BOLSAS")] };
    const otros = doc({ id: "o-1", gen: "OTROS", mundo: "URBANO", titulo: "BOLSAS", ...APROB });
    const p = entrada({ arbol: conOtros, decisiones: [otros], asignaciones: [{ decision_id: "o-1", gmls: [{ gml_id: "o-u-bolsas", rol: "propio" }] }] });
    expect(p.asignacion_invalida).toMatch(/Otros/);
    expect([p.crear, p.decisiones, p.movimientos]).toEqual([[], [], []]);
    const xx = doc({ id: "x-1", gen: "XX", mundo: "URBANO", titulo: "PIJAMAS", ...APROB });
    const q = entrada({ arbol: conOtros, decisiones: [xx], asignaciones: [{ decision_id: "x-1", gmls: [{ gml_id: "m-u-pij", rol: "propio" }] }] });
    expect(q.asignacion_invalida).toMatch(/No se reconoce el género/);
    expect(q.decisiones).toEqual([]);
    // Una decisión de Hombre tampoco recibe un GML de Otros (ni como mal clasificado).
    const h = entrada({ arbol: conOtros, asignaciones: [{ decision_id: "a", gmls: [{ gml_id: "h-u-polos", rol: "propio" }, { gml_id: "o-u-bolsas", rol: "mal_clasificado" }] }] });
    expect(h.asignacion_invalida).toMatch(/otro género/);
  });
  it("[D9] ya en la lámina (importación cortada tras moverlo) y desmarcado al repetir → va con ella, marcado y con aviso, no «de varios GML»", () => {
    const laminas = [lamC("m-ri-pijamas", "g-m", "m-ri")];
    const vinculos = [
      { id: "v-a", lamina_id: "m-ri-pijamas", gml_id: "m-ri-pij" },
      { id: "v-b", lamina_id: "m-ri-pijamas", gml_id: "m-u-pij" },
    ];
    const decisiones = [doc({ id: "b", gen: "MUJER", mundo: "ROPA INTERIOR", titulo: "PIJAMAS", ...APROB })];
    for (const asignaciones of [[], [{ decision_id: "b", gmls: [{ gml_id: "m-ri-pij", rol: "propio" as const }] }]]) {
      const p = entrada({ decisiones, laminas, vinculos, asignaciones });
      expect(p.huerfanas).toEqual([]);
      const b = p.decisiones[0];
      expect([b.lamina_id, b.lamina_nueva, b.gml_ids, b.mal_vista]).toEqual(["m-ri-pijamas", false, ["m-ri-pij", "m-u-pij"], { gml_id: "m-u-pij", premarcado: true }]);
      expect(b.avisos.includes("mal_clasificado_en_lamina")).toBe(asignaciones.length > 0);
      expect(p.movimientos).toEqual([]);
    }
  });
  it("usuarios del archivo: por ∪ ajustado_por, con cuántas decisiones firmó cada uno", () => {
    expect(usuariosDelArchivo([{ por: "javier", ajustado_por: "luisa" }, { por: "javier", ajustado_por: "javier" }, { por: null, ajustado_por: null }])).toEqual([
      { por: "javier", decisiones: 2 },
      { por: "luisa", decisiones: 1 },
    ]);
  });
});

describe("valoresImportados (R-I3, R-I4)", () => {
  const val = (gml_id: string, tienda_id: string, cierre: number, siguiente: number, real_corte = 0) => ({ gml_id, tienda_id, cierre, siguiente, real_corte, mismo_periodo_ant: 0, historia: [0, 0, 0, 0] });
  const VAL = [val("g", "t1", 100, 100, 10), val("g", "t2", 300, 300, 20), val("g", "t3", 600, 600, 30), val("otro", "t1", 999, 999)];
  const plan = (d: DecisionPrototipo, extra: Record<string, unknown> = {}) => {
    const v = validarDocumento(d, TI, AG);
    if ("motivo" in v) throw new Error(v.motivo);
    return { doc: d, tipo: v.tipo, gml_id: "g", resolucion: "exacta" as const, mal_vista: null, gml_ids: ["g"], lamina_id: "h-x", lamina_nueva: false, autor: v.autor, fecha_origen: v.fecha_origen, ajustes: v.ajustes, mix: v.mix, avisos: v.avisos, ...extra };
  };
  it("aprobación: vector completo, Σ Y+1 = tiendas, ajustada exacta, apertura = benavides, reparto con las ajustadas y la apertura", () => {
    const d = doc({ d26: { src: "claudio", val: 1000 }, d27: { src: "vector2", tiendas: 1000, benavides: 50, val: 1050 }, tiendas: { p27: { T2: 500 } } });
    const r = valoresImportados({ p: plan(d), tiendas: TI, valores: VAL, vector2: { cierre: 1000, siguiente: 1200 } });
    expect(r.tiendas.siguiente.t2).toBe(500);
    expect(r.tiendas.siguiente.t5).toBe(50);
    expect(r.tiendas.siguiente.t1 + r.tiendas.siguiente.t2 + r.tiendas.siguiente.t3).toBe(1000);
    expect(r.tiendas.cierre.t1 + r.tiendas.cierre.t2 + r.tiendas.cierre.t3).toBe(1000);
    expect(r.reparto).toEqual({ origen: "importado", ajustadas: { cierre: [], siguiente: ["t2", "t5"] }, metodo: { cierre: "claudio", siguiente: "claudio" } });
    expect(r.claudio).toEqual({ cierre: 1000, siguiente: 1000 });
    expect(r.d_siguiente).toEqual({ fuente: "vector2", tiendas: 1000, aperturas: 50, valor: 1050 });
    expect(r.avisos).toEqual(["vector2_distinto"]);
    expect([r.ajustadas, r.repartidas]).toEqual([{ cierre: 0, siguiente: 1 }, { cierre: 3, siguiente: 2 }]);
  });
  it("lejos de Claudio (> 50 %) avisa; «solo ajustes» guarda solo lo ajustado, sin reparto", () => {
    const lejos = valoresImportados({ p: plan(doc({ d26: { src: "manual", val: 3000 }, d27: { src: "manual", tiendas: 100, benavides: 0, val: 100 } })), tiendas: TI, valores: VAL, vector2: null });
    expect(lejos.avisos).toContain("lejos_de_claudio");
    const aj = valoresImportados({ p: plan(doc({ tiendas: { p27: { T1: 7, T5: 3 } } })), tiendas: TI, valores: VAL, vector2: null });
    expect(aj).toMatchObject({ tiendas: { cierre: {}, siguiente: { t1: 7, t5: 3 } }, reparto: null, d_cierre: null, d_siguiente: null, metodo: null });
  });
});

describe("mix, eqmix, nota y foto de una importada (R-I4, R-I5, R-I7)", () => {
  it("mixImportado: fijadas > 100 → normalizadas (suman 100) sobre la venta por agrupación de Vector2; con dos GML, mix por GML", () => {
    const venta = new Map([
      ["g", new Map<string, readonly [number, number, number]>([["am-mid", [10, 20, 30]], ["am-val", [5, 5, 5]]])],
      ["m", new Map<string, readonly [number, number, number]>([["am-val", [1, 1, 1]]])],
    ]);
    const r = mixImportado({ fijadas: { "am-mid": 70, "am-val": 50 }, agrupaciones: ["am-mid", "am-val"], ventaPorGml: venta, gmlIds: ["g"] });
    expect(r.normalizado).toBe(true);
    expect([...r.mix.values()].reduce((s, x) => s + x, 0)).toBeCloseTo(100, 6);
    const libre = mixImportado({ fijadas: {}, agrupaciones: ["am-mid", "am-val"], ventaPorGml: venta, gmlIds: ["g", "m"] });
    expect(libre.normalizado).toBe(false);
    expect(libre.porGml?.size).toBe(2);
  });
  it("grupos del eqmix (RESTO → es_resto) y el eqmix por id; efectivo solo si suma 100 ± 0,05", () => {
    expect(gruposDeEqmix({ Básicos: 60, "Resto de casacas": 40 })).toEqual([
      { grupo: "Básicos", es_resto: false, orden: 1 },
      { grupo: "Resto de casacas", es_resto: true, orden: 2 },
    ]);
    const ids = new Map([["BÁSICOS", "gr-1"], ["RESTO DE CASACAS", "gr-2"]]);
    expect(eqmixImportado({ Básicos: 60, "Resto de casacas": 40 }, ids)).toEqual({ eqmix: { "gr-1": 60, "gr-2": 40 }, efectivo: new Map([["gr-1", 60], ["gr-2", 40]]) });
    expect(eqmixImportado({ Básicos: 60 }, ids).efectivo).toBeNull();
  });
  it("nota: la del prototipo, la de la división, «ajustada después» e «importada del prototipo»; ≤ 1000 y ≥ 10", () => {
    expect(notaDecisionImportada({ nota: null, nota_split: null, at: null, ajustado_at: null, ajustado_por: null })).toBe("importada del prototipo");
    expect(notaDecisionImportada({ nota: "ok", nota_split: "partida", at: "2026-11-20T15:00:00Z", ajustado_at: "2026-11-28T15:00:00Z", ajustado_por: "luisa" })).toBe(
      "ok · Nota de la división: partida · ajustada en el prototipo el 28/11/2026 por luisa · importada del prototipo"
    );
    const larga = notaDecisionImportada({ nota: "x".repeat(1000), nota_split: null, at: null, ajustado_at: null, ajustado_por: null });
    expect(larga.length).toBeLessThanOrEqual(1000);
    expect(larga.endsWith(" · importada del prototipo")).toBe(true);
  });
  it("fotoDe lee el reparto (y lo tolera ausente); repartidas al importar = las del vector que no ajustó el prototipo, solo si la última es la aprobación", () => {
    const guardada = { vector: { cierre: { t1: 1, t2: 2 }, siguiente: { t1: 1, t2: 2, t5: 3 } }, mix_efectivo: {}, mix_origen: "prototipo", reparto: { origen: "importado", ajustadas: { cierre: ["t2"], siguiente: ["t2", "t5"] }, metodo: { cierre: "claudio", siguiente: "venta_12_meses" } } };
    const f = fotoDe(guardada)!;
    expect(f.reparto).toEqual(guardada.reparto);
    expect(f.mix_origen).toBe("prototipo");
    expect(fotoDe({ vector: {} })).not.toHaveProperty("reparto");
    expect(fotoDe({ vector: {}, reparto: { origen: "otro" } })).not.toHaveProperty("reparto");
    expect(repartidasAlImportar(f, true)).toEqual({ cierre: ["t1"], siguiente: ["t1"] });
    expect(repartidasAlImportar(f, false)).toBeNull();
    expect(repartidasAlImportar(fotoDe({ vector: {} }), true)).toBeNull();
  });
});
