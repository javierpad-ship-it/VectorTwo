import { describe, expect, it, vi } from "vitest";
import { evaluarAgrupadoresDeFilaCompra, type CatalogoAgrupadoresCompra } from "@/lib/compras/agrupadores/importar";
import {
  buscarMarcaDeFila,
  celdasCorregidas,
  completarReporteCorrecciones,
  corregirFilas,
  diagnosticarCorregibles,
  leerEntregasTolerante,
  leerMesTolerante,
  pasoGml,
  sugerirMes,
  type CatalogoCorrecciones,
  type FilaCorregible,
} from "@/lib/compras/correcciones-importar";
import { correccionesSchema, importarComprasSchema, MAX_CORRECCIONES, type CorreccionImportar } from "@/lib/compras/esquemas";
import { omitirFilasDelPlan, previsualizarImportacionCompras, type EstadoImportacionCompras, type OpcionesImportacion } from "@/lib/compras/importar";
import type { CampoArchivoCompra, PorCorregirApi, ReporteImportacionComprasApi } from "@/lib/compras/tipos-api";
import { buscarMarcasParecidas } from "@/lib/marcas/parecidas";
import { FECHA_INVALIDA, leerFecha } from "@/lib/tiendas/fechas";
import { MARCA_M8, NODO_M8 } from "./compras.fixture";
import { EQ_M8 } from "./compras.estado.fixture";
import { AGRUPADOR_08N, MARCA_08N, catalogoAgrupadores08n, estado08n, fila08n, filas08n } from "./fixtures/compras-08n";

/**
 * 08n · Funciones puras del importador que corrige en pantalla (docs/modulos/08n-importador-corrige-en-pantalla.md, §5.1): `leerMesTolerante`
 * (R1), ENTREGAS tolerante (R2, R3), MARCA manda sobre AGRUPACION_MARCA (R7), las correcciones (R4 a R6, R8 a R10, R25), el diagnóstico (R11),
 * los grupos de «por corregir» (R21), el contrato del cuerpo (R15) y la llegada anterior a la compra (R26). Sintético: §5.0.
 */

const OPC: OpcionesImportacion = { carga_inicial: false, k_prima: "2026-09" };

const catalogo = (agrupadores: CatalogoAgrupadoresCompra | null = catalogoAgrupadores08n(), estado: EstadoImportacionCompras = estado08n()): CatalogoCorrecciones => ({ estado, agrupadores });

/**
 * El camino del servicio sin base (§3.4): corregir, previsualizar, evaluar las columnas de agrupador de las filas que entran (todas `nueva`),
 * quitar las que omiten y completar el reporte de 08n.
 */
function importarPuro(filas: readonly FilaCorregible[], correcciones: readonly CorreccionImportar[] = [], cat: CatalogoCorrecciones = catalogo()) {
  const correccion = corregirFilas(filas, correcciones, cat);
  let r = previsualizarImportacionCompras(correccion.filas, [], cat.estado, OPC);
  if (cat.agrupadores) {
    const omisiones: { fila: number; motivo: NonNullable<ReturnType<typeof evaluarAgrupadoresDeFilaCompra>>["api"]["motivo"] & string }[] = [];
    for (const l of r.reporte.lineas) {
      const f = correccion.filas[l.fila - 1];
      const ev = evaluarAgrupadoresDeFilaCompra(
        { fila: l.fila, viaje: f.viaje ?? "", embarque: f.embarque ?? "", paquete: f.paquete ?? "", clasificacion: l.clasificacion, entregas: l.entregas, compra_viaje_id: null, embarques_asignados: [] },
        cat.agrupadores,
      );
      if (ev?.omite_fila && ev.api.motivo) omisiones.push({ fila: l.fila, motivo: ev.api.motivo });
    }
    r = omitirFilasDelPlan(r, omisiones);
  }
  const reporte = completarReporteCorrecciones(r.reporte, { originales: filas, correccion }, cat);
  return { reporte, plan: r, correccion };
}

const omitida = (rep: ReporteImportacionComprasApi, fila: number) => rep.omitidas.find((o) => o.fila === fila);
const linea = (rep: ReporteImportacionComprasApi, fila: number) => rep.lineas.find((l) => l.fila === fila);
const grupo = (rep: ReporteImportacionComprasApi, clave: string) => rep.por_corregir?.find((g) => g.clave === clave);
const porFila = (n: number, filas = filas08n()) => ({ fila: n, referencia: filas[n - 1].referencia, linea_ordinal: filas[n - 1].linea_ordinal });

describe("R1 · leerMesTolerante (§3.1)", () => {
  it.each([
    ["2026-12", "2026-12", false],
    ["2026/12", "2026-12", false],
    ["2026-12-15", "2026-12", false],
    ["2026/12/15", "2026-12", false],
    ["15/12/2026", "2026-12", true],
    ["15-12-2026", "2026-12", true],
    ["15.12.2026", "2026-12", true],
    ["15/12/26", "2026-12", true],
    ["12/2026", "2026-12", true],
    ["12-2026", "2026-12", true],
    ["dic-26", "2026-12", true],
    ["dic 2026", "2026-12", true],
    ["diciembre 2026", "2026-12", true],
    ["Dec-26", "2026-12", true],
    ["set-26", "2026-09", true],
    ["sep 2026", "2026-09", true],
  ] as const)("«%s» → %s (tolerado: %s)", (texto, mes, tolerado) => {
    expect(leerMesTolerante(texto, { admiteSerie: false })).toEqual({ mes, tolerado });
  });

  it("el número de serie de Excel solo en LLEGADA (`admiteSerie`)", () => {
    expect(leerMesTolerante("46357", { admiteSerie: true })).toEqual({ mes: "2026-12", tolerado: true });
    expect(leerMesTolerante("46357", { admiteSerie: false })).toBeNull();
    expect(leerMesTolerante("48000", { admiteSerie: false })).toBeNull();
  });

  it.each(["12/26", "11/12", "2026", "12", "31/02/2026", "abc", "", "   ", "diciembre", "13/2026", "1999-12"])("«%s» no se lee", (texto) => {
    expect(leerMesTolerante(texto, { admiteSerie: true })).toBeNull();
  });

  it("para las formas con día da lo mismo que `leerFecha` (una sola regla de día primero)", () => {
    for (const t of ["03/05/2026", "3-5-26", "2026-05-03", "2026/5/3", "29/02/2028", "29/02/2027"]) {
      const f = leerFecha(t);
      const m = leerMesTolerante(t, { admiteSerie: false });
      expect(m?.mes ?? null, t).toBe(f === null || f === FECHA_INVALIDA ? null : f.slice(0, 7));
    }
  });

  it("la sugerencia de una LLEGADA sin año toma el de la compra, o el siguiente si ese mes ya pasó", () => {
    expect(sugerirMes("diciembre", "2026-10-14")).toBe("2026-12");
    expect(sugerirMes("enero", "2026-10-14")).toBe("2027-01");
    expect(sugerirMes("12/26", "2026-10-14")).toBeNull();
  });
});

