import { describe, expect, it } from "vitest";
import { CABECERA_PRECIOS, COLUMNAS_CALCULADAS, COLUMNAS_IMPORTACION, hojasPrecios } from "../src/components/precios-objetivo/descarga";
import { CAMPOS_IMPORTACION, cuerpoImportacion, puedeAplicar } from "../src/components/precios-objetivo/importar-precios";
import {
  accionesFila,
  consultaUrl,
  contarPorEstado,
  cumpleEstado,
  definicionParaVistaPrevia,
  estadoFila,
  filasVista,
  filtrarSinEstado,
  FILTROS_VACIOS,
  filtroPorDefecto,
  formatearMarcaje,
  leerNumero,
  combinacionFilaReporte,
  leerParametrosUrl,
  parametrosSinCambios,
  resumenGrupos,
  textoAvisoParametros,
  textoBandaParametros,
  textoConfirmarQuitar,
  textoContador,
  textoError,
  textoGrupo,
  validarFormulario,
  validarParametros,
  valoresDeDefinicion,
  valoresDeParametros,
} from "../src/components/precios-objetivo/vista";
import type { ArchivoImportacion } from "../src/components/importador/tipos";
import { filaImportacionPreciosSchema, importarPreciosObjetivoSchema, MENSAJES_PRECIO } from "../src/lib/precios-objetivo/esquemas";
import type { ReporteImportacionPreciosApi } from "../src/lib/precios-objetivo/tipos-api";
import { IDS, PARAMETROS_V1, tablaEjemplo } from "./precios-objetivo.pantalla.fixture";

/** Lógica pura de la pantalla de precios objetivo (M15, ficha 15 §4): estados, filtros, formato, validación, Excel e importación. */

const vista = filasVista(tablaEjemplo());
const porLinea = (linea: string, agrupacion: string) => {
  const f = vista.find((x) => x.linea === linea && x.agrupacion === agrupacion);
  if (!f) throw new Error(`sin fila ${linea} × ${agrupacion}`);
  return f;
};

describe("estado y acciones de cada combinación", () => {
  it("sin fila, definida, quitada y fuera de vigencia", () => {
    expect(porLinea("DENIM", "RECONOCIDO").estado).toBe("definida");
    expect(porLinea("DENIM", "ULTRA LOW").estado).toBe("sin_definir");
    expect(porLinea("BLUSAS", "RECONOCIDO").estado).toBe("quitada");
    expect(porLinea("POLO", "RECONOCIDO").estado).toBe("fuera_de_vigencia");
    expect(estadoFila({ definicion: null, vigente: false })).toBe("sin_definir");
  });

  it("acciones por estado para admin y planner (ficha 15 §4.2)", () => {
    expect(accionesFila(porLinea("DENIM", "ULTRA LOW").fila, true)).toEqual(["definir"]);
    expect(accionesFila(porLinea("DENIM", "RECONOCIDO").fila, true)).toEqual(["editar", "quitar", "historial"]);
    expect(accionesFila(porLinea("BLUSAS", "RECONOCIDO").fila, true)).toEqual(["reactivar", "historial"]);
    expect(accionesFila(porLinea("POLO", "RECONOCIDO").fila, true)).toEqual(["quitar", "historial"]);
  });

  it("el comprador solo ve [Historial], y solo donde hay fila", () => {
    for (const x of vista) {
      const a = accionesFila(x.fila, false);
      expect(a).toEqual(x.fila.definicion ? ["historial"] : []);
    }
  });

  it("una quitada que ya no es vigente no se puede volver a definir", () => {
    const f = { ...porLinea("BLUSAS", "RECONOCIDO").fila, vigente: false };
    expect(accionesFila(f, true)).toEqual(["historial"]);
  });
});

