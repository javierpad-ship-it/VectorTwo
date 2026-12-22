import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PERFILES, escenario, eventosDe, llamadasA, tablaDe } from "./compras.fake-db";
import { reiniciarCaptura, sembrarBorrador } from "./compras.captura.fake-db";
import { crearTransporteFalso } from "./transporte-falso";
import type { TransporteCorreo } from "@/lib/correo/transporte";

// Mismo montaje que `compras.captura.handlers.test.ts`; además, el contexto de correo devuelve el transporte FALSO (nunca la red, R-43).
const correo = vi.hoisted(() => ({ transporte: null as TransporteCorreo | null, remitente: "Vector2 Compras <compras@ejemplo.pe>" as string | null, url: "https://vector2.ejemplo.pe" as string | null }));
vi.mock("@/lib/correo/configuracion", async (original) => {
  const real = await original<typeof import("@/lib/correo/configuracion")>();
  return {
    ...real,
    contextoCorreo: () => ({ transporte: correo.transporte, remitente: correo.remitente, url_publica: correo.url }),
  };
});
// QA n.º 4: la lectura de los destinatarios (tras reservar el envío) puede fallar a pedido de la prueba.
const fallas = vi.hoisted(() => ({ perfiles: false }));
vi.mock("@/lib/compras/consultas", async (original) => {
  const real = await original<typeof import("@/lib/compras/consultas")>();
  const { PostgrestError } = await import("@supabase/supabase-js");
  return {
    ...real,
    leerPerfilesPorId: async (...a: Parameters<typeof real.leerPerfilesPorId>) =>
      fallas.perfiles ? { data: [], error: new PostgrestError({ code: "57014", message: "canceling statement due to statement timeout", details: "", hint: "" }) } : real.leerPerfilesPorId(...a),
  };
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./compras.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteCaptura } = await import("./compras.captura.fake-db");
  return { supabaseAdmin: () => clienteCaptura() };
});
vi.mock("@/lib/proyeccion/servicio", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/servicio")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerCerradaParaFlujo: async (anio: number) => ({ data: falso.cerradaFalsa(anio), respuesta: null }) };
});
vi.mock("@/lib/marcas-barrer/servicio", async (original) => {
  const real = await original<typeof import("@/lib/marcas-barrer/servicio")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerRepartosVigentes: async () => ({ data: falso.repartosVigentesFalsos(), respuesta: null }) };
});
// Reglas intercompany vigentes (M13) que ve el catálogo de la captura: por defecto ninguna; una prueba agrega BETA → DENIM.
const reglasIc = vi.hoisted(() => ({ lista: [] as { id: string; marca_id: string; genero_mundo_linea_id: string; equivalencia_id: string | null; vigente_desde: string }[] }));
vi.mock("@/lib/intercompany/servicio", async (original) => {
  const real = await original<typeof import("@/lib/intercompany/servicio")>();
  return { ...real, leerVigentes: async () => ({ data: { reglas: reglasIc.lista, marcas: [] }, respuesta: null }) };
});
vi.mock("@/lib/marcas/gml/estado", async () => {
  const falso = await import("./compras.fake-db");
  return { cargarEstadoGml: async () => ({ error: null, ...falso.estadoGmlFalso() }) };
});
vi.mock("@/lib/arbol/consultas", async (original) => {
  const real = await original<typeof import("@/lib/arbol/consultas")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerEquivalencias: async () => ({ data: falso.equivalenciasDelEscenario(), error: null }) };
});
vi.mock("@/lib/responsables/consultas", async () => {
  const falso = await import("./compras.fake-db");
  return {
    leerAsignaciones: async () => ({ data: falso.escenario.asignaciones.map((a, i) => ({ id: `asig-${i}`, ...a })), error: null }),
    leerPerfiles: async () => ({ data: Object.values(falso.PERFILES).map((p) => ({ id: p.id, nombre: p.nombre, email: p.email, rol: p.rol, activo: true })), error: null }),
  };
});
vi.mock("@/lib/tiendas/consultas", async () => {
  const falso = await import("./compras.fake-db");
  return { leerTiendas: async () => ({ data: falso.tiendasFalsas(), error: null }) };
});
vi.mock("@/lib/proyeccion/contexto", async () => ({
  cargarContextoCalculo: async () => ({ data: { nodos: [], vigentes: [], agrupaciones: [], periodosClase: [], factores: [], hastaDefecto: "2026-09" }, respuesta: null }),
}));
// El exceso (R13) se controla desde la prueba: `real` usa el cálculo del flujo con la base falsa; los demás modos lo fijan.
const exceso = vi.hoisted(() => ({ modo: "real" as "real" | "ninguno" | "uno" | "sin_proyeccion" | "sin_mes" | "falla_db", llamadas: 0 }));
vi.mock("@/lib/flujo/servicio", async (original) => {
  const real = await original<typeof import("@/lib/flujo/servicio")>();
  const { fallaDb } = await import("@/lib/proyeccion/servicio-base");
  const { PostgrestError } = await import("@supabase/supabase-js");
  return {
    ...real,
    excedeTopeDeLineas: async (...args: Parameters<typeof real.excedeTopeDeLineas>) => {
      exceso.llamadas += 1;
      if (exceso.modo === "real") return real.excedeTopeDeLineas(...args);
      if (exceso.modo === "sin_proyeccion" || exceso.modo === "sin_mes") return { data: null, respuesta: real.respuestaDeErrorFlujo(exceso.modo) };
      // La base no responde al leer la huella del flujo (lo que haría `obtenerFlujo` con un error de PostgREST).
      if (exceso.modo === "falla_db") return fallaDb(new PostgrestError({ code: "57014", message: "canceling statement due to statement timeout", details: "", hint: "" }), "flujo: leer la huella");
      if (exceso.modo === "ninguno") return { data: [], respuesta: null };
      return { data: [{ fila: 0, etiqueta: "HOMBRE · URBANO · DENIM × RECONOCIDO", periodo: "2026-12", imi: 3.4, exceso: 120 }], respuesta: null };
    },
  };
});

