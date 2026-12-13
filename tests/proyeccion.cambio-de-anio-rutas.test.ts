import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PERFIL_FALSO, estadoFalso } from "./curvas.fake-db";
import { estado as base, reiniciar, sembrar, type ErrorFalso, type Fila } from "./proyeccion.fake-db";
import { aprobarCrecimientosFalsos, contexto, reiniciarContexto } from "./proyeccion.contexto-falso";
import type { EntradaCalculo } from "@/lib/proyeccion/tipos";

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
/** El motor de verdad, con un espía: qué decisiones previas y qué plan anterior recibe cada cálculo. */
const CALCULOS: EntradaCalculo[] = [];
vi.mock("@/lib/proyeccion/calculo", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/calculo")>();
  return {
    ...real,
    calcularProyeccion: (e: EntradaCalculo) => {
      CALCULOS.push(e);
      return real.calcularProyeccion(e);
    },
  };
});

import { GET as estadoInicial } from "@/app/api/proyeccion/route";
import { POST as cambioDeAnio } from "@/app/api/proyeccion/cambio-de-anio/route";
import { POST as crear } from "@/app/api/proyeccion/proyecciones/route";
import { PUT as decidirFila } from "@/app/api/proyeccion/proyecciones/[id]/filas/[filaId]/anios/[anio]/route";
import { POST as calcular } from "@/app/api/proyeccion/proyecciones/[id]/calcular/route";
import { DELETE as eliminar, PATCH as editar } from "@/app/api/proyeccion/proyecciones/[id]/route";
import { construirVenta, AM, N, meses, tiendas as tiendasFixture } from "./proyeccion.fixture";
import { vaciarCacheSalud } from "@/lib/proyeccion/servicio-viva";
import { MENSAJES_CAMBIO_DE_ANIO } from "@/lib/proyeccion/cambio-de-anio-reglas";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { CambioDeAnioConfirmadoApi, RespuestaProyeccionConVivaApi, SimulacionCambioDeAnioApi } from "@/lib/proyeccion/tipos-viva";

/**
 * 07k E3: `POST /api/proyeccion/cambio-de-anio` por el handler, con la base falsa en memoria y el motor de verdad (con un espía). Las dos funciones
 * SQL de la 0056 (`registrar_herencia_anio`, `pasar_viva`) van con un espejo mínimo en memoria: comparan por clave y cambian los estados; contra
 * Postgres de verdad se prueban en `tests/integracion/`. Cifras inventadas.
 */

const URL_BASE = "http://localhost/api/proyeccion";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}, tipo = "application/json") =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": tipo } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string, extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, ...extra }) }) as never;
const filasDe = (tabla: string): Fila[] => (base.tablas[tabla] ??= []);
const proyecciones = () => filasDe("proyecciones");
const DENIM_REC = `|${N.denim}||${AM.rec}`;
const filaDe = (proy: string, clave: string) => filasDe("proyeccion_filas").find((f) => f.proyeccion_id === proy && f.clave === clave) as Fila;
const registro = (proy: string, clave: string, anio: number) => filasDe("proyeccion_fila_anios").find((a) => a.fila_id === filaDe(proy, clave)?.id && a.anio === anio) as Fila;
const simular = () => cambioDeAnio(enviar("POST", "/cambio-de-anio", { simular: true }));
const confirmar = () => cambioDeAnio(enviar("POST", "/cambio-de-anio", { simular: false, confirmacion: true }));
const llamadasRpc: { rpc: string; p: Record<string, unknown> }[] = [];
const fallosRpc: Record<string, string[]> = {};

const revisionDe = (id: string) => Number(filasDe("proyeccion_revision").find((r) => r.proyeccion_id === id)?.revision ?? 0);
const errorSql = (code: string, message: string): ErrorFalso => ({ code, message, details: null, hint: null });

