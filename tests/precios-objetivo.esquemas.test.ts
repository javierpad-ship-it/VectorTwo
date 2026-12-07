import { describe, expect, it } from "vitest";
import {
  armarCursorHistorial,
  guardarParametrosSchema,
  guardarPrecioObjetivoSchema,
  historialQuerySchema,
  importarPreciosObjetivoSchema,
  leerCursorHistorial,
  quitarPrecioObjetivoSchema,
} from "@/lib/precios-objetivo/esquemas";

/** Copia del objeto sin una clave (para probar claves obligatorias). */
const sinClave = <T extends Record<string, unknown>>(o: T, k: keyof T) => Object.fromEntries(Object.entries(o).filter(([c]) => c !== k));

const primerMensaje = (r: { success: boolean; error?: { issues: { message: string }[] } }) => r.error?.issues[0]?.message ?? "";

const GML = "11111111-1111-4111-8111-111111111111";
const AGRUPACION = "22222222-2222-4222-8222-222222222222";
const EVENTO = "33333333-3333-4333-8333-333333333333";

const PRECIO_VALIDO = {
  genero_mundo_linea_id: GML,
  agrupacion_marca_id: AGRUPACION,
  revision: null,
  pvp_maximo: 99.9,
  pvp_minimo: 49.9,
  marcaje: 2.5,
  nota: "PVP según competencia",
  parametros_version_vista: 1,
};

const PARAMETROS_V1 = {
  base_version: 1,
  factor_peru: 1,
  factor_panama: 1.25,
  factor_usa: 1.35,
  factor_europa: 1.3,
  factor_asia: 1.3,
  tipo_cambio_usd: 3.5,
  tipo_cambio_eur: 4.1,
  igv_pct: 18,
  nota: "Valores de Javier",
};

const FILA = { genero: "HOMBRE", mundo: "URBANO", linea: "DENIM", agrupacion_marca: "RECONOCIDO", pvp_maximo: "99.90", pvp_minimo: "49,90", marcaje: "2.5" };

