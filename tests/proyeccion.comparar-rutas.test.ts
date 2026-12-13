import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { estadoFalso } from "./curvas.fake-db";
import { estado as base, reiniciar, sembrar, type Fila } from "./proyeccion.fake-db";
import { contexto, reiniciarContexto } from "./proyeccion.contexto-falso";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./curvas.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./proyeccion.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});
vi.mock("@/lib/proyeccion/contexto", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/contexto")>();
  const falso = await import("./proyeccion.contexto-falso");
  return {
    ...real,
    cargarContextoCalculo: async () => ({ data: falso.contextoFalso(), respuesta: null }),
    cargarCatalogo: async () => ({ data: { catalogo: falso.catalogoFalso(), equivalencias: [], nodosDb: [], generos: [], agrupacionesEstacionalidad: [] }, respuesta: null }),
    contarCurvasObsoletas: async () => ({ data: falso.contexto.obsoletas, respuesta: null }),
    leerVentaTiendaMeses: async () => ({ data: falso.ventaTiendaFalsa(), respuesta: null }),
  };
});
vi.mock("@/lib/curvas/lectura", async (original) => {
  const real = await original<typeof import("@/lib/curvas/lectura")>();
  const falso = await import("./proyeccion.contexto-falso");
  return { ...real, calcularEfectoNino: async () => ({ data: falso.contexto.efectoNino, respuesta: null }) };
});

import { POST as crear } from "@/app/api/proyeccion/proyecciones/route";
import { GET as comparar } from "@/app/api/proyeccion/fotos/comparar/route";
import { GET as lineas } from "@/app/api/proyeccion/proyecciones/[id]/lineas/route";
import { vaciarCacheComparar } from "@/lib/proyeccion/servicio-comparar";
import type { ProyeccionApi, RespuestaLineasApi } from "@/lib/proyeccion/tipos-api";
import type { ComparacionApi } from "@/lib/proyeccion/tipos-viva";
import { construirVenta, GEN, LIN, N, nodos, tiendas as tiendasFixture } from "./proyeccion.fixture";

/**
 * 07k E2a por las rutas, con la base falsa en memoria: Comparar (R28: defaults, `404`, `400 anio_no_comun`, `409 sin_viva`/`sin_fotos`/`en_preparacion`,
 * una foto contra la viva en el instante de la copia → Δ 0, una decisión de la viva se ve en su GML y con `solo_cambios`), la caché (R35: una foto no se
 * relee; la viva o una archivada que cambian de revisión sí) y el chip «Cambió desde …» de Por línea (R30). Cifras sintéticas del fixture de M7.
 */

const URL_BASE = "http://localhost/api/proyeccion";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const filasDe = (tabla: string): Fila[] => base.tablas[tabla] ?? [];
const INEXISTENTE = "00000000-0000-4000-8000-999999999999";

async function pedir(q: Record<string, string> = {}) {
  const s = new URLSearchParams(q).toString();
  const r = await comparar(new NextRequest(`${URL_BASE}/fotos/comparar${s ? `?${s}` : ""}`));
  return { status: r.status, cuerpo: await leer<ComparacionApi>(r) };
}

async function nueva(nombre = "Proyección 2026–2027"): Promise<string> {
  const r = await crear(enviar("POST", "/proyecciones", { nombre, parametros: { crecimiento_pct_defecto: 5 } }));
  expect(r.status).toBe(201);
  return (await leer<ProyeccionApi>(r)).data.id;
}
const proyeccion = (id: string) => filasDe("proyecciones").find((p) => p.id === id) as Fila;

async function viva(): Promise<string> {
  const id = await nueva();
  proyeccion(id).es_viva = true;
  return id;
}

/** Copia una proyección (fila y registros) a una nueva, como hace `tomar_foto_proyeccion`: así la foto es la viva en el instante de la copia. */
function copiar(origen: string, extra: Fila): string {
  const { id: _id, ...resto } = proyeccion(origen);
  void _id;
  const [p] = sembrar("proyecciones", [{ ...resto, es_viva: false, estado: "archivada", foto_de_id: origen, foto_huella: null, ...extra }]);
  const nuevoId = p.id as string;
  for (const f of filasDe("proyeccion_filas").filter((x) => x.proyeccion_id === origen)) {
    const { id: filaId, ...datos } = f;
    const [copia] = sembrar("proyeccion_filas", [{ ...datos, proyeccion_id: nuevoId }]);
    const anios = filasDe("proyeccion_fila_anios")
      .filter((a) => a.fila_id === filaId)
      .map(({ id: _a, ...a }) => {
        void _a;
        return { ...a, fila_id: copia.id };
      });
    if (anios.length > 0) sembrar("proyeccion_fila_anios", anios);
  }
  return nuevoId;
}
const foto = (de: string, nombre: string, motivo = "mensual", tomada = "2026-11-02T10:00:00.000Z") => copiar(de, { nombre, foto_motivo: motivo, foto_tomada_at: tomada });

