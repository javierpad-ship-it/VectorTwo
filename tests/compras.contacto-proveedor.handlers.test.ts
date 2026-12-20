import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { IDS, PERFILES, escenario, eventosDe, llamadasA, publicarMes, reiniciarEscenario, tablaDe } from "./compras.fake-db";
import { FUNCIONES_CAPTURA, reiniciarCaptura, sembrarBorrador, sembrarParaEmitir } from "./compras.captura.fake-db";
import { ANTES_DEL_CORTE, DESPUES_DEL_CORTE, NOMBRE_SIN, PROV_SIN, completarContacto, moverCompra, sembrarProveedoresSinContacto } from "./compras.contacto.fixture";

// Mismo montaje que `compras.captura.handlers.test.ts`: servicio REAL, base en memoria y el doble de las funciones de la `0049`. Para R5, las
// funciones de agrupadores y llegadas (`0032`, `0038`, `0050`) las resuelve el doble de `agrupadores.fake-db.ts`, sobre la misma base.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./compras.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteCaptura, FUNCIONES_CAPTURA } = await import("./compras.captura.fake-db");
  const { clienteAgrupadores } = await import("./agrupadores.fake-db");
  return {
    supabaseAdmin: () => {
      const captura = clienteCaptura();
      const agrupadores = clienteAgrupadores();
      return { from: captura.from, rpc: (nombre: string, args: Record<string, unknown> = {}) => (FUNCIONES_CAPTURA.includes(nombre) ? captura.rpc(nombre, args) : agrupadores.rpc(nombre, args)) };
    },
  };
});
vi.mock("@/lib/proyeccion/servicio", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/servicio")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerCerradaParaFlujo: async (anio: number) => ({ data: falso.cerradaFalsa(anio), respuesta: null }) };
});
vi.mock("@/lib/marcas-barrer/servicio", async (original) => {
  const real = await original<typeof import("@/lib/marcas-barrer/servicio")>();
  const falso = await import("./compras.fake-db");
  const agr = await import("./agrupadores.fake-db");
  return {
    ...real,
    leerRepartosVigentes: async () => ({ data: falso.repartosVigentesFalsos(), respuesta: null }),
    // Solo lo usan los movimientos de agrupadores (R5), como en `agrupadores.handlers.test.ts`.
    leerRepartosPorId: async (_d: unknown, ids: string[]) => ({ data: ids.length === 0 ? [] : [agr.repartoV2(agr.estadoRepartos.sinInvierno)], respuesta: null }),
  };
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
// El exceso no es lo que se prueba aquí: ninguno.
vi.mock("@/lib/flujo/servicio", async (original) => {
  const real = await original<typeof import("@/lib/flujo/servicio")>();
  return { ...real, excedeTopeDeLineas: async () => ({ data: [], respuesta: null }) };
});

import { GET as listaCompras, POST as crear } from "@/app/api/compras/route";
import { GET as unaCompra, PATCH as editarCabecera } from "@/app/api/compras/[id]/route";
import { POST as agregarLinea } from "@/app/api/compras/[id]/lineas/route";
import { DELETE as quitarLineaRuta, PATCH as editarLinea } from "@/app/api/compras/[id]/lineas/[lineaId]/route";
import { POST as confirmar } from "@/app/api/compras/[id]/confirmar/route";
import { POST as cambiarEtapaRuta } from "@/app/api/compras/[id]/etapa/route";
import { POST as cancelar } from "@/app/api/compras/[id]/cancelar/route";
import { POST as recibir } from "@/app/api/compras/[id]/recibir/route";
import { DELETE as quitarRecepcion } from "@/app/api/compras/[id]/recepciones/[recepcionId]/route";
import { PUT as editarOc } from "@/app/api/compras/[id]/oc/route";
import { GET as proveedoresCompras } from "@/app/api/compras/proveedores/route";
import { PATCH as editarFicha } from "@/app/api/compras/[id]/lineas/[lineaId]/ficha/route";
import { POST as asignarRuta } from "@/app/api/compras/embarques/[id]/asignar/route";
import { POST as fechaRuta } from "@/app/api/compras/embarques/[id]/fecha/route";
import { POST as paqueteRuta } from "@/app/api/compras/embarques/[id]/paquete/route";
import { POST as pasarPendientesRuta } from "@/app/api/compras/embarques/[id]/pasar-pendientes/route";
import { POST as cerrarLlegadasRuta } from "@/app/api/compras/llegadas/cerrar/route";
import { POST as reprogramarRuta } from "@/app/api/compras/llegadas/reprogramar/route";
import type { PlanMovimientoApi, VistaCerrarLlegadasApi, VistaReprogramarCompraApi } from "@/lib/compras/agrupadores/tipos-api";
import { entrarComo, escriturasAgr, iniciarAgrupadores } from "./agrupadores.fake-db";
import { ASIGNACION_AGR, COMPRA_AGR, EMBARQUE_AGR, ENTREGA_AGR, PAQUETE_AGR } from "./agrupadores.fixture";
import { reiniciarCaches } from "@/lib/flujo/cache";
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import { compraExentaDeContacto } from "@/lib/compras/contacto-proveedor";
import type { CompraApi, RespuestaCrearCompraApi, VistaPreviaConfirmarApi } from "@/lib/compras/tipos-api";
import { COMPRA, LINEA, MARCA_M8, NODO_M8, PROVEEDOR } from "./compras.fixture";

/** 08p: la forma de pago, obligatoria al crear (R-2). */
const FORMA_PAGO = { pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2026-12-15", monto: 3000 }] };

/**
 * Ficha 08k (decisión 511) por las rutas: emitir la OC (R2), editar una compra con OC (R3, R4), la logística y la creación no se frenan
 * (R5, R6), contrato y orden del error (R10), siempre fresco (R12), proveedor inactivo (R13), intercompany (R14) y compras exentas (R19).
 * Todo inventado.
 */

const URL_BASE = "http://localhost/api";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const borrar = (ruta: string) => new NextRequest(`${URL_BASE}${ruta}`, { method: "DELETE" });
const get = (ruta: string) => new NextRequest(`${URL_BASE}${ruta}`);
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string, extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, ...extra }) }) as never;

