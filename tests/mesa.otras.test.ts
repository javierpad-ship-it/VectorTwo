import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { idOtras, planOtras, slugCodigo, ventaDeCubetas, ventaDeValores } from "@/lib/mesa/laminas";

/**
 * Regla de Javier (2026-12-02): TODO GML tiene que pertenecer a una lámina. Los GML del alcance (venta de tiendas en Y−1 o Y, o filas en la
 * proyección en trabajo del año) sin lámina van a la «Otras líneas menores» de su género, que se crea si no existe. Reglas puras (`planOtras`) y de
 * punta a punta por las rutas reales con la base falsa de `mesa.qa.mundo.ts` (mismos mocks que `mesa.qa.test.ts`): auto-agregar al leer las
 * opciones y al recalcular Claudio, importar (vista previa e importación) e idempotencia. Cifras inventadas.
 */

const rolActual = vi.hoisted(() => ({ rol: "planner" as "admin" | "planner" }));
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
// Stock y llegadas (E1b) tienen sus propias pruebas (`mesa.stock.test.ts`, `mesa.stock-servicio.test.ts`): aquí, sin contexto (campos nulos).
vi.mock("@/lib/mesa/servicio-stock", async (original) => ({ ...(await original<object>()), leerContextoStock: async () => ({ data: null, respuesta: null }) }));


