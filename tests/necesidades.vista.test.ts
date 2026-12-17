import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { calcularNecesidad, imiDe } from "@/lib/necesidades/calculo";
import type { FilaEntradaApi, NecesidadesApi } from "@/lib/necesidades/tipos-api";
import { SEMILLA_PREDETERMINADOS } from "@/lib/necesidades/parametros";
import { TEMPORADAS_DEFECTO } from "@/lib/marcas-barrer/tipos-api";
import {
  acumularAvisos,
  agregarCalculadas,
  AVISO_VENTANA_AJUSTADA,
  SIN_AVISOS,
  agruparFilas,
  ajusteDeFila,
  bandaNecesidad,
  calculadaDe,
  calcularFilas,
  celdaMes,
  combinarErrores,
  conAjuste,
  consultaNecesidades,
  cuerpoPredeterminados,
  descartarAjustesVencidos,
  entradaDeFila,
  escalaRedonda,
  etiquetaGrupo,
  expandir,
  filtrarFilas,
  geometriaSugerido,
  gmlamsExcel,
  gruposDelGrafico,
  hayErrores,
  indicesDe,
  kpisDe,
  leerAjustes,
  leerCampoDecimal,
  leerClaveGmlam,
  leerUrlNecesidades,
  leyendaBandas,
  mesesConSugerida,
  opcionesFiltros,
  parametrosConIndices,
  ORDEN_POR_DEFECTO,
  peorImi,
  pide,
  predeterminadosResueltos,
  resolverParametros,
  sinAjustes,
  sinDecidirEn,
  sinError,
  sinLosPredeterminados,
  soloLasQuePiden,
  sugeridoPorGrupo,
  textoFiltrosExcel,
  totalesPorGrupo,
  UMBRAL_PLEGAR,
  urlLlegadasExcel,
  urlNecesidades,
  validarCalculo,
  type Calculada,
  type FiltrosVista,
  type ParametrosCalculoVista,
  type UrlNecesidades,
} from "@/lib/necesidades/vista";
import { aNecesidades, PARAMETROS_QUE_NUNCA_VIAJAN, RUTA_DE_PANTALLA } from "@/components/compras/filtros-compartidos";
import { llegadasQuerySchema } from "@/lib/flujo/esquemas";
import { construirLibroNecesidades } from "@/lib/necesidades/excel";
import { celdasConFormula, Evaluador, esError } from "./necesidades.excel.evaluador";
import { constante } from "./fixtures/necesidades";
import { BarraParametros, ID_CAMPO } from "@/app/(app)/compras/necesidades/barra-parametros";

/*
 * V-1 a V-8 (ficha 08l, R20–R24 y §4): la vista de Necesidades en el navegador. Todo es sintético: ids de prueba, nombres inventados y cifras
 * redondas; el cálculo es el real (`calcularNecesidad`), aquí solo se prueba lo que la pantalla hace con él.
 */

// ─── Respuesta sintética ───

const MES_ACTUAL = "2026-12";
const K_PRIMA = "2026-11";
/** 2026-12 … 2027-12: 13 meses del horizonte del Flujo. */
const MESES = Array.from({ length: 13 }, (_, i) => {
  const t = 2026 * 12 + 11 + i;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
});
const N = MESES.length;

const ID = (n: number) => `00000000-0000-4000-8000-0000000e${String(n).padStart(4, "0")}`;
const CATALOGO: NecesidadesApi["catalogo"] = {
  generos: [
    { id: ID(1), nombre: "HOMBRE" },
    { id: ID(2), nombre: "MUJER" },
    { id: ID(3), nombre: "NIÑO" },
    { id: null, nombre: "—" },
  ],
  mundos: [
    { id: ID(11), nombre: "Urbano" },
    { id: ID(12), nombre: "Playa" },
  ],
  lineas: [
    { id: ID(21), nombre: "Pantalón" },
    { id: ID(22), nombre: "Camisa" },
    { id: ID(23), nombre: "Sandalia" },
    { id: ID(24), nombre: "Polo" },
  ],
  agrupaciones: [
    { id: ID(31), nombre: "Reconocida" },
    { id: ID(32), nombre: "Valor" },
  ],
  equivalencias: [{ id: ID(41), nombre: "Pantalón corto" }],
};

type OpFila = Partial<Omit<FilaEntradaApi, "venta">> & { venta?: number[] };

function fila(clave: string, op: OpFila = {}): FilaEntradaApi {
  return {
    clave,
    gml_id: clave,
    agrupacion_marca_id: ID(31),
    g: 0,
    m: 0,
    l: 0,
    a: 0,
    grupo: "hombre",
    decision: { 2027: { estado: "decidida", venta_anio: 1200 } },
    stock_ini: 300,
    venta: constante(N, 100),
    venta_extra: [100, 100, 100],
    con_oc: [],
    posibles: [],
    reposicion_ic: [],
    ...op,
  } as FilaEntradaApi;
}

function api(filas: FilaEntradaApi[], op: Partial<NecesidadesApi> = {}): NecesidadesApi {
  return {
    base: "decidido_o_propuesto",
    predeterminados: { version: 1, ...SEMILLA_PREDETERMINADOS, created_at: "2026-11-01T00:00:00.000Z" },
    mes_actual: MES_ACTUAL,
    k_prima: K_PRIMA,
    meses: MESES,
    extra: ["2028-01", "2028-02", "2028-03"],
    horizonte_corto: false,
    proyeccion: { id: ID(90), nombre: "Viva sintética", es_viva: true, revision: 3 },
    catalogo: CATALOGO,
    mis_combinaciones: [],
    filas,
    avisos: [],
    temporadas: TEMPORADAS_DEFECTO,
    ...op,
  };
}

const URL_VACIA: UrlNecesidades = leerUrlNecesidades(() => null).valores;
const conUrl = (q: string) => leerUrlNecesidades((k) => new URLSearchParams(q).get(k));

/** Los parámetros vigentes con los predeterminados de la semilla (dic-2026: ene–jul 2027, primer mes feb). */
function vigentes(a: NecesidadesApi, cambios: Partial<UrlNecesidades> = {}): ParametrosCalculoVista {
  const r = resolverParametros({ ...URL_VACIA, ...cambios }, a);
  if (!r.vigentes) throw new Error(`parámetros inválidos: ${JSON.stringify(r.errores)}`);
  return r.vigentes;
}

const FILTROS_VACIOS: FiltrosVista = { genero: null, mundo: null, linea: null, agrupacion: null, grupos: [], decisiones: [], q: "", mias: null, anio: 2027 };

