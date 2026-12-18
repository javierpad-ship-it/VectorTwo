import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";

/**
 * M16 · ficha 16 §6.1 por el servicio y la ruta reales, con la base en memoria de la mesa (`mesa.qa.mundo.ts`) y los bordes simulados (huella del
 * Flujo, contexto de stock, combinaciones de cada usuario, meses de la proyección). Cifras inventadas.
 *   - C-12: con `soloCifras` no se leen escrituras, plan de Luis, grupos de GMLE ni la corrida de una aprobación que no es la referencia; con
 *     `grupo: null` se excluye una lámina de OTROS; `contextoStockDe` sigue tragándose el fallo y `contextoStockEstricto` lo devuelve; la proyección es
 *     la del Flujo (`proyeccionDeCompras` con el año de `planHorizonte`), también con una en preparación del año siguiente.
 *   - C-11: `vendido` suma solo las tiendas del cierre.
 *   - C-13: `mia` y `mis_gm` por usuario, fuera de la caché; `recortarParaRol` con los dos valores de la constante.
 *   - C-15: stock no disponible ⇒ `503 stock_no_disponible`, sin guardar resultado; el fallo se recuerda 10 s para no recalcular en frío.
 *   - Seguridad de la T1: el recorte completo del comprador con la constante en `false`, `Server-Timing` solo `total` para quien no es admin y
 *     `semaforoCobertura` alrededor del cálculo.
 */

