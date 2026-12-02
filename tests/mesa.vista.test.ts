import { describe, expect, it } from "vitest";
import { ajustesSchema, aprobarLaminaSchema, importarSchema, retirarSchema } from "@/lib/mesa/esquemas";
import { NAV_SECTIONS, puedeVerRuta, seccionesVisibles } from "@/lib/nav";
import type { DecisionPrototipo, LaminaPrototipo } from "@/lib/mesa/esquemas";
import {
  accionDeError,
  accionDeErrorLamina,
  agrupacionesVivas,
  ajustesTiendas,
  aplicarCambio,
  avisosBarra,
  calcularLamina,
  chipEstado,
  consultaPagina,
  cuerpoAjustes,
  cuerpoAprobar,
  cuerpoRetirar,
  eleccionInicial,
  FILTROS_DEFECTO,
  filtrarLista,
  geometriaTiendas,
  guardarPideDialogo,
  kpisMesa,
  laminaViva,
  leerEntero,
  leerFiltrosUrl,
  leerParametrosJson,
  leerPct,
  lineaCifrasItem,
  mesCorto,
  muestraSelectorAnio,
  nombreApertura,
  opcionesFuente,
  parametrosCambiados,
  parametrosIguales,
  puedeRepetir,
  sinCorridaConVigente,
  sinCorridaMotor,
  SIN_EDICIONES,
  TEXTO_GRUPOS_GMLE,
  TEXTO_SIN_CORRIDA_GUARDADO,
  textoAprobacion,
  textoContexto,
  textoCorridaGuardado,
  textoCorridaTabla,
  totalVigenteVivo,
  urlEstado,
  urlLamina,
  urlMesa,
  urlOpciones,
  vecinos,
  versionesCambiadas,
  versionesDeLista,
  volverAlMixBase,
  volverAPropuesta,
  type Ediciones,
  type Eleccion,
} from "../src/app/(app)/planificacion/mesa/vista";
import {
  claveVistaPrevia,
  cuerpoImportar,
  decisionesDeArchivo,
  decisionesValidas,
  ELECCIONES_VACIAS,
  malClasificadosPropuestos,
  motivosNoImportar,
  textoOmitido,
  textoResultado,
  usuariosDelPrototipo,
  usuariosSinPerfil,
  type PrototipoLeido,
} from "../src/app/(app)/administracion/mesa-importar/vista";
import { detalle, detalleAprobada, ID, lista, mesa, opciones, PARAMETROS, Y } from "./mesa.pantalla.fixture";
import { agrupacionEnCero, celdaSegura, hojasMesa, nombreArchivoMesa } from "@/lib/mesa/excel";
import { cobertura } from "@/lib/mesa/stock";
import {
  coberturaTotalViva,
  coberturaViva,
  ETIQUETA_ESTADO_LOGISTICO,
  posicionVentana,
  textoCobertura,
  titulosStock,
  urlExportar,
  ventanaAgrupacion,
  ventanaTotal,
} from "../src/app/(app)/planificacion/mesa/vista-stock";
import { detalleConStock, detalleInfantil, exportar, STOCK } from "./mesa.stock.pantalla.fixture";

/**
 * Ficha 07j E1a · vista pura de la «Mesa de decisión anual» (§4.1 a §4.6) y del importador, con cifras sintéticas (T1–T5, G1, Alfa y Beta; §6.1 A a C):
 * filtros en la URL, lista y orden, KPIs, tabla por tienda con «—» y totales, ajustes en vivo, mix en vivo, bloque de decisión y cuerpos que la API
 * acepta (se validan con los esquemas reales de `src/lib/mesa/esquemas.ts`). Al final, E1b: stock, llegadas, ventana flotante y Excel.
 */

const CTX = { anio: Y, apertura: "Tienda Cinco" };
const ed = (e: Partial<Ediciones>): Ediciones => ({ ...SIN_EDICIONES, ...e });

describe("filtros en la URL (§4.1)", () => {
  it("sin parámetros: Hombre, todas, pestaña Mesa, año de k' (null)", () => {
    expect(leerFiltrosUrl(new URLSearchParams(""))).toEqual(FILTROS_DEFECTO);
    expect(consultaPagina(FILTROS_DEFECTO)).toBe("");
  });
  it("ida y vuelta con todos los parámetros, en orden fijo", () => {
    const q = `anio=2025&grupo=mujer&estado=pendientes&mundo=${ID.MUNDO_URB}&q=polo&lamina=m-urbano-polos&proyeccion=${ID.PROY}&pestana=corridas`;
    const f = leerFiltrosUrl(new URLSearchParams(q));
    expect(f).toEqual({ anio: 2025, grupo: "mujer", estado: "pendientes", mundo: ID.MUNDO_URB, q: "polo", lamina: "m-urbano-polos", proyeccion: ID.PROY, pestana: "corridas", gml: null, accion: null });
    expect(consultaPagina(f)).toBe(q);
  });
  it("valores inválidos vuelven al defecto (grupo, estado, lámina que no es slug, proyección que no es uuid, año fuera de rango)", () => {
    const f = leerFiltrosUrl(new URLSearchParams("anio=1999&grupo=bebe&estado=x&lamina=No%20Slug&proyeccion=abc&pestana=otra"));
    expect(f).toEqual(FILTROS_DEFECTO);
  });
  it("cambiar de grupo quita el mundo y la lámina; cambiar de año quita también la proyección; el año de k' no se escribe", () => {
    const f = { ...FILTROS_DEFECTO, mundo: ID.MUNDO_URB, lamina: "h-urbano-polos", proyeccion: ID.PROY };
    expect(aplicarCambio(f, { grupo: "mujer" })).toMatchObject({ grupo: "mujer", mundo: null, lamina: null, proyeccion: ID.PROY });
    expect(aplicarCambio(f, { anio: 2025 }, 2026)).toMatchObject({ anio: 2025, lamina: null, proyeccion: null });
    expect(aplicarCambio({ ...f, anio: 2025 }, { anio: 2026 }, 2026).anio).toBeNull();
  });
  it("las URLs de la API llevan el año (I12) y no mandan los filtros de la lista", () => {
    const f = { ...FILTROS_DEFECTO, anio: 2025, estado: "aprobadas" as const, q: "x", lamina: "h-urbano-polos", proyeccion: ID.PROY };
    expect(urlOpciones(f)).toBe("/api/mesa/opciones?anio=2025");
    expect(urlOpciones(FILTROS_DEFECTO)).toBe("/api/mesa/opciones");
    expect(urlMesa(f)).toBe(`/api/mesa?anio=2025&grupo=hombre&proyeccion=${ID.PROY}`);
    expect(urlLamina(f, true)).toBe(`/api/mesa/laminas/h-urbano-polos?anio=2025&proyeccion=${ID.PROY}&comparar=vigente`);
    expect(urlLamina(FILTROS_DEFECTO)).toBeNull();
    expect(urlEstado(f)).toBe("/api/mesa/estado?anio=2025&grupo=hombre");
  });
});

