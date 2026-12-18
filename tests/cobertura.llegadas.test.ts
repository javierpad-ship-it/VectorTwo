import { describe, expect, it } from "vitest";
import { ESTADOS_COMPRA_POSIBLES } from "@/lib/flujo/tipos";
import { armarCobertura, ENLACE_POR_CERRAR, ENLACE_REGISTRO, esPosible, llegadasDeLamina, repartirEnteros } from "@/lib/cobertura/insumos";
import { ESTADOS_MESA } from "@/lib/mesa/servicio-stock";
import { cand, entrada, G, GEN, K, lamina, LAMINAS, MESES, STOCK } from "./cobertura.fixture";

/** M16 · ficha 16 §6.1: C-7 (llegadas por serie) y C-11 (cuadres y `vendido` en las tiendas del cierre, este último en `cobertura.servicio.test.ts`). */

describe("C-7 · llegadas por mes y por serie", () => {
  const ll = (c: Parameters<typeof llegadasDeLamina>[0]["candidatas"], r: Parameters<typeof llegadasDeLamina>[0]["recepciones"] = []) =>
    llegadasDeLamina({ meses: MESES, kPrima: K, gmlIds: new Set([G.A]), candidatas: c, recepciones: r });

  it("firme vencida de oct-26 ⇒ dic-26 y vencidas.firmes", () => {
    const x = ll([cand(G.A, "2026-10", 100)]);
    expect([x.serie.firmes[0], x.vencidas.firmes, x.serie.posibles[0]]).toEqual([100, 100, 0]);
  });
  it("borrador vencido (cualquier etapa previa a la OC) ⇒ dic-26 en la serie posible y vencidas.posibles", () => {
    const x = ll([cand(G.A, "2026-09", 80, "borrador")]);
    expect([x.serie.posibles[0], x.vencidas.posibles, x.serie.firmes[0]]).toEqual([80, 80, 0]);
  });
  it("recepción de dic-26 ⇒ firmes de dic-26; recepción ≤ k' (incluido el cierre de 08e) ⇒ nada", () => {
    const x = ll([], [
      { gml_id: G.A, periodo: "2026-12", unidades: 40 },
      { gml_id: G.A, periodo: "2026-11", unidades: 999 },
      { gml_id: G.A, periodo: "2026-10", unidades: 999 },
    ]);
    expect(x.serie.firmes[0]).toBe(40);
    expect(x.serie.firmes.reduce((s, v) => s + v, 0)).toBe(40);
  });
  it("entrega de ene-28 ⇒ fuera de la grilla; la de otro GML no entra", () => {
    const x = ll([cand(G.A, "2028-01", 70), cand(G.A, "2028-02", 30, "borrador"), cand(G.B, "2027-01", 500)]);
    expect(x.fuera).toEqual({ firmes: 70, posibles: 30 });
    expect(x.serie.firmes.every((v) => v === 0)).toBe(true);
  });
  it("cancelada nunca: el contexto de la mesa solo lee borrador, confirmada y recibida", () => {
    expect([...ESTADOS_MESA]).toEqual(["borrador", "confirmada", "recibida"]);
    expect(ESTADOS_MESA).not.toContain("cancelada");
  });
  it("la serie sale de estado_compra con ESTADOS_COMPRA_POSIBLES del Flujo, no del estado logístico", () => {
    for (const e of ["borrador", "confirmada", "recibida", "cancelada"] as const) expect(esPosible(e)).toBe(ESTADOS_COMPRA_POSIBLES.includes(e));
  });
  it("avisos por serie con su camino: con OC → «Por cerrar»; sin OC → mover la fecha esperada (Registro)", () => {
    const { api } = armarCobertura(entrada({ stock: { ...entrada().stock, candidatas: [cand(G.A, "2026-10", 100), cand(G.A, "2026-08", 60, "borrador")] } }));
    const f = api.avisos.find((a) => a.codigo === "vencidas_firmes_al_primer_mes");
    const p = api.avisos.find((a) => a.codigo === "vencidas_posibles_al_primer_mes");
    expect([f?.unidades, f?.enlace]).toEqual([100, ENLACE_POR_CERRAR]);
    expect([p?.unidades, p?.enlace]).toEqual([60, ENLACE_REGISTRO]);
    expect(f?.texto).toContain("ciérralas o reprográmalas");
    expect(p?.texto).toContain("mueve la fecha esperada");
    const a = api.lineas.find((l) => l.lamina_id === "a");
    expect(a?.llegadas_vencidas).toEqual({ firmes: 100, posibles: 60 });
  });
});

