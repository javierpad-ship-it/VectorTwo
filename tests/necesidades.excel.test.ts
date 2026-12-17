import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import type { CellObject, WorkBook } from "xlsx";
import { calcularNecesidad, type EntradaNecesidad, type ParametrosNecesidad, type ResultadoNecesidad } from "@/lib/necesidades/calculo";
import type { FilaEntradaApi } from "@/lib/necesidades/tipos-api";
import { entradaDeFila } from "@/lib/necesidades/vista";
import {
  AVISO_SIN_COLORES,
  bytesLibroNecesidades,
  construirLibroNecesidades,
  dir,
  FILAS_RESUMEN,
  HOJAS_NECESIDADES,
  NOMBRES_DEFINIDOS,
  nombreArchivoNecesidades,
  ROTULOS_FLUJO,
  type EntradaLibroNecesidades,
  type GmlamExcel,
  type ParametrosExcel,
  type TemporadaExcel,
  type XlsxMinimo,
} from "@/lib/necesidades/excel";
import { MARCADORES } from "@/lib/necesidades/excel-estilos";
import { aleatorio, constante, entradaCalc, F_A, F_B, F_C, F_D, F_H, F_L, F_T1, F_T2, F_T3, F_T4, F_T9 } from "./fixtures/necesidades";
import { calcularFilaE2, CATALOGO_E2, EXTRA_E2, filaE2, llegadaE2, MESES_E2 } from "./fixtures/necesidades-e2";
import { celdasConFormula, Evaluador, esError, identificadores, type Valor } from "./necesidades.excel.evaluador";

/**
 * Ficha 08l, §4.7 y R28 · pruebas X del Excel de Necesidades. El evaluador imita a Excel (AND sin cortocircuito, IF que evalúa solo su rama,
 * `#DIV/0!` que se propaga): las fórmulas del libro, recalculadas, dan lo mismo que `calcularNecesidad`, sin un solo error, también en los
 * meses con venta a 3 meses en 0 (F-D y F-L).
 */

const N = MESES_E2.length;

/** F-B extendida a 9 columnas (200 constante después de j0) y una con llegadas con y sin OC, intercompany con decimales y venta con decimales. */
const F_B9 = entradaCalc({ stock: 100, venta: [500, ...constante(8, 200)] });
const F_MIXTA = entradaCalc({
  stock: 420,
  venta: [130.5, 140.25, 150, 160.125, 170, 180, 190, 200, 210],
  llegadas: [0, 0, 300, 0, 0, 0, 0, 0, 0],
  reposicion_ic: [0, 12.5, 0, 0, -7.25, 0, 0, 0, 0],
});
const POSIBLES_MIXTA = [0, 0, 0, 250, 0, 0, 0, 0, 0];

function gmlamsBase(p: ParametrosNecesidad, incluyeSinOc: boolean, ajustes: Record<number, number[]> = {}): GmlamExcel[] {
  const filas = [
    filaE2(1, F_A),
    filaE2(2, F_H, { l: 1, a: 1 }),
    filaE2(3, F_B9, { m: 1, grupo: "mujer", g: 1 }),
    filaE2(4, F_C, { l: 2 }),
    filaE2(5, F_D, { a: 1 }),
    filaE2(6, F_L),
    filaE2(7, F_MIXTA, { posibles: POSIBLES_MIXTA, eqs: [0, 1], grupo: "infantil" }),
  ];
  return filas.map((fila, k) => ({ fila, resultado: calcularFilaE2(fila, p, incluyeSinOc, ajustes[k]), ...(ajustes[k] ? { ajuste: ajustes[k] } : {}) }));
}

/** Filas aleatorias con semilla fija (enteros y decimales, con meses sin venta), para cubrir muchos casos. */
function gmlamsAleatorias(p: ParametrosNecesidad, incluyeSinOc: boolean, cantidad: number, semilla: number): GmlamExcel[] {
  const azar = aleatorio(semilla);
  const ent = (max: number) => Math.floor(azar() * max);
  return Array.from({ length: cantidad }, (_, k) => {
    const venta = Array.from({ length: N }, () => (azar() < 0.2 ? 0 : Math.round(azar() * 900 * 1000) / 1000));
    const e = entradaCalc({
      stock: ent(3000),
      venta,
      extra: [ent(500), azar() < 0.3 ? 0 : ent(500), ent(500)],
      llegadas: Array.from({ length: N }, () => (azar() < 0.2 ? ent(1500) : 0)),
      reposicion_ic: Array.from({ length: N }, () => (azar() < 0.1 ? Math.round((azar() - 0.5) * 100 * 1000) / 1000 : 0)),
    });
    const posibles = Array.from({ length: N }, () => (azar() < 0.15 ? ent(800) : 0));
    const ajuste = azar() < 0.3 ? Array.from({ length: N }, () => (azar() < 0.2 ? ent(400) - 200 : 0)) : undefined;
    const fila = filaE2(100 + k, e, { posibles, a: k % 2, l: k % 3, g: k % 2, m: k % 2, grupo: k % 2 ? "mujer" : "hombre" });
    return { fila, resultado: calcularFilaE2(fila, p, incluyeSinOc, ajuste), ...(ajuste ? { ajuste } : {}) };
  });
}

function entrada(px: ParametrosExcel, gmlams: GmlamExcel[], llegadas: EntradaLibroNecesidades["llegadas"] = null): EntradaLibroNecesidades {
  return { gmlams, catalogo: CATALOGO_E2, meses: MESES_E2, extra: EXTRA_E2, parametros: px, fecha: "2026-12-16", filtros: "Sin filtros", llegadas };
}

