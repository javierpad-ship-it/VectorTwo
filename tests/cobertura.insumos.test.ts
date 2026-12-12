import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { aDecima, ajusteInfantil, anioDeMesa, armarCobertura, curvaNormalizada, horizonteCobertura, mundoDeLinea, ventaPorMes } from "@/lib/cobertura/insumos";
import { COBERTURA_POR_DEFECTO } from "@/lib/cobertura/parametros";
import { aplicarResponsables } from "@/lib/cobertura/responsables";
import { entrada, G, GEN, LAMINAS, lamina, MUNDO, STOCK } from "./cobertura.fixture";
import { escenarioTamano, PERFILES_QA } from "./cobertura.tamano.fixture";

/** M16 · ficha 16 §6.1: C-6 (Infantil), C-8 (resto de Y), C-9 y C-9b (año y horizonte), C-10 y C-10b (mundo y subgénero), C-16 (desactualizada). */

const conObjetivo = { ...COBERTURA_POR_DEFECTO };

describe("C-6 · ajuste de Infantil", () => {
  const base = { objetivo: 120_000, objetivoAnio: 2027, anioSiguiente: 2027 };
  it("aprobado 50 000 y Claudio sin decisión 100 000 ⇒ k = 0,70", () => {
    const a = ajusteInfantil({ ...base, laminas: [{ aprobada: true, valorAprobado: 50_000, claudioConAperturas: null }, { aprobada: false, valorAprobado: null, claudioConAperturas: 100_000 }] });
    expect(a.k).toBeCloseTo(0.7);
    expect([a.aplicado, a.motivo, a.extremo]).toEqual([true, null, false]);
  });
  it("aprobado 130 000 ⇒ k = 0 y extremo; Claudio 40 000 sin aprobado ⇒ k = 3 y extremo", () => {
    const cero = ajusteInfantil({ ...base, laminas: [{ aprobada: true, valorAprobado: 130_000, claudioConAperturas: null }, { aprobada: false, valorAprobado: null, claudioConAperturas: 100_000 }] });
    expect([cero.k, cero.extremo]).toEqual([0, true]);
    const tres = ajusteInfantil({ ...base, laminas: [{ aprobada: false, valorAprobado: null, claudioConAperturas: 40_000 }] });
    expect([tres.k, tres.extremo]).toEqual([3, true]);
  });
  it("Claudio 0 ⇒ sin_claudio; objetivo de 2027 con Y+1 = 2028 ⇒ otro_anio; sin objetivo ⇒ sin_objetivo", () => {
    expect(ajusteInfantil({ ...base, laminas: [] }).motivo).toBe("sin_claudio");
    expect(ajusteInfantil({ ...base, anioSiguiente: 2028, laminas: [{ aprobada: false, valorAprobado: null, claudioConAperturas: 1 }] }).motivo).toBe("otro_anio");
    expect(ajusteInfantil({ ...base, objetivo: null, objetivoAnio: null, laminas: [] }).motivo).toBe("sin_objetivo");
  });

  it("de punta a punta: una lámina de 10 000 pasa a 7 000 con «×0,70»; Hombre y Mujer no se escalan; el cierre no se escala", () => {
    const g = lamina({ id: "g", titulo: "Niñas aprobada", genero_id: GEN.NINAS, gml: [G.F1], estado: "aprobada", aprobacion: { cierre: 40_000, siguiente: 50_000, siguiente_aperturas: 0 }, claudio: { cierre: 1, siguiente: 1 } });
    const h = lamina({ id: "h", titulo: "Niños", genero_id: GEN.NINOS, gml: [G.SUELTO], estado: "pendiente", aprobacion: null, claudio: { cierre: 80_000, siguiente: 90_000 } });
    const f = { ...LAMINAS.F, vinculos: [{ gml_id: G.F2, rol: "propio" as const }, { gml_id: G.F3, rol: "propio" as const }] };
    const { api } = armarCobertura(entrada({ parametros: conObjetivo, laminas: [LAMINAS.A, g, h, f] }));
    expect(api.infantil).toMatchObject({ objetivo: 120_000, anio: 2027, aprobado: 50_000, claudio_sin_decision: 100_000, aplicado: true, motivo: null });
    expect(api.infantil?.k).toBeCloseTo(0.7);
    const lf = api.lineas.find((l) => l.lamina_id === "f");
    expect(lf?.total_siguiente).toBeCloseTo(7000);
    expect(lf?.fuente).toEqual({ cierre: "claudio", siguiente: "claudio_escalado" });
    expect(lf?.cierre).toBe(7500);
    expect(api.lineas.find((l) => l.lamina_id === "g")?.fuente?.siguiente).toBe("aprobado");
    expect(api.lineas.find((l) => l.lamina_id === "a")?.total_siguiente).toBe(6000);
    expect(api.avisos.map((a) => a.codigo)).not.toContain("k_infantil_extremo");
  });

  it("k = 0 sale con el aviso k_infantil_extremo y las líneas sin decisión quedan en 0", () => {
    const g = lamina({ id: "g", titulo: "Niñas aprobada", genero_id: GEN.NINAS, gml: [G.F1], estado: "aprobada", aprobacion: { cierre: 1, siguiente: 130_000, siguiente_aperturas: 0 }, claudio: { cierre: 1, siguiente: 1 } });
    const f = { ...LAMINAS.F, vinculos: [{ gml_id: G.F2, rol: "propio" as const }] };
    const { api } = armarCobertura(entrada({ parametros: conObjetivo, laminas: [g, f] }));
    expect(api.avisos.find((a) => a.codigo === "k_infantil_extremo")?.texto).toContain("×0");
    expect(api.lineas.find((l) => l.lamina_id === "f")?.total_siguiente).toBe(0);
  });

  it("k = 0,4 sale en el aviso con punto decimal, como la pantalla: «×0.40»", () => {
    const g = lamina({ id: "g", titulo: "Niñas aprobada", genero_id: GEN.NINAS, gml: [G.F1], estado: "aprobada", aprobacion: { cierre: 1, siguiente: 80_000, siguiente_aperturas: 0 }, claudio: { cierre: 1, siguiente: 1 } });
    const h = lamina({ id: "h", titulo: "Niños", genero_id: GEN.NINOS, gml: [G.SUELTO], estado: "pendiente", aprobacion: null, claudio: { cierre: 80_000, siguiente: 90_000 } });
    const f = { ...LAMINAS.F, vinculos: [{ gml_id: G.F2, rol: "propio" as const }, { gml_id: G.F3, rol: "propio" as const }] };
    const { api } = armarCobertura(entrada({ parametros: conObjetivo, laminas: [g, h, f] }));
    expect(api.infantil?.k).toBeCloseTo(0.4);
    const texto = api.avisos.find((a) => a.codigo === "k_infantil_extremo")?.texto ?? "";
    expect(texto).toContain("×0.40");
    expect(texto).not.toContain("×0,40");
  });
});

