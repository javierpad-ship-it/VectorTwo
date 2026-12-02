import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { ESTADOS_LECTURA_FLUJO, leerRegistrosCompras } from "@/lib/flujo/consultas";
import { ingresosPorFila } from "@/lib/flujo/ingresos";
import { ESTADOS_QUE_CUENTAN } from "@/lib/compras/tipos";
import {
  avisoInfantil,
  cobertura,
  esGeneroInfantilSinSubgenero,
  esRecepcionPuente,
  estadoLogistico,
  llegadasDe,
  mesesPuente,
  puenteSinVentaDe,
  rangoPuente,
  stockHoy,
  stockLamina,
  ventaDeMeses,
  type CandidataLlegada,
  type EntradaStockLamina,
} from "@/lib/mesa/stock";
import { notaPuente, stockDeLamina, type ContextoStock } from "@/lib/mesa/servicio-stock";
import { AGR_M8, COMPRA, LINEA, MARCA_M8, NODO_M8, registrosC12, registrosC20Lote, type RegistrosCompra } from "./compras.fixture";
import { RESOLVER } from "./flujo.soporte";

/** Ficha 07j §5.6 (decisión 188) · R18, R19 y R20: stock hoy, llegadas, cobertura, estado logístico y los parámetros `estados` (B4). Cifras inventadas. */

const G1 = "g1";
const G5 = "g5";
const ALFA = "am-alfa";
const BETA = "am-beta";

const cand = (p: Partial<CandidataLlegada>): CandidataLlegada => ({
  gml_id: G1,
  agrupacion_marca_id: ALFA,
  periodo: "2026-12",
  vencida: false,
  pendiente: 100,
  compra_numero: "C-000001",
  numero_oc: null,
  embarque: null,
  marca: "ALFA",
  gml: "Polos",
  estado: "por_embarcar",
  ...p,
});

const entrada = (p: Partial<EntradaStockLamina>): EntradaStockLamina => ({
  anio: 2026,
  kPrima: "2026-09",
  hoy: "2026-12-02",
  gmlIds: new Set([G1]),
  agrupaciones: [ALFA, BETA],
  stock: [],
  recepciones: [],
  ventaPuente: [],
  candidatas: [],
  unidadesSiguiente: new Map(),
  avisoInfantil: false,
  ...p,
});

