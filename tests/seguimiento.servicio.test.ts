import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./direccion.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./seguimiento.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});
vi.mock("@/lib/direccion/contexto", async (original) => {
  const real = await original<typeof import("@/lib/direccion/contexto")>();
  const fx = await import("./seguimiento.fake-db");
  return { ...real, leerMaestros: async () => ({ data: fx.maestrosSeguimiento(fx.maestrosDePrueba.tiendas), respuesta: null }) };
});
vi.mock("@/lib/tiendas/estado", async (original) => {
  const soporte = await import("./direccion.soporte");
  return { ...(await original<typeof import("@/lib/tiendas/estado")>()), hoyLima: () => soporte.relojDePrueba.hoy };
});

import { NextRequest } from "next/server";
import { GET as detalleGet } from "@/app/api/seguimiento/detalle/route";
import { GET as opcionesGet } from "@/app/api/seguimiento/opciones/route";
import { GET as resumenGet } from "@/app/api/seguimiento/resumen/route";
import { GET as revisionesGet, POST as revisionesPost } from "@/app/api/seguimiento/revisiones/route";
import { GET as seguimientoGet } from "@/app/api/seguimiento/route";
import { huellaCargas } from "@/lib/curvas/huellas";
import { MENSAJE_COLA_LLENA, PLAZO_COLA_VENTA_MS, REINTENTAR_TRAS_S, semaforoVenta } from "@/lib/direccion/semaforo";
import { vaciarCachesDireccion } from "@/lib/direccion/servicio";
import { vaciarCacheMaestros } from "@/lib/direccion/contexto";
import { resumenParaTablero, vaciarCachesSeguimiento } from "@/lib/seguimiento/servicio";
import type { DetalleGmlApi, NodoSeguimientoApi, OpcionesSeguimientoApi, ResumenSeguimientoApi, RevisarRespuestaApi, RevisionApi, SeguimientoApi } from "@/lib/seguimiento/tipos-api";
import { estadoRol } from "./direccion.fake-db";
import { relojDePrueba } from "./direccion.soporte";
import { base, clienteFalso, estadoSeguimiento, maestrosDePrueba, publicar, reiniciar, republicar, sembrarCaso } from "./seguimiento.fake-db";
import { EN_TRABAJO, GEN_H, GEN_M, JEANS, LINEA_JEANS, LINEA_POLOS, POLOS, R511, REF, REF_ARCHIVADA, SHORTS, T01, T02, TIENDAS, URB } from "./seguimiento.fixture";

/**
 * Ficha 07i · servicio del seguimiento mensual con la base falsa (§8): referencia por defecto y elegibles, errores de §3.5, el registro activo de `Y`,
 * cachés (plan con `huella_proyeccion`, venta por contenido, revisiones nunca), semáforo compartido con M14, `POST` de revisiones y `/resumen` sin
 * `5xx`. Sintético.
 */

