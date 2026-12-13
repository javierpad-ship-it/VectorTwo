import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { estadoFalso } from "./curvas.fake-db";
import { estado as base, reiniciar, sembrar, type Fila } from "./proyeccion.fake-db";
import { aprobarCrecimientosFalsos, contexto, reiniciarContexto } from "./proyeccion.contexto-falso";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./curvas.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./proyeccion.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});
vi.mock("@/lib/proyeccion/contexto", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/contexto")>();
  const falso = await import("./proyeccion.contexto-falso");
  return {
    ...real,
    cargarContextoCalculo: async () => ({ data: falso.contextoFalso(), respuesta: null }),
    cargarCatalogo: async () => ({ data: { catalogo: falso.catalogoFalso(), equivalencias: [], nodosDb: [], generos: [], agrupacionesEstacionalidad: [] }, respuesta: null }),
    contarCurvasObsoletas: async () => ({ data: falso.contexto.obsoletas, respuesta: null }),
    leerVentaTiendaMeses: async () => ({ data: falso.ventaTiendaFalsa(), respuesta: null }),
  };
});
vi.mock("@/lib/curvas/lectura", async (original) => {
  const real = await original<typeof import("@/lib/curvas/lectura")>();
  const falso = await import("./proyeccion.contexto-falso");
  return { ...real, calcularEfectoNino: async () => ({ data: falso.contexto.efectoNino, respuesta: null }) };
});

import { GET as estadoInicial } from "@/app/api/proyeccion/route";
import { GET as leerViva } from "@/app/api/proyeccion/viva/route";
import { GET as listarFotos, POST as guardarFoto } from "@/app/api/proyeccion/fotos/route";
import { POST as crear } from "@/app/api/proyeccion/proyecciones/route";
import { DELETE as eliminar, PATCH as editar } from "@/app/api/proyeccion/proyecciones/[id]/route";
import { POST as avanzarCorte } from "@/app/api/proyeccion/proyecciones/[id]/avanzar-corte/route";
import { POST as cerrar } from "@/app/api/proyeccion/proyecciones/[id]/cerrar/route";
import { POST as archivar } from "@/app/api/proyeccion/proyecciones/[id]/archivar/route";
import { PUT as decidirFila } from "@/app/api/proyeccion/proyecciones/[id]/filas/[filaId]/anios/[anio]/route";
import { GET as cerrada } from "@/app/api/proyeccion/cerrada/route";
import { construirVenta, AM, N, tiendas as tiendasFixture } from "./proyeccion.fixture";
import { MENSAJE_FOTO_SOLO_LECTURA, MENSAJES_VIVA } from "@/lib/proyeccion/viva-reglas";
import { vaciarCacheSalud } from "@/lib/proyeccion/servicio-viva";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { FotoApi, ListaFotosApi, ProyeccionVivaApi, RespuestaProyeccionConVivaApi } from "@/lib/proyeccion/tipos-viva";

/**
 * 07k (E1): las rutas nuevas y las que cambian con la proyección viva (§3.2): guard primero, `410 retirada` en cerrar y archivar solo con viva, la viva con su
 * salud, las fotos (lista y manual), «Avanzar el corte», una sola viva, la viva y las fotos no se eliminan, una foto es de solo lectura y cada
 * decisión deja su evento. Base falsa en memoria; las funciones SQL de la 0055 se prueban contra Postgres en `tests/integracion/`.
 */

const URL_BASE = "http://localhost/api/proyeccion";
const get = (ruta: string, consulta = "") => new NextRequest(`${URL_BASE}${ruta}${consulta}`);
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string, extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, ...extra }) }) as never;
const INEXISTENTE = "00000000-0000-4000-8000-999999999999";
const filasDe = (tabla: string): Fila[] => base.tablas[tabla] ?? [];
const proyecciones = () => filasDe("proyecciones");
const DENIM_REC = `|${N.denim}||${AM.rec}`;
const idFila = (clave: string) => filasDe("proyeccion_filas").find((f) => f.clave === clave)?.id as string;

async function nueva(nombre = "Proyección 2026–2027") {
  const r = await crear(enviar("POST", "/proyecciones", { nombre, parametros: { crecimiento_pct_defecto: 5 } }));
  return { r, cuerpo: await leer<ProyeccionApi>(r) };
}

/** Una proyección creada como siempre y marcada viva a mano (lo que hace el paso 07K2 en la base). */
async function conViva(): Promise<string> {
  const { cuerpo } = await nueva();
  const p = proyecciones().find((x) => x.id === cuerpo.data.id) as Fila;
  p.es_viva = true;
  return p.id as string;
}