// Cuatro GMLam con perfiles distintos: una que pide mucho, una sana, una sin venta y una de «otros» que pide poco.
const PIDE = fila("pide", { stock_ini: 100, venta: constante(N, 200), venta_extra: [200, 200, 200] });
const SANA = fila("sana", { g: 1, m: 1, l: 1, a: 1, grupo: "mujer", stock_ini: 5000, venta: constante(N, 100), decision: { 2027: { estado: "pendiente", venta_anio: 1200 } } });
const SIN_VENTA = fila("sin-venta", { g: 2, l: 2, grupo: "infantil", stock_ini: 50, venta: constante(N, 0), venta_extra: [0, 0, 0], decision: {} });
const OTROS = fila("otros", { g: 3, l: 3, a: 1, grupo: "otros", decision: {}, stock_ini: 0, venta: constante(N, 3), venta_extra: [3, 3, 3] });
const API = api([PIDE, SANA, SIN_VENTA, OTROS]);
const P = vigentes(API);
const IX = indicesDe(P, API.meses);
const CS = calcularFilas(API, P);
const de = (clave: string) => CS.find((c) => c.fila.clave === clave) as Calculada;

describe("predeterminados y ventana (R24)", () => {
  it("con la semilla, en diciembre la ventana es ene–jul del año siguiente con primer mes febrero", () => {
    expect(predeterminadosResueltos(API)).toEqual({ objetivo: 6, reposicion: 3, ventana: { desde: "2027-01", hasta: "2027-07", primer_mes: "2027-02" }, base: "decidido_o_propuesto" });
    expect(IX).toEqual({ iDesde: 1, iHasta: 7, iPrimer: 2 });
  });

  it("la igualdad objetivo = reposición vale; objetivo menor que la reposición es error del campo", () => {
    expect(validarCalculo({ objetivo: 6, reposicion: 6, ventana: P.ventana })).toEqual({});
    const r = resolverParametros({ ...URL_VACIA, objetivo: 4, reposicion: 5 }, API);
    expect(r.vigentes).toBeNull();
    expect(Object.keys(r.errores).length).toBeGreaterThan(0);
    expect(r.pedidos.objetivo).toBe(4);
  });

  it("una ventana fuera del horizonte se recorta o cae a los predeterminados, y se avisa", () => {
    const recortada = resolverParametros({ ...URL_VACIA, desde: "2027-06", hasta: "2028-06", primer_mes: "2027-06" }, API);
    expect(recortada.vigentes?.ventana.hasta).toBe("2027-12");
    expect(recortada.ajustada).toBe(true);
    const sinParametros = resolverParametros(URL_VACIA, API);
    expect(sinParametros.ajustada).toBe(false);
    expect(sinParametros.predeterminada).toBe(false);
  });

  it("el cuerpo del PUT lleva offsets desde el mes actual y rechaza una ventana que empieza antes", () => {
    const ok = cuerpoPredeterminados(MES_ACTUAL, 1, predeterminadosResueltos(API), "  nota  ");
    expect(ok.error).toBeNull();
    expect(ok.cuerpo).toMatchObject({ base_version: 1, desde_offset: 1, hasta_offset: 7, lead_meses: 2, nota: "nota" });
    const antes = cuerpoPredeterminados(MES_ACTUAL, 1, { ...predeterminadosResueltos(API), ventana: { desde: "2026-11", hasta: "2027-03", primer_mes: "2026-12" } }, "");
    expect(antes.error).not.toBeNull();
    expect("nota" in antes.cuerpo).toBe(false);
  });

  it("el decimal acepta coma y punto; lo demás es error", () => {
    expect(leerCampoDecimal("6,5", "objetivo")).toEqual({ valor: 6.5 });
    expect(leerCampoDecimal("3.5", "reposicion")).toEqual({ valor: 3.5 });
    expect("error" in leerCampoDecimal("seis", "objetivo")).toBe(true);
  });
});

describe("URL de la pantalla", () => {
  it("ida y vuelta: lo que se escribe se vuelve a leer igual; lo que está por defecto no se escribe", () => {
    expect(consultaNecesidades(URL_VACIA, { ofreceAlcance: true })).toBe("");
    const v: UrlNecesidades = {
      ...URL_VACIA,
      genero: ID(1),
      objetivo: 7,
      reposicion: 3.5,
      desde: "2027-02",
      hasta: "2027-09",
      primer_mes: "2027-03",
      incluyeSinOc: false,
      base: "solo_decididas",
      grupos: ["mujer", "otros"],
      decisiones: ["pendiente"],
      q: "pantalon",
      soloPiden: false,
      minLlegada: 500,
      agrupar: [],
      orden: { clave: "llegadas", dir: "asc" },
    };
    const q = consultaNecesidades(v, { ofreceAlcance: true });
    const leida = conUrl(q);
    expect(leida.invalidos).toEqual([]);
    expect(leida.valores).toEqual(v);
  });

  it("un parámetro de cálculo inválido cae al predeterminado sin tirar los demás", () => {
    const r = conUrl("objetivo=abc&reposicion=3.5&desde=2027-13&min_llegada=-4&agrupar=foo&grupo=hombre,nada,hombre");
    expect(r.invalidos.sort()).toEqual(["desde", "objetivo"]);
    expect(r.valores.objetivo).toBeNull();
    expect(r.valores.reposicion).toBe(3.5);
    expect(r.valores.minLlegada).toBeNull();
    expect(r.valores.agrupar).toEqual(["grupo", "mundo"]);
    expect(r.valores.grupos).toEqual(["hombre"]);
    expect(r.valores.orden).toEqual(ORDEN_POR_DEFECTO);
  });

  it("los parámetros iguales al predeterminado salen de la URL", () => {
    const d = predeterminadosResueltos(API);
    const v = sinLosPredeterminados({ ...URL_VACIA, objetivo: 6, reposicion: 4, desde: "2027-01", hasta: "2027-08", primer_mes: "2027-02", base: "decidido_o_propuesto" }, d);
    expect(v).toMatchObject({ objetivo: null, reposicion: 4, desde: null, hasta: "2027-08", primer_mes: null, base: null });
  });

  it("entre pantallas de Compras solo viajan los compartidos y el interruptor, nunca los parámetros de Necesidades", () => {
    expect(RUTA_DE_PANTALLA.necesidades).toBe("/compras/necesidades");
    const q = new URLSearchParams(aNecesidades({ mio: null, genero: ID(1), mundo: null, linea: null, agrupacion: null, senal: null, incluyeSinOc: false }));
    expect(q.get("genero")).toBe(ID(1));
    expect(q.get("sin_oc")).toBe("0");
    for (const k of ["objetivo", "reposicion", "desde", "hasta", "primer_mes", "base", "grupo", "decision", "solo_piden", "min_llegada", "agrupar", "nl"]) {
      expect(PARAMETROS_QUE_NUNCA_VIAJAN as readonly string[]).toContain(k);
      expect(q.has(k)).toBe(false);
    }
  });
});

