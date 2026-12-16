import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDS, bd, clienteFalso, comoRol, fixtureBase, reiniciar, type Fila } from "./precios-objetivo.fake-db";

// SEG 1 (D-08): los guards REALES leen `headers()` para el chequeo de origen; fuera de una petición de Next se simula vacío (sin
// `Sec-Fetch-Site` ni `Origin`, que pasa). El rechazo por origen lo prueba tests/seg1.guard-origen.test.ts.
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

vi.mock("@/lib/supabase/server", async () => {
  const { servidorFalso } = await import("./precios-objetivo.fake-db");
  return { supabaseServer: async () => servidorFalso() };
});
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso: c } = await import("./precios-objetivo.fake-db");
  return { supabaseAdmin: () => c() };
});

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { GET as leerTabla } from "@/app/api/precios-objetivo/route";
import { hastaPorDefecto } from "@/lib/curvas/anios";
import { planHorizonte } from "@/lib/flujo/filas";
import { paresDelPlan } from "@/lib/precios-objetivo/consultas";
import { proyeccionDeCompras } from "@/lib/proyeccion/viva";
import type { TablaPreciosObjetivoApi } from "@/lib/precios-objetivo/tipos-api";

/**
 * I3 / R13 · «Del plan»: la MISMA cerrada y el MISMO horizonte que Flujo (`flujo_huella_base` → `hastaPorDefecto` → `planHorizonte` →
 * `proyeccionDeCompras(plan.anio)`, el resolutor de `leerCerradaParaFlujo` desde 07k), y unidades > 0 en algún mes del horizonte.
 */

const db = () => clienteFalso() as unknown as SupabaseClient<Database>;
const doce = (pos: Record<number, number>): number[] => Array.from({ length: 12 }, (_, i) => pos[i + 1] ?? 0);
const par = (g: string, a: string) => `${g}|${a}`;

let nFila = 0;
function fila(t: Record<string, Fila[]>, o: { proyeccion: string; gml: string; agr: string; activo?: boolean; tienda?: string | null; anios: { anio: number; meses: number[] | null; activo?: boolean }[] }) {
  const id = `00000000-0000-4000-8000-${String(700000 + nFila++).padStart(12, "0")}`;
  t.proyeccion_filas.push({ id, proyeccion_id: o.proyeccion, gml_id: o.gml, agrupacion_marca_id: o.agr, tienda_id: o.tienda ?? null, equivalencia_id: null, activo: o.activo ?? true });
  for (const a of o.anios) {
    t.proyeccion_fila_anios.push({ id: `${id}#${a.anio}`, fila_id: id, anio: a.anio, meses: a.meses, activo: a.activo ?? true });
  }
}

/** Dos cerradas (2025 y 2026), un borrador 2026 y filas que prueban cada borde. */
function escenario(): Record<string, Fila[]> {
  const t = fixtureBase();
  t.proyecciones = [
    { id: IDS.cerrada2026, anio_en_curso: 2026, estado: "cerrada" },
    { id: IDS.cerrada2025, anio_en_curso: 2025, estado: "cerrada" },
    { id: "00000000-0000-4000-8000-000000000603", anio_en_curso: 2027, estado: "en_trabajo" },
  ];
  const c26 = IDS.cerrada2026;
  // DENIM × RECONOCIDO: unidades en diciembre 2026 (dentro del horizonte en_curso).
  fila(t, { proyeccion: c26, gml: IDS.gmlDenim, agr: IDS.reconocido, anios: [{ anio: 2026, meses: doce({ 12: 5 }) }] });
  // DENIM × ULTRA LOW: marzo 2026 (antes del horizonte), 2027 sin curva y 2028 (año que no se lee): fuera.
  fila(t, { proyeccion: c26, gml: IDS.gmlDenim, agr: IDS.ultraLow, anios: [{ anio: 2026, meses: doce({ 3: 40 }) }, { anio: 2027, meses: null }, { anio: 2028, meses: doce({ 1: 9 }) }] });
  // BLUSAS × ULTRA LOW: solo una fila de tienda con mayo 2027.
  fila(t, { proyeccion: c26, gml: IDS.gmlBlusas, agr: IDS.ultraLow, tienda: "00000000-0000-4000-8000-000000000999", anios: [{ anio: 2027, meses: doce({ 5: 2 }) }] });
  // BLUSAS × RECONOCIDO: una fila inactiva y un registro inactivo con unidades; una fila con +3 y otra con −3 el mismo mes (suma 0): fuera.
  fila(t, { proyeccion: c26, gml: IDS.gmlBlusas, agr: IDS.reconocido, activo: false, anios: [{ anio: 2027, meses: doce({ 1: 50 }) }] });
  fila(t, { proyeccion: c26, gml: IDS.gmlBlusas, agr: IDS.reconocido, anios: [{ anio: 2027, meses: doce({ 2: 50 }), activo: false }, { anio: 2026, meses: doce({ 12: 3 }) }] });
  fila(t, { proyeccion: c26, gml: IDS.gmlBlusas, agr: IDS.reconocido, anios: [{ anio: 2026, meses: doce({ 12: -3 }) }] });
  // POLOS × RECONOCIDO (no vigente): en el plan aunque no salga en la tabla.
  fila(t, { proyeccion: c26, gml: IDS.gmlPolos, agr: IDS.reconocido, anios: [{ anio: 2027, meses: doce({ 2: 1 }) }] });
  // La cerrada 2025 (no es la que usa Flujo en diciembre 2026) tiene BLUSAS × RECONOCIDO en diciembre 2026: no cuenta.
  fila(t, { proyeccion: IDS.cerrada2025, gml: IDS.gmlBlusas, agr: IDS.reconocido, anios: [{ anio: 2026, meses: doce({ 12: 99 }) }] });
  return t;
}

