import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PERFILES, escenario, eventosDe, llamadasA, tablaDe } from "./compras.fake-db";
import { reiniciarCaptura, sembrarBorrador, sembrarPagos, sembrarParaEmitir } from "./compras.captura.fake-db";
import { FUNCIONES_PAGOS, pagosEscenario, reiniciarPagos } from "./compras.pagos.fake-db";

// Mismo montaje que `compras.captura.handlers.test.ts`, con las tres funciones de la forma de pago de la `0065` (`compras.pagos.fake-db.ts`).
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./compras.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clientePagos } = await import("./compras.pagos.fake-db");
  return { supabaseAdmin: () => clientePagos() };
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
vi.mock("@/lib/intercompany/servicio", async (original) => {
  const real = await original<typeof import("@/lib/intercompany/servicio")>();
  return { ...real, leerVigentes: async () => ({ data: { reglas: [], marcas: [] }, respuesta: null }) };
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
vi.mock("@/lib/flujo/servicio", async (original) => {
  const real = await original<typeof import("@/lib/flujo/servicio")>();
  return { ...real, excedeTopeDeLineas: async () => ({ data: [], respuesta: null }) };
});

import { GET as listar, POST as crear } from "@/app/api/compras/route";
import { GET as detalle, PATCH as editarCabecera } from "@/app/api/compras/[id]/route";
import { PUT as guardarPagosRuta } from "@/app/api/compras/[id]/pagos/route";
import { POST as marcarRuta } from "@/app/api/compras/[id]/pagos/[pagoId]/pagado/route";
import { POST as desmarcarRuta } from "@/app/api/compras/[id]/pagos/[pagoId]/desmarcar/route";
import { GET as hojaRuta } from "@/app/api/compras/pagos/route";
import { POST as confirmar } from "@/app/api/compras/[id]/confirmar/route";
import { POST as cambiarEtapaRuta } from "@/app/api/compras/[id]/etapa/route";
import { reiniciarCaches } from "@/lib/flujo/cache";
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import type {
  CompraApi,
  HojaPagosApi,
  RespuestaDesmarcarPagoApi,
  RespuestaEdicionApi,
  RespuestaGuardarPagosApi,
  RespuestaMarcarPagoApi,
  VistaPreviaConfirmarApi,
} from "@/lib/compras/tipos-api";
import { MENSAJE_ERROR_PAGO } from "@/lib/compras/tipos-api";
import { PROVEEDOR } from "./compras.fixture";
import { reiniciarEscenario } from "./compras.fake-db";

/**
 * Ficha 08p, rutas de la forma de pago con el servicio REAL y la base en memoria (R-13 a R-18, más R-7, R-8, R-10 y R-11 de punta a punta).
 * Hoy 2026-12-18 e IGV vigente 18 %. `sembrarBorrador` deja la línea ALFA de 100 u × 30 (costo S/ 3,000) y un contado de S/ 3,000 del
 * 15-dic-26, salvo `sin_pagos`. Todo inventado.
 */

const URL_BASE = "http://localhost/api";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const pedir = (ruta: string) => new NextRequest(`${URL_BASE}${ruta}`);
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string, extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, ...extra }) }) as never;
const como = (quien: keyof typeof PERFILES) => {
  escenario.usuario = { rol: PERFILES[quien].rol, perfil: PERFILES[quien] };
};
const C1 = PERFILES.comprador1;
const compraDe = (id: string) => tablaDe("compras").find((c) => c.id === id);
const pagosDe = (id: string) => tablaDe("compra_pagos").filter((p) => p.compra_id === id);
const escrituras = () => escenario.llamadas.filter((l) => FUNCIONES_PAGOS.includes(l.nombre));