/** Espejo mínimo de `registrar_herencia_anio` (0056): PV005 si la revisión no es la dada; compara por clave las decisiones del año nuevo. */
function herenciaFalsa(p: Record<string, unknown>) {
  const sal = proyecciones().find((x) => x.id === p.saliente_id) as Fila;
  const nueva = proyecciones().find((x) => x.id === p.nueva_id) as Fila;
  if (revisionDe(sal.id as string) !== Number(p.revision_saliente)) return { data: null, error: errorSql("PV005", "viva_cambio: la saliente cambio") };
  const anio = nueva.anio_en_curso as number;
  let heredadas = 0;
  const no: Record<string, unknown>[] = [];
  for (const f of filasDe("proyeccion_filas").filter((x) => x.proyeccion_id === sal.id && x.activo !== false)) {
    const a = filasDe("proyeccion_fila_anios").find((x) => x.fila_id === f.id && x.anio === anio && x.activo !== false);
    if (!a || a.decidido === null || a.decidido === undefined || !["propuesta", "manual"].includes(String(a.origen))) continue;
    const n = registro(nueva.id as string, f.clave as string, anio);
    if (n && n.decidido === a.decidido) heredadas++;
    else no.push({ objetivo: "registro", clave: f.clave, tienda_id: null, motivo: n ? "decidido_distinto" : "sin_fila", decidido: a.decidido, decidido_nueva: n?.decidido ?? null });
  }
  const [ev] = sembrar("proyeccion_eventos", [
    {
      proyeccion_id: nueva.id,
      tipo: "cambio_de_anio",
      resumen: { accion: "heredar", saliente_id: sal.id, revision_saliente: revisionDe(sal.id as string), revision_nueva: revisionDe(nueva.id as string) },
      usuario_nombre: p.usuario_nombre,
      rol: p.rol,
    },
  ]);
  return { data: { herencia_evento_id: ev.id, anio_nuevo: anio, k: "2027-01", revision_saliente: revisionDe(sal.id as string), heredadas, no_heredadas: no, bajo_vendido: [], por_motivo: {} }, error: null };
}

/** Espejo mínimo de `pasar_viva` (0056): PV005 si la saliente cambió desde la herencia; la saliente a foto `cierre_anio` y la nueva a viva. */
function paseFalso(p: Record<string, unknown>) {
  const sal = proyecciones().find((x) => x.id === p.saliente_id) as Fila;
  const nueva = proyecciones().find((x) => x.id === p.nueva_id) as Fila;
  const her = filasDe("proyeccion_eventos").find((e) => e.id === p.herencia_evento_id) as Fila;
  if (!her) return { data: null, error: errorSql("PV003", "datos_cambiaron: la herencia no existe") };
  if ((her.resumen as { revision_saliente: number }).revision_saliente !== revisionDe(sal.id as string)) return { data: null, error: errorSql("PV005", "viva_cambio") };
  Object.assign(sal, { estado: "archivada", es_viva: false, foto_motivo: "cierre_anio", nombre: "Cierre 2026–2027", foto_tomada_at: "2027-02-15T15:00:00Z", foto_por_nombre: p.usuario_nombre });
  Object.assign(nueva, { es_viva: true, nombre: "Proyección 2027–2028" });
  return { data: { viva_id: nueva.id, foto_cierre_id: sal.id, foto_referencia_id: null, nombre_foto: "Cierre 2026–2027", nombre_viva: "Proyección 2027–2028", repetida: false }, error: null };
}

beforeEach(() => {
  reiniciar();
  // REND 1: estas expectativas son de antes del trigger de revisión emulado (suponen la revisión en 0 después de escribir por las rutas).
  base.triggerRevision = false;
  reiniciarContexto();
  vaciarCacheSalud();
  CALCULOS.length = 0;
  llamadasRpc.length = 0;
  for (const k of Object.keys(fallosRpc)) delete fallosRpc[k];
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
  base.rpcViva = (nombre, args) => {
    const p = (args as { p: Record<string, unknown> }).p;
    llamadasRpc.push({ rpc: nombre, p });
    const fallo = fallosRpc[nombre]?.shift();
    if (fallo) return { data: null, error: errorSql(fallo, `${fallo}: inyectado`) };
    if (nombre === "registrar_herencia_anio") return herenciaFalsa(p);
    if (nombre === "pasar_viva") return paseFalso(p);
    return { data: null, error: errorSql("XX000", `rpc inesperado ${nombre}`) };
  };
});
afterEach(() => vi.restoreAllMocks());