beforeEach(() => {
  reiniciar();
  // REND 1: estas expectativas son de antes del trigger de revisión emulado (suponen la revisión en 0 después de escribir por las rutas).
  base.triggerRevision = false;
  reiniciarContexto();
  vaciarCacheSalud();
  aprobarCrecimientosFalsos(2027, { pct: 5, resto: 5 });
  estadoFalso.rol = "planner";
  base.venta = (args) => {
    const v = construirVenta(contexto.hechos, tiendasFixture(), { detalle: args.p_tiendas_detalle, hasta: "2026-09", desdeW12: args.p_desde_w12.slice(0, 7) });
    const nodos = new Set(args.p_gml_ids);
    return {
      filas: v.filas.filter((f) => nodos.has(f.gml_id)),
      por_tienda: v.por_tienda.filter((f) => nodos.has(f.gml_id)),
      equivalencias: v.equivalencias.filter((f) => nodos.has(f.gml_id)),
      detalle_w12: v.detalle_w12.filter((f) => nodos.has(f.gml_id)),
      disponibilidad: v.disponibilidad.filter((f) => nodos.has(f.gml_id)),
      cargas: v.cargas,
    };
  };
});
afterEach(() => vi.restoreAllMocks());

describe("permisos: el guard es lo primero", () => {
  it("sin sesión 401 y comprador 403 en las rutas nuevas y en las retiradas, sin tocar la base", async () => {
    for (const rol of ["sin_sesion", "comprador"] as const) {
      estadoFalso.rol = rol;
      const esperado = rol === "sin_sesion" ? 401 : 403;
      expect((await leerViva()).status).toBe(esperado);
      expect((await listarFotos(get("/fotos"))).status).toBe(esperado);
      expect((await guardarFoto(enviar("POST", "/fotos", { nombre: "x" }))).status).toBe(esperado);
      expect((await avanzarCorte(enviar("POST", "/x", {}), ctx(INEXISTENTE))).status).toBe(esperado);
      expect((await cerrar(enviar("POST", "/x/cerrar", {}), ctx(INEXISTENTE))).status).toBe(esperado);
      expect((await archivar(enviar("POST", "/x/archivar", {}), ctx(INEXISTENTE))).status).toBe(esperado);
    }
    expect(proyecciones()).toHaveLength(0);
  });
});

describe("cerrar y archivar: decisión de construcción, 410 solo con viva (R7)", () => {
  it("con viva: 410 retirada con el texto de la ficha, sobre la viva o cualquier otra, sin tocar nada", async () => {
    const id = await conViva();
    for (const r of [await cerrar(enviar("POST", `/proyecciones/${id}/cerrar`, {}), ctx(id)), await archivar(enviar("POST", `/proyecciones/${id}/archivar`, {}), ctx(id))]) {
      expect(r.status).toBe(410);
      expect(await leer(r)).toMatchObject({ codigo: "retirada", error: MENSAJES_VIVA.retirada });
      expect(r.headers.get("Cache-Control")).toBe("no-store");
    }
    // También sobre un id que no es la viva: con viva, el ciclo de antes está retirado para todas.
    expect((await archivar(enviar("POST", "/x/archivar", {}), ctx(INEXISTENTE))).status).toBe(410);
    const viva = proyecciones().find((p) => p.id === id) as Fila;
    expect(viva.estado).toBe("en_trabajo");
    expect(viva.es_viva).toBe(true);
  });

  it("sin viva (antes del paso): cerrar y archivar funcionan como siempre", async () => {
    const { cuerpo } = await nueva();
    const id = cuerpo.data.id;
    // Cerrar llega a las reglas de siempre (no a 410): responde 200 o un 409 de M7, nunca `retirada`.
    const rc = await cerrar(enviar("POST", `/proyecciones/${id}/cerrar?forzar=1`, {}), ctx(id));
    expect(rc.status).not.toBe(410);
    expect((await leer(rc)).codigo).not.toBe("retirada");
    // Archivar la en trabajo: queda archivada (200).
    const ra = await archivar(enviar("POST", `/proyecciones/${id}/archivar`, {}), ctx(id));
    expect(ra.status).toBe(200);
    expect(proyecciones().find((p) => p.id === id)?.estado).toBe("archivada");
    // Un id inexistente sin viva: el 404 de siempre.
    expect((await archivar(enviar("POST", "/x/archivar", {}), ctx(INEXISTENTE))).status).toBe(404);
  });
});

