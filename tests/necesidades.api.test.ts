import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { bd, PERFILES, reiniciarBd, SEMILLA } from "./necesidades.fake-db";
import { entradaFJ, flujoSintetico, GMLAM, PROYECCION_ID } from "./fixtures/necesidades";
import { AGR_M8, EQ, NODO_M8 } from "./flujo.soporte";
import { GEN, MUN } from "./intercompany.fixture";
import type { FlujoCalculado } from "@/lib/flujo/servicio";
import { puedeVerRuta } from "@/lib/nav";
import type { DecisionCadenaLigera } from "@/lib/proyeccion/servicio";
import type { NecesidadesApi } from "@/lib/necesidades/tipos-api";

/**
 * `necesidades.api` A-1 … A-7 (ficha 08l, §2.4, §3, R16, R25 a R27). Rutas reales con guard falso, base falsa (`necesidades.fake-db.ts`) y el
 * `FlujoCalculado` sintético de F-J (`fixtures/necesidades.ts`). Sin red ni datos reales.
 */

const m = vi.hoisted(() => ({
  sesion: { perfil: null as null | { id: string; email: string; nombre: string; rol: string; activo: boolean }, rol: "planner" as string },
  obtenerFlujo: vi.fn(),
  leerDecisionesCadena: vi.fn(),
  laminasDeGmls: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => {
  const rechazo = (mensaje: string, status: number) => ({ user: null, perfil: null, rol: null, response: NextResponse.json({ error: mensaje }, { status }) });
  const requireUser = async () => (m.sesion.perfil ? { user: {}, perfil: m.sesion.perfil, rol: m.sesion.rol, response: null } : rechazo("No autenticado.", 401));
  return {
    requireUser,
    requirePlanner: async () => {
      const r = await requireUser();
      if (r.response) return r;
      return r.rol === "comprador" ? rechazo("Tu rol es de solo lectura.", 403) : r;
    },
    requireAdmin: async () => {
      const r = await requireUser();
      if (r.response) return r;
      return r.rol === "admin" ? r : rechazo("Solo el administrador puede hacer esto.", 403);
    },
  };
});
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./necesidades.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});
vi.mock("@/lib/flujo/servicio", async (original) => ({ ...(await original<typeof import("@/lib/flujo/servicio")>()), obtenerFlujo: m.obtenerFlujo }));
vi.mock("@/lib/proyeccion/servicio", async (original) => ({ ...(await original<typeof import("@/lib/proyeccion/servicio")>()), leerDecisionesCadena: m.leerDecisionesCadena }));
vi.mock("@/lib/mesa/consultas", async (original) => ({ ...(await original<typeof import("@/lib/mesa/consultas")>()), laminasDeGmls: m.laminasDeGmls }));

import { GET as getNecesidades } from "@/app/api/necesidades/route";
import { GET as getParametros, PUT as putParametros } from "@/app/api/necesidades/parametros/route";

type Rol = keyof typeof PERFILES;
const ROL_DB: Record<Rol, string> = { admin: "admin", planner: "planner", gerente: "gerente_compras", comprador: "comprador" };
const como = (rol: Rol) => {
  m.sesion.perfil = PERFILES[rol];
  m.sesion.rol = ROL_DB[rol];
};

const LAMINA = "00000000-0000-4000-8000-00000000e301";
const FECHA_DECISION = "2026-11-20T15:00:00.000Z";
const decisiones = (): DecisionCadenaLigera[] => [
  { gml_id: NODO_M8.camisa, equivalencia_id: EQ.larga, agrupacion_marca_id: AGR_M8.reconocido, anio: 2026, decidido: 100, origen: "propuesta", decidido_at: "2026-11-01T10:00:00.000Z", decidido_por_nombre: "Otra Persona" },
  { gml_id: NODO_M8.camisa, equivalencia_id: EQ.corta, agrupacion_marca_id: AGR_M8.reconocido, anio: 2026, decidido: 50, origen: "manual", decidido_at: FECHA_DECISION, decidido_por_nombre: "Planner P" },
  { gml_id: NODO_M8.urbano, equivalencia_id: null, agrupacion_marca_id: AGR_M8.reconocido, anio: 2026, decidido: 200, origen: "propuesta", decidido_at: FECHA_DECISION, decidido_por_nombre: "Planner P" },
];