describe("V-1 · subtotales (R20)", () => {
  it("suman cantidades y el IMI es Σ stock final ÷ Σ venta a 3 meses, no un promedio", () => {
    const pide = de("pide");
    const sana = de("sana");
    const agg = agregarCalculadas([pide, sana], IX);
    expect(agg.n).toBe(2);
    expect(agg.total).toBe(pide.r.total_sugerido + sana.r.total_sugerido);
    expect(agg.nLlegadas).toBe(pide.r.n_llegadas + sana.r.n_llegadas);
    expect(agg.stockHoy).toBe(5100);
    expect(agg.sugerida).toHaveLength(IX.iHasta - IX.iDesde + 1);
    for (let k = 0; k < agg.sugerida.length; k++) {
      const j = IX.iDesde + k;
      expect(agg.sugerida[k]).toBe(pide.r.sugerida[j] + sana.r.sugerida[j]);
      const esperado = imiDe(pide.r.stock_fin[j] + sana.r.stock_fin[j], pide.r.venta3[j] + sana.r.venta3[j]);
      expect(agg.imi[k]).toBe(esperado);
      const promedio = ((pide.r.imi[j] as number) + (sana.r.imi[j] as number)) / 2;
      expect(agg.imi[k]).not.toBeCloseTo(promedio, 3);
    }
  });

  it("sin venta: con stock el subtotal es «sin venta» (∞); sin stock ni venta, sin dato", () => {
    const sinVenta = de("sin-venta");
    expect(agregarCalculadas([sinVenta], IX).imi.every((x) => x === "inf")).toBe(true);
    const vacia = calcularFilas(api([fila("vacia", { stock_ini: 0, venta: constante(N, 0), venta_extra: [0, 0, 0] })]), P);
    expect(agregarCalculadas(vacia, IX).imi.every((x) => x === null)).toBe(true);
  });

  it("los quiebres sin solución se cuentan por mes de la ventana", () => {
    // Sin stock y con el primer mes en febrero: enero queda en quiebre sin solución.
    const quiebre = calcularFilas(api([fila("q", { stock_ini: 0, venta: constante(N, 100) })]), P);
    const agg = agregarCalculadas(quiebre, IX);
    expect(quiebre[0].r.quiebre).toContain(1);
    expect(agg.quiebre[0]).toBe(1);
    expect(agg.enQuiebre).toBe(1);
  });
});

describe("V-2 · bandas (R21)", () => {
  const base = { objetivo: 6, reposicion: 3 };
  it("bordes 3.0, 4.0 y 8.0 con la reposición 3 y el objetivo 6", () => {
    expect(bandaNecesidad(2.99, base)).toBe("quiebre");
    expect(bandaNecesidad(3.0, base)).toBe("bajo");
    expect(bandaNecesidad(3.99, base)).toBe("bajo");
    expect(bandaNecesidad(4.0, base)).toBe("sano");
    expect(bandaNecesidad(8.0, base)).toBe("sano");
    expect(bandaNecesidad(8.01, base)).toBe("exceso");
    expect(bandaNecesidad("inf", base)).toBe("exceso");
    expect(bandaNecesidad(null, base)).toBeNull();
    // Tolerancia de coma flotante, no de redondeo.
    expect(bandaNecesidad(0.6 / 0.15 - 1e-12, base)).toBe("sano");
  });

  it("con la reposición 4 no hay banda «Bajo» y la leyenda la omite", () => {
    const p = { objetivo: 6, reposicion: 4 };
    expect(bandaNecesidad(3.99, p)).toBe("quiebre");
    expect(bandaNecesidad(4.0, p)).toBe("sano");
    expect(leyendaBandas(p).map((x) => x.banda)).toEqual(["quiebre", "sano", "exceso"]);
    expect(leyendaBandas(base).map((x) => x.banda)).toEqual(["quiebre", "bajo", "sano", "exceso"]);
  });

  it("con el objetivo 10 el exceso empieza por encima de 10", () => {
    const p = { objetivo: 10, reposicion: 3 };
    expect(bandaNecesidad(9.5, p)).toBe("sano");
    expect(bandaNecesidad(10.0, p)).toBe("sano");
    expect(bandaNecesidad(10.01, p)).toBe("exceso");
    expect(leyendaBandas(p).at(-1)?.rango).toContain("10.0");
  });

  it("«sin decidir» (R17): venta a 3 meses en 0 y venta excluida en los meses siguientes; sin banda ni sugerida", () => {
    const f = fila("sd", { stock_ini: 0, venta: [...constante(6, 100), ...constante(N - 6, 0)], venta_extra: [0, 0, 0], sin_decidir: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15] });
    const [c] = calcularFilas(api([f]), vigentes(api([f]), { hasta: "2027-12" }));
    expect(sinDecidirEn(f, c.r, 6)).toBe(true);
    expect(sinDecidirEn(f, c.r, 1)).toBe(false);
    const celda = celdaMes(c, 6, MESES[6], base, null);
    expect(celda.banda).toBe("sin_decidir");
    expect(celda.texto).toBe("sin decidir");
    expect(celda.sugerida).toBe(0);
    expect(bandaNecesidad(null, base, true)).toBe("sin_decidir");
  });
});

