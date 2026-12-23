import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

vi.mock("next/navigation", () => ({ usePathname: () => "/compras/registro", useSearchParams: () => new URLSearchParams(""), useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }) }));

import { construirHojaLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { hojaPagosCorregida } from "@/components/compras/descarga-corregido";
import { FILAS_MODALIDADES_GUIA, lineasGuiaPagos, SECCION_GUIA_PAGOS } from "@/components/compras/guia-importar";
import { GuiaImportar, ReporteImportacionCompras } from "@/components/compras/importar-compras";
import { cuerpoImportarCompras, errorDeArchivoCompras, esCsvDePagos, leerArchivoCompras, leerLibroCompras, SIN_HOJA_COMPRAS, textoFaltanColumnasPagos } from "@/components/compras/leer-archivo-compras";
import { PagosImportacion } from "@/components/compras/pagos-importacion";
import { CAMPOS_COMPRAS, CATALOGO_PLANTILLA_VACIO, celdasPlantillaPagos, celdasTextoPlantilla, libroPlantillaCompras } from "@/components/compras/plantilla-compras";
import {
  compararPagosAplicados,
  filasPagosRechazadas,
  mensajeConfirmarPagos,
  resumenPagosImportacion,
  textoAplicarPagos,
  textoResumenPagos,
  textoSinFormaDePagoPrevista,
} from "@/components/compras/vista-pagos-importacion";
import { detectarMapeo } from "@/components/importador/mapeo";
import { celdaReversible, ENCABEZADOS_PAGOS_ARCHIVO, FILAS_EJEMPLO_PAGOS, textoDeCelda } from "@/lib/compras/hoja-pagos-archivo";
import { claveCompraImportacion } from "@/lib/compras/importar";
import type { PagosCompraImportacionApi, PagosImportacionApi, ReporteImportacionComprasApi } from "@/lib/compras/tipos-api";
import { celdaSegura } from "@/lib/mesa/excel";

/**
 * Ficha 08p E2 (§4.4): la hoja `PAGOS` desde un Excel REAL (se escribe con SheetJS, se lee como lo hace el navegador y se mira lo que se envía),
 * la plantilla y lo que dice la vista previa. Datos inventados.
 */

type CeldaPrueba = string | number | null | XLSX.CellObject;
/** Una celda de fecha de Excel: la serie con su formato. */
const fechaExcel = (iso: string, z = "dd/mm/yyyy"): XLSX.CellObject => ({ t: "n", v: Date.parse(`${iso}T00:00:00Z`) / 86_400_000 + 25_569, z });
const hoja = (filas: CeldaPrueba[][]): XLSX.WorkSheet => XLSX.utils.aoa_to_sheet(filas as unknown[][]);
function archivoDe(hojas: Record<string, XLSX.WorkSheet>, nombre = "pagos.xlsx"): File {
  const libro = XLSX.utils.book_new();
  for (const [n, h] of Object.entries(hojas)) XLSX.utils.book_append_sheet(libro, h, n);
  return new File([XLSX.write(libro, { bookType: "xlsx", type: "array" }) as ArrayBuffer], nombre);
}
const CABECERA = [...ENCABEZADOS_PAGOS_ARCHIVO];
const enviado = async (f: File, op: { hoja?: string; cargaInicial?: boolean } = {}) => {
  const a = await leerArchivoCompras(f, op.hoja);
  return cuerpoImportarCompras({ modo: "previsualizar", archivo: a, mapeo: detectarMapeo(a.columnas, CAMPOS_COMPRAS), cargaInicial: op.cargaInicial ?? false, motivo: "Motivo" });
};
const plantilla = () => {
  const { hojas } = libroPlantillaCompras({ cargaInicial: false, catalogo: CATALOGO_PLANTILLA_VACIO });
  const xs = Object.fromEntries(Object.entries(hojas).map(([n, f]) => [n, construirHojaLibro(XLSX, f) as XLSX.WorkSheet]));
  celdasTextoPlantilla(XLSX.utils, xs.COMPRAS, hojas.COMPRAS[0].map(String));
  celdasPlantillaPagos(XLSX.utils, xs.PAGOS);
  return xs;
};
/** Escribe una fila sobre la plantilla, respetando el formato de cada celda (como hace Excel al teclear). */
function llenar(ws: XLSX.WorkSheet, fila: number, valores: Record<string, string | number>) {
  for (const [col, v] of Object.entries(valores)) {
    const ref = XLSX.utils.encode_cell({ r: fila - 1, c: CABECERA.indexOf(col) });
    ws[ref] = { t: typeof v === "number" ? "n" : "s", v, ...(ws[ref]?.z ? { z: ws[ref].z } : {}) };
  }
}

describe("archivo SOLO con la hoja PAGOS", () => {
  const filas: CeldaPrueba[][] = [
    CABECERA,
    ["Proveedor Norte", "PO-1", "SI", "ADELANTO", fechaExcel("2026-11-01"), { t: "n", v: 2832, z: '"S/" #,##0.00' }, "Transferencia", fechaExcel("2026-11-03", "d-mmm-yy")],
    [],
    ["Proveedor Norte", "PO-1", null, "CREDITO", "15/02/2027", { t: "n", v: 6608.000000001, z: "#,##0" }, null, null],
  ];

  it("se lee sin COMPRAS y se envía con `filas` vacías; el monto va como número crudo y cada fila conserva su número de Excel", async () => {
    const a = await leerArchivoCompras(archivoDe({ PAGOS: hoja(filas) }));
    expect(a).toMatchObject({ soloPagos: true, filas: [], hojas: [], hoja: null, pagos: { hoja: "PAGOS", conDatos: 2, ejemplos: 0, faltan: [] } });
    const c = await enviado(archivoDe({ PAGOS: hoja(filas) }), { cargaInicial: true });
    expect(c.filas).toEqual([]);
    // La carga inicial es para compras nuevas: aquí no hay, así que no viaja (ni su motivo).
    expect(c.carga_inicial).toBe(false);
    expect(c.motivo).toBeUndefined();
    expect(c.archivo_nombre).toBe("pagos.xlsx");
    expect(c.pagos).toHaveLength(4);
    expect(c.pagos![1]).toEqual({ proveedor: "Proveedor Norte", referencia: "PO-1", con_igv: "SI", tipo: "ADELANTO", fecha: "2026-11-01", monto: "2832", nota: "Transferencia", pagado_el: "2026-11-03" });
    // La API llama «fila» a la posición: la 4 de la lista es la fila 4 de Excel (la 1 es la cabecera y la 3 está vacía).
    expect(c.pagos![3]).toMatchObject({ tipo: "CREDITO", fecha: "15/02/2027", monto: "6608", con_igv: "", pagado_el: "" });
    expect(Object.values(c.pagos![0]).concat(Object.values(c.pagos![2])).every((v) => v === "")).toBe(true);
  });

  it("también con COMPRAS vacía, solo con cabecera o con su fila de ejemplo sin tocar", async () => {
    const conCompras = (h: XLSX.WorkSheet) => archivoDe({ COMPRAS: h, PAGOS: hoja(filas) });
    for (const h of [hoja([]), hoja([["PROVEEDOR", "FECHA_COMPRA", "REFERENCIA", "LINEA_ORDINAL", "UNIDADES"]]), plantilla().COMPRAS]) {
      const a = await leerArchivoCompras(conCompras(h));
      expect(a.soloPagos).toBe(true);
      expect(errorDeArchivoCompras(a)).toBeNull();
    }
  });

  it("una hoja suelta con las columnas de PAGOS, con otro nombre, se reconoce", async () => {
    const a = await leerArchivoCompras(archivoDe({ Hoja1: hoja(filas) }));
    expect(a).toMatchObject({ soloPagos: true, pagos: { hoja: "Hoja1", conDatos: 2 } });
  });

  it("con un título encima de la cabecera y las columnas en otro orden", async () => {
    const c = await enviado(archivoDe({ pagos: hoja([["Pagos de noviembre"], [], ["Monto", "Fecha probable", "Tipo", "Referencia", "Proveedor"], [500, fechaExcel("2026-12-31"), "Contado", "R-9", "Taller Sur"]]) }));
    expect(c.pagos![3]).toMatchObject({ proveedor: "Taller Sur", referencia: "R-9", tipo: "Contado", fecha: "2026-12-31", monto: "500" });
  });
});

describe("montos y fechas tal como están en la celda", () => {
  const una = async (extra: Partial<Record<(typeof CABECERA)[number], CeldaPrueba>>) => {
    const base: Record<string, CeldaPrueba> = { PROVEEDOR: "P", REFERENCIA: "R", TIPO: "CONTADO", FECHA: "2026-12-01", MONTO: 1 };
    const f = CABECERA.map((c) => ({ ...base, ...extra })[c] ?? null);
    return (await enviado(archivoDe({ PAGOS: hoja([CABECERA, f]) }))).pagos![1];
  };

  it("MONTO: el número crudo con dos decimales, sea cual sea su formato; un porcentaje o una fecha NO se vuelven monto", async () => {
    expect((await una({ MONTO: { t: "n", v: 1234567.891, z: '"S/" #,##0' } })).monto).toBe("1234567.89");
    expect((await una({ MONTO: { t: "n", v: 0.1 + 0.2, z: "General" } })).monto).toBe("0.3");
    expect((await una({ MONTO: { t: "n", v: 0.3, z: "0%" } })).monto).toBe("30%");
    expect((await una({ MONTO: fechaExcel("2026-11-05") })).monto).toBe("2026-11-05");
    // Un texto viaja como está: lo juzga la API («S/ 1,000» se rechaza con su motivo).
    expect((await una({ MONTO: "S/ 1,000.00" })).monto).toBe("S/ 1,000.00");
  });

  afterEach(() => vi.unstubAllEnvs());
  it.each(["America/Lima", "Pacific/Auckland", "Asia/Kolkata", "UTC"])("las fechas no se corren un día (%s)", async (tz) => {
    vi.stubEnv("TZ", tz);
    const f = await una({ FECHA: fechaExcel("2026-12-31"), PAGADO_EL: { ...fechaExcel("2026-03-01"), v: (fechaExcel("2026-03-01").v as number) + 0.99 } });
    expect([f.fecha, f.pagado_el]).toEqual(["2026-12-31", "2026-03-01"]);
  });

  it("una fecha sin formato (serie suelta) viaja como serie; un libro con origen en 1904 se corrige", async () => {
    expect((await una({ FECHA: 46387 })).fecha).toBe("46387");
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja([CABECERA, ["P", "R", null, "CONTADO", { ...fechaExcel("2026-12-31"), v: (fechaExcel("2026-12-31").v as number) - 1462 }, 10, null, null]]), "PAGOS");
    libro.Workbook = { WBProps: { date1904: true } };
    const f = new File([XLSX.write(libro, { bookType: "xlsx", type: "array" }) as ArrayBuffer], "mac.xlsx");
    expect((await enviado(f)).pagos![1].fecha).toBe("2026-12-31");
  });

  it("REFERENCIA numérica larga va entera, no en notación científica", async () => {
    expect((await una({ REFERENCIA: 450001234567890 })).referencia).toBe("450001234567890");
  });
});

