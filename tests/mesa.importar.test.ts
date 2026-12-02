import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { importarSchema, type DecisionPrototipo, type LaminaPrototipo } from "@/lib/mesa/esquemas";
import { canonico, esOtras, fotoDePrototipo, idDeArchivo, leerNombreGml, normalizarArchivoDecisiones, normalizarDecision, normalizarPrototipo, resolverPrototipo, type EstadoImportado } from "@/lib/mesa/importar";
import { CD, MID, RECONOCIDO, T1, T2, T5, TIENDAS, VALOR, Y } from "./mesa.fixture";

/** Ficha 07j §5.11 y caso H de §6.1 (R21, R35). Todo sintético. */

const sha256 = (t: string) => createHash("sha256").update(t).digest("hex");
const CORTE = `${Y}-11-30`;

// ─── Árbol sintético: Hombre, mundos URBANO y CASUAL ───
const gen = { id: "gen-h", codigo: "H", nombre: "HOMBRE", activo: true };
const mundos = [
  { id: "m-urb", codigo: "URBANO", nombre: "URBANO", activo: true },
  { id: "m-cas", codigo: "CASUAL", nombre: "CASUAL", activo: true },
];
const LINEAS = ["POLOS", "CASACAS", "JEANS", "BERMUDAS", "SHORTS", "POLERAS", "PIJAMAS"];
const lineas = LINEAS.map((l) => ({ id: `l-${l}`, codigo: l, nombre: l, activo: true }));
const nodo = (m: string, l: string) => ({ id: `n-${m}-${l}`, genero_id: gen.id, mundo_id: m, linea_id: `l-${l}`, activo: true });
const nodos = [
  ...["POLOS", "CASACAS", "JEANS", "BERMUDAS", "SHORTS", "POLERAS", "PIJAMAS"].map((l) => nodo("m-urb", l)),
  ...["POLERAS", "PIJAMAS", "CASACAS"].map((l) => nodo("m-cas", l)),
];
const arbol = { generos: [gen], mundos, lineas, nodos };

const tiendaSt = (c26: number, p27: number) => ({ l25: 90, h: [null, 80, 100, 110], f26: 110, c26, p27, s26: 1000, mg: 45 });
const lamina = (id: string, title: string, mundo: string, gmls: string[], extra: Partial<LaminaPrototipo> = {}): LaminaPrototipo => ({
  id,
  gen: "HOMBRE",
  title,
  mundo,
  gmls,
  note: null,
  luis: null,
  v2: { d26: 250, d27: 300, d512: 40, q26: 0 },
  st: { T1: tiendaSt(150, 160), T2: tiendaSt(100, 110), T5: tiendaSt(0, 40) },
  ag: { Reconocido: [10, 20, 30], Valor: [10, 10, 10], "Mid Value": [50, 60, 60] },
  eq: null,
  ...extra,
});

const LAMINAS: LaminaPrototipo[] = [
  lamina("polos-casacas", "Polos y casacas", "HOMBRE · URBANO", ["URBANO · POLOS", "URBANO · CASACAS"], { luis: { p25: 500, pytd: 400, p26: 520, p27: 540 } }),
  lamina("otras-urbano", "Otras líneas menores", "HOMBRE · URBANO", ["URBANO · JEANS", "URBANO · BERMUDAS", " · SHORTS"]),
  lamina("fantasma", "Línea fantasma", "HOMBRE · URBANO", ["URBANO · INEXISTENTE"]),
  lamina("poleras", "Poleras", "", ["URBANO · POLERAS", "CASUAL · POLERAS"]),
  lamina("pijamas", "Pijamas", "HOMBRE · CASUAL", ["CASUAL · PIJAMAS", "URBANO · PIJAMAS"]),
  lamina("casacas-casual", "Casacas casual", "HOMBRE · CASUAL", ["CASUAL · CASACAS"], {
    eq: { titulo: "Grupos", rows: { "Grupo Alfa": [10, 20, 30], Resto: [5, 5, 5] }, det: { "Grupo Alfa": "Casacas de marca Alfa", Resto: "lo demás" } },
  }),
];