describe("antes del paso a la viva (modo de transición)", () => {
  it("GET /viva 404 sin_viva; POST /fotos 409 sin_viva; la lista de fotos vacía; el estado inicial con viva = null", async () => {
    await nueva();
    const v = await leerViva();
    expect(v.status).toBe(404);
    expect((await leer(v)).codigo).toBe("sin_viva");
    const f = await guardarFoto(enviar("POST", "/fotos", { nombre: "Antes de la reunión" }));
    expect(f.status).toBe(409);
    expect((await leer(f)).codigo).toBe("sin_viva");
    const lista = await leer<ListaFotosApi>(await listarFotos(get("/fotos")));
    expect(lista.data).toEqual({ fotos: [], archivadas: [], siguiente: null });
    const e = await leer<RespuestaProyeccionConVivaApi>(await estadoInicial());
    expect(e.data.viva).toBeNull();
    expect(e.data.proyecciones).toHaveLength(1);
  });

  it("crear sigue funcionando sin viva y no la marca viva (la viva solo nace del paso del dueño)", async () => {
    const a = await nueva("A");
    const b = await nueva("B");
    expect([a.r.status, b.r.status]).toEqual([201, 201]);
    expect(proyecciones().every((p) => p.es_viva !== true)).toBe(true);
  });

  it("avanzar el corte de una que no es la viva: 409 no_es_viva", async () => {
    const { cuerpo } = await nueva();
    const r = await avanzarCorte(enviar("POST", "/x", {}), ctx(cuerpo.data.id));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("no_es_viva");
  });

  it("GET /cerrada sin ninguna cerrada: 404 sin_proyeccion", async () => {
    await nueva();
    const r = await cerrada(get("/cerrada", "?anio=2026"));
    expect(r.status).toBe(404);
    expect((await leer(r)).codigo).toBe("sin_proyeccion");
  });
});

describe("validación de entradas", () => {
  it("fotos: nombre vacío o largo, nota larga, cuerpo que no es JSON, tipo y cursor inválidos", async () => {
    expect((await guardarFoto(enviar("POST", "/fotos", { nombre: "   " }))).status).toBe(400);
    expect((await guardarFoto(enviar("POST", "/fotos", { nombre: "x".repeat(61) }))).status).toBe(400);
    expect((await guardarFoto(enviar("POST", "/fotos", { nombre: "ok", nota: "n".repeat(301) }))).status).toBe(400);
    expect((await guardarFoto(new NextRequest(`${URL_BASE}/fotos`, { method: "POST", body: "nombre=x", headers: { "content-type": "text/plain" } }))).status).toBe(415);
    expect((await listarFotos(get("/fotos", "?motivo=otra"))).status).toBe(400);
    expect((await listarFotos(get("/fotos", "?anio=abc"))).status).toBe(400);
    expect((await listarFotos(get("/fotos", "?cursor=no-es-cursor"))).status).toBe(400);
  });

  it("avanzar el corte: mes mal formado 400; id mal formado 404", async () => {
    const id = await conViva();
    expect((await avanzarCorte(enviar("POST", "/x", { hasta_periodo: "2026-13" }), ctx(id))).status).toBe(400);
    expect((await avanzarCorte(enviar("POST", "/x", {}), ctx("no-es-uuid"))).status).toBe(404);
  });
});

