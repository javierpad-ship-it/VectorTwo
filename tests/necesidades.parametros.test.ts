import { describe, expect, it } from "vitest";
import { planHorizonte, sumarMes } from "@/lib/flujo/filas";
import { ajustarVentana, indicesDeVentana, resolverVentana, SEMILLA_PREDETERMINADOS, ventanaDeOffsets } from "@/lib/necesidades/parametros";
import { mesesEntre } from "@/lib/flujo/filas";
import type { PredeterminadosApi } from "@/lib/necesidades/tipos-api";
import { temporadaPredeterminada } from "@/lib/necesidades/vista";

/**
 * Ficha 08l, R24 y §3.2 (`src/lib/necesidades/parametros.ts`). P-1: con la semilla (1, 7 y 2), en diciembre la ventana es ene–jul del año
 * siguiente con primer mes febrero; en enero, feb–ago con marzo; con `k'` atrasado dos meses, igual. Años sintéticos.
 */

const horizonteDe = (kPrima: string, aniosEnCurso: number[]) => {
  const plan = planHorizonte(kPrima, aniosEnCurso);
  if (!plan) throw new Error("sin plan");
  return plan.horizonte;
};

describe("P-1 · R24: offsets → meses y ajuste al horizonte", () => {
  it("diciembre: k′ = noviembre, H = diciembre del año siguiente (13 meses); ventana ene–jul y primer mes febrero", () => {
    const h = horizonteDe("2030-11", [2030]);
    expect(mesesEntre(h.desde, h.hasta).length).toBe(13);
    const r = resolverVentana(null, "2030-12", SEMILLA_PREDETERMINADOS, h);
    expect(r.ventana).toEqual({ desde: "2031-01", hasta: "2031-07", primer_mes: "2031-02" });
    expect(r.ajustada).toBe(false);
    expect(r.predeterminada).toBe(false);
  });
  it("enero con diciembre sin cerrar (k′ = noviembre): la primera columna es diciembre; ventana feb–ago con marzo", () => {
    const h = horizonteDe("2030-11", [2030]);
    expect(h.desde).toBe("2030-12");
    const r = resolverVentana(null, "2031-01", SEMILLA_PREDETERMINADOS, h);
    expect(r.ventana).toEqual({ desde: "2031-02", hasta: "2031-08", primer_mes: "2031-03" });
    expect(indicesDeVentana(r.ventana, mesesEntre(h.desde, h.hasta))).toEqual({ iDesde: 2, iHasta: 8, iPrimer: 3 });
  });
  it("k′ atrasado dos meses (enero con k′ = octubre): la ventana no cambia, los índices sí", () => {
    const h = horizonteDe("2030-10", [2030]);
    const r = resolverVentana(null, "2031-01", SEMILLA_PREDETERMINADOS, h);
    expect(r.ventana).toEqual({ desde: "2031-02", hasta: "2031-08", primer_mes: "2031-03" });
    expect(indicesDeVentana(r.ventana, mesesEntre(h.desde, h.hasta))).toEqual({ iDesde: 3, iHasta: 9, iPrimer: 4 });
  });
  it("ventanaDeOffsets cuenta desde el mes actual", () => {
    expect(ventanaDeOffsets("2030-06", { desde_offset: 0, hasta_offset: 23, lead_meses: 5 })).toEqual({ desde: "2030-06", hasta: sumarMes("2030-06", 23), primer_mes: "2030-11" });
  });
});

describe("§3.2: ventana fuera del horizonte", () => {
  const h = { desde: "2030-12", hasta: "2031-12" };
  it("se recorta al horizonte y lo dice", () => {
    const a = ajustarVentana({ desde: "2030-10", hasta: "2032-03", primer_mes: "2030-11" }, h);
    expect(a.ventana).toEqual({ desde: "2030-12", hasta: "2031-12", primer_mes: "2030-12" });
    expect(a.ajustada).toBe(true);
  });
  it("el primer mes queda dentro de [k′+1, hasta]", () => {
    expect(ajustarVentana({ desde: "2031-01", hasta: "2031-03", primer_mes: "2031-06" }, h).ventana?.primer_mes).toBe("2031-03");
  });
  it("una URL vieja que queda vacía usa los predeterminados ajustados, con aviso", () => {
    const r = resolverVentana({ desde: "2029-01", hasta: "2029-06", primer_mes: "2029-02" }, "2030-12", SEMILLA_PREDETERMINADOS, h);
    expect(r.ventana).toEqual({ desde: "2031-01", hasta: "2031-07", primer_mes: "2031-02" });
    expect(r.predeterminada).toBe(true);
    expect(r.ajustada).toBe(true);
  });
  it("si hasta los predeterminados quedan fuera, todo el horizonte", () => {
    const r = resolverVentana(null, "2035-01", SEMILLA_PREDETERMINADOS, h);
    expect(r.ventana).toEqual({ desde: "2030-12", hasta: "2031-12", primer_mes: "2030-12" });
    expect(r.ajustada).toBe(true);
  });
  it("una ventana dentro del horizonte no cambia", () => {
    const v = { desde: "2031-03", hasta: "2031-05", primer_mes: "2031-01" };
    expect(resolverVentana(v, "2030-12", SEMILLA_PREDETERMINADOS, h)).toEqual({ ventana: v, ajustada: false, predeterminada: false });
  });
});

describe("P-2 · R42: los predeterminados suman los fines de temporada y el IMI objetivo fuera de temporada (08l2)", () => {
  it("la semilla trae fin de verano en abril, de invierno en septiembre y objetivo fuera de temporada 5.0 (los default de la 0063)", () => {
    expect(SEMILLA_PREDETERMINADOS).toMatchObject({ fin_verano: 4, fin_invierno: 9, objetivo_fuera: 5 });
  });

  it("la vista los toma de la versión vigente y, si una respuesta vieja no los trae, de la semilla", () => {
    const vigente = { version: 3, ...SEMILLA_PREDETERMINADOS, fin_verano: 3, objetivo_fuera: 4.5, created_at: "2026-12-01T00:00:00.000Z" };
    expect(temporadaPredeterminada({ predeterminados: vigente })).toEqual({ fin_verano: 3, fin_invierno: 9, objetivo_fuera: 4.5 });
    const vieja = { version: 1, objetivo: 6, reposicion: 3, desde_offset: 1, hasta_offset: 7, lead_meses: 2, base_venta: "decidido_o_propuesto", created_at: "2026-11-01T00:00:00.000Z" };
    expect(temporadaPredeterminada({ predeterminados: vieja as unknown as PredeterminadosApi })).toEqual({ fin_verano: 4, fin_invierno: 9, objetivo_fuera: 5 });
  });
});