describe("venta redondeada a una décima (tamaño de la respuesta)", () => {
  it("venta y venta_extra viajan con a lo sumo un decimal y difieren del valor exacto en ≤ 0.05", () => {
    const { api } = armarCobertura(entrada({ laminas: Object.values(LAMINAS) }));
    const todas = api.lineas.flatMap((l) => [...l.venta, ...l.venta_extra]);
    expect(todas.length).toBeGreaterThan(0);
    for (const x of todas) expect(String(x)).toMatch(/^\d+(\.\d)?$/);
    expect(todas.some((x) => !Number.isInteger(x))).toBe(true);
    expect([aDecima(657.7788), aDecima(0.05), aDecima(1069.15), aDecima(3)]).toEqual([657.8, 0.1, 1069.2, 3]);
  });
});

describe("C-8 · resto de Y con dos meses", () => {
  it("k' = 2026-10, cierre 5 000, vendido 4 000, meses de 2026 nov 100 · dic 300 ⇒ nov-26 250, dic-26 750; 14 columnas", () => {
    const h = horizonteCobertura("2026-10", 2026);
    expect(h.meses).toHaveLength(14);
    const mesesY = Array.from({ length: 12 }, () => 0);
    mesesY[10] = 100;
    mesesY[11] = 300;
    const v = ventaPorMes({ meses: h.meses, anio: 2026, cierre: 5000, vendido: 4000, totalSiguiente: 1200, mesesY, curva: Array.from({ length: 12 }, () => 1 / 12), mesesPromedio: 3 });
    expect(v.venta.slice(0, 2)).toEqual([250, 750]);
    expect(v.venta[2]).toBeCloseTo(100);
    expect(v.venta_extra).toHaveLength(3);
  });
  it("sin meses de Y en la proyección, el resto se reparte con la curva de Y+1; si tampoco, en partes iguales", () => {
    const meses = ["2026-11", "2026-12"];
    const curva = Array.from({ length: 12 }, () => 0);
    curva[10] = 0.1;
    curva[11] = 0.3;
    const cero = Array.from({ length: 12 }, () => 0);
    expect(ventaPorMes({ meses, anio: 2026, cierre: 400, vendido: 0, totalSiguiente: 0, mesesY: cero, curva, mesesPromedio: 3 }).venta).toEqual([100, 300]);
    expect(ventaPorMes({ meses, anio: 2026, cierre: 400, vendido: 0, totalSiguiente: 0, mesesY: cero, curva: cero, mesesPromedio: 3 }).venta).toEqual([200, 200]);
  });
  it("venta_extra = ene–mar de Y+1 (ene–mar 2028 = ene–mar 2027)", () => {
    const meses = horizonteCobertura("2026-11", 2026).meses;
    const curva = curvaNormalizada([300, 300, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60]) as number[];
    const v = ventaPorMes({ meses, anio: 2026, cierre: 0, vendido: 0, totalSiguiente: 1200, mesesY: curva, curva, mesesPromedio: 3 });
    expect(v.venta_extra.map((x) => Math.round(x))).toEqual([300, 300, 60]);
  });
});