describe("filtros", () => {
  it("por defecto: el comprador entra con «Definidas»; admin y planner con «Del plan sin definir» si hay cerrada y «Todas» si no", () => {
    expect(filtroPorDefecto("comprador", true)).toBe("definidas");
    expect(filtroPorDefecto("comprador", false)).toBe("definidas");
    expect(filtroPorDefecto("admin", true)).toBe("plan_sin_definir");
    expect(filtroPorDefecto("planner", true)).toBe("plan_sin_definir");
    expect(filtroPorDefecto("planner", false)).toBe("todas");
  });

  it("los cinco estados cuentan como en la ficha: la quitada es «sin definir» y la fuera de vigencia no es «definida»", () => {
    expect(contarPorEstado(vista)).toEqual({ todas: 5, definidas: 2, sin_definir: 2, plan_sin_definir: 2, fuera_de_vigencia: 1 });
    expect(cumpleEstado(porLinea("POLO", "RECONOCIDO").fila, "definidas")).toBe(false);
    expect(cumpleEstado(porLinea("BLUSAS", "RECONOCIDO").fila, "plan_sin_definir")).toBe(true);
  });

  it("búsqueda por línea («contiene», sin mayúsculas ni tildes), género, mundo y agrupaciones", () => {
    expect(filtrarSinEstado(vista, { ...FILTROS_VACIOS, linea: "den" }).map((x) => x.linea)).toEqual(["DENIM", "DENIM"]);
    expect(filtrarSinEstado(vista, { ...FILTROS_VACIOS, linea: "  BLÚ " })).toHaveLength(2);
    expect(filtrarSinEstado(vista, { ...FILTROS_VACIOS, genero: IDS.mujer })).toHaveLength(2);
    expect(filtrarSinEstado(vista, { ...FILTROS_VACIOS, mundo: IDS.urbano })).toHaveLength(3);
    expect(filtrarSinEstado(vista, { ...FILTROS_VACIOS, agrupaciones: [IDS.ultraLow] }).every((x) => x.agrupacion === "ULTRA LOW")).toBe(true);
  });

  it("orden: género, mundo, línea y la agrupación en el orden de M2", () => {
    expect(vista.map((x) => `${x.linea}×${x.agrupacion}`)).toEqual(["DENIM×ULTRA LOW", "DENIM×RECONOCIDO", "POLO×RECONOCIDO", "BLUSAS×ULTRA LOW", "BLUSAS×RECONOCIDO"]);
  });

  it("resumen del grupo «HOMBRE · URBANO · definidas 1 de 2» sobre las vigentes", () => {
    const r = resumenGrupos(vista);
    expect(textoGrupo("HOMBRE · URBANO", r.get("HOMBRE · URBANO"))).toBe("HOMBRE · URBANO · definidas 1 de 2");
    expect(textoGrupo("MUJER · CASUAL", r.get("MUJER · CASUAL"))).toBe("MUJER · CASUAL · definidas 1 de 2");
  });
});