const pCalc = (px: ParametrosExcel): ParametrosNecesidad => ({ objetivo: px.objetivo, reposicion: px.reposicion, iDesde: px.iDesde, iHasta: px.iHasta, iPrimer: px.iPrimer });

const ESCENARIOS: { nombre: string; px: ParametrosExcel }[] = [
  { nombre: "§5.3 por defecto (6 / 3, toda la ventana)", px: { objetivo: 6, reposicion: 3, iDesde: 0, iHasta: N - 1, iPrimer: 0, incluyeSinOc: true, base: "decidido_o_propuesto" } },
  { nombre: "quiebre: desde j1, primer mes j3 (F-C′)", px: { objetivo: 6, reposicion: 3, iDesde: 1, iHasta: 6, iPrimer: 3, incluyeSinOc: true, base: "decidido_o_propuesto" } },
  { nombre: "reposición = objetivo (P0) y sin compras sin OC", px: { objetivo: 6, reposicion: 6, iDesde: 0, iHasta: N - 1, iPrimer: 0, incluyeSinOc: false, base: "solo_decididas" } },
  { nombre: "objetivo 6.5 con reposición 4 y ventana corta", px: { objetivo: 6.5, reposicion: 4, iDesde: 2, iHasta: 5, iPrimer: 1, incluyeSinOc: true, base: "decidido_o_propuesto" } },
];

/** Bloques de la hoja Flujo por GMLam: la fila (desde 0) de cada rótulo, leída de la columna B. */
function bloquesFlujo(libro: WorkBook): Map<string, number>[] {
  const ws = libro.Sheets.Flujo;
  const bloques: Map<string, number>[] = [];
  let actual: Map<string, number> | null = null;
  for (let r = 2; r < 2000; r++) {
    const rotulo = ws[`B${r + 1}`]?.v as string | undefined;
    if (rotulo === undefined) {
      if (actual) {
        bloques.push(actual);
        actual = null;
      }
      if (ws[`B${r + 2}`] === undefined) break;
      continue;
    }
    actual ??= new Map();
    actual.set(rotulo, r);
  }
  if (actual) bloques.push(actual);
  return bloques;
}

const num = (v: Valor): number => {
  if (typeof v !== "number") throw new Error(`se esperaba un número y vino ${JSON.stringify(v)}`);
  return v;
};

function serieEvaluada(ev: Evaluador, fila: number, n = N): Valor[] {
  return Array.from({ length: n }, (_, j) => ev.valor("Flujo", dir(fila, 2 + j)));
}

const imiComoExcel = (imi: number | "inf" | null): number | string => (imi === null ? "—" : imi === "inf" ? "sin venta" : imi);