describe("C-9 y C-9b · año de la mesa y horizonte", () => {
  it("k' = 2027-01 sin corrida de 2027 ⇒ Y = 2026 (anterior), grilla feb-27 … dic-27 (11)", () => {
    const a = anioDeMesa({ kPrima: "2027-01", anioParametro: null, corridaDelAnio: false, aprobacionesVigentes: 0 });
    expect(a).toEqual({ anio: 2026, origen: "anterior" });
    const h = horizonteCobertura("2027-01", a.anio);
    expect([h.meses[0], h.meses.at(-1), h.meses.length, h.recortada]).toEqual(["2027-02", "2027-12", 11, false]);
  });
  it("con corrida de 2027 pero sin aprobaciones sigue 2026; con una aprobación, 2027 y 23 columnas recortadas a 13 (feb-27 … feb-28)", () => {
    expect(anioDeMesa({ kPrima: "2027-01", anioParametro: null, corridaDelAnio: true, aprobacionesVigentes: 0 }).anio).toBe(2026);
    const a = anioDeMesa({ kPrima: "2027-01", anioParametro: null, corridaDelAnio: true, aprobacionesVigentes: 1 });
    expect(a).toEqual({ anio: 2027, origen: "derivado" });
    const h = horizonteCobertura("2027-01", 2027);
    expect([h.meses[0], h.meses.at(-1), h.meses.length, h.recortada]).toEqual(["2027-02", "2028-02", 13, true]);
  });
  it("con anio_mesa = 2026 ⇒ 2026 siempre", () => {
    expect(anioDeMesa({ kPrima: "2027-01", anioParametro: 2026, corridaDelAnio: true, aprobacionesVigentes: 5 })).toEqual({ anio: 2026, origen: "parametro" });
  });
  it("los largos de §5.1: oct-26 ⇒ 14, dic-26 ⇒ 12; horizonte vacío ⇒ sin_corrida", () => {
    expect(horizonteCobertura("2026-10", 2026).meses).toHaveLength(14);
    expect(horizonteCobertura("2026-12", 2026).meses).toHaveLength(12);
    expect(horizonteCobertura("2027-12", 2026).meses).toHaveLength(0);
    expect(armarCobertura(entrada({ kPrima: "2027-12" })).api.estado).toBe("sin_corrida");
  });
  it("los avisos anio_anterior y grilla_recortada salen en la respuesta", () => {
    expect(armarCobertura(entrada({ kPrima: "2027-01", anio: { anio: 2026, origen: "anterior" } })).api.avisos.map((a) => a.codigo)).toContain("anio_anterior");
    expect(armarCobertura(entrada({ kPrima: "2027-01", anio: { anio: 2027, origen: "derivado" } })).api.avisos.map((a) => a.codigo)).toContain("grilla_recortada");
  });
});

