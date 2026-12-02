import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { cubetasCasoA, G1, G5, TIENDAS, Y } from "./mesa.fixture";

/**
 * Ficha 07j §3.1 y §3.5: las rutas de la mesa con su servicio real y la base simulada en `consultas.ts` (y en los maestros que lee el contexto).
 * El guard se simula aquí solo para elegir el rol (los guards reales, 401 y 403, están en `api.guards.roles.test.ts`).
 *   - [D8] recalcular con otros parámetros: planner `403 parametros_solo_admin` sin leer venta ni escribir; con los vigentes, `201`; admin, sí.
 *   - errores de `registrar_decision_lamina` → `409 lamina_cambio` (con versión y quién), `409 sin_aprobacion`, `403 perfil_no_valido`.
 *   - id de lámina mal formado → `404` sin leer nada; `activo` solo admin.
 */

const estado = vi.hoisted(() => ({ rol: "planner" as "admin" | "planner", meses: [] as string[] }));

vi.mock("@/lib/auth/guard", () => {
  const perfil = () => ({ id: "00000000-0000-4000-8000-0000000000e1", email: "p@ejemplo.pe", nombre: "Planner A", rol: estado.rol, activo: true });
  return {
    requirePlanner: async () => ({ user: { id: "u" }, perfil: perfil(), rol: estado.rol, response: null }),
    requireAdmin: async () => ({ user: { id: "u" }, perfil: perfil(), rol: estado.rol, response: null }),
    requireUser: async () => ({ user: { id: "u" }, perfil: perfil(), rol: estado.rol, response: null }),
  };
});
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({}) }));
vi.mock("@/lib/tiendas/estado", () => ({ hoyLima: () => `${Y}-12-02` }));
vi.mock("@/lib/curvas/consultas", () => ({
  leerCargasPublicadas: async () => ({ data: Object.fromEntries(estado.meses.map((m, i) => [m, `carga-${i}`])), error: null }),
  leerTiendas: async () => ({ data: TIENDAS, error: null }),
}));
vi.mock("@/lib/direccion/contexto", () => ({
  leerMaestros: async () => ({
    respuesta: null,
    data: {
      generos: [],
      mundos: [],
      nodos: [
        { id: G1, genero_id: "gen-h", mundo_id: "m1", linea_id: "l1", nombre: "Polos Alfa", activo: true },
        { id: G5, genero_id: "gen-h", mundo_id: "m1", linea_id: "l5", nombre: "Polos Beta", activo: true },
      ],
      agrupacionesMarca: [],
      unidadesMarca: [],
      tiendas: [],
      huella: "maestros",
      tablero: { nombres: { linea: new Map() } },
    },
  }),
}));
vi.mock("@/lib/proyeccion/consultas", () => ({ listarProyeccionesDb: async () => ({ data: [], error: null }) }));
vi.mock("@/lib/seguimiento/consultas", () => ({ leerVentaSeguimiento: vi.fn() }));

const db = vi.hoisted(() => ({
  leerGenerosConCodigo: vi.fn(),
  leerCorridasDelAnio: vi.fn(),
  leerVentaMotor: vi.fn(),
  guardarCorrida: vi.fn(),
  registrarDecision: vi.fn(),
  leerLamina: vi.fn(),
  actualizarLamina: vi.fn(),
  // «Todo GML en una lámina» (recalcular Claudio): sin láminas, los GML con venta van a una «Otras» nueva (sus pruebas, en mesa.otras.test.ts).
  leerGmlDeProyecciones: vi.fn(),
  leerLaminas: vi.fn(),
  leerVinculos: vi.fn(),
  leerEstadoLaminas: vi.fn(),
  crearLaminaOtras: vi.fn(),
  agregarVinculos: vi.fn(),
  leerDecisionesDeLaminas: vi.fn(),
  cambiarActivoVinculos: vi.fn(),
  leerVinculosInactivos: vi.fn(),
}));
vi.mock("@/lib/mesa/consultas", () => db);

const { POST: postCorridas } = await import("@/app/api/mesa/corridas/route");
const { POST: postRetirar } = await import("@/app/api/mesa/laminas/[id]/retirar/route");
const { GET: getLamina, PATCH: patchLamina } = await import("@/app/api/mesa/laminas/[id]/route");
const { vaciarCachesMesa } = await import("@/lib/mesa/servicio");

