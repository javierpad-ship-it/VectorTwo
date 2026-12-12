import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ErrorApi } from "@/lib/api-client";
import { mensajeError } from "@/lib/formato";
import { CODIGO_PLAZO_AGOTADO, conPlazo } from "../src/app/(app)/planificacion/proyeccion/use-proyeccion";
import { calcularLinea, indicador, indicadorPorAgrupacion, partesDeLineas } from "@/lib/cobertura/calculo";
import { celdaImi, hojaCobertura, hojaIndicador, hojaParametros, hojaPorAgrupacion, hojasCobertura, nombreArchivoCobertura } from "@/lib/cobertura/excel";
import { armarCobertura } from "@/lib/cobertura/insumos";
import { AG, conCompradores, entradaAg, GML, MAESTRO_AG, OPCIONES_GHJ, plano } from "./cobertura.agrupacion.fixture";
import { GEN, lamina, MUNDO } from "./cobertura.fixture";
import { hojasLibroMesa, PLAZO_COBERTURA_EXCEL_MS, TEXTO_COBERTURA_SIN_TIEMPO } from "../src/app/(app)/planificacion/mesa/descarga-excel";
import { apiPantalla, POSIBLES_A, sinCifrasPlan } from "./cobertura.pantalla.fixture";
import { exportar } from "./mesa.stock.pantalla.fixture";

/**
 * M16 · T2 (ficha 16 §4.6, C-14): el Excel de la cobertura de líneas, armado en el navegador con la misma función de cálculo. Hojas `cobertura`
 * (todas las líneas, sin el tope «99+»), `indicador` y `parametros`; y la hoja `cobertura` dentro del libro de la Mesa (pregunta 8).
 */

const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const FIRMES_Y_POSIBLES = { incluirPosibles: true };
/** Una lámina con pesos irregulares por agrupación (la venta de sus partes no es entera): para la tolerancia de A-10. */
const LAMINA_IRREGULAR = lamina({ id: "irr", titulo: "Irregular", genero_id: GEN.H, gml: [GML.L1], mundo_id: MUNDO.CASUAL, estado: "pendiente", aprobacion: null, claudio: { cierre: 0, siguiente: 7777 } });
const STOCK_IRREGULAR = { [GML.L1]: { [AG.A1]: 321, [AG.A2]: 17 } };
const Y1_IRREGULAR = { [GML.L1]: { [AG.A1]: [7, 3, 11, 13, 2, 5, 17, 19, 23, 1, 29, 31], [AG.A2]: plano(3.7) } };