const como = (quien: keyof typeof PERFILES) => {
  escenario.usuario = { rol: PERFILES[quien].rol, perfil: PERFILES[quien] };
};
const C1 = PERFILES.comprador1;
const C2 = PERFILES.comprador2;
const C12 = COMPRA.c12;
const C08 = IDS.compraC08;
const compraDe = (id: string) => tablaDe("compras").find((c) => c.id === id);
const revisionDe = (id: string) => Number(compraDe(id)?.revision);
const lineaDe = (compra: string) => String(tablaDe("compra_lineas").find((l) => l.compra_id === compra && l.activo !== false)?.id);
const escrituras = () => escenario.llamadas.filter((l) => FUNCIONES_CAPTURA.includes(l.nombre));
const lineaAlfa = (unidades = 100, periodo = "2026-12") => ({ tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades, costo_unitario: 30, entregas: [{ periodo, unidades }] });

const HILADOS = { id: PROV_SIN.hilados, nombre: NOMBRE_SIN.hilados };

/** Las rutas 2 a 5 de §3.2 sobre una compra (motivo siempre, por si no es borrador). */
const rutasDeEdicion = (compra: string) => {
  const linea = lineaDe(compra);
  return {
    cabecera: () => editarCabecera(enviar("PATCH", `/compras/${compra}`, { revision: revisionDe(compra), nota: "Revisada", motivo: "Corrección" }), ctx(compra)),
    agregar: () => agregarLinea(enviar("POST", `/compras/${compra}/lineas`, { revision: revisionDe(compra), motivo: "Se suma", linea: lineaAlfa(50) }), ctx(compra)),
    editar: () =>
      editarLinea(enviar("PATCH", `/compras/${compra}/lineas/${linea}`, { revision: revisionDe(compra), motivo: "Bajó", linea: { ...lineaAlfa(90, "2026-12"), costo_unitario: 30, tallas: "ambas" } }), ctx(compra, { lineaId: linea })),
    quitar: () => quitarLineaRuta(borrar(`/compras/${compra}/lineas/${linea}?revision=${revisionDe(compra)}&motivo=duplicada`), ctx(compra, { lineaId: linea })),
  };
};

