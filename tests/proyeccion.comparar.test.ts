import { describe, expect, it } from "vitest";
import {
  agregarProyeccion,
  anioDeComparacion,
  aniosComunes,
  cambio,
  CLAVE_FUERA,
  claveCacheComparar,
  compararAgregados,
  conVigenteFoto,
  ladoDe,
  mesesDe,
  TEXTO_FUERA_DEL_ARBOL,
  vigentesDeFoto,
  type AgregadoComparar,
  type ArbolComparar,
  type FilaParaComparar,
} from "@/lib/proyeccion/comparar";
import { compararQuerySchema } from "@/lib/proyeccion/esquemas";
import type { AnioFilaApi } from "@/lib/proyeccion/tipos-api";
import type { NivelComparacion } from "@/lib/proyeccion/tipos-viva";

/**
 * 07k E2a · Comparar, regla pura (§12.3.5): R28 (Σ de los nodos = total en cada nivel, también con una GML inactiva en una foto vieja y con un nodo sin
 * padre en el catálogo de hoy, que va a «Fuera del árbol de hoy»; `a = b` → Δ 0; `solo_cambios` con un cambio solo de meses), los años comunes, la clave
 * de la caché (M6) y el chip «Cambió desde …» (R30, parte pura). Cifras sintéticas.
 */

const H = "gen-h";
const M = "gen-m";
const URB = "mun-urb";
const CAS = "mun-cas";
const POLOS = "gml-polos";
const JEANS = "gml-jeans";
const BLUSAS = "gml-blusas";
const VIEJA = "gml-vieja"; // inactiva hoy
const HUERFANA = "gml-huerfana"; // no está en el catálogo de hoy
const AM1 = "am-1";
const AM2 = "am-2";
const T9 = "tienda-9";

const arbol: ArbolComparar = {
  generos: new Map([
    [H, { nombre: "HOMBRE", activo: true }],
    [M, { nombre: "MUJER", activo: true }],
  ]),
  mundos: new Map([
    [URB, { nombre: "URBANO", activo: true }],
    [CAS, { nombre: "CASUAL", activo: true }],
  ]),
  gml: new Map([
    [POLOS, { genero_id: H, mundo_id: URB, linea: "POLOS", activo: true }],
    [JEANS, { genero_id: H, mundo_id: CAS, linea: "JEANS", activo: true }],
    [BLUSAS, { genero_id: M, mundo_id: URB, linea: "BLUSAS", activo: true }],
    [VIEJA, { genero_id: H, mundo_id: URB, linea: "CHALECOS", activo: false }],
  ]),
  equivalencias: new Map([["eq-1", { nombre: "SLIM", activo: true }]]),
  agrupaciones: new Map([
    [AM1, { nombre: "RECONOCIDO", activo: true }],
    [AM2, { nombre: "VALOR", activo: false }],
  ]),
  tiendas: new Map([[T9, { codigo: "R509", activo: true }]]),
};

const meses = (total: number): number[] => {
  const base = Math.floor(total / 12);
  return Array.from({ length: 12 }, (_, i) => (i === 11 ? total - base * 11 : base));
};

function fila(gml: string, am: string, anios: Record<number, number | { total: number; meses: number[] }>, o: Partial<FilaParaComparar> = {}): FilaParaComparar {
  const tienda = o.tienda_id ?? null;
  return {
    clave: `${tienda ?? ""}|${gml}|${o.equivalencia_id ?? ""}|${am}`,
    gml_id: gml,
    equivalencia_id: o.equivalencia_id ?? null,
    agrupacion_marca_id: am,
    tienda_id: tienda,
    activo: o.activo ?? true,
    proyeccion_fila_anios: Object.entries(anios).map(([anio, v]) => {
      const c = typeof v === "number" ? { total: v, meses: meses(v) } : v;
      return { anio: Number(anio), decidido: c.total, propuesto: null, meses: c.meses, activo: true };
    }),
    ...(o.proyeccion_fila_anios ? { proyeccion_fila_anios: o.proyeccion_fila_anios } : {}),
  };
}