import { POST as cambiarEtapaRuta } from "@/app/api/compras/[id]/etapa/route";
import { GET as vistaRuta, POST as declararRuta } from "@/app/api/compras/[id]/correo-sa/route";
import { POST as enviarRuta } from "@/app/api/compras/[id]/correo-sa/enviar/route";
import { POST as respuestaRuta } from "@/app/api/compras/[id]/etapa/sa-correo/route";
import { GET as aprobadoresGet, PUT as aprobadoresPut } from "@/app/api/compras/aprobadores/route";
import { POST as externoAlta } from "@/app/api/compras/aprobadores/externos/route";
import { DELETE as externoBaja } from "@/app/api/compras/aprobadores/externos/[aprobadorId]/route";
import { reiniciarCaches } from "@/lib/flujo/cache";
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import { reiniciarEscenario } from "./compras.fake-db";
import type { AprobadoresApi, CompraApi, CorreoSaApi, RespuestaEtapaApi } from "@/lib/compras/tipos-api";

/**
 * Handlers del agregado «Aprobación de SA por correo» (ficha 08h §12) con el servicio REAL, la base en memoria y un transporte falso:
 * envío automático tras `aprobar_jpa` fuera de la transacción (R-40), reenvío con freno (R-41), vista previa solo para gestores (R-34),
 * envío declarado (R-35), respuesta por correo (R-36), altas y bajas de SA externos y el `PUT` que no los borra (R-30). Todo inventado.
 */

const URL_BASE = "http://localhost/api";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const pedir = (ruta: string) => new NextRequest(`${URL_BASE}${ruta}`);
const borrar = (ruta: string) => new NextRequest(`${URL_BASE}${ruta}`, { method: "DELETE" });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const ctxAprobador = (aprobadorId: string) => ({ params: Promise.resolve({ aprobadorId }) }) as never;

const C1 = PERFILES.comprador1;
const C2 = PERFILES.comprador2;
const PL = PERFILES.planner;
const como = (quien: keyof typeof PERFILES) => {
  escenario.usuario = { rol: PERFILES[quien].rol, perfil: PERFILES[quien] };
};
const comoRol = (rol: "admin" | "gerente_compras") => {
  escenario.usuario = { rol, perfil: PL };
};
const compraDe = (id: string) => tablaDe("compras").find((c) => c.id === id);
const enviosDe = (id: string) => eventosDe(id).filter((e) => e.accion === "enviar_sa_correo");
const EXTERNO = { id: "a1000000-0000-4000-8000-000000000001", nombre: "Rosa Externa", email: "rosa@externo.pe" };

const transporte = crearTransporteFalso();

/** El doble de `cambiar_etapa_compra`: mueve la etapa (y `etapa_desde`), sube la revisión y deja la fila del historial. */
const funcionEtapa = (hacia: string) => (a: Record<string, unknown>) => {
  const c = compraDe(String(a.p_compra));
  if (!c) return { ok: false, motivo: "no_encontrada" };
  const desde = c.etapa as string;
  const ahora = new Date().toISOString();
  Object.assign(c, { etapa: hacia, etapa_desde: ahora, revision: Number(c.revision) + 1 });
  const actor = a.p_actor as { perfil_id: string; nombre: string };
  tablaDe("compra_etapa_cambios").push({ id: `ec-${tablaDe("compra_etapa_cambios").length + 1}`, compra_id: c.id, compra_evento_id: null, accion: a.p_accion, desde, hacia, motivo: a.p_motivo, en_sustitucion: false, sin_aprobacion: false, por_correo: false, aprobador_nombre: null, respuesta_at: null, revision: c.revision, perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, rol: "comprador", created_at: ahora });
  return { ok: true, compra_id: c.id, revision: c.revision, etapa: hacia, etapa_anterior: desde, en_sustitucion: false };
};

/**
 * El doble de `reservar_envio_correo_sa` (`0054` §7.9.0): la reserva del intento con el freno de 10 minutos (otro intento en curso o
 * enviado de la ronda) y el tope de 5 fallos por hora. Síncrono, como el candado: la segunda de dos llamadas ve la reserva de la primera.
 */
const funcionReserva = (a: Record<string, unknown>) => {
  const c = compraDe(String(a.p_compra));
  if (!c) return { ok: false, motivo: "no_encontrada" };
  if (c.etapa !== "aprobacion_jpa") return { ok: false, motivo: "no_espera_sa", detalle: { etapa: c.etapa } };
  const ahora = Date.now();
  const desde = Date.parse(String(c.etapa_desde ?? ""));
  const intentos = tablaDe("compra_correo_sa_intentos").filter((i) => i.compra_id === c.id);
  const t = (i: Record<string, unknown>) => Date.parse(String(i.created_at));
  if (intentos.some((i) => (i.estado === "enviando" || i.estado === "enviado") && (Number.isNaN(desde) || t(i) >= desde) && ahora - t(i) < 10 * 60_000)) return { ok: false, motivo: "reenvio_muy_seguido" };
  if (intentos.filter((i) => i.estado === "fallido" && ahora - t(i) < 60 * 60_000).length >= 5) return { ok: false, motivo: "demasiados_fallos" };
  const id = randomUUID();
  tablaDe("compra_correo_sa_intentos").push({ id, compra_id: c.id, canal: a.p_canal, revision: a.p_revision, estado: "enviando", perfil_id: (a.p_actor as { perfil_id: string }).perfil_id, created_at: new Date(ahora).toISOString() });
  return { ok: true, intento_id: id, compra_id: c.id, revision: c.revision, canal: a.p_canal };
};

/** El doble de `registrar_envio_correo_sa`: deja el evento `enviar_sa_correo` (sin tocar la compra) y cierra la reserva, como la `0054` §7.9.1. */
const funcionEnvio = (a: Record<string, unknown>) => {
  const c = compraDe(String(a.p_compra));
  if (!c) return { ok: false, motivo: "no_encontrada" };
  const actor = a.p_actor as { perfil_id: string; nombre: string };
  const det = a.p_detalle as { canal: string; resultado: string; intento?: string };
  if (det.canal === "automatico" || det.canal === "reenvio") {
    const intento = tablaDe("compra_correo_sa_intentos").find((i) => i.id === det.intento);
    if (!intento || intento.estado !== "enviando") return { ok: false, motivo: "intento_invalido" };
    intento.estado = det.resultado;
  }
  const id = `ev-sa-${tablaDe("compra_eventos").length + 1}`;
  tablaDe("compra_eventos").push({ id, compra_id: c.id, linea_id: null, accion: "enviar_sa_correo", antes: null, despues: { ...(a.p_detalle as object), revision: a.p_revision }, motivo: null, resumen: "Correo a SA", perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, created_at: new Date().toISOString() });
  return { ok: true, compra_id: c.id, numero: c.numero, evento_id: id, revision: c.revision, revision_enviada: a.p_revision };
};

