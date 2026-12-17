import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { escenario, tablaDe, PERFILES } from "./compras.fake-db";
import { entrarComo, escriturasAgr, iniciarAgrupadores, llamadasRpc, reemplazos } from "./agrupadores.fake-db";

// Los módulos de la base y de las fuentes se cargan dentro de la fábrica para que sean los mismos que importa este archivo.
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


import { POST as moverOcRuta } from "@/app/api/compras/embarques/[id]/mover-oc/route";
import { POST as partirRuta } from "@/app/api/compras/embarques/[id]/partir/route";
import { GET as opciones } from "@/app/api/compras/agrupadores/opciones/route";
import { reiniciarCaches } from "@/lib/flujo/cache";
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import { respuestaDeMotivo } from "@/lib/compras/agrupadores/servicio";
import { MENSAJE_ERROR_AGRUPADOR, type OpcionesAgrupadoresApi, type RespuestaMovimientoApi, type RespuestaPartirApi, type VistaMoverOcApi, type VistaPartirApi } from "@/lib/compras/agrupadores/tipos-api";
import { ASIGNACION_AGR, COMPRA_AGR, EMBARQUE_AGR, PAQUETE_AGR } from "./agrupadores.fixture";

/**
 * Handlers de la ficha 08m (§3.3, §3.6) con el servicio REAL y la base en memoria (`tests/agrupadores.fake-db.ts`, que simula también
 * `embarque_partir`, todo o nada). Prueban la orquestación: la huella exigida SIEMPRE al aplicar (R-15, M14), el destino igual al origen (M13),
 * la respuesta de Partir con el id y el código reales del agrupador nuevo (R-21, P13), la atomicidad con reintento (P6, R-14), los permisos
 * por rol (P11), el detalle completo de los rechazos nuevos (R-24) y las opciones con `periodo_ingreso` y `origen` (M-5). Usa el escenario de
 * 08b (caso 1: l1 nov 300 en 261101 / paquete 261101 y dic 200 en 261201; `k' = 2026-09`); las reglas con los casos de §5.1 están en
 * `tests/agrupadores.mover-partir.test.ts`.
 */

const URL_BASE = "http://localhost/api";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string };
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;

const E = EMBARQUE_AGR;
const fila = (t: string, id: unknown) => tablaDe(t).find((f) => f.id === id);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T15:00:00.000Z"));
  iniciarAgrupadores({ caso1: true });
  entrarComo("c1");
  reiniciarCaches();
  reiniciarCacheCatalogo();
});
afterEach(() => {
  vi.useRealTimers();
});

const mover = (cuerpo: Record<string, unknown>, consulta = "", origen: string = E.e261101) => moverOcRuta(enviar("POST", `/x${consulta}`, cuerpo), ctx(origen));
const partir = (cuerpo: Record<string, unknown>, consulta = "", origen: string = E.e261101) => partirRuta(enviar("POST", `/x${consulta}`, cuerpo), ctx(origen));

const CUERPO_MOVER = { revision: 1, compras: [COMPRA_AGR.c101], embarque_destino_id: E.e261201, revision_destino: 1, paquete_destino_id: null, causa: "naviera", motivo: "La naviera cambió el buque" };
const CUERPO_PARTIR_EMBARQUE = {
  modo: "embarque",
  revision: 1,
  items: [{ asignacion_id: ASIGNACION_AGR.l1NovP261101, unidades: 100 }],
  embarque: { nombre: "Nov-26 · parte 2", responsable_id: null, fecha_llegada_estimada: "2027-02-05" },
  causa: "aduana",
  motivo: "Aduana liberó una parte",
};
const CUERPO_PARTIR_PAQUETE = {
  modo: "paquete",
  revision: 1,
  items: [{ asignacion_id: ASIGNACION_AGR.l1NovP261101, unidades: 120 }],
  paquete: { nombre: "Tanda 2", responsable_id: null, fecha_ingreso_stock: "2026-12-10" },
  causa: "cola_conteo",
  motivo: "El CD procesa en dos tandas",
};

