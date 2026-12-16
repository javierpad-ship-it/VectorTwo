import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PanelFlujo, type PanelFlujoProps, type ParametrosPanelFlujo } from "@/app/(app)/compras/necesidades/panel-flujo";
import { GraficoFlujo } from "@/app/(app)/compras/necesidades/grafico-flujo";
import {
  celdaImiPanel,
  columnaDeLlegada,
  columnasPanel,
  detallePorMes,
  escalaRedondaFlujo,
  geometriaFlujo,
  imiDosDecimales,
  leerAjuste,
  notaDeCalculo,
  resumenGraficoFlujo,
  textoEmbarquePaquete,
  textoOtrasLineas,
  textoVentaAnio,
  tramosDe,
  urlLlegadasGmlam,
} from "@/lib/necesidades/vista-panel";
import { CLASE_BANDA_NECESIDAD, sinDecidirEn } from "@/lib/necesidades/vista";
import { llegadasQuerySchema } from "@/lib/flujo/esquemas";
import { calcularNecesidad } from "@/lib/necesidades/calculo";
import { F_A, F_C, F_D, F_L, parametrosCalc } from "./fixtures/necesidades";
import { calcularFilaE2, CATALOGO_E2, EXTRA_E2, filaE2, llegadaE2, MESES_E2 } from "./fixtures/necesidades-e2";

/**
 * Ficha 08l, §4.6: panel del flujo de una GMLam. Vista pura (`vista-panel.ts`: columnas, nota de cálculo, detalle de llegadas, ajustes,
 * geometría del gráfico) y el panel pintado en el servidor, con los roles que cambian lo que se ve.
 */

const N = MESES_E2.length;