describe("08o · R-12: Inicio avisa una vez por unidad las posibles vencidas (embarque → «Por cerrar»; suelta → Registro)", () => {
  it("100 u asignadas a 261101 y 50 sueltas: el aviso de embarques dice 100 con ENLACE_POR_CERRAR, el de Registro 50; suman llegadas_vencidas.posibles", () => {
    const enEmbarque = { ...cand(G.A, "2026-10", 100, "borrador"), en_embarque: 100 };
    const suelta = cand(G.A, "2026-09", 50, "borrador");
    const { api } = armarCobertura(entrada({ stock: { ...entrada().stock, candidatas: [enEmbarque, suelta] } }));
    const e = api.avisos.find((a) => a.codigo === "vencidas_posibles_en_embarques");
    const r = api.avisos.find((a) => a.codigo === "vencidas_posibles_al_primer_mes");
    expect([e?.unidades, e?.enlace]).toEqual([100, ENLACE_POR_CERRAR]);
    expect(e?.texto).toBe("100 u de compras sin OC emitida en embarques tenían que llegar en meses ya cerrados: reprográmalas en Por cerrar.");
    expect([r?.unidades, r?.enlace]).toEqual([50, ENLACE_REGISTRO]);
    const a = api.lineas.find((l) => l.lamina_id === "a");
    expect(a?.llegadas_vencidas.posibles).toBe(150);
    expect((e?.unidades ?? 0) + (r?.unidades ?? 0)).toBe(a?.llegadas_vencidas.posibles);
  });

  it("todo en embarques: sin aviso de Registro; `en_embarque` nunca pasa del pendiente; una firme con en_embarque no cuenta aquí", () => {
    const { api } = armarCobertura(entrada({ stock: { ...entrada().stock, candidatas: [{ ...cand(G.A, "2026-10", 80, "borrador"), en_embarque: 500 }, { ...cand(G.A, "2026-10", 30), en_embarque: 30 }] } }));
    expect(api.avisos.find((a) => a.codigo === "vencidas_posibles_al_primer_mes")).toBeUndefined();
    expect(api.avisos.find((a) => a.codigo === "vencidas_posibles_en_embarques")?.unidades).toBe(80);
    expect(api.avisos.find((a) => a.codigo === "vencidas_firmes_al_primer_mes")?.unidades).toBe(30);
  });

  it("una posible NO vencida asignada a un embarque no avisa", () => {
    const { api } = armarCobertura(entrada({ stock: { ...entrada().stock, candidatas: [{ ...cand(G.A, "2027-01", 80, "borrador"), en_embarque: 80 }] } }));
    expect(api.avisos.some((a) => a.codigo === "vencidas_posibles_en_embarques" || a.codigo === "vencidas_posibles_al_primer_mes")).toBe(false);
  });
});