/** C-000202: confirmada con OC, de C1. */
const confirmadaDeC1 = (op: { sin_pagos?: boolean } = {}) => sembrarBorrador(C1, { estado: "confirmada", etapa: "oc_emitida", numero_oc: "4601", ...op });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-18T15:00:00.000Z"));
  reiniciarEscenario();
  reiniciarCaptura();
  reiniciarPagos();
  reiniciarCaches();
  reiniciarCacheCatalogo();
  tablaDe("parametros_teoricos").push({ id: "pt-1", version: 1, igv_pct: 18 });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("R-13 · crear atómico", () => {
  it("POST /api/compras llama a crear_compra_con_pagos con pagos y pagos_con_igv dentro de p_compra; la compra nace con sus partes", async () => {
    como("comprador1");
    const cuerpo = {
      proveedor_id: PROVEEDOR.norte,
      fecha_compra: "2026-12-10",
      pagos_con_igv: true,
      pagos: [
        { tipo: "credito", fecha: "2027-04-30", monto: 2124 },
        { tipo: "adelanto", fecha: "2027-01-15", monto: 1416, nota: "  30 % al pedir " },
      ],
      lineas: [] as never[],
    };
    // Una línea válida del escenario (la misma que siembra `sembrarBorrador`).
    const b = sembrarBorrador(C1);
    const l = tablaDe("compra_lineas").find((x) => x.compra_id === b.compra);
    cuerpo.lineas = [{ tipo: "especifica", genero_mundo_linea_id: l?.genero_mundo_linea_id as string, marca_id: l?.marca_id as string, unidades: 100, costo_unitario: 30, entregas: [{ periodo: "2027-03", unidades: 100 }] } as never];
    const r = await crear(enviar("POST", "/compras", cuerpo));
    expect(r.status).toBe(201);
    const args = llamadasA("crear_compra_con_pagos")[0].args as { p_compra: Record<string, unknown> };
    expect(args.p_compra.pagos_con_igv).toBe(true);
    expect(args.p_compra.pagos).toEqual([
      { tipo: "credito", fecha: "2027-04-30", monto: 2124, nota: null },
      { tipo: "adelanto", fecha: "2027-01-15", monto: 1416, nota: "30 % al pedir" },
    ]);
    const c = (await leer<{ compra: CompraApi }>(r)).data.compra;
    expect(c.forma_pago).toMatchObject({ modalidad: "adelanto_credito", con_igv: true, valor_para_pagar: 3540, total_pagos: 3540, cuadre: "cuadra" });
    expect(c.pagos?.map((p) => [p.tipo, p.parte, p.partes_del_tipo])).toEqual([
      ["adelanto", 1, 1],
      ["credito", 1, 1],
    ]);
  });

  it("si la base lanza CP001 responde 409 pago_pagado y no queda compra; contado + crédito lo frena zod antes de la base", async () => {
    como("planner");
    const b = sembrarBorrador(C1);
    const l = tablaDe("compra_lineas").find((x) => x.compra_id === b.compra);
    const total = tablaDe("compras").length;
    const cuerpo = (pagos: unknown[]) => ({
      proveedor_id: PROVEEDOR.norte,
      fecha_compra: "2026-12-10",
      pagos_con_igv: false,
      pagos,
      lineas: [{ tipo: "especifica", genero_mundo_linea_id: l?.genero_mundo_linea_id, marca_id: l?.marca_id, unidades: 1, entregas: [{ periodo: "2027-03", unidades: 1 }] }],
    });
    pagosEscenario.forzar.crear_compra_con_pagos = () => ({ data: null, error: { code: "CP001", message: "pago_pagado", details: "p-1", hint: null } });
    const r = await crear(enviar("POST", "/compras", cuerpo([{ tipo: "contado", fecha: "2027-01-10", monto: 10 }])));
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "pago_pagado", detalle: { pago_id: "p-1" } });
    expect(tablaDe("compras").length).toBe(total);
    expect(llamadasA("crear_compra")).toEqual([]);
    const z = await crear(enviar("POST", "/compras", cuerpo([{ tipo: "contado", fecha: "2027-01-10", monto: 10 }, { tipo: "credito", fecha: "2027-02-10", monto: 10 }])));
    expect(z.status).toBe(400);
    expect((await leer(z)).codigo).toBe("modalidad_no_admitida");
    expect(llamadasA("crear_compra_con_pagos")).toHaveLength(1);
  });
});

describe("08p E1 · correcciones de QA en POST /api/compras (QA 4 y QA 5)", () => {
  const cuerpoBase = () => {
    const b = sembrarBorrador(C1);
    const l = tablaDe("compra_lineas").find((x) => x.compra_id === b.compra);
    return {
      proveedor_id: PROVEEDOR.norte,
      fecha_compra: "2026-12-10",
      lineas: [{ tipo: "especifica", genero_mundo_linea_id: l?.genero_mundo_linea_id, marca_id: l?.marca_id, unidades: 1, entregas: [{ periodo: "2027-03", unidades: 1 }] }],
    };
  };

  it("QA 5: sin `pagos` ni `pagos_con_igv` responde 400 «Indica la forma de pago.» (sin prefijo ni el mensaje de la casilla)", async () => {
    como("comprador1");
    const r = await crear(enviar("POST", "/compras", cuerpoBase()));
    expect(r.status).toBe(400);
    expect((await leer(r)).error).toBe("Indica la forma de pago.");
    const vacio = await crear(enviar("POST", "/compras", { ...cuerpoBase(), pagos_con_igv: true, pagos: [] }));
    expect((await leer(vacio)).error).toBe("Indica la forma de pago.");
    expect(llamadasA("crear_compra_con_pagos")).toEqual([]);
  });

  it("QA 4: un monto que pasa zod con ruido de coma flotante llega a la base redondeado a 2 decimales", async () => {
    como("comprador1");
    const r = await crear(enviar("POST", "/compras", { ...cuerpoBase(), pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 0.1 + 0.2 }, { tipo: "contado", fecha: "2027-02-10", monto: 12.3400000001 }] }));
    expect(r.status).toBe(201);
    const args = llamadasA("crear_compra_con_pagos")[0].args as { p_compra: { pagos: { monto: number }[] } };
    expect(args.p_compra.pagos.map((p) => p.monto)).toEqual([0.3, 12.34]);
  });

  it("QA 4: si aun así la base rechaza con CP003, la API responde su mensaje propio sin el `detail` de la base", async () => {
    como("planner");
    const espia = vi.spyOn(console, "error").mockImplementation(() => {});
    pagosEscenario.forzar.crear_compra_con_pagos = () => ({ data: null, error: { code: "CP003", message: "pagos_invalidos", details: "la parte 1 tiene un monto fuera de rango o con mas de dos decimales", hint: null } });
    const r = await crear(enviar("POST", "/compras", { ...cuerpoBase(), pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 10 }] }));
    expect(r.status).toBe(400);
    const cuerpo = await leer(r);
    expect(cuerpo.codigo).toBe("pagos_invalidos");
    expect(cuerpo.error).toBe(MENSAJE_ERROR_PAGO.pagos_invalidos);
    expect(JSON.stringify(cuerpo)).not.toContain("fuera de rango");
    // El `detail` queda en el log del servidor.
    expect(espia).toHaveBeenCalled();
    espia.mockRestore();
  });
});