describe("hoja `cobertura` (C-14)", () => {
  const api = apiPantalla();
  const h = hojaCobertura(api, FIRMES_Y_POSIBLES);
  const cab = h[0];
  const fila = (titulo: string) => {
    const f = h.find((x) => x[3] === titulo);
    if (!f) throw new Error(`falta ${titulo}`);
    return f;
  };
  const col = (nombre: string) => cab.indexOf(nombre);

  it("cabecera: Género · Subgénero · Mundo · Línea · Stock · Llega · Venta Mesa · IMI por mes", () => {
    expect(cab.slice(0, 7)).toEqual(["Género", "Subgénero", "Mundo", "Línea", "Stock cierre nov-26", "Llega dic-26 a dic-27", "Venta Mesa dic-26 a dic-27"]);
    expect(cab.slice(7)).toEqual(["dic-26", "ene-27", "feb-27", "mar-27", "abr-27", "may-27", "jun-27", "jul-27", "ago-27", "sep-27", "oct-27", "nov-27", "dic-27"].map((m) => `IMI ${m}`));
  });

  it("una fila por línea, todas (los filtros de pantalla no recortan)", () => {
    expect(h).toHaveLength(api.lineas.length + 1);
  });

  it("E da 99 (número, no «99+»), B «sin venta», C vacío; Subgénero solo en Infantil", () => {
    expect(fila("Faldas")[col("IMI dic-26")]).toBe(99);
    expect(fila("Casacas")[col("IMI dic-26")]).toBe("sin venta");
    expect(fila("Blusas")[col("IMI dic-26")]).toBeNull();
    expect(fila("Niñas urbano").slice(0, 3)).toEqual(["Infantil", "NIÑAS", "URBANO"]);
    for (const t of ["Polos", "Shorts", "Casacas", "Faldas", "Blusas"]) expect(fila(t)[1], t).toBeNull();
  });

  it("A: stock 1 000, llega 2 300 firmes + las sin OC según el interruptor, venta 6 400, dic-26 1,8", () => {
    const a = fila("Polos");
    expect(a[col("Stock cierre nov-26")]).toBe(1000);
    expect(a[col("Llega dic-26 a dic-27")]).toBe(2300 + POSIBLES_A);
    expect(hojaCobertura(api, { incluirPosibles: false }).find((x) => x[3] === "Polos")![5]).toBe(2300);
    expect(a[col("Venta Mesa dic-26 a dic-27")]).toBe(6400);
    expect(a[col("IMI dic-26")]).toBe(1.8);
  });

  it("celdaImi: redondeado sin tope; «sin venta»; vacío", () => {
    expect(celdaImi(123.456)).toBe(123.5);
    expect(celdaImi("inf")).toBe("sin venta");
    expect(celdaImi(null)).toBeNull();
  });

  it("sin las cifras del plan (pregunta 3 = «no»), sin la columna «Venta Mesa»", () => {
    const s = hojaCobertura(sinCifrasPlan(api), FIRMES_Y_POSIBLES);
    expect(s[0]).not.toContain("Venta Mesa dic-26 a dic-27");
    expect(s[0][6]).toBe("IMI dic-26");
  });

  it("textos con `celdaSegura` (un título que empieza por «=» no es una fórmula)", () => {
    const peligrosa = apiPantalla({ linea: (l) => (l.lamina_id === "a" ? { ...l, titulo: "=HIPERVINCULO(1)" } : l) });
    expect(hojaCobertura(peligrosa, FIRMES_Y_POSIBLES).some((f) => f[3] === "'=HIPERVINCULO(1)")).toBe(true);
  });
});

describe("hojas `indicador` y `parametros`", () => {
  const api = apiPantalla();

  it("indicador del mes elegido para Total, Hombre, Mujer e Infantil, con las cifras de `indicador` (un decimal)", () => {
    const h = hojaIndicador(api, { incluirPosibles: true, mes: 2 });
    expect(h.map((f) => f[1])).toEqual(["Grupo", "Total", "Hombre", "Mujer", "Infantil"]);
    expect(h[1][0]).toBe("feb-27");
    const ind = indicador(
      api.lineas.map((l) => calcularLinea(l, api.meses, api.anio, api.parametros, true)),
      2,
      api.parametros
    );
    expect(h[1][2]).toBe(ind.total.lineas);
    const r1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);
    expect(h[0].slice(3, 11)).toEqual([
      "% líneas quiebre < 2",
      "% líneas bajo 2–4",
      "% líneas sano 4–8",
      "% líneas exceso > 8",
      "% venta quiebre < 2",
      "% venta bajo 2–4",
      "% venta sano 4–8",
      "% venta exceso > 8",
    ]);
    expect(h[1].slice(3, 7)).toEqual([r1(ind.total.pct.quiebre), r1(ind.total.pct.bajo), r1(ind.total.pct.sano), r1(ind.total.pct.exceso)]);
    expect(h[2].slice(7, 11)).toEqual([r1(ind.hombre.pct_venta.quiebre), r1(ind.hombre.pct_venta.bajo), r1(ind.hombre.pct_venta.sano), r1(ind.hombre.pct_venta.exceso)]);
    expect(h[0][11]).toBe("Cobertura completa hasta dic-27 (% líneas)");
    expect(h[0][12]).toBe("Cobertura completa hasta dic-27 (% venta)");
    expect(h.every((f) => f.length === 13)).toBe(true);
  });

  it("un mes fuera de la grilla cae al primero", () => {
    expect(hojaIndicador(api, { incluirPosibles: true, mes: 99 })[1][0]).toBe("dic-26");
  });

  it("parámetros: constante, banda, promedio, llegadas, corte, año y su origen, corrida, proyección del Flujo y hora", () => {
    const h = hojaParametros(api, { incluirPosibles: false });
    const valor = (p: string) => h.find((f) => f[0] === p)?.[1];
    expect(valor("Versión de los parámetros")).toBe("constante (valores de la spec)");
    expect(valor("Bandas del IMI (meses)")).toBe("quiebre < 2 · bajo 2 a < 4 · sano 4 a 8 · exceso > 8 o sin venta");
    expect(valor("Banda sana (meses)")).toBe("4 a 8");
    expect(valor("Meses del promedio")).toBe(3);
    expect(valor("Llegadas")).toBe("solo con OC (firmes)");
    expect(valor("Corte (último mes publicado)")).toBe("nov-26");
    expect(valor("Año de la mesa")).toBe(2026);
    expect(valor("Origen del año")).toBe("derivado del último mes publicado");
    expect(valor("Corrida de Claudio")).toBe("nov-26 (vigente)");
    expect(valor("Proyección del Flujo")).toBe(api.proyeccion!.nombre);
    expect(valor("Calculado")).toBe(api.calculado_at);
  });

  it("libro de Inicio: las tres hojas en orden y el nombre con la fecha", () => {
    expect(Object.keys(hojasCobertura(api, FIRMES_Y_POSIBLES))).toEqual(["cobertura", "indicador", "parametros"]);
    expect(nombreArchivoCobertura("2026-12-11")).toBe("Cobertura 2026-12-11.xlsx");
  });

  it("puro: sin SheetJS ni Supabase ni formato de pantalla", () => {
    const t = fuente("src/lib/cobertura/excel.ts");
    expect(t).not.toMatch(/from "xlsx"|@supabase|server-only|@\/lib\/formato/);
  });
});

