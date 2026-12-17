import { describe, expect, it } from "vitest";
import { guardarParametrosNecesidadesSchema, MENSAJES_NECESIDADES, necesidadesQuerySchema, parametrosCalculoSchema, tieneUnDecimal } from "@/lib/necesidades/esquemas";

/**
 * Ficha 08l, §3.1, §3.2 y §3.4: los esquemas de la consulta, de la barra (URL) y del `PUT` de predeterminados. F-K y P0 (Javier, 2026-12-16):
 * el objetivo puede ser igual al punto de reposición; solo es error que sea menor. R13: el `PUT` no acepta ajustes ni el interruptor.
 */

const CUERPO = { base_version: 1, objetivo: 6, reposicion: 3, desde_offset: 1, hasta_offset: 7, lead_meses: 2, base_venta: "decidido_o_propuesto" };
const mensajes = (r: { success: boolean; error?: { issues: { message: string }[] } }) => (r.success ? [] : (r.error?.issues ?? []).map((i) => i.message));

describe("GET /api/necesidades: ?base=", () => {
  it("acepta las dos bases y su ausencia; cualquier otra es inválida", () => {
    expect(necesidadesQuerySchema.parse({})).toEqual({});
    expect(necesidadesQuerySchema.parse({ base: "solo_decididas" }).base).toBe("solo_decididas");
    expect(necesidadesQuerySchema.safeParse({ base: "todas" }).success).toBe(false);
  });
});

describe("parámetros de cálculo (barra y URL)", () => {
  it("convierte números de la URL y deja el interruptor encendido salvo sin_oc=0", () => {
    const r = parametrosCalculoSchema.parse({ objetivo: "6.5", reposicion: "3", desde: "2027-01", hasta: "2027-07", primer_mes: "2027-02" });
    expect(r).toMatchObject({ objetivo: 6.5, reposicion: 3, sin_oc: true });
    expect(parametrosCalculoSchema.parse({ sin_oc: "0" }).sin_oc).toBe(false);
  });
  it("F-K: objetivo 4 con reposición 5, «desde» posterior a «hasta» y primer mes fuera dan los textos de la barra", () => {
    expect(mensajes(parametrosCalculoSchema.safeParse({ objetivo: "4", reposicion: "5" }))).toEqual([MENSAJES_NECESIDADES.objetivoMenor]);
    expect(mensajes(parametrosCalculoSchema.safeParse({ desde: "2027-08", hasta: "2027-07" }))).toEqual([MENSAJES_NECESIDADES.desdePosterior]);
    expect(mensajes(parametrosCalculoSchema.safeParse({ hasta: "2027-07", primer_mes: "2027-09" }))).toEqual([MENSAJES_NECESIDADES.primerMesFuera]);
    expect(MENSAJES_NECESIDADES.objetivoMenor).toBe("El objetivo no puede ser menor que el punto de reposición");
  });
  it("P0: objetivo 6 con reposición 6 es válido", () => {
    expect(parametrosCalculoSchema.safeParse({ objetivo: "6", reposicion: "6" }).success).toBe(true);
  });
  it("rangos, un decimal y meses aaaa-mm", () => {
    for (const q of [{ objetivo: "3.9" }, { objetivo: "12.1" }, { reposicion: "0.9" }, { reposicion: "6.5" }, { objetivo: "6.25" }, { desde: "2027-13" }, { hasta: "2027-1" }, { objetivo: "seis" }]) {
      expect(parametrosCalculoSchema.safeParse(q).success, JSON.stringify(q)).toBe(false);
    }
    expect(tieneUnDecimal(6.1)).toBe(true);
    expect(tieneUnDecimal(0.3 * 3)).toBe(true);
    expect(tieneUnDecimal(6.15)).toBe(false);
  });
});

