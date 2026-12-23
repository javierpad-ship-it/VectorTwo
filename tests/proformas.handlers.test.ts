import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// La ruta con su servicio, su guard y `nombresDeCatalogo` REALES sobre la base en memoria; se simulan la sesión, el catálogo y el Flujo.
const sesion = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/supabase/server", () => ({ supabaseServer: async () => ({ auth: { getUser: async () => ({ data: { user: sesion.user } }) } }) }));
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteProformas } = await import("./proformas.fake-db");
  return { supabaseAdmin: () => clienteProformas() };
});
vi.mock("@/lib/marcas/gml/estado", async () => {
  const { estadoGmlProformas } = await import("./proformas.fake-db");
  return { cargarEstadoGml: async () => estadoGmlProformas() };
});
vi.mock("@/lib/arbol/consultas", async (original) => ({ ...(await original<typeof import("@/lib/arbol/consultas")>()), leerEquivalencias: async () => ({ data: [], error: null }) }));
vi.mock("@/lib/responsables/consultas", () => ({ leerAsignaciones: async () => ({ data: [], error: null }), leerPerfiles: async () => ({ data: [], error: null }) }));
vi.mock("@/lib/tiendas/consultas", () => ({ leerTiendas: async () => ({ data: [], error: null }) }));
vi.mock("@/lib/flujo/servicio", () => ({ contextoParaCompras: async () => null }));

import { GET as detalle } from "@/app/api/compras/[id]/route";
import { GET } from "@/app/api/compras/proformas/route";
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import type { CompraApi } from "@/lib/compras/tipos-api";
import { agregarProforma } from "@/lib/proformas/agregar";
import type { ProformaInternaApi } from "@/lib/proformas/tipos-api";
import { escenario, reiniciarEscenario, tablaDe } from "./compras.fake-db";
import { CENTINELA, registro, reiniciarRegistro, sembrarProformas } from "./proformas.fake-db";
import { COMPRA, FILTROS_TODO, HOY, LINEA, agregadaEjemplo, proformaApi } from "./proformas.fixture";

/** `GET /api/compras/proformas` de punta a punta (ficha 08q §4.1): el ejemplo de §7.1, R-1, R-11, R-21, R-22, R-23 y los errores. */

const URL_BASE = "http://localhost/api/compras/proformas";
const pedir = (q = "") => GET(new NextRequest(`${URL_BASE}${q}`));
const leer = async <T>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string };
const proforma = async () => (await leer<ProformaInternaApi>(await pedir())).data;

function como(rol: string, activo = true): void {
  sesion.user = { id: "u-1" };
  escenario.tablas.perfiles = [{ id: "u-1", email: "persona@example.invalid", nombre: "Persona", rol, activo }];
}

