import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  ajustesOtraComposicion,
  destinoPropio,
  esDelCatalogo,
  laminasConAprobacionVigente,
  laminasReutilizables,
  notaCatalogo,
  planCatalogo,
  planCatalogoVacio,
  planDeshacer,
  slugLamina,
  tituloDeLinea,
  tituloLibre,
  ventaCatalogo,
  versionesPorLamina,
  type LaminaCatalogo,
  type PlanCatalogo,
} from "@/lib/mesa/laminas";
import { catalogoSchema, laminaPropiaSchema, UMBRAL_LAMINA_PROPIA } from "@/lib/mesa/esquemas";
import { PARAMETROS_MOTOR_DEFECTO } from "@/lib/mesa/motor";
import { ALCANCE, CODIGO_GENERO, G, GEN, lam, laminasPrevias, MUNDO } from "./mesa.catalogo.fixture";

/**
 * E1c · catálogo de láminas desde Vector2, «Deshacer catálogo» y «Darle lámina propia» (ficha «Láminas desde Vector2», §5.1, §5.3, §5.4 R40–R43,
 * R53, R56, R58–R60). Reglas puras con el caso sintético (§6.1) y de punta a punta por las rutas reales con la base falsa de `mesa.qa.mundo.ts`.
 * Cifras inventadas.
 */

const rolActual = vi.hoisted(() => ({ rol: "admin" as "admin" | "planner" }));
vi.mock("@/lib/auth/guard", async () => {
  const { USUARIOS } = await import("./mesa.qa.mundo");
  const pasa = () => {
    const u = USUARIOS[rolActual.rol];
    return { user: { id: u.id }, perfil: { id: u.id, email: u.email, nombre: u.nombre, rol: u.rol, activo: true }, rol: u.rol, response: null };
  };
  return { requireUser: async () => pasa(), requirePlanner: async () => pasa(), requireAdmin: async () => pasa() };
});
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({}) }));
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
vi.mock("@/lib/proyeccion/consultas", async () => {
  const { base } = await import("./mesa.qa.mundo");
  return { listarProyeccionesDb: async () => ({ data: base.proyecciones.map((p) => ({ ...p })), error: null }) };
});
vi.mock("@/lib/seguimiento/consultas", async () => {
  const { ventaSeguimientoFalsa } = await import("./mesa.qa.mundo");
  return { leerVentaSeguimiento: async (_d: unknown, p: Parameters<typeof ventaSeguimientoFalsa>[0]) => ({ data: ventaSeguimientoFalsa(p), error: null }) };
});
vi.mock("@/lib/arbol/consultas", async () => {
  const { GENEROS, MUNDOS, LINEAS, NODOS } = await import("./mesa.qa.mundo");
  return {
    cargarEstadoArbol: async () => ({ estado: { generos: GENEROS, mundos: MUNDOS, lineas: LINEAS, nodos: NODOS.map((n) => ({ id: n.id, genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: n.linea_id, activo: n.activo })), equivalencias: [] }, error: null }),
    leerTodo: async () => ({ data: [], error: null }),
  };
});
vi.mock("@/lib/mesa/consultas", async () => (await import("./mesa.qa.mundo")).consultasFalsas);
vi.mock("@/lib/mesa/servicio-stock", async (original) => ({ ...(await original<object>()), leerContextoStock: async () => ({ data: null, respuesta: null }) }));