describe("objetivos y formato", () => {
  it("99.90 / 49.90 / 2.5 con la v1 da los cinco orígenes de la ficha; Perú con IGV aparte", () => {
    const o = porLinea("DENIM", "RECONOCIDO").objetivos;
    expect(o?.map((x) => [x.clave, x.max, x.min])).toEqual([
      ["peru", 33.86, 16.92],
      ["panama", 7.74, 3.87],
      ["usa", 7.17, 3.58],
      ["europa", 6.35, 3.17],
      ["asia", 7.44, 3.72],
    ]);
    expect([o?.[0].max_con_igv, o?.[0].min_con_igv]).toEqual([39.96, 19.96]);
  });

  it("sin definir y quitada no tienen objetivos", () => {
    expect(porLinea("DENIM", "ULTRA LOW").objetivos).toBeNull();
    expect(porLinea("BLUSAS", "RECONOCIDO").objetivos).toBeNull();
  });

  it("el marcaje muestra el tercer decimal solo si no es 0", () => {
    expect(formatearMarcaje(2.5)).toBe("2.50");
    expect(formatearMarcaje(2.569)).toBe("2.569");
    expect(formatearMarcaje(2.56)).toBe("2.56");
    expect(formatearMarcaje(13.4)).toBe("13.40");
  });

  it("banda de parámetros y contador con el formato es-PE", () => {
    const b = textoBandaParametros(PARAMETROS_V1);
    expect(b).toContain("Parámetros v1 · Perú 1.00 · Panamá 1.25 · USA 1.35 · Europa 1.30 · Asia 1.30 · US$ 3.50 · € 4.10 · IGV 18 %");
    expect(b).toContain("guardados por Sistema el 05/12/2026");
    expect(textoContador(tablaEjemplo().totales)).toBe("Definidas 2 de 2,950 combinaciones · 2 del plan sin definir · 1 definida fuera de vigencia");
    expect(textoContador({ ...tablaEjemplo().totales, no_vigentes: 2 })).toContain("· 2 definidas fuera de vigencia");
  });

  it("textos de quitar, aviso de parámetros y errores de la API", () => {
    expect(textoConfirmarQuitar("HOMBRE · URBANO · DENIM × RECONOCIDO")).toBe(
      "Quitar el precio objetivo de HOMBRE · URBANO · DENIM × RECONOCIDO. La combinación vuelve a «Sin definir»; los valores quedan en el historial y puedes volver a definirla."
    );
    expect(textoAvisoParametros({ version: 3 })).toBe("Los parámetros cambiaron a la v3 mientras editabas; los objetivos que ves ahora usan la v3.");
    expect(textoError({ mensaje: "x", codigo: "precio_cambio" })).toBe("Alguien guardó este precio mientras lo editabas. Recarga para ver lo último.");
    expect(textoError({ mensaje: "x", codigo: "combinacion_no_vigente" })).toBe("Este GML o esta agrupación ya no están vigentes.");
    expect(textoError({ mensaje: "Mensaje de la API", codigo: null })).toBe("Mensaje de la API");
  });
});

describe("formulario Definir / Editar", () => {
  it("lee el punto de la pantalla, la coma decimal y los miles; vacío o texto es NaN", () => {
    expect(leerNumero("99.90")).toBe(99.9);
    expect(leerNumero("2,5")).toBe(2.5);
    expect(leerNumero("S/ 1,299.90")).toBe(1299.9);
    expect(leerNumero("")).toBeNaN();
    expect(leerNumero("abc")).toBeNaN();
    expect(leerNumero("1,2,3")).toBeNaN();
  });

  it("lee como leerDecimalCelda: coma ambigua es error, «1,299.90» son miles y «99,90» es decimal", () => {
    expect(leerNumero("1,299")).toBeNaN();
    expect(leerNumero("2,569")).toBeNaN();
    expect(leerNumero("1,299.90")).toBe(1299.9);
    expect(leerNumero("99,90")).toBe(99.9);
    expect(leerNumero("S/. 99,90")).toBe(99.9);
    expect(leerNumero("-5")).toBe(-5);
    const r = validarFormulario({ pvp_maximo: "1,299", pvp_minimo: "49.90", marcaje: "2,5", nota: "" });
    expect(r.ok ? {} : r.errores).toEqual({ pvp_maximo: MENSAJES_PRECIO.pvpNumero });
    expect(validarFormulario({ pvp_maximo: "-5", pvp_minimo: "1", marcaje: "2", nota: "" })).toMatchObject({ ok: false, errores: { pvp_maximo: MENSAJES_PRECIO.pvpPositivo } });
    const ok = validarFormulario({ pvp_maximo: "1,299.90", pvp_minimo: "99,90", marcaje: "2.5", nota: "" });
    expect(ok.ok && ok.definicion).toMatchObject({ pvp_maximo: 1299.9, pvp_minimo: 99.9 });
  });

  it("bloquea con los mismos textos que zod (R5)", () => {
    const e = (v: Partial<{ pvp_maximo: string; pvp_minimo: string; marcaje: string; nota: string }>) => {
      const r = validarFormulario({ pvp_maximo: "99.90", pvp_minimo: "49.90", marcaje: "2.5", nota: "", ...v });
      return r.ok ? {} : r.errores;
    };
    expect(e({ pvp_minimo: "120" }).pvp_minimo).toBe(MENSAJES_PRECIO.minimoMayor);
    expect(e({ pvp_maximo: "0" }).pvp_maximo).toBe(MENSAJES_PRECIO.pvpPositivo);
    expect(e({ pvp_maximo: "100000" }).pvp_maximo).toBe(MENSAJES_PRECIO.pvpMaximo);
    expect(e({ marcaje: "0" }).marcaje).toBe(MENSAJES_PRECIO.marcajePositivo);
    expect(e({ marcaje: "25" }).marcaje).toBe(MENSAJES_PRECIO.marcajeMaximo);
    expect(e({ nota: "x".repeat(201) }).nota).toBe(MENSAJES_PRECIO.notaLarga);
    expect(e({ marcaje: "" }).marcaje).toBe(MENSAJES_PRECIO.marcajeNumero);
  });

  it("un marcaje 0.8 no bloquea (solo avisa) y los valores salen redondeados como los guarda la base", () => {
    const r = validarFormulario({ pvp_maximo: "99.904", pvp_minimo: "49,9", marcaje: "0.8", nota: "  " });
    expect(r).toEqual({ ok: true, definicion: { pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 0.8, nota: null } });
  });

  it("reactivar y editar prellenan los últimos valores, con el tercer decimal solo si hace falta", () => {
    const quitada = porLinea("BLUSAS", "RECONOCIDO").fila.definicion;
    expect(quitada && valoresDeDefinicion(quitada)).toEqual({ pvp_maximo: "129.90", pvp_minimo: "39.90", marcaje: "2.60", nota: "solo outlet" });
    expect(valoresDeDefinicion({ pvp_maximo: 1299.9, pvp_minimo: 9.9, marcaje: 2.569, nota: null })).toEqual({ pvp_maximo: "1299.90", pvp_minimo: "9.90", marcaje: "2.569", nota: "" });
  });

  it("la vista previa sale apenas hay dos PVP y un marcaje positivos", () => {
    expect(definicionParaVistaPrevia({ pvp_maximo: "99.9", pvp_minimo: "", marcaje: "2.5", nota: "" })).toBeNull();
    expect(definicionParaVistaPrevia({ pvp_maximo: "99.9", pvp_minimo: "49.9", marcaje: "2.5", nota: "" })).toEqual({ pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5 });
  });
});