const meses = (desde: number, hastaAnio: number, hastaMes: number): string[] => {
  const o: string[] = [];
  for (let y = desde; y <= hastaAnio; y++) for (let m = 1; m <= (y === hastaAnio ? hastaMes : 12); m++) o.push(`${y}-${String(m).padStart(2, "0")}`);
  return o;
};
const json = (url: string, cuerpo: unknown, metodo = "POST") => new NextRequest(url, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vaciarCachesMesa();
  estado.rol = "planner";
  estado.meses = meses(Y - 3, Y, 11);
  for (const f of Object.values(db)) f.mockReset();
  db.leerGmlDeProyecciones.mockResolvedValue({ data: new Set<string>(), error: null });
  db.leerLaminas.mockResolvedValue({ data: [], error: null });
  db.leerVinculos.mockResolvedValue({ data: [], error: null });
  db.leerEstadoLaminas.mockResolvedValue({ data: [], error: null });
  db.leerDecisionesDeLaminas.mockResolvedValue({ data: [], error: null });
  db.cambiarActivoVinculos.mockImplementation(async (_d: unknown, ids: unknown[]) => ({ data: ids.length, error: null }));
  db.leerVinculosInactivos.mockResolvedValue({ data: [], error: null });
  db.crearLaminaOtras.mockImplementation(async (_d: unknown, l: { id: string }) => ({ data: { id: l.id }, error: null }));
  db.agregarVinculos.mockImplementation(async (_d: unknown, f: unknown[]) => ({ data: f.length, error: null }));
  db.leerGenerosConCodigo.mockResolvedValue({ data: [{ id: "gen-h", codigo: "H", nombre: "Hombre", activo: true }], error: null });
  db.leerCorridasDelAnio.mockResolvedValue({ data: [], error: null });
  db.leerVentaMotor.mockResolvedValue({
    data: { cargas: { [`${Y}-11`]: "carga" }, v: cubetasCasoA(), temporadas: new Map([[G1, { temporada: "todo_el_ano", pct_minoritaria: 0 }], [G5, { temporada: "todo_el_ano", pct_minoritaria: 0 }]]) },
    error: null,
  });
  db.guardarCorrida.mockImplementation(async (_d: unknown, p: Record<string, unknown>) => ({
    data: {
      repetida: false,
      corrida: {
        id: "00000000-0000-4000-8000-0000000000f1",
        anio: p.anio,
        k_prima: p.k_prima,
        parametros: p.parametros,
        version_motor: 1,
        origen: "motor",
        archivo_prototipo: null,
        huella: p.huella,
        huella_cargas: p.huella_cargas,
        resumen: p.resumen,
        usuario_nombre: p.usuario_nombre,
        created_at: `${Y}-12-02T10:00:00Z`,
        activo: true,
      },
    },
    error: null,
  }));
});

