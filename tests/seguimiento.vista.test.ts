import { describe, expect, it } from "vitest";
import { agregarNodos, ordenarNodos, resumenDe, sensibilidadDe, type ContextoArbol } from "@/lib/seguimiento/arbol";
import { armarFilas, rangosDeVentana, tiendasComparables } from "@/lib/seguimiento/filas";
import { parametrosApi, ventanaSeguimiento } from "@/lib/seguimiento/reglas";
import { revisarSchema } from "@/lib/seguimiento/esquemas";
import type { NodoSeguimientoApi, OpcionesSeguimientoApi, ResumenSeguimientoApi, RevisionApi, SeguimientoApi } from "@/lib/seguimiento/tipos-api";
import { MENOS } from "@/components/direccion/formato";
import { NAV_SECTIONS, puedeVerRuta, seccionesVisibles } from "@/lib/nav";
import { mesesAviso, vistaAvisoSeguimiento } from "@/components/seguimiento/vista-aviso";
import {
  accionDeError,
  alertasPorDiagnostico,
  aplicarCambio,
  avisosPagina,
  columnasSegmento,
  conColumnaRevision,
  consultaPagina,
  conteoDiagnosticos,
  cuerpoRevision,
  cubiertos,
  estadoAjustar,
  estadoVacio,
  FILTROS_DEFECTO,
  filasHistorial,
  filasTabla,
  fraseDiagnostico,
  insignia,
  leerFiltrosUrl,
  limpiarFiltrosTabla,
  ofreceRecargar,
  opcionesFiltro,
  opcionesReferencia,
  ORDEN_DEFECTO,
  particion,
  puedeConfirmar,
  puedeRevisar,
  rotuloSemaforo,
  siguienteOrden,
  tarjetas,
  TEXTO_OTRA_REFERENCIA,
  textoAnioTerminado,
  textoCobertura,
  textoContador,
  textoContadorNota,
  textoContexto,
  textoMeses,
  textoParametros,
  textoRevision,
  textoSensibilidad,
  textoVsAnteriorTienda,
  urlDetalle,
  urlRevisiones,
  urlSeguimiento,
  type FiltrosSeguimiento,
} from "../src/app/(app)/planificacion/seguimiento/vista";
import { CASACAS, CATALOGO, GEN_H, GEN_M, hechosSGA, JEANS, K, K_PRIMA, POLOS, publicadosHasta, R511, REF, REF_ARCHIVADA, referenciaSGA, SHORTS, TIENDAS, URB, ventaDe, Y } from "./seguimiento.fixture";

/**
 * Ficha 07i · vista pura de la página «Seguimiento mensual» y del aviso de fuera (§4.1 y §4.3), con el caso SG-A sintético (§6.1) armado con las
 * mismas funciones puras del backend: filtros en la URL (vista «grupos» por defecto), insignias (también «Plan corto» y «sin alerta: menos de 150 u»),
 * partición del Δ u, textos, estados vacíos (año terminado), «Confirmar» con 10 caracteres, «Ajustar» deshabilitado sin proyección en trabajo y
 * «cubierta por». Nada de datos reales.
 */

const ventana = ventanaSeguimiento({ anio: Y, k: K, kPrima: K_PRIMA, publicados: publicadosHasta(K_PRIMA) });
const rangos = rangosDeVentana(Y, ventana.mesesIdx) as NonNullable<ReturnType<typeof rangosDeVentana>>;
const SEGMENTOS = [{ clave: "mismas", nombre: "Mismas tiendas" }, { clave: R511, nombre: "R511 · nueva" }];
const HUELLA = "0123456789abcdef0123456789abcdef";
const GM_H = `${GEN_H}.${URB}`;
const GM_M = `${GEN_M}.${URB}`;

function nodosSGA(segmento = "red", ctx: Partial<ContextoArbol> = {}): NodoSeguimientoApi[] {
  const referencia = referenciaSGA();
  const comparables = tiendasComparables(TIENDAS, { desdeAnt: rangos.desdeAnt, hasta: rangos.ultimoDia });
  const mismas = referencia.bloques.mismas.map((t) => t.tienda_id).filter((t) => comparables.has(t));
  const armado = armarFilas({ referencia, venta: ventaDe(hechosSGA(), { tiendasMismas: mismas }), ventana, comparables });
  return ordenarNodos(agregarNodos(armado.filas, CATALOGO, segmento, { esPorDefecto: true, anioTerminado: false, segmentos: SEGMENTOS, ...ctx }));
}