const URL = "http://localhost/api/seguimiento";
const pedir = (ruta: string, q: Record<string, string | undefined> = {}) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined) s.set(k, v);
  return new NextRequest(`${URL}${ruta}${s.toString() ? `?${s.toString()}` : ""}`);
};
const enviar = (cuerpo: unknown) => new NextRequest(`${URL}/revisiones`, { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;

async function seguimiento(q: Record<string, string | undefined> = {}): Promise<SeguimientoApi> {
  const r = await seguimientoGet(pedir("", q));
  const c = await leer<SeguimientoApi>(r);
  expect(r.status, JSON.stringify(c).slice(0, 300)).toBe(200);
  return c.data;
}
const nodo = (s: { nodos: readonly NodoSeguimientoApi[] }, ambito: NodoSeguimientoApi["ambito"], clave: string) => s.nodos.find((n) => n.ambito === ambito && n.clave === clave) as NodoSeguimientoApi;
const GM_H = `${GEN_H}.${URB}`;
const HUELLA_OCT_NOV = huellaCargas({ "2026-10": "c-2026-10-v1", "2026-11": "c-2026-11-v1" });
const NOTA = "El anual de polos salió del crecimiento viejo; se corrige en la mesa";
const cuerpo = (cambios: Record<string, unknown> = {}) => ({ referencia_id: REF, ambito: "genero_mundo", clave: GM_H, accion: "confirmar", nota: NOTA, hasta_ventana: "2026-11", huella_cargas: HUELLA_OCT_NOV, ...cambios });

const vueltas = async (n = 50) => {
  for (let i = 0; i < n; i++) await new Promise<void>((r) => setImmediate(r));
};

beforeEach(() => {
  reiniciar();
  vaciarCachesSeguimiento();
  vaciarCachesDireccion();
  vaciarCacheMaestros();
  maestrosDePrueba.tiendas = TIENDAS;
  relojDePrueba.hoy = "2026-12-05";
  estadoRol.rol = "planner";
  estadoRol.perfil = { id: "a0000008-0000-4000-8000-000000000002", email: "planner@example.com", nombre: "Planner P.", activo: true };
  sembrarCaso();
});
afterEach(() => {
  vi.useRealTimers();
  semaforoVenta.reiniciar();
});

describe("GET /api/seguimiento · la referencia por defecto (SG-A)", () => {
  it("abre la cerrada que usa Compras con W = {oct, nov}; solo el registro ACTIVO de 2026 de las filas activas (518 de plan en Polos)", async () => {
    const s = await seguimiento();
    expect(s.referencia).toMatchObject({ id: REF, estado: "cerrada", anio: 2026, hasta_periodo: "2026-09", k: 9, usa_compras: true, es_por_defecto: true });
    expect(s.ventana).toEqual({ meses: ["2026-10", "2026-11"], k_prima: "2026-11", hasta_ventana: "2026-11", huella_cargas: HUELLA_OCT_NOV, meses_faltantes: [], anio_terminado: false });
    expect(nodo(s, "gml", POLOS)).toMatchObject({ plan_ventana: 518, real_ventana: 366, diagnostico: "plan_inalcanzable", alerta: true, revision: null });
    expect(s.segmentos.map((x) => [x.clave, x.nombre, x.tipo])).toEqual([
      ["red", "Red", "red"],
      ["mismas", "Mismas tiendas", "mismas"],
      [R511, "R511 · nueva", "nueva"],
    ]);
    expect(s.fuera_del_plan).toEqual({ real_ventana: 12, tiendas: 1 });
    expect(s.excluidas).toEqual({ filas_sin_reparto: 0, anual: 0, real_ventana: 0 });
    expect(s.resumen).toMatchObject({ alertas: 6, sin_revisar: 6, rojas_sin_revisar: 3 });
    expect(s.sensibilidad[0]).toEqual({ volumen_min_gml: 300, alertas_gml: 2 });
    expect(s.avisos).toEqual([]);
    // La venta se pidió una vez, con las mismas comparables en el grupo "m" y sin detalle.
    expect(estadoSeguimiento.llamadas).toEqual([{ proyeccion_id: REF, desde: "2026-10-01", hasta: "2026-11-01", desde_ant: "2025-10-01", hasta_ant: "2025-11-01", gml_ids: null, tiendas_mismas: [T01, T02].sort(), por_mes: false }]);
  });

  it("segmentos: «Mismas tiendas» y R511 sin alertas ni revisión; un uuid que no es tienda con filas propias → 404 segmento_no_encontrado", async () => {
    const mismas = await seguimiento({ segmento: "mismas" });
    expect(mismas.nodos.some((n) => n.alerta)).toBe(false);
    expect(nodo(mismas, "gml", POLOS)).toMatchObject({ plan_ventana: 498, real_ventana: 340, por_segmento: [] });
    const r511 = await seguimiento({ segmento: R511 });
    expect(nodo(r511, "gml", POLOS)).toMatchObject({ plan_ventana: 20, real_ventana: 26, diagnostico: "venta_fuerte" });
    const r = await seguimientoGet(pedir("", { segmento: T01 }));
    expect(r.status).toBe(404);
    expect(await leer(r)).toMatchObject({ codigo: "segmento_no_encontrado", error: "Esa tienda no tiene filas propias en el plan elegido." });
  });

  it("avisos: sin proyección en trabajo, una tienda de las mismas que cierra en la ventana, venta sin fila y meses descuadrados", async () => {
    reiniciar();
    vaciarCachesSeguimiento();
    sembrarCaso({ conEnTrabajo: false });
    maestrosDePrueba.tiendas = TIENDAS.map((t) => (t.id === T02 ? { ...t, fecha_cierre: "2026-11-15" } : t));
    vaciarCacheMaestros();
    estadoSeguimiento.hechos.push({ tienda: T01, gml: POLOS, am: "40000000-0000-4000-8000-000000000003", mes: 10, u: 40, ant: 0 });
    const a = base.tablas.proyeccion_fila_anios.find((x) => x.anio === 2026 && x.decidido === 1500) as Record<string, unknown>;
    a.decidido = 1510;
    const s = await seguimiento();
    expect(s.avisos.map((x) => x.codigo)).toEqual(["sin_proyeccion_en_trabajo", "meses_descuadrados", "sin_fila_en_plan", "tienda_cerrada_en_ventana"]);
    expect(s.avisos.find((x) => x.codigo === "meses_descuadrados")?.cifras).toEqual({ filas: 1, u: 10 });
    expect(s.avisos.find((x) => x.codigo === "sin_fila_en_plan")?.cifras).toEqual({ u: 40 });
    expect(s.avisos.find((x) => x.codigo === "tienda_cerrada_en_ventana")?.cifras).toEqual({ tiendas: "T02" });
    expect(nodo(s, "total", "total").descuadre_u).toBe(10);
  });

  it("meses faltantes: con noviembre sin publicar y diciembre publicado, W = {oct} y diciembre va en el aviso", async () => {
    publicar("2026-12");
    base.tablas.cargas_venta_stock = base.tablas.cargas_venta_stock.filter((c) => c.periodo !== "2026-11-01");
    relojDePrueba.hoy = "2027-01-10";
    const s = await seguimiento();
    expect(s.ventana).toMatchObject({ meses: ["2026-10"], hasta_ventana: "2026-10", meses_faltantes: ["2026-12"] });
    expect(s.avisos.map((x) => x.codigo)).toContain("meses_faltantes");
  });
});

describe("opciones y otras referencias", () => {
  it("la por defecto siempre en la lista, primero; la archivada con ventana es elegible; la en trabajo no", async () => {
    const r = await opcionesGet();
    const o = (await leer<OpcionesSeguimientoApi>(r)).data;
    expect(o.k_prima).toBe("2026-11");
    expect(o.por_defecto).toEqual({ proyeccion_id: REF, motivo: "usa_compras" });
    expect(o.elegibles.map((x) => [x.id, x.estado, x.usa_compras])).toEqual([
      [REF, "cerrada", true],
      [REF_ARCHIVADA, "archivada", false],
    ]);
  });

  it("otra referencia: sin alertas, con el aviso `otra_referencia` y su propia ventana (sep–nov)", async () => {
    const s = await seguimiento({ referencia: REF_ARCHIVADA });
    expect(s.referencia).toMatchObject({ id: REF_ARCHIVADA, estado: "archivada", es_por_defecto: false, usa_compras: false, k: 8 });
    expect(s.ventana.meses).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(s.nodos.some((n) => n.alerta)).toBe(false);
    // La archivada del fixture no tiene filas: toda su venta entra sin fila.
    expect(s.avisos.map((x) => x.codigo)).toEqual(["otra_referencia", "sin_fila_en_plan"]);
  });

  it("404 referencia_no_encontrada; 409 referencia_no_elegible (la en trabajo); la por defecto nunca da no elegible", async () => {
    const r404 = await seguimientoGet(pedir("", { referencia: "60000000-0000-4000-8000-000000000077" }));
    expect(r404.status).toBe(404);
    expect((await leer(r404)).codigo).toBe("referencia_no_encontrada");
    const r409 = await seguimientoGet(pedir("", { referencia: EN_TRABAJO }));
    expect(r409.status).toBe(409);
    expect(await leer(r409)).toMatchObject({ codigo: "referencia_no_elegible", error: "Solo se compara con una proyección cerrada de 2026 que tenga meses publicados después de su corte." });
    // La por defecto con la ventana vacía (k' = sep) sigue abriendo, con el aviso.
    publicar("2026-09");
    relojDePrueba.hoy = "2026-10-10";
    const s = await seguimiento({ referencia: REF });
    expect(s.ventana.meses).toEqual([]);
    expect(s.avisos.map((x) => x.codigo)).toContain("ventana_vacia");
    expect(s.nodos.some((n) => n.alerta)).toBe(false);
  });

  it("409 sin_referencia sin cerrada que use Compras; 409 sin_mes sin meses publicados", async () => {
    base.tablas.proyecciones = base.tablas.proyecciones.filter((p) => p.estado === "en_trabajo");
    const r = await seguimientoGet(pedir(""));
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "sin_referencia", error: "Todavía no hay una proyección cerrada que use Compras: el seguimiento compara la venta con un plan cerrado." });
    base.tablas.cargas_venta_stock = [];
    const sinMes = await seguimientoGet(pedir(""));
    expect(sinMes.status).toBe(409);
    expect((await leer(sinMes)).codigo).toBe("sin_mes");
    expect((await opcionesGet()).status).toBe(409);
    expect((await leer<ResumenSeguimientoApi>(await resumenGet())).data).toEqual({ estado: "sin_referencia" });
  });
});

