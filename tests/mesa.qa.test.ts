import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * QA 07j E1a: casos borde de §5.14 recorridos de punta a punta por las rutas reales (servicio real, guard simulado para elegir el rol y
 * `@/lib/mesa/consultas` con la base falsa en memoria de `mesa.qa.mundo.ts`, que imita los contratos de la 0044). Cifras inventadas (caso §6.1).
 *   - Aprobación → retiro → ajustes: `con_ajustes`, los ajustes siguen y un segundo retiro da `409 sin_aprobacion`.
 *   - Se vuelve a publicar el mismo mes: aviso `cargas_cambiaron` y la vigente sigue.
 *   - Se publica diciembre: `mes_nuevo`; la aprobada sigue aprobada (foto fija [D2]).
 *   - Se publica enero de Y+1: la mesa pasa a Y+1 y la de Y queda de solo lectura (`409 anio_solo_lectura` al retirar).
 *   - Sin proyección en trabajo: aprobar sin la cifra de la apertura da `400 apertura_requerida` (I7); con la cifra, se aprueba.
 *   - Hallazgo 1 de QA (corregido): «Guardar sin aprobar» y «Guardar y volver a aprobar» en una importada aprobada, con `corrida_guardado`.
 *   - Hallazgos 2, 6, 8, 10 y 11 de QA: parámetros heredados tras un mes nuevo, nota corta al retirar, u por agrupación con los pesos de la foto
 *     el año del archivo del importador y el aviso `ritmo_acotado` en la fila de la tienda.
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

const { base, reiniciar, PROY, GA, GB, T1, T2, T5 } = await import("./mesa.qa.mundo");
const { GET: getOpciones } = await import("@/app/api/mesa/opciones/route");
const { POST: postCorridas } = await import("@/app/api/mesa/corridas/route");
const { GET: getLamina } = await import("@/app/api/mesa/laminas/[id]/route");
const { POST: postAjustes } = await import("@/app/api/mesa/laminas/[id]/ajustes/route");
const { POST: postAprobar } = await import("@/app/api/mesa/laminas/[id]/aprobar/route");
const { POST: postRetirar } = await import("@/app/api/mesa/laminas/[id]/retirar/route");
const { POST: postPrevisualizar } = await import("@/app/api/mesa/importar/previsualizar/route");
const { GET: getExportar } = await import("@/app/api/mesa/exportar/route");
const { vaciarCachesMesa } = await import("@/lib/mesa/servicio");