const decision = (id: string, o: Partial<DecisionPrototipo> = {}): DecisionPrototipo => ({ id, tiendas: { c26: {}, p27: {} }, ...o });
const aprobada = (id: string, o: Partial<DecisionPrototipo> = {}): DecisionPrototipo =>
  decision(id, { d26: { src: "claudio", val: 250 }, d27: { src: "claudio", tiendas: 270, benavides: 40, val: 310 }, por: "ana", at: `${Y}-11-20T10:00:00-05:00`, ...o });

const DECISIONES: DecisionPrototipo[] = [
  aprobada("no-existe"),
  aprobada("polos-casacas"),
  aprobada("poleras", { por: "beto" }),
  decision("pijamas", { tiendas: { c26: {}, p27: { T1: 170 } }, ajustado_por: "carla", ajustado_at: `${Y}-11-21T10:00:00-05:00` }),
  aprobada("otras-urbano", { mix: { Reconocido: 60, Valor: 50 } }),
  aprobada("casacas-casual", { eqmix: { "Grupo Alfa": 70 } }),
];

const vacio = (o: Partial<EstadoImportado> = {}): EstadoImportado => ({
  laminas: new Map(),
  gmlEnLamina: new Map(),
  huellasDecision: new Set(),
  laminasConVersionesMesa: new Set(),
  planLuis: new Map(),
  corridaPrototipoExiste: false,
  ...o,
});

const resolver = (o: { existentes?: EstadoImportado; usuarios?: Map<string, string>; mundoVacioId?: string | null; mal?: { lamina_id: string; gml: string; destino_gml: string }[] } = {}) =>
  resolverPrototipo({
    anio: Y,
    meta: { corte: CORTE, stores: [["T1", "Tienda T1"], ["T2", "Tienda T2"], ["T5", "Tienda T5"]] },
    archivo: { nombre: "datos.json", huella: sha256("datos") },
    laminas: LAMINAS,
    decisiones: DECISIONES,
    arbol,
    mundoVacioId: o.mundoVacioId ?? null,
    malClasificados: o.mal ?? [{ lamina_id: "pijamas", gml: "URBANO · PIJAMAS", destino_gml: "CASUAL · PIJAMAS" }],
    tiendas: TIENDAS.map((t) => ({ id: t.id, codigo: t.codigo, nombre: t.nombre, tipo: t.tipo })),
    aperturas: [T5],
    agrupaciones: [
      { id: RECONOCIDO, nombre: "Reconocido", codigo: "REC" },
      { id: VALOR, nombre: "Valor", codigo: "VAL" },
      { id: MID, nombre: "Mid Value", codigo: "MID" },
    ],
    existentes: o.existentes ?? vacio(),
    usuarios: o.usuarios ?? new Map(),
    ventaAnteriorPorGml: new Map(),
    vector2PorGmlBloque: null,
    ventaPorGmlAgrupacion: null,
    sha256,
  });

