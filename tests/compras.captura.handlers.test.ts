import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PERFILES, escenario, eventosDe, llamadasA, tablaDe } from "./compras.fake-db";
import { capturaEscenario, reiniciarCaptura, sembrarBorrador, sembrarParaEmitir, FUNCIONES_CAPTURA } from "./compras.captura.fake-db";

// Mismo montaje que `compras.handlers.test.ts`, con la base en memoria + las cinco funciones de la `0049` (`compras.captura.fake-db.ts`).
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

import { POST as crear } from "@/app/api/compras/route";
import { PATCH as editarCabecera } from "@/app/api/compras/[id]/route";
import { POST as agregarLinea } from "@/app/api/compras/[id]/lineas/route";
import { DELETE as quitarLinea, PATCH as editarLinea } from "@/app/api/compras/[id]/lineas/[lineaId]/route";
import { POST as confirmar } from "@/app/api/compras/[id]/confirmar/route";
import { POST as cambiarEtapaRuta } from "@/app/api/compras/[id]/etapa/route";
import { GET as aprobadoresRuta } from "@/app/api/compras/aprobadores/route";
import { POST as cancelar } from "@/app/api/compras/[id]/cancelar/route";
import { reiniciarCaches } from "@/lib/flujo/cache";
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import type { AprobadoresApi, CompraApi, RespuestaCrearCompraApi, RespuestaEdicionApi, VistaPreviaConfirmarApi } from "@/lib/compras/tipos-api";
import { COMPRA, LINEA, MARCA_M8, NODO_M8, PROVEEDOR } from "./compras.fixture";
import { reiniciarEscenario } from "./compras.fake-db";

/** 08p: la forma de pago, obligatoria al crear (R-2). */
const FORMA_PAGO = { pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2026-12-15", monto: 3000 }] };

/**
 * Handlers de la captura manual (ficha 08g) con el servicio REAL y la base en memoria + el doble de las funciones de la `0049`: permisos
 * (el comprador solo SUS borradores, `403 solo_borrador_propio`; confirmar solo planner y admin), motivo fuera del borrador, pertenencia
 * de ids (`404 no_pertenece`), crear en borrador con sus avisos, y confirmar con exceso, sin reparto y vista previa. Todo inventado.
 */

const URL_BASE = "http://localhost/api";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const borrar = (ruta: string) => new NextRequest(`${URL_BASE}${ruta}`, { method: "DELETE" });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string, extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, ...extra }) }) as never;

const como = (quien: keyof typeof PERFILES) => {
  escenario.usuario = { rol: PERFILES[quien].rol, perfil: PERFILES[quien] };
};
const C1 = PERFILES.comprador1;
const C2 = PERFILES.comprador2;
const compraDe = (id: string) => tablaDe("compras").find((c) => c.id === id);
const revisionDe = (id: string) => Number(compraDe(id)?.revision);
const escrituras = () => escenario.llamadas.filter((l) => FUNCIONES_CAPTURA.includes(l.nombre));

const lineaAlfa = (unidades = 100, periodo = "2026-12") => ({ tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades, costo_unitario: 30, entregas: [{ periodo, unidades }] });
const loteBeta = (marca = MARCA_M8.beta) => ({ tipo: "barrer_marca", marca_id: marca, unidades: 400, entregas: [{ periodo: "2026-12", unidades: 400 }] });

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
});
afterEach(() => {
  vi.useRealTimers();
});

// ─── POST /api/compras ───

describe("POST /api/compras: nace en borrador (R1), los tres roles", () => {
  it("el comprador crea: 201 con la compra en borrador a su nombre, sin contar en el flujo, y un evento crear", async () => {
    como("comprador1");
    const r = await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", lineas: [lineaAlfa(), loteBeta()] }));
    expect(r.status).toBe(201);
    const { data } = await leer<RespuestaCrearCompraApi>(r);
    expect(data.compra).toMatchObject({ estado: "borrador", revision: 0 });
    expect(data.compra.lineas).toHaveLength(2);
    const fila = compraDe(String(tablaDe("compras").at(-1)?.id));
    expect(fila).toMatchObject({ estado: "borrador", perfil_id: C1.id, origen: "comprador" });
    expect(eventosDe(String(fila?.id)).map((e) => e.accion)).toEqual(["crear"]);
    // El actor va restringido; el lote viaja con su reparto vigente.
    // 08p (R-13): la compra y su forma de pago viajan juntas a `crear_compra_con_pagos` (una transacción).
    expect(llamadasA("crear_compra")).toEqual([]);
    const args = llamadasA("crear_compra_con_pagos")[0].args as { p_actor: Record<string, unknown>; p_compra: { lineas: { tipo: string; repartos: unknown[] }[]; pagos: unknown[]; pagos_con_igv: boolean } };
    expect(args.p_compra.pagos).toEqual([{ tipo: "contado", fecha: "2026-12-15", monto: 3000, nota: null }]);
    expect(args.p_compra.pagos_con_igv).toBe(false);
    expect(args.p_actor).toEqual({ perfil_id: C1.id, nombre: C1.nombre, restringido: true });
    expect(args.p_compra.lineas[1].repartos.length).toBeGreaterThan(0);
    // El comprador ve que puede editarla y no confirmarla.
    expect(data.compra.puede).toMatchObject({ editar: true, confirmar: false });
  });

  it("un lote sin reparto vigente se guarda en borrador con aviso sin_reparto (índice de la línea)", async () => {
    como("planner");
    const r = await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", lineas: [lineaAlfa(), loteBeta(MARCA_M8.delta)] }));
    expect(r.status).toBe(201);
    const { data } = await leer<RespuestaCrearCompraApi>(r);
    expect(data.avisos).toEqual(expect.arrayContaining([expect.objectContaining({ aviso: "sin_reparto", linea: 1 })]));
  });

  it("una línea inválida: 409 con su motivo y detalle.linea, sin llamar a la base", async () => {
    como("comprador1");
    const r = await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", lineas: [lineaAlfa(), { ...lineaAlfa(), genero_mundo_linea_id: NODO_M8.inactivo }] }));
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("gml_inactivo");
    expect(b.detalle).toEqual({ linea: 1 });
    expect(b.error).toMatch(/^Línea 2:/);
    expect(escrituras()).toEqual([]);
  });

  it("proveedor inexistente → 404; una entrega antes de la compra → 409; cuerpo vacío → 400", async () => {
    como("planner");
    expect((await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: "50000000-0000-4000-8000-000000000999", fecha_compra: "2026-10-10", lineas: [lineaAlfa()] }))).status).toBe(404);
    const antes = await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-12-20", lineas: [lineaAlfa(100, "2026-11")] }));
    expect(antes.status).toBe(409);
    expect((await leer(antes)).codigo).toBe("entrega_antes_de_compra");
    expect((await crear(enviar("POST", "/compras", {}))).status).toBe(400);
    expect(escrituras()).toEqual([]);
  });

  it("OC repetida del mismo proveedor (R12) → 409 oc_repetida con el número de la otra compra", async () => {
    como("planner");
    const base = { ...FORMA_PAGO, proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", numero_oc: "OC-77", lineas: [lineaAlfa()] };
    expect((await crear(enviar("POST", "/compras", base))).status).toBe(201);
    const numero = String(tablaDe("compras").at(-1)?.numero);
    const r = await crear(enviar("POST", "/compras", { ...base, numero_oc: "oc-77" }));
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("oc_repetida");
    expect(b.compra).toBe(numero);
    expect(b.error).toContain(numero);
  });

  it("con viaje que no se puede asignar: la compra queda creada y avisa viaje_no_asignado", async () => {
    como("planner");
    const r = await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", viaje_id: "90000000-0000-4000-8000-000000000999", lineas: [lineaAlfa()] }));
    expect(r.status).toBe(201);
    expect((await leer<RespuestaCrearCompraApi>(r)).data.avisos.map((a) => a.aviso)).toContain("viaje_no_asignado");
  });
});

