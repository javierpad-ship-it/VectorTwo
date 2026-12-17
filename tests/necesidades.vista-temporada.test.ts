import { describe, expect, it } from "vitest";
import { extenderDemanda } from "@/lib/flujo/imi";
import { TEMPORADAS_DEFECTO } from "@/lib/marcas-barrer/tipos-api";
import { calcularNecesidad } from "@/lib/necesidades/calculo";
import { SEMILLA_PREDETERMINADOS } from "@/lib/necesidades/parametros";
import type { FilaEntradaApi, NecesidadesApi } from "@/lib/necesidades/tipos-api";
import {
  agruparFilas,
  AVISO_HORIZONTE_CORTO_TEMPORADA,
  avisoTemporada,
  calcularFilas,
  celdaMes,
  claveCorrecciones,
  conCorreccion,
  correccionDe,
  consultaNecesidades,
  cuerpoPredeterminados,
  difiereDePredeterminados,
  entradaDeFila,
  filtrarFilas,
  gmlamsExcel,
  indicesDe,
  kpisDe,
  LEYENDA_TEMPORADA,
  lecturaTemporada,
  leerCorrecciones,
  leerUrlNecesidades,
  mismosParametros,
  resolverParametros,
  resumenTemporada,
  RESUMEN_TEMPORADA_HORIZONTE_CORTO,
  sinCorreccion,
  sinLosPredeterminados,
  temporadaDeFila,
  textoAyudaTemporada,
  textoCiclo,
  textoContrafactual,
  textoFiltrosExcel,
  totalSinAgotar,
  ventaExtendida,
  type Calculada,
  type FiltrosVista,
  type ParametrosCalculoVista,
  type UrlNecesidades,
} from "@/lib/necesidades/vista";
import { celdaImiPanel, columnaFinDeTemporada, columnaFueraDeTemporada, geometriaFlujo, notaDeCalculo, textoBandaFlujo, textoTemporadaPanel } from "@/lib/necesidades/vista-panel";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BarraParametros, ID_CAMPO } from "@/app/(app)/compras/necesidades/barra-parametros";
import { filtrosAplicados, SIN_FILTROS } from "@/app/(app)/compras/necesidades/filtros-necesidades";
import { KpisNecesidades } from "@/app/(app)/compras/necesidades/kpis";
import { GraficoFlujo } from "@/app/(app)/compras/necesidades/grafico-flujo";
import { PanelFlujo } from "@/app/(app)/compras/necesidades/panel-flujo";
import { ChipTemporada, TablaNecesidades } from "@/app/(app)/compras/necesidades/tabla-necesidades";
import { TarjetasNecesidades } from "@/app/(app)/compras/necesidades/tarjetas-necesidades";
import { mesesConSugerida, notaMesTarjeta, parametrosConIndices, peorImi, textoMesesConSugerida, textoSeAgota, TEXTO_SIN_AGOTAR } from "@/lib/necesidades/vista";
import { ROTULO_FALTA_FIN, ROTULO_VENTA_BAJA, TEXTO_FIN_TEMPORADA, TEXTO_FUERA_TEMPORADA } from "@/lib/necesidades/vista-panel";
import { VENTA_T1 } from "./fixtures/necesidades";

/*
 * V-9 a V-13 (ficha 08l2, R31, R38, R40, R41, R44 y §4): la vista de las líneas de temporada en el navegador. Sintético: ids de prueba y las
 * cifras de F-T1 (§5.4). El cálculo es el real; aquí se prueba lo que la pantalla hace con él.
 */