describe("V-3 · filtros y búsqueda (R22)", () => {
  it("compartidos, grupo, decisión del año y «Mis líneas»", () => {
    expect(filtrarFilas(CS, { ...FILTROS_VACIOS, genero: ID(2) }, CATALOGO).map((c) => c.fila.clave)).toEqual(["sana"]);
    expect(filtrarFilas(CS, { ...FILTROS_VACIOS, grupos: ["infantil", "otros"] }, CATALOGO).map((c) => c.fila.clave)).toEqual(["sin-venta", "otros"]);
    // Sin registro del año, la decisión es «Sin proyección».
    expect(filtrarFilas(CS, { ...FILTROS_VACIOS, decisiones: ["sin_proyeccion"] }, CATALOGO).map((c) => c.fila.clave)).toEqual(["sin-venta", "otros"]);
    expect(filtrarFilas(CS, { ...FILTROS_VACIOS, decisiones: ["pendiente"] }, CATALOGO).map((c) => c.fila.clave)).toEqual(["sana"]);
    // El año de la decisión es el de «desde».
    expect(filtrarFilas(CS, { ...FILTROS_VACIOS, decisiones: ["decidida"], anio: 2028 }, CATALOGO)).toEqual([]);
    expect(filtrarFilas(CS, { ...FILTROS_VACIOS, mias: new Set([`${ID(1)}|${ID(11)}`]) }, CATALOGO).map((c) => c.fila.clave)).toEqual(["pide"]);
  });

  it("el «—» del catálogo nunca coincide con un filtro y no sale en las opciones", () => {
    const op = opcionesFiltros(API, { genero: null, mundo: null });
    expect(op.generos.map((g) => g.nombre)).toEqual(["HOMBRE", "MUJER", "NIÑO"]);
    expect(op.lineas.map((l) => l.nombre)).toEqual(["Camisa", "Pantalón", "Polo", "Sandalia"]);
    expect(opcionesFiltros(API, { genero: ID(2), mundo: null }).mundos.map((m) => m.nombre)).toEqual(["Playa"]);
  });

  it("la búsqueda ignora tildes y mayúsculas y exige todas las palabras", () => {
    expect(filtrarFilas(CS, { ...FILTROS_VACIOS, q: "PANTALON" }, CATALOGO).map((c) => c.fila.clave)).toEqual(["pide"]);
    expect(filtrarFilas(CS, { ...FILTROS_VACIOS, q: "nino sandalia" }, CATALOGO).map((c) => c.fila.clave)).toEqual(["sin-venta"]);
    expect(filtrarFilas(CS, { ...FILTROS_VACIOS, q: "nino camisa" }, CATALOGO)).toEqual([]);
    const conEq = calcularFilas(api([fila("eq", { eqs: [0] })]), P);
    expect(filtrarFilas(conEq, { ...FILTROS_VACIOS, q: "corto" }, CATALOGO)).toHaveLength(1);
  });
});

describe("V-4 · KPIs (R22)", () => {
  it("respetan los filtros pero no «Solo las que piden» ni «Mínimo por llegada»", () => {
    const todos = kpisDe(CS, { anio: 2027, soloPiden: false, minLlegada: null });
    const conVista = kpisDe(CS, { anio: 2027, soloPiden: true, minLlegada: 1_000_000 });
    expect(conVista.total).toBe(todos.total);
    expect(conVista.llegadas).toBe(todos.llegadas);
    expect(conVista.piden).toBe(todos.piden);
    expect(conVista.enQuiebre).toBe(todos.enQuiebre);
    expect(todos.total).toBe(CS.reduce((s, c) => s + c.r.total_sugerido, 0));
    const filtrados = kpisDe(filtrarFilas(CS, { ...FILTROS_VACIOS, grupos: ["hombre"] }, CATALOGO), { anio: 2027, soloPiden: false, minLlegada: null });
    expect(filtrados.total).toBe(de("pide").r.total_sugerido);
  });

  it("lo sugerido en pendientes y sin proyección, y su porcentaje", () => {
    const k = kpisDe(CS, { anio: 2027, soloPiden: false, minLlegada: null });
    const esperado = de("sana").r.total_sugerido + de("sin-venta").r.total_sugerido + de("otros").r.total_sugerido;
    expect(k.sugeridoPendientes).toBe(esperado);
    expect(k.pctPendientes).toBeCloseTo((esperado / k.total) * 100, 9);
    expect(kpisDe([], { anio: 2027, soloPiden: false, minLlegada: null }).pctPendientes).toBeNull();
  });

  it("cuenta las líneas en quiebre que «Solo las que piden» oculta", () => {
    // Sin stock ni llegadas hasta el primer mes: quiebre; con una llegada registrada que cubre todo después, no pide.
    const q = fila("q-no-pide", { stock_ini: 0, venta: constante(N, 100), con_oc: [[2, 5000]] });
    const cs = calcularFilas(api([q]), P);
    expect(cs[0].r.meses_quiebre).toBeGreaterThan(0);
    expect(cs[0].r.total_sugerido).toBe(0);
    expect(kpisDe(cs, { anio: 2027, soloPiden: true, minLlegada: null }).quiebreNoPiden).toBe(1);
    expect(kpisDe(cs, { anio: 2027, soloPiden: false, minLlegada: null }).quiebreNoPiden).toBe(0);
  });
});

describe("V-5 · «Mínimo por llegada» no cambia ninguna cifra", () => {
  it("solo atenúa: la sugerida, el total y el gráfico son los mismos", () => {
    const otros = de("otros");
    const meses = mesesConSugerida(otros, MESES, IX, null);
    expect(meses.length).toBeGreaterThan(0);
    const chica = Math.max(...meses.map((m) => m.u));
    const min = chica + 1;
    expect(pide(otros, null)).toBe(true);
    expect(pide(otros, min)).toBe(false);
    expect(mesesConSugerida(otros, MESES, IX, min).every((m) => m.atenuada)).toBe(true);
    const j = IX.iDesde + MESES.slice(IX.iDesde).indexOf(meses[0].mes);
    const celda = celdaMes(otros, j, MESES[j], P, min);
    expect(celda.atenuada).toBe(true);
    expect(celda.sugerida).toBe(otros.r.sugerida[j]);
    expect(celda.lectura).toContain("bajo el mínimo por llegada");
    expect(sugeridoPorGrupo(CS, MESES, IX)).toEqual(sugeridoPorGrupo(CS, MESES, IX));
  });

  it("«Solo las que piden» deja las que piden; apagado, todas", () => {
    expect(soloLasQuePiden(CS, true, null).map((c) => c.fila.clave).sort()).toEqual(["otros", "pide"]);
    expect(soloLasQuePiden(CS, true, 1_000_000)).toEqual([]);
    expect(soloLasQuePiden(CS, false, 1_000_000)).toHaveLength(4);
  });
});

describe("V-6 · grupos y gráfico (R23)", () => {
  it("el gráfico suma por grupo; «Otros» solo aparece si tiene algo", () => {
    const cols = sugeridoPorGrupo(CS, MESES, IX);
    expect(cols.map((c) => c.mes)).toEqual(MESES.slice(1, 8));
    for (const c of cols) expect(c.total).toBe(c.valores.hombre + c.valores.mujer + c.valores.infantil + c.valores.otros);
    const t = totalesPorGrupo(cols);
    expect(t.hombre).toBe(de("pide").r.sugerida.slice(1, 8).reduce((s, x) => s + x, 0));
    expect(t.otros).toBeGreaterThan(0);
    expect(gruposDelGrafico(cols)).toEqual(["hombre", "mujer", "infantil", "otros"]);
    const sinOtros = sugeridoPorGrupo(CS.filter((c) => c.fila.grupo !== "otros"), MESES, IX);
    expect(gruposDelGrafico(sinOtros)).toEqual(["hombre", "mujer", "infantil"]);
    expect(etiquetaGrupo("otros")).toBe("Otros");
  });

  it("geometría: barras apiladas dentro del área y eje con tope redondo", () => {
    expect(escalaRedonda(0)).toEqual({ tope: 1, paso: 0.25 });
    expect(escalaRedonda(950)).toEqual({ tope: 1000, paso: 250 });
    expect(escalaRedonda(4100)).toEqual({ tope: 8000, paso: 2000 });
    const cols = sugeridoPorGrupo(CS, MESES, IX);
    const g = geometriaSugerido(cols, gruposDelGrafico(cols));
    expect(g.barras).toHaveLength(cols.length);
    for (const b of g.barras) {
      const alto = b.segmentos.reduce((s, x) => s + x.alto, 0);
      expect(g.y0 - alto).toBeCloseTo(b.yTotal, 6);
      expect(b.yTotal).toBeGreaterThanOrEqual(20 - 1e-9);
      expect(b.x + b.ancho).toBeLessThanOrEqual(g.ancho);
    }
    expect(g.marcas[0]).toEqual({ valor: 0, y: g.y0 });
    expect(g.marcas.at(-1)?.valor).toBe(g.tope);
  });
});

