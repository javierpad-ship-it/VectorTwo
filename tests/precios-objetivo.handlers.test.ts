import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { IDS, bd, comoRol, fixtureBase, marca, reiniciar, type Fila } from "./precios-objetivo.fake-db";

// SEG 1 (D-08): los guards REALES leen `headers()` para el chequeo de origen; fuera de una petición de Next se simula vacío (sin
// `Sec-Fetch-Site` ni `Origin`, que pasa). El rechazo por origen lo prueba tests/seg1.guard-origen.test.ts.
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

vi.mock("@/lib/supabase/server", async () => {
  const { servidorFalso } = await import("./precios-objetivo.fake-db");
  return { supabaseServer: async () => servidorFalso() };
});
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./precios-objetivo.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});

import { GET as leerTabla, POST as guardar } from "@/app/api/precios-objetivo/route";
import { POST as quitar } from "@/app/api/precios-objetivo/[id]/quitar/route";
import { GET as historial } from "@/app/api/precios-objetivo/historial/route";
import { POST as importar } from "@/app/api/precios-objetivo/importar/route";
import { GET as leerParametros, POST as guardarParametros } from "@/app/api/precios-objetivo/parametros/route";
import type {
  GuardarParametrosApi,
  GuardarPrecioObjetivoApi,
  HistorialPreciosApi,
  ParametrosPreciosApi,
  QuitarPrecioObjetivoApi,
  ReporteImportacionPreciosApi,
  TablaPreciosObjetivoApi,
} from "@/lib/precios-objetivo/tipos-api";

const URL_BASE = "http://localhost/api/precios-objetivo";
const post = (ruta: string, cuerpo: unknown) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
const get = (ruta = "") => new NextRequest(`${URL_BASE}${ruta}`);
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
type Cuerpo<T> = { status: number; data: T; error?: string; codigo?: string; claves?: string[] };
const leer = async <T>(r: Response): Promise<Cuerpo<T>> => ({ status: r.status, ...((await r.json()) as Omit<Cuerpo<T>, "status">) });

const TABLAS_DE_DATOS = (t: string) => t !== "perfiles";

const definir = (o: Partial<{ gml: string; agr: string; revision: number | null; max: number; min: number; marcaje: number; nota: string | null; vista: number }> = {}) =>
  post("", {
    genero_mundo_linea_id: o.gml ?? IDS.gmlDenim,
    agrupacion_marca_id: o.agr ?? IDS.reconocido,
    revision: o.revision === undefined ? null : o.revision,
    pvp_maximo: o.max ?? 99.9,
    pvp_minimo: o.min ?? 49.9,
    marcaje: o.marcaje ?? 2.5,
    nota: o.nota ?? null,
    parametros_version_vista: o.vista ?? 1,
  });

beforeEach(() => {
  reiniciar();
  comoRol("planner");
});

describe("guards (R18): lecturas para los tres roles, escrituras solo admin y planner", () => {
  const escrituras: [string, () => Promise<Response>][] = [
    ["POST /api/precios-objetivo", () => guardar(definir())],
    ["POST /api/precios-objetivo/[id]/quitar", () => quitar(post(`/${IDS.gmlDenim}/quitar`, { revision: 1 }), ctx(IDS.gmlDenim))],
    ["POST /api/precios-objetivo/importar", () => importar(post("/importar", { modo: "previsualizar", archivo_nombre: "a.xlsx", filas: [] }))],
    ["POST /api/precios-objetivo/parametros", () => guardarParametros(post("/parametros", { base_version: 1 }))],
  ];
  const lecturas: [string, () => Promise<Response>][] = [
    ["GET /api/precios-objetivo", () => leerTabla()],
    ["GET /api/precios-objetivo/historial", () => historial(get("/historial"))],
    ["GET /api/precios-objetivo/parametros", () => leerParametros()],
  ];

  for (const [nombre, llamar] of [...escrituras, ...lecturas]) {
    it(`${nombre}: sin sesión 401 sin tocar datos`, async () => {
      comoRol(null);
      expect((await llamar()).status).toBe(401);
      expect(bd.tablasTocadas.filter(TABLAS_DE_DATOS)).toEqual([]);
      expect(bd.rpcs).toEqual([]);
    });
  }
  for (const [nombre, llamar] of escrituras) {
    it(`${nombre}: el comprador recibe 403 sin tocar datos ni llamar funciones`, async () => {
      comoRol("comprador");
      expect((await llamar()).status).toBe(403);
      expect(bd.tablasTocadas.filter(TABLAS_DE_DATOS)).toEqual([]);
      expect(bd.rpcs).toEqual([]);
    });
  }
  for (const [nombre, llamar] of lecturas) {
    it(`${nombre}: el comprador lee (200)`, async () => {
      comoRol("comprador");
      expect((await llamar()).status).toBe(200);
    });
  }
  it("admin también escribe", async () => {
    comoRol("admin");
    expect((await guardar(definir())).status).toBe(201);
  });
});