/** La foto vieja: tiene la GML hoy inactiva y una GML que hoy no está en el catálogo. */
const fotoVieja = (): AgregadoComparar =>
  agregarProyeccion([
    fila(POLOS, AM1, { 2026: 1200, 2027: 1300 }),
    fila(POLOS, AM2, { 2026: 600 }),
    fila(JEANS, AM1, { 2026: 2400 }),
    fila(BLUSAS, AM1, { 2026: 360 }),
    fila(VIEJA, AM1, { 2026: 120 }),
    fila(HUERFANA, AM1, { 2026: 48 }),
    fila(POLOS, AM1, { 2026: 240 }, { tienda_id: T9 }),
  ]);
const viva = (): AgregadoComparar =>
  agregarProyeccion([
    fila(POLOS, AM1, { 2026: 1500, 2027: 1300 }),
    fila(POLOS, AM2, { 2026: 600 }),
    fila(JEANS, AM1, { 2026: 2400 }),
    fila(BLUSAS, AM1, { 2026: 360 }),
    fila(POLOS, AM1, { 2026: 240 }, { tienda_id: T9 }),
    // Solo en la viva.
    fila(BLUSAS, AM2, { 2026: 96 }),
  ]);

const comparar = (nivel: NivelComparacion, filtro = {}, a = fotoVieja(), b = viva(), soloCambios = false, anio = 2026) =>
  compararAgregados({ a, b, anio, nivel, filtro, soloCambios, arbol });

const suma = (xs: readonly { total_a: number; total_b: number }[]) => ({ a: xs.reduce((s, x) => s + x.total_a, 0), b: xs.reduce((s, x) => s + x.total_b, 0) });