describe("agrupación de la tabla (R20, §4.5)", () => {
  const catalogo = CATALOGO;
  it("total arriba, subtotales arriba de lo que suman y el grupo en orden fijo", () => {
    const filas = agruparFilas(CS, { niveles: ["grupo", "mundo"], catalogo, orden: ORDEN_POR_DEFECTO, ix: IX });
    expect(filas[0].tipo).toBe("total");
    const primerNivel = filas.flatMap((f) => (f.tipo === "grupo" && f.nivel === 1 ? [f.titulo] : []));
    expect(primerNivel).toEqual(["Hombre", "Mujer", "Infantil", "Otros"]);
    const i = filas.findIndex((f) => f.tipo === "grupo" && f.titulo === "Hombre");
    expect(filas[i + 1]).toMatchObject({ tipo: "grupo", nivel: 2, titulo: "Urbano" });
    expect(filas[i + 2]).toMatchObject({ tipo: "gmlam", nivel: 2 });
    if (filas[0].tipo === "total") expect(filas[0].agg.total).toBe(kpisDe(CS, { anio: 2027, soloPiden: false, minLlegada: null }).total);
  });

  it("sin agrupación, las GMLam ordenadas por total; un grupo cerrado no muestra lo suyo", () => {
    const planas = agruparFilas(CS, { niveles: [], catalogo, orden: ORDEN_POR_DEFECTO, ix: IX }).filter((f) => f.tipo === "gmlam");
    const totales = planas.map((f) => (f.tipo === "gmlam" ? f.c.r.total_sugerido : 0));
    expect(totales).toEqual([...totales].sort((a, b) => b - a));
    const cerrado = agruparFilas(CS, { niveles: ["grupo"], catalogo, orden: ORDEN_POR_DEFECTO, ix: IX, abierto: (k, d) => (k.endsWith(":hombre") ? false : d) });
    expect(cerrado.some((f) => f.tipo === "gmlam" && f.c.fila.clave === "pide")).toBe(false);
    expect(cerrado.find((f) => f.tipo === "grupo" && f.titulo === "Hombre")).toMatchObject({ abierto: false });
  });

  it("con más de UMBRAL_PLEGAR líneas el segundo nivel arranca plegado", () => {
    const muchas = calcularFilas(api(Array.from({ length: UMBRAL_PLEGAR + 1 }, (_, i) => fila(`f${i}`, { m: i % 2 }))), P);
    const filas = agruparFilas(muchas, { niveles: ["grupo", "mundo"], catalogo, orden: ORDEN_POR_DEFECTO, ix: IX });
    expect(filas.filter((f) => f.tipo === "grupo" && f.nivel === 2).every((f) => f.tipo === "grupo" && !f.abierto)).toBe(true);
    expect(filas.some((f) => f.tipo === "gmlam")).toBe(false);
  });

  it("el peor IMI de la tarjeta es el menor número; sin números, «sin venta»", () => {
    const p = peorImi(de("pide"), IX);
    const imis = de("pide").r.imi.slice(IX.iDesde, IX.iHasta + 1) as number[];
    expect(p?.imi).toBe(Math.min(...imis));
    expect(peorImi(de("sin-venta"), IX)?.imi).toBe("inf");
  });
});

describe("V-7 · ajustes de la sesión (R13)", () => {
  it("al correr el mes se descartan los ajustes de meses ≤ k′", () => {
    const a = { pide: { "2026-11": 50, "2027-02": 300 }, otra: { "2026-10": 10 } };
    expect(descartarAjustesVencidos(a, "2026-11")).toEqual({ pide: { "2027-02": 300 } });
    expect(descartarAjustesVencidos(a, "2027-02")).toEqual({});
  });

  it("la lectura de sessionStorage es tolerante y nunca lanza", () => {
    expect(leerAjustes(null)).toEqual({});
    expect(leerAjustes("{no es json")).toEqual({});
    expect(leerAjustes("[1,2]")).toEqual({});
    expect(leerAjustes(JSON.stringify({ x: { "2027-01": 10, "2027-13": 5, "2027-02": 1.5, "2027-03": 0, "2027-04": "7" }, y: 4 }))).toEqual({ x: { "2027-01": 10 } });
  });

  it("el ajuste entra en el cálculo y la sugerida lo descuenta; quitarlo vuelve al cálculo original", () => {
    const j = de("pide").r.sugerida.findIndex((s) => s > 0);
    expect(j).toBeGreaterThan(0);
    const ajustes = conAjuste({}, "pide", MESES[j], 100);
    expect(ajusteDeFila(ajustes, "pide", MESES)?.[j]).toBe(100);
    const con = calcularFilas(API, P, ajustes).find((c) => c.fila.clave === "pide") as Calculada;
    expect(con.conAjustes).toBe(true);
    expect(con.r.sugerida[j]).toBe(de("pide").r.sugerida[j] - 100);
    expect(conAjuste(ajustes, "pide", MESES[j], 0)).toEqual({});
    expect(sinAjustes(ajustes)).toEqual({});
    expect(calcularFilas(API, P, sinAjustes(ajustes, "pide")).find((c) => c.fila.clave === "pide")?.conAjustes).toBe(false);
  });
});