describe("X-1 · las fórmulas, recalculadas como Excel, dan lo mismo que calcularNecesidad y ninguna da error", () => {
  for (const { nombre, px } of ESCENARIOS) {
    it(nombre, () => {
      const p = pCalc(px);
      const gmlams = [...gmlamsBase(p, px.incluyeSinOc, { 0: [600] }), ...gmlamsAleatorias(p, px.incluyeSinOc, 40, 0x081)];
      const libro = construirLibroNecesidades(entrada(px, gmlams));
      const ev = new Evaluador(libro);

      // Ningún error en todo el libro, y cada valor en caché es el que da la fórmula.
      let formulas = 0;
      for (const { hoja, a, celda } of celdasConFormula(libro)) {
        formulas++;
        const v = ev.valor(hoja, a);
        expect(esError(v), `${hoja}!${a} = ${celda.f}`).toBe(false);
        if (typeof celda.v === "number") expect(num(v), `${hoja}!${a}`).toBeCloseTo(celda.v, 6);
        else expect(v, `${hoja}!${a}`).toBe(celda.v);
      }
      expect(formulas).toBeGreaterThan(gmlams.length * N * 6);

      // Cada bloque cuadra con calcularNecesidad.
      const bloques = bloquesFlujo(libro);
      expect(bloques).toHaveLength(gmlams.length);
      gmlams.forEach((g, k) => {
        const b = bloques[k];
        const r = g.resultado;
        expect(serieEvaluada(ev, b.get("Sugerida") as number)).toEqual(r.sugerida);
        serieEvaluada(ev, b.get("Stock final") as number).forEach((v, j) => expect(num(v)).toBeCloseTo(r.stock_fin[j], 6));
        serieEvaluada(ev, b.get("Base") as number).forEach((v, j) => expect(num(v)).toBeCloseTo(r.base[j], 6));
        serieEvaluada(ev, b.get("Venta prom. 3 m") as number).forEach((v, j) => expect(num(v)).toBeCloseTo(r.venta3[j], 6));
        serieEvaluada(ev, b.get("IMI") as number).forEach((v, j) => {
          const esperado = imiComoExcel(r.imi[j]);
          if (typeof esperado === "number") expect(num(v)).toBeCloseTo(esperado, 6);
          else expect(v).toBe(esperado);
        });
        const quiebre = serieEvaluada(ev, b.get("Quiebre") as number);
        expect(quiebre.flatMap((v, j) => (v === "Quiebre" ? [j] : []))).toEqual(r.quiebre);
      });

      // Resumen: total sugerido arriba (SUBTOTAL) = Σ de la ventana de calcularNecesidad.
      const totalEsperado = gmlams.reduce((s, g) => s + g.resultado.sugerida.slice(px.iDesde, px.iHasta + 1).reduce((a, x) => a + x, 0), 0);
      const cab = libro.Sheets.Resumen;
      const colTotal = Object.keys(cab).find((a) => !a.startsWith("!") && a.endsWith(String(FILAS_RESUMEN.cabecera + 1)) && cab[a].v === "Total sugerido") as string;
      const letraTotal = colTotal.replace(/\d+$/, "");
      expect(num(ev.valor("Resumen", `${letraTotal}${FILAS_RESUMEN.totales + 1}`))).toBe(totalEsperado);
      // Por agrupación: la fila de totales también.
      const pa = libro.Sheets["Por agrupación"];
      const colPa = Object.keys(pa).find((a) => !a.startsWith("!") && /^[A-Z]+2$/.test(a) && pa[a].v === "Total sugerido") as string;
      expect(num(ev.valor("Por agrupación", colPa.replace(/2$/, "1")))).toBe(totalEsperado);
    });
  }

  it("los fixtures cubren los meses con venta a 3 meses en 0 (F-D y F-L) y la base negativa sin venta (punto ciego de R11)", () => {
    const px = ESCENARIOS[0].px;
    const gmlams = gmlamsBase(pCalc(px), true);
    expect(gmlams[4].resultado.venta3.every((v) => v === 0)).toBe(true);
    expect(gmlams[5].resultado.sin_cubrir).toContain(0);
    expect(gmlams[5].resultado.venta3[0]).toBe(0);
  });

  it("el evaluador imita a Excel: AND no corta y propaga #DIV/0!; IF evalúa solo su rama (sin esto, X-1 no probaría nada)", () => {
    const libro = {
      SheetNames: ["H"],
      Sheets: {
        H: {
          A1: { t: "n", v: 0 },
          B1: { t: "n", v: 0, f: "IF(AND(A1>0,10/A1>2),1,0)" },
          C1: { t: "n", v: 0, f: "IF(A1>0,IF(AND(TRUE,10/A1>2),1,0),0)" },
          D1: { t: "n", v: 0, f: "IF(FALSE,1/0,7)" },
          E1: { t: "n", v: 0, f: "MAX(0,1/A1)" },
        } as Record<string, CellObject>,
      },
    } as unknown as WorkBook;
    const ev = new Evaluador(libro);
    expect(ev.valor("H", "B1")).toEqual({ error: "#DIV/0!" });
    expect(ev.valor("H", "C1")).toBe(0);
    expect(ev.valor("H", "D1")).toBe(7);
    expect(ev.valor("H", "E1")).toEqual({ error: "#DIV/0!" });
  });
});

describe("X-2 · cambiar Objetivo, Reposicion, el interruptor o un Ajuste en el libro recalcula como la pantalla", () => {
  const px = ESCENARIOS[0].px;
  const p = pCalc(px);
  const gmlams = gmlamsBase(p, true);

  it("Objetivo 7.5 y Reposicion 4 en las celdas amarillas", () => {
    const libro = construirLibroNecesidades(entrada(px, gmlams));
    const ev = new Evaluador(libro);
    ev.escribir("Resumen", `B${FILAS_RESUMEN.objetivo + 1}`, 7.5);
    ev.escribir("Resumen", `B${FILAS_RESUMEN.reposicion + 1}`, 4);
    const bloques = bloquesFlujo(libro);
    gmlams.forEach((g, k) => {
      const esperado = calcularFilaE2(g.fila, { ...p, objetivo: 7.5, reposicion: 4 }, true);
      expect(serieEvaluada(ev, bloques[k].get("Sugerida") as number)).toEqual(esperado.sugerida);
    });
    // Un cambio real: con 7.5 / 4 se pide más que con 6 / 3.
    const antes = gmlams.reduce((s, g) => s + g.resultado.total_sugerido, 0);
    const despues = gmlams.reduce((s, g) => s + calcularFilaE2(g.fila, { ...p, objetivo: 7.5, reposicion: 4 }, true).total_sugerido, 0);
    expect(despues).toBeGreaterThan(antes);
  });

  it("un Ajuste en la hoja Flujo cambia solo esa GMLam", () => {
    const libro = construirLibroNecesidades(entrada(px, gmlams));
    const ev = new Evaluador(libro);
    const bloques = bloquesFlujo(libro);
    ev.escribir("Flujo", dir(bloques[0].get("Ajuste") as number, 2), 600);
    expect(serieEvaluada(ev, bloques[0].get("Sugerida") as number)).toEqual(calcularFilaE2(gmlams[0].fila, p, true, [600]).sugerida);
    expect(serieEvaluada(ev, bloques[1].get("Sugerida") as number)).toEqual(gmlams[1].resultado.sugerida);
  });

  it("SinOcOn en 0 saca las compras sin OC del cálculo", () => {
    const libro = construirLibroNecesidades(entrada(px, gmlams));
    const ev = new Evaluador(libro);
    ev.escribir("Resumen", `B${FILAS_RESUMEN.sinOc + 1}`, 0);
    const bloques = bloquesFlujo(libro);
    const k = 6; // F-MIXTA, la que tiene compras sin OC
    expect(serieEvaluada(ev, bloques[k].get("Sugerida") as number)).toEqual(calcularFilaE2(gmlams[k].fila, p, false).sugerida);
    expect(calcularFilaE2(gmlams[k].fila, p, false).sugerida).not.toEqual(gmlams[k].resultado.sugerida);
  });
});