describe("lista (§4.3)", () => {
  it("filtra por estado, mundo y texto (título, mundo o GML, sin tildes) sin cambiar el orden del servidor", () => {
    const l = lista();
    expect(filtrarLista(l, { estado: "todas", mundo: null, q: "" }).map((x) => x.id)).toEqual(l.map((x) => x.id));
    expect(filtrarLista(l, { estado: "pendientes", mundo: null, q: "" }).map((x) => x.id)).toEqual(["h-urbano-polos", "h-urbano-jeans", "h-otras"]);
    expect(filtrarLista(l, { estado: "aprobadas", mundo: null, q: "" }).map((x) => x.id)).toEqual(["h-ri-camisas"]);
    expect(filtrarLista(l, { estado: "con_luis", mundo: null, q: "" }).map((x) => x.id)).toEqual(["h-ri-camisas"]);
    expect(filtrarLista(l, { estado: "todas", mundo: ID.MUNDO_URB, q: "" }).map((x) => x.id)).toEqual(["h-urbano-polos", "h-urbano-jeans"]);
    expect(filtrarLista(l, { estado: "todas", mundo: null, q: "alfa" }).map((x) => x.id)).toEqual(["h-urbano-jeans"]);
    expect(filtrarLista(l, { estado: "todas", mundo: null, q: "ninas" }).map((x) => x.id)).toEqual(["h-otras"]);
  });
  it("cada ítem: «2027 tiendas: C · V» y L solo con Luis; chip Pendiente / Aprobada con sufijo", () => {
    const [polos, camisas] = lista();
    expect(lineaCifrasItem(polos, Y)).toBe("2027 tiendas: C 2,497 · V 2,400");
    expect(lineaCifrasItem({ ...camisas, siguiente: { ...camisas.siguiente, luis: 2300 } }, Y)).toBe("2027 tiendas: C 2,497 · V 2,400 · L 2,300");
    expect(chipEstado("pendiente").texto).toBe("Pendiente");
    expect(chipEstado("aprobada")).toEqual({ texto: "Aprobada", tono: "exito" });
    expect(chipEstado("aprobada_con_cambios").texto).toBe("Aprobada · con cambios sin aprobar");
    expect(chipEstado("desactualizada").texto).toBe("Aprobada · desactualizada");
  });
  it("«Anterior» y «Siguiente pendiente» recorren la lista filtrada (vuelve al principio)", () => {
    const l = lista();
    expect(vecinos(l, "h-urbano-polos")).toEqual({ anterior: null, siguientePendiente: "h-urbano-jeans" });
    expect(vecinos(l, "h-ri-camisas")).toEqual({ anterior: "h-urbano-polos", siguientePendiente: "h-urbano-jeans" });
    expect(vecinos(l, "h-otras")).toEqual({ anterior: "h-urbano-jeans", siguientePendiente: "h-urbano-polos" });
    expect(vecinos([l[1]], "h-ri-camisas")).toEqual({ anterior: null, siguientePendiente: null });
  });
});

describe("barra superior (§4.2)", () => {
  it("KPIs con el nombre de la apertura y siempre por separado (R8)", () => {
    const k = kpisMesa(mesa(), Y, nombreApertura(opciones().aperturas));
    expect(k.map((x) => [x.titulo, x.valor])).toEqual([
      ["Aprobadas", "1 / 4"],
      ["2027 Claudio · tiendas + Tienda Cinco", "12,000 + 1,200"],
      ["2027 Vector2 · tiendas + Tienda Cinco", "11,500 + 1,100"],
      ["2027 aprobado · tiendas + Tienda Cinco", "1,800 + 150"],
    ]);
    expect(nombreApertura([])).toBe("aperturas");
  });
  it("línea de contexto: corte, fecha de la corrida, motor y la proyección de Vector2", () => {
    expect(textoContexto(opciones(), mesa())).toBe("Claudio con venta hasta nov-26 (corrida del 02 dic 2026, motor v1) · Vector2: Proyección 2026 en trabajo (calculada el 30 nov 2026, 10:00)");
    expect(textoContexto(opciones(), mesa({ proyeccion: null, corrida: null }))).toBe("Sin corrida de Claudio · Vector2: sin proyección en trabajo del año");
    expect(mesCorto("2026-11")).toBe("nov-26");
  });
  it("avisos: mes nuevo con «Recalcular» (no en solo lectura), GML sin lámina con enlace y sin proyección en trabajo", () => {
    const o = opciones({
      avisos: [
        { codigo: "mes_nuevo", texto: "Hay un mes nuevo publicado (dic-26): recalcular Claudio", nivel: "atencion" },
        { codigo: "sin_corrida_motor", texto: "x", nivel: "atencion" },
      ],
      gml_sin_lamina: [{ gml_id: ID.Ga, nombre: "URBANO · BETA", genero: "Hombre", venta: 500 }],
      proyecciones: [],
    });
    const a = avisosBarra(o);
    expect(a.map((x) => [x.codigo, x.accion])).toEqual([
      ["mes_nuevo", "recalcular"],
      ["gml_sin_lamina", "ver_laminas"],
      ["sin_proyeccion", null],
    ]);
    expect(a[1].texto).toBe("1 GML con venta no están en ninguna lámina y no deberían.");
    expect(avisosBarra({ ...o, solo_lectura: true })[0].accion).toBeNull();
    expect(sinCorridaMotor(o)).toBe(true);
    expect(sinCorridaMotor(opciones())).toBe(false);
    expect(sinCorridaMotor(opciones({ corridas: opciones().corridas.filter((c) => c.origen === "prototipo") }))).toBe(true);
  });
  it("el selector de año solo con más de un año", () => {
    expect(muestraSelectorAnio(opciones())).toBe(false);
    expect(muestraSelectorAnio(opciones({ anios: [2025, 2026] }))).toBe(true);
  });
});

describe("tabla por tienda en vivo (§4.4.3, caso B)", () => {
  it("sin ajustes: tiendas actuales 2 577 / 2 497, apertura 300, total 2 797; «—» donde no hay historia", () => {
    const v = laminaViva(detalle(), SIN_EDICIONES);
    expect(v.totales).toMatchObject({ cierre: 2577, siguiente: 2497, aperturas: 300, totalSiguiente: 2797 });
    expect(v.claudio).toEqual({ cierre: 2577, siguiente: 2497 });
    expect(v.tiendas[3].t.historia[0]).toBeNull();
    expect(v.totales.vsMismoPeriodo).not.toBeNull();
  });
  it("T1 2027 de 1 297 a 1 100 y la apertura de 300 a 360: tiendas 2 300, apertura 360, total 2 660; la opción Claudio dice 2 300", () => {
    const d = detalle();
    const e = ed({ siguiente: { [ID.T1]: "1,100", [ID.T5]: "360" } });
    const v = laminaViva(d, e);
    expect(v.totales).toMatchObject({ siguiente: 2300, aperturas: 360, totalSiguiente: 2660 });
    expect(v.tiendas[0].siguiente).toMatchObject({ final: 1100, cambiada: true, editada: true });
    expect(v.tiendasSinGuardar).toBe(true);
    const ops = opcionesFuente(d, v, eleccionInicial(d), "siguiente", CTX);
    expect(ops.find((o) => o.fuente === "claudio")?.valor).toBe(2300);
    // Vaciar la celda de T1 vuelve a la propuesta: 2 497.
    const v2 = laminaViva(d, ed({ siguiente: { [ID.T1]: "", [ID.T5]: "360" } }));
    expect(v2.totales.siguiente).toBe(2497);
    expect(v2.tiendas[0].siguiente.final).toBe(1297);
  });
  it("valida «Escribe un número entero de 0 en adelante»: la celda con error no cuenta y bloquea guardar y aprobar", () => {
    expect(leerEntero("-3").error).toBe("Escribe un número entero de 0 en adelante.");
    expect(leerEntero("12.5").error).not.toBeNull();
    expect(leerEntero(" 1 200 ")).toEqual({ valor: 1200, error: null });
    expect(leerEntero("")).toEqual({ valor: null, error: null });
    const v = laminaViva(detalle(), ed({ cierre: { [ID.T2]: "abc" } }));
    expect(v.errores).toBe(true);
    expect(v.totales.cierre).toBe(2577);
  });
  it("«Volver a la propuesta» vacía lo guardado y lo escrito; los ajustes que se mandan son el estado completo con null en lo vaciado", () => {
    const d = detalle();
    d.tiendas[1].siguiente = { ...d.tiendas[1].siguiente, ajustado: 600, final: 600 };
    const e = volverAPropuesta(d, ed({ siguiente: { [ID.T1]: "1100" } }));
    expect(e.siguiente).toEqual({ [ID.T2]: "" });
    expect(ajustesTiendas(laminaViva(d, e))).toEqual({ cierre: {}, siguiente: { [ID.T2]: null } });
    expect(ajustesTiendas(laminaViva(d, ed({ siguiente: { [ID.T1]: "1100" } })))).toEqual({ cierre: {}, siguiente: { [ID.T1]: 1100, [ID.T2]: 600 } });
  });
  it("una tienda que cierra en Y suma en el cierre pero no en Y+1 ni se manda su Y+1", () => {
    const d = detalle();
    d.tiendas.push({ ...d.tiendas[0], tienda_id: ID.T6, codigo: "T6", cierra_en_y: true, cierre: { propuesto: 100, ajustado: null, final: 100 }, siguiente: { propuesto: null, ajustado: null, final: null, vs_cierre: null, vs_anterior: null } });
    const v = laminaViva(d, ed({ siguiente: { [ID.T6]: "50" } }));
    expect(v.totales.cierre).toBe(2677);
    expect(v.totales.siguiente).toBe(2497);
    expect(ajustesTiendas(v).siguiente[ID.T6]).toBeUndefined();
  });
  it("sin Vector2 de la apertura y sin cifra: falta la apertura (I7) y aprobar se bloquea con el texto de la API", () => {
    const d = detalle({ aperturas: [{ tienda_id: ID.T5, codigo: "T5", nombre: "Tienda Cinco", abre: null, vector2: null, ajustado: null, final: null, aprobado: null }] });
    const c = calcularLamina(d, SIN_EDICIONES, eleccionInicial(d), CTX);
    expect(c.viva.faltaApertura?.a.codigo).toBe("T5");
    expect(c.motivos).toContain("Escribe la cifra de Tienda Cinco 2027: no hay Vector2 de donde tomarla.");
    const c2 = calcularLamina(d, ed({ siguiente: { [ID.T5]: "0" } }), eleccionInicial(d), CTX);
    expect(c2.viva.faltaApertura).toBeNull();
    expect(c2.motivos).toEqual([]);
  });
  it("gráfico: barras Y−1 / cierre / Y+1 por tienda y la apertura solo con Y+1", () => {
    const g = geometriaTiendas(laminaViva(detalle(), SIN_EDICIONES));
    expect(g.grupos.map((x) => x.rotulo)).toEqual(["T1", "T2", "T3", "T4", "T5"]);
    expect(g.grupos[0].barras.map((b) => b.serie)).toEqual(["anterior", "cierre", "siguiente"]);
    expect(g.grupos[4].barras.map((b) => b.serie)).toEqual(["siguiente"]);
    expect(g.grupos[4].apertura).toBe(true);
    for (const gr of g.grupos) for (const b of gr.barras) expect(b.alto).toBeGreaterThanOrEqual(0);
  });
});

