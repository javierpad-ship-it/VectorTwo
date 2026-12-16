import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { escenario, tablaDe } from "./compras.fake-db";
import { entrarComo, iniciarAgrupadores } from "./agrupadores.fake-db";
import { sembrarBorrador } from "./compras.captura.fake-db";
import { ANTES_DEL_CORTE, NOMBRE_SIN, PROV_SIN, borrarContactos, completarContacto, sembrarProveedoresSinContacto } from "./compras.contacto.fixture";

// Mismo montaje que `compras.importar-oc.handlers.test.ts`: servicio REAL, base en memoria de agrupadores (que asigna VIAJE y EMBARQUE).
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./compras.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteAgrupadores } = await import("./agrupadores.fake-db");
  return { supabaseAdmin: () => clienteAgrupadores() };
});
vi.mock("@/lib/proyeccion/servicio", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/servicio")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerCerradaParaFlujo: async (anio: number) => ({ data: falso.cerradaFalsa(anio), respuesta: null }) };
});
vi.mock("@/lib/marcas-barrer/servicio", async (original) => {
  const real = await original<typeof import("@/lib/marcas-barrer/servicio")>();
  const falso = await import("./compras.fake-db");
  const mio = await import("./agrupadores.fake-db");
  return {
    ...real,
    leerRepartosVigentes: async () => ({ data: falso.repartosVigentesFalsos(), respuesta: null }),
    leerRepartosPorId: async (_d: unknown, ids: string[]) => ({ data: ids.length === 0 ? [] : [mio.repartoV2(mio.estadoRepartos.sinInvierno)], respuesta: null }),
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
    leerPerfiles: async () => ({ data: [], error: null }),
  };
});
vi.mock("@/lib/tiendas/consultas", async () => {
  const falso = await import("./compras.fake-db");
  return { leerTiendas: async () => ({ data: falso.tiendasFalsas(), error: null }) };
});
vi.mock("@/lib/proyeccion/contexto", async () => ({
  cargarContextoCalculo: async () => ({ data: { nodos: [], vigentes: [], agrupaciones: [], periodosClase: [], factores: [], hastaDefecto: "2026-09" }, respuesta: null }),
}));

import { POST as importarCompras } from "@/app/api/compras/importar/route";
import { reiniciarCaches } from "@/lib/flujo/cache";
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import type { ReporteImportacionComprasApi } from "@/lib/compras/tipos-api";
import { PROVEEDOR, filasImportacionEjemplo } from "./compras.fixture";
import { PERFILES_AGR } from "./agrupadores.fake-db";

/**
 * Ficha 08k por la ruta del importador (`POST /api/compras/importar`): omite por compra entera (R7), no crea proveedores (R8), aplicar vuelve
 * a evaluar en los dos sentidos (R9), resolver eligiendo (R20), claves canónicas (R22), intercompany (R14) y exención (R19). Todo inventado.
 */

