import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { escenario, tablaDe } from "./compras.fake-db";
import { clienteAgrupadores, entrarComo, escriturasAgr, iniciarAgrupadores, llamadasRpc, reemplazos } from "./agrupadores.fake-db";

// Los mismos dobles que `agrupadores.handlers.test.ts`: servicio REAL, base en memoria y guards falsos por rol.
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

import { GET as listaEmbarques } from "@/app/api/compras/embarques/route";
import { GET as unEmbarque } from "@/app/api/compras/embarques/[id]/route";
import { DELETE as quitarValidacionRuta, POST as validarRuta } from "@/app/api/compras/embarques/[id]/validacion/route";
import { GET as sinAsignar } from "@/app/api/compras/agrupadores/sin-asignar/route";
import { GET as historial } from "@/app/api/compras/agrupadores/historial/route";
import { listarEmbarques } from "@/lib/compras/agrupadores/servicio";
import { embarquesQuerySchema } from "@/lib/compras/agrupadores/esquemas";
import { MENSAJE_ERROR_AGRUPADOR } from "@/lib/compras/agrupadores/tipos-api";
import type { EmbarqueDetalleApi, EventoAgrupadorApi, RespuestaEmbarquesApi, SinAgrupadorApi } from "@/lib/compras/agrupadores/tipos-api";
import type { Db } from "@/lib/proyeccion/servicio-base";
import { reiniciarCaches } from "@/lib/flujo/cache";
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import { COMPRA_AGR, EMBARQUE_AGR, PERFIL_AGR, VIAJE_AGR } from "./agrupadores.fixture";

/**
 * Ficha 08f (T2 backend): la lista de Embarques con `ingreso`, `validacion`, `k_prima` y `sin_embarque`; el detalle con su historial de
 * validaciones; y `POST|DELETE …/embarques/[id]/validacion` con el servicio REAL y la base en memoria (las funciones de la 0048 se simulan en
 * `agrupadores.fake-db.ts`; el humo de SQL lo prueba la base). Escenario de la ficha 08b: caso 1 (l1 nov 300 → 261101 / paquete 261101 y
 * dic 200 → 261201), hoy 2026-10-15, `k' = 2026-09`. R-1, R-5 a R-8, R-10 a R-12 y los 409 de §4.3.
 */

const URL_BASE = "http://localhost/api";
const get = (ruta: string, consulta = "") => new NextRequest(`${URL_BASE}${ruta}${consulta}`);
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string };
const INEXISTENTE = "00000000-0000-4000-8000-999999999999";
const E = EMBARQUE_AGR;
const fila = (t: string, id: unknown) => tablaDe(t).find((f) => f.id === id);

const lista = async (consulta = "") => {
  const r = await listaEmbarques(get("/compras/embarques", consulta));
  expect(r.status).toBe(200);
  return (await leer<RespuestaEmbarquesApi>(r)).data;
};
const detalle = async (id: string) => {
  const r = await unEmbarque(get("/x"), ctx(id));
  expect(r.status).toBe(200);
  return (await leer<{ embarque: EmbarqueDetalleApi }>(r)).data.embarque;
};
const validar = (id: string, cuerpo: unknown) =>
  validarRuta(new NextRequest(`${URL_BASE}/compras/embarques/${id}/validacion`, { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } }), ctx(id));
const quitar = (id: string, consulta = "") => quitarValidacionRuta(new NextRequest(`${URL_BASE}/compras/embarques/${id}/validacion${consulta}`, { method: "DELETE" }), ctx(id));

/** Valida con lo que muestra el detalle (revisión y huella vigentes). */
async function validarComoSeVe(id: string, nota?: string) {
  const d = await detalle(id);
  return validar(id, { revision: d.revision, huella: d.ingreso.huella, ...(nota === undefined ? {} : { nota }) });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T15:00:00.000Z"));
  iniciarAgrupadores({ caso1: true });
  entrarComo("pl");
  reiniciarCaches();
  reiniciarCacheCatalogo();
});
afterEach(() => {
  vi.useRealTimers();
});

// ─── GET /api/compras/embarques ───

