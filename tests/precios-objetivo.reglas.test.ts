import { describe, expect, it } from "vitest";
import { CELDA_INVALIDA, leerDecimalCelda } from "@/lib/api/celdas";
import {
  armarTabla,
  avisoParametros,
  clavesDeJson,
  errorDeMotivo,
  leerRespuestaGuardar,
  leerRespuestaImportar,
  leerRespuestaParametros,
  leerRespuestaQuitar,
  paresConUnidades,
  valoresDe,
  type EntradaTabla,
  type FilaPrecioDb,
} from "@/lib/precios-objetivo/reglas";
import type { ParametrosTeoricosApi } from "@/lib/precios-objetivo/tipos-api";

const PARAMS: ParametrosTeoricosApi = {
  version: 1,
  factor_peru: 1,
  factor_panama: 1.25,
  factor_usa: 1.35,
  factor_europa: 1.3,
  factor_asia: 1.3,
  tipo_cambio_usd: 3.5,
  tipo_cambio_eur: 4.1,
  igv_pct: 18,
  nota: null,
  usuario_nombre: "Sistema",
  created_at: "2026-12-05T10:00:00+00:00",
};

describe("R12 · leerDecimalCelda", () => {
  it("lee los formatos de la ficha", () => {
    expect(leerDecimalCelda("2.4999999", 3)).toBe(2.5);
    expect(leerDecimalCelda("1,299.90", 2)).toBe(1299.9);
    expect(leerDecimalCelda("99,90", 2)).toBe(99.9);
    expect(leerDecimalCelda("99,9", 2)).toBe(99.9);
    expect(leerDecimalCelda("S/ 99.90", 2)).toBe(99.9);
    expect(leerDecimalCelda("S/. 99.90", 2)).toBe(99.9);
    expect(leerDecimalCelda("US$ 7.74", 2)).toBe(7.74);
    expect(leerDecimalCelda("$7.74", 2)).toBe(7.74);
    expect(leerDecimalCelda("6.35 €", 2)).toBe(6.35);
    expect(leerDecimalCelda("12 345.5", 2)).toBe(12345.5);
    expect(leerDecimalCelda("1.005", 2)).toBe(1.01);
    expect(leerDecimalCelda(2.4999999, 3)).toBe(2.5);
    expect(leerDecimalCelda("0", 2)).toBe(0);
  });

  it("vacío es null; negativo, texto, signo suelto y comas ambiguas son inválidos", () => {
    expect(leerDecimalCelda("", 2)).toBeNull();
    expect(leerDecimalCelda("   ", 2)).toBeNull();
    expect(leerDecimalCelda(null, 2)).toBeNull();
    for (const malo of ["-5", "abc", "1,2,3", "-", "S/", "+3", "2,569", "1,299", "99.", ".5", "1e3", "12,34.5"]) {
      expect(leerDecimalCelda(malo, 2), malo).toBe(CELDA_INVALIDA);
    }
    expect(leerDecimalCelda(-1, 2)).toBe(CELDA_INVALIDA);
    expect(leerDecimalCelda(Number.NaN, 2)).toBe(CELDA_INVALIDA);
  });
});

describe("errorDeMotivo: motivos de las funciones → HTTP", () => {
  it("cada motivo con su status y su código; uno desconocido es 500 genérico", () => {
    expect(
      ["gml_no_encontrado", "agrupacion_no_encontrada", "combinacion_no_vigente", "precio_cambio", "no_encontrado", "ya_quitado", "precios_cambiaron", "parametros_cambiaron", "demasiadas_filas"].map(
        (m) => [m, errorDeMotivo(m).status]
      )
    ).toEqual([
      ["gml_no_encontrado", 404],
      ["agrupacion_no_encontrada", 404],
      ["combinacion_no_vigente", 409],
      ["precio_cambio", 409],
      ["no_encontrado", 404],
      ["ya_quitado", 409],
      ["precios_cambiaron", 409],
      ["parametros_cambiaron", 409],
      ["demasiadas_filas", 400],
    ]);
    expect(errorDeMotivo("precio_cambio")).toEqual({ status: 409, codigo: "precio_cambio", mensaje: "Alguien guardó este precio mientras lo editabas. Recarga para ver lo último." });
    expect(errorDeMotivo("otro")).toMatchObject({ status: 500, codigo: "error_interno" });
    expect(errorDeMotivo(undefined).status).toBe(500);
  });
});