describe("GET /api/precios-objetivo", () => {
  it("GML vigentes × agrupaciones activas, catálogos aparte, sin plan cuando no hay huella del flujo", async () => {
    const r = await leer<TablaPreciosObjetivoApi>(await leerTabla());
    expect(r.status).toBe(200);
    expect(r.data.filas.map((f) => [f.gml_id, f.agrupacion_marca_id, f.vigente, f.en_plan, f.definicion])).toEqual([
      [IDS.gmlDenim, IDS.ultraLow, true, false, null],
      [IDS.gmlDenim, IDS.reconocido, true, false, null],
      [IDS.gmlBlusas, IDS.ultraLow, true, false, null],
      [IDS.gmlBlusas, IDS.reconocido, true, false, null],
    ]);
    expect(r.data.plan).toBeNull();
    expect(r.data.parametros).toMatchObject({ version: 1, factor_usa: 1.35, tipo_cambio_usd: 3.5, igv_pct: 18 });
    expect(r.data.catalogos.lineas.map((l) => l.nombre)).toEqual(["BLUSAS", "DENIM"]);
    expect(r.data.catalogos.agrupaciones.map((a) => a.nombre)).toEqual(["ULTRA LOW", "RECONOCIDO"]);
    expect(r.data.totales).toEqual({ combinaciones: 4, definidas: 0, sin_definir: 4, en_plan_sin_definir: 0, no_vigentes: 0 });
    // Los objetivos por origen no viajan (decisión 265).
    expect(Object.keys(r.data.filas[0]).sort()).toEqual(["agrupacion_marca_id", "definicion", "en_plan", "genero_id", "gml_id", "linea_id", "mundo_id", "vigente"]);
    expect(JSON.stringify(r.data)).not.toMatch(/objetivo|_max"|_min"/i);
  });

  it("R6 · una definida cuyo GML deja de estar vigente sale «Fuera de vigencia», no cuenta en definidas y se puede quitar", async () => {
    const creada = await leer<GuardarPrecioObjetivoApi>(await guardar(definir()));
    (bd.tablas.lineas.find((l) => l.id === IDS.denim) as Fila).activo = false;
    const r = await leer<TablaPreciosObjetivoApi>(await leerTabla());
    const fuera = r.data.filas.filter((f) => !f.vigente);
    expect(fuera.map((f) => [f.gml_id, f.agrupacion_marca_id, f.definicion?.id])).toEqual([[IDS.gmlDenim, IDS.reconocido, creada.data.definicion.id]]);
    expect(r.data.totales).toEqual({ combinaciones: 2, definidas: 0, sin_definir: 2, en_plan_sin_definir: 0, no_vigentes: 1 });
    expect(r.data.catalogos.lineas.find((l) => l.id === IDS.denim)?.activo).toBe(false);
    // Editar ya no se puede; quitar sí.
    const editar = await leer(await guardar(definir({ revision: 1, max: 109.9 })));
    expect([editar.status, editar.codigo]).toEqual([409, "combinacion_no_vigente"]);
    expect((await quitar(post(`/${creada.data.definicion.id}/quitar`, { revision: 1 }), ctx(creada.data.definicion.id))).status).toBe(200);
    const despues = await leer<TablaPreciosObjetivoApi>(await leerTabla());
    expect(despues.data.filas.some((f) => !f.vigente)).toBe(false);
  });
});