/** El doble de `registrar_respuesta_sa_correo` (lo feliz: el servicio ya validó; los rechazos bajo candado se fuerzan aparte). */
const funcionRespuesta = (a: Record<string, unknown>) => {
  const c = compraDe(String(a.p_compra));
  if (!c) return { ok: false, motivo: "no_encontrada" };
  const hacia = a.p_respuesta === "aprobar" ? "aprobacion_sa" : "negociacion";
  const ahora = new Date().toISOString();
  Object.assign(c, { etapa: hacia, etapa_desde: ahora, revision: Number(c.revision) + 1 });
  const actor = a.p_actor as { perfil_id: string; nombre: string };
  const externo = tablaDe("compra_aprobadores").find((x) => x.id === a.p_aprobador);
  tablaDe("compra_etapa_cambios").push({ id: `ec-${tablaDe("compra_etapa_cambios").length + 1}`, compra_id: c.id, compra_evento_id: null, accion: a.p_respuesta === "aprobar" ? "aprobar_sa" : "devolver", desde: "aprobacion_jpa", hacia, motivo: a.p_nota, en_sustitucion: false, sin_aprobacion: false, por_correo: true, aprobador_nombre: externo?.nombre ?? null, respuesta_at: a.p_respuesta_at, revision: c.revision, perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, rol: "planner", created_at: ahora });
  return { ok: true, compra_id: c.id, revision: c.revision, etapa: hacia, revision_enviada: 1 };
};

const designar = (paso: "jpa" | "sa", p: { id: string }) => tablaDe("compra_aprobadores").push({ id: `ap-${paso}-${p.id}`, paso, perfil_id: p.id, nombre: null, email: null, activo: true });
const designarExterno = (x = EXTERNO, activo = true) => tablaDe("compra_aprobadores").push({ id: x.id, paso: "sa", perfil_id: null, nombre: x.nombre, email: x.email, activo });

/** Una compra de C1 en «Propuesta», C2 designado JPA y (por defecto) un SA externo. */
function escenarioJpa(op: { externo?: boolean } = {}) {
  designar("jpa", C2);
  if (op.externo !== false) designarExterno();
  return sembrarBorrador(C1, { etapa: "propuesta" });
}

/** C2 aprueba JPA: la compra pasa a «Aprobación JPA» con revisión 1. */
async function aprobarJpa(compra: string) {
  como("comprador2");
  const r = await cambiarEtapaRuta(enviar("POST", `/compras/${compra}/etapa`, { revision: 0, accion: "aprobar_jpa" }), ctx(compra));
  expect(r.status).toBe(200);
  return (await leer<RespuestaEtapaApi>(r)).data;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T15:00:00.000Z"));
  reiniciarEscenario();
  reiniciarCaptura();
  reiniciarCaches();
  reiniciarCacheCatalogo();
  exceso.modo = "real";
  exceso.llamadas = 0;
  reglasIc.lista = [];
  transporte.reiniciar();
  correo.transporte = transporte;
  correo.remitente = "Vector2 Compras <compras@ejemplo.pe>";
  correo.url = "https://vector2.ejemplo.pe";
  fallas.perfiles = false;
  for (const p of Object.values(PERFILES)) if (!tablaDe("perfiles").some((x) => x.id === p.id)) tablaDe("perfiles").push({ id: p.id, nombre: p.nombre, email: p.email, rol: p.rol, activo: true });
  escenario.rpcForzadas.cambiar_etapa_compra = funcionEtapa("aprobacion_jpa");
  escenario.rpcForzadas.reservar_envio_correo_sa = funcionReserva;
  escenario.rpcForzadas.registrar_envio_correo_sa = funcionEnvio;
  escenario.rpcForzadas.registrar_respuesta_sa_correo = funcionRespuesta;
});
afterEach(() => {
  vi.useRealTimers();
});