describe("V-8 · solo la base de venta va al servidor", () => {
  it("la URL de lectura depende solo de la base", () => {
    expect(urlNecesidades(null)).toBe("/api/necesidades");
    expect(urlNecesidades("solo_decididas")).toBe("/api/necesidades?base=solo_decididas");
    const pedidas = ["objetivo=7&reposicion=4", "sin_oc=0", "desde=2027-03&hasta=2027-10&primer_mes=2027-04", "genero=" + ID(1), "min_llegada=100&solo_piden=0"].map((q) =>
      urlNecesidades(conUrl(q).valores.base),
    );
    expect(new Set(pedidas)).toEqual(new Set(["/api/necesidades"]));
  });

  it("apagar «Incluir compras sin OC» recalcula en el navegador sin pedir nada", () => {
    const f = fila("sin-oc", { stock_ini: 100, venta: constante(N, 200), venta_extra: [200, 200, 200], posibles: [[2, 800]], con_oc: [[3, 100]] });
    const a = api([f]);
    const con = calcularFilas(a, { ...P, incluyeSinOc: true })[0];
    const sin = calcularFilas(a, { ...P, incluyeSinOc: false })[0];
    expect(con.llegadas[2]).toBe(800);
    expect(sin.llegadas[2]).toBe(0);
    expect(sin.llegadas[3]).toBe(100);
    expect(sin.r.total_sugerido).toBeGreaterThan(con.r.total_sugerido);
    expect(urlNecesidades(conUrl("sin_oc=0").valores.base)).toBe(urlNecesidades(conUrl("").valores.base));
  });

  it("la entrada es la del servidor expandida, y el cálculo es el puro (`calcularNecesidad`) sin reimplementar", () => {
    expect(expandir([[0, 5], [2, 7], [99, 1]], 4)).toEqual([5, 0, 7, 0]);
    const e = entradaDeFila(PIDE, true, N);
    expect(de("pide").r).toEqual(calcularNecesidad(e, { objetivo: 6, reposicion: 3, ...IX }));
  });
});

// ─── Lote E2 enganchado: panel del flujo (§4.6) y Excel (§4.7) ───

const CLAVE_PIDE = `${ID(601)}|${ID(31)}`;

describe("V-9 · `nl`: el panel del flujo en la URL (§4.6)", () => {
  it("solo acepta la clave de una GMLam (dos UUID); otra forma no abre nada", () => {
    expect(leerClaveGmlam(CLAVE_PIDE)).toBe(CLAVE_PIDE);
    expect(leerClaveGmlam(CLAVE_PIDE.toUpperCase())).toBe(CLAVE_PIDE);
    for (const malo of ["", "pide", ID(1), `${ID(1)}|x`, `${ID(1)}|${ID(2)}|${ID(3)}`, `${ID(1)}%7C${ID(2)}`, `<b>|${ID(2)}`]) expect(leerClaveGmlam(malo), malo).toBeNull();
    expect(leerClaveGmlam(null)).toBeNull();
  });

  it("ida y vuelta por la URL, al final de la consulta, y nunca viaja a otra pantalla", () => {
    const q = consultaNecesidades({ ...URL_VACIA, objetivo: 7, nl: CLAVE_PIDE }, { ofreceAlcance: false });
    expect(q.endsWith(`nl=${encodeURIComponent(CLAVE_PIDE)}`)).toBe(true);
    expect(conUrl(q).valores.nl).toBe(CLAVE_PIDE);
    expect(conUrl("nl=basura").valores.nl).toBeNull();
    expect(conUrl("nl=basura").invalidos).toEqual([]);
    expect(PARAMETROS_QUE_NUNCA_VIAJAN as readonly string[]).toContain("nl");
    // Abrir el panel no cambia la lectura (V-8).
    expect(urlNecesidades(conUrl(q).valores.base)).toBe("/api/necesidades");
  });

  it("el panel busca la GMLam entre TODAS las calculadas (aunque un filtro la oculte) y con sus ajustes", () => {
    const ocultaPorFiltro = filtrarFilas(CS, { ...FILTROS_VACIOS, grupos: ["mujer"] }, CATALOGO);
    expect(ocultaPorFiltro.some((c) => c.fila.clave === "pide")).toBe(false);
    expect(calculadaDe(CS, "pide")?.fila.clave).toBe("pide");
    expect(calculadaDe(CS, null)).toBeNull();
    expect(calculadaDe(CS, CLAVE_PIDE)).toBeNull();
    const j = de("pide").r.sugerida.findIndex((x) => x > 0);
    const conAj = calcularFilas(API, P, conAjuste({}, "pide", MESES[j], 50));
    expect(calculadaDe(conAj, "pide")?.r.sugerida[j]).toBe(de("pide").r.sugerida[j] - 50);
  });

  it("los parámetros del panel y del Excel son los de la tabla, con sus índices y la base", () => {
    expect(parametrosConIndices(P, IX, "solo_decididas")).toEqual({ objetivo: 6, reposicion: 3, iDesde: 1, iHasta: 7, iPrimer: 2, incluyeSinOc: true, base: "solo_decididas" });
  });
});

describe("X-5 · el Excel con lo que tiene la pantalla (§4.7)", () => {
  it("exporta las filtradas SIN «Solo las que piden», con el resultado ya ajustado y el ajuste solo donde lo hay", () => {
    const j = de("pide").r.sugerida.findIndex((x) => x > 0);
    const ajustes = conAjuste({}, "pide", MESES[j], 100);
    const cs = calcularFilas(API, P, ajustes);
    const filtradas = filtrarFilas(cs, FILTROS_VACIOS, CATALOGO);
    const g = gmlamsExcel(filtradas, ajustes, MESES);
    expect(g.map((x) => x.fila.clave)).toEqual(filtradas.map((c) => c.fila.clave));
    expect(g.length).toBeGreaterThan(soloLasQuePiden(filtradas, true, null).length);
    const pide = g.find((x) => x.fila.clave === "pide");
    expect(pide?.ajuste?.[j]).toBe(100);
    expect(pide?.resultado.sugerida[j]).toBe(de("pide").r.sugerida[j] - 100);
    expect(g.find((x) => x.fila.clave === "sana")).not.toHaveProperty("ajuste");
  });

  it("una sola lectura de llegadas con los filtros compartidos, que el servidor acepta", () => {
    expect(urlLlegadasExcel({ genero: null, mundo: null, linea: null, agrupacion: null }, false)).toBe("/api/flujo/llegadas");
    const u = urlLlegadasExcel({ genero: ID(1), mundo: ID(11), linea: ID(21), agrupacion: ID(31) }, true);
    const q = new URLSearchParams(u.split("?")[1]);
    expect(Object.fromEntries(q)).toEqual({ genero_id: ID(1), mundo_id: ID(11), linea_id: ID(21), agrupacion_marca_id: ID(31), mio: "1" });
    expect(llegadasQuerySchema.safeParse(Object.fromEntries(q)).success).toBe(true);
  });

  it("los filtros en palabras para la hoja Resumen", () => {
    expect(textoFiltrosExcel(URL_VACIA, { catalogo: CATALOGO, mias: false, anio: 2027 })).toBe("Sin filtros");
    expect(textoFiltrosExcel({ ...URL_VACIA, genero: ID(2), grupos: ["mujer", "otros"], decisiones: ["pendiente"], q: " pantalón " }, { catalogo: CATALOGO, mias: true, anio: 2027 })).toBe(
      "Mis líneas · Género: MUJER · Grupo: Mujer, Otros · Decisión 2027: Pendiente · búsqueda: pantalón",
    );
    // Un id que no está en el catálogo no se escribe.
    expect(textoFiltrosExcel({ ...URL_VACIA, mundo: ID(99) }, { catalogo: CATALOGO, mias: false, anio: 2027 })).toBe("Sin filtros");
  });

  it("el libro armado desde la pantalla (con una línea sin venta y un ajuste) recalcula sin un solo error", () => {
    const j = de("pide").r.sugerida.findIndex((x) => x > 0);
    const ajustes = conAjuste({}, "pide", MESES[j], 100);
    const cs = calcularFilas(API, P, ajustes);
    const libro = construirLibroNecesidades({
      gmlams: gmlamsExcel(cs, ajustes, MESES),
      catalogo: CATALOGO,
      meses: MESES,
      extra: API.extra,
      parametros: parametrosConIndices(P, IX, API.base),
      fecha: "2026-12-16",
      filtros: textoFiltrosExcel(URL_VACIA, { catalogo: CATALOGO, mias: false, anio: 2027 }),
      llegadas: null,
    });
    const ev = new Evaluador(libro);
    let formulas = 0;
    for (const { hoja, a } of celdasConFormula(libro)) {
      formulas += 1;
      const v = ev.valor(hoja, a);
      expect(esError(v), `${hoja}!${a}: ${JSON.stringify(v)}`).toBe(false);
    }
    expect(formulas).toBeGreaterThan(100);
  });
});

