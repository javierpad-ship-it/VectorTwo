import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { normalizarArchivoDecisiones } from "@/lib/mesa/importar-decisiones";
import { ARCHIVO_DECISIONES, ESPERADO, extenderMundo, GM_RI_PIJ, GM_URB_PIJ } from "./mesa.importar.fixture";

/**
 * E1c · importador «solo decisiones» de punta a punta por las rutas reales (ficha «Láminas desde Vector2», §3.1, §5.2, §5.4 R44–R51, R61 y casos
 * borde de §5.5), con la base falsa de `mesa.qa.mundo.ts` y el archivo sintético de §6.1 (`mesa.importar.fixture.ts`). Cifras inventadas.
 */

const rolActual = vi.hoisted(() => ({ rol: "admin" as "admin" | "planner" }));
const lecturasVenta = vi.hoisted(() => ({ gml: [] as string[][] }));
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
  return {
    leerVentaSeguimiento: async (_d: unknown, p: Parameters<typeof ventaSeguimientoFalsa>[0]) => {
      lecturasVenta.gml.push([...p.gml_ids]);
      return { data: ventaSeguimientoFalsa(p), error: null };
    },
  };
});
vi.mock("@/lib/arbol/consultas", async () => {
  const { GENEROS, MUNDOS, LINEAS, NODOS } = await import("./mesa.qa.mundo");
  return {
    cargarEstadoArbol: async () => ({ estado: { generos: GENEROS, mundos: MUNDOS, lineas: LINEAS, nodos: NODOS.map((n) => ({ id: n.id, genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: n.linea_id, activo: n.activo })), equivalencias: [] }, error: null }),
    leerTodo: async () => ({ data: [], error: null }),
  };
});
/** Gancho de un solo uso sobre la lectura de corridas (para colar un «Recalcular Claudio» entre la primera lectura del importe y su candado). */
const ganchoCorridas = vi.hoisted(() => ({ una: null as null | (() => Promise<void>) }));
vi.mock("@/lib/mesa/consultas", async () => {
  // Se envuelve en el mismo objeto (no una copia): otras pruebas de este archivo cambian funciones de `consultasFalsas` sobre la marcha.
  const f = (await import("./mesa.qa.mundo")).consultasFalsas;
  const leerCorridas = f.leerCorridasDelAnio;
  f.leerCorridasDelAnio = async (...a: Parameters<typeof leerCorridas>) => {
    const r = await leerCorridas(...a);
    const g = ganchoCorridas.una;
    ganchoCorridas.una = null;
    if (g) await g();
    return r;
  };
  return f;
});
vi.mock("@/lib/mesa/servicio-stock", async (original) => ({ ...(await original<object>()), leerContextoStock: async () => ({ data: null, respuesta: null }) }));