function seguimiento(cambios: Partial<SeguimientoApi> = {}, nodos: NodoSeguimientoApi[] = nodosSGA()): SeguimientoApi {
  return {
    referencia: { id: REF, nombre: "Cierre sep 2026", estado: "cerrada", anio: Y, hasta_periodo: "2026-09", k: K, cerrada_at: "2026-10-05", cerrada_por_nombre: "Planner Uno", usa_compras: true, es_por_defecto: true },
    ventana: { meses: ["2026-10", "2026-11"], k_prima: K_PRIMA, hasta_ventana: "2026-11", huella_cargas: HUELLA, meses_faltantes: [], anio_terminado: false },
    segmento: "red",
    segmentos: [{ clave: "red", nombre: "Red", tipo: "red" }, { clave: "mismas", nombre: "Mismas tiendas", tipo: "mismas" }, { clave: R511, nombre: "R511 · nueva", tipo: "nueva" }],
    parametros: parametrosApi(),
    sensibilidad: sensibilidadDe(nodos),
    nodos,
    fuera_del_plan: { real_ventana: 12, tiendas: 1 },
    excluidas: { filas_sin_reparto: 0, anual: 0, real_ventana: 0 },
    resumen: resumenDe(nodos),
    avisos: [],
    ...cambios,
  };
}

const nodo = (nodos: readonly NodoSeguimientoApi[], ambito: NodoSeguimientoApi["ambito"], clave: string) => nodos.find((n) => n.ambito === ambito && n.clave === clave) as NodoSeguimientoApi;
const filtros = (c: Partial<FiltrosSeguimiento> = {}): FiltrosSeguimiento => ({ ...FILTROS_DEFECTO, ...c });
const params = (q: string) => new URLSearchParams(q);

describe("07i §4.1 · filtros en la URL", () => {
  it("sin parámetros: la por defecto, la red y la vista «Grupos»", () => {
    expect(leerFiltrosUrl(params(""))).toEqual(FILTROS_DEFECTO);
    expect(FILTROS_DEFECTO.vista).toBe("grupos");
    expect(consultaPagina(FILTROS_DEFECTO)).toBe("");
  });

  it("lee y escribe los nueve parámetros (?referencia=&segmento=&vista=&diagnostico=&sin_revisar=&genero=&mundo=&q=&gml=) en un orden fijo", () => {
    const q = `referencia=${REF_ARCHIVADA}&segmento=${R511}&vista=lineas&diagnostico=plan_corto&sin_revisar=1&genero=${GEN_H}&mundo=${URB}&q=polo&gml=${POLOS}`;
    const f = leerFiltrosUrl(params(q));
    expect(f).toEqual({ referencia: REF_ARCHIVADA, segmento: R511, vista: "lineas", diagnostico: "plan_corto", sin_revisar: true, genero: GEN_H, mundo: URB, q: "polo", gml: POLOS });
    expect(consultaPagina(f)).toBe(q);
    expect(leerFiltrosUrl(params(consultaPagina(f)))).toEqual(f);
  });

  it("descarta lo que no corresponde: segmento, vista, diagnóstico e ids raros", () => {
    const f = leerFiltrosUrl(params("referencia=abc&segmento=todas&vista=tabla&diagnostico=muy_mal&sin_revisar=si&genero=1&gml=x"));
    expect(f).toEqual(FILTROS_DEFECTO);
    expect(leerFiltrosUrl(params("segmento=mismas")).segmento).toBe("mismas");
  });

  it("cambiar de referencia vuelve a la red y cierra el detalle; elegir la por defecto quita `referencia` de la URL", () => {
    const f = filtros({ segmento: R511, gml: POLOS, vista: "lineas" });
    const otra = aplicarCambio(f, { referencia: REF_ARCHIVADA }, REF);
    expect(otra).toMatchObject({ referencia: REF_ARCHIVADA, segmento: "red", gml: null, vista: "lineas" });
    expect(aplicarCambio(otra, { referencia: REF }, REF).referencia).toBeNull();
    expect(aplicarCambio(f, { segmento: "mismas" }, REF)).toMatchObject({ segmento: "mismas", gml: POLOS });
  });

  it("«Limpiar filtros» quita diagnóstico, sin revisar, género, mundo y búsqueda, y conserva referencia, segmento, vista y detalle", () => {
    const f = filtros({ referencia: REF_ARCHIVADA, segmento: "mismas", vista: "lineas", diagnostico: "venta_floja", sin_revisar: true, genero: GEN_H, mundo: URB, q: "x", gml: POLOS });
    expect(limpiarFiltrosTabla(f)).toEqual({ ...FILTROS_DEFECTO, referencia: REF_ARCHIVADA, segmento: "mismas", vista: "lineas", gml: POLOS });
  });

  it("las URLs de la API: sin `referencia` = la por defecto; detalle solo con GML; historial de un nodo", () => {
    expect(urlSeguimiento(filtros())).toBe("/api/seguimiento?segmento=red");
    expect(urlSeguimiento(filtros({ referencia: REF_ARCHIVADA, segmento: R511 }))).toBe(`/api/seguimiento?referencia=${REF_ARCHIVADA}&segmento=${R511}`);
    expect(urlDetalle(filtros())).toBeNull();
    expect(urlDetalle(filtros({ gml: POLOS }))).toBe(`/api/seguimiento/detalle?segmento=red&gml_id=${POLOS}`);
    expect(urlRevisiones(REF, { ambito: "genero_mundo", clave: GM_H })).toBe(`/api/seguimiento/revisiones?referencia=${REF}&ambito=genero_mundo&clave=${encodeURIComponent(GM_H)}`);
  });
});