const esperarSinContacto = async (r: Response, proveedor: { id: string; nombre: string }, etiqueta = "") => {
  const cuerpo = await leer(r);
  expect(r.status, etiqueta).toBe(409);
  expect(cuerpo.codigo, etiqueta).toBe("proveedor_sin_contacto");
  expect(cuerpo.proveedor, etiqueta).toEqual(proveedor);
  expect(cuerpo.error, etiqueta).toContain(proveedor.nombre);
  // Sin datos de contacto de nadie (R10).
  expect(JSON.stringify(cuerpo), etiqueta).not.toMatch(/@|"telefono"|"correo"/);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T15:00:00.000Z"));
  reiniciarEscenario();
  reiniciarCaptura();
  reiniciarCaches();
  reiniciarCacheCatalogo();
  sembrarProveedoresSinContacto();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("R2 · emitir la OC bloquea con el proveedor sin contacto", () => {
  it("409 proveedor_sin_contacto; la compra sigue en borrador, con la misma revisión y sin evento", async () => {
    const b = sembrarParaEmitir(C1);
    moverCompra(b.compra, PROV_SIN.hilados);
    como("planner");
    await esperarSinContacto(await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0 }), ctx(b.compra)), HILADOS);
    expect(compraDe(b.compra)).toMatchObject({ estado: "borrador", revision: 0 });
    expect(eventosDe(b.compra)).toEqual([]);
    expect(escrituras()).toEqual([]);
  });

  it("con un número de OC nuevo en el cuerpo, la OC no se guarda (editar_oc_compra no se llama)", async () => {
    const b = sembrarParaEmitir(C1, { numero_oc: null });
    moverCompra(b.compra, PROV_SIN.hilados);
    como("planner");
    await esperarSinContacto(await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0, numero_oc: "4500099999" }), ctx(b.compra)), HILADOS);
    expect(llamadasA("editar_oc_compra")).toEqual([]);
    expect(compraDe(b.compra)?.numero_oc).toBeNull();
  });

  it("?previsualizar=1 responde 200 con proveedor_sin_contacto; con contacto válido viene null y la emisión sigue como hoy", async () => {
    const sin = sembrarParaEmitir(C1);
    moverCompra(sin.compra, PROV_SIN.hilados);
    como("planner");
    const previa = await confirmar(enviar("POST", `/compras/${sin.compra}/confirmar?previsualizar=1`, { revision: 0 }), ctx(sin.compra));
    expect(previa.status).toBe(200);
    expect((await leer<VistaPreviaConfirmarApi>(previa)).data.proveedor_sin_contacto).toEqual(HILADOS);

    const con = sembrarParaEmitir(C1);
    moverCompra(con.compra, PROVEEDOR.norte);
    const vista = (await leer<VistaPreviaConfirmarApi>(await confirmar(enviar("POST", `/compras/${con.compra}/confirmar?previsualizar=1`, { revision: 0 }), ctx(con.compra)))).data;
    expect(vista.proveedor_sin_contacto).toBeNull();
    const ok = await confirmar(enviar("POST", `/compras/${con.compra}/confirmar`, { revision: 0 }), ctx(con.compra));
    expect(ok.status).toBe(200);
    expect(compraDe(con.compra)?.estado).toBe("confirmada");
  });
});

describe("R3 · editar una compra con OC bloquea", () => {
  const SOLO = { id: PROV_SIN.soloTelefono, nombre: NOMBRE_SIN.soloTelefono };

  it("confirmada y recibida de «Confecciones Solo Teléfono»: cabecera, agregar, editar y quitar línea → 409 sin llamar a la función", async () => {
    moverCompra(C12, PROV_SIN.soloTelefono);
    moverCompra(C08, PROV_SIN.soloTelefono);
    como("planner");
    for (const compra of [C12, C08]) {
      const rutas = rutasDeEdicion(compra);
      for (const [nombre, ruta] of Object.entries(rutas)) await esperarSinContacto(await ruta(), SOLO, `${compra === C12 ? "confirmada" : "recibida"} · ${nombre}`);
    }
    expect(escrituras()).toEqual([]);
  });

  it("las mismas rutas sobre un borrador en Negociación del mismo proveedor pasan", async () => {
    const b = sembrarBorrador(C1, { etapa: "negociacion" });
    moverCompra(b.compra, PROV_SIN.soloTelefono);
    como("planner");
    const rutas = rutasDeEdicion(b.compra);
    for (const nombre of ["cabecera", "agregar", "editar", "quitar"] as const) {
      const r = await rutas[nombre]();
      expect(r.status, `${nombre}: ${JSON.stringify(await r.clone().json())}`).toBe(nombre === "agregar" ? 201 : 200);
    }
  });
});