describe("C-10 y C-10b · mundo VARIOS y subgénero", () => {
  const nombre = (id: string) => ({ [MUNDO.URBANO]: "URBANO", [MUNDO.CASUAL]: "CASUAL" })[id] ?? null;
  it("«Otras» y una lámina con GML propios de dos mundos van a VARIOS; un mal clasificado no la vuelve VARIOS", () => {
    expect(mundoDeLinea({ es_otras: true, mundo_id: null }, [], nombre)).toEqual({ mundo: "VARIOS", mundo_id: null });
    const dos = [
      { rol: "propio" as const, mundo_id: MUNDO.URBANO, activo: true },
      { rol: "propio" as const, mundo_id: MUNDO.CASUAL, activo: true },
    ];
    expect(mundoDeLinea({ es_otras: false, mundo_id: MUNDO.URBANO }, dos, nombre).mundo).toBe("VARIOS");
    const mal = [dos[0], { ...dos[1], rol: "mal_clasificado" as const }];
    expect(mundoDeLinea({ es_otras: false, mundo_id: MUNDO.URBANO }, mal, nombre)).toEqual({ mundo: "URBANO", mundo_id: MUNDO.URBANO });
  });

  it("de punta a punta: VARIOS en la línea; el mal clasificado suma stock pero no entra en `gml`", () => {
    const mezcla = lamina({ id: "mezcla", titulo: "Mezcla", genero_id: GEN.H, gml: [], vinculos: [{ gml_id: G.A, rol: "propio" }, { gml_id: G.SUELTO, rol: "propio" }], estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 0 } });
    const conMal = lamina({ id: "conmal", titulo: "Con mal clasificado", genero_id: GEN.H, gml: [], vinculos: [{ gml_id: G.D, rol: "propio" }, { gml_id: G.OTROS, rol: "mal_clasificado" }], estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 0 } });
    const { api } = armarCobertura(entrada({ laminas: [mezcla, conMal] }));
    expect(api.lineas.find((l) => l.lamina_id === "mezcla")?.mundo).toBe("VARIOS");
    const cm = api.lineas.find((l) => l.lamina_id === "conmal");
    expect(cm?.mundo).toBe("URBANO");
    expect(cm?.gml.map((g) => g.id)).toEqual([G.D]);
    expect(cm?.stock_ini).toBe((STOCK.get(G.D) ?? 0) + (STOCK.get(G.OTROS) ?? 0));
  });

  it("dos láminas de «NIÑAS · URBANO» y una de «NIÑOS · URBANO»: dos subgéneros; una lámina de OTROS no aparece y su stock sale en el aviso", () => {
    const n1 = lamina({ id: "n1", titulo: "Vestidos", genero_id: GEN.NINAS, gml: [G.F1], estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 0 } });
    const n2 = lamina({ id: "n2", titulo: "Leggings", genero_id: GEN.NINAS, gml: [G.F2], estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 0 } });
    const o1 = lamina({ id: "o1", titulo: "Niños", genero_id: GEN.NINOS, gml: [G.F3], estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 0 } });
    const otros = lamina({ id: "otros", titulo: "Otros", genero_id: GEN.OTROS, gml: [G.OTROS], estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 0 } });
    const { api } = armarCobertura(entrada({ laminas: [n1, n2, o1, otros] }));
    // Orden: subgénero (orden del maestro), mundo, venta de mayor a menor y título (aquí todas sin venta: Leggings antes que Vestidos).
    expect(api.lineas.map((l) => [l.lamina_id, l.grupo, l.subgenero, l.mundo])).toEqual([
      ["n2", "infantil", "NIÑAS", "URBANO"],
      ["n1", "infantil", "NIÑAS", "URBANO"],
      ["o1", "infantil", "NIÑOS", "URBANO"],
    ]);
    expect(new Set(api.lineas.map((l) => `${l.subgenero} · ${l.mundo}`)).size).toBe(2);
    expect(api.lineas.some((l) => l.grupo === "hombre" || l.grupo === "mujer")).toBe(false);
    const aviso = api.avisos.find((a) => a.codigo === "stock_sin_lamina");
    expect(aviso?.unidades).toBeGreaterThanOrEqual(STOCK.get(G.OTROS) ?? 0);
  });
});