// ─── PATCH /api/compras/[id] ───

describe("PATCH /api/compras/[id]: el comprador solo SUS borradores (R15); motivo fuera del borrador (R6)", () => {
  it("C1 edita su borrador → 200 con la compra releída y la revisión subida", async () => {
    const b = sembrarBorrador(C1);
    como("comprador1");
    const r = await editarCabecera(enviar("PATCH", `/compras/${b.compra}`, { revision: 0, referencia: "PO-9" }), ctx(b.compra));
    expect(r.status).toBe(200);
    const { data } = await leer<RespuestaEdicionApi>(r);
    expect(data.compra).toMatchObject({ referencia: "PO-9", revision: 1 });
    expect(data.avisos_edicion).toEqual([]);
    expect(eventosDe(b.compra).map((e) => e.accion)).toEqual(["editar_cabecera"]);
  });

  it("C1 edita el borrador de C2 → 403 solo_borrador_propio sin llamar a la base", async () => {
    const b = sembrarBorrador(C2);
    como("comprador1");
    const r = await editarCabecera(enviar("PATCH", `/compras/${b.compra}`, { revision: 0, referencia: "PO-9" }), ctx(b.compra));
    expect(r.status).toBe(403);
    expect((await leer(r)).codigo).toBe("solo_borrador_propio");
    expect(escrituras()).toEqual([]);
  });

  it("C1 edita SU compra que ya fue confirmada → 409 compra_cambio con «ya fue confirmada» (no 403); la de C2 confirmada → 403", async () => {
    const mia = sembrarBorrador(C1, { estado: "confirmada", revision: 1 });
    const ajena = sembrarBorrador(C2, { estado: "confirmada" });
    como("comprador1");
    for (const revision of [0, 1]) {
      const r = await editarCabecera(enviar("PATCH", `/compras/${mia.compra}`, { revision, referencia: "PO-9", motivo: "corrijo" }), ctx(mia.compra));
      expect(r.status, `revisión ${revision}`).toBe(409);
      const b = await leer(r);
      expect(b.codigo).toBe("compra_cambio");
      expect(b.error).toBe("La compra cambió (ya fue confirmada): recarga para ver la versión actual.");
    }
    const q = await quitarLinea(borrar(`/compras/${mia.compra}/lineas/${mia.linea}?revision=1`), ctx(mia.compra, { lineaId: mia.linea }));
    expect((await leer(q)).codigo).toBe("compra_cambio");
    const r = await editarCabecera(enviar("PATCH", `/compras/${ajena.compra}`, { revision: 0, referencia: "PO-9", motivo: "corrijo" }), ctx(ajena.compra));
    expect(r.status).toBe(403);
    expect((await leer(r)).codigo).toBe("solo_borrador_propio");
    expect(escrituras()).toEqual([]);
  });

  it("carrera: el servicio la ve en borrador y la base, bajo candado, ya confirmada → al dueño le llega 409 compra_cambio, no 403", async () => {
    const b = sembrarBorrador(C1);
    capturaEscenario.antes = () => {
      const fila = compraDe(b.compra);
      if (fila) fila.estado = "confirmada";
    };
    como("comprador1");
    const r = await agregarLinea(enviar("POST", `/compras/${b.compra}/lineas`, { revision: 0, linea: lineaAlfa(50) }), ctx(b.compra));
    expect(r.status).toBe(409);
    const cuerpo = await leer(r);
    expect(cuerpo.codigo).toBe("compra_cambio");
    expect(cuerpo.error).toMatch(/ya fue confirmada/);
  });

  it("el planner edita el borrador de C1 → 200", async () => {
    const b = sembrarBorrador(C1);
    como("planner");
    expect((await editarCabecera(enviar("PATCH", `/compras/${b.compra}`, { revision: 0, nota: "revisada" }), ctx(b.compra))).status).toBe(200);
    expect(compraDe(b.compra)?.nota).toBe("revisada");
  });

  it("el planner edita una confirmada sin motivo → 409 motivo_requerido; con motivo → 200 y el motivo en el evento", async () => {
    como("planner");
    const sin = await editarCabecera(enviar("PATCH", `/compras/${COMPRA.c12}`, { revision: 3, nota: "x" }), ctx(COMPRA.c12));
    expect(sin.status).toBe(409);
    expect((await leer(sin)).codigo).toBe("motivo_requerido");
    const con = await editarCabecera(enviar("PATCH", `/compras/${COMPRA.c12}`, { revision: 3, nota: "x", motivo: "Aviso del proveedor" }), ctx(COMPRA.c12));
    expect(con.status).toBe(200);
    expect(eventosDe(COMPRA.c12).at(-1)).toMatchObject({ accion: "editar_cabecera", motivo: "Aviso del proveedor" });
  });

  it("revisión vieja → 409 compra_cambio; nada que cambie → 409 sin_cambios; compra inexistente → 404", async () => {
    const b = sembrarBorrador(C1);
    como("planner");
    expect((await leer(await editarCabecera(enviar("PATCH", `/compras/${b.compra}`, { revision: 7, nota: "x" }), ctx(b.compra)))).codigo).toBe("compra_cambio");
    expect((await leer(await editarCabecera(enviar("PATCH", `/compras/${b.compra}`, { revision: 0, moneda: "PEN" }), ctx(b.compra)))).codigo).toBe("sin_cambios");
    expect((await editarCabecera(enviar("PATCH", "/compras/00000000-0000-4000-8000-999999999999", { revision: 0, nota: "x" }), ctx("00000000-0000-4000-8000-999999999999"))).status).toBe(404);
    expect(escrituras()).toEqual([]);
  });
});