describe("R4 · se mira el proveedor que queda tras la edición", () => {
  it("de «Proveedor Norte» a «Hilados Sin Contacto» → 409", async () => {
    moverCompra(C12, PROVEEDOR.norte);
    como("planner");
    await esperarSinContacto(await editarCabecera(enviar("PATCH", `/compras/${C12}`, { revision: 3, proveedor_id: PROV_SIN.hilados, motivo: "Proveedor real" }), ctx(C12)), HILADOS);
    expect(compraDe(C12)?.proveedor_id).toBe(PROVEEDOR.norte);
  });

  it("de «Hilados Sin Contacto» a «Proveedor Norte» con motivo → 200 (la salida para una compra con el proveedor equivocado)", async () => {
    moverCompra(C12, PROV_SIN.hilados);
    como("planner");
    const r = await editarCabecera(enviar("PATCH", `/compras/${C12}`, { revision: 3, proveedor_id: PROVEEDOR.norte, motivo: "Proveedor equivocado" }), ctx(C12));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(compraDe(C12)?.proveedor_id).toBe(PROVEEDOR.norte);
  });

  it("hacia un proveedor inactivo manda proveedor_inactivo (antes que el contacto)", async () => {
    moverCompra(C12, PROV_SIN.hilados);
    como("planner");
    const r = await editarCabecera(enviar("PATCH", `/compras/${C12}`, { revision: 3, proveedor_id: PROV_SIN.inactivo, motivo: "Cambio" }), ctx(C12));
    expect((await leer(r)).codigo).toBe("proveedor_inactivo");
  });
});

describe("R5 · la logística no se frena", () => {
  it("con una compra confirmada de «Hilados Sin Contacto»: recibir, quitar un ingreso, cambiar la OC y cancelar pasan", async () => {
    moverCompra(C12, PROV_SIN.hilados);
    moverCompra(C08, PROV_SIN.hilados);
    como("planner");
    const respuestas: [string, Response][] = [];
    respuestas.push(["recibir", await recibir(enviar("POST", `/compras/${C12}/recibir`, { revision: 3, recepciones: [{ linea_id: LINEA.c12, recibida_periodo: "2026-10", unidades: 100, fecha_recepcion: "2026-10-15" }] }), ctx(C12))]);
    respuestas.push(["quitar ingreso", await quitarRecepcion(borrar(`/compras/${C08}/recepciones/${IDS.recepcionC08}?revision=${revisionDe(C08)}`), ctx(C08, { recepcionId: IDS.recepcionC08 }))]);
    respuestas.push([
      "cambiar la OC",
      await editarOc(new NextRequest(`${URL_BASE}/compras/${C12}/oc`, { method: "PUT", body: JSON.stringify({ antes: null, numero_oc: "4500012345" }), headers: { "content-type": "application/json" } }), ctx(C12)),
    ]);
    respuestas.push(["cancelar", await cancelar(enviar("POST", `/compras/${C12}/cancelar`, { motivo: "No se hará", revision: revisionDe(C12) }), ctx(C12))]);
    for (const [nombre, r] of respuestas) {
      const cuerpo = await leer(r);
      expect(cuerpo.codigo, nombre).not.toBe("proveedor_sin_contacto");
      expect(r.status, `${nombre}: ${JSON.stringify(cuerpo)}`).toBeLessThan(300);
    }
  });
});

/** Ninguna respuesta de la logística es el 409 del contacto, y todas pasan (2xx). */
const esperarQuePasen = async (respuestas: [string, Response][]) => {
  for (const [nombre, r] of respuestas) {
    const cuerpo = await leer(r);
    expect(cuerpo.codigo, nombre).not.toBe("proveedor_sin_contacto");
    expect(r.status, `${nombre}: ${JSON.stringify(cuerpo)}`).toBeLessThan(300);
  }
};

describe("R5 · la ficha de la línea (descripción y modelo) no se frena", () => {
  it("PATCH …/lineas/[lineaId]/ficha sobre una compra confirmada de «Hilados Sin Contacto» → 200 y llega a editar_ficha_linea", async () => {
    moverCompra(C12, PROV_SIN.hilados);
    const linea = lineaDe(C12);
    // El doble de `editar_ficha_linea` (0039): escribe la descripción y el modelo de la línea, sin tocar la revisión de la compra.
    escenario.rpcForzadas.editar_ficha_linea = (a) => {
      const l = tablaDe("compra_lineas").find((x) => x.id === a.p_linea && x.compra_id === a.p_compra);
      if (!l) return { ok: false, motivo: "no_pertenece" };
      l.descripcion = a.p_descripcion;
      l.modelo = a.p_modelo;
      return { ok: true, descripcion: a.p_descripcion, modelo: a.p_modelo };
    };
    como("planner");
    const revision = revisionDe(C12);
    const r = await editarFicha(enviar("PATCH", `/compras/${C12}/lineas/${linea}/ficha`, { descripcion: "Polo piqué", modelo: "PQ-1", antes: { descripcion: null, modelo: null } }), ctx(C12, { lineaId: linea }));
    await esperarQuePasen([["ficha", r]]);
    expect(llamadasA("editar_ficha_linea")).toHaveLength(1);
    expect(revisionDe(C12)).toBe(revision);
  });
});