/** La viva 2026–2027 (creada como siempre y marcada viva, lo que hace el paso), con DENIM × REC 2027 decidido a mano en 5 000. */
async function vivaConDecision(): Promise<string> {
  const r = await crear(enviar("POST", "/proyecciones", { nombre: "Proyección 2026–2027", parametros: { crecimiento_pct_defecto: 5 } }));
  const id = (await leer<ProyeccionApi>(r)).data.id;
  const p = proyecciones().find((x) => x.id === id) as Fila;
  p.es_viva = true;
  const d = await decidirFila(enviar("PUT", "/x", { decidido: 5000, origen: "manual", nota: "Comité" }), ctx(id, { filaId: filaDe(id, DENIM_REC).id as string, anio: "2027" }));
  expect(d.status).toBe(200);
  return id;
}

/** Se publica enero de 2027 (k' = 2027-01). */
function publicarEnero() {
  contexto.mesesPublicados = meses("2023-01", "2027-01");
  contexto.hoy = "2027-02-15";
}

const delAnioNuevo = () => proyecciones().filter((p) => p.anio_en_curso === 2027 && p.estado === "en_trabajo");

describe("permisos y cuerpo", () => {
  it("sin sesión 401 y comprador 403, sin tocar la base", async () => {
    for (const [rol, esperado] of [
      ["sin_sesion", 401],
      ["comprador", 403],
    ] as const) {
      estadoFalso.rol = rol;
      expect((await simular()).status).toBe(esperado);
      expect((await confirmar()).status).toBe(esperado);
    }
    expect(proyecciones()).toHaveLength(0);
  });

  it("cuerpo inválido 400 (sin simular, abrir sin confirmación, claves de más) y sin JSON 415", async () => {
    expect((await cambioDeAnio(enviar("POST", "/x", {}))).status).toBe(400);
    const sinConf = await cambioDeAnio(enviar("POST", "/x", { simular: false }));
    expect(sinConf.status).toBe(400);
    expect((await leer(sinConf)).error).toContain("Entiendo que Compras pasará");
    expect((await cambioDeAnio(enviar("POST", "/x", { simular: false, confirmacion: false }))).status).toBe(400);
    expect((await cambioDeAnio(enviar("POST", "/x", { simular: true, otra: 1 }))).status).toBe(400);
    expect((await cambioDeAnio(enviar("POST", "/x", { simular: true }, "text/plain"))).status).toBe(415);
  });
});

describe("disponibilidad (§5.6.1)", () => {
  it("sin viva: 409 sin_viva; y el estado inicial dice que no hay viva", async () => {
    const r = await simular();
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "sin_viva", error: MENSAJES_CAMBIO_DE_ANIO.sin_viva });
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });

  it("con k' todavía en 2026: 409 anio_no_disponible y `cambio_de_anio.disponible = false` con su motivo; no se crea nada", async () => {
    await vivaConDecision();
    const r = await simular();
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "anio_no_disponible", error: "La proyección 2027–2028 se abre cuando se publique enero de 2027." });
    const e = (await leer<RespuestaProyeccionConVivaApi>(await estadoInicial())).data;
    expect(e.cambio_de_anio).toEqual({ disponible: false, anio_nuevo: 2027, motivo: "La proyección 2027–2028 se abre cuando se publique enero de 2027.", en_preparacion_id: null });
    expect(delAnioNuevo()).toHaveLength(0);
    expect(llamadasRpc).toEqual([]);
  });

  it("con enero de 2027 publicado: `cambio_de_anio.disponible = true`", async () => {
    await vivaConDecision();
    publicarEnero();
    const e = (await leer<RespuestaProyeccionConVivaApi>(await estadoInicial())).data;
    expect(e.cambio_de_anio).toEqual({ disponible: true, anio_nuevo: 2027, motivo: null, en_preparacion_id: null });
  });
});