describe("año terminado (I1)", () => {
  beforeEach(() => {
    publicar("2027-01");
    relojDePrueba.hoy = "2027-02-05";
  });

  it("con enero de 2027 publicado y sin cerrada de 2027: la de 2026 sigue por defecto, W = {oct, nov, dic}, sin alertas; POST 409 y resumen «anio_terminado»", async () => {
    const s = await seguimiento();
    expect(s.referencia.id).toBe(REF);
    expect(s.ventana).toMatchObject({ meses: ["2026-10", "2026-11", "2026-12"], k_prima: "2027-01", anio_terminado: true });
    expect(s.nodos.some((n) => n.alerta)).toBe(false);
    expect(s.avisos.map((x) => x.codigo)).toContain("anio_terminado");
    const r = await revisionesPost(enviar(cuerpo({ hasta_ventana: "2026-12", huella_cargas: s.ventana.huella_cargas })));
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "anio_terminado", error: "El año 2026 ya terminó: el seguimiento queda como consulta y no pide revisiones." });
    expect((await leer<ResumenSeguimientoApi>(await resumenGet())).data).toEqual({ estado: "anio_terminado" });
  });
});

describe("cachés (§3.4)", () => {
  it("la segunda lectura sale de la caché (sin venta ni filas); otro segmento reusa plan y venta; cambiar la referencia (huella) relee el plan", async () => {
    let lecturasFilas = 0;
    base.alOperar = (t, op) => {
      if (t === "proyeccion_filas" && op === "select") lecturasFilas += 1;
    };
    await seguimiento();
    expect([estadoSeguimiento.llamadas.length, lecturasFilas]).toEqual([1, 1]);
    await seguimiento();
    await seguimiento({ segmento: "mismas" });
    expect([estadoSeguimiento.llamadas.length, lecturasFilas]).toEqual([1, 1]);
    // La reparación de la decisión 149 (u otra escritura) cambia la huella: el plan se relee y las cifras cambian.
    const a = base.tablas.proyeccion_fila_anios.find((x) => x.anio === 2026 && (x.meses as number[])[9] === 207) as Record<string, unknown>;
    a.meses = [...(a.meses as number[]).slice(0, 9), 307, 186, 207];
    const s = await seguimiento();
    expect(lecturasFilas).toBe(2);
    expect(nodo(s, "gml", POLOS).plan_ventana).toBe(618);
  });

  it("republicar un mes de la ventana cambia la huella y relee la venta", async () => {
    await seguimiento();
    republicar("2026-11");
    const s = await seguimiento();
    expect(estadoSeguimiento.llamadas).toHaveLength(2);
    expect(s.ventana.huella_cargas).not.toBe(HUELLA_OCT_NOV);
  });

  it("las revisiones nunca se cachean: una revisión recién guardada baja el contador al instante", async () => {
    expect((await seguimiento()).resumen.sin_revisar).toBe(6);
    const antes = estadoSeguimiento.lecturasRevisiones;
    expect((await revisionesPost(enviar(cuerpo()))).status).toBe(201);
    const s = await seguimiento();
    expect(estadoSeguimiento.lecturasRevisiones).toBeGreaterThan(antes + 1);
    // I7: el GM revisado y Polos (mismo diagnóstico) quedan cubiertos; Casacas (poco volumen) no alertaba.
    expect(s.resumen).toMatchObject({ alertas: 6, sin_revisar: 4, rojas_sin_revisar: 1 });
    expect(nodo(s, "genero_mundo", GM_H).revision).toMatchObject({ accion: "confirmar", usuario_nombre: "Planner P.", heredada_de: null });
    expect(nodo(s, "gml", POLOS).revision?.heredada_de).toEqual({ ambito: "genero_mundo", clave: GM_H, nombre: "H · Urbano" });
    expect(estadoSeguimiento.llamadas).toHaveLength(1);
  });
});