describe("POST /api/precios-objetivo", () => {
  it("crear 201, sin cambios 200 (sin escribir), editar 200 con revisión + 1; un evento por escritura (R9)", async () => {
    const c = await leer<GuardarPrecioObjetivoApi>(await guardar(definir({ nota: "  PVP según competencia " })));
    expect(c.status).toBe(201);
    expect(c.data).toMatchObject({ accion: "crear", aviso_parametros: null, definicion: { pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5, nota: "PVP según competencia", activo: true, revision: 1, updated_by_nombre: "Planner P" } });
    expect(bd.rpcs[0]).toMatchObject({ nombre: "guardar_precio_objetivo", args: { p_revision: null, p_actor: { perfil_id: IDS.planner, usuario_nombre: "Planner P", rol: "planner" } } });

    const igual = await leer<GuardarPrecioObjetivoApi>(await guardar(definir({ revision: 1, nota: "PVP según competencia" })));
    expect([igual.status, igual.data.accion, igual.data.definicion.revision]).toEqual([200, "sin_cambios", 1]);

    const e = await leer<GuardarPrecioObjetivoApi>(await guardar(definir({ revision: 1, max: 109.9 })));
    expect([e.status, e.data.accion, e.data.definicion.revision, e.data.definicion.pvp_maximo]).toEqual([200, "editar", 2, 109.9]);
    expect(bd.tablas.precio_objetivo_eventos.map((x) => x.accion)).toEqual(["crear", "editar"]);
  });

  it("R8 · revisión vieja o nula sobre una fila: 409 precio_cambio, sin escribir", async () => {
    await guardar(definir());
    for (const revision of [null, 7]) {
      const r = await leer(await guardar(definir({ revision, max: 120 })));
      expect([r.status, r.codigo, r.error]).toEqual([409, "precio_cambio", "Alguien guardó este precio mientras lo editabas. Recarga para ver lo último."]);
    }
    expect(bd.tablas.precios_objetivo[0].pvp_maximo).toBe(99.9);
    const sinFila = await leer(await guardar(definir({ agr: IDS.ultraLow, revision: 3 })));
    expect([sinFila.status, sinFila.codigo]).toEqual([409, "precio_cambio"]);
  });

  it("404 GML o agrupación inexistentes; 409 combinación no vigente (línea o agrupación inactiva)", async () => {
    const otro = "00000000-0000-4000-8000-0000000009ff";
    expect(await leer(await guardar(definir({ gml: otro })))).toMatchObject({ status: 404, codigo: "gml_no_encontrado" });
    expect(await leer(await guardar(definir({ agr: otro })))).toMatchObject({ status: 404, codigo: "agrupacion_no_encontrada" });
    expect(await leer(await guardar(definir({ gml: IDS.gmlPolos })))).toMatchObject({ status: 409, codigo: "combinacion_no_vigente" });
    expect(await leer(await guardar(definir({ agr: IDS.midValue })))).toMatchObject({ status: 409, codigo: "combinacion_no_vigente" });
  });

  it("R5 · 400 con los mensajes de zod antes de llamar a la función", async () => {
    expect(await leer(await guardar(definir({ min: 120 })))).toMatchObject({ status: 400, error: "pvp_minimo: El PVP mínimo no puede ser mayor que el máximo." });
    expect(await leer(await guardar(definir({ marcaje: 0 })))).toMatchObject({ status: 400, error: "marcaje: El marcaje debe ser mayor que 0." });
    expect(await leer(await guardar(definir({ marcaje: 25 })))).toMatchObject({ status: 400, error: "marcaje: El marcaje no puede superar 20." });
    expect(bd.rpcs).toEqual([]);
  });

  it("I10 / R16 · con parametros_version_vista vieja guarda igual y devuelve aviso_parametros con la vigente", async () => {
    expect((await guardarParametros(post("/parametros", { base_version: 1, factor_peru: 1, factor_panama: 1.25, factor_usa: 1.35, factor_europa: 1.3, factor_asia: 1.3, tipo_cambio_usd: 3.6, tipo_cambio_eur: 4.1, igv_pct: 18 }))).status).toBe(201);
    const viejo = await leer<GuardarPrecioObjetivoApi>(await guardar(definir({ vista: 1 })));
    expect([viejo.status, viejo.data.accion]).toEqual([201, "crear"]);
    expect(viejo.data.aviso_parametros).toMatchObject({ version: 2, tipo_cambio_usd: 3.6 });
    const vigente = await leer<GuardarPrecioObjetivoApi>(await guardar(definir({ revision: 1, max: 101, vista: 2 })));
    expect(vigente.data.aviso_parametros).toBeNull();
  });

  it("un error de la base se traduce sin texto crudo; una respuesta inesperada de la función es un 500 genérico", async () => {
    bd.falloRpc = () => ({ code: "23514", message: 'new row violates check constraint "precios_objetivo_marcaje_check" secreto', details: null, hint: null });
    const check = await leer(await guardar(definir()));
    expect(check.status).toBe(400);
    expect(check.error).not.toContain("secreto");
    bd.falloRpc = null;
    bd.respuestaRpc = () => ({ ok: false, motivo: "algo_raro" });
    const raro = await leer(await guardar(definir()));
    expect([raro.status, raro.error]).toEqual([500, "No se pudo completar la operación. Inténtalo de nuevo."]);
  });
});