let flujo: FlujoCalculado;

const url = (q = "") => new NextRequest(`http://localhost/api/necesidades${q}`);
const urlParametros = "http://localhost/api/necesidades/parametros";
const put = (cuerpo: unknown, tipo: string | null = "application/json") =>
  new NextRequest(urlParametros, { method: "PUT", body: JSON.stringify(cuerpo), headers: tipo ? { "content-type": tipo } : {} });

async function leer<T = Record<string, unknown>>(r: Response): Promise<T> {
  return (await r.json()) as T;
}

const CUERPO = { base_version: 1, objetivo: 7, reposicion: 3.5, desde_offset: 1, hasta_offset: 8, lead_meses: 2, base_venta: "solo_decididas", nota: "  prueba sintética  " };

beforeEach(() => {
  reiniciarBd();
  como("planner");
  flujo = flujoSintetico(entradaFJ({ pendiente2027: true }), { asignaciones: [{ genero_id: GEN.hombre, mundo_id: MUN.formal, perfil_id: PERFILES.planner.id }] });
  m.obtenerFlujo.mockReset().mockImplementation(async () => ({ data: flujo, respuesta: null }));
  m.leerDecisionesCadena.mockReset().mockImplementation(async () => ({ data: decisiones(), respuesta: null }));
  m.laminasDeGmls.mockReset().mockImplementation(async () => ({ data: new Map([[NODO_M8.camisa, LAMINA]]), error: null }));
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

const CAMPOS_CALCULADOS = ["sugerida", "stock_fin", "imi", "quiebre", "venta3", "llegadas", "sin_venta", "bajo_reposicion", "estado"];

describe("A-1 · GET /api/necesidades (planner)", () => {
  it("entrega solo entradas, sin caché, con autor, fecha y láminas", async () => {
    const r = await getNecesidades(url());
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const { data } = await leer<{ data: NecesidadesApi }>(r);

    expect(Object.keys(data).sort()).toEqual(
      ["avisos", "base", "catalogo", "extra", "filas", "horizonte_corto", "k_prima", "laminas", "mes_actual", "meses", "mis_combinaciones", "predeterminados", "proyeccion", "temporadas"].sort(),
    );
    expect(data.base).toBe("decidido_o_propuesto");
    expect(data.k_prima).toBe(flujo.k_prima);
    expect(data.meses).toEqual(flujo.resultado.periodos.slice(1));
    expect(data.extra).toHaveLength(3);
    expect(data.proyeccion).toEqual({ id: PROYECCION_ID, nombre: "Viva sintética", es_viva: true, revision: 7 });
    expect(data.predeterminados).toEqual({
      version: 1,
      objetivo: 6,
      reposicion: 3,
      desde_offset: 1,
      hasta_offset: 7,
      lead_meses: 2,
      base_venta: "decidido_o_propuesto",
      fin_verano: 4,
      fin_invierno: 9,
      objetivo_fuera: 5,
      created_at: SEMILLA.created_at,
      usuario_nombre: "Sistema",
    });
    expect(data.mis_combinaciones).toEqual([`${GEN.hombre}|${MUN.formal}`]);
    expect(data.laminas).toEqual({ [NODO_M8.camisa]: LAMINA });

    const camisa = data.filas.find((f) => f.clave === GMLAM.camisa);
    expect(camisa).toBeDefined();
    expect(camisa?.eqs).toHaveLength(2);
    expect(camisa?.decision[2026]).toEqual({ estado: "decidida", origen: "mixto", por: "Planner P", fecha: FECHA_DECISION, venta_anio: expect.any(Number) });
    expect(camisa?.decision[2027]?.estado).toBe("pendiente");
    const denim = data.filas.find((f) => f.clave === GMLAM.denim);
    expect(denim?.decision[2026]).toMatchObject({ estado: "decidida", origen: "propuesta", por: "Planner P", fecha: FECHA_DECISION });
    expect(data.filas.some((f) => f.clave === GMLAM.sandalia)).toBe(false);

    for (const f of data.filas) {
      for (const c of CAMPOS_CALCULADOS) expect(f).not.toHaveProperty(c);
      expect(f.venta).toHaveLength(data.meses.length);
      expect(f.sin_decidir).toBeUndefined();
    }
    expect(m.leerDecisionesCadena).toHaveBeenCalledTimes(1);
    expect(m.leerDecisionesCadena.mock.calls[0][0]).toEqual({ id: PROYECCION_ID, revision: 7, updated_at: "2026-10-01T00:00:00.000Z" });
    expect(m.laminasDeGmls).toHaveBeenCalledTimes(1);
    expect(bd.rpcs).toEqual([]);
  });

  it("sin sesión responde 401", async () => {
    m.sesion.perfil = null;
    expect((await getNecesidades(url())).status).toBe(401);
    expect(m.obtenerFlujo).not.toHaveBeenCalled();
  });
});

describe("A-2 · GET /api/necesidades (comprador)", () => {
  it("las mismas cifras, sin origen, autor, fecha, autor de predeterminados ni láminas", async () => {
    const planner = (await leer<{ data: NecesidadesApi }>(await getNecesidades(url()))).data;
    m.leerDecisionesCadena.mockClear();
    m.laminasDeGmls.mockClear();
    como("comprador");
    const r = await getNecesidades(url());
    expect(r.status).toBe(200);
    const { data } = await leer<{ data: NecesidadesApi }>(r);

    expect(data).not.toHaveProperty("laminas");
    expect(data.predeterminados).not.toHaveProperty("usuario_nombre");
    expect(data.mis_combinaciones).toEqual([]);
    for (const f of data.filas) {
      for (const d of Object.values(f.decision)) {
        expect(d).not.toHaveProperty("origen");
        expect(d).not.toHaveProperty("por");
        expect(d).not.toHaveProperty("fecha");
      }
    }
    const cifras = (x: NecesidadesApi) =>
      x.filas.map((f) => ({ clave: f.clave, stock: f.stock_ini, venta: f.venta, extra: f.venta_extra, oc: f.con_oc, pos: f.posibles, ic: f.reposicion_ic, est: Object.values(f.decision).map((d) => [d.estado, d.venta_anio]) }));
    expect(cifras(data)).toEqual(cifras(planner));
    expect(data.catalogo).toEqual(planner.catalogo);
    expect(data.avisos).toEqual(planner.avisos);
    expect(m.leerDecisionesCadena).not.toHaveBeenCalled();
    expect(m.laminasDeGmls).not.toHaveBeenCalled();
    const texto = JSON.stringify(data);
    expect(texto).not.toContain("Planner P");
    expect(texto).not.toContain("Otra Persona");
  });

  it("el gerente sí ve autores; las láminas siguen a quien ve la Mesa", async () => {
    como("gerente");
    const { data } = await leer<{ data: NecesidadesApi }>(await getNecesidades(url()));
    expect(data.filas.find((f) => f.clave === GMLAM.denim)?.decision[2026]).toHaveProperty("por", "Planner P");
    expect(data.predeterminados).toHaveProperty("usuario_nombre", "Sistema");
    expect("laminas" in data).toBe(puedeVerRuta("gerente_compras", "/planificacion/mesa"));
  });
});

describe("A-3 · base, errores y GET de parámetros", () => {
  it("base=solo_decididas cambia la venta y marca los meses sin decidir", async () => {
    const r = await getNecesidades(url("?base=solo_decididas"));
    expect(r.status).toBe(200);
    const { data } = await leer<{ data: NecesidadesApi }>(r);
    expect(data.base).toBe("solo_decididas");
    const camisa = data.filas.find((f) => f.clave === GMLAM.camisa);
    const i2027 = data.meses.findIndex((x) => x.startsWith("2027"));
    expect(camisa?.sin_decidir).toContain(i2027);
    const completa = (await leer<{ data: NecesidadesApi }>(await getNecesidades(url()))).data.filas.find((f) => f.clave === GMLAM.camisa);
    expect(camisa?.venta[i2027]).toBeLessThan(completa?.venta[i2027] ?? 0);
    expect(camisa?.stock_ini).toBe(completa?.stock_ini);
    expect(camisa?.con_oc).toEqual(completa?.con_oc);
  });

  it("la base de los predeterminados vigentes es la de por defecto", async () => {
    bd.parametros.push({ ...SEMILLA, id: "00000000-0000-4000-8000-00000000f102", version: 2, base_venta: "solo_decididas" });
    const { data } = await leer<{ data: NecesidadesApi }>(await getNecesidades(url()));
    expect(data.base).toBe("solo_decididas");
    expect(data.predeterminados.version).toBe(2);
  });

  it("base inválida: 400 parametros_invalidos", async () => {
    const r = await getNecesidades(url("?base=todo"));
    expect(r.status).toBe(400);
    expect(await leer(r)).toMatchObject({ codigo: "parametros_invalidos", error: expect.any(String) });
    expect(m.obtenerFlujo).not.toHaveBeenCalled();
  });

  it("el error del Flujo se propaga tal cual (404 sin_proyeccion)", async () => {
    m.obtenerFlujo.mockImplementation(async () => ({ data: null, respuesta: NextResponse.json({ error: "No hay proyección.", codigo: "sin_proyeccion" }, { status: 404 }) }));
    const r = await getNecesidades(url());
    expect(r.status).toBe(404);
    expect(await leer(r)).toEqual({ error: "No hay proyección.", codigo: "sin_proyeccion" });
  });

  it("un error de la base al leer predeterminados da 500 sin detalles de Postgres", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    bd.falloLectura = { code: "XX000", message: "detalle interno", details: null, hint: null };
    const r = await getParametros();
    expect(r.status).toBe(500);
    expect(JSON.stringify(await leer(r))).not.toContain("detalle interno");
  });

  it("GET /parametros: vigente e historial (más nueva primero); autores y notas solo para quien los ve", async () => {
    bd.parametros.push({ ...SEMILLA, id: "00000000-0000-4000-8000-00000000f102", version: 2, objetivo: 8, usuario_nombre: "Planner P", nota: "más alto" });
    const r = await getParametros();
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const { data } = await leer<{ data: { vigente: Record<string, unknown>; historial: Record<string, unknown>[] } }>(r);
    expect(data.vigente).toMatchObject({ version: 2, objetivo: 8, nota: "más alto", usuario_nombre: "Planner P" });
    expect(data.historial.map((v) => v.version)).toEqual([2, 1]);

    como("comprador");
    const c = (await leer<{ data: { vigente: Record<string, unknown>; historial: Record<string, unknown>[] } }>(await getParametros())).data;
    expect(c.vigente).toMatchObject({ version: 2, objetivo: 8 });
    // Seguridad H2: la nota, como el autor, solo viaja a quien ve autores.
    for (const v of [c.vigente, ...c.historial]) {
      expect(v).not.toHaveProperty("usuario_nombre");
      expect(v).not.toHaveProperty("nota");
    }
    expect(JSON.stringify(c)).not.toContain("más alto");

    como("gerente");
    const g = (await leer<{ data: { vigente: Record<string, unknown>; historial: Record<string, unknown>[] } }>(await getParametros())).data;
    expect(g.vigente).toMatchObject({ nota: "más alto", usuario_nombre: "Planner P" });
    expect(g.historial[1]).toHaveProperty("nota", null);
  });
});

describe("A-4 · PUT /api/necesidades/parametros guarda", () => {
  it("con la versión vigente inserta la siguiente con el actor de la sesión", async () => {
    const r = await putParametros(put({ ...CUERPO, perfil_id: undefined }));
    expect(r.status).toBe(200);
    const { data } = await leer<{ data: { vigente: Record<string, unknown>; accion: string } }>(r);
    expect(data.accion).toBe("guardada");
    expect(data.vigente).toMatchObject({ version: 2, objetivo: 7, reposicion: 3.5, hasta_offset: 8, base_venta: "solo_decididas", nota: "prueba sintética", usuario_nombre: "Planner P" });
    expect(bd.rpcs).toHaveLength(1);
    expect(bd.rpcs[0]).toEqual({
      nombre: "guardar_parametros_necesidades",
      args: {
        p_base_version: 1,
        p_parametros: { objetivo: 7, reposicion: 3.5, desde_offset: 1, hasta_offset: 8, lead_meses: 2, base_venta: "solo_decididas", nota: "prueba sintética" },
        p_actor: { perfil_id: PERFILES.planner.id, usuario_nombre: "Planner P" },
      },
    });
    expect(bd.parametros.map((p) => p.version)).toEqual([1, 2]);
  });

  it("el admin y el gerente también pueden guardar", async () => {
    como("gerente");
    expect((await putParametros(put(CUERPO))).status).toBe(200);
    como("admin");
    expect((await putParametros(put({ ...CUERPO, base_version: 2, objetivo: 9 }))).status).toBe(200);
    expect(bd.parametros.at(-1)).toMatchObject({ version: 3, perfil_id: PERFILES.admin.id, usuario_nombre: "Admin A" });
  });
});

describe("A-5 · PUT con una versión vieja", () => {
  it("409 parametros_cambiaron con la versión vigente en detalle.version", async () => {
    bd.parametros.push({ ...SEMILLA, id: "00000000-0000-4000-8000-00000000f102", version: 2, objetivo: 8 });
    const r = await putParametros(put(CUERPO));
    expect(r.status).toBe(409);
    expect(await leer(r)).toEqual({ error: expect.any(String), codigo: "parametros_cambiaron", detalle: { version: 2 } });
    expect(bd.parametros).toHaveLength(2);
  });
});

describe("A-6 · PUT con los valores vigentes", () => {
  it("sin_cambios y no inserta", async () => {
    const { base_venta, objetivo, reposicion, desde_offset, hasta_offset, lead_meses } = SEMILLA;
    const r = await putParametros(put({ base_version: 1, objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta }));
    expect(r.status).toBe(200);
    const { data } = await leer<{ data: { vigente: Record<string, unknown>; accion: string } }>(r);
    expect(data).toMatchObject({ accion: "sin_cambios", vigente: { version: 1 } });
    expect(bd.parametros).toHaveLength(1);
  });
});

describe("A-7 · PUT rechazado", () => {
  it("el comprador recibe 403 y no llama a la función", async () => {
    como("comprador");
    const r = await putParametros(put(CUERPO));
    expect(r.status).toBe(403);
    expect(bd.rpcs).toEqual([]);
  });

  it.each([
    ["ajuste", { ajuste: [600] }],
    ["incluir_sin_oc", { incluir_sin_oc: false }],
    ["usuario_nombre", { usuario_nombre: "Otra Persona" }],
  ])("un campo que no es de los predeterminados (%s): 400 parametros_invalidos en castellano", async (_c, extra) => {
    const r = await putParametros(put({ ...CUERPO, ...extra }));
    expect(r.status).toBe(400);
    // QA 8: el mensaje es el nuestro, sin el texto en inglés de zod ni eco de la clave recibida.
    expect(await leer(r)).toEqual({ error: "Los parámetros enviados no son válidos.", codigo: "parametros_invalidos" });
    expect(bd.rpcs).toEqual([]);
  });

  it.each([
    ["una lista", [CUERPO]],
    ["null", null],
    ["un texto", "objetivo=7"],
  ])("un cuerpo que no es un objeto (%s): 400 parametros_invalidos en castellano", async (_c, cuerpo) => {
    const r = await putParametros(put(cuerpo));
    expect(r.status).toBe(400);
    expect(await leer(r)).toEqual({ error: "Los parámetros enviados no son válidos.", codigo: "parametros_invalidos" });
    expect(bd.rpcs).toEqual([]);
  });

  it("objetivo menor que la reposición: 400 con el texto de la ficha", async () => {
    const r = await putParametros(put({ ...CUERPO, objetivo: 4, reposicion: 5 }));
    expect(r.status).toBe(400);
    expect(await leer(r)).toEqual({ error: expect.stringContaining("El objetivo no puede ser menor que el punto de reposición"), codigo: "parametros_invalidos" });
    expect(bd.rpcs).toEqual([]);
  });

  it("objetivo igual a la reposición es válido", async () => {
    const r = await putParametros(put({ ...CUERPO, objetivo: 4, reposicion: 4 }));
    expect(r.status).toBe(200);
  });

  it("sin content-type JSON: 415 (sin código de parámetros)", async () => {
    const r = await putParametros(put(CUERPO, "text/plain"));
    expect(r.status).toBe(415);
    expect(await leer(r)).not.toHaveProperty("codigo");
    expect(bd.rpcs).toEqual([]);
  });
});

describe("A-8 · 08l2 (R42): PUT con y sin los parámetros de temporada", () => {
  it("sin las claves nuevas conserva las de la vigente; con ellas las guarda", async () => {
    bd.parametros = [{ ...SEMILLA, fin_verano: 3, fin_invierno: 8, objetivo_fuera: 4.5 }];
    const r = await putParametros(put(CUERPO));
    expect(r.status).toBe(200);
    const { data } = await leer<{ data: { vigente: Record<string, unknown>; accion: string } }>(r);
    expect(data.vigente).toMatchObject({ version: 2, fin_verano: 3, fin_invierno: 8, objetivo_fuera: 4.5 });
    expect(bd.rpcs[0].args.p_parametros).not.toHaveProperty("fin_verano");

    const r2 = await putParametros(put({ ...CUERPO, base_version: 2, fin_verano: 5, objetivo_fuera: 6 }));
    expect(r2.status).toBe(200);
    const d2 = (await leer<{ data: { vigente: Record<string, unknown>; accion: string } }>(r2)).data;
    expect(d2).toMatchObject({ accion: "guardada", vigente: { version: 3, fin_verano: 5, fin_invierno: 8, objetivo_fuera: 6 } });
    expect(bd.rpcs[1].args.p_parametros).toMatchObject({ fin_verano: 5, objetivo_fuera: 6 });
  });

  it("con los nueve valores iguales a la vigente: sin_cambios; si solo cambia objetivo_fuera, guardada", async () => {
    const { base_venta, objetivo, reposicion, desde_offset, hasta_offset, lead_meses } = SEMILLA;
    const iguales = { base_version: 1, objetivo, reposicion, desde_offset, hasta_offset, lead_meses, base_venta, fin_verano: 4, fin_invierno: 9, objetivo_fuera: 5 };
    const r = await putParametros(put(iguales));
    expect((await leer<{ data: { accion: string } }>(r)).data.accion).toBe("sin_cambios");
    const r2 = await putParametros(put({ ...iguales, objetivo_fuera: 5.5 }));
    expect((await leer<{ data: { accion: string; vigente: Record<string, unknown> } }>(r2)).data).toMatchObject({ accion: "guardada", vigente: { version: 2, objetivo_fuera: 5.5 } });
  });

  it("GET /parametros entrega los tres campos en la vigente y en el historial", async () => {
    const r = await getParametros();
    const { data } = await leer<{ data: { vigente: Record<string, unknown>; historial: Record<string, unknown>[] } }>(r);
    expect(data.vigente).toMatchObject({ fin_verano: 4, fin_invierno: 9, objetivo_fuera: 5 });
    expect(data.historial[0]).toMatchObject({ fin_verano: 4, fin_invierno: 9, objetivo_fuera: 5 });
  });
});

describe("A-9 · 08l2: PUT rechazado por los parámetros de temporada", () => {
  it.each([
    ["agotar", { agotar: false }],
    ["temp", { temp: "verano" }],
  ])("%s en el cuerpo: 400 parametros_invalidos y no llama a la función", async (_c, extra) => {
    const r = await putParametros(put({ ...CUERPO, ...extra }));
    expect(r.status).toBe(400);
    expect(await leer(r)).toEqual({ error: "Los parámetros enviados no son válidos.", codigo: "parametros_invalidos" });
    expect(bd.rpcs).toEqual([]);
  });

  it.each([0.5, 12.1, 4.55])("objetivo_fuera %s: 400 con el mensaje del campo", async (valor) => {
    const r = await putParametros(put({ ...CUERPO, objetivo_fuera: valor }));
    expect(r.status).toBe(400);
    const cuerpo = await leer<{ error: string; codigo: string }>(r);
    expect(cuerpo.codigo).toBe("parametros_invalidos");
    expect(cuerpo.error).toMatch(/IMI objetivo fuera de temporada|un decimal/);
    expect(bd.rpcs).toEqual([]);
  });

  it("un fin fuera de 1–12: 400 con el mensaje del campo", async () => {
    const r = await putParametros(put({ ...CUERPO, fin_verano: 13 }));
    expect(r.status).toBe(400);
    expect((await leer<{ error: string }>(r)).error).toContain("El verano se agota en");
  });
});

describe("N-7 · 08l2 (R30) por la ruta: la temporada de cada GMLam no depende de la base", () => {
  /** Marca las filas de F-J: la MANGA LARGA de verano (la fila de tienda, invierno), la CORTA de todo el año y el DENIM de invierno. */
  function marcar(f: FlujoCalculado): void {
    const filas = f.cerrada.filas as unknown as { gml_id: string; equivalencia_id: string | null; tienda_id: string | null; temporada?: string | null }[];
    for (const r of filas) {
      if (r.gml_id === NODO_M8.camisa && r.equivalencia_id === EQ.larga) r.temporada = r.tienda_id ? "invierno" : "verano";
      else if (r.gml_id === NODO_M8.camisa) r.temporada = "todo_el_ano";
      else if (r.gml_id === NODO_M8.urbano) r.temporada = "invierno";
    }
  }

  it("las temporadas globales del Flujo y, por fila, la temporada y la mezcla: iguales con «Solo decididas»", async () => {
    marcar(flujo);
    const leerBase = async (q: string) => (await leer<{ data: NecesidadesApi }>(await getNecesidades(url(q)))).data;
    const a = await leerBase("");
    const b = await leerBase("?base=solo_decididas");
    expect(a.temporadas).toEqual({ verano: { desde_mes: 10, hasta_mes: 3 }, invierno: { desde_mes: 4, hasta_mes: 9 } });
    const camisa = a.filas.find((f) => f.clave === GMLAM.camisa);
    expect(camisa?.temporada).toBe("verano");
    // La LARGA pesa 100 + 10 de su fila de tienda (misma fila del Flujo, con la marca de la cadena: verano) frente a 50 de la CORTA.
    expect(camisa?.temporada_mezcla).toEqual({ verano: 69, invierno: 0, todo: 31 });
    expect(a.filas.find((f) => f.clave === GMLAM.denim)).toMatchObject({ temporada: "invierno" });
    expect(a.filas.find((f) => f.clave === GMLAM.denim)).not.toHaveProperty("temporada_mezcla");
    // Las de todo el año no llevan los campos (respuesta liviana).
    expect(a.filas.filter((f) => f.clave !== GMLAM.camisa && f.clave !== GMLAM.denim).every((f) => !("temporada" in f) && !("temporada_mezcla" in f))).toBe(true);
    const resumen = (d: NecesidadesApi) => d.filas.map((f) => [f.clave, f.temporada ?? null, f.temporada_mezcla ?? null]);
    expect(resumen(b)).toEqual(resumen(a));
  });
});