/** La foto de referencia de `(2026, 2026-10)`, con su mes publicado (k' = 2026-10). */
function referencia(fotoId: string): void {
  sembrar("cargas_venta_stock", [{ id: "c-2026-10", periodo: "2026-10-01", estado: "publicada" }]);
  sembrar("proyeccion_fotos_referencia", [{ foto_id: fotoId, periodo: "2026-10-01", anio_en_curso: 2026, activo: true }]);
}

/** Sube `proyeccion_revision` (lo que hace la guardia en cada escritura de una proyección que no es foto). */
function subirRevision(id: string): void {
  const r = filasDe("proyeccion_revision").find((x) => x.proyeccion_id === id);
  if (r) r.revision = Number(r.revision) + 1;
  else sembrar("proyeccion_revision", [{ proyeccion_id: id, revision: 1, cambiada_at: "2026-11-20T10:00:00.000Z" }]);
}

/** Cambia el registro de 2026 de la primera fila base de denim de `id` (decidido y meses) y devuelve el Δ. */
function decidirDenim(id: string, mas: number): { gml: string; delta: number } {
  const fila = filasDe("proyeccion_filas").find((f) => f.proyeccion_id === id && f.gml_id === N.denim && f.tienda_id === null && f.activo) as Fila;
  const reg = filasDe("proyeccion_fila_anios").find((a) => a.fila_id === fila.id && a.anio === 2026) as Fila;
  const vigente = Number(reg.decidido ?? reg.propuesto);
  const meses = [...(reg.meses as number[])];
  meses[11] += mas;
  Object.assign(reg, { decidido: vigente + mas, origen: "manual", meses });
  return { gml: N.denim, delta: mas };
}

/** El catálogo de hoy (con todos los nodos del fixture) en las tablas que lee Comparar. */
function sembrarCatalogo(): void {
  const ns = nodos();
  sembrar("generos", [...new Map(ns.map((n) => [n.genero_id, { id: n.genero_id, codigo: n.genero, nombre: n.genero, activo: true, orden: 1 }])).values()]);
  sembrar("mundos", [...new Map(ns.map((n) => [n.mundo_id, { id: n.mundo_id, codigo: n.mundo, nombre: n.mundo, activo: true, orden: 1 }])).values()]);
  sembrar("lineas", ns.map((n) => ({ id: n.linea_id, codigo: n.linea, nombre: n.linea, activo: true })));
  sembrar("genero_mundo_linea", ns.map((n) => ({ id: n.gml_id, genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: n.linea_id, activo: true })));
  sembrar("equivalencias", ns.flatMap((n) => n.equivalencias.map((e) => ({ id: e.id, genero_mundo_linea_id: n.gml_id, nombre: e.nombre, activo: true }))));
}

let selectsFilas = 0;

beforeEach(() => {
  reiniciar();
  reiniciarContexto();
  vaciarCacheComparar();
  estadoFalso.rol = "planner";
  selectsFilas = 0;
  base.alOperar = (tabla, op) => {
    if (tabla === "proyeccion_filas" && op === "select") selectsFilas += 1;
  };
  base.venta = (args) => {
    const v = construirVenta(contexto.hechos, tiendasFixture(), { detalle: args.p_tiendas_detalle, hasta: "2026-09", desdeW12: args.p_desde_w12.slice(0, 7) });
    const ns = new Set(args.p_gml_ids);
    return {
      filas: v.filas.filter((f) => ns.has(f.gml_id)),
      por_tienda: v.por_tienda.filter((f) => ns.has(f.gml_id)),
      equivalencias: v.equivalencias.filter((f) => ns.has(f.gml_id)),
      detalle_w12: v.detalle_w12.filter((f) => ns.has(f.gml_id)),
      disponibilidad: v.disponibilidad.filter((f) => ns.has(f.gml_id)),
      cargas: v.cargas,
    };
  };
  sembrarCatalogo();
});
afterEach(() => vi.restoreAllMocks());

describe("Comparar: guard y consulta", () => {
  it("comprador → 403; sin sesión → 401; consulta inválida → 400 (nivel fila sin GML, uuid malo)", async () => {
    estadoFalso.rol = "comprador";
    expect((await pedir()).status).toBe(403);
    estadoFalso.rol = "sin_sesion";
    expect((await pedir()).status).toBe(401);
    estadoFalso.rol = "planner";
    expect((await pedir({ nivel: "fila" })).status).toBe(400);
    expect((await pedir({ a: "x" })).status).toBe(400);
  });
});

