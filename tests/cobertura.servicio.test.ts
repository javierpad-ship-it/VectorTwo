import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * M16 · ficha 16 §6.1 por el servicio y la ruta reales, con la base en memoria de la mesa (`mesa.qa.mundo.ts`) y los bordes simulados (huella del
 * Flujo, contexto de stock, combinaciones de cada usuario, meses de la proyección). Cifras inventadas.
 *   - C-12: con `soloCifras` no se leen escrituras, plan de Luis, grupos de GMLE ni la corrida de una aprobación que no es la referencia; con
 *     `grupo: null` se excluye una lámina de OTROS; `contextoStockDe` sigue tragándose el fallo y `contextoStockEstricto` lo devuelve; la proyección es
 *     la del Flujo (`proyeccionDeCompras` con el año de `planHorizonte`), también con una en preparación del año siguiente.
 *   - C-11: `vendido` suma solo las tiendas del cierre.
 *   - C-13: `mia` y `mis_gm` por usuario, fuera de la caché; `recortarParaRol` con los dos valores de la constante.
 *   - C-15: stock no disponible ⇒ `503 stock_no_disponible`, sin caché.
 */

type Fila = Record<string, unknown>;
const est = vi.hoisted(() => ({
  usuario: { id: "", rol: "planner" as string },
  stock: "ok" as "ok" | "falla" | "nulo" | "lanza",
  combinaciones: new Map<string, { genero_id: string; mundo_id: string }[]>(),
  llamadas: { plan: 0, grupos: 0, lotes: 0, corridas: [] as string[], meses: [] as [string, number][], stock: 0 },
  viva: null as Fila | null,
  enPreparacion: null as Fila | null,
}));

vi.mock("@/lib/auth/guard", async () => {
  const { USUARIOS } = await import("./mesa.qa.mundo");
  const pasa = () => {
    const u = Object.values(USUARIOS).find((x) => x.id === est.usuario.id) ?? USUARIOS.planner;
    return { user: { id: u.id }, perfil: { id: u.id, email: u.email, nombre: u.nombre, rol: est.usuario.rol, activo: true }, rol: est.usuario.rol, response: null };
  };
  return { requireUser: async () => pasa(), requirePlanner: async () => pasa(), requireAdmin: async () => pasa() };
});