describe("GET /api/compras/embarques (08f §4.1): ingreso, validación, k' y «Sin embarque»", () => {
  it("responde { embarques, k_prima, sin_embarque } y cada embarque trae su bloque `ingreso` y `validacion` (R-1)", async () => {
    const d = await lista();
    expect(Object.keys(d).sort()).toEqual(["embarques", "k_prima", "sin_embarque"]);
    expect(d.k_prima).toBe("2026-09");
    const e = d.embarques.find((x) => x.id === E.e261101);
    expect(e?.ingreso).toMatchObject({
      por_ingresar: 300,
      asignadas: 300,
      borrador: 0,
      por_mes: [{ mes: "2026-11", unidades: 300, paquetes: [] }],
      por_marca: [{ etiqueta: "ALFA", unidades: 300 }],
      primer_mes: "2026-11",
      estado: "ingreso_pendiente",
      en_cd_desde: null,
      ocs: ["C-000101"],
    });
    expect(e?.ingreso.huella).toMatch(/^[0-9a-f]{32}$/);
    expect(e?.validacion).toBeNull();
    expect(d.embarques.find((x) => x.id === E.e270301)?.ingreso).toMatchObject({ por_ingresar: 0, estado: "sin_pendientes", por_mes: [], primer_mes: null });
  });

  it("orden de las tarjetas (R-13): con pendiente por primer mes; después sin pendiente por mes de ingreso al stock", async () => {
    const d = await lista();
    expect(d.embarques.map((e) => e.codigo)).toEqual(["261101", "261201", "261102", "270301"]);
  });

  it("filtro pendiente=con|sin|todos (por defecto todos); un valor desconocido es 400", async () => {
    expect((await lista("?pendiente=con")).embarques.map((e) => e.codigo)).toEqual(["261101", "261201"]);
    expect((await lista("?pendiente=sin")).embarques.map((e) => e.codigo)).toEqual(["261102", "270301"]);
    expect((await lista("?pendiente=todos")).embarques).toHaveLength(4);
    expect((await listaEmbarques(get("/compras/embarques", "?pendiente=quizas"))).status).toBe(400);
  });

  it("un cancelado sale en «todos» con la insignia «Cancelado» y no en con/sin", async () => {
    fila("compra_embarques", E.e270301)!.estado = "cancelado";
    const todos = await lista();
    expect(todos.embarques.at(-1)).toMatchObject({ codigo: "270301", ingreso: { estado: "cancelado" } });
    expect((await lista("?pendiente=sin")).embarques.map((e) => e.codigo)).toEqual(["261102"]);
  });

  it("el texto busca también en las OCs con pendiente", async () => {
    expect((await lista("?q=C-000101")).embarques.map((e) => e.codigo)).toEqual(["261101", "261201"]);
  });

  it("«Retrasado»: el Ingreso CD ya pasó y el mes de ingreso es posterior a k'", async () => {
    vi.setSystemTime(new Date("2026-11-25T15:00:00.000Z"));
    const d = await lista();
    const e = d.embarques.find((x) => x.id === E.e261101);
    // k' sale de los meses publicados del escenario: con «hoy» 25-nov sigue siendo anterior a nov-2026.
    expect(d.k_prima !== null && d.k_prima < "2026-11").toBe(true);
    expect(e?.ingreso).toMatchObject({ estado: "retrasado", en_cd_desde: "2026-11-20" });
    expect(d.embarques.find((x) => x.id === E.e261201)?.ingreso.estado).toBe("ingreso_pendiente");
  });

  // 08o (decisión 560; cambia la expectativa de 08f): el borrador sigue fuera del firme, pero se espera: ya no es «Sin pendientes».
  it("los borradores no cuentan en el firme: van en `borrador`, `posibles` y `compras_sin_oc` (R-1; 08o R-2)", async () => {
    fila("compras", COMPRA_AGR.c101)!.estado = "borrador";
    const e = (await lista()).embarques.find((x) => x.id === E.e261101);
    expect(e?.ingreso).toMatchObject({ por_ingresar: 0, borrador: 300, ocs: [], compras_sin_oc: [{ numero: "C-000101", numero_oc: null, etapa: "negociacion" }] });
    expect(e?.ingreso.estado).not.toBe("sin_pendientes");
    expect(e?.ingreso.por_mes.reduce((s, m) => s + m.posibles, 0)).toBe(300);
  });

  it("«Sin embarque» (R-11): lo sin asignar de compras confirmadas = la suma de «Sin agrupador» de esas compras; sin borradores", async () => {
    const d = await lista();
    // C-000101: el lote l2 (mar 600 + abr 400) sin embarque; C-000102: 400 en nov. C-000103 está en borrador: no entra.
    expect(d.sin_embarque).toEqual({
      por_ingresar: 1400,
      compras: 2,
      por_mes: [
        { mes: "2026-11", unidades: 400 },
        { mes: "2027-03", unidades: 600 },
        { mes: "2027-04", unidades: 400 },
      ],
      // 08e: con k' = sep nada sin embarque está vencido (lo de «Por cerrar»).
      compras_vencidas: 0,
      unidades_vencidas: 0,
    });
    const s = (await leer<SinAgrupadorApi>(await sinAsignar(get("/compras/agrupadores/sin-asignar")))).data;
    expect(s.entregas.filter((x) => x.compra.estado === "confirmada").reduce((t, x) => t + x.sin_asignar, 0)).toBe(d.sin_embarque.por_ingresar);
    expect(s.entregas.some((x) => x.compra.estado === "borrador")).toBe(true);
  });

  it("«Sin embarque» respeta el filtro de viaje", async () => {
    expect((await lista(`?viaje_id=${VIAJE_AGR.v261001}`)).sin_embarque).toMatchObject({ por_ingresar: 1000, compras: 1 });
    expect((await lista("?viaje_id=sin_viaje")).sin_embarque).toMatchObject({ por_ingresar: 400, compras: 1 });
  });

  it("R-12: el número de lecturas no depende de cuántos embarques haya (sin N+1)", async () => {
    const contar = async () => {
      reiniciarCaches();
      reiniciarCacheCatalogo();
      const base = clienteAgrupadores();
      let lecturas = 0;
      const cliente = {
        from: (t: string) => {
          lecturas += 1;
          return base.from(t);
        },
        rpc: (nombre: string, args: Record<string, unknown> = {}) => {
          lecturas += 1;
          return base.rpc(nombre, args);
        },
      } as unknown as Db;
      const r = await listarEmbarques(cliente, { id: PERFIL_AGR.pl, nombre: "Planner PL", rol: "planner" }, embarquesQuerySchema.parse({}));
      expect(r.respuesta).toBeNull();
      return { lecturas, embarques: r.data?.embarques.length ?? 0 };
    };
    const antes = await contar();
    const plantilla = fila("compra_embarques", E.e270301)!;
    for (let k = 0; k < 30; k += 1) tablaDe("compra_embarques").push({ ...plantilla, id: `e8f00000-0000-4000-8000-${String(k).padStart(12, "0")}`, codigo: `27${String(k).padStart(4, "0")}` });
    const despues = await contar();
    expect(despues.embarques).toBe(antes.embarques + 30);
    expect(despues.lecturas).toBe(antes.lecturas);
  });
});