describe("R28 por la ruta: defaults y rechazos", () => {
  it("sin viva y sin b → 409 sin_viva; viva sin fotos → 409 sin_fotos", async () => {
    await nueva();
    const r = await pedir();
    expect(r.status).toBe(409);
    expect(r.cuerpo.codigo).toBe("sin_viva");
    proyeccion(filasDe("proyecciones")[0].id as string).es_viva = true;
    const s = await pedir();
    expect(s.status).toBe(409);
    expect(s.cuerpo.codigo).toBe("sin_fotos");
  });

  it("a por defecto = la foto de referencia de (año de la viva, k'); en el instante de la copia, Δ 0 en todos los niveles (R3)", async () => {
    const v = await viva();
    const ref = foto(v, "Foto de oct-26");
    foto(v, "Antes de la reunión", "manual", "2026-11-25T10:00:00.000Z");
    referencia(ref);
    const r = await pedir();
    expect(r.status).toBe(200);
    const c = r.cuerpo.data;
    expect(c.a).toMatchObject({ id: ref, tipo: "mensual", nombre: "Foto de oct-26" });
    expect(c.b).toMatchObject({ id: v, tipo: "viva", anio_en_curso: 2026 });
    expect(c).toMatchObject({ anio: 2026, nivel: "total", anios_comunes: [2026, 2027] });
    expect(c.totales.total_a).toBeGreaterThan(0);
    expect(c.totales.delta_u).toBe(0);
    for (const nivel of ["genero", "genero_mundo", "gml"]) {
      const x = (await pedir({ nivel })).cuerpo.data;
      expect(x.filas.length, nivel).toBeGreaterThan(0);
      expect(x.filas.every((f) => f.delta_u === 0 && f.solo_en === null && f.clave_nivel !== "fuera"), nivel).toBe(true);
      expect(x.filas.reduce((s, f) => s + f.total_b, 0), nivel).toBe(x.totales.total_b);
    }
    const f = (await pedir({ nivel: "fila", gml_id: N.denim })).cuerpo.data;
    expect(f.ruta).toMatchObject({ genero: { id: GEN.hombre, nombre: "HOMBRE" }, gml: { id: N.denim, nombre: "DENIM" } });
    expect(f.filas.length).toBeGreaterThan(0);
  });

  it("sin foto de referencia, a = la foto más reciente de la viva", async () => {
    const v = await viva();
    foto(v, "Vieja", "manual", "2026-11-01T10:00:00.000Z");
    const reciente = foto(v, "Reciente", "manual", "2026-11-20T10:00:00.000Z");
    const r = await pedir();
    expect(r.status).toBe(200);
    expect(r.cuerpo.data.a).toMatchObject({ id: reciente, tipo: "manual" });
  });

  it("una decisión en la viva se ve en su GML (y con solo_cambios es lo único que queda); los totales no dependen del filtro de cambios", async () => {
    const v = await viva();
    const ref = foto(v, "Foto de oct-26");
    referencia(ref);
    const { gml, delta } = decidirDenim(v, 350);
    subirRevision(v);
    const todas = (await pedir({ nivel: "gml" })).cuerpo.data;
    const cambiadas = (await pedir({ nivel: "gml", solo_cambios: "1" })).cuerpo.data;
    expect(todas.filas.find((f) => f.clave_nivel === gml)?.delta_u).toBe(delta);
    expect(cambiadas.filas.map((f) => f.clave_nivel)).toEqual([gml]);
    expect(cambiadas.totales).toEqual(todas.totales);
    expect(todas.totales.delta_u).toBe(delta);
  });

  it("404 si a o b no existen; 400 anio_no_comun; a = b → Δ 0", async () => {
    const v = await viva();
    expect((await pedir({ a: INEXISTENTE, b: v })).status).toBe(404);
    expect((await pedir({ a: v, b: INEXISTENTE })).status).toBe(404);
    const r = await pedir({ a: v, b: v, anio: "2028" });
    expect(r.status).toBe(400);
    expect(r.cuerpo.codigo).toBe("anio_no_comun");
    const igual = await pedir({ a: v, b: v, anio: "2027" });
    expect(igual.status).toBe(200);
    expect(igual.cuerpo.data).toMatchObject({ anio: 2027, totales: { delta_u: 0 } });
  });

  it("la proyección del año nuevo en preparación no se compara: 409 en_preparacion (como a o como b)", async () => {
    const v = await viva();
    const [prep] = sembrar("proyecciones", [{ nombre: "Proyección 2027–2028", anio_en_curso: 2027, estado: "en_trabajo", es_viva: false, foto_motivo: null, copiada_de_id: v, hasta_periodo: "2026-10-01", parametros: {} }]);
    for (const q of [{ a: v, b: prep.id as string }, { a: prep.id as string, b: v }]) {
      const r = await pedir(q);
      expect(r.status).toBe(409);
      expect(r.cuerpo.codigo).toBe("en_preparacion");
    }
  });
});