describe("R2 · ENTREGAS tolerante", () => {
  it("la fila 2 (ENTREGAS «2026-12-01») entra con 2026-12: 500 sin aviso; con «15/12/2026», con el aviso y el resumen lo cuenta", () => {
    const { reporte } = importarPuro(filas08n());
    expect(linea(reporte, 2)?.entregas).toEqual([{ periodo: "2026-12", unidades: 500 }]);
    expect(linea(reporte, 2)?.avisos).not.toContain("fecha_leida_como_mes");
    expect(reporte.resumen?.fechas_leidas_como_mes).toBe(0);

    const otra = importarPuro([fila08n({ llegada: "", entregas: "15/12/2026" }), fila08n({ linea_ordinal: "2", llegada: "dic-26" })]);
    expect(otra.reporte.lineas.map((l) => l.avisos)).toEqual([["fecha_leida_como_mes"], ["fecha_leida_como_mes"]]);
    expect(otra.reporte.avisos.find((a) => a.fila === 1)?.detalle).toBe('"15/12/2026" se leyó como 2026-12.');
    expect(otra.reporte.resumen?.fechas_leidas_como_mes).toBe(2);
    // El aviso no se guarda en la línea (solo lo informa el importador).
    expect(otra.plan.compras[0].lineas[0].linea.avisos).toEqual([]);
  });

  it("corta cada parte en su último `:`; el salto de línea separa y la coma no", () => {
    expect(leerEntregasTolerante("dic 2026:300;2027-01:200", 500)).toMatchObject({ ok: true, entregas: [{ periodo: "2026-12", unidades: 300 }, { periodo: "2027-01", unidades: 200 }] });
    expect(leerEntregasTolerante("15/12/2026:300\n2027-01:200", 500)).toMatchObject({ ok: true, entregas: [{ periodo: "2026-12", unidades: 300 }, { periodo: "2027-01", unidades: 200 }] });
    expect(leerEntregasTolerante("2026-12:300,2027-01:200", 500).ok).toBe(false);
    expect(leerEntregasTolerante("48000", 500)).toMatchObject({ ok: false, detalle: "«48000» no tiene la forma aaaa-mm:unidades." });
  });

  it("la fila 36 sale con `entregas_invalidas` («faltan las unidades») y su grupo propone los dos meses con las unidades vacías", () => {
    const { reporte } = importarPuro(filas08n());
    expect(omitida(reporte, 36)).toMatchObject({ motivo: "entregas_invalidas", detalle: "Faltan las unidades de cada mes: escribe mes:unidades (2026-11:300;2026-12:200) o corrígelo aquí." });
    const g = grupo(reporte, "entregas|fila:36");
    expect(g).toMatchObject({ campo: "entregas", unidades: 500, sugerencia: [{ periodo: "2026-11", unidades: null }, { periodo: "2026-12", unidades: null }] });
  });
});

describe("R3 · la huella no cambia por tolerar", () => {
  it("ENTREGAS «2026-12-01» y «2026-12:500» dan la misma huella; reimportar una con la otra da `igual`", () => {
    const a = importarPuro([fila08n({ llegada: "", entregas: "2026-12-01" })]);
    const b = importarPuro([fila08n({ llegada: "", entregas: "2026-12:500" })]);
    const huella = (x: typeof a) => x.plan.compras[0].lineas[0].linea.huella_importacion;
    expect(huella(a)).toBe(huella(b));
    const existentes = a.plan.compras.flatMap((c) => c.lineas.map((l) => ({ clave: l.clave, huella: l.linea.huella_importacion, compra_id: "c", compra_numero: "C-1", compra_estado: "confirmada" as const })));
    const r = previsualizarImportacionCompras([fila08n({ llegada: "", entregas: "2026-12:500" })], [], { ...estado08n(), lineas_existentes: existentes }, OPC);
    expect(r.reporte.totales).toMatchObject({ iguales: 1, nuevas: 0 });
  });
});

describe("R7 · AGRUPACION_MARCA: manda MARCA", () => {
  it("la fila 37 (BRISSA con MID VALUE) entra con la agrupación de BRISSA y el aviso `agrupacion_ignorada`", () => {
    const { reporte, plan } = importarPuro(filas08n());
    expect(linea(reporte, 37)).toMatchObject({ marca: "BRISSA", agrupacion_marca: "VALOR" });
    expect(linea(reporte, 37)?.avisos).toContain("agrupacion_ignorada");
    expect(reporte.avisos.find((a) => a.fila === 37 && a.aviso === "agrupacion_ignorada")?.detalle).toBe("La fila dice MID VALUE, pero BRISSA es VALOR: se usa la de la marca.");
    expect(plan.compras.flatMap((c) => c.lineas).find((l) => l.fila === 37)?.linea.avisos).toEqual([]);
  });

  it("con la agrupación de la marca, sin aviso; solo AGRUPACION_MARCA en ESPECIFICA, como siempre; en UNA_MARCA, la misma regla", () => {
    expect(importarPuro([fila08n({ marca: "BRISSA", agrupacion_marca: "VALOR" })]).reporte.lineas[0].avisos).toEqual([]);
    const soloAgrupacion = importarPuro([fila08n({ marca: "", agrupacion_marca: "VALOR" })]).reporte;
    expect(soloAgrupacion.lineas[0]).toMatchObject({ marca: null, agrupacion_marca: "VALOR" });
    const lote = (extra: Partial<FilaCorregible>) =>
      importarPuro([fila08n({ tipo: "UNA_MARCA", genero: "", mundo: "", linea: "", marca: "BETA", entregas: "2026-12:1000", llegada: "", unidades: "1000", ...extra })]).reporte;
    const conOtra = lote({ agrupacion_marca: "VALOR" });
    expect(conOtra.omitidas).toEqual([]);
    expect(conOtra.lineas[0].avisos).toContain("agrupacion_ignorada");
    expect(lote({ marca: "", agrupacion_marca: "PREMIUM" }).omitidas.map((o) => o.motivo)).toEqual(["sin_marca_ni_agrupacion"]);
  });

  it("ningún reporte emite `marca_y_agrupacion`", () => {
    const { reporte } = importarPuro(filas08n());
    expect(JSON.stringify(reporte)).not.toContain("marca_y_agrupacion");
  });
});