/** Base falsa mínima para lo que la ruta lee directo de la base: la viva, su revisión y su foto de referencia (07k). */
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    from(tabla: string) {
      let filas: Fila[] = tabla === "proyecciones" ? ([est.viva, est.enPreparacion].filter(Boolean) as Fila[]) : [];
      const cadena = {
        select: () => cadena,
        eq(c: string, v: unknown) {
          filas = filas.filter((f) => f[c] === v);
          return cadena;
        },
        not: () => cadena,
        in: () => cadena,
        order: () => cadena,
        limit: () => cadena,
        abortSignal: () => cadena,
        maybeSingle: async () => ({ data: filas[0] ?? null, error: null }),
      };
      return cadena;
    },
  }),
}));
vi.mock("@/lib/tiendas/estado", async (original) => {
  const { base } = await import("./mesa.qa.mundo");
  return { ...(await original<object>()), hoyLima: () => base.hoy };
});
vi.mock("@/lib/curvas/consultas", async () => {
  const { base, TIENDAS } = await import("./mesa.qa.mundo");
  return { leerCargasPublicadas: async () => ({ data: { ...base.cargas }, error: null }), leerTiendas: async () => ({ data: TIENDAS, error: null }) };
});
vi.mock("@/lib/direccion/contexto", async () => {
  const { NODOS, MUNDOS, GENEROS } = await import("./mesa.qa.mundo");
  return {
    leerMaestros: async () => ({
      respuesta: null,
      data: { generos: GENEROS.map((g) => ({ id: g.id, nombre: g.nombre, es_resto: false })), mundos: MUNDOS, nodos: NODOS, agrupacionesMarca: [], unidadesMarca: [], tiendas: [], huella: "maestros-qa", tablero: { nombres: { linea: new Map() } } },
    }),
  };
});
vi.mock("@/lib/proyeccion/consultas", async (original) => {
  const { base } = await import("./mesa.qa.mundo");
  return {
    ...(await original<object>()),
    listarProyeccionesDb: async () => ({ data: base.proyecciones.map((p) => ({ ...p })), error: null }),
    leerMesesDeAnio: async (_d: unknown, proyeccionId: string, anio: number) => {
      est.llamadas.meses.push([proyeccionId, anio]);
      const plano = (u: number) => Array.from({ length: 12 }, () => u);
      return { data: proyeccionId === est.viva?.id ? [{ gml_id: "00000000-0000-4000-8000-0000000000b1", agrupacion_marca_id: "x", meses: plano(anio === 2027 ? 200 : 180) }] : [], error: null };
    },
  };
});
vi.mock("@/lib/proyeccion/viva", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/viva")>();
  return { ...real, proyeccionDeCompras: vi.fn(real.proyeccionDeCompras) };
});
vi.mock("@/lib/seguimiento/consultas", async () => {
  const { ventaSeguimientoFalsa } = await import("./mesa.qa.mundo");
  return { leerVentaSeguimiento: async (_d: unknown, p: Parameters<typeof ventaSeguimientoFalsa>[0]) => ({ data: ventaSeguimientoFalsa(p), error: null }) };
});
vi.mock("@/lib/arbol/consultas", async (original) => {
  const { GENEROS, MUNDOS, LINEAS, NODOS } = await import("./mesa.qa.mundo");
  return {
    ...(await original<object>()),
    cargarEstadoArbol: async () => ({ estado: { generos: GENEROS, mundos: MUNDOS, lineas: LINEAS, nodos: NODOS.map((n) => ({ id: n.id, genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: n.linea_id, activo: n.activo })), equivalencias: [] }, error: null }),
    leerTodo: async () => ({ data: [], error: null }),
  };
});
vi.mock("@/lib/mesa/consultas", async () => {
  const { consultasFalsas, base } = await import("./mesa.qa.mundo");
  return {
    ...consultasFalsas,
    leerPlanLuis: async (d: unknown, anio: number) => {
      est.llamadas.plan += 1;
      return consultasFalsas.leerPlanLuis(d, anio);
    },
    leerGruposGmle: async (d: unknown, ids: string[]) => {
      est.llamadas.grupos += 1;
      return consultasFalsas.leerGruposGmle(d, ids);
    },
    leerLotesMesa: async () => {
      est.llamadas.lotes += 1;
      return { data: [], error: null };
    },
    leerValoresCorrida: async (d: unknown, p: { corrida_id: string }) => {
      est.llamadas.corridas.push(p.corrida_id);
      return consultasFalsas.leerValoresCorrida(d, p);
    },
    leerHuellaMesa: async () => ({
      data: { decisiones: { n: base.decisiones.length, id: (base.decisiones.at(-1)?.id as string) ?? null, created_at: null }, laminas: { n: base.laminas.length, ultima: null }, vinculos: { n: base.vinculos.length, ultima: null }, corridas: { n: base.corridas.length, ultima: null } },
      error: null,
    }),
  };
});
vi.mock("@/lib/flujo/consultas", async (original) => {
  const { base } = await import("./mesa.qa.mundo");
  return {
    ...(await original<object>()),
    leerHuellaBase: async () => ({
      data: {
        cargas: Object.entries(base.cargas).map(([m, id]) => ({ periodo: `${m}-01`, carga_id: id, publicada_at: "2026-12-01T00:00:00Z" })),
        cerradas: [],
        proyeccion_compras: { viva: est.viva ? { id: est.viva.id, anio_en_curso: est.viva.anio_en_curso, revision: 0, updated_at: null, calculando: false, calculo_incompleto: false } : null, foto_referencia: null },
        compras: { eventos: 0, ultimo: null, revision: 0, actualizada: null },
        parametros: null,
        repartos: { vigentes: 0, ultima: null },
        reglas: { n: 0, ultima: null },
        config: { marcas: [0, null], marca_gml_especial: [0, null], agrupaciones_marca: [0, null], genero_mundo_linea: [0, null], equivalencias: [0, null], tiendas: [0, null], responsables_genero_mundo: [0, null] },
      },
      error: null,
    }),
  };
});
vi.mock("@/lib/responsables/consultas", async (original) => ({
  ...(await original<object>()),
  leerAsignacionesActivasDe: async (_d: unknown, perfilId: string) => ({ data: (est.combinaciones.get(perfilId) ?? []).map((c) => ({ ...c, perfil_id: perfilId, activo: true })), error: null }),
}));
vi.mock("@/lib/mesa/servicio-stock", async (original) => {
  const real = await original<typeof import("@/lib/mesa/servicio-stock")>();
  const { errorConCodigo } = await import("@/lib/api/respuestas");
  return {
    ...real,
    leerContextoStock: async (_d: unknown, e: { kPrimaHoy: string; hoy: string }) => {
      est.llamadas.stock += 1;
      if (est.stock === "lanza") throw new Error("se cayó la lectura");
      if (est.stock === "falla") return { data: null, respuesta: errorConCodigo("lenta", 503, "lectura_lenta") };
      if (est.stock === "nulo") return { data: null, respuesta: null };
      const G1 = "00000000-0000-4000-8000-0000000000b1";
      const GM1 = "00000000-0000-4000-8000-0000000000d1";
      return {
        data: {
          kPrima: e.kPrimaHoy,
          hoy: e.hoy,
          puente: [],
          stockPorGml: new Map([
            [G1, [{ gml_id: G1, agrupacion_marca_id: "x", unidades: 500 }]],
            [GM1, [{ gml_id: GM1, agrupacion_marca_id: "x", unidades: 40 }]],
          ]),
          recepcionesPorGml: new Map(),
          candidatasPorGml: new Map([[G1, [{ gml_id: G1, agrupacion_marca_id: "x", periodo: "2027-01", vencida: false, pendiente: 100, compra_numero: "C-1", numero_oc: null, embarque: null, marca: null, gml: null, estado: "por_embarcar", estado_compra: "confirmada" }]]]),
          sinReparto: { lineas: 0, unidades: 0 },
          sinClave: { lineas: 0, unidades: 0, stock: 0 },
        },
        respuesta: null,
      };
    },
  };
});