describe("parámetros teóricos", () => {
  it("precarga la vigente, valida con el esquema de la API y detecta «sin cambios» tras redondear", () => {
    const v = valoresDeParametros(PARAMETROS_V1);
    const r = validarParametros(v, 1);
    expect(r.ok).toBe(true);
    if (r.ok) expect(parametrosSinCambios(r.cuerpo, PARAMETROS_V1)).toBe(true);
    const r2 = validarParametros({ ...v, tipo_cambio_usd: "3.6" }, 1);
    expect(r2.ok && parametrosSinCambios(r2.cuerpo, PARAMETROS_V1)).toBe(false);
    const r3 = validarParametros({ ...v, factor_usa: "6" }, 1);
    expect(r3.ok ? null : r3.errores.factor_usa).toBe(MENSAJES_PRECIO.factor);
    const r4 = validarParametros({ ...v, tipo_cambio_eur: "0.1" }, 1);
    expect(r4.ok ? null : r4.errores.tipo_cambio_eur).toBe(MENSAJES_PRECIO.tipoCambio);
  });
});

describe("URL", () => {
  it("pestaña y filtros del historial; lo desconocido cae en el defecto", () => {
    const get = (q: string) => (k: string) => new URLSearchParams(q).get(k);
    expect(leerParametrosUrl(get(""))).toEqual({ pestana: "precios", precio: null, lote: null });
    expect(leerParametrosUrl(get(`pestana=historial&precio=${IDS.defPolo}`))).toEqual({ pestana: "historial", precio: IDS.defPolo, lote: null });
    expect(leerParametrosUrl(get("pestana=otra&precio=no-uuid")).pestana).toBe("precios");
    expect(consultaUrl({ pestana: "historial", precio: IDS.defPolo, lote: null })).toBe(`pestana=historial&precio=${IDS.defPolo}`);
    expect(consultaUrl({ pestana: "precios", precio: IDS.defPolo, lote: null })).toBe("");
  });
});