// ─── POST …/validacion ───

describe("POST /api/compras/embarques/[id]/validacion (08f §4.3)", () => {
  it("valida con la revisión y la huella que se vieron: 200 con el detalle, vigente, sin subir la revisión del embarque y con su evento (R-7, R-8)", async () => {
    const antes = await detalle(E.e261101);
    const r = await validar(E.e261101, { revision: antes.revision, huella: antes.ingreso.huella, nota: "  Coincide con Por recibir  " });
    expect(r.status).toBe(200);
    const e = (await leer<{ embarque: EmbarqueDetalleApi }>(r)).data.embarque;
    expect(e.revision).toBe(antes.revision);
    expect(e.validacion).toMatchObject({ por: { perfil_id: PERFIL_AGR.pl, nombre: "Planner PL" }, revision: antes.revision, unidades: 300, nota: "Coincide con Por recibir", vigente: true, desactualizada_por: null });
    expect(e.validaciones).toHaveLength(1);
    expect(e.validaciones[0]).toMatchObject({ id: e.validacion?.id, resumen: [{ mes: "2026-11", unidades: 300 }], fin: null, fin_at: null, fin_por: null });
    const llamada = llamadasRpc("embarque_validar").at(-1)?.args;
    expect(llamada).toMatchObject({ p_embarque_id: E.e261101, p_revision: antes.revision, p_huella: antes.ingreso.huella, p_unidades: 300, p_resumen: [{ mes: "2026-11", unidades: 300 }], p_nota: "Coincide con Por recibir", p_actor: { perfil_id: PERFIL_AGR.pl, nombre: "Planner PL" } });
    expect(Number(fila("compra_embarques", E.e261101)?.revision)).toBe(antes.revision);
    const h = (await leer<{ eventos: EventoAgrupadorApi[] }>(await historial(get("/compras/agrupadores/historial", `?embarque_id=${E.e261101}`)))).data.eventos;
    expect(h.at(-1)).toMatchObject({ accion: "validar", usuario_nombre: "Planner PL", motivo: "Coincide con Por recibir" });
  });

  it("la lista muestra la misma huella que el detalle y la validación vigente", async () => {
    const enLista = (await lista()).embarques.find((e) => e.id === E.e261101);
    expect(enLista?.ingreso.huella).toBe((await detalle(E.e261101)).ingreso.huella);
    expect((await validar(E.e261101, { revision: enLista?.revision, huella: enLista?.ingreso.huella })).status).toBe(200);
    expect((await lista()).embarques.find((e) => e.id === E.e261101)?.validacion).toMatchObject({ vigente: true, nota: null });
  });

  it("caduca sola: «cambió después» por contenido (editar la compra) o por revisión del embarque (R-5)", async () => {
    expect((await validarComoSeVe(E.e261101)).status).toBe(200);
    fila("compras", COMPRA_AGR.c101)!.revision = 99;
    expect((await lista()).embarques.find((e) => e.id === E.e261101)?.validacion).toMatchObject({ vigente: false, desactualizada_por: "contenido" });
    fila("compra_embarques", E.e261101)!.revision = Number(fila("compra_embarques", E.e261101)?.revision) + 1;
    expect((await detalle(E.e261101)).validacion).toMatchObject({ vigente: false, desactualizada_por: "revision" });
  });

  it("validar de nuevo reemplaza a la anterior: una sola abierta y el historial con la más reciente primero (R-6)", async () => {
    expect((await validarComoSeVe(E.e261101, "primera")).status).toBe(200);
    entrarComo("a");
    const r = await validarComoSeVe(E.e261101, "segunda");
    expect(r.status).toBe(200);
    const e = (await leer<{ embarque: EmbarqueDetalleApi }>(r)).data.embarque;
    expect(e.validacion).toMatchObject({ nota: "segunda", por: { nombre: "Admin A" } });
    expect(e.validaciones.map((v) => [v.nota, v.fin])).toEqual([
      ["segunda", null],
      ["primera", "reemplazada"],
    ]);
    expect(e.validaciones[1].fin_por).toEqual({ perfil_id: PERFIL_AGR.a, nombre: "Admin A" });
    expect(tablaDe("compra_embarque_validaciones").filter((v) => v.embarque_id === E.e261101 && v.fin_at === null)).toHaveLength(1);
  });

  it("un embarque vacío se puede validar («no trae nada por ingresar»)", async () => {
    const r = await validarComoSeVe(E.e270301);
    expect(r.status).toBe(200);
    expect((await leer<{ embarque: EmbarqueDetalleApi }>(r)).data.embarque.validacion).toMatchObject({ unidades: 0, vigente: true });
  });

  it("409 validacion_cambio si la huella ya no es la que se vio, sin llamar a la base", async () => {
    const d = await detalle(E.e261101);
    fila("compras", COMPRA_AGR.c101)!.revision = 50;
    const r = await validar(E.e261101, { revision: d.revision, huella: d.ingreso.huella });
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "validacion_cambio", error: MENSAJE_ERROR_AGRUPADOR.validacion_cambio });
    expect(llamadasRpc("embarque_validar")).toHaveLength(0);
  });

  it("409 agrupador_cambio si la revisión ya no es la vigente; 409 no_editable si está cancelado; 404 si no existe", async () => {
    const d = await detalle(E.e261101);
    const r1 = await validar(E.e261101, { revision: d.revision + 1, huella: d.ingreso.huella });
    expect(r1.status).toBe(409);
    expect((await leer(r1)).codigo).toBe("agrupador_cambio");

    const vacio = await detalle(E.e270301);
    fila("compra_embarques", E.e270301)!.estado = "cancelado";
    const r2 = await validar(E.e270301, { revision: vacio.revision, huella: vacio.ingreso.huella });
    expect(r2.status).toBe(409);
    expect((await leer(r2)).codigo).toBe("no_editable");

    const r3 = await validar(INEXISTENTE, { revision: 0, huella: "a".repeat(32) });
    expect(r3.status).toBe(404);
    expect((await leer(r3)).codigo).toBe("no_encontrado");
    expect(llamadasRpc("embarque_validar")).toHaveLength(0);
  });

  it("la carrera que gana la base bajo candado también llega como 409 (la revisión cambió entre la lectura y el candado)", async () => {
    reemplazos.embarque_validar = () => ({ data: { ok: false, motivo: "agrupador_cambio" }, error: null });
    const r = await validarComoSeVe(E.e261101);
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("agrupador_cambio");
  });

  it("sin nota viaja `p_nota: null`; un `check` de la base (23514) llega como 400 con texto en castellano", async () => {
    expect((await validarComoSeVe(E.e261101)).status).toBe(200);
    expect(llamadasRpc("embarque_validar").at(-1)?.args.p_nota).toBeNull();
    reemplazos.embarque_validar = () => ({ data: null, error: { code: "23514", message: "violates check constraint compra_embarque_validaciones_resumen_check", details: null, hint: null } });
    const r = await validarComoSeVe(E.e261101);
    expect(r.status).toBe(400);
    const cuerpo = await leer(r);
    expect(cuerpo.codigo).toBe("validacion_invalida");
    expect(cuerpo.error).toMatch(/recarga/);
  });

  it("400 con cuerpo inválido: huella mal formada, nota de más de 200, revisión negativa o un campo desconocido", async () => {
    const d = await detalle(E.e261101);
    for (const cuerpo of [
      { revision: d.revision, huella: "XYZ" },
      { revision: d.revision, huella: d.ingreso.huella.toUpperCase() },
      { revision: d.revision, huella: d.ingreso.huella, nota: "n".repeat(201) },
      { revision: -1, huella: d.ingreso.huella },
      { revision: d.revision, huella: d.ingreso.huella, unidades: 300 },
      { huella: d.ingreso.huella },
    ]) {
      expect((await validar(E.e261101, cuerpo)).status, JSON.stringify(cuerpo)).toBe(400);
    }
    expect(escriturasAgr()).toEqual([]);
  });

  it("R-10: el comprador recibe 403 y no escribe; sin sesión, 401", async () => {
    const d = await detalle(E.e261101);
    entrarComo("c1");
    expect((await validar(E.e261101, { revision: d.revision, huella: d.ingreso.huella })).status).toBe(403);
    escenario.usuario = { ...escenario.usuario, rol: "sin_sesion" };
    expect((await validar(E.e261101, { revision: d.revision, huella: d.ingreso.huella })).status).toBe(401);
    expect(escriturasAgr()).toEqual([]);
    expect(tablaDe("compra_embarque_validaciones")).toEqual([]);
  });

  it("el comprador ve la marca (lectura con requireUser)", async () => {
    expect((await validarComoSeVe(E.e261101)).status).toBe(200);
    entrarComo("c1");
    expect((await lista()).embarques.find((e) => e.id === E.e261101)?.validacion?.vigente).toBe(true);
  });
});