describe("vista previa (simular)", () => {
  it("crea la del año nuevo (en trabajo, sin es_viva, copiada de la viva, hasta ene-27), hereda por el cálculo y anota la herencia; Compras sigue con la viva", async () => {
    const viva = await vivaConDecision();
    // Un registro de 2027 SIN decisión pero con % propio (crecimiento de la fila para Y+1 en la saliente): no es una decisión y no se hereda.
    const otraClave = (filasDe("proyeccion_filas").find((f) => f.proyeccion_id === viva && f.tienda_id === null && f.clave !== DENIM_REC) as Fila).clave as string;
    registro(viva, otraClave, 2027).crecimiento_pct = 12;
    publicarEnero();
    const antes = CALCULOS.length;

    const r = await simular();
    expect(r.status).toBe(200);
    const s = (await leer<SimulacionCambioDeAnioApi>(r)).data;
    const [nueva] = delAnioNuevo();
    expect(nueva).toMatchObject({ anio_en_curso: 2027, copiada_de_id: viva, hasta_periodo: "2027-01-01", nombre: "Proyección 2027–2028 (en preparación)" });
    expect(nueva.es_viva).not.toBe(true);
    expect(s).toMatchObject({ simulado: true, anio_nuevo: 2027, k: "2027-01", heredadas: 1, no_heredadas: [], viva: { id: viva, anio_en_curso: 2026 } });
    expect(s.en_preparacion).toMatchObject({ id: nueva.id, hasta_periodo: "2027-01", reutilizada: false });
    expect(s.prerrequisitos.bloquea).toEqual([]);

    // D1: el cálculo del año nuevo recibió como previas SOLO las decisiones de 2027 de la viva, sin el % de crecimiento y sin el previo que solo
    // traía el %; y el plan anterior (I4) es la viva de 2026.
    const calculo = CALCULOS[CALCULOS.length - 1];
    expect(CALCULOS.length).toBe(antes + 1);
    expect(calculo.anio).toBe(2027);
    expect([...(calculo.previas?.filas.keys() ?? [])]).toEqual([`${DENIM_REC}#2027`]);
    expect(calculo.previas?.filas.get(`${DENIM_REC}#2027`)).toMatchObject({ decidido: 5000, origen: "manual", nota: "Comité", crecimiento_pct: null });
    expect([...(calculo.previas?.tiendas.keys() ?? [])].every((k) => k.endsWith("#2027"))).toBe(true);
    expect(calculo.planAnterior?.nombre).toBe("Proyección 2026–2027");

    // La decisión quedó en el año en curso de la nueva, con su firma y nota.
    expect(registro(nueva.id as string, DENIM_REC, 2027)).toMatchObject({ decidido: 5000, origen: "manual", nota: "Comité" });
    expect(registro(nueva.id as string, otraClave, 2027).crecimiento_pct ?? null).toBeNull();

    // La herencia se pidió con la revisión de la viva leída antes del cálculo y firmada; el pase no.
    expect(llamadasRpc).toEqual([{ rpc: "registrar_herencia_anio", p: { saliente_id: viva, nueva_id: nueva.id, revision_saliente: 0, usuario_nombre: "Javier", rol: "planner", perfil_id: "99999999-9999-4999-8999-999999999999" } }]);
    expect(proyecciones().find((p) => p.id === viva)).toMatchObject({ es_viva: true, estado: "en_trabajo" });

    // El estado inicial ofrece el cambio con la en preparación.
    const e = (await leer<RespuestaProyeccionConVivaApi>(await estadoInicial())).data;
    expect(e.cambio_de_anio).toEqual({ disponible: true, anio_nuevo: 2027, motivo: null, en_preparacion_id: nueva.id });
    expect(e.viva?.id).toBe(viva);
  });

  it("una segunda vista previa sin cambios reutiliza la en preparación sin recalcular", async () => {
    await vivaConDecision();
    publicarEnero();
    await simular();
    const n = CALCULOS.length;
    const r = await simular();
    expect(r.status).toBe(200);
    expect((await leer<SimulacionCambioDeAnioApi>(r)).data.en_preparacion.reutilizada).toBe(true);
    expect(CALCULOS.length).toBe(n);
    expect(delAnioNuevo()).toHaveLength(1);
  });

  it("si la viva cambió desde la vista previa (revisión), la siguiente recalcula la en preparación", async () => {
    const viva = await vivaConDecision();
    publicarEnero();
    await simular();
    const n = CALCULOS.length;
    sembrar("proyeccion_revision", [{ proyeccion_id: viva, revision: 3 }]);
    const r = await simular();
    expect((await leer<SimulacionCambioDeAnioApi>(r)).data.en_preparacion.reutilizada).toBe(false);
    expect(CALCULOS.length).toBe(n + 1);
    expect(llamadasRpc.at(-1)?.p.revision_saliente).toBe(3);
  });

  it("si cambió la huella de entrada del cálculo (la marca «desactualizada»: aquí la configuración de 02b), la siguiente recalcula", async () => {
    await vivaConDecision();
    publicarEnero();
    await simular();
    const n = CALCULOS.length;
    contexto.huellaFlujo = "otra-configuracion";
    const r = await simular();
    expect(r.status).toBe(200);
    expect((await leer<SimulacionCambioDeAnioApi>(r)).data.en_preparacion.reutilizada).toBe(false);
    expect(CALCULOS.length).toBe(n + 1);
  });

  it("al reutilizar se vuelven a mirar los prerrequisitos: si algo bloquea, 409 prerrequisitos (como al calcular) y sin recalcular", async () => {
    await vivaConDecision();
    publicarEnero();
    await simular();
    const n = CALCULOS.length;
    llamadasRpc.length = 0;
    // Se despublica un mes de los últimos doce (meses_faltantes bloquea el cálculo; no marca desactualizada).
    contexto.mesesPublicados = contexto.mesesPublicados.filter((m) => !m.startsWith("2026-06"));
    for (const r of [await simular(), await confirmar()]) {
      expect(r.status).toBe(409);
      const cuerpo = await leer(r);
      expect(cuerpo.codigo).toBe("prerrequisitos");
      expect(cuerpo.bloquea).toEqual([expect.objectContaining({ codigo: "meses_faltantes", detalle: ["2026-06"] })]);
    }
    expect(CALCULOS.length).toBe(n);
    expect(llamadasRpc).toEqual([]);
  });

  it("la en preparación es de solo lectura por las rutas de escritura: 409 en_preparacion (decidir, recalcular, editar, borrar)", async () => {
    const viva = await vivaConDecision();
    publicarEnero();
    await simular();
    const [nueva] = delAnioNuevo();
    const n = CALCULOS.length;
    const fila = filaDe(nueva.id as string, DENIM_REC).id as string;
    const respuestas = [
      await decidirFila(enviar("PUT", "/x", { decidido: 1, origen: "manual" }), ctx(nueva.id as string, { filaId: fila, anio: "2027" })),
      await calcular(enviar("POST", "/x"), ctx(nueva.id as string)),
      await editar(enviar("PATCH", "/x", { nota: "x" }), ctx(nueva.id as string)),
      await eliminar(enviar("DELETE", "/x"), ctx(nueva.id as string)),
    ];
    for (const r of respuestas) {
      expect(r.status).toBe(409);
      expect(await leer(r)).toMatchObject({ codigo: "en_preparacion", error: MENSAJES_CAMBIO_DE_ANIO.en_preparacion_solo_lectura });
    }
    expect(CALCULOS.length).toBe(n);
    expect(delAnioNuevo()).toHaveLength(1);
    // La viva sigue escribiéndose como siempre.
    const d = await decidirFila(enviar("PUT", "/x", { decidido: 5100, origen: "manual" }), ctx(viva, { filaId: filaDe(viva, DENIM_REC).id as string, anio: "2027" }));
    expect(d.status).toBe(200);
  });

  it("si el cálculo falla, la en preparación se retira y nada cambia para Compras", async () => {
    const viva = await vivaConDecision();
    publicarEnero();
    base.errorVenta = { code: "57014", message: "canceling statement due to statement timeout" };
    const r = await simular();
    expect(r.status).toBeGreaterThanOrEqual(500);
    expect(delAnioNuevo()).toHaveLength(0);
    expect(proyecciones().find((p) => p.id === viva)).toMatchObject({ es_viva: true });
    expect(llamadasRpc).toEqual([]);
  });

  it("PV005 en la herencia (alguien decidió durante el cálculo): recalcula y hereda una vez más", async () => {
    await vivaConDecision();
    publicarEnero();
    fallosRpc.registrar_herencia_anio = ["PV005"];
    const r = await simular();
    expect(r.status).toBe(200);
    expect(llamadasRpc.map((l) => l.rpc)).toEqual(["registrar_herencia_anio", "registrar_herencia_anio"]);
  });

  it("errores de la herencia con código: HA003 → 409 calculo_en_curso; HA002 anio_no_disponible → 409; HA001 → 500 payload_invalido", async () => {
    await vivaConDecision();
    publicarEnero();
    for (const [codigo, status, esperado] of [
      ["HA003", 409, "calculo_en_curso"],
      ["HA002", 409, "anio_no_disponible"],
      ["HA001", 500, "payload_invalido"],
    ] as const) {
      fallosRpc.registrar_herencia_anio = [codigo];
      const r = await simular();
      expect(r.status, codigo).toBe(status);
      expect((await leer(r)).codigo, codigo).toBe(esperado);
    }
  });

  it("otra en trabajo de 2027 que no sale de la viva: 409 en_preparacion, sin tocarla", async () => {
    await vivaConDecision();
    publicarEnero();
    const [ajena] = sembrar("proyecciones", [{ anio_en_curso: 2027, nombre: "Ajena", estado: "en_trabajo", hasta_periodo: "2027-01-01", parametros: {}, resumen: {} }]);
    const r = await simular();
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("en_preparacion");
    expect(delAnioNuevo().map((p) => p.id)).toEqual([ajena.id]);
  });

  it("con la viva calculándose: 409 calculo_en_curso", async () => {
    const viva = await vivaConDecision();
    publicarEnero();
    (proyecciones().find((p) => p.id === viva) as Fila).calculo_incompleto = true;
    const r = await simular();
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("calculo_en_curso");
  });
});

