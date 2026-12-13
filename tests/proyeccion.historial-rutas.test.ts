import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { estadoFalso } from "./curvas.fake-db";
import { estado as base, reiniciar, type Fila } from "./proyeccion.fake-db";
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
import { PUT as decidirTienda } from "@/app/api/proyeccion/proyecciones/[id]/tiendas/[tiendaId]/anios/[anio]/route";
import { GET as listarEventos } from "@/app/api/proyeccion/proyecciones/[id]/eventos/route";
import { GET as historialFila } from "@/app/api/proyeccion/proyecciones/[id]/filas/[filaId]/historial/route";
import { construirVenta, AM, N, tiendas as tiendasFixture } from "./proyeccion.fixture";
import { sembrar } from "./proyeccion.fake-db";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { EventoApi, HistorialFilaApi, ListaEventosApi } from "@/lib/proyeccion/tipos-viva";

/**
 * 07k E2a por las rutas, con la base falsa en memoria: R36 (el `resumen` de `decision_tienda` lleva `rampa_antes` y `rampa_despues` solo cuando el cuerpo
 * trae rampa, sin cambiar la respuesta de la ruta), R27 (lista de eventos: guard, orden, página de 50 con cursor, grupos, descripción, cambios del
 * resumen en los lotes, `viva = false` en una foto) y el historial de una fila (cambios con `es_ultimo`, total de su tienda, «En las fotos»).
 */

const URL_BASE = "http://localhost/api/proyeccion";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string, extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, ...extra }) }) as never;
const filasDe = (tabla: string): Fila[] => base.tablas[tabla] ?? [];
const get = (ruta: string) => new NextRequest(`${URL_BASE}${ruta}`);
const INEXISTENTE = "00000000-0000-4000-8000-999999999999";

async function nueva(nombre = "Proyección 2026–2027"): Promise<string> {
  const r = await crear(enviar("POST", "/proyecciones", { nombre, parametros: { crecimiento_pct_defecto: 5 } }));
  expect(r.status).toBe(201);
  return (await leer<ProyeccionApi>(r)).data.id;
}
const putTienda = (id: string, tienda: string, anio: number, cuerpo: unknown) => decidirTienda(enviar("PUT", "/x", cuerpo), ctx(id, { tiendaId: tienda, anio: String(anio) }));
const ultimoEvento = (tipo: string) => filasDe("proyeccion_eventos").filter((e) => e.tipo === tipo).at(-1) as Fila & { resumen: Record<string, unknown> };

beforeEach(() => {
  reiniciar();
  reiniciarContexto();
  estadoFalso.rol = "planner";
  base.venta = (args) => {
    const v = construirVenta(contexto.hechos, tiendasFixture(), { detalle: args.p_tiendas_detalle, hasta: "2026-09", desdeW12: args.p_desde_w12.slice(0, 7) });
    const nodos = new Set(args.p_gml_ids);
    return {
      filas: v.filas.filter((f) => nodos.has(f.gml_id)),
      por_tienda: v.por_tienda.filter((f) => nodos.has(f.gml_id)),
      equivalencias: v.equivalencias.filter((f) => nodos.has(f.gml_id)),
      detalle_w12: v.detalle_w12.filter((f) => nodos.has(f.gml_id)),
      disponibilidad: v.disponibilidad.filter((f) => nodos.has(f.gml_id)),
      cargas: v.cargas,
    };
  };
});
afterEach(() => vi.restoreAllMocks());