describe("lectura de las respuestas de las funciones", () => {
  const fila = { id: "p1", genero_mundo_linea_id: "g", agrupacion_marca_id: "a", pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5, nota: null, revision: 2, activo: true, updated_by_id: null, updated_by_nombre: "P", created_at: "t", updated_at: "t" };

  it("guardar: ok con acción, fila y versión; rechazo con motivo; forma rara = rechazo desconocido", () => {
    expect(leerRespuestaGuardar({ ok: true, accion: "reactivar", definicion: fila, parametros_version: 3 })).toMatchObject({ ok: true, accion: "reactivar", parametros_version: 3, fila: { id: "p1", revision: 2 } });
    expect(leerRespuestaGuardar({ ok: false, motivo: "precio_cambio", revision: 4 })).toEqual({ ok: false, motivo: "precio_cambio", claves: [] });
    expect(leerRespuestaGuardar({ ok: true, accion: "otra", definicion: fila, parametros_version: 3 })).toMatchObject({ ok: false, motivo: null });
    expect(leerRespuestaGuardar(null)).toMatchObject({ ok: false });
  });

  it("quitar, importar (claves ordenadas → `<gml>|<agrupación>`) y parámetros", () => {
    expect(leerRespuestaQuitar({ ok: true, definicion: { ...fila, activo: false }, parametros_version: 1 })).toMatchObject({ ok: true, fila: { activo: false } });
    expect(leerRespuestaQuitar({ ok: false, motivo: "ya_quitado", revision: 2 })).toMatchObject({ ok: false, motivo: "ya_quitado" });
    expect(leerRespuestaImportar({ ok: true, lote_id: "l1", parametros_version: 2, conteos: { crear: 1, editar: 2, reactivar: 0, sin_cambios: 0 } })).toEqual({
      ok: true,
      lote_id: "l1",
      parametros_version: 2,
      conteos: { crear: 1, editar: 2, reactivar: 0, sin_cambios: 0 },
    });
    expect(leerRespuestaImportar({ ok: false, motivo: "precios_cambiaron", claves: [{ gml_id: "g1", agrupacion_marca_id: "a1" }, { gml_id: "g2", agrupacion_marca_id: "a2" }] })).toEqual({
      ok: false,
      motivo: "precios_cambiaron",
      claves: ["g1|a1", "g2|a2"],
    });
    expect(clavesDeJson([{ gml_id: "g" }, "x", null])).toEqual([]);
    const vig = { id: "v", version: 2, factor_peru: 1, factor_panama: 1.25, factor_usa: 1.35, factor_europa: 1.3, factor_asia: 1.3, tipo_cambio_usd: 3.6, tipo_cambio_eur: 4.1, igv_pct: 18, nota: "n", perfil_id: null, usuario_nombre: "P", created_at: "t" };
    expect(leerRespuestaParametros({ ok: true, accion: "guardada", vigente: vig })).toMatchObject({ ok: true, accion: "guardada", fila: { version: 2, tipo_cambio_usd: 3.6 } });
    expect(leerRespuestaParametros({ ok: false, motivo: "parametros_cambiaron", version: 3 })).toMatchObject({ ok: false, motivo: "parametros_cambiaron" });
  });

  it("valoresDe acepta números en texto y rechaza formas incompletas", () => {
    expect(valoresDe({ pvp_maximo: "99.90", pvp_minimo: 49.9, marcaje: 2.5, nota: null, activo: false })).toEqual({ pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5, nota: null, activo: false });
    expect(valoresDe({ pvp_maximo: 1 })).toBeNull();
    expect(valoresDe(null)).toBeNull();
  });
});

describe("I10 · avisoParametros", () => {
  it("la vigente solo si la versión vista es otra", () => {
    expect(avisoParametros(1, PARAMS)).toBeNull();
    expect(avisoParametros(undefined, PARAMS)).toBeNull();
    expect(avisoParametros(1, { ...PARAMS, version: 3 })).toMatchObject({ version: 3 });
  });
});