const { base, reiniciar, NODOS, GEN_H, T1, USUARIOS } = await import("./mesa.qa.mundo");
const { POST: postCorridas } = await import("@/app/api/mesa/corridas/route");
const { POST: postPrevia } = await import("@/app/api/mesa/catalogo/previsualizar/route");
const { POST: postCatalogo } = await import("@/app/api/mesa/catalogo/route");
const { POST: postDeshacer } = await import("@/app/api/mesa/catalogo/deshacer/route");
const { POST: postPropia } = await import("@/app/api/mesa/laminas/[id]/lamina-propia/route");
const { POST: postAjustes } = await import("@/app/api/mesa/laminas/[id]/ajustes/route");
const { POST: postAprobar } = await import("@/app/api/mesa/laminas/[id]/aprobar/route");
const { GET: getLamina } = await import("@/app/api/mesa/laminas/[id]/route");
const { GET: getMesa } = await import("@/app/api/mesa/route");
const { vaciarCachesMesa } = await import("@/lib/mesa/servicio");
const { conCandadoMesa, siCandadoLibre } = await import("@/lib/mesa/candado");

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- respuestas JSON de la API en la prueba
const pedir = (ruta: string, cuerpo: unknown) => new NextRequest(`http://localhost${ruta}`, { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async (r: Response) => ({ s: r.status, j: (await r.json()) as Json });

// ─── Reglas puras ───

const SIN = new Set<string>();
const plan = (o: Partial<Parameters<typeof planCatalogo>[0]> = {}): PlanCatalogo => {
  const p = laminasPrevias();
  return planCatalogo({ umbral: 500, alcance: ALCANCE, laminas: p.laminas, vinculos: p.vinculos, codigoGenero: CODIGO_GENERO, conVersionesY: SIN, aprobadasY: SIN, conVersiones: SIN, excluir: SIN, ...o });
};
/** Aplica un plan sobre láminas y vínculos en memoria (como `moverGml`). */
function aplicar(p: PlanCatalogo, laminas: LaminaCatalogo[], vinculos: { id: string; lamina_id: string; gml_id: string }[]) {
  for (const o of p.otras_crear) laminas.push(lam(o.id, o.genero_id, null, o.titulo, true));
  for (const x of p.propias) {
    if (!x.reutiliza) laminas.push(lam(x.lamina_id, x.genero_id, x.mundo_id, x.titulo, false, { nota: "Creada desde Vector2 el …" }));
    const i = vinculos.findIndex((v) => v.gml_id === x.gml_id);
    if (i >= 0) vinculos.splice(i, 1);
    vinculos.push({ id: `n-${x.gml_id}`, lamina_id: x.lamina_id, gml_id: x.gml_id });
  }
  for (const x of p.a_otras) vinculos.push({ id: `o-${x.gml_id}`, lamina_id: x.otras_id, gml_id: x.gml_id });
  for (const id of p.otras_vacias) laminas.find((l) => l.id === id)!.activo = false;
}

describe("slugs, títulos y marcas (§2.1, R43)", () => {
  it("forma por grupo, acentos y Ñ, código corto del mundo y nombre si es largo", () => {
    const o = new Set<string>();
    expect(slugLamina({ codigoGenero: "H", mundo: { codigo: "URBANO", nombre: "URBANO" }, linea: { nombre: "POLOS" } }, o)).toEqual({ id: "h-urbano-polos", base: "h-urbano-polos" });
    expect(slugLamina({ codigoGenero: "M", mundo: { codigo: "RI", nombre: "ROPA INTERIOR" }, linea: { nombre: "PIJAMAS" } }, o).id).toBe("m-ri-pijamas");
    expect(slugLamina({ codigoGenero: "NINAS", mundo: { codigo: "URBANO", nombre: "URBANO" }, linea: { nombre: "POLOS" } }, o).id).toBe("i-ninas-urbano-polos");
    expect(slugLamina({ codigoGenero: "H", mundo: { codigo: "ÑANDÚ", nombre: "x" }, linea: { nombre: "Pantalón Niño" } }, o).id).toBe("h-nandu-pantalon-nino");
    expect(slugLamina({ codigoGenero: "H", mundo: { codigo: "MUNDO-MUY-LARGO-X", nombre: "Casual" }, linea: { nombre: "Polos" } }, o).id).toBe("h-casual-polos");
  });
  it("línea muy larga → ≤ 80 y válido; colisión con cualquier lámina (aun inactiva) → -2, -3; determinista", () => {
    const larga = { codigoGenero: "H", mundo: { codigo: "URBANO", nombre: "URBANO" }, linea: { nombre: "LINEA ".repeat(30) } };
    const a = slugLamina(larga, new Set());
    expect(a.id.length).toBeLessThanOrEqual(80);
    expect(a.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    const b = slugLamina(larga, new Set([a.id]));
    expect(b.id.length).toBeLessThanOrEqual(80);
    expect(b.id.endsWith("-2")).toBe(true);
    expect(b.base).toBe(a.id);
    expect(slugLamina({ codigoGenero: "H", mundo: { codigo: "U", nombre: "U" }, linea: { nombre: "POLOS" } }, new Set(["h-u-polos", "h-u-polos-2"])).id).toBe("h-u-polos-3");
    expect(slugLamina(larga, new Set())).toEqual(a);
  });
  it("título en tipo oración (foto de la línea) y « (2)» si choca", () => {
    expect(tituloDeLinea("JEAN DENIM")).toBe("Jean denim");
    expect(tituloDeLinea("ÑAÑO  POLOS")).toBe("Ñaño polos");
    expect(tituloLibre("Polos", new Set(["POLOS"]))).toBe("Polos (2)");
    expect(tituloLibre("Polos", new Set(["POLOS", "POLOS (2)"]))).toBe("Polos (3)");
  });
  it("marca del catálogo (≤ 300) y reconocimiento", () => {
    const n = notaCatalogo({ fecha: "02/12/2026", anio: 2026, umbral: 500, motivo: "crecimiento", venta: 600, kPrima: "11" });
    expect(n.length).toBeLessThanOrEqual(300);
    expect(esDelCatalogo(n)).toBe(true);
    expect(esDelCatalogo("Lámina propia creada por X")).toBe(false);
  });
});

describe("planCatalogo (R-C3, R-C11, R40–R42)", () => {
  it("lámina propia ⇔ Y−1 ≥ umbral o crecimiento marcado; OTROS fuera; el resto a «Otras»; promueve desde una «Otras» sin versiones", () => {
    const p = plan({ excluir: new Set([G.SHORTS.gml_id]) });
    const propias = new Map(p.propias.map((x) => [x.gml_id, x]));
    expect([...propias.keys()].sort()).toEqual([G.POLOS, G.JEANS, G.CASACAS, G.PIJ_RI, G.NINAS_POLOS].map((x) => x.gml_id).sort());
    expect(propias.get(G.POLOS.gml_id)).toMatchObject({ lamina_id: "h-urbano-polos", titulo: "Polos", desde: "sin_lamina", motivo: "anterior" });
    expect(propias.get(G.JEANS.gml_id)).toMatchObject({ lamina_id: "h-urbano-jean-denim", desde: "otras", otras_id: "h-otras", motivo: "anterior" });
    expect(propias.get(G.CASACAS.gml_id)).toMatchObject({ motivo: "crecimiento", lamina_id: "h-retro-casacas" });
    expect(propias.get(G.NINAS_POLOS.gml_id)).toMatchObject({ lamina_id: "i-ninas-urbano-polos", genero_id: GEN.NINAS });
    // Crecimiento: CASACAS premarcada, SHORTS desmarcada (va a «Otras»).
    expect(p.crecimiento.map((c) => [c.gml_id, c.marcado])).toEqual([
      [G.CASACAS.gml_id, true],
      [G.SHORTS.gml_id, false],
    ]);
    expect(p.a_otras.map((x) => x.gml_id).sort()).toEqual([G.SHORTS, G.BERMUDAS, G.PIJ_U, G.NUEVO].map((x) => x.gml_id).sort());
    expect(p.a_otras.find((x) => x.gml_id === G.PIJ_U.gml_id)).toMatchObject({ otras_id: "m-otras", nueva: true });
    expect(p.otras_crear.map((o) => o.id)).toEqual(["m-otras"]);
    expect(p.fuera_de_mesa).toEqual({ gml: 1, venta_anterior: 800 });
    expect(p.grupos.hombre).toMatchObject({ propias_nuevas: 1, promovidas: 1, por_crecimiento: 1, a_otras: 3, ya_en_lamina: 1 });
    expect(p.grupos.infantil.propias_nuevas).toBe(1);
  });
  it("con excluir vacío todo lo que creció tiene lámina propia (R42); 499/499 va a «Otras»", () => {
    const p = plan();
    expect(p.propias.some((x) => x.gml_id === G.SHORTS.gml_id && x.motivo === "crecimiento")).toBe(true);
    expect(p.a_otras.some((x) => x.gml_id === G.BERMUDAS.gml_id)).toBe(true);
  });
  it("R40 idempotente: aplicar y planificar otra vez da un plan vacío; nunca degrada una propia ni renombra", () => {
    const { laminas, vinculos } = laminasPrevias();
    const p1 = planCatalogo({ umbral: 500, alcance: ALCANCE, laminas, vinculos, codigoGenero: CODIGO_GENERO, conVersionesY: SIN, aprobadasY: SIN, conVersiones: SIN, excluir: SIN });
    aplicar(p1, laminas, vinculos);
    const p2 = planCatalogo({ umbral: 500, alcance: ALCANCE, laminas, vinculos, codigoGenero: CODIGO_GENERO, conVersionesY: SIN, aprobadasY: SIN, conVersiones: SIN, excluir: SIN });
    expect(planCatalogoVacio(p2)).toBe(true);
    // Subir el umbral no degrada ninguna propia.
    const p3 = planCatalogo({ umbral: 5000, alcance: ALCANCE, laminas, vinculos, codigoGenero: CODIGO_GENERO, conVersionesY: SIN, aprobadasY: SIN, conVersiones: SIN, excluir: SIN });
    expect(planCatalogoVacio(p3)).toBe(true);
    // R41 cobertura: todo GML del alcance de la mesa en exactamente una lámina activa; OTROS en ninguna.
    const activas = new Set(laminas.filter((l) => l.activo).map((l) => l.id));
    for (const g of ALCANCE) {
      const n = vinculos.filter((v) => v.gml_id === g.gml_id && activas.has(v.lamina_id)).length;
      expect(n, g.nombre).toBe(g.genero_id === GEN.OTROS ? 0 : 1);
    }
  });
  it("R53/R-C3: desde una «Otras» con versiones en Y no se promueve (bloqueado); aprobada en Y → otras_aprobada; aprobada en un año cerrado no bloquea", () => {
    const conV = plan({ conVersionesY: new Set(["h-otras"]) });
    expect(conV.bloqueados).toEqual([expect.objectContaining({ gml_id: G.JEANS.gml_id, motivo: "otras_con_versiones" })]);
    expect(conV.propias.some((x) => x.gml_id === G.JEANS.gml_id)).toBe(false);
    const aprob = plan({ conVersionesY: new Set(["h-otras"]), aprobadasY: new Set(["h-otras"]) });
    expect(aprob.bloqueados.find((x) => x.gml_id === G.JEANS.gml_id)?.motivo).toBe("otras_aprobada");
    // Los GML sin lámina de H no entran a una «Otras» aprobada en Y.
    expect(aprob.a_otras.some((x) => x.otras_id === "h-otras")).toBe(false);
    expect(aprob.bloqueados.some((x) => x.gml_id === G.BERMUDAS.gml_id && x.motivo === "otras_aprobada")).toBe(true);
    const dec = [{ lamina_id: "h-otras", anio: 2025, version: 1, tipo: "aprobacion" }];
    const v = versionesPorLamina(dec, 2026);
    expect(v.aprobadasY.size).toBe(0);
    expect(laminasConAprobacionVigente(dec)).toEqual(new Set(["h-otras"]));
    expect(laminasConAprobacionVigente(dec, 2026)).toEqual(new Set());
    expect(plan({ conVersionesY: v.conVersionesY, aprobadasY: v.aprobadasY, conVersiones: v.conVersiones }).bloqueados).toEqual([]);
  });
  it("R-C4: una «Otras» que queda sin GML se desactiva; R-C12: aviso si pasaría de 200 GML", () => {
    const solo = planCatalogo({
      umbral: 500,
      alcance: [G.POLOS],
      laminas: [lam("h-otras", GEN.H, null, "Otras líneas menores", true)],
      vinculos: [{ lamina_id: "h-otras", gml_id: G.POLOS.gml_id }],
      codigoGenero: CODIGO_GENERO,
      conVersionesY: SIN,
      aprobadasY: SIN,
      conVersiones: SIN,
      excluir: SIN,
    });
    expect(solo.otras_vacias).toEqual(["h-otras"]);
    const muchos = Array.from({ length: 205 }, (_, i) => ({ ...G.CHICO, gml_id: `z${String(i).padStart(3, "0")}` }));
    const g = planCatalogo({ umbral: 500, alcance: muchos, laminas: [], vinculos: [], codigoGenero: CODIGO_GENERO, conVersionesY: SIN, aprobadasY: SIN, conVersiones: SIN, excluir: SIN });
    expect(g.otras_grandes).toEqual([{ id: "h-otras", gml: 205 }]);
  });
  it("R-C5/R-C6: id ya tomado (aun por una inactiva) → -2 en slugs_ajustados; reutiliza por clave natural una lámina vacía sin versiones", () => {
    const p = plan({ laminas: [...laminasPrevias().laminas, lam("h-urbano-polos", GEN.H, MUNDO.U.id, "Polos viejos", false, { activo: false })] });
    expect(p.propias.find((x) => x.gml_id === G.POLOS.gml_id)?.lamina_id).toBe("h-urbano-polos-2");
    expect(p.slugs_ajustados).toEqual([{ gml_id: G.POLOS.gml_id, id: "h-urbano-polos-2", base: "h-urbano-polos" }]);
    const vacia = lam("h-urbano-polos-7", GEN.H, MUNDO.U.id, "Polos", false);
    const q = plan({ laminas: [...laminasPrevias().laminas, vacia] });
    expect(q.propias.find((x) => x.gml_id === G.POLOS.gml_id)).toMatchObject({ lamina_id: "h-urbano-polos-7", reutiliza: true });
    // Con versiones no se reutiliza: título libre « (2)».
    const r = plan({ laminas: [...laminasPrevias().laminas, vacia], conVersiones: new Set([vacia.id]) });
    expect(r.propias.find((x) => x.gml_id === G.POLOS.gml_id)).toMatchObject({ lamina_id: "h-urbano-polos", titulo: "Polos (2)", reutiliza: false });
  });
  it("destinoPropio da el mismo id que el catálogo (R-P1)", () => {
    const p = plan();
    const d = destinoPropio(G.JEANS, "H", { ocupados: new Set(["h-otras"]), titulos: new Set(), reutilizables: new Map() });
    expect(d.lamina_id).toBe(p.propias.find((x) => x.gml_id === G.JEANS.gml_id)?.lamina_id);
  });
  it("venta del catálogo: solo tiendas del motor, Y−1 e Y ene–k'", () => {
    const v = ventaCatalogo(
      [
        { gml_id: "a", tienda_id: "t1", historia: [1, 2, 300, 40] },
        { gml_id: "a", tienda_id: "cd", historia: [1, 2, 999, 999] },
        { gml_id: "a", tienda_id: "t2", historia: [null, null, 200, null] },
      ],
      new Set(["t1", "t2"])
    );
    expect(v.get("a")).toEqual([500, 40]);
  });
  it("umbral: mínimo 100 (400 por debajo) y defecto 500; umbral_otras de adultos = 500", () => {
    expect(UMBRAL_LAMINA_PROPIA).toBe(500);
    expect(catalogoSchema.safeParse({ umbral: 50 }).success).toBe(false);
    expect(catalogoSchema.parse({})).toMatchObject({ umbral: 500, excluir_crecimiento: [] });
    expect(PARAMETROS_MOTOR_DEFECTO.umbral_otras).toEqual({ adultos: 500, infantil: 500 });
    expect(laminaPropiaSchema.safeParse({ anio: 2026, gml_id: "x", version_vista: 0 }).success).toBe(false);
  });
});

describe("planDeshacer (R-C13, R60)", () => {
  const laminas = [
    lam("h-otras", GEN.H, null, "Otras líneas menores", true),
    lam("h-urbano-polos", GEN.H, MUNDO.U.id, "Polos", false, { nota: "Creada desde Vector2 el 02/12/2026: vendió 900 u" }),
    lam("h-urbano-jeans", GEN.H, MUNDO.U.id, "Jeans", false, { nota: "Creada desde Vector2 el 02/12/2026: vendió 700 u" }),
    lam("h-urbano-gorros", GEN.H, MUNDO.U.id, "Gorros", false, { nota: "Lámina propia creada por Planner P. el …" }),
    lam("m-ri-pijamas", GEN.M, MUNDO.RI.id, "Pijamas", false, { nota: "Creada al importar la decisión del prototipo «Pijamas»" }),
    lam("m-u-polos", GEN.M, MUNDO.U.id, "Polos", false, { nota: "Creada desde Vector2 el …" }),
  ];
  const vinculos = [
    { id: "a", lamina_id: "h-urbano-polos", gml_id: "g1" },
    { id: "b", lamina_id: "h-urbano-jeans", gml_id: "g2" },
    { id: "c", lamina_id: "h-urbano-gorros", gml_id: "g3" },
    { id: "d", lamina_id: "m-u-polos", gml_id: "g4" },
  ];
  it("solo propias del catálogo sin versiones; vuelven a la «Otras» del género (se crea si no hay); las del importador y de «Darle lámina propia» no", () => {
    const p = planDeshacer({ laminas, vinculos, codigoGenero: CODIGO_GENERO, conVersiones: new Set(["h-urbano-jeans"]), aprobadasY: SIN });
    expect(p.deshacibles.map((x) => [x.id, x.otras_destino, x.otras_nueva])).toEqual([
      ["h-urbano-polos", "h-otras", false],
      ["m-u-polos", "m-otras", true],
    ]);
    expect(p.no_deshacibles).toEqual([{ id: "h-urbano-jeans", motivo: "con_versiones" }]);
    expect(p.otras_crear.map((o) => o.id)).toEqual(["m-otras"]);
    const pedidas = planDeshacer({ laminas, vinculos, codigoGenero: CODIGO_GENERO, conVersiones: SIN, aprobadasY: new Set(["h-otras"]), pedidas: ["h-urbano-polos", "h-urbano-gorros", "nada"] });
    expect(pedidas.deshacibles).toEqual([]);
    expect(pedidas.no_deshacibles).toEqual([
      { id: "nada", motivo: "no_es_del_catalogo" },
      { id: "h-urbano-gorros", motivo: "no_es_del_catalogo" },
      { id: "h-urbano-polos", motivo: "otras_aprobada" },
    ]);
  });
});

describe("ajustes_otra_composicion (R-P4, R59, puro)", () => {
  const v = (version: number, tipo: string, gml_ids: string[], cierre: Record<string, number> = {}) => ({ version, tipo, gml_ids, tiendas: { cierre, siguiente: {} } });
  it("la última versión con ajustes guardada con otros GML avisa; sin ajustes o con la misma composición, no; la siguiente versión lo quita", () => {
    expect(ajustesOtraComposicion([v(1, "ajustes", ["a", "b"], { t: 5 })], ["a"])).toEqual({ version: 1, antes: 2, ahora: 1 });
    expect(ajustesOtraComposicion([v(1, "ajustes", ["a", "b"])], ["a"])).toBeNull();
    expect(ajustesOtraComposicion([v(1, "ajustes", ["a"], { t: 5 })], ["a"])).toBeNull();
    expect(ajustesOtraComposicion([v(1, "ajustes", ["a", "b"], { t: 5 }), v(2, "ajustes", ["a"], { t: 5 })], ["a"])).toBeNull();
    expect(ajustesOtraComposicion([], ["a"])).toBeNull();
  });
});

// ─── De punta a punta (base falsa) ───

const nodo = (nombre: string) => NODOS.find((n) => n.nombre === nombre)!.id;
const URB_SHORTS = nodo("URBANO · SHORTS");
const URB_POLERAS = nodo("URBANO · POLERAS");
const URB_PIJ = nodo("URBANO · PIJAMAS");
const vinculoDe = (g: string) => base.vinculos.find((v) => v.activo && v.gml_id === g)?.lamina_id ?? null;
const valor = (gml: string, ant: number, act: number) => ({ gml_id: gml, tienda_id: T1, tratamiento: "antigua", temporada: null, cierre: 0, siguiente: 0, historia: [0, 0, ant, act], real_corte: act, mismo_periodo_ant: 0, ritmo: null, ritmo_siguiente: null, venta_soles: null, costo: null, avisos: [] });

/** Corrida vigente (vía Recalcular Claudio) con la venta de prueba de tres GML de «otras-urbano». */
async function prepararMesa() {
  rolActual.rol = "admin";
  // Los GML de prueba arrancan en la «Otras» de H.
  for (const g of [URB_SHORTS, URB_POLERAS, URB_PIJ]) base.vinculos.push({ id: `v-${g}`, lamina_id: "otras-urbano", gml_id: g, rol: "propio", destino_gml_id: null, activo: true });
  const r = await leer(await postCorridas(pedir("/api/mesa/corridas", { anio: 2026 })));
  expect(r.s).toBe(201);
  const vig = base.corridas.find((c) => c.origen === "motor")!;
  base.valoresMotor.get(vig.id)!.push(valor(URB_SHORTS, 900, 100), valor(URB_POLERAS, 100, 600), valor(URB_PIJ, 50, 20));
  vaciarCachesMesa();
}

beforeEach(() => {
  reiniciar("mesa");
  vaciarCachesMesa();
  rolActual.rol = "admin";
});

describe("rutas del catálogo", () => {
  it("sin corrida vigente → 409 sin_corrida", async () => {
    const r = await leer(await postPrevia(pedir("/api/mesa/catalogo/previsualizar", { anio: 2026 })));
    expect([r.s, r.j.codigo]).toEqual([409, "sin_corrida"]);
  });
  it("vista previa → crear (201) → repetir (200 repetida); huella vieja → 409 vista_previa_distinta; deshacer vuelve a «Otras»", async () => {
    await prepararMesa();
    const v = await leer(await postPrevia(pedir("/api/mesa/catalogo/previsualizar", { anio: 2026 })));
    expect(v.s).toBe(200);
    const ids = v.j.data.propias.map((p: Json) => [p.gml_id, p.id, p.motivo]);
    expect(ids).toEqual(expect.arrayContaining([[URB_SHORTS, "h-urbano-shorts", "anterior"], [URB_POLERAS, "h-urbano-poleras", "crecimiento"]]));
    expect(base.llamadas.some((l) => l.startsWith("crearLaminas"))).toBe(false);
    const malo = await leer(await postCatalogo(pedir("/api/mesa/catalogo", { anio: 2026, huella_previa: "0".repeat(64), confirmo: true })));
    expect([malo.s, malo.j.codigo]).toEqual([409, "vista_previa_distinta"]);
    const c = await leer(await postCatalogo(pedir("/api/mesa/catalogo", { anio: 2026, huella_previa: v.j.data.huella_previa, confirmo: true })));
    expect(c.s).toBe(201);
    expect(vinculoDe(URB_SHORTS)).toBe("h-urbano-shorts");
    expect(vinculoDe(URB_POLERAS)).toBe("h-urbano-poleras");
    expect(vinculoDe(URB_PIJ)).toBe("otras-urbano");
    expect(base.laminas.find((l) => l.id === "h-urbano-shorts")).toMatchObject({ titulo: "Shorts", origen: "mesa", activo: true, es_otras: false });
    expect(base.laminas.find((l) => l.id === "otras-urbano")!.version_composicion).toBe(2);
    const v2 = await leer(await postPrevia(pedir("/api/mesa/catalogo/previsualizar", { anio: 2026 })));
    expect(v2.j.data.repetida).toBe(true);
    const rep = await leer(await postCatalogo(pedir("/api/mesa/catalogo", { anio: 2026, huella_previa: v2.j.data.huella_previa, confirmo: true })));
    expect([rep.s, rep.j.data.repetida]).toEqual([200, true]);

    const d = await leer(await postDeshacer(pedir("/api/mesa/catalogo/deshacer", { anio: 2026, simular: true })));
    expect(d.j.data.deshacibles.map((x: Json) => x.id)).toEqual(expect.arrayContaining(["h-urbano-poleras", "h-urbano-shorts"]));
    const sin = await leer(await postDeshacer(pedir("/api/mesa/catalogo/deshacer", { anio: 2026, simular: false })));
    expect(sin.j.codigo).toBe("vista_previa_distinta");
    const hecho = await leer(await postDeshacer(pedir("/api/mesa/catalogo/deshacer", { anio: 2026, simular: false, huella_previa: d.j.data.huella_previa })));
    expect([hecho.s, hecho.j.data.deshechas]).toEqual([201, d.j.data.deshacibles.length]);
    expect(vinculoDe(URB_SHORTS)).toBe("otras-urbano");
    expect(base.laminas.find((l) => l.id === "h-urbano-shorts")!.activo).toBe(false);
    const otra = await leer(await postDeshacer(pedir("/api/mesa/catalogo/deshacer", { anio: 2026, simular: false, huella_previa: d.j.data.huella_previa })));
    expect([otra.s, otra.j.data.repetida]).toEqual([200, true]);
  });
  it("R58: con el candado tomado, catálogo y deshacer → 409 calculo_en_curso", async () => {
    await prepararMesa();
    await conCandadoMesa(2026, async () => {
      const a = await leer(await postPrevia(pedir("/api/mesa/catalogo/previsualizar", { anio: 2026 })));
      const b = await leer(await postCatalogo(pedir("/api/mesa/catalogo", { anio: 2026, huella_previa: "0".repeat(64), confirmo: true })));
      const c = await leer(await postDeshacer(pedir("/api/mesa/catalogo/deshacer", { anio: 2026, simular: false, huella_previa: "0".repeat(64) })));
      expect([a.j.codigo, b.j.codigo, c.j.codigo]).toEqual(["calculo_en_curso", "calculo_en_curso", "calculo_en_curso"]);
      expect(await siCandadoLibre(2026, async () => "corrió")).toBeNull();
      return { data: null, respuesta: null };
    });
  });
});

describe("«Darle lámina propia» (R56, R58)", () => {
  const propia = (cuerpo: Json, id = "otras-urbano") => postPropia(pedir(`/api/mesa/laminas/${id}/lamina-propia`, cuerpo), { params: Promise.resolve({ id }) });
  it("crea la lámina con el id del catálogo, la «Otras» ya no lo tiene; repetir da ya_tenia sin escribir; el planner también puede", async () => {
    await prepararMesa();
    rolActual.rol = "planner";
    const r = await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }));
    expect(r.s).toBe(201);
    expect(r.j.data).toMatchObject({ ya_tenia: false, otras_desactivada: false, lamina: { id: "h-urbano-pijamas", es_otras: false } });
    expect(vinculoDe(URB_PIJ)).toBe("h-urbano-pijamas");
    expect(base.laminas.find((l) => l.id === "h-urbano-pijamas")!.nota).toContain(USUARIOS.planner.nombre);
    const n = base.llamadas.length;
    const otra = await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }));
    expect([otra.s, otra.j.data.ya_tenia]).toEqual([200, true]);
    expect(base.llamadas.slice(n).some((l) => /crearLaminas|insertarVinculos|desactivar/.test(l))).toBe(false);
  });
  it("aprobada en Y → otras_aprobada; con versiones sin confirmar → ajustes_sin_confirmar; versión vieja → lamina_cambio; aprobación de un año cerrado no bloquea", async () => {
    await prepararMesa();
    const vig = base.corridas.find((c) => c.origen === "motor")!;
    const dec = (anio: number, version: number, tipo: string) => ({ id: `d-${anio}-${version}`, lamina_id: "otras-urbano", anio, version, tipo, origen: "mesa", corrida_id: vig.id, gml_ids: [], tiendas: { cierre: {}, siguiente: {} }, mix: {}, eqmix: {}, created_at: "2026-11-01T00:00:00Z" });
    base.decisiones.push(dec(2025, 1, "aprobacion"));
    base.decisiones.push(dec(2026, 1, "aprobacion"));
    expect((await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 1 }))).j.codigo).toBe("otras_aprobada");
    base.decisiones = base.decisiones.filter((d) => d.anio !== 2026);
    base.decisiones.push(dec(2026, 1, "ajustes"));
    expect((await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }))).j.codigo).toBe("lamina_cambio");
    expect((await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 1 }))).j.codigo).toBe("ajustes_sin_confirmar");
    expect(vinculoDe(URB_PIJ)).toBe("otras-urbano");
    const ok = await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 1, confirmo_ajustes: true }));
    expect(ok.s).toBe(201);
  });
  it("no es «Otras» → no_es_otras; GML que no está → gml_no_esta; lámina inexistente → 404", async () => {
    await prepararMesa();
    expect((await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }, "polos-alfa"))).j.codigo).toBe("no_es_otras");
    // Un GML de una propia de varios GML (jeans-bermudas) no está en esta «Otras»; uno de una propia de un GML ya «tiene» lámina propia.
    expect((await leer(await propia({ anio: 2026, gml_id: nodo("URBANO · JEANS"), version_vista: 0 }))).j.codigo).toBe("gml_no_esta");
    expect((await leer(await propia({ anio: 2026, gml_id: nodo("FEMENINO · BLUSAS"), version_vista: 0 }))).j.data).toMatchObject({ ya_tenia: true, lamina: { id: "blusas" } });
    expect((await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }, "no-existe"))).s).toBe(404);
  });
  it("si falla el insert, el vínculo original queda reactivado (compensación) y responde conflicto_reintentar", async () => {
    await prepararMesa();
    base.fallarInsertarVinculo = true;
    const r = await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }));
    expect([r.s, r.j.codigo]).toEqual([409, "conflicto_reintentar"]);
    expect(vinculoDe(URB_PIJ)).toBe("otras-urbano");
    // La lámina vacía queda reutilizable: repetir lo completa con el mismo id.
    base.fallarInsertarVinculo = false;
    const ok = await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }));
    expect([ok.s, ok.j.data.lamina.id]).toEqual([201, "h-urbano-pijamas"]);
  });
  it("el único GML de una «Otras» → la «Otras» se desactiva; repetir (doble clic, red) da 200 ya_tenia, no 404, sin escribir (R-P5)", async () => {
    await prepararMesa();
    base.vinculos = base.vinculos.filter((v) => !(v.lamina_id === "otras-urbano" && v.gml_id !== URB_PIJ));
    const r = await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }));
    expect(r.j.data).toMatchObject({ otras: null, otras_desactivada: true });
    expect(base.laminas.find((l) => l.id === "otras-urbano")!.activo).toBe(false);
    const n = base.llamadas.length;
    const otra = await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }));
    expect([otra.s, otra.j.data?.ya_tenia, otra.j.data?.lamina?.id, otra.j.data?.otras_desactivada]).toEqual([200, true, "h-urbano-pijamas", true]);
    expect(base.llamadas.slice(n).some((l) => /crearLaminas|insertarVinculos|desactivar|actualizarLamina/.test(l))).toBe(false);
  });
  it("la rama ya_tenia exige que [id] sea una «Otras»: con una lámina propia responde no_es_otras (seguridad E1c)", async () => {
    await prepararMesa();
    expect((await leer(await propia({ anio: 2026, gml_id: nodo("FEMENINO · BLUSAS"), version_vista: 0 }, "polos-alfa"))).j.codigo).toBe("no_es_otras");
  });
  it("reutilizar una lámina vacía que creó el catálogo (corte) le reescribe la nota: «Deshacer catálogo» ya no la toca (R56, R60)", async () => {
    await prepararMesa();
    base.laminas.push({ id: "h-urbano-pijamas", genero_id: GEN_H, mundo_id: NODOS.find((x) => x.id === URB_PIJ)!.mundo_id, titulo: "Pijamas", es_otras: false, nota: "Creada desde Vector2 el 01/11/2026: …", luis_grupo: null, orden: null, origen: "mesa", dividida_de: null, version_composicion: 1, activo: true });
    const r = await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }));
    expect([r.s, r.j.data.lamina.id]).toEqual([201, "h-urbano-pijamas"]);
    expect(esDelCatalogo(base.laminas.find((l) => l.id === "h-urbano-pijamas")!.nota)).toBe(false);
    const d = await leer(await postDeshacer(pedir("/api/mesa/catalogo/deshacer", { anio: 2026, simular: true })));
    expect(d.j.data.deshacibles.map((x: Json) => x.id)).not.toContain("h-urbano-pijamas");
  });
  it("R58: con el candado tomado, «Darle lámina propia» y guardar ajustes de una «Otras» → 409 calculo_en_curso", async () => {
    await prepararMesa();
    const vig = base.corridas.find((c) => c.origen === "motor")!;
    await conCandadoMesa(2026, async () => {
      expect((await leer(await propia({ anio: 2026, gml_id: URB_PIJ, version_vista: 0 }))).j.codigo).toBe("calculo_en_curso");
      const aj = await postAjustes(
        pedir("/api/mesa/laminas/otras-urbano/ajustes", { anio: 2026, version_vista: 0, corrida_id: vig.id, proyeccion_id: null, tiendas: { cierre: {}, siguiente: {} }, mix: {}, nota: null }),
        { params: Promise.resolve({ id: "otras-urbano" }) }
      );
      expect((await leer(aj)).j.codigo).toBe("calculo_en_curso");
      return { data: null, respuesta: null };
    });
    expect(GEN_H).toBeTruthy();
  });
});