describe("07i §4.1 · insignias y semáforo (nunca solo color)", () => {
  it("los cuatro diagnósticos que alertan van con el tono del semáforo y su texto", () => {
    expect(insignia({ diagnostico: "plan_corto", semaforo: "ambar" })).toEqual({ texto: "Plan corto", detalle: "el plan pide menos de lo que se vende", tono: "aviso" });
    expect(insignia({ diagnostico: "venta_fuerte", semaforo: "rojo" })).toEqual({ texto: "Venta fuerte", detalle: "riesgo de quiebre", tono: "alerta" });
    expect(insignia({ diagnostico: "plan_inalcanzable", semaforo: "rojo" })).toEqual({ texto: "Plan inalcanzable", detalle: null, tono: "alerta" });
    expect(insignia({ diagnostico: "venta_floja", semaforo: "ambar" }).tono).toBe("aviso");
  });

  it("«En línea» verde; «Poco volumen» y «Sin plan» grises; un GML bajo el mínimo de u, gris con «sin alerta: menos de 150 u»", () => {
    expect(insignia({ diagnostico: "en_linea", semaforo: "verde" }).tono).toBe("exito");
    expect(insignia({ diagnostico: "poco_volumen", semaforo: "verde" })).toEqual({ texto: "Poco volumen", detalle: null, tono: "neutro" });
    expect(insignia({ diagnostico: "sin_plan", semaforo: "gris" }).tono).toBe("neutro");
    expect(insignia({ diagnostico: "plan_corto", semaforo: "ambar", bajo_minimo_u: true }, 150)).toEqual({ texto: "Plan corto", detalle: "sin alerta: menos de 150 u", tono: "neutro" });
  });

  it("el semáforo lleva icono y palabra; el ámbar usa el tono `aviso` del Badge", () => {
    expect(rotuloSemaforo("verde")).toEqual({ icono: "✓", palabra: "En margen", tono: "exito" });
    expect(rotuloSemaforo("ambar").tono).toBe("aviso");
    expect(rotuloSemaforo("rojo").palabra).toBe("Rojo");
    expect(rotuloSemaforo("gris").palabra).toBe("Sin plan");
  });

  it("las frases del diagnóstico (§5.4)", () => {
    expect(fraseDiagnostico("plan_inalcanzable")).toBe("Se vende a su ritmo de siempre, pero el plan pide para estos meses más de lo que suelen vender.");
    expect(fraseDiagnostico("poco_volumen", 300)).toBe("Plan de menos de 300 u en estos meses: se sigue en su género × mundo.");
  });

  it("con el caso SG-A: Polos «Plan inalcanzable» en alerta, Casacas «Poco volumen», Jeans «Plan corto» en alerta y Shorts «Plan corto» sin alerta por el mínimo de u", () => {
    const n = nodosSGA();
    const polos = nodo(n, "gml", POLOS);
    expect(polos).toMatchObject({ plan_ventana: 518, real_ventana: 366, desvio_u: -152, diagnostico: "plan_inalcanzable", semaforo: "rojo", alerta: true });
    expect(nodo(n, "gml", CASACAS).diagnostico).toBe("poco_volumen");
    expect(nodo(n, "gml", JEANS)).toMatchObject({ diagnostico: "plan_corto", alerta: true });
    const shorts = nodo(n, "gml", SHORTS);
    expect(shorts).toMatchObject({ diagnostico: "plan_corto", alerta: false, bajo_minimo_u: true });
    expect(insignia(shorts).detalle).toBe("sin alerta: menos de 150 u");
  });
});