const ID = (n: number) => `00000000-0000-4000-8000-0000000f${String(n).padStart(4, "0")}`;
/** ene-2027 … dic-2027: `mes0 = 1`, como F-T1. */
const MESES = Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}`);
const N = MESES.length;

const CATALOGO: NecesidadesApi["catalogo"] = {
  generos: [{ id: ID(1), nombre: "HOMBRE" }],
  mundos: [{ id: ID(11), nombre: "Playa" }],
  lineas: [{ id: ID(21), nombre: "Bermuda" }],
  agrupaciones: [{ id: ID(31), nombre: "Reconocida" }],
  equivalencias: [],
};

function fila(clave: string, op: Partial<FilaEntradaApi> = {}): FilaEntradaApi {
  const venta = op.venta ?? VENTA_T1;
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
    stock_ini: 1500,
    venta,
    venta_extra: extenderDemanda(venta, true).slice(venta.length, venta.length + 3) as [number, number, number],
    con_oc: [],
    posibles: [],
    reposicion_ic: [],
    ...op,
  };
}

function api(filas: FilaEntradaApi[], op: Partial<NecesidadesApi> = {}): NecesidadesApi {
  return {
    base: "decidido_o_propuesto",
    predeterminados: { version: 1, ...SEMILLA_PREDETERMINADOS, created_at: "2026-11-01T00:00:00.000Z" },
    mes_actual: "2027-01",
    k_prima: "2026-12",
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
/** Toda la ventana con el primer mes en ene (los supuestos de §5.4). */
const TODA: Partial<UrlNecesidades> = { desde: "2027-01", hasta: "2027-12", primer_mes: "2027-01" };

function vigentes(a: NecesidadesApi, cambios: Partial<UrlNecesidades> = {}): ParametrosCalculoVista {
  const r = resolverParametros({ ...URL_VACIA, ...TODA, ...cambios }, a);
  if (!r.vigentes) throw new Error(`parámetros inválidos: ${JSON.stringify(r.errores)}`);
  return r.vigentes;
}

const VERANO = fila("verano", { temporada: "verano" });
const TODO = fila("todo");
const API = api([VERANO, TODO]);
const P = vigentes(API);
const CS = calcularFilas(API, P);
const de = (cs: readonly Calculada[], clave: string) => cs.find((c) => c.fila.clave === clave) as Calculada;
const FILTROS: FiltrosVista = { genero: null, mundo: null, linea: null, agrupacion: null, grupos: [], decisiones: [], q: "", mias: null, anio: 2027 };

describe("V-9 · la venta extendida a 12 meses empieza por la de la API", () => {
  it("12 valores; los 3 primeros son exactamente `venta_extra` y el resto sale de extenderDemanda", () => {
    const f = fila("x", { venta: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120] });
    const e = entradaDeFila(f, true, N);
    expect(e.venta_extra).toHaveLength(12);
    expect(e.venta_extra.slice(0, 3)).toEqual(f.venta_extra);
    expect(e.venta_extra).toEqual(extenderDemanda(f.venta, true).slice(N));
    // Si la API mandara otra venta extra, manda la de la API (R39: lo mismo que la 0.37 para las de todo el año).
    const rara = fila("y", { venta_extra: [1, 2, 3] });
    expect(ventaExtendida(rara).slice(0, 3)).toEqual([1, 2, 3]);
    expect(ventaExtendida(rara).slice(3)).toEqual(extenderDemanda(rara.venta, true).slice(N + 3));
  });

  it("una línea de todo el año da lo mismo que la 0.37 (R39)", () => {
    const todo = de(CS, "todo");
    expect(todo.rango).toBeNull();
    const ix = indicesDe(P, MESES);
    const e037 = { stock_ini: TODO.stock_ini, llegadas: Array(N).fill(0), reposicion_ic: Array(N).fill(0), venta: TODO.venta, venta_extra: TODO.venta_extra };
    expect(todo.r).toEqual(calcularNecesidad(e037, { objetivo: 6, reposicion: 3, ...ix }));
  });
});

describe("V-12 · R31 y R41: temporada efectiva y corrección de sesión", () => {
  it("con la marca, F-T1 da las cifras de la ficha (3,960 u en 3 llegadas)", () => {
    const v = de(CS, "verano");
    expect(v.temporada).toBe("verano");
    expect(v.rango).toEqual({ inicio: 10, fin: 4 });
    expect(v.r.total_sugerido).toBe(3960);
    expect(v.r.n_llegadas).toBe(3);
    expect(v.r.sugerida[0]).toBe(450);
    expect(v.r.sugerida[4]).toBe(210);
    expect(v.r.sugerida[9]).toBe(3300);
  });

  it("«Agotar» apagado: sin temporada (5,310 u, como la 0.37), pero la fila conserva su temporada para filtrar", () => {
    const apagado = calcularFilas(API, vigentes(API, { agotar: false }));
    const v = de(apagado, "verano");
    expect(v.rango).toBeNull();
    expect(v.temporada).toBe("verano");
    expect(v.r.total_sugerido).toBe(5310);
  });

  it("horizonte corto: sin temporada y con el aviso", () => {
    const corto = api([VERANO], { horizonte_corto: true });
    const v = de(calcularFilas(corto, vigentes(corto)), "verano");
    expect(v.rango).toBeNull();
    expect(avisoTemporada(corto, vigentes(corto).temporada)).toBe(AVISO_HORIZONTE_CORTO_TEMPORADA);
    expect(avisoTemporada(API, P.temporada)).toBeNull();
    expect(avisoTemporada(corto, vigentes(corto, { agotar: false }).temporada)).toBeNull();
  });

  it("la corrección de sesión manda sobre la marca solo en esa GMLam, y no tiene efecto con «Agotar» apagado", () => {
    const corr = conCorreccion({}, "todo", "verano");
    const cs = calcularFilas(API, P, {}, corr);
    expect(de(cs, "todo").temporada).toBe("verano");
    expect(de(cs, "todo").cambiada).toBe(true);
    expect(de(cs, "todo").r.total_sugerido).toBe(3960);
    expect(de(cs, "verano").cambiada).toBe(false);
    const comoTodo = calcularFilas(API, P, {}, conCorreccion({}, "verano", "todo"));
    expect(de(comoTodo, "verano").rango).toBeNull();
    expect(de(comoTodo, "verano").r.total_sugerido).toBe(5310);
    expect(temporadaDeFila(TODO, API, { ...P.temporada!, agotar: false }, corr)).toEqual({ temporada: "verano", cambiada: true, rango: null });
  });

  it("la corrección vive en sessionStorage por perfil, se lee tolerante y «Quitar ajustes» la borra", () => {
    expect(claveCorrecciones("p1")).toBe("necesidades:temporadas:p1");
    expect(leerCorrecciones(JSON.stringify({ a: "verano", b: "otoño", c: 3, d: "todo" }))).toEqual({ a: "verano", d: "todo" });
    expect(leerCorrecciones("{no es json")).toEqual({});
    expect(leerCorrecciones("[1]")).toEqual({});
    // `__proto__` y `constructor` de sessionStorage quedan como datos propios: nada toca ni lee Object.prototype.
    const raro = leerCorrecciones('{"__proto__":"verano","constructor":"invierno","x":"todo"}');
    expect(Object.getPrototypeOf(raro)).toBeNull();
    expect(Object.keys(raro).sort()).toEqual(["__proto__", "constructor", "x"]);
    expect(({} as Record<string, unknown>).verano).toBeUndefined();
    expect(correccionDe(raro, "constructor")).toBe("invierno");
    expect(correccionDe({}, "constructor")).toBeUndefined();
    expect(temporadaDeFila({ clave: "constructor" }, API, P.temporada, {})).toMatchObject({ temporada: "todo", cambiada: false });
    expect(Object.getPrototypeOf(conCorreccion(raro, "x", null))).toBeNull();
    expect(Object.getPrototypeOf(sinCorreccion(raro, "x"))).toBeNull();
    const c = conCorreccion(conCorreccion({}, "a", "verano"), "b", "invierno");
    expect(conCorreccion(c, "a", null)).toEqual({ b: "invierno" });
    expect(sinCorreccion(c, "b")).toEqual({ a: "verano" });
    expect(sinCorreccion(c)).toEqual({});
  });

  it("el filtro «Temporada» y «Agrupar por» Temporada respetan la corrección (orden Verano, Invierno, Todo el año)", () => {
    const cs = calcularFilas(api([VERANO, TODO, fila("inv", { temporada: "invierno" })]), P, {}, { todo: "invierno" });
    expect(filtrarFilas(cs, { ...FILTROS, temporadas: ["invierno"] }, CATALOGO).map((c) => c.fila.clave)).toEqual(["todo", "inv"]);
    expect(filtrarFilas(cs, { ...FILTROS, temporadas: [] }, CATALOGO)).toHaveLength(3);
    const filas = agruparFilas(cs, { niveles: ["temporada"], catalogo: CATALOGO, orden: { clave: "total", dir: "desc" }, ix: indicesDe(P, MESES) });
    expect(filas.filter((f) => f.tipo === "grupo").map((f) => (f.tipo === "grupo" ? f.titulo : ""))).toEqual(["Verano", "Invierno"]);
  });

  it("la URL lleva agotar=0, los fines, obj_fuera y temp; ida y vuelta", () => {
    const v: UrlNecesidades = { ...URL_VACIA, agotar: false, fin_ver: 3, fin_inv: 8, obj_fuera: 4.5, temporadas: ["verano", "todo"] };
    const q = consultaNecesidades(v, { ofreceAlcance: true });
    expect(q).toBe("agotar=0&fin_ver=3&fin_inv=8&obj_fuera=4.5&temp=verano%2Ctodo");
    const leida = leerUrlNecesidades((k) => new URLSearchParams(q).get(k));
    expect(leida.invalidos).toEqual([]);
    expect(leida.valores).toEqual(v);
    const mala = leerUrlNecesidades((k) => new URLSearchParams("fin_ver=13&fin_inv=0&obj_fuera=12.1&agotar=no&temp=otono,verano").get(k));
    expect(mala.invalidos.sort()).toEqual(["fin_inv", "fin_ver", "obj_fuera"]);
    expect(mala.valores.agotar).toBe(true);
    expect(mala.valores.temporadas).toEqual(["verano"]);
  });

  it("los parámetros de temporada: predeterminados, «Volver a los predeterminados», último cálculo válido y el cuerpo del PUT", () => {
    const r = resolverParametros({ ...URL_VACIA, ...TODA, fin_ver: 3, obj_fuera: 2 }, API);
    expect(r.temporada).toEqual({ agotar: true, fin_verano: 3, fin_invierno: 9, objetivo_fuera: 2 });
    expect(r.temporadaPorDefecto).toEqual({ fin_verano: 4, fin_invierno: 9, objetivo_fuera: 5 });
    expect(difiereDePredeterminados({ ...r.porDefecto, temporada: r.temporada }, r.porDefecto, r.temporadaPorDefecto)).toBe(true);
    expect(difiereDePredeterminados({ ...r.porDefecto, temporada: r.temporadaPorDefecto }, r.porDefecto, r.temporadaPorDefecto)).toBe(false);
    const limpia = sinLosPredeterminados({ ...URL_VACIA, fin_ver: 4, fin_inv: 8, obj_fuera: 5 }, r.porDefecto, r.temporadaPorDefecto);
    expect(limpia).toMatchObject({ fin_ver: null, fin_inv: 8, obj_fuera: null });
    expect(mismosParametros(r.vigentes, { ...(r.vigentes as ParametrosCalculoVista), temporada: { ...r.temporada, agotar: false } })).toBe(false);
    expect(mismosParametros(r.vigentes, { ...(r.vigentes as ParametrosCalculoVista) })).toBe(true);
    const invalido = resolverParametros({ ...URL_VACIA, obj_fuera: 0.5 }, API);
    expect(invalido.vigentes).toBeNull();
    expect(invalido.errores.obj_fuera).toMatch(/entre 1 y 12/);
    const { cuerpo } = cuerpoPredeterminados("2027-01", 1, r.porDefecto, "", r.temporada);
    expect(cuerpo).toMatchObject({ fin_verano: 3, fin_invierno: 9, objetivo_fuera: 2 });
    expect("agotar" in cuerpo).toBe(false);
    expect("fin_verano" in cuerpoPredeterminados("2027-01", 1, r.porDefecto, "").cuerpo).toBe(false);
  });

  it("el Excel lleva el código de la línea con la corrección incluida y el filtro de temporada en palabras", () => {
    const cs = calcularFilas(API, P, {}, { todo: "invierno" });
    expect(gmlamsExcel(cs, {}, MESES).map((g) => g.temporada)).toEqual(["verano", "invierno"]);
    expect("temporada" in gmlamsExcel(calcularFilas(API, P), {}, MESES)[1]).toBe(false);
    expect(textoFiltrosExcel({ ...URL_VACIA, temporadas: ["verano", "todo"] }, { catalogo: CATALOGO, mias: false, anio: 2027 })).toBe("Temporada: Verano, Todo el año");
  });
});

describe("V-10 · R38: estados de celda en las líneas de temporada", () => {
  const v = de(CS, "verano");
  const celda = (j: number) => celdaMes(v, j, MESES[j], P, null);

  it("recortada en ene: la sugerida con «hasta abr» y la lectura con lo que haría falta para volver al objetivo", () => {
    const c = celda(0);
    expect(c.estado).toBe("recortada");
    expect(c.nota).toBe("hasta abr");
    expect(c.lectura).toContain("Llegan 450 u, lo que falta hasta abr (para volver a 6.0 harían falta 1,800 u)");
  });

  it("cubre hasta abr en feb, mar y abr: sin color de alerta, con ◆", () => {
    for (const j of [1, 2, 3]) {
      const c = celda(j);
      expect(c.estado).toBe("cubre");
      expect(c.banda).toBe("cubre");
      expect(c.nota).toBe("cubre hasta abr");
      expect(c.lectura).toMatch(/pero el stock alcanza hasta abr: no se pide/);
    }
  });

  it("fuera de temporada de may a sep: banda con el par de fuera de temporada (5.0 y 3.0) y el texto gris", () => {
    for (const j of [4, 5, 6, 7, 8]) expect(celda(j).estado).toBe("fuera");
    const may = celda(4);
    expect(may.nota).toBe("fuera de temp.");
    expect(may.lectura).toMatch(/^Fuera de temporada: IMI base .* sobre su venta baja, llegan 210 u, cierra en 5\.0 \(objetivo 5\.0\)/);
    // jun: IMI 3.0 exacto sobre la venta baja → «Bajo» (3 a 4), no bajo la reposición.
    expect(celda(5).banda).toBe("bajo");
  });

  it("una línea de todo el año no tiene estado de temporada", () => {
    const t = de(CS, "todo");
    expect(Array.from({ length: N }, (_, j) => celdaMes(t, j, MESES[j], P, null).estado).every((x) => x === null)).toBe(true);
  });

  it("la leyenda suma «fuera de temp.» y «◆ cubre hasta el fin»", () => {
    expect(LEYENDA_TEMPORADA.map((x) => x.nombre)).toEqual(["fuera de temp.", "◆ cubre hasta el fin"]);
  });

  it("el chip dice el motivo: marca, mayoría con su mezcla, sin mayoría o corrección", () => {
    const fines = { fin_verano: 4, fin_invierno: 9 };
    expect(lecturaTemporada(v, fines)).toBe("Verano por la marca de su agrupación de estacionalidad; se agota en abr");
    const mixta = { ...v, fila: { ...v.fila, temporada_mezcla: { verano: 80, invierno: 0, todo: 20 } } };
    expect(lecturaTemporada(mixta, fines)).toBe("Verano: el 80 % de su venta proyectada es de agrupaciones de verano y el 20 %, de todo el año; se agota en abr");
    const sinMayoria = { ...de(CS, "todo"), fila: { ...TODO, temporada_mezcla: { verano: 45, invierno: 40, todo: 15 } } };
    expect(lecturaTemporada(sinMayoria, fines)).toBe("Todo el año: ninguna marca llega a la mitad de su venta (verano 45 %, invierno 40 %, todo el año 15 %)");
    expect(lecturaTemporada({ ...v, temporada: "invierno", cambiada: true }, fines)).toBe("Invierno por la corrección de esta sesión; se agota en set");
  });
});

describe("V-11 · R40: el diente de sierra en palabras", () => {
  it("6/3, 6/6 y 6.5/3", () => {
    expect(textoCiclo(6, 3)).toBe("Con venta pareja, una línea pide cada 4 meses: 6 → 5 → 4 → 3 → se pide → 6");
    expect(textoCiclo(6, 6)).toBe("Con venta pareja, una línea pide todos los meses");
    expect(textoCiclo(6.5, 3)).toBe("Con venta pareja, una línea pide cada 4 meses: 6.5 → 5.5 → 4.5 → 3.5 → se pide → 6.5");
  });

  it("el resumen y la ayuda del bloque «Líneas de temporada»", () => {
    expect(resumenTemporada(P.temporada!)).toBe("Líneas de temporada: se agotan (verano en abr, invierno en set); fuera de temporada, IMI 5.0");
    expect(resumenTemporada({ ...P.temporada!, agotar: false })).toBe("Líneas de temporada: sin agotar");
    // Horizonte corto (R31): encendido, pero no se agotan; el resumen lo dice sin abrir el bloque.
    expect(resumenTemporada(P.temporada!, true)).toBe("Líneas de temporada: no se agotan (horizonte de menos de 12 meses)");
    expect(resumenTemporada({ ...P.temporada!, agotar: false }, true)).toBe("Líneas de temporada: sin agotar");
    expect(textoAyudaTemporada(P.temporada!, 3, TEMPORADAS_DEFECTO)).toMatch(/al bajar de 3\.0 hasta 5\.0 meses de su venta baja\. Vuelven a la regla de temporada desde su inicio: verano en oct, invierno en abr/);
    expect(textoAyudaTemporada({ ...P.temporada!, objetivo_fuera: 2 }, 3, TEMPORADAS_DEFECTO)).toMatch(/al bajar de 2\.0 hasta 2\.0/);
  });
});

describe("V-13 · R44: el total sin agotar, con los dos signos", () => {
  it("F-T1: sin agotar serían 1,350 u más", () => {
    const solo = [de(CS, "verano")];
    const k = kpisDe(solo, { anio: 2027, soloPiden: false, minLlegada: null, totalSinAgotar: totalSinAgotar(solo, MESES, P) });
    expect(k.total).toBe(3960);
    expect(k.sinAgotar).toBe(1350);
    expect(textoContrafactual(k.sinAgotar)).toBe("Sin agotar las líneas de temporada serían 1,350 u más");
  });

  it("punto ciego cerrado en el mes de fin: sin agotar serían 100 u menos", () => {
    const f = fila("ciego", { temporada: "verano", stock_ini: 0, venta: [100, 100, 100, 100, 0, 0, 0, 0, 0, 0, 0, 0] });
    const a = api([f]);
    const p = vigentes(a, { desde: "2027-04", hasta: "2027-04", primer_mes: "2027-04" });
    const cs = calcularFilas(a, p);
    const k = kpisDe(cs, { anio: 2027, soloPiden: false, minLlegada: null, totalSinAgotar: totalSinAgotar(cs, MESES, p) });
    expect(k.total).toBe(100);
    expect(k.sinAgotar).toBe(-100);
    expect(textoContrafactual(k.sinAgotar)).toBe("Sin agotar las líneas de temporada serían 100 u menos");
  });

  it("sin líneas de temporada visibles (o con «Agotar» apagado), la diferencia es 0 y no se muestra", () => {
    const todo = [de(CS, "todo")];
    expect(kpisDe(todo, { anio: 2027, soloPiden: false, minLlegada: null, totalSinAgotar: 999 }).sinAgotar).toBe(0);
    const apagado = calcularFilas(API, vigentes(API, { agotar: false }));
    expect(kpisDe(apagado, { anio: 2027, soloPiden: false, minLlegada: null, totalSinAgotar: totalSinAgotar(apagado, MESES, P) }).sinAgotar).toBe(0);
    expect(textoContrafactual(0)).toBeNull();
  });
});

describe("§4.6 · el panel de una línea de temporada", () => {
  const v = de(CS, "verano");
  const pp = { objetivo: 6, reposicion: 3, iDesde: 0, iPrimer: 0 };

  it("la nota de cálculo explica el recorte, el «cubre», la reposición fuera de temporada y la vuelta en oct", () => {
    const nota = notaDeCalculo(v.r, MESES, pp, { temporada: "verano", objetivo_fuera: 5 });
    expect(nota[0]).toBe("Ene-27: IMI 2.00 < 3.0 → para volver a 6.0 harían falta 1,800 u, pero la línea es de verano y se agota en abr: se sugieren 450 u, lo que falta hasta el fin.");
    expect(nota[1]).toBe("Feb-27: IMI 2.78 < 3.0, pero el stock y las llegadas alcanzan hasta abr: no se pide.");
    expect(nota).toContain("May-27: fuera de temporada. IMI -2.00 sobre su venta baja (30 u por mes) < 3.0 → se repone hasta 5.0: 210 u.");
    expect(nota).toContain("Set-27: fuera de temporada y los meses siguientes ya son de temporada: no se pide por IMI.");
    expect(nota.find((x) => x.startsWith("Oct-27"))).toBe(
      "Oct-27: IMI -0.55 < 3.0 → para volver a 6.0 harían falta 3,600 u, pero la línea es de verano y se agota en abr: se sugieren 3,300 u, lo que falta hasta el fin. (el fin, abr-28, queda fuera de las columnas del panel; la cuenta usa la venta extendida)",
    );
    // Sin temporada, la nota de la 08l tal cual.
    expect(notaDeCalculo(v.r, MESES, pp)[0]).toBe("Ene-27: IMI 2.00 < 3.0 → se sugieren 450 u para volver a 6.0");
  });

  it("el punto ciego cerrado del mes de fin tiene su propia frase", () => {
    const f = fila("ciego", { temporada: "verano", stock_ini: 0, venta: [100, 100, 100, 100, 0, 0, 0, 0, 0, 0, 0, 0] });
    const a = api([f]);
    const p = vigentes(a, { desde: "2027-04", hasta: "2027-04", primer_mes: "2027-04" });
    const [c] = calcularFilas(a, p);
    const nota = notaDeCalculo(c.r, MESES, { objetivo: 6, reposicion: 3, iDesde: 3, iPrimer: 3 }, { temporada: "verano", objetivo_fuera: 5 });
    expect(nota).toContain("Abr-27: no queda venta después del fin, pero la venta de abr no estaba cubierta: se sugieren 100 u.");
  });

  it("columnas fuera de temporada, la marca del fin y la celda del IMI con el estado", () => {
    expect(Array.from({ length: 15 }, (_, j) => columnaFueraDeTemporada(v.rango, 1, j))).toEqual([false, false, false, false, true, true, true, true, true, false, false, false, false, false, false]);
    expect(columnaFueraDeTemporada(null, 1, 5)).toBe(false);
    expect(Array.from({ length: 16 }, (_, j) => j).filter((j) => columnaFinDeTemporada(v.rango, 1, j))).toEqual([3, 15]);
    expect(celdaImiPanel(v.r, 1, P, false, MESES)).toMatchObject({ estado: "cubre", banda: "cubre", glifo: "◆", nota: "cubre hasta abr" });
    expect(celdaImiPanel(v.r, 4, P, false, MESES)).toMatchObject({ estado: "fuera", nota: "fuera de temp." });
    expect("estado" in celdaImiPanel(v.r, 1, P, false)).toBe(false);
  });

  it("el encabezado dice la temporada, cuándo se agota, qué hace fuera y dónde se cambia la marca", () => {
    const lineas = textoTemporadaPanel(v, P.temporada, TEMPORADAS_DEFECTO);
    expect(lineas).toEqual([
      "Temporada: Verano (marca de su agrupación de estacionalidad).",
      "Se agota en abr; fuera de temporada (may a set) se repone hasta IMI 5.0 de su venta baja; vuelve a la regla de temporada en oct.",
      "La marca se cambia en Maestros › Agrupaciones de estacionalidad y se ve aquí cuando la proyección se recalcula.",
    ]);
    expect(textoTemporadaPanel(de(CS, "todo"), P.temporada, TEMPORADAS_DEFECTO)[0]).toBe("Temporada: Todo el año (marca de su agrupación).");
    const mixta = { ...v, fila: { ...v.fila, temporada_mezcla: { verano: 80, invierno: 0, todo: 20 } } };
    expect(textoTemporadaPanel(mixta, P.temporada, TEMPORADAS_DEFECTO)[0]).toBe("Temporada: Verano por mayoría: el 80 % de su venta proyectada es de agrupaciones de verano y el 20 %, de todo el año.");
    const apagada = de(calcularFilas(API, vigentes(API, { agotar: false })), "verano");
    expect(textoTemporadaPanel(apagada, { ...P.temporada!, agotar: false }, TEMPORADAS_DEFECTO)[1]).toBe("Las líneas de temporada se calculan como las de todo el año.");
  });
});

// ─── §4 · la pantalla pintada (bloque 3) ───

describe("§4 · la pantalla de las líneas de temporada", () => {
  const v = de(CS, "verano");
  const t = de(CS, "todo");
  const ix = indicesDe(P, MESES);

  it("§4.5 · la tarjeta: «se agota en abr» y los meses con «(hasta abr)» y «(fuera de temp.)»", () => {
    expect(textoSeAgota(v, P.temporada)).toBe("se agota en abr");
    expect(textoSeAgota(t, P.temporada)).toBeNull();
    expect(notaMesTarjeta(v, 0, MESES)).toBe("hasta abr");
    expect(notaMesTarjeta(v, 4, MESES)).toBe("fuera de temp.");
    expect(notaMesTarjeta(t, 0, MESES)).toBeNull();
    expect(textoMesesConSugerida(mesesConSugerida(v, MESES, ix, null))).toBe("ene 450 (hasta abr) · may 210 (fuera de temp.) · oct 3,300 (hasta abr)");
    // Las de todo el año, como en la 08l (sin la clave `nota`).
    expect(mesesConSugerida(t, MESES, ix, null).every((x) => !("nota" in x))).toBe(true);
  });

  it("§4.8 · el peor IMI de la tarjeta no toma los meses «cubre hasta el fin» y fuera de temporada usa su par", () => {
    // F-T1: feb, mar y abr «cubre» (abr cierra en 0 a propósito); ene cierra en 3.0 (= reposición: «Bajo»).
    expect(v.r.imi[3]).toBe(0);
    expect(peorImi(v, ix, P)).toEqual({ j: 0, imi: 3, banda: "bajo" });
    // Solo meses «cubre»: sale el primero, con la banda «cubre» (sin color de alerta).
    expect(peorImi(v, { iDesde: 1, iHasta: 3 }, P)).toEqual({ j: 1, imi: v.r.imi[1], banda: "cubre" });
    // Fuera de temporada (may a sep): jun cierra en 3.0 sobre la venta baja, con la reposición de fuera de temporada (3.0) → «Bajo».
    expect(peorImi(v, { iDesde: 4, iHasta: 8 }, P)).toEqual({ j: 5, imi: 3, banda: "bajo" });
    // Las de todo el año, como en la 08l: el menor número.
    const pt = peorImi(t, ix, P);
    expect(pt?.imi).toBe(Math.min(...(t.r.imi.slice(ix.iDesde, ix.iHasta + 1) as number[])));
  });

  it("§4.8 · la tarjeta pintada: «Peor IMI» en ene («Bajo»), nunca abr en rojo", () => {
    const filas = agruparFilas([v], { niveles: [], catalogo: CATALOGO, orden: { clave: "total", dir: "desc" }, ix });
    const h = renderToStaticMarkup(
      createElement(TarjetasNecesidades, { filas, meses: MESES, ix, anio: 2027, parametros: P, minLlegada: null, onAlternar: () => {}, onAbrir: () => {}, vacio: null }),
    );
    expect(h).toContain("Peor IMI");
    expect(h).toContain('<span class="sr-only">Bajo, en ene</span>');
    expect(h).not.toContain("Bajo el punto de reposición, en abr");
    expect(h).not.toContain(", en abr</span>");
  });

  it("§4.6 · el gráfico: fuera de temporada la banda va entre la reposición y el objetivo de fuera de temporada, y la leyenda lo dice", () => {
    const pf = { objetivo: 6, reposicion: 3, temporada: { objetivo_fuera: 2 } };
    const g = geometriaFlujo(v.r, MESES, pf);
    // ene–abr en temporada, may–sep fuera, oct–dic en temporada: tres tramos.
    expect(g.bandas.map((b) => [b.fuera, Math.round(b.ancho / (g.area.ancho / N))])).toEqual([
      [false, 4],
      [true, 5],
      [false, 3],
    ]);
    expect(g.hayFuera).toBe(true);
    // El tramo fuera va de 2.0 (min(3.0, 2.0)) a 2.0: alto 0 (la reposición fuera no pasa del objetivo fuera); el de temporada, de 3.0 a 6.0.
    expect(g.bandas[1].alto).toBeCloseTo(0, 9);
    expect(g.bandas[0]).toMatchObject({ y: g.banda.y, alto: g.banda.alto });
    const g5 = geometriaFlujo(v.r, MESES, { ...pf, temporada: { objetivo_fuera: 5 } });
    expect(g5.bandas[1].alto).toBeCloseTo((2 / 3) * g5.banda.alto, 9);
    // Sin objetivo fuera de temporada (o una línea de todo el año), un solo tramo como en la 08l.
    expect(geometriaFlujo(v.r, MESES, { objetivo: 6, reposicion: 3 }).bandas).toHaveLength(1);
    expect(geometriaFlujo(t.r, MESES, pf).bandas).toHaveLength(1);
    expect(textoBandaFlujo(6, 3, 5)).toBe("Banda: entre el punto de reposición (3.0) y el objetivo (6.0); fuera de temporada, entre 3.0 y 5.0 sobre la venta baja");
    const h = renderToStaticMarkup(createElement(GraficoFlujo, { resultado: v.r, meses: MESES, objetivo: 6, reposicion: 3, objetivoFuera: 5 }));
    expect(h).toContain("fuera de temporada, entre 3.0 y 5.0 sobre la venta baja");
    expect(h.match(/fill="url\(#necesidades-banda\)"/g)).toHaveLength(3);
    const ht = renderToStaticMarkup(createElement(GraficoFlujo, { resultado: t.r, meses: MESES, objetivo: 6, reposicion: 3, objetivoFuera: 5 }));
    expect(ht).not.toContain("fuera de temporada, entre");
  });

  it("§4.4 · el filtro «Temporada» cuenta como filtro aplicado y «Quitar filtros» lo vacía", () => {
    const base = { genero: null, mundo: null, linea: null, agrupacion: null, grupos: [], decisiones: [], minLlegada: null };
    expect(filtrosAplicados(base)).toBe(0);
    expect(filtrosAplicados({ ...base, temporadas: ["verano"] })).toBe(1);
    expect(SIN_FILTROS.temporadas).toEqual([]);
  });

  it("§4.3 · el KPI dice cuánto sería sin agotar (y nada si la diferencia es 0)", () => {
    const k = kpisDe(CS, { anio: 2027, soloPiden: false, minLlegada: null, totalSinAgotar: totalSinAgotar(CS, MESES, P) });
    expect(renderToStaticMarkup(createElement(KpisNecesidades, { kpis: k, anio: 2027 }))).toContain("Sin agotar las líneas de temporada serían 1,350 u más.");
    const cero = kpisDe([t], { anio: 2027, soloPiden: false, minLlegada: null, totalSinAgotar: totalSinAgotar([t], MESES, P) });
    expect(renderToStaticMarkup(createElement(KpisNecesidades, { kpis: cero, anio: 2027 }))).not.toContain("Sin agotar");
  });

  it("§4.4 · el chip: texto, «cambiada» o «mixta», y el motivo para el lector", () => {
    const h = renderToStaticMarkup(createElement(ChipTemporada, { c: v, fines: P.temporada }));
    expect(h).toContain(">Verano<");
    expect(h).toContain('<span class="sr-only">Verano por la marca de su agrupación de estacionalidad; se agota en abr</span>');
    expect(renderToStaticMarkup(createElement(ChipTemporada, { c: { ...v, cambiada: true }, fines: P.temporada }))).toContain(">cambiada<");
    const mixta = { ...v, fila: { ...v.fila, temporada_mezcla: { verano: 80, invierno: 0, todo: 20 } } };
    expect(renderToStaticMarkup(createElement(ChipTemporada, { c: mixta, fines: P.temporada }))).toContain(">mixta<");
  });

  it("§4.4 · la tabla suma la columna «Temporada» y las notas de los meses", () => {
    const filas = agruparFilas(CS, { niveles: [], catalogo: CATALOGO, orden: { clave: "total", dir: "desc" }, ix });
    const h = renderToStaticMarkup(
      createElement(TablaNecesidades, {
        filas,
        meses: MESES,
        iDesde: 0,
        kPrima: "2026-12",
        anio: 2027,
        parametros: P,
        minLlegada: null,
        orden: { clave: "total", dir: "desc" },
        onOrdenar: () => {},
        onAlternar: () => {},
        onAbrir: () => {},
        vacio: null,
      }),
    );
    expect(h).toContain(">Temporada<");
    expect(h).toContain(">fuera de temp.<");
    expect(h).toContain(">hasta abr<");
    expect(h).toContain(">Todo el año<");
  });

  it("§4.1 · la barra: el bloque «Líneas de temporada» con sus controles; apagado, deshabilitados y con el porqué", () => {
    const res = resolverParametros({ ...URL_VACIA, ...TODA }, API);
    const pinta = (agotar: boolean, aviso: string | null = null) =>
      renderToStaticMarkup(
        createElement(BarraParametros, {
          pedidos: res.pedidos,
          base: "decidido_o_propuesto",
          incluyeSinOc: true,
          meses: API.meses,
          errores: {},
          validar: () => ({}),
          onCambiar: () => {},
          ultimoValido: null,
          abierto: true,
          onAlternar: () => {},
          predeterminados: API.predeterminados,
          difiere: false,
          onRestablecer: () => {},
          puedeGuardar: true,
          onGuardar: () => {},
          temporada: { valores: { ...res.temporada, agotar }, temporadas: TEMPORADAS_DEFECTO, aviso },
        }),
      );
    const h = pinta(true);
    expect(h).toContain(resumenTemporada(res.temporada));
    expect(h).toContain("Agotar las líneas de temporada");
    expect(h).toMatch(new RegExp(`<select[^>]*id="${ID_CAMPO.fin_ver}"`));
    expect(h).toMatch(new RegExp(`<select[^>]*id="${ID_CAMPO.fin_inv}"`));
    expect(h).toMatch(new RegExp(`<input[^>]*id="${ID_CAMPO.obj_fuera}"[^>]*value="5.0"`));
    expect(h).toContain("Con venta pareja, una línea pide cada 4 meses: 6 → 5 → 4 → 3 → se pide → 6");
    const apagada = pinta(false);
    expect(apagada).toContain(TEXTO_SIN_AGOTAR);
    expect(apagada).toMatch(new RegExp(`<select[^>]*id="${ID_CAMPO.fin_ver}"[^>]*disabled=""`));
    expect(apagada).toMatch(new RegExp(`<input[^>]*id="${ID_CAMPO.obj_fuera}"[^>]*disabled=""`));
    // Horizonte corto: el `summary` (lo que se ve plegado) no dice «se agotan».
    const corta = pinta(true, AVISO_HORIZONTE_CORTO_TEMPORADA);
    expect(corta).toContain(`>${RESUMEN_TEMPORADA_HORIZONTE_CORTO}</summary>`);
    expect(corta).not.toContain("se agotan (verano");
    expect(corta).toContain(AVISO_HORIZONTE_CORTO_TEMPORADA);
  });

  it("§4.6 · el panel: temporada, «Tratar como», columnas fuera, «Falta hasta el fin», venta baja, fin y diente de sierra", () => {
    const h = renderToStaticMarkup(
      createElement(PanelFlujo, {
        fila: v.fila,
        catalogo: CATALOGO,
        meses: MESES,
        extra: API.extra,
        parametros: parametrosConIndices(P, ix, "decidido_o_propuesto"),
        resultado: v.r,
        onAjustar: () => {},
        onQuitarAjustes: () => {},
        rol: "planner",
        onCerrar: () => {},
        temporada: { calculada: v, valores: P.temporada!, temporadas: TEMPORADAS_DEFECTO, correccion: null, onCorregir: () => {} },
      }),
    );
    expect(h).toContain("Temporada: Verano (marca de su agrupación de estacionalidad).");
    expect(h).toContain(">Tratar como<");
    expect(h).toContain(">Según la marca<");
    expect(h).toContain(`>${TEXTO_FUERA_TEMPORADA}<`);
    expect(h).toContain(`>${ROTULO_FALTA_FIN}<`);
    expect(h).toContain(`>${ROTULO_VENTA_BAJA}<`);
    expect(h).toContain(`>${TEXTO_FIN_TEMPORADA}<`);
    expect(h).toContain("Con venta pareja, una línea pide cada 4 meses");
    expect(h).toContain("pero la línea es de verano y se agota en abr: se sugieren 450 u, lo que falta hasta el fin.");
    expect(h).toContain("fuera de temporada, entre 3.0 y 5.0 sobre la venta baja");
  });
});