describe("hojas PAGOS que llegan muy abajo", () => {
  const FILA = ["Proveedor Norte", "PO-1", "SI", "CONTADO", "2026-12-01", 10, null, null];
  /** Una hoja con un pago en la fila 2 y, además, las celdas que se indiquen (referencia de Excel → celda). */
  const con = (celdas: Record<string, XLSX.CellObject>) => {
    const h = hoja([CABECERA, FILA]);
    const filas = Object.keys(celdas).map((ref) => XLSX.utils.decode_cell(ref).r);
    Object.assign(h, celdas, { "!ref": XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(1, ...filas), c: 8 } }) });
    return h;
  };
  /** El libro ya abierto por SheetJS: escribirlo de verdad recorre el rango entero (segundos), y aquí se prueba lo que hace Vector2 con él. */
  const leer = (h: XLSX.WorkSheet) => leerLibroCompras(XLSX.utils, { SheetNames: ["PAGOS"], Sheets: { PAGOS: h } });
  const PROVEEDOR: XLSX.CellObject = { t: "s", v: "Proveedor Norte" };

  it("un pago en la última fila de Excel no rellena un millón de filas y se rechaza con el mensaje del máximo", () => {
    const a = leer(con({ A1048576: PROVEEDOR }));
    expect(a.pagos).toMatchObject({ ultimaFila: 1_048_576, conDatos: 2 });
    expect(a.pagos!.filas).toHaveLength(2);
    expect(errorDeArchivoCompras(a)).toBe("La hoja PAGOS llega hasta la fila 1,048,576; el máximo por importación es 20,000.");
  });

  it("el tope es exacto: la fila 20 000 entra y la 20 001 no", async () => {
    const justa = leer(con({ A20000: PROVEEDOR }));
    expect(justa.pagos!.filas).toHaveLength(20_000);
    expect(justa.pagos!.filas[19_999].proveedor).toBe("Proveedor Norte");
    expect(errorDeArchivoCompras(justa)).toBeNull();
    await expect(leerArchivoCompras(archivoDe({ PAGOS: con({ A20001: PROVEEDOR }) }))).rejects.toThrow("La hoja PAGOS llega hasta la fila 20,001; el máximo por importación es 20,000.");
  });

  it("las filas vacías del final (espacios, formato o algo fuera de las columnas) no rechazan un archivo válido", () => {
    const a = leer(con({ A1048576: { t: "s", v: "   " }, F1048575: { t: "z", z: "#,##0.00" }, I1048574: { t: "s", v: "nota suelta" } }));
    expect(a.pagos).toMatchObject({ conDatos: 1, ultimaFila: 2 });
    expect(a.pagos!.filas).toHaveLength(2);
    expect(errorDeArchivoCompras(a)).toBeNull();
  });
});