describe("07i §4.1 · cifras y textos", () => {
  it("partición del Δ u de Polos: «−154 u por el plan · +2 u por la venta» (cada parte redondeada por separado)", () => {
    const p = particion(nodo(nodosSGA(), "gml", POLOS));
    expect(p.texto).toBe(`${MENOS}154 u por el plan · +2 u por la venta`);
    expect(p.difiereRedondeo).toBe(false);
    expect(particion({ desvio_u: 1, desvio_por_plan_u: 0.5, desvio_por_venta_u: 0.5 }).difiereRedondeo).toBe(true);
  });

  it("los parámetros y la sensibilidad (I6)", () => {
    const s = seguimiento();
    expect(textoParametros(s.parametros)).toBe("Alerta si la venta se aparta más de 5 % del plan (rojo desde 10 %); en una línea, solo si su plan de estos meses es de 300 u o más y el desvío llega a 150 u.");
    expect(textoSensibilidad([{ volumen_min_gml: 300, alertas_gml: 2 }, { volumen_min_gml: 600, alertas_gml: 1 }, { volumen_min_gml: 1000, alertas_gml: 1 }])).toBe(
      "Con un mínimo de 300 u salen 2 alertas de línea; con 600 u, 1; con 1,000 u, 1."
    );
    expect(textoSensibilidad([{ volumen_min_gml: 300, alertas_gml: 1 }])).toBe("Con un mínimo de 300 u sale 1 alerta de línea.");
  });

  it("la línea de contexto: plan, quién y cuándo lo cerró, datos hasta y los meses que se comparan", () => {
    expect(textoContexto(seguimiento())).toBe("Plan: «Cierre sep 2026» (cerrado el 05 oct 2026 por Planner Uno, datos hasta set 2026) · comparado con la venta publicada de oct–nov 2026");
    expect(textoMeses(["2026-10"])).toBe("oct 2026");
  });

  it("el selector de referencia: la por defecto primero y marcada «la que usa Compras»", () => {
    const op: OpcionesSeguimientoApi = {
      k_prima: K_PRIMA,
      por_defecto: { proyeccion_id: REF, motivo: "usa_compras" },
      elegibles: [
        { id: REF_ARCHIVADA, nombre: "Cierre jul 2026", estado: "archivada", hasta_periodo: "2026-07", cerrada_at: "2026-08-04", usa_compras: false },
        { id: REF, nombre: "Cierre sep 2026", estado: "cerrada", hasta_periodo: "2026-09", cerrada_at: "2026-10-05", usa_compras: true },
      ],
    };
    const o = opcionesReferencia(op);
    expect(o.map((x) => x.id)).toEqual([REF, REF_ARCHIVADA]);
    expect(o[0].etiqueta).toBe("Cierre sep 2026 · cerrada · datos hasta set 2026 · cerrada el 05 oct 2026 · la que usa Compras");
    expect(o[1].etiqueta).toBe("Cierre jul 2026 · archivada · datos hasta jul 2026 · cerrada el 04 ago 2026");
  });

  it("las tarjetas del total: desvío con su semáforo partido, «red comparable (mismas tiendas)» y el cierre «estimado»", () => {
    const n = nodosSGA();
    const t = tarjetas(nodo(n, "total", "total"), seguimiento());
    expect(t.map((x) => x.clave)).toEqual(["plan", "real", "desvio", "ritmo", "anterior", "cierre"]);
    const desvio = t.find((x) => x.clave === "desvio");
    expect(desvio?.semaforo).toBeDefined();
    expect(desvio?.lineas[0]).toMatch(/ u por el plan$/);
    expect(desvio?.lineas[1]).toMatch(/ u por la venta$/);
    expect(t.find((x) => x.clave === "anterior")?.lineas[0]).toBe("red comparable (mismas tiendas)");
    expect(t.find((x) => x.clave === "cierre")?.estimado).toBe(true);
  });

  it("el contador «N alertas sin revisar (R en rojo) · M revisadas» y las alertas por diagnóstico", () => {
    expect(textoContador({ alertas: 5, sin_revisar: 3, rojas_sin_revisar: 1, por_diagnostico: {} as never })).toBe("3 alertas sin revisar (1 en rojo) · 2 revisadas");
    expect(textoContador({ alertas: 1, sin_revisar: 1, rojas_sin_revisar: 0, por_diagnostico: {} as never })).toBe("1 alerta sin revisar (0 en rojo) · 0 revisadas");
    const por = alertasPorDiagnostico(nodosSGA());
    expect(por.find((x) => x.diagnostico === "plan_inalcanzable")?.n).toBeGreaterThanOrEqual(2);
    expect(por.find((x) => x.diagnostico === "plan_corto")?.n).toBeGreaterThanOrEqual(1);
  });

  it("las columnas «Δ %» por segmento solo en la red [P2]", () => {
    expect(columnasSegmento(seguimiento())).toEqual([
      { clave: "mismas", nombre: "mismas" },
      { clave: R511, nombre: "R511 · nueva" },
    ]);
    expect(columnasSegmento(seguimiento({ segmento: "mismas" }))).toEqual([]);
  });
});