/**
 * R5 sobre el escenario de 08b (`agrupadores.fake-db.ts`, caso 1): C-000101 (l1: nov 300 en el paquete 261101 del embarque 261101, dic 200 en
 * el 261201) y C-000102 (nov 400, sin embarque), las dos CONFIRMADAS (con OC) y pasadas a «Hilados Sin Contacto» después del corte.
 */
describe("R5 · embarques: asignar, cambiar la fecha, mover a paquete y pasar pendientes no se frenan", () => {
  const E = EMBARQUE_AGR;
  const revisionEmbarque = (id: string) => Number(tablaDe("compra_embarques").find((e) => e.id === id)?.revision);

  beforeEach(() => {
    iniciarAgrupadores({ caso1: true });
    sembrarProveedoresSinContacto();
    moverCompra(COMPRA_AGR.c101, PROV_SIN.hilados);
    moverCompra(COMPRA_AGR.c102, PROV_SIN.hilados);
    entrarComo("c1");
    reiniciarCaches();
    reiniciarCacheCatalogo();
  });

  it("control: en este escenario la cabecera de C-000101 y C-000102 sí bloquea (la compra tiene OC y el proveedor no tiene contacto)", async () => {
    entrarComo("pl");
    for (const compra of [COMPRA_AGR.c101, COMPRA_AGR.c102]) await esperarSinContacto(await rutasDeEdicion(compra).cabecera(), HILADOS, compra);
  });

  it("asignar C-000102 al 261201 y cambiar la fecha del 261201 pasan", async () => {
    const respuestas: [string, Response][] = [];
    const asignar = { revision: 1, paquete_id: null, items: [{ entrega_id: ENTREGA_AGR.c102Nov, unidades: 400, compra_revision: revisionDe(COMPRA_AGR.c102) }] };
    respuestas.push(["asignar", await asignarRuta(enviar("POST", `/compras/embarques/${E.e261201}/asignar`, asignar), ctx(E.e261201))]);
    await esperarQuePasen(respuestas);
    const fecha = { revision: revisionEmbarque(E.e261201), fecha_llegada_estimada: "2026-12-15", motivo: "Ajuste del proveedor" };
    respuestas.push(["cambiar la fecha", await fechaRuta(enviar("POST", `/compras/embarques/${E.e261201}/fecha`, fecha), ctx(E.e261201))]);
    await esperarQuePasen(respuestas.slice(1));
    expect(escriturasAgr().map((l) => l.nombre)).toEqual(["aplicar_movimiento_agrupador", "aplicar_movimiento_agrupador"]);
  });

  it("mover a un paquete del mismo embarque pasa", async () => {
    const r = await paqueteRuta(enviar("POST", "/x", { revision: 1, paquete_id: PAQUETE_AGR.p261102, asignaciones: [ASIGNACION_AGR.l1NovP261101] }), ctx(E.e261101));
    await esperarQuePasen([["mover a paquete", r]]);
  });

  it("pasar pendientes a otro embarque pasa", async () => {
    const cuerpo = { revision: 1, embarque_destino_id: E.e261201, revision_destino: 1, paquete_destino_id: null, motivo: "No alcanzó el cupo" };
    const previa = await pasarPendientesRuta(enviar("POST", "/x?previsualizar=1", cuerpo), ctx(E.e261101));
    await esperarQuePasen([["pasar pendientes (vista previa)", previa.clone()]]);
    const { huella_plan } = (await leer<PlanMovimientoApi>(previa)).data;
    await esperarQuePasen([["pasar pendientes", await pasarPendientesRuta(enviar("POST", "/x", { ...cuerpo, huella_plan }), ctx(E.e261101))]]);
  });
});