describe("QA 3 · la validación con «Otro» no se pierde", () => {
  // La secuencia de la barra: «Otro» objetivo 4 (válido con reposición 3), luego «Otro» reposición 5 → el error cruzado es de la URL.
  const url45 = resolverParametros({ ...URL_VACIA, objetivo: 4, reposicion: 5 }, API);

  it("soltar un error local borra la clave y no pisa el error de la URL", () => {
    expect(url45.errores.objetivo).toBe("El objetivo no puede ser menor que el punto de reposición");
    const locales = sinError({ objetivo: "Usa como máximo un decimal." }, "objetivo");
    expect("objetivo" in locales).toBe(false);
    expect(combinarErrores(url45.errores, locales)).toEqual(url45.errores);
    // Aun si quedara una clave en `undefined` (el defecto de QA 3), no pisa el error ni cuenta como error.
    expect(combinarErrores(url45.errores, { objetivo: undefined, reposicion: undefined })).toEqual(url45.errores);
    expect(hayErrores({ objetivo: undefined, reposicion: undefined })).toBe(false);
    expect(hayErrores(combinarErrores(url45.errores, {}))).toBe(true);
    // El local con mensaje gana sobre el de la URL (el último que tiene mensaje).
    expect(combinarErrores(url45.errores, { objetivo: "local" }).objetivo).toBe("local");
  });

  const pinta = (errores: Record<string, string>, pedidos = url45.pedidos) =>
    renderToStaticMarkup(
      createElement(BarraParametros, {
        pedidos,
        base: "decidido_o_propuesto",
        incluyeSinOc: true,
        meses: API.meses,
        errores,
        validar: () => ({}),
        onCambiar: () => {},
        ultimoValido: hayErrores(errores) ? "Mostrando el último cálculo válido (objetivo 6.0, reposición 3.0)." : null,
        abierto: true,
        onAlternar: () => {},
        predeterminados: API.predeterminados,
        difiere: true,
        onRestablecer: () => {},
        puedeGuardar: true,
        onGuardar: () => {},
      }),
    );
  const botonGuardar = (h: string) => h.match(/<button[^>]*>Guardar como predeterminados<\/button>/)?.[0] ?? "";

  it("objetivo 4 con reposición 5: el campo queda inválido, sale el resumen y «Guardar» se deshabilita", () => {
    const h = pinta(url45.errores);
    expect(h).toMatch(new RegExp(`<input[^>]*id="${ID_CAMPO.objetivo}"[^>]*aria-invalid="true"`));
    expect(h).toContain("Hay 1 dato por corregir");
    expect(h).toContain(`href="#${ID_CAMPO.objetivo}"`);
    expect(botonGuardar(h)).toMatch(/\sdisabled=""/);
  });

  it("«Otro» 7.5 con reposición 5: sin errores, y «Guardar» queda habilitado", () => {
    const r = resolverParametros({ ...URL_VACIA, objetivo: 7.5, reposicion: 5 }, API);
    expect(r.errores).toEqual({});
    expect(r.vigentes).not.toBeNull();
    const h = pinta(combinarErrores(r.errores, sinError({ objetivo: "viejo" }, "objetivo")), r.pedidos);
    expect(h).not.toContain('aria-invalid="true"');
    expect(h).not.toContain("dato por corregir");
    expect(botonGuardar(h)).not.toBe("");
    expect(botonGuardar(h)).not.toMatch(/\sdisabled=""/);
  });
});

describe("QA 4 · sin agrupar, se ordena todo antes de cortar y el Total suma todo", () => {
  // 400 líneas sintéticas con stock decreciente: las que más piden son las ÚLTIMAS de la lista (el corte previo al orden las perdía).
  const MUCHAS = calcularFilas(api(Array.from({ length: 400 }, (_, i) => fila(`l${String(i).padStart(3, "0")}`, { stock_ini: 1000 - i * 2 }))), P);
  const opciones = { niveles: [] as const, catalogo: CATALOGO, orden: ORDEN_POR_DEFECTO, ix: IX };

  it("pinta 300, que son las primeras 300 del orden global, y el Total es de las 400", () => {
    const completas = agruparFilas(MUCHAS, opciones).flatMap((f) => (f.tipo === "gmlam" ? [f.c] : []));
    const filas = agruparFilas(MUCHAS, { ...opciones, limite: 300 });
    const pintadas = filas.flatMap((f) => (f.tipo === "gmlam" ? [f.c] : []));
    expect(pintadas).toHaveLength(300);
    expect(pintadas.map((c) => c.fila.clave)).toEqual(completas.slice(0, 300).map((c) => c.fila.clave));
    // La que más pide (la última de la entrada) está entre las pintadas y arriba: cortar antes de ordenar pintaba solo l000…l299.
    expect(pintadas.some((c) => c.fila.clave === "l399")).toBe(true);
    expect(pintadas[0].r.total_sugerido).toBe(Math.max(...MUCHAS.map((c) => c.r.total_sugerido)));
    const totales = pintadas.map((c) => c.r.total_sugerido);
    expect(totales).toEqual([...totales].sort((a, b) => b - a));
    const total = filas[0];
    expect(total.tipo).toBe("total");
    const suma = MUCHAS.reduce((acc, c) => acc + c.r.total_sugerido, 0);
    expect(suma).toBeGreaterThan(pintadas.reduce((acc, c) => acc + c.r.total_sugerido, 0));
    if (total.tipo === "total") {
      expect(total.agg.total).toBe(suma);
      expect(total.agg.total).toBe(kpisDe(MUCHAS, { anio: 2027, soloPiden: false, minLlegada: null }).total);
    }
  });

  it("con agrupación el límite no aplica", () => {
    const a = agruparFilas(MUCHAS, { ...opciones, niveles: ["grupo"], limite: 10 });
    const b = agruparFilas(MUCHAS, { ...opciones, niveles: ["grupo"] });
    expect(a).toEqual(b);
  });
});