describe("07i §4.1 · avisos y estados vacíos", () => {
  it("año terminado (I1): el aviso de la ficha, sin columna de revisión ni «Revisar»", () => {
    const n = nodosSGA("red", { anioTerminado: true });
    const s = seguimiento({ ventana: { ...seguimiento().ventana, meses: ["2026-10", "2026-11", "2026-12"], hasta_ventana: "2026-12", anio_terminado: true }, avisos: [{ codigo: "anio_terminado", mensaje: "x" }] }, n);
    expect(avisosPagina(s).arriba).toEqual([{ codigo: "anio_terminado", tono: "info", texto: "El año 2026 terminó: este seguimiento queda como consulta. El de 2027 empieza cuando se cierre su primera proyección." }]);
    expect(textoAnioTerminado(2026)).toContain("El año 2026 terminó");
    expect(conColumnaRevision(s)).toBe(false);
    expect(n.some((x) => x.alerta)).toBe(false);
    expect(n.every((x) => !puedeRevisar(x, s))).toBe(true);
  });

  it("ventana vacía: «Este plan ya tiene la venta hasta {mes}… cuando se publique {mes siguiente}»", () => {
    const s = seguimiento({ ventana: { meses: [], k_prima: "2026-09", hasta_ventana: null, huella_cargas: HUELLA, meses_faltantes: [], anio_terminado: false }, avisos: [{ codigo: "ventana_vacia", mensaje: "x" }] });
    expect(estadoVacio(s)).toEqual({ titulo: "No hay meses que seguir", detalle: "Este plan ya tiene la venta hasta set 2026: no hay meses que seguir. El seguimiento empieza cuando se publique oct 2026." });
    expect(avisosPagina(s).arriba).toEqual([]);
    expect(estadoVacio(seguimiento())).toBeNull();
    const dic = seguimiento({ referencia: { ...seguimiento().referencia, hasta_periodo: "2026-12" }, ventana: { ...s.ventana } });
    expect(estadoVacio(dic)?.detalle).toContain("cuando se publique ene 2027");
  });

  it("otra referencia: aviso informativo de la ficha; meses faltantes con el mes que falta y hasta dónde llega", () => {
    const s = seguimiento({
      referencia: { ...seguimiento().referencia, id: REF_ARCHIVADA, es_por_defecto: false, usa_compras: false },
      avisos: [
        { codigo: "otra_referencia", mensaje: "x" },
        { codigo: "meses_faltantes", mensaje: "x", cifras: { hueco: "2026-12", meses: "2027-01" } },
      ],
    });
    const { arriba } = avisosPagina(s);
    expect(arriba[0]).toEqual({ codigo: "otra_referencia", tono: "info", texto: TEXTO_OTRA_REFERENCIA });
    expect(arriba[1]).toEqual({ codigo: "meses_faltantes", tono: "aviso", texto: "Falta publicar dic 2026: el seguimiento llega hasta nov 2026." });
  });

  it("notas al pie: fuera del plan, sin reparto, sin fila en el plan (I5) y meses descuadrados (I3)", () => {
    const s = seguimiento({
      excluidas: { filas_sin_reparto: 2, anual: 340, real_ventana: 0 },
      avisos: [
        { codigo: "sin_fila_en_plan", mensaje: "x", cifras: { u: 40 } },
        { codigo: "meses_descuadrados", mensaje: "x", cifras: { filas: 1, u: 10 } },
        { codigo: "tienda_cerrada_en_ventana", mensaje: "T02 cerró en estos meses: su venta cuenta en el real, pero no entra en la comparación con el año anterior.", cifras: { tiendas: "T02" } },
      ],
    });
    expect(avisosPagina(s).notas).toEqual([
      "12 u vendidas en 1 tienda fuera del plan no entran al desvío.",
      "40 u vendidas sin fila en el plan cuentan en el real con plan 0.",
      "Los meses de 1 fila no suman su anual vigente: el plan anual que se usa es la suma de los meses (10 u de diferencia).",
      "T02 cerró en estos meses: su venta cuenta en el real, pero no entra en la comparación con el año anterior.",
      "2 filas sin reparto mensual (340 u del anual) quedan fuera.",
    ]);
  });

  it("nota de sin reparto con la venta de la ventana que queda fuera (QA 07i #2)", () => {
    const s = seguimiento({ excluidas: { filas_sin_reparto: 1, anual: 82, real_ventana: 13 } });
    expect(avisosPagina(s).notas).toContain("1 fila sin reparto mensual (82 u del anual y 13 u vendidas en la ventana) queda fuera.");
  });

  it("los errores de la lectura con su acción (§3.5)", () => {
    expect(accionDeError("sin_referencia")).toBe("ir_a_proyeccion");
    expect(accionDeError("referencia_no_elegible")).toBe("por_defecto");
    expect(accionDeError("referencia_no_encontrada")).toBe("por_defecto");
    expect(accionDeError("segmento_no_encontrado")).toBe("ver_red");
    expect(accionDeError("sin_mes")).toBe("ninguna");
    expect(accionDeError("lectura_lenta")).toBe("reintentar");
    expect(accionDeError(null)).toBe("reintentar");
  });
});