describe("R5 · llegadas: reprogramar y cerrar no se frenan", () => {
  const base = { motivo: "Se retrasó la producción", causa: "produccion", k_prima: "2026-11" };

  beforeEach(() => {
    vi.setSystemTime(new Date("2026-12-15T15:00:00.000Z"));
    iniciarAgrupadores({ caso1: true });
    publicarMes("2026-10");
    publicarMes("2026-11");
    sembrarProveedoresSinContacto();
    moverCompra(COMPRA_AGR.c101, PROV_SIN.hilados);
    moverCompra(COMPRA_AGR.c102, PROV_SIN.hilados);
    entrarComo("pl");
    reiniciarCaches();
    reiniciarCacheCatalogo();
  });

  it("control: en este escenario la cabecera de C-000102 sí bloquea", async () => {
    await esperarSinContacto(await rutasDeEdicion(COMPRA_AGR.c102).cabecera(), HILADOS);
  });

  it("reprogramar C-000102 (sin embarque) a feb-2027 pasa", async () => {
    const cuerpo = { tipo: "compra", compra_id: COMPRA_AGR.c102, revision: revisionDe(COMPRA_AGR.c102), periodo: "2027-02", ...base };
    const previa = await reprogramarRuta(enviar("POST", "/compras/llegadas/reprogramar?previsualizar=1", cuerpo));
    await esperarQuePasen([["reprogramar (vista previa)", previa.clone()]]);
    const { huella_plan } = (await leer<VistaReprogramarCompraApi>(previa)).data;
    await esperarQuePasen([["reprogramar", await reprogramarRuta(enviar("POST", "/compras/llegadas/reprogramar", { ...cuerpo, huella_plan }))]]);
    expect(llamadasA("reprogramar_compra_suelta")).toHaveLength(1);
  });

  it("cerrar la llegada de C-000102 y la del embarque 261101 (C-000101) pasa", async () => {
    const grupos = [
      { tipo: "embarque", embarque_id: EMBARQUE_AGR.e261101, revision: revisionEmbarque261101() },
      { tipo: "compra", compra_id: COMPRA_AGR.c102, revision: revisionDe(COMPRA_AGR.c102) },
    ];
    const cuerpo = { grupos, k_prima: "2026-11" };
    const previa = await cerrarLlegadasRuta(enviar("POST", "/compras/llegadas/cerrar?previsualizar=1", cuerpo));
    await esperarQuePasen([["cerrar (vista previa)", previa.clone()]]);
    const { huella_plan } = (await leer<VistaCerrarLlegadasApi>(previa)).data;
    await esperarQuePasen([["cerrar", await cerrarLlegadasRuta(enviar("POST", "/compras/llegadas/cerrar", { ...cuerpo, huella_plan }))]]);
    expect(llamadasA("cerrar_llegadas")).toHaveLength(1);
  });

  const revisionEmbarque261101 = () => Number(tablaDe("compra_embarques").find((e) => e.id === EMBARQUE_AGR.e261101)?.revision);
});