describe("POST /api/compras/embarques/[id]/mover-oc", () => {
  it("vista previa sin escribir; aplicar con la huella mueve la OC entera y deja eventos `mover_oc` con la causa", async () => {
    const prev = await mover(CUERPO_MOVER, "?previsualizar=1");
    expect(prev.status).toBe(200);
    const vista = (await leer<VistaMoverOcApi>(prev)).data;
    expect(vista).toMatchObject({ operacion: "pasar_pendientes", unidades_movidas: 300, destino: { id: E.e261201, codigo: "261201", mes: "2026-12" } });
    expect(vista.ocs.map((o) => [o.rotulo, o.unidades_mueven])).toEqual([["C-000101", 300]]);
    expect(vista.efecto.map((e) => e.codigo)).toEqual(["261101", "261201"]);
    expect(escriturasAgr()).toEqual([]);

    const r = await mover({ ...CUERPO_MOVER, huella_plan: vista.huella_plan });
    expect(r.status).toBe(200);
    const { data } = await leer<RespuestaMovimientoApi>(r);
    expect(data.embarque.codigo).toBe("261101");
    expect(data.embarques_tocados).toEqual([{ id: E.e261201, codigo: "261201", revision: 2 }]);
    expect(llamadasRpc("aplicar_movimiento_agrupador")).toHaveLength(1);
    const eventos = tablaDe("compra_agrupador_eventos").filter((e) => e.accion === "mover_oc");
    expect(eventos.map((e) => e.embarque_id).sort()).toEqual([E.e261101, E.e261201].sort());
    for (const e of eventos) expect([e.causa, e.motivo]).toEqual(["naviera", "La naviera cambió el buque"]);
    expect(String(eventos[0].resumen)).toContain("C-000101 (300 u)");
  });

  it("M14 · sin `huella_plan` (o con otra) es 409 `plan_cambio` sin escribir, cambie o no el mes", async () => {
    for (const cuerpo of [CUERPO_MOVER, { ...CUERPO_MOVER, huella_plan: "a".repeat(64) }, { ...CUERPO_MOVER, embarque_destino_id: E.l261102 }]) {
      const r = await mover(cuerpo);
      expect(r.status).toBe(409);
      expect((await leer(r)).codigo).toBe("plan_cambio");
    }
    expect(escriturasAgr()).toEqual([]);
  });

  it("M10 · la compra cambia después de la vista previa SIN cambiar el plan: reintenta UNA vez con la huella idéntica y aplica", async () => {
    const vista = (await leer<VistaMoverOcApi>(await mover(CUERPO_MOVER, "?previsualizar=1"))).data;
    let primera = true;
    reemplazos.aplicar_movimiento_agrupador = () => {
      if (!primera) return null;
      primera = false;
      // Otra pestaña tocó C-000101 entre la lectura y la escritura (otro dato, no lo que se mueve): la función dice `compra_cambio`.
      const c = fila("compras", COMPRA_AGR.c101)!;
      c.revision = Number(c.revision) + 1;
      return { data: { ok: false, motivo: "compra_cambio" }, error: null };
    };
    const r = await mover({ ...CUERPO_MOVER, huella_plan: vista.huella_plan });
    expect(r.status).toBe(200);
    expect(llamadasRpc("aplicar_movimiento_agrupador")).toHaveLength(2);
    expect(tablaDe("compra_agrupador_eventos").filter((e) => e.accion === "mover_oc")).toHaveLength(2);
  });

  it("M10 · si la función sigue diciendo `compra_cambio`, un solo reintento y 409 `plan_cambio`; sin escribir", async () => {
    const vista = (await leer<VistaMoverOcApi>(await mover(CUERPO_MOVER, "?previsualizar=1"))).data;
    reemplazos.aplicar_movimiento_agrupador = () => ({ data: { ok: false, motivo: "compra_cambio" }, error: null });
    const r = await mover({ ...CUERPO_MOVER, huella_plan: vista.huella_plan });
    expect([r.status, (await leer(r)).codigo]).toEqual([409, "plan_cambio"]);
    expect(llamadasRpc("aplicar_movimiento_agrupador")).toHaveLength(2);
    expect(tablaDe("compra_agrupador_eventos").filter((e) => e.accion === "mover_oc")).toEqual([]);
  });

  it("M10 · la compra cambia CAMBIANDO el plan (menos unidades por mover): 409 `plan_cambio` sin llamar a la base", async () => {
    const vista = (await leer<VistaMoverOcApi>(await mover(CUERPO_MOVER, "?previsualizar=1"))).data;
    expect(vista.unidades_movidas).toBe(300);
    const c = fila("compras", COMPRA_AGR.c101)!;
    c.revision = Number(c.revision) + 1;
    fila("compra_entrega_asignaciones", ASIGNACION_AGR.l1NovP261101)!.unidades = 250;
    const r = await mover({ ...CUERPO_MOVER, huella_plan: vista.huella_plan });
    expect([r.status, (await leer(r)).codigo]).toEqual([409, "plan_cambio"]);
    expect(llamadasRpc("aplicar_movimiento_agrupador")).toEqual([]);
  });

  it("M10 · si cambió el embarque de origen (revisión vieja): 409 `agrupador_cambio` sin escribir", async () => {
    const vista = (await leer<VistaMoverOcApi>(await mover(CUERPO_MOVER, "?previsualizar=1"))).data;
    const e = fila("compra_embarques", E.e261101)!;
    e.revision = Number(e.revision) + 1;
    const r = await mover({ ...CUERPO_MOVER, huella_plan: vista.huella_plan });
    expect([r.status, (await leer(r)).codigo]).toEqual([409, "agrupador_cambio"]);
    expect(llamadasRpc("aplicar_movimiento_agrupador")).toEqual([]);
  });

  it("M13 · destino = origen: 400 de zod con el texto de la ficha", async () => {
    const r = await mover({ ...CUERPO_MOVER, embarque_destino_id: E.e261101 });
    expect(r.status).toBe(400);
    expect((await leer(r)).error).toContain("Elige otro embarque: el destino es el mismo.");
  });

  it("el cuerpo no admite asignaciones ni unidades (R-1): 400", async () => {
    expect((await mover({ ...CUERPO_MOVER, asignaciones: [ASIGNACION_AGR.l1NovP261101] })).status).toBe(400);
    expect((await mover({ ...CUERPO_MOVER, causa: undefined })).status).toBe(400);
  });

  it("R-24 · una OC que no está en el origen: 404 `no_pertenece` con el texto completo (no el genérico de «Quitar»)", async () => {
    const r = await mover({ ...CUERPO_MOVER, compras: [COMPRA_AGR.c102] }, "?previsualizar=1");
    expect(r.status).toBe(404);
    const cuerpo = await leer(r);
    expect([cuerpo.codigo, cuerpo.error]).toEqual(["no_pertenece", "La compra C-000102 no tiene mercadería por ingresar en el embarque 261101."]);
  });

  it("origen inexistente: 404 `no_encontrado`", async () => {
    const r = await mover(CUERPO_MOVER, "?previsualizar=1", "00000000-0000-4000-8000-999999999999");
    expect(r.status).toBe(404);
  });
});