describe("R4 · corrección de marca en lote", () => {
  it("«brisa » hacia BRISSA corrige las 31 filas de BRISA; una por fila de la fila 5 hacia ALFA manda solo en esa fila", () => {
    const marca: CorreccionImportar = { campo: "marca", donde: { valor: "brisa " }, marca_id: MARCA_08N.brissa };
    const { reporte } = importarPuro(filas08n(), [marca]);
    const filasBrisa = [1, ...Array.from({ length: 30 }, (_, i) => i + 3)];
    for (const n of filasBrisa) expect(linea(reporte, n)?.marca, `fila ${n}`).toBe("BRISSA");
    expect(reporte.correcciones?.aplicadas).toEqual([{ clave: "marca|BRISA", campo: "marca", antes: "BRISA", despues: "BRISSA", filas: 31 }]);
    expect(linea(reporte, 1)?.corregida).toEqual(["marca"]);
    expect(omitida(reporte, 54)?.motivo).toBe("marca_desconocida"); // BRISAA es otro texto

    const conFila = importarPuro(filas08n(), [marca, { campo: "marca", donde: porFila(5), marca_id: MARCA_M8.alfa }]).reporte;
    expect(linea(conFila, 5)?.marca).toBe("ALFA");
    expect(conFila.correcciones?.aplicadas.find((a) => a.campo === "marca" && a.clave === "marca|BRISA")?.filas).toBe(30);
  });
});

describe("R5 · correcciones de GML, llegada, entregas, viaje y embarque", () => {
  it("la fila 33 con `gml` hacia HOMBRE · URBANO · DENIM entra", () => {
    const g: CorreccionImportar = { campo: "gml", donde: { valor: { genero: "HOMBRE", mundo: "URBNO", linea: "DENIM", equivalencia: "" } }, genero_mundo_linea_id: NODO_M8.urbano, equivalencia_id: null };
    const { reporte } = importarPuro(filas08n(), [g]);
    expect(linea(reporte, 33)).toMatchObject({ ruta: "HOMBRE · URBANO · DENIM", corregida: ["gml"] });
    expect(reporte.celdas_corregidas).toContainEqual({ fila: 33, campo: "mundo", valor: "URBANO" });
  });

  it("la fila 35 con `llegada` hacia 2026-12 entra con una entrega de todas sus unidades", () => {
    const { reporte } = importarPuro(filas08n(), [{ campo: "llegada", donde: { valor: "Diciembre" }, periodo: "2026-12" }]);
    expect(linea(reporte, 35)?.entregas).toEqual([{ periodo: "2026-12", unidades: 500 }]);
  });

  it("la fila 36 con `entregas` [2026-11: 300, 2026-12: 200] entra; con [2026-11: 300] sale con `entregas_invalidas`", () => {
    const bien = importarPuro(filas08n(), [{ campo: "entregas", donde: porFila(36), entregas: [{ periodo: "2026-11", unidades: 300 }, { periodo: "2026-12", unidades: 200 }] }]).reporte;
    expect(linea(bien, 36)?.entregas).toEqual([{ periodo: "2026-11", unidades: 300 }, { periodo: "2026-12", unidades: 200 }]);
    expect(bien.celdas_corregidas).toEqual(expect.arrayContaining([{ fila: 36, campo: "entregas", valor: "2026-11:300;2026-12:200" }]));
    const mal = importarPuro(filas08n(), [{ campo: "entregas", donde: porFila(36), entregas: [{ periodo: "2026-11", unidades: 300 }] }]).reporte;
    expect(omitida(mal, 36)).toMatchObject({ motivo: "entregas_invalidas", detalle: "Las entregas suman 300 y la línea es de 500." });
  });

  it("la fila 34 con `embarque` hacia EMB-261201 entra con PAQUETE vacío; con `embarque_id: null`, sin embarque ni paquete", () => {
    const hacia = importarPuro(filas08n(), [{ campo: "embarque", donde: { valor: "EMB-NUEVO", mes: "2026-12" }, embarque_id: AGRUPADOR_08N.emb261201, paquete_id: null }]).reporte;
    expect(linea(hacia, 34)).toBeDefined();
    expect(hacia.celdas_corregidas).toEqual(expect.arrayContaining([{ fila: 34, campo: "embarque", valor: "EMB-261201" }, { fila: 34, campo: "paquete", valor: "" }]));
    const sin = importarPuro(filas08n(), [{ campo: "embarque", donde: { valor: "emb-nuevo", mes: "2026-12" }, embarque_id: null, paquete_id: null }]);
    expect(linea(sin.reporte, 34)).toBeDefined();
    expect(sin.correccion.filas[33]).toMatchObject({ embarque: "", paquete: "" });
  });

  it("un `viaje` hacia 261201 reescribe el código y la fila entra", () => {
    const filas = [fila08n({ viaje: "26-12" })];
    expect(importarPuro(filas).reporte.omitidas.map((o) => o.motivo)).toEqual(["viaje_desconocido"]);
    const { reporte, correccion } = importarPuro(filas, [{ campo: "viaje", donde: { valor: "26-12" }, viaje_id: AGRUPADOR_08N.viaje261201 }]);
    expect(reporte.omitidas).toEqual([]);
    expect(correccion.filas[0].viaje).toBe("261201");
  });
});