const URL_BASE = "http://localhost/api";
const enviar = (cuerpo: unknown) =>
  new NextRequest(`${URL_BASE}/compras/importar`, { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const llamadas = (n: string) => escenario.llamadas.filter((l) => l.nombre === n);

type Fila = Record<string, string>;
const fila = (proveedor: string, referencia: string, ordinal: string, extra: Fila = {}): Fila => ({
  ...(filasImportacionEjemplo()[0] as unknown as Fila),
  proveedor,
  referencia,
  linea_ordinal: ordinal,
  unidades: "100",
  fecha_compra: "2026-07-06",
  llegada: "2026-12",
  entregas: "",
  recibidas: "",
  ...extra,
});

const importar = async (modo: "previsualizar" | "aplicar", filas: Fila[], extra: Record<string, unknown> = {}) => {
  const r = await importarCompras(enviar({ modo, carga_inicial: true, motivo: "Carga inicial de prueba", filas, archivo_nombre: "compras.xlsx", ...extra }));
  const cuerpo = (await r.json()) as { data: ReporteImportacionComprasApi; error?: string; codigo?: string };
  return { r, rep: cuerpo.data, cuerpo };
};
const motivosPorFila = (rep: ReporteImportacionComprasApi) => rep.omitidas.map((o) => [o.fila, o.motivo]);
const comprasDe = (proveedorId: string) => tablaDe("compras").filter((c) => c.proveedor_id === proveedorId);
const argsImportar = () => llamadas("importar_compra").map((l) => (l.args as { p_compra: Record<string, unknown> }).p_compra);

/** R7: Proveedor Norte (3 filas), Hilados Sin Contacto (2) y Confecciones Solo Teléfono (1). */
const archivoR7 = (): Fila[] => [
  fila("Proveedor Norte", "PO-N", "1"),
  fila("Proveedor Norte", "PO-N", "2"),
  fila("Hilados Sin Contacto", "PO-H", "1"),
  fila("Proveedor Norte", "PO-N", "3"),
  fila("Hilados Sin Contacto", "PO-H", "2"),
  fila("Confecciones Solo Teléfono", "PO-S", "1"),
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T15:00:00.000Z"));
  iniciarAgrupadores();
  sembrarProveedoresSinContacto();
  entrarComo("a");
  reiniciarCaches();
  reiniciarCacheCatalogo();
  escenario.contadorNumero = 301;
});
afterEach(() => {
  vi.useRealTimers();
});

describe("R7 · importar omite por compra entera al proveedor sin contacto", () => {
  it("las 3 filas de los dos sin contacto salen omitidas; las 3 de Proveedor Norte entran (contacto_compras llega al importador)", async () => {
    const { r, rep } = await importar("previsualizar", archivoR7());
    expect(r.status, JSON.stringify(rep)).toBe(200);
    expect(motivosPorFila(rep)).toEqual([
      [3, "proveedor_sin_contacto"],
      [5, "proveedor_sin_contacto"],
      [6, "proveedor_sin_contacto"],
    ]);
    expect(rep.omitidas[0].detalle).toBe(`${NOMBRE_SIN.hilados} no tiene un contacto con teléfono y correo: estas filas no se importan. Complétalo o elige otro proveedor.`);
    expect(rep.totales).toMatchObject({ recibidas: 6, procesadas: 3, nuevas: 3, omitidas: 3 });
    expect(rep.compras_a_crear.map((c) => [c.proveedor, c.referencia, c.lineas_nuevas])).toEqual([["Proveedor Norte", "PO-N", 3]]);
    expect(rep.proveedores_por_resolver).toEqual([
      { nombre: NOMBRE_SIN.hilados, filas: 2, motivo: "sin_contacto", proveedor: { id: PROV_SIN.hilados, nombre: NOMBRE_SIN.hilados }, parecidos: expect.any(Array) },
      { nombre: NOMBRE_SIN.soloTelefono, filas: 1, motivo: "sin_contacto", proveedor: { id: PROV_SIN.soloTelefono, nombre: NOMBRE_SIN.soloTelefono }, parecidos: expect.any(Array) },
    ]);
    expect(rep.proveedores_a_crear).toEqual([]);
    // Al aplicar, lo mismo: solo Proveedor Norte llega a la base.
    const ap = await importar("aplicar", archivoR7());
    expect(ap.rep.aplicadas.map((a) => a.lineas)).toEqual([3]);
    expect(argsImportar().map((c) => c.proveedor_id)).toEqual([PROVEEDOR.norte]);
  });

  it("vale igual para el comprador con el importador normal", async () => {
    entrarComo("c1");
    const { r, rep } = await importar("previsualizar", archivoR7(), { carga_inicial: false, motivo: undefined });
    expect(r.status, JSON.stringify(rep)).toBe(200);
    expect(motivosPorFila(rep)).toEqual([
      [3, "proveedor_sin_contacto"],
      [5, "proveedor_sin_contacto"],
      [6, "proveedor_sin_contacto"],
    ]);
    expect(rep.totales.nuevas).toBe(3);
  });

  it("una fila `igual` de un proveedor sin contacto no se omite", async () => {
    completarContacto(PROV_SIN.hilados);
    const hilados = archivoR7().filter((f) => f.proveedor === NOMBRE_SIN.hilados);
    expect((await importar("aplicar", hilados)).rep.aplicadas).toHaveLength(1);
    borrarContactos(PROV_SIN.hilados);
    const { rep } = await importar("previsualizar", hilados);
    expect(rep.omitidas).toEqual([]);
    expect(rep.totales).toMatchObject({ iguales: 2, nuevas: 0 });
    expect(rep.proveedores_por_resolver).toEqual([]);
  });

  it("con agrupadores, una fila omitida que trae VIAJE y EMBARQUE queda sin asignar (no se crea la compra ni la asignación)", async () => {
    const conEmbarque = [fila("Hilados Sin Contacto", "PO-H", "1", { viaje: "", embarque: "270101", llegada: "2027-01" })];
    const { r, rep } = await importar("aplicar", conEmbarque);
    expect(r.status, JSON.stringify(rep)).toBe(200);
    expect(motivosPorFila(rep)).toEqual([[1, "proveedor_sin_contacto"]]);
    expect(llamadas("importar_compra")).toEqual([]);
    expect(comprasDe(PROV_SIN.hilados)).toEqual([]);
    expect(tablaDe("compra_entrega_asignaciones")).toEqual([]);
  });

  it("R14: «CD Intercompany JH», sin contactos, se omite igual que cualquier otro", async () => {
    const { rep } = await importar("previsualizar", [fila(NOMBRE_SIN.cdJh, "PO-CD", "1")]);
    expect(motivosPorFila(rep)).toEqual([[1, "proveedor_sin_contacto"]]);
    expect(rep.proveedores_por_resolver[0]).toMatchObject({ motivo: "sin_contacto", proveedor: { id: PROV_SIN.cdJh, nombre: NOMBRE_SIN.cdJh } });
  });
});

describe("R8 · el importador no crea proveedores por su cuenta", () => {
  it("un nombre desconocido sin resolución → proveedor_no_registrado y por resolver como no_registrado", async () => {
    const { rep } = await importar("previsualizar", [fila("Textiles Desconocidos", "PO-X", "1"), fila("Textiles Desconocidos", "PO-X", "2")]);
    expect(motivosPorFila(rep)).toEqual([
      [1, "proveedor_no_registrado"],
      [2, "proveedor_no_registrado"],
    ]);
    expect(rep.omitidas[0].detalle).toBe("«Textiles Desconocidos» no está en Proveedores: elige el proveedor correcto o créalo con su contacto (nombre, teléfono y correo).");
    expect(rep.proveedores_por_resolver).toEqual([{ nombre: "Textiles Desconocidos", filas: 2, motivo: "no_registrado", proveedor: null, parecidos: expect.any(Array) }]);
    expect(rep.proveedores_a_crear).toEqual([]);
  });

  it("«Proveedor Nrte» trae a «Proveedor Norte» entre sus parecidos, con contacto_compras; «Hilados Sur» no lo trae", async () => {
    const { rep } = await importar("previsualizar", [fila("Proveedor Nrte", "PO-1", "1"), fila("Hilados Sur", "PO-2", "1")]);
    const [nrte, sur] = rep.proveedores_por_resolver;
    expect(nrte.nombre).toBe("Proveedor Nrte");
    expect(nrte.parecidos).toContainEqual(expect.objectContaining({ id: PROVEEDOR.norte, nombre: "Proveedor Norte", contacto_compras: true }));
    expect(sur.nombre).toBe("Hilados Sur");
    expect(sur.parecidos.map((p) => p.id)).not.toContain(PROVEEDOR.norte);
    for (const p of [...nrte.parecidos, ...sur.parecidos]) expect(typeof p.contacto_compras).toBe("boolean");
  });

  it("al aplicar, la tabla de proveedores no gana filas, ninguna compra va por nombre y la OC de una compra omitida no se guarda", async () => {
    const antes = tablaDe("proveedores").length;
    const filas = [fila("Proveedor Norte", "PO-N", "1"), fila("Textiles Desconocidos", "PO-X", "1"), fila("Hilados Sin Contacto", "PO-H", "1", { oc: "OC-H-1" })];
    const { r, rep } = await importar("aplicar", filas);
    expect(r.status, JSON.stringify(rep)).toBe(200);
    expect(tablaDe("proveedores")).toHaveLength(antes);
    expect(rep.proveedores_a_crear).toEqual([]);
    for (const c of argsImportar()) {
      expect(c).not.toHaveProperty("proveedor_nombre");
      expect(typeof c.proveedor_id).toBe("string");
    }
    expect(llamadas("editar_oc_compra")).toEqual([]);
    expect(comprasDe(PROV_SIN.hilados)).toEqual([]);
  });
});

describe("R9 · aplicar vuelve a evaluar, en los dos sentidos", () => {
  it("se borra el contacto entre previsualizar y aplicar: esa compra sale omitida y las otras se aplican", async () => {
    const filas = [fila("Proveedor Norte", "PO-N", "1"), fila("Feria Sur", "PO-F", "1")];
    const previa = await importar("previsualizar", filas);
    expect(previa.rep.compras_a_crear).toHaveLength(2);
    borrarContactos(PROVEEDOR.feria);
    const { rep } = await importar("aplicar", filas);
    expect(motivosPorFila(rep)).toEqual([[2, "proveedor_sin_contacto"]]);
    expect(rep.aplicadas).toHaveLength(1);
    expect(argsImportar().map((c) => c.proveedor_id)).toEqual([PROVEEDOR.norte]);
  });

  it("se completa el contacto entre previsualizar y aplicar: la compra entra aunque la vista previa la mostraba fuera", async () => {
    const filas = [fila("Hilados Sin Contacto", "PO-H", "1")];
    expect(motivosPorFila((await importar("previsualizar", filas)).rep)).toEqual([[1, "proveedor_sin_contacto"]]);
    completarContacto(PROV_SIN.hilados);
    const { rep } = await importar("aplicar", filas);
    expect(rep.omitidas).toEqual([]);
    expect(rep.aplicadas).toHaveLength(1);
    expect(argsImportar().map((c) => c.proveedor_id)).toEqual([PROV_SIN.hilados]);
  });
});

describe("R20 · resolver eligiendo", () => {
  it("con la resolución, las filas de «Proveedor Nrte» entran con Proveedor Norte", async () => {
    const resoluciones_proveedor = [{ nombre: "Proveedor Nrte", proveedor_id: PROVEEDOR.norte }];
    const { rep } = await importar("aplicar", [fila("Proveedor Nrte", "PO-1", "1"), fila("Proveedor Nrte", "PO-1", "2")], { resoluciones_proveedor });
    expect(rep.omitidas).toEqual([]);
    expect(rep.proveedores_por_resolver).toEqual([]);
    expect(rep.compras_a_crear.map((c) => c.proveedor)).toEqual(["Proveedor Norte"]);
    expect(argsImportar().map((c) => c.proveedor_id)).toEqual([PROVEEDOR.norte]);
  });

  it("la resolución no distingue mayúsculas ni espacios del nombre del archivo", async () => {
    const resoluciones_proveedor = [{ nombre: "  proveedor NRTE ", proveedor_id: PROVEEDOR.norte }];
    const { rep } = await importar("previsualizar", [fila("Proveedor Nrte", "PO-1", "1")], { resoluciones_proveedor });
    expect(rep.omitidas).toEqual([]);
  });

  it("hacia un proveedor inactivo o inexistente → resolucion_invalida; hacia uno sin contacto → proveedor_sin_contacto", async () => {
    const casos: [string, string][] = [
      [PROV_SIN.inactivo, "resolucion_invalida"],
      ["5d000000-0000-4000-8000-000000000999", "resolucion_invalida"],
      [PROV_SIN.hilados, "proveedor_sin_contacto"],
    ];
    for (const [proveedor_id, motivo] of casos) {
      const { rep } = await importar("previsualizar", [fila("Proveedor Nrte", "PO-1", "1")], { resoluciones_proveedor: [{ nombre: "Proveedor Nrte", proveedor_id }] });
      expect(motivosPorFila(rep), proveedor_id).toEqual([[1, motivo]]);
      expect(rep.proveedores_por_resolver.map((p) => p.nombre), proveedor_id).toEqual(["Proveedor Nrte"]);
    }
  });

  it("dos resoluciones para el mismo nombre (sin distinguir mayúsculas) → 400 del esquema", async () => {
    const resoluciones_proveedor = [
      { nombre: "Proveedor Nrte", proveedor_id: PROVEEDOR.norte },
      { nombre: "PROVEEDOR NRTE", proveedor_id: PROVEEDOR.feria },
    ];
    const { r } = await importar("previsualizar", [fila("Proveedor Nrte", "PO-1", "1")], { resoluciones_proveedor });
    expect(r.status).toBe(400);
    expect(llamadas("importar_compra")).toEqual([]);
  });
});

describe("R22 · claves canónicas", () => {
  it("«Proveedor Nrte · PO-1 · 1» resuelto a Proveedor Norte y después el archivo corregido da `igual`, no una línea nueva", async () => {
    const resoluciones_proveedor = [{ nombre: "Proveedor Nrte", proveedor_id: PROVEEDOR.norte }];
    expect((await importar("aplicar", [fila("Proveedor Nrte", "PO-1", "1")], { resoluciones_proveedor })).rep.aplicadas).toHaveLength(1);
    const claves = tablaDe("compra_lineas").filter((l) => l.clave_importacion !== null && l.clave_importacion !== undefined).map((l) => l.clave_importacion);
    expect(claves).toContain("PROVEEDOR NORTE|PO-1|1");
    expect(claves.some((c) => String(c).includes("NRTE"))).toBe(false);
    const { rep } = await importar("previsualizar", [fila("Proveedor Norte", "PO-1", "1")]);
    expect(rep.totales).toMatchObject({ nuevas: 0, iguales: 1 });
  });
});

describe("R19 · en el importador, la exención es de la compra existente", () => {
  it("una fila nueva que agrega a un borrador exento entra; una que crea una compra nueva del mismo proveedor se omite", async () => {
    const b = sembrarBorrador(PERFILES_AGR.a);
    const compra = tablaDe("compras").find((c) => c.id === b.compra);
    if (!compra) throw new Error("sin borrador");
    Object.assign(compra, { proveedor_id: PROV_SIN.hilados, referencia: "PO-HB", created_at: ANTES_DEL_CORTE, fecha_compra: "2026-07-06", etapa: "negociacion" });
    const filas = [fila(NOMBRE_SIN.hilados, "PO-HB", "7"), fila(NOMBRE_SIN.hilados, "PO-HN", "1")];
    const { r, rep } = await importar("previsualizar", filas, { carga_inicial: false, motivo: undefined });
    expect(r.status, JSON.stringify(rep)).toBe(200);
    expect(motivosPorFila(rep)).toEqual([[2, "proveedor_sin_contacto"]]);
    expect(rep.totales.nuevas).toBe(1);
  });
});