const { base, reiniciar, NODOS, GEN_H, GEN_M, G5, GA, GB, T1 } = await import("./mesa.qa.mundo");
const { GET: getOpciones } = await import("@/app/api/mesa/opciones/route");
const { POST: postCorridas } = await import("@/app/api/mesa/corridas/route");
const { POST: postPrevisualizar } = await import("@/app/api/mesa/importar/previsualizar/route");
const { POST: postImportar } = await import("@/app/api/mesa/importar/route");
const { vaciarCachesMesa } = await import("@/lib/mesa/servicio");

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- respuestas JSON de la API en la prueba
const pedir = (ruta: string, cuerpo?: unknown) =>
  new NextRequest(`http://localhost${ruta}`, cuerpo === undefined ? { method: "GET" } : { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async (r: Response) => ({ s: r.status, j: (await r.json()) as Json });
const opciones = async () => leer(await getOpciones(pedir("/api/mesa/opciones")));
const recalcular = async () => leer(await postCorridas(pedir("/api/mesa/corridas", { anio: 2026 })));

const nodo = (nombre: string) => NODOS.find((n) => n.nombre === nombre)!.id;
const CAS_POLERAS = nodo("CASUAL · POLERAS");
const URB_SHORTS = nodo("URBANO · SHORTS");
const vinculoDe = (g: string) => base.vinculos.find((v) => v.activo && v.gml_id === g)?.lamina_id ?? null;
/** Un valor de la corrida de referencia para un GML (historia = [Y−3, Y−2, Y−1, Y]). */
const valor = (gml: string, ant: number, act: number) => ({ gml_id: gml, tienda_id: T1, cierre: 0, siguiente: 0, historia: [0, 0, ant, act], avisos: [], ritmo: null, base: null });

beforeEach(() => {
  reiniciar("mesa");
  vaciarCachesMesa();
  rolActual.rol = "planner";
});

describe("planOtras (puro)", () => {
  const cod = new Map([
    ["gh", "H"],
    ["gm", "M"],
    ["gx", "OTROS"],
  ]);
  const lam = (id: string, genero_id: string, es_otras: boolean, activo = true) => ({ id, genero_id, es_otras, activo });
  it("a la «Otras» activa del género; si no hay, se crea {genero}-otras; OTROS no entra; con lámina no se toca", () => {
    const p = planOtras({
      alcance: [
        { gml_id: "b", genero_id: "gh", venta: 10 },
        { gml_id: "a", genero_id: "gm", venta: 5 },
        { gml_id: "c", genero_id: "gx", venta: 7 },
        { gml_id: "d", genero_id: "gh", venta: 0 },
      ],
      conLamina: new Set(["d"]),
      laminas: [lam("h-otras-viejas", "gh", true), lam("m-otras", "gm", false, false)],
      codigoGenero: cod,
      bloqueadas: new Set(),
    });
    expect(p.crear).toEqual([{ id: "m-otras-2", genero_id: "gm", titulo: "Otras líneas menores" }]);
    expect(p.agregar).toEqual([
      { gml_id: "a", lamina_id: "m-otras-2", venta: 5 },
      { gml_id: "b", lamina_id: "h-otras-viejas", venta: 10 },
    ]);
    expect(p.bloqueados).toEqual([]);
  });
  it("una «Otras» con aprobación vigente no recibe GML (quedaría desactualizada): van a bloqueados", () => {
    const p = planOtras({ alcance: [{ gml_id: "b", genero_id: "gh", venta: 10 }], conLamina: new Set(), laminas: [lam("h-otras", "gh", true)], codigoGenero: cod, bloqueadas: new Set(["h-otras"]) });
    expect([p.agregar, p.bloqueados]).toEqual([[], [{ gml_id: "b", lamina_id: "h-otras", venta: 10 }]]);
  });
  it("slugs e ids; venta de los valores (Y−1, Y) y de las cubetas del motor (y25, A)", () => {
    expect(slugCodigo("NIÑAS")).toBe("ninas");
    expect(idOtras("H", new Set(["h-otras", "h-otras-2"]))).toBe("h-otras-3");
    expect([...ventaDeValores([{ gml_id: "g", historia: [9, 9, 0, 0] }, { gml_id: "k", historia: [0, 0, 5, -5] }])]).toEqual([["k", 0]]);
    expect([...ventaDeCubetas(new Map<string, Map<string, { u: Record<string, number> }>>([["g", new Map([["t", { u: { y24: 9 } }]])], ["k", new Map([["t", { u: { y25: 3, A: 4 } }]])]]))]).toEqual([["k", 7]]);
  });
});

describe("auto-agregar después de importar (opciones y recalcular Claudio)", () => {
  it("un GML con venta nueva sin lámina se agrega solo a la «Otras» de su género, con aviso en la barra; la segunda lectura no escribe nada", async () => {
    expect((await recalcular()).s).toBe(201);
    const ref = base.corridas.find((c) => c.origen === "motor")!;
    base.valoresMotor.get(ref.id)!.push(valor(CAS_POLERAS, 40, 25));
    vaciarCachesMesa();
    const o = await opciones();
    expect(o.s).toBe(200);
    expect(vinculoDe(CAS_POLERAS)).toBe("otras-urbano");
    expect(o.j.data.avisos).toEqual(expect.arrayContaining([expect.objectContaining({ codigo: "gml_agregados_a_otras", texto: "1 GML nuevo agregado a Otras líneas menores." })]));
    expect(o.j.data.gml_sin_lamina).toEqual([]);
    expect((o.j.data.avisos as Json[]).some((a) => a.codigo === "gml_sin_lamina")).toBe(false);
    // Idempotencia: otra lectura no agrega nada ni repite el aviso.
    const vinculos = base.vinculos.length;
    const o2 = await opciones();
    expect(base.vinculos.length).toBe(vinculos);
    expect((o2.j.data.avisos as Json[]).some((a) => a.codigo === "gml_agregados_a_otras")).toBe(false);
  });

  it("recalcular Claudio: los GML de la proyección en trabajo sin lámina van a su «Otras»; sin «Otras» del género se crea; repetir no crea nada", async () => {
    const BLUSA_NUEVA = NODOS.find((n) => n.genero_id === GEN_M)!.id;
    base.vinculos = base.vinculos.filter((v) => v.gml_id !== BLUSA_NUEVA);
    base.gmlProyeccion = [URB_SHORTS, BLUSA_NUEVA];
    const r = await recalcular();
    expect(r.s).toBe(201);
    expect(r.j.data.gml_a_otras).toEqual({ agregados: 2, sin_lamina: 0 });
    expect(vinculoDe(URB_SHORTS)).toBe("otras-urbano");
    expect(vinculoDe(BLUSA_NUEVA)).toBe("m-otras");
    expect(base.laminas.find((l) => l.id === "m-otras")).toMatchObject({ genero_id: GEN_M, mundo_id: null, es_otras: true, titulo: "Otras líneas menores", origen: "mesa" });
    expect(base.decisiones.filter((d) => d.lamina_id === "m-otras")).toEqual([]);
    const laminas = base.laminas.length;
    const vinculos = base.vinculos.length;
    const r2 = await recalcular();
    expect(r2.j.data.gml_a_otras).toEqual({ agregados: 0, sin_lamina: 0 });
    expect([base.laminas.length, base.vinculos.length]).toEqual([laminas, vinculos]);
  });

  it("una «Otras» aprobada no recibe el GML: queda sin lámina y la barra lo avisa como error", async () => {
    expect((await recalcular()).s).toBe(201);
    const ref = base.corridas.find((c) => c.origen === "motor")!;
    base.decisiones.push({ id: "ap-otras", lamina_id: "otras-urbano", anio: 2026, version: 1, tipo: "aprobacion", origen: "mesa", corrida_id: ref.id, proyeccion_id: null, gml_ids: [G5], tiendas: {}, mix: {}, eqmix: {}, perfil_id: null, usuario_nombre: "Admin A.", rol: "admin", created_at: "2026-12-01T10:00:00Z", fecha_origen: null });
    base.valoresMotor.get(ref.id)!.push(valor(CAS_POLERAS, 40, 25));
    vaciarCachesMesa();
    const o = await opciones();
    expect(vinculoDe(CAS_POLERAS)).toBeNull();
    expect(o.j.data.gml_sin_lamina).toEqual([expect.objectContaining({ gml_id: CAS_POLERAS, venta: 65 })]);
    expect(o.j.data.avisos).toEqual(expect.arrayContaining([expect.objectContaining({ codigo: "gml_sin_lamina", texto: expect.stringMatching(/^1 GML con venta no están en ninguna lámina y no deberían/) })]));
  });
});

describe("importar el prototipo", () => {
  const lam = { id: "polos-x", gen: "HOMBRE", title: "Polos X", mundo: "HOMBRE · URBANO", gmls: ["URBANO · POLOS"], note: null, luis: null, v2: { d26: 0, d27: 0, d512: 0, q26: 0 }, st: {}, ag: {}, eq: null };
  const cuerpo = (extra: Json = {}) => ({ archivo: { nombre: "datos.json", huella: "a".repeat(64) }, meta: { corte: "2026-11-30", stores: [] }, laminas: [lam], decisiones: [], usuarios: [], mundo_vacio_id: null, mal_clasificados: [], ...extra });

  it("vista previa: los GML del alcance que no quedan en ninguna lámina del archivo van a su «Otras» (tarjeta con su venta); importar los agrega; repetir no crea nada", async () => {
    reiniciar("importar");
    rolActual.rol = "admin";
    // Sin láminas en la base: el archivo trae solo G1 (polos-x); GA y GB tienen filas en la proyección en trabajo y no están en el archivo.
    const vp = await leer(await postPrevisualizar(pedir("/api/mesa/importar/previsualizar", cuerpo({ simular: true }))));
    expect(vp.s).toBe(200);
    const card = vp.j.data.gml_a_otras;
    expect(card.otras_nuevas).toEqual(["h-otras"]);
    expect((card.agregar as Json[]).map((g) => [g.nombre, g.lamina_id])).toEqual(
      expect.arrayContaining([
        ["URBANO · JEANS", "h-otras"],
        ["URBANO · BERMUDAS", "h-otras"],
      ])
    );
    expect((card.agregar as Json[]).some((g) => g.nombre === "URBANO · POLOS")).toBe(false);
    expect(base.laminas).toEqual([]);

    const imp = await leer(await postImportar(pedir("/api/mesa/importar", cuerpo({ simular: false, huella_previa: vp.j.data.huella_previa }))));
    expect(imp.s).toBe(201);
    expect(imp.j.data.conteos).toMatchObject({ otras_creadas: 1, gml_a_otras: card.agregar.length });
    expect(base.laminas.map((l) => l.id).sort()).toEqual(["h-otras", "polos-x"]);
    expect(base.laminas.find((l) => l.id === "h-otras")).toMatchObject({ genero_id: GEN_H, es_otras: true, mundo_id: null });

    // Repetir: la vista previa ya no lista nada y la importación no crea nada.
    const vp2 = await leer(await postPrevisualizar(pedir("/api/mesa/importar/previsualizar", cuerpo({ simular: true }))));
    expect(vp2.j.data.gml_a_otras).toEqual({ agregar: [], bloqueados: [], otras_nuevas: [], sacados_de_otras: [], otras_retiradas: [] });
    const [nl, nv] = [base.laminas.length, base.vinculos.length];
    const imp2 = await leer(await postImportar(pedir("/api/mesa/importar", cuerpo({ simular: false, huella_previa: vp2.j.data.huella_previa }))));
    expect(imp2.s).toBe(200);
    expect(imp2.j.data.repetida).toBe(true);
    expect([base.laminas.length, base.vinculos.length]).toEqual([nl, nv]);
  });
});

// ─── Ronda 3 de QA y seguridad (H1, H2, H3, H4, H5, M2) ───

const { PATCH: patchLamina } = await import("@/app/api/mesa/laminas/[id]/route");
const { consultasFalsas } = await import("./mesa.qa.mundo");
const { normalizarArchivoDecisiones } = await import("@/lib/mesa/importar");
const { catalogoInicializado, laminasConAprobacionVigente } = await import("@/lib/mesa/laminas");
const patch = async (id: string, cuerpo: unknown) =>
  leer(await patchLamina(new NextRequest(`http://localhost/api/mesa/laminas/${id}`, { method: "PATCH", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } }), { params: Promise.resolve({ id }) }));
const decision = (lamina_id: string, anio: number, version: number, tipo: string, corrida_id = "c") => ({
  id: `d-${lamina_id}-${anio}-${version}`, lamina_id, anio, version, tipo, origen: "mesa", corrida_id, proyeccion_id: null, gml_ids: [G5], tiendas: {}, mix: {}, eqmix: {}, perfil_id: null, usuario_nombre: "Admin A.", rol: "admin", created_at: "2026-12-01T10:00:00Z", fecha_origen: null,
});

describe("reglas puras de la ronda 3", () => {
  it("catálogo inicializado = alguna lámina activa que no es «Otras»", () => {
    expect(catalogoInicializado([])).toBe(false);
    expect(catalogoInicializado([{ es_otras: true, activo: true }, { es_otras: false, activo: false }])).toBe(false);
    expect(catalogoInicializado([{ es_otras: false, activo: true }])).toBe(true);
  });
  it("aprobación vigente de cualquier año: la última aprobación sin retiro posterior en su año", () => {
    const r = laminasConAprobacionVigente([
      { lamina_id: "a", anio: 2025, version: 1, tipo: "aprobacion" },
      { lamina_id: "b", anio: 2026, version: 1, tipo: "aprobacion" },
      { lamina_id: "b", anio: 2026, version: 2, tipo: "retiro" },
      { lamina_id: "c", anio: 2026, version: 1, tipo: "ajustes" },
      { lamina_id: "d", anio: 2025, version: 2, tipo: "retiro" },
      { lamina_id: "d", anio: 2026, version: 1, tipo: "aprobacion" },
    ]);
    expect([...r].sort()).toEqual(["a", "d"]);
  });
  it("planOtras: un GML atado a una lámina retirada va a en_lamina_retirada, nunca a agregar ni crea «Otras»", () => {
    const p = planOtras({
      alcance: [{ gml_id: "g", genero_id: "gm", venta: 9 }],
      conLamina: new Set(),
      laminas: [{ id: "vieja", genero_id: "gm", es_otras: false, activo: false }],
      codigoGenero: new Map([["gm", "M"]]),
      bloqueadas: new Set(),
      enRetirada: new Map([["g", "vieja"]]),
    });
    expect(p).toEqual({ crear: [], agregar: [], bloqueados: [], en_lamina_retirada: [{ gml_id: "g", lamina_id: "vieja", venta: 9 }] });
  });
});

describe("H1 · retirar una lámina", () => {
  it("retirar desvincula sus GML antes de retirarla; los que tienen venta van a «Otras» en la próxima lectura; reactivar los devuelve", async () => {
    expect((await recalcular()).s).toBe(201);
    rolActual.rol = "admin";
    const r = await patch("jeans-bermudas", { activo: false });
    expect(r.s).toBe(200);
    expect(r.j.data).toMatchObject({ id: "jeans-bermudas", activo: false, gml_desvinculados: 2 });
    expect(base.vinculos.filter((v) => v.lamina_id === "jeans-bermudas" && v.activo)).toEqual([]);
    expect(base.llamadas.indexOf("cambiarActivoVinculos:false:2")).toBeGreaterThanOrEqual(0);
    vaciarCachesMesa();
    const o = await opciones();
    expect([vinculoDe(GA), vinculoDe(GB)]).toEqual(["otras-urbano", "otras-urbano"]);
    expect(o.j.data.gml_sin_lamina).toEqual([]);
    // Reactivar: vuelven desde la «Otras» (sin aprobación vigente).
    const re = await patch("jeans-bermudas", { activo: true });
    expect(re.s).toBe(200);
    expect(re.j.data).toMatchObject({ activo: true, gml_restaurados: 2, gml_en_otra_lamina: [] });
    expect([vinculoDe(GA), vinculoDe(GB)]).toEqual(["jeans-bermudas", "jeans-bermudas"]);
  });

  it("dato viejo: una lámina retirada con vínculos activos → sus GML salen como error (en_lamina_retirada) y no se intenta agregarlos", async () => {
    expect((await recalcular()).s).toBe(201);
    base.laminas.find((l) => l.id === "jeans-bermudas")!.activo = false; // retirada antes de la corrección: vínculos aún activos
    base.llamadas = [];
    vaciarCachesMesa();
    const o = await opciones();
    expect(o.s).toBe(200);
    expect((o.j.data.gml_sin_lamina as Json[]).map((g) => g.gml_id).sort()).toEqual([GA, GB].sort());
    expect(o.j.data.avisos).toEqual(expect.arrayContaining([expect.objectContaining({ codigo: "gml_sin_lamina" })]));
    expect(base.llamadas.some((l) => l.startsWith("agregarVinculos"))).toBe(false);
    // Recalcular tampoco los manda a agregar: los cuenta como sin lámina.
    const r = await recalcular();
    expect(r.j.data.gml_a_otras).toEqual({ agregados: 0, sin_lamina: 2 });
  });
});

describe("H2 · sin catálogo de láminas no se auto-agrega nada", () => {
  it("opciones avisa «la mesa todavía no tiene láminas» y no escribe; recalcular Claudio tampoco", async () => {
    reiniciar("importar");
    const r = await recalcular();
    expect(r.s).toBe(201);
    expect(r.j.data.gml_a_otras).toEqual({ agregados: 0, sin_lamina: 0 });
    vaciarCachesMesa();
    const o = await opciones();
    expect(o.s).toBe(200);
    expect(o.j.data.avisos).toEqual(expect.arrayContaining([expect.objectContaining({ codigo: "mesa_sin_laminas", texto: "La mesa todavía no tiene láminas: el admin debe crearlas o importarlas.", nivel: "atencion" })]));
    expect(o.j.data.gml_sin_lamina).toEqual([]);
    expect([base.laminas, base.vinculos]).toEqual([[], []]);
    // Solo una «Otras» activa tampoco es catálogo.
    base.laminas.push({ id: "h-otras", genero_id: GEN_H, mundo_id: null, titulo: "Otras líneas menores", es_otras: true, nota: null, luis_grupo: null, orden: null, origen: "mesa", dividida_de: null, version_composicion: 1, activo: true });
    const o2 = await opciones();
    expect((o2.j.data.avisos as Json[]).some((a) => a.codigo === "mesa_sin_laminas")).toBe(true);
    expect(base.vinculos).toEqual([]);
  });

  const lamPolos = { id: "polos-x", gen: "HOMBRE", title: "Polos X", mundo: "HOMBRE · URBANO", gmls: ["URBANO · POLOS"], note: null, luis: null, v2: { d26: 0, d27: 0, d512: 0, q26: 0 }, st: {}, ag: {}, eq: null };
  const cuerpo = (laminas: Json[], extra: Json = {}) => ({ archivo: { nombre: "datos.json", huella: "b".repeat(64) }, meta: { corte: "2026-11-30", stores: [] }, laminas, decisiones: [], usuarios: [], mundo_vacio_id: null, mal_clasificados: [], ...extra });
  /** Base con catálogo (blusas) y una «Otras» de Hombre creada por la mesa con G1 (URBANO · POLOS) adentro. */
  const conOtrasAutomatica = () => {
    reiniciar("importar");
    base.laminas.push({ id: "blusas", genero_id: GEN_M, mundo_id: null, titulo: "Blusas", es_otras: false, nota: null, luis_grupo: null, orden: 1, origen: "mesa", dividida_de: null, version_composicion: 1, activo: true });
    base.vinculos.push({ id: "v-blusas", lamina_id: "blusas", gml_id: NODOS.find((n) => n.nombre === "FEMENINO · BLUSAS")!.id, rol: "propio", destino_gml_id: null, activo: true });
    base.laminas.push({ id: "h-otras", genero_id: GEN_H, mundo_id: null, titulo: "Otras líneas menores", es_otras: true, nota: null, luis_grupo: null, orden: null, origen: "mesa", dividida_de: null, version_composicion: 1, activo: true });
    base.vinculos.push({ id: "v-polos-otras", lamina_id: "h-otras", gml_id: nodo("URBANO · POLOS"), rol: "propio", destino_gml_id: null, activo: true });
    rolActual.rol = "admin";
  };

  it("importador: los GML de una «Otras» automática sin decisiones cuentan como libres; al importar se sacan de ella y entran a la lámina del archivo", async () => {
    conOtrasAutomatica();
    const vp = await leer(await postPrevisualizar(pedir("/api/mesa/importar/previsualizar", cuerpo([lamPolos], { simular: true }))));
    expect(vp.s).toBe(200);
    expect(vp.j.data.laminas.no_resueltas).toEqual([]);
    expect(vp.j.data.laminas.nuevas).toBe(1);
    expect(vp.j.data.gml_a_otras.sacados_de_otras).toEqual([nodo("URBANO · POLOS")]);
    expect(base.vinculos.find((v) => v.id === "v-polos-otras")!.activo).toBe(true); // la vista previa no escribe
    const imp = await leer(await postImportar(pedir("/api/mesa/importar", cuerpo([lamPolos], { simular: false, huella_previa: vp.j.data.huella_previa }))));
    expect(imp.s).toBe(201);
    expect(imp.j.data.conteos.laminas_creadas).toBe(1);
    expect(vinculoDe(nodo("URBANO · POLOS"))).toBe("polos-x");
    expect(base.vinculos.find((v) => v.id === "v-polos-otras")!.activo).toBe(false);
  });

  it("importador: si esa «Otras» tiene decisiones ya no es libre (el GML sigue «en otra lámina»)", async () => {
    conOtrasAutomatica();
    base.decisiones.push(decision("h-otras", 2026, 1, "ajustes"));
    const vp = await leer(await postPrevisualizar(pedir("/api/mesa/importar/previsualizar", cuerpo([lamPolos], { simular: true }))));
    expect(vp.j.data.laminas.no_resueltas).toEqual([expect.objectContaining({ id: "polos-x", motivo: "gml_en_otra_lamina" })]);
    expect(vp.j.data.gml_a_otras.sacados_de_otras).toEqual([]);
  });

  it("importador: el archivo trae la «Otras» de Hombre con otro id → la automática se retira antes de la RPC y sus GML pasan a la del archivo", async () => {
    conOtrasAutomatica();
    const otrasProto = { ...lamPolos, id: "hombre-otras-proto", title: "Otras líneas menores", gmls: ["URBANO · CASACAS"] };
    const vp = await leer(await postPrevisualizar(pedir("/api/mesa/importar/previsualizar", cuerpo([lamPolos, otrasProto], { simular: true }))));
    expect(vp.s).toBe(200);
    expect(vp.j.data.gml_a_otras.otras_retiradas).toEqual(["h-otras"]);
    const imp = await leer(await postImportar(pedir("/api/mesa/importar", cuerpo([lamPolos, otrasProto], { simular: false, huella_previa: vp.j.data.huella_previa }))));
    expect(imp.s).toBe(201);
    expect(imp.j.data.omitidos).toEqual([]);
    expect(base.laminas.find((l) => l.id === "h-otras")!.activo).toBe(false);
    expect(base.laminas.find((l) => l.id === "hombre-otras-proto")).toMatchObject({ activo: true, es_otras: true });
    expect(vinculoDe(nodo("URBANO · POLOS"))).toBe("polos-x");
    // Lo que tenía venta o proyección y no está en el archivo va a la «Otras» del archivo, no a la retirada.
    expect(vinculoDe(GA)).toBe("hombre-otras-proto");
  });
});

describe("H3 · H4 · H5 · M2", () => {
  it("H3: un 23505 de importar_mesa_prototipo es 409 vista_previa_distinta", async () => {
    reiniciar("importar");
    rolActual.rol = "admin";
    const lamPolos = { id: "polos-x", gen: "HOMBRE", title: "Polos X", mundo: "HOMBRE · URBANO", gmls: ["URBANO · POLOS"], note: null, luis: null, v2: { d26: 0, d27: 0, d512: 0, q26: 0 }, st: {}, ag: {}, eq: null };
    const c = (extra: Json) => ({ archivo: { nombre: "datos.json", huella: "c".repeat(64) }, meta: { corte: "2026-11-30", stores: [] }, laminas: [lamPolos], decisiones: [], usuarios: [], mundo_vacio_id: null, mal_clasificados: [], ...extra });
    const vp = await leer(await postPrevisualizar(pedir("/api/mesa/importar/previsualizar", c({ simular: true }))));
    const original = consultasFalsas.importarPrototipo;
    consultasFalsas.importarPrototipo = async () => ({ data: null, error: { code: "23505", message: "duplicate key", details: "", hint: "" } }) as never;
    try {
      const imp = await leer(await postImportar(pedir("/api/mesa/importar", c({ simular: false, huella_previa: vp.j.data.huella_previa }))));
      expect([imp.s, imp.j.codigo]).toEqual([409, "vista_previa_distinta"]);
    } finally {
      consultasFalsas.importarPrototipo = original;
    }
  });

  it("H4: si la «Otras» choca (23505) en las dos vueltas, la segunda la da por existente: sin error y sin agregar a una lámina que no existe", async () => {
    const BLUSA = NODOS.find((n) => n.genero_id === GEN_M)!.id;
    base.vinculos = base.vinculos.filter((v) => v.gml_id !== BLUSA);
    base.gmlProyeccion = [BLUSA];
    const original = consultasFalsas.crearLaminaOtras;
    consultasFalsas.crearLaminaOtras = async () => ({ data: null, error: { code: "23505", message: "duplicate key", details: "", hint: "" } }) as never;
    try {
      const r = await recalcular();
      expect(r.s).toBe(201);
      expect(r.j.data.gml_a_otras).toEqual({ agregados: 0, sin_lamina: 0 });
      expect(vinculoDe(BLUSA)).toBeNull();
    } finally {
      consultasFalsas.crearLaminaOtras = original;
    }
  });

  it("E1c (I3, R-C3): una «Otras» aprobada en un año ya cerrado NO bloquea: recibe el GML (solo bloquea la aprobación del año de la mesa)", async () => {
    expect((await recalcular()).s).toBe(201);
    const ref = base.corridas.find((c) => c.origen === "motor")!;
    base.decisiones.push(decision("otras-urbano", 2025, 1, "aprobacion", ref.id));
    base.valoresMotor.get(ref.id)!.push(valor(CAS_POLERAS, 40, 25));
    vaciarCachesMesa();
    const o = await opciones();
    expect(vinculoDe(CAS_POLERAS)).toBe("otras-urbano");
    expect(o.j.data.gml_sin_lamina).toEqual([]);
  });

  it("M2/H8: en el archivo único, las entradas no objeto se ignoran con nota y cada objeto tiene que parecer decisión", () => {
    const doc = { at: "2026-11-20T10:00:00Z", por: "javier", d26: { src: "claudio", val: 250 }, nota: "ok", tiendas: { c26: { T1: 10 } } };
    const r = normalizarArchivoDecisiones("decisiones.json", { version: 2, "polos-casacas": doc, "otras-urbano": { foo: 1 } });
    expect(r.map((x) => x.etiqueta)).toEqual(["decisiones.json › version", "decisiones.json › polos-casacas", "decisiones.json › otras-urbano"]);
    expect(r[0].resultado).toEqual({ error: "decisiones.json › version: no es un documento de decisión (se ignora)." });
    expect("error" in r[1].resultado).toBe(false);
    expect(r[2].resultado).toEqual({ error: "decisiones.json › otras-urbano: no parece un documento de decisión (no trae ninguna de sus claves)." });
  });
});