describe("la neutralización de fórmulas no rompe la clave", () => {
  const nombres = ["=Suma Textil", "+Moda", "-Taller", "@Feria", "'=Raro", "Proveedor Norte", "D'Alessio"];

  it("exportar (SIN_FORMA_DE_PAGO), pegar en PAGOS e importar devuelve el mismo nombre", async () => {
    const filas = nombres.map((n) => [celdaReversible(n), celdaReversible("-R/1"), "NO", "CONTADO", "2026-12-01", 10, "", ""]);
    // En el archivo, ninguna celda empieza como una fórmula.
    expect(filas.flat().filter((v) => typeof v === "string" && /^[=+\-@]/.test(v))).toEqual([]);
    const c = await enviado(archivoDe({ PAGOS: hoja([CABECERA, ...filas]) }));
    const leidos = c.pagos!.slice(1);
    expect(leidos.map((f) => f.proveedor)).toEqual(nombres);
    leidos.forEach((f, i) => expect(claveCompraImportacion(f)).toBe(claveCompraImportacion({ proveedor: nombres[i], referencia: "-R/1" })));
    // Lo mismo con el apóstrofo de `celdaSegura` (la hoja PROVEEDORES de la plantilla).
    expect(textoDeCelda(String(celdaSegura("=Suma Textil")))).toBe("=Suma Textil");
  });

  it("en COMPRAS se quita igual, para que las dos hojas hablen de la misma compra", async () => {
    const compras = hoja([["PROVEEDOR", "FECHA_COMPRA", "REFERENCIA", "LINEA_ORDINAL", "UNIDADES"], ["'=Suma Textil", "2026-10-14", "'-R1", "1", 500]]);
    const c = await enviado(archivoDe({ COMPRAS: compras, PAGOS: hoja([CABECERA, ["=Suma Textil", "'-R1", "", "CONTADO", "2026-12-01", 10, "", ""]]) }));
    expect(c.filas[0]).toMatchObject({ proveedor: "=Suma Textil", referencia: "-R1" });
    expect(c.pagos![1]).toMatchObject({ proveedor: "=Suma Textil", referencia: "-R1" });
  });
});