describe("con la viva", () => {
  it("GET /viva: la viva con revisión, salud, foto de referencia y último evento; el estado inicial la trae", async () => {
    const id = await conViva();
    const r = await leerViva();
    expect(r.status).toBe(200);
    const v = (await leer<ProyeccionVivaApi>(r)).data;
    expect(v).toMatchObject({ id, es_viva: true, revision: 0, calculo_incompleto: false, ultimo_evento: null });
    expect(Array.isArray(v.salud)).toBe(true);
    expect(Array.isArray(v.cambios_desde_foto)).toBe(true);
    const e = await leer<RespuestaProyeccionConVivaApi>(await estadoInicial());
    expect(e.data.viva?.id).toBe(id);
  });

  it("una sola viva: crear otra responde 409 una_sola_viva", async () => {
    await conViva();
    const r = await crear(enviar("POST", "/proyecciones", { nombre: "Otra" }));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("una_sola_viva");
  });

  it("la viva no se elimina (409 no_se_elimina)", async () => {
    const id = await conViva();
    const r = await eliminar(get("/x"), ctx(id));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("no_se_elimina");
    expect(proyecciones()).toHaveLength(1);
  });

  it("decidir una fila deja el evento `decision` y su id en el registro (R8)", async () => {
    const id = await conViva();
    const r = await decidirFila(enviar("PUT", "/x", { decidido: 5000, origen: "manual" }), ctx(id, { filaId: idFila(DENIM_REC), anio: "2026" }));
    expect(r.status).toBe(200);
    const eventos = filasDe("proyeccion_eventos");
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({ proyeccion_id: id, tipo: "decision", usuario_nombre: "Javier", rol: "planner" });
    const reg = filasDe("proyeccion_fila_anios").find((a) => a.fila_id === idFila(DENIM_REC) && a.anio === 2026);
    expect(reg?.evento_id).toBe(eventos[0].id);
    const v = (await leer<ProyeccionVivaApi>(await leerViva())).data;
    expect(v.ultimo_evento).toMatchObject({ tipo: "decision", usuario_nombre: "Javier" });
  });

  it("antes del paso, una en trabajo también registra el evento de cada decisión (el historial captura desde el primer día)", async () => {
    const { cuerpo } = await nueva();
    await decidirFila(enviar("PUT", "/x", { decidido: 5000, origen: "manual" }), ctx(cuerpo.data.id, { filaId: idFila(DENIM_REC), anio: "2026" }));
    expect(filasDe("proyeccion_eventos").map((e) => [e.proyeccion_id, e.tipo])).toEqual([[cuerpo.data.id, "decision"]]);
  });

  it("avanzar el corte con el corte en k': 409 ya_al_dia", async () => {
    const id = await conViva();
    const r = await avanzarCorte(enviar("POST", "/x", {}), ctx(id));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("ya_al_dia");
  });

  it("guardar foto: llama a tomar_foto_proyeccion (manual, con nombre, nota y autor) y responde 201 con la foto", async () => {
    const id = await conViva();
    const llamadas: { rpc: string; p: Record<string, unknown> }[] = [];
    base.rpcViva = (nombre, args) => {
      const p = (args as { p: Record<string, unknown> }).p;
      llamadas.push({ rpc: nombre, p });
      const viva = Object.fromEntries(Object.entries(proyecciones().find((x) => x.id === id) as Fila).filter(([k]) => k !== "id"));
      const [foto] = sembrar("proyecciones", [
        { ...viva, nombre: p.nombre, estado: "archivada", foto_motivo: "manual", foto_tomada_at: "2026-12-07T15:00:00Z", foto_por_nombre: "Javier", es_viva: false, nota: p.nota ?? null },
      ]);
      return { data: { foto_id: foto.id, repetida: false, reutilizada: false, huella: "h", anio: null, periodo: null }, error: null };
    };
    const r = await guardarFoto(enviar("POST", "/fotos", { nombre: "  Antes del comité  ", nota: "Para comparar" }));
    expect(r.status).toBe(201);
    expect(llamadas).toEqual([
      {
        rpc: "tomar_foto_proyeccion",
        p: { proyeccion_id: id, motivo: "manual", nombre: "Antes del comité", usuario_nombre: "Javier", rol: "planner", nota: "Para comparar", perfil_id: "99999999-9999-4999-8999-999999999999" },
      },
    ]);
    const foto = (await leer<FotoApi>(r)).data;
    expect(foto).toMatchObject({ nombre: "Antes del comité", motivo: "manual", motivo_db: "manual", foto_por_nombre: "Javier", nota: "Para comparar" });

    // La foto aparece en la lista y no en `proyecciones` del estado inicial.
    const lista = (await leer<ListaFotosApi>(await listarFotos(get("/fotos")))).data;
    expect(lista.fotos.map((f) => f.id)).toEqual([foto.id]);
    const e = (await leer<RespuestaProyeccionConVivaApi>(await estadoInicial())).data;
    expect(e.proyecciones.map((p) => p.id)).toEqual([id]);
  });

  it("guardar foto con un nombre repetido (FT004): 409 nombre_repetido; con un cálculo en curso (FT001): 409 calculo_en_curso", async () => {
    await conViva();
    for (const [codigo, esperado] of [
      ["FT004", "nombre_repetido"],
      ["FT001", "calculo_en_curso"],
    ] as const) {
      base.rpcViva = () => ({ data: null, error: { code: codigo, message: codigo, details: null, hint: null } });
      const r = await guardarFoto(enviar("POST", "/fotos", { nombre: "Repetida" }));
      expect(r.status, codigo).toBe(409);
      expect((await leer(r)).codigo, codigo).toBe(esperado);
    }
  });

  it("una foto es de solo lectura: editar y decidir responden 409 archivada con «Es una foto: solo lectura.»; no se elimina", async () => {
    const id = await conViva();
    const viva = proyecciones().find((x) => x.id === id) as Fila;
    viva.es_viva = false;
    viva.estado = "archivada";
    viva.foto_motivo = "mensual";
    const ed = await editar(enviar("PATCH", "/x", { parametros: { umbral_disponibilidad: 0.5 } }), ctx(id));
    expect(ed.status).toBe(409);
    expect(await leer(ed)).toMatchObject({ codigo: "archivada", error: MENSAJE_FOTO_SOLO_LECTURA });
    const de = await decidirFila(enviar("PUT", "/x", { decidido: 5000, origen: "manual" }), ctx(id, { filaId: idFila(DENIM_REC), anio: "2026" }));
    expect(de.status).toBe(409);
    expect((await leer(de)).codigo).toBe("archivada");
    const el = await eliminar(get("/x"), ctx(id));
    expect(el.status).toBe(409);
    expect((await leer(el)).codigo).toBe("no_se_elimina");
  });
});