describe("R6 · crear un borrador y moverlo por las etapas no se frena", () => {
  it("POST /api/compras con «Hilados Sin Contacto» → 201, borrador, con el aviso proveedor_sin_contacto", async () => {
    como("comprador1");
    const r = await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: PROV_SIN.hilados, fecha_compra: "2026-10-10", lineas: [lineaAlfa()] }));
    expect(r.status).toBe(201);
    const { data } = await leer<RespuestaCrearCompraApi>(r);
    expect(data.compra.estado).toBe("borrador");
    expect(data.compra.proveedor).toMatchObject({ id: PROV_SIN.hilados, contacto_compras: false });
    expect(data.avisos).toContainEqual({ aviso: "proveedor_sin_contacto", linea: null, detalle: expect.stringContaining(NOMBRE_SIN.hilados) });
    expect(data.avisos.find((a) => a.aviso === "proveedor_sin_contacto")?.detalle).toMatch(/^La compra quedó en borrador\./);
  });

  it("con contacto válido no hay aviso", async () => {
    como("comprador1");
    const r = await crear(enviar("POST", "/compras", { ...FORMA_PAGO, proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", lineas: [lineaAlfa()] }));
    expect((await leer<RespuestaCrearCompraApi>(r)).data.avisos.map((a) => a.aviso)).not.toContain("proveedor_sin_contacto");
  });

  it("proponer, aprobar_jpa y aprobar_sa pasan con el proveedor sin contacto", async () => {
    const funcionEtapa = (hacia: string) => (a: Record<string, unknown>) => {
      const c = compraDe(String(a.p_compra));
      if (!c) return { ok: false, motivo: "no_encontrada" };
      const desde = c.etapa as string;
      c.etapa = hacia;
      c.revision = Number(c.revision) + 1;
      return { ok: true, compra_id: c.id, revision: c.revision, etapa: hacia, etapa_anterior: desde, en_sustitucion: false };
    };
    const designar = (paso: "jpa" | "sa", p: { id: string; nombre: string; email: string; rol: string }) => {
      tablaDe("compra_aprobadores").push({ id: `ap-${paso}-${p.id}`, paso, perfil_id: p.id, activo: true });
      if (!tablaDe("perfiles").some((x) => x.id === p.id)) tablaDe("perfiles").push({ id: p.id, nombre: p.nombre, email: p.email, rol: p.rol, activo: true });
    };
    designar("jpa", { ...C2, rol: "comprador" });
    designar("sa", { ...PERFILES.planner, rol: "planner" });
    const b = sembrarBorrador(C1, { etapa: "negociacion" });
    moverCompra(b.compra, PROV_SIN.hilados);
    const pasos: [keyof typeof PERFILES, string, string][] = [
      ["comprador1", "proponer", "propuesta"],
      ["comprador2", "aprobar_jpa", "aprobacion_jpa"],
      ["planner", "aprobar_sa", "aprobacion_sa"],
    ];
    for (const [quien, accion, hacia] of pasos) {
      como(quien);
      escenario.rpcForzadas.cambiar_etapa_compra = funcionEtapa(hacia);
      const r = await cambiarEtapaRuta(enviar("POST", `/compras/${b.compra}/etapa`, { revision: revisionDe(b.compra), accion }), ctx(b.compra));
      const cuerpo = await leer(r);
      expect(r.status, `${accion}: ${JSON.stringify(cuerpo)}`).toBe(200);
      expect(cuerpo.codigo, accion).not.toBe("proveedor_sin_contacto");
    }
    expect(compraDe(b.compra)?.etapa).toBe("aprobacion_sa");
  });
});

describe("R10 · orden del error: lo de siempre va antes que el contacto", () => {
  it("comprador sobre su compra con OC → 409 compra_cambio; sobre una ajena → 403; revisión vieja → 409 compra_cambio; en Aprobación JPA → 409 en_aprobacion", async () => {
    const mia = sembrarBorrador(C1, { estado: "confirmada", revision: 1 });
    const ajena = sembrarBorrador(C2, { estado: "confirmada", revision: 1 });
    const enJpa = sembrarBorrador(C1, { etapa: "aprobacion_jpa" });
    for (const c of [mia.compra, ajena.compra, enJpa.compra, C12]) moverCompra(c, PROV_SIN.hilados);

    como("comprador1");
    const propia = await leer(await editarCabecera(enviar("PATCH", `/compras/${mia.compra}`, { revision: 1, nota: "x", motivo: "m" }), ctx(mia.compra)));
    expect(propia.codigo).toBe("compra_cambio");
    expect(propia.error).toContain("ya fue confirmada");
    const deOtro = await editarCabecera(enviar("PATCH", `/compras/${ajena.compra}`, { revision: 1, nota: "x", motivo: "m" }), ctx(ajena.compra));
    expect(deOtro.status).toBe(403);
    expect((await leer(deOtro)).codigo).toBe("solo_borrador_propio");

    como("planner");
    const vieja = await leer(await editarCabecera(enviar("PATCH", `/compras/${C12}`, { revision: 1, nota: "x", motivo: "m" }), ctx(C12)));
    expect(vieja.codigo).toBe("compra_cambio");
    const jpa = await leer(await editarCabecera(enviar("PATCH", `/compras/${enJpa.compra}`, { revision: 0, nota: "x" }), ctx(enJpa.compra)));
    expect(jpa.codigo).toBe("en_aprobacion");
    expect(escrituras()).toEqual([]);
  });
});

describe("R12 · siempre fresco", () => {
  it("completar el contacto y reintentar la misma emisión, en el mismo proceso, pasa sin esperar a ninguna caché", async () => {
    const b = sembrarParaEmitir(C1);
    moverCompra(b.compra, PROV_SIN.hilados);
    como("planner");
    // La vista previa llena el catálogo (y cualquier caché de maestros) con el proveedor sin contacto.
    expect((await leer<VistaPreviaConfirmarApi>(await confirmar(enviar("POST", `/compras/${b.compra}/confirmar?previsualizar=1`, { revision: 0 }), ctx(b.compra)))).data.proveedor_sin_contacto).toEqual(HILADOS);
    await esperarSinContacto(await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0 }), ctx(b.compra)), HILADOS);
    completarContacto(PROV_SIN.hilados);
    const r = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0 }), ctx(b.compra));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(compraDe(b.compra)?.estado).toBe("confirmada");
  });
});

describe("R13 · proveedor inactivo: la regla no depende de `activo`", () => {
  it("una compra confirmada de un proveedor inactivo sin contacto no se edita; con contacto, sí", async () => {
    moverCompra(C12, PROV_SIN.inactivo);
    como("planner");
    await esperarSinContacto(await rutasDeEdicion(C12).cabecera(), { id: PROV_SIN.inactivo, nombre: NOMBRE_SIN.inactivo });
    completarContacto(PROV_SIN.inactivo);
    const r = await rutasDeEdicion(C12).cabecera();
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
  });
});