describe("Excel", () => {
  const hojas = hojasPrecios(vista, PARAMETROS_V1);

  it("la hoja PRECIOS lleva las ocho columnas de importación, ESTADO, EN_PLAN y las diez calculadas", () => {
    expect(COLUMNAS_CALCULADAS).toEqual(["PERU_PEN_MAX", "PERU_PEN_MIN", "PANAMA_USD_MAX", "PANAMA_USD_MIN", "USA_USD_MAX", "USA_USD_MIN", "EUROPA_EUR_MAX", "EUROPA_EUR_MIN", "ASIA_USD_MAX", "ASIA_USD_MIN"]);
    expect(hojas.PRECIOS[0]).toEqual([...COLUMNAS_IMPORTACION, "ESTADO", "EN_PLAN", ...COLUMNAS_CALCULADAS]);
    expect(CABECERA_PRECIOS).toHaveLength(20);
    expect(hojas.PRECIOS).toHaveLength(vista.length + 1);
  });

  it("una definida trae sus valores y los diez objetivos; las sin definir y las quitadas van vacías (se reimportan como «sin valores»)", () => {
    const idx = (x: { linea: string; agrupacion: string }) => vista.findIndex((v) => v.linea === x.linea && v.agrupacion === x.agrupacion) + 1;
    const def = hojas.PRECIOS[idx({ linea: "DENIM", agrupacion: "RECONOCIDO" })];
    expect(def).toEqual(["HOMBRE", "URBANO", "DENIM", "RECONOCIDO", 99.9, 49.9, 2.5, null, "DEFINIDA", "SI", 33.86, 16.92, 7.74, 3.87, 7.17, 3.58, 6.35, 3.17, 7.44, 3.72]);
    const quitada = hojas.PRECIOS[idx({ linea: "BLUSAS", agrupacion: "RECONOCIDO" })];
    expect(quitada.slice(4, 10)).toEqual([null, null, null, null, "QUITADA", "SI"]);
    expect(quitada.slice(10).every((c) => c === null)).toBe(true);
    const fuera = hojas.PRECIOS[idx({ linea: "POLO", agrupacion: "RECONOCIDO" })];
    expect(fuera[8]).toBe("FUERA_DE_VIGENCIA");
    expect(fuera[4]).toBe(79.9);
  });

  it("la hoja PARAMETROS trae la versión, los ocho valores, quién y cuándo, y la moneda de cada origen", () => {
    const m = new Map(hojas.PARAMETROS.slice(1).map((f) => [f[0], f[1]]));
    expect(m.get("VERSION")).toBe(1);
    expect(m.get("FACTOR_USA")).toBe(1.35);
    expect(m.get("TIPO_CAMBIO_EUR")).toBe(4.1);
    expect(m.get("IGV_PCT")).toBe(18);
    expect(m.get("GUARDADO_POR")).toBe("Sistema");
    expect(m.get("MONEDA_EUROPA")).toBe("EUR");
    expect(m.get("MONEDA_PERU")).toBe("PEN");
  });
});