describe("R28: Σ de los nodos = total en cada nivel (I5)", () => {
  it("total, género, género × mundo, GML y fila: la suma de las filas es el total del alcance", () => {
    for (const [nivel, filtro] of [
      ["total", {}],
      ["genero", {}],
      ["genero_mundo", {}],
      ["genero_mundo", { genero_id: H }],
      ["gml", {}],
      ["gml", { genero_id: H, mundo_id: URB }],
      ["fila", { gml_id: POLOS }],
    ] as const) {
      const r = comparar(nivel, filtro);
      expect(suma(r.filas), `${nivel} ${JSON.stringify(filtro)}`).toEqual({ a: r.totales.total_a, b: r.totales.total_b });
      const mesesA = r.filas.reduce((s, f) => s + f.meses_a.reduce((x, y) => x + y, 0), 0);
      expect(mesesA, nivel).toBe(r.totales.total_a);
    }
    expect(comparar("total").totales).toMatchObject({ total_a: 4968, total_b: 5196, delta_u: 228 });
  });

  it("la GML inactiva de la foto vieja sale con `inactiva` (y su género no); la que no está en el catálogo va a «Fuera del árbol de hoy» al final", () => {
    const g = comparar("gml");
    expect(g.filas.find((f) => f.clave_nivel === VIEJA)).toMatchObject({ nombre: "HOMBRE · URBANO · CHALECOS", inactiva: true, total_a: 120, total_b: 0, solo_en: "a" });
    expect(g.filas.at(-1)).toMatchObject({ clave_nivel: CLAVE_FUERA, nombre: TEXTO_FUERA_DEL_ARBOL, total_a: 48, total_b: 0, inactiva: false });
    const gen = comparar("genero");
    expect(gen.filas.find((f) => f.clave_nivel === H)?.inactiva).toBe(false);
    expect(gen.filas.at(-1)?.clave_nivel).toBe(CLAVE_FUERA);
    // Con filtro de género, lo que no tiene padre no entra (no es de ese género).
    expect(comparar("gml", { genero_id: H }).filas.some((f) => f.clave_nivel === CLAVE_FUERA)).toBe(false);
  });

  it("un mundo que no está en el catálogo de hoy manda la GML a «Fuera» en el nivel donde se pierde el padre", () => {
    const sinCasual: ArbolComparar = { ...arbol, mundos: new Map([[URB, { nombre: "URBANO", activo: true }]]) };
    const gm = compararAgregados({ a: fotoVieja(), b: viva(), anio: 2026, nivel: "genero_mundo", filtro: { genero_id: H }, soloCambios: false, arbol: sinCasual });
    expect(gm.filas.find((f) => f.clave_nivel === CLAVE_FUERA)).toMatchObject({ total_a: 2400, total_b: 2400 });
    expect(suma(gm.filas)).toEqual({ a: gm.totales.total_a, b: gm.totales.total_b });
    // En el nivel de género, esa GML sigue en HOMBRE (su género sí está).
    const gen = compararAgregados({ a: fotoVieja(), b: viva(), anio: 2026, nivel: "genero", filtro: {}, soloCambios: false, arbol: sinCasual });
    expect(gen.filas.find((f) => f.clave_nivel === H)?.total_a).toBe(1200 + 600 + 2400 + 120 + 240);
  });

  it("fila: «Agrupación · Equivalencia» o «… · Tienda COD»; una agrupación inactiva marca la fila; las migas dicen género, mundo y GML", () => {
    const r = comparar("fila", { gml_id: POLOS });
    expect(r.ruta).toEqual({ genero: { id: H, nombre: "HOMBRE" }, mundo: { id: URB, nombre: "URBANO" }, gml: { id: POLOS, nombre: "POLOS" } });
    expect(r.filas.map((f) => f.nombre).sort()).toEqual(["RECONOCIDO", "RECONOCIDO · Tienda R509", "VALOR"]);
    expect(r.filas.find((f) => f.nombre === "VALOR")?.inactiva).toBe(true);
    const conEq = compararAgregados({ a: agregarProyeccion([fila(POLOS, AM1, { 2026: 12 }, { equivalencia_id: "eq-1" })]), b: { filas: [] }, anio: 2026, nivel: "fila", filtro: { gml_id: POLOS }, soloCambios: false, arbol });
    expect(conEq.filas[0]).toMatchObject({ nombre: "RECONOCIDO · SLIM", solo_en: "a", delta_u: -12, delta_pct: -100 });
  });

  it("los nombres omiten lo que fija el filtro (las migas lo dicen)", () => {
    expect(comparar("genero_mundo").filas.find((f) => f.clave_nivel === `${H}.${URB}`)?.nombre).toBe("HOMBRE · URBANO");
    expect(comparar("genero_mundo", { genero_id: H }).filas.find((f) => f.clave_nivel === `${H}.${URB}`)?.nombre).toBe("URBANO");
    expect(comparar("gml", { genero_id: H }).filas.find((f) => f.clave_nivel === POLOS)?.nombre).toBe("URBANO · POLOS");
    expect(comparar("gml", { genero_id: H, mundo_id: URB }).filas.find((f) => f.clave_nivel === POLOS)?.nombre).toBe("POLOS");
  });
});