describe("R35: caché del agregado (M6)", () => {
  it("una foto no se relee; la viva se relee solo cuando sube su revisión", async () => {
    const v = await viva();
    const ref = foto(v, "Foto de oct-26");
    referencia(ref);
    selectsFilas = 0;
    await pedir();
    expect(selectsFilas).toBe(2);
    await pedir({ nivel: "gml" });
    expect(selectsFilas).toBe(2);
    decidirDenim(v, 10);
    subirRevision(v);
    const r = await pedir({ nivel: "gml" });
    expect(selectsFilas).toBe(3);
    expect(r.cuerpo.data.totales.delta_u).toBe(10);
  });

  it("una archivada cuyas filas cambian (sube su revisión) no devuelve el agregado viejo", async () => {
    const v = await viva();
    const archivada = copiar(v, { nombre: "Archivo 2026", estado: "archivada", foto_motivo: null, foto_de_id: null });
    const antes = (await pedir({ a: archivada, b: v })).cuerpo.data;
    expect(antes.a.tipo).toBe("archivo");
    expect(antes.totales.delta_u).toBe(0);
    decidirDenim(archivada, -40);
    // Sin subir la revisión la clave es la misma: sigue el agregado de la caché (es lo que la guardia impide en la base).
    expect((await pedir({ a: archivada, b: v })).cuerpo.data.totales.delta_u).toBe(0);
    subirRevision(archivada);
    expect((await pedir({ a: archivada, b: v })).cuerpo.data.totales.delta_u).toBe(40);
  });
});

// ─── R30: chip «Cambió desde …» en Por línea ───

async function porLinea(id: string): Promise<RespuestaLineasApi> {
  const r = await lineas(new NextRequest(`${URL_BASE}/proyecciones/${id}/lineas?linea_id=${LIN.denim}`), ctx(id));
  const c = await leer<RespuestaLineasApi>(r);
  expect(r.status, JSON.stringify(c).slice(0, 200)).toBe(200);
  return c.data;
}
const registros = (l: RespuestaLineasApi) => [...l.filas, ...l.filas_tienda].flatMap((f) => f.anios);

describe("R30: vigente_foto y foto_comparacion en GET …/lineas", () => {
  it("viva con foto de referencia: foto_comparacion y vigente_foto en cada registro (base y de tienda); tras decidir, el de la foto no cambia", async () => {
    const v = await viva();
    const ref = foto(v, "Foto de oct-26");
    referencia(ref);
    const l = await porLinea(v);
    expect(l.foto_comparacion).toEqual({ id: ref, nombre: "Foto de oct-26", periodo: "2026-10" });
    expect(l.filas.length).toBeGreaterThan(0);
    for (const a of registros(l)) expect(a.vigente_foto, `registro ${a.anio}`).toBe(a.vigente);
    const { delta } = decidirDenim(v, 200);
    const despues = await porLinea(v);
    const cambiado = despues.filas.flatMap((f) => f.anios).find((a) => a.vigente !== a.vigente_foto);
    expect(cambiado).toBeDefined();
    expect(Number(cambiado?.vigente) - Number(cambiado?.vigente_foto)).toBe(delta);
  });

  it("una clave que no estaba en la foto: vigente_foto null (con foto_comparacion)", async () => {
    const v = await viva();
    const ref = foto(v, "Foto de oct-26");
    referencia(ref);
    const quitada = filasDe("proyeccion_filas").find((f) => f.proyeccion_id === ref && f.gml_id === N.denim && f.tienda_id === null) as Fila;
    quitada.activo = false;
    const l = await porLinea(v);
    expect(l.foto_comparacion).not.toBeNull();
    const nueva_ = l.filas.find((f) => f.agrupacion_marca_id === quitada.agrupacion_marca_id && f.equivalencia_id === (quitada.equivalencia_id ?? null));
    expect(nueva_?.anios.every((a) => a.vigente_foto === null)).toBe(true);
  });

  it("sin foto de referencia, con la foto = la viva, o si no es la viva: foto_comparacion null y ningún registro trae vigente_foto", async () => {
    const v = await viva();
    const sinFoto = await porLinea(v);
    expect(sinFoto.foto_comparacion).toBeNull();
    expect(registros(sinFoto).some((a) => "vigente_foto" in a)).toBe(false);
    referencia(v);
    const fotoEsViva = await porLinea(v);
    expect(fotoEsViva.foto_comparacion).toBeNull();
    expect(registros(fotoEsViva).some((a) => "vigente_foto" in a)).toBe(false);
    proyeccion(v).es_viva = false;
    const noViva = await porLinea(v);
    expect(noViva.foto_comparacion).toBeNull();
    expect(registros(noViva).some((a) => "vigente_foto" in a)).toBe(false);
  });
});