// ─── DELETE …/validacion ───

describe("DELETE /api/compras/embarques/[id]/validacion?validacion=<uuid> (08f §4.3)", () => {
  const abierta = async (id: string) => (await detalle(id)).validacion?.id ?? "";

  it("quita la abierta: 200 con validacion = null, el historial con fin «quitada» y el evento (R-8)", async () => {
    expect((await validarComoSeVe(E.e261101)).status).toBe(200);
    const id = await abierta(E.e261101);
    const r = await quitar(E.e261101, `?validacion=${id}`);
    expect(r.status).toBe(200);
    const e = (await leer<{ embarque: EmbarqueDetalleApi }>(r)).data.embarque;
    expect(e.validacion).toBeNull();
    expect(e.validaciones[0]).toMatchObject({ id, fin: "quitada", fin_por: { perfil_id: PERFIL_AGR.pl, nombre: "Planner PL" } });
    expect(llamadasRpc("embarque_quitar_validacion").at(-1)?.args).toEqual({ p_embarque_id: E.e261101, p_validacion_id: id, p_actor: { perfil_id: PERFIL_AGR.pl, nombre: "Planner PL" } });
    const h = (await leer<{ eventos: EventoAgrupadorApi[] }>(await historial(get("/compras/agrupadores/historial", `?embarque_id=${E.e261101}`)))).data.eventos;
    expect(h.at(-1)?.accion).toBe("quitar_validacion");
  });

  it("vale en un embarque cancelado (limpia la marca)", async () => {
    expect((await validarComoSeVe(E.e270301)).status).toBe(200);
    const id = await abierta(E.e270301);
    fila("compra_embarques", E.e270301)!.estado = "cancelado";
    expect((await quitar(E.e270301, `?validacion=${id}`)).status).toBe(200);
  });

  it("409 sin_validacion si ya no tiene una abierta; 409 validacion_cambio (con su propio texto) si la abierta es otra", async () => {
    const r1 = await quitar(E.e261101, `?validacion=${INEXISTENTE}`);
    expect(r1.status).toBe(409);
    expect(await leer(r1)).toMatchObject({ codigo: "sin_validacion", error: MENSAJE_ERROR_AGRUPADOR.sin_validacion });

    expect((await validarComoSeVe(E.e261101)).status).toBe(200);
    const vieja = await abierta(E.e261101);
    expect((await validarComoSeVe(E.e261101)).status).toBe(200);
    const r2 = await quitar(E.e261101, `?validacion=${vieja}`);
    expect(r2.status).toBe(409);
    const cuerpo = await leer(r2);
    expect(cuerpo.codigo).toBe("validacion_cambio");
    expect(cuerpo.error).toMatch(/recarga/);
    expect(cuerpo.error).not.toBe(MENSAJE_ERROR_AGRUPADOR.validacion_cambio);
  });

  it("404 si el embarque no existe; 400 sin `validacion` o con un id inválido, sin llamar a la base", async () => {
    const r = await quitar(INEXISTENTE, `?validacion=${INEXISTENTE}`);
    expect(r.status).toBe(404);
    expect((await leer(r)).codigo).toBe("no_encontrado");
    const antes = llamadasRpc("embarque_quitar_validacion").length;
    expect((await quitar(E.e261101)).status).toBe(400);
    expect((await quitar(E.e261101, "?validacion=abc")).status).toBe(400);
    expect(llamadasRpc("embarque_quitar_validacion")).toHaveLength(antes);
  });

  it("R-10: el comprador recibe 403 y no escribe", async () => {
    expect((await validarComoSeVe(E.e261101)).status).toBe(200);
    const id = await abierta(E.e261101);
    entrarComo("c2");
    expect((await quitar(E.e261101, `?validacion=${id}`)).status).toBe(403);
    expect(llamadasRpc("embarque_quitar_validacion")).toHaveLength(0);
  });
});