// ─── QA y seguridad E1c: aprobar una «Otras», desglose, búsqueda y menores del plan ───

const ctxId = (id: string) => ({ params: Promise.resolve({ id }) });
const visto = (d: Json) => ({
  cierre: { claudio: d.cierre.claudio, vector2: d.cierre.vector2, luis: d.cierre.luis },
  siguiente: { claudio: d.siguiente.claudio, vector2: d.siguiente.vector2, luis: d.siguiente.luis },
  aperturas: Object.fromEntries((d.aperturas as Json[]).map((a) => [a.tienda_id, a.vector2])),
});
const cuerpoAprobar = (d: Json, extra: Json = {}) => ({
  anio: 2026,
  version_vista: d.version,
  corrida_id: d.corrida_guardado?.id ?? d.corrida.id,
  proyeccion_id: d.proyeccion?.id ?? null,
  tiendas: { cierre: {}, siguiente: {} },
  mix: {},
  cierre: { fuente: "claudio", valor_manual: null },
  siguiente: { fuente: "claudio", valor_manual: null },
  visto: visto(d),
  nota: null,
  ...extra,
});
const detalle = async (id: string) => leer(await getLamina(new NextRequest(`http://localhost/api/mesa/laminas/${id}?anio=2026`), ctxId(id)));

