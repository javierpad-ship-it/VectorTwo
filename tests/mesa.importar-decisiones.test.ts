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
  type GmlResolver,
} from "@/lib/mesa/importar-decisiones";
import { normalizarArchivoDecisiones } from "@/lib/mesa/importar";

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
    expect(anioDeClaves([{ d26: {}, d27: {} }, { tiendas: { c26: {}, p27: {} } }])).toEqual({ anio: 2026 });
    expect(anioDeClaves([{ d31: {}, d32: {} }])).toEqual({ anio: 2031 });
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
  it("el código nuevo de E1c no llama a importar_mesa_prototipo ni escribe plan_luis ni la corrida prototipo", () => {
    const dir = join(process.cwd(), "src/lib/mesa");
    const nuevos = readdirSync(dir).filter((f) => ["importar-decisiones.ts", "servicio-catalogo.ts", "servicio-composicion.ts"].includes(f));
    for (const f of nuevos) {
      const t = readFileSync(join(dir, f), "utf8");
      expect(t).not.toMatch(/importarPrototipo|importar_mesa_prototipo|plan_luis|mesa_valores_prototipo/);
    }
  });
});