describe("X-3 · ningún texto de datos va en una fórmula, y todo texto de datos pasa por celdaSegura", () => {
  const px = ESCENARIOS[0].px;
  const gmlams = gmlamsBase(pCalc(px), true);
  const f7 = gmlams[6].fila;
  const llegadas = {
    filas_ocultas: 0,
    llegadas: [
      llegadaE2(f7, { numero: "=CMD|' /C calc'!A0", unidades: 300, llegada_esperada: "2027-03", proveedor: "@PROVEEDOR", marca: "+MARCA" }),
      llegadaE2(f7, { numero: "C-0002", unidades: 250, llegada_esperada: "2027-04", firme: false, estado: "propuesta", etapa: "propuesta" }),
    ],
  };
  const libro = construirLibroNecesidades(entrada(px, gmlams, llegadas));

  it("las fórmulas solo citan los nombres definidos y los textos propios («sin venta», «—», «Quiebre», «>0»)", () => {
    const nombres = new Set<string>();
    const textos = new Set<string>();
    for (const { celda } of celdasConFormula(libro)) {
      const id = identificadores(celda.f as string);
      id.nombres.forEach((x) => nombres.add(x));
      id.textos.forEach((x) => textos.add(x));
    }
    expect([...nombres].every((x) => (NOMBRES_DEFINIDOS as readonly string[]).includes(x))).toBe(true);
    // 08l2 (§4.7): suma los textos constantes de la temporada (Estado y columna Temporada de Resumen).
    expect([...textos].sort()).toEqual(["", ">0", "Quiebre", "sin venta", "—", "fuera de temporada", "cubre hasta el fin", "Verano", "Invierno", "Todo el año"].sort());
  });

  it("ninguna fórmula contiene un nombre del catálogo, un número de compra o un proveedor", () => {
    const datos = [...CATALOGO_E2.generos, ...CATALOGO_E2.mundos, ...CATALOGO_E2.lineas, ...CATALOGO_E2.agrupaciones, ...CATALOGO_E2.equivalencias].map((x) => x.nombre);
    datos.push("=CMD|' /C calc'!A0", "@PROVEEDOR", "+MARCA", "C-0002");
    for (const { celda } of celdasConFormula(libro)) for (const d of datos) expect(celda.f).not.toContain(d);
  });

  it("los textos que empiezan con =, +, - o @ salen con apóstrofo, en todas las hojas", () => {
    let neutralizados = 0;
    for (const hoja of libro.SheetNames) {
      for (const [a, c] of Object.entries(libro.Sheets[hoja])) {
        if (a.startsWith("!") || c.f || typeof c.v !== "string") continue;
        expect(/^[=+\-@\t\r]/.test(c.v), `${hoja}!${a} = ${c.v}`).toBe(false);
        if (c.v.startsWith("'")) neutralizados++;
      }
    }
    expect(neutralizados).toBeGreaterThanOrEqual(6);
    expect(Object.values(libro.Sheets.Llegadas).some((c) => (c as CellObject).v === "'=CMD|' /C calc'!A0")).toBe(true);
  });
});