describe("R13 · paresConUnidades", () => {
  const h = { desde: "2026-12", hasta: "2027-12" };
  const meses = (pos: Record<number, number>) => Array.from({ length: 12 }, (_, i) => pos[i + 1] ?? 0);

  it("suma todas las filas del par por mes y exige algún mes > 0 dentro del horizonte; meses nulo cuenta 0", () => {
    const pares = paresConUnidades(
      [
        { gml_id: "g1", agrupacion_marca_id: "a", anios: [{ anio: 2026, meses: meses({ 12: 1 }) }] },
        { gml_id: "g2", agrupacion_marca_id: "a", anios: [{ anio: 2026, meses: meses({ 11: 50 }) }, { anio: 2028, meses: meses({ 1: 5 }) }] },
        { gml_id: "g3", agrupacion_marca_id: "a", anios: [{ anio: 2027, meses: null }] },
        { gml_id: "g4", agrupacion_marca_id: "a", anios: [{ anio: 2027, meses: meses({ 3: 4 }) }] },
        { gml_id: "g4", agrupacion_marca_id: "a", anios: [{ anio: 2027, meses: meses({ 3: -4 }) }] },
        { gml_id: "g5", agrupacion_marca_id: "a", anios: [{ anio: 2027, meses: [null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2] }] },
      ],
      h
    );
    expect([...pares].sort()).toEqual(["g1|a", "g5|a"]);
  });
});

describe("R6 · armarTabla", () => {
  const pieza = (id: string, nombre: string, activo = true, orden = 0) => ({ id, codigo: id.toUpperCase(), nombre, activo, orden });
  const def = (gml: string, agr: string, activo = true): FilaPrecioDb => ({
    id: `p-${gml}-${agr}`,
    genero_mundo_linea_id: gml,
    agrupacion_marca_id: agr,
    pvp_maximo: 99.9,
    pvp_minimo: 49.9,
    marcaje: 2.5,
    nota: null,
    revision: 1,
    activo,
    updated_by_id: null,
    updated_by_nombre: null,
    created_at: "",
    updated_at: "",
  });
  const entrada = (definiciones: FilaPrecioDb[], paresEnPlan: Set<string> = new Set()): EntradaTabla => ({
    parametros: PARAMS,
    generos: [pieza("gm", "MUJER", true, 2), pieza("gh", "HOMBRE", true, 1)],
    mundos: [pieza("mu", "URBANO", true, 1)],
    lineas: [pieza("lz", "ZAPATILLAS"), pieza("ld", "DENIM"), pieza("lv", "VIEJA", false)],
    nodos: [
      { id: "n1", genero_id: "gm", mundo_id: "mu", linea_id: "ld", activo: true },
      { id: "n2", genero_id: "gh", mundo_id: "mu", linea_id: "lz", activo: true },
      { id: "n3", genero_id: "gh", mundo_id: "mu", linea_id: "ld", activo: false },
      { id: "n4", genero_id: "gh", mundo_id: "mu", linea_id: "lv", activo: true },
    ],
    agrupaciones: [pieza("ar", "RECONOCIDO", true, 4), pieza("au", "ULTRA LOW", true, 1), pieza("ai", "INACTIVA", false, 2)],
    definiciones,
    plan: null,
    paresEnPlan,
  });

  it("producto de vigentes × activas en orden estable; definidas activas no vigentes al final de su grupo; quitadas no vigentes no salen", () => {
    const t = armarTabla(entrada([def("n1", "ar"), def("n2", "au", false), def("n3", "ar"), def("n4", "au", false), def("n1", "ai")], new Set(["n2|ar", "n1|ar", "n4|au"])));
    expect(t.filas.map((f) => [f.gml_id, f.agrupacion_marca_id, f.vigente, f.en_plan, f.definicion?.activo ?? null])).toEqual([
      ["n3", "ar", false, false, true],
      ["n2", "au", true, false, false],
      ["n2", "ar", true, true, null],
      ["n1", "au", true, false, null],
      ["n1", "ai", false, false, true],
      ["n1", "ar", true, true, true],
    ]);
    expect(t.totales).toEqual({ combinaciones: 4, definidas: 1, sin_definir: 3, en_plan_sin_definir: 1, no_vigentes: 2 });
    expect(t.catalogos.generos.map((g) => g.nombre)).toEqual(["HOMBRE", "MUJER"]);
    expect(t.catalogos.lineas.map((l) => l.nombre)).toEqual(["DENIM", "ZAPATILLAS"]);
    expect(t.catalogos.agrupaciones.map((a) => [a.nombre, a.orden])).toEqual([
      ["ULTRA LOW", 1],
      ["INACTIVA", 2],
      ["RECONOCIDO", 4],
    ]);
  });
});