describe("columnas del panel", () => {
  it("de k′+1 a hasta + 3, con los tramos «antes de la ventana», la ventana y «después»", () => {
    const cols = columnasPanel(MESES_E2, EXTRA_E2, { iDesde: 2, iHasta: 4 });
    expect(cols.map((c) => c.j)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(cols.map((c) => c.tramo)).toEqual(["antes", "antes", "ventana", "ventana", "ventana", "despues", "despues", "despues"]);
    expect(cols.every((c) => !c.extra)).toBe(true);
    expect(tramosDe(cols)).toEqual([
      { tramo: "antes", desde: 0, span: 2 },
      { tramo: "ventana", desde: 2, span: 3 },
      { tramo: "despues", desde: 5, span: 3 },
    ]);
  });

  it("si hasta + 3 pasa de H, siguen los meses extra (solo venta)", () => {
    const cols = columnasPanel(MESES_E2, EXTRA_E2, { iDesde: 0, iHasta: N - 1 });
    expect(cols).toHaveLength(N + 3);
    expect(cols.slice(N).map((c) => [c.mes, c.extra, c.tramo])).toEqual([
      ["2027-10", true, "despues"],
      ["2027-11", true, "despues"],
      ["2027-12", true, "despues"],
    ]);
  });
});

describe("nota de cálculo", () => {
  it("una línea por mes que repone, con el IMI base a dos decimales (F-A)", () => {
    const r = calcularNecesidad(F_A, parametrosCalc(N));
    const nota = notaDeCalculo(r, MESES_E2, { objetivo: 6, reposicion: 3, iDesde: 0, iPrimer: 0 });
    expect(nota[0]).toBe("Ene-27: IMI 2.00 < 3.0 → se sugieren 1,200 u para volver a 6.0");
    expect(nota).toHaveLength(3);
  });

  it("los meses en quiebre sin solución dicen el primer mes en que se puede sugerir (F-C)", () => {
    const p = parametrosCalc(N, { iPrimer: 2 });
    const r = calcularNecesidad(F_C, p);
    const nota = notaDeCalculo(r, MESES_E2, p);
    expect(nota[0]).toBe("Ene-27: IMI 2.00 < 3.0, antes del primer mes en que se puede sugerir (mar-27): quiebre sin solución");
    expect(nota[1]).toBe("Feb-27: IMI 1.00 < 3.0, antes del primer mes en que se puede sugerir (mar-27): quiebre sin solución");
    expect(nota[2]).toMatch(/^Mar-27: IMI 0.00 < 3.0 → se sugieren 600 u para volver a 6.0$/);
  });

  it("la venta del mes sin cubrir (F-L, punto ciego de R11)", () => {
    const r = calcularNecesidad(F_L, parametrosCalc(N));
    expect(notaDeCalculo(r, MESES_E2, { objetivo: 6, reposicion: 3, iDesde: 0, iPrimer: 0 })[0]).toMatch(/^Ene-27: venta del mes sin cubrir/);
  });

  it("IMI a dos decimales: «sin venta» y «—» sin venta", () => {
    expect(imiDosDecimales(2.935)).toBe("2.94");
    expect(imiDosDecimales("inf")).toBe("sin venta");
    expect(imiDosDecimales(null)).toBe("—");
  });
});

describe("celda de IMI y bandas", () => {
  const p = { objetivo: 6, reposicion: 3 };
  it("repone: «base → cierre», con la lectura completa; el exceso «sin venta» va en azul con ▲", () => {
    const r = calcularNecesidad(F_A, parametrosCalc(N));
    const c0 = celdaImiPanel(r, 0, p, false);
    expect(c0.texto).toBe("2.0 → 6.0");
    expect(c0.banda).toBe("sano");
    expect(c0.lectura).toBe("IMI base 2.0, llegan 1,200 u, cierra en 6.0, Sano");
    const d = celdaImiPanel(calcularNecesidad(F_D, parametrosCalc(N)), 0, p, false);
    expect(d).toMatchObject({ texto: "sin venta", banda: "exceso", glifo: "▲" });
    expect(CLASE_BANDA_NECESIDAD.exceso).toContain("exceso-azul");
    expect(CLASE_BANDA_NECESIDAD.exceso).not.toMatch(/marca|mes-4/);
  });

  it("bajo la reposición se llama así (no «Quiebre») y el quiebre sin solución se suma a la lectura", () => {
    const pp = parametrosCalc(N, { iPrimer: 2 });
    const r = calcularNecesidad(F_C, pp);
    const c = celdaImiPanel(r, 0, p, false);
    expect(c).toMatchObject({ banda: "quiebre", glifo: "▼▼" });
    expect(c.lectura).toBe("IMI 2.0, Bajo el punto de reposición, quiebre sin solución");
  });

  it("«sin decidir» (R17): sin banda, cuando la venta a 3 meses es 0 por registros pendientes", () => {
    expect(sinDecidirEn({ sin_decidir: [5, 6, 7] }, { venta3: [0, 0, 0, 0] }, 3)).toBe(true);
    expect(sinDecidirEn({ sin_decidir: [5, 6, 7] }, { venta3: [0, 0, 0, 10] }, 3)).toBe(false);
    expect(sinDecidirEn({ sin_decidir: [5] }, { venta3: [0, 0] }, 1)).toBe(false);
    expect(celdaImiPanel(calcularNecesidad(F_D, parametrosCalc(N)), 0, p, true)).toMatchObject({ texto: "sin decidir", banda: null });
  });
});

describe("encabezado", () => {
  it("«Venta {año}: N u (decidida|propuesta)», con la aclaración de «Solo decididas»", () => {
    expect(textoVentaAnio({ estado: "decidida", venta_anio: 12000 }, 2027, "decidido_o_propuesto")).toBe("Venta 2027: 12,000 u (decidida)");
    expect(textoVentaAnio({ estado: "pendiente", venta_anio: 800 }, 2027, "solo_decididas")).toBe("Venta 2027: 800 u (propuesta) (la cuenta usa solo lo decidido)");
  });
});

describe("detalle de llegadas", () => {
  const f = filaE2(1, { ...F_A, llegadas: [0, 0, 300, 0, 0, 0, 0, 0, 0] }, { posibles: [0, 0, 0, 250, 0, 0, 0, 0, 0] });

  it("la consulta es la que probó el backend: grupo=linea:<gml_id> y la agrupación", () => {
    const url = urlLlegadasGmlam(f);
    const q = Object.fromEntries(new URL(url, "http://x").searchParams);
    expect(url.startsWith("/api/flujo/llegadas?")).toBe(true);
    expect(q).toEqual({ grupo: `linea:${f.gml_id}`, agrupacion_marca_id: f.agrupacion_marca_id });
    expect(llegadasQuerySchema.safeParse(q).success).toBe(true);
  });

  it("columna: el mes de la entrega, lo vencido en la primera; la recibida en su mes; canceladas y fuera del horizonte, nada", () => {
    expect(columnaDeLlegada(llegadaE2(f, { numero: "A", unidades: 1, llegada_esperada: "2027-03" }), MESES_E2)).toBe(2);
    expect(columnaDeLlegada(llegadaE2(f, { numero: "B", unidades: 1, llegada_esperada: "2026-10", vencida: true }), MESES_E2)).toBe(0);
    expect(columnaDeLlegada(llegadaE2(f, { numero: "C", unidades: 1, llegada_esperada: "2027-01", estado: "recibida", recibida: { periodo: "2027-02", cerrada: true, mes_sin_publicar: true } }), MESES_E2)).toBe(1);
    expect(columnaDeLlegada(llegadaE2(f, { numero: "D", unidades: 1, llegada_esperada: "2027-01", estado: "cancelada" }), MESES_E2)).toBeNull();
    expect(columnaDeLlegada(llegadaE2(f, { numero: "E", unidades: 1, llegada_esperada: "2028-01", fuera_horizonte: true }), MESES_E2)).toBeNull();
  });

  it("por mes, con OC y sin OC; lo que el detalle no explica sale como «de otras líneas» para quien no ve todas las filas", () => {
    const d = detallePorMes(
      [
        llegadaE2(f, { numero: "C-1", unidades: 120, llegada_esperada: "2027-03" }),
        llegadaE2(f, { numero: "C-2", unidades: 250, llegada_esperada: "2027-04", firme: false, estado: "propuesta" }),
        llegadaE2({ gml_id: "otro", agrupacion_marca_id: f.agrupacion_marca_id }, { numero: "X", unidades: 999, llegada_esperada: "2027-03" }),
      ],
      f,
      MESES_E2,
    );
    expect(d[2].conOc.map((l) => l.numero)).toEqual(["C-1"]);
    expect(d[2].otrasConOc).toBe(180);
    expect(d[3].sinOc.map((l) => l.numero)).toEqual(["C-2"]);
    expect(d[3].otrasSinOc).toBe(0);
    expect(textoOtrasLineas(180, 2)).toBe("180 u de otras líneas");
    expect(textoOtrasLineas(180, 0)).toBe("180 u sin detalle");
  });

  it("embarque / paquete", () => {
    expect(textoEmbarquePaquete({ embarque: { id: "e", codigo: "E-12", estado: "x" }, paquete: { id: "p", codigo: "P-3" } })).toBe("Embarque E-12 / paquete P-3");
    expect(textoEmbarquePaquete({ embarque: null, paquete: null })).toBe("—");
  });
});

describe("ajuste manual", () => {
  it("enteros con signo (y comas de miles); vacío es 0; decimales y textos dan error", () => {
    expect(leerAjuste("")).toEqual({ valor: 0 });
    expect(leerAjuste("-")).toEqual({ valor: 0 });
    expect(leerAjuste("-1,200")).toEqual({ valor: -1200 });
    expect(leerAjuste(" 600 ")).toEqual({ valor: 600 });
    expect(leerAjuste("1.5")).toHaveProperty("error");
    expect(leerAjuste("abc")).toHaveProperty("error");
    expect(leerAjuste("1000000000")).toHaveProperty("error");
  });
});

describe("gráfico del flujo", () => {
  it("una barra por mes, un ▲ por mes con sugerida, la línea del IMI cortada donde no hay IMI numérico y la banda entre reposición y objetivo", () => {
    const r = calcularNecesidad(F_A, parametrosCalc(N));
    const g = geometriaFlujo(r, MESES_E2, { objetivo: 6, reposicion: 3 });
    expect(g.barras).toHaveLength(N);
    expect(g.sugeridas.map((s) => s.j)).toEqual([0, 4, 8]);
    expect(g.lineas).toHaveLength(1);
    expect(g.banda.alto).toBeGreaterThan(0);
    // Más stock, barra más alta.
    const mayor = r.stock_fin.indexOf(Math.max(...r.stock_fin));
    expect(g.barras.every((b) => b.alto <= g.barras[mayor].alto + 1e-9)).toBe(true);
    const d = geometriaFlujo(calcularNecesidad(F_D, parametrosCalc(N)), MESES_E2, { objetivo: 6, reposicion: 3 });
    expect(d.lineas).toHaveLength(0);
  });

  it("escala redonda y resumen accesible que empieza por el título", () => {
    expect(escalaRedondaFlujo(1800)).toEqual({ tope: 2000, paso: 500 });
    expect(escalaRedondaFlujo(0)).toEqual({ tope: 1, paso: 1 });
    const r = calcularNecesidad(F_A, parametrosCalc(N));
    expect(resumenGraficoFlujo("Stock final e IMI a 3 meses", r, MESES_E2)).toBe(
      "Stock final e IMI a 3 meses: 3 llegadas sugeridas (ene-27 1,200 u, may-27 1,200 u, set-27 1,200 u), en total 3,600 u. La tabla de arriba tiene las cifras de cada mes.",
    );
    const h = renderToStaticMarkup(createElement(GraficoFlujo, { resultado: r, meses: MESES_E2, objetivo: 6, reposicion: 3 }));
    expect(h).toMatch(/<svg role="img" aria-label="Stock final e IMI a 3 meses: 3 llegadas sugeridas/);
    expect(h.match(/>▲</g)).toHaveLength(3 + 1); // tres en el gráfico y uno en la leyenda
  });
});

// ─── El panel pintado ───

const P: ParametrosPanelFlujo = { objetivo: 6, reposicion: 3, iDesde: 1, iHasta: 5, iPrimer: 2, incluyeSinOc: true, base: "decidido_o_propuesto" };
const filaPanel = filaE2(7, { ...F_A, reposicion_ic: [0, 0, 12.5, 0, 0, 0, 0, 0, 0] }, {
  eqs: [0, 1],
  posibles: [0, 0, 0, 250, 0, 0, 0, 0, 0],
  decision: { 2027: { estado: "decidida", origen: "manual", por: "Ana Planner", fecha: "2026-12-02T15:00:00.000Z", venta_anio: 2800 } },
});

function props(op: Partial<PanelFlujoProps> = {}): PanelFlujoProps {
  const ajuste = op.ajuste;
  return {
    fila: filaPanel,
    catalogo: CATALOGO_E2,
    meses: MESES_E2,
    extra: EXTRA_E2,
    parametros: P,
    resultado: calcularFilaE2(filaPanel, P, P.incluyeSinOc, ajuste),
    onAjustar: () => {},
    onQuitarAjustes: () => {},
    rol: "planner",
    laminaId: "00000000-0000-4000-8000-0000000e9001",
    onCerrar: () => {},
    ...op,
  };
}
const pinta = (op: Partial<PanelFlujoProps> = {}) => renderToStaticMarkup(createElement(PanelFlujo, props(op)));

describe("el panel pintado", () => {
  it("es un Modal lateral con la GMLam de título y sus componentes", () => {
    const h = pinta();
    expect(h).toMatch(/<dialog [^>]*class="[^"]*lg:w-\[60%\]/);
    expect(h).toContain(">HOMBRE · URBANO · DENIM · RECONOCIDO</h2>");
    // Igual que la tabla: «Suma A y B» (sin la sigla interna).
    expect(h).toContain("Suma MANGA LARGA y -MANGA CORTA");
  });

  it("decisión con origen, autor y fecha; venta del año", () => {
    const h = pinta();
    expect(h).toMatch(/Decisión 2027:<\/span><span[^>]*>Decidida<\/span><span[^>]*>manual · Ana Planner · 02-dic-26<\/span>/);
    expect(h).toContain("Venta 2027: 2,800 u (decidida)");
  });

  it("tabla con «antes de la ventana», «después», las filas del flujo y la de intercompany solo si hay", () => {
    const h = pinta();
    expect(h).toContain('<th scope="colgroup" colSpan="1" class="px-2 py-1 text-center text-[11px] font-medium bg-neutro-suave text-tinta-suave">antes de la ventana</th>');
    expect(h).toMatch(/>después<\/th>/);
    for (const t of ["Stock inicial", "Llegadas registradas", "Reposición intercompany", "Llegada sugerida", "Ajuste manual", "Venta proyectada", "Stock final", "IMI a 3 meses"]) expect(h).toContain(t);
    expect(pinta({ fila: filaE2(8, F_A), resultado: calcularFilaE2(filaE2(8, F_A), P, true) })).not.toContain("Reposición intercompany");
    expect(h).toContain('aria-expanded="false"');
    expect(h).toMatch(/primer mes<\/span>/);
  });

  it("los campos de ajuste: uno por mes del Flujo, numéricos, en amarillo, con aria-label que empieza por el texto visible", () => {
    const h = pinta({ ajuste: [0, 600, 0, 0, 0, 0, 0, 0, 0] });
    const campos = h.match(/<input [^>]*aria-label="Ajuste manual, [^"]+"[^>]*>/g) ?? [];
    expect(campos).toHaveLength(columnasPanel(MESES_E2, EXTRA_E2, P).filter((c) => !c.extra).length);
    expect(campos.every((c) => c.includes('inputMode="numeric"') && c.includes("bg-aviso-suave!"))).toBe(true);
    expect(campos[1]).toContain('value="600"');
    expect(h).toContain(">con ajustes</span>");
    expect(h).toContain(">Quitar ajustes</button>");
    expect(pinta()).not.toContain("Quitar ajustes");
  });

  it("IMI con banda, glifo y lectura; «Quiebre» en los meses en quiebre sin solución", () => {
    const fc = filaE2(9, F_C);
    const pc = { ...P, iDesde: 0, iPrimer: 2 };
    const h = pinta({ fila: fc, parametros: pc, resultado: calcularFilaE2(fc, pc, true) });
    expect(h).toContain('<span class="sr-only select-none">IMI 2.0, Bajo el punto de reposición, quiebre sin solución</span>');
    expect(h.match(/>Quiebre<\/span>/g)).toHaveLength(2);
    expect(h).toContain("bg-quiebre-suave text-quiebre");
  });

  it("nota de cálculo, gráfico y pie", () => {
    const h = pinta();
    expect(h).toContain("Nota de cálculo");
    expect(h).toMatch(/<li>Feb-27: IMI [\d.]+ &lt; 3.0, antes del primer mes en que se puede sugerir \(mar-27\): quiebre sin solución<\/li>|<li>Mar-27: IMI/);
    expect(h).toContain('role="img"');
    expect(h).toContain("Huecos y el Flujo sugieren con otra regla (IMI 4 a 12 meses); esta cuenta usa reposición y objetivo a 3 meses.");
  });

  it("«Abrir en Flujo» uno por componente del GMLE; «Abrir lámina en Mesa» solo para quien ve la Mesa y con lámina", () => {
    const h = pinta();
    expect(h.match(/>Abrir en Flujo · [^<]+</g)).toEqual([">Abrir en Flujo · MANGA LARGA<", ">Abrir en Flujo · -MANGA CORTA<"]);
    expect(h).toContain(`href="/compras/flujo?gml=${filaPanel.gml_id}&amp;agr=${filaPanel.agrupacion_marca_id}&amp;eq=${CATALOGO_E2.equivalencias[0].id}"`);
    expect(h).toContain(`href="/planificacion/mesa?anio=2027&amp;lamina=00000000-0000-4000-8000-0000000e9001"`);
    expect(pinta({ rol: "comprador" })).not.toContain("Abrir lámina en Mesa");
    expect(pinta({ laminaId: null })).not.toContain("Abrir lámina en Mesa");
    const simple = filaE2(10, F_A);
    expect(pinta({ fila: simple, resultado: calcularFilaE2(simple, P, true) }).match(/>Abrir en Flujo</g)).toHaveLength(1);
  });

  it("al comprador no le llegan origen, autor ni fecha: el panel muestra solo el estado", () => {
    const sinAutor = { ...filaPanel, decision: { 2027: { estado: "pendiente" as const, venta_anio: 2800 } } };
    const h = pinta({ fila: sinAutor, rol: "comprador" });
    expect(h).toMatch(/Decisión 2027:<\/span><span[^>]*>Pendiente<\/span><\/p>/);
    expect(h).toContain("Venta 2027: 2,800 u (propuesta)");
  });

  it("con «Solo decididas», la venta de los meses con registros pendientes dice «sin decidir»", () => {
    const fd = { ...filaPanel, sin_decidir: [4, 5] };
    const h = pinta({ fila: fd, parametros: { ...P, base: "solo_decididas" } });
    expect(h.match(/<span class="text-tinta-suave">sin decidir<\/span>/g)).toHaveLength(2);
    expect(h).toContain("(la cuenta usa solo lo decidido)");
  });
});