describe("R6 · validez y `correccion_invalida`", () => {
  const casos: [string, CorreccionImportar, number, string][] = [
    ["marca desactivada", { campo: "marca", donde: { valor: "BRISA" }, marca_id: MARCA_08N.brisol }, 1, 'La marca elegida para "BRISA" (BRISOL) se desactivó: vuelve a elegirla.'],
    ["marca que no existe", { campo: "marca", donde: { valor: "BRISA" }, marca_id: "b0000000-0000-4000-8000-000000000999" }, 1, 'La marca elegida para "BRISA" ya no existe: vuelve a elegirla.'],
    ["nodo no vigente", { campo: "gml", donde: porFila(33), genero_mundo_linea_id: NODO_M8.inactivo, equivalencia_id: null }, 33, "El género, mundo y línea elegidos para la fila 33 ya no están vigentes: vuelve a elegirlos."],
    ["equivalencia de otro nodo", { campo: "gml", donde: porFila(33), genero_mundo_linea_id: NODO_M8.camisa, equivalencia_id: EQ_M8.ternoX }, 33, "La equivalencia elegida para la fila 33 no es de HOMBRE · FORMAL · CAMISA o está desactivada: vuelve a elegirla."],
    ["embarque cancelado", { campo: "embarque", donde: { valor: "EMB-NUEVO", mes: "2026-12" }, embarque_id: AGRUPADOR_08N.embCancelado, paquete_id: null }, 34, 'El embarque elegido para "EMB-NUEVO" se canceló: elige otro.'],
    ["embarque recibido", { campo: "embarque", donde: { valor: "EMB-NUEVO", mes: "2026-12" }, embarque_id: AGRUPADOR_08N.embRecibido, paquete_id: null }, 34, 'El embarque elegido para "EMB-NUEVO" ya se recibió: elige otro.'],
    ["paquete cancelado", { campo: "embarque", donde: { valor: "EMB-NUEVO", mes: "2026-12" }, embarque_id: AGRUPADOR_08N.emb261201, paquete_id: AGRUPADOR_08N.pqCancelado }, 34, 'El paquete elegido para "EMB-NUEVO" se cerró: elige otro.'],
    ["paquete de otro embarque", { campo: "embarque", donde: { valor: "EMB-NUEVO", mes: "2026-12" }, embarque_id: AGRUPADOR_08N.emb261201, paquete_id: AGRUPADOR_08N.pqOtro }, 34, 'El paquete elegido para "EMB-NUEVO" es de otro embarque: elige otro.'],
    ["fila que no coincide", { campo: "marca", donde: { fila: 51, referencia: "PO-OTRA", linea_ordinal: "1" }, marca_id: MARCA_M8.alfa }, 51, "La corrección de la fila 51 no coincide con su referencia y su línea: vuelve a corregirla."],
  ];

  it.each(casos)("%s: no se aplica, la fila sale con `correccion_invalida`, vuelve a «por corregir» y se descarta", (_, c, fila, detalle) => {
    const { reporte } = importarPuro(filas08n(), [c]);
    expect(omitida(reporte, fila)).toMatchObject({ motivo: "correccion_invalida", detalle });
    expect(reporte.correcciones?.descartadas).toEqual([expect.objectContaining({ campo: c.campo, detalle })]);
    expect(reporte.correcciones?.aplicadas).toEqual([]);
    expect(reporte.por_corregir?.find((g) => g.filas.includes(fila) && g.campo === c.campo)).toMatchObject({ motivo: "correccion_invalida", detalle });
  });
});

describe("R8 · las correcciones no saltan reglas", () => {
  it("una marca que no admite lote en UNA_MARCA da `modalidad_no_barrer`; una marca sin reparto, `sin_reparto`", () => {
    const lote = fila08n({ tipo: "UNA_MARCA", genero: "", mundo: "", linea: "", marca: "BRISA", entregas: "2026-12:1000", llegada: "", unidades: "1000" });
    const conAlfa = importarPuro([lote], [{ campo: "marca", donde: { valor: "BRISA" }, marca_id: MARCA_M8.alfa }]).reporte;
    expect(conAlfa.omitidas.map((o) => o.motivo)).toEqual(["modalidad_no_barrer"]);
    const sinReparto = estado08n();
    sinReparto.marcas = sinReparto.marcas.map((m) => (m.id === MARCA_08N.brissa ? { ...m, modalidad_efectiva: "barrido" } : m));
    const nueva = importarPuro([lote], [{ campo: "marca", donde: { valor: "BRISA" }, marca_id: MARCA_08N.brissa }], catalogo(null, sinReparto)).reporte;
    expect(nueva.omitidas.map((o) => o.motivo)).toEqual(["sin_reparto"]);
  });

  it("un embarque de otro mes da `llegada_distinta_del_embarque`; una fila corregida que repite la clave de otra, `linea_repetida`", () => {
    const otroMes = importarPuro(filas08n(), [{ campo: "embarque", donde: { valor: "EMB-NUEVO", mes: "2026-12" }, embarque_id: AGRUPADOR_08N.emb261101, paquete_id: null }]).reporte;
    expect(omitida(otroMes, 34)?.motivo).toBe("llegada_distinta_del_embarque");
    const dos = [fila08n({ marca: "BRISA" }), fila08n({ marca: "BRISSA" })];
    const repetida = importarPuro(dos, [{ campo: "marca", donde: { valor: "BRISA" }, marca_id: MARCA_08N.brissa }]).reporte;
    expect(repetida.omitidas.map((o) => [o.fila, o.motivo])).toEqual([[2, "linea_repetida"]]);
  });
});