type Fila = Record<string, unknown>;
const est = vi.hoisted(() => ({
  usuario: { id: "", rol: "planner" as string },
  stock: "ok" as "ok" | "falla" | "nulo" | "lanza",
  combinaciones: new Map<string, { genero_id: string; mundo_id: string }[]>(),
  llamadas: { plan: 0, grupos: 0, lotes: 0, corridas: [] as string[], meses: [] as [string, number][], stock: 0, asignaciones: 0 },
  viva: null as Fila | null,
  enPreparacion: null as Fila | null,
  fallaValores: false,
  /** Perfiles con otro estado o rol que el del mundo de prueba (responsable inválido). */
  perfilesCambiados: new Map<string, { activo?: boolean; rol?: string }>(),
  /** 16c: cómo responde el maestro de agrupaciones de marca y cuántas veces se leyó. */
  maestro: "ok" as "ok" | "falla" | "lanza",
  lecturasMaestro: 0,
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
      // 16c: dos agrupaciones (x 60 %, y 40 %); la suma por GML es la de siempre (200 en 2027, 180 en 2026).
      const g = "00000000-0000-4000-8000-0000000000b1";
      const total = anio === 2027 ? 200 : 180;
      return {
        data: proyeccionId === est.viva?.id ? [{ gml_id: g, agrupacion_marca_id: "x", meses: plano(total * 0.6) }, { gml_id: g, agrupacion_marca_id: "y", meses: plano(total * 0.4) }] : [],
        error: null,
      };
    },
    leerNombresAgrupacionesMarca: async () => {
      est.lecturasMaestro += 1;
      if (est.maestro === "lanza") throw new Error("se cayó el maestro");
      if (est.maestro === "falla") return { data: [], error: { message: "simulado", code: "XX000", details: "", hint: "" } };
      return { data: [{ id: "x", nombre: "AG-1", orden: 10 }, { id: "y", nombre: "AG-2", orden: 20 }], error: null };
    },
    leerAgrupacionesMarcaTodas: async () => {
      if (est.maestro !== "ok") return { data: [], error: { message: "simulado", code: "XX000", details: "", hint: "" } };
      return { data: [{ id: "x", nombre: "AG-1", activo: true }, { id: "y", nombre: "AG-2", activo: true }], error: null };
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
      if (est.fallaValores) return { data: null, error: { message: "simulado", code: "XX000", details: "", hint: "" } };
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
  leerAsignaciones: async () => {
    est.llamadas.asignaciones += 1;
    return { data: [...est.combinaciones].flatMap(([perfilId, cs]) => cs.map((c, i) => ({ id: `${perfilId}-${i}`, ...c, perfil_id: perfilId, activo: true }))), error: null };
  },
  leerPerfiles: async () => {
    const { USUARIOS } = await import("./mesa.qa.mundo");
    // En la base, solo comprador y gerente pueden ser responsables de GM; aquí todos los perfiles son responsables válidos salvo lo que cambie
    // `perfilesCambiados` (el rol con que cada uno entra a la ruta lo da `est.usuario`).
    return { data: Object.values(USUARIOS).map((u) => ({ id: u.id, nombre: u.nombre, email: u.email, rol: "comprador", activo: true, ...est.perfilesCambiados.get(u.id) })), error: null };
  },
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
            // 16c: el stock por GML × agrupación (300 + 200 = 500, el de siempre).
            [G1, [{ gml_id: G1, agrupacion_marca_id: "x", unidades: 300 }, { gml_id: G1, agrupacion_marca_id: "y", unidades: 200 }]],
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
  est.fallaValores = false;
  est.perfilesCambiados = new Map();
  est.maestro = "ok";
  est.lecturasMaestro = 0;
  est.combinaciones = new Map([[USUARIOS.planner.id, [{ genero_id: GEN_H, mundo_id: M_URB }]]]);
  est.viva = { ...VIVA };
  est.enPreparacion = { ...PREPARACION };
  est.llamadas = { plan: 0, grupos: 0, lotes: 0, corridas: [], meses: [], stock: 0, asignaciones: 0 };
  base.laminas.push({ id: "otros-varios", genero_id: GEN_OTROS, mundo_id: M_URB, titulo: "Otros varios", es_otras: false, nota: null, luis_grupo: null, orden: 99, origen: "mesa", dividida_de: null, version_composicion: 1, activo: true });
  base.vinculos.push({ id: "00000000-0000-4000-8000-00000000ff09", lamina_id: "otros-varios", gml_id: "00000000-0000-4000-8000-0000000009f9", rol: "propio", destino_gml_id: null, activo: true });
  const c = await mesa.crearCorrida({ anio: 2026 }, ACTOR);
  expect(c.respuesta).toBeNull();
  await aprobar("polos-alfa");
  vi.mocked(proyeccionDeCompras).mockClear();
  est.llamadas = { plan: 0, grupos: 0, lotes: 0, corridas: [], meses: [], stock: 0, asignaciones: 0 };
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
    est.llamadas = { plan: 0, grupos: 0, lotes: 0, corridas: [], meses: [], stock: 0, asignaciones: 0 };
    const r = await mesa.resumenesDeLaminas(ctx.data!, { grupo: null, soloCifras: true });
    expect(r.respuesta).toBeNull();
    expect([est.llamadas.plan, est.llamadas.grupos, est.llamadas.lotes]).toEqual([0, 0, 0]);
    expect(est.llamadas.corridas).toEqual([ref]);
    const ids = r.data!.resumenes.map((x) => x.id).sort();
    expect(ids).toEqual(["blusas", "jeans-bermudas", "otras-urbano", "polos-alfa"]);
    expect(r.data!.incluidas.some((l) => l.id === "otros-varios")).toBe(false);

    // Control: sin soloCifras (la Mesa) sí lee todo eso y la corrida de la aprobación.
    mesa.vaciarCachesMesa();
    est.llamadas = { plan: 0, grupos: 0, lotes: 0, corridas: [], meses: [], stock: 0, asignaciones: 0 };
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
    expect(aviso?.texto).toContain("recalcula el motor");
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
    est.usuario = { id: USUARIOS.admin.id, rol: "admin" };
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
    expect(st).toContain("stock;dur=");
  });

  it("Server-Timing: el admin ve el detalle por etapa y `cache`; los demás roles, solo `total`", async () => {
    est.usuario = { id: USUARIOS.admin.id, rol: "admin" };
    const frio = (await leer(await GET(pedir()))).h.get("Server-Timing") ?? "";
    expect(frio.split(", ").map((x) => x.split(";")[0])).toEqual(expect.arrayContaining(["huella", "ctx", "stock", "resumenes", "armar", "total"]));
    const caliente = (await leer(await GET(pedir()))).h.get("Server-Timing") ?? "";
    expect(caliente).toContain("cache;dur=");
    for (const [id, rol] of [
      [USUARIOS.planner.id, "planner"],
      [USUARIOS.planner.id, "gerente_compras"],
      [USUARIOS.comprador.id, "comprador"],
    ] as const) {
      est.usuario = { id, rol };
      expect((await leer(await GET(pedir()))).h.get("Server-Timing"), rol).toMatch(/^total;dur=\d+(\.\d+)?$/);
    }
    servicio.vaciarCacheCobertura();
    est.usuario = { id: USUARIOS.planner.id, rol: "planner" };
    expect((await leer(await GET(pedir()))).h.get("Server-Timing"), "planner en frío").toMatch(/^total;dur=\d+(\.\d+)?$/);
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
  });

  it("compradores fuera de la caché: cada línea trae sus responsables y la raíz la lista por nombre; un cambio de responsable se ve sin recalcular", async () => {
    const a = await leer(await GET(pedir()));
    const resp = (j: Json) => Object.fromEntries((j.data.lineas as Json[]).map((l) => [l.lamina_id, l.responsables]));
    expect(resp(a.j)).toMatchObject({ "polos-alfa": [USUARIOS.planner.id], "jeans-bermudas": [USUARIOS.planner.id], blusas: [] });
    expect(a.j.data.responsables).toEqual([{ id: USUARIOS.planner.id, nombre: USUARIOS.planner.nombre }]);
    // Otra persona toma Hombre · URBANO: la siguiente lectura sale de la caché (sin leer el stock) pero con el responsable nuevo.
    est.combinaciones = new Map([[USUARIOS.plannerB.id, [{ genero_id: GEN_H, mundo_id: M_URB }]]]);
    const b = await leer(await GET(pedir()));
    expect(resp(b.j)["polos-alfa"]).toEqual([USUARIOS.plannerB.id]);
    expect(b.j.data.responsables).toEqual([{ id: USUARIOS.plannerB.id, nombre: USUARIOS.plannerB.nombre }]);
    expect(b.j.data.mis_gm).toBe(false);
    expect(est.llamadas.stock).toBe(1);
    expect(est.llamadas.asignaciones).toBe(2);
  });

  it("un responsable desactivado o con un rol que no puede tener GM no es comprador: sus líneas van a «Sin responsable» (QA 0.33.4)", async () => {
    const resp = (j: Json) => Object.fromEntries((j.data.lineas as Json[]).map((l) => [l.lamina_id, l.responsables]));
    est.perfilesCambiados = new Map([[USUARIOS.planner.id, { activo: false }]]);
    const a = await leer(await GET(pedir()));
    expect(resp(a.j)["polos-alfa"]).toEqual([]);
    expect(a.j.data.responsables).toEqual([]);
    // «Mis GM» no cambia: sale de la sesión (requireUser ya exige un perfil activo).
    expect(a.j.data.mis_gm).toBe(true);
    est.perfilesCambiados = new Map([[USUARIOS.planner.id, { rol: "admin" }]]);
    const b = await leer(await GET(pedir()));
    expect(resp(b.j)["polos-alfa"]).toEqual([]);
    expect(b.j.data.responsables).toEqual([]);
    // Nunca viaja el correo de un perfil.
    expect(JSON.stringify(b.j)).not.toContain(USUARIOS.planner.email);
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

  it("con la constante en false, el JSON del comprador no trae ningún campo ni aviso del plan (recorrido completo)", async () => {
    est.usuario = { id: USUARIOS.comprador.id, rol: "comprador" };
    const api = (await leer(await GET(pedir()))).j.data as Json;
    // Se siembran todos los códigos y campos a quitar, para que el recorrido no pase por vacío.
    api.lineas[0].avisos = [...servicio.AVISOS_LINEA_PLAN, "curva_plana", "gml_inactivo"];
    api.avisos = [...api.avisos, ...servicio.AVISOS_PLAN.map((codigo) => ({ codigo, texto: "x" })), { codigo: "sin_clave", texto: "y" }];
    api.parametros = { ...api.parametros, objetivo_infantil: 120000, objetivo_infantil_anio: 2027, nota: "nota", usuario_nombre: "Alguien" };
    for (const l of api.lineas as Json[]) for (const c of servicio.CAMPOS_PLAN_LINEA) expect(l, c).toHaveProperty(c);
    const antes = JSON.stringify(api);

    const sin = JSON.parse(JSON.stringify(servicio.recortarParaRol(api as CoberturaApi, "comprador", false))) as Json;
    expect(JSON.stringify(api)).toBe(antes); // no muta lo cacheado

    const prohibidosLinea = new Set<string>(servicio.CAMPOS_PLAN_LINEA);
    const codigosProhibidos = new Set<string>([...servicio.AVISOS_LINEA_PLAN, ...servicio.AVISOS_PLAN]);
    const hallados: string[] = [];
    const recorrer = (v: unknown, ruta: string, enLinea: boolean): void => {
      if (typeof v === "string" && codigosProhibidos.has(v)) hallados.push(`${ruta} = ${v}`);
      if (Array.isArray(v)) return v.forEach((x, i) => recorrer(x, `${ruta}[${i}]`, enLinea));
      if (v === null || typeof v !== "object") return;
      for (const [k, x] of Object.entries(v)) {
        if (enLinea && prohibidosLinea.has(k)) hallados.push(`${ruta}.${k}`);
        if (["infantil", "objetivo_infantil", "objetivo_infantil_anio", "nota", "usuario_nombre"].includes(k) && x !== null) hallados.push(`${ruta}.${k}`);
        recorrer(x, `${ruta}.${k}`, enLinea);
      }
    };
    for (const [i, l] of (sin.lineas as Json[]).entries()) recorrer(l, `$.lineas[${i}]`, true);
    for (const [k, x] of Object.entries(sin)) if (k !== "lineas") recorrer(x, `$.${k}`, false);
    expect(Object.keys(sin)).not.toContain("infantil");
    expect(hallados).toEqual([]);

    // Lo que no es del plan sigue: la venta, el IMI posible, los avisos que no delatan el plan y los parámetros de la banda.
    expect(sin.lineas[0].avisos).toEqual(["curva_plana", "gml_inactivo"]);
    expect((sin.avisos as Json[]).map((a) => a.codigo)).toContain("sin_clave");
    expect([sin.parametros.banda_min, sin.parametros.banda_max, sin.parametros.meses_promedio]).toEqual([api.parametros.banda_min, api.parametros.banda_max, api.parametros.meses_promedio]);
    expect(sin.lineas[0].venta).toEqual(api.lineas[0].venta);
    expect(sin.lineas[0].mia).toBe(api.lineas[0].mia);
    expect([sin.estado, sin.anio, sin.meses]).toEqual([api.estado, api.anio, api.meses]);
  });
});

describe("C-15 · stock no disponible", () => {
  it("fallo ⇒ 503 stock_no_disponible con Retry-After; durante 10 s responde lo mismo SIN recalcular; después vuelve a intentarlo y responde 200", async () => {
    const real = Date.now.bind(Date);
    let desfase = 0;
    const reloj = vi.spyOn(Date, "now").mockImplementation(() => real() + desfase);
    try {
      est.stock = "falla";
      const a = await leer(await GET(pedir()));
      expect([a.s, a.j.codigo, a.j.error]).toEqual([503, "stock_no_disponible", servicio.MENSAJE_STOCK_NO_DISPONIBLE]);
      expect(a.h.get("Retry-After")).toBe("10");
      expect(est.llamadas.stock).toBe(1);
      est.stock = "ok";
      const b = await leer(await GET(pedir()));
      expect([b.s, b.j.codigo]).toEqual([503, "stock_no_disponible"]);
      expect(est.llamadas.stock).toBe(1); // no recalculó
      desfase = servicio.TTL_FALLA_STOCK_MS + 1;
      const c = await leer(await GET(pedir()));
      expect(c.s).toBe(200);
      expect(est.llamadas.stock).toBe(2);
      expect((c.j.data.lineas as Json[]).find((l) => l.lamina_id === "polos-alfa")?.stock_ini).toBe(500);
    } finally {
      reloj.mockRestore();
    }
  });
  it("contexto nulo o excepción ⇒ también 503 (nunca stock 0)", async () => {
    est.stock = "nulo";
    expect((await leer(await GET(pedir()))).j.codigo).toBe("stock_no_disponible");
    servicio.vaciarCacheCobertura();
    est.stock = "lanza";
    expect((await leer(await GET(pedir()))).j.codigo).toBe("stock_no_disponible");
    expect(est.llamadas.stock).toBe(2);
  });
});

describe("lecturas en vuelo cuando el cálculo sale antes", () => {
  it("si la mesa falla mientras la proyección sigue leyendo (y luego falla), se la espera: ningún rechazo sin manejar", async () => {
    const sueltos: unknown[] = [];
    const oir = (e: unknown) => sueltos.push(e);
    process.on("unhandledRejection", oir);
    let proyeccionTermino = false;
    vi.mocked(proyeccionDeCompras).mockImplementationOnce(async () => {
      await new Promise((r) => setTimeout(r, 30));
      proyeccionTermino = true;
      throw new Error("la proyección se cayó");
    });
    try {
      mesa.vaciarCachesMesa();
      est.fallaValores = true;
      const r = await leer(await GET(pedir()));
      expect(r.s).toBeGreaterThanOrEqual(500);
      expect(proyeccionTermino).toBe(true); // la respuesta salió después de que la lectura en vuelo terminara
      await new Promise((r) => setTimeout(r, 20));
      expect(sueltos).toEqual([]);
      expect(servicio.semaforoCobertura.enCurso).toBe(0);
    } finally {
      process.off("unhandledRejection", oir);
    }
  });
});

describe("semaforoCobertura alrededor del cálculo en frío", () => {
  it("sin cupo, la petición espera en cola; si la cola no la deja entrar, 503 lectura_lenta con Retry-After y no calcula", async () => {
    const liberar = await servicio.semaforoCobertura.adquirir(0);
    expect(liberar).not.toBeNull();
    const pendiente = GET(pedir());
    for (let i = 0; i < 200 && servicio.semaforoCobertura.enCola === 0; i++) await new Promise((r) => setTimeout(r, 1));
    expect(servicio.semaforoCobertura.enCola).toBe(1);
    servicio.semaforoCobertura.reiniciar(); // como si venciera el plazo de la cola
    const r = await leer(await pendiente);
    expect([r.s, r.j.codigo]).toEqual([503, "lectura_lenta"]);
    expect(r.h.get("Retry-After")).not.toBeNull();
    expect(est.llamadas.stock).toBe(0);
    // Con cupo, calcula; y lo que sale de la caché no pide permiso.
    expect((await leer(await GET(pedir()))).s).toBe(200);
    const enCurso = servicio.semaforoCobertura.enCurso;
    const l2 = await servicio.semaforoCobertura.adquirir(0);
    expect((await leer(await GET(pedir()))).s).toBe(200);
    l2?.();
    expect([enCurso, est.llamadas.stock]).toEqual([0, 1]);
  });
});

// ─── Ficha 16c: A-8 y A-20 ───

describe("A-8 · por agrupación de marca en la ruta", () => {
  it("la respuesta trae agrupaciones (del maestro, en orden), reparto_de_grupo y por_agrupacion; el stock y los avisos de la línea no cambian (R-A10)", async () => {
    est.usuario = { id: USUARIOS.admin.id, rol: "admin" };
    const r = await leer(await GET(pedir()));
    expect(r.s).toBe(200);
    const d = r.j.data;
    expect(d.version_metodo).toBe(5); // 08o: sube a 5 (aviso de posibles vencidas partido)
    expect(d.agrupaciones).toEqual([
      { id: "x", nombre: "AG-1", orden: 10, activa: true },
      { id: "y", nombre: "AG-2", orden: 20, activa: true },
    ]);
    expect(Array.isArray(d.reparto_de_grupo)).toBe(true);
    const polos = (d.lineas as Json[]).find((l) => l.lamina_id === "polos-alfa")!;
    expect(polos.stock_ini).toBe(500);
    const partes = polos.por_agrupacion as Json[];
    expect(partes.map((p) => [p[0], p[1]])).toEqual([
      [0, 300],
      [1, 200],
    ]);
    // La venta se reparte 60 / 40 con la proyección del Flujo; la llegada de ene-27 (agrupación x) va a AG-1.
    expect(partes[0][4][5]).toBeCloseTo(0.6 * polos.venta[5], 0);
    expect(partes[0][2]).toEqual([[1, 100]]);
    expect(partes[1][2]).toBeNull();
    for (const l of d.lineas as Json[]) expect((l.avisos as string[]).every((a) => !/agrupaci/.test(a))).toBe(true);
    expect(servicio.claveCobertura.toString()).toMatch(/v: [\w.$]*VERSION_METODO_COBERTURA\b/);
  });

  it("recortarParaRol conserva por_agrupacion, agrupaciones y reparto_de_grupo con la constante en true y en false", async () => {
    est.usuario = { id: USUARIOS.comprador.id, rol: "comprador" };
    const api = (await leer(await GET(pedir()))).j.data as CoberturaApi;
    expect(api.agrupaciones?.length).toBe(2);
    expect(api.lineas.every((l) => Array.isArray(l.por_agrupacion))).toBe(true);
    for (const ve of [true, false]) {
      const x = servicio.recortarParaRol(api, "comprador", ve);
      expect(x.agrupaciones).toEqual(api.agrupaciones);
      expect(x.reparto_de_grupo).toEqual(api.reparto_de_grupo);
      expect(x.lineas.map((l) => l.por_agrupacion)).toEqual(api.lineas.map((l) => l.por_agrupacion));
    }
    // Una línea sin `por_agrupacion` (respuesta de antes) sigue sin él al recortar.
    const vieja = { ...api, lineas: api.lineas.map(({ por_agrupacion, ...l }) => (void por_agrupacion, l)) } as CoberturaApi;
    expect(servicio.recortarParaRol(vieja, "comprador", false).lineas.some((l) => "por_agrupacion" in l)).toBe(false);
  });

  it("si el maestro falla (error o excepción), 200 con «Sin nombre»; ese resultado no se guarda y la petición siguiente vuelve a leer el maestro", async () => {
    for (const modo of ["falla", "lanza"] as const) {
      servicio.vaciarCacheCobertura();
      est.maestro = modo;
      est.lecturasMaestro = 0;
      est.llamadas.stock = 0;
      const a = await leer(await GET(pedir()));
      expect([a.s, modo]).toEqual([200, modo]);
      expect(a.j.data.agrupaciones).toEqual([
        { id: "x", nombre: "Sin nombre", orden: null, activa: true },
        { id: "y", nombre: "Sin nombre", orden: null, activa: true },
      ]);
      expect((a.j.data.lineas as Json[]).find((l) => l.lamina_id === "polos-alfa")?.stock_ini).toBe(500);
      est.maestro = "ok";
      const b = await leer(await GET(pedir()));
      expect(b.j.data.agrupaciones.map((x: Json) => x.nombre)).toEqual(["AG-1", "AG-2"]);
      expect(est.lecturasMaestro).toBe(2);
      expect(est.llamadas.stock).toBe(2);
      // Con el maestro bien, sí se guarda: la tercera sale de la caché.
      await leer(await GET(pedir()));
      expect([est.lecturasMaestro, est.llamadas.stock]).toEqual([2, 2]);
    }
  });

  it("sin proyección del Flujo no se lee el maestro y los tres campos van vacíos (R-A7)", async () => {
    est.viva = null;
    est.enPreparacion = null;
    const r = await leer(await GET(pedir()));
    expect(r.s).toBe(200);
    expect([r.j.data.agrupaciones, r.j.data.reparto_de_grupo]).toEqual([[], []]);
    expect((r.j.data.lineas as Json[]).every((l) => Array.isArray(l.por_agrupacion) && l.por_agrupacion.length === 0)).toBe(true);
    expect(est.lecturasMaestro).toBe(0);
  });
});

describe("A-20 · los cruces no tocan la respuesta ni la entrada", () => {
  it("CoberturaApi no suma campos por los cruces y `cruce` en la consulta da 400 (el selector vive en la URL de la página)", async () => {
    const r = await leer(await GET(pedir()));
    expect(Object.keys(r.j.data).sort()).toEqual(
      [
        "version_metodo",
        "estado",
        "anio",
        "anio_origen",
        "k_prima",
        "meses",
        "cobertura_hasta",
        "parametros",
        "corrida",
        "proyeccion",
        "mis_gm",
        "responsables",
        "infantil",
        "lineas",
        "avisos",
        "calculado_at",
        "agrupaciones",
        "reparto_de_grupo",
      ].sort()
    );
    const c = await leer(await GET(pedir("?cruce=genero")));
    expect(c.s).toBe(400);
    expect(c.j.error).toContain("no recibe parámetros");
  });
});