describe("qué hoja es la de compras", () => {
  const COMPRAS = hoja([["PROVEEDOR", "FECHA_COMPRA", "REFERENCIA", "LINEA_ORDINAL", "UNIDADES"], ["Proveedor Norte", "2026-10-14", "PO-1", "1", 500]]);
  const PAGOS = hoja([CABECERA, ["Proveedor Norte", "PO-1", "", "CONTADO", "2026-12-01", 10, "", ""]]);

  it("PAGOS puede ir primera y no sale en el selector; «Ninguna» lee solo los pagos", async () => {
    const f = archivoDe({ PAGOS, NOTAS: hoja([["x"], ["y"]]), "Mis compras": COMPRAS });
    expect(await leerArchivoCompras(f)).toMatchObject({ hoja: "Mis compras", hojas: ["NOTAS", "Mis compras"], soloPagos: false });
    expect(await leerArchivoCompras(f, SIN_HOJA_COMPRAS)).toMatchObject({ hoja: null, soloPagos: true });
    const c = await enviado(f);
    expect(c.filas).toHaveLength(1);
    expect(c.pagos).toHaveLength(2);
  });

  it("sin PAGOS todo sigue como antes: la primera hoja, y no viaja `pagos`", async () => {
    const f = archivoDe({ Hoja1: COMPRAS, Otra: hoja([["a"], ["b"]]) });
    expect(await leerArchivoCompras(f)).toMatchObject({ hoja: "Hoja1", hojas: ["Hoja1", "Otra"], pagos: null, soloPagos: false });
    expect("pagos" in (await enviado(f))).toBe(false);
  });

  it("si a PAGOS le faltan columnas lo dice: con compras avisa y sin ellas no deja seguir", async () => {
    const mala = hoja([["PROVEEDOR", "TIPO", "FECHA", "MONTO"], ["P", "CONTADO", "2026-12-01", 10]]);
    const a = await leerArchivoCompras(archivoDe({ COMPRAS, PAGOS: mala }));
    expect(textoFaltanColumnasPagos(a.pagos)).toContain("le falta la columna REFERENCIA");
    expect(errorDeArchivoCompras(a)).toBeNull();
    await expect(leerArchivoCompras(archivoDe({ PAGOS: mala }))).rejects.toThrow("le falta la columna REFERENCIA");
    // El Excel de «Pagos comprometidos» tal cual (su PAGOS es otra cosa).
    await expect(leerArchivoCompras(archivoDe({ PAGOS: mala, POR_MES: hoja([["título"], ["Moneda", "Proveedor"], ["PEN", "P"]]) }))).rejects.toThrow("REFERENCIA");
    await expect(leerArchivoCompras(archivoDe({ PAGOS: hoja([CABECERA]) }))).rejects.toThrow("vacía");
  });

  it("un CSV con pagos pide el Excel", () => {
    expect(esCsvDePagos(["PROVEEDOR", "REFERENCIA", "TIPO", "FECHA", "MONTO"])).toBe(true);
    expect(esCsvDePagos(["PROVEEDOR", "FECHA_COMPRA", "REFERENCIA", "LINEA_ORDINAL", "UNIDADES"])).toBe(false);
  });
});