describe("R9 · corregir en pantalla = corregir el archivo", () => {
  const conCeldas = (filas: readonly FilaCorregible[], celdas: readonly { fila: number; campo: CampoArchivoCompra; valor: string }[]) => {
    const salida = filas.map((f) => ({ ...f }));
    for (const c of celdas) (salida[c.fila - 1] as Record<string, unknown>)[c.campo] = c.valor;
    return salida;
  };
  const huella = (rep: ReturnType<typeof importarPuro>) => ({
    compras: rep.plan.compras.map((c) => [c.clave, c.lineas.map((l) => [l.fila, l.clave, l.linea.huella_importacion])]),
    lineas: rep.reporte.lineas.map((l) => [l.fila, l.clave, l.clasificacion, l.marca, l.ruta, l.entregas]),
    omitidas: rep.reporte.omitidas.map((o) => [o.fila, o.motivo]),
  });
  const casos: [string, CorreccionImportar[]][] = [
    ["marca en lote y por fila (R4)", [{ campo: "marca", donde: { valor: "BRISA" }, marca_id: MARCA_08N.brissa }, { campo: "marca", donde: porFila(5), marca_id: MARCA_M8.alfa }]],
    ["gml (R5)", [{ campo: "gml", donde: porFila(33), genero_mundo_linea_id: NODO_M8.urbano, equivalencia_id: null }]],
    ["gml con equivalencia", [{ campo: "gml", donde: porFila(33), genero_mundo_linea_id: NODO_M8.camisa, equivalencia_id: EQ_M8.corta }]],
    ["llegada (R5)", [{ campo: "llegada", donde: { valor: "diciembre" }, periodo: "2026-12" }]],
    ["entregas (R5)", [{ campo: "entregas", donde: porFila(36), entregas: [{ periodo: "2026-11", unidades: 300 }, { periodo: "2026-12", unidades: 200 }] }]],
    ["embarque (R5)", [{ campo: "embarque", donde: { valor: "EMB-NUEVO", mes: "2026-12" }, embarque_id: AGRUPADOR_08N.emb261201, paquete_id: null }]],
    ["marca vacía por fila", [{ campo: "marca", donde: porFila(51), marca_id: MARCA_08N.brissa }]],
    [
      "embarque por mes (R25)",
      [
        { campo: "embarque", donde: { valor: "EMB-261201", mes: "2026-11" }, embarque_id: AGRUPADOR_08N.emb261101, paquete_id: null },
        { campo: "embarque", donde: { valor: "EMB-261201", mes: "2027-01" }, embarque_id: AGRUPADOR_08N.emb261201, paquete_id: AGRUPADOR_08N.pq2701 },
      ],
    ],
  ];

  it.each(casos)("%s: escribir `celdas_corregidas` en las filas originales y reimportar sin correcciones da el mismo reporte", (_, correcciones) => {
    const conCorrecciones = importarPuro(filas08n(), correcciones);
    expect(conCorrecciones.reporte.correcciones?.aplicadas.length).toBeGreaterThan(0);
    const reimportado = importarPuro(conCeldas(filas08n(), conCorrecciones.reporte.celdas_corregidas ?? []));
    expect(huella(reimportado)).toEqual(huella(conCorrecciones));
  });

  it("las celdas incluyen el PROVEEDOR de una resolución de la 08k que vale", () => {
    const filas = [fila08n({ proveedor: "Feria Surr" })];
    const celdas = celdasCorregidas(filas, filas, [{ nombre: "feria surr", proveedor_id: estado08n().proveedores[1].id }], estado08n().proveedores);
    expect(celdas).toEqual([{ fila: 1, campo: "proveedor", valor: "Feria Sur" }]);
  });
});

describe("R10 · la reescritura es inequívoca", () => {
  it("cada marca, cada nodo con su equivalencia y cada código de viaje y embarque vuelven al mismo id con las búsquedas del importador", () => {
    const estado = estado08n();
    for (const m of estado.marcas) expect(buscarMarcaDeFila(m.nombre, estado.marcas)?.id, m.nombre).toBe(m.id);
    for (const n of estado.nodos.filter((x) => x.activo)) {
      const g = estado.generos.find((x) => x.id === n.genero_id)?.nombre ?? "";
      const mu = estado.mundos.find((x) => x.id === n.mundo_id)?.nombre ?? "";
      const l = estado.lineas.find((x) => x.id === n.linea_id)?.nombre ?? "";
      const eqs = estado.equivalencias.filter((e) => e.genero_mundo_linea_id === n.id && e.activo);
      const opciones = n.nivel_planificacion === "GMLE" ? eqs.map((e) => ({ texto: e.es_generica ? "" : e.nombre, id: e.id })) : [{ texto: "", id: null }];
      for (const o of opciones) expect(pasoGml({ genero: g, mundo: mu, linea: l, equivalencia: o.texto }, estado), `${g}·${mu}·${l}·${o.texto}`).toEqual({ ok: true, nodo_id: n.id, equivalencia_id: o.id });
    }
    const ag = catalogoAgrupadores08n();
    const porCodigo = <T extends { codigo: string }>(lista: readonly T[], c: string) => lista.filter((x) => x.codigo.trim().toUpperCase() === c.trim().toUpperCase());
    for (const v of ag.viajes) expect(porCodigo(ag.viajes, v.codigo)).toHaveLength(1);
    for (const e of ag.embarques) expect(porCodigo(ag.embarques, e.codigo)).toHaveLength(1);
    for (const p of ag.paquetes) expect(porCodigo(ag.paquetes, p.codigo)).toHaveLength(1);
  });
});

describe("R11 · diagnóstico de varios problemas", () => {
  it("MARCA «BRISA» con ENTREGAS de dos fechas sin unidades: `marca_desconocida` y `tambien: [entregas]`, en los dos grupos", () => {
    const filas = [fila08n({ marca: "BRISA", llegada: "", entregas: "2026-11-15;2026-12-01" })];
    const { reporte } = importarPuro(filas);
    expect(reporte.omitidas[0]).toMatchObject({ motivo: "marca_desconocida", tambien: ["entregas"] });
    expect(reporte.por_corregir?.map((g) => [g.campo, g.filas])).toEqual([
      ["marca", [1]],
      ["entregas", [1]],
    ]);
  });

  it("la fila 54 sale con `marca_desconocida` y `tambien: [embarque]` (ve los agrupadores, I1)", () => {
    const { reporte } = importarPuro(filas08n());
    expect(omitida(reporte, 54)).toMatchObject({ motivo: "marca_desconocida", tambien: ["embarque"] });
    expect(grupo(reporte, "embarque|EMB-NADA|2026-12")?.filas).toEqual([54]);
  });

  it("sobre todas las filas: si `procesarFila` falla por un motivo corregible lo encuentra; sin fallas, nada; y sin falsos positivos", () => {
    const cat = catalogo();
    const filas = filas08n();
    const { reporte } = importarPuro(filas);
    const corregibles = new Set(["marca_desconocida", "marca_inactiva", "sin_marca_ni_agrupacion", "agrupacion_desconocida", "gml_requerido", "genero_desconocido", "mundo_desconocido", "linea_desconocida", "llegada_invalida", "entregas_invalidas", "entregas_con_embarque", "viaje_desconocido", "viaje_cancelado", "embarque_desconocido", "embarque_no_editable", "llegada_distinta_del_embarque"]);
    const omitidas = new Map(reporte.omitidas.map((o) => [o.fila, o]));
    filas.forEach((f, i) => {
      const n = i + 1;
      const d = diagnosticarCorregibles(f, cat.estado, cat.agrupadores);
      const o = omitidas.get(n);
      if (!o) {
        expect(d.fallas, `fila ${n} entra y no tiene diagnóstico`).toEqual([]);
        return;
      }
      if (corregibles.has(o.motivo)) expect(d.fallas.map((x) => x.motivo), `fila ${n}`).toContain(o.motivo);
      // Sin falsos positivos: cada campo sigue fallando con los demás neutralizados.
      for (const falla of d.fallas) {
        const neutra: FilaCorregible = { ...f };
        if (falla.campo !== "marca") Object.assign(neutra, { marca: "ALFA", agrupacion_marca: "" });
        if (falla.campo !== "gml") Object.assign(neutra, { genero: "HOMBRE", mundo: "URBANO", linea: "DENIM", equivalencia: "" });
        if (falla.campo !== "llegada" && falla.campo !== "entregas") Object.assign(neutra, { llegada: d.mes ?? "2026-12", entregas: "" });
        if (falla.campo !== "viaje") neutra.viaje = "";
        if (falla.campo !== "embarque") Object.assign(neutra, { embarque: "", paquete: "" });
        expect(diagnosticarCorregibles(neutra, cat.estado, cat.agrupadores).fallas.map((x) => x.campo), `fila ${n} · ${falla.campo}`).toContain(falla.campo);
      }
    });
  });

  it("sin agrupadores no mira VIAJE ni EMBARQUE", () => {
    const f = fila08n({ embarque: "EMB-NADA" });
    expect(diagnosticarCorregibles(f, estado08n(), null).fallas).toEqual([]);
    expect(diagnosticarCorregibles(f, estado08n(), catalogoAgrupadores08n()).fallas.map((x) => x.motivo)).toEqual(["embarque_desconocido"]);
  });
});