describe("07i §4.1 · filas de la tabla", () => {
  const n = nodosSGA();

  it("«Grupos» por defecto: total, géneros y género × mundo en árbol, con las líneas plegadas", () => {
    const filas = filasTabla(n, filtros(), ORDEN_DEFECTO, new Set());
    expect(filas.map((f) => f.nodo.ambito)).not.toContain("gml");
    expect(filas[0].nodo.ambito).toBe("total");
    expect(filas.map((f) => f.nivel)).toEqual(filas.map((f) => ({ total: 0, genero: 1, genero_mundo: 2, gml: 3 })[f.nodo.ambito]));
    const gmH = filas.find((f) => f.nodo.clave === GM_H);
    expect(gmH).toMatchObject({ tieneHijos: true, abierto: false, contexto: false });
    // Cada GM va debajo de su género.
    const i = (clave: string) => filas.findIndex((f) => f.nodo.clave === clave);
    expect(i(GM_H)).toBeGreaterThan(i(GEN_H));
    expect(i(GM_M)).toBeGreaterThan(i(GEN_M));
  });

  it("al desplegar un GM salen sus líneas debajo, ordenadas por |Δ u|", () => {
    const filas = filasTabla(n, filtros(), ORDEN_DEFECTO, new Set([GM_H]));
    const i = filas.findIndex((f) => f.nodo.clave === GM_H);
    expect(filas[i].abierto).toBe(true);
    expect(filas.slice(i + 1, i + 3).map((f) => f.nodo.clave)).toEqual([POLOS, CASACAS]);
    expect(filas[i + 1].nivel).toBe(3);
  });

  it("«Líneas»: solo GML, ordenados por |Δ u| de mayor a menor (Jeans +180, Polos −152…)", () => {
    const filas = filasTabla(n, filtros({ vista: "lineas" }), ORDEN_DEFECTO, new Set());
    expect(filas.every((f) => f.nodo.ambito === "gml" && f.nivel === 0)).toBe(true);
    const du = filas.map((f) => Math.abs(f.nodo.desvio_u));
    expect([...du].sort((a, b) => b - a)).toEqual(du);
    expect(filas[0].nodo.clave).toBe(JEANS);
  });

  it("todas las columnas se ordenan: la misma columna invierte el sentido; los textos empiezan de la A a la Z", () => {
    expect(siguienteOrden(ORDEN_DEFECTO, "desvio_u")).toEqual({ clave: "desvio_u", dir: "asc" });
    expect(siguienteOrden(ORDEN_DEFECTO, "nodo")).toEqual({ clave: "nodo", dir: "asc" });
    expect(siguienteOrden(ORDEN_DEFECTO, "plan_ventana")).toEqual({ clave: "plan_ventana", dir: "desc" });
    const porNombre = filasTabla(n, filtros({ vista: "lineas" }), { clave: "nodo", dir: "asc" }, new Set()).map((f) => f.nodo.nombre);
    expect(porNombre).toEqual([...porNombre].sort((a, b) => a.localeCompare(b, "es")));
    const porSegmento = filasTabla(n, filtros({ vista: "lineas" }), { clave: `seg:${R511}`, dir: "desc" }, new Set());
    expect(porSegmento.at(-1)?.nodo.por_segmento.find((s) => s.segmento === R511)?.desvio_plan_pct ?? null).toBeNull();
  });

  it("un filtro de diagnóstico en «Grupos» abre el GM con la línea que lo cumple y deja a los de arriba como contexto", () => {
    const filas = filasTabla(n, filtros({ diagnostico: "plan_corto" }), ORDEN_DEFECTO, new Set());
    const claves = filas.map((f) => f.nodo.clave);
    expect(claves).toContain(JEANS);
    expect(claves).toContain(SHORTS);
    expect(claves).not.toContain(POLOS);
    const gmM = filas.find((f) => f.nodo.clave === GM_M);
    expect(gmM?.abierto).toBe(true);
    expect(filas.find((f) => f.nodo.clave === "total")?.contexto).toBe(filas.find((f) => f.nodo.clave === "total")?.nodo.diagnostico !== "plan_corto");
  });

  it("«Solo sin revisar», género, mundo y búsqueda (sin tildes ni mayúsculas)", () => {
    const sinRevisar = filasTabla(n, filtros({ vista: "lineas", sin_revisar: true }), ORDEN_DEFECTO, new Set());
    expect(sinRevisar.map((f) => f.nodo.clave).sort()).toEqual([JEANS, POLOS].sort());
    expect(filasTabla(n, filtros({ vista: "lineas", genero: GEN_H }), ORDEN_DEFECTO, new Set()).map((f) => f.nodo.clave).sort()).toEqual([CASACAS, POLOS].sort());
    expect(filasTabla(n, filtros({ vista: "lineas", mundo: URB }), ORDEN_DEFECTO, new Set())).toHaveLength(4);
    expect(filasTabla(n, filtros({ vista: "lineas", q: "PÓLOS" }), ORDEN_DEFECTO, new Set()).map((f) => f.nodo.clave)).toEqual([POLOS]);
    const enGrupos = filasTabla(n, filtros({ genero: GEN_M }), ORDEN_DEFECTO, new Set());
    expect(enGrupos.find((f) => f.nodo.clave === "total")?.contexto).toBe(true);
    expect(enGrupos.some((f) => f.nodo.clave === GEN_H)).toBe(false);
  });

  it("los chips cuentan con los demás filtros puestos; los selectores salen de los nodos", () => {
    const c = conteoDiagnosticos(n, filtros({ vista: "lineas" }));
    expect(c.plan_corto).toBe(2);
    expect(c.poco_volumen).toBe(1);
    expect(c.plan_inalcanzable).toBe(1);
    expect(opcionesFiltro(n)).toEqual({ generos: [{ id: GEN_H, nombre: "H" }, { id: GEN_M, nombre: "M" }], mundos: [{ id: URB, nombre: "Urbano" }] });
  });
});