describe("R28: Δ, solo_en, solo_cambios y orden", () => {
  it("a = b → Δ 0 en todas las filas y en el total; delta_pct 0 (y null si A es 0)", () => {
    const v = viva();
    const r = comparar("gml", {}, v, v);
    expect(r.filas.every((f) => f.delta_u === 0 && f.solo_en === null)).toBe(true);
    expect(r.totales).toMatchObject({ delta_u: 0, delta_pct: 0 });
    expect(comparar("gml").filas.find((f) => f.clave_nivel === BLUSAS)).toMatchObject({ total_a: 360, total_b: 456, delta_u: 96 });
    const soloB = compararAgregados({ a: { filas: [] }, b: viva(), anio: 2026, nivel: "total", filtro: {}, soloCambios: false, arbol });
    expect(soloB.totales.delta_pct).toBeNull();
    expect(soloB.filas[0]).toMatchObject({ solo_en: "b", delta_pct: null });
  });

  it("solo_cambios deja fuera lo igual e incluye un cambio SOLO de meses (cambio de curva, mismo total); los totales no cambian", () => {
    const curvaVieja = meses(2400);
    const curvaNueva = [...curvaVieja];
    curvaNueva[0] += 50;
    curvaNueva[6] -= 50;
    const a = agregarProyeccion([fila(JEANS, AM1, { 2026: { total: 2400, meses: curvaVieja } }), fila(BLUSAS, AM1, { 2026: 360 })]);
    const b = agregarProyeccion([fila(JEANS, AM1, { 2026: { total: 2400, meses: curvaNueva } }), fila(BLUSAS, AM1, { 2026: 360 })]);
    const todas = compararAgregados({ a, b, anio: 2026, nivel: "gml", filtro: {}, soloCambios: false, arbol });
    const cambiadas = compararAgregados({ a, b, anio: 2026, nivel: "gml", filtro: {}, soloCambios: true, arbol });
    expect(todas.filas).toHaveLength(2);
    expect(cambiadas.filas.map((f) => f.clave_nivel)).toEqual([JEANS]);
    expect(cambiadas.filas[0].delta_u).toBe(0);
    expect(cambiadas.totales).toEqual(todas.totales);
    expect(cambio({ delta_u: 0.4, meses_a: meses(1), meses_b: meses(1) })).toBe(false);
    expect(cambio({ delta_u: 0.6, meses_a: meses(1), meses_b: meses(1) })).toBe(true);
  });

  it("orden: |Δ u| de mayor a menor, luego nombre; «Fuera» siempre al final", () => {
    const r = comparar("gml");
    const sinFuera = r.filas.filter((f) => f.clave_nivel !== CLAVE_FUERA);
    for (let i = 1; i < sinFuera.length; i++) expect(Math.abs(sinFuera[i - 1].delta_u)).toBeGreaterThanOrEqual(Math.abs(sinFuera[i].delta_u));
    expect(r.filas[0].clave_nivel).toBe(POLOS);
  });

  it("solo filas y registros activos; los otros años no entran", () => {
    const ag = agregarProyeccion([
      fila(POLOS, AM1, { 2026: 100 }, { activo: false }),
      { ...fila(JEANS, AM1, {}), proyeccion_fila_anios: [{ anio: 2026, decidido: null, propuesto: 70, meses: meses(70), activo: false }] },
      { ...fila(BLUSAS, AM1, {}), proyeccion_fila_anios: [{ anio: 2026, decidido: null, propuesto: 30, meses: meses(30), activo: true }] },
    ]);
    expect(ag.filas).toHaveLength(2);
    expect(compararAgregados({ a: ag, b: ag, anio: 2026, nivel: "total", filtro: {}, soloCambios: false, arbol }).totales.total_a).toBe(30);
    expect(compararAgregados({ a: ag, b: ag, anio: 2027, nivel: "total", filtro: {}, soloCambios: false, arbol }).filas).toEqual([]);
  });

  it("mesesDe: doce números, lo que falte vale 0", () => {
    expect(mesesDe(null)).toEqual(Array(12).fill(0));
    expect(mesesDe([1, "2", null])).toEqual([1, 2, ...Array(10).fill(0)]);
  });
});