describe("caso H · vista previa", () => {
  const ya = vacio({ huellasDecision: new Set([`polos-casacas|${sha256(canonico(DECISIONES[1]))}`]) });
  const r = resolver({ existentes: ya });

  it("5 láminas nuevas y 1 no resuelta (la del GML que no existe)", () => {
    expect(r.vista.laminas.nuevas).toBe(5);
    expect(r.vista.laminas.no_resueltas.map((x) => x.id)).toEqual(["fantasma"]);
  });

  it("la «Otras» se crea con 2 GML y lista 1 no resuelto (el del mundo vacío); con mundo elegido, con 3", () => {
    expect(r.vista.laminas.otras).toEqual([{ id: "otras-urbano", gml_resueltos: 2, gml_no_resueltos: [" · SHORTS"] }]);
    expect(r.vista.laminas.mundo_vacio).toEqual([{ nombre: " · SHORTS", lamina: "otras-urbano" }]);
    const conMundo = resolver({ existentes: ya, mundoVacioId: "m-urb" });
    expect(conMundo.laminas.find((l) => l.id === "otras-urbano")?.gml).toHaveLength(3);
    expect(conMundo.vista.laminas.otras).toEqual([]);
    expect(r.laminas.find((l) => l.id === "otras-urbano")).toMatchObject({ es_otras: true, mundo_id: null });
  });

  it("1 lámina con dos mundos; el mal clasificado confirmado va a su destino", () => {
    expect(r.vista.laminas.mundos_mezclados).toEqual(["poleras"]);
    const pij = r.laminas.find((l) => l.id === "pijamas");
    expect(pij?.mundo_id).toBe("m-cas");
    expect(pij?.gml.find((g) => g.gml_id === "n-m-urb-PIJAMAS")).toEqual({ gml_id: "n-m-urb-PIJAMAS", rol: "mal_clasificado", destino_gml_id: "n-m-cas-PIJAMAS" });
  });

  it("sin confirmar, el GML de otro mundo se propone como mal clasificado", () => {
    const sin = resolver({ existentes: ya, mal: [] });
    expect(sin.vista.laminas.mal_clasificados_propuestos).toEqual([{ lamina_id: "pijamas", gml: "URBANO · PIJAMAS", destino_gml: "CASUAL · PIJAMAS" }]);
  });

  it("un destino que no es de la lámina: destino_invalido", () => {
    expect(resolver({ mal: [{ lamina_id: "pijamas", gml: "URBANO · PIJAMAS", destino_gml: "URBANO · POLOS" }] }).destinoInvalido).toEqual({ lamina_id: "pijamas", gml: "URBANO · PIJAMAS" });
  });

  it("grupos de GMLE por definir (det es texto libre)", () => {
    expect(r.vista.grupos_gmle).toEqual([
      { lamina: "casacas-casual", grupo: "Grupo Alfa", descripcion: "Casacas de marca Alfa" },
      { lamina: "casacas-casual", grupo: "Resto", descripcion: "lo demás" },
    ]);
    expect(r.laminas.find((l) => l.id === "casacas-casual")?.grupos).toEqual([
      { grupo: "Grupo Alfa", es_resto: false, descripcion: "Casacas de marca Alfa", orden: 1 },
      { grupo: "Resto", es_resto: true, descripcion: "lo demás", orden: 2 },
    ]);
  });

  it("decisiones: 1 huérfana, 1 ya importada, 1 con mix normalizado", () => {
    expect(r.vista.decisiones.huerfanas).toEqual([{ id: "no-existe", motivo: "lamina_inexistente" }]);
    expect(r.vista.decisiones.ya_importadas).toBe(1);
    expect(r.vista.decisiones.mix_normalizado).toEqual([{ id: "otras-urbano", suma_fijadas: 110 }]);
  });

  it("usuarios_sin_perfil hasta asignar los dos identificadores (por y ajustado_por)", () => {
    expect(r.faltanUsuarios).toEqual(["ana", "beto", "carla"]);
    const asignados = resolver({ existentes: ya, usuarios: new Map([["ana", "p1"], ["beto", "p2"]]) });
    expect(asignados.faltanUsuarios).toEqual(["carla"]);
    const todos = resolver({ existentes: ya, usuarios: new Map([["ana", "p1"], ["beto", "p2"], ["carla", "p3"]]) });
    expect(todos.faltanUsuarios).toEqual([]);
    // La que solo trae `ajustado_por` es un ajuste con ese autor.
    expect(todos.decisiones.find((d) => d.lamina_id === "pijamas")).toMatchObject({ tipo: "ajustes", perfil_id: "p3" });
  });

  it("el plan de Luis y los valores de la corrida prototipo (sin la apertura ni el CD)", () => {
    expect(r.planLuis.map((p) => [p.luis_grupo, p.cierre, p.siguiente])).toEqual([["polos-casacas", 520, 540]]);
    expect(r.valores.every((v) => v.tienda_id !== T5 && v.tienda_id !== CD)).toBe(true);
    expect(r.valores.find((v) => v.lamina_id === "polos-casacas" && v.tienda_id === T1)).toMatchObject({ cierre: 150, siguiente: 160, margen: 0.45 });
  });

  it("la foto de una importada: Benavides de d27, mix del prototipo normalizado, eqmix por nombre", () => {
    const todos = resolver({ usuarios: new Map([["ana", "p1"], ["beto", "p2"], ["carla", "p3"]]) });
    const otras = todos.decisiones.find((d) => d.lamina_id === "otras-urbano");
    expect(otras?.foto?.vector.siguiente[T5]).toBe(40);
    expect(otras?.foto?.mix_normalizado).toBe(true);
    expect(otras?.foto?.mix_efectivo[RECONOCIDO]).toBeCloseTo(54.5455, 3);
    expect(otras?.foto?.mix_origen).toBe("prototipo");
    expect(todos.decisiones.find((d) => d.lamina_id === "casacas-casual")?.eqmix).toEqual({ "Grupo Alfa": 70 });
    expect(todos.decisiones.find((d) => d.lamina_id === "casacas-casual")?.foto?.eqmix_efectivo?.["Grupo Alfa"]).toBe(70);
    expect(otras?.nota).toContain("importada del prototipo");
  });

  it("una segunda pasada con lo ya creado: 0 láminas nuevas y las decisiones ya importadas", () => {
    const primera = resolver({ usuarios: new Map([["ana", "p1"], ["beto", "p2"], ["carla", "p3"]]) });
    const existentes = vacio({
      laminas: new Map(primera.laminas.map((l) => [l.id, { titulo: l.titulo, genero_id: l.genero_id, mundo_id: l.mundo_id, es_otras: l.es_otras, gml_ids: l.gml.map((g) => g.gml_id) }])),
      gmlEnLamina: new Map(primera.laminas.flatMap((l) => l.gml.map((g) => [g.gml_id, l.id] as [string, string]))),
      huellasDecision: new Set(primera.decisiones.map((d) => `${d.lamina_id}|${d.huella_origen}`)),
      corridaPrototipoExiste: true,
    });
    const segunda = resolver({ existentes, usuarios: new Map([["ana", "p1"], ["beto", "p2"], ["carla", "p3"]]) });
    expect(segunda.vista.laminas.nuevas).toBe(0);
    expect(segunda.laminas).toEqual([]);
    expect(segunda.decisiones).toEqual([]);
    expect(segunda.vista.decisiones.ya_importadas).toBe(primera.decisiones.length);
    expect(segunda.vista.corrida_prototipo.ya_existe).toBe(true);
  });
});