const { base, reiniciar, USUARIOS, GENEROS, GEN_H, M_URB, PROY, T5, G1 } = await import("./mesa.qa.mundo");
const mesa = await import("@/lib/mesa/servicio");
const { POST: postAprobar } = await import("@/app/api/mesa/laminas/[id]/aprobar/route");
const { GET: getLamina } = await import("@/app/api/mesa/laminas/[id]/route");
const { GET } = await import("@/app/api/cobertura/route");
const servicio = await import("@/lib/cobertura/servicio");
const { proyeccionDeCompras } = await import("@/lib/proyeccion/viva");

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- respuestas JSON de la API en la prueba
const VIVA = { id: "00000000-0000-4000-8000-0000000077a1", nombre: "Proyección 2026–2027", es_viva: true, activo: true, estado: "en_trabajo", anio_en_curso: 2026, calculando_desde: null, calculo_incompleto: false, updated_at: "2026-12-01T10:00:00Z", calculado_at: null };
const PREPARACION = { id: "00000000-0000-4000-8000-0000000077a2", nombre: "Proyección 2027–2028", es_viva: false, activo: true, estado: "en_trabajo", anio_en_curso: 2027, calculando_desde: null, calculo_incompleto: false, updated_at: "2026-12-05T10:00:00Z", calculado_at: null };
const GEN_OTROS = "00000000-0000-4000-8000-00000000f0ff";
if (!GENEROS.some((g) => g.id === GEN_OTROS)) GENEROS.push({ id: GEN_OTROS, codigo: "OTROS", nombre: "OTROS", activo: true });