describe("importación", () => {
  const archivo: ArchivoImportacion = {
    nombre: "precios-objetivo.xlsx",
    tamano: 1000,
    hojas: ["PRECIOS", "PARAMETROS"],
    hoja: "PRECIOS",
    columnas: [...CABECERA_PRECIOS],
    filas: [Object.fromEntries(CABECERA_PRECIOS.map((c) => [c, c === "GENERO" ? "HOMBRE" : c === "PVP_MAXIMO" ? "99.9" : "x"]))],
  };
  const mapeo = { genero: "GENERO", mundo: "MUNDO", linea: "LINEA", agrupacion_marca: "AGRUPACION_MARCA", pvp_maximo: "PVP_MAXIMO", pvp_minimo: "PVP_MINIMO", marcaje: "MARCAJE", nota: "NOTA" };
  const previa: ReporteImportacionPreciosApi = {
    modo: "previsualizar",
    huella: "0123456789abcdef0123456789abcdef",
    parametros_version: 1,
    resumen: { crear: 1, editar: 0, reactivar: 0, sin_cambios: 3, sin_valores: 1, errores: 0 },
    filas: [],
    aviso_parametros: null,
  };

  it("las ocho columnas mapeadas se autodetectan con los nombres del Excel exportado", () => {
    expect(CAMPOS_IMPORTACION.map((c) => c.alias[0])).toEqual([...COLUMNAS_IMPORTACION]);
  });

  it("solo viajan las ocho columnas: las calculadas, ESTADO y EN_PLAN no (el esquema de fila es estricto)", () => {
    const c = cuerpoImportacion("previsualizar", archivo, mapeo, null);
    expect(Object.keys(c.filas[0]).sort()).toEqual(["agrupacion_marca", "genero", "linea", "marcaje", "mundo", "nota", "pvp_maximo", "pvp_minimo"]);
    expect(filaImportacionPreciosSchema.safeParse(c.filas[0]).success).toBe(true);
    expect(importarPreciosObjetivoSchema.safeParse(c).success).toBe(true);
    expect(c).not.toHaveProperty("huella_previa");
  });

  it("aplicar manda la huella y la versión de parámetros de la vista previa", () => {
    const c = cuerpoImportacion("aplicar", archivo, mapeo, previa);
    expect(c).toMatchObject({ modo: "aplicar", huella_previa: previa.huella, parametros_version_vista: 1, archivo_nombre: "precios-objetivo.xlsx" });
    expect(importarPreciosObjetivoSchema.safeParse(c).success).toBe(true);
  });

  it("[Aplicar] exige vista previa, cero errores y algún cambio", () => {
    expect(puedeAplicar(null, false)).toBe(false);
    expect(puedeAplicar(previa, false)).toBe(true);
    expect(puedeAplicar(previa, true)).toBe(false);
    expect(puedeAplicar({ ...previa, resumen: { ...previa.resumen, errores: 1 } }, false)).toBe(false);
    expect(puedeAplicar({ ...previa, resumen: { ...previa.resumen, crear: 0 } }, false)).toBe(false);
  });
});

describe("combinación de cada fila del reporte de importación", () => {
  const nombres = new Map([[`${IDS.gmlDenim}|${IDS.ultraLow}`, "HOMBRE · URBANO · DENIM × ULTRA LOW"]]);
  const filas = [
    { genero: "HOMBRE", mundo: "URBANO", linea: "DENIM", agrupacion_marca: "ULTRA LOW" },
    { genero: " MUJER ", mundo: "CASUAL", linea: "FALDAS", agrupacion_marca: "RECONOCIDO" },
    { genero: "", mundo: "", linea: "", agrupacion_marca: "" },
  ];

  it("el nombre de la tabla si la clave está en ella", () => {
    expect(combinacionFilaReporte({ fila_archivo: 1, clave: `${IDS.gmlDenim}|${IDS.ultraLow}` }, nombres, filas)).toBe("HOMBRE · URBANO · DENIM × ULTRA LOW");
  });

  it("si no está (gml_no_vigente de un GML nunca definido o sin resolver), el texto del archivo; «—» si no hay nada", () => {
    expect(combinacionFilaReporte({ fila_archivo: 2, clave: "gml-viejo|agr" }, nombres, filas)).toBe("MUJER · CASUAL · FALDAS × RECONOCIDO");
    expect(combinacionFilaReporte({ fila_archivo: 2, clave: null }, nombres, filas)).toBe("MUJER · CASUAL · FALDAS × RECONOCIDO");
    expect(combinacionFilaReporte({ fila_archivo: 3, clave: null }, nombres, filas)).toBe("—");
    expect(combinacionFilaReporte({ fila_archivo: 9, clave: null }, nombres, filas)).toBe("—");
    expect(combinacionFilaReporte({ fila_archivo: 2, clave: null }, nombres, undefined)).toBe("—");
  });
});