describe("R36: rampa_antes y rampa_despues en el resumen de decision_tienda (decisión 438)", () => {
  it("con rampa: la de antes (la guardada) y la del cuerpo; la misma rampa otra vez → después null", async () => {
    const id = await nueva();
    const antes = filasDe("proyeccion_tiendas").find((t) => t.tienda_id === "T4" && t.anio === 2027 && t.activo) as Fila;
    const rampaAntes = (antes.rampa as number[]).map(Number);
    const r = await putTienda(id, "T4", 2027, { rampa: [0.5, 0.8, 1] });
    expect(r.status).toBe(200);
    expect(ultimoEvento("decision_tienda").resumen).toMatchObject({ rampa: true, solo_rampa: true, rampa_antes: rampaAntes, rampa_despues: [0.5, 0.8, 1] });
    await putTienda(id, "T4", 2027, { rampa: [0.5, 0.8, 1] });
    expect(ultimoEvento("decision_tienda").resumen).toMatchObject({ rampa_antes: [0.5, 0.8, 1], rampa_despues: null });
  });

  it("sin rampa: el resumen no lleva las claves y la respuesta de la ruta es la misma que antes (sin campos nuevos)", async () => {
    const id = await nueva();
    const r = await putTienda(id, "T4", 2027, { decidido: 7000, origen: "manual" });
    expect(r.status).toBe(200);
    const resumen = ultimoEvento("decision_tienda").resumen;
    expect(resumen).toMatchObject({ rampa: false, decidido_despues: 7000 });
    expect("rampa_antes" in resumen).toBe(false);
    expect("rampa_despues" in resumen).toBe(false);
    const cuerpo = (await leer<Record<string, unknown>>(r)).data;
    expect("rampa_antes" in cuerpo || "rampa_despues" in cuerpo).toBe(false);
  });
});

// ─── Historial (A2) ───

const DENIM_REC = `|${N.denim}||${AM.rec}`;
const LOTE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const instante = (i: number) => new Date(Date.UTC(2026, 10, 1, 10, 0, 0) + i * 1000).toISOString();
const eventos = async (id: string, consulta = "") => {
  const r = await listarEventos(get(`/proyecciones/${id}/eventos${consulta}`), ctx(id));
  return { status: r.status, cuerpo: await leer<ListaEventosApi>(r) };
};

/** Una viva (la proyección del fixture, marcada a mano) sin eventos propios, y `n` eventos sembrados en ciclo de cinco tipos. */
async function vivaConEventos(n: number): Promise<{ id: string; ids: string[] }> {
  const id = await nueva();
  (filasDe("proyecciones").find((p) => p.id === id) as Fila).es_viva = true;
  base.tablas.proyeccion_eventos = [];
  base.tablas.proyeccion_cambios = [];
  const tipos = [
    { tipo: "decision", resumen: { clave: DENIM_REC, anio: 2027, decidido_antes: 4300, decidido_despues: 4650 } },
    { tipo: "lote_aprobacion", lote_id: LOTE, resumen: { tipo_lote: "aprobar", anio: 2027, filas: 1840 } },
    { tipo: "recalcular", resumen: { hasta_despues: "2026-10" } },
    { tipo: "deshacer", lote_id: LOTE, resumen: { tipo_lote: "revertir", anio: 2027, filas: 3 } },
    { tipo: "foto", resumen: { motivo: "mensual", periodo: "2026-10-01" } },
  ];
  const filas = Array.from({ length: n }, (_, i) => ({ proyeccion_id: id, usuario_nombre: "Javier", rol: i % 5 === 4 ? "sistema" : "planner", nota: null, lote_id: null, deshace_evento_id: null, foto_id: null, created_at: instante(i), ...tipos[i % 5] }));
  const creados = sembrar("proyeccion_eventos", filas);
  // Dos cambios por decisión (uno de cada año).
  for (const e of creados.filter((x) => x.tipo === "decision")) {
    sembrar("proyeccion_cambios", [
      { proyeccion_id: id, evento_id: e.id, objetivo: "registro", anio: 2027, antes: { vigente: 4300 }, despues: { vigente: 4650 }, created_at: e.created_at },
      { proyeccion_id: id, evento_id: e.id, objetivo: "registro", anio: 2026, antes: { vigente: 100 }, despues: { vigente: 90 }, created_at: e.created_at },
    ]);
  }
  return { id, ids: creados.map((e) => e.id as string) };
}

