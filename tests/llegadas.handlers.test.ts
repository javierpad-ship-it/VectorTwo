import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { escenario, publicarMes, tablaDe } from "./compras.fake-db";
import { entrarComo, escriturasAgr, iniciarAgrupadores, llamadasRpc, reemplazos } from "./agrupadores.fake-db";

// Los mismos dobles que `agrupadores.tarjetas.handlers.test.ts`: servicio REAL, base en memoria y guards falsos por rol.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./compras.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteAgrupadores } = await import("./agrupadores.fake-db");
  return { supabaseAdmin: () => clienteAgrupadores() };
});
vi.mock("@/lib/proyeccion/servicio", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/servicio")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerCerradaParaFlujo: async (anio: number) => ({ data: falso.cerradaFalsa(anio), respuesta: null }) };
});
vi.mock("@/lib/marcas-barrer/servicio", async (original) => {
  const real = await original<typeof import("@/lib/marcas-barrer/servicio")>();
  const falso = await import("./compras.fake-db");
  const mio = await import("./agrupadores.fake-db");
  return {
    ...real,
    leerRepartosVigentes: async () => ({ data: falso.repartosVigentesFalsos(), respuesta: null }),
    leerRepartosPorId: async (_d: unknown, ids: string[]) => ({ data: ids.length === 0 ? [] : [mio.repartoV2(mio.estadoRepartos.sinInvierno)], respuesta: null }),
  };
});
vi.mock("@/lib/intercompany/servicio", async (original) => {
  const real = await original<typeof import("@/lib/intercompany/servicio")>();
  return { ...real, leerVigentes: async () => ({ data: { reglas: [], marcas: [] }, respuesta: null }) };
});
vi.mock("@/lib/marcas/gml/estado", async () => {
  const falso = await import("./compras.fake-db");
  return { cargarEstadoGml: async () => ({ error: null, ...falso.estadoGmlFalso() }) };
});
vi.mock("@/lib/arbol/consultas", async (original) => {
  const real = await original<typeof import("@/lib/arbol/consultas")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerEquivalencias: async () => ({ data: falso.equivalenciasDelEscenario(), error: null }) };
});
vi.mock("@/lib/responsables/consultas", async () => {
  const falso = await import("./compras.fake-db");
  return {
    leerAsignaciones: async () => ({ data: falso.escenario.asignaciones.map((a, i) => ({ id: `asig-${i}`, ...a })), error: null }),
    leerPerfiles: async () => ({ data: [], error: null }),
  };
});
vi.mock("@/lib/tiendas/consultas", async () => {
  const falso = await import("./compras.fake-db");
  return { leerTiendas: async () => ({ data: falso.tiendasFalsas(), error: null }) };
});
vi.mock("@/lib/proyeccion/contexto", async () => ({
  cargarContextoCalculo: async () => ({ data: { nodos: [], vigentes: [], agrupaciones: [], periodosClase: [], factores: [], hastaDefecto: "2026-09" }, respuesta: null }),
}));

import { GET as llegadasRuta } from "@/app/api/compras/llegadas/route";
import { GET as resumenRuta } from "@/app/api/compras/llegadas/resumen/route";
import { POST as cerrarRuta } from "@/app/api/compras/llegadas/cerrar/route";
import { POST as deshacerRuta } from "@/app/api/compras/llegadas/cierres/[id]/deshacer/route";
import { POST as reprogramarRuta } from "@/app/api/compras/llegadas/reprogramar/route";
import { GET as embarquesRuta } from "@/app/api/compras/embarques/route";
import { GET as unEmbarqueRuta } from "@/app/api/compras/embarques/[id]/route";
import type {
  EmbarqueDetalleApi,
  RespuestaEmbarquesApi,
  GrupoCompraLlegadaApi,
  GrupoEmbarqueLlegadaApi,
  LlegadasApi,
  RespuestaCerrarLlegadasApi,
  RespuestaDeshacerCierreApi,
  RespuestaReprogramarLlegadaApi,
  ResumenLlegadasApi,
  VistaCerrarLlegadasApi,
  VistaReprogramarCompraApi,
} from "@/lib/compras/agrupadores/tipos-api";
import { reiniciarCaches } from "@/lib/flujo/cache";
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import { COMPRA_AGR, EMBARQUE_AGR, ENTREGA_AGR, LINEA_AGR, PAQUETE_AGR, PERFIL_AGR, VIAJE_AGR } from "./agrupadores.fixture";

/**
 * Ficha 08e (T2 backend): `GET /api/compras/llegadas`, `GET …/resumen`, `POST …/cerrar`, `POST …/cierres/[id]/deshacer` y
 * `POST …/reprogramar` con el servicio REAL y la base en memoria (las funciones de la 0050 se simulan en `agrupadores.fake-db.ts`; el humo
 * de SQL lo prueba la base). Escenario de 08b, caso 1, con «hoy» 15-dic-2026 y oct y nov publicados: `k' = 2026-11`.
 *  - 261101 (Ingreso CD 20-nov, planificado): l1 de C-000101, nov 300 en el paquete 261101 (sin ingreso propio) → vencido 300.
 *  - 261201 (dic): no vencido. 270301 (mar-27): no. 261102 (local, 05-nov, sin nada asignado): vacío vencido.
 *  - C-000102 sin embarque: nov 400 → vencido 400. C-000103 (borrador): no cuenta.
 */

const URL_BASE = "http://localhost/api";
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string };
const E = EMBARQUE_AGR;
const fila = (t: string, id: unknown) => tablaDe(t).find((f) => f.id === id);
const INEXISTENTE = "00000000-0000-4000-8000-999999999999";