describe("POST /api/mesa/corridas · [D8] parámetros solo admin", () => {
  it("planner con otros parámetros: 403 parametros_solo_admin, sin leer venta ni escribir", async () => {
    const r = await postCorridas(json("http://localhost/api/mesa/corridas", { anio: Y, parametros: { K: 400 } }));
    expect(r.status).toBe(403);
    expect((await r.json()).codigo).toBe("parametros_solo_admin");
    expect(db.leerVentaMotor).not.toHaveBeenCalled();
    expect(db.guardarCorrida).not.toHaveBeenCalled();
  });

  it("planner con los vigentes (aunque los repita): 201 con la corrida; autor de la sesión; los valores del motor", async () => {
    const r = await postCorridas(json("http://localhost/api/mesa/corridas", { anio: Y, parametros: { K: 500 } }));
    expect(r.status).toBe(201);
    const { data } = await r.json();
    expect(data).toMatchObject({ anio: Y, k_prima: `${Y}-11`, origen: "motor", repetida: false });
    const p = db.guardarCorrida.mock.calls[0][1] as { perfil_id: string; usuario_nombre: string; valores: { gml_id: string; cierre: number }[]; k_prima: string };
    expect(p.perfil_id).toBe("00000000-0000-4000-8000-0000000000e1");
    expect(p.usuario_nombre).toBe("Planner A");
    expect(p.k_prima).toBe(`${Y}-11-01`);
    expect(p.valores.filter((v) => v.gml_id === G1).reduce((s, v) => s + v.cierre, 0)).toBe(2577);
  });

  it("admin con otros parámetros: calcula", async () => {
    estado.rol = "admin";
    const r = await postCorridas(json("http://localhost/api/mesa/corridas", { anio: Y, parametros: { K: 400 } }));
    expect(r.status).toBe(201);
    expect(db.leerVentaMotor).toHaveBeenCalledTimes(1);
  });

  it("repetida: 200", async () => {
    db.guardarCorrida.mockImplementationOnce(async () => ({ data: { repetida: true, corrida: { id: "x", anio: Y, k_prima: `${Y}-11-01`, origen: "motor", parametros: {}, version_motor: 1, huella: "h", huella_cargas: "c", resumen: null, usuario_nombre: "A", created_at: "t", archivo_prototipo: null } }, error: null }));
    expect((await postCorridas(json("http://localhost/api/mesa/corridas", { anio: Y }))).status).toBe(200);
  });

  it("año anterior: 409 anio_solo_lectura; sin meses publicados: 409 sin_mes; falta un mes de Y−1: 409 mes_faltante", async () => {
    let r = await postCorridas(json("http://localhost/api/mesa/corridas", { anio: Y - 1 }));
    expect([r.status, (await r.json()).codigo]).toEqual([409, "anio_solo_lectura"]);
    estado.meses = [];
    r = await postCorridas(json("http://localhost/api/mesa/corridas", { anio: Y }));
    expect([r.status, (await r.json()).codigo]).toEqual([409, "sin_mes"]);
    estado.meses = meses(Y - 3, Y, 11).filter((m) => m !== `${Y - 1}-05`);
    r = await postCorridas(json("http://localhost/api/mesa/corridas", { anio: Y }));
    const cuerpo = await r.json();
    expect([r.status, cuerpo.codigo, cuerpo.meses]).toEqual([409, "mes_faltante", [`${Y - 1}-05`]]);
    expect(db.guardarCorrida).not.toHaveBeenCalled();
  });

  it("cuerpo mal formado: 400", async () => {
    expect((await postCorridas(json("http://localhost/api/mesa/corridas", { anio: Y, parametros: { K: "mucho" } }))).status).toBe(400);
  });

  it("un error de la base sale como 500 sin el detalle de Postgres", async () => {
    db.guardarCorrida.mockResolvedValueOnce({ data: null, error: { code: "23514", message: "violates check", details: "Failing row contains (secreto)", hint: null } });
    const r = await postCorridas(json("http://localhost/api/mesa/corridas", { anio: Y }));
    const texto = JSON.stringify(await r.json());
    expect(texto).not.toContain("secreto");
    expect(texto).not.toContain("violates");
  });
});