describe("I4 · quitar y reactivar (R7)", () => {
  it("quitar deja la fila inactiva; reactivar exige la revisión de la fila inactiva y conserva el id", async () => {
    const c = await leer<GuardarPrecioObjetivoApi>(await guardar(definir()));
    const id = c.data.definicion.id;
    const q = await leer<QuitarPrecioObjetivoApi>(await quitar(post(`/${id}/quitar`, { revision: 1 }), ctx(id)));
    expect([q.status, q.data.definicion.activo, q.data.definicion.revision]).toEqual([200, false, 2]);

    const tabla = await leer<TablaPreciosObjetivoApi>(await leerTabla());
    const fila = tabla.data.filas.find((f) => f.definicion?.id === id);
    expect(fila?.definicion).toMatchObject({ activo: false, pvp_maximo: 99.9, revision: 2 });
    expect(tabla.data.totales.definidas).toBe(0);

    const sinRevision = await leer(await guardar(definir({ revision: null })));
    expect([sinRevision.status, sinRevision.codigo]).toEqual([409, "precio_cambio"]);

    const r = await leer<GuardarPrecioObjetivoApi>(await guardar(definir({ revision: 2 })));
    expect([r.status, r.data.accion, r.data.definicion.id, r.data.definicion.revision, r.data.definicion.activo]).toEqual([200, "reactivar", id, 3, true]);
    expect(bd.tablas.precio_objetivo_eventos.map((e) => e.accion)).toEqual(["crear", "quitar", "reactivar"]);
  });

  it("quitar: 404 inexistente o id mal formado; 409 ya_quitado (antes que precio_cambio); 409 precio_cambio con revisión vieja; 400 sin revisión", async () => {
    const otro = "00000000-0000-4000-8000-0000000009ff";
    expect(await leer(await quitar(post(`/${otro}/quitar`, { revision: 1 }), ctx(otro)))).toMatchObject({ status: 404, codigo: "no_encontrado" });
    expect(await leer(await quitar(post("/x/quitar", { revision: 1 }), ctx("no-es-uuid")))).toMatchObject({ status: 404, error: "Precio objetivo no encontrado." });
    const c = await leer<GuardarPrecioObjetivoApi>(await guardar(definir()));
    const id = c.data.definicion.id;
    expect(await leer(await quitar(post(`/${id}/quitar`, {}), ctx(id)))).toMatchObject({ status: 400 });
    expect(await leer(await quitar(post(`/${id}/quitar`, { revision: 9 }), ctx(id)))).toMatchObject({ status: 409, codigo: "precio_cambio" });
    await quitar(post(`/${id}/quitar`, { revision: 1 }), ctx(id));
    expect(await leer(await quitar(post(`/${id}/quitar`, { revision: 9 }), ctx(id)))).toMatchObject({ status: 409, codigo: "ya_quitado" });
  });
});