describe("la hoja `cobertura` en el Excel de la Mesa (pregunta 8, defecto «sí»)", () => {
  it("con la cobertura leída, el libro suma la hoja; sin ella (falló la lectura) o sin láminas, quedan las cinco de la Mesa", () => {
    const api = apiPantalla();
    const con = hojasLibroMesa(exportar(), api);
    expect(Object.keys(con)).toEqual(["plan", "tiendas", "agrupaciones", "gmle", "notas", "cobertura"]);
    expect(con.cobertura).toEqual(hojaCobertura(api, { incluirPosibles: api.parametros.llegadas === "firmes_y_posibles" }));
    expect(Object.keys(hojasLibroMesa(exportar(), null))).toEqual(["plan", "tiendas", "agrupaciones", "gmle", "notas"]);
    expect(Object.keys(hojasLibroMesa(exportar(), { ...api, estado: "sin_laminas", lineas: [] }))).not.toContain("cobertura");
  });

  it("la Mesa pide la cobertura a la par del exportar con un plazo de 30 s y, si falla o no llega a tiempo, descarga igual y lo dice", () => {
    const panel = fuente("src/app/(app)/planificacion/mesa/mesa-panel.tsx");
    expect(panel).toContain("conPlazo(api.get<CoberturaApi>(URL_COBERTURA), PLAZO_COBERTURA_EXCEL_MS, TEXTO_COBERTURA_SIN_TIEMPO)");
    expect(PLAZO_COBERTURA_EXCEL_MS).toBe(30_000);
    expect(panel).toContain("await descargarExcelMesa(e, cobertura.datos);");
    expect(panel).toContain("Sin la hoja de cobertura de líneas: ");
  });
});

describe("plazo de la cobertura en la descarga de la Mesa", () => {
  it("si la cobertura no llega en el plazo, se rechaza con `plazo_agotado` y el texto que va al mensaje; si llega, pasa tal cual", async () => {
    vi.useFakeTimers();
    try {
      const nunca = new Promise<never>(() => {});
      const tarde = conPlazo(nunca, PLAZO_COBERTURA_EXCEL_MS, TEXTO_COBERTURA_SIN_TIEMPO);
      const atrapado = tarde.catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(PLAZO_COBERTURA_EXCEL_MS);
      const e = (await atrapado) as ErrorApi;
      expect(e).toBeInstanceOf(ErrorApi);
      expect(e.codigo).toBe(CODIGO_PLAZO_AGOTADO);
      expect(mensajeError(e)).toBe("la cobertura tardó más de 30 s y no se esperó; descárgala desde Inicio.");
      const api = apiPantalla();
      await expect(conPlazo(Promise.resolve(api), PLAZO_COBERTURA_EXCEL_MS)).resolves.toBe(api);
    } finally {
      vi.useRealTimers();
    }
  });
});