describe("PUT /api/compras/[id]/pagos", () => {
  it("C1 completa la forma de pago de su borrador sin partes: definir_pagos; no cuadrar se guarda igual con el aviso", async () => {
    como("comprador1");
    const b = sembrarBorrador(C1, { sin_pagos: true });
    const r = await guardarPagosRuta(enviar("PUT", `/compras/${b.compra}/pagos`, { pagos_revision: 0, pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 2500 }] }), ctx(b.compra));
    expect(r.status).toBe(200);
    const d = (await leer<RespuestaGuardarPagosApi>(r)).data;
    expect(d).toMatchObject({ compra_id: b.compra, pagos_revision: 1 });
    expect(d.forma_pago).toMatchObject({ modalidad: "contado", cuadre: "no_cuadra", diferencia: -500 });
    expect(d.forma_pago.avisos.map((a) => a.codigo)).toEqual(["pagos_no_cuadran"]);
    expect(eventosDe(b.compra).map((e) => e.accion)).toEqual(["definir_pagos"]);
    // Primera vez: la base escribe su propio resumen (p_resumen no viaja).
    expect(llamadasA("guardar_pagos_compra")[0].args).not.toHaveProperty("p_resumen");
    expect(llamadasA("guardar_pagos_compra")[0].args).toMatchObject({ p_actor: { perfil_id: C1.id, nombre: C1.nombre, restringido: true }, p_motivo: null });
  });

  it("R-6: C2 en el borrador de C1 → 403 solo_borrador_propio sin llamar a la base; compra inexistente o id mal formado → 404", async () => {
    const b = sembrarBorrador(C1);
    como("comprador2");
    const r = await guardarPagosRuta(enviar("PUT", `/compras/${b.compra}/pagos`, { pagos_revision: 1, pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 1 }] }), ctx(b.compra));
    expect(r.status).toBe(403);
    expect((await leer(r)).codigo).toBe("solo_borrador_propio");
    const otra = "f1000000-0000-4000-8000-999999999999";
    const r404 = await guardarPagosRuta(enviar("PUT", `/compras/${otra}/pagos`, { pagos_revision: 0, pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 1 }] }), ctx(otra));
    expect(r404.status).toBe(404);
    expect((await guardarPagosRuta(enviar("PUT", "/compras/x/pagos", {}), ctx("x"))).status).toBe(404);
    expect(escrituras()).toEqual([]);
  });

  it("en aprobación con partes → 409 en_aprobacion con la etapa; sin partes, el planner la completa", async () => {
    como("planner");
    const con = sembrarBorrador(C1, { etapa: "aprobacion_jpa" });
    const r = await guardarPagosRuta(enviar("PUT", `/compras/${con.compra}/pagos`, { pagos_revision: 1, pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 3000 }] }), ctx(con.compra));
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "en_aprobacion", detalle: { etapa: "aprobacion_jpa" } });
    const sin = sembrarBorrador(C1, { etapa: "aprobacion_jpa", sin_pagos: true });
    expect((await guardarPagosRuta(enviar("PUT", `/compras/${sin.compra}/pagos`, { pagos_revision: 0, pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 3000 }] }), ctx(sin.compra))).status).toBe(200);
  });

  it("zod: contado + crédito → 400 modalidad_no_admitida; sin la casilla → 400", async () => {
    como("planner");
    const b = sembrarBorrador(C1);
    const r = await guardarPagosRuta(
      enviar("PUT", `/compras/${b.compra}/pagos`, { pagos_revision: 1, pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 1 }, { tipo: "credito", fecha: "2027-02-10", monto: 1 }] }),
      ctx(b.compra),
    );
    expect(r.status).toBe(400);
    expect((await leer(r)).codigo).toBe("modalidad_no_admitida");
    expect((await guardarPagosRuta(enviar("PUT", `/compras/${b.compra}/pagos`, { pagos_revision: 1, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 1 }] }), ctx(b.compra))).status).toBe(400);
  });
});