describe("semáforo compartido con M14 (decisión 147)", () => {
  it("sin cupo en 5 s: 503 lectura_lenta con Retry-After y sin llamar a la base; /resumen da `no_disponible` con 200", async () => {
    const a = await semaforoVenta.adquirir(1000);
    const b = await semaforoVenta.adquirir(1000);
    expect(semaforoVenta.enCurso).toBe(2);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const pendiente = seguimientoGet(pedir(""));
    const resumen = resumenGet();
    await vueltas();
    expect(semaforoVenta.enCola).toBeGreaterThanOrEqual(1);
    vi.advanceTimersByTime(PLAZO_COLA_VENTA_MS + 1);
    vi.useRealTimers();
    const r = await pendiente;
    expect(r.status).toBe(503);
    expect(r.headers.get("Retry-After")).toBe(String(REINTENTAR_TRAS_S));
    expect(await leer(r)).toEqual({ error: MENSAJE_COLA_LLENA, codigo: "lectura_lenta" });
    const rr = await resumen;
    expect(rr.status).toBe(200);
    expect((await leer<ResumenSeguimientoApi>(rr)).data).toEqual({ estado: "no_disponible" });
    expect(estadoSeguimiento.llamadas).toHaveLength(0);
    a?.();
    b?.();
    // Lo que no entró no quedó en la caché.
    expect((await seguimientoGet(pedir(""))).status).toBe(200);
  });

  it("un error de la base al leer la venta: /resumen sigue en 200 con `no_disponible`", async () => {
    estadoSeguimiento.falloVenta = { code: "57014", message: "canceling statement due to statement timeout" };
    const r = await resumenGet();
    expect(r.status).toBe(200);
    expect((await leer<ResumenSeguimientoApi>(r)).data).toEqual({ estado: "no_disponible" });
  });
});