const huella = (periodos: string[], cerradas: { id: string; anio_en_curso: number }[]) => ({
  cargas: periodos.map((p, i) => ({ periodo: p, carga_id: `c${i}`, publicada_at: "2026-12-01T00:00:00Z" })),
  cerradas: cerradas.map((c) => ({ ...c, updated_at: "2026-12-01T00:00:00Z" })),
});

beforeEach(() => {
  nFila = 0;
  reiniciar(escenario());
});

describe("paresDelPlan: misma cerrada y horizonte que Flujo", () => {
  it("diciembre 2026 (en_curso): cerrada 2026, horizonte 2026-12 a 2027-12; solo los pares con unidades > 0 en el horizonte", async () => {
    const periodos = ["2026-10", "2026-11", "2026-12"];
    const cerradas = [
      { id: IDS.cerrada2026, anio_en_curso: 2026 },
      { id: IDS.cerrada2025, anio_en_curso: 2025 },
    ];
    bd.huella = huella(periodos, cerradas);
    const r = await paresDelPlan(db(), "2026-12-07");
    expect(r.respuesta).toBeNull();

    // Lo mismo que calcula Flujo con esa huella y ese día.
    const kPrima = hastaPorDefecto(periodos, "2026-12-07") as string;
    const flujo = planHorizonte(kPrima, cerradas.map((c) => c.anio_en_curso));
    const cerradaFlujo = await proyeccionDeCompras(db(), flujo?.anio ?? 0);
    expect(kPrima).toBe("2026-11");
    expect(r.data?.plan).toEqual({ proyeccion_id: cerradaFlujo.data?.proyeccion.id, anio: 2026, horizonte: flujo?.horizonte });
    expect(r.data?.plan).toEqual({ proyeccion_id: IDS.cerrada2026, anio: 2026, horizonte: { desde: "2026-12", hasta: "2027-12" } });
    expect([...(r.data?.pares ?? [])].sort()).toEqual(
      [par(IDS.gmlDenim, IDS.reconocido), par(IDS.gmlBlusas, IDS.ultraLow), par(IDS.gmlPolos, IDS.reconocido)].sort()
    );
    // Solo se leyeron los años del horizonte y las filas de la cerrada 2026, paginadas.
    expect(bd.paginas.filter((p) => p.tabla === "proyeccion_filas").map((p) => [p.desde, p.hasta])).toEqual([[0, 999]]);
    expect(bd.rpcs.map((x) => x.nombre)).toEqual(["flujo_huella_base"]);
  });

  it("enero 2027 sin cerrada 2027 (siguiente): la cerrada 2026, horizonte corto 2027-01 a 2027-12, solo se lee 2027", async () => {
    bd.huella = huella(["2026-12"], [{ id: IDS.cerrada2026, anio_en_curso: 2026 }]);
    const r = await paresDelPlan(db(), "2027-01-20");
    expect(r.data?.plan).toEqual({ proyeccion_id: IDS.cerrada2026, anio: 2026, horizonte: { desde: "2027-01", hasta: "2027-12" } });
    expect([...(r.data?.pares ?? [])].sort()).toEqual([par(IDS.gmlBlusas, IDS.ultraLow), par(IDS.gmlPolos, IDS.reconocido)].sort());
  });

  it("sin mes publicado, sin cerrada o con la cerrada desaparecida: plan nulo y ningún par", async () => {
    for (const h of [
      null,
      huella([], [{ id: IDS.cerrada2026, anio_en_curso: 2026 }]),
      huella(["2026-11"], []),
      huella(["2026-11"], [{ id: IDS.cerrada2026, anio_en_curso: 2026 }]),
    ]) {
      bd.huella = h;
      if (h && h.cerradas.length > 0 && h.cargas.length > 0) bd.tablas.proyecciones = [];
      const r = await paresDelPlan(db(), "2026-12-07");
      expect(r.respuesta).toBeNull();
      expect(r.data).toEqual({ plan: null, pares: new Set() });
    }
  });

  it("R14 · más de 1 000 filas de la cerrada se leen todas (leerTodo por id)", async () => {
    const t = escenario();
    for (let i = 0; i < 1500; i++) {
      fila(t, { proyeccion: IDS.cerrada2026, gml: IDS.gmlDenim, agr: IDS.ultraLow, anios: [{ anio: 2027, meses: i === 1499 ? doce({ 4: 1 }) : doce({}) }] });
    }
    reiniciar(t);
    bd.huella = huella(["2026-11"], [{ id: IDS.cerrada2026, anio_en_curso: 2026 }]);
    const r = await paresDelPlan(db(), "2026-12-07");
    // La única fila con unidades es la última: solo se ve si se leyeron las dos páginas.
    expect(r.data?.pares.has(par(IDS.gmlDenim, IDS.ultraLow))).toBe(true);
    expect(bd.paginas.filter((p) => p.tabla === "proyeccion_filas").map((p) => [p.desde, p.devueltas])).toEqual([
      [0, 1000],
      [1000, 506],
    ]);
  });
});