describe("plantilla", () => {
  it("PAGOS lleva sus ocho columnas, FECHA con formato de fecha, MONTO numérico y dos filas de ejemplo que suman la compra de ejemplo", async () => {
    const { hojas } = libroPlantillaCompras({ cargaInicial: false, catalogo: CATALOGO_PLANTILLA_VACIO });
    expect(hojas.PAGOS[0]).toEqual(["PROVEEDOR", "REFERENCIA", "CON_IGV", "TIPO", "FECHA", "MONTO", "NOTA", "PAGADO_EL"]);
    expect(hojas.PAGOS[1].slice(0, 6)).toEqual(["Proveedor Norte", "PO-2211", "NO", "ADELANTO", "2026-11-15", 5700]);
    const total = FILAS_EJEMPLO_PAGOS.reduce((s, f) => s + Number(f.monto), 0);
    const col = (c: string) => hojas.COMPRAS[0].indexOf(c);
    expect(total).toBe(Number(hojas.COMPRAS[1][col("UNIDADES")]) * Number(hojas.COMPRAS[1][col("COSTO_UNITARIO")]));
    const leido = XLSX.read(XLSX.write({ SheetNames: ["PAGOS"], Sheets: { PAGOS: plantilla().PAGOS } }, { bookType: "xlsx", type: "array" }), { type: "array", cellNF: true, sheetStubs: true }).Sheets.PAGOS;
    expect(leido.E2).toMatchObject({ t: "n", z: "yyyy-mm-dd" });
    expect(leido.F2).toMatchObject({ t: "n", v: 5700, z: "#,##0.00" });
    expect([leido.B500.z, leido.E500.z, leido.F500.z, leido.H500.z]).toEqual(["@", "yyyy-mm-dd", "#,##0.00", "yyyy-mm-dd"]);
  });

  it("sin tocar no se puede importar; llenando PAGOS sobre los ejemplos o debajo de ellos, solo viaja lo de la persona", async () => {
    // Sin tocar, la fila de ejemplo de COMPRAS se lee como siempre (y la vista previa la rechaza); las de PAGOS no viajan.
    expect("pagos" in (await enviado(archivoDe(plantilla())))).toBe(false);
    const debajo = plantilla();
    llenar(debajo.PAGOS, 4, { PROVEEDOR: "Taller Sur", REFERENCIA: "3-14", TIPO: "CONTADO", FECHA: fechaExcel("2026-12-20").v as number, MONTO: 900.5 });
    const a = await leerArchivoCompras(archivoDe(debajo));
    expect(a).toMatchObject({ soloPagos: true, pagos: { conDatos: 1, ejemplos: 2 } });
    const c = await enviado(archivoDe(debajo));
    expect(c.filas).toEqual([]);
    expect(c.pagos!.filter((f) => f.proveedor !== "")).toEqual([{ proveedor: "Taller Sur", referencia: "3-14", con_igv: "", tipo: "CONTADO", fecha: "2026-12-20", monto: "900.5", nota: "", pagado_el: "" }]);
    const encima = plantilla();
    llenar(encima.PAGOS, 2, { REFERENCIA: "PO-77" });
    expect((await leerArchivoCompras(archivoDe(encima))).pagos).toMatchObject({ conDatos: 1, ejemplos: 1 });
  });

  it("INSTRUCCIONES y la pantalla explican la forma de pago con las cinco modalidades, sin nombres de módulos", () => {
    const { hojas } = libroPlantillaCompras({ cargaInicial: false, catalogo: CATALOGO_PLANTILLA_VACIO });
    const celdas = hojas.INSTRUCCIONES.flat().map(String);
    const pantalla = renderToStaticMarkup(createElement(GuiaImportar));
    expect(celdas).toContain(SECCION_GUIA_PAGOS);
    for (const l of lineasGuiaPagos()) {
      expect(celdas).toContain(l);
      expect(pantalla).toContain(l.replace(/^\d+\. /, ""));
    }
    expect(FILAS_MODALIDADES_GUIA.map((f) => f[0])).toEqual(["Adelanto", "Contado", "Crédito", "Adelanto + contado", "Adelanto + crédito"]);
    for (const [m] of FILAS_MODALIDADES_GUIA) expect(celdas).toContain(m);
    for (const c of ENCABEZADOS_PAGOS_ARCHIVO) expect(hojas.INSTRUCCIONES.some((f) => f[0] === c && f.length === 5), c).toBe(true);
    expect(lineasGuiaPagos().join(" ")).toContain("el administrador, el planner y el gerente de compras");
    expect(lineasGuiaPagos().join(" ")).not.toMatch(/\bM\d+\b|\b08p\b/);
  });
});

