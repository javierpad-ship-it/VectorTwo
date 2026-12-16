import { beforeEach, describe, expect, it, vi } from "vitest";
import { entradaFJ, flujoSintetico } from "./fixtures/necesidades";
import { AGR_M8, EQ, NODO_M8 } from "./flujo.soporte";
import { LIN } from "./intercompany.fixture";
import type { FlujoCalculado } from "@/lib/flujo/servicio";

/**
 * Ficha 08l, §4.6: el detalle de llegadas de una GMLam de Necesidades se pide a `/api/flujo/llegadas` con `grupo=linea:<gml_id>` y la
 * agrupación. Con un GMLE, las filas del Flujo son una por equivalencia y todas comparten `gml_id`: la lectura tiene que traer las llegadas de
 * TODAS sus equivalencias, y no las de otra agrupación ni las de otro GML. Con el `FlujoCalculado` sintético de F-J (sin red).
 */

const m = vi.hoisted(() => ({ obtenerFlujo: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/flujo/servicio", async (original) => ({ ...(await original<typeof import("@/lib/flujo/servicio")>()), obtenerFlujo: m.obtenerFlujo }));
vi.mock("@/lib/flujo/consultas", async (original) => ({
  ...(await original<typeof import("@/lib/flujo/consultas")>()),
  leerMarcaAgrupadores: async () => ({ data: "marca-sintetica", error: null }),
  leerAgrupadoresParaLlegadas: async () => ({ data: { embarques: [], paquetes: [], asignaciones: [] }, error: null }),
}));

import { leerLlegadas } from "@/lib/flujo/servicio-llegadas";
import { llegadasQuerySchema } from "@/lib/flujo/esquemas";
import type { Db } from "@/lib/proyeccion/servicio-base";

let flujo: FlujoCalculado;
const d = {} as Db;
const PLANNER = { id: "00000000-0000-4000-8000-00000000f0a2", rol: "planner" as const };
const HOY = "2026-10-15";

beforeEach(() => {
  flujo = flujoSintetico(entradaFJ());
  m.obtenerFlujo.mockReset().mockImplementation(async () => ({ data: flujo, respuesta: null }));
});

describe("llegadas de una GMLam con equivalencias (grupo=linea:<gml_id>)", () => {
  it("trae las llegadas de todas las equivalencias del GMLE", async () => {
    const q = llegadasQuerySchema.parse({ grupo: `linea:${NODO_M8.camisa}`, agrupacion_marca_id: AGR_M8.reconocido });
    const r = await leerLlegadas(d, PLANNER, q, HOY);
    expect(r.respuesta).toBeNull();
    const llegadas = r.data?.llegadas ?? [];
    expect(new Set(llegadas.map((l) => l.equivalencia_id))).toEqual(new Set([EQ.larga, EQ.corta]));
    expect(llegadas.every((l) => l.gml_id === NODO_M8.camisa)).toBe(true);
    expect(r.data?.filas_incluidas).toBe(2);
    expect(r.data?.cuadre.cuadra).toBe(true);
  });

  it("no trae las de otro GML de la misma agrupación", async () => {
    const q = llegadasQuerySchema.parse({ grupo: `linea:${NODO_M8.urbano}`, agrupacion_marca_id: AGR_M8.reconocido });
    const r = await leerLlegadas(d, PLANNER, q, HOY);
    const llegadas = r.data?.llegadas ?? [];
    expect(llegadas.length).toBeGreaterThan(0);
    expect(llegadas.every((l) => l.gml_id === NODO_M8.urbano && l.equivalencia_id === null)).toBe(true);
  });

  it("con otra agrupación, el mismo GMLE no trae nada", async () => {
    const q = llegadasQuerySchema.parse({ grupo: `linea:${NODO_M8.camisa}`, agrupacion_marca_id: AGR_M8.premium });
    const r = await leerLlegadas(d, PLANNER, q, HOY);
    expect(r.data?.filas_incluidas).toBe(0);
    expect(r.data?.llegadas).toEqual([]);
  });

  it("linea:<linea_id> (no un gml_id) sigue filtrando por línea", async () => {
    const q = llegadasQuerySchema.parse({ grupo: `linea:${LIN.camisa}`, agrupacion_marca_id: AGR_M8.reconocido });
    const r = await leerLlegadas(d, PLANNER, q, HOY);
    expect(new Set((r.data?.llegadas ?? []).map((l) => l.equivalencia_id))).toEqual(new Set([EQ.larga, EQ.corta]));
  });
});