describe("R-40 · envío automático tras aprobar JPA (fuera de la transacción; un fallo no revierte la aprobación)", () => {
  it("con SA externo y servicio configurado: un correo Para el externo, CC creador y JPA, Responder a JPA; se registra con el actor JPA y la revisión de la aprobación", async () => {
    const b = escenarioJpa();
    const data = await aprobarJpa(b.compra);
    expect(data).toMatchObject({ etapa: "aprobacion_jpa", revision: 1 });
    expect(data.envio_correo_sa).toMatchObject({ resultado: "enviado", para: [EXTERNO.nombre], cc: [C1.nombre, C2.nombre] });
    expect(data.envio_correo_sa?.mensaje).toContain(EXTERNO.nombre);
    expect(data.correo_sa).toMatchObject({ envios: 1, resultado: "enviado", canal: "automatico", revision: 1 });
    expect(transporte.enviados).toHaveLength(1);
    const m = transporte.enviados[0];
    expect(m).toMatchObject({ de: "Vector2 Compras <compras@ejemplo.pe>", para: [EXTERNO.email], cc: [C1.email, C2.email], responder_a: [C2.email] });
    expect(m.idempotencia).toMatch(new RegExp(`^sa-${b.compra}-1-[0-9a-f-]{36}$`));
    expect(m.asunto).not.toMatch(/[\r\n]/);
    expect(m.html).toContain("https://vector2.ejemplo.pe/compras");
    const [reg] = llamadasA("registrar_envio_correo_sa");
    expect(reg.args).toMatchObject({ p_compra: b.compra, p_revision: 1, p_actor: { perfil_id: C2.id, nombre: C2.nombre } });
    expect(reg.args.p_detalle).toMatchObject({ canal: "automatico", resultado: "enviado", formato: "SA-1", para: [EXTERNO.nombre], cc: [C1.nombre, C2.nombre], mensaje_id: "msg-1" });
    // Antes de enviar, la reserva atómica (actor JPA, revisión de la aprobación); el registro la cierra y la idempotencia la lleva.
    const [res] = llamadasA("reservar_envio_correo_sa");
    expect(res.args).toMatchObject({ p_compra: b.compra, p_revision: 1, p_canal: "automatico", p_actor: { perfil_id: C2.id } });
    const intento = (reg.args.p_detalle as { intento: string }).intento;
    expect(tablaDe("compra_correo_sa_intentos")).toEqual([expect.objectContaining({ id: intento, estado: "enviado", canal: "automatico" })]);
    expect(m.idempotencia).toBe(`sa-${b.compra}-1-${intento}`);
    expect(escenario.llamadas.findIndex((l) => l.nombre === "reservar_envio_correo_sa")).toBeLessThan(escenario.llamadas.findIndex((l) => l.nombre === "registrar_envio_correo_sa"));
    expect((reg.args.p_detalle as { huella: string }).huella).toMatch(/^[0-9a-f]{64}$/);
    // Sin correos en el registro ni en la respuesta (B1): solo nombres.
    expect(JSON.stringify(reg.args.p_detalle)).not.toContain("@");
    expect(JSON.stringify(data.envio_correo_sa)).not.toContain("@");
    expect(enviosDe(b.compra)).toHaveLength(1);
  });

  it("si el proveedor no responde (tiempo agotado) o el transporte lanza: la compra queda aprobada, la respuesta dice «fallido» y el intento queda registrado", async () => {
    transporte.modo = "tiempo_agotado";
    const b = escenarioJpa();
    const data = await aprobarJpa(b.compra);
    expect(compraDe(b.compra)).toMatchObject({ etapa: "aprobacion_jpa", revision: 1 });
    expect(data.envio_correo_sa).toMatchObject({ resultado: "fallido", para: [EXTERNO.nombre] });
    expect(llamadasA("registrar_envio_correo_sa")[0].args.p_detalle).toMatchObject({ canal: "automatico", resultado: "fallido", error: { codigo: "tiempo_agotado" } });
    expect(data.correo_sa).toMatchObject({ resultado: "fallido", envios: 1 });

    transporte.reiniciar();
    transporte.modo = "lanza";
    const otra = sembrarBorrador(C1, { etapa: "propuesta" });
    const d2 = await aprobarJpa(otra.compra);
    expect(d2.envio_correo_sa).toMatchObject({ resultado: "fallido" });
    expect(llamadasA("registrar_envio_correo_sa")[1].args.p_detalle).toMatchObject({ resultado: "fallido", error: { codigo: "red" } });
  });

  it("si el REGISTRO del envío falla, la aprobación y la respuesta no cambian (queda en el registro del servidor)", async () => {
    escenario.rpcForzadas.registrar_envio_correo_sa = () => ({ ok: false, motivo: "sin_permiso" });
    const espia = vi.spyOn(console, "error").mockImplementation(() => {});
    const b = escenarioJpa();
    const data = await aprobarJpa(b.compra);
    expect(data.envio_correo_sa?.resultado).toBe("enviado");
    expect(compraDe(b.compra)?.etapa).toBe("aprobacion_jpa");
    expect(espia).toHaveBeenCalled();
    espia.mockRestore();
  });

  it("sin SA externo no se envía ni se registra nada (sin_sa_externo); con el servicio apagado tampoco (no_configurado)", async () => {
    const b = escenarioJpa({ externo: false });
    const d = await aprobarJpa(b.compra);
    expect(d.envio_correo_sa).toMatchObject({ resultado: "sin_sa_externo", para: [], cc: [] });
    expect(d.correo_sa ?? null).toBeNull();
    designarExterno();
    correo.transporte = null;
    const otra = sembrarBorrador(C1, { etapa: "propuesta" });
    const d2 = await aprobarJpa(otra.compra);
    expect(d2.envio_correo_sa).toMatchObject({ resultado: "no_configurado", para: [EXTERNO.nombre] });
    expect(d2.correo_sa).toMatchObject({ envios: 0, resultado: null });
    expect(transporte.enviados).toEqual([]);
    expect(llamadasA("registrar_envio_correo_sa")).toEqual([]);
  });

  it("las demás acciones nunca envían (proponer no trae envio_correo_sa)", async () => {
    designarExterno();
    escenario.rpcForzadas.cambiar_etapa_compra = funcionEtapa("propuesta");
    const b = sembrarBorrador(C1, { etapa: "negociacion" });
    como("comprador1");
    const r = await cambiarEtapaRuta(enviar("POST", `/compras/${b.compra}/etapa`, { revision: 0, accion: "proponer" }), ctx(b.compra));
    expect(r.status).toBe(200);
    expect((await leer<RespuestaEtapaApi>(r)).data.envio_correo_sa).toBeUndefined();
    expect(transporte.enviados).toEqual([]);
  });

  it("hallazgo M1: sin URL_PUBLICA https el automático responde no_configurado y no envía ni reserva nada (nunca usa el origen de la petición)", async () => {
    correo.url = null;
    const b = escenarioJpa();
    const d = await aprobarJpa(b.compra);
    expect(d.envio_correo_sa).toMatchObject({ resultado: "no_configurado", para: [EXTERNO.nombre] });
    expect(transporte.enviados).toEqual([]);
    expect(llamadasA("reservar_envio_correo_sa")).toEqual([]);
    expect(llamadasA("registrar_envio_correo_sa")).toEqual([]);
  });

  it("si la base no reserva el envío automático (freno o tope), no se llama al proveedor ni se registra; la aprobación queda y la respuesta dice «fallido»", async () => {
    const espia = vi.spyOn(console, "error").mockImplementation(() => {});
    escenario.rpcForzadas.reservar_envio_correo_sa = () => ({ ok: false, motivo: "demasiados_fallos", detalle: { fallos: 5 } });
    const b = escenarioJpa();
    const d = await aprobarJpa(b.compra);
    expect(compraDe(b.compra)?.etapa).toBe("aprobacion_jpa");
    expect(d.envio_correo_sa).toMatchObject({ resultado: "fallido", mensaje: expect.stringContaining("última hora") });
    expect(transporte.enviados).toEqual([]);
    expect(llamadasA("registrar_envio_correo_sa")).toEqual([]);
    espia.mockRestore();
  });

  it("QA n.º 4: si falla la lectura de los destinatarios tras reservar, queda un evento FALLIDO (código preparacion) y la lista dice «falló», no «sin enviar»", async () => {
    const espia = vi.spyOn(console, "error").mockImplementation(() => {});
    const b = escenarioJpa();
    fallas.perfiles = true;
    const d = await aprobarJpa(b.compra);
    fallas.perfiles = false;
    expect(compraDe(b.compra)?.etapa).toBe("aprobacion_jpa");
    expect(d.envio_correo_sa).toMatchObject({ resultado: "fallido", para: [EXTERNO.nombre], cc: [], mensaje: "no se pudo preparar el correo" });
    expect(transporte.enviados).toEqual([]);
    const [reg] = llamadasA("registrar_envio_correo_sa");
    expect(reg.args).toMatchObject({ p_compra: b.compra, p_revision: 1, p_actor: { perfil_id: C2.id } });
    expect(reg.args.p_detalle).toMatchObject({ canal: "automatico", resultado: "fallido", para: [EXTERNO.nombre], cc: [], error: { codigo: "preparacion" } });
    expect((reg.args.p_detalle as { intento?: string }).intento).toBe(tablaDe("compra_correo_sa_intentos")[0].id);
    expect(tablaDe("compra_correo_sa_intentos")[0].estado).toBe("fallido");
    expect(d.correo_sa).toMatchObject({ envios: 1, resultado: "fallido" });
    espia.mockRestore();
  });
});