describe("archivo corregido: conserva la hoja PAGOS", () => {
  it("con el proveedor resuelto, el monto como número y las claves neutralizadas; se vuelve a leer igual", async () => {
    const a = await leerArchivoCompras(archivoDe({ PAGOS: hoja([CABECERA, ["prov norte", "-1", "SI", "CONTADO", fechaExcel("2026-12-01"), 1234.5, "", ""], ["=Otro", "R", "", "CONTADO", "2026-12-01", "mil", "", ""]]) }));
    const h = hojaPagosCorregida(a.pagos, [{ nombre: "Prov Norte", proveedor: "Proveedor Norte" }])!;
    expect(h[1]).toEqual(["Proveedor Norte", "'-1", "SI", "CONTADO", "2026-12-01", 1234.5, "", ""]);
    const c = await enviado(archivoDe({ PAGOS: hoja(h) }));
    expect(c.pagos!.slice(1).map((f) => [f.proveedor, f.referencia, f.monto])).toEqual([["Proveedor Norte", "-1", "1234.5"], ["=Otro", "R", "mil"]]);
    expect(hojaPagosCorregida(null, [])).toBeNull();
  });
});

// ─── Lo que dice la vista previa ───

const comp = (o: Partial<PagosCompraImportacionApi> & Pick<PagosCompraImportacionApi, "referencia" | "filas" | "resultado">): PagosCompraImportacionApi => ({
  clave: `PROVEEDOR NORTE|${o.referencia}`,
  proveedor: "Proveedor Norte",
  compra: { id: `id-${o.referencia}`, numero: `C-${o.referencia}` },
  moneda: "USD",
  forma_pago: { modalidad: "adelanto_credito", partes: { adelanto: 1, contado: 0, credito: 1 }, con_igv: false, total: 1000, valor_para_pagar: 1000, cuadre: "cuadra" },
  con_igv_propuesto: true,
  partes_pagadas: 0,
  ...o,
});
function pagosDe(compras: PagosCompraImportacionApi[], avisos: PagosImportacionApi["avisos"] = []): PagosImportacionApi {
  const totales = { pagos_definidos: 0, pagos_completados: 0, pagos_sin_cambios: 0, pagos_distintos: 0, pagos_omitidos: 0 };
  for (const c of compras) totales[c.resultado] += 1;
  return { filas: compras.reduce((s, c) => s + c.filas.length, 0) + avisos.filter((a) => a.codigo === "pago_sin_compra").length, totales, compras, avisos };
}
const aviso = (fila: number, codigo: PagosImportacionApi["avisos"][number]["codigo"], texto: string, referencia: string) => ({ fila, codigo, texto, proveedor: "Proveedor Norte", referencia });
const PAGOS_EJEMPLO = pagosDe(
  [
    comp({ referencia: "1", filas: [2, 3], resultado: "pagos_completados", partes_pagadas: 1 }),
    comp({ referencia: "2", filas: [4, 5, 6], resultado: "pagos_completados", partes_pagadas: 2 }),
    comp({ referencia: "3", filas: [7, 8], resultado: "pagos_omitidos", forma_pago: null }),
    comp({ referencia: "4", filas: [9, 10], resultado: "pagos_distintos" }),
    comp({ referencia: "5", filas: [11], resultado: "pagos_sin_cambios" }),
  ],
  [aviso(4, "pagos_no_cuadran", "Los pagos suman US$ 990.00 y el valor para pagar es US$ 1,000.00.", "2"), aviso(8, "pago_invalido", "Falta el MONTO.", "3"), aviso(9, "pagos_distintos", "La compra C-4 ya tiene otra forma de pago.", "4"), aviso(12, "pago_sin_compra", "No hay ninguna compra con ese proveedor y esa referencia.", "6")],
);
const reporte = (o: Partial<ReporteImportacionComprasApi> = {}): ReporteImportacionComprasApi =>
  ({ modo: "previsualizar", totales: { recibidas: 0, procesadas: 0, omitidas: 0, nuevas: 0, iguales: 0, cambiadas: 0 }, compras_a_crear: [], lineas: [], omitidas: [], avisos: [], aplicadas: [], no_aplicadas: [], k_prima: null, ...o }) as unknown as ReporteImportacionComprasApi;