describe("meses puente (§5.6)", () => {
  it("k'+1 … mes(hoy)−1; vacío si k' es el mes anterior al de hoy", () => {
    expect(mesesPuente("2026-09", "2026-12-02")).toEqual(["2026-10", "2026-11"]);
    expect(mesesPuente("2026-11", "2026-12-02")).toEqual([]);
    expect(mesesPuente("2026-12", "2026-12-15")).toEqual([]);
  });
  it("cruza de año", () => {
    expect(mesesPuente("2026-11", "2027-02-10")).toEqual(["2026-12", "2027-01"]);
  });
  it("el rango para mesa_vector2 lleva los meses de Y; los de Y+1 van aparte (misma proyección) y los demás quedan sin venta", () => {
    expect(rangoPuente(["2026-12", "2027-01"], 2026)).toEqual({ rango: { desde: "2026-12-01", hasta: "2026-12-01" }, dentro: ["2026-12"], siguiente: ["2027-01"], fuera: [] });
    expect(rangoPuente(["2027-01", "2027-02"], 2025)).toEqual({ rango: null, dentro: [], siguiente: [], fuera: ["2027-01", "2027-02"] });
    expect(rangoPuente([], 2026)).toEqual({ rango: null, dentro: [], siguiente: [], fuera: [] });
  });
  it("hallazgo QA: k' = diciembre y hoy en febrero → enero de Y+1 se descuenta con las filas de Y+1 de la misma proyección", () => {
    const pu = rangoPuente(mesesPuente("2026-12", "2027-02-05"), 2026);
    expect(pu).toEqual({ rango: null, dentro: [], siguiente: ["2027-01"], fuera: [] });
    expect(puenteSinVentaDe(pu, true)).toEqual([]);
    expect(puenteSinVentaDe(pu, false)).toEqual(["2027-01"]);
    const filas = [
      { gml_id: G1, agrupacion_marca_id: ALFA, meses: [70, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { gml_id: G1, agrupacion_marca_id: ALFA, meses: [30, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { gml_id: G1, agrupacion_marca_id: BETA, meses: [0, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      { gml_id: G1, agrupacion_marca_id: BETA, meses: null },
    ];
    expect(ventaDeMeses(filas, pu.siguiente)).toEqual([{ gml_id: G1, agrupacion_marca_id: ALFA, unidades: 100 }]);
    expect(ventaDeMeses(filas, ["2027-01", "2027-02"])).toEqual([
      { gml_id: G1, agrupacion_marca_id: ALFA, unidades: 115 },
      { gml_id: G1, agrupacion_marca_id: BETA, unidades: 9 },
    ]);
  });
  it("la nota distingue «sin proyección» de «mes que la proyección no trae»", () => {
    expect(notaPuente([], false, 2026)).toBeNull();
    expect(notaPuente(["2027-01"], false, 2026)).toBe("No se descuenta la venta proyectada de enero de 2027: no hay proyección en trabajo del año que la traiga.");
    expect(notaPuente(["2027-01"], true, 2025)).toBe("La venta proyectada de enero de 2027 aún no se descuenta: la proyección de 2025 no trae esos meses.");
  });
});

describe("R19 · stock hoy", () => {
  it("stockHoy ≥ 0 (stock negativo por el puente → 0)", () => {
    expect(stockHoy({ stockKPrima: 100, recepcionesPuente: 20, ventaPuente: 500 })).toBe(0);
    expect(stockHoy({ stockKPrima: 100, recepcionesPuente: 20, ventaPuente: 30 })).toBe(90);
  });
  it("las recepciones de k' o antes no se suman (ya están en el stock publicado); las del mes en curso sí", () => {
    expect(esRecepcionPuente("2026-09", "2026-09", "2026-12-02")).toBe(false);
    expect(esRecepcionPuente("2026-10", "2026-09", "2026-12-02")).toBe(true);
    expect(esRecepcionPuente("2026-12", "2026-09", "2026-12-02")).toBe(true);
    const r = stockLamina(
      entrada({
        stock: [{ gml_id: G1, agrupacion_marca_id: ALFA, unidades: 1000 }],
        recepciones: [
          { gml_id: G1, agrupacion_marca_id: ALFA, unidades: 300, periodo: "2026-08" },
          { gml_id: G1, agrupacion_marca_id: ALFA, unidades: 40, periodo: "2026-10" },
          { gml_id: G1, agrupacion_marca_id: ALFA, unidades: 10, periodo: "2026-12" },
        ],
        ventaPuente: [{ gml_id: G1, agrupacion_marca_id: ALFA, unidades: 200 }],
      })
    );
    expect(r.porAgrupacion.get(ALFA)?.stock_hoy).toBe(1000 + 40 + 10 - 200);
  });
  it("con los meses puente publicados la venta del puente es 0: el stock es el publicado más lo recibido después", () => {
    const r = stockLamina(entrada({ kPrima: "2026-11", stock: [{ gml_id: G1, agrupacion_marca_id: ALFA, unidades: 500 }], ventaPuente: [] }));
    expect(r.porAgrupacion.get(ALFA)?.stock_hoy).toBe(500);
  });
  it("el piso en 0 va por GML × agrupación (un GML negativo no resta a otro) y solo cuentan los GML de la lámina", () => {
    const r = stockLamina(
      entrada({
        gmlIds: new Set([G1, G5]),
        stock: [
          { gml_id: G1, agrupacion_marca_id: ALFA, unidades: 100 },
          { gml_id: G5, agrupacion_marca_id: ALFA, unidades: 50 },
          { gml_id: "otro", agrupacion_marca_id: ALFA, unidades: 9999 },
        ],
        ventaPuente: [{ gml_id: G5, agrupacion_marca_id: ALFA, unidades: 80 }],
      })
    );
    expect(r.porAgrupacion.get(ALFA)?.stock_hoy).toBe(100);
    expect(r.total.stock_hoy).toBe(100);
  });
  it("todas las agrupaciones activas aparecen (en 0); las inactivas van a la nota", () => {
    const r = stockLamina(entrada({ stock: [{ gml_id: G1, agrupacion_marca_id: "am-vieja", unidades: 7 }], candidatas: [cand({ agrupacion_marca_id: "am-vieja", pendiente: 3 })] }));
    expect([...r.porAgrupacion.keys()]).toEqual([ALFA, BETA]);
    expect(r.porAgrupacion.get(BETA)).toMatchObject({ stock_hoy: 0, llegadas_dic: 0, llegadas_siguiente: 0, cobertura: null });
    expect(r.fuera_de_tabla).toEqual({ stock_hoy: 7, llegadas: 3 });
  });
});

describe("R18 · llegadas y ventana flotante", () => {
  it("a dic incluye las vencidas («por ingresar»); después, el resto; totales = Σ del detalle", () => {
    const ll = llegadasDe(
      [
        cand({ periodo: "2026-08", vencida: true, pendiente: 30 }),
        cand({ periodo: "2026-12", pendiente: 100, compra_numero: "C-000002" }),
        cand({ periodo: "2027-01", pendiente: 70, compra_numero: "C-000003" }),
        cand({ periodo: "2027-03", pendiente: 0 }),
      ],
      2026
    );
    expect(ll.dic.map((l) => [l.periodo, l.por_ingresar, l.unidades])).toEqual([
      ["2026-08", true, 30],
      ["2026-12", false, 100],
    ]);
    expect(ll.siguiente.map((l) => l.unidades)).toEqual([70]);
    expect(ll.totalDic).toBe(ll.dic.reduce((s, l) => s + l.unidades, 0));
    expect(ll.totalSiguiente).toBe(70);
  });
  it("las partes de un lote que se ven iguales se juntan en una línea", () => {
    const ll = llegadasDe([cand({ pendiente: 40 }), cand({ pendiente: 60 })], 2026);
    expect(ll.dic).toHaveLength(1);
    expect(ll.dic[0].unidades).toBe(100);
  });
  it("la celda y la ventana salen de la misma lista en cada agrupación y en el total", () => {
    const r = stockLamina(
      entrada({
        candidatas: [cand({ pendiente: 10 }), cand({ agrupacion_marca_id: BETA, pendiente: 25, periodo: "2027-02" }), cand({ pendiente: 5, periodo: "2028-01" })],
      })
    );
    let dic = 0;
    let sig = 0;
    for (const a of r.porAgrupacion.values()) {
      expect(a.llegadas_dic).toBe(a.detalle?.dic.reduce((s, l) => s + l.unidades, 0));
      expect(a.llegadas_siguiente).toBe(a.detalle?.siguiente.reduce((s, l) => s + l.unidades, 0));
      dic += a.llegadas_dic ?? 0;
      sig += a.llegadas_siguiente ?? 0;
    }
    expect(r.total).toMatchObject({ llegadas_dic: dic, llegadas_siguiente: sig });
    expect([dic, sig]).toEqual([10, 30]);
  });
});

describe("cobertura", () => {
  it("(stock + llegadas) ÷ (u del año siguiente ÷ 12), un decimal; ∞ con 0 u y algo; — si todo es 0", () => {
    expect(cobertura(100, 50, 1200)).toBe(1.5);
    expect(cobertura(10, 0, 0)).toBe("inf");
    expect(cobertura(0, 0, 0)).toBeNull();
    expect(cobertura(0, 0, 1200)).toBe(0);
  });
});

describe("estado logístico (08b-1b)", () => {
  const emb = (hito_confirmado: "zarpe" | "arribo" | "ingreso_cd" | "inicio_operativo" | null, recibido = false) => ({ hito_confirmado, recibido });
  it("borrador → estimado; sin embarque → por embarcar; zarpe → tránsito; arribo → aduana; CD → almacén sin ingresar", () => {
    expect(estadoLogistico({ estadoCompra: "borrador", embarques: [emb("arribo")], sinAsignar: false })).toBe("estimado");
    expect(estadoLogistico({ estadoCompra: "confirmada", embarques: [], sinAsignar: true })).toBe("por_embarcar");
    expect(estadoLogistico({ estadoCompra: "confirmada", embarques: [emb(null)], sinAsignar: false })).toBe("por_embarcar");
    expect(estadoLogistico({ estadoCompra: "confirmada", embarques: [emb("zarpe")], sinAsignar: false })).toBe("transito");
    expect(estadoLogistico({ estadoCompra: "confirmada", embarques: [emb("arribo")], sinAsignar: false })).toBe("aduana");
    expect(estadoLogistico({ estadoCompra: "recibida", embarques: [emb("ingreso_cd")], sinAsignar: false })).toBe("almacen_sin_ingresar");
    expect(estadoLogistico({ estadoCompra: "confirmada", embarques: [emb(null, true)], sinAsignar: false })).toBe("almacen_sin_ingresar");
  });
  it("con varios embarques manda el menos avanzado; unidades sin asignar → por embarcar", () => {
    expect(estadoLogistico({ estadoCompra: "confirmada", embarques: [emb("ingreso_cd"), emb("zarpe")], sinAsignar: false })).toBe("transito");
    expect(estadoLogistico({ estadoCompra: "confirmada", embarques: [emb("ingreso_cd")], sinAsignar: true })).toBe("por_embarcar");
  });
});

describe("aviso infantil (§5.6, spec §6.2)", () => {
  it("solo en láminas infantiles sin llegadas propias y con pendientes infantiles sin subgénero; entonces las llegadas van nulas, no en 0", () => {
    expect(avisoInfantil({ esInfantil: true, candidatasDeLaLamina: 0, pendientesInfantilSinSubgenero: 50 })).toBe(true);
    expect(avisoInfantil({ esInfantil: true, candidatasDeLaLamina: 2, pendientesInfantilSinSubgenero: 50 })).toBe(false);
    expect(avisoInfantil({ esInfantil: false, candidatasDeLaLamina: 0, pendientesInfantilSinSubgenero: 50 })).toBe(false);
    const r = stockLamina(entrada({ avisoInfantil: true, stock: [{ gml_id: G1, agrupacion_marca_id: ALFA, unidades: 5 }] }));
    expect(r.porAgrupacion.get(ALFA)).toEqual({ stock_hoy: 5, llegadas_dic: null, llegadas_siguiente: null, cobertura: null, detalle: null });
    expect(r.total.llegadas_dic).toBeNull();
  });
  it("supuesto de Q4: género que empieza por INFANT o KIDS, no los subgéneros", () => {
    expect(esGeneroInfantilSinSubgenero("INFANTIL")).toBe(true);
    expect(esGeneroInfantilSinSubgenero("NINOS")).toBe(false);
    expect(esGeneroInfantilSinSubgenero(null)).toBe(false);
  });
});

describe("stockDeLamina (cabecera y notas)", () => {
  const contexto: ContextoStock = {
    kPrima: "2026-10",
    hoy: "2026-12-02",
    puente: ["2026-11"],
    stockPorGml: new Map([[G1, [{ gml_id: G1, agrupacion_marca_id: ALFA, unidades: 240 }]]]),
    recepcionesPorGml: new Map(),
    candidatasPorGml: new Map([[G1, [cand({ pendiente: 120 })]]]),
    sinReparto: { lineas: 1, unidades: 300 },
    sinClave: { lineas: 0, unidades: 0, stock: 0 },
    pendientesInfantilSinSubgenero: 0,
  };
  it("rótulo honesto del mes en curso, totales y nota de lotes sin reparto", () => {
    const r = stockDeLamina({ contexto, anio: 2026, gmlIds: [G1], agrupaciones: [ALFA], unidadesSiguiente: new Map([[ALFA, 1200]]), ventaPuente: [{ gml_id: G1, agrupacion_marca_id: ALFA, unidades: 40 }], puenteSinVenta: [], hayProyeccion: true, esInfantil: false });
    expect(r?.cabecera.rotulo).toBe("Stock hoy (est.): incluye lo recibido en diciembre de 2026; no descuenta la venta de diciembre de 2026.");
    expect(r?.cabecera.total).toEqual({ stock_hoy: 200, llegadas_dic: 120, llegadas_siguiente: 0, cobertura: 3.2 });
    expect(r?.cabecera.notas).toContain("300 u de 1 lote sin reparto guardado (en todas las compras): no se reparten por agrupación y no están en estas llegadas.");
  });
  it("sin contexto (sin stock publicado) → null", () => {
    expect(stockDeLamina({ contexto: null, anio: 2026, gmlIds: [G1], agrupaciones: [ALFA], unidadesSiguiente: new Map(), ventaPuente: [], puenteSinVenta: [], hayProyeccion: true, esInfantil: false })).toBeNull();
  });
});

// ─── R20 y B4: los borradores atraviesan leerRegistrosCompras e ingresosPorFila con `estados` ───

/** Base falsa que RESPETA `.eq` e `.in` (si el parámetro `estados` no llega, los borradores no se leen y la prueba falla). */
function baseCompras(r: RegistrosCompra) {
  const tablas: Record<string, Record<string, unknown>[]> = {
    compras: r.compras.map((c) => ({ id: c.id, numero: c.numero, proveedor_id: c.proveedor_id, origen: c.origen, estado: c.estado, fecha_compra: c.fecha_compra, moneda: c.moneda, cancelada_at: c.cancelada_at, revision: c.revision })),
    proveedores: [...new Map(r.compras.map((c) => [c.proveedor_id, { id: c.proveedor_id, nombre: c.proveedor_nombre }])).values()],
    compra_lineas: r.lineas.map((l) => ({ ...l, alcance: l.alcance })),
    compra_linea_entregas: r.entregas.map((e) => ({ ...e, periodo: `${e.periodo}-01` })),
    compra_linea_repartos: r.repartos.map((x, i) => ({ id: `rep${i}`, ...x })),
    compra_linea_recepciones: r.recepciones.map((x) => ({ ...x, recibida_periodo: `${x.recibida_periodo}-01` })),
  };
  const db = {
    from(tabla: string) {
      let filas = [...(tablas[tabla] ?? [])];
      const cadena = {
        select: () => cadena,
        eq(col: string, v: unknown) {
          filas = filas.filter((f) => f[col] === v);
          return cadena;
        },
        in(col: string, vs: unknown[]) {
          filas = filas.filter((f) => vs.includes(f[col]));
          return cadena;
        },
        order: () => cadena,
        range: (d: number, h: number) => Promise.resolve({ data: filas.slice(d, h + 1), error: null }),
      };
      return cadena;
    },
  };
  return db as unknown as SupabaseClient<Database>;
}

const MESA = ["borrador", "confirmada", "recibida"] as const;

describe("B4 · parámetro estados", () => {
  it("leerRegistrosCompras sin opciones lee lo de siempre (confirmada y recibida); con estados, también los borradores", async () => {
    expect(ESTADOS_LECTURA_FLUJO).toEqual(ESTADOS_QUE_CUENTAN);
    const db = baseCompras(registrosC12({ estado: "borrador" }));
    expect((await leerRegistrosCompras(db)).data?.compras).toHaveLength(0);
    const con = await leerRegistrosCompras(db, { estados: MESA });
    expect(con.data?.compras.map((c) => c.estado)).toEqual(["borrador"]);
    expect(con.data?.lineas).toHaveLength(1);
    expect(con.data?.entregas.map((e) => e.periodo)).toEqual(["2026-11"]);
  });
  it("ingresosPorFila sin estados = con ESTADOS_QUE_CUENTAN (el flujo de M8 no cambia); con borrador, el borrador cuenta", () => {
    const r = registrosC12({ estado: "borrador", entregas: [["2026-11", 300], ["2026-12", 200]] });
    const base = { ...r, kPrima: "2026-09", hasta: "2027-12", resolver: RESOLVER };
    const sin = ingresosPorFila(base);
    const defecto = ingresosPorFila({ ...base, estados: ESTADOS_QUE_CUENTAN });
    expect([...sin.filas.keys()]).toEqual([...defecto.filas.keys()]);
    expect(sin.filas.size).toBe(0);
    const con = ingresosPorFila({ ...base, estados: MESA });
    const f = [...con.filas.values()][0];
    expect(f.candidatas.map((c) => [c.periodo, c.pendiente, c.estado])).toEqual([
      ["2026-11", 300, "borrador"],
      ["2026-12", 200, "borrador"],
    ]);
  });
  it("una confirmada da lo mismo con y sin el parámetro por defecto", () => {
    const r = registrosC12({ entregas: [["2026-11", 300], ["2027-02", 200]], recepciones: [["2026-10", 50]] });
    const base = { ...r, kPrima: "2026-09", hasta: "2027-12", resolver: RESOLVER };
    const a = ingresosPorFila(base);
    const b = ingresosPorFila({ ...base, estados: ["confirmada", "recibida"] });
    expect(JSON.stringify([...a.filas.values()].map((f) => [f.clave, [...f.por_mes], f.candidatas]))).toBe(JSON.stringify([...b.filas.values()].map((f) => [f.clave, [...f.por_mes], f.candidatas])));
  });
});

describe("R20 · llegadas de punta a punta (base falsa → leerRegistrosCompras → ingresosPorFila → llegadasDe)", () => {
  /** Une dos juegos de registros (otra compra, otra línea). */
  const unir = (a: RegistrosCompra, b: RegistrosCompra): RegistrosCompra => ({
    compras: [...a.compras, ...b.compras],
    lineas: [...a.lineas, ...b.lineas],
    entregas: [...a.entregas, ...b.entregas],
    repartos: [...a.repartos, ...b.repartos],
    recepciones: [...a.recepciones, ...b.recepciones],
  });

  it("a dic + después = Σ pendientes de borrador, confirmada y recibida de los GML de la lámina; vencidas en a dic; lote en borrador sin reparto → sin_reparto", async () => {
    // C-000012 en borrador: vencida en ago (≤ k') 100, dic 150 y feb del año siguiente 250 (100 ya recibidas en oct se descuentan FIFO de ago).
    const especifica = registrosC12({ estado: "borrador", entregas: [["2026-08", 200], ["2026-12", 150], ["2027-02", 250]], recepciones: [["2026-10", 100]] });
    // C-000020: lote BETA en borrador SIN reparto guardado.
    const lote = registrosC20Lote();
    const loteSinReparto: RegistrosCompra = { ...lote, compras: lote.compras.map((c) => ({ ...c, estado: "borrador" })), repartos: [] };
    const db = baseCompras(unir(especifica, loteSinReparto));
    const reg = await leerRegistrosCompras(db, { estados: MESA });
    expect(reg.data).not.toBeNull();
    const ing = ingresosPorFila({ ...reg.data!, kPrima: "2026-09", hasta: "9999-12", resolver: RESOLVER, estados: MESA });
    expect(ing.sin_reparto).toEqual([LINEA.c20]);

    const candidatas: CandidataLlegada[] = [...ing.filas.values()]
      .filter((f) => f.gml_id === NODO_M8.urbano)
      .flatMap((f) => f.candidatas.map((c) => cand({ gml_id: f.gml_id, agrupacion_marca_id: f.agrupacion_marca_id, periodo: c.periodo, vencida: c.vencida, pendiente: c.pendiente, compra_numero: c.compra_numero, estado: "estimado" })));
    const ll = llegadasDe(candidatas, 2026);
    expect(ll.totalDic).toBe(100 + 150);
    expect(ll.totalSiguiente).toBe(250);
    expect(ll.dic[0]).toMatchObject({ periodo: "2026-08", por_ingresar: true, unidades: 100 });
    // Ninguna unidad a la vez en stock (las 100 recibidas) y en llegadas (R19): pendiente total = 600 − 100.
    expect(ll.totalDic + ll.totalSiguiente).toBe(600 - 100);

    // Sin el parámetro, la misma base no trae los borradores (B4): la prueba falla si `estados` no llega a la consulta.
    const sinParametro = await leerRegistrosCompras(db);
    expect(sinParametro.data?.compras).toHaveLength(0);
    expect(COMPRA.c12).toBe(especifica.compras[0].id);
    expect(MARCA_M8.alfa).toBe(especifica.lineas[0].marca_id);
    expect(AGR_M8.reconocido).toBeTruthy();
  });
});