describe("normalizar en el navegador", () => {
  it("normalizarPrototipo: meta en la raíz o en meta; descarta sk y skd; valida", () => {
    const crudo = { corte: CORTE, stores: [["T1", "Tienda T1"]], laminas: [{ ...LAMINAS[0], sk: { x: 1 }, skd: [1] }] };
    const r = normalizarPrototipo(crudo);
    expect("error" in r).toBe(false);
    if (!("error" in r)) expect(r.laminas[0]).not.toHaveProperty("sk");
    expect(normalizarPrototipo({ meta: { corte: CORTE, stores: [] }, laminas: [] })).toEqual({ error: "El archivo no trae láminas." });
    expect("error" in normalizarPrototipo("x")).toBe(true);
  });
  it("normalizarPrototipo: el archivo real trae las láminas en `lam` (alias de `laminas`; si vienen las dos, gana `laminas`)", () => {
    const conLam = normalizarPrototipo({ meta: { corte: CORTE, stores: [["T1", "Tienda T1"]] }, lam: [LAMINAS[0], LAMINAS[1]] });
    expect("error" in conLam).toBe(false);
    if (!("error" in conLam)) expect(conLam.laminas.map((l) => l.id)).toEqual([LAMINAS[0].id, LAMINAS[1].id]);
    const lasDos = normalizarPrototipo({ meta: { corte: CORTE, stores: [] }, laminas: [LAMINAS[2]], lam: [LAMINAS[0], LAMINAS[1]] });
    if (!("error" in lasDos)) expect(lasDos.laminas.map((l) => l.id)).toEqual([LAMINAS[2].id]);
    else throw new Error(lasDos.error);
    expect(normalizarPrototipo({ meta: { corte: CORTE, stores: [] }, lam: [] })).toEqual({ error: "El archivo no trae láminas." });
  });
  it("decisiones en UN archivo `{ id: documento }`: una por clave, igual que los archivos sueltos (misma huella ⇒ reimportar es idempotente)", () => {
    const docA = { at: "2026-11-20T10:00:00Z", por: "javier", d26: { src: "claudio", val: 250 }, nota: "ok", tiendas: { c26: { T1: 10 } } };
    const docB = { ajustado_at: "2026-11-21T10:00:00Z", ajustado_por: "luis", mix: { Valor: 40 }, tiendas: { p27: { T2: 5 } } };
    const todas = normalizarArchivoDecisiones("decisiones.json", { "polos-casacas": docA, "otras-urbano": docB });
    expect(todas.map((x) => x.etiqueta)).toEqual(["decisiones.json › polos-casacas", "decisiones.json › otras-urbano"]);
    const sueltaA = normalizarDecision("polos-casacas.json", docA);
    const sueltaB = normalizarDecision("otras-urbano.json", docB);
    expect(todas[0].resultado).toEqual(sueltaA);
    expect(todas[1].resultado).toEqual(sueltaB);
    // El servidor calcula la huella de cada decisión sobre su documento canónico (con el id): es la misma venga suelta o en el archivo único.
    expect(sha256(canonico(todas[0].resultado))).toBe(sha256(canonico(sueltaA)));
    // Un archivo suelto sigue dando una sola decisión con el id del nombre.
    expect(normalizarArchivoDecisiones("polos-casacas.json", docA)).toEqual([{ etiqueta: "polos-casacas.json", resultado: sueltaA }]);
    // Clave que no es slug: esa entrada falla con un mensaje claro; las demás pasan.
    const mala = normalizarArchivoDecisiones("decisiones.json", { "Mal Id": docA, "polos-casacas": docA });
    expect(mala[0].resultado).toEqual({ error: "decisiones.json › Mal Id: la clave no es un identificador de lámina válido." });
    expect("error" in mala[1].resultado).toBe(false);
  });
  it("normalizarDecision: el id sale del nombre del archivo; nulos fuera; id inválido rechazado", () => {
    const d = normalizarDecision("decisiones/polos-casacas.json", { d26: null, nota: "ok", tiendas: { c26: { T1: 10 } } });
    expect(d).toMatchObject({ id: "polos-casacas", nota: "ok", tiendas: { c26: { T1: 10 }, p27: {} } });
    expect("error" in normalizarDecision("Mal Nombre.json", {})).toBe(true);
    expect(idDeArchivo("a/b/c.JSON")).toBe("c");
  });
  it("leerNombreGml y esOtras", () => {
    expect(leerNombreGml("URBANO · POLOS", "HOMBRE")).toEqual({ subgenero: null, mundo: "URBANO", linea: "POLOS" });
    expect(leerNombreGml("NIÑAS ·  · LÍNEA X", "INFANTIL")).toEqual({ subgenero: "NIÑAS", mundo: "", linea: "LÍNEA X" });
    expect(esOtras({ id: "otras-urbano", title: "x" })).toBe(true);
    expect(esOtras({ id: "polos", title: "Otras líneas" })).toBe(true);
    expect(esOtras({ id: "polos", title: "Polos" })).toBe(false);
  });
  it("fotoDePrototipo: ajuste del prototipo sobre su Claudio; el resto, su st", () => {
    const f = fotoDePrototipo(LAMINAS[0], aprobada("polos-casacas", { tiendas: { c26: {}, p27: { T1: 200 } } }), {
      tiendaPorCodigo: new Map([["T1", T1], ["T2", T2], ["T5", T5]]),
      aperturas: [T5],
      agrupacionPorNombre: new Map([["RECONOCIDO", RECONOCIDO]]),
      gmlIds: ["g1"],
      kPrima: `${Y}-11`,
      huellaCorrida: "h",
      mixPorGml: null,
    }, null);
    expect(f.vector.siguiente).toEqual({ [T1]: 200, [T2]: 110, [T5]: 40 });
    expect(f.fuentes_vistas.siguiente).toEqual({ claudio: 270, vector2: 260, luis: 540 });
  });
  it("topes del cuerpo: más de 400 láminas o un mapa de tiendas enorme no pasan", () => {
    const base = { simular: true, archivo: { nombre: "datos.json", huella: sha256("x") }, meta: { corte: CORTE, stores: [] }, decisiones: [], usuarios: [], mundo_vacio_id: null, mal_clasificados: [] };
    expect(importarSchema.safeParse({ ...base, laminas: LAMINAS }).success).toBe(true);
    expect(importarSchema.safeParse({ ...base, laminas: Array.from({ length: 401 }, (_, i) => ({ ...LAMINAS[0], id: `l-${i}` })) }).success).toBe(false);
    const st = Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`T${i}`, tiendaSt(1, 1)]));
    expect(importarSchema.safeParse({ ...base, laminas: [{ ...LAMINAS[0], st }] }).success).toBe(false);
  });
});