describe("R-41 · «Reenviar a SA» por el servicio (gestores, freno de 10 minutos tras un envío correcto)", () => {
  it("tras un automático correcto: 429 antes de 10 min; a los 11 min se reenvía (canal reenvio, actor el gestor)", async () => {
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    como("planner");
    const seguido = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra));
    expect(seguido.status).toBe(429);
    expect((await leer(seguido)).codigo).toBe("reenvio_muy_seguido");
    vi.setSystemTime(new Date("2026-10-15T15:11:00.000Z"));
    const r = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra));
    expect(r.status).toBe(200);
    const d = (await leer<RespuestaEtapaApi>(r)).data;
    expect(d.envio_correo_sa).toMatchObject({ resultado: "enviado" });
    expect(d.revision).toBe(1);
    expect(llamadasA("registrar_envio_correo_sa")[1].args).toMatchObject({ p_revision: 1, p_actor: { perfil_id: PL.id }, p_detalle: { canal: "reenvio", resultado: "enviado" } });
    expect(transporte.enviados).toHaveLength(2);
  });

  it("tras un automático FALLIDO se puede reenviar enseguida; un fallo del reenvío responde 200 con «fallido»", async () => {
    transporte.modo = "rechazado";
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    comoRol("gerente_compras");
    const r = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra));
    expect(r.status).toBe(200);
    expect((await leer<RespuestaEtapaApi>(r)).data.envio_correo_sa).toMatchObject({ resultado: "fallido" });
  });

  it("revisión vieja → 409 compra_cambio; apagado → 409 correo_no_configurado; fuera de «Aprobación JPA» → 409 no_espera_sa; sin externo → 409 sin_sa_externo; todo sin enviar", async () => {
    correo.transporte = null;
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    correo.transporte = transporte;
    como("planner");
    const vieja = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 0 }), ctx(b.compra));
    expect([vieja.status, (await leer(vieja)).codigo]).toEqual([409, "compra_cambio"]);
    correo.transporte = null;
    const apagado = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra));
    expect([apagado.status, (await leer(apagado)).codigo]).toEqual([409, "correo_no_configurado"]);
    correo.transporte = transporte;
    const neg = sembrarBorrador(C1, { etapa: "negociacion" });
    const fuera = await enviarRuta(enviar("POST", `/compras/${neg.compra}/correo-sa/enviar`, { revision: 0 }), ctx(neg.compra));
    expect([fuera.status, (await leer(fuera)).codigo]).toEqual([409, "no_espera_sa"]);
    tablaDe("compra_aprobadores").splice(tablaDe("compra_aprobadores").findIndex((x) => x.id === EXTERNO.id), 1);
    const sin = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra));
    expect([sin.status, (await leer(sin)).codigo]).toEqual([409, "sin_sa_externo"]);
    expect(transporte.enviados).toEqual([]);
  });
});

describe("R-41 · freno ATÓMICO y tope de fallos (hallazgos B1 de seguridad y n.º 2 de QA)", () => {
  it("dos «Enviar ahora» a la vez: la reserva deja pasar uno; el otro recibe 429 reenvio_muy_seguido y sale UN solo correo", async () => {
    correo.transporte = null;
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    correo.transporte = transporte;
    como("planner");
    const [r1, r2] = await Promise.all([
      enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra)),
      enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra)),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 429]);
    const rechazada = r1.status === 429 ? r1 : r2;
    expect((await leer(rechazada)).codigo).toBe("reenvio_muy_seguido");
    expect(transporte.enviados).toHaveLength(1);
    expect(llamadasA("reservar_envio_correo_sa")).toHaveLength(2);
    expect(llamadasA("registrar_envio_correo_sa")).toHaveLength(1);
  });

  it("con un intento EN CURSO (reservado, sin registrar todavía: p. ej. el automático de otra petición) el reenvío recibe 429 sin enviar", async () => {
    correo.transporte = null;
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    correo.transporte = transporte;
    funcionReserva({ p_compra: b.compra, p_revision: 1, p_canal: "automatico", p_actor: { perfil_id: C2.id } });
    como("planner");
    const r = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra));
    expect([r.status, (await leer(r)).codigo]).toEqual([429, "reenvio_muy_seguido"]);
    expect(transporte.enviados).toEqual([]);
  });

  it("tras 5 fallos de la compra en la última hora → 429 demasiados_fallos (la pantalla cae al respaldo); pasada la hora se reintenta", async () => {
    transporte.modo = "rechazado";
    correo.transporte = null;
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    correo.transporte = transporte;
    comoRol("gerente_compras");
    for (let i = 0; i < 5; i++) {
      const r = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra));
      expect((await leer<RespuestaEtapaApi>(r)).data.envio_correo_sa?.resultado).toBe("fallido");
    }
    const tope = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra));
    expect(tope.status).toBe(429);
    expect(await leer(tope)).toMatchObject({ codigo: "demasiados_fallos", error: expect.stringContaining("desde tu correo") });
    expect(transporte.enviados).toHaveLength(5);
    vi.setSystemTime(new Date("2026-10-15T16:01:00.000Z"));
    transporte.modo = "ok";
    const r = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra));
    expect((await leer<RespuestaEtapaApi>(r)).data.envio_correo_sa?.resultado).toBe("enviado");
  });

  it("hallazgo M1: sin URL_PUBLICA, «Enviar ahora» → 409 correo_no_configurado; la vista previa dice servicio apagado y va SIN enlace", async () => {
    correo.transporte = null;
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    correo.transporte = transporte;
    correo.url = null;
    como("planner");
    const r = await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra));
    expect([r.status, (await leer(r)).codigo]).toEqual([409, "correo_no_configurado"]);
    expect(transporte.enviados).toEqual([]);
    const v = (await leer<CorreoSaApi>(await vistaRuta(pedir(`/compras/${b.compra}/correo-sa`), ctx(b.compra)))).data;
    expect(v.servicio_configurado).toBe(false);
    expect(v.html).not.toMatch(/href=/);
    expect(v.texto).not.toContain("Ver en Vector2");
    expect(v.texto).not.toContain("localhost");
  });
});