describe("R27: GET …/eventos (rutas)", () => {
  it("guard primero: sin sesión 401 y comprador 403, en las dos rutas nuevas", async () => {
    for (const rol of ["sin_sesion", "comprador"] as const) {
      estadoFalso.rol = rol;
      const esperado = rol === "sin_sesion" ? 401 : 403;
      expect((await listarEventos(get("/x/eventos"), ctx(INEXISTENTE))).status).toBe(esperado);
      expect((await historialFila(get("/x/filas/y/historial"), ctx(INEXISTENTE, { filaId: INEXISTENTE }))).status).toBe(esperado);
    }
  });

  it("404 sin la proyección; 400 con un cursor que no casa, con grupo y tipo juntos o con un id que no es uuid (404)", async () => {
    const { id } = await vivaConEventos(3);
    expect((await eventos(INEXISTENTE)).status).toBe(404);
    expect((await listarEventos(get("/x/eventos"), ctx("no-uuid"))).status).toBe(404);
    const malo = await eventos(id, `?cursor=${encodeURIComponent("2026-11-01T10:00:00Z,id.gt.0|x")}`);
    expect(malo.status).toBe(400);
    expect(malo.cuerpo.error).toContain("cursor");
    expect((await eventos(id, "?grupo=lotes&tipo=foto")).status).toBe(400);
    expect((await eventos(id, "?grupo=otra")).status).toBe(400);
  });

  it("del más nuevo al más viejo, de a 50, con cursor hasta el final y sin repetir", async () => {
    const { id, ids } = await vivaConEventos(120);
    const vistos: EventoApi[] = [];
    let consulta = "";
    for (let i = 0; i < 5; i++) {
      const { status, cuerpo } = await eventos(id, consulta);
      expect(status).toBe(200);
      expect(cuerpo.data.viva).toBe(true);
      vistos.push(...cuerpo.data.eventos);
      if (!cuerpo.data.siguiente) break;
      expect(cuerpo.data.eventos).toHaveLength(50);
      consulta = `?cursor=${encodeURIComponent(cuerpo.data.siguiente)}`;
    }
    expect(vistos).toHaveLength(120);
    expect(new Set(vistos.map((e) => e.id))).toEqual(new Set(ids));
    const fechas = vistos.map((e) => e.created_at);
    expect(fechas).toEqual([...fechas].sort().reverse());
  });

  it("grupo lotes con cursor: solo lotes y deshacer de lote, todos, con el enlace al lote concreto y la cuenta del resumen (I4)", async () => {
    const { id } = await vivaConEventos(260);
    const vistos: EventoApi[] = [];
    let consulta = "?grupo=lotes";
    for (let i = 0; i < 5; i++) {
      const { cuerpo } = await eventos(id, consulta);
      vistos.push(...cuerpo.data.eventos);
      if (!cuerpo.data.siguiente) break;
      consulta = `?grupo=lotes&cursor=${encodeURIComponent(cuerpo.data.siguiente)}`;
    }
    expect(vistos).toHaveLength(104);
    expect(new Set(vistos.map((e) => e.tipo))).toEqual(new Set(["lote_aprobacion", "deshacer"]));
    const lote = vistos.find((e) => e.tipo === "lote_aprobacion") as EventoApi;
    expect(lote).toMatchObject({
      grupo: "lotes",
      cambios: 1840,
      delta_por_anio: null,
      deshacible: false,
      motivo_no_deshacible: "lote",
      lote: { id: LOTE, tipo: "aprobacion", enlace: `/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}` },
      descripcion: "Aprobación en bloque 2027 · 1,840 filas",
    });
    expect(vistos.find((e) => e.tipo === "deshacer")).toMatchObject({ cambios: 3, texto_no_deshacible: "Es el deshacer de un lote: se gestiona en su historial." });
  });

  it("una decisión: su línea con el nombre del catálogo, sus cambios y su Δ por año; en E2b es deshacible (sin frase) y nadie la deshizo", async () => {
    const { id } = await vivaConEventos(5);
    const { cuerpo } = await eventos(id, "?grupo=decisiones");
    expect(cuerpo.data.eventos).toHaveLength(1);
    expect(cuerpo.data.eventos[0]).toMatchObject({
      tipo: "decision",
      grupo: "decisiones",
      usuario_nombre: "Javier",
      rol: "planner",
      cambios: 2,
      delta_por_anio: [
        { anio: 2026, delta_u: -10 },
        { anio: 2027, delta_u: 350 },
      ],
      rampa: null,
      lote: null,
      deshace: null,
      deshecho_por: null,
      deshacible: true,
      es_rehacer: false,
      motivo_no_deshacible: null,
      texto_no_deshacible: null,
    });
    expect(cuerpo.data.eventos[0].descripcion).toMatch(/DENIM.* 2027: 4,300 → 4,650$/);
    const foto = (await eventos(id, "?tipo=foto")).cuerpo.data.eventos[0];
    expect(foto).toMatchObject({ usuario_nombre: "Automática", rol: "sistema", grupo: "fotos", cambios: 0, delta_por_anio: [], motivo_no_deshacible: "tipo", descripcion: "Foto de oct-26" });
    expect((await eventos(id, "?grupo=calculo")).cuerpo.data.eventos.map((e) => e.tipo)).toEqual(["recalcular"]);
    expect((await eventos(id, "?desde=2026-11-02")).cuerpo.data.eventos).toHaveLength(0);
    expect((await eventos(id, "?desde=2026-11-01")).cuerpo.data.eventos).toHaveLength(5);
  });

  it("una proyección que no es la viva (una foto): viva = false y las decisiones salen con no_es_viva", async () => {
    const { id } = await vivaConEventos(5);
    Object.assign(filasDe("proyecciones").find((p) => p.id === id) as Fila, { es_viva: false, estado: "archivada", foto_motivo: "manual" });
    const { cuerpo } = await eventos(id, "?grupo=decisiones");
    expect(cuerpo.data.viva).toBe(false);
    expect(cuerpo.data.eventos[0]).toMatchObject({ deshacible: false, motivo_no_deshacible: "no_es_viva", texto_no_deshacible: "Es de una foto: solo lectura." });
  });
});