describe("QA 6 · un enlace viejo con la ventana vencida se ajusta sin error (§3.2)", () => {
  it.each([
    ["toda la ventana antes del horizonte", { desde: "2020-01", hasta: "2020-05" }],
    ["con primer mes, toda vencida", { desde: "2026-03", hasta: "2026-06", primer_mes: "2026-04" }],
    ["solo «hasta», vencido", { hasta: "2026-10" }],
    ["solo el primer mes, vencido", { primer_mes: "2026-05" }],
  ])("%s: sin errores, con la ventana dentro del horizonte y el aviso", (_c, cambios) => {
    const r = resolverParametros({ ...URL_VACIA, ...cambios }, API);
    expect(r.errores).toEqual({});
    expect(r.vigentes).not.toBeNull();
    expect(r.ajustada || r.predeterminada).toBe(true);
    const v = r.vigentes!.ventana;
    for (const m of [v.desde, v.hasta, v.primer_mes]) {
      expect(m >= MESES[0]).toBe(true);
      expect(m <= MESES.at(-1)!).toBe(true);
    }
    expect(validarCalculo({ objetivo: 6, reposicion: 3, ventana: v })).toEqual({});
  });

  it("la que queda vacía usa los predeterminados ajustados; la que se recorta conserva lo que cae dentro", () => {
    const vacia = resolverParametros({ ...URL_VACIA, desde: "2020-01", hasta: "2020-05" }, API);
    expect(vacia.predeterminada).toBe(true);
    expect(vacia.vigentes?.ventana).toEqual(predeterminadosResueltos(API).ventana);
    const parcial = resolverParametros({ ...URL_VACIA, desde: "2026-06", hasta: "2027-04", primer_mes: "2026-08" }, API);
    expect(parcial).toMatchObject({ ajustada: true, predeterminada: false, errores: {} });
    expect(parcial.vigentes?.ventana).toEqual({ desde: "2026-12", hasta: "2027-04", primer_mes: "2026-12" });
  });

  it("dentro del horizonte, una ventana incoherente sigue siendo error (la que se arma con los select)", () => {
    const r = resolverParametros({ ...URL_VACIA, desde: "2027-09", hasta: "2027-05" }, API);
    expect(r.errores.desde).toBe("El primer mes no puede ser posterior al último");
    expect(r.vigentes).toBeNull();
    expect(r.ajustada).toBe(false);
  });

  it("una ventana vencida con otro error: el error es del otro campo, la ventana ya sale ajustada", () => {
    const r = resolverParametros({ ...URL_VACIA, objetivo: 4, reposicion: 5, desde: "2020-01", hasta: "2020-05" }, API);
    expect(Object.keys(r.errores)).toEqual(["objetivo"]);
    expect(r.pedidos.ventana).toEqual(predeterminadosResueltos(API).ventana);
  });
});

describe("QA 7 · los avisos que dependen de los datos no se pierden con otro parámetro inválido", () => {
  const INVALIDO = "El valor de «IMI objetivo» del enlace no es válido: usamos el predeterminado.";
  const NL = "La línea del enlace no está en el cálculo de hoy: el panel del flujo no se abrió.";

  it("el de la URL llega primero y los de los datos se suman después, sin repetirse", () => {
    const antesDeLeer = acumularAvisos(SIN_AVISOS, [INVALIDO]);
    expect(antesDeLeer.textos).toEqual([INVALIDO]);
    const conDatos = acumularAvisos(antesDeLeer, [INVALIDO, NL, AVISO_VENTANA_AJUSTADA]);
    expect(conDatos.textos).toEqual([INVALIDO, NL, AVISO_VENTANA_AJUSTADA]);
    // Estable: mismo objeto si nada cambia (estado derivado durante el render, sin bucles).
    expect(acumularAvisos(conDatos, [INVALIDO, NL, AVISO_VENTANA_AJUSTADA])).toBe(conDatos);
    // La URL se reescribe sin `nl`: el inválido sigue, el de `nl` ya no se cumple pero queda en pantalla.
    const reescrita = acumularAvisos(conDatos, [INVALIDO, AVISO_VENTANA_AJUSTADA]);
    expect(reescrita.textos).toEqual([INVALIDO, NL, AVISO_VENTANA_AJUSTADA]);
    expect(acumularAvisos(reescrita, [INVALIDO, AVISO_VENTANA_AJUSTADA])).toBe(reescrita);
  });

  it("uno cerrado no vuelve mientras siga cumpliéndose; vuelve si se cumple de nuevo (otro enlace)", () => {
    const a = acumularAvisos(SIN_AVISOS, [INVALIDO, AVISO_VENTANA_AJUSTADA]);
    const cerrado = { ...a, textos: a.textos.filter((t) => t !== INVALIDO) };
    expect(acumularAvisos(cerrado, [INVALIDO, AVISO_VENTANA_AJUSTADA])).toBe(cerrado);
    const otraUrl = acumularAvisos(cerrado, [AVISO_VENTANA_AJUSTADA]);
    expect(acumularAvisos(otraUrl, [INVALIDO]).textos).toEqual([AVISO_VENTANA_AJUSTADA, INVALIDO]);
  });

  it("la ventana vencida con un objetivo inválido en la URL: ambos avisos (el caso de QA)", () => {
    const url = conUrl("objetivo=abc&desde=2020-01&hasta=2020-05");
    expect(url.invalidos.length).toBeGreaterThan(0);
    const r = resolverParametros(url.valores, API);
    expect(r.errores).toEqual({});
    expect(r.predeterminada || r.ajustada).toBe(true);
  });
});