describe("guardarPrecioObjetivoSchema", () => {
  it("acepta la definición válida y normaliza la nota", () => {
    const r = guardarPrecioObjetivoSchema.parse(PRECIO_VALIDO);
    expect(r).toMatchObject({ revision: null, pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5, nota: "PVP según competencia" });
    expect(guardarPrecioObjetivoSchema.parse({ ...PRECIO_VALIDO, nota: "   " }).nota).toBeNull();
    expect(guardarPrecioObjetivoSchema.parse({ ...PRECIO_VALIDO, nota: undefined }).nota).toBeNull();
    expect(guardarPrecioObjetivoSchema.parse({ ...PRECIO_VALIDO, nota: null }).nota).toBeNull();
    expect(guardarPrecioObjetivoSchema.parse({ ...PRECIO_VALIDO, revision: 3 }).revision).toBe(3);
  });

  it("R5 · PVP mínimo ≤ máximo, con el mensaje de la pantalla en pvp_minimo; igual es precio único", () => {
    const r = guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, pvp_minimo: 100 });
    expect(r.success).toBe(false);
    expect(primerMensaje(r)).toBe("El PVP mínimo no puede ser mayor que el máximo.");
    expect(r.error?.issues[0]?.path).toEqual(["pvp_minimo"]);
    expect(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, pvp_minimo: 99.9 }).success).toBe(true);
  });

  it("R5 · PVP en (0, 99 999.99], en sus bordes", () => {
    const pvp = (v: unknown) => guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, pvp_maximo: v, pvp_minimo: 0.01 });
    expect(pvp(0.01).success).toBe(true);
    expect(pvp(99_999.99).success).toBe(true);
    expect(primerMensaje(pvp(0))).toBe("El PVP debe ser mayor que 0.");
    expect(primerMensaje(pvp(-1))).toBe("El PVP debe ser mayor que 0.");
    expect(primerMensaje(pvp(100_000))).toBe("El PVP no puede superar 99,999.99.");
    expect(primerMensaje(pvp("99.90"))).toBe("El PVP debe ser un número.");
    expect(pvp(Number.NaN).success).toBe(false);
    expect(pvp(Number.POSITIVE_INFINITY).success).toBe(false);
  });

  it("los PVP se redondean a 2 decimales y el rango se mide sobre el redondeado (igual que el check)", () => {
    const r = guardarPrecioObjetivoSchema.parse({ ...PRECIO_VALIDO, pvp_maximo: 99.895, pvp_minimo: 1.005 });
    expect(r.pvp_maximo).toBe(99.9);
    expect(r.pvp_minimo).toBe(1.01);
    // 0.004 redondea a 0.00: no pasa (la base lo rechazaría).
    expect(primerMensaje(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, pvp_minimo: 0.004 }))).toBe("El PVP debe ser mayor que 0.");
    // 99 999.995 redondea a 100 000.00: no pasa.
    expect(primerMensaje(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, pvp_maximo: 99_999.995 }))).toBe("El PVP no puede superar 99,999.99.");
  });

  it("R5 · marcaje en (0, 20], redondeado a 3 decimales", () => {
    const m = (v: unknown) => guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, marcaje: v });
    expect(m(20).success).toBe(true);
    expect(m(0.001).success).toBe(true);
    expect(primerMensaje(m(0))).toBe("El marcaje debe ser mayor que 0.");
    expect(primerMensaje(m(0.0004))).toBe("El marcaje debe ser mayor que 0.");
    expect(primerMensaje(m(25))).toBe("El marcaje no puede superar 20.");
    expect(primerMensaje(m(null))).toBe("El marcaje debe ser un número.");
    const r = m(2.4999999);
    expect(r.success && r.data.marcaje).toBe(2.5);
    const r2 = m(2.5694);
    expect(r2.success && r2.data.marcaje).toBe(2.569);
  });

  it("R5 · el marcaje menor que 1 no bloquea", () => {
    expect(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, marcaje: 0.8 }).success).toBe(true);
  });

  it("R5 · nota hasta 200 caracteres", () => {
    expect(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, nota: "x".repeat(200) }).success).toBe(true);
    expect(primerMensaje(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, nota: "x".repeat(201) }))).toBe("La nota no puede superar 200 caracteres.");
  });

  it("revisión: clave obligatoria, nula o entero ≥ 1 (I4)", () => {
    expect(guardarPrecioObjetivoSchema.safeParse(sinClave(PRECIO_VALIDO, "revision")).success).toBe(false);
    expect(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, revision: 0 }).success).toBe(false);
    expect(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, revision: 1.5 }).success).toBe(false);
  });

  it("ids uuid, versión vista obligatoria y objeto estricto", () => {
    expect(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, genero_mundo_linea_id: "x" }).success).toBe(false);
    expect(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, agrupacion_marca_id: "x" }).success).toBe(false);
    expect(guardarPrecioObjetivoSchema.safeParse(sinClave(PRECIO_VALIDO, "parametros_version_vista")).success).toBe(false);
    expect(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, parametros_version_vista: 0 }).success).toBe(false);
    expect(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, objetivo_usa_max: 7.17 }).success).toBe(false);
    expect(guardarPrecioObjetivoSchema.safeParse({ ...PRECIO_VALIDO, activo: false }).success).toBe(false);
  });
});

describe("quitarPrecioObjetivoSchema", () => {
  it("exige una revisión entera ≥ 1 y nada más", () => {
    expect(quitarPrecioObjetivoSchema.parse({ revision: 2 })).toEqual({ revision: 2 });
    expect(quitarPrecioObjetivoSchema.safeParse({}).success).toBe(false);
    expect(quitarPrecioObjetivoSchema.safeParse({ revision: 0 }).success).toBe(false);
    expect(quitarPrecioObjetivoSchema.safeParse({ revision: null }).success).toBe(false);
    expect(quitarPrecioObjetivoSchema.safeParse({ revision: 2, motivo: "x" }).success).toBe(false);
  });
});

