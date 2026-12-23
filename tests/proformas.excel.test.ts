import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { construirHojaLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { leerParametrosProformas, textosFiltros } from "@/components/proformas/vista-proformas";
import { agregarProforma } from "@/lib/proformas/agregar";
import { COLUMNAS_COMPRAS, COLUMNAS_POR_PROVEEDOR, COLUMNAS_POR_VIAJE, libroProformas, nombreArchivoProformas } from "@/lib/proformas/excel";
import type { FilaProformaApi, FiltrosProforma } from "@/lib/proformas/tipos-api";
import { filaProforma, filasProforma, FILTROS_TODO, HOY, PROVEEDOR, PROVEEDORES } from "./proformas.fixture";

/** El Excel de Proformas (ficha 08q §6.1; R-2, R-12 y R-20). */

const libro = (filas: FilaProformaApi[] = filasProforma(), f: Partial<FiltrosProforma> = {}, consulta = "") =>
  libroProformas({
    agregada: agregarProforma(filas, { ...FILTROS_TODO, ...f }),
    hoy: HOY,
    vista: "viajes",
    filtros: textosFiltros(leerParametrosProformas((k) => new URLSearchParams(consulta).get(k)), { viaje: "Todos", proveedor: "Todos" }),
  });
const columna = (hoja: (string | number | null)[][], nombre: string) => {
  const i = hoja[0].indexOf(nombre);
  expect(i, nombre).toBeGreaterThanOrEqual(0);
  return hoja.slice(1).map((f) => f[i]);
};
const suma = (xs: (string | number | null)[]) => xs.reduce<number>((a, x) => a + (typeof x === "number" ? x : 0), 0);

describe("libro de Proformas", () => {
  it("cuatro hojas, cada una con su encabezado en la primera fila y todas las filas del mismo ancho", () => {
    const l = libro();
    expect(Object.keys(l)).toEqual(["COMPRAS", "POR_VIAJE", "POR_PROVEEDOR", "FILTROS"]);
    expect(l.COMPRAS[0]).toEqual([...COLUMNAS_COMPRAS]);
    expect(l.POR_VIAJE[0]).toEqual([...COLUMNAS_POR_VIAJE]);
    expect(l.POR_PROVEEDOR[0]).toEqual([...COLUMNAS_POR_PROVEEDOR]);
    expect(l.FILTROS[0]).toEqual(["Dato", "Valor"]);
    for (const [nombre, hoja] of Object.entries(l)) for (const f of hoja) expect(f, nombre).toHaveLength(hoja[0].length);
  });

  it("R-12 · siempre las 21 columnas, aunque no haya descripción ni modelo", () => {
    expect(COLUMNAS_COMPRAS).toHaveLength(21);
    const { COMPRAS } = libro();
    expect(columna(COMPRAS, "Descripción")).toEqual(Array(6).fill(null));
    expect(COMPRAS[2]).toEqual(["269901 · Viaje de enero", "Proveedor Norte", "Panamá", "C-000301", "4601", "OC emitida", "2026-10-05", "HOMBRE", "URBANO", "DENIM", "RECONOCIDO", "ALFA", null, null, "Ambas", "nov-26 60 · dic-26 40", 100, "USD", 3.15, 315, null]);
  });

  it("R-2 · los totales van en su columna de moneda y cuadran con la ficha en las tres hojas", () => {
    const { COMPRAS, POR_VIAJE, POR_PROVEEDOR } = libro();
    for (const hoja of [COMPRAS, POR_VIAJE, POR_PROVEEDOR]) {
      expect(suma(columna(hoja, "Unidades"))).toBe(530);
      expect(suma(columna(hoja, "Total US$"))).toBe(840);
      expect(suma(columna(hoja, "Total S/"))).toBe(9840);
    }
    // Ninguna línea tiene las dos monedas, y sin costo queda vacío, no en 0.
    const usd = columna(COMPRAS, "Total US$");
    columna(COMPRAS, "Total S/").forEach((pen, i) => expect(pen === null || usd[i] === null).toBe(true));
    const lote = COMPRAS.find((f) => f[7] === null)!;
    expect(lote.slice(16)).toEqual([30, "USD", null, null, null]);
    expect(POR_VIAJE.slice(1).map((f) => f.slice(0, 2))).toEqual([
      ["269902 · Viaje de febrero", "Textiles Delta Ltd."],
      ["269901 · Viaje de enero", "Proveedor Norte"],
      ["269901 · Viaje de enero", "Textiles Delta Ltd."],
      ["Sin viaje", "Hilados Andinos SAC"],
    ]);
    expect(POR_PROVEEDOR[3]).toEqual(["Textiles Delta Ltd.", "Estados Unidos", 2, 3, 280, 200, 8840, 80, 1]);
  });

  it("sin las compras sin OC, las cifras de la ficha", () => {
    const { COMPRAS } = libro(undefined, { incluir_sin_oc: false });
    expect(COMPRAS).toHaveLength(5);
    expect([suma(columna(COMPRAS, "Unidades")), suma(columna(COMPRAS, "Total US$")), suma(columna(COMPRAS, "Total S/"))]).toEqual([450, 640, 9840]);
  });

  it("FILTROS dice la fecha, los filtros, la fuente y el aviso del costo; sin ellos, no los escribe", () => {
    const f = Object.fromEntries(libro(undefined, {}, "desde=2026-10-01&hasta=2026-12-31&q=beta&sin_oc=0").FILTROS as [string, string][]);
    expect(f).toMatchObject({ Fecha: HOY, Pantalla: "Compras por viaje", Viaje: "Todos", "Fecha de compra": "desde 01-oct-26 hasta 31-dic-26", Búsqueda: "beta", "Compras sin OC": "No incluidas", Líneas: "6 de 6 líneas" });
    expect(f["De dónde salen las compras"]).toMatch(/^1 de 4 compras/);
    expect(f["Costo registrado"]).toMatch(/^El costo en soles/);
    const norte = libro(undefined, { proveedor_id: PROVEEDOR.norte }).FILTROS.map((x) => x[0]);
    expect(norte).not.toContain("De dónde salen las compras");
    expect(norte).not.toContain("Costo registrado");
  });

  it("R-20 · un texto que parece fórmula se neutraliza en todas las hojas", () => {
    const mala = filaProforma({ modelo: "=1+1", descripcion: "@SUMA(A1)", marca: "+ALFA", proveedor: { ...PROVEEDORES.hilados, nombre: "=HIPERVINCULO(\"x\")", pais: "-1" }, viaje: { id: "v", codigo: "=9", nombre: "x" } });
    const l = libro([mala], {}, "q=%3D1%2B1");
    for (const [nombre, hoja] of Object.entries(l)) for (const f of hoja) for (const c of f) if (typeof c === "string") expect(c, nombre).not.toMatch(/^[=+\-@\t\r\n]/);
    expect(columna(l.COMPRAS, "Modelo")).toEqual(["'=1+1"]);
    const escrita = construirHojaLibro(XLSX, l.COMPRAS);
    for (const [ref, c] of Object.entries(escrita)) if (!ref.startsWith("!")) expect((c as { f?: string }).f, ref).toBeUndefined();
  });

  it("R-11 · 2 500 líneas llegan todas, y el nombre del archivo dice la pestaña y la fecha", () => {
    const filas = Array.from({ length: 2500 }, (_, i) => filaProforma({ linea_id: `l-${String(i).padStart(5, "0")}` }));
    expect(libro(filas).COMPRAS).toHaveLength(2501);
    expect(nombreArchivoProformas("viajes", HOY)).toBe("compras-por-viaje-2026-12-23.xlsx");
    expect(nombreArchivoProformas("interna", HOY)).toBe("proforma-interna-2026-12-23.xlsx");
  });
});
