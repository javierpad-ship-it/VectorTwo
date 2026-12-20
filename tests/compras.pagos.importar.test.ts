import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { escenario, tablaDe } from "./compras.fake-db";
import { entrarComo, iniciarAgrupadores } from "./agrupadores.fake-db";

// Los módulos de la base y de las fuentes se cargan dentro de la fábrica para que sean los mismos que importa este archivo.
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
import { filasImportacionEjemplo } from "./compras.fixture";

/**
 * Ficha 08p, R-19 (E1): el importador crea las compras sin forma de pago y el reporte las lista en `sin_forma_de_pago` para pedirla; una
 * compra existente con partes que recibe líneas nuevas no aparece. Servicio REAL y base en memoria; «hoy» 2026-10-15. Todo inventado.
 */

const URL_BASE = "http://localhost/api";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string };
const compraPorNumero = (n: string) => tablaDe("compras").find((c) => c.numero === n)!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T15:00:00.000Z"));
  iniciarAgrupadores();
  entrarComo("a");
  reiniciarCaches();
  reiniciarCacheCatalogo();
  escenario.contadorNumero = 201;
});
afterEach(() => {
  vi.useRealTimers();
});

type Fila = Record<string, string>;
const fila = (proveedor: string, referencia: string, ordinal: string, unidades: string, extra: Fila = {}): Fila => ({
  ...(filasImportacionEjemplo()[0] as unknown as Fila),
  proveedor,
  referencia,
  linea_ordinal: ordinal,
  unidades,
  fecha_compra: "2026-10-14",
  llegada: "2026-12",
  entregas: "",
  recibidas: "",
  viaje: "",
  ...extra,
});
const importar = async (filas: Fila[], extra: Record<string, unknown> = {}) => {
  const r = await importarCompras(enviar("POST", "/compras/importar", { modo: "aplicar", carga_inicial: false, filas, archivo_nombre: "planilla.xlsx", ...extra }));
  const rep = (await leer<ReporteImportacionComprasApi>(r)).data;
  expect(r.status, JSON.stringify(rep)).toBe(200);
  return rep;
};

describe("R-19 · importador de la E1", () => {
  it("una compra nueva se crea sin partes y el reporte la lista en sin_forma_de_pago (en negociación)", async () => {
    entrarComo("c1");
    const rep = await importar([fila("Taller Lima Centro", "TL-1", "1", "100")]);
    expect(rep.sin_forma_de_pago).toEqual([{ compra_id: compraPorNumero("C-000201").id, numero: "C-000201", proveedor: "Taller Lima Centro", referencia: "TL-1", etapa: "negociacion" }]);
    expect(tablaDe("compra_pagos")).toEqual([]);
  });

  it("una carga inicial hace lo mismo con las confirmadas (OC emitida)", async () => {
    const rep = await importar([fila("Proveedor Norte", "N-1", "1", "300"), fila("Feria Sur", "S-1", "1", "200")], { carga_inicial: true, motivo: "Carga inicial de prueba" });
    expect(rep.sin_forma_de_pago?.map((s) => [s.numero, s.proveedor, s.referencia, s.etapa])).toEqual([
      ["C-000201", "Proveedor Norte", "N-1", "oc_emitida"],
      ["C-000202", "Feria Sur", "S-1", "oc_emitida"],
    ]);
  });

  it("una compra existente con partes que recibe líneas nuevas no aparece en la lista; sin partes, sí", async () => {
    entrarComo("c1");
    await importar([fila("Taller Lima Centro", "TL-1", "1", "100"), fila("Proveedor Norte", "N-1", "1", "50")]);
    const conPartes = compraPorNumero("C-000201");
    tablaDe("compra_pagos").push({ id: "pago-1", compra_id: conPartes.id, tipo: "contado", fecha: "2026-12-15", monto: 100, nota: null, pagado_el: null, pagado_por_id: null, pagado_por_nombre: null, pagado_registrado_at: null, created_at: "2026-10-15T10:00:00Z", updated_at: "2026-10-15T10:00:00Z" });
    const rep = await importar([fila("Taller Lima Centro", "TL-1", "2", "40"), fila("Proveedor Norte", "N-1", "2", "60")]);
    expect(rep.aplicadas.map((a) => a.numero).sort()).toEqual(["C-000201", "C-000202"]);
    expect(rep.sin_forma_de_pago?.map((s) => s.numero)).toEqual(["C-000202"]);
  });

  it("previsualizar no lista nada (aún no hay compras creadas)", async () => {
    entrarComo("c1");
    const r = await importarCompras(enviar("POST", "/compras/importar", { modo: "previsualizar", carga_inicial: false, filas: [fila("Taller Lima Centro", "TL-1", "1", "100")], archivo_nombre: "planilla.xlsx" }));
    const rep = (await leer<ReporteImportacionComprasApi>(r)).data;
    expect(rep.sin_forma_de_pago ?? []).toEqual([]);
  });
});