describe("C-16 · lámina desactualizada", () => {
  it("F usa Claudio de la referencia (10 000), no 9 000; no lleva «Aprobada»; aviso aprobacion_desactualizada", () => {
    const { api } = armarCobertura(entrada());
    const f = api.lineas.find((l) => l.lamina_id === "f");
    expect(f?.total_siguiente).toBe(10_000);
    expect(f?.aprobada).toBe(false);
    expect(f?.estado).toBe("desactualizada");
    expect(f?.avisos).toContain("aprobacion_desactualizada");
    expect(f?.fuente?.siguiente).toBe("claudio");
  });
  it("no suma en «aprobado» del ajuste de Infantil y sí en Claudio sin decisión", () => {
    const { api } = armarCobertura(entrada({ parametros: conObjetivo }));
    expect(api.infantil).toMatchObject({ aprobado: 0, claudio_sin_decision: 10_000 });
  });
  it("una aprobada (o aprobada con cambios) usa d_siguiente.valor y lleva «Aprobada»", () => {
    const { api } = armarCobertura(entrada({ laminas: [{ ...LAMINAS.A, estado: "aprobada_con_cambios" }] }));
    const a = api.lineas[0];
    expect([a.aprobada, a.total_siguiente, a.cierre, a.fuente]).toEqual([true, 6000, 5000, { cierre: "aprobado", siguiente: "aprobado" }]);
  });
  it("sin plan (Claudio nulo) la línea lleva sin_plan y venta 0; una apertura sin valor cuenta 0 con apertura_sin_valor", () => {
    const sp = lamina({ id: "sp", titulo: "Sin plan", genero_id: GEN.H, gml: [G.B], estado: "pendiente", aprobacion: null, claudio: { cierre: null, siguiente: null } });
    const ap = lamina({ id: "ap", titulo: "Apertura", genero_id: GEN.H, gml: [G.D], estado: "pendiente", aprobacion: null, claudio: { cierre: 800, siguiente: 1000 }, aperturas: [null] });
    const { api } = armarCobertura(entrada({ laminas: [sp, ap] }));
    const s = api.lineas.find((l) => l.lamina_id === "sp");
    expect(s?.avisos).toContain("sin_plan");
    expect(s?.venta.every((x) => x === 0)).toBe(true);
    const a = api.lineas.find((l) => l.lamina_id === "ap");
    expect([a?.total_siguiente, a?.avisos.includes("apertura_sin_valor")]).toEqual([1000, true]);
  });
  it("curva: sin filas propias usa la del subtotal (curva_de_grupo); sin proyección, plana y proyeccion_ausente", () => {
    const b = armarCobertura(entrada()).api.lineas.find((l) => l.lamina_id === "b");
    expect([b?.curva_origen, b?.avisos.includes("curva_de_grupo")]).toEqual(["grupo", true]);
    const sin = armarCobertura(entrada({ proyeccion: null })).api;
    expect(sin.lineas.every((l) => l.curva_origen === "plana")).toBe(true);
    expect(sin.avisos.map((a) => a.codigo)).toContain("proyeccion_ausente");
  });
});

describe("A-9 · tamaño de la respuesta con las partes por agrupación (ficha 16c §3.3)", () => {
  /**
   * Escenario de QA de la ficha 16 (212 × 3 y 300 × 2) con 4 agrupaciones por lámina, JSON del admin con los compradores aplicados. Medido el
   * 2026-12-12 con este generador: 212 × 3 = 402,3 KB (57,8 KB con gzip; 311,4 KB sin partes) y 300 × 2 = 491,7 KB (72,8 KB con gzip; 367,9 KB sin
   * partes), unos 110 bytes por parte. Umbral = lo medido + 15 %, siempre ≤ 600 KB; con gzip, el presupuesto de 80 KB. `qa` puede ajustarlo midiendo.
   */
  for (const [n, g, umbralKb] of [
    [212, 3, 463],
    [300, 2, 566],
  ] as const) {
    it(`${n} láminas × ${g} GML: bajo el umbral y con gzip ≤ 80 KB; venta de las partes a una décima y llegadas dispersas`, () => {
      const { entrada: e, asignaciones } = escenarioTamano(n, g);
      const api = aplicarResponsables(armarCobertura(e).api, asignaciones, PERFILES_QA);
      const json = JSON.stringify({ data: api });
      const kb = json.length / 1024;
      expect(kb).toBeLessThan(umbralKb);
      expect(kb).toBeLessThanOrEqual(600);
      expect(gzipSync(json).length / 1024).toBeLessThanOrEqual(80);
      const partes = api.lineas.flatMap((l) => l.por_agrupacion ?? []);
      expect(partes.length).toBeGreaterThan(n * 3);
      for (const p of partes) {
        for (const x of [...p[4], ...p[5]]) expect(String(x)).toMatch(/^\d+(\.\d)?$/);
        for (const ll of [p[2], p[3]]) {
          if (ll === null) continue;
          expect(ll.length).toBeGreaterThan(0);
          for (const [i, u] of ll) expect([Number.isInteger(i) && i >= 0 && i < api.meses.length, u > 0]).toEqual([true, true]);
        }
      }
    });
  }
});