// ─── Ficha 16c: A-10 y A-19 (hoja `por_agrupacion` y bloques por agrupación en `indicador`) ───

describe("A-10 · Excel por agrupación de marca", () => {
  const api = conCompradores(armarCobertura(entradaAg({ ...OPCIONES_GHJ, laminas: [...OPCIONES_GHJ.laminas, LAMINA_IRREGULAR], stock: { ...OPCIONES_GHJ.stock, ...STOCK_IRREGULAR }, y1: { ...OPCIONES_GHJ.y1, ...Y1_IRREGULAR } })).api);

  it("libro: cobertura, indicador, por_agrupacion y parametros, en ese orden", () => {
    expect(Object.keys(hojasCobertura(api, FIRMES_Y_POSIBLES))).toEqual(["cobertura", "indicador", "por_agrupacion", "parametros"]);
  });

  it("indicador: después de los géneros, «Agrupación · Todas» y una fila por agrupación, con las cifras de indicadorPorAgrupacion", () => {
    const h = hojaIndicador(api, { incluirPosibles: true, mes: 0 });
    const nombres = h.map((f) => f[1]);
    const desde = nombres.indexOf("Infantil") + 1;
    expect(nombres.slice(desde, desde + 3)).toEqual(["Agrupación · Todas", "Agrupación · AG-1", "Agrupación · AG-2"]);
    const t = indicadorPorAgrupacion(partesDeLineas(api.lineas, api.meses, api.anio, api.parametros, true), api.agrupaciones ?? [], 0, api.parametros);
    expect(h[desde][2]).toBe(t.todas.lineas);
    expect(h[desde + 1][3]).toBe(Math.round((t.filas[0].f.pct.quiebre ?? 0) * 10) / 10);
  });

  it("por_agrupacion: una fila por parte, con su cabecera; Σ de la venta de las partes de una línea = su «Venta Mesa» (± redondeo)", () => {
    const h = hojaPorAgrupacion(api, FIRMES_Y_POSIBLES);
    expect(h[0].slice(0, 9)).toEqual(["Género", "Subgénero", "Mundo", "Línea", "Agrupación", "Compradores", "Stock cierre nov-26", "Llega dic-26 a dic-27", "Venta dic-26 a dic-27"]);
    expect(h[0].slice(9)).toHaveLength(13);
    expect(h).toHaveLength(1 + api.lineas.reduce((s, l) => s + (l.por_agrupacion?.length ?? 0), 0));
    const cob = hojaCobertura(api, FIRMES_Y_POSIBLES);
    const ventaMesa = cob[0].indexOf("Venta Mesa dic-26 a dic-27");
    for (const l of api.lineas) {
      const filas = h.filter((f) => f[3] === l.titulo);
      const partes = l.por_agrupacion?.length ?? 0;
      const tol = 0.05 * (partes + 1) * api.meses.length + 0.5;
      const mesa = cob.find((f) => f[3] === l.titulo)![ventaMesa] as number;
      expect(Math.abs(filas.reduce((s, f) => s + (f[8] as number), 0) - mesa), l.titulo).toBeLessThanOrEqual(tol);
    }
    // G · AG-2: stock 0 y venta 250 por mes ⇒ IMI 0 en dic-26.
    const g2 = h.find((f) => f[3] === "Polos G" && f[4] === "AG-2")!;
    expect([g2[6], g2[8], g2[9]]).toEqual([0, 250 * 13, 0]);
  });

  it("sin las cifras del plan, sin la columna «Venta»", () => {
    const sin = sinCifrasPlan(api);
    expect(hojaPorAgrupacion(sin, FIRMES_Y_POSIBLES)[0]).not.toContain("Venta dic-26 a dic-27");
  });

  it("sin `agrupaciones` (respuesta de antes), el libro es el de la 0.33.6; con `agrupaciones = []`, la hoja va solo con la cabecera", () => {
    expect(Object.keys(hojasCobertura(apiPantalla(), FIRMES_Y_POSIBLES))).toEqual(["cobertura", "indicador", "parametros"]);
    const vacio = armarCobertura(entradaAg({ ...OPCIONES_GHJ, sinProyeccion: true })).api;
    expect(hojaPorAgrupacion(vacio, FIRMES_Y_POSIBLES)).toHaveLength(1);
    expect(hojaIndicador(vacio, FIRMES_Y_POSIBLES).some((f) => String(f[1]).startsWith("Agrupación"))).toBe(false);
  });
});