describe("GET …/filas/[filaId]/historial (rutas)", () => {
  it("cambios del más nuevo al más viejo con su evento y es_ultimo; «En las fotos» con «no estaba»; 404 con una fila de otra proyección", async () => {
    const { id } = await vivaConEventos(0);
    const fila = filasDe("proyeccion_filas").find((f) => f.proyeccion_id === id && f.clave === DENIM_REC) as Fila;
    const reg = filasDe("proyeccion_fila_anios").find((a) => a.fila_id === fila.id && a.anio === 2027) as Fila;
    const [e1, e2] = sembrar("proyeccion_eventos", [
      { proyeccion_id: id, tipo: "decision", usuario_nombre: "Ana", rol: "planner", resumen: {}, created_at: instante(1) },
      { proyeccion_id: id, tipo: "lote_aprobacion", lote_id: LOTE, usuario_nombre: "Javier", rol: "admin", resumen: { filas: 1 }, created_at: instante(2) },
    ]);
    sembrar("proyeccion_cambios", [
      { proyeccion_id: id, evento_id: e1.id, objetivo: "registro", fila_anio_id: reg.id, clave: DENIM_REC, anio: 2027, antes: { decidido: null, origen: null, vigente: 4300 }, despues: { decidido: 4650, origen: "manual", vigente: 4650, decidido_por_nombre: "Ana" }, created_at: instante(1) },
      { proyeccion_id: id, evento_id: e2.id, objetivo: "registro", fila_anio_id: reg.id, clave: DENIM_REC, anio: 2027, antes: { decidido: 4650, origen: "manual", vigente: 4650 }, despues: { decidido: 4700, origen: "propuesta", vigente: 4700 }, created_at: instante(2) },
      { proyeccion_id: id, evento_id: null, objetivo: "registro", fila_anio_id: "otro-registro", clave: "x", anio: 2027, antes: {}, despues: {}, created_at: instante(3) },
    ]);
    // Dos fotos del año: la referencia de oct-26 (tiene la fila) y una manual sin esa clave.
    const [ref, manual] = sembrar("proyecciones", [
      { anio_en_curso: 2026, nombre: "Foto de oct-26", estado: "archivada", foto_motivo: "mensual", foto_tomada_at: "2026-11-02T10:00:00.000Z", hasta_periodo: "2026-09-01", parametros: {} },
      { anio_en_curso: 2026, nombre: "Antes de la reunión", estado: "archivada", foto_motivo: "manual", foto_tomada_at: "2026-11-05T10:00:00.000Z", hasta_periodo: "2026-09-01", parametros: {} },
    ]);
    sembrar("proyeccion_fotos_referencia", [{ foto_id: ref.id, periodo: "2026-10-01", anio_en_curso: 2026, activo: true }]);
    const [ff] = sembrar("proyeccion_filas", [{ proyeccion_id: ref.id, clave: DENIM_REC, gml_id: N.denim, agrupacion_marca_id: AM.rec, activo: true }]);
    sembrar("proyeccion_fila_anios", [
      { fila_id: ff.id, anio: 2026, propuesto: 900, decidido: null, origen: null, activo: true },
      { fila_id: ff.id, anio: 2027, propuesto: 4100, decidido: 4300, origen: "manual", activo: true },
    ]);

    const r = await historialFila(get("/h"), ctx(id, { filaId: fila.id as string }));
    expect(r.status).toBe(200);
    const h = (await leer<HistorialFilaApi>(r)).data;
    expect(h.fila).toMatchObject({ id: fila.id, clave: DENIM_REC, tienda: null });
    expect(h.fila.nombre).toContain("DENIM");
    expect(h.cambios.map((c) => [c.evento?.tipo, c.es_ultimo, c.despues.vigente])).toEqual([
      ["lote_aprobacion", true, 4700],
      ["decision", false, 4650],
    ]);
    expect(h.cambios[1]).toMatchObject({ objetivo: "registro", anio: 2027, evento: { usuario_nombre: "Ana", deshacible: true, es_rehacer: false }, antes: { decidido: null, origen: null, vigente: 4300 } });
    expect(h.cambios_tienda).toEqual([]);
    expect(h.en_fotos.map((f) => [f.nombre, f.tipo, f.meses_referencia, f.por_anio.length])).toEqual([
      ["Antes de la reunión", "manual", [], 0],
      ["Foto de oct-26", "mensual", ["2026-10"], 2],
    ]);
    expect(h.en_fotos[1].por_anio).toEqual([
      { anio: 2026, vigente: 900, decidido: null, origen: null },
      { anio: 2027, vigente: 4300, decidido: 4300, origen: "manual" },
    ]);
    void manual;

    // La fila es de la viva: pedida con otra proyección (la foto) es 404.
    expect((await historialFila(get("/h"), ctx(ref.id as string, { filaId: fila.id as string }))).status).toBe(404);
    expect((await historialFila(get("/h"), ctx(INEXISTENTE, { filaId: fila.id as string }))).status).toBe(404);
  });

  it("una fila de tienda trae aparte los cambios del total de su tienda", async () => {
    const { id } = await vivaConEventos(0);
    const fila = filasDe("proyeccion_filas").find((f) => f.proyeccion_id === id && f.tienda_id === "T4") as Fila;
    const total = filasDe("proyeccion_tiendas").find((t) => t.proyeccion_id === id && t.tienda_id === "T4" && t.anio === 2027) as Fila;
    sembrar("proyeccion_cambios", [
      { proyeccion_id: id, evento_id: null, objetivo: "total_tienda", proyeccion_tienda_id: total.id, tienda_id: "T4", anio: 2027, antes: { decidido: null, vigente: 7259 }, despues: { decidido: 7000, origen: "manual", vigente: 7000 }, created_at: instante(1) },
    ]);
    const h = (await leer<HistorialFilaApi>(await historialFila(get("/h"), ctx(id, { filaId: fila.id as string })))).data;
    expect(h.fila.tienda).toEqual({ id: "T4", codigo: "T4" });
    expect(h.cambios_tienda).toHaveLength(1);
    expect(h.cambios_tienda[0]).toMatchObject({ objetivo: "total_tienda", evento: null, es_ultimo: true, despues: { decidido: 7000, origen: "manual", vigente: 7000 } });
  });
});