describe("07i §4.1 · revisión: columna, modal e historial", () => {
  const n = nodosSGA();
  const s = seguimiento();
  const polos = nodo(n, "gml", POLOS);
  const gmH = nodo(n, "genero_mundo", GM_H);
  const revisionGm = { id: "r1", accion: "confirmar" as const, usuario_nombre: "Planner Uno", created_at: "2026-12-01T15:00:00Z" };

  it("la columna «Revisión»: «Sin revisar», quién y cuándo, o «cubierta por {GM}» si es heredada (I7)", () => {
    expect(textoRevision(polos)).toEqual({ texto: "Sin revisar", detalle: null, tono: "alerta" });
    expect(textoRevision({ alerta: true, revision: { ...revisionGm, heredada_de: null } })).toEqual({ texto: "Plan confirmado", detalle: "Planner Uno · 01 dic 2026", tono: "exito" });
    expect(textoRevision({ alerta: true, revision: { ...revisionGm, heredada_de: { ambito: "genero_mundo", clave: GM_H, nombre: "H · Urbano" } } })).toEqual({
      texto: "cubierta por H · Urbano",
      detalle: "Plan confirmado · Planner Uno · 01 dic 2026",
      tono: "exito",
    });
    expect(textoRevision(nodo(n, "gml", CASACAS))).toBeNull();
  });

  it("«Revisar» solo en las alertas de la red de la por defecto con el año abierto", () => {
    expect(puedeRevisar(polos, s)).toBe(true);
    expect(puedeRevisar(nodo(n, "gml", SHORTS), s)).toBe(false);
    expect(puedeRevisar(polos, { ...s, segmento: "mismas" })).toBe(false);
    expect(puedeRevisar(polos, { ...s, referencia: { ...s.referencia, es_por_defecto: false } })).toBe(false);
    expect(conColumnaRevision({ ...s, segmento: R511 })).toBe(false);
    expect(conColumnaRevision(s)).toBe(true);
    expect(conColumnaRevision({ ...s, referencia: { ...s.referencia, es_por_defecto: false } })).toBe(false);
    expect(nodosSGA("mismas").some((x) => x.alerta)).toBe(false);
  });

  it("«Confirmar el plan» se habilita al llegar a 10 caracteres (sin contar espacios de los bordes) y el contador lo dice", () => {
    expect(puedeConfirmar("123456789")).toBe(false);
    expect(puedeConfirmar("  123456789  ")).toBe(false);
    expect(puedeConfirmar("1234567890")).toBe(true);
    expect(puedeConfirmar("x".repeat(501))).toBe(false);
    expect(textoContadorNota("hola")).toBe("4 de 500 caracteres · mínimo 10 para confirmar (faltan 6)");
    expect(textoContadorNota("una nota suficiente")).toBe("19 de 500 caracteres · mínimo 10 para confirmar");
  });

  it("el cuerpo del POST lleva la ventana y la huella que se ven y cumple `revisarSchema`; confirmar con nota corta no", () => {
    const cuerpo = cuerpoRevision({ s, nodo: gmH, accion: "confirmar", nota: "  El anual de polos salió del crecimiento viejo  " });
    expect(cuerpo).toEqual({ referencia_id: REF, ambito: "genero_mundo", clave: GM_H, accion: "confirmar", nota: "El anual de polos salió del crecimiento viejo", hasta_ventana: "2026-11", huella_cargas: HUELLA });
    expect(revisarSchema.safeParse(cuerpo).success).toBe(true);
    const ajustar = cuerpoRevision({ s, nodo: polos, accion: "ajustar", nota: "   " });
    expect(ajustar).not.toHaveProperty("nota");
    expect(revisarSchema.safeParse(ajustar).success).toBe(true);
    expect(revisarSchema.safeParse(cuerpoRevision({ s, nodo: polos, accion: "confirmar", nota: "corta" })).success).toBe(false);
  });

  it("«Ajustar» deshabilitado sin proyección en trabajo del año, con el motivo de la ficha (M4)", () => {
    expect(estadoAjustar(s)).toEqual({ habilitado: true, motivo: null });
    const sin = seguimiento({ avisos: [{ codigo: "sin_proyeccion_en_trabajo", mensaje: "x", cifras: { anio: Y } }] });
    expect(estadoAjustar(sin)).toEqual({ habilitado: false, motivo: "No hay una proyección en trabajo de 2026: crea una copia de la cerrada en Proyección para ajustar el plan." });
    expect(avisosPagina(sin).arriba[0]).toMatchObject({ codigo: "sin_proyeccion_en_trabajo", tono: "info" });
  });

  it("la revisión de un GM cubre a sus líneas en alerta con el mismo diagnóstico (I7); la del total no cubre a nadie", () => {
    const c = cubiertos(n, gmH);
    expect(c.map((x) => x.clave)).toEqual([POLOS]);
    expect(textoCobertura(gmH, c.length)).toBe("Esta revisión cubre también a 1 línea de este grupo con el mismo diagnóstico.");
    expect(textoCobertura(nodo(n, "genero", GEN_H), 2)).toBe("Esta revisión cubre también a 2 líneas o grupos de este género con el mismo diagnóstico.");
    expect(cubiertos(n, nodo(n, "total", "total"))).toEqual([]);
    expect(textoCobertura(polos, 0)).toBeNull();
  });

  it("los 409 ofrecen «Volver a cargar»; la nota corta y la cola llena, no", () => {
    for (const c of ["datos_cambiados", "sin_alerta", "no_es_por_defecto", "anio_terminado", "sin_proyeccion_en_trabajo", "nodo_no_encontrado"]) expect(ofreceRecargar(c)).toBe(true);
    expect(ofreceRecargar("nota_corta")).toBe(false);
    expect(ofreceRecargar("lectura_lenta")).toBe(false);
    expect(ofreceRecargar(null)).toBe(false);
  });

  it("el historial: quién, cuándo, acción, nota, ventana y cifras de la foto; la vigente marcada y la del GM que cubre a la línea", () => {
    const foto = { ...gmH, meses: ["2026-10", "2026-11"], k_prima: K_PRIMA, hasta_periodo: "2026-09", parametros: parametrosApi() };
    const rev: RevisionApi = { ...revisionGm, ambito: "genero_mundo", clave: GM_H, nombre: "H · Urbano", hasta_ventana: "2026-11-01", nota: "Se corrige en la mesa", diagnostico: "plan_inalcanzable", semaforo: "rojo", foto, vigente: true };
    const [f] = filasHistorial([rev], { ambito: "gml", clave: POLOS });
    expect(f).toMatchObject({ quien: "Planner Uno", cuando: "01 dic 2026", accion: "Plan confirmado", nota: "Se corrige en la mesa", ventana: "oct–nov 2026", diagnostico: "Plan inalcanzable", vigente: true });
    expect(f.cifras).toBe(`Plan 800 u · real 666 u · ${MENOS}16.7 % · ritmo 654 u`);
    expect(f.deOtro).toBe("De H · Urbano (el grupo), que la cubre con el mismo diagnóstico");
    expect(filasHistorial([rev], { ambito: "genero_mundo", clave: GM_H })[0].deOtro).toBeNull();
  });

  it("detalle por tienda: una tienda no comparable dice «no comparable»", () => {
    const sinFechas = { fecha_apertura: null, fecha_cierre: null };
    expect(textoVsAnteriorTienda({ comparable: false, vs_anterior_pct: null, ...sinFechas })).toBe("no comparable");
    expect(textoVsAnteriorTienda({ comparable: true, vs_anterior_pct: 3, ...sinFechas })).toBe("+3.0 %");
    expect(textoVsAnteriorTienda({ comparable: false, vs_anterior_pct: null, fecha_apertura: "2025-10-15", fecha_cierre: null })).toMatch(/^no comparable: abrió el /);
    expect(textoVsAnteriorTienda({ comparable: false, vs_anterior_pct: null, fecha_apertura: "2020-01-01", fecha_cierre: "2026-10-20" })).toMatch(/^no comparable: cerró el /);
  });
});