describe("bloque de decisión (§4.4.2)", () => {
  it("por defecto la fuente aprobada o Claudio; % del cierre frente al real de Y−1 y de Y+1 frente al cierre Claudio en pantalla", () => {
    const d = detalle();
    expect(eleccionInicial(d)).toEqual({ cierre: "claudio", siguiente: "claudio", manualCierre: "", manualSiguiente: "", nota: "" });
    expect(eleccionInicial(detalle({ cierre: { ...d.cierre, fuente_aprobada: "manual", aprobado: 2600 } })).manualCierre).toBe("2600");
    const v = laminaViva(d, SIN_EDICIONES);
    const c = opcionesFuente(d, v, eleccionInicial(d), "cierre", CTX);
    expect(c.find((o) => o.fuente === "claudio")?.pct).toBe("+30.2 %"); // 2 577 ÷ 1 980 − 1
    const s = opcionesFuente(d, v, eleccionInicial(d), "siguiente", CTX);
    expect(s.find((o) => o.fuente === "vector2")).toMatchObject({ valor: 2400, nota: "sin Tienda Cinco" });
    expect(s.find((o) => o.fuente === "claudio")?.pct).toBe("−3.1 %"); // 2 497 ÷ 2 577 − 1
    expect(s.find((o) => o.fuente === "claudio")?.pct2).toBe("+26.1 %"); // 2 497 ÷ 1 980 − 1
  });
  it("Luis: «sin plan» sin plan, «referencia del grupo» si su grupo abarca varias láminas, «no consta si trae {apertura}» con desconocido", () => {
    const d = detalle();
    const v = laminaViva(d, SIN_EDICIONES);
    expect(opcionesFuente(d, v, eleccionInicial(d), "siguiente", CTX).find((o) => o.fuente === "luis")).toMatchObject({ habilitada: false, nota: "sin plan" });
    const luis = { grupo: "g", laminas_del_grupo: ["a", "b"], real_anterior: 1, real_ytd: 1, cierre: 2400, siguiente: 2450, elegible: false, incluye_aperturas: "desconocido" as const, archivo: "luis.xlsx" };
    const conLuis = detalle({ luis, siguiente: { ...d.siguiente, luis: 2450, luis_nota: "no_consta_aperturas" } });
    expect(opcionesFuente(conLuis, v, eleccionInicial(conLuis), "siguiente", CTX).find((o) => o.fuente === "luis")).toMatchObject({ habilitada: false, nota: "referencia del grupo", valor: 2450 });
    const elegible = detalle({ luis: { ...luis, elegible: true }, siguiente: { ...d.siguiente, luis: 2450, luis_nota: "no_consta_aperturas" } });
    expect(opcionesFuente(elegible, v, eleccionInicial(elegible), "siguiente", CTX).find((o) => o.fuente === "luis")).toMatchObject({ habilitada: true, nota: "no consta si trae Tienda Cinco" });
  });
  it("«Otra cifra» exige valor y nota de 10 o más; sin Vector2 su opción no se puede elegir", () => {
    const d = detalle();
    const e: Eleccion = { ...eleccionInicial(d), siguiente: "manual" };
    expect(calcularLamina(d, SIN_EDICIONES, e, CTX).motivos).toEqual(["Escribe la otra cifra.", "Con otra cifra (o al retirar) la nota es obligatoria: al menos 10 caracteres."]);
    expect(calcularLamina(d, SIN_EDICIONES, { ...e, manualSiguiente: "2600", nota: "Plan comercial nuevo" }, CTX).motivos).toEqual([]);
    const sinV2 = detalle({ siguiente: { ...d.siguiente, vector2: null } });
    expect(opcionesFuente(sinV2, laminaViva(sinV2, SIN_EDICIONES), e, "siguiente", CTX).find((o) => o.fuente === "vector2")).toMatchObject({ habilitada: false, nota: "sin proyección en trabajo" });
  });
  it("solo lectura (año anterior, I12) o sin corrida: no editable", () => {
    expect(calcularLamina(detalle({ solo_lectura: true }), SIN_EDICIONES, eleccionInicial(detalle()), CTX)).toMatchObject({ editable: false, motivos: ["Esta mesa es de solo lectura."] });
    expect(calcularLamina(detalle({ puede_editar: false }), SIN_EDICIONES, eleccionInicial(detalle()), CTX).editable).toBe(false);
    expect(calcularLamina(detalle({ corrida: null }), SIN_EDICIONES, eleccionInicial(detalle()), CTX).editable).toBe(false);
  });
});