describe("PUT /api/necesidades/parametros: cuerpo estricto", () => {
  it("acepta la semilla y recorta la nota; vacía queda en null", () => {
    expect(guardarParametrosNecesidadesSchema.parse({ ...CUERPO, nota: "  para el verano  " }).nota).toBe("para el verano");
    expect(guardarParametrosNecesidadesSchema.parse({ ...CUERPO, nota: "   " }).nota).toBeNull();
    expect(guardarParametrosNecesidadesSchema.parse(CUERPO).nota).toBeNull();
  });
  it("F-K / P0: objetivo menor que la reposición es 400; igual es válido", () => {
    expect(mensajes(guardarParametrosNecesidadesSchema.safeParse({ ...CUERPO, objetivo: 4, reposicion: 5 }))).toEqual([MENSAJES_NECESIDADES.objetivoMenor]);
    expect(guardarParametrosNecesidadesSchema.safeParse({ ...CUERPO, objetivo: 6, reposicion: 6 }).success).toBe(true);
  });
  it("desde_offset ≤ hasta_offset y lead_meses ≤ hasta_offset; un lead menor que desde es válido (R9)", () => {
    expect(mensajes(guardarParametrosNecesidadesSchema.safeParse({ ...CUERPO, desde_offset: 8 }))).toEqual([MENSAJES_NECESIDADES.desdePosterior]);
    expect(mensajes(guardarParametrosNecesidadesSchema.safeParse({ ...CUERPO, lead_meses: 9 }))).toEqual([MENSAJES_NECESIDADES.leadPosterior]);
    expect(guardarParametrosNecesidadesSchema.safeParse({ ...CUERPO, desde_offset: 3, lead_meses: 0 }).success).toBe(true);
  });
  it("R13: un cuerpo con ajuste, con el interruptor o con el actor da 400 (strictObject)", () => {
    for (const extra of [{ ajuste: { "2027-01": 100 } }, { incluir_sin_oc: false }, { sin_oc: "0" }, { perfil_id: "x" }, { usuario_nombre: "Otro" }]) {
      expect(guardarParametrosNecesidadesSchema.safeParse({ ...CUERPO, ...extra }).success, JSON.stringify(extra)).toBe(false);
    }
  });
  it("tipos y rangos: enteros en los offsets, versión ≥ 1, nota ≤ 200, base conocida", () => {
    for (const cambio of [{ base_version: 0 }, { base_version: 1.5 }, { desde_offset: 1.5 }, { hasta_offset: 24 }, { lead_meses: -1 }, { objetivo: 12.5 }, { reposicion: 3.25 }, { base_venta: "todas" }, { nota: "x".repeat(201) }, { objetivo: "6" }]) {
      expect(guardarParametrosNecesidadesSchema.safeParse({ ...CUERPO, ...cambio }).success, JSON.stringify(cambio)).toBe(false);
    }
  });
});

describe("08l2 · parámetros de las líneas de temporada (§3.2 y §3.4)", () => {
  it("URL: agotar solo se apaga con 0; los fines son meses 1–12; obj_fuera de 1 a 12 con un decimal", () => {
    expect(parametrosCalculoSchema.parse({}).agotar).toBe(true);
    expect(parametrosCalculoSchema.parse({ agotar: "0" }).agotar).toBe(false);
    expect(parametrosCalculoSchema.parse({ agotar: "1" }).agotar).toBe(true);
    expect(parametrosCalculoSchema.safeParse({ agotar: "no" }).success).toBe(false);
    expect(parametrosCalculoSchema.parse({ fin_ver: "3", fin_inv: "12", obj_fuera: "4.5" })).toMatchObject({ fin_ver: 3, fin_inv: 12, obj_fuera: 4.5 });
    for (const malo of [{ fin_ver: "0" }, { fin_ver: "13" }, { fin_inv: "2.5" }, { obj_fuera: "0.9" }, { obj_fuera: "12.1" }, { obj_fuera: "4.55" }, { obj_fuera: "abc" }]) {
      expect(parametrosCalculoSchema.safeParse(malo).success, JSON.stringify(malo)).toBe(false);
    }
    const r = parametrosCalculoSchema.safeParse({ fin_ver: "13", obj_fuera: "12.1" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const mensajes = r.error.issues.map((i) => i.message);
      expect(mensajes).toContain(MENSAJES_NECESIDADES.finVeranoRango);
      expect(mensajes).toContain(MENSAJES_NECESIDADES.objetivoFueraRango);
    }
  });

  it("sin refine cruzado nuevo: obj_fuera menor que la reposición es válido", () => {
    expect(parametrosCalculoSchema.safeParse({ objetivo: "6", reposicion: "3", obj_fuera: "2" }).success).toBe(true);
  });

  it("PUT: las tres claves son opcionales (un cuerpo de la 0.37 sigue siendo válido) y no se agregan si faltan", () => {
    const sin = guardarParametrosNecesidadesSchema.parse(CUERPO);
    expect("fin_verano" in sin || "fin_invierno" in sin || "objetivo_fuera" in sin).toBe(false);
    expect(guardarParametrosNecesidadesSchema.parse({ ...CUERPO, fin_verano: 3, fin_invierno: 8, objetivo_fuera: 4.5 })).toMatchObject({ fin_verano: 3, fin_invierno: 8, objetivo_fuera: 4.5 });
  });

  it("PUT: rangos, enteros y un decimal; agotar, temp o una corrección de temporada en el cuerpo dan 400", () => {
    for (const cambio of [{ fin_verano: 0 }, { fin_verano: 13 }, { fin_invierno: 4.5 }, { objetivo_fuera: 0.5 }, { objetivo_fuera: 12.1 }, { objetivo_fuera: 4.55 }, { objetivo_fuera: "5" }]) {
      expect(guardarParametrosNecesidadesSchema.safeParse({ ...CUERPO, ...cambio }).success, JSON.stringify(cambio)).toBe(false);
    }
    for (const extra of [{ agotar: false }, { agotar: "0" }, { temp: "verano" }, { temporadas: { x: "verano" } }]) {
      expect(guardarParametrosNecesidadesSchema.safeParse({ ...CUERPO, ...extra }).success, JSON.stringify(extra)).toBe(false);
    }
  });
});