describe("GET /resumen y el tablero de dirección", () => {
  it("/resumen calcula si no está en la caché y responde ok con la ventana", async () => {
    const r = (await leer<ResumenSeguimientoApi>(await resumenGet())).data;
    expect(r).toEqual({ estado: "ok", referencia_id: REF, referencia_nombre: "Cierre sep 2026", k_prima: "2026-11", hasta_ventana: "2026-11", meses: ["2026-10", "2026-11"], alertas: 6, sin_revisar: 6, rojas_sin_revisar: 3 });
  });

  it("`resumenParaTablero` solo con el árbol ya en la caché: antes de abrir el seguimiento, null y sin leer venta", async () => {
    const usaCompras = base.tablas.proyecciones.find((p) => p.id === REF) as never;
    const cargas = Object.fromEntries(base.tablas.cargas_venta_stock.map((c) => [String(c.periodo).slice(0, 7), String(c.id)]));
    const args = { usaCompras, cargas, ultimoPublicado: "2026-11", huellaMaestros: "maestros-seguimiento" };
    expect(await resumenParaTablero(clienteFalso() as never, args)).toBeNull();
    expect(estadoSeguimiento.llamadas).toHaveLength(0);
    await seguimiento();
    expect(await resumenParaTablero(clienteFalso() as never, args)).toMatchObject({ estado: "ok", alertas: 6, sin_revisar: 6 });
    expect(estadoSeguimiento.llamadas).toHaveLength(1);
    // Con otra huella de maestros (la clave del árbol cambiaría), no lo encuentra.
    expect(await resumenParaTablero(clienteFalso() as never, { ...args, huellaMaestros: "otra" })).toBeNull();
  });
});