const URL_BASE = "http://localhost";
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- respuestas JSON de la API en la prueba
const pedir = (ruta: string, cuerpo?: unknown) =>
  new NextRequest(`${URL_BASE}${ruta}`, cuerpo === undefined ? { method: "GET" } : { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const leer = async (r: Response) => ({ s: r.status, j: (await r.json()) as Json });

const opciones = async (q = "") => leer(await getOpciones(pedir(`/api/mesa/opciones${q}`)));
const lamina = async (id: string, q = "") => leer(await getLamina(pedir(`/api/mesa/laminas/${id}${q}`), ctx(id)));
const recalcular = async (cuerpo: Json = { anio: 2026 }) => leer(await postCorridas(pedir("/api/mesa/corridas", cuerpo)));
const visto = (d: Json) => ({
  cierre: { claudio: d.cierre.claudio, vector2: d.cierre.vector2, luis: d.cierre.luis },
  siguiente: { claudio: d.siguiente.claudio, vector2: d.siguiente.vector2, luis: d.siguiente.luis },
  aperturas: Object.fromEntries((d.aperturas as Json[]).map((a) => [a.tienda_id, a.vector2])),
});
const cuerpoAprobar = (d: Json, extra: Json = {}) => ({
  anio: 2026,
  version_vista: d.version,
  corrida_id: d.corrida.id,
  proyeccion_id: d.proyeccion?.id ?? null,
  tiendas: { cierre: {}, siguiente: {} },
  mix: {},
  cierre: { fuente: "claudio", valor_manual: null },
  siguiente: { fuente: "claudio", valor_manual: null },
  visto: visto(d),
  nota: null,
  ...extra,
});
const cuerpoAjustes = (d: Json, extra: Json = {}) => ({ anio: 2026, version_vista: d.version, corrida_id: d.corrida.id, proyeccion_id: d.proyeccion?.id ?? null, tiendas: { cierre: {}, siguiente: {} }, mix: {}, nota: null, ...extra });
const aprobar = async (id: string, cuerpo: Json) => leer(await postAprobar(pedir(`/api/mesa/laminas/${id}/aprobar`, cuerpo), ctx(id)));
const ajustar = async (id: string, cuerpo: Json) => leer(await postAjustes(pedir(`/api/mesa/laminas/${id}/ajustes`, cuerpo), ctx(id)));
const retirar = async (id: string, cuerpo: Json) => leer(await postRetirar(pedir(`/api/mesa/laminas/${id}/retirar`, cuerpo), ctx(id)));
const publicar = (mes: string, v = "1") => {
  base.cargas[mes] = `carga-${mes}-${v}`;
  vaciarCachesMesa();
};
const NOTA = "Se revisa con Javier el lunes";

beforeEach(() => {
  reiniciar("mesa");
  vaciarCachesMesa();
  rolActual.rol = "planner";
});

describe("QA 07j · casos borde de §5.14 por las rutas", () => {
  it("aprobación → retiro → ajustes: con_ajustes, los ajustes siguen y un segundo retiro da 409 sin_aprobacion", async () => {
    expect((await recalcular()).s).toBe(201);
    let d = (await lamina("polos-alfa")).j.data;
    const g = await ajustar("polos-alfa", cuerpoAjustes(d, { proyeccion_id: PROY, tiendas: { cierre: {}, siguiente: { [T1]: 1100 } } }));
    expect(g.s).toBe(201);
    d = g.j.data;
    const ap = await aprobar("polos-alfa", cuerpoAprobar(d, { proyeccion_id: PROY, tiendas: { cierre: {}, siguiente: { [T1]: 1100 } } }));
    expect([ap.s, ap.j.codigo, ap.j.error]).toEqual([201, undefined, undefined]);
    d = ap.j.data;
    const ret = await retirar("polos-alfa", { anio: 2026, version_vista: d.version, nota: NOTA });
    expect(ret.s).toBe(201);
    expect(ret.j.data.estado).toBe("con_ajustes");
    expect(ret.j.data.aprobacion_vigente ?? null).toBeNull();
    const t1 = (ret.j.data.tiendas as Json[]).find((t) => t.tienda_id === T1);
    expect(t1?.siguiente.ajustado).toBe(1100);
    const otra = await retirar("polos-alfa", { anio: 2026, version_vista: ret.j.data.version, nota: NOTA });
    expect(otra.s).toBe(409);
    expect(otra.j.codigo).toBe("sin_aprobacion");
    const aj = await ajustar("polos-alfa", cuerpoAjustes(ret.j.data, { proyeccion_id: PROY, tiendas: { cierre: {}, siguiente: { [T1]: 1150 } } }));
    expect(aj.s).toBe(201);
    expect(aj.j.data.estado).toBe("con_ajustes");
  });

  it("se vuelve a publicar el mismo mes: aviso cargas_cambiaron y la vigente sigue hasta recalcular", async () => {
    const c = await recalcular();
    expect(c.s).toBe(201);
    const id = c.j.data.id ?? c.j.data.corrida?.id;
    publicar("2026-11", "2");
    const o = await opciones();
    expect(o.s).toBe(200);
    expect((o.j.data.avisos as Json[]).map((a) => a.codigo)).toContain("cargas_cambiaron");
    expect(o.j.data.corrida_vigente?.id).toBe(id);
  });

  it("se publica diciembre: mes_nuevo y la aprobada sigue aprobada con su foto [D2]", async () => {
    await recalcular();
    const d = (await lamina("polos-alfa")).j.data;
    expect((await aprobar("polos-alfa", cuerpoAprobar(d, { proyeccion_id: PROY }))).s).toBe(201);
    base.hoy = "2027-01-05";
    publicar("2026-12");
    const o = await opciones();
    expect(o.j.data.mes_nuevo).toBeTruthy();
    const l = (await lamina("polos-alfa")).j.data;
    expect(l.estado).toBe("aprobada");
    expect((l.agrupaciones as Json[]).every((a) => a.origen_mix === "foto")).toBe(true);
  });

  it("se publica enero de Y+1: la mesa pasa a Y+1 y la de Y queda de solo lectura (retirar da 409 anio_solo_lectura)", async () => {
    await recalcular();
    base.hoy = "2027-02-05";
    publicar("2026-12");
    publicar("2027-01");
    const o = await opciones();
    expect(o.s).toBe(200);
    expect(o.j.data.anio).toBe(2027);
    const o26 = await opciones("?anio=2026");
    expect(o26.j.data.solo_lectura).toBe(true);
    const r = await retirar("polos-alfa", { anio: 2026, version_vista: 0, nota: NOTA });
    expect(r.s).toBe(409);
    expect(r.j.codigo).toBe("anio_solo_lectura");
  });

  it("sin proyección en trabajo: aprobar sin la cifra de la apertura da 400 apertura_requerida (I7); con la cifra, se aprueba", async () => {
    reiniciar("sin_proyeccion");
    vaciarCachesMesa();
    await recalcular();
    const d = (await lamina("polos-alfa")).j.data;
    expect(d.proyeccion ?? null).toBeNull();
    const sin = await aprobar("polos-alfa", cuerpoAprobar(d));
    expect(sin.s).toBe(400);
    expect(sin.j.codigo).toBe("apertura_requerida");
    const con = await aprobar("polos-alfa", cuerpoAprobar(d, { tiendas: { cierre: {}, siguiente: { [T5]: 250 } } }));
    expect(con.s).toBe(201);
  });

  // Hallazgo 1 de QA (bloqueante, corregido): en una importada aprobada la pantalla se ve con la corrida `prototipo`, pero guarda con
  // `corrida_guardado` (la vigente de Claudio): el servidor recarga la lámina con esa corrida y guarda v2; «Guardar y volver a aprobar», v3.
  it("una aprobada con la corrida del prototipo guarda sin aprobar y reaprueba con corrida_guardado (la vigente) (hallazgo 1 de QA)", async () => {
    const vigente = (await recalcular()).j.data;
    const d0 = (await lamina("polos-alfa")).j.data;
    expect(d0.corrida_guardado).toEqual({ id: d0.corrida.id, k_prima: "2026-11", es_la_mostrada: true });
    expect((await aprobar("polos-alfa", cuerpoAprobar(d0, { proyeccion_id: PROY }))).s).toBe(201);
    // La aprobación pasa a ser la de una importada: su corrida es la del prototipo.
    const proto = { ...base.corridas[0], id: "00000000-0000-4000-8000-00000000bf01", origen: "prototipo", version_motor: null, created_at: "2026-11-12T10:00:00Z" };
    base.corridas.push(proto);
    base.valoresProto.set(proto.id, []);
    Object.assign(base.decisiones[0], { origen: "prototipo", corrida_id: proto.id });
    vaciarCachesMesa();
    const d = (await lamina("polos-alfa")).j.data;
    expect(d.corrida.origen).toBe("prototipo");
    expect(d.corrida_guardado).toEqual({ id: vigente.id, k_prima: "2026-11", es_la_mostrada: false });
    // Con la corrida mostrada (prototipo) sigue siendo 409 sin_corrida, y el 409 trae la vigente.
    const mal = await ajustar("polos-alfa", cuerpoAjustes(d, { proyeccion_id: PROY, corrida_id: d.corrida.id, tiendas: { cierre: {}, siguiente: { [T1]: 1100 } } }));
    expect([mal.s, mal.j.codigo, mal.j.corrida_id]).toEqual([409, "sin_corrida", vigente.id]);
    const r = await ajustar("polos-alfa", cuerpoAjustes(d, { proyeccion_id: PROY, corrida_id: d.corrida_guardado.id, tiendas: { cierre: {}, siguiente: { [T1]: 1100 } } }));
    expect([r.s, r.j.codigo, r.j.error]).toEqual([201, undefined, undefined]);
    expect(r.j.data.version).toBe(2);
    expect(r.j.data.estado).toBe("aprobada_con_cambios");
    expect(base.decisiones.find((x) => x.version === 2)?.corrida_id).toBe(vigente.id);
    // «Guardar y volver a aprobar» desde el mismo estado (la aprobación vigente sigue siendo la importada).
    const d2 = r.j.data;
    expect(d2.corrida_guardado).toEqual({ id: vigente.id, k_prima: "2026-11", es_la_mostrada: false });
    const re = await ajustar("polos-alfa", cuerpoAjustes(d2, { proyeccion_id: PROY, corrida_id: d2.corrida_guardado.id, modo: "reaprobar", tiendas: { cierre: {}, siguiente: { [T1]: 1100 } } }));
    expect([re.s, re.j.codigo, re.j.error]).toEqual([201, undefined, undefined]);
    expect(re.j.data.version).toBe(3);
    expect(re.j.data.estado).toBe("aprobada");
    expect(re.j.data.corrida_guardado).toEqual({ id: vigente.id, k_prima: "2026-11", es_la_mostrada: true });
  });

  it("corrida_guardado es null sin corrida motor vigente (sin corridas, o con la de un mes anterior tras publicar uno nuevo)", async () => {
    const sin = (await lamina("polos-alfa")).j.data;
    expect(sin.corrida_guardado).toBeNull();
    await recalcular();
    base.hoy = "2027-01-05";
    publicar("2026-12");
    const d = (await lamina("polos-alfa")).j.data;
    // Se mira con la corrida de noviembre (referencia), pero no se puede guardar con ella: hay que recalcular.
    expect(d.corrida?.k_prima).toBe("2026-11");
    expect(d.corrida_guardado).toBeNull();
    const r = await ajustar("polos-alfa", cuerpoAjustes(d, { proyeccion_id: PROY, tiendas: { cierre: {}, siguiente: { [T1]: 1100 } } }));
    expect([r.s, r.j.codigo]).toEqual([409, "sin_corrida"]);
  });

  it("tras publicar un mes nuevo, el planner hereda los parámetros que eligió el admin (hallazgo 2 de QA)", async () => {
    rolActual.rol = "admin";
    const a = await recalcular({ anio: 2026, parametros: { K: 400 } });
    expect(a.s).toBe(201);
    base.hoy = "2027-01-05";
    publicar("2026-12");
    rolActual.rol = "planner";
    const o = await opciones();
    expect(o.j.data.corrida_vigente ?? null).toBeNull();
    expect(o.j.data.parametros_vigentes.K).toBe(400);
    // Con los mismos parámetros (explícitos o no) el planner recalcula; con otros, 403.
    const p = await recalcular({ anio: 2026, parametros: { K: 400 } });
    expect([p.s, p.j.codigo]).toEqual([201, undefined]);
    expect(p.j.data.parametros.K).toBe(400);
    expect(p.j.data.k_prima).toBe("2026-12");
    const otro = await recalcular({ anio: 2026, parametros: { K: 450 } });
    expect([otro.s, otro.j.codigo]).toEqual([403, "parametros_solo_admin"]);
  });

  it("sin ninguna corrida motor del año, los parámetros de partida son los de defecto", async () => {
    const o = await opciones();
    expect(o.j.data.parametros_vigentes.K).toBe(500);
  });

  it("varios GML aprobada: las u del año siguiente por agrupación se reparten con los pesos de la foto (hallazgo 8 de QA)", async () => {
    await recalcular();
    const d0 = (await lamina("jeans-bermudas")).j.data;
    const g = await ajustar("jeans-bermudas", cuerpoAjustes(d0, { proyeccion_id: PROY, tiendas: { cierre: {}, siguiente: { [T1]: 1000, [T5]: 250 } } }));
    expect(g.s).toBe(201);
    const d = g.j.data;
    const ap = await aprobar("jeans-bermudas", cuerpoAprobar(d, { proyeccion_id: PROY, tiendas: { cierre: {}, siguiente: { [T1]: 1000, [T5]: 250 } } }));
    expect([ap.s, ap.j.codigo, ap.j.error]).toEqual([201, undefined, undefined]);
    const l = ap.j.data;
    const foto = base.decisiones.find((x) => x.lamina_id === "jeans-bermudas" && x.tipo === "aprobacion")?.foto;
    const { pesosSiguienteDeFoto } = await import("@/lib/mesa/decisiones");
    const { repartirPorPesos, unidadesPorMixLamina } = await import("@/lib/mesa/mix");
    const pesos = pesosSiguienteDeFoto(foto.pesos_gml, 2026, [GA, GB]);
    expect(pesos).not.toBeNull();
    const porGml = new Map(Object.entries(foto.mix_por_gml as Record<string, Record<string, number>>).map(([g, m]) => [g, new Map(Object.entries(m))]));
    const esperado = unidadesPorMixLamina(repartirPorPesos(l.total_vigente_siguiente.valor, pesos!), porGml);
    for (const a of l.agrupaciones as Json[]) expect([a.nombre, a.unidades_siguiente]).toEqual([a.nombre, esperado.get(a.agrupacion_marca_id) ?? 0]);
    expect((l.agrupaciones as Json[]).reduce((s, a) => s + a.unidades_siguiente, 0)).toBe(l.total_vigente_siguiente.valor);
  });

  it("el aviso ritmo_acotado llega con su texto en la fila de la tienda (hallazgo 11 de QA)", async () => {
    // Con ritmo_min = 0,9 el ritmo de T2 en G1 queda acotado (variante de §5.1.4 en mesa.motor.test.ts).
    rolActual.rol = "admin";
    expect((await recalcular({ anio: 2026, parametros: { ritmo_min: 0.9 } })).s).toBe(201);
    const d = (await lamina("polos-alfa")).j.data;
    const t2 = (d.tiendas as Json[]).find((t) => t.tienda_id === T2);
    expect(t2?.avisos).toEqual(expect.arrayContaining([expect.objectContaining({ codigo: "ritmo_acotado", texto: expect.stringMatching(/límite permitido/) })]));
  });

  it("importador con un archivo de otro año: mensaje con los dos años (anio_distinto si es futuro, anio_solo_lectura si es pasado) (hallazgo 10 de QA)", async () => {
    rolActual.rol = "admin";
    // E1c: el archivo de decisiones; el año sale de las claves (d{aa} del cierre, d{aa+1} del siguiente con tiendas y benavides).
    const doc = (aa: number) => ({ gen: "HOMBRE", mundo: "URBANO", titulo: "POLOS", at: "2026-11-20T10:00:00Z", por: "javier", [`d${aa}`]: { src: "claudio", val: 100 }, [`d${aa + 1}`]: { src: "claudio", tiendas: 90, benavides: 10, val: 100 } });
    const cuerpo = (aa: number) => ({ simular: true, archivo: { nombre: "decisiones.json", huella: "a".repeat(64) }, decisiones: [{ id: "h-urbano-polos", ...doc(aa) }], usuarios: [] });
    const fut = await leer(await postPrevisualizar(pedir("/api/mesa/importar/previsualizar", cuerpo(27))));
    expect([fut.s, fut.j.codigo]).toEqual([409, "anio_distinto"]);
    expect(fut.j.error).toBe("El archivo es del año 2027 y la mesa abierta es la de 2026: se podrá importar cuando se publique enero de 2027.");
    const pas = await leer(await postPrevisualizar(pedir("/api/mesa/importar/previsualizar", cuerpo(25))));
    expect([pas.s, pas.j.codigo]).toEqual([409, "anio_solo_lectura"]);
    expect(pas.j.error).toMatch(/^El archivo es del año 2025 y la mesa abierta es la de 2026/);
  });

  it("retirar con nota corta: 400 nota_requerida con el mensaje, sin «nota:» (hallazgo 6 de QA)", async () => {
    const r = await retirar("polos-alfa", { anio: 2026, version_vista: 0, nota: "corta" });
    expect([r.s, r.j.codigo, r.j.error]).toEqual([400, "nota_requerida", "Con otra cifra (o al retirar) la nota es obligatoria: al menos 10 caracteres."]);
  });
  it("exportar (E1b): las láminas del grupo con el MISMO detalle de la pantalla, sin la ventana flotante ni lo que solo sirve en pantalla", async () => {
    const det = await lamina("polos-alfa");
    const r = await leer(await getExportar(pedir("/api/mesa/exportar?anio=2026&grupo=hombre")));
    expect(r.s).toBe(200);
    expect(r.j.data.grupo).toBe("hombre");
    const l = (r.j.data.laminas as Json[]).find((x) => x.id === "polos-alfa");
    expect(l).toBeDefined();
    expect(l?.siguiente).toEqual(det.j.data.siguiente);
    expect(l?.tiendas).toEqual(det.j.data.tiendas);
    expect(l).not.toHaveProperty("comparacion");
    expect(l).not.toHaveProperty("puede_editar");
    expect((l?.agrupaciones as Json[]).every((a) => a.detalle === null)).toBe(true);
    const mal = await leer(await getExportar(pedir("/api/mesa/exportar?anio=2026&grupo=otro")));
    expect(mal.s).toBe(400);
  });
});