describe("POST /api/mesa/laminas/[id]/retirar · códigos de registrar_decision_lamina", () => {
  const retirar = (id = "polos-alfa") => postRetirar(json(`http://localhost/api/mesa/laminas/${id}/retirar`, { anio: Y, version_vista: 3, nota: "Se rehace con Luis" }), ctx(id));

  it("lamina_cambio: 409 con la versión y quién guardó", async () => {
    db.registrarDecision.mockResolvedValueOnce({ data: { codigo: "lamina_cambio", version: 4, usuario_nombre: "Planner B", created_at: `${Y}-12-02T15:04:00Z` }, error: null });
    const r = await retirar();
    const c = await r.json();
    expect([r.status, c.codigo, c.version]).toEqual([409, "lamina_cambio", 4]);
    expect(c.error).toContain("Planner B");
    expect(c.error).toContain("10:04");
  });

  it("sin_aprobacion: 409; perfil_no_valido: 403; gml_fuera_de_lamina: 409; un código inesperado: 400 valor_invalido", async () => {
    db.registrarDecision.mockResolvedValueOnce({ data: { codigo: "sin_aprobacion" }, error: null });
    expect((await retirar()).status).toBe(409);
    db.registrarDecision.mockResolvedValueOnce({ data: { codigo: "perfil_no_valido" }, error: null });
    expect((await retirar()).status).toBe(403);
    db.registrarDecision.mockResolvedValueOnce({ data: { codigo: "gml_fuera_de_lamina" }, error: null });
    expect((await retirar()).status).toBe(409);
    db.registrarDecision.mockResolvedValueOnce({ data: { codigo: "otro_codigo" }, error: null });
    const r = await retirar();
    expect([r.status, (await r.json()).codigo]).toEqual([400, "valor_invalido"]);
  });

  it("decision_invalida (hallazgo 9 de QA): 400 con su código, el detalle y un mensaje según el detalle; sin console.error si el detalle es conocido", async () => {
    const espia = vi.spyOn(console, "error").mockImplementation(() => {});
    const casos: [string, RegExp][] = [
      ["gml_ids", /GML de la decisión/],
      ["valores", /fuera de rango/],
      ["fuente", /fuente elegida/],
      ["aprobacion_incompleta", /le faltan datos/],
      ["d_siguiente_valor", /no cuadra/],
      ["origen", /origen de la decisión/],
      ["payload", /incompleta o con un formato/],
    ];
    for (const [detalle, texto] of casos) {
      db.registrarDecision.mockResolvedValueOnce({ data: { codigo: "decision_invalida", detalle }, error: null });
      const r = await retirar();
      const c = await r.json();
      expect([r.status, c.codigo, c.detalle]).toEqual([400, "decision_invalida", detalle]);
      expect(c.error).toMatch(texto);
    }
    expect(espia).not.toHaveBeenCalled();
    db.registrarDecision.mockResolvedValueOnce({ data: { codigo: "decision_invalida", detalle: "constructor" }, error: null });
    const r = await retirar();
    const c = await r.json();
    expect([r.status, c.codigo]).toEqual([400, "decision_invalida"]);
    expect(c.error).toMatch(/no es válida para esta lámina/);
    expect(espia).toHaveBeenCalledTimes(1);
    espia.mockRestore();
  });

  it("retirar con nota corta o sin nota (hallazgo 6 de QA): 400 nota_requerida con el mensaje, sin el prefijo «nota:» y sin llegar a la base", async () => {
    db.registrarDecision.mockClear();
    for (const nota of ["corta", "   corta   ", null, undefined]) {
      const cuerpo: Record<string, unknown> = { anio: Y, version_vista: 3 };
      if (nota !== undefined) cuerpo.nota = nota;
      const r = await postRetirar(json("http://localhost/api/mesa/laminas/polos-alfa/retirar", cuerpo), ctx("polos-alfa"));
      const c = await r.json();
      expect([r.status, c.codigo, c.error]).toEqual([400, "nota_requerida", "Con otra cifra (o al retirar) la nota es obligatoria: al menos 10 caracteres."]);
    }
    expect(db.registrarDecision).not.toHaveBeenCalled();
  });

  it("el retiro manda autor y rol de la sesión, no del cuerpo", async () => {
    db.registrarDecision.mockResolvedValueOnce({ data: { codigo: "sin_aprobacion" }, error: null });
    await retirar();
    expect(db.registrarDecision.mock.calls[0][1]).toMatchObject({ tipo: "retiro", perfil_id: "00000000-0000-4000-8000-0000000000e1", rol: "planner", usuario_nombre: "Planner A", lamina_id: "polos-alfa" });
  });

  it("id mal formado: 404 sin llamar a la base", async () => {
    const r = await retirar("No Vale");
    expect([r.status, (await r.json()).codigo]).toEqual([404, "lamina_no_encontrada"]);
    expect(db.registrarDecision).not.toHaveBeenCalled();
  });
});

describe("/api/mesa/laminas/[id]", () => {
  it("GET con id mal formado: 404 sin leer", async () => {
    const r = await getLamina(new NextRequest("http://localhost/api/mesa/laminas/MAL_ID"), ctx("MAL_ID"));
    expect(r.status).toBe(404);
    expect(db.leerLamina).not.toHaveBeenCalled();
  });

  it("PATCH activo: solo admin (403 solo_admin para el planner); la nota sí", async () => {
    const r = await patchLamina(json("http://localhost/api/mesa/laminas/polos-alfa", { activo: false }, "PATCH"), ctx("polos-alfa"));
    expect([r.status, (await r.json()).codigo]).toEqual([403, "solo_admin"]);
    expect(db.actualizarLamina).not.toHaveBeenCalled();
    db.leerLamina.mockResolvedValue({ data: { id: "polos-alfa", activo: true }, error: null });
    db.actualizarLamina.mockResolvedValue({ data: { id: "polos-alfa", nota: "ver con Luis", orden: null, activo: true }, error: null });
    const ok = await patchLamina(json("http://localhost/api/mesa/laminas/polos-alfa", { nota: "ver con Luis" }, "PATCH"), ctx("polos-alfa"));
    expect(ok.status).toBe(200);
    expect((await ok.json()).data).toEqual({ id: "polos-alfa", nota: "ver con Luis", orden: null, activo: true });
  });
});