describe("mix por agrupación en vivo (§4.4.5, caso C)", () => {
  it("sin editar se muestra lo del servidor; todas las agrupaciones activas aparecen siempre", () => {
    const d = detalle();
    const a = agrupacionesVivas(d, SIN_EDICIONES, 2797, false);
    expect(a.filas.map((f) => f.a.nombre)).toEqual(["Premium", "Reconocido", "Valor", "Mid Value", "Ultra Low"]);
    expect(a.filas.map((f) => f.unidades)).toEqual([0, 280, 419, 2098, 0]);
    expect(a.origen).toBe("vivo");
    expect(a.valido).toBe(true);
  });
  it("fijar Valor 20 %: Reconocido 9,4 %, Mid Value 70,6 %, Premium y Ultra Low 0; con 2 797: 263 / 560 / 1 974", () => {
    const d = detalle();
    const a = agrupacionesVivas(d, ed({ mix: { [ID.VALOR]: "20" } }), 2797, true);
    const por = Object.fromEntries(a.filas.map((f) => [f.a.nombre, f]));
    expect(por.Valor).toMatchObject({ fijada: true, mix: 20, unidades: 560 });
    expect(por.Reconocido.mix).toBeCloseTo(9.41, 1);
    expect(por.Reconocido.unidades).toBe(263);
    expect(por["Mid Value"].mix).toBeCloseTo(70.59, 1);
    expect(por["Mid Value"].unidades).toBe(1974);
    expect(por.Premium.mix).toBe(0);
    expect(a.totalUnidades).toBe(2797);
    expect(a.sinGuardar).toBe(true);
  });
  it("fijar Reconocido 10, Valor 15 y Mid Value 70: las libres de base 0 quedan en 0, el mix suma 95 y no se puede aprobar (mix_invalido)", () => {
    const d = detalle();
    const e = ed({ mix: { [ID.RECONOCIDO]: "10", [ID.VALOR]: "15", [ID.MID]: "70" } });
    const c = calcularLamina(d, e, eleccionInicial(d), CTX);
    expect(c.agrupaciones.suma).toBeCloseTo(95, 5);
    expect(c.agrupaciones.valido).toBe(false);
    expect(c.motivos).toContain("El mix suma 95.0 %: debe sumar 100 %. Las agrupaciones que fijaste suman 95.0 %.");
    expect(c.ajustesSinGuardar).toBe(true);
  });
  it("aprobada sin editar: mix y u de la foto (I8); al cambiar T1 a 1 100 pasa a «en vivo» sobre 2 300 + 300 = 2 600 (Valor 520)", () => {
    const d = detalleAprobada();
    const c0 = calcularLamina(d, SIN_EDICIONES, eleccionInicial(d), CTX);
    expect(c0.agrupaciones.origen).toBe("foto");
    expect(c0.total.valor).toBe(2797);
    expect(c0.agrupaciones.filas.find((f) => f.a.nombre === "Valor")?.unidades).toBe(560);
    const c1 = calcularLamina(d, ed({ siguiente: { [ID.T1]: "1100" } }), eleccionInicial(d), CTX);
    expect(c1.enVivo).toBe(true);
    expect(c1.total.valor).toBe(2600);
    expect(c1.agrupaciones.origen).toBe("vivo");
    expect(c1.agrupaciones.filas.find((f) => f.a.nombre === "Valor")?.unidades).toBe(520);
  });
  it("«Volver al mix 2026» borra todas las fijadas; el % se lee con coma o punto y se valida", () => {
    const d = detalleAprobada();
    expect(volverAlMixBase(d, SIN_EDICIONES).mix).toEqual({ [ID.VALOR]: "" });
    expect(leerPct("12,35")).toEqual({ valor: 12.4, error: null });
    expect(leerPct("101").error).toBe("Escribe un porcentaje de 0 a 100 (un decimal).");
  });
  it("varios GML sin fijadas [D6]: en vivo se escalan las u por GML del servidor al total nuevo", () => {
    const d = detalle({
      venta_por_gml: [
        { gml_id: ID.Ga, agrupaciones: {} },
        { gml_id: ID.Gb, agrupaciones: {} },
      ],
      agrupaciones: detalle().agrupaciones.map((a) => ({ ...a, unidades_siguiente: a.agrupacion_marca_id === ID.PREMIUM ? 300 : a.agrupacion_marca_id === ID.VALOR ? 600 : 0 })),
    });
    const a = agrupacionesVivas(d, SIN_EDICIONES, 1800, true);
    expect(a.porGml).toBe(true);
    expect(a.filas.find((f) => f.a.nombre === "Premium")?.unidades).toBe(600);
    expect(a.filas.find((f) => f.a.nombre === "Valor")?.unidades).toBe(1200);
    expect(a.valido).toBe(true);
  });
  it("total vigente: con aprobación el del servidor; en vivo, la fuente marcada + la apertura", () => {
    const d = detalle();
    const v = laminaViva(d, SIN_EDICIONES);
    const ops = opcionesFuente(d, v, eleccionInicial(d), "siguiente", CTX);
    expect(totalVigenteVivo(d, v, ops, eleccionInicial(d), false, CTX)).toEqual(d.total_vigente_siguiente);
    expect(totalVigenteVivo(d, v, ops, { ...eleccionInicial(d), siguiente: "vector2" }, true, CTX)).toEqual({ valor: 2700, rotulo: "Vector2 2027 tiendas + Tienda Cinco (en pantalla, sin guardar)" });
  });
});

describe("cuerpos de ajustar, aprobar y retirar (§3.3): los acepta el esquema real", () => {
  it("ajustes: estado completo, eqmix guardado y modo; válido para ajustesSchema", () => {
    const d = detalleAprobada({ decision: { ...detalleAprobada().decision!, eqmix: { [ID.Ga]: 40 } } });
    const e = ed({ siguiente: { [ID.T1]: "1100", [ID.T5]: "360" }, mix: { [ID.VALOR]: "" } });
    const c = calcularLamina(d, e, eleccionInicial(d), CTX);
    const cuerpo = cuerpoAjustes(d, c.viva, e, eleccionInicial(d), { anio: Y, proyeccionId: ID.PROY }, "reaprobar");
    expect(cuerpo).toMatchObject({ anio: Y, version_vista: 1, corrida_id: ID.CORRIDA, proyeccion_id: ID.PROY, modo: "reaprobar", nota: null, eqmix: { [ID.Ga]: 40 } });
    expect(cuerpo.tiendas).toEqual({ cierre: {}, siguiente: { [ID.T1]: 1100, [ID.T5]: 360 } });
    expect(cuerpo.mix).toEqual({ [ID.VALOR]: null });
    expect(ajustesSchema.safeParse(cuerpo).success).toBe(true);
  });
  it("aprobar: fuentes, valor manual, lo visto (Claudio en pantalla, Vector2 y Luis) y Vector2 de cada apertura; válido para aprobarLaminaSchema", () => {
    const d = detalle();
    const e = ed({ siguiente: { [ID.T1]: "1100" } });
    const el: Eleccion = { ...eleccionInicial(d), cierre: "manual", manualCierre: "2600", nota: "Cierre según el plan comercial" };
    const c = calcularLamina(d, e, el, CTX);
    const cuerpo = cuerpoAprobar(d, c.viva, e, el, { anio: Y, proyeccionId: null });
    expect(cuerpo.cierre).toEqual({ fuente: "manual", valor_manual: 2600 });
    expect(cuerpo.siguiente).toEqual({ fuente: "claudio", valor_manual: null });
    expect(cuerpo.visto).toEqual({ cierre: { claudio: 2577, vector2: 2500, luis: null }, siguiente: { claudio: 2300, vector2: 2400, luis: null }, aperturas: { [ID.T5]: 300 } });
    expect(aprobarLaminaSchema.safeParse(cuerpo).success).toBe(true);
  });
  it("QA #1: ajustes y aprobar mandan la corrida de guardado (motor), no la mostrada (la del prototipo en una importada)", () => {
    const base = detalleAprobada();
    const d = detalleAprobada({
      corrida: { ...base.corrida!, id: ID.CORRIDA_PROTO, origen: "prototipo", parametros: null, vigente: false },
      corrida_guardado: { id: ID.CORRIDA, k_prima: "2026-11", es_la_mostrada: false },
    });
    const e = ed({ siguiente: { [ID.T1]: "1100" } });
    const c = calcularLamina(d, e, eleccionInicial(d), CTX);
    expect(cuerpoAjustes(d, c.viva, e, eleccionInicial(d), { anio: Y, proyeccionId: null }, "borrador").corrida_id).toBe(ID.CORRIDA);
    expect(cuerpoAprobar(d, c.viva, e, eleccionInicial(d), { anio: Y, proyeccionId: null }).corrida_id).toBe(ID.CORRIDA);
    expect(c).toMatchObject({ editable: true, guardable: true });
    expect(c.avisoGuardado).toBe("Esta lámina se ve con Claudio del prototipo. Al guardar o aprobar se usa la corrida vigente de Claudio (nov-26); las cifras pueden cambiar.");
    expect(c.motivos).not.toContain(TEXTO_SIN_CORRIDA_GUARDADO);
    // Sin corrida de guardado: corrida_id nulo, no se puede guardar ni aprobar y el motivo lo dice.
    const sin = detalleAprobada({ corrida: d.corrida, corrida_guardado: null });
    const c2 = calcularLamina(sin, e, eleccionInicial(sin), CTX);
    expect(cuerpoAjustes(sin, c2.viva, e, eleccionInicial(sin), { anio: Y, proyeccionId: null }, "reaprobar").corrida_id).toBeNull();
    expect(c2).toMatchObject({ editable: true, guardable: false, avisoGuardado: null });
    expect(c2.motivos[0]).toBe(TEXTO_SIN_CORRIDA_GUARDADO);
    // Solo lectura: ni el motivo ni el aviso.
    const ro = calcularLamina(detalle({ corrida_guardado: null, puede_editar: false }), SIN_EDICIONES, eleccionInicial(detalle()), CTX);
    expect(ro).toMatchObject({ guardable: false, avisoGuardado: null, motivos: ["Esta mesa es de solo lectura."] });
  });
  it("aviso de la corrida de guardado: nada si es la mostrada o no hay; la de la foto con su mes", () => {
    expect(textoCorridaGuardado(detalle())).toBeNull();
    expect(textoCorridaGuardado(detalle({ corrida_guardado: null }))).toBeNull();
    expect(textoCorridaGuardado(detalle({ corrida: { ...detalle().corrida!, k_prima: "2026-10", vigente: false, de_la_foto: true }, corrida_guardado: { id: ID.CORRIDA, k_prima: "2026-11", es_la_mostrada: false } }))).toBe(
      "Esta lámina se ve con Claudio de la corrida de oct-26. Al guardar o aprobar se usa la corrida vigente de Claudio (nov-26); las cifras pueden cambiar."
    );
  });
  it("retirar con nota ≥ 10 es válido; con menos, el esquema lo rechaza", () => {
    expect(retirarSchema.safeParse(cuerpoRetirar(Y, 3, "  Se reabre la discusión  ")).success).toBe(true);
    expect(retirarSchema.safeParse(cuerpoRetirar(Y, 3, "corta")).success).toBe(false);
  });
  it("«Guardar ajustes» abre el diálogo solo con aprobación vigente (§5.3)", () => {
    expect(guardarPideDialogo(detalle())).toBe(false);
    expect(guardarPideDialogo(detalleAprobada())).toBe(true);
  });
  it("sucia: ajustes, fuente o nota sin guardar", () => {
    const d = detalle();
    expect(calcularLamina(d, SIN_EDICIONES, eleccionInicial(d), CTX).sucia).toBe(false);
    expect(calcularLamina(d, ed({ cierre: { [ID.T1]: "1400" } }), eleccionInicial(d), CTX).sucia).toBe(true);
    expect(calcularLamina(d, SIN_EDICIONES, { ...eleccionInicial(d), nota: "x" }, CTX).sucia).toBe(true);
    // Escribir lo mismo que lo guardado no ensucia.
    expect(calcularLamina(d, ed({ cierre: { [ID.T1]: "" } }), eleccionInicial(d), CTX).sucia).toBe(false);
  });
});