describe("R-14 · editar o marcar no sube revision", () => {
  it("PUT …/pagos y marcar en C-000202 suben pagos_revision y updated_by_*, y dejan revision igual", async () => {
    const b = confirmadaDeC1();
    const revision = Number(compraDe(b.compra)?.revision);
    como("planner");
    const [pago] = pagosDe(b.compra);
    const r = await guardarPagosRuta(
      enviar("PUT", `/compras/${b.compra}/pagos`, { pagos_revision: 1, pagos_con_igv: true, pagos: [{ id: pago.id, tipo: "contado", fecha: "2026-12-15", monto: 3540 }], motivo: "Pagos con IGV" }),
      ctx(b.compra),
    );
    expect(r.status).toBe(200);
    expect(compraDe(b.compra)).toMatchObject({ revision, pagos_revision: 2, updated_by_id: PERFILES.planner.id, pagos_con_igv: true });
    como("comprador1");
    const m = await marcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${pago.id}/pagado`, { fecha: "2026-12-18", esperado: { fecha: "2026-12-15", monto: 3540 } }), ctx(b.compra, { pagoId: String(pago.id) }));
    expect(m.status).toBe(200);
    expect(compraDe(b.compra)).toMatchObject({ revision, pagos_revision: 3, updated_by_id: C1.id });
  });
});

describe("R-15 · concurrencia", () => {
  it("dos PUT con el mismo pagos_revision: el segundo, 409 pagos_cambio (sin llamar a la base)", async () => {
    como("comprador1");
    const b = sembrarBorrador(C1);
    const cuerpo = { pagos_revision: 1, pagos_con_igv: false, pagos: [{ tipo: "credito", fecha: "2027-01-10", monto: 3000 }] };
    expect((await guardarPagosRuta(enviar("PUT", `/compras/${b.compra}/pagos`, cuerpo), ctx(b.compra))).status).toBe(200);
    const r = await guardarPagosRuta(enviar("PUT", `/compras/${b.compra}/pagos`, cuerpo), ctx(b.compra));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("pagos_cambio");
    expect(llamadasA("guardar_pagos_compra")).toHaveLength(1);
  });

  it("un PUT con el pagos_revision de antes de que alguien marcara una parte: pagos_cambio; dos personas marcan dos partes distintas: pasan las dos", async () => {
    const b = confirmadaDeC1({ sin_pagos: true });
    const [p1, p2] = sembrarPagos(b.compra, [
      { tipo: "credito", fecha: "2026-12-20", monto: 1500 },
      { tipo: "credito", fecha: "2027-01-20", monto: 1500 },
    ]);
    como("comprador1");
    expect((await marcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${p1}/pagado`, { fecha: "2026-12-18", esperado: { fecha: "2026-12-20", monto: 1500 } }), ctx(b.compra, { pagoId: p1 }))).status).toBe(200);
    como("planner");
    expect((await marcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${p2}/pagado`, { fecha: "2026-12-18", esperado: { fecha: "2027-01-20", monto: 1500 } }), ctx(b.compra, { pagoId: p2 }))).status).toBe(200);
    const r = await guardarPagosRuta(
      enviar("PUT", `/compras/${b.compra}/pagos`, { pagos_revision: 1, pagos_con_igv: false, pagos: [{ tipo: "credito", fecha: "2027-01-10", monto: 3000 }], motivo: "x" }),
      ctx(b.compra),
    );
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("pagos_cambio");
  });
});

describe("R-16 · motivo con OC y R-9 · parte pagada inmutable", () => {
  it("PUT en C-000202 sin motivo → 409 motivo_requerido; con motivo → ok y evento editar_pagos con antes, después, motivo y resumen", async () => {
    const b = confirmadaDeC1();
    const [pago] = pagosDe(b.compra);
    como("planner");
    const cuerpo = { pagos_revision: 1, pagos_con_igv: false, pagos: [{ id: pago.id, tipo: "contado", fecha: "2026-12-30", monto: 3000 }] };
    const r = await guardarPagosRuta(enviar("PUT", `/compras/${b.compra}/pagos`, cuerpo), ctx(b.compra));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("motivo_requerido");
    expect(escrituras()).toEqual([]);
    const ok = await guardarPagosRuta(enviar("PUT", `/compras/${b.compra}/pagos`, { ...cuerpo, motivo: "El proveedor movió la fecha" }), ctx(b.compra));
    expect(ok.status).toBe(200);
    const ev = eventosDe(b.compra).at(-1);
    expect(ev).toMatchObject({ accion: "editar_pagos", motivo: "El proveedor movió la fecha", resumen: "Pagos: Contado · 15-dic-26 → 30-dic-26" });
    expect(ev?.antes).toMatchObject({ partes: [{ fecha: "2026-12-15" }] });
    expect(ev?.despues).toMatchObject({ partes: [{ fecha: "2026-12-30" }] });
  });

  it("C1 no cambia la forma de pago de una compra con OC (403); cambiar o quitar una parte pagada → 409 pago_pagado con pago_id", async () => {
    const b = confirmadaDeC1({ sin_pagos: true });
    const [pagada, otra] = sembrarPagos(b.compra, [
      { tipo: "credito", fecha: "2026-12-10", monto: 1500, pagado_el: "2026-12-11" },
      { tipo: "credito", fecha: "2027-01-10", monto: 1500 },
    ]);
    como("comprador1");
    expect((await guardarPagosRuta(enviar("PUT", `/compras/${b.compra}/pagos`, { pagos_revision: 1, pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 1 }], motivo: "x" }), ctx(b.compra))).status).toBe(403);
    como("planner");
    const sinPagada = await guardarPagosRuta(enviar("PUT", `/compras/${b.compra}/pagos`, { pagos_revision: 1, pagos_con_igv: false, pagos: [{ id: otra, tipo: "credito", fecha: "2027-01-10", monto: 3000 }], motivo: "x" }), ctx(b.compra));
    expect(sinPagada.status).toBe(409);
    expect(await leer(sinPagada)).toMatchObject({ codigo: "pago_pagado", detalle: { pago_id: pagada } });
    const cambiaOtra = await guardarPagosRuta(
      enviar("PUT", `/compras/${b.compra}/pagos`, {
        pagos_revision: 1,
        pagos_con_igv: false,
        pagos: [
          { id: pagada, tipo: "credito", fecha: "2026-12-10", monto: 1500 },
          { id: otra, tipo: "credito", fecha: "2027-02-10", monto: 1500 },
        ],
        motivo: "Se movió la segunda cuota",
      }),
      ctx(b.compra),
    );
    expect(cambiaOtra.status).toBe(200);
    const d = (await leer<RespuestaGuardarPagosApi>(cambiaOtra)).data;
    expect(d.pagos.map((p) => [p.fecha, p.estado])).toEqual([
      ["2026-12-10", "pagado"],
      ["2027-02-10", "por_pagar"],
    ]);
  });
});

describe("R-7 · marcar pagado", () => {
  it("C1 marca el crédito de una compra que no creó: ok, pagado_por_nombre de perfiles y puede_desmarcar falso", async () => {
    const b = sembrarBorrador(PERFILES.planner, { estado: "confirmada", etapa: "oc_emitida", numero_oc: "4602" });
    const [pago] = pagosDe(b.compra);
    como("comprador1");
    const r = await marcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${pago.id}/pagado`, { fecha: "2026-12-18", esperado: { fecha: "2026-12-15", monto: 3000 } }), ctx(b.compra, { pagoId: String(pago.id) }));
    expect(r.status).toBe(200);
    const d = (await leer<RespuestaMarcarPagoApi>(r)).data;
    expect(d.pago).toMatchObject({ estado: "pagado", pagado: { el: "2026-12-18", por_nombre: C1.nombre } });
    expect(d.puede_desmarcar).toBe(false);
    expect(d.forma_pago.avisos.map((a) => a.codigo)).not.toContain("pago_en_pasado");
    expect(llamadasA("marcar_pago_compra")[0].args).toMatchObject({ p_actor: { perfil_id: C1.id, nombre: C1.nombre }, p_fecha: "2026-12-18", p_esperado: { fecha: "2026-12-15", monto: 3000 } });
    expect(eventosDe(b.compra).map((e) => e.accion)).toEqual(["marcar_pago"]);
  });

  it("fecha futura → 400 fecha_invalida; en un borrador → 409 sin_oc_emitida; esperado distinto → 409 pago_cambio; dos veces → 409 ya_pagado", async () => {
    como("planner");
    const b = confirmadaDeC1();
    const [pago] = pagosDe(b.compra);
    const pid = String(pago.id);
    const futura = await marcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${pid}/pagado`, { fecha: "2026-12-19", esperado: { fecha: "2026-12-15", monto: 3000 } }), ctx(b.compra, { pagoId: pid }));
    expect(futura.status).toBe(400);
    expect((await leer(futura)).codigo).toBe("fecha_invalida");
    const borrador = sembrarBorrador(C1);
    const [pb] = pagosDe(borrador.compra);
    const sinOc = await marcarRuta(enviar("POST", `/compras/${borrador.compra}/pagos/${pb.id}/pagado`, { fecha: "2026-12-18", esperado: { fecha: "2026-12-15", monto: 3000 } }), ctx(borrador.compra, { pagoId: String(pb.id) }));
    expect(sinOc.status).toBe(409);
    expect((await leer(sinOc)).codigo).toBe("sin_oc_emitida");
    const cambio = await marcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${pid}/pagado`, { fecha: "2026-12-18", esperado: { fecha: "2026-12-15", monto: 2999 } }), ctx(b.compra, { pagoId: pid }));
    expect(cambio.status).toBe(409);
    expect((await leer(cambio)).codigo).toBe("pago_cambio");
    expect((await marcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${pid}/pagado`, { fecha: "2026-12-18", esperado: { fecha: "2026-12-15", monto: 3000 } }), ctx(b.compra, { pagoId: pid }))).status).toBe(200);
    const dos = await marcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${pid}/pagado`, { fecha: "2026-12-18", esperado: { fecha: "2026-12-15", monto: 3000 } }), ctx(b.compra, { pagoId: pid }));
    expect(dos.status).toBe(409);
    expect((await leer(dos)).codigo).toBe("ya_pagado");
  });

  it("una parte de otra compra o un pagoId mal formado → 404 pago_no_encontrado", async () => {
    como("planner");
    const a = confirmadaDeC1();
    const b = confirmadaDeC1();
    const [pb] = pagosDe(b.compra);
    const r = await marcarRuta(enviar("POST", `/compras/${a.compra}/pagos/${pb.id}/pagado`, { fecha: "2026-12-18", esperado: { fecha: "2026-12-15", monto: 3000 } }), ctx(a.compra, { pagoId: String(pb.id) }));
    expect(r.status).toBe(404);
    expect((await leer(r)).codigo).toBe("pago_no_encontrado");
    expect((await marcarRuta(enviar("POST", `/compras/${a.compra}/pagos/zzz/pagado`, {}), ctx(a.compra, { pagoId: "zzz" }))).status).toBe(404);
    expect(escrituras()).toEqual([]);
  });
});