describe("X-4 · estructura del libro, nombre del archivo y parche de estilos", () => {
  const px: ParametrosExcel = { objetivo: 6, reposicion: 3, iDesde: 0, iHasta: 6, iPrimer: 1, incluyeSinOc: true, base: "decidido_o_propuesto" };
  const gmlams = gmlamsBase(pCalc(px), true);
  const f7 = gmlams[6].fila;

  it("nombre del archivo con punto decimal", () => {
    expect(nombreArchivoNecesidades(6, 3, "2026-12-16")).toBe("necesidades-imi-6.0-3.0-20261216.xlsx");
    expect(nombreArchivoNecesidades(6.5, 4, "2027-01-05")).toBe("necesidades-imi-6.5-4.0-20270105.xlsx");
  });

  it("cuatro hojas en orden, los nombres definidos en Resumen, totales arriba con SUBTOTAL y autofiltro debajo", () => {
    const libro = construirLibroNecesidades(entrada(px, gmlams));
    expect(libro.SheetNames).toEqual([...HOJAS_NECESIDADES]);
    expect(libro.Workbook?.Names?.map((n) => n.Name)).toEqual([...NOMBRES_DEFINIDOS]);
    expect(libro.Workbook?.Names?.every((n) => /^Resumen!\$B\$\d+$/.test(n.Ref))).toBe(true);
    const r = libro.Sheets.Resumen;
    expect(r[`B${FILAS_RESUMEN.objetivo + 1}`]).toMatchObject({ v: 6, z: MARCADORES.amarilloDecimal });
    expect(r[`B${FILAS_RESUMEN.reposicion + 1}`]).toMatchObject({ v: 3, z: MARCADORES.amarilloDecimal });
    expect(FILAS_RESUMEN.totales).toBeLessThan(FILAS_RESUMEN.cabecera);
    expect(r[dir(FILAS_RESUMEN.totales, 8)].f).toMatch(/^SUBTOTAL\(9,I15:I21\)$/);
    expect(r["!autofilter"]?.ref).toMatch(/^A14:[A-Z]+21$/);
    const pa = libro.Sheets["Por agrupación"];
    expect(pa.C1.f).toMatch(/^SUBTOTAL\(9,C3:C\d+\)$/);
    expect(pa.C3.f).toMatch(/^SUMIFS\(Resumen!\$M\$15:\$M\$21,Resumen!\$H\$15:\$H\$21,\$B3\)$/);
    // La fila oculta del índice y la fila amarilla del ajuste en la hoja Flujo.
    const fl = libro.Sheets.Flujo;
    expect(fl["!rows"]?.[1]).toEqual({ hidden: true });
    expect(fl.C2.v).toBe(0);
    const b = bloquesFlujo(libro)[0];
    expect(fl[dir(b.get("Ajuste") as number, 2)].z).toBe(MARCADORES.amarilloEntero);
    expect(fl[dir(b.get("Sugerida") as number, 2)].z).toBe(MARCADORES.negrita);
    // Las 3 columnas de venta extendida solo llevan venta.
    expect(fl[dir(b.get("Venta") as number, 2 + N + 2)]).toMatchObject({ t: "n" });
    expect(fl[dir(b.get("Sugerida") as number, 2 + N)]).toBeUndefined();
    // Reposición IC solo en la GMLam que tiene.
    expect(bloquesFlujo(libro)[0].has("Reposición IC")).toBe(false);
    expect(bloquesFlujo(libro)[6].has("Reposición IC")).toBe(true);
  });

  it("Llegadas: una fila por compra y mes; para el comprador, lo que no ve sale como «Otras líneas» con el total", () => {
    const visibles = [llegadaE2(f7, { numero: "C-0001", unidades: 120, llegada_esperada: "2027-03" })];
    const libro = construirLibroNecesidades(entrada(px, gmlams, { llegadas: visibles, filas_ocultas: 3 }));
    const filas = XLSX.utils.sheet_to_json<Record<string, unknown>>(libro.Sheets.Llegadas);
    const marzo = filas.filter((f) => f.Mes === "mar-27");
    expect(marzo.map((f) => [f.Compra, f.Tipo, f.Unidades])).toEqual([
      ["C-0001", "Con OC", 120],
      ["Otras líneas", "Con OC", 180],
    ]);
    expect(filas.find((f) => f.Mes === "abr-27")).toMatchObject({ Compra: "Otras líneas", Tipo: "Sin OC", Unidades: 250 });
    // Sin lectura de llegadas, una línea que lo dice.
    const sin = construirLibroNecesidades(entrada(px, gmlams, null));
    expect(String(sin.Sheets.Llegadas.A2.v)).toMatch(/No se pudo leer el detalle/);
  });

  it("el parche deja Arial 10, la negrita, el amarillo como relleno 2 y calcPr después de definedNames; SheetJS relee el libro igual", () => {
    const { bytes, sinColores } = bytesLibroNecesidades(XLSX as unknown as XlsxMinimo, entrada(px, gmlams));
    expect(sinColores).toBe(false);
    const zip = XLSX.CFB.read(bytes, { type: "array" });
    const leer = (ruta: string) => new TextDecoder().decode(XLSX.CFB.find(zip, ruta).content);
    const styles = leer("/xl/styles.xml");
    expect(styles).toMatch(/<fonts count="2"><font><sz val="10"\/>.*<name val="Arial"\/>.*<\/font><font><b\/><sz val="10"\/>/);
    expect(styles).not.toMatch(/Calibri/);
    expect(styles).toMatch(/<fills count="3">.*<fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"\/>/);
    expect(styles).toMatch(/fillId="2"[^>]*applyFill="1"/);
    expect(styles).toMatch(/fontId="1"[^>]*applyFont="1"/);
    const workbook = leer("/xl/workbook.xml");
    expect(workbook).toMatch(/<\/definedNames><calcPr fullCalcOnLoad="1"\/>/);
    const releido = XLSX.read(bytes, { type: "array" });
    expect(releido.SheetNames).toEqual([...HOJAS_NECESIDADES]);
    const b = bloquesFlujo(construirLibroNecesidades(entrada(px, gmlams)))[0];
    // 08l2 (§4.7): la Sugerida empieza por la ventana; con temporada, la rama de temporada o la de fuera.
    expect(releido.Sheets.Flujo[dir(b.get("Sugerida") as number, 2)].f).toMatch(/^IF\(AND\(C\$2>=iPrimer,/);
  });

  it("si el parche falla, el libro sale igual, sin colores, y la pantalla lo avisa", () => {
    const roto: XlsxMinimo = {
      write: XLSX.write as XlsxMinimo["write"],
      CFB: { ...XLSX.CFB, find: () => null },
    };
    const { bytes, sinColores } = bytesLibroNecesidades(roto, entrada(px, gmlams));
    expect(sinColores).toBe(true);
    expect(XLSX.read(bytes, { type: "array" }).SheetNames).toEqual([...HOJAS_NECESIDADES]);
    expect(AVISO_SIN_COLORES).toMatch(/^El Excel salió sin colores/);
  });

  it("las fórmulas sobreviven a escribir y releer el libro (Excel las ve tal cual)", () => {
    const libro = construirLibroNecesidades(entrada(px, gmlams));
    const releido = XLSX.read(XLSX.write(libro, { bookType: "xlsx", type: "array" }), { type: "array" });
    const ev = new Evaluador(releido);
    for (const { hoja, a } of celdasConFormula(releido)) expect(esError(ev.valor(hoja, a)), `${hoja}!${a}`).toBe(false);
    const b = bloquesFlujo(releido)[0];
    expect(serieEvaluada(ev, b.get("Sugerida") as number)).toEqual(gmlams[0].resultado.sugerida);
  });

  it("F-B y F-L en su forma original (6 y 9 columnas) siguen sin errores con un horizonte de 6", () => {
    const meses6 = MESES_E2.slice(0, 6);
    const p6: ParametrosExcel = { ...px, iHasta: 5, iPrimer: 0 };
    const filas = [filaE2(1, F_B), filaE2(2, entradaCalc({ stock: 100, venta: [300, ...constante(5, 0)] }))];
    const gm = filas.map((fila) => ({ fila, resultado: calcularFilaE2(fila, pCalc(p6), true) }));
    const libro = construirLibroNecesidades({ ...entrada(p6, gm), meses: meses6, extra: ["2027-07", "2027-08", "2027-09"] });
    const ev = new Evaluador(libro);
    for (const { hoja, a } of celdasConFormula(libro)) expect(esError(ev.valor(hoja, a)), `${hoja}!${a}`).toBe(false);
    expect(gm[0].resultado.sugerida[0]).toBe(1600);
  });
});

// ─── 08l2 · líneas de temporada (R43) ───

const mesesDesde = (primero: string, n: number): string[] =>
  Array.from({ length: n }, (_, i) => {
    const t = Number(primero.slice(0, 4)) * 12 + Number(primero.slice(5, 7)) - 1 + i;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
  });

const TEMP_EXCEL: TemporadaExcel = { agotar: true, fin_verano: 4, fin_invierno: 9, objetivo_fuera: 5, inicio_verano: 10, inicio_invierno: 4 };

type CasoTemp = { nombre: string; primero: string; e: EntradaNecesidad; temporada?: "verano" | "invierno"; ix?: { iDesde: number; iHasta: number; iPrimer: number }; temp?: Partial<TemporadaExcel> };

/** El rango de una línea con los parámetros del libro (lo que hace `rangoNecesidades` en la vista). */
const rangoDe = (t: "verano" | "invierno" | undefined, tx: TemporadaExcel) =>
  !tx.agotar || !t ? null : t === "verano" ? { inicio: tx.inicio_verano, fin: tx.fin_verano } : { inicio: tx.inicio_invierno, fin: tx.fin_invierno };

/** Un libro con una GMLam de temporada (más una de todo el año), calculada como la pantalla: `entradaDeFila` con el rango de R31. */
function libroTemp(c: CasoTemp) {
  const n = c.e.venta.length;
  const meses = mesesDesde(c.primero, n);
  const extra = mesesDesde(meses[n - 1], 4).slice(1) as [string, string, string];
  const tx = { ...TEMP_EXCEL, ...c.temp };
  const ix = c.ix ?? { iDesde: 0, iHasta: n - 1, iPrimer: 0 };
  const px: ParametrosExcel = { objetivo: 6, reposicion: 3, ...ix, incluyeSinOc: true, base: "decidido_o_propuesto", temporada: tx };
  const mes0 = Number(c.primero.slice(5, 7));
  const calc = (f: FilaEntradaApi, t: "verano" | "invierno" | undefined, cambios: Partial<TemporadaExcel> = {}, pc: Partial<ParametrosNecesidad> = {}) => {
    const txx = { ...tx, ...cambios };
    const rango = rangoDe(t, txx);
    const p: ParametrosNecesidad = { objetivo: 6, reposicion: 3, ...ix, ...(rango ? { mes0, objetivo_fuera: txx.objetivo_fuera } : {}), ...pc };
    return calcularNecesidad(entradaDeFila(f, true, n, undefined, rango), p);
  };
  const conTres = (f: FilaEntradaApi): FilaEntradaApi => ({ ...f, venta_extra: f.venta_extra.slice(0, 3) as [number, number, number] });
  const fT = conTres(filaE2(1, c.e));
  const fTodo = conTres(filaE2(2, { ...c.e, temporada: null }, { a: 1 }));
  const gmlams: GmlamExcel[] = [
    { fila: fT, resultado: calc(fT, c.temporada), ...(c.temporada ? { temporada: c.temporada } : {}) },
    { fila: fTodo, resultado: calc(fTodo, undefined) },
  ];
  const libro = construirLibroNecesidades({ gmlams, catalogo: CATALOGO_E2, meses, extra, parametros: px, fecha: "2026-12-17", filtros: "Sin filtros", llegadas: null });
  return { libro, gmlams, n, calc, fT, fTodo };
}

const estadoEsperado = (r: ResultadoNecesidad, j: number, conTemporada: boolean): string =>
  !conTemporada ? "" : !r.en_temporada[j] ? "fuera de temporada" : r.cubre_fin[j] ? "cubre hasta el fin" : "";

/** Evalúa el libro y compara cada bloque con su resultado (sugerida, stock final, IMI, quiebre y estado), sin un solo error. */
function cuadra(libro: WorkBook, gmlams: readonly GmlamExcel[], n: number, conTemporada: readonly boolean[], ev = new Evaluador(libro), conCache = true) {
  for (const { hoja, a, celda } of celdasConFormula(libro)) {
    const v = ev.valor(hoja, a);
    expect(esError(v), `${hoja}!${a} = ${celda.f}`).toBe(false);
    if (!conCache) continue;
    if (typeof celda.v === "number") expect(num(v), `${hoja}!${a} = ${celda.f}`).toBeCloseTo(celda.v, 6);
    else expect(v, `${hoja}!${a} = ${celda.f}`).toBe(celda.v);
  }
  const bloques = bloquesFlujo(libro);
  gmlams.forEach((g, k) => {
    const b = bloques[k];
    const r = g.resultado;
    expect(serieEvaluada(ev, b.get("Sugerida") as number, n), `bloque ${k}`).toEqual(r.sugerida);
    serieEvaluada(ev, b.get("Stock final") as number, n).forEach((v, j) => expect(num(v)).toBeCloseTo(r.stock_fin[j], 6));
    serieEvaluada(ev, b.get("IMI") as number, n).forEach((v, j) => {
      const esperado = imiComoExcel(r.imi[j]);
      if (typeof esperado === "number") expect(num(v), `IMI j${j}`).toBeCloseTo(esperado, 6);
      else expect(v).toBe(esperado);
    });
    expect(serieEvaluada(ev, b.get("Quiebre") as number, n).flatMap((v, j) => (v === "Quiebre" ? [j] : []))).toEqual(r.quiebre);
    const estado = serieEvaluada(ev, b.get("Estado") as number, n);
    expect(estado).toEqual(Array.from({ length: n }, (_, j) => estadoEsperado(r, j, conTemporada[k])));
    // R38: quiebre ∩ cubre_fin = ∅, también en el libro.
    const quiebreLibro = serieEvaluada(ev, b.get("Quiebre") as number, n);
    estado.forEach((x, j) => expect(x === "cubre hasta el fin" && quiebreLibro[j] === "Quiebre", `bloque ${k}, j${j}`).toBe(false));
  });
}

const CASOS_TEMP: CasoTemp[] = [
  { nombre: "F-T1 (verano: recorte, cubre, fuera de temporada y vuelta en oct)", primero: "2027-01", e: F_T1, temporada: "verano" },
  { nombre: "F-T2 (llegada tardía: el puente hasta la llegada)", primero: "2027-01", e: F_T2, temporada: "verano" },
  { nombre: "F-T3 (quiebre de temporada, punto ciego del fin y fin más allá de H)", primero: "2027-03", e: F_T3, temporada: "verano", ix: { iDesde: 0, iHasta: 11, iPrimer: 1 } },
  { nombre: "F-T4 (invierno, mes0 = dic, ventana en dos temporadas, quiebre fuera de temporada)", primero: "2026-12", e: F_T4, temporada: "invierno", ix: { iDesde: 1, iHasta: 7, iPrimer: 2 } },
  { nombre: "F-T8 (objetivo fuera de temporada 2)", primero: "2027-01", e: F_T1, temporada: "verano", temp: { objetivo_fuera: 2 } },
  { nombre: "F-T9 (mes de fin con base negativa antes de la ventana: quiebre sin «cubre»)", primero: "2027-04", e: F_T9, temporada: "verano", ix: { iDesde: 0, iHasta: 11, iPrimer: 1 } },
];

describe("X-5 · 08l2 (R43): con líneas de temporada, las fórmulas dan lo mismo que calcularNecesidad", () => {
  for (const c of CASOS_TEMP) {
    it(c.nombre, () => {
      const { libro, gmlams, n } = libroTemp(c);
      cuadra(libro, gmlams, n, [true, false]);
    });
  }

  it("las cifras de F-T1 en el libro: 450 en ene, 210 en may, 3,300 en oct; Resumen dice «Verano» y «Todo el año»", () => {
    const { libro, n } = libroTemp(CASOS_TEMP[0]);
    const ev = new Evaluador(libro);
    const b = bloquesFlujo(libro)[0];
    expect(serieEvaluada(ev, b.get("Sugerida") as number, n)).toEqual([450, 0, 0, 0, 210, 0, 0, 0, 0, 3300, 0, 0]);
    const r = libro.Sheets.Resumen;
    const col = Object.keys(r).find((a) => !a.startsWith("!") && a.endsWith(String(FILAS_RESUMEN.cabecera + 1)) && r[a].v === "Temporada") as string;
    const L = col.replace(/\d+$/, "");
    expect(ev.valor("Resumen", `${L}${FILAS_RESUMEN.datos + 1}`)).toBe("Verano");
    expect(ev.valor("Resumen", `${L}${FILAS_RESUMEN.datos + 2}`)).toBe("Todo el año");
    // Los nombres nuevos en la columna B de Resumen, y el código T amarillo en la hoja Flujo.
    expect(r[`B${FILAS_RESUMEN.agotar + 1}`]).toMatchObject({ v: 1, z: MARCADORES.amarilloEntero });
    expect(r[`B${FILAS_RESUMEN.objetivoFuera + 1}`]).toMatchObject({ v: 5, z: MARCADORES.amarilloDecimal });
    expect(libro.Sheets.Flujo[dir(b.get(ROTULOS_FLUJO.temporada) as number, 2)]).toMatchObject({ v: 1, z: MARCADORES.amarilloEntero });
    // Las filas intermedias van ocultas y la venta llega a 12 meses después de H.
    const filasOcultas = libro.Sheets.Flujo["!rows"] ?? [];
    for (const rot of ["En temporada", "Meses al fin", "Neto acumulado", "Mín. neto al fin", "Venta baja prom. 3 m"]) expect(filasOcultas[b.get(rot) as number]).toEqual({ hidden: true });
    expect(filasOcultas[2]).toEqual({ hidden: true });
    expect(libro.Sheets.Flujo[dir(b.get("Venta") as number, 2 + n + 11)]).toMatchObject({ t: "n" });
    expect(libro.Sheets.Flujo[dir(0, 2 + n + 11)].v).toBe("dic-28 (venta extendida)");
  });
});

describe("X-4b · 08l2: la fila de totales de Resumen no comparte fila con ningún nombre definido", () => {
  it("los 12 nombres en B1:B12, uno por fila; la fila 13 lleva el rótulo en A y los SUBTOTAL, nada más", () => {
    const { libro } = libroTemp(CASOS_TEMP[0]);
    const refs = libro.Workbook?.Names?.map((x) => x.Ref) ?? [];
    expect(refs).toEqual(Array.from({ length: 12 }, (_, k) => `Resumen!$B$${k + 1}`));
    const r = libro.Sheets.Resumen;
    const filaTotales = String(FILAS_RESUMEN.totales + 1);
    const celdas = Object.keys(r).filter((a) => !a.startsWith("!") && a.replace(/^[A-Z]+/, "") === filaTotales);
    expect(r[`A${filaTotales}`].v).toBe("Total de las filas visibles");
    for (const a of celdas.filter((x) => x !== `A${filaTotales}`)) expect(r[a].f, a).toMatch(/^SUBTOTAL\(9,/);
    expect(celdas.some((a) => /^[B-H]\d+$/.test(a))).toBe(false);
  });
});

describe("X-6 · 08l2 (R43): cambiar FinVerano, ObjetivoFuera o el código T en el libro da lo mismo que la pantalla", () => {
  it("FinVerano = 3 da F-T7 (3,660 u en 4 llegadas)", () => {
    const { libro, n, calc, fT } = libroTemp(CASOS_TEMP[0]);
    const ev = new Evaluador(libro);
    ev.escribir("Resumen", `B${FILAS_RESUMEN.finVerano + 1}`, 3);
    const esperado = calc(fT, "verano", { fin_verano: 3 });
    expect(esperado.total_sugerido).toBe(3660);
    expect(serieEvaluada(ev, bloquesFlujo(libro)[0].get("Sugerida") as number, n)).toEqual(esperado.sugerida);
  });

  it("ObjetivoFuera = 2 da F-T8 (3,960 u en 7 llegadas)", () => {
    const { libro, n, calc, fT } = libroTemp(CASOS_TEMP[0]);
    const ev = new Evaluador(libro);
    ev.escribir("Resumen", `B${FILAS_RESUMEN.objetivoFuera + 1}`, 2);
    const esperado = calc(fT, "verano", { objetivo_fuera: 2 });
    expect(esperado.n_llegadas).toBe(7);
    expect(serieEvaluada(ev, bloquesFlujo(libro)[0].get("Sugerida") as number, n)).toEqual(esperado.sugerida);
  });

  it("T = 0 en el bloque de verano: se calcula como de todo el año (5,310 u)", () => {
    const { libro, n, calc, fT } = libroTemp(CASOS_TEMP[0]);
    const ev = new Evaluador(libro);
    const b = bloquesFlujo(libro)[0];
    ev.escribir("Flujo", dir(b.get(ROTULOS_FLUJO.temporada) as number, 2), 0);
    const esperado = calc(fT, undefined);
    expect(esperado.total_sugerido).toBe(5310);
    expect(serieEvaluada(ev, b.get("Sugerida") as number, n)).toEqual(esperado.sugerida);
    expect(serieEvaluada(ev, b.get("Estado") as number, n).every((x) => x === "")).toBe(true);
  });

  it("T = 1 en el bloque de todo el año: pasa a verano", () => {
    const { libro, n, calc, fTodo } = libroTemp(CASOS_TEMP[0]);
    const ev = new Evaluador(libro);
    const b = bloquesFlujo(libro)[1];
    ev.escribir("Flujo", dir(b.get(ROTULOS_FLUJO.temporada) as number, 2), 1);
    expect(serieEvaluada(ev, b.get("Sugerida") as number, n)).toEqual(calc(fTodo, "verano").sugerida);
  });
});

describe("X-7 · 08l2 (R39 y R43): con AgotarOn = 0 el libro es el de la 08l", () => {
  for (const c of CASOS_TEMP.slice(0, 4)) {
    it(c.nombre, () => {
      const { libro, gmlams, n, calc } = libroTemp(c);
      const ev = new Evaluador(libro);
      ev.escribir("Resumen", `B${FILAS_RESUMEN.agotar + 1}`, 0);
      const sinTemporada = gmlams.map((g) => ({ ...g, resultado: calc(g.fila, undefined) }));
      cuadra(libro, sinTemporada, n, [false, false], ev, false);
    });
  }

  it("un libro armado con «Agotar» apagado trae AgotarOn = 0 y el código T de la línea (para encenderlo en el libro)", () => {
    const c = { ...CASOS_TEMP[0], temp: { agotar: false } };
    const { libro, gmlams, n } = libroTemp(c);
    expect(libro.Sheets.Resumen[`B${FILAS_RESUMEN.agotar + 1}`].v).toBe(0);
    cuadra(libro, gmlams, n, [false, false]);
    const ev = new Evaluador(libro);
    ev.escribir("Resumen", `B${FILAS_RESUMEN.agotar + 1}`, 1);
    expect(serieEvaluada(ev, bloquesFlujo(libro)[0].get("Sugerida") as number, n)).toEqual([450, 0, 0, 0, 210, 0, 0, 0, 0, 3300, 0, 0]);
  });
});