const ACTOR = { id: USUARIOS.planner.id, nombre: USUARIOS.planner.nombre, rol: "planner" as const };
const pedir = (q = "") => new NextRequest(`http://localhost/api/cobertura${q}`, { method: "GET" });
const ctxR = (id: string) => ({ params: Promise.resolve({ id }) });
const leer = async (r: Response) => ({ s: r.status, j: (await r.json()) as Json, h: r.headers });

async function aprobar(id: string, tiendas: Json = { cierre: {}, siguiente: {} }) {
  const d = (await (await getLamina(new NextRequest(`http://localhost/api/mesa/laminas/${id}`), ctxR(id))).json()).data as Json;
  const visto = {
    cierre: { claudio: d.cierre.claudio, vector2: d.cierre.vector2, luis: d.cierre.luis },
    siguiente: { claudio: d.siguiente.claudio, vector2: d.siguiente.vector2, luis: d.siguiente.luis },
    aperturas: Object.fromEntries((d.aperturas as Json[]).map((a) => [a.tienda_id, a.vector2])),
  };
  const cuerpo = { anio: 2026, version_vista: d.version, corrida_id: d.corrida.id, proyeccion_id: PROY, tiendas, mix: {}, cierre: { fuente: "claudio", valor_manual: null }, siguiente: { fuente: "claudio", valor_manual: null }, visto, nota: null };
  const r = await leer(await postAprobar(new NextRequest(`http://localhost/api/mesa/laminas/${id}/aprobar`, { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } }), ctxR(id)));
  expect([r.s, r.j.codigo]).toEqual([201, undefined]);
}

async function preparar() {
  reiniciar("mesa");
  mesa.vaciarCachesMesa();
  servicio.vaciarCacheCobertura();
  est.usuario = { id: USUARIOS.planner.id, rol: "planner" };
  est.stock = "ok";
  est.combinaciones = new Map([[USUARIOS.planner.id, [{ genero_id: GEN_H, mundo_id: M_URB }]]]);
  est.viva = { ...VIVA };
  est.enPreparacion = { ...PREPARACION };
  est.llamadas = { plan: 0, grupos: 0, lotes: 0, corridas: [], meses: [], stock: 0 };
  base.laminas.push({ id: "otros-varios", genero_id: GEN_OTROS, mundo_id: M_URB, titulo: "Otros varios", es_otras: false, nota: null, luis_grupo: null, orden: 99, origen: "mesa", dividida_de: null, version_composicion: 1, activo: true });
  base.vinculos.push({ id: "00000000-0000-4000-8000-00000000ff09", lamina_id: "otros-varios", gml_id: "00000000-0000-4000-8000-0000000009f9", rol: "propio", destino_gml_id: null, activo: true });
  const c = await mesa.crearCorrida({ anio: 2026 }, ACTOR);
  expect(c.respuesta).toBeNull();
  await aprobar("polos-alfa");
  vi.mocked(proyeccionDeCompras).mockClear();
  est.llamadas = { plan: 0, grupos: 0, lotes: 0, corridas: [], meses: [], stock: 0 };
}

beforeEach(async () => {
  await preparar();
});