describe("la vista previa de un archivo solo con PAGOS", () => {
  it("cuenta compras que se completan, partes ya pagadas y por pagar, y lo que no entra", () => {
    expect(resumenPagosImportacion(PAGOS_EJEMPLO)).toEqual({ completadas: 2, nuevas: 0, partesPagadas: 3, partesPorPagar: 2, sinCambios: 1, comprasFuera: 3, filasFuera: 5 });
    expect(textoResumenPagos(PAGOS_EJEMPLO, false)).toBe("Se completará la forma de pago de 2 compras. Entran 5 partes de pago: 3 ya pagadas y 2 por pagar.");
    expect(textoResumenPagos(PAGOS_EJEMPLO, true)).toContain("Se completó la forma de pago de 2 compras.");
    expect(textoAplicarPagos(PAGOS_EJEMPLO)).toBe("Aplicar · completa 2 compras");
    const m = mensajeConfirmarPagos("pagos.xlsx", PAGOS_EJEMPLO);
    expect(m).toContain("quedan marcadas a tu nombre");
    expect(m).toContain("No entran 5 filas de la hoja PAGOS (de 3 compras).");
    expect(m).toContain("No se crea ni se cambia ninguna compra");
  });

  it("cada fila que no entra dice por qué, también las que caen por otra fila de su compra", () => {
    expect(filasPagosRechazadas(PAGOS_EJEMPLO).map((f) => [f.fila, f.motivo, f.detalle])).toEqual([
      [7, "otra_fila", "Entra cuando corrijas la fila 8: la forma de pago de una compra se importa completa."],
      [8, "pago_invalido", "Falta el MONTO."],
      [9, "pagos_distintos", "La compra C-4 ya tiene otra forma de pago."],
      [10, "pagos_distintos", "La compra C-4 ya tiene otra forma de pago."],
      [12, "pago_sin_compra", "No hay ninguna compra con ese proveedor y esa referencia."],
    ]);
  });

  it("la pantalla habla de compras completadas, nunca de «0 compras», y muestra filas, motivos, moneda y lo que no cuadra", () => {
    const h = renderToStaticMarkup(createElement(ReporteImportacionCompras, { titulo: "3. Previsualización", reporte: reporte({ pagos: PAGOS_EJEMPLO }), nombreArchivo: "pagos.xlsx" }));
    expect(h).toContain("Se completará la forma de pago de 2 compras.");
    expect(h).toContain("filas leídas de la hoja PAGOS");
    for (const t of ["0 compras", "Se crearán", "Nada que cargar", "Líneas nuevas"]) expect(h, t).not.toContain(t);
    for (const t of ["Falta el MONTO.", "Fila de Excel", "US$ 1,000.00", "propuesto por la moneda", "Entran, pero revisa el monto (1)", "2 partes ya pagadas"]) expect(h, t).toContain(t);
  });

  it("si nada entra, el botón lo dice; si todo estaba igual, también", () => {
    const nada = pagosDe([comp({ referencia: "3", filas: [2], resultado: "pagos_omitidos", forma_pago: null })], [aviso(2, "pago_invalido", "Falta el MONTO.", "3")]);
    expect(textoAplicarPagos(nada)).toBe("Aplicar · nada que completar");
    expect(textoResumenPagos(nada, false)).toBe("No se completará la forma de pago de ninguna compra.");
    expect(textoResumenPagos(pagosDe([comp({ referencia: "5", filas: [2], resultado: "pagos_sin_cambios" })]), false)).toContain("ya tiene esa misma forma de pago");
    expect(renderToStaticMarkup(createElement(PagosImportacion, { pagos: pagosDe([]), aplicado: false, nombreArchivo: "x.xlsx" }))).toBe("");
  });

  it("compras nuevas sin pagos: la vista previa lo dice antes de aplicar", () => {
    const nueva = { clave: "A|1", proveedor: "A", referencia: "1", fecha_compra: "2026-10-14", moneda: "PEN", lineas: 1, lineas_nuevas: 1, existente: null, forma_pago: null };
    const r = reporte({ compras_a_crear: [nueva] as unknown as ReporteImportacionComprasApi["compras_a_crear"] });
    expect(textoSinFormaDePagoPrevista(r, false)).toContain("La compra del archivo se importará sin forma de pago: el archivo no trae la hoja PAGOS.");
    expect(textoSinFormaDePagoPrevista(r, true)).toContain("agrégala en la hoja PAGOS");
    expect(textoSinFormaDePagoPrevista(reporte(), false)).toBeNull();
    const h = renderToStaticMarkup(createElement(ReporteImportacionCompras, { titulo: "3", reporte: r, nombreArchivo: "x.xlsx" }));
    expect(h).toContain("se importará sin forma de pago");
  });

  it("en el celular cada resultado lleva dos de las tres columnas de su tarjeta: la etiqueta no cabe en una y tapaba la forma de pago", () => {
    const nuevas = pagosDe([comp({ referencia: "9", filas: [2], resultado: "pagos_definidos", compra: null })]);
    for (const [aplicado, etiqueta] of [[false, "Se crea con pagos"], [true, "Creada con pagos"]] as const) {
      const h = renderToStaticMarkup(createElement(PagosImportacion, { pagos: nuevas, aplicado, nombreArchivo: "x.xlsx" }));
      const tarjeta = h.slice(h.indexOf('<ul class="space-y-2 md:hidden" aria-label="Compras de la hoja PAGOS"'));
      const bloque = tarjeta.split("<div class=\"min-w-0").find((x) => x.includes(etiqueta));
      expect(bloque, etiqueta).toMatch(/^ col-span-2"/);
    }
  });

  it("al aplicar, dice cuáles no entraron aunque la vista previa las daba por buenas", () => {
    const aplicado = pagosDe([comp({ referencia: "1", filas: [2, 3], resultado: "pagos_omitidos", forma_pago: null }), comp({ referencia: "2", filas: [4, 5, 6], resultado: "pagos_completados" })], [aviso(2, "pago_no_aplicado", "No pudimos guardar esta forma de pago.", "1")]);
    expect(compararPagosAplicados(PAGOS_EJEMPLO, aplicado)).toEqual([expect.stringContaining("C-1")]);
    expect(compararPagosAplicados(PAGOS_EJEMPLO, PAGOS_EJEMPLO)).toEqual([]);
  });
});