describe("aprobar una «Otras» (R58, R59) por la ruta", () => {
  /** La «Otras» con ajustes guardados con otra composición (antes tenía solo G5; ahora tiene G5 y los tres GML de prueba). */
  async function otrasConAjustesViejos() {
    await prepararMesa();
    const vig = base.corridas.find((c) => c.origen === "motor")!;
    base.decisiones.push({ id: "d-aj", lamina_id: "otras-urbano", anio: 2026, version: 1, tipo: "ajustes", origen: "mesa", corrida_id: vig.id, proyeccion_id: null, gml_ids: [NODOS[1].id], tiendas: { cierre: {}, siguiente: { [T1]: 10 } }, mix: {}, eqmix: {}, d_cierre: null, d_siguiente: null, nota: null, perfil_id: USUARIOS.admin.id, usuario_nombre: USUARIOS.admin.nombre, rol: "admin", fecha_origen: null, created_at: "2026-11-01T00:00:00Z" });
    vaciarCachesMesa();
    const d = await detalle("otras-urbano");
    expect(d.s).toBe(200);
    expect(d.j.data.avisos.map((a: Json) => a.codigo)).toContain("ajustes_otra_composicion");
    const data = d.j.data as Json;
    // La apertura sin Vector2 necesita su cifra (I7): va como ajuste de `Y+1`.
    data.tiendasAprobar = { cierre: {}, siguiente: { ...data.decision.tiendas.siguiente, ...Object.fromEntries((data.aperturas as Json[]).map((a) => [a.tienda_id, 50])) } };
    return data;
  }
  it("R59: con ajustes_otra_composicion, aprobar sin confirmo_composicion → 409 composicion_sin_confirmar y no escribe", async () => {
    const d = await otrasConAjustesViejos();
    const n = base.decisiones.length;
    const r = await leer(await postAprobar(pedir("/api/mesa/laminas/otras-urbano/aprobar", cuerpoAprobar(d, { tiendas: d.tiendasAprobar })), ctxId("otras-urbano")));
    expect([r.s, r.j.codigo]).toEqual([409, "composicion_sin_confirmar"]);
    expect(base.decisiones.length).toBe(n);
  });
  it("R58: con el candado tomado, aprobar una «Otras» (confirmando la composición) → 409 calculo_en_curso", async () => {
    const d = await otrasConAjustesViejos();
    await conCandadoMesa(2026, async () => {
      const r = await leer(await postAprobar(pedir("/api/mesa/laminas/otras-urbano/aprobar", cuerpoAprobar(d, { tiendas: d.tiendasAprobar, confirmo_composicion: true })), ctxId("otras-urbano")));
      expect([r.s, r.j.codigo]).toEqual([409, "calculo_en_curso"]);
      return { data: null, respuesta: null };
    });
  });
});