describe("C-12 · resumenesDeLaminas con soloCifras y grupo null", () => {
  it("no lee escrituras, plan de Luis, grupos de GMLE ni la corrida de una aprobación que no es la referencia; excluye OTROS", async () => {
    // La aprobación queda en una corrida que deja de ser la referencia: se publica otra versión de noviembre y se recalcula Claudio.
    const corridaAprobada = base.corridas[0].id as string;
    base.cargas["2026-11"] = "carga-2026-11-v2";
    mesa.vaciarCachesMesa();
    expect((await mesa.crearCorrida({ anio: 2026 }, ACTOR)).respuesta).toBeNull();
    const ctx = await mesa.leerCtx(undefined);
    const ref = ctx.data!.referencia!.id;
    expect(ref).not.toBe(corridaAprobada);

    mesa.vaciarCachesMesa();
    est.llamadas = { plan: 0, grupos: 0, lotes: 0, corridas: [], meses: [], stock: 0 };
    const r = await mesa.resumenesDeLaminas(ctx.data!, { grupo: null, soloCifras: true });
    expect(r.respuesta).toBeNull();
    expect([est.llamadas.plan, est.llamadas.grupos, est.llamadas.lotes]).toEqual([0, 0, 0]);
    expect(est.llamadas.corridas).toEqual([ref]);
    const ids = r.data!.resumenes.map((x) => x.id).sort();
    expect(ids).toEqual(["blusas", "jeans-bermudas", "otras-urbano", "polos-alfa"]);
    expect(r.data!.incluidas.some((l) => l.id === "otros-varios")).toBe(false);

    // Control: sin soloCifras (la Mesa) sí lee todo eso y la corrida de la aprobación.
    mesa.vaciarCachesMesa();
    est.llamadas = { plan: 0, grupos: 0, lotes: 0, corridas: [], meses: [], stock: 0 };
    const m = await mesa.resumenesDeLaminas(ctx.data!, { grupo: "hombre" });
    expect(m.respuesta).toBeNull();
    expect([est.llamadas.plan, est.llamadas.grupos, est.llamadas.lotes]).toEqual([1, 1, 1]);
    expect(new Set(est.llamadas.corridas)).toEqual(new Set([ref, corridaAprobada]));
  });

  it("contextoStockDe sigue devolviendo listo(null) ante un fallo (la mesa no cambia) y contextoStockEstricto devuelve el fallo", async () => {
    const ctx = (await mesa.leerCtx(undefined)).data!;
    est.stock = "falla";
    expect(await mesa.contextoStockDe(ctx)).toEqual({ data: null, respuesta: null });
    const estricto = await mesa.contextoStockEstricto(ctx);
    expect(estricto.respuesta?.status).toBe(503);
    est.stock = "lanza";
    expect(await mesa.contextoStockDe(ctx)).toEqual({ data: null, respuesta: null });
    await expect(mesa.contextoStockEstricto(ctx)).rejects.toThrow();
  });
});

describe("C-12 · la proyección es la del Flujo", () => {
  it("con k' = 2026-11 llama a proyeccionDeCompras con 2026 y usa la viva aunque haya una en preparación de 2027", async () => {
    const r = await leer(await GET(pedir()));
    expect(r.s).toBe(200);
    expect(vi.mocked(proyeccionDeCompras).mock.calls.map((c) => c[1])).toEqual([2026]);
    expect(r.j.data.proyeccion).toEqual({ id: VIVA.id, nombre: VIVA.nombre });
    expect(new Set(est.llamadas.meses.map(([id]) => id))).toEqual(new Set([VIVA.id]));
    expect(est.llamadas.meses.map(([, a]) => a).sort()).toEqual([2026, 2027]);
  });

  it("con k' = 2026-12 la llama con 2027 (planHorizonte) y sigue siendo la viva", async () => {
    base.hoy = "2027-01-05";
    base.cargas["2026-12"] = "carga-2026-12-1";
    mesa.vaciarCachesMesa();
    const r = await leer(await GET(pedir()));
    expect(r.s).toBe(200);
    expect(vi.mocked(proyeccionDeCompras).mock.calls.map((c) => c[1])).toEqual([2027]);
    expect(r.j.data.proyeccion?.id).toBe(VIVA.id);
    // Sin corrida de dic-26 (la de referencia es la de nov-26) la mesa sigue en 2026, con 12 columnas (ene-27 … dic-27) y el aviso de recalcular.
    expect([r.j.data.anio, r.j.data.meses.length, r.j.data.corrida.vigente]).toEqual([2026, 12, false]);
    const aviso = (r.j.data.avisos as Json[]).find((a) => a.codigo === "corrida_desactualizada");
    expect(aviso?.texto).toContain("recalcula Claudio");
    expect(aviso?.texto).not.toContain("venta de seguimiento");
  });

  it("sin viva ni cerrada: 200 con el aviso proyeccion_ausente y curvas planas", async () => {
    est.viva = null;
    est.enPreparacion = null;
    const r = await leer(await GET(pedir()));
    expect(r.s).toBe(200);
    expect(r.j.data.proyeccion).toBeNull();
    expect((r.j.data.avisos as Json[]).map((a) => a.codigo)).toContain("proyeccion_ausente");
    expect((r.j.data.lineas as Json[]).every((l) => l.curva_origen === "plana")).toBe(true);
  });
});