describe("07i §4.3 · aviso fuera de la página", () => {
  const ok: ResumenSeguimientoApi = { estado: "ok", referencia_id: REF, referencia_nombre: "Cierre sep 2026", k_prima: K_PRIMA, hasta_ventana: "2026-11", meses: ["2026-10", "2026-11"], alertas: 5, sin_revisar: 3, rojas_sin_revisar: 1 };

  it("con desvíos sin revisar: «Seguimiento mensual: N desvíos del plan sin revisar (R en rojo) con la venta de {meses}.» y enlace a la página", () => {
    expect(vistaAvisoSeguimiento(ok)).toEqual({ tipo: "aviso", texto: "Seguimiento mensual: 3 desvíos del plan sin revisar (1 en rojo) con la venta de oct–nov 2026.", enlace: "/planificacion/seguimiento" });
    expect(vistaAvisoSeguimiento({ ...ok, sin_revisar: 1, rojas_sin_revisar: 0 })).toMatchObject({ texto: "Seguimiento mensual: 1 desvío del plan sin revisar (0 en rojo) con la venta de oct–nov 2026." });
    expect(mesesAviso(["2026-12"])).toBe("dic 2026");
  });

  it("en cualquier otro estado no pinta nada", () => {
    expect(vistaAvisoSeguimiento({ ...ok, sin_revisar: 0, rojas_sin_revisar: 0 })).toEqual({ tipo: "nada" });
    for (const estado of ["sin_referencia", "ventana_vacia", "anio_terminado", "no_disponible"] as const) expect(vistaAvisoSeguimiento({ estado })).toEqual({ tipo: "nada" });
    expect(vistaAvisoSeguimiento(null)).toEqual({ tipo: "nada" });
  });
});

describe("07i §4.1 · menú", () => {
  it("«Seguimiento mensual» va justo después de «Mesa de decisión anual» en Planificación · Decidir (07j §4.8), sin pendiente, solo para admin y planner", () => {
    const planificacion = NAV_SECTIONS.find((s) => s.title === "Planificación · Decidir");
    const hrefs = planificacion?.links.map((l) => l.href) ?? [];
    expect(hrefs.indexOf("/planificacion/seguimiento")).toBe(hrefs.indexOf("/planificacion/mesa") + 1);
    const l = planificacion?.links.find((x) => x.href === "/planificacion/seguimiento");
    expect(l?.label).toBe("Seguimiento mensual");
    expect(l?.pendiente).toBeUndefined();
    expect(puedeVerRuta("admin", "/planificacion/seguimiento")).toBe(true);
    expect(puedeVerRuta("planner", "/planificacion/seguimiento")).toBe(true);
    expect(puedeVerRuta("comprador", "/planificacion/seguimiento")).toBe(false);
    expect(seccionesVisibles("comprador").flatMap((s) => s.links).some((x) => x.href === "/planificacion/seguimiento")).toBe(false);
  });
});