describe("POST /api/compras/embarques/[id]/partir", () => {
  it("P13 · otro contenedor: la respuesta trae el id y el código reales del embarque nuevo (nunca «nuevo» ni «—»)", async () => {
    const vista = (await leer<VistaPartirApi>(await partir(CUERPO_PARTIR_EMBARQUE, "?previsualizar=1"))).data;
    expect(vista).toMatchObject({ modo: "embarque", unidades_movidas: 100, nuevo: { tipo: "embarque", codigo: null, mes: "2027-02", viaje: "261001" } });
    expect(llamadasRpc("embarque_partir")).toEqual([]);
    expect(tablaDe("compra_embarques").some((e) => String(e.codigo).startsWith("2702"))).toBe(false);

    const r = await partir({ ...CUERPO_PARTIR_EMBARQUE, huella_plan: vista.huella_plan });
    expect(r.status).toBe(200);
    const { data } = await leer<RespuestaPartirApi>(r);
    const creado = tablaDe("compra_embarques").find((e) => e.codigo === "270201");
    expect(creado).toMatchObject({ estado: "planificado", tipo: "importacion", viaje_id: fila("compra_embarques", E.e261101)?.viaje_id });
    expect(data.creado).toEqual({ tipo: "embarque", id: creado?.id, codigo: "270201" });
    expect(data.embarques_tocados).toEqual([{ id: creado?.id, codigo: "270201", revision: 1 }]);
    expect(JSON.stringify(data)).not.toMatch(/"nuevo"|"—"/);
    const eventos = tablaDe("compra_agrupador_eventos").filter((e) => e.accion === "partir_ingreso");
    expect(eventos.map((e) => e.embarque_id).sort()).toEqual([E.e261101, creado?.id].sort());
    for (const e of eventos) expect(e.causa).toBe("aduana");
    // La parte partida está en el embarque nuevo, en feb-27.
    const nueva = tablaDe("compra_entrega_asignaciones").find((a) => a.embarque_id === creado?.id);
    expect(nueva?.unidades).toBe(100);
  });

  it("mismo contenedor: crea el paquete con su ingreso propio; `embarques_tocados` va vacío y `creado` es el paquete", async () => {
    const vista = (await leer<VistaPartirApi>(await partir(CUERPO_PARTIR_PAQUETE, "?previsualizar=1"))).data;
    expect(vista.nuevo).toMatchObject({ tipo: "paquete", fecha_ingreso: "2026-12-10", mes: "2026-12" });
    const r = await partir({ ...CUERPO_PARTIR_PAQUETE, huella_plan: vista.huella_plan });
    expect(r.status).toBe(200);
    const { data } = await leer<RespuestaPartirApi>(r);
    expect(data.creado.tipo).toBe("paquete");
    const paquete = fila("compra_paquetes", data.creado.id);
    expect(paquete).toMatchObject({ embarque_id: E.e261101, nombre: "Tanda 2", fecha_ingreso_estimada: "2026-12-10", codigo: data.creado.codigo });
    expect(data.embarques_tocados).toEqual([]);
    expect(data.embarque.paquetes.map((p) => p.codigo)).toContain(data.creado.codigo);
    expect(tablaDe("compra_entrega_asignaciones").find((a) => a.paquete_id === data.creado.id)?.unidades).toBe(120);
  });

  it("R-15 · aplicar sin `huella_plan` (o con otra fecha) es 409 `plan_cambio` sin llamar a la base", async () => {
    expect((await partir(CUERPO_PARTIR_EMBARQUE)).status).toBe(409);
    const vista = (await leer<VistaPartirApi>(await partir(CUERPO_PARTIR_PAQUETE, "?previsualizar=1"))).data;
    const otraFecha = await partir({ ...CUERPO_PARTIR_PAQUETE, paquete: { ...CUERPO_PARTIR_PAQUETE.paquete, fecha_ingreso_stock: "2026-12-12" }, huella_plan: vista.huella_plan });
    expect([otraFecha.status, (await leer(otraFecha)).codigo]).toEqual([409, "plan_cambio"]);
    expect(llamadasRpc("embarque_partir")).toEqual([]);
  });

  it("P6 · si la compra cambió, el primer intento se deshace entero (ni embarque ni código) y el reintento con la huella idéntica aplica", async () => {
    const vista = (await leer<VistaPartirApi>(await partir(CUERPO_PARTIR_EMBARQUE, "?previsualizar=1"))).data;
    let primera = true;
    reemplazos.embarque_partir = () => {
      if (primera) {
        primera = false;
        const c = fila("compras", COMPRA_AGR.c101)!;
        c.revision = Number(c.revision) + 1;
      }
      return null;
    };
    const r = await partir({ ...CUERPO_PARTIR_EMBARQUE, huella_plan: vista.huella_plan });
    expect(r.status).toBe(200);
    expect(llamadasRpc("embarque_partir")).toHaveLength(2);
    expect(tablaDe("compra_embarques").filter((e) => String(e.codigo).startsWith("2702")).map((e) => e.codigo)).toEqual(["270201"]);
    expect(tablaDe("compra_agrupador_eventos").filter((e) => e.accion === "crear" && e.embarque_id !== null).length).toBe(1);
  });

  it("un fallo del movimiento dentro de la función no deja el embarque creado ni su evento (todo o nada)", async () => {
    const vista = (await leer<VistaPartirApi>(await partir(CUERPO_PARTIR_EMBARQUE, "?previsualizar=1"))).data;
    reemplazos.embarque_partir = () => {
      // Otra persona tocó el embarque de origen entre la lectura y la escritura.
      const e = fila("compra_embarques", E.e261101)!;
      e.revision = Number(e.revision) + 1;
      return null;
    };
    const r = await partir({ ...CUERPO_PARTIR_EMBARQUE, huella_plan: vista.huella_plan });
    expect([r.status, (await leer(r)).codigo]).toEqual([409, "agrupador_cambio"]);
    expect(tablaDe("compra_embarques").some((e) => String(e.codigo).startsWith("2702"))).toBe(false);
    expect(tablaDe("compra_agrupador_eventos").filter((e) => e.accion === "crear")).toEqual([]);
  });

  it("un `AG002` de la base es 500 (no se disfraza de 409)", async () => {
    const vista = (await leer<VistaPartirApi>(await partir(CUERPO_PARTIR_EMBARQUE, "?previsualizar=1"))).data;
    reemplazos.embarque_partir = () => ({ data: null, error: { code: "AG002", message: "plan mal formado", details: null, hint: null } });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await partir({ ...CUERPO_PARTIR_EMBARQUE, huella_plan: vista.huella_plan });
    expect(r.status).toBe(500);
  });

  it("P7 · unidades de más: 409 `excede_pendiente` con el texto completo; 0 u: 400 de zod", async () => {
    const r = await partir({ ...CUERPO_PARTIR_EMBARQUE, items: [{ asignacion_id: ASIGNACION_AGR.l1NovP261101, unidades: 301 }] }, "?previsualizar=1");
    expect(r.status).toBe(409);
    const cuerpo = await leer(r);
    expect(cuerpo.codigo).toBe("excede_pendiente");
    expect(cuerpo.error).toMatch(/^La línea .+ de la compra C-000101 tiene 300 u por ingresar; pediste 301\.$/);
    expect((await partir({ ...CUERPO_PARTIR_EMBARQUE, items: [{ asignacion_id: ASIGNACION_AGR.l1NovP261101, unidades: 0 }] }, "?previsualizar=1")).status).toBe(400);
  });

  it("sin modo o con un modo desconocido: 400 con «Elige cómo partir»", async () => {
    const r = await partir({ ...CUERPO_PARTIR_EMBARQUE, modo: "otro" }, "?previsualizar=1");
    expect(r.status).toBe(400);
    expect((await leer(r)).error).toContain("Elige cómo partir");
  });
});