describe("GET /api/precios-objetivo con plan", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T15:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("marca en_plan, informa el plan y cuenta «del plan sin definir»; nunca impide definir (R13)", async () => {
    bd.huella = huella(["2026-11"], [{ id: IDS.cerrada2026, anio_en_curso: 2026 }]);
    comoRol("comprador");
    const r = (await (await leerTabla()).json()) as { data: TablaPreciosObjetivoApi };
    expect(r.data.plan).toEqual({ proyeccion_id: IDS.cerrada2026, anio: 2026, horizonte: { desde: "2026-12", hasta: "2027-12" } });
    expect(r.data.filas.filter((f) => f.en_plan).map((f) => par(f.gml_id, f.agrupacion_marca_id)).sort()).toEqual(
      [par(IDS.gmlDenim, IDS.reconocido), par(IDS.gmlBlusas, IDS.ultraLow)].sort()
    );
    expect(r.data.totales).toMatchObject({ combinaciones: 4, en_plan_sin_definir: 2 });
  });

  it("si falla la lectura «del plan» (huella, proyeccionDeCompras o filas de la proyección), la tabla sale igual con plan nulo y lo registra en consola", async () => {
    const crudo = "relation secreta no existe";
    const casos: [string, () => void][] = [
      ["huella", () => (bd.falloRpc = (n) => (n === "flujo_huella_base" ? { code: "XX000", message: crudo, details: null, hint: null } : null))],
      ["proyeccionDeCompras", () => (bd.falloTabla = (t) => (t === "proyecciones" ? { code: "XX000", message: crudo, details: null, hint: null } : null))],
      ["filas de la cerrada", () => (bd.falloTabla = (t) => (t === "proyeccion_filas" ? { code: "XX000", message: crudo, details: null, hint: null } : null))],
      [
        "excepción",
        () =>
          (bd.respuestaRpc = (n) => {
            if (n === "flujo_huella_base") throw new Error(crudo);
            return undefined;
          }),
      ],
    ];
    for (const [nombre, preparar] of casos) {
      reiniciar(escenario());
      bd.huella = huella(["2026-11"], [{ id: IDS.cerrada2026, anio_en_curso: 2026 }]);
      preparar();
      comoRol("comprador");
      const consola = vi.spyOn(console, "error").mockImplementation(() => {});
      const res = await leerTabla();
      const texto = await res.text();
      expect(res.status, nombre).toBe(200);
      expect(texto, nombre).not.toContain(crudo);
      const r = JSON.parse(texto) as { data: TablaPreciosObjetivoApi };
      expect(r.data.plan, nombre).toBeNull();
      expect(r.data.filas.length, nombre).toBeGreaterThan(0);
      expect(r.data.filas.some((f) => f.en_plan), nombre).toBe(false);
      expect(r.data.totales, nombre).toMatchObject({ combinaciones: 4, en_plan_sin_definir: 0 });
      expect(consola, nombre).toHaveBeenCalled();
      consola.mockRestore();
    }
  });
});