describe("textos, errores y concurrencia (§3.5, §4.5)", () => {
  it("quién aprobó: en la mesa con rol y hora; importada del prototipo con las dos fechas", () => {
    expect(textoAprobacion(detalle())).toBe("Sin aprobar todavía.");
    expect(textoAprobacion(detalleAprobada())).toBe("Aprobada por Planner A (planner) el 01 dic 2026, 10:00.");
    const imp = detalleAprobada({ aprobacion_vigente: { ...detalleAprobada().aprobacion_vigente!, origen: "prototipo", fecha_origen: "2026-11-20T15:00:00Z" } });
    expect(textoAprobacion(imp)).toBe("Aprobada por Planner A en el prototipo el 20 nov 2026, importada el 01 dic 2026.");
  });
  it("cabecera de la tabla: corrida vigente, la de la foto o la del prototipo", () => {
    expect(textoCorridaTabla(detalle().corrida)).toBe("Claudio con venta hasta nov-26");
    expect(textoCorridaTabla({ ...detalle().corrida!, k_prima: "2026-10", vigente: false, de_la_foto: true })).toBe("Claudio de la corrida de oct-26 (la de la aprobación)");
    expect(textoCorridaTabla({ ...detalle().corrida!, origen: "prototipo" })).toBe("Claudio del prototipo, corte nov-26");
    expect(textoCorridaTabla(null)).toBe("Sin corrida de Claudio");
  });
  it("acción por código: lamina_cambio y fuentes_cambiaron recargan; sin_corrida recalcula; los de regla no ofrecen reintentar", () => {
    expect(accionDeError("lamina_cambio")).toBe("recargar_lamina");
    expect(accionDeError("fuentes_cambiaron")).toBe("recargar_lamina");
    expect(accionDeError("sin_corrida")).toBe("recalcular");
    expect(accionDeError("anio_solo_lectura")).toBe("ninguna");
    expect(accionDeError("proyeccion_no_editable")).toBe("proyeccion_defecto");
    expect(accionDeError(null)).toBe("reintentar");
  });
  it("409 sin_corrida con corrida_id: se recarga la lámina, sin «Recalcular»; sin corrida_id, recalcular", () => {
    const conVigente = { codigo: "sin_corrida", detalle: { error: "No hay corrida", codigo: "sin_corrida", corrida_id: ID.CORRIDA } };
    expect(sinCorridaConVigente(conVigente)).toBe(true);
    expect(accionDeErrorLamina(conVigente)).toBe("ninguna");
    const sinVigente = { codigo: "sin_corrida", detalle: { corrida_id: null } };
    expect(sinCorridaConVigente(sinVigente)).toBe(false);
    expect(accionDeErrorLamina(sinVigente)).toBe("recalcular");
    expect(sinCorridaConVigente({ codigo: "sin_corrida" })).toBe(false);
    expect(sinCorridaConVigente({ codigo: "lamina_cambio", detalle: { corrida_id: ID.CORRIDA } })).toBe(false);
    expect(accionDeErrorLamina({ codigo: "lamina_cambio", detalle: null })).toBe("recargar_lamina");
  });
  it("QA #12: los grupos de GMLE se nombran como el aviso del servidor («una entrega posterior»)", () => {
    expect(TEXTO_GRUPOS_GMLE).toBe("Los grupos de GMLE se definen y se editan en una entrega posterior (0.22.3).");
  });
  it("al volver a la pestaña se comparan las versiones con la lista", () => {
    const antes = versionesDeLista(lista());
    expect(versionesCambiadas(antes, { ...antes })).toEqual([]);
    expect(versionesCambiadas(antes, { ...antes, "h-urbano-polos": 1, "h-nueva": 1 })).toEqual(["h-nueva", "h-urbano-polos"]);
  });
});

describe("corridas (§4.2, [D8])", () => {
  it("repetir: con los vigentes cualquiera; con otros solo el admin; la del prototipo nunca; nada en solo lectura", () => {
    const o = opciones();
    const otra = { ...o.corridas[0], parametros: { ...PARAMETROS, K: 400 } };
    expect(puedeRepetir(o.corridas[0], o)).toBe(true);
    expect(puedeRepetir(otra, o)).toBe(false);
    expect(puedeRepetir(otra, { ...o, puede_cambiar_parametros: true })).toBe(true);
    expect(puedeRepetir(o.corridas[1], { ...o, puede_cambiar_parametros: true })).toBe(false);
    expect(puedeRepetir(o.corridas[0], { ...o, solo_lectura: true })).toBe(false);
  });
  it("parámetros: igualdad sin orden de claves, solo lo que cambia y JSON inválido con mensaje", () => {
    expect(parametrosIguales({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 })).toBe(true);
    expect(parametrosCambiados(PARAMETROS as unknown as Record<string, unknown>, { ...PARAMETROS, K: 400, corr_inv: { fuente: "manual", valor: 0.8 } })).toEqual({ K: 400, corr_inv: { fuente: "manual", valor: 0.8 } });
    expect(leerParametrosJson("{").error).toBe("El texto no es un JSON válido.");
    expect(leerParametrosJson("[1]").error).toBe("Los parámetros deben ser un objeto JSON ({ … }).");
  });
});