describe("R21 · grupos de «por corregir»", () => {
  it("las 31 filas de BRISA forman un grupo con sus filas ordenadas, parecidas y tipo de línea", () => {
    const { reporte } = importarPuro(filas08n());
    const g = grupo(reporte, "marca|BRISA") as Extract<PorCorregirApi, { campo: "marca" }>;
    expect(g.filas).toEqual([1, ...Array.from({ length: 30 }, (_, i) => i + 3)]);
    expect(g).toMatchObject({ campo: "marca", donde: { valor: "BRISA" }, motivo: "marca_desconocida", tipo_linea: "especifica", existente_inactiva: null, agrupacion_del_archivo: null });
    expect(g.parecidas.map((p) => p.nombre)).toEqual(["BRISSA", "BRISA KIDS", "BRISOL"]);
  });

  it("las celdas vacías forman un grupo por fila; el embarque agrupa por (código, mes) y solo con filas que fallan; `entregas_con_embarque` va por fila", () => {
    const { reporte } = importarPuro([...filas08n(), fila08n({ referencia: "PO-5014", llegada: "", entregas: "2026-11:200;2026-12:300", embarque: "EMB-261201" })]);
    for (const n of [51, 52, 53]) expect(grupo(reporte, `marca|fila:${n}`)).toMatchObject({ filas: [n], donde: { fila: n, referencia: "PO-5005", linea_ordinal: String(n - 50) } });
    expect(grupo(reporte, "embarque|EMB-261201|2026-11")).toMatchObject({ filas: [48, 49], motivo: "llegada_distinta_del_embarque", mes: "2026-11" });
    for (let n = 38; n <= 47; n++) expect(reporte.por_corregir?.some((g) => g.filas.includes(n)), `fila ${n}`).toBe(false);
    expect(grupo(reporte, "entregas|fila:56")).toMatchObject({ motivo: "entregas_con_embarque", con_embarque: true });
    const g50 = grupo(reporte, "embarque|EMB-261201|2027-01") as Extract<PorCorregirApi, { campo: "embarque" }>;
    expect(g50.candidatos).toEqual([{ id: AGRUPADOR_08N.emb261201, codigo: "EMB-261201", nombre: "Embarque diciembre", mes_destino: "2027-01", viaje: { id: AGRUPADOR_08N.viaje261201, codigo: "261201" }, paquete: { id: AGRUPADOR_08N.pq2701, codigo: "PQ-2701" } }]);
    const g34 = grupo(reporte, "embarque|EMB-NUEVO|2026-12") as Extract<PorCorregirApi, { campo: "embarque" }>;
    expect(g34.candidatos.map((c) => c.codigo)).toEqual(["EMB-261201"]);
    expect(g34).toMatchObject({ con_paquete: true, crear: { codigo: "EMB-NUEVO", fecha_ingreso_cd: "2026-12-15", viaje_id: null } });
  });

  it("la `clave` es estable entre dos vistas previas; las parecidas se calculan una vez por grupo", () => {
    const a = importarPuro(filas08n()).reporte.por_corregir?.map((g) => g.clave);
    const b = importarPuro(filas08n()).reporte.por_corregir?.map((g) => g.clave);
    expect(a).toEqual(b);
    const espia = vi.fn(buscarMarcasParecidas);
    const cat = catalogo();
    const correccion = corregirFilas(filas08n(), [], cat);
    const r = previsualizarImportacionCompras(correccion.filas, [], cat.estado, OPC);
    const rep = completarReporteCorrecciones(r.reporte, { originales: filas08n(), correccion }, cat, { parecidas: espia });
    const conTexto = rep.por_corregir?.filter((g) => g.campo === "marca" && "valor" in g.donde) ?? [];
    expect(espia).toHaveBeenCalledTimes(conTexto.length);
    expect(conTexto.length).toBe(2); // BRISA y BRISAA
  });

  it("la llegada ilegible trae su sugerencia; el GML, lo reconocido y sugerencias; el viaje, parecidos y la propuesta de alta", () => {
    const { reporte } = importarPuro([...filas08n(), fila08n({ referencia: "PO-5015", viaje: "261203" })]);
    expect(grupo(reporte, "llegada|DICIEMBRE")).toMatchObject({ campo: "llegada", filas: [35], sugerencia: "2026-12" });
    const g = grupo(reporte, "gml|HOMBRE|URBNO|DENIM|") as Extract<PorCorregirApi, { campo: "gml" }>;
    expect(g.reconocido).toMatchObject({ mundo_id: null, linea_id: expect.any(String) });
    expect(g.sugerencias[0]).toMatchObject({ genero_mundo_linea_id: NODO_M8.urbano, equivalencia_id: null, ruta: "HOMBRE · URBANO · DENIM" });
    const v = grupo(reporte, "viaje|261203") as Extract<PorCorregirApi, { campo: "viaje" }>;
    expect(v.parecidos.map((p) => p.codigo)).toEqual(["261201"]);
    expect(v.crear).toEqual({ codigo: "261203", fecha_inicio: "2026-12-01" });
  });
});