describe("R-8 · desmarcar", () => {
  it("C1 recibe 403 del guard; P sin motivo → 400; P con motivo → ok y evento desmarcar_pago; una parte sin pagar → no_pagado", async () => {
    const b = confirmadaDeC1({ sin_pagos: true });
    const [pagada, libre] = sembrarPagos(b.compra, [
      { tipo: "credito", fecha: "2026-12-10", monto: 1500, pagado_el: "2026-12-11" },
      { tipo: "credito", fecha: "2027-01-10", monto: 1500 },
    ]);
    const cuerpo = { motivo: "Se marcó por error", esperado: { fecha: "2026-12-10", monto: 1500 } };
    como("comprador1");
    expect((await desmarcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${pagada}/desmarcar`, cuerpo), ctx(b.compra, { pagoId: pagada }))).status).toBe(403);
    como("planner");
    expect((await desmarcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${pagada}/desmarcar`, { ...cuerpo, motivo: " " }), ctx(b.compra, { pagoId: pagada }))).status).toBe(400);
    const r = await desmarcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${pagada}/desmarcar`, cuerpo), ctx(b.compra, { pagoId: pagada }));
    expect(r.status).toBe(200);
    const d = (await leer<RespuestaDesmarcarPagoApi>(r)).data;
    expect(d.pago).toMatchObject({ pagado: null, estado: "vencido" });
    expect(eventosDe(b.compra).at(-1)).toMatchObject({ accion: "desmarcar_pago", motivo: "Se marcó por error" });
    const noPagado = await desmarcarRuta(enviar("POST", `/compras/${b.compra}/pagos/${libre}/desmarcar`, { ...cuerpo, esperado: { fecha: "2027-01-10", monto: 1500 } }), ctx(b.compra, { pagoId: libre }));
    expect(noPagado.status).toBe(409);
    expect((await leer(noPagado)).codigo).toBe("no_pagado");
  });
});

describe("R-10 y R-11 · proponer y emitir exigen forma de pago", () => {
  it("proponer sin partes → 409 sin_forma_de_pago sin llamar a la función; con partes que no cuadran pasa al servicio", async () => {
    como("comprador1");
    const sin = sembrarBorrador(C1, { etapa: "negociacion", sin_pagos: true });
    const r = await cambiarEtapaRuta(enviar("POST", `/compras/${sin.compra}/etapa`, { revision: 0, accion: "proponer" }), ctx(sin.compra));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("sin_forma_de_pago");
    expect(llamadasA("cambiar_etapa_compra")).toEqual([]);
    escenario.rpcForzadas.cambiar_etapa_compra = () => ({ ok: false, motivo: "compra_cambio" });
    const con = sembrarBorrador(C1, { etapa: "negociacion", sin_pagos: true });
    sembrarPagos(con.compra, [{ tipo: "contado", fecha: "2027-01-10", monto: 1 }]);
    await cambiarEtapaRuta(enviar("POST", `/compras/${con.compra}/etapa`, { revision: 0, accion: "proponer" }), ctx(con.compra));
    expect(llamadasA("cambiar_etapa_compra")).toHaveLength(1);
  });

  it("emitir la OC sin partes → 409 sin_forma_de_pago sin llamar al RPC; la vista previa trae forma_pago y sin_forma_de_pago", async () => {
    como("planner");
    const sin = sembrarParaEmitir(C1, { sin_pagos: true });
    const vista = (await leer<VistaPreviaConfirmarApi>(await confirmar(enviar("POST", `/compras/${sin.compra}/confirmar?previsualizar=1`, { revision: 0 }), ctx(sin.compra)))).data;
    expect(vista).toMatchObject({ sin_forma_de_pago: true, forma_pago: { cuadre: "sin_forma_pago", valor_para_pagar: 3000 }, pagos: [] });
    const r = await confirmar(enviar("POST", `/compras/${sin.compra}/confirmar`, { revision: 0 }), ctx(sin.compra));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("sin_forma_de_pago");
    expect(llamadasA("confirmar_compra")).toEqual([]);
    const con = sembrarParaEmitir(C1);
    const v2 = (await leer<VistaPreviaConfirmarApi>(await confirmar(enviar("POST", `/compras/${con.compra}/confirmar?previsualizar=1`, { revision: 0 }), ctx(con.compra)))).data;
    expect(v2).toMatchObject({ sin_forma_de_pago: false, forma_pago: { modalidad: "contado", cuadre: "cuadra" } });
    expect(v2.pagos).toHaveLength(1);
    expect((await confirmar(enviar("POST", `/compras/${con.compra}/confirmar`, { revision: 0 }), ctx(con.compra))).status).toBe(200);
  });
});

describe("R-17 · sin forma de pago no rompe nada; lecturas", () => {
  it("GET /api/compras?forma_pago=sin deja solo las no canceladas sin partes; cada compra trae forma_pago sin las partes", async () => {
    como("comprador1");
    const con = sembrarBorrador(C1);
    const sin = confirmadaDeC1({ sin_pagos: true });
    const cancelada = sembrarBorrador(C1, { estado: "cancelada", sin_pagos: true });
    const todas = (await leer<CompraApi[]>(await listar(pedir("/compras")))).data;
    expect(todas.find((c) => c.id === con.compra)?.forma_pago).toMatchObject({ modalidad: "contado", cuadre: "cuadra" });
    expect(todas.find((c) => c.id === con.compra)?.pagos).toBeUndefined();
    const filtradas = (await leer<CompraApi[]>(await listar(pedir("/compras?forma_pago=sin")))).data;
    // Las compras del escenario base tampoco tienen partes: salen todas, menos la que tiene partes y la cancelada.
    expect(filtradas.map((c) => c.id)).toContain(sin.compra);
    expect(filtradas.map((c) => c.id)).not.toContain(con.compra);
    expect(filtradas.map((c) => c.id)).not.toContain(cancelada.compra);
    expect(filtradas.every((c) => c.estado !== "cancelada" && c.forma_pago?.modalidad === null && c.forma_pago.cuadre === "sin_forma_pago")).toBe(true);
    expect(filtradas.length).toBe(todas.filter((c) => c.estado !== "cancelada" && c.forma_pago?.cuadre === "sin_forma_pago").length);
    expect((await listar(pedir("/compras?forma_pago=otra"))).status).toBe(400);
  });

  it("GET /api/compras/[id] trae las partes, pagos_revision y los permisos de pagos", async () => {
    const b = confirmadaDeC1();
    como("comprador1");
    const c = (await leer<CompraApi>(await detalle(pedir(`/compras/${b.compra}`), ctx(b.compra)))).data;
    expect(c.pagos).toHaveLength(1);
    expect(c.pagos_revision).toBe(1);
    expect(c.puede).toMatchObject({ editar_pagos: false, marcar_pagado: true, desmarcar_pagado: false });
    // Un contado del 15-dic-26 sin pagar con hoy 18-dic: vencido, con su aviso.
    expect(c.pagos?.[0].estado).toBe("vencido");
    expect(c.forma_pago?.avisos.map((a) => a.codigo)).toEqual(["pago_en_pasado"]);
  });
});

describe("R-18 · moneda", () => {
  it("cambiar la moneda de un borrador con partes devuelve moneda_sin_conversion con la frase de pagos, y las partes conservan sus cifras", async () => {
    como("comprador1");
    const b = sembrarBorrador(C1);
    const r = await editarCabecera(enviar("PATCH", `/compras/${b.compra}`, { revision: 0, moneda: "USD" }), ctx(b.compra));
    expect(r.status).toBe(200);
    const d = (await leer<RespuestaEdicionApi>(r)).data;
    expect(d.avisos_edicion).toContain("moneda_sin_conversion");
    expect(d.detalle_avisos.moneda_sin_conversion).toEqual({ con_pagos: true, texto: "Los pagos conservan sus cifras: revísalos." });
    expect(pagosDe(b.compra).map((p) => p.monto)).toEqual([3000]);
    const sin = sembrarBorrador(C1, { sin_pagos: true });
    const d2 = (await leer<RespuestaEdicionApi>(await editarCabecera(enviar("PATCH", `/compras/${sin.compra}`, { revision: 0, moneda: "USD" }), ctx(sin.compra)))).data;
    expect(d2.detalle_avisos.moneda_sin_conversion).toBeUndefined();
  });
});

describe("GET /api/compras/pagos", () => {
  it("los cuatro roles la leen: partes sin pagar de las no canceladas y compras sin forma de pago", async () => {
    const b = confirmadaDeC1();
    const borrador = sembrarBorrador(C1);
    const sin = confirmadaDeC1({ sin_pagos: true });
    const cancelada = sembrarBorrador(C1, { estado: "cancelada" });
    for (const quien of ["comprador1", "planner"] as const) {
      como(quien);
      const r = await hojaRuta(pedir("/compras/pagos"));
      expect(r.status).toBe(200);
      const d = (await leer<HojaPagosApi>(r)).data;
      expect(d.hoy).toBe("2026-12-18");
      expect(d.pagos.map((p) => p.compra.id).sort()).toEqual([b.compra, borrador.compra].sort());
      expect(d.sin_forma_pago.some((s) => s.compra_id === cancelada.compra)).toBe(false);
      expect(d.pagos.find((p) => p.compra.id === b.compra)?.compra).toMatchObject({ firme: true, puede_marcar: true, puede_desmarcar: quien === "planner", numero_oc: "4601" });
      expect(d.pagos.find((p) => p.compra.id === borrador.compra)?.compra).toMatchObject({ firme: false, puede_marcar: false });
      expect(d.sin_forma_pago.map((s) => s.compra_id)).toContain(sin.compra);
      expect(d.sin_forma_pago.find((s) => s.compra_id === sin.compra)).toMatchObject({ firme: true, valor_para_pagar: 3000, moneda: "PEN", numero_oc: "4601" });
    }
    escenario.usuario = { rol: "sin_sesion", perfil: null } as never;
    expect((await hojaRuta(pedir("/compras/pagos"))).status).toBe(401);
  });
});

describe("E2 · filtros de Registro y hoja con pagados", () => {
  const ids = async (filtro: string) => (await leer<CompraApi[]>(await listar(pedir(`/compras?forma_pago=${filtro}`)))).data.map((c) => c.id);

  it("no_cuadra y con_avisos dejan solo las no canceladas que lo cumplen", async () => {
    como("comprador1");
    // La línea sembrada llega en dic-2026 y cuesta S/ 3,000.
    const limpia = sembrarBorrador(C1, { sin_pagos: true });
    sembrarPagos(limpia.compra, [{ tipo: "contado", fecha: "2026-12-20", monto: 3000 }]);
    const noCuadra = sembrarBorrador(C1, { sin_pagos: true });
    sembrarPagos(noCuadra.compra, [{ tipo: "contado", fecha: "2026-12-20", monto: 2500 }]);
    const lejos = sembrarBorrador(C1, { sin_pagos: true });
    sembrarPagos(lejos.compra, [{ tipo: "contado", fecha: "2027-03-20", monto: 3000 }]);
    const cancelada = sembrarBorrador(C1, { estado: "cancelada", sin_pagos: true });
    sembrarPagos(cancelada.compra, [{ tipo: "contado", fecha: "2027-03-20", monto: 10 }]);
    expect(await ids("no_cuadra")).toEqual([noCuadra.compra]);
    expect(await ids("con_avisos")).toEqual([lejos.compra]);
  });

  it("R-29 en el detalle: al mover la entrega, la fecha de pago queda igual y el aviso aparece", async () => {
    como("comprador1");
    const b = sembrarBorrador(C1, { sin_pagos: true });
    sembrarPagos(b.compra, [{ tipo: "contado", fecha: "2026-12-20", monto: 3000 }]);
    const ver = async () => (await leer<CompraApi>(await detalle(pedir(`/compras/${b.compra}`), ctx(b.compra)))).data;
    expect((await ver()).forma_pago?.avisos).toEqual([]);
    tablaDe("compra_linea_entregas").find((e) => e.linea_id === b.linea)!.periodo = "2027-06-01";
    const c = await ver();
    expect(c.pagos?.[0].fecha).toBe("2026-12-20");
    expect(c.forma_pago?.avisos.map((a) => a.codigo)).toEqual(["contado_lejos_de_llegada"]);
  });

  it("R-35 · ?pagados=1 trae lo pagado en 12 meses, también de una cancelada; sin él, no; tc_usd viene siempre", async () => {
    tablaDe("parametros_teoricos").push({ id: "pt-2", version: 2, igv_pct: 18, tipo_cambio_usd: 3.75 });
    como("planner");
    const b = confirmadaDeC1({ sin_pagos: true });
    sembrarPagos(b.compra, [{ tipo: "contado", fecha: "2026-12-01", monto: 1000, pagado_el: "2026-12-05" }, { tipo: "contado", fecha: "2025-11-01", monto: 2000, pagado_el: "2025-11-15" }]);
    const x = sembrarBorrador(C1, { estado: "cancelada", etapa: "oc_emitida", sin_pagos: true });
    sembrarPagos(x.compra, [{ tipo: "contado", fecha: "2026-11-01", monto: 700, pagado_el: "2026-11-02" }, { tipo: "contado", fecha: "2027-01-01", monto: 800 }]);
    const hoja = async (q: string) => (await leer<HojaPagosApi>(await hojaRuta(pedir(`/compras/pagos${q}`)))).data;
    const con = await hoja("?pagados=1");
    expect(con.pagados_desde).toBe("2025-12-18");
    expect(con.pagos.map((p) => [p.monto, p.compra.cancelada, p.mes])).toEqual([[700, true, "2026-11"], [1000, false, "2026-12"]]);
    expect(con.tc_usd).toEqual({ valor: 3.75, version: 2 });
    const sin = await hoja("");
    expect(sin.pagos).toEqual([]);
    expect(sin.tc_usd).toEqual({ valor: 3.75, version: 2 });
    expect((await hojaRuta(pedir("/compras/pagos?pagados=si"))).status).toBe(400);
  });

  it("tc_usd es null si no hay tipo de cambio vigente", async () => {
    como("comprador1");
    expect((await leer<HojaPagosApi>(await hojaRuta(pedir("/compras/pagos")))).data.tc_usd).toBeNull();
  });
});
