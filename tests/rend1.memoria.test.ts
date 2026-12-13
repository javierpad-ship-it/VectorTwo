import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { entradasCacheFilas, filasLigerasCacheadas } from "@/lib/proyeccion/cache-filas";
import type { ProyeccionDb } from "@/lib/proyeccion/consultas";
import { clienteFalso, estado as base, reiniciar, type Fila } from "./proyeccion.fake-db";

/**
 * REND 1 · P10 (memoria, §2.2): con 4 327 filas sintéticas (el tamaño de la viva de producción, ~6 MB de JSON con columnas ligeras), llenar
 * `cacheFilas` ocupa como mucho 25 MB de heap por entrada, y nunca guarda más de dos entradas. Se mide `heapUsed` antes y después (con `gc()` si el
 * proceso lo expone). Sintético.
 */

const N_FILAS = 4327;
const id = (prefijo: string, n: number) => `${prefijo}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const doce = (n: number) => Array.from({ length: 12 }, (_, i) => n * 10 + i);

function sembrarProyeccion(n: number): Pick<ProyeccionDb, "id" | "updated_at"> {
  const pid = id("e0000000", n);
  const filas: Fila[] = [];
  const anios: Fila[] = [];
  for (let i = 0; i < N_FILAS; i++) {
    const fid = id(`f${n}000000`, i);
    filas.push({
      id: fid,
      proyeccion_id: pid,
      clave: `GML-${String(i).padStart(5, "0")}|AM-${i % 17}|${i % 9 === 0 ? `T-${i % 23}` : "base"}`,
      tienda_id: i % 9 === 0 ? id("50000000", i % 23) : null,
      gml_id: id("30000000", i % 400),
      equivalencia_id: i % 3 === 0 ? id("43000000", i) : null,
      agrupacion_marca_id: id("40000000", i % 17),
      nivel_proyectado: i % 5 === 0 ? "GMLE" : "GML",
      agrupacion_estacionalidad_id: id("41000000", i % 4),
      temporada: ["invierno", "verano", "todo_el_ano"][i % 3],
      avisos: i % 4 === 0 ? ["revision_cola_larga"] : [],
      activo: true,
    });
    for (const anio of [2026, 2027]) {
      anios.push({
        id: id(`a${n}${anio}000`, i),
        fila_id: fid,
        anio,
        bloque: "mismas",
        subbloque: null,
        vendido: 100 + i,
        propuesto: 120 + i,
        metodo: "curva",
        decidido: i % 2 === 0 ? 118 + i : null,
        origen: i % 2 === 0 ? "manual" : null,
        propuesta_al_decidir: i % 2 === 0 ? 120 + i : null,
        crecimiento_pct: 5,
        base_siguiente: 110 + i,
        base_normalizada: 108 + i,
        meses: doce(i),
        origen_meses: "curva",
        avisos: [],
        activo: true,
        decision_ia_fila_id: null,
        decision_lote_id: null,
        updated_at: "2026-12-01T15:00:00.000Z",
      });
    }
  }
  base.tablas.proyecciones = [...(base.tablas.proyecciones ?? []), { id: pid, updated_at: "2026-12-01T15:00:00.000Z", foto_motivo: null }];
  base.tablas.proyeccion_filas = [...(base.tablas.proyeccion_filas ?? []), ...filas];
  base.tablas.proyeccion_fila_anios = [...(base.tablas.proyeccion_fila_anios ?? []), ...anios];
  base.tablas.proyeccion_revision = [...(base.tablas.proyeccion_revision ?? []), { proyeccion_id: pid, revision: 1, cambiada_at: "2026-12-01T15:00:00.000Z" }];
  return { id: pid, updated_at: "2026-12-01T15:00:00.000Z" };
}

const recolectar = () => (globalThis as { gc?: () => void }).gc?.();
const heap = () => {
  recolectar();
  return process.memoryUsage().heapUsed;
};

beforeEach(() => {
  reiniciar();
});

describe("P10 · memoria de `cacheFilas`", () => {
  it("dos entradas de 4 327 filas: ≤ 25 MB de heap cada una, y la tercera desplaza a la más vieja", async () => {
    const p1 = sembrarProyeccion(1);
    const p2 = sembrarProyeccion(2);
    const p3 = sembrarProyeccion(3);
    const d = clienteFalso() as unknown as Parameters<typeof filasLigerasCacheadas>[0];
    // El registro de consultas de la base falsa se vacía antes de cada medida para que no cuente.
    base.registro = [];
    const antes = heap();
    const a = await filasLigerasCacheadas(d, p1);
    const b = await filasLigerasCacheadas(d, p2);
    base.registro = [];
    const despues = heap();
    expect(a.data?.length).toBe(N_FILAS);
    expect(b.data?.length).toBe(N_FILAS);
    expect(entradasCacheFilas()).toBe(2);
    const porEntradaMb = (despues - antes) / 2 / 1024 / 1024;
    expect(porEntradaMb).toBeLessThanOrEqual(25);
    await filasLigerasCacheadas(d, p3);
    expect(entradasCacheFilas()).toBe(2);
  }, 120_000);
});