describe("R25 · el lote solo toca las filas que fallan", () => {
  it("noviembre hacia EMB-261101 cambia solo las filas 48 y 49; las 38 a 47 no aparecen en `celdas_corregidas`", () => {
    const { reporte } = importarPuro(filas08n(), [{ campo: "embarque", donde: { valor: "EMB-261201", mes: "2026-11" }, embarque_id: AGRUPADOR_08N.emb261101, paquete_id: null }]);
    expect(reporte.celdas_corregidas).toEqual([
      { fila: 48, campo: "embarque", valor: "EMB-261101" },
      { fila: 49, campo: "embarque", valor: "EMB-261101" },
    ]);
    for (let n = 38; n <= 49; n++) expect(linea(reporte, n), `fila ${n}`).toBeDefined();
    expect(reporte.correcciones?.aplicadas).toEqual([{ clave: "embarque|EMB-261201|2026-11", campo: "embarque", antes: "EMB-261201", despues: "EMB-261101", filas: 2 }]);
  });

  it("la fila 50 con EMB-261201 y el paquete PQ-2701 entra", () => {
    const { reporte, correccion } = importarPuro(filas08n(), [{ campo: "embarque", donde: { valor: "EMB-261201", mes: "2027-01" }, embarque_id: AGRUPADOR_08N.emb261201, paquete_id: AGRUPADOR_08N.pq2701 }]);
    expect(linea(reporte, 50)).toBeDefined();
    expect(correccion.filas[49]).toMatchObject({ embarque: "EMB-261201", paquete: "PQ-2701" });
  });

  it("una corrección por fila de entregas que deja la fila 48 en diciembre hace que la de noviembre ya no la toque", () => {
    const { reporte } = importarPuro(filas08n(), [
      { campo: "entregas", donde: porFila(48), entregas: [{ periodo: "2026-12", unidades: 500 }] },
      { campo: "embarque", donde: { valor: "EMB-261201", mes: "2026-11" }, embarque_id: AGRUPADOR_08N.emb261101, paquete_id: null },
    ]);
    expect(reporte.correcciones?.aplicadas.find((a) => a.campo === "embarque")?.filas).toBe(1);
    expect(reporte.celdas_corregidas?.filter((c) => c.fila === 48).map((c) => c.campo)).toEqual(["llegada"]);
  });

  it("propiedad: una corrección por valor nunca reescribe una fila que sin ella entra", () => {
    const base = importarPuro(filas08n()).reporte;
    const entran = new Set(base.lineas.map((l) => l.fila));
    const correcciones: CorreccionImportar[] = [
      { campo: "marca", donde: { valor: "ALFA" }, marca_id: MARCA_08N.brissa },
      { campo: "embarque", donde: { valor: "EMB-261201", mes: "2026-12" }, embarque_id: AGRUPADOR_08N.emb261101, paquete_id: null },
      { campo: "llegada", donde: { valor: "2026-12" }, periodo: "2027-01" },
      { campo: "gml", donde: { valor: { genero: "HOMBRE", mundo: "URBANO", linea: "DENIM", equivalencia: "" } }, genero_mundo_linea_id: NODO_M8.polo, equivalencia_id: null },
    ];
    const { reporte } = importarPuro(filas08n(), correcciones);
    for (const c of reporte.celdas_corregidas ?? []) expect(entran.has(c.fila), `fila ${c.fila}`).toBe(false);
  });
});

describe("R26 · llegada anterior a la compra", () => {
  it("la fila 55 entra con el aviso `llegada_antes_de_compra`; con LLEGADA 2026-12, sin aviso", () => {
    const { reporte } = importarPuro(filas08n());
    expect(linea(reporte, 55)?.avisos).toContain("llegada_antes_de_compra");
    expect(reporte.avisos.find((a) => a.fila === 55 && a.aviso === "llegada_antes_de_compra")?.detalle).toBe("La llegada (2026-01) es anterior al mes de la compra (2026-12): revisa la fecha.");
    const bien = importarPuro([fila08n({ fecha_compra: "2026-12-10", llegada: "2026-12" })]).reporte;
    expect(bien.lineas[0].avisos).toEqual([]);
  });
});

describe("R15 · contrato del cuerpo", () => {
  const parse = (correcciones: unknown) => correccionesSchema.safeParse(correcciones);
  const marca = (valor: string): CorreccionImportar => ({ campo: "marca", donde: { valor }, marca_id: MARCA_08N.brissa });

  it("dos del mismo campo y el mismo valor (sin mayúsculas ni bordes) → 400 con el texto de §3.9; por fila y por valor conviven", () => {
    const r = parse([marca("BRISA"), marca(" brisa ")]);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe('Hay dos correcciones de marca para "BRISA": deja una sola.');
    const fila = { campo: "marca", donde: { fila: 5, referencia: "PO-5003", linea_ordinal: "3" }, marca_id: MARCA_M8.alfa };
    expect(parse([fila, { ...fila, marca_id: MARCA_08N.brissa }]).success).toBe(false);
    expect(parse([fila, marca("BRISA")]).success).toBe(true);
  });

  it("más de 2 000, `entregas` por valor, `llegada` por fila o una clave desconocida → 400", () => {
    const muchas = Array.from({ length: MAX_CORRECCIONES + 1 }, (_, i) => marca(`M${i}`));
    expect(parse(muchas).error?.issues[0].message).toBe("Son demasiadas correcciones: corrige el archivo y vuelve a subirlo.");
    expect(parse([{ campo: "entregas", donde: { valor: "x" }, entregas: [{ periodo: "2026-12", unidades: 1 }] }]).success).toBe(false);
    expect(parse([{ campo: "llegada", donde: { fila: 1, referencia: "a", linea_ordinal: "1" }, periodo: "2026-12" }]).success).toBe(false);
    expect(parse([{ ...marca("BRISA"), extra: 1 }]).success).toBe(false);
    expect(parse([{ campo: "otro", donde: { valor: "x" } }]).success).toBe(false);
  });

  it("embarque: mismo código y meses distintos, válidas; mismo mes, 400; sin `mes`, 400; `paquete_id` con `embarque_id: null`, 400", () => {
    const emb = (mes: string | null, extra: object = {}) => ({ campo: "embarque", donde: { valor: "EMB-PRUEBA", mes }, embarque_id: AGRUPADOR_08N.emb261201, ...extra });
    expect(parse([emb("2026-11"), emb("2026-12")]).success).toBe(true);
    expect(parse([emb("2026-11"), emb("2026-11")]).success).toBe(false);
    expect(parse([{ campo: "embarque", donde: { valor: "EMB-PRUEBA" }, embarque_id: null }]).success).toBe(false);
    expect(parse([emb("2026-11", { embarque_id: null, paquete_id: AGRUPADOR_08N.pq2701 })]).success).toBe(false);
    expect(parse([emb(null)]).data?.[0]).toMatchObject({ paquete_id: null });
  });

  it("el cuerpo del importador acepta `correcciones` (opcional)", () => {
    const filas = [fila08n({})];
    expect(importarComprasSchema.safeParse({ modo: "previsualizar", filas, correcciones: [marca("BRISA")] }).success).toBe(true);
    expect(importarComprasSchema.safeParse({ modo: "previsualizar", filas }).success).toBe(true);
  });
});