describe("permisos (P11, decisión 534) y mensajes (R-24)", () => {
  it("sin sesión: 401 en las dos rutas y no llega a la base", async () => {
    escenario.usuario = { rol: "sin_sesion", perfil: PERFILES.planner };
    expect((await mover(CUERPO_MOVER, "?previsualizar=1")).status).toBe(401);
    expect((await partir(CUERPO_PARTIR_EMBARQUE, "?previsualizar=1")).status).toBe(401);
    expect(escenario.llamadas).toEqual([]);
  });

  it("C2 (comprador, no responsable) mueve y parte; el aviso de origen vacío le dice que se lo pida al planner", async () => {
    entrarComo("c2");
    const todo = { ...CUERPO_PARTIR_EMBARQUE, items: [{ asignacion_id: ASIGNACION_AGR.l1NovP261101, unidades: 300 }] };
    const vista = (await leer<VistaPartirApi>(await partir(todo, "?previsualizar=1"))).data;
    expect(vista.avisos.find((a) => a.aviso === "origen_sin_pendiente")).toMatchObject({ puede_cancelar: false });
    expect((await partir({ ...todo, huella_plan: vista.huella_plan })).status).toBe(200);
    entrarComo("pl");
    iniciarAgrupadores({ caso1: true });
    const comoPlanner = (await leer<VistaPartirApi>(await partir(todo, "?previsualizar=1"))).data;
    expect(comoPlanner.avisos.find((a) => a.aviso === "origen_sin_pendiente")).toMatchObject({ puede_cancelar: true });
  });

  it("`respuestaDeMotivo` usa el detalle entero solo si viene marcado; sin marca, `no_pertenece` conserva su texto de siempre", async () => {
    const marcado = await respuestaDeMotivo("no_pertenece", "La OC 4509 no tiene mercadería por ingresar en el embarque 270101.", true).json();
    expect(marcado.error).toBe("La OC 4509 no tiene mercadería por ingresar en el embarque 270101.");
    const viejo = await respuestaDeMotivo("no_pertenece", "Esa asignación no es de este embarque.").json();
    expect(viejo.error).toBe(MENSAJE_ERROR_AGRUPADOR.no_pertenece);
  });
});

describe("GET /api/compras/agrupadores/opciones (M-5)", () => {
  it("los paquetes traen `periodo_ingreso` y los embarques su `origen`", async () => {
    fila("compra_paquetes", PAQUETE_AGR.p261101)!.periodo_ingreso = "2026-12-01";
    fila("compra_embarques", E.e261201)!.origen = "California";
    const { data } = await leer<OpcionesAgrupadoresApi>(await opciones());
    expect(data.paquetes.find((p) => p.id === PAQUETE_AGR.p261101)?.periodo_ingreso).toMatch(/^2026-12/);
    expect(data.paquetes.find((p) => p.id === PAQUETE_AGR.p261102)?.periodo_ingreso).toBeNull();
    expect(data.embarques.find((e) => e.id === E.e261201)?.origen).toBe("California");
  });
});