/** `n` líneas más, de 1 u a S/ 1,00, en una compra sin viaje (`C-000304`) o en la que se diga. */
function sembrarLineas(n: number, compraId: string = COMPRA.c304): void {
  const lineas = tablaDe("compra_lineas");
  const entregas = tablaDe("compra_linea_entregas");
  const modelo = lineas.find((l) => l.id === LINEA.c304_l1);
  for (let i = 0; i < n; i++) {
    const id = `extra-${String(i).padStart(6, "0")}`;
    lineas.push({ ...modelo, id, compra_id: compraId, unidades: 1, costo_unitario: 1 });
    entregas.push({ id: `ent-${id}`, linea_id: id, periodo: "2026-12-01", unidades: 1, activo: true });
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${HOY}T15:00:00.000Z`));
  reiniciarEscenario({ sembrar: false });
  reiniciarRegistro();
  reiniciarCacheCatalogo();
  sembrarProformas();
  como("planner");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("GET /api/compras/proformas", () => {
  it("responde el ejemplo de la ficha, sin C-000305, y el agregado da los cuadros de §7.1", async () => {
    const r = await pedir();
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const { data } = await leer<ProformaInternaApi>(r);
    expect(data).toEqual(proformaApi());
    expect(agregarProforma(data.filas, FILTROS_TODO)).toEqual(agregadaEjemplo());
  });

  it("una línea, una entrega o una foto inactivas no cuentan", async () => {
    Object.assign(tablaDe("compra_lineas").find((l) => l.id === LINEA.c301_l1)!, { activo: false });
    Object.assign(tablaDe("compra_linea_entregas").find((e) => e.linea_id === LINEA.c302_l1)!, { activo: false });
    tablaDe("compra_linea_fotos").push(
      { id: "f-1", linea_id: LINEA.c304_l1, created_at: "2026-12-01T10:00:00+00:00", activo: false },
      { id: "f-2", linea_id: LINEA.c304_l1, created_at: "2026-12-02T10:00:00+00:00", activo: true }
    );
    const { filas } = await proforma();
    const de = (id: string) => filas.find((f) => f.linea_id === id);
    expect(de(LINEA.c301_l1)).toBeUndefined();
    expect(de(LINEA.c302_l1)?.entregas).toEqual([]);
    expect(de(LINEA.c304_l1)?.foto_url).toBe("/api/compras/fotos/f-2/miniatura");
  });

  it("no lee ni devuelve notas, contactos, identificación, direcciones ni pagos", async () => {
    expect(JSON.stringify(await proforma())).not.toContain(CENTINELA);
    const propias = registro.selects.filter((s) => s.tabla !== "perfiles");
    expect(new Set(propias.map((s) => s.tabla))).toEqual(new Set(["compras", "compra_lineas", "compra_linea_entregas", "compra_linea_fotos", "proveedores", "compra_viajes", "marcas"]));
    for (const s of propias) expect(s.columnas, s.tabla).not.toMatch(/\*|nota|ciudad|direccion|identificacion|contacto|telefono|correo|pago/);
  });
});

describe("R-11 · sin truncar", () => {
  it.each([1001, 2500])("con %i líneas más, todas sin viaje, llegan todas", async (n) => {
    sembrarLineas(n);
    const { filas } = await proforma();
    expect(filas).toHaveLength(n + 6);
    expect(new Set(filas.map((f) => f.linea_id)).size).toBe(n + 6);
    const a = agregarProforma(filas, { ...FILTROS_TODO, viaje: "sin_viaje" });
    expect(a.total).toMatchObject({ lineas: n + 1, unidades: n + 50, importe: { USD: null, PEN: n + 1000 } });
    // Las entregas también pasan de 1 000 y cada una encontró su línea.
    expect(filas.every((f) => f.entregas.length > 0)).toBe(true);
  });

  it("10 000 líneas pasan; con 10 001, 409 con su código, sin leer nada más", async () => {
    sembrarLineas(9_994);
    expect((await proforma()).filas).toHaveLength(10_000);
    sembrarLineas(1);
    reiniciarRegistro();
    const r = await pedir();
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: "Son demasiadas líneas para esta pantalla. Avisa a un administrador.", codigo: "demasiadas_lineas" });
    expect(registro.selects.map((s) => s.tabla)).not.toContain("compra_linea_entregas");
  });

  it("las líneas de compras canceladas no cuentan para el tope", async () => {
    sembrarLineas(10_001, COMPRA.c305);
    expect((await proforma()).filas).toHaveLength(6);
  });
});

describe("R-22 · guards", () => {
  it.each(["admin", "planner", "gerente_compras", "comprador"])("%s entra y ve lo mismo", async (rol) => {
    como(rol);
    const r = await pedir();
    expect(r.status).toBe(200);
    expect((await leer<ProformaInternaApi>(r)).data).toEqual(proformaApi());
  });

  it("sin sesión, 401; con el perfil inactivo o sin perfil, 403; y no se lee ninguna compra", async () => {
    sesion.user = null;
    expect((await pedir()).status).toBe(401);
    como("admin", false);
    expect((await pedir()).status).toBe(403);
    escenario.tablas.perfiles = [];
    expect((await pedir()).status).toBe(403);
    expect(registro.selects.every((s) => s.tabla === "perfiles")).toBe(true);
  });
});

describe("errores", () => {
  it("un parámetro desconocido da 400, también los que sí usa la URL de la pantalla", async () => {
    for (const q of ["?viaje=sin_viaje", "?sin_oc=0", "?limite=5"]) {
      const r = await pedir(q);
      expect(r.status, q).toBe(400);
      expect((await leer(r)).error).toMatch(/no recibe parámetros/);
    }
  });

  it.each(["compras", "compra_lineas", "compra_linea_entregas", "proveedores", "compra_viajes"])("si falla la lectura de %s, 500 sin detalles de la base", async (tabla) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    registro.falla = tabla;
    const r = await pedir();
    expect(r.status).toBe(500);
    expect((await leer(r)).error).not.toMatch(/fallo simulado|compra_/);
  });
});

describe("R-23 · cuadra con el Registro", () => {
  it("C-000304: 50 u y S/ 1 000,00 en el detalle de la compra y aquí", async () => {
    const r = await detalle(new NextRequest(`http://localhost/api/compras/${COMPRA.c304}`), { params: Promise.resolve({ id: COMPRA.c304 }) });
    expect(r.status).toBe(200);
    const { totales } = (await leer<CompraApi>(r)).data;
    const { filas } = await proforma();
    const { total } = agregarProforma(filas.filter((f) => f.compra.id === COMPRA.c304), FILTROS_TODO);
    expect([totales.unidades, totales.costo]).toEqual([50, 1000]);
    expect([total.unidades, total.importe.PEN]).toEqual([50, 1000]);
  });
});