// ─── Líneas ───

describe("líneas: agregar, editar y quitar", () => {
  it("C1 agrega una línea a su borrador → 201 con linea_id; en el borrador de C2 → 403", async () => {
    const mio = sembrarBorrador(C1);
    const ajeno = sembrarBorrador(C2);
    como("comprador1");
    const r = await agregarLinea(enviar("POST", `/compras/${mio.compra}/lineas`, { revision: 0, linea: lineaAlfa(50) }), ctx(mio.compra));
    expect(r.status).toBe(201);
    const { data } = await leer<RespuestaEdicionApi>(r);
    expect(data.linea_id).toBeTruthy();
    expect(data.compra.lineas).toHaveLength(2);
    expect((await agregarLinea(enviar("POST", `/compras/${ajeno.compra}/lineas`, { revision: 0, linea: lineaAlfa(50) }), ctx(ajeno.compra))).status).toBe(403);
  });

  it("ids cruzados: una línea de otra compra → 404 no_pertenece (sin escribir)", async () => {
    const b = sembrarBorrador(C1);
    como("planner");
    const r = await editarLinea(enviar("PATCH", `/compras/${b.compra}/lineas/${LINEA.c12}`, { revision: 0, linea: lineaAlfa() }), ctx(b.compra, { lineaId: LINEA.c12 }));
    expect(r.status).toBe(404);
    expect((await leer(r)).codigo).toBe("no_pertenece");
    const q = await quitarLinea(borrar(`/compras/${b.compra}/lineas/${LINEA.c12}?revision=0`), ctx(b.compra, { lineaId: LINEA.c12 }));
    expect(q.status).toBe(404);
    expect(escrituras()).toEqual([]);
  });

  it("editar una línea de una confirmada exige motivo; con motivo pasa y el evento lleva el resumen", async () => {
    como("planner");
    const cuerpo = { revision: 3, linea: { ...lineaAlfa(400, "2026-11"), costo_unitario: 38, tallas: "centrales" } };
    expect((await leer(await editarLinea(enviar("PATCH", `/compras/${COMPRA.c12}/lineas/${LINEA.c12}`, cuerpo), ctx(COMPRA.c12, { lineaId: LINEA.c12 })))).codigo).toBe("motivo_requerido");
    const r = await editarLinea(enviar("PATCH", `/compras/${COMPRA.c12}/lineas/${LINEA.c12}`, { ...cuerpo, motivo: "Bajó el pedido" }), ctx(COMPRA.c12, { lineaId: LINEA.c12 }));
    expect(r.status).toBe(200);
    const evento = eventosDe(COMPRA.c12).at(-1);
    expect(evento).toMatchObject({ accion: "editar_linea", motivo: "Bajó el pedido" });
    expect(String(evento?.resumen)).toMatch(/unidades/);
    expect(revisionDe(COMPRA.c12)).toBe(4);
  });

  it("una entrega con embarque no se mueve (R11): 409 entrega_asignada con el embarque en el texto", async () => {
    capturaEscenario.asignadas = [{ linea_id: LINEA.c12, periodo: "2026-11-01", unidades: 300, embarque: "E-0004" }];
    como("planner");
    const r = await editarLinea(enviar("PATCH", `/compras/${COMPRA.c12}/lineas/${LINEA.c12}`, { revision: 3, motivo: "mover", linea: { ...lineaAlfa(500, "2026-12"), costo_unitario: 38 } }), ctx(COMPRA.c12, { lineaId: LINEA.c12 }));
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("entrega_asignada");
    expect(b.error).toMatch(/E-0004/);
  });

  it("quitar la única línea de una confirmada → 409 ultima_linea; en un borrador se puede (la desactiva)", async () => {
    como("planner");
    const r = await quitarLinea(borrar(`/compras/${COMPRA.c12}/lineas/${LINEA.c12}?revision=3&motivo=duplicada`), ctx(COMPRA.c12, { lineaId: LINEA.c12 }));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("ultima_linea");
    const b = sembrarBorrador(C1);
    como("comprador1");
    const q = await quitarLinea(borrar(`/compras/${b.compra}/lineas/${b.linea}?revision=0`), ctx(b.compra, { lineaId: b.linea }));
    expect(q.status).toBe(200);
    expect(tablaDe("compra_lineas").find((l) => l.id === b.linea)?.activo).toBe(false);
    expect((await leer<RespuestaEdicionApi>(q)).data.linea_id).toBe(b.linea);
  });

  it("R10: un lote intercompany_directo con directo_con_regla al que solo se le cambia el costo conserva sus repartos y su aviso", async () => {
    reglasIc.lista = [{ id: "r-beta", marca_id: MARCA_M8.beta, genero_mundo_linea_id: NODO_M8.urbano, equivalencia_id: null, vigente_desde: "2026-01" }];
    como("planner");
    const lote = { ...loteBeta(), destino: "intercompany_directo", costo_unitario: 20 };
    const creada = await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", lineas: [lote] }));
    expect(creada.status).toBe(201);
    const id = (await leer<RespuestaCrearCompraApi>(creada)).data.compra.id;
    const fila = tablaDe("compra_lineas").find((l) => l.compra_id === id);
    expect(fila?.avisos).toContain("directo_con_regla");
    const repartosAntes = tablaDe("compra_linea_repartos").filter((x) => x.linea_id === fila?.id).length;
    expect(repartosAntes).toBeGreaterThan(0);

    const r = await editarLinea(enviar("PATCH", `/compras/${id}/lineas/${fila?.id}`, { revision: 0, linea: { ...lote, costo_unitario: 25 } }), ctx(id, { lineaId: String(fila?.id) }));
    expect(r.status).toBe(200);
    const args = llamadasA("guardar_linea")[0].args as { p_linea: { repartos: unknown; avisos: string[] } };
    expect(args.p_linea.repartos).toBeNull();
    expect(args.p_linea.avisos).toContain("directo_con_regla");
    expect(args.p_linea.avisos).not.toContain("directo_sin_regla");
    expect(tablaDe("compra_lineas").find((l) => l.id === fila?.id)).toMatchObject({ costo_unitario: 25 });
    expect(tablaDe("compra_lineas").find((l) => l.id === fila?.id)?.avisos).toContain("directo_con_regla");
    expect(tablaDe("compra_linea_repartos").filter((x) => x.linea_id === fila?.id)).toHaveLength(repartosAntes);
    expect((await leer<RespuestaEdicionApi>(r)).data.avisos.map((a) => a.aviso)).toContain("directo_con_regla");
  });

  it("una línea vieja con su GML ya desactivado: cambiar solo el costo pasa; cambiar a un GML desactivado → 409 gml_inactivo", async () => {
    const b = sembrarBorrador(C1);
    const fila = tablaDe("compra_lineas").find((l) => l.id === b.linea);
    if (fila) fila.genero_mundo_linea_id = NODO_M8.inactivo;
    como("comprador1");
    const r = await editarLinea(enviar("PATCH", `/compras/${b.compra}/lineas/${b.linea}`, { revision: 0, linea: { ...lineaAlfa(), genero_mundo_linea_id: NODO_M8.inactivo, costo_unitario: 35 } }), ctx(b.compra, { lineaId: b.linea }));
    expect(r.status).toBe(200);
    expect(tablaDe("compra_lineas").find((l) => l.id === b.linea)).toMatchObject({ genero_mundo_linea_id: NODO_M8.inactivo, costo_unitario: 35 });

    const otra = sembrarBorrador(C1);
    const m = await editarLinea(enviar("PATCH", `/compras/${otra.compra}/lineas/${otra.linea}`, { revision: 0, linea: { ...lineaAlfa(), genero_mundo_linea_id: NODO_M8.inactivo } }), ctx(otra.compra, { lineaId: otra.linea }));
    expect(m.status).toBe(409);
    expect((await leer(m)).codigo).toBe("gml_inactivo");
    // Agregar una línea nueva con un GML desactivado tampoco pasa.
    const n = await agregarLinea(enviar("POST", `/compras/${otra.compra}/lineas`, { revision: 0, linea: { ...lineaAlfa(), genero_mundo_linea_id: NODO_M8.inactivo } }), ctx(otra.compra));
    expect((await leer(n)).codigo).toBe("gml_inactivo");
  });

  it("DELETE sin revisión en la query → 400", async () => {
    const b = sembrarBorrador(C1);
    como("comprador1");
    expect((await quitarLinea(borrar(`/compras/${b.compra}/lineas/${b.linea}`), ctx(b.compra, { lineaId: b.linea }))).status).toBe(400);
  });
});