describe("POST /api/seguimiento/revisiones", () => {
  it("201: guarda la revisión con la foto calculada en el servidor, quién revisa sale de la sesión; confirmar no lleva enlace", async () => {
    const r = await revisionesPost(enviar(cuerpo()));
    const c = await leer<RevisarRespuestaApi>(r);
    expect(r.status, JSON.stringify(c)).toBe(201);
    expect(c.data.enlace_ajustar).toBeNull();
    expect(c.data.enlace_ajustar_motivo).toBeNull();
    expect(c.data.revision).toMatchObject({ ambito: "genero_mundo", clave: GM_H, nombre: "H · Urbano", accion: "confirmar", nota: NOTA, hasta_ventana: "2026-11", diagnostico: "plan_inalcanzable", semaforo: "rojo", usuario_nombre: "Planner P.", vigente: true });
    expect(c.data.revision.foto).toMatchObject({ plan_ventana: 800, real_ventana: 666, meses: ["2026-10", "2026-11"], k_prima: "2026-11", hasta_periodo: "2026-09", parametros: { umbral_pct: 5, rojo_pct: 10, volumen_min_gml: 300, min_desvio_u_gml: 150, version_seguimiento: 1 } });
    const fila = base.tablas.revisiones_seguimiento[0];
    expect(fila).toMatchObject({ proyeccion_id: REF, anio: 2026, hasta_ventana: "2026-11-01", huella_cargas: HUELLA_OCT_NOV, ambito: "genero_mundo", genero_id: GEN_H, mundo_id: URB, gml_id: null, perfil_id: estadoRol.perfil.id, rol: "planner" });
    expect(Object.keys(fila.foto as object)).not.toContain("alerta");
  });

  it("ajustar: 201 con el enlace a la proyección en trabajo (pestaña por línea, filtros del nodo); sin proyección en trabajo → 409", async () => {
    const r = await revisionesPost(enviar(cuerpo({ ambito: "gml", clave: JEANS, accion: "ajustar", nota: undefined })));
    const c = await leer<RevisarRespuestaApi>(r);
    expect(r.status).toBe(201);
    // `linea=` es el linea_id del catálogo (lo que filtra Proyección), no el id del GML.
    expect(c.data.enlace_ajustar).toBe(`/planificacion/proyeccion?proyeccion=${EN_TRABAJO}&pestana=linea&genero=${GEN_M}&mundo=${URB}&linea=${LINEA_JEANS}`);
    expect(c.data.enlace_ajustar).not.toContain(JEANS);
    expect(c.data.enlace_ajustar_motivo).toBeNull();
    expect(c.data.revision.nota).toBeNull();
    base.tablas.proyecciones = base.tablas.proyecciones.filter((p) => p.id !== EN_TRABAJO);
    const sin = await revisionesPost(enviar(cuerpo({ ambito: "gml", clave: POLOS, accion: "ajustar", nota: undefined })));
    expect(sin.status).toBe(409);
    expect(await leer(sin)).toMatchObject({ codigo: "sin_proyeccion_en_trabajo", error: "No hay una proyección en trabajo de 2026: crea una copia de la cerrada en Proyección para ajustar el plan, o confirma el plan con una nota." });
  });

  it("ajustar de un GML sin linea_id en el catálogo: 201 sin enlace (nunca el id del GML en `linea=`) y con el motivo", async () => {
    estadoSeguimiento.sinLineaId = JEANS;
    const r = await revisionesPost(enviar(cuerpo({ ambito: "gml", clave: JEANS, accion: "ajustar", nota: undefined })));
    const c = await leer<RevisarRespuestaApi>(r);
    expect(r.status).toBe(201);
    expect(c.data.enlace_ajustar).toBeNull();
    expect(c.data.enlace_ajustar_motivo).toBe("No se encontró la línea de este nodo en el catálogo: búscala a mano en Proyección para ajustarla.");
  });

  it("400 nota_corta antes de cualquier lectura: ni proyecciones, ni plan, ni venta (y antes que el 404 de la referencia)", async () => {
    for (const c of [cuerpo({ nota: "   corta  " }), cuerpo({ nota: undefined }), cuerpo({ nota: "corta", referencia_id: "60000000-0000-4000-8000-000000000077" })]) {
      estadoSeguimiento.tablasLeidas = [];
      const r = await revisionesPost(enviar(c));
      expect(r.status).toBe(400);
      expect(await leer(r)).toEqual({ error: "Para confirmar el plan escribe por qué (10 caracteres o más).", codigo: "nota_corta" });
      expect(estadoSeguimiento.tablasLeidas).toEqual([]);
    }
    expect(estadoSeguimiento.llamadas).toHaveLength(0);
    expect(base.tablas.revisiones_seguimiento ?? []).toHaveLength(0);
  });

  it("orden de los rechazos (con nota válida): 404 referencia, 409 no_es_por_defecto, 409 datos_cambiados (por hasta_ventana y por huella), 404 nodo, 409 sin_alerta", async () => {
    const r404 = await revisionesPost(enviar(cuerpo({ referencia_id: "60000000-0000-4000-8000-000000000077" })));
    expect([r404.status, (await leer(r404)).codigo]).toEqual([404, "referencia_no_encontrada"]);
    const otra = await revisionesPost(enviar(cuerpo({ referencia_id: REF_ARCHIVADA })));
    expect(await leer(otra)).toMatchObject({ codigo: "no_es_por_defecto", error: "Solo se revisan las alertas del plan que usa Compras." });
    const viejo = await revisionesPost(enviar(cuerpo({ hasta_ventana: "2026-10" })));
    expect(viejo.status).toBe(409);
    expect(await leer(viejo)).toEqual({ error: "Se publicó venta nueva mientras mirabas: vuelve a cargar.", codigo: "datos_cambiados", hasta_ventana: "2026-11", huella_cargas: HUELLA_OCT_NOV });
    const huella = await revisionesPost(enviar(cuerpo({ huella_cargas: "b".repeat(32) })));
    expect((await leer(huella)).codigo).toBe("datos_cambiados");
    const sinNodo = await revisionesPost(enviar(cuerpo({ ambito: "gml", clave: "30000000-0000-4000-8000-000000000099" })));
    expect([sinNodo.status, (await leer(sinNodo)).codigo]).toEqual([404, "nodo_no_encontrado"]);
    // Shorts: plan corto pero bajo el mínimo de u (sin alerta).
    const sinAlerta = await revisionesPost(enviar(cuerpo({ ambito: "gml", clave: SHORTS })));
    expect(await leer(sinAlerta)).toMatchObject({ codigo: "sin_alerta", error: "Esta línea ya no está fuera del margen: no hace falta revisarla." });
    expect(base.tablas.revisiones_seguimiento ?? []).toHaveLength(0);
  });

  it("un nodo ya cubierto por su GM sigue en alerta y admite su revisión propia; republicar un mes de la ventana reabre todo", async () => {
    expect((await revisionesPost(enviar(cuerpo()))).status).toBe(201);
    expect((await revisionesPost(enviar(cuerpo({ ambito: "gml", clave: POLOS })))).status).toBe(201);
    const s = await seguimiento();
    expect(nodo(s, "gml", POLOS).revision?.heredada_de).toBeNull();
    republicar("2026-10");
    const despues = await seguimiento();
    expect(despues.resumen.sin_revisar).toBe(6);
    expect(nodo(despues, "gml", POLOS).revision).toBeNull();
  });

  it("GET /revisiones: historial más reciente primero, con `vigente` (la más reciente del nodo en la ventana y huella de hoy)", async () => {
    await revisionesPost(enviar(cuerpo()));
    await revisionesPost(enviar(cuerpo({ nota: "Segunda nota con más de diez caracteres" })));
    const r = await revisionesGet(pedir("/revisiones", { referencia: REF }));
    const lista = (await leer<RevisionApi[]>(r)).data;
    expect(lista.map((x) => [x.nota, x.vigente])).toEqual([
      ["Segunda nota con más de diez caracteres", true],
      [NOTA, false],
    ]);
    const delNodo = (await leer<RevisionApi[]>(await revisionesGet(pedir("/revisiones", { referencia: REF, ambito: "gml", clave: POLOS })))).data;
    expect(delNodo).toEqual([]);
    const r404 = await revisionesGet(pedir("/revisiones", { referencia: "60000000-0000-4000-8000-000000000077" }));
    expect(r404.status).toBe(404);
  });
});