describe("importador del prototipo (§4.6)", () => {
  const lamina: LaminaPrototipo = {
    id: "h-urbano-polos",
    gen: "HOMBRE",
    title: "Polos urbanos",
    mundo: "URBANO",
    gmls: ["URBANO · POLOS"],
    note: null,
    luis: null,
    v2: { d26: 100, d27: 110, d512: 10, q26: 0 },
    st: { T1: { l25: 10, h: [1, 2, 3, 4], f26: 5, c26: 6, p27: 7, s26: 8.5 } },
    ag: { VALOR: [1, 2, 3] },
    eq: null,
  };
  const prototipo: PrototipoLeido = { nombre: "datos.json", tamano: 100, huella: "f".repeat(64), meta: { corte: "2026-11-12", stores: [["T1", "Tienda Uno"]] }, laminas: [lamina] };
  const dec = (id: string, extra: Partial<DecisionPrototipo> = {}): DecisionPrototipo => ({ id, tiendas: { c26: {}, p27: {} }, ...extra });

  it("usuarios = por ∪ ajustado_por con sus decisiones (I1); un archivo repetido cuenta una vez", () => {
    const leidas = [
      { nombre: "a.json", tamano: 1, huella: "1", ok: true as const, decision: dec("a", { por: "alfa", ajustado_por: "beta" }) },
      { nombre: "b.json", tamano: 1, huella: "2", ok: true as const, decision: dec("b", { ajustado_por: "beta" }) },
      { nombre: "b.json", tamano: 1, huella: "3", ok: true as const, decision: dec("b", { ajustado_por: "beta" }) },
      { nombre: "Malo.json", tamano: 1, huella: "4", ok: false as const, error: "no es slug" },
    ];
    const d = decisionesValidas(leidas);
    expect(d.map((x) => x.id)).toEqual(["a", "b"]);
    expect(usuariosDelPrototipo(d)).toEqual([
      { por: "alfa", decisiones: 1 },
      { por: "beta", decisiones: 2 },
    ]);
  });
  it("«Documentos de decisiones»: un archivo con todas se expande en una fila por clave; un archivo suelto da una fila", () => {
    const base = { nombre: "decisiones.json", tamano: 10, huella: "e".repeat(64) };
    const filas = decisionesDeArchivo(base, { "h-urbano-polos": { por: "alfa", nota: "uno" }, "h-otras": { ajustado_por: "beta", mix: { Valor: 30 } } });
    expect(filas.map((f) => [f.nombre, f.ok, f.huella])).toEqual([
      ["decisiones.json › h-urbano-polos", true, base.huella],
      ["decisiones.json › h-otras", true, base.huella],
    ]);
    expect(decisionesValidas(filas).map((d) => d.id)).toEqual(["h-otras", "h-urbano-polos"]);
    const suelta = decisionesDeArchivo({ ...base, nombre: "h-urbano-polos.json" }, { por: "alfa", nota: "uno" });
    expect(suelta).toHaveLength(1);
    expect(suelta[0]).toMatchObject({ nombre: "h-urbano-polos.json", ok: true, decision: { id: "h-urbano-polos", por: "alfa" } });
    expect(decisionesDeArchivo({ ...base, nombre: "Mal.json" }, [1, 2])[0].ok).toBe(false);
  });
  it("el cuerpo lo acepta importarSchema (vista previa y con huella_previa); los mal clasificados van con su destino", () => {
    const elecciones = { usuarios: { alfa: ID.PERFIL_A, beta: "" }, mundoVacioId: ID.MUNDO_URB, malClasificados: { "h-urbano-polos|URBANO · POLOS": "RI · POLOS" } };
    const sim = cuerpoImportar({ prototipo, decisiones: [dec("h-urbano-polos", { por: "alfa" })], elecciones, simular: true, huellaPrevia: "x" });
    expect(sim).not.toHaveProperty("huella_previa");
    expect(sim.usuarios).toEqual([{ por: "alfa", perfil_id: ID.PERFIL_A }]);
    expect(sim.mal_clasificados).toEqual([{ lamina_id: "h-urbano-polos", gml: "URBANO · POLOS", destino_gml: "RI · POLOS" }]);
    expect(importarSchema.safeParse(sim).success).toBe(true);
    const imp = cuerpoImportar({ prototipo, decisiones: [], elecciones: ELECCIONES_VACIAS, simular: false, huellaPrevia: "e".repeat(64) });
    expect(imp.huella_previa).toBe("e".repeat(64));
    expect(importarSchema.safeParse(imp).success).toBe(true);
  });
  it("la vista previa queda vieja al cambiar elecciones; sin perfiles o sin «Revisé» no se importa", () => {
    const k1 = claveVistaPrevia({ prototipo, decisiones: [], elecciones: ELECCIONES_VACIAS });
    const k2 = claveVistaPrevia({ prototipo, decisiones: [], elecciones: { ...ELECCIONES_VACIAS, mundoVacioId: ID.MUNDO_RI } });
    expect(k1).not.toBe(k2);
    expect(claveVistaPrevia({ prototipo: null, decisiones: [], elecciones: ELECCIONES_VACIAS })).toBeNull();
    const vp = {
      usuarios: [
        { por: "alfa", decisiones: 1, perfil_id: null },
        { por: "beta", decisiones: 1, perfil_id: ID.PERFIL_B },
      ],
      laminas: { mal_clasificados_propuestos: [{ lamina_id: "m-ri-pijamas", gml: "URBANO · PIJAMAS", destino_gml: "RI · PIJAMAS" }] },
    } as unknown as Parameters<typeof motivosNoImportar>[0]["vistaPrevia"];
    expect(usuariosSinPerfil(vp!, ELECCIONES_VACIAS)).toEqual(["alfa"]);
    expect(motivosNoImportar({ vistaPrevia: vp, vieja: true, revisado: false, elecciones: ELECCIONES_VACIAS })).toEqual([
      "Cambiaste archivos o elecciones: vuelve a pedir la vista previa.",
      "Asigna un perfil a alfa.",
      "Marca «Revisé la vista previa».",
    ]);
    expect(motivosNoImportar({ vistaPrevia: vp, vieja: false, revisado: true, elecciones: { ...ELECCIONES_VACIAS, usuarios: { alfa: ID.PERFIL_A } } })).toEqual([]);
    expect(motivosNoImportar({ vistaPrevia: null, vieja: false, revisado: true, elecciones: ELECCIONES_VACIAS })).toEqual(["Primero pide la vista previa."]);
    expect(malClasificadosPropuestos(vp!)).toEqual({ "m-ri-pijamas|URBANO · PIJAMAS": "RI · PIJAMAS" });
  });
  it("repetir con los mismos archivos: «No había nada nuevo que importar»", () => {
    const conteos = { laminas_creadas: 0, laminas_existentes: 1, vinculos: 0, grupos: 0, plan_luis_nuevos: 0, plan_luis_iguales: 0, plan_luis_reemplazados: 0, corrida_creada: false, valores: 0, decisiones: 0, decisiones_ya_importadas: 1, gml_a_otras: 0, otras_creadas: 0 };
    expect(textoResultado({ repetida: true, corrida_id: null, conteos, omitidos: [] })).toBe("No había nada nuevo que importar.");
    expect(textoResultado({ repetida: false, corrida_id: ID.CORRIDA_PROTO, conteos: { ...conteos, laminas_creadas: 5, vinculos: 7, decisiones: 3, corrida_creada: true, valores: 50 }, omitidos: [] })).toBe(
      "Importado: 5 láminas nuevas · 7 GML vinculados · 0 grupos de GMLE · 3 decisiones · corrida del prototipo con 50 valores"
    );
  });
});