describe("respuesta de GET /api/cobertura", () => {
  it("200 con la forma de CoberturaApi, Server-Timing sin datos y OTROS fuera de las líneas", async () => {
    const r = await leer(await GET(pedir()));
    expect(r.s).toBe(200);
    const d = r.j.data;
    expect([d.estado, d.anio, d.anio_origen, d.k_prima, d.meses[0], d.meses.length, d.cobertura_hasta]).toEqual(["ok", 2026, "derivado", "2026-11", "2026-12", 13, "2027-12"]);
    expect(d.corrida.vigente).toBe(true);
    expect((d.lineas as Json[]).map((l) => l.lamina_id).sort()).toEqual(["blusas", "jeans-bermudas", "otras-urbano", "polos-alfa"]);
    const polos = (d.lineas as Json[]).find((l) => l.lamina_id === "polos-alfa");
    expect([polos?.stock_ini, polos?.llegadas.firmes[1], polos?.aprobada, polos?.estado]).toEqual([500, 100, true, "aprobada"]);
    expect(polos?.venta).toHaveLength(13);
    const st = r.h.get("Server-Timing") ?? "";
    expect(st).toMatch(/^[a-z_0-9]+;dur=\d+(\.\d+)?(, [a-z_0-9]+;dur=\d+(\.\d+)?)*$/);
    expect(st).toContain("total;dur=");
  });

  it("un parámetro cualquiera da 400", async () => {
    const r = await leer(await GET(pedir("?grupo=hombre")));
    expect(r.s).toBe(400);
    expect(r.j.error).toContain("no recibe parámetros");
  });

  it("sin aprobaciones vigentes del año, la mesa es la del año anterior (anio_anterior)", async () => {
    base.decisiones = [];
    servicio.vaciarCacheCobertura();
    const r = await leer(await GET(pedir()));
    expect(r.s).toBe(200);
    expect([r.j.data.anio, r.j.data.anio_origen]).toEqual([2025, "anterior"]);
    expect((r.j.data.avisos as Json[]).map((a) => a.codigo)).toContain("anio_anterior");
  });
});

describe("C-11 · vendido en las tiendas del cierre", () => {
  it("una tienda fuera del cierre (T5, abre en 2027) con real_corte no cambia lo vendido", async () => {
    const antes = (await leer(await GET(pedir()))).j.data.lineas.find((l: Json) => l.lamina_id === "polos-alfa").vendido as number;
    const ref = base.corridas[0].id as string;
    const valores = base.valoresMotor.get(ref) ?? [];
    const plantilla = valores.find((v) => v.gml_id === G1);
    expect(plantilla).toBeDefined();
    valores.push({ ...plantilla, tienda_id: T5, real_corte: 9999 });
    mesa.vaciarCachesMesa();
    servicio.vaciarCacheCobertura();
    const despues = (await leer(await GET(pedir()))).j.data.lineas.find((l: Json) => l.lamina_id === "polos-alfa").vendido as number;
    expect(despues).toBe(antes);
    expect(antes).toBeGreaterThan(0);
  });
});

describe("vendido con una corrida de un k' anterior", () => {
  it("con la corrida de oct-26 y noviembre ya publicado, lo vendido sale de la venta de seguimiento (07i) y el aviso lo dice", async () => {
    reiniciar("mesa");
    mesa.vaciarCachesMesa();
    servicio.vaciarCacheCobertura();
    delete base.cargas["2026-11"];
    base.hoy = "2026-11-05";
    expect((await mesa.crearCorrida({ anio: 2026 }, ACTOR)).respuesta).toBeNull();
    await aprobar("polos-alfa");
    base.cargas["2026-11"] = "carga-2026-11-1";
    base.hoy = "2026-12-02";
    mesa.vaciarCachesMesa();
    const r = await leer(await GET(pedir()));
    expect(r.s).toBe(200);
    expect([r.j.data.anio, r.j.data.corrida.k_prima, r.j.data.corrida.vigente]).toEqual([2026, "2026-10", false]);
    const aviso = (r.j.data.avisos as Json[]).find((a) => a.codigo === "corrida_desactualizada");
    expect(aviso?.texto).toContain("venta de seguimiento");
    // `ventaSeguimientoFalsa`: G1 vendió 200 + 300 + 1 500 en el año (índice 2 de cada agrupación).
    expect((r.j.data.lineas as Json[]).find((l) => l.lamina_id === "polos-alfa")?.vendido).toBe(2000);
  });
});