describe("desglose por GML y búsqueda (R54, R55)", () => {
  it("R55: el desglose de una «Otras» trae venta de la historia de la corrida (la del catálogo), Claudio, parte e Y+1 u que suman el total; orden por venta Y−1", async () => {
    await prepararMesa();
    const d = (await detalle("otras-urbano")).j.data as Json;
    const filas = d.desglose_gml as Json[];
    expect(filas.map((f) => f.gml_id).sort()).toEqual([...d.gml.map((g: Json) => g.id)].sort());
    const shorts = filas.find((f) => f.gml_id === URB_SHORTS)!;
    // Venta de la historia de la corrida en las tiendas del motor (lo mismo que mira el catálogo), no la de venta por agrupación.
    expect(shorts.venta).toEqual([900, 100]);
    expect(filas.find((f) => f.gml_id === URB_POLERAS)!.venta).toEqual([100, 600]);
    expect(filas[0].gml_id).toBe(URB_SHORTS);
    for (let i = 1; i < filas.length; i++) expect((filas[i - 1].venta[0] ?? -1) >= (filas[i].venta[0] ?? -1)).toBe(true);
    const total = d.total_vigente_siguiente.valor - (d.aperturas as Json[]).reduce((s: number, a: Json) => s + (a.final ?? a.claudio ?? 0), 0);
    expect(filas.reduce((s, f) => s + f.unidades_siguiente, 0)).toBe(Math.max(0, total));
    expect(filas.reduce((s, f) => s + f.parte, 0)).toBeCloseTo(1, 4);
    expect(filas.every((f) => f.parte_origen === "vivo")).toBe(true);
    // El id propuesto es el del catálogo (slugLamina), y la acción se puede.
    expect(filas.find((f) => f.gml_id === URB_PIJ)!.lamina_propia).toEqual({ puede: true, id_propuesto: "h-urbano-pijamas", motivo: null, titulo: "Pijamas", mundo: "URBANO" });
  });
  it("una propia de un solo GML no trae desglose", async () => {
    await prepararMesa();
    expect((await detalle("polos-alfa")).j.data.desglose_gml).toBeNull();
  });
  it("R54: buscar por la línea de un GML (sin tildes ni mayúsculas) devuelve la «Otras» con ese GML en gml_coincidentes y su id propuesto", async () => {
    await prepararMesa();
    const r = await leer(await getMesa(new NextRequest("http://localhost/api/mesa?anio=2026&grupo=hombre&q=pijamás")));
    expect(r.s).toBe(200);
    const o = (r.j.data.laminas as Json[]).find((l) => l.id === "otras-urbano")!;
    expect(o.gml_coincidentes.map((g: Json) => g.gml_id)).toEqual([URB_PIJ]);
    expect(o.gml_coincidentes[0].lamina_propia).toMatchObject({ puede: true, id_propuesto: "h-urbano-pijamas" });
    expect(o.incompleta).toBe(false);
  });
});