describe("R-34 · vista previa y respaldo mailto (solo gestores; los correos solo aquí)", () => {
  it("el planner recibe Para y CC con correos, el mailto codificado, el texto para copiar y el último envío de la ronda", async () => {
    correo.transporte = null;
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    como("planner");
    const r = await vistaRuta(pedir(`/compras/${b.compra}/correo-sa`), ctx(b.compra));
    expect(r.status).toBe(200);
    const v = (await leer<CorreoSaApi>(r)).data;
    expect(v).toMatchObject({ formato: "SA-1", revision: 1, servicio_configurado: false, cabe_en_enlace: true, ultimo_envio: null });
    expect(v.para).toEqual([expect.objectContaining({ nombre: EXTERNO.nombre, email: EXTERNO.email })]);
    expect(v.cc.map((x) => x.email)).toEqual([C1.email, C2.email]);
    expect(v.mailto.startsWith(`mailto:${EXTERNO.email}?cc=${C1.email},${C2.email}&subject=`)).toBe(true);
    expect(v.asunto).not.toMatch(/[\r\n]/);
    expect(v.texto_para_copiar).toContain(v.asunto);
    // 08p E2 (R-37): el detalle cargado de la base trae sus partes; el correo lleva la tabla de la forma de pago.
    expect(v.texto_para_copiar).toContain("FORMA DE PAGO: Contado · sin IGV\n- Contado · 15/12/2026 · S/ 3,000.00\nTotal de pagos: S/ 3,000.00");
    expect(v.html).not.toMatch(/<script|<img|<link|<style|url\(/i);
  });

  it("fuera de «Aprobación JPA» → 409 no_espera_sa; sin SA externo → 409 sin_sa_externo; compra inexistente → 404", async () => {
    const neg = sembrarBorrador(C1, { etapa: "negociacion" });
    designarExterno();
    como("planner");
    const fuera = await vistaRuta(pedir(`/compras/${neg.compra}/correo-sa`), ctx(neg.compra));
    expect([fuera.status, (await leer(fuera)).codigo]).toEqual([409, "no_espera_sa"]);
    tablaDe("compra_aprobadores").length = 0;
    designar("jpa", C2);
    const b = sembrarBorrador(C1, { etapa: "propuesta" });
    await aprobarJpa(b.compra);
    como("planner");
    const sin = await vistaRuta(pedir(`/compras/${b.compra}/correo-sa`), ctx(b.compra));
    expect([sin.status, (await leer(sin)).codigo]).toEqual([409, "sin_sa_externo"]);
    const nada = "f9999999-0000-4000-8000-000000000000";
    expect((await vistaRuta(pedir(`/compras/${nada}/correo-sa`), ctx(nada))).status).toBe(404);
  });

  it("el comprador (aunque haya aprobado JPA) no ve la vista previa ni declara ni reenvía: 403 del guard", async () => {
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    como("comprador2");
    expect((await vistaRuta(pedir(`/compras/${b.compra}/correo-sa`), ctx(b.compra))).status).toBe(403);
    expect((await declararRuta(enviar("POST", `/compras/${b.compra}/correo-sa`, { revision: 1, via: "mailto" }), ctx(b.compra))).status).toBe(403);
    expect((await enviarRuta(enviar("POST", `/compras/${b.compra}/correo-sa/enviar`, { revision: 1 }), ctx(b.compra))).status).toBe(403);
  });
});

describe("R-35 · «Ya lo envié» (envío declarado: un evento y nada más)", () => {
  it("deja un evento canal mailto, resultado declarado, con nombres; no sube la revisión ni cambia la etapa", async () => {
    correo.transporte = null;
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    como("planner");
    const r = await declararRuta(enviar("POST", `/compras/${b.compra}/correo-sa`, { revision: 1, via: "copiar" }), ctx(b.compra));
    expect(r.status).toBe(200);
    const c = (await leer<CompraApi>(r)).data;
    expect(c).toMatchObject({ etapa: "aprobacion_jpa", revision: 1 });
    expect(c.correo_sa).toMatchObject({ envios: 1, canal: "copiar", resultado: "declarado", por: PL.nombre });
    const [reg] = llamadasA("registrar_envio_correo_sa");
    expect(reg.args).toMatchObject({ p_revision: 1, p_detalle: { canal: "copiar", resultado: "declarado", para: [EXTERNO.nombre] } });
    expect(JSON.stringify(reg.args.p_detalle)).not.toContain("@");
    expect(compraDe(b.compra)?.revision).toBe(1);
  });

  it("cuerpo inválido → 400; revisión vieja → 409 compra_cambio; carrera bajo candado (no_espera_sa) → 409", async () => {
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    como("planner");
    expect((await declararRuta(enviar("POST", `/compras/${b.compra}/correo-sa`, { revision: 1, via: "fax" }), ctx(b.compra))).status).toBe(400);
    const vieja = await declararRuta(enviar("POST", `/compras/${b.compra}/correo-sa`, { revision: 0, via: "mailto" }), ctx(b.compra));
    expect((await leer(vieja)).codigo).toBe("compra_cambio");
    escenario.rpcForzadas.registrar_envio_correo_sa = () => ({ ok: false, motivo: "no_espera_sa", detalle: { etapa: "aprobacion_sa" } });
    const carrera = await declararRuta(enviar("POST", `/compras/${b.compra}/correo-sa`, { revision: 1, via: "mailto" }), ctx(b.compra));
    expect(carrera.status).toBe(409);
    expect(await leer(carrera)).toMatchObject({ codigo: "no_espera_sa", error: expect.stringContaining("Aprobación SA") });
  });
});

describe("R-36 · anotar la respuesta de SA por correo (gestores; el comprador nunca)", () => {
  const ok = (revision = 1, extra: Record<string, unknown> = {}) => ({ revision, respuesta: "aprobar", aprobador_id: EXTERNO.id, respuesta_at: "2026-10-15T15:20:00-05:00", nota: "  OK por correo del 15/10  ", ...extra });

  it("QA n.º 1: SIN ningún envío registrado en la ronda (el correo salió desde el Outlook de Javier) el planner anota el OK con la hora real y la compra pasa a «Aprobación SA»", async () => {
    correo.transporte = null;
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    vi.setSystemTime(new Date("2026-10-15T20:30:00.000Z"));
    como("planner");
    expect(enviosDe(b.compra)).toEqual([]);
    const r = await respuestaRuta(enviar("POST", `/compras/${b.compra}/etapa/sa-correo`, ok()), ctx(b.compra));
    expect(r.status).toBe(200);
    const c = (await leer<CompraApi>(r)).data;
    expect(c).toMatchObject({ etapa: "aprobacion_sa", revision: 2 });
    expect(llamadasA("registrar_respuesta_sa_correo")[0].args).toEqual({
      p_compra: b.compra,
      p_revision: 1,
      p_respuesta: "aprobar",
      p_aprobador: EXTERNO.id,
      p_respuesta_at: "2026-10-15T15:20:00-05:00",
      p_nota: "OK por correo del 15/10",
      p_actor: { perfil_id: PL.id, nombre: PL.nombre },
    });
    const fila = (c.etapas ?? []).at(-1);
    expect(fila).toMatchObject({ accion: "aprobar_sa", por_correo: true, aprobador_nombre: EXTERNO.nombre });
  });

  it("fecha futura → 400 con causa futura; anterior a la aprobación JPA → 400 anterior_a_jpa; aprobador que no es externo → 409; inactivo → 409; nota vacía → 400", async () => {
    correo.transporte = null;
    const b = escenarioJpa();
    designarExterno({ id: "a1000000-0000-4000-8000-000000000002", nombre: "Inactivo", email: "inactivo@externo.pe" }, false);
    await aprobarJpa(b.compra);
    como("planner");
    await declararRuta(enviar("POST", `/compras/${b.compra}/correo-sa`, { revision: 1, via: "mailto" }), ctx(b.compra));
    const futura = await respuestaRuta(enviar("POST", `/compras/${b.compra}/etapa/sa-correo`, ok(1, { respuesta_at: "2026-10-15T16:00:00Z" })), ctx(b.compra));
    expect(futura.status).toBe(400);
    expect(await leer(futura)).toMatchObject({ codigo: "fecha_respuesta_invalida", causa: "futura" });
    const antes = await respuestaRuta(enviar("POST", `/compras/${b.compra}/etapa/sa-correo`, ok(1, { respuesta_at: "2026-10-15T14:00:00Z" })), ctx(b.compra));
    expect(await leer(antes)).toMatchObject({ codigo: "fecha_respuesta_invalida", causa: "anterior_a_jpa" });
    const noExt = await respuestaRuta(enviar("POST", `/compras/${b.compra}/etapa/sa-correo`, ok(1, { respuesta_at: "2026-10-15T15:00:00Z", aprobador_id: "a1000000-0000-4000-8000-000000000099" })), ctx(b.compra));
    expect([noExt.status, (await leer(noExt)).codigo]).toEqual([409, "no_es_aprobador"]);
    const inactivo = await respuestaRuta(enviar("POST", `/compras/${b.compra}/etapa/sa-correo`, ok(1, { respuesta_at: "2026-10-15T15:00:00Z", aprobador_id: "a1000000-0000-4000-8000-000000000002" })), ctx(b.compra));
    expect([inactivo.status, (await leer(inactivo)).codigo]).toEqual([409, "aprobador_inactivo"]);
    const sinNota = await respuestaRuta(enviar("POST", `/compras/${b.compra}/etapa/sa-correo`, ok(1, { respuesta_at: "2026-10-15T15:00:00Z", nota: "   " })), ctx(b.compra));
    expect(sinNota.status).toBe(400);
    expect(llamadasA("registrar_respuesta_sa_correo")).toEqual([]);
  });

  it("el comprador recibe 403 siempre (también quien aprobó JPA); el gerente devuelve con nota y la compra vuelve a «Negociación»; un externo_con_cuenta bajo candado → 409", async () => {
    correo.transporte = null;
    const b = escenarioJpa();
    await aprobarJpa(b.compra);
    comoRol("gerente_compras");
    await declararRuta(enviar("POST", `/compras/${b.compra}/correo-sa`, { revision: 1, via: "mailto" }), ctx(b.compra));
    como("comprador2");
    expect((await respuestaRuta(enviar("POST", `/compras/${b.compra}/etapa/sa-correo`, ok(1, { respuesta_at: "2026-10-15T15:00:00Z" })), ctx(b.compra))).status).toBe(403);
    comoRol("gerente_compras");
    escenario.rpcForzadas.registrar_respuesta_sa_correo = () => ({ ok: false, motivo: "externo_con_cuenta" });
    const cuenta = await respuestaRuta(enviar("POST", `/compras/${b.compra}/etapa/sa-correo`, ok(1, { respuesta_at: "2026-10-15T15:00:00Z" })), ctx(b.compra));
    expect([cuenta.status, (await leer(cuenta)).codigo]).toEqual([409, "externo_con_cuenta"]);
    escenario.rpcForzadas.registrar_respuesta_sa_correo = funcionRespuesta;
    const dev = await respuestaRuta(enviar("POST", `/compras/${b.compra}/etapa/sa-correo`, ok(1, { respuesta: "devolver", respuesta_at: "2026-10-15T15:00:00Z", nota: "Bajar 50 u" })), ctx(b.compra));
    expect(dev.status).toBe(200);
    expect((await leer<CompraApi>(dev)).data).toMatchObject({ etapa: "negociacion", revision: 2 });
  });
});

describe("Aprobadores SA externos: altas y bajas (solo admin) y el PUT que no los borra (R-30)", () => {
  const alta = (cuerpo: unknown) => externoAlta(enviar("POST", "/compras/aprobadores/externos", cuerpo));

  it("el admin agrega un externo (nombre recortado, correo en minúsculas): 201 con AprobadoresApi; repetido → 409 externo_repetido; correo de un usuario → 409 email_de_usuario; paso jpa → 400", async () => {
    comoRol("admin");
    const r = await alta({ paso: "sa", nombre: "  Ana   Externa ", email: "  ANA@Externo.PE " });
    expect(r.status).toBe(201);
    const a = (await leer<AprobadoresApi>(r)).data;
    expect(a.externos_sa).toEqual([expect.objectContaining({ externo: true, perfil_id: null, nombre: "Ana Externa", email: "ana@externo.pe", activo: true, externo_con_cuenta: false })]);
    const repetido = await alta({ paso: "sa", nombre: "Ana otra vez", email: "ana@externo.pe" });
    expect([repetido.status, (await leer(repetido)).codigo]).toEqual([409, "externo_repetido"]);
    const deUsuario = await alta({ paso: "sa", nombre: "Planner", email: PL.email.toUpperCase() });
    expect(deUsuario.status).toBe(409);
    expect(await leer(deUsuario)).toMatchObject({ codigo: "email_de_usuario", error: expect.stringContaining("usuario de Vector2") });
    expect((await alta({ paso: "jpa", nombre: "X Y", email: "x@y.pe" })).status).toBe(400);
    expect((await alta({ paso: "sa", nombre: "X Y", email: "no-es-correo" })).status).toBe(400);
  });

  it("tope de 10 por paso entre usuarios y externos → 409 tope_aprobadores (también en el PUT)", async () => {
    comoRol("admin");
    designar("sa", PL);
    for (let i = 1; i <= 9; i++) designarExterno({ id: `a1000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`, nombre: `Externo ${i}`, email: `e${i}@externo.pe` });
    const r = await alta({ paso: "sa", nombre: "Once", email: "once@externo.pe" });
    expect([r.status, (await leer(r)).codigo]).toEqual([409, "tope_aprobadores"]);
    const put = await aprobadoresPut(enviar("PUT", "/compras/aprobadores", { paso: "sa", perfil_ids: [PL.id, C1.id] }));
    expect([put.status, (await leer(put)).codigo]).toEqual([409, "tope_aprobadores"]);
  });

  it("R-30: el PUT de SA con [] quita a los usuarios y conserva a los externos", async () => {
    comoRol("admin");
    designar("sa", PL);
    designarExterno();
    const r = await aprobadoresPut(enviar("PUT", "/compras/aprobadores", { paso: "sa", perfil_ids: [] }));
    expect(r.status).toBe(200);
    const a = (await leer<AprobadoresApi>(r)).data;
    expect(a.sa).toEqual([]);
    expect(a.externos_sa.map((x) => x.id)).toEqual([EXTERNO.id]);
    expect(tablaDe("compra_aprobadores").map((x) => x.id)).toEqual([EXTERNO.id]);
    // Con otro usuario en la lista, tampoco toca al externo.
    const r2 = await aprobadoresPut(enviar("PUT", "/compras/aprobadores", { paso: "sa", perfil_ids: [C1.id] }));
    expect((await leer<AprobadoresApi>(r2)).data.externos_sa).toHaveLength(1);
  });

  it("el admin quita un externo: 200 y ya no está; otra vez → 404 aprobador_no_encontrado; el id de una designación de usuario → 404 sin borrarla", async () => {
    comoRol("admin");
    designarExterno();
    designar("sa", PL);
    const r = await externoBaja(borrar(`/compras/aprobadores/externos/${EXTERNO.id}`), ctxAprobador(EXTERNO.id));
    expect(r.status).toBe(200);
    expect((await leer<AprobadoresApi>(r)).data.externos_sa).toEqual([]);
    const otra = await externoBaja(borrar(`/compras/aprobadores/externos/${EXTERNO.id}`), ctxAprobador(EXTERNO.id));
    expect([otra.status, (await leer(otra)).codigo]).toEqual([404, "aprobador_no_encontrado"]);
    const idUsuario = `ap-sa-${PL.id}`;
    tablaDe("compra_aprobadores")[0].id = "a1000000-0000-4000-8000-0000000000aa";
    const deUsuario = await externoBaja(borrar("/compras/aprobadores/externos/a1000000-0000-4000-8000-0000000000aa"), ctxAprobador("a1000000-0000-4000-8000-0000000000aa"));
    expect(deUsuario.status).toBe(404);
    expect(tablaDe("compra_aprobadores")).toHaveLength(1);
    expect(idUsuario).toContain(PL.id);
  });

  it("planner y gerente no dan de alta ni de baja (403); todos ven a los externos por nombre, sin correo", async () => {
    designarExterno();
    for (const quien of ["planner", "gerente_compras"] as const) {
      if (quien === "planner") como("planner");
      else comoRol("gerente_compras");
      expect((await alta({ paso: "sa", nombre: "X Y", email: "x@y.pe" })).status).toBe(403);
      expect((await externoBaja(borrar(`/compras/aprobadores/externos/${EXTERNO.id}`), ctxAprobador(EXTERNO.id))).status).toBe(403);
      const a = (await leer<AprobadoresApi>(await aprobadoresGet())).data;
      expect(a.externos_sa).toEqual([{ id: EXTERNO.id, externo: true, perfil_id: null, nombre: EXTERNO.nombre, activo: true }]);
      expect(JSON.stringify(a)).not.toContain("@");
    }
    expect(tablaDe("compra_aprobadores")).toHaveLength(1);
  });
});