describe("importador: omitidos en español (QA #7)", () => {
  it("láminas no creadas", () => {
    expect(textoOmitido({ tipo: "lamina", id: "h-x", motivo: "sin_gml" })).toBe("Lámina h-x: no se creó: ninguno de sus GML existe en Vector2.");
    expect(textoOmitido({ tipo: "lamina", id: "h-x", motivo: "gml_en_otra_lamina" })).toBe("Lámina h-x: no se creó: alguno de sus GML ya está en otra lámina activa (o en otra anterior de este mismo archivo).");
    expect(textoOmitido({ tipo: "lamina", id: "h-x", motivo: "lamina_duplicada" })).toBe("Lámina h-x: no se creó: ya hay otra lámina activa del mismo género con ese título (o su «Otras líneas menores»).");
  });
  it("decisiones no importadas, con el detalle de decision_invalida", () => {
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "lamina_inexistente" })).toBe("Lámina h-x: su decisión no se importó: la lámina no existe en Vector2.");
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "lamina_fuera_del_archivo" })).toBe("Lámina h-x: su decisión no se importó: la lámina no viene en este datos.json.");
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "lamina_inactiva" })).toBe("Lámina h-x: su decisión no se importó: la lámina está inactiva.");
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "con_versiones_posteriores" })).toBe("Lámina h-x: su decisión no se importó: la lámina ya tiene versiones hechas en Vector2, que no se tocan.");
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "grupo_desconocido" })).toBe("Lámina h-x: su decisión no se importó: reparte el mix entre grupos de GMLE que la lámina no tiene.");
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "decision_invalida", detalle: "campos" })).toBe("Lámina h-x: su decisión no se importó: le faltan datos o alguno es demasiado grande.");
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "decision_invalida", detalle: "valores" })).toBe("Lámina h-x: su decisión no se importó: alguna cifra aprobada no es un entero entre 0 y 100,000,000.");
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "decision_invalida", detalle: "d_siguiente_valor" })).toBe(
      "Lámina h-x: su decisión no se importó: el total del año siguiente no es la suma de tiendas actuales y aperturas."
    );
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "decision_invalida", detalle: "gml_fuera_de_lamina" })).toBe("Lámina h-x: su decisión no se importó: sus GML no coinciden con los de la lámina en Vector2.");
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "decision_invalida" })).toBe("Lámina h-x: su decisión no se importó: no es válida.");
    expect(textoOmitido({ tipo: "decision", id: "h-x", motivo: "decision_invalida", detalle: "otro" })).toBe("Lámina h-x: su decisión no se importó: no es válida.");
  });
  it("filas de la corrida con n (plural y miles)", () => {
    expect(textoOmitido({ tipo: "valores", motivo: "lamina_inexistente", n: 1200 })).toBe("Valores: 1,200 filas de láminas que no existen en Vector2 no se importaron.");
    expect(textoOmitido({ tipo: "valores", motivo: "tienda_no_valida", n: 1 })).toBe("Valores: 1 fila de tiendas que no existen en Vector2 o no son tiendas no se importó.");
  });
  it("código desconocido: texto genérico con el código, nunca vacío", () => {
    expect(textoOmitido({ tipo: "lamina", id: "h-x", motivo: "algo_nuevo" })).toBe("Lámina h-x: se omitió (motivo no reconocido: «algo_nuevo»).");
    expect(textoOmitido({ tipo: "valores", motivo: "algo_nuevo", n: 3 })).toBe("Valores: 3 filas omitidas (motivo no reconocido: «algo_nuevo»).");
    expect(textoOmitido({ tipo: "otro", motivo: "x" })).toBe("Un elemento: se omitió (motivo no reconocido: «x»).");
  });
});

describe("menú (§4.1)", () => {
  it("«Mesa de decisión anual» encabeza Planificación para admin y planner; el comprador no la ve ni entra por URL", () => {
    const planificacion = NAV_SECTIONS.find((s) => s.title === "Planificación");
    expect(planificacion?.links[0]).toMatchObject({ href: "/planificacion/mesa", label: "Mesa de decisión anual" });
    expect(planificacion?.links[0].pendiente).toBeUndefined();
    for (const rol of ["admin", "planner"] as const) expect(puedeVerRuta(rol, "/planificacion/mesa")).toBe(true);
    expect(puedeVerRuta("comprador", "/planificacion/mesa")).toBe(false);
    expect(seccionesVisibles("comprador").flatMap((s) => s.links).some((l) => l.href === "/planificacion/mesa")).toBe(false);
  });
  it("«Migración del prototipo (una vez)» en Administración, solo para el admin (E1c)", () => {
    const admin = NAV_SECTIONS.find((s) => s.title === "Administración");
    expect(admin?.links.find((l) => l.href === "/administracion/mesa-importar")?.label).toBe("Migración del prototipo (una vez)");
    expect(admin?.links.map((l) => l.href)).toContain("/administracion/mesa-importar");
    expect(puedeVerRuta("admin", "/administracion/mesa-importar")).toBe(true);
    expect(puedeVerRuta("planner", "/administracion/mesa-importar")).toBe(false);
    expect(puedeVerRuta("comprador", "/administracion/mesa-importar")).toBe(false);
  });
});

// ─── E1b: stock, llegadas, ventana flotante y Excel (§4.4.5, §4.4.6, §5.6, §8) ───

describe("stock y llegadas en la lámina (§4.4.5, §5.6)", () => {
  it("títulos de las cuatro columnas con {Y} y {Y+1} de los datos", () => {
    expect(titulosStock(Y)).toEqual({ stock: "Stock hoy (est.)", dic: `Por llegar a dic ${Y}`, siguiente: `Por llegar ${Y + 1} en adelante`, cobertura: `Cobertura (meses de venta ${Y + 1})` });
  });
  it("cobertura: un decimal, «∞» y «—»", () => {
    expect(textoCobertura(7.7)).toBe("7.7");
    expect(textoCobertura(2)).toBe("2.0");
    expect(textoCobertura("inf")).toBe("∞");
    expect(textoCobertura(null)).toBe("—");
  });
  it("cobertura en vivo: sigue a las u en pantalla con la fórmula del servidor; sin llegadas (aviso infantil) queda la del servidor", () => {
    const mid = detalleConStock().agrupaciones.find((a) => a.agrupacion_marca_id === ID.MID)!;
    expect(coberturaViva(mid, 2098)).toBe(7.7);
    expect(coberturaViva(mid, 1350)).toBe(12);
    expect(coberturaViva(mid, 0)).toBe("inf");
    expect(coberturaViva({ stock_hoy: 0, llegadas_dic: 0, llegadas_siguiente: 0, cobertura: null }, 0)).toBeNull();
    expect(coberturaViva({ stock_hoy: 0, llegadas_dic: 0, llegadas_siguiente: 0, cobertura: null }, 100)).toBe(0);
    expect(coberturaViva({ stock_hoy: 900, llegadas_dic: null, llegadas_siguiente: null, cobertura: null }, 100)).toBeNull();
    expect(coberturaTotalViva(STOCK.total, 2797)).toBe(6);
  });
  it("mix editado: la cobertura de la tabla usa las u nuevas", () => {
    const d = detalleConStock();
    const v = agrupacionesVivas(d, ed({ mix: { [ID.MID]: "50" } }), 2797, true);
    const mid = v.filas.find((f) => f.a.agrupacion_marca_id === ID.MID)!;
    expect(mid.unidades).toBeLessThan(2098);
    expect(coberturaViva(mid.a, mid.unidades)).toBe(cobertura(900, 450, mid.unidades));
  });
});

describe("ventana flotante de «por llegar» (§4.4.6, R18)", () => {
  const d = detalleConStock();
  const mid = d.agrupaciones.find((a) => a.agrupacion_marca_id === ID.MID)!;
  it("el total de la ventana es la cifra de la celda, en los dos tramos", () => {
    expect(ventanaAgrupacion(mid, "dic", Y)!.total).toBe(mid.llegadas_dic);
    expect(ventanaAgrupacion(mid, "siguiente", Y)!.total).toBe(mid.llegadas_siguiente);
    expect(ventanaTotal(d.agrupaciones, "dic", Y)!.total).toBe(d.stock!.total.llegadas_dic);
    expect(ventanaTotal(d.agrupaciones, "siguiente", Y)!.total).toBe(d.stock!.total.llegadas_siguiente);
  });
  it("cada línea: mes, «por ingresar», compra con OC, embarque, marca, estado en español", () => {
    const v = ventanaAgrupacion(mid, "dic", Y)!;
    expect(v.titulo).toBe(`Por llegar a dic ${Y} · Mid Value`);
    expect(v.filas[0]).toMatchObject({ llega: "oct-26", porIngresar: true, compra: "C-0001 · OC 9001", embarque: "EMB-1", marca: "Alfa", estado: "En almacén, sin ingresar", agrupacion: null, unidades: 100 });
    expect(v.filas[1]).toMatchObject({ estado: "En tránsito", marca: "Beta", porIngresar: false });
    const s = ventanaAgrupacion(mid, "siguiente", Y)!;
    expect(s.titulo).toBe(`Por llegar ${Y + 1} en adelante · Mid Value`);
    expect(s.filas[0]).toMatchObject({ compra: "C-0003", embarque: "—", estado: "Estimado (borrador)" });
    expect(Object.values(ETIQUETA_ESTADO_LOGISTICO)).toEqual(["En almacén, sin ingresar", "Aduana", "En tránsito", "Por embarcar", "Estimado (borrador)"]);
  });
  it("la fila Total lista las líneas de todas las agrupaciones con su agrupación; sin detalle (aviso infantil), no hay ventana", () => {
    expect(ventanaTotal(d.agrupaciones, "dic", Y)!.filas.map((f) => f.agrupacion)).toEqual(["Mid Value", "Mid Value"]);
    const inf = detalleInfantil();
    expect(ventanaTotal(inf.agrupaciones, "dic", Y)).toBeNull();
    expect(ventanaAgrupacion(inf.agrupaciones[0], "dic", Y)).toBeNull();
  });
  it("posición: debajo y alineada a la derecha de la cifra; encima si no cabe; nunca fuera de la pantalla de 390 px", () => {
    expect(posicionVentana({ top: 100, bottom: 120, right: 900 }, { ancho: 1280, alto: 800 }, { ancho: 640, alto: 320 })).toEqual({ top: 124, left: 260, ancho: 640 });
    expect(posicionVentana({ top: 700, bottom: 720, right: 900 }, { ancho: 1280, alto: 800 }, { ancho: 640, alto: 320 }).top).toBe(376);
    const movil = posicionVentana({ top: 100, bottom: 120, right: 60 }, { ancho: 390, alto: 800 }, { ancho: 640, alto: 320 });
    expect(movil).toEqual({ top: 124, left: 8, ancho: 374 });
  });
});