describe("R14 · intercompany sin excepción", () => {
  it("«CD Intercompany JH», sin contactos, bloquea en emitir, cabecera, agregar, editar y quitar línea", async () => {
    const CD = { id: PROV_SIN.cdJh, nombre: NOMBRE_SIN.cdJh };
    const b = sembrarParaEmitir(C1);
    moverCompra(b.compra, PROV_SIN.cdJh);
    moverCompra(C12, PROV_SIN.cdJh);
    como("planner");
    await esperarSinContacto(await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0 }), ctx(b.compra)), CD, "emitir");
    for (const [nombre, ruta] of Object.entries(rutasDeEdicion(C12))) await esperarSinContacto(await ruta(), CD, nombre);
    expect(escrituras()).toEqual([]);
  });
});

describe("R19 · compras exentas (creadas antes del corte)", () => {
  it("con proveedor sin contacto pasan: emitir la OC, editar la cabecera (también a otro sin contacto) y agregar, editar o quitar líneas", async () => {
    const b = sembrarParaEmitir(C1);
    moverCompra(b.compra, PROV_SIN.hilados, ANTES_DEL_CORTE);
    moverCompra(C12, PROV_SIN.hilados, ANTES_DEL_CORTE);
    como("planner");
    const emitir = await confirmar(enviar("POST", `/compras/${b.compra}/confirmar`, { revision: 0 }), ctx(b.compra));
    expect(emitir.status, JSON.stringify(await emitir.clone().json())).toBe(200);

    const cambio = await editarCabecera(enviar("PATCH", `/compras/${C12}`, { revision: 3, proveedor_id: PROV_SIN.soloTelefono, motivo: "Proveedor real" }), ctx(C12));
    expect(cambio.status, JSON.stringify(await cambio.clone().json())).toBe(200);
    const rutas = rutasDeEdicion(C12);
    const agregada = await rutas.agregar();
    expect(agregada.status, JSON.stringify(await agregada.clone().json())).toBe(201);
    const editada = await rutas.editar();
    expect(editada.status, JSON.stringify(await editada.clone().json())).toBe(200);
    // Quita la línea agregada (la única que queda no se puede quitar de una confirmada, y eso no es de esta regla).
    const nueva = String(tablaDe("compra_lineas").filter((l) => l.compra_id === C12 && l.activo !== false).at(-1)?.id);
    const quitada = await quitarLineaRuta(borrar(`/compras/${C12}/lineas/${nueva}?revision=${revisionDe(C12)}&motivo=duplicada`), ctx(C12, { lineaId: nueva }));
    expect(quitada.status, JSON.stringify(await quitada.clone().json())).toBe(200);
  });

  it("CompraApi.exenta_contacto coincide con la función en el listado y en el detalle; contacto_compras llega en la compra", async () => {
    moverCompra(C12, PROV_SIN.hilados, ANTES_DEL_CORTE);
    moverCompra(IDS.compraC08, PROVEEDOR.norte, DESPUES_DEL_CORTE);
    como("planner");
    const lista = (await leer<CompraApi[]>(await listaCompras(get("/compras")))).data;
    expect(lista.length).toBeGreaterThan(0);
    for (const c of lista) {
      const fila = compraDe(c.id);
      expect(c.exenta_contacto, c.numero).toBe(compraExentaDeContacto({ created_at: String(fila?.created_at) }));
    }
    expect(lista.find((c) => c.id === C12)).toMatchObject({ exenta_contacto: true, proveedor: { id: PROV_SIN.hilados, contacto_compras: false } });
    expect(lista.find((c) => c.id === C08)).toMatchObject({ exenta_contacto: false, proveedor: { id: PROVEEDOR.norte, contacto_compras: true } });
    for (const id of [C12, C08]) {
      const detalle = (await leer<CompraApi>(await unaCompra(get(`/compras/${id}`), ctx(id)))).data;
      expect(detalle.exenta_contacto, id).toBe(lista.find((c) => c.id === id)?.exenta_contacto);
      expect(detalle.proveedor.contacto_compras, id).toBe(lista.find((c) => c.id === id)?.proveedor.contacto_compras);
    }
  });
});

describe("R15 · la ruta de proveedores de Compras dice lo mismo", () => {
  it("contacto_compras de GET /api/compras/proveedores coincide con la regla para los proveedores sembrados", async () => {
    const r = await proveedoresCompras(get("/compras/proveedores"));
    const { data } = await leer<{ id: string; contacto_compras: boolean }[]>(r);
    const porId = new Map(data.map((p) => [p.id, p.contacto_compras]));
    expect([PROVEEDOR.norte, PROVEEDOR.feria, PROV_SIN.hilados, PROV_SIN.soloTelefono, PROV_SIN.cdJh].map((id) => porId.get(id))).toEqual([true, true, false, false, false]);
  });
});