describe("C-13 · «mía» por usuario, fuera de la caché, y cifras del plan por rol", () => {
  it("dos usuarios seguidos con la misma caché ven cada uno su propio mia y mis_gm", async () => {
    const a = await leer(await GET(pedir()));
    est.usuario = { id: USUARIOS.plannerB.id, rol: "planner" };
    const b = await leer(await GET(pedir()));
    const mias = (j: Json) => Object.fromEntries((j.data.lineas as Json[]).map((l) => [l.lamina_id, l.mia]));
    expect(a.j.data.mis_gm).toBe(true);
    expect(mias(a.j)).toMatchObject({ "polos-alfa": true, "jeans-bermudas": true, blusas: false });
    expect(b.j.data.mis_gm).toBe(false);
    expect(Object.values(mias(b.j)).every((x) => x === false)).toBe(true);
    // La segunda lectura salió de la caché (no volvió a leer el stock).
    expect(est.llamadas.stock).toBe(1);
    expect(b.h.get("Server-Timing")).toContain("cache;dur=");
  });

  it("recortarParaRol: con la constante en true el comprador ve todo; en false no trae las cifras del plan ni infantil", async () => {
    est.usuario = { id: USUARIOS.comprador.id, rol: "comprador" };
    const r = await leer(await GET(pedir()));
    expect(r.s).toBe(200);
    const l0 = r.j.data.lineas[0] as Json;
    for (const c of ["cierre", "vendido", "total_siguiente", "aperturas", "fuente", "estado", "aprobada"]) expect(l0).toHaveProperty(c);
    expect(r.j.data).toHaveProperty("infantil");

    const api = r.j.data;
    const sin = servicio.recortarParaRol(api, "comprador", false);
    for (const l of sin.lineas) for (const c of ["cierre", "vendido", "total_siguiente", "aperturas", "fuente", "estado", "aprobada"]) expect(l).not.toHaveProperty(c);
    expect(sin).not.toHaveProperty("infantil");
    expect(sin.lineas[0].venta).toEqual(api.lineas[0].venta);
    expect(servicio.recortarParaRol(api, "planner", false)).toBe(api);
    expect(servicio.recortarParaRol(api, "gerente_compras", false)).toBe(api);
  });
});

describe("C-15 · stock no disponible", () => {
  it("fallo ⇒ 503 stock_no_disponible; la siguiente lectura vuelve a intentarlo (nada en caché) y responde 200", async () => {
    est.stock = "falla";
    const a = await leer(await GET(pedir()));
    expect([a.s, a.j.codigo, a.j.error]).toEqual([503, "stock_no_disponible", servicio.MENSAJE_STOCK_NO_DISPONIBLE]);
    est.stock = "ok";
    const b = await leer(await GET(pedir()));
    expect(b.s).toBe(200);
    expect(est.llamadas.stock).toBe(2);
    expect((b.j.data.lineas as Json[]).find((l) => l.lamina_id === "polos-alfa")?.stock_ini).toBe(500);
  });
  it("contexto nulo o excepción ⇒ también 503 (nunca stock 0)", async () => {
    est.stock = "nulo";
    expect((await leer(await GET(pedir()))).j.codigo).toBe("stock_no_disponible");
    est.stock = "lanza";
    expect((await leer(await GET(pedir()))).j.codigo).toBe("stock_no_disponible");
  });
});