// ─── Confirmar ───

describe("POST /api/compras/[id]/confirmar: solo planner y admin; exceso (R13) y reparto (R9)", () => {
  it("el comprador → 403 (guard) sin tocar la base", async () => {
    const b = sembrarParaEmitir(C1);
    como("comprador1");
    expect((await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0 }), ctx(b.compra))).status).toBe(403);
    expect(escrituras()).toEqual([]);
  });

  it("sin exceso: confirma, guarda foto vacía y el evento confirmar; la compra pasa a confirmada", async () => {
    exceso.modo = "ninguno";
    const b = sembrarParaEmitir(C1);
    como("planner");
    const r = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0, justificacion_exceso: "por si acaso" }), ctx(b.compra));
    expect(r.status).toBe(200);
    expect((await leer<CompraApi>(r)).data.estado).toBe("confirmada");
    expect(compraDe(b.compra)).toMatchObject({ estado: "confirmada", justificacion_exceso: null, excede_tope_al_confirmar: [] });
    expect(eventosDe(b.compra).map((e) => e.accion)).toEqual(["confirmar"]);
  });

  it("con exceso y sin justificación → 409 exceso_sin_justificar con excede_tope; con justificación confirma y guarda la foto", async () => {
    exceso.modo = "uno";
    const b = sembrarParaEmitir(C1);
    como("planner");
    const r = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0 }), ctx(b.compra));
    expect(r.status).toBe(409);
    const cuerpo = await leer(r);
    expect(cuerpo.codigo).toBe("exceso_sin_justificar");
    expect(cuerpo.excede_tope).toEqual([{ linea_id: b.linea, fila: "HOMBRE · URBANO · DENIM × RECONOCIDO", periodo: "2026-12", imi: 3.4, exceso: 120 }]);
    expect(escrituras()).toEqual([]);
    const ok = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0, justificacion_exceso: "Campaña de verano" }), ctx(b.compra));
    expect(ok.status).toBe(200);
    expect(compraDe(b.compra)).toMatchObject({ estado: "confirmada", justificacion_exceso: "Campaña de verano" });
    expect(compraDe(b.compra)?.excede_tope_al_confirmar).toEqual([{ linea_id: b.linea, fila: "HOMBRE · URBANO · DENIM × RECONOCIDO", periodo: "2026-12", imi: 3.4, exceso: 120 }]);
  });

  it("sin proyección cerrada o sin meses publicados: confirma igual (no evaluado; la vista previa lo dice)", async () => {
    for (const modo of ["sin_proyeccion", "sin_mes"] as const) {
      exceso.modo = modo;
      const b = sembrarParaEmitir(C1);
      como("planner");
      const vista = (await leer<VistaPreviaConfirmarApi>(await confirmar(enviar("POST", `/compras/${b.compra}/confirmar?previsualizar=1`, { revision: 0 }), ctx(b.compra)))).data;
      expect(vista, modo).toMatchObject({ exceso_evaluado: false, excede_tope: [] });
      expect(vista.avisos.map((a) => a.aviso)).toEqual(["exceso_no_evaluado"]);
      expect((await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0 }), ctx(b.compra))).status, modo).toBe(200);
      expect(compraDe(b.compra)?.excede_tope_al_confirmar).toEqual([]);
    }
  });

  it("decisión 26: si el flujo falla por la base (no por falta de datos), responde el error y NO confirma, aunque la compra exceda", async () => {
    exceso.modo = "falla_db";
    const b = sembrarParaEmitir(C1);
    como("planner");
    const r = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0, justificacion_exceso: null }), ctx(b.compra));
    expect(r.status).toBeGreaterThanOrEqual(500);
    expect(llamadasA("confirmar_compra")).toEqual([]);
    expect(compraDe(b.compra)).toMatchObject({ estado: "borrador", revision: 0, excede_tope_al_confirmar: [] });
    expect(eventosDe(b.compra)).toEqual([]);
    // Ni con justificación se salta: sin saber el exceso no hay foto que guardar.
    expect((await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0, justificacion_exceso: "por si acaso" }), ctx(b.compra))).status).toBeGreaterThanOrEqual(500);
    // La vista previa tampoco inventa «no evaluado».
    expect((await confirmar(enviar("POST", `/compras/${b.compra}/confirmar?previsualizar=1`, { revision: 0 }), ctx(b.compra))).status).toBeGreaterThanOrEqual(500);
    expect(llamadasA("confirmar_compra")).toEqual([]);
  });

  it("un lote sin reparto vigente → 409 sin_reparto con las líneas; la vista previa lo enseña sin escribir", async () => {
    exceso.modo = "ninguno";
    como("planner");
    const creada = await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", lineas: [lineaAlfa(), loteBeta(MARCA_M8.delta)] }));
    const { data } = await leer<RespuestaCrearCompraApi>(creada);
    const id = data.compra.id;
    Object.assign(compraDe(id) ?? {}, { etapa: "aprobacion_sa" });
    const vista = await confirmar(enviar("POST", `/compras/${id}/confirmar?previsualizar=1`, { revision: 0 }), ctx(id));
    expect(vista.status).toBe(200);
    const v = (await leer<VistaPreviaConfirmarApi>(vista)).data;
    expect(v.sin_reparto).toEqual([expect.objectContaining({ marca: "DELTA" })]);
    expect(v).toMatchObject({ exceso_evaluado: true, excede_tope: [], unidades: 500, llegadas: { desde: "2026-12", hasta: "2026-12" } });
    expect(llamadasA("confirmar_compra")).toEqual([]);
    const r = await confirmar(enviar("POST", `/compras/${id}/confirmar`, { revision: 0, justificacion_exceso: null, numero_oc: "OC-555" }), ctx(id));
    expect(r.status).toBe(409);
    const b = await leer(r);
    expect(b.codigo).toBe("sin_reparto");
    expect(b.sin_reparto).toEqual([expect.objectContaining({ marca: "DELTA" })]);
    expect(compraDe(id)?.estado).toBe("borrador");
    // 08h: la OC del diálogo se guarda solo cuando todo lo demás pasó
    expect(llamadasA("editar_oc_compra")).toEqual([]);
    expect(compraDe(id)?.numero_oc).toBeNull();
  });

  it("al confirmar, el lote se reparte con el vigente de hoy y los repartos viajan planos con linea_id", async () => {
    exceso.modo = "ninguno";
    como("planner");
    const { data } = await leer<RespuestaCrearCompraApi>(await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", lineas: [loteBeta()] })));
    Object.assign(compraDe(data.compra.id) ?? {}, { etapa: "aprobacion_sa" });
    const r = await confirmar(enviar("POST", `/compras/${data.compra.id}/confirmar`, { revision: 0, numero_oc: " OC-7788 " }), ctx(data.compra.id));
    expect(r.status).toBe(200);
    // 08h (desvío c): la OC del cuerpo se guardó ANTES con editar_oc_compra (sin motivo: no había una) y después se emitió
    expect(escenario.llamadas.filter((l) => l.nombre === "editar_oc_compra" || l.nombre === "confirmar_compra").map((l) => l.nombre)).toEqual(["editar_oc_compra", "confirmar_compra"]);
    expect(llamadasA("editar_oc_compra")[0].args).toMatchObject({ p_antes: null, p_numero_oc: "OC-7788", p_motivo: null });
    expect(compraDe(data.compra.id)).toMatchObject({ numero_oc: "OC-7788", estado: "confirmada", etapa: "oc_emitida" });
    const args = llamadasA("confirmar_compra")[0].args as { p_repartos: { linea_id: string; unidades: number }[]; p_excede_tope: unknown[] };
    expect(args.p_repartos.reduce((a, x) => a + x.unidades, 0)).toBe(400);
    expect(new Set(args.p_repartos.map((x) => x.linea_id)).size).toBe(1);
    expect(args.p_excede_tope).toEqual([]);
  });

  it("una confirmada → 409 ya_confirmada; revisión vieja → 409 compra_cambio; previsualizar raro → 400", async () => {
    como("planner");
    expect((await leer(await confirmar(enviar("POST", `/compras/${COMPRA.c12}/confirmar`, { revision: 3 }), ctx(COMPRA.c12)))).codigo).toBe("ya_confirmada");
    const b = sembrarBorrador(C1);
    expect((await leer(await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 9 }), ctx(b.compra)))).codigo).toBe("compra_cambio");
    expect((await confirmar(enviar("POST", `/compras/${b.compra}/confirmar?previsualizar=si`, { revision: 0 }), ctx(b.compra))).status).toBe(400);
  });

  it("08h: emitir exige «Aprobación SA» (409 sin_aprobacion) y la OC (400 oc_requerida); la vista previa lo dice sin fallar", async () => {
    exceso.modo = "ninguno";
    como("planner");
    const b = sembrarBorrador(C1);
    const v = (await leer<VistaPreviaConfirmarApi>(await confirmar(enviar("POST", `/compras/${b.compra}/confirmar?previsualizar=1`, { revision: 0 }), ctx(b.compra)))).data;
    expect(v).toMatchObject({ sin_aprobacion: true, oc_requerida: true, numero_oc: null });
    const sinAprob = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0, numero_oc: "OC-1" }), ctx(b.compra));
    expect(sinAprob.status).toBe(409);
    expect((await leer(sinAprob)).codigo).toBe("sin_aprobacion");

    const sinOc = sembrarParaEmitir(C1, { numero_oc: null });
    const v2 = (await leer<VistaPreviaConfirmarApi>(await confirmar(enviar("POST", `/compras/${sinOc.compra}/confirmar?previsualizar=1`, { revision: 0 }), ctx(sinOc.compra)))).data;
    expect(v2).toMatchObject({ sin_aprobacion: false, oc_requerida: true });
    const v3 = (await leer<VistaPreviaConfirmarApi>(await confirmar(enviar("POST", `/compras/${sinOc.compra}/confirmar?previsualizar=1`, { revision: 0, numero_oc: "OC-9" }), ctx(sinOc.compra)))).data;
    expect(v3).toMatchObject({ oc_requerida: false, numero_oc: "OC-9" });
    const r = await confirmar(enviar("POST", `/compras/${sinOc.compra}/confirmar`, { revision: 0 }), ctx(sinOc.compra));
    expect(r.status).toBe(400);
    expect((await leer(r)).codigo).toBe("oc_requerida");
    expect(llamadasA("confirmar_compra")).toEqual([]);
    expect(llamadasA("editar_oc_compra")).toEqual([]);
  });

  it("08h: una OC distinta de la guardada se reemplaza con motivo automático; una OC repetida del proveedor frena sin emitir (409 oc_repetida)", async () => {
    exceso.modo = "ninguno";
    como("planner");
    const otra = sembrarParaEmitir(C1, { numero_oc: "OC-DUP" });
    const b = sembrarParaEmitir(C1, { numero_oc: "OC-VIEJA" });
    const rep = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0, numero_oc: "OC-DUP" }), ctx(b.compra));
    expect(rep.status).toBe(409);
    expect((await leer(rep)).codigo).toBe("oc_repetida");
    expect(llamadasA("confirmar_compra")).toEqual([]);
    expect(compraDe(b.compra)).toMatchObject({ estado: "borrador", numero_oc: "OC-VIEJA" });
    const ok = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0, numero_oc: "OC-NUEVA" }), ctx(b.compra));
    expect(ok.status).toBe(200);
    expect(llamadasA("editar_oc_compra").at(-1)?.args).toMatchObject({ p_antes: "OC-VIEJA", p_numero_oc: "OC-NUEVA", p_motivo: "Cambiada al emitir la OC" });
    expect(compraDe(b.compra)).toMatchObject({ estado: "confirmada", numero_oc: "OC-NUEVA" });
    // la misma OC guardada no se vuelve a escribir
    const igual = sembrarParaEmitir(C1, { numero_oc: "OC-IGUAL" });
    const llamadas = llamadasA("editar_oc_compra").length;
    expect((await confirmar(enviar("POST", `/compras/${igual.compra}/confirmar`, { revision: 0, numero_oc: " OC-IGUAL " }), ctx(igual.compra))).status).toBe(200);
    expect(llamadasA("editar_oc_compra").length).toBe(llamadas);
    expect(compraDe(otra.compra)?.estado).toBe("borrador");
  });

  it("08h: si la OC del diálogo se guardó y la emisión falla después, el error dice que la OC quedó guardada y la compra sigue en borrador", async () => {
    exceso.modo = "ninguno";
    como("planner");
    const b = sembrarParaEmitir(C1, { numero_oc: "OC-VIEJA" });
    // Otra persona la devuelve a negociación entre `editar_oc_compra` y el candado de `confirmar_compra`.
    capturaEscenario.antes = (nombre) => {
      if (nombre === "confirmar_compra") Object.assign(compraDe(b.compra) ?? {}, { etapa: "negociacion" });
    };
    const r = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0, numero_oc: "OC-NUEVA" }), ctx(b.compra));
    expect(r.status).toBe(409);
    const cuerpo = await leer(r);
    expect(cuerpo.codigo).toBe("sin_aprobacion");
    expect(cuerpo.oc_guardada).toBe("OC-NUEVA");
    expect(cuerpo.error).toMatch(/^La OC quedó guardada como OC-NUEVA pero la compra no se emitió: ./);
    expect(compraDe(b.compra)).toMatchObject({ estado: "borrador", numero_oc: "OC-NUEVA" });
    // Sin OC nueva que guardar, el mismo rechazo sale tal cual.
    const igual = sembrarParaEmitir(C1, { numero_oc: "OC-IGUAL" });
    capturaEscenario.antes = (nombre) => {
      if (nombre === "confirmar_compra") Object.assign(compraDe(igual.compra) ?? {}, { etapa: "negociacion" });
    };
    const sinOcNueva = await leer(await confirmar(enviar("POST", `/compras/${igual.compra}/confirmar`, { revision: 0, numero_oc: "OC-IGUAL" }), ctx(igual.compra)));
    expect(sinOcNueva.codigo).toBe("sin_aprobacion");
    expect(sinOcNueva.oc_guardada).toBeUndefined();
    expect(String(sinOcNueva.error)).not.toContain("quedó guardada");
  });

  it("con el cálculo real del flujo, el exceso se evalúa en el servidor (nunca lo dice el navegador)", async () => {
    const b = sembrarBorrador(C1);
    como("planner");
    const vista = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar?previsualizar=1`, { revision: 0, justificacion_exceso: null }), ctx(b.compra));
    expect(vista.status).toBe(200);
    expect(exceso.llamadas).toBe(1);
    const v = (await leer<VistaPreviaConfirmarApi>(vista)).data;
    expect(typeof v.exceso_evaluado).toBe("boolean");
    for (const f of v.excede_tope) expect(f.linea_id).toBe(b.linea);
  });
});

// ─── 08h: POST /api/compras/[id]/etapa ───

describe("08h · POST /api/compras/[id]/etapa: decide antes de escribir; la función manda bajo candado", () => {
  /** El doble de `cambiar_etapa_compra`: mueve la etapa, sube la revisión y deja la fila del historial (lo que hace la `0054`). */
  const funcionEtapa = (hacia: string) => (a: Record<string, unknown>) => {
    const c = compraDe(String(a.p_compra));
    if (!c) return { ok: false, motivo: "no_encontrada" };
    const desde = c.etapa as string;
    c.etapa = hacia;
    c.revision = Number(c.revision) + 1;
    const actor = a.p_actor as { perfil_id: string; nombre: string };
    tablaDe("compra_etapa_cambios").push({ id: `ec-${tablaDe("compra_etapa_cambios").length + 1}`, compra_id: c.id, compra_evento_id: null, accion: a.p_accion, desde, hacia, motivo: a.p_motivo, en_sustitucion: a.p_sustitucion === true, sin_aprobacion: false, revision: c.revision, perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, rol: "comprador", created_at: "2026-10-15T15:00:00.000Z" });
    return { ok: true, compra_id: c.id, revision: c.revision, etapa: hacia, etapa_anterior: desde, en_sustitucion: a.p_sustitucion === true };
  };
  const designar = (paso: "jpa" | "sa", p: { id: string; nombre: string; email: string; rol: string }) => {
    tablaDe("compra_aprobadores").push({ id: `ap-${paso}-${p.id}`, paso, perfil_id: p.id, activo: true });
    if (!tablaDe("perfiles").some((x) => x.id === p.id)) tablaDe("perfiles").push({ id: p.id, nombre: p.nombre, email: p.email, rol: p.rol, activo: true });
  };

  it("GET /api/compras/aprobadores: el correo de los aprobadores solo lo recibe el admin; los demás roles, solo el nombre (seguridad B1)", async () => {
    designar("jpa", { ...C2, rol: "comprador" });
    designar("sa", { ...PERFILES.planner, rol: "planner" });
    // 08h §12: un SA externo (sin usuario). Su correo, como el de los usuarios, solo lo ve el admin.
    tablaDe("compra_aprobadores").push({ id: "ap-ext-1", paso: "sa", perfil_id: null, nombre: "Rosa Externa", email: "rosa@externo.pe", activo: true });
    for (const quien of ["comprador1", "planner"] as const) {
      como(quien);
      const r = await aprobadoresRuta();
      expect(r.status, quien).toBe(200);
      const a = (await leer<AprobadoresApi>(r)).data;
      expect(a.jpa, quien).toEqual([{ id: `ap-jpa-${C2.id}`, externo: false, perfil_id: C2.id, nombre: C2.nombre, activo: true }]);
      expect(a.sa, quien).toEqual([{ id: `ap-sa-${PERFILES.planner.id}`, externo: false, perfil_id: PERFILES.planner.id, nombre: PERFILES.planner.nombre, activo: true }]);
      expect(a.externos_sa, quien).toEqual([{ id: "ap-ext-1", externo: true, perfil_id: null, nombre: "Rosa Externa", activo: true }]);
      expect(a.envio_automatico, quien).toBeUndefined();
      expect(a.candidatos, quien).toEqual([]);
      expect(JSON.stringify(a), quien).not.toContain("@");
    }
    escenario.usuario = { rol: "gerente_compras", perfil: PERFILES.planner };
    expect(JSON.stringify((await leer<AprobadoresApi>(await aprobadoresRuta())).data)).not.toContain("@");
    escenario.usuario = { rol: "admin", perfil: PERFILES.planner };
    const admin = (await leer<AprobadoresApi>(await aprobadoresRuta())).data;
    expect(admin.jpa).toEqual([{ id: `ap-jpa-${C2.id}`, externo: false, perfil_id: C2.id, nombre: C2.nombre, email: C2.email, activo: true }]);
    expect(admin.sa[0].email).toBe(PERFILES.planner.email);
    expect(admin.externos_sa).toEqual([{ id: "ap-ext-1", externo: true, perfil_id: null, nombre: "Rosa Externa", email: "rosa@externo.pe", activo: true, externo_con_cuenta: false }]);
    expect(admin.envio_automatico?.encendido).toBe(false);
  });

  it("el dueño propone: 200 con la compra releída (etapa, paso pendiente e historial); la función recibe el actor sin rol y el motivo nulo", async () => {
    como("comprador1");
    escenario.rpcForzadas.cambiar_etapa_compra = funcionEtapa("propuesta");
    const b = sembrarBorrador(C1, { etapa: "negociacion" });
    const r = await cambiarEtapaRuta(enviar("POST", `/compras/${b.compra}/etapa`, { revision: 0, accion: "proponer", motivo: "  " }), ctx(b.compra));
    expect(r.status).toBe(200);
    const c = (await leer<CompraApi>(r)).data;
    expect(c).toMatchObject({ id: b.compra, etapa: "propuesta", paso_pendiente: "jpa", revision: 1 });
    expect((c.etapas ?? []).map((e) => [e.accion, e.desde, e.hacia])).toEqual([["proponer", "negociacion", "propuesta"]]);
    expect(c.puede).toMatchObject({ proponer: false, desestimar: true, devolver: true });
    expect(llamadasA("cambiar_etapa_compra").map((l) => l.args)).toEqual([
      { p_compra: b.compra, p_revision: 0, p_accion: "proponer", p_motivo: null, p_sustitucion: false, p_actor: { perfil_id: C1.id, nombre: C1.nombre } },
    ]);
  });

  it("un comprador con una compra ajena → 403 solo_compra_propia; aprobar sin estar designado → 403 no_es_aprobador; sin llamar a la función", async () => {
    escenario.rpcForzadas.cambiar_etapa_compra = funcionEtapa("propuesta");
    const b = sembrarBorrador(C1, { etapa: "negociacion" });
    como("comprador2");
    const ajena = await cambiarEtapaRuta(enviar("POST", `/compras/${b.compra}/etapa`, { revision: 0, accion: "proponer" }), ctx(b.compra));
    expect(ajena.status).toBe(403);
    expect((await leer(ajena)).codigo).toBe("solo_compra_propia");
    const p = sembrarBorrador(C1, { etapa: "propuesta" });
    como("planner");
    const noDesignado = await cambiarEtapaRuta(enviar("POST", `/compras/${p.compra}/etapa`, { revision: 0, accion: "aprobar_jpa" }), ctx(p.compra));
    expect(noDesignado.status).toBe(403);
    expect(await leer(noDesignado)).toMatchObject({ codigo: "no_es_aprobador", error: expect.stringContaining("aprobador JPA") });
    expect(llamadasA("cambiar_etapa_compra")).toEqual([]);
  });

  it("el designado JPA aprueba (200); como aprobador no desestima una ajena (403 con el mensaje de R-29); sin motivo al devolver → 400", async () => {
    designar("jpa", { ...C2, rol: "comprador" });
    escenario.rpcForzadas.cambiar_etapa_compra = funcionEtapa("aprobacion_jpa");
    const p = sembrarBorrador(C1, { etapa: "propuesta" });
    como("comprador2");
    const r29 = await cambiarEtapaRuta(enviar("POST", `/compras/${p.compra}/etapa`, { revision: 0, accion: "desestimar", motivo: "No va" }), ctx(p.compra));
    expect(r29.status).toBe(403);
    expect((await leer(r29)).error).toContain("no desestimarla");
    const sinMotivo = await cambiarEtapaRuta(enviar("POST", `/compras/${p.compra}/etapa`, { revision: 0, accion: "devolver" }), ctx(p.compra));
    expect(sinMotivo.status).toBe(400);
    expect((await leer(sinMotivo)).codigo).toBe("motivo_requerido");
    const ok = await cambiarEtapaRuta(enviar("POST", `/compras/${p.compra}/etapa`, { revision: 0, accion: "aprobar_jpa" }), ctx(p.compra));
    expect(ok.status).toBe(200);
    expect((await leer<CompraApi>(ok)).data).toMatchObject({ etapa: "aprobacion_jpa", paso_pendiente: "sa" });
    expect(llamadasA("cambiar_etapa_compra")).toHaveLength(1);
  });

  it("carrera: el servicio lo ve válido y la función, bajo candado, responde compra_cambio → 409; revisión vieja → 409 sin llamar", async () => {
    como("comprador1");
    escenario.rpcForzadas.cambiar_etapa_compra = () => ({ ok: false, motivo: "compra_cambio" });
    const b = sembrarBorrador(C1, { etapa: "negociacion" });
    const carrera = await cambiarEtapaRuta(enviar("POST", `/compras/${b.compra}/etapa`, { revision: 0, accion: "proponer" }), ctx(b.compra));
    expect(carrera.status).toBe(409);
    expect((await leer(carrera)).codigo).toBe("compra_cambio");
    const vieja = await cambiarEtapaRuta(enviar("POST", `/compras/${b.compra}/etapa`, { revision: 7, accion: "proponer" }), ctx(b.compra));
    expect(vieja.status).toBe(409);
    expect(llamadasA("cambiar_etapa_compra")).toHaveLength(1);
  });

  it("cuerpo inválido → 400; compra inexistente → 404; una compra con OC no cambia de etapa (409 transicion_invalida)", async () => {
    como("planner");
    const b = sembrarBorrador(C1, { etapa: "negociacion" });
    expect((await cambiarEtapaRuta(enviar("POST", `/compras/${b.compra}/etapa`, { revision: 0, accion: "emitir_oc" }), ctx(b.compra))).status).toBe(400);
    const nada = "f9999999-0000-4000-8000-000000000000";
    expect((await cambiarEtapaRuta(enviar("POST", `/compras/${nada}/etapa`, { revision: 0, accion: "proponer" }), ctx(nada))).status).toBe(404);
    const conOc = sembrarBorrador(C1, { estado: "confirmada", etapa: "oc_emitida", numero_oc: "OC-5" });
    const r = await cambiarEtapaRuta(enviar("POST", `/compras/${conOc.compra}/etapa`, { revision: 0, accion: "desestimar", motivo: "x" }), ctx(conOc.compra));
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "transicion_invalida", error: expect.stringContaining("«OC emitida»") });
    expect(llamadasA("cambiar_etapa_compra")).toEqual([]);
  });

  it("cancelar una compra antes de la OC → 409 usar_desestimar (se desestima), sin llamar a cancelar_compra", async () => {
    como("planner");
    const b = sembrarBorrador(C1, { etapa: "propuesta" });
    const r = await cancelar(enviar("POST", `/compras/${b.compra}/cancelar`, { revision: 0, motivo: "No va" }), ctx(b.compra));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("usar_desestimar");
    expect(llamadasA("cancelar_compra")).toEqual([]);
  });
});