describe("A-19 · Excel de los cruces", () => {
  const api = conCompradores(armarCobertura(entradaAg(OPCIONES_GHJ)).api);

  it("indicador: los dos cruces siempre, en el orden de R-A12 y R-A13 (el Excel no depende del selector)", () => {
    const nombres = hojaIndicador(api, { incluirPosibles: true, mes: 0 }).map((f) => f[1]);
    const desde = nombres.indexOf("Agrupación · AG-2") + 1;
    expect(nombres.slice(desde)).toEqual([
      "Agrupación × género · AG-1 · Hombre",
      "Agrupación × género · AG-1 · Mujer",
      "Agrupación × género · AG-1 · Infantil",
      "Agrupación × género · AG-2 · Hombre",
      "Agrupación × género · AG-2 · Infantil",
      "Agrupación × comprador · AG-1 · Ana",
      "Agrupación × comprador · AG-1 · Beto",
      "Agrupación × comprador · AG-1 · Sin responsable",
      "Agrupación × comprador · AG-2 · Ana",
      "Agrupación × comprador · AG-2 · Beto",
    ]);
  });

  it("por_agrupacion: «Compradores» = «Ana · Beto» en H, «Ana» en G, «Sin responsable» en J; nunca un correo", () => {
    const h = hojaPorAgrupacion(api, FIRMES_Y_POSIBLES);
    const compradores = (titulo: string) => [...new Set(h.filter((f) => f[3] === titulo).map((f) => f[5]))];
    expect(compradores("Niñas H")).toEqual(["Ana · Beto"]);
    expect(compradores("Polos G")).toEqual(["Ana"]);
    expect(compradores("Blusas J")).toEqual(["Sin responsable"]);
    expect(JSON.stringify(h)).not.toContain("@");
  });

  it("un comprador «=Ana» y una agrupación «=AG» salen como texto en indicador y en por_agrupacion, también dentro de «=Ana · Beto»", () => {
    const peligrosa = conCompradores(armarCobertura(entradaAg({ ...OPCIONES_GHJ, maestro: MAESTRO_AG.map((a) => (a.id === AG.A1 ? { ...a, nombre: "=AG" } : a)) })).api);
    const conNombres = { ...peligrosa, responsables: peligrosa.responsables.map((r) => (r.nombre === "Ana" ? { ...r, nombre: "=Ana" } : r)) };
    const pa = hojaPorAgrupacion(conNombres, FIRMES_Y_POSIBLES);
    expect(pa.some((f) => f[4] === "'=AG")).toBe(true);
    expect(pa.some((f) => f[5] === "'=Ana · Beto")).toBe(true);
    expect(pa.some((f) => f[5] === "'=Ana")).toBe(true);
    const ind = hojaIndicador(conNombres, FIRMES_Y_POSIBLES);
    expect(ind.some((f) => f[1] === "Agrupación × comprador · =AG · =Ana")).toBe(true);
    expect(ind.some((f) => f[1] === "'=Ana" || f[1] === "Comprador · =Ana")).toBe(true);
    for (const hoja of [pa, ind]) for (const f of hoja) for (const c of f) if (typeof c === "string") expect(c, c).not.toMatch(/^[=+\-@]/);
  });
});