describe("abrir el año (confirmar)", () => {
  it("tras la vista previa: reutiliza la en preparación, hereda y pasa; 201 con la viva nueva y el resumen", async () => {
    const viva = await vivaConDecision();
    publicarEnero();
    await simular();
    const [nueva] = delAnioNuevo();
    const n = CALCULOS.length;
    llamadasRpc.length = 0;

    const r = await confirmar();
    expect(r.status).toBe(201);
    const c = (await leer<CambioDeAnioConfirmadoApi>(r)).data;
    expect(CALCULOS.length).toBe(n);
    expect(llamadasRpc.map((l) => l.rpc)).toEqual(["registrar_herencia_anio", "pasar_viva"]);
    const herencia = filasDe("proyeccion_eventos").filter((e) => e.tipo === "cambio_de_anio").at(-1) as Fila;
    expect(llamadasRpc[1].p).toEqual({ saliente_id: viva, nueva_id: nueva.id, herencia_evento_id: herencia.id, usuario_nombre: "Javier", rol: "planner", perfil_id: "99999999-9999-4999-8999-999999999999" });
    expect(c).toMatchObject({ id: nueva.id, es_viva: true, anio_en_curso: 2027, nombre: "Proyección 2027–2028" });
    expect(c.cambio_de_anio).toMatchObject({ anio_nuevo: 2027, heredadas: 1, foto_cierre: { id: viva, nombre: "Cierre 2026–2027" }, repetida: false });
    expect(proyecciones().find((p) => p.id === viva)).toMatchObject({ estado: "archivada", foto_motivo: "cierre_anio", es_viva: false });

    // Un reintento después del pase: el año ya está abierto.
    const otra = await confirmar();
    expect(otra.status).toBe(409);
    expect(await leer(otra)).toMatchObject({ codigo: "anio_no_disponible", error: "La proyección 2027–2028 ya está abierta y es la viva. La 2028–2029 se abre cuando se publique enero de 2028." });
  });

  it("sin vista previa: crea, calcula, hereda y pasa en la misma petición", async () => {
    await vivaConDecision();
    publicarEnero();
    const r = await confirmar();
    expect(r.status).toBe(201);
    expect(llamadasRpc.map((l) => l.rpc)).toEqual(["registrar_herencia_anio", "pasar_viva"]);
  });

  it("PV005 en el pase: recalcula la en preparación y repite herencia y pase una vez", async () => {
    await vivaConDecision();
    publicarEnero();
    fallosRpc.pasar_viva = ["PV005"];
    const n = CALCULOS.length;
    const una = await confirmar();
    expect(una.status).toBe(201);
    expect(llamadasRpc.map((l) => l.rpc)).toEqual(["registrar_herencia_anio", "pasar_viva", "registrar_herencia_anio", "pasar_viva"]);
    // Uno al crearla y otro forzado tras el PV005.
    expect(CALCULOS.length).toBe(n + 2);
  });

  it("PV005 dos veces seguidas: 409 viva_cambio con su texto; la viva sigue siendo la viva", async () => {
    const viva = await vivaConDecision();
    publicarEnero();
    fallosRpc.pasar_viva = ["PV005", "PV005"];
    const r = await confirmar();
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "viva_cambio", error: MENSAJES_CAMBIO_DE_ANIO.viva_cambio });
    expect(proyecciones().find((p) => p.id === viva)).toMatchObject({ es_viva: true, estado: "en_trabajo" });
  });

  it("un solo reintento por petición: PV005 en la herencia y luego en el pase → 409 viva_cambio, a lo sumo dos cálculos", async () => {
    const viva = await vivaConDecision();
    publicarEnero();
    fallosRpc.registrar_herencia_anio = ["PV005"];
    fallosRpc.pasar_viva = ["PV005"];
    const n = CALCULOS.length;
    const r = await confirmar();
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("viva_cambio");
    expect(llamadasRpc.map((l) => l.rpc)).toEqual(["registrar_herencia_anio", "registrar_herencia_anio", "pasar_viva"]);
    expect(CALCULOS.length).toBeLessThanOrEqual(n + 2);
    expect(proyecciones().find((p) => p.id === viva)).toMatchObject({ es_viva: true, estado: "en_trabajo" });
  });

  it("cruce de candados en el pase (40P01): se reintenta una vez sin recalcular si nada cambió; dos veces → 409 operacion_cruzada", async () => {
    await vivaConDecision();
    publicarEnero();
    await simular();
    const n = CALCULOS.length;
    llamadasRpc.length = 0;
    fallosRpc.pasar_viva = ["40P01"];
    const una = await confirmar();
    expect(una.status).toBe(201);
    expect(llamadasRpc.map((l) => l.rpc)).toEqual(["registrar_herencia_anio", "pasar_viva", "registrar_herencia_anio", "pasar_viva"]);
    expect(CALCULOS.length).toBe(n);
  });

  it("cruce de candados dos veces (40P01 y 55P03): 409 operacion_cruzada con su texto; la viva sigue siendo la viva", async () => {
    const viva = await vivaConDecision();
    publicarEnero();
    fallosRpc.pasar_viva = ["40P01", "55P03"];
    const r = await confirmar();
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "operacion_cruzada", error: MENSAJES_CAMBIO_DE_ANIO.operacion_cruzada });
    expect(proyecciones().find((p) => p.id === viva)).toMatchObject({ es_viva: true, estado: "en_trabajo" });
  });

  it("la firma corta el nombre a 200 caracteres (el límite de usuario_nombre en la 0056)", async () => {
    await vivaConDecision();
    publicarEnero();
    const nombre = PERFIL_FALSO.nombre;
    PERFIL_FALSO.nombre = "N".repeat(250);
    try {
      expect((await confirmar()).status).toBe(201);
    } finally {
      PERFIL_FALSO.nombre = nombre;
    }
    expect(llamadasRpc.map((l) => String(l.p.usuario_nombre).length)).toEqual([200, 200]);
  });

  it("errores del pase con código: PV004 → 409 calculo_en_curso; PV002 → 409 anio_no_disponible; PV006 → 500 poscondicion", async () => {
    await vivaConDecision();
    publicarEnero();
    for (const [codigo, status, esperado] of [
      ["PV004", 409, "calculo_en_curso"],
      ["PV002", 409, "anio_no_disponible"],
      ["PV006", 500, "poscondicion"],
    ] as const) {
      fallosRpc.pasar_viva = [codigo];
      const r = await confirmar();
      expect(r.status, codigo).toBe(status);
      expect((await leer(r)).codigo, codigo).toBe(esperado);
    }
  });
});