describe("Excel de la mesa (§8)", () => {
  it("la ruta lleva año, grupo y proyección elegidos", () => {
    expect(urlExportar({ anio: null, grupo: "hombre", proyeccion: null })).toBe("/api/mesa/exportar?grupo=hombre");
    expect(urlExportar({ anio: Y, grupo: "infantil", proyeccion: ID.PROY })).toBe(`/api/mesa/exportar?anio=${Y}&grupo=infantil&proyeccion=${ID.PROY}`);
    expect(nombreArchivoMesa(Y)).toBe(`mesa-decision-${Y + 1}.xlsx`);
  });
  it("seguridad: un texto que empieza por = + - @ (o tab/CR) sale con apóstrofo; números, nulos y el resto, igual", () => {
    for (const t of ["=HYPERLINK(\"x\")", "+1", "-2", "@SUMA(A1)", "\tx", "\rx"]) expect(celdaSegura(t)).toBe(`'${t}`);
    expect(celdaSegura("Se sigue a Claudio.")).toBe("Se sigue a Claudio.");
    expect(celdaSegura(-5)).toBe(-5);
    expect(celdaSegura(null)).toBeNull();
    const e = exportar();
    const conFormula = { ...e, laminas: e.laminas.map((l) => ({ ...l, titulo: "=1+1" })) };
    const cab = hojasMesa(conFormula).plan[0] as string[];
    expect(hojasMesa(conFormula).plan[1][cab.indexOf("Lámina")]).toBe("'=1+1");
  });
  it("cinco hojas en orden: plan, tiendas, agrupaciones, gmle, notas", () => {
    expect(Object.keys(hojasMesa(exportar()))).toEqual(["plan", "tiendas", "agrupaciones", "gmle", "notas"]);
  });
  it("plan: una fila por lámina, con la apertura por su nombre, lo aprobado y su fuente", () => {
    const { plan } = hojasMesa(exportar());
    expect(plan).toHaveLength(3);
    const cab = plan[0] as string[];
    expect(cab).toContain(`Tienda Cinco ${Y + 1} Vector2`);
    expect(cab).toContain(`Cierre ${Y} Claudio con ajustes`);
    const col = (t: string) => cab.indexOf(t);
    const [pend, aprob] = [plan[1], plan[2]];
    expect(pend[col("Lámina")]).toBe("Polos urbanos");
    expect(pend[col(`${Y + 1} tiendas Claudio con ajustes`)]).toBe(2497);
    expect(pend[col(`Aprobado ${Y + 1} total`)]).toBeNull();
    expect(pend[col("Estado")]).toBe("Pendiente");
    expect(aprob[col(`Aprobado ${Y + 1} total`)]).toBe(2797);
    expect(aprob[col(`Fuente ${Y + 1}`)]).toBe("Claudio");
    expect(aprob[col("Mix fijado")]).toBe("Valor 20 %");
    expect(aprob[col("Nota")]).toBe("Se sigue a Claudio.");
    expect(aprob[col("Quién")]).toBe("Planner A");
  });
  it("tiendas: lámina × tienda y la apertura aparte, marcada «apertura»", () => {
    const { tiendas } = hojasMesa(exportar());
    const cab = tiendas[0] as string[];
    const tipo = cab.indexOf("Tipo");
    expect(tiendas.filter((f) => f[tipo] === "apertura")).toHaveLength(2);
    expect(tiendas.filter((f) => f[tipo] === "nueva")).toHaveLength(2);
    const t5 = tiendas.find((f) => f[tipo] === "apertura")!;
    expect(t5[cab.indexOf(`${Y + 1} final`)]).toBe(300);
  });
  it("agrupaciones: omite las agrupaciones en cero en todo; stock, llegadas y cobertura; «∞» como texto", () => {
    const e = exportar();
    const { agrupaciones } = hojasMesa(e);
    const cab = agrupaciones[0] as string[];
    const nombres = agrupaciones.slice(1).map((f) => f[cab.indexOf("Agrupación")]);
    expect(nombres).not.toContain("Premium");
    expect(nombres).not.toContain("Ultra Low");
    expect(nombres.filter((n) => n === "Mid Value")).toHaveLength(2);
    const mid = agrupaciones.find((f) => f[2] === "Mid Value")!;
    expect(mid[cab.indexOf("Stock hoy (est.)")]).toBe(900);
    expect(mid[cab.indexOf(`Por llegar a dic ${Y}`)]).toBe(300);
    expect(mid[cab.indexOf(`Por llegar ${Y + 1} en adelante`)]).toBe(150);
    expect(mid[cab.indexOf(`Cobertura (meses de venta ${Y + 1})`)]).toBe(7.7);
    const conInf = { ...e.laminas[0], agrupaciones: e.laminas[0].agrupaciones.map((a) => (a.agrupacion_marca_id === ID.MID ? { ...a, cobertura: "inf" as const } : a)) };
    const h2 = hojasMesa({ ...e, laminas: [conInf] }).agrupaciones;
    expect(h2.find((f) => f[2] === "Mid Value")![cab.indexOf(`Cobertura (meses de venta ${Y + 1})`)]).toBe("∞");
    expect(agrupacionEnCero(e.laminas[0].agrupaciones[0])).toBe(true);
  });
  it("cabecera del año en curso como en pantalla: «2026 ene–nov u», no «2026 ene–2026-11»", () => {
    const cab = hojasMesa(exportar()).agrupaciones[0] as string[];
    expect(cab).toContain(`${Y} ene–nov u`);
    expect(cab).toContain(`${Y} ene–nov %`);
    expect(cab.join("|")).not.toContain(`ene–${Y}-`);
  });
  it("aviso infantil: las llegadas dicen «sin subgénero», no ceros", () => {
    const inf = detalleInfantil();
    const e = exportar({ grupo: "infantil", laminas: [{ ...exportar().laminas[0], stock: inf.stock, agrupaciones: inf.agrupaciones }] });
    const { agrupaciones } = hojasMesa(e);
    const cab = agrupaciones[0] as string[];
    const mid = agrupaciones.find((f) => f[2] === "Mid Value")!;
    expect(mid[cab.indexOf(`Por llegar a dic ${Y}`)]).toBe("sin subgénero");
    expect(mid[cab.indexOf("Stock hoy (est.)")]).toBe(900);
  });
  it("gmle y notas: grupos por lámina; fecha del stock, meses puente, proyección, parámetros y la convención de aperturas", () => {
    const base = exportar();
    const e = exportar({ laminas: [{ ...base.laminas[0], grupos_gmle: [{ id: ID.Ga, grupo: "Básicos", descripcion: "Polos lisos", es_resto: false, por_definir: true, venta: null, mix: 40, fijada: true, unidades_siguiente: 1119 }] }] });
    const { gmle, notas } = hojasMesa(e);
    expect(gmle[1]).toEqual(["Hombre", "Polos urbanos", "Básicos", "Polos lisos", "por definir", 40, 1119]);
    const texto = notas.map((f) => f.join(" | ")).join("\n");
    expect(texto).toContain(`cierre de ${Y}-11; hoy ${Y}-12-02`);
    expect(texto).toContain("Meses puente | ninguno");
    expect(texto).toContain("Proyección 2026 en trabajo");
    expect(texto).toContain("mes_inicio_ritmo = 7");
    expect(texto).toContain("Tienda Cinco no suma en tiendas actuales; total = tiendas actuales + Tienda Cinco.");
    expect(texto).toContain("lote en borrador sin reparto");
  });
});