describe("GET /api/precios-objetivo/historial", () => {
  it("R14 · más de 1 000 eventos (con empates de created_at) se recorren por cursor sin cortes ni repetidos, los más recientes primero", async () => {
    const t = fixtureBase();
    const precio = "00000000-0000-4000-8000-00000000c001";
    t.precio_objetivo_eventos = Array.from({ length: 1234 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(100000 + i).padStart(12, "0")}`,
      precio_objetivo_id: precio,
      combinacion: "HOMBRE · URBANO · DENIM × RECONOCIDO",
      accion: "editar",
      origen: "pantalla",
      lote_id: null,
      archivo_nombre: null,
      antes: null,
      despues: { pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5, nota: null, activo: true },
      resumen: "x",
      parametros_version: 1,
      perfil_id: null,
      usuario_nombre: "Planner P",
      // De a tres por segundo: muchos empates de `created_at` en los bordes de página.
      created_at: marca(Math.floor(i / 3)),
    }));
    reiniciar(t);
    comoRol("comprador");
    const vistos: string[] = [];
    let cursor: string | null = null;
    let paginas = 0;
    do {
      const r: Cuerpo<HistorialPreciosApi> = await leer<HistorialPreciosApi>(await historial(get(`/historial${cursor ? `?antes=${encodeURIComponent(cursor)}` : ""}`)));
      expect(r.status).toBe(200);
      expect(r.data.eventos.length).toBeLessThanOrEqual(200);
      vistos.push(...r.data.eventos.map((e) => e.id));
      cursor = r.data.siguiente;
      paginas++;
    } while (cursor && paginas < 20);
    expect(paginas).toBe(7);
    expect(vistos).toHaveLength(1234);
    expect(new Set(vistos).size).toBe(1234);
    const esperado = [...t.precio_objetivo_eventos].sort((a, b) => (String(b.created_at) + b.id).localeCompare(String(a.created_at) + a.id)).map((e) => e.id);
    expect(vistos).toEqual(esperado);
  });

  it("filtra por combinación y por lote; 400 con un cursor mal formado", async () => {
    const c = await leer<GuardarPrecioObjetivoApi>(await guardar(definir()));
    await guardar(definir({ agr: IDS.ultraLow }));
    const r = await leer<HistorialPreciosApi>(await historial(get(`/historial?precio_objetivo_id=${c.data.definicion.id}`)));
    expect(r.data.eventos.map((e) => [e.accion, e.combinacion, e.origen, e.parametros_version])).toEqual([["crear", "HOMBRE · URBANO · DENIM × RECONOCIDO", "pantalla", 1]]);
    expect(r.data.siguiente).toBeNull();
    expect(r.data.eventos[0].despues).toMatchObject({ pvp_maximo: 99.9, activo: true });
    const lote = "00000000-0000-4000-8000-0000000009aa";
    expect((await leer<HistorialPreciosApi>(await historial(get(`/historial?lote_id=${lote}`)))).data.eventos).toEqual([]);
    const mal = await leer(await historial(get("/historial?antes=2026-12-07,id")));
    expect([mal.status, mal.error]).toEqual([400, "antes: El cursor del historial no es válido: recarga la lista."]);
  });
});

describe("POST /api/precios-objetivo/importar", () => {
  const fila = (o: Partial<Record<"genero" | "mundo" | "linea" | "agrupacion_marca" | "pvp_maximo" | "pvp_minimo" | "marcaje" | "nota", string>> = {}) => ({
    genero: "hombre",
    mundo: "Urbano",
    linea: "DENIM",
    agrupacion_marca: "reconocido",
    pvp_maximo: "S/ 99.90",
    pvp_minimo: "49,90",
    marcaje: "2.4999999",
    nota: "",
    ...o,
  });
  const cuerpo = (modo: "previsualizar" | "aplicar", filas: unknown[], extra: Record<string, unknown> = {}) => ({ modo, archivo_nombre: "precios.xlsx", filas, ...extra });

  it("previsualizar no escribe; aplicar con la misma huella escribe todo con un lote; reimportar da sin_cambios", async () => {
    const filas = [fila(), fila({ agrupacion_marca: "ULTRA_LOW", pvp_maximo: "79.9", pvp_minimo: "39.9", marcaje: "0.8" }), fila({ linea: "BLUSAS", mundo: "casual", genero: "MUJER", pvp_maximo: "", pvp_minimo: "", marcaje: "" })];
    const previa = await leer<ReporteImportacionPreciosApi>(await importar(post("/importar", cuerpo("previsualizar", filas))));
    expect(previa.status).toBe(200);
    expect(previa.data.resumen).toEqual({ crear: 2, editar: 0, reactivar: 0, sin_cambios: 0, sin_valores: 1, errores: 0 });
    expect(previa.data.filas[0]).toMatchObject({ accion: "crear", clave: `${IDS.gmlDenim}|${IDS.reconocido}`, despues: { pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5 } });
    expect(previa.data.filas[1].avisos).toEqual(["marcaje_menor_que_uno"]);
    expect(previa.data.parametros_version).toBe(1);
    expect(bd.rpcs).toEqual([]);

    const aplicado = await leer<ReporteImportacionPreciosApi>(
      await importar(post("/importar", cuerpo("aplicar", filas, { huella_previa: previa.data.huella, parametros_version_vista: 1 })))
    );
    expect(aplicado.status).toBe(200);
    expect(aplicado.data.modo).toBe("aplicar");
    expect(aplicado.data.lote_id).toEqual(expect.any(String));
    expect(bd.rpcs.map((r) => r.nombre)).toEqual(["importar_precios_objetivo"]);
    expect(bd.rpcs[0].args).toMatchObject({ p_archivo: "precios.xlsx", p_actor: { perfil_id: IDS.planner } });
    const eventos = bd.tablas.precio_objetivo_eventos;
    expect(eventos.map((e) => [e.accion, e.origen, e.lote_id])).toEqual([
      ["crear", "importacion", aplicado.data.lote_id],
      ["crear", "importacion", aplicado.data.lote_id],
    ]);
    const lote = await leer<HistorialPreciosApi>(await historial(get(`/historial?lote_id=${aplicado.data.lote_id}`)));
    expect(lote.data.eventos).toHaveLength(2);

    const otraVez = await leer<ReporteImportacionPreciosApi>(await importar(post("/importar", cuerpo("previsualizar", filas))));
    expect(otraVez.data.resumen).toEqual({ crear: 0, editar: 0, reactivar: 0, sin_cambios: 2, sin_valores: 1, errores: 0 });
  });

  it("R10 f · aplicar con errores responde 400 y no escribe", async () => {
    const filas = [fila(), fila({ pvp_minimo: "" })];
    const previa = await leer<ReporteImportacionPreciosApi>(await importar(post("/importar", cuerpo("previsualizar", filas))));
    expect(previa.data.filas[1]).toMatchObject({ accion: "error", motivo: "fila_incompleta" });
    const r = await leer(await importar(post("/importar", cuerpo("aplicar", filas, { huella_previa: previa.data.huella, parametros_version_vista: 1 }))));
    expect([r.status, r.error]).toEqual([400, "El archivo tiene errores: corrígelos y vuelve a previsualizar. No se importó nada."]);
    expect(bd.rpcs).toEqual([]);
  });

  it("R10 g · si alguien guardó entre la vista previa y aplicar, la huella no coincide: 409 precios_cambiaron sin escribir", async () => {
    const filas = [fila()];
    const previa = await leer<ReporteImportacionPreciosApi>(await importar(post("/importar", cuerpo("previsualizar", filas))));
    await guardar(definir({ max: 89.9 }));
    const r = await leer(await importar(post("/importar", cuerpo("aplicar", filas, { huella_previa: previa.data.huella, parametros_version_vista: 1 }))));
    expect([r.status, r.codigo, r.error]).toEqual([409, "precios_cambiaron", "Alguien cambió precios desde la vista previa. Vuelve a previsualizar."]);
    expect(bd.rpcs.filter((x) => x.nombre === "importar_precios_objetivo")).toEqual([]);
  });

  it("I9 · si la función atrapa el choque (precios_cambiaron) responde 409 con las claves `<gml>|<agrupación>`", async () => {
    const filas = [fila()];
    const previa = await leer<ReporteImportacionPreciosApi>(await importar(post("/importar", cuerpo("previsualizar", filas))));
    bd.respuestaRpc = (nombre) =>
      nombre === "importar_precios_objetivo" ? { ok: false, motivo: "precios_cambiaron", claves: [{ gml_id: IDS.gmlDenim, agrupacion_marca_id: IDS.reconocido }] } : undefined;
    const r = await leer(await importar(post("/importar", cuerpo("aplicar", filas, { huella_previa: previa.data.huella, parametros_version_vista: 1 }))));
    expect([r.status, r.codigo, r.claves]).toEqual([409, "precios_cambiaron", [`${IDS.gmlDenim}|${IDS.reconocido}`]]);
    bd.respuestaRpc = (nombre) =>
      nombre === "importar_precios_objetivo" ? { ok: false, motivo: "combinacion_no_vigente", claves: [{ gml_id: IDS.gmlDenim, agrupacion_marca_id: IDS.reconocido }] } : undefined;
    const nv = await leer(await importar(post("/importar", cuerpo("aplicar", filas, { huella_previa: previa.data.huella, parametros_version_vista: 1 }))));
    expect([nv.status, nv.codigo, nv.error]).toEqual([409, "combinacion_no_vigente", "Alguna combinación dejó de estar vigente desde la vista previa. Vuelve a previsualizar."]);
  });

  it("I10 · aplicar con parámetros que cambiaron desde la vista previa importa igual y avisa con la vigente", async () => {
    const filas = [fila()];
    const previa = await leer<ReporteImportacionPreciosApi>(await importar(post("/importar", cuerpo("previsualizar", filas))));
    await guardarParametros(post("/parametros", { base_version: 1, factor_peru: 1, factor_panama: 1.25, factor_usa: 1.35, factor_europa: 1.3, factor_asia: 1.3, tipo_cambio_usd: 3.5, tipo_cambio_eur: 4.2, igv_pct: 18 }));
    const r = await leer<ReporteImportacionPreciosApi>(await importar(post("/importar", cuerpo("aplicar", filas, { huella_previa: previa.data.huella, parametros_version_vista: 1 }))));
    expect(r.status).toBe(200);
    expect(r.data.parametros_version).toBe(2);
    expect(r.data.aviso_parametros).toMatchObject({ version: 2, tipo_cambio_eur: 4.2 });
  });

  it("aplicar sin huella o sin versión vista: 400 de zod", async () => {
    const r = await leer(await importar(post("/importar", cuerpo("aplicar", [fila()]))));
    expect(r.status).toBe(400);
  });
});

describe("/api/precios-objetivo/parametros", () => {
  const valores = { factor_peru: 1, factor_panama: 1.25, factor_usa: 1.35, factor_europa: 1.3, factor_asia: 1.3, tipo_cambio_usd: 3.5, tipo_cambio_eur: 4.1, igv_pct: 18 };

  it("GET: la vigente, las versiones (la más reciente primero) y los proveedores activos sin país", async () => {
    await guardarParametros(post("/parametros", { base_version: 1, ...valores, tipo_cambio_usd: 3.6, nota: "TC de diciembre" }));
    comoRol("comprador");
    const r = await leer<ParametrosPreciosApi>(await leerParametros());
    expect(r.status).toBe(200);
    expect(r.data.vigente).toMatchObject({ version: 2, tipo_cambio_usd: 3.6, nota: "TC de diciembre", usuario_nombre: "Planner P" });
    expect(r.data.versiones.map((v) => v.version)).toEqual([2, 1]);
    expect(r.data.proveedores_sin_pais).toBe(2);
  });

  it("POST: 201 guardada; 200 sin_cambios con los mismos valores tras el redondeo (también con otra nota); 409 parametros_cambiaron con base vieja", async () => {
    const g = await leer<GuardarParametrosApi>(await guardarParametros(post("/parametros", { base_version: 1, ...valores, tipo_cambio_usd: 3.6 })));
    expect([g.status, g.data.accion, g.data.vigente.version]).toEqual([201, "guardada", 2]);
    const igual = await leer<GuardarParametrosApi>(await guardarParametros(post("/parametros", { base_version: 2, ...valores, tipo_cambio_usd: 3.60004, nota: "solo nota" })));
    expect([igual.status, igual.data.accion, igual.data.vigente.version]).toEqual([200, "sin_cambios", 2]);
    const vieja = await leer(await guardarParametros(post("/parametros", { base_version: 1, ...valores })));
    expect([vieja.status, vieja.codigo]).toEqual([409, "parametros_cambiaron"]);
    const fuera = await leer(await guardarParametros(post("/parametros", { base_version: 2, ...valores, factor_usa: 6 })));
    expect([fuera.status, fuera.error]).toEqual([400, "factor_usa: El factor debe estar entre 0.5 y 5."]);
  });
});

describe("R14 · la tabla trae más de 1 000 definiciones y filas sin cortes ni repetidos (leerTodo con orden estable)", () => {
  it("1 200 combinaciones vigentes con 1 100 definidas", async () => {
    const t = fixtureBase();
    const n = 400;
    for (let i = 0; i < n; i++) {
      const linea = `00000000-0000-4000-8000-${String(200000 + i).padStart(12, "0")}`;
      const nodo = `00000000-0000-4000-8000-${String(300000 + i).padStart(12, "0")}`;
      t.lineas.push({ id: linea, codigo: `L${i}`, nombre: `LINEA ${String(i).padStart(3, "0")}`, temporada: "Todo el año", activo: true });
      t.genero_mundo_linea.push({ id: nodo, genero_id: IDS.hombre, mundo_id: IDS.urbano, linea_id: linea, activo: true, nivel_planificacion: "GML" });
    }
    const vigentes = t.genero_mundo_linea.filter((x) => x.id !== IDS.gmlPolos);
    const agrupaciones = [IDS.ultraLow, IDS.reconocido, "00000000-0000-4000-8000-000000000504"];
    t.agrupaciones_marca.push({ id: agrupaciones[2], codigo: "PREMIUM", nombre: "PREMIUM", orden: 5, activo: true });
    let k = 0;
    for (const nodo of vigentes) {
      for (const agr of agrupaciones) {
        if (k >= 1100) break;
        t.precios_objetivo.push({
          id: `00000000-0000-4000-8000-${String(900000 + ((k * 7919) % 1100)).padStart(12, "0")}`,
          genero_mundo_linea_id: nodo.id,
          agrupacion_marca_id: agr,
          pvp_maximo: 99.9,
          pvp_minimo: 49.9,
          marcaje: 2.5,
          nota: null,
          revision: 1,
          activo: true,
          updated_by_id: null,
          updated_by_nombre: "Planner P",
          created_at: marca(0),
          updated_at: marca(0),
        });
        k++;
      }
    }
    reiniciar(t);
    comoRol("comprador");
    const r = await leer<TablaPreciosObjetivoApi>(await leerTabla());
    expect(r.status).toBe(200);
    expect(r.data.filas).toHaveLength(vigentes.length * 3);
    expect(new Set(r.data.filas.map((f) => `${f.gml_id}|${f.agrupacion_marca_id}`)).size).toBe(vigentes.length * 3);
    expect(r.data.totales.definidas).toBe(1100);
    expect(new Set(r.data.filas.flatMap((f) => (f.definicion ? [f.definicion.id] : []))).size).toBe(1100);
    // Se paginó: dos páginas de definiciones y de nodos, cada una con `range`.
    expect(bd.paginas.filter((p) => p.tabla === "precios_objetivo").map((p) => [p.desde, p.hasta, p.devueltas])).toEqual([
      [0, 999, 1000],
      [1000, 1999, 100],
    ]);
    expect(bd.paginas.filter((p) => p.tabla === "lineas").map((p) => p.desde)).toEqual([0]);
  });
});

describe("respuestas sin caché y sin texto crudo de la base en una lectura que falla", () => {
  it("GET con un error de PostgREST: 500 genérico", async () => {
    const r = await leerTabla();
    expect(r.headers.get("cache-control")).toBe("no-store");
    bd.falloTabla = (tabla) => (tabla === "precios_objetivo" ? { code: "XX000", message: "detalle interno secreto", details: null, hint: null } : null);
    const espia = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const mal = await leer(await leerTabla());
    espia.mockRestore();
    expect(mal.status).toBe(500);
    expect(mal.error).toBe("Error inesperado en la base de datos.");
  });

  it("GET con la lectura «del plan» caída: 200 con plan nulo, sin texto crudo y el error en consola", async () => {
    bd.falloRpc = (nombre) => (nombre === "flujo_huella_base" ? { code: "XX000", message: "detalle interno secreto", details: null, hint: null } : null);
    const espia = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await leerTabla();
    const texto = await res.text();
    expect(espia).toHaveBeenCalled();
    espia.mockRestore();
    expect(res.status).toBe(200);
    expect(texto).not.toContain("detalle interno secreto");
    const r = JSON.parse(texto) as { data: TablaPreciosObjetivoApi };
    expect(r.data.plan).toBeNull();
    expect(r.data.filas.every((f) => !f.en_plan)).toBe(true);
    expect(r.data.totales.en_plan_sin_definir).toBe(0);
  });
});