const get = (consulta = "") => llegadasRuta(new NextRequest(`${URL_BASE}/compras/llegadas${consulta}`));
const post = (ruta: string, cuerpo: unknown, consulta = "") => new NextRequest(`${URL_BASE}${ruta}${consulta}`, { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const cerrar = (cuerpo: unknown, previsualizar = false) => cerrarRuta(post("/compras/llegadas/cerrar", cuerpo, previsualizar ? "?previsualizar=1" : ""));
const deshacer = (id: string, cuerpo: unknown) => deshacerRuta(post(`/compras/llegadas/cierres/${id}/deshacer`, cuerpo), { params: Promise.resolve({ id }) });
const reprogramar = (cuerpo: unknown, previsualizar = false) => reprogramarRuta(post("/compras/llegadas/reprogramar", cuerpo, previsualizar ? "?previsualizar=1" : ""));

async function lista(consulta = ""): Promise<Extract<LlegadasApi, { estado: "ok" }>> {
  const r = await get(consulta);
  expect(r.status).toBe(200);
  const d = (await leer<LlegadasApi>(r)).data;
  if (d.estado !== "ok") throw new Error("se esperaba la lista");
  return d;
}
const grupoEmbarque = (d: Extract<LlegadasApi, { estado: "ok" }>, id: string) => d.grupos.find((g): g is GrupoEmbarqueLlegadaApi => g.tipo === "embarque" && g.id === id);
const grupoCompra = (d: Extract<LlegadasApi, { estado: "ok" }>, id: string) => d.grupos.find((g): g is GrupoCompraLlegadaApi => g.tipo === "compra" && g.id === id);

const pedido261101 = () => ({ tipo: "embarque", embarque_id: E.e261101, revision: fila("compra_embarques", E.e261101)!.revision as number });
const pedidoC102 = () => ({ tipo: "compra", compra_id: COMPRA_AGR.c102, revision: fila("compras", COMPRA_AGR.c102)!.revision as number });

/** Vista previa y confirmación con la huella de la vista. */
async function cerrarConVista(grupos: unknown[], nota?: string) {
  const cuerpo = { grupos, k_prima: "2026-11", ...(nota === undefined ? {} : { nota }) };
  const v = await cerrar(cuerpo, true);
  expect(v.status).toBe(200);
  const vista = (await leer<VistaCerrarLlegadasApi>(v)).data;
  return { vista, respuesta: await cerrar({ ...cuerpo, huella_plan: vista.huella_plan }) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T15:00:00.000Z"));
  iniciarAgrupadores({ caso1: true });
  publicarMes("2026-10");
  publicarMes("2026-11");
  entrarComo("pl");
  reiniciarCaches();
  reiniciarCacheCatalogo();
});
afterEach(() => {
  vi.useRealTimers();
});

// ─── GET /api/compras/llegadas y /resumen ───

describe("GET /api/compras/llegadas (08e §4.2): lo vencido por grupos", () => {
  it("con k' = nov: el embarque 261101 (300, por su paquete) y la compra C-000102 (400); 261102 va en vacíos; el borrador no cuenta (R-1, R-20)", async () => {
    const d = await lista();
    expect(d.k_prima).toBe("2026-11");
    expect(d.periodo_actual).toBe("2026-12");
    expect(d.totales).toEqual({ llegadas: 2, embarques: 1, compras: 1, unidades: 700, unidades_posibles: 0 });
    const e = grupoEmbarque(d, E.e261101);
    expect(e).toMatchObject({ rotulo: "Embarque 261101", vencido: 300, meses: ["2026-11"], estimado: false, borradores_excluidos: 0, desalineadas: 0, estado_embarque_despues: "recibido" });
    expect(e?.paquetes).toEqual([
      expect.objectContaining({ paquete: expect.objectContaining({ id: PAQUETE_AGR.p261101, codigo: "261101", ingreso_propio: false }), vencido: 300, fija_paquete: "2026-11-20" }),
    ]);
    // La tarjeta de 08f viene entera, con la insignia «Ingreso vencido».
    expect(e?.embarque.ingreso.estado).toBe("ingreso_vencido");
    expect(grupoCompra(d, COMPRA_AGR.c102)).toMatchObject({ rotulo: "Compra C-000102", vencido: 400, meses: ["2026-11"], lineas: 1, entregas: [{ linea_id: LINEA_AGR.l102, entrega_id: ENTREGA_AGR.c102Nov, periodo: "2026-11", unidades: 400 }] });
    expect(grupoCompra(d, COMPRA_AGR.c103)).toBeUndefined();
    expect(d.vacios.map((v) => v.codigo)).toEqual(["261102"]);
    expect(d.cierres_recientes).toEqual([]);
    // Solo lecturas: ninguna escritura.
    expect(escriturasAgr()).toEqual([]);
  });

  it("sin mes publicado: { estado: \"sin_mes\" }; con k' = oct no hay nada vencido", async () => {
    escenario.publicados = [];
    tablaDe("cargas_venta_stock").splice(0);
    expect((await leer<LlegadasApi>(await get())).data).toEqual({ estado: "sin_mes" });
    publicarMes("2026-10");
    vi.setSystemTime(new Date("2026-11-15T15:00:00.000Z"));
    const d = await lista();
    expect(d.k_prima).toBe("2026-10");
    expect(d.totales).toEqual({ llegadas: 0, embarques: 0, compras: 0, unidades: 0, unidades_posibles: 0 });
  });

  it("el comprador también la lee (decisión 28); ?solo=mios deja los embarques de su responsable efectivo y conserva las compras sin embarque", async () => {
    entrarComo("c1");
    const todo = await lista();
    expect(todo.grupos).toHaveLength(2);
    // 261101 hereda el responsable de su viaje (C1).
    expect(grupoEmbarque(todo, E.e261101)?.embarque.responsable_efectivo?.perfil_id).toBe(PERFIL_AGR.c1);
    const mios = await lista("?solo=mios");
    expect(mios.grupos.map((g) => [g.tipo, g.id]).sort()).toEqual([["compra", COMPRA_AGR.c102], ["embarque", E.e261101]]);
    expect(mios.totales).toEqual({ llegadas: 2, embarques: 1, compras: 1, unidades: 700, unidades_posibles: 0 });
    entrarComo("pl");
    // El planner no es responsable de 261101: le queda solo la compra sin embarque.
    expect((await lista("?solo=mios")).grupos.map((g) => [g.tipo, g.id])).toEqual([["compra", COMPRA_AGR.c102]]);
    expect((await get("?solo=todos")).status).toBe(400);
  });

  it("sin sesión → 401", async () => {
    escenario.usuario = { rol: "sin_sesion", perfil: escenario.usuario.perfil } as typeof escenario.usuario;
    expect((await get()).status).toBe(401);
  });
});

describe("GET /api/compras/llegadas/resumen (08e §5.1): la alerta", () => {
  it("cuenta lo mismo que la lista (2 llegadas, 700 u)", async () => {
    const r = await resumenRuta();
    expect(r.status).toBe(200);
    expect((await leer<ResumenLlegadasApi>(r)).data).toEqual({ estado: "ok", k_prima: "2026-11", periodo_actual: "2026-12", llegadas: 2, embarques: 1, compras: 1, unidades: 700, unidades_posibles: 0 });
  });

  it("nunca 5xx: sin mes o con la lectura caída → 200 no_disponible", async () => {
    escenario.publicados = [];
    tablaDe("cargas_venta_stock").splice(0);
    expect((await leer<ResumenLlegadasApi>(await resumenRuta())).data).toEqual({ estado: "no_disponible" });
    publicarMes("2026-11");
    const espia = vi.spyOn(console, "error").mockImplementation(() => {});
    // La lectura de compras lanza (base caída): la alerta no rompe la pantalla.
    Object.defineProperty(escenario.tablas, "compras", {
      configurable: true,
      get() {
        throw new Error("base caída");
      },
    });
    const r = await resumenRuta();
    expect(r.status).toBe(200);
    expect((await leer<ResumenLlegadasApi>(r)).data).toEqual({ estado: "no_disponible" });
    espia.mockRestore();
  });

  it("el comprador → 403", async () => {
    entrarComo("c1");
    expect((await resumenRuta()).status).toBe(403);
  });
});

// ─── POST /api/compras/llegadas/cerrar ───

describe("POST /api/compras/llegadas/cerrar (08e §3.4)", () => {
  it("vista previa sin escribir; confirmar con la huella cierra en bloque, sin mover stock, y la lista y la alerta quedan en cero (R-3, R-5, R-6)", async () => {
    const { vista, respuesta } = await cerrarConVista([pedido261101(), pedidoC102()], "Llegó y se vendió");
    expect(vista).toMatchObject({ k_prima: "2026-11", unidades: 700 });
    expect(vista.huella_plan).toMatch(/^[0-9a-f]{32}$/);
    expect(vista.texto).toContain("Cerrar 2 llegadas · 700 u");
    expect(vista.grupos.map((g) => [g.tipo, g.objeto_id, g.unidades, g.estado_embarque_despues])).toEqual([
      ["embarque", E.e261101, 300, "recibido"],
      ["compra", COMPRA_AGR.c102, 400, null],
    ]);
    expect(respuesta.status).toBe(200);
    const r = (await leer<RespuestaCerrarLlegadasApi>(respuesta)).data;
    expect(r.cierres.map((c) => [c.tipo, c.objeto_id, c.unidades])).toEqual([
      ["embarque", E.e261101, 300],
      ["compra", COMPRA_AGR.c102, 400],
    ]);
    expect(r.embarques).toEqual([{ id: E.e261101, revision: expect.any(Number), estado: "recibido" }]);
    // Una sola llamada (todo o nada) con el plan: una recepción dirigida por parte, con su grupo; y nada de movimientos de stock.
    expect(llamadasRpc("cerrar_llegadas")).toHaveLength(1);
    const plan = llamadasRpc("cerrar_llegadas")[0].args.p_plan as { k_prima: string; nota: string; compras: { id: string; recepciones: { asignacion_id: string | null; unidades: number; grupo: number }[] }[] };
    expect(plan.k_prima).toBe("2026-11");
    expect(plan.nota).toBe("Llegó y se vendió");
    expect(plan.compras.flatMap((c) => c.recepciones.map((x) => [c.id, x.asignacion_id === null ? "suelta" : "asignada", x.unidades, x.grupo])).sort()).toEqual(
      [
        [COMPRA_AGR.c101, "asignada", 300, 0],
        [COMPRA_AGR.c102, "suelta", 400, 1],
      ].sort(),
    );
    expect(llamadasRpc("aplicar_movimiento_agrupador")).toEqual([]);
    const d = await lista();
    expect(d.totales.llegadas).toBe(0);
    expect(d.cierres_recientes.map((c) => [c.rotulo, c.unidades, c.k_prima, c.nota, c.revertido])).toEqual(
      expect.arrayContaining([
        ["Embarque 261101", 300, "2026-11", "Llegó y se vendió", null],
        ["Compra C-000102", 400, "2026-11", "Llegó y se vendió", null],
      ]),
    );
    expect((await leer<ResumenLlegadasApi>(await resumenRuta())).data).toMatchObject({ estado: "ok", llegadas: 0, unidades: 0 });
  });

  it("un paquete solo: sus recepciones y la fecha que se le fija (R-7)", async () => {
    const { vista, respuesta } = await cerrarConVista([{ tipo: "paquete", paquete_id: PAQUETE_AGR.p261101, revision_embarque: fila("compra_embarques", E.e261101)!.revision }]);
    expect(vista.grupos[0]).toMatchObject({ tipo: "paquete", rotulo: "Paquete 261101 de 261101", unidades: 300, fija_paquete: "2026-11-20" });
    expect(respuesta.status).toBe(200);
  });

  it("confirmar sin huella o con otra → 409 plan_cambio sin escribir", async () => {
    const r = await cerrar({ grupos: [pedido261101()], k_prima: "2026-11" });
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("plan_cambio");
    const r2 = await cerrar({ grupos: [pedido261101()], k_prima: "2026-11", huella_plan: "0".repeat(32) });
    expect((await leer(r2)).codigo).toBe("plan_cambio");
    expect(escriturasAgr()).toEqual([]);
  });

  it("si se publicó otro mes (k' del cuerpo viejo) → 409 periodo_cambio", async () => {
    const r = await cerrar({ grupos: [pedido261101()], k_prima: "2026-10" }, true);
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("periodo_cambio");
    expect(b.error).toBeTruthy();
  });

  it("nada vencido (261201 es de dic) → 409 sin_vencido; revisión vieja → agrupador_cambio / compra_cambio; inexistente → 404", async () => {
    const dic = await cerrar({ grupos: [{ tipo: "embarque", embarque_id: E.e261201, revision: fila("compra_embarques", E.e261201)!.revision }], k_prima: "2026-11" }, true);
    expect(dic.status).toBe(409);
    const bDic = await leer(dic);
    expect(bDic.codigo).toBe("sin_vencido");
    expect(bDic.error).toContain("261201");
    const viejo = await cerrar({ grupos: [{ ...pedido261101(), revision: 99 }], k_prima: "2026-11" }, true);
    expect((await leer(viejo)).codigo).toBe("agrupador_cambio");
    const compraVieja = await cerrar({ grupos: [{ ...pedidoC102(), revision: 99 }], k_prima: "2026-11" }, true);
    expect((await leer(compraVieja)).codigo).toBe("compra_cambio");
    const no = await cerrar({ grupos: [{ tipo: "embarque", embarque_id: INEXISTENTE, revision: 1 }], k_prima: "2026-11" }, true);
    expect(no.status).toBe(404);
    // Después de cerrar, volver a cerrarlo → sin_vencido.
    await cerrarConVista([pedido261101()]);
    const otra = await cerrar({ grupos: [pedido261101()], k_prima: "2026-11" }, true);
    expect(otra.status).toBe(409);
    expect((await leer(otra)).codigo).toBe("sin_vencido");
  });

  it("la base rechaza (alguien registró un ingreso entre medio) → 409 con el texto de «Por cerrar»", async () => {
    reemplazos.cerrar_llegadas = () => ({ data: { ok: false, motivo: "excede_pendiente" }, error: null });
    const { respuesta } = await cerrarConVista([pedidoC102()]);
    expect(respuesta.status).toBe(409);
    const b = await leer(respuesta);
    expect(b.codigo).toBe("excede_pendiente");
    expect(b.error).toContain("recarga la lista");
  });

  it("B1: compra con fecha posterior al mes en que llegó → la lista la marca (sin perderla) y cerrar responde 409 fecha_compra_posterior sin llamar a la base", async () => {
    fila("compras", COMPRA_AGR.c102)!.fecha_compra = "2026-12-01";
    const d = await lista();
    // Sigue vencida (cuenta en la lista y en la alerta), con el aviso y la compra para enlazar.
    expect(d.totales).toEqual({ llegadas: 2, embarques: 1, compras: 1, unidades: 700, unidades_posibles: 0 });
    expect(grupoCompra(d, COMPRA_AGR.c102)?.bloqueo_cierre).toEqual({
      motivo: "fecha_compra_posterior",
      texto: "La compra C-000102 tiene fecha 01-dic-2026, posterior al mes en que llegó (nov-2026): corrige la fecha de compra (Registro › compra › Editar cabecera) y vuelve a cerrar.",
      compras: [{ id: COMPRA_AGR.c102, numero: "C-000102", fecha_compra: "2026-12-01", mes_llegada: "2026-11" }],
    });
    expect(grupoEmbarque(d, E.e261101)?.bloqueo_cierre).toBeNull();
    expect(grupoEmbarque(d, E.e261101)?.paquetes.map((p) => p.bloqueo_cierre)).toEqual([null]);
    const r = await cerrar({ grupos: [pedidoC102()], k_prima: "2026-11" }, true);
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("fecha_compra_posterior");
    expect(b.error).toBe(grupoCompra(d, COMPRA_AGR.c102)?.bloqueo_cierre?.texto);
    expect(llamadasRpc("cerrar_llegadas")).toEqual([]);
    expect(escriturasAgr()).toEqual([]);
  });

  it("B1: si la base aun así responde recepcion_antes_de_compra → 409 con el texto de corregir la fecha de compra (no «reprograma»)", async () => {
    reemplazos.cerrar_llegadas = () => ({ data: { ok: false, motivo: "recepcion_antes_de_compra" }, error: null });
    const { respuesta } = await cerrarConVista([pedidoC102()]);
    expect(respuesta.status).toBe(409);
    const b = await leer(respuesta);
    expect(b.codigo).toBe("recepcion_antes_de_compra");
    expect(b.error).toBe("Una de las compras tiene fecha posterior al mes en que llegó su mercadería: corrige la fecha de compra (Registro › compra › Editar cabecera) y vuelve a cerrar.");
    expect(b.error).not.toMatch(/reprogram/i);
  });

  it("cuerpo inválido → 400 (un paquete con otro grupo, repetidos, clave desconocida); el comprador → 403 sin tocar tablas", async () => {
    expect((await cerrar({ grupos: [{ tipo: "paquete", paquete_id: PAQUETE_AGR.p261101, revision_embarque: 1 }, pedidoC102()], k_prima: "2026-11" }, true)).status).toBe(400);
    expect((await cerrar({ grupos: [pedidoC102(), pedidoC102()], k_prima: "2026-11" }, true)).status).toBe(400);
    expect((await cerrar({ grupos: [pedidoC102()], k_prima: "2026-11", extra: 1 }, true)).status).toBe(400);
    entrarComo("c1");
    expect((await cerrar({ grupos: [pedidoC102()], k_prima: "2026-11" }, true)).status).toBe(403);
    expect(escenario.llamadas).toEqual([]);
  });
});

// ─── POST /api/compras/llegadas/cierres/[id]/deshacer ───

describe("POST /api/compras/llegadas/cierres/[id]/deshacer (08e §3.5)", () => {
  it("deshace con motivo: vuelve a la lista y el embarque vuelve a su estado; repetir → 409 ya_revertido (R-12)", async () => {
    const { respuesta } = await cerrarConVista([pedido261101()]);
    const cierreId = (await leer<RespuestaCerrarLlegadasApi>(respuesta)).data.cierres[0].id;
    expect(fila("compra_embarques", E.e261101)!.estado).toBe("recibido");
    const r = await deshacer(cierreId, { motivo: "Se cerró por error" });
    expect(r.status).toBe(200);
    const b = (await leer<RespuestaDeshacerCierreApi>(r)).data;
    expect(b.cierre_id).toBe(cierreId);
    expect(b.compras.map((c) => c.id)).toEqual([COMPRA_AGR.c101]);
    expect(b.embarque).toMatchObject({ id: E.e261101, estado: "planificado" });
    expect(llamadasRpc("deshacer_cierre_llegada")[0].args).toMatchObject({ p_cierre: cierreId, p_motivo: "Se cerró por error" });
    const d = await lista();
    expect(grupoEmbarque(d, E.e261101)?.vencido).toBe(300);
    expect(d.cierres_recientes.find((c) => c.id === cierreId)?.revertido).toMatchObject({ motivo: "Se cerró por error", por: { nombre: "Planner PL" } });
    const otra = await deshacer(cierreId, { motivo: "Otra vez" });
    expect(otra.status).toBe(409);
    expect((await leer(otra)).codigo).toBe("ya_revertido");
  });

  it("sin motivo → 400; inexistente → 404; id no uuid → 404; el comprador → 403", async () => {
    expect((await deshacer(INEXISTENTE, {})).status).toBe(400);
    const no = await deshacer(INEXISTENTE, { motivo: "x" });
    expect(no.status).toBe(404);
    expect((await leer(no)).error).toBe("No encontramos ese cierre.");
    expect((await deshacer("no-es-uuid", { motivo: "x" })).status).toBe(404);
    entrarComo("c1");
    expect((await deshacer(INEXISTENTE, { motivo: "x" })).status).toBe(403);
  });
  it("0051 (M2): la base responde no_editable (embarque o paquete del cierre cancelado) → 409 con un texto que lo nombra", async () => {
    reemplazos.deshacer_cierre_llegada = () => ({ data: { ok: false, motivo: "no_editable" }, error: null });
    const r = await deshacer(INEXISTENTE, { motivo: "x" });
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("no_editable");
    expect(b.error).toBe("Una de las compras de este cierre, su embarque o su paquete está cancelado: no se puede deshacer.");
  });
});

// ─── POST /api/compras/llegadas/reprogramar ───

describe("POST /api/compras/llegadas/reprogramar (08e §4.2)", () => {
  const base = { motivo: "Se retrasó la producción", causa: "produccion", k_prima: "2026-11" };

  it("una compra sin embarque, como comprador: vista con huella y avisos; confirmar la pasa a feb-2027 y sale de la lista (R-15)", async () => {
    entrarComo("c1");
    const cuerpo = { tipo: "compra", compra_id: COMPRA_AGR.c102, revision: fila("compras", COMPRA_AGR.c102)!.revision, periodo: "2027-02", ...base };
    const v = await reprogramar(cuerpo, true);
    expect(v.status).toBe(200);
    const vista = (await leer<VistaReprogramarCompraApi>(v)).data;
    expect(vista).toMatchObject({ desde: ["2026-11"], hacia: "2027-02", unidades: 400, texto: "C-000102 · nov-2026 → feb-2027 · 400 u" });
    expect(vista.huella_plan).toMatch(/^[0-9a-f]{64}$/);
    expect(escriturasAgr()).toEqual([]);
    const r = await reprogramar({ ...cuerpo, huella_plan: vista.huella_plan });
    expect(r.status).toBe(200);
    expect((await leer<RespuestaReprogramarLlegadaApi>(r)).data).toEqual({ tipo: "compra", objeto_id: COMPRA_AGR.c102, desde: ["2026-11"], hacia: "2027-02", unidades: 400 });
    const plan = llamadasRpc("reprogramar_compra_suelta")[0].args.p_plan as Record<string, unknown>;
    expect(plan).toMatchObject({ compra_id: COMPRA_AGR.c102, periodo: "2027-02", causa: "produccion", k_prima: "2026-11", movimientos: [{ linea_id: LINEA_AGR.l102, entrega_id: ENTREGA_AGR.c102Nov, unidades: 400 }] });
    expect(tablaDe("compra_linea_entregas").filter((e) => e.linea_id === LINEA_AGR.l102).map((e) => [String(e.periodo).slice(0, 7), e.unidades])).toEqual([["2027-02", 400]]);
    expect(grupoCompra(await lista(), COMPRA_AGR.c102)).toBeUndefined();
  });

  it("a un mes ≤ k' → 409 sigue_vencida con el primer mes posible; sin causa → 400; sin huella → plan_cambio; revisión vieja → compra_cambio", async () => {
    const cuerpo = { tipo: "compra", compra_id: COMPRA_AGR.c102, revision: fila("compras", COMPRA_AGR.c102)!.revision, periodo: "2026-11", ...base };
    const r = await reprogramar(cuerpo, true);
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("sigue_vencida");
    expect(b.error).toContain("dic-2026");
    expect((await reprogramar({ ...cuerpo, periodo: "2027-02", causa: undefined }, true)).status).toBe(400);
    expect((await leer(await reprogramar({ ...cuerpo, periodo: "2027-02" }))).codigo).toBe("plan_cambio");
    expect((await leer(await reprogramar({ ...cuerpo, periodo: "2027-02", revision: 99 }, true))).codigo).toBe("compra_cambio");
    expect((await leer(await reprogramar({ ...cuerpo, periodo: "2027-02", k_prima: "2026-10" }, true))).codigo).toBe("periodo_cambio");
    expect(escriturasAgr()).toEqual([]);
  });

  it("un embarque: el plan de fechas de 08b-1b sobre el ingreso al stock; confirmado, lo vencido pasa a dic y sale de la lista (R-16)", async () => {
    const cuerpo = { tipo: "embarque", embarque_id: E.e261101, revision: fila("compra_embarques", E.e261101)!.revision, fecha_ingreso_stock: "2026-12-05", ...base };
    const v = await reprogramar(cuerpo, true);
    expect(v.status).toBe(200);
    const vista = (await leer<{ huella_plan: string }>(v)).data;
    expect(vista.huella_plan).toMatch(/^[0-9a-f]{64}$/);
    expect(escriturasAgr()).toEqual([]);
    const r = await reprogramar({ ...cuerpo, huella_plan: vista.huella_plan });
    expect(r.status).toBe(200);
    expect((await leer<RespuestaReprogramarLlegadaApi>(r)).data).toEqual({ tipo: "embarque", objeto_id: E.e261101, desde: ["2026-11"], hacia: "2026-12", unidades: 300 });
    expect(llamadasRpc("aplicar_movimiento_agrupador")).toHaveLength(1);
    expect(grupoEmbarque(await lista(), E.e261101)).toBeUndefined();
  });

  /** 261101 pasa a ingresar en dic-2026 (> k'), pero su entrega de C-000101 sigue en nov (≤ k'): vencido solo por su entrega (QA H1). */
  const vencidoPorEntrega = () => {
    fila("compra_embarques", E.e261101)!.fecha_llegada_estimada = "2026-12-10";
  };

  it("QA H1: un embarque vencido solo por su entrega, a una fecha en su MISMO mes de destino → 409 sigue_vencida sin escribir; a un mes posterior, sí", async () => {
    vencidoPorEntrega();
    const g = grupoEmbarque(await lista(), E.e261101);
    expect(g).toMatchObject({ vencido: 300, meses: ["2026-11"] });
    const cuerpo = { tipo: "embarque", embarque_id: E.e261101, revision: fila("compra_embarques", E.e261101)!.revision, fecha_ingreso_stock: "2026-12-20", ...base };
    const r = await reprogramar(cuerpo, true);
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("sigue_vencida");
    expect(b.error).toContain("sigue vencida por la fecha de su entrega (nov-2026)");
    expect(b.error).toContain("realinéala en el detalle del embarque");
    // Tampoco al confirmar: nunca llega a la base (que lo rechazaría por I2).
    const confirmar = await reprogramar({ ...cuerpo, huella_plan: "0".repeat(64) });
    expect(confirmar.status).toBe(409);
    expect(escriturasAgr()).toEqual([]);
    const ene = await reprogramar({ ...cuerpo, fecha_ingreso_stock: "2027-01-05" }, true);
    expect(ene.status, JSON.stringify(await leer(ene.clone()))).toBe(200);
    const vista = (await leer<{ huella_plan: string }>(ene)).data;
    const ok = await reprogramar({ ...cuerpo, fecha_ingreso_stock: "2027-01-05", huella_plan: vista.huella_plan });
    expect(ok.status).toBe(200);
    expect(grupoEmbarque(await lista(), E.e261101)).toBeUndefined();
  });

  it("QA H1: lo mismo para un paquete: fecha en el mismo mes de destino → 409 sigue_vencida sin escribir; a un mes posterior, sí", async () => {
    vencidoPorEntrega();
    const cuerpo = { tipo: "paquete", paquete_id: PAQUETE_AGR.p261101, revision_embarque: fila("compra_embarques", E.e261101)!.revision, fecha_ingreso_stock: "2026-12-20", ...base };
    const r = await reprogramar(cuerpo, true);
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("sigue_vencida");
    expect(b.error).toContain("sigue vencida por la fecha de su entrega");
    expect(escriturasAgr()).toEqual([]);
    const ene = await reprogramar({ ...cuerpo, fecha_ingreso_stock: "2027-01-05" }, true);
    expect(ene.status, JSON.stringify(await leer(ene.clone()))).toBe(200);
    const vista = (await leer<{ huella_plan: string }>(ene)).data;
    const ok = await reprogramar({ ...cuerpo, fecha_ingreso_stock: "2027-01-05", huella_plan: vista.huella_plan });
    expect(ok.status).toBe(200);
    expect(grupoEmbarque(await lista(), E.e261101)).toBeUndefined();
  });

  it("un embarque a una fecha que sigue en un mes cargado → 409 sigue_vencida; uno sin vencido → sin_vencido", async () => {
    const cuerpo = { tipo: "embarque", embarque_id: E.e261101, revision: fila("compra_embarques", E.e261101)!.revision, fecha_ingreso_stock: "2026-11-28", ...base };
    const r = await reprogramar(cuerpo, true);
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("sigue_vencida");
    expect(b.error).toContain("01-12-2026");
    const dic = await reprogramar({ ...cuerpo, embarque_id: E.e261201, revision: fila("compra_embarques", E.e261201)!.revision, fecha_ingreso_stock: "2027-01-10" }, true);
    expect(dic.status).toBe(409);
    expect((await leer(dic)).codigo).toBe("sin_vencido");
  });

  it("un paquete: el plan de ingreso propio del paquete con la fecha nueva (R-8)", async () => {
    const cuerpo = { tipo: "paquete", paquete_id: PAQUETE_AGR.p261101, revision_embarque: fila("compra_embarques", E.e261101)!.revision, fecha_ingreso_stock: "2026-12-05", ...base };
    const v = await reprogramar(cuerpo, true);
    expect(v.status).toBe(200);
    const vista = (await leer<{ huella_plan: string }>(v)).data;
    const r = await reprogramar({ ...cuerpo, huella_plan: vista.huella_plan });
    expect(r.status).toBe(200);
    expect((await leer<RespuestaReprogramarLlegadaApi>(r)).data).toEqual({ tipo: "paquete", objeto_id: PAQUETE_AGR.p261101, desde: ["2026-11"], hacia: "2026-12", unidades: 300 });
    const inexistente = await reprogramar({ ...cuerpo, paquete_id: INEXISTENTE }, true);
    expect(inexistente.status).toBe(404);
  });
});

// ─── Hallazgos de QA de 08e (A, D, G y R-13) ───

describe("08e, hallazgos de QA: «Sin embarque» = «Por cerrar», conteo para el comprador, cierres sin corte y saldo cerrado", () => {
  const sinEmbarqueDe = async (consulta = "") => {
    const r = await embarquesRuta(new NextRequest(`${URL_BASE}/compras/embarques${consulta}`));
    expect(r.status).toBe(200);
    return (await leer<RespuestaEmbarquesApi>(r)).data.sin_embarque;
  };

  it("A: compras_vencidas / unidades_vencidas de «Sin embarque» son las compras de «Por cerrar», también con el filtro de viaje", async () => {
    const d = await lista();
    const s = await sinEmbarqueDe();
    expect([s.compras_vencidas, s.unidades_vencidas]).toEqual([d.totales.compras, d.grupos.filter((g) => g.tipo === "compra").reduce((t, g) => t + g.vencido, 0)]);
    expect([s.compras_vencidas, s.unidades_vencidas]).toEqual([1, 400]);
    // El filtro de viaje cambia lo sin asignar de la tarjeta, no lo vencido.
    const delViaje = await sinEmbarqueDe(`?viaje_id=${VIAJE_AGR.v261001}`);
    expect(delViaje).toMatchObject({ por_ingresar: 1000, compras_vencidas: 1, unidades_vencidas: 400 });
  });

  it("A: una recepción manual de 150 en la entrega sin embarque: lo sin asignar sigue en 400, lo vencido baja a 250 en la tarjeta y en la pestaña", async () => {
    const ahora = new Date().toISOString();
    tablaDe("compra_linea_recepciones").push({ id: "ac000000-0000-4000-8000-000000000150", linea_id: LINEA_AGR.l102, recibida_periodo: "2026-11-01", unidades: 150, fecha_recepcion: "2026-11-20", origen: "manual", entrega_id: null, asignacion_id: null, cierre_id: null, perfil_id: null, usuario_nombre: "Planner PL", nota: null, activo: true, created_at: ahora, updated_at: ahora });
    fila("compra_lineas", LINEA_AGR.l102)!.unidades_recibidas = 150;
    expect(grupoCompra(await lista(), COMPRA_AGR.c102)?.vencido).toBe(250);
    const s = await sinEmbarqueDe();
    expect(s.por_mes.find((m) => m.mes === "2026-11")?.unidades).toBe(400);
    expect([s.compras_vencidas, s.unidades_vencidas]).toEqual([1, 250]);
  });

  it("G: el conteo de la pestaña va en `totales_todos` (sin ?solo=mios), aunque se filtren los embarques", async () => {
    entrarComo("c1");
    const todo = await lista();
    expect(todo.totales_todos).toEqual({ llegadas: 2, embarques: 1, compras: 1, unidades: 700, unidades_posibles: 0 });
    entrarComo("pl");
    const mios = await lista("?solo=mios");
    expect(mios.totales).toEqual({ llegadas: 1, embarques: 0, compras: 1, unidades: 400, unidades_posibles: 0 });
    expect(mios.totales_todos).toEqual(todo.totales_todos);
  });

  it("D: los cierres de la ventana de 60 días no se cortan en 100; por encima del tope, `cierres_truncado`", async () => {
    await cerrarConVista([pedido261101()]);
    const original = tablaDe("compra_cierres_llegada")[0];
    const base = new Date(String(original.created_at)).getTime();
    const clonar = (desde: number, hasta: number) => {
      for (let i = desde; i < hasta; i++) tablaDe("compra_cierres_llegada").push({ ...original, id: `ae000000-0000-4000-8000-${String(i).padStart(12, "0")}`, lote_id: `af000000-0000-4000-8000-${String(i).padStart(12, "0")}`, created_at: new Date(base - (i + 1) * 60_000).toISOString() });
    };
    clonar(0, 149);
    let d = await lista();
    expect(d.cierres_recientes).toHaveLength(150);
    expect(d.cierres_truncado).toBe(false);
    // El más viejo (el 150.º) viene y se puede deshacer.
    const viejo = d.cierres_recientes.at(-1);
    expect(viejo?.id).toBe("ae000000-0000-4000-8000-000000000148");
    clonar(149, 1000);
    d = await lista();
    expect(d.cierres_recientes).toHaveLength(1000);
    expect(d.cierres_truncado).toBe(true);
    expect(d.cierres_recientes[0].id).toBe(original.id);
  });

  it("R-13: cerrado 261101 y después cerrado el saldo de C-000101, deshacer → 409 saldo_cerrado y no escribe nada", async () => {
    const { respuesta } = await cerrarConVista([pedido261101()]);
    const cierreId = (await leer<RespuestaCerrarLlegadasApi>(respuesta)).data.cierres[0].id;
    // Cancelar el saldo deja la compra `recibida` con `cancelada_at` (regla 0.11 d de la 08).
    Object.assign(fila("compras", COMPRA_AGR.c101)!, { estado: "recibida", cancelada_at: "2026-12-16T15:00:00.000Z" });
    const antes = JSON.stringify({ c: tablaDe("compras"), r: tablaDe("compra_linea_recepciones"), k: tablaDe("compra_cierres_llegada"), e: tablaDe("compra_embarques") });
    const r = await deshacer(cierreId, { motivo: "Se cerró por error" });
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("saldo_cerrado");
    expect(b.error).toContain("saldo cerrado");
    expect(JSON.stringify({ c: tablaDe("compras"), r: tablaDe("compra_linea_recepciones"), k: tablaDe("compra_cierres_llegada"), e: tablaDe("compra_embarques") })).toBe(antes);
    expect(fila("compra_cierres_llegada", cierreId)!.revertido_at).toBeNull();
    expect(fila("compra_embarques", E.e261101)!.estado).toBe("recibido");
  });
});

describe("08e §5.5: el detalle del embarque trae el cierre vigente del embarque y de sus paquetes", () => {
  const detalle = async (id: string) => {
    const r = await unEmbarqueRuta(new NextRequest(`${URL_BASE}/compras/embarques/${id}`), { params: Promise.resolve({ id }) });
    expect(r.status).toBe(200);
    return (await leer<{ embarque: EmbarqueDetalleApi }>(r)).data.embarque;
  };

  it("sin cierres, `cierre: null` en el embarque y en cada paquete", async () => {
    const e = await detalle(E.e261101);
    expect(e.cierre).toBeNull();
    expect(e.paquetes.every((p) => p.cierre === null)).toBe(true);
  });

  it("cerrado 261101: el embarque (Recibido) y su paquete con el pendiente cerrado traen quién y cuándo; deshecho, vuelven a null", async () => {
    const { respuesta } = await cerrarConVista([pedido261101()]);
    const cierreId = (await leer<RespuestaCerrarLlegadasApi>(respuesta)).data.cierres[0].id;
    const at = String(fila("compra_cierres_llegada", cierreId)!.created_at);
    const e = await detalle(E.e261101);
    expect(e.estado).toBe("recibido");
    expect(e.cierre).toEqual({ at, por: { perfil_id: PERFIL_AGR.pl, nombre: "Planner PL" } });
    // 08o: el cierre del paquete dice además lo sin OC emitida que le queda (aquí nada).
    expect(e.paquetes.find((p) => p.id === PAQUETE_AGR.p261101)?.cierre).toEqual({ at, por: { perfil_id: PERFIL_AGR.pl, nombre: "Planner PL" }, quedan_posibles: 0 });
    // El otro paquete (sin asignaciones) no recibió nada de ese cierre.
    expect(e.paquetes.filter((p) => p.id !== PAQUETE_AGR.p261101).every((p) => p.cierre === null)).toBe(true);
    expect((await deshacer(cierreId, { motivo: "Se cerró por error" })).status).toBe(200);
    const despues = await detalle(E.e261101);
    expect(despues.cierre).toBeNull();
    expect(despues.paquetes.every((p) => p.cierre === null)).toBe(true);
  });
});

// ─── 08h (§2.9, R-28): mover la llegada esperada antes de la OC (`entregas` en el cuerpo) ───

describe("08h · POST /api/compras/llegadas/reprogramar con entregas: modo previa a la OC", () => {
  const base = { motivo: "El proveedor confirmó otra fecha", causa: "produccion", k_prima: "2026-11" };
  const cuerpoC103 = (extra: Record<string, unknown> = {}) => ({
    tipo: "compra",
    compra_id: COMPRA_AGR.c103,
    revision: fila("compras", COMPRA_AGR.c103)!.revision,
    periodo: "2027-02",
    entregas: [ENTREGA_AGR.c103Nov],
    ...base,
    ...extra,
  });

  it("el planner mueve la llegada de un borrador: vista con huella (sin escribir) y al confirmar el plan va con modo previa_oc", async () => {
    const v = await reprogramar(cuerpoC103(), true);
    expect(v.status).toBe(200);
    const vista = (await leer<VistaReprogramarCompraApi>(v)).data;
    expect(vista).toMatchObject({ desde: ["2026-11"], hacia: "2027-02", unidades: 120, texto: "C-000103 · nov-2026 → feb-2027 · 120 u" });
    expect(escriturasAgr()).toEqual([]);
    const r = await reprogramar({ ...cuerpoC103(), huella_plan: vista.huella_plan });
    expect(r.status).toBe(200);
    expect((await leer<RespuestaReprogramarLlegadaApi>(r)).data).toMatchObject({ tipo: "compra", objeto_id: COMPRA_AGR.c103, hacia: "2027-02", unidades: 120 });
    const plan = llamadasRpc("reprogramar_compra_suelta")[0].args.p_plan as Record<string, unknown>;
    expect(plan).toMatchObject({ modo: "previa_oc", compra_id: COMPRA_AGR.c103, periodo: "2027-02", movimientos: [{ linea_id: LINEA_AGR.l103, entrega_id: ENTREGA_AGR.c103Nov, unidades: 120 }] });
  });

  it("la huella del modo previa a la OC no sirve para el modo de 08e (y al revés): sin entregas el borrador ni siquiera entra (R-1 de 08e)", async () => {
    const vista = (await leer<VistaReprogramarCompraApi>(await reprogramar(cuerpoC103(), true))).data;
    const { entregas: _sinEntregas, ...sin } = cuerpoC103();
    void _sinEntregas;
    const r = await reprogramar({ ...sin, huella_plan: vista.huella_plan });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(llamadasRpc("reprogramar_compra_suelta")).toEqual([]);
  });

  it("una compra con OC → 409 no_previa_oc; un comprador con un borrador ajeno → 403 solo_compra_propia; una entrega ajena → 404 no_pertenece; a un mes ≤ k' → 409 sigue_vencida", async () => {
    const conOc = await reprogramar({ ...cuerpoC103(), compra_id: COMPRA_AGR.c102, revision: fila("compras", COMPRA_AGR.c102)!.revision, entregas: [ENTREGA_AGR.c102Nov] }, true);
    expect(conOc.status).toBe(409);
    expect((await leer(conOc)).codigo).toBe("no_previa_oc");

    fila("compras", COMPRA_AGR.c103)!.perfil_id = PERFIL_AGR.c2;
    entrarComo("c1");
    const ajena = await reprogramar(cuerpoC103(), true);
    expect(ajena.status).toBe(403);
    expect((await leer(ajena)).codigo).toBe("solo_compra_propia");
    entrarComo("c2");
    expect((await reprogramar(cuerpoC103(), true)).status).toBe(200);

    entrarComo("pl");
    const otra = await reprogramar(cuerpoC103({ entregas: [ENTREGA_AGR.c102Nov] }), true);
    expect(otra.status).toBe(404);
    expect((await leer(otra)).codigo).toBe("no_pertenece");
    const vencida = await reprogramar(cuerpoC103({ periodo: "2026-11" }), true);
    expect(vencida.status).toBe(409);
    expect((await leer(vencida)).codigo).toBe("sigue_vencida");
    expect(escriturasAgr()).toEqual([]);
  });
});

// ─── 08o: las compras sin OC emitida en «Por cerrar» (R-5, R-6 y R-8 por la API) ───

describe("08o: un embarque solo con una compra sin OC emitida vencida (C-000101 en aprobación JPA, OC 4530)", () => {
  const sinOc = () => {
    const c = fila("compras", COMPRA_AGR.c101)!;
    c.estado = "borrador";
    c.etapa = "aprobacion_jpa";
    c.numero_oc = "4530";
  };
  const TEXTO = "La compra C-000101 está por aprobar: si llegó, completa la aprobación, emite la OC y vuelve a cerrar; si no llegó, reprográmala.";

  it("R-5: la lista y la alerta lo traen, con el firme y lo sin OC emitida separados y el bloqueo sin_oc_vencido", async () => {
    sinOc();
    const d = await lista();
    expect(d.totales).toEqual({ llegadas: 2, embarques: 1, compras: 1, unidades: 400, unidades_posibles: 300 });
    const g = grupoEmbarque(d, E.e261101);
    expect(g).toMatchObject({ vencido: 0, vencido_posibles: 300, borradores_excluidos: 1, estado_embarque_despues: null });
    expect(g?.compras).toEqual([expect.objectContaining({ numero: "C-000101", numero_oc: "4530", unidades: 300, sin_oc: true, etapa: "aprobacion_jpa" })]);
    expect(g?.bloqueo_cierre).toEqual({ motivo: "sin_oc_vencido", texto: TEXTO, compras: [expect.objectContaining({ id: COMPRA_AGR.c101, numero: "C-000101", mes_llegada: "2026-11" })] });
    expect(g?.paquetes).toEqual([expect.objectContaining({ vencido: 0, vencido_posibles: 300, bloqueo_cierre: expect.objectContaining({ motivo: "sin_oc_vencido", texto: TEXTO }) })]);
    // La tarjeta de 08f dice «Ingreso vencido» (si y solo si está en la lista).
    expect(g?.embarque.ingreso).toMatchObject({ estado: "ingreso_vencido", por_ingresar: 0, borrador: 300 });
    const r = await resumenRuta();
    expect((await leer<ResumenLlegadasApi>(r)).data).toEqual({ estado: "ok", k_prima: "2026-11", periodo_actual: "2026-12", llegadas: 2, embarques: 1, compras: 1, unidades: 400, unidades_posibles: 300 });
  });

  it("R-6: cerrar (vista previa o confirmar) → 409 sin_oc_vencido con el texto por etapa, sin llamar a la base", async () => {
    sinOc();
    for (const previsualizar of [true, false]) {
      const r = await cerrar({ grupos: [pedido261101()], k_prima: "2026-11", ...(previsualizar ? {} : { huella_plan: "a".repeat(32) }) }, previsualizar);
      expect(r.status).toBe(409);
      const b = await leer(r);
      expect(b.codigo).toBe("sin_oc_vencido");
      expect(b.error).toBe(TEXTO);
    }
    const paquete = await cerrar({ grupos: [{ tipo: "paquete", paquete_id: PAQUETE_AGR.p261101, revision_embarque: fila("compra_embarques", E.e261101)!.revision }], k_prima: "2026-11" }, true);
    expect(paquete.status).toBe(409);
    expect((await leer(paquete)).codigo).toBe("sin_oc_vencido");
    expect(llamadasRpc("cerrar_llegadas")).toEqual([]);
    expect(escriturasAgr()).toEqual([]);
  });

  it("R-8: reprogramar el embarque a dic mueve lo sin OC emitida (unidades 300) y sale de la lista", async () => {
    sinOc();
    const cuerpo = { tipo: "embarque", embarque_id: E.e261101, revision: fila("compra_embarques", E.e261101)!.revision, fecha_ingreso_stock: "2026-12-05", motivo: "No llegó: sigue en aprobación", causa: "produccion", k_prima: "2026-11" };
    const v = await reprogramar(cuerpo, true);
    expect(v.status).toBe(200);
    const vista = (await leer<{ huella_plan: string }>(v)).data;
    const r = await reprogramar({ ...cuerpo, huella_plan: vista.huella_plan });
    expect(r.status).toBe(200);
    expect((await leer<RespuestaReprogramarLlegadaApi>(r)).data).toEqual({ tipo: "embarque", objeto_id: E.e261101, desde: ["2026-11"], hacia: "2026-12", unidades: 300 });
    expect(llamadasRpc("aplicar_movimiento_agrupador")).toHaveLength(1);
    expect(grupoEmbarque(await lista(), E.e261101)).toBeUndefined();
  });
});