describe("importarPreciosObjetivoSchema", () => {
  const cuerpo = (extra: Record<string, unknown> = {}) => ({ modo: "previsualizar", archivo_nombre: "precios.xlsx", filas: [FILA], ...extra });

  it("previsualizar sin huella; las celdas faltantes quedan en vacío", () => {
    const r = importarPreciosObjetivoSchema.parse(cuerpo({ filas: [{ genero: "H", mundo: "U", linea: "D", agrupacion_marca: "R" }] }));
    expect(r.filas[0]).toEqual({ genero: "H", mundo: "U", linea: "D", agrupacion_marca: "R", pvp_maximo: "", pvp_minimo: "", marcaje: "", nota: "" });
    expect(r.huella_previa).toBeUndefined();
  });

  it("aplicar exige huella_previa (md5) y parametros_version_vista", () => {
    const sinNada = importarPreciosObjetivoSchema.safeParse(cuerpo({ modo: "aplicar" }));
    expect(sinNada.success).toBe(false);
    expect(sinNada.error?.issues.map((i) => i.path[0]).sort()).toEqual(["huella_previa", "parametros_version_vista"]);
    expect(primerMensaje(sinNada)).toMatch(/Previsualiza/);
    const huella = "0123456789abcdef0123456789abcdef";
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ modo: "aplicar", huella_previa: huella, parametros_version_vista: 1 })).success).toBe(true);
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ modo: "aplicar", huella_previa: "ABC", parametros_version_vista: 1 })).success).toBe(false);
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ modo: "aplicar", huella_previa: huella.toUpperCase(), parametros_version_vista: 1 })).success).toBe(false);
  });

  it("entre 1 y 5 000 filas", () => {
    expect(primerMensaje(importarPreciosObjetivoSchema.safeParse(cuerpo({ filas: [] })))).toBe("No hay filas que importar.");
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ filas: Array.from({ length: 5_000 }, () => FILA) })).success).toBe(true);
    expect(primerMensaje(importarPreciosObjetivoSchema.safeParse(cuerpo({ filas: Array.from({ length: 5_001 }, () => FILA) })))).toBe(
      "Se admiten hasta 5 000 filas por importación.",
    );
  });

  it("modo, archivo, celdas de texto con tope y filas estrictas", () => {
    expect(primerMensaje(importarPreciosObjetivoSchema.safeParse(cuerpo({ modo: "borrar" })))).toBe("El modo debe ser previsualizar o aplicar.");
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ archivo_nombre: "  " })).success).toBe(false);
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ archivo_nombre: "x".repeat(201) })).success).toBe(false);
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ filas: [{ ...FILA, pvp_maximo: 99.9 }] })).success).toBe(false);
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ filas: [{ ...FILA, genero: undefined }] })).success).toBe(false);
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ filas: [{ ...FILA, linea: "x".repeat(301) }] })).success).toBe(false);
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ filas: [{ ...FILA, estado: "DEFINIDA" }] })).success).toBe(false);
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ extra: 1 })).success).toBe(false);
  });

  it("una nota de más de 200 pasa el esquema: es el error de fila nota_larga del importador", () => {
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ filas: [{ ...FILA, nota: "x".repeat(500) }] })).success).toBe(true);
    expect(importarPreciosObjetivoSchema.safeParse(cuerpo({ filas: [{ ...FILA, nota: "x".repeat(1_001) }] })).success).toBe(false);
  });
});

describe("guardarParametrosSchema", () => {
  it("acepta la v1 y normaliza la nota", () => {
    expect(guardarParametrosSchema.parse(PARAMETROS_V1)).toEqual(PARAMETROS_V1);
    expect(guardarParametrosSchema.parse({ ...PARAMETROS_V1, nota: "" }).nota).toBeNull();
    expect(guardarParametrosSchema.parse(sinClave(PARAMETROS_V1, "nota")).nota).toBeNull();
  });

  it("R5 · factores entre 0.5 y 5 (los cinco)", () => {
    for (const campo of ["factor_peru", "factor_panama", "factor_usa", "factor_europa", "factor_asia"]) {
      expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, [campo]: 0.5 }).success, campo).toBe(true);
      expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, [campo]: 5 }).success, campo).toBe(true);
      expect(primerMensaje(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, [campo]: 0.49 }))).toBe("El factor debe estar entre 0.5 y 5.");
      expect(primerMensaje(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, [campo]: 5.01 }))).toBe("El factor debe estar entre 0.5 y 5.");
    }
  });

  it("R5 · tipos de cambio entre 0.5 y 20", () => {
    for (const campo of ["tipo_cambio_usd", "tipo_cambio_eur"]) {
      expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, [campo]: 0.5 }).success, campo).toBe(true);
      expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, [campo]: 20 }).success, campo).toBe(true);
      expect(primerMensaje(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, [campo]: 0.4 }))).toBe("El tipo de cambio debe estar entre 0.5 y 20.");
      expect(primerMensaje(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, [campo]: 20.01 }))).toBe("El tipo de cambio debe estar entre 0.5 y 20.");
    }
  });

  it("R5 · IGV entre 0 y 100 (se guarda 18, no 0,18)", () => {
    expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, igv_pct: 0 }).success).toBe(true);
    expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, igv_pct: 100 }).success).toBe(true);
    expect(primerMensaje(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, igv_pct: -1 }))).toBe("El IGV debe estar entre 0 y 100.");
    expect(primerMensaje(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, igv_pct: 100.01 }))).toBe("El IGV debe estar entre 0 y 100.");
  });

  it("redondea a la precisión de cada columna antes de medir el rango (3 · 4 · 2 decimales)", () => {
    const r = guardarParametrosSchema.parse({ ...PARAMETROS_V1, factor_usa: 1.3505, tipo_cambio_usd: 3.50005, igv_pct: 18.005 });
    expect(r.factor_usa).toBe(1.351);
    expect(r.tipo_cambio_usd).toBe(3.5001);
    expect(r.igv_pct).toBe(18.01);
    // 4.9996 → 5.000 pasa; 0.4996 → 0.500 pasa.
    expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, factor_asia: 5.0004 }).success).toBe(true);
    expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, factor_asia: 0.4996 }).success).toBe(true);
  });

  it("base_version entera ≥ 1, sin moneda por origen ni claves extra (R17)", () => {
    expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, base_version: 0 }).success).toBe(false);
    expect(guardarParametrosSchema.safeParse(sinClave(PARAMETROS_V1, "base_version")).success).toBe(false);
    expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, moneda_usa: "EUR" }).success).toBe(false);
    expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, factor_importacion: 1.3 }).success).toBe(false);
    expect(guardarParametrosSchema.safeParse({ ...PARAMETROS_V1, nota: "x".repeat(201) }).success).toBe(false);
  });
});