const { base, reiniciar, NODOS, GEN_M, G1, G5, T1, T2, T3, T4, T5, USUARIOS, sha } = await import("./mesa.qa.mundo");
const { POST: postCorridas } = await import("@/app/api/mesa/corridas/route");
const { POST: postPrevia } = await import("@/app/api/mesa/importar/previsualizar/route");
const { POST: postImportar } = await import("@/app/api/mesa/importar/route");
const { GET: getLamina } = await import("@/app/api/mesa/laminas/[id]/route");
const { GET: getVersiones } = await import("@/app/api/mesa/laminas/[id]/versiones/route");
const { vaciarCachesMesa } = await import("@/lib/mesa/servicio");
const { conCandadoMesa } = await import("@/lib/mesa/candado");
const { esImportada } = await import("@/lib/mesa/decisiones");

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- respuestas JSON de la API en la prueba
const pedir = (ruta: string, cuerpo: unknown) => new NextRequest(`http://localhost${ruta}`, { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async (r: Response) => ({ s: r.status, j: (await r.json()) as Json });
const nodo = (nombre: string, genero = "00000000-0000-4000-8000-00000000f001") => NODOS.find((n) => n.nombre === nombre && n.genero_id === genero)!.id;
const vinculoDe = (g: string) => base.vinculos.find((v) => v.activo && v.gml_id === g) ?? null;

extenderMundo();
/** Lo que el navegador manda: los documentos del archivo único (`normalizarArchivoDecisiones`, la misma función de la pantalla). */
const leidas = normalizarArchivoDecisiones("decisiones.json", ARCHIVO_DECISIONES);
const DOCUMENTOS = leidas.flatMap((l) => ("error" in l.resultado ? [] : [l.resultado.documento]));
const ARCHIVO = { nombre: "decisiones.json", huella: sha(JSON.stringify(ARCHIVO_DECISIONES)) };
const USUARIOS_OK = [
  { por: "javier", perfil_id: USUARIOS.admin.id },
  { por: "luisa", perfil_id: USUARIOS.planner.id },
];
const cuerpo = (extra: Json = {}) => ({ simular: true, archivo: ARCHIVO, decisiones: DOCUMENTOS, usuarios: USUARIOS_OK, ...extra });
const previa = async (extra: Json = {}) => leer(await postPrevia(pedir("/api/mesa/importar/previsualizar", cuerpo(extra))));
const importar = async (huella: string, extra: Json = {}) => leer(await postImportar(pedir("/api/mesa/importar", cuerpo({ simular: false, huella_previa: huella, ...extra }))));
const lamina = async (id: string) => leer(await getLamina(new NextRequest(`http://localhost/api/mesa/laminas/${id}?anio=2026`), { params: Promise.resolve({ id }) }));
const versiones = async (id: string) => leer(await getVersiones(new NextRequest(`http://localhost/api/mesa/laminas/${id}/versiones?anio=2026`), { params: Promise.resolve({ id }) }));
const fila = (vp: Json, id: string) => (vp.j.data.decisiones as Json[]).find((d) => d.id === id)!;

/** La mesa de QA con la «Otras» de Mujer (con el GML urbano de pijamas, el del caso [D9]) y una corrida motor vigente. */
async function prepararMesa() {
  rolActual.rol = "admin";
  base.laminas.push({ id: "m-otras", genero_id: GEN_M, mundo_id: null, titulo: "Otras líneas menores", es_otras: true, nota: null, luis_grupo: null, orden: null, origen: "mesa", dividida_de: null, version_composicion: 1, activo: true });
  base.vinculos.push({ id: "v-m-urb-pij", lamina_id: "m-otras", gml_id: GM_URB_PIJ, rol: "propio", destino_gml_id: null, activo: true });
  // Vector2 de hoy de las casacas urbanas (G5): distinto de lo aprobado en el prototipo con fuente Vector2.
  base.v2.push({ gml_id: G5, anio: 2026, tienda_id: null, bloque: "base", subbloque: null, u: 380 }, { gml_id: G5, anio: 2027, tienda_id: null, bloque: "base", subbloque: null, u: 410 });
  const r = await leer(await postCorridas(pedir("/api/mesa/corridas", { anio: 2026 })));
  expect(r.s).toBe(201);
  vaciarCachesMesa();
}
const vigente = () => base.corridas.find((c) => c.origen === "motor" && c.activo)!;
const suma = (o: Record<string, number>, ids?: string[]) => Object.entries(o).reduce((s, [k, v]) => s + (ids && !ids.includes(k) ? 0 : v), 0);

beforeEach(() => {
  ganchoCorridas.una = null;
  reiniciar("mesa");
  vaciarCachesMesa();
  lecturasVenta.gml = [];
  rolActual.rol = "admin";
});

describe("el archivo de §6.1 (forma real)", () => {
  it("el archivo único da un documento por lámina del prototipo; la entrada «version» se ignora con nota", () => {
    expect(leidas.find((l) => l.etiqueta === "decisiones.json › version")?.resultado).toEqual({ error: "decisiones.json › version: no es un documento de decisión (se ignora)." });
    expect(DOCUMENTOS.map((d) => d.id).sort()).toEqual(Object.keys(ARCHIVO_DECISIONES).filter((k) => k !== "version").sort());
  });
});

describe("orden y corrida (R50, §5.5)", () => {
  it("sin corrida vigente → 409 sin_corrida; sin láminas propias → 409 sin_catalogo; el planner no entra (lo prueba api.guards)", async () => {
    const a = await previa();
    expect([a.s, a.j.codigo]).toEqual([409, "sin_corrida"]);
    reiniciar("importar");
    expect((await leer(await postCorridas(pedir("/api/mesa/corridas", { anio: 2026 })))).s).toBe(201);
    vaciarCachesMesa();
    const b = await previa();
    expect([b.s, b.j.codigo]).toEqual([409, "sin_catalogo"]);
    expect(b.j.error).toMatch(/lámina/);
  });

  it("R49: el datos.json del prototipo → 400 archivo_no_admitido sin leer la base; años mezclados en un documento también", async () => {
    await prepararMesa();
    const llamadas = base.llamadas.length;
    const d = await leer(await postPrevia(pedir("/api/mesa/importar/previsualizar", { simular: true, archivo: ARCHIVO, meta: { corte: "2026-11-30" }, laminas: [], decisiones: [], usuarios: [] })));
    expect([d.s, d.j.codigo]).toEqual([400, "archivo_no_admitido"]);
    expect(d.j.error).toBe("Este archivo es el datos.json del prototipo: ya no se importa. Sube el archivo de decisiones.");
    expect(base.llamadas.length).toBe(llamadas);
    const mezcla = { id: "h-x", gen: "HOMBRE", mundo: "URBANO", titulo: "POLOS", d26: { src: "claudio", val: 1 }, d28: { src: "claudio", tiendas: 1, benavides: 0, val: 1 }, por: "javier", at: "2026-11-20T15:00:00Z" };
    const m = await leer(await postPrevia(pedir("/api/mesa/importar/previsualizar", { simular: true, archivo: ARCHIVO, decisiones: [mezcla], usuarios: [] })));
    expect([m.s, m.j.codigo]).toEqual([400, "archivo_no_admitido"]);
    // Una clave que no es del formato → 400 de forma (sin código).
    const raro = await leer(await postPrevia(pedir("/api/mesa/importar/previsualizar", { simular: true, archivo: ARCHIVO, decisiones: [{ ...mezcla, d28: undefined, lam: 1 }], usuarios: [] })));
    expect([raro.s, raro.j.codigo ?? null]).toEqual([400, null]);
    expect(raro.j.error).toMatch(/clave que no existe \(lam\)/);
  });

  it("R58: con el candado tomado, la vista previa y el importe → 409 calculo_en_curso sin leer la base", async () => {
    await prepararMesa();
    await conCandadoMesa(2026, async () => {
      const a = await previa();
      const b = await importar("0".repeat(64));
      expect([a.s, a.j.codigo, b.s, b.j.codigo]).toEqual([409, "calculo_en_curso", 409, "calculo_en_curso"]);
      return { data: null, respuesta: null };
    });
  });
});

describe("vista previa del archivo de §6.1 (R44, R45, R61, §5.5)", () => {
  it("decisiones, huérfanas, láminas y usuarios", async () => {
    await prepararMesa();
    const vp = await previa({ usuarios: [] });
    expect(vp.s).toBe(200);
    const d = vp.j.data;
    expect(d.anio).toBe(2026);
    expect(d.corrida).toEqual({ id: vigente().id, k_prima: "2026-11" });
    expect((d.decisiones as Json[]).map((x) => x.id)).toEqual(ESPERADO.decisiones);
    expect((d.huerfanas as Json[]).map((h) => [h.id, h.motivo])).toEqual(ESPERADO.huerfanas);
    // mundo compuesto: sin candidatos (nunca «Asignar a…»); línea no encontrada: con los candidatos del género y mundo.
    expect((d.huerfanas as Json[]).filter((h) => h.motivo === "mundo_compuesto").every((h) => h.candidatos.length === 0)).toBe(true);
    expect((d.huerfanas as Json[]).find((h) => h.id === "h-buzos")!.candidatos.map((c: Json) => c.nombre)).toEqual(expect.arrayContaining(["URBANO · POLOS", "URBANO · SHORTS"]));
    expect(d.laminas).toEqual({ nuevas: 6, promovidas: 1, otras_vacias: ["m-otras", "otras-urbano"] });
    expect(d.ya_importadas).toEqual([]);
    expect(d.con_versiones_posteriores).toEqual([]);
    expect(d.repetida).toBe(false);
    expect(d.huella_previa).toMatch(/^[0-9a-f]{64}$/);
    // Usuarios del prototipo (por ∪ ajustado_por) con cuántas decisiones firmó cada uno; ninguno coincide con un perfil → sin propuesta.
    expect(d.usuarios).toEqual([
      { por: "javier", decisiones: 4, perfil_id: null },
      { por: "luisa", decisiones: 4, perfil_id: null },
    ]);
    expect((d.perfiles as Json[]).map((p) => p.rol).sort()).toEqual(["admin", "planner", "planner"]);
    // Los usuarios elegidos no cambian la huella (se piden al importar).
    expect((await previa()).j.data.huella_previa).toBe(d.huella_previa);
  });

  it("R44: el destino sale de (gen, mundo, título), nunca del id; plural → «verificar»; la propia existente se reutiliza", async () => {
    await prepararMesa();
    const vp = await previa();
    const polos = fila(vp, "polos-alfa-v1");
    expect(polos).toMatchObject({ lamina_id: "polos-alfa", lamina_nueva: false, gml: { id: G1, nombre: "URBANO · POLOS" }, resolucion: "exacta", tipo: "aprobacion" });
    expect(fila(vp, "h-short")).toMatchObject({ lamina_id: "h-urbano-shorts", lamina_nueva: true, resolucion: "plural" });
    expect(fila(vp, "h-casacas-urbano")).toMatchObject({ lamina_id: "h-urbano-casacas", lamina_nueva: true, gml: { id: G5 } });
    // Cambiar todos los ids del archivo no cambia ningún destino.
    const otros = DOCUMENTOS.map((x) => ({ ...x, id: `zz-${x.id}` }));
    const vp2 = await previa({ decisiones: otros });
    expect((vp2.j.data.decisiones as Json[]).map((x) => [x.id.slice(3), x.lamina_id])).toEqual((vp.j.data.decisiones as Json[]).map((x) => [x.id, x.lamina_id]));
  });

  it("R45: Σ Y+1 en tiendas actuales = d27.tiendas, ajustadas exactas, apertura = benavides; Σ cierre = d26 salvo el piso; todo entero ≥ 0", async () => {
    await prepararMesa();
    const vp = await previa();
    const p = fila(vp, "polos-alfa-v1");
    expect(p.aprobado).toEqual({ cierre: 3000, tiendas: 2600, aperturas: 200 });
    expect(p.fuente).toEqual({ cierre: "claudio", siguiente: "claudio" });
    const sig = p.por_tienda.siguiente as Json[];
    const cie = p.por_tienda.cierre as Json[];
    expect(sig.map((t) => t.codigo)).toEqual(["T1", "T2", "T3", "T4", "T5"]);
    expect(sig.filter((t) => t.origen !== "apertura").reduce((s, t) => s + t.u, 0)).toBe(2600);
    expect(sig.find((t) => t.tienda_id === T2)).toMatchObject({ u: 800, origen: "ajustada" });
    expect(sig.find((t) => t.tienda_id === T5)).toMatchObject({ u: 200, origen: "apertura" });
    expect(sig.find((t) => t.tienda_id === T1)!.origen).toBe("repartida");
    expect(cie.find((t) => t.tienda_id === T2)).toMatchObject({ u: 700, origen: "ajustada" });
    if (!(p.avisos as string[]).includes("cierre_menor_que_vendido")) expect(cie.reduce((s, t) => s + t.u, 0)).toBe(3000);
    expect([...sig, ...cie].every((t) => Number.isInteger(t.u) && t.u >= 0)).toBe(true);
    expect(p.ajustadas).toEqual({ cierre: 1, siguiente: 1 });
    expect(p.repartidas).toEqual({ cierre: 3, siguiente: 3 });
    expect(p.metodo).toBe("claudio");
    expect(p.claudio_hoy.siguiente).toBeGreaterThan(0);
    expect(p.fecha_origen).toBe("2026-11-20T15:00:00Z");
    expect(p.por).toBe("javier");
    expect(p.avisos).toContain("mix_normalizado");
  });

  it("§5.5: Luis, Vector2 distinto, repartidas en 0, apertura ajustada, exceden el total, ajustada después, tienda cerrada, solo ajustes, lámina chica", async () => {
    await prepararMesa();
    const vp = await previa();
    const short = fila(vp, "h-short");
    expect(short.avisos).toEqual(expect.arrayContaining(["fuente_luis", "repartidas_en_cero"]));
    const ss = short.por_tienda.siguiente as Json[];
    expect(ss.map((t) => [t.codigo, t.u, t.origen])).toEqual([
      ["T1", 100, "ajustada"],
      ["T2", 60, "ajustada"],
      ["T3", 0, "repartida"],
      ["T4", 0, "repartida"],
      ["T5", 20, "apertura"],
    ]);
    // Sin Claudio (GML sin venta en la corrida): el cierre se reparte por venta de 12 meses o en partes iguales, con aviso.
    expect(short.avisos).toContain("reparto_sin_claudio");
    expect((short.por_tienda.cierre as Json[]).reduce((s, t) => s + t.u, 0)).toBe(150);
    expect(short.avisos).toContain("lamina_chica");
    expect(fila(vp, "h-casacas-urbano").avisos).toContain("vector2_distinto");
    const b = fila(vp, "h-poleras-casual-b");
    expect(b.avisos).toEqual(expect.arrayContaining(["ajustes_exceden_total", "ajustada_despues"]));
    expect(b.fecha_origen).toBe("2026-11-25T10:00:00Z");
    expect(b.por).toBe("javier");
    expect(fila(vp, "h-pijamas-casual").avisos).toContain("ajuste_tienda_fuera");
    expect(fila(vp, "h-pijamas-casual").mal_clasificado).toBeNull(); // R61: una línea en dos mundos fuera de la lista no se premarca
    const aj = fila(vp, "h-poleras-ajustes");
    expect(aj).toMatchObject({ tipo: "ajustes", fuente: null, aprobado: null, metodo: null, fecha_origen: "2026-11-22T10:00:00Z", por: "luisa", lamina_nueva: true });
    expect(aj.por_tienda.siguiente).toEqual([expect.objectContaining({ tienda_id: T1, u: 30, origen: "ajustada" })]);
    expect(aj.repartidas).toEqual({ cierre: 0, siguiente: 0 });
  });

  it("R61 [D9]: el GML urbano de pijamas de Mujer sale premarcado como mal clasificado de la lámina RI; desmarcado (asignación solo con el propio) no se mueve", async () => {
    await prepararMesa();
    const vp = await previa();
    const ri = fila(vp, "m-pijamas-ri");
    expect(ri).toMatchObject({ lamina_id: "m-ri-pijamas", lamina_nueva: true, gml: { id: GM_RI_PIJ }, mal_clasificado: { gml_id: GM_URB_PIJ, nombre: "URBANO · PIJAMAS", premarcado: true } });
    // Desmarcado: el admin manda la asignación solo con el propio → la vista lo muestra desmarcado y la «Otras» de Mujer no se vacía.
    const des = await previa({ asignaciones: [{ decision_id: "m-pijamas-ri", gmls: [{ gml_id: GM_RI_PIJ, rol: "propio" }] }] });
    expect(des.s).toBe(200);
    expect(fila(des, "m-pijamas-ri")).toMatchObject({ resolucion: "asignada", mal_clasificado: { gml_id: GM_URB_PIJ, premarcado: false } });
    expect(des.j.data.laminas.otras_vacias).toEqual(["otras-urbano"]);
    expect(des.j.data.huella_previa).not.toBe(vp.j.data.huella_previa);
    const imp = await importar(des.j.data.huella_previa, { asignaciones: [{ decision_id: "m-pijamas-ri", gmls: [{ gml_id: GM_RI_PIJ, rol: "propio" }] }] });
    expect(imp.s).toBe(201);
    expect(imp.j.data.mal_clasificados).toBe(0);
    expect(vinculoDe(GM_URB_PIJ)).toMatchObject({ lamina_id: "m-otras", rol: "propio" });
    expect(base.decisiones.find((x) => x.lamina_id === "m-ri-pijamas")!.gml_ids).toEqual([GM_RI_PIJ]);
  });

  it("asignaciones: «no importar» la deja huérfana; una a una decisión que no existe o de mundo compuesto → 400 asignacion_invalida", async () => {
    await prepararMesa();
    const no = await previa({ asignaciones: [{ decision_id: "h-short", gmls: null }] });
    expect((no.j.data.huerfanas as Json[]).find((h) => h.id === "h-short")?.motivo).toBe("no_importar");
    const x = await previa({ asignaciones: [{ decision_id: "nadie", gmls: null }] });
    expect([x.s, x.j.codigo]).toEqual([400, "asignacion_invalida"]);
    const c = await previa({ asignaciones: [{ decision_id: "h-compuesta-1", gmls: [{ gml_id: G5, rol: "propio" }] }] });
    expect([c.s, c.j.codigo]).toEqual([400, "asignacion_invalida"]);
    // Asignar la huérfana «buzos» a un GML candidato la importa como «asignada».
    const a = await previa({ asignaciones: [{ decision_id: "h-buzos", gmls: [{ gml_id: nodo("CASUAL · CASACAS"), rol: "propio" }] }] });
    expect(fila(a, "h-buzos")).toMatchObject({ resolucion: "asignada", lamina_id: "h-casual-casacas" });
  });

  it("un mal clasificado asignado que no se puede mover (su lámina tiene versiones) → 409 destino_invalido", async () => {
    await prepararMesa();
    base.decisiones.push({ id: "d-m", lamina_id: "m-otras", anio: 2026, version: 1, tipo: "ajustes", origen: "mesa", corrida_id: vigente().id, proyeccion_id: null, gml_ids: [GM_URB_PIJ], tiendas: { cierre: {}, siguiente: {} }, mix: {}, eqmix: {}, perfil_id: USUARIOS.planner.id, usuario_nombre: "Planner P.", rol: "planner", created_at: "2026-12-01T10:00:00Z", fecha_origen: null });
    // Premarcado (sin asignación): va desmarcado con aviso.
    const vp = await previa();
    expect(fila(vp, "m-pijamas-ri")).toMatchObject({ mal_clasificado: { gml_id: GM_URB_PIJ, premarcado: false } });
    expect(fila(vp, "m-pijamas-ri").avisos).toContain("mal_clasificado_no_movible");
    const r = await previa({ asignaciones: [{ decision_id: "m-pijamas-ri", gmls: [{ gml_id: GM_RI_PIJ, rol: "propio" }, { gml_id: GM_URB_PIJ, rol: "mal_clasificado" }] }] });
    expect([r.s, r.j.codigo, r.j.decision_id, r.j.gml_id]).toEqual([409, "destino_invalido", "m-pijamas-ri", GM_URB_PIJ]);
  });
});

describe("importar (R47, R48, R50, R51)", () => {
  it("sin perfiles para los usuarios → 409 usuarios_sin_perfil con la lista; huella distinta → 409 vista_previa_distinta; otra corrida → 409 sin_corrida", async () => {
    await prepararMesa();
    const vp = await previa();
    const h = vp.j.data.huella_previa as string;
    const sin = await importar(h, { usuarios: [{ por: "javier", perfil_id: USUARIOS.admin.id }] });
    expect([sin.s, sin.j.codigo, sin.j.usuarios]).toEqual([409, "usuarios_sin_perfil", ["luisa"]]);
    const comprador = await importar(h, { usuarios: [...USUARIOS_OK.slice(0, 1), { por: "luisa", perfil_id: USUARIOS.comprador.id }] });
    expect(comprador.j.codigo).toBe("usuarios_sin_perfil");
    const otra = await importar(`${h.slice(0, 16)}${"0".repeat(48)}`);
    expect([otra.s, otra.j.codigo]).toEqual([409, "vista_previa_distinta"]);
    // Se recalcula Claudio con otros parámetros entre la vista previa y el importe: la vigente cambió.
    expect((await leer(await postCorridas(pedir("/api/mesa/corridas", { anio: 2026, parametros: { ritmo_min: 0.9 } })))).s).toBe(201);
    vaciarCachesMesa();
    const c = await importar(h);
    expect([c.s, c.j.codigo]).toEqual([409, "sin_corrida"]);
    expect(base.decisiones).toEqual([]);
  });

  it("un «Recalcular Claudio» que termina entre la primera lectura y el candado → 409 sin_corrida sin escribir nada (R-I9)", async () => {
    await prepararMesa();
    const vp = await previa();
    const h = vp.j.data.huella_previa as string;
    const laminasAntes = base.laminas.map((l) => [l.id, l.activo]);
    const vinculosAntes = base.vinculos.map((v) => [v.id, v.lamina_id, v.activo]);
    // La primera lectura de corridas del importe ve la vigente vieja; justo después termina otra corrida (con otros parámetros).
    ganchoCorridas.una = async () => {
      expect((await leer(await postCorridas(pedir("/api/mesa/corridas", { anio: 2026, parametros: { ritmo_min: 0.9 } })))).s).toBe(201);
      vaciarCachesMesa();
    };
    const c = await importar(h);
    expect(ganchoCorridas.una).toBeNull();
    expect([c.s, c.j.codigo]).toEqual([409, "sin_corrida"]);
    expect(base.decisiones).toEqual([]);
    expect(base.laminas.map((l) => [l.id, l.activo])).toEqual(laminasAntes);
    expect(base.vinculos.map((v) => [v.id, v.lamina_id, v.activo])).toEqual(vinculosAntes);
  });

  it("dos decisiones con el mismo id → 400 desde el esquema, antes de leer la base", async () => {
    await prepararMesa();
    const a = DOCUMENTOS.find((d) => d.id === "polos-alfa-v1")!;
    const b = { ...DOCUMENTOS.find((d) => d.id === "h-casacas-urbano")!, id: "polos-alfa-v1" };
    const r = await leer(await postPrevia(pedir("/api/mesa/importar/previsualizar", cuerpo({ decisiones: [a, b] }))));
    expect(r.s).toBe(400);
    expect(JSON.stringify(r.j)).toMatch(/dos decisiones con el id «polos-alfa-v1»/);
  });

  it("importa el archivo: láminas, promociones, [D9], grupos y una versión por lámina que cita la vigente con fecha_origen; segunda pasada no escribe nada", async () => {
    await prepararMesa();
    const vp = await previa();
    lecturasVenta.gml = [];
    const imp = await importar(vp.j.data.huella_previa);
    expect(imp.s).toBe(201);
    expect(imp.j.data).toEqual({ repetida: false, decisiones: 7, laminas_creadas: 6, promovidos: 1, mal_clasificados: 1, otras_desactivadas: 2, grupos: 2, ya_importadas: 0, omitidas: [] });
    // R48: UNA lectura de la venta por agrupación (las dos llamadas de ventaPorAgrupacion) con la unión de los GML de las aprobaciones.
    expect(lecturasVenta.gml.length).toBe(2);
    expect(lecturasVenta.gml[0]).toEqual(lecturasVenta.gml[1]);
    expect(lecturasVenta.gml[0]).toEqual(expect.arrayContaining([G1, G5, GM_RI_PIJ, GM_URB_PIJ]));
    // R50: toda decisión cita la vigente, lleva fecha_origen y cumple «importada».
    const ds = base.decisiones;
    expect(ds).toHaveLength(7);
    expect(ds.every((x) => x.corrida_id === vigente().id && x.fecha_origen !== null && x.version === 1 && esImportada({ origen: x.origen, fecha_origen: x.fecha_origen }))).toBe(true);
    expect(base.llamadas.filter((l) => l.startsWith("registrar:")).every((l) => l.endsWith(":0"))).toBe(true);
    const aj = ds.find((x) => x.lamina_id === "h-urbano-poleras")!;
    expect(aj).toMatchObject({ tipo: "ajustes", fecha_origen: "2026-11-22T10:00:00Z", perfil_id: USUARIOS.planner.id, foto: null, tiendas: { cierre: {}, siguiente: { [T1]: 30 } } });
    // Láminas: la promovida desde la «Otras», la de RI con su mal clasificado; las «Otras» vacías quedan inactivas.
    expect(vinculoDe(G5)).toMatchObject({ lamina_id: "h-urbano-casacas", rol: "propio" });
    expect(vinculoDe(GM_URB_PIJ)).toMatchObject({ lamina_id: "m-ri-pijamas", rol: "mal_clasificado", destino_gml_id: GM_RI_PIJ });
    expect(ds.find((x) => x.lamina_id === "m-ri-pijamas")!.gml_ids).toEqual([GM_RI_PIJ, GM_URB_PIJ].sort());
    expect(base.laminas.filter((l) => ["otras-urbano", "m-otras"].includes(l.id)).map((l) => l.activo)).toEqual([false, false]);
    expect(base.laminas.find((l) => l.id === "h-urbano-shorts")).toMatchObject({ activo: true, es_otras: false, titulo: "Shorts", nota: expect.stringMatching(/^Creada al importar la decisión del prototipo/) });
    // R-I7: los grupos del eqmix, el que empieza por «Resto» es es_resto; el eqmix se guarda por id de grupo.
    const grupos = base.grupos.filter((g) => g.lamina_id === "h-urbano-casacas");
    expect(grupos.map((g) => [g.grupo, g.es_resto])).toEqual([
      ["Básicos", false],
      ["Resto de casacas", true],
    ]);
    const cas = ds.find((x) => x.lamina_id === "h-urbano-casacas")!;
    expect(cas.eqmix).toEqual({ [grupos[0].id]: 60, [grupos[1].id]: 40 });
    expect(cas.foto.eqmix_efectivo).toEqual({ [grupos[0].id]: 60, [grupos[1].id]: 40 });
    // R48: fijadas que suman 120 → normalizadas a 100 en la foto, mix_origen «prototipo».
    const polos = ds.find((x) => x.lamina_id === "polos-alfa")!;
    expect(polos.foto).toMatchObject({ mix_origen: "prototipo", mix_normalizado: true });
    expect(Object.values(polos.foto.mix_efectivo as Record<string, number>).reduce((s, x) => s + x, 0)).toBeCloseTo(100, 1);
    expect(polos.nota).toBe("Aprobada en la reunión de noviembre · importada del prototipo");
    expect(ds.find((x) => x.lamina_id === "h-urbano-shorts")!.nota).toBe("Nota de la división: Se separó de la lámina de polos y shorts · importada del prototipo");
    expect(ds.find((x) => x.lamina_id === "h-casual-poleras")!.nota).toMatch(/^ajustada en el prototipo el 28\/11\/2026 por luisa · importada del prototipo$/);
    // R-I4: tiendas = el vector completo; la foto lo repite y lleva el reparto.
    expect(polos.tiendas.siguiente[T2]).toBe(800);
    expect(suma(polos.tiendas.siguiente, [T1, T2, T3, T4])).toBe(2600);
    expect(polos.tiendas.siguiente[T5]).toBe(200);
    expect(polos.d_siguiente).toEqual({ fuente: "claudio", tiendas: 2600, aperturas: 200, valor: 2800 });
    expect(polos.foto.vector.siguiente).toEqual(polos.tiendas.siguiente);
    expect(polos.foto.reparto).toEqual({ origen: "importado", ajustadas: { cierre: [T2], siguiente: [T2, T5].sort() }, metodo: { cierre: "claudio", siguiente: "claudio" } });

    // R51: segunda pasada → 0 versiones y 0 grupos nuevos, 200 repetida.
    vaciarCachesMesa();
    const vp2 = await previa();
    expect(vp2.j.data.decisiones).toEqual([]);
    expect([...vp2.j.data.ya_importadas].sort()).toEqual(ESPERADO.decisiones);
    expect(vp2.j.data.repetida).toBe(true);
    const [nd, ng, nl] = [base.decisiones.length, base.grupos.length, base.laminas.length];
    const imp2 = await importar(vp2.j.data.huella_previa);
    expect([imp2.s, imp2.j.data.repetida, imp2.j.data.decisiones, imp2.j.data.grupos, imp2.j.data.ya_importadas]).toEqual([200, true, 0, 0, 7]);
    expect([base.decisiones.length, base.grupos.length, base.laminas.length]).toEqual([nd, ng, nl]);
  });

  it("R47: el detalle de la aprobada importada muestra lo escrito (tiendas = foto), «repartida al importar», el aviso de Claudio del prototipo e importada en versiones", async () => {
    await prepararMesa();
    const vp = await previa();
    expect((await importar(vp.j.data.huella_previa)).s).toBe(201);
    vaciarCachesMesa();
    const r = await lamina("polos-alfa");
    expect(r.s).toBe(200);
    const d = r.j.data;
    const escrita = base.decisiones.find((x) => x.lamina_id === "polos-alfa")!;
    expect(d.decision).toMatchObject({ version: 1, tipo: "aprobacion", importada: true, fecha_origen: "2026-11-20T15:00:00Z" });
    expect(d.aprobacion_vigente).toMatchObject({ importada: true, siguiente: { tiendas: 2600, aperturas: 200 } });
    expect(d.repartidas_al_importar).toEqual({ cierre: [T1, T3, T4].sort(), siguiente: [T1, T3, T4].sort() });
    expect(d.avisos).toEqual(expect.arrayContaining([expect.objectContaining({ codigo: "importada_claudio_prototipo" })]));
    // La tabla por tienda: lo final de cada tienda actual de Y+1 es el vector de la foto.
    for (const t of d.tiendas as Json[]) if ([T1, T2, T3, T4].includes(t.tienda_id)) expect(t.siguiente.final).toBe(escrita.foto.vector.siguiente[t.tienda_id]);
    const v = await versiones("polos-alfa");
    expect(v.s).toBe(200);
    expect((v.j.data.versiones as Json[])[0]).toMatchObject({ version: 1, importada: true });
    // La de solo ajustes también es importada; sin aprobación no hay «repartidas al importar».
    const aj = (await lamina("h-urbano-poleras")).j.data;
    expect(aj.decision).toMatchObject({ tipo: "ajustes", importada: true });
    expect(aj.repartidas_al_importar).toBeNull();
  });

  it("R51: una lámina con versiones de la mesa no recibe nada (con versiones posteriores); una importación cortada se completa al repetir", async () => {
    await prepararMesa();
    base.decisiones.push({ id: "d-pa", lamina_id: "polos-alfa", anio: 2026, version: 1, tipo: "ajustes", origen: "mesa", corrida_id: vigente().id, proyeccion_id: null, gml_ids: [G1], tiendas: { cierre: {}, siguiente: { [T3]: 5 } }, mix: {}, eqmix: {}, perfil_id: USUARIOS.planner.id, usuario_nombre: "Planner P.", rol: "planner", created_at: "2026-12-01T10:00:00Z", fecha_origen: null });
    const vp = await previa();
    expect(vp.j.data.con_versiones_posteriores).toEqual(["polos-alfa-v1"]);
    expect((vp.j.data.decisiones as Json[]).map((x) => x.id)).not.toContain("polos-alfa-v1");
    // Corte a mitad: la base falla al registrar la tercera decisión; lo hecho queda y la falla se lista.
    const { consultasFalsas } = await import("./mesa.qa.mundo");
    const original = consultasFalsas.registrarDecision;
    let n = 0;
    consultasFalsas.registrarDecision = async (d: unknown, p: Record<string, unknown>) => (++n === 3 ? ({ data: null, error: { code: "57014", message: "corte", details: "", hint: "" } } as never) : original(d, p));
    try {
      const imp = await importar(vp.j.data.huella_previa);
      expect(imp.s).toBe(201);
      expect(imp.j.data.decisiones).toBe(5);
      expect(imp.j.data.omitidas).toEqual([expect.objectContaining({ motivo: "error_base", texto: expect.any(String) })]);
    } finally {
      consultasFalsas.registrarDecision = original;
    }
    vaciarCachesMesa();
    const vp2 = await previa();
    expect((vp2.j.data.decisiones as Json[]).map((x) => x.id)).toEqual([imp2Id(vp)]);
    const imp2 = await importar(vp2.j.data.huella_previa);
    expect([imp2.s, imp2.j.data.decisiones]).toEqual([201, 1]);
    expect(base.decisiones.filter((x) => x.lamina_id === "polos-alfa")).toHaveLength(1);
  });
});

/** El id de la tercera decisión de la vista previa (la que el corte dejó sin registrar). */
function imp2Id(vp: Json): string {
  return (vp.j.data.decisiones as Json[])[2].id;
}

describe("esImportada (R50)", () => {
  it("origen prototipo, o mesa / división con fecha_origen; la mesa sin fecha_origen no", () => {
    expect(esImportada({ origen: "prototipo", fecha_origen: null })).toBe(true);
    expect(esImportada({ origen: "mesa", fecha_origen: "2026-11-20T15:00:00Z" })).toBe(true);
    expect(esImportada({ origen: "division", fecha_origen: "2026-11-20T15:00:00Z" })).toBe(true);
    expect(esImportada({ origen: "mesa", fecha_origen: null })).toBe(false);
    expect(esImportada({ origen: "division", fecha_origen: null })).toBe(false);
  });
});