describe("QA 08o · H4: los dos avisos de posibles vencidas, en enteros, suman exactamente el total (resto mayor)", () => {
  it("repartirEnteros: enteros que suman Math.round(total); el sobrante a la de mayor decimal", () => {
    expect(repartirEnteros(100, 50.5)).toEqual([51, 49]);
    expect(repartirEnteros(100, 49.5)).toEqual([50, 50]);
    expect(repartirEnteros(100, 33.3)).toEqual([33, 67]);
    expect(repartirEnteros(100, 33.7)).toEqual([34, 66]);
    expect(repartirEnteros(100, 100)).toEqual([100, 0]);
    expect(repartirEnteros(100, 0)).toEqual([0, 100]);
    expect(repartirEnteros(100, 250)).toEqual([100, 0]);
    expect(repartirEnteros(0.4, 0.4)).toEqual([0, 0]);
    for (const [t, p] of [[100, 50.5], [7, 2.5], [101, 50.49], [3, 1.5], [10.6, 4.3], [1234, 617.5]] as const) {
      const [a, b] = repartirEnteros(t, p);
      expect(Number.isInteger(a) && Number.isInteger(b)).toBe(true);
      expect(a + b).toBe(Math.round(t));
    }
  });

  it("`en_embarque` con decimales (50,5 de 100): avisos de 51 y 49, que suman 100 (antes 51 + 50 = 101)", () => {
    const { api } = armarCobertura(entrada({ stock: { ...entrada().stock, candidatas: [{ ...cand(G.A, "2026-10", 100, "borrador"), en_embarque: 50.5 }] } }));
    const e = api.avisos.find((a) => a.codigo === "vencidas_posibles_en_embarques");
    const r = api.avisos.find((a) => a.codigo === "vencidas_posibles_al_primer_mes");
    expect([e?.unidades, r?.unidades]).toEqual([51, 49]);
    expect(e?.texto.startsWith("51 u ")).toBe(true);
    expect(r?.texto.startsWith("49 u ")).toBe(true);
    expect((e?.unidades ?? 0) + (r?.unidades ?? 0)).toBe(api.lineas.find((l) => l.lamina_id === "a")?.llegadas_vencidas.posibles);
  });

  it("varias candidatas con decimales (3,5 en embarque y 6,5 sueltas de 10): 4 y 6, no 4 + 7 = 11", () => {
    const candidatas = [
      { ...cand(G.A, "2026-10", 7, "borrador"), en_embarque: 2.5 },
      { ...cand(G.A, "2026-09", 3, "borrador"), en_embarque: 1 },
    ];
    const { api } = armarCobertura(entrada({ stock: { ...entrada().stock, candidatas } }));
    const e = api.avisos.find((a) => a.codigo === "vencidas_posibles_en_embarques")?.unidades ?? 0;
    const r = api.avisos.find((a) => a.codigo === "vencidas_posibles_al_primer_mes")?.unidades ?? 0;
    expect(Number.isInteger(e) && Number.isInteger(r)).toBe(true);
    expect([e, r]).toEqual([4, 6]);
  });
});

describe("C-11 · cuadres de stock y de llegadas, por serie", () => {
  it("Σ stock_ini + stock sin lámina (incluido OTROS) + sin_clave = stock del contexto; llegadas de la grilla + sin lámina + fuera = pendiente + recepciones > k'", () => {
    const otros = lamina({ id: "otros", titulo: "Otros", genero_id: GEN.OTROS, gml: [G.OTROS], estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 0 } });
    const candidatas = [
      cand(G.A, "2026-10", 100),
      cand(G.A, "2026-12", 200),
      cand(G.A, "2027-03", 2000),
      cand(G.D, "2027-02", 50, "borrador"),
      cand(G.D, "2028-04", 25, "borrador"),
      cand(G.OTROS, "2027-01", 30),
      cand(G.SUELTO, "2026-07", 12, "borrador"),
      cand(G.SUELTO, "2029-01", 9),
    ];
    const recepciones = [
      { gml_id: G.A, periodo: "2026-12", unidades: 15 },
      { gml_id: G.A, periodo: "2026-11", unidades: 500 },
      { gml_id: G.SUELTO, periodo: "2027-02", unidades: 7 },
    ];
    const e = entrada({
      laminas: [...Object.values(LAMINAS), otros],
      stock: { porGml: STOCK, candidatas, recepciones, sinReparto: { lineas: 1, unidades: 40 }, sinClave: { lineas: 1, unidades: 15, stock: 33 } },
    });
    const { api, cuadres } = armarCobertura(e);
    expect(cuadres.stock.cuadra).toBe(true);
    expect(cuadres.stock.total).toBe([...STOCK.values()].reduce((s, x) => s + x, 0) + 33);
    expect(cuadres.stock.sin_lamina).toBe((STOCK.get(G.OTROS) ?? 0) + (STOCK.get(G.SUELTO) ?? 0));
    expect(cuadres.llegadas.firmes).toMatchObject({ cuadra: true, total: 100 + 200 + 2000 + 30 + 9 + 15 + 7, fuera: 9 });
    expect(cuadres.llegadas.posibles).toMatchObject({ cuadra: true, total: 50 + 25 + 12, fuera: 25 });
    const codigos = api.avisos.map((a) => a.codigo);
    expect(codigos).toEqual(expect.arrayContaining(["stock_sin_lamina", "llegadas_sin_lamina", "sin_reparto", "sin_clave", "llegadas_fuera"]));
    const sl = api.avisos.find((a) => a.codigo === "llegadas_sin_lamina");
    expect(sl?.unidades).toBe(30 + 12 + 7);
    expect(sl?.por_mes?.[0]).toBe(12);
    expect(api.lineas.some((l) => l.lamina_id === "otros")).toBe(false);
  });
});