// ─── 08o: un embarque solo con una compra sin OC emitida (R-2 y R-11 por la API) ───

describe("08o: GET /api/compras/embarques y validar con una compra sin OC emitida (C-000101 en aprobación JPA, OC 4530)", () => {
  const sinOc = () => {
    const c = fila("compras", COMPRA_AGR.c101)!;
    c.estado = "borrador";
    c.etapa = "aprobacion_jpa";
    c.numero_oc = "4530";
  };

  it("R-2: entra en «Con pendiente», trae compras_sin_oc y la búsqueda q=4530 (o C-000101) lo encuentra", async () => {
    sinOc();
    const con = await lista("?pendiente=con");
    const e = con.embarques.find((x) => x.id === E.e261101);
    expect(e?.ingreso).toMatchObject({ por_ingresar: 0, borrador: 300, ocs: [], compras_sin_oc: [{ numero: "C-000101", numero_oc: "4530", etapa: "aprobacion_jpa" }] });
    expect((await lista("?pendiente=sin")).embarques.some((x) => x.id === E.e261101)).toBe(false);
    expect((await lista("?q=4530")).embarques.map((x) => x.id)).toContain(E.e261101);
    expect((await lista("?q=C-000101")).embarques.map((x) => x.id)).toContain(E.e261101);
  });

  it("R-11: validar un embarque solo sin OC emitida manda unidades 0 y resumen vacío (se valida solo lo firme)", async () => {
    sinOc();
    expect((await validarComoSeVe(E.e261101)).status).toBe(200);
    expect(llamadasRpc("embarque_validar").at(-1)?.args).toMatchObject({ p_unidades: 0, p_resumen: [] });
  });
});