describe("GET /api/seguimiento/detalle", () => {
  it("Polos: el mismo nodo que la lista; por agrupación, por tienda y por mes; revisiones del nodo y de su GM; enlace para ajustar", async () => {
    const lista = await seguimiento();
    await revisionesPost(enviar(cuerpo()));
    const r = await detalleGet(pedir("/detalle", { gml_id: POLOS }));
    const d = (await leer<DetalleGmlApi>(r)).data;
    expect(r.status).toBe(200);
    // La lista se leyó antes de revisar el GM: todo igual salvo la revisión, que en el detalle ya es la heredada del GM.
    expect({ ...d.nodo, revision: null }).toEqual(nodo(lista, "gml", POLOS));
    expect(d.nodo.revision?.heredada_de?.clave).toBe(GM_H);
    // El nombre del GM que cubre, como en la lista («H · Urbano»), no la clave cruda.
    expect(d.nodo.revision?.heredada_de?.nombre).toBe("H · Urbano");
    expect(nodo(await seguimiento(), "gml", POLOS).revision?.heredada_de?.nombre).toBe("H · Urbano");
    expect(d.por_agrupacion.map((x) => [x.nombre, x.plan_ventana, x.real_ventana])).toEqual([
      ["AM Alfa", 413, 271],
      ["AM Beta", 105, 95],
    ]);
    expect(d.por_tienda.map((t) => t.codigo)).toEqual(["T01", "T02", "R511", "T09"]);
    expect(d.por_tienda.find((t) => t.codigo === "R511")).toMatchObject({ comparable: false, fecha_apertura: "2025-10-15", fecha_cierre: null });
    expect(d.por_mes.map((m) => m.mes)).toEqual(["2026-10", "2026-11"]);
    expect(d.revisiones.map((x) => [x.ambito, x.vigente])).toEqual([["genero_mundo", true]]);
    expect(d.enlace_ajustar).toBe(`/planificacion/proyeccion?proyeccion=${EN_TRABAJO}&pestana=linea&genero=${GEN_H}&mundo=${URB}&linea=${LINEA_POLOS}`);
    expect(new globalThis.URL(d.enlace_ajustar ?? "", "http://x").searchParams.get("linea")).not.toBe(POLOS);
    expect(d.enlace_ajustar_motivo).toBeNull();
    expect(estadoSeguimiento.llamadas.at(-1)).toMatchObject({ gml_ids: [POLOS], tiendas_mismas: null, por_mes: true });
  });

  it("404 nodo_no_encontrado con un GML que no está en el catálogo", async () => {
    const r = await detalleGet(pedir("/detalle", { gml_id: "30000000-0000-4000-8000-000000000099" }));
    expect(r.status).toBe(404);
    expect((await leer(r)).codigo).toBe("nodo_no_encontrado");
  });
});