describe("años comunes, año por defecto, lados y caché (M6)", () => {
  it("cierre_anio 2026–2027 contra la viva 2027–2028: solo 2027; año por defecto el de la viva; uno no común → null", () => {
    expect(aniosComunes({ anio_en_curso: 2026 }, { anio_en_curso: 2027 })).toEqual([2027]);
    expect(aniosComunes({ anio_en_curso: 2025 }, { anio_en_curso: 2027 })).toEqual([]);
    expect(anioDeComparacion(undefined, [2027], 2027, 2027)).toBe(2027);
    expect(anioDeComparacion(undefined, [2026, 2027], 2026, 2026)).toBe(2026);
    expect(anioDeComparacion(2028, [2027], 2027, 2027)).toBeNull();
    expect(anioDeComparacion(undefined, [2027], 2028, 2026)).toBeNull();
    expect(anioDeComparacion(undefined, [2027], null, 2027)).toBe(2027);
  });

  it("lado: viva, tipo de foto (la cerrada anterior se ve como mensual) o archivo", () => {
    const p = { id: "p", nombre: "X", es_viva: false, foto_motivo: null, anio_en_curso: 2026, hasta_periodo: "2026-09-01", foto_tomada_at: null };
    expect(ladoDe({ ...p, es_viva: true }).tipo).toBe("viva");
    expect(ladoDe({ ...p, foto_motivo: "cerrada_anterior" }).tipo).toBe("mensual");
    expect(ladoDe({ ...p, foto_motivo: "aprobacion" }).tipo).toBe("aprobacion");
    expect(ladoDe(p)).toMatchObject({ tipo: "archivo", hasta_periodo: "2026-09" });
  });

  it("clave: una foto, por id (sin caducidad); lo demás, por id|revision|updated_at", () => {
    expect(claveCacheComparar({ id: "f", foto_motivo: "mensual", updated_at: "u1" }, 9)).toBe("foto|f");
    expect(claveCacheComparar({ id: "p", foto_motivo: null, updated_at: "u1" }, 3)).toBe("p|p|3|u1");
    expect(claveCacheComparar({ id: "p", foto_motivo: null, updated_at: "u1" }, 4)).not.toBe(claveCacheComparar({ id: "p", foto_motivo: null, updated_at: "u1" }, 3));
  });

  it("esquema: nivel fila exige gml_id; solo_cambios 0/1; nivel por defecto total", () => {
    expect(compararQuerySchema.safeParse({ nivel: "fila" }).success).toBe(false);
    expect(compararQuerySchema.parse({})).toMatchObject({ nivel: "total", solo_cambios: false });
    expect(compararQuerySchema.parse({ solo_cambios: "1" }).solo_cambios).toBe(true);
    expect(compararQuerySchema.safeParse({ solo_cambios: "si" }).success).toBe(false);
    expect(compararQuerySchema.safeParse({ a: "no-es-uuid" }).success).toBe(false);
  });
});

describe("R30 (parte pura): vigente_foto por registro", () => {
  const anio = (a: number, vigente: number): AnioFilaApi => ({ anio: a, vigente }) as AnioFilaApi;
  const api = (tienda: string | null, am: string, anios: AnioFilaApi[]) => ({ tienda_id: tienda, gml_id: POLOS, equivalencia_id: null, agrupacion_marca_id: am, anios });

  it("la clave y el año de la foto dan su vigente; lo que no estaba en la foto, null; las filas inactivas de la foto no cuentan", () => {
    const foto = vigentesDeFoto([fila(POLOS, AM1, { 2026: 4300, 2027: 4400 }), fila(POLOS, AM1, { 2026: 50 }, { tienda_id: T9 }), fila(POLOS, AM2, { 2026: 999 }, { activo: false })]);
    const [base, tienda, nueva] = conVigenteFoto([api(null, AM1, [anio(2026, 4650), anio(2027, 4400)]), api(T9, AM1, [anio(2026, 50), anio(2027, 60)]), api(null, AM2, [anio(2026, 10)])], foto);
    expect(base.anios.map((a) => a.vigente_foto)).toEqual([4300, 4400]);
    expect(tienda.anios.map((a) => a.vigente_foto)).toEqual([50, null]);
    expect(nueva.anios[0].vigente_foto).toBeNull();
  });
});