describe("QA H1 · todo grupo de «por corregir» que ofrece el servidor es corregible", () => {
  const largo = (letra: string, n: number) => letra.repeat(n);
  /** La corrección que armaría la pantalla para un grupo: su `donde` tal cual, con una marca elegida. */
  const correccionDeGrupo = (g: PorCorregirApi): CorreccionImportar => ({ campo: "marca", donde: g.donde as Extract<CorreccionImportar, { campo: "marca" }>["donde"], marca_id: MARCA_08N.brissa });

  it("MARCA de 130 letras y REFERENCIA de 90: los grupos salen, sus correcciones pasan el esquema y se aplican", () => {
    const marcaLarga = largo("Q", 130);
    const filas = [fila08n({ marca: marcaLarga }), fila08n({ referencia: largo("R", 90), marca: "" })];
    const { reporte } = importarPuro(filas);
    const lote = grupo(reporte, `marca|${marcaLarga}`);
    const porLaFila = grupo(reporte, "marca|fila:2");
    expect(lote?.donde).toEqual({ valor: marcaLarga });
    expect(porLaFila?.donde).toEqual({ fila: 2, referencia: largo("R", 90), linea_ordinal: "1" });

    const correcciones = [correccionDeGrupo(lote as PorCorregirApi), correccionDeGrupo(porLaFila as PorCorregirApi)];
    const cuerpo = importarComprasSchema.safeParse({ modo: "previsualizar", filas, correcciones });
    expect(cuerpo.success, JSON.stringify(cuerpo.error?.issues)).toBe(true);

    const corregido = importarPuro(filas, cuerpo.data?.correcciones ?? []).reporte;
    expect(corregido.correcciones?.descartadas).toEqual([]);
    expect(corregido.correcciones?.aplicadas.map((a) => [a.clave, a.filas])).toEqual([
      ["marca|fila:2", 1],
      [`marca|${marcaLarga}`, 1],
    ]);
    expect(linea(corregido, 1)?.marca).toBe("BRISSA");
    // La fila 2 sigue fuera por su REFERENCIA (no se corrige en pantalla), pero ya no por la marca.
    expect(omitida(corregido, 2)?.motivo).toBe("referencia_larga");
    expect(corregido.por_corregir?.some((g) => g.campo === "marca")).toBe(false);
  });

  it("textos de GML, código de embarque y LINEA_ORDINAL al tope de la celda (300) pasan; uno más, no", () => {
    const t = largo("G", 300);
    const gml = { campo: "gml", donde: { valor: { genero: t, mundo: t, linea: t, equivalencia: t } }, genero_mundo_linea_id: NODO_M8.urbano, equivalencia_id: null };
    const emb = { campo: "embarque", donde: { valor: t, mes: "2026-12" }, embarque_id: null };
    const fila = { campo: "marca", donde: { fila: 1, referencia: t, linea_ordinal: t }, marca_id: MARCA_08N.brissa };
    expect(correccionesSchema.safeParse([gml, emb, fila]).success).toBe(true);
    const pasado = largo("G", 301);
    expect(correccionesSchema.safeParse([{ ...emb, donde: { valor: pasado, mes: "2026-12" } }]).success).toBe(false);
    expect(correccionesSchema.safeParse([{ ...fila, donde: { fila: 1, referencia: pasado, linea_ordinal: "1" } }]).success).toBe(false);
  });

  it("el cuerpo sigue acotado: 2 000 correcciones de GML con los cuatro textos al tope pesan menos que el tope del cuerpo", () => {
    const t = largo("G", 300);
    const muchas = Array.from({ length: MAX_CORRECCIONES }, (_, i) => ({
      campo: "gml",
      donde: { valor: { genero: `${i}${t}`.slice(0, 300), mundo: t, linea: t, equivalencia: t } },
      genero_mundo_linea_id: NODO_M8.urbano,
      equivalencia_id: null,
    }));
    expect(correccionesSchema.safeParse(muchas).success).toBe(true);
    expect(Buffer.byteLength(JSON.stringify(muchas), "utf8")).toBeLessThan(3 * 1024 * 1024);
  });
});

describe("QA H2 · una corrección por fila es la elección de la persona para esa fila", () => {
  it("se aplica aunque con el estado fresco la fila ya no falle, y el valor elegido se vuelve a validar", () => {
    const filas = filas08n();
    expect(linea(importarPuro(filas).reporte, 2)?.marca).toBe("ALFA"); // la fila 2 entra sin corregir
    const elegida = importarPuro(filas, [{ campo: "marca", donde: porFila(2), marca_id: MARCA_08N.brissa }]).reporte;
    expect(linea(elegida, 2)).toMatchObject({ marca: "BRISSA", corregida: ["marca"] });
    expect(elegida.correcciones?.aplicadas).toEqual([{ clave: "marca|fila:2", campo: "marca", antes: "ALFA", despues: "BRISSA", filas: 1 }]);

    // Si lo elegido ya no vale, no se aplica: la fila entra con lo del archivo y la corrección se descarta.
    const desactivada = importarPuro(filas, [{ campo: "marca", donde: porFila(2), marca_id: MARCA_08N.brisol }]).reporte;
    expect(linea(desactivada, 2)?.marca).toBe("ALFA");
    expect(desactivada.correcciones?.aplicadas).toEqual([]);
    expect(desactivada.correcciones?.descartadas).toEqual([expect.objectContaining({ clave: "marca|fila:2", campo: "marca" })]);
  });

  it("en cambio, una por valor no toca la fila que ya no falla", () => {
    const { reporte } = importarPuro(filas08n(), [{ campo: "marca", donde: { valor: "ALFA" }, marca_id: MARCA_08N.brissa }]);
    expect(linea(reporte, 2)?.marca).toBe("ALFA");
    expect(reporte.correcciones?.aplicadas).toEqual([]);
  });
});