describe("menores de QA E1c sobre el plan", () => {
  it("otras_vacias incluye toda «Otras» activa sin GML ni versiones en Y (corte entre sacar los GML y desactivarla, R41)", () => {
    const p = laminasPrevias();
    const vacia = lam("m-otras", GEN.M, null, "Otras líneas menores", true);
    const r = planCatalogo({ umbral: 500, alcance: [], laminas: [...p.laminas, vacia], vinculos: p.vinculos, codigoGenero: CODIGO_GENERO, conVersionesY: SIN, aprobadasY: SIN, conVersiones: SIN, excluir: SIN });
    expect(r.otras_vacias).toContain("m-otras");
    expect(planCatalogoVacio(r)).toBe(false);
    const conV = planCatalogo({ umbral: 500, alcance: [], laminas: [...p.laminas, vacia], vinculos: p.vinculos, codigoGenero: CODIGO_GENERO, conVersionesY: new Set(["m-otras"]), aprobadasY: SIN, conVersiones: SIN, excluir: SIN });
    expect(conV.otras_vacias).not.toContain("m-otras");
  });
  it("reutiliza por clave natural una lámina vacía cuyo título llevó « (2)»", () => {
    const l = lam("h-urbano-polos-2", GEN.H, MUNDO.U.id, "Polos (2)", false);
    const m = laminasReutilizables([l], new Set(), new Set());
    const d = destinoPropio({ genero_id: GEN.H, mundo_id: MUNDO.U.id, mundo: { codigo: "URBANO", nombre: "Urbano" }, linea: { nombre: "POLOS" } }, "H", { ocupados: new Set(["h-urbano-polos-2"]), titulos: new Set(), reutilizables: m });
    expect(d).toMatchObject({ lamina_id: "h-urbano-polos-2", reutiliza: true });
  });
  it("un título activo con «|» no se trunca al buscar choques", () => {
    const ocupada = lam("x", GEN.H, MUNDO.U.id, "A|B", false);
    const d = destinoPropio({ genero_id: GEN.H, mundo_id: MUNDO.U.id, mundo: { codigo: "URBANO", nombre: "Urbano" }, linea: { nombre: "A|B" } }, "H", { ocupados: new Set(["x"]), titulos: new Set([`${GEN.H}|${MUNDO.U.id}|${"A|B".toLocaleUpperCase("es")}`]), reutilizables: new Map() });
    expect(ocupada.titulo).toBe("A|B");
    expect(d.titulo).toBe("A|b (2)");
  });
  it("la nota de una lámina por crecimiento dice el mes legible", () => {
    expect(notaCatalogo({ fecha: "02/12/2026", anio: 2026, umbral: 500, motivo: "crecimiento", venta: 600, kPrima: "ago" })).toContain("ene–ago");
  });
});