describe("historialQuerySchema y cursor", () => {
  it("sin nada: límite 200", () => {
    expect(historialQuerySchema.parse({})).toEqual({ limite: 200 });
  });

  it("límite como texto entre 1 y 200", () => {
    expect(historialQuerySchema.parse({ limite: "50" }).limite).toBe(50);
    expect(historialQuerySchema.safeParse({ limite: "0" }).success).toBe(false);
    expect(historialQuerySchema.safeParse({ limite: "201" }).success).toBe(false);
    expect(historialQuerySchema.safeParse({ limite: "1.5" }).success).toBe(false);
    expect(historialQuerySchema.safeParse({ limite: "abc" }).success).toBe(false);
  });

  it("filtros por combinación y por lote con uuid; claves extra no", () => {
    expect(historialQuerySchema.parse({ precio_objetivo_id: GML, lote_id: AGRUPACION })).toMatchObject({ precio_objetivo_id: GML, lote_id: AGRUPACION });
    expect(historialQuerySchema.safeParse({ precio_objetivo_id: "x" }).success).toBe(false);
    expect(historialQuerySchema.safeParse({ lote_id: "x" }).success).toBe(false);
    expect(historialQuerySchema.safeParse({ offset: "200" }).success).toBe(false);
  });

  it("el cursor de PostgREST va y vuelve", () => {
    const created_at = "2026-12-07T15:04:05.123456+00:00";
    const c = armarCursorHistorial({ created_at, id: EVENTO });
    expect(c).toBe(`${created_at}|${EVENTO}`);
    expect(leerCursorHistorial(c)).toEqual({ created_at, id: EVENTO });
    expect(historialQuerySchema.parse({ antes: c }).antes).toEqual({ created_at, id: EVENTO });
    expect(leerCursorHistorial(`2026-12-07T15:04:05Z|${EVENTO.toUpperCase()}`)).toEqual({ created_at: "2026-12-07T15:04:05Z", id: EVENTO });
  });

  it("un cursor mal formado da 400 con mensaje claro (y nada que pueda colarse en un filtro)", () => {
    for (const malo of [
      "",
      "abc",
      EVENTO,
      `2026-12-07|${EVENTO}`,
      `2026-12-07T15:04:05+00:00|no-uuid`,
      `2026-12-07T15:04:05+00:00|${EVENTO}|x`,
      `2026-12-07T15:04:05+00:00),id.gt.0|${EVENTO}`,
      `2026-13-45T99:99:99+00:00|${EVENTO}`,
    ]) {
      expect(leerCursorHistorial(malo), malo).toBeNull();
      const r = historialQuerySchema.safeParse({ antes: malo });
      expect(r.success, malo).toBe(false);
    }
    expect(primerMensaje(historialQuerySchema.safeParse({ antes: "abc" }))).toBe("El cursor del historial no es válido: recarga la lista.");
  });
});
