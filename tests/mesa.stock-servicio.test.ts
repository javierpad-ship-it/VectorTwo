import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { CompraRegistro, EntregaRegistro, LineaRegistro, RecepcionRegistro, RepartoRegistro } from "@/lib/compras/tipos";
import type { StockFlujoJson } from "@/lib/flujo/tipos";

/**
 * Ficha 07j §6.1 caso D, de punta a punta por `servicio-stock.ts` (hallazgo de QA de E1b): `leerContextoStock` con una base falsa que RESPETA
 * `.eq` e `.in` (así, si `estados` no llega a `leerRegistrosCompras`, el borrador C-0103 no se lee y la prueba falla) y `stockDeLamina` con la venta
 * del puente. Se simulan solo los bordes que no son de esta entrega: la configuración de marcas, el reparto del stock publicado (`stockPorFila`,
 * probado en M8), los números de OC y los embarques. Cifras inventadas.
 *
 * k' = octubre de 2026, hoy = 2-dic (puente = noviembre). G1 × Valor: stock de octubre 250 + 150 = 400; recepción de noviembre 50 (la de octubre,
 * 30, ya está en el stock); venta proyectada de noviembre 120 ⇒ stock hoy 330. Llegadas: C-0101 oct 100 (vencida, aduana), C-0102 dic 200
 * (tránsito), C-0103 BORRADOR feb-2027 300 (estimado), C-0104 mar-2027 150 − 50 canceladas (por embarcar) ⇒ a dic 300, después 400; 2027 = 560 u ⇒
 * cobertura 22,1. C-0105: lote en borrador sin reparto (40 u) ⇒ nota «40 u de 1 lote sin reparto». C-0106: lote confirmado con reparto en G2 (la
 * marca de la ventana sale de la fila del reparto). C-0107: línea infantil sin subgénero (70 u pendientes).
 */

const K = "2026-10";
const HOY = "2026-12-02";
const G1 = "10000000-0000-4000-8000-000000000001";
const G2 = "10000000-0000-4000-8000-000000000002";
const G3 = "10000000-0000-4000-8000-000000000003";
const VALOR = "20000000-0000-4000-8000-000000000001";
const M_UNO = "30000000-0000-4000-8000-000000000001";
const M_LOTE = "30000000-0000-4000-8000-000000000002";
/** Marca barrida dentro de la unidad de Marca Uno (cierre de E1b): la ventana debe mostrar «Marca Barrida», no la unidad. */
const M_BARRIDA = "30000000-0000-4000-8000-000000000003";
/** Marca sin agrupación resoluble (no está en `marcas` de la configuración). */
const M_SIN_AGR = "30000000-0000-4000-8000-000000000004";
const G4 = "10000000-0000-4000-8000-000000000004";
const CARGA = "40000000-0000-4000-8000-000000000001";
const EMB = { aduana: "50000000-0000-4000-8000-000000000001", transito: "50000000-0000-4000-8000-000000000002" };

const llamadas = vi.hoisted(() => ({ estadosOc: [] as string[][], stockCarga: [] as string[] }));

vi.mock("@/lib/flujo/consultas", async (original) => {
  const real = await original<typeof import("@/lib/flujo/consultas")>();
  return {
    ...real,
    leerConfiguracion: async () => ({
      data: {
        gml: {
          estado: {
            marcas: [
              { id: M_UNO, nombre: "Marca Uno" },
              { id: M_LOTE, nombre: "Marca Lote" },
              { id: M_BARRIDA, nombre: "Marca Barrida" },
              { id: M_SIN_AGR, nombre: "Marca Huérfana" },
            ],
          },
        },
        equivalencias: [],
        asignaciones: [],
        perfiles: new Map(),
      },
      error: null,
    }),
    leerStockFlujo: async (_d: unknown, cargaId: string) => {
      llamadas.stockCarga.push(cargaId);
      const json: StockFlujoJson = { carga_id: cargaId, periodo: `${K}-01`, publicada: true, equivalencias: [], marcas: [], filas: [], excluido: { stock: 0, unidades: 0 } };
      return { data: json, error: null };
    },
  };
});
vi.mock("@/lib/marcas/gml/flujo", () => ({
  construirConfigFlujo: () => ({
    unidadDe: new Map([
      [M_UNO, M_UNO],
      [M_LOTE, M_LOTE],
      [M_BARRIDA, M_UNO],
      [M_SIN_AGR, M_SIN_AGR],
    ]),
    marcas: new Map([
      [M_UNO, { agrupacion_marca_id: VALOR, marcada: false, vigente: true, modalidad: "normal" }],
      [M_LOTE, { agrupacion_marca_id: VALOR, marcada: false, vigente: true, modalidad: "normal" }],
    ]),
    nodoDeEquivalencia: new Map(),
    nivelDeNodo: new Map(),
    relevantes: new Set(),
  }),
}));
vi.mock("@/lib/flujo/stock", async (original) => {
  const real = await original<typeof import("@/lib/flujo/stock")>();
  const { stockMes } = await import("./flujo.soporte");
  return { ...real, stockPorFila: () => stockMes(K, [{ gml: G1, agr: VALOR, cd: 250, tiendas: 150 }]) };
});
vi.mock("@/lib/mesa/consultas", async (original) => ({
  ...(await original<object>()),
  leerNumerosOc: async (_d: unknown, estados: readonly string[]) => {
    llamadas.estadosOc.push([...estados]);
    return { data: new Map([[id("c", 101), "OC-101"]]), error: null };
  },
}));
vi.mock("@/lib/compras/consultas", () => ({
  leerAgrupadoresDeCompras: async () => ({
    data: {
      viajes: [],
      paquetes: [],
      embarques: [
        { id: EMB.aduana, codigo: "EMB-01", hito_confirmado: "arribo", estado: "en_curso" },
        { id: EMB.transito, codigo: "EMB-02", hito_confirmado: "zarpe", estado: "en_curso" },
      ],
      asignaciones: [
        { id: "as1", entrega_id: id("e", 101), embarque_id: EMB.aduana, paquete_id: null, unidades: 100 },
        { id: "as2", entrega_id: id("e", 102), embarque_id: EMB.transito, paquete_id: null, unidades: 200 },
      ],
    },
    error: null,
  }),
}));

function id(grupo: string, n: number): string {
  const prefijo = { c: "6", l: "7", e: "8", r: "9" }[grupo] ?? "a";
  return `${prefijo}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

const { leerContextoStock, stockDeLamina, vaciarCacheStockMesa, ESTADOS_MESA } = await import("@/lib/mesa/servicio-stock");

// ─── Registros de compras (caso D) ───

const compra = (n: number, estado: CompraRegistro["estado"]): CompraRegistro => ({
  id: id("c", n),
  numero: `C-0${n}`,
  proveedor_id: "p1",
  proveedor_nombre: "Proveedor Norte",
  origen: "comprador",
  estado,
  fecha_compra: "2026-06-10",
  moneda: "PEN",
  cancelada_at: null,
  revision: 1,
});
const linea = (n: number, p: Partial<LineaRegistro> & Pick<LineaRegistro, "unidades">): LineaRegistro => ({
  id: id("l", n),
  compra_id: id("c", n),
  tipo: "especifica",
  genero_mundo_linea_id: G1,
  equivalencia_id: null,
  marca_id: M_UNO,
  agrupacion_marca_id: null,
  tallas: "ambas",
  unidades_recibidas: 0,
  unidades_canceladas: 0,
  costo_unitario: null,
  destino: "cd",
  tienda_id: null,
  alcance: {},
  activo: true,
  ...p,
});
const entrega = (n: number, periodo: string, unidades: number): EntregaRegistro => ({ id: id("e", n), linea_id: id("l", n), periodo, unidades, origen: "manual" });
const recepcion = (n: number, i: number, periodo: string, unidades: number): RecepcionRegistro => ({ id: id("r", n * 10 + i), linea_id: id("l", n), recibida_periodo: periodo, unidades, fecha_recepcion: `${periodo}-15`, origen: "manual" });

const COMPRAS = [100, 101, 102, 104, 106, 107].map((n) => compra(n, "confirmada")).concat([compra(103, "borrador"), compra(105, "borrador")]);
const LINEAS: LineaRegistro[] = [
  linea(100, { unidades: 80, unidades_recibidas: 80 }),
  linea(101, { unidades: 100 }),
  linea(102, { unidades: 200 }),
  linea(103, { unidades: 300 }),
  linea(104, { unidades: 150, unidades_canceladas: 50 }),
  linea(105, { tipo: "barrer_mezcla", genero_mundo_linea_id: null, marca_id: null, unidades: 40 }),
  linea(106, { tipo: "barrer_mezcla", genero_mundo_linea_id: null, marca_id: null, unidades: 60 }),
  linea(107, { genero_mundo_linea_id: G3, unidades: 70 }),
];
const ENTREGAS: EntregaRegistro[] = [
  entrega(100, "2026-10", 80),
  entrega(101, "2026-10", 100),
  entrega(102, "2026-12", 200),
  entrega(103, "2027-02", 300),
  entrega(104, "2027-03", 150),
  entrega(105, "2026-12", 40),
  entrega(106, "2027-01", 60),
  entrega(107, "2027-01", 70),
];
const REPARTOS: RepartoRegistro[] = [
  { linea_id: id("l", 106), entrega_id: id("e", 106), marca_id: M_LOTE, genero_mundo_linea_id: G2, equivalencia_id: null, unidades: 60, reparto_id: null, reparto_version: null, temporada: null, error_reparto_pp: null },
];
const RECEPCIONES: RecepcionRegistro[] = [recepcion(100, 1, "2026-10", 30), recepcion(100, 2, "2026-11", 50)];

type Extra = { compras?: CompraRegistro[]; lineas?: LineaRegistro[]; entregas?: EntregaRegistro[]; repartos?: RepartoRegistro[] };

/** Base falsa que RESPETA `.eq` e `.in` (como la de `mesa.stock.test.ts`); `extra` agrega compras al caso D. */
function baseCompras(extra: Extra = {}): SupabaseClient<Database> {
  const COMPRAS_ = [...COMPRAS, ...(extra.compras ?? [])];
  const LINEAS_ = [...LINEAS, ...(extra.lineas ?? [])];
  const ENTREGAS_ = [...ENTREGAS, ...(extra.entregas ?? [])];
  const REPARTOS_ = [...REPARTOS, ...(extra.repartos ?? [])];
  const tablas: Record<string, Record<string, unknown>[]> = {
    compras: COMPRAS_.map((c) => ({ id: c.id, numero: c.numero, proveedor_id: c.proveedor_id, origen: c.origen, estado: c.estado, fecha_compra: c.fecha_compra, moneda: c.moneda, cancelada_at: c.cancelada_at, revision: c.revision })),
    proveedores: [{ id: "p1", nombre: "Proveedor Norte" }],
    compra_lineas: LINEAS_.map((l) => ({ ...l })),
    compra_linea_entregas: ENTREGAS_.map((e) => ({ ...e, periodo: `${e.periodo}-01` })),
    compra_linea_repartos: REPARTOS_.map((x, i) => ({ id: `rep${i}`, ...x })),
    compra_linea_recepciones: RECEPCIONES.map((x) => ({ ...x, recibida_periodo: `${x.recibida_periodo}-01` })),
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
        abortSignal: () => cadena,
        range: (d: number, h: number) => Promise.resolve({ data: filas.slice(d, h + 1), error: null }),
      };
      return cadena;
    },
  };
  return db as unknown as SupabaseClient<Database>;
}

const ENTRADA = {
  hoy: HOY,
  kPrimaHoy: K,
  cargas: { [K]: CARGA },
  nombreGml: (g: string) => ({ [G1]: "Polos", [G2]: "Casacas", [G3]: "Polos niño", [G4]: "Shorts" })[g] ?? null,
};

beforeEach(() => {
  vaciarCacheStockMesa();
  llamadas.estadosOc.length = 0;
  llamadas.stockCarga.length = 0;
});

describe("servicio-stock · caso D de §6.1 de punta a punta", () => {
  it("leerContextoStock: estados con borrador, stock del cierre de k', recepciones por GML, embarques, OC, sin reparto e infantil", async () => {
    const r = await leerContextoStock(baseCompras(), ENTRADA);
    expect(r.respuesta).toBeNull();
    const c = r.data!;
    expect(llamadas.stockCarga).toEqual([CARGA]);
    expect(llamadas.estadosOc).toEqual([[...ESTADOS_MESA]]);
    expect(c.puente).toEqual(["2026-11"]);
    expect(c.stockPorGml.get(G1)).toEqual([{ gml_id: G1, agrupacion_marca_id: VALOR, unidades: 400 }]);
    expect(c.recepcionesPorGml.get(G1)?.map((x) => [x.periodo, x.unidades]).sort()).toEqual([
      ["2026-10", 30],
      ["2026-11", 50],
    ]);
    const g1 = (c.candidatasPorGml.get(G1) ?? []).map((x) => [x.compra_numero, x.periodo, x.pendiente, x.vencida, x.estado, x.embarque, x.numero_oc, x.marca]);
    expect(g1).toEqual([
      ["C-0101", "2026-10", 100, true, "aduana", "EMB-01", "OC-101", "Marca Uno"],
      ["C-0102", "2026-12", 200, false, "transito", "EMB-02", null, "Marca Uno"],
      ["C-0103", "2027-02", 300, false, "estimado", null, null, "Marca Uno"],
      ["C-0104", "2027-03", 100, false, "por_embarcar", null, null, "Marca Uno"],
    ]);
    // Lote confirmado: la marca de la ventana es la de la fila del reparto (la línea no tiene marca).
    expect((c.candidatasPorGml.get(G2) ?? []).map((x) => [x.compra_numero, x.marca, x.gml])).toEqual([["C-0106", "Marca Lote", "Casacas"]]);
    expect(c.sinReparto).toEqual({ lineas: 1, unidades: 40 });
    expect(c).not.toHaveProperty("pendientesInfantilSinSubgenero");
  });

  it("M16 C-7: cada candidata lleva el estado de la COMPRA (estado_compra), aparte del logístico", async () => {
    const r = await leerContextoStock(baseCompras(), ENTRADA);
    const g1 = (r.data!.candidatasPorGml.get(G1) ?? []).map((x) => [x.compra_numero, x.estado, x.estado_compra]);
    expect(g1).toEqual([
      ["C-0101", "aduana", "confirmada"],
      ["C-0102", "transito", "confirmada"],
      ["C-0103", "estimado", "borrador"],
      ["C-0104", "por_embarcar", "confirmada"],
    ]);
    expect((r.data!.candidatasPorGml.get(G2) ?? []).map((x) => x.estado_compra)).toEqual(["confirmada"]);
  });

  it("08o: cada candidata lleva `en_embarque` (lo asignado a embarques no cancelados, tope el pendiente); sin asignar, 0", async () => {
    const r = await leerContextoStock(baseCompras(), ENTRADA);
    const g1 = (r.data!.candidatasPorGml.get(G1) ?? []).map((x) => [x.compra_numero, x.pendiente, x.en_embarque]);
    expect(g1).toEqual([
      ["C-0101", 100, 100],
      ["C-0102", 200, 200],
      ["C-0103", 300, 0],
      ["C-0104", 100, 0],
    ]);
  });

  it("stockDeLamina: 330 / 300 / 400 / 22,1; con stock 30 sale 0 (no −90); nota «40 u de 1 lote sin reparto»", async () => {
    const r = await leerContextoStock(baseCompras(), ENTRADA);
    const base = { anio: 2026, gmlIds: [G1], agrupaciones: [VALOR], unidadesSiguiente: new Map([[VALOR, 560]]), puenteSinVenta: [], hayProyeccion: true };
    const st = stockDeLamina({ ...base, contexto: r.data!, ventaPuente: [{ gml_id: G1, agrupacion_marca_id: VALOR, unidades: 120 }] });
    expect(st?.cabecera.total).toEqual({ stock_hoy: 330, llegadas_dic: 300, llegadas_siguiente: 400, cobertura: 22.1 });
    const valor = st?.porAgrupacion.get(VALOR);
    expect(valor?.detalle?.dic.reduce((s, l) => s + l.unidades, 0)).toBe(300);
    expect(valor?.detalle?.siguiente.reduce((s, l) => s + l.unidades, 0)).toBe(400);
    expect(valor?.detalle?.dic[0]).toMatchObject({ periodo: "2026-10", por_ingresar: true, numero_oc: "OC-101", estado: "aduana" });
    expect(st?.cabecera.notas).toContain("40 u de 1 lote sin reparto guardado (en todas las compras): no se reparten por agrupación y no están en estas llegadas.");

    // Stock 30 (sin recepciones del puente) y venta del puente 120 ⇒ 0.
    const poco = { ...r.data!, stockPorGml: new Map([[G1, [{ gml_id: G1, agrupacion_marca_id: VALOR, unidades: 30 }]]]), recepcionesPorGml: new Map() };
    expect(stockDeLamina({ ...base, contexto: poco, ventaPuente: [{ gml_id: G1, agrupacion_marca_id: VALOR, unidades: 120 }] })?.cabecera.total.stock_hoy).toBe(0);
  });

  it("E1c: una lámina sin llegadas propias tiene llegadas en 0 y ninguna nota de compras infantiles sin subgénero", async () => {
    const r = await leerContextoStock(baseCompras(), ENTRADA);
    const st = stockDeLamina({ contexto: r.data!, anio: 2026, gmlIds: ["sin-compras"], agrupaciones: [VALOR], unidadesSiguiente: new Map(), ventaPuente: [], puenteSinVenta: [], hayProyeccion: true });
    expect(st?.cabecera).not.toHaveProperty("aviso_infantil");
    expect(st?.cabecera.total.llegadas_dic).toBe(0);
    expect(st?.cabecera.notas.join(" ")).not.toContain("subgénero");
  });

  it("el contexto se cachea por (carga, día): la segunda lectura no vuelve a la base", async () => {
    await leerContextoStock(baseCompras(), ENTRADA);
    await leerContextoStock(baseCompras(), ENTRADA);
    expect(llamadas.stockCarga).toHaveLength(1);
  });

  it("la ventana muestra la marca de la línea aunque esté barrida en otra unidad (específica y lote); el flujo sigue usando la unidad", async () => {
    const reparto = (n: number, entregaN: number, marca: string, unidades: number): RepartoRegistro => ({
      linea_id: id("l", n),
      entrega_id: id("e", entregaN),
      marca_id: marca,
      genero_mundo_linea_id: G4,
      equivalencia_id: null,
      unidades,
      reparto_id: null,
      reparto_version: null,
      temporada: null,
      error_reparto_pp: null,
    });
    const extra: Extra = {
      compras: [compra(108, "confirmada"), compra(109, "confirmada")],
      lineas: [linea(108, { genero_mundo_linea_id: G4, marca_id: M_BARRIDA, unidades: 25 }), linea(109, { tipo: "barrer_mezcla", genero_mundo_linea_id: null, marca_id: null, unidades: 35 })],
      entregas: [entrega(108, "2027-01", 25), entrega(109, "2027-02", 35)],
      repartos: [reparto(109, 109, M_BARRIDA, 35)],
    };
    const r = await leerContextoStock(baseCompras(extra), ENTRADA);
    expect((r.data!.candidatasPorGml.get(G4) ?? []).map((x) => [x.compra_numero, x.marca])).toEqual([
      ["C-0108", "Marca Barrida"],
      ["C-0109", "Marca Barrida"],
    ]);

    // El flujo (M8) sigue sumando por UNIDAD de marca: las 60 u caen en `por_marca` de Marca Uno, no de la barrida.
    const { ingresosPorFila } = await import("@/lib/flujo/ingresos");
    const resolver = { unidadDeMarca: (m: string) => (m === M_BARRIDA ? M_UNO : m), agrupacionDeMarca: () => VALOR };
    const ing = ingresosPorFila({ compras: extra.compras!, lineas: extra.lineas!, entregas: extra.entregas!, repartos: extra.repartos!, recepciones: [], kPrima: K, hasta: "2027-12", resolver });
    const fila = [...ing.filas.values()].find((f) => f.gml_id === G4);
    expect([...(fila?.por_marca.keys() ?? [])]).toEqual([M_UNO]);
    expect(fila?.candidatas.map((x) => x.marca_original_id)).toEqual([M_BARRIDA, M_BARRIDA]);
  });

  it("dos filas del reparto con marcas distintas de la misma unidad: cada candidata lleva sus propias unidades programadas (H7)", async () => {
    const reparto = (marca: string, unidades: number): RepartoRegistro => ({
      linea_id: id("l", 111),
      entrega_id: id("e", 111),
      marca_id: marca,
      genero_mundo_linea_id: G4,
      equivalencia_id: null,
      unidades,
      reparto_id: null,
      reparto_version: null,
      temporada: null,
      error_reparto_pp: null,
    });
    const compras = [compra(111, "confirmada")];
    const lineas = [linea(111, { tipo: "barrer_mezcla", genero_mundo_linea_id: null, marca_id: null, unidades: 35 })];
    const entregas = [entrega(111, "2027-02", 35)];
    const repartos = [reparto(M_BARRIDA, 10), reparto(M_UNO, 25)];
    const { ingresosPorFila } = await import("@/lib/flujo/ingresos");
    const resolver = { unidadDeMarca: (m: string) => (m === M_BARRIDA ? M_UNO : m), agrupacionDeMarca: () => VALOR };
    const ing = ingresosPorFila({ compras, lineas, entregas, repartos, recepciones: [], kPrima: K, hasta: "2027-12", resolver });
    const fila = [...ing.filas.values()].find((f) => f.gml_id === G4);
    expect(fila?.candidatas.map((x) => [x.marca_original_id, x.unidades]).sort((a, b) => Number(a[1]) - Number(b[1]))).toEqual([
      [M_BARRIDA, 10],
      [M_UNO, 25],
    ]);
  });

  it("las notas «sin reparto» y «sin agrupación» suman solo la parte no repartida, no la línea entera", async () => {
    const reparto = (entregaN: number, marca: string, unidades: number): RepartoRegistro => ({
      linea_id: id("l", 110),
      entrega_id: id("e", entregaN),
      marca_id: marca,
      genero_mundo_linea_id: G4,
      equivalencia_id: null,
      unidades,
      reparto_id: null,
      reparto_version: null,
      temporada: null,
      error_reparto_pp: null,
    });
    // C-0110: lote de 3 entregas. La 110 tiene reparto completo (20 u); la 111 no tiene reparto (30 u); la 112 reparte 10 en Marca Lote y 15 en
    // una marca sin agrupación. Antes: 75 u «sin reparto» y 75 u «sin agrupación» (la línea entera, dos veces). Ahora: 30 y 15.
    const extra: Extra = {
      compras: [compra(110, "confirmada")],
      lineas: [linea(110, { tipo: "barrer_mezcla", genero_mundo_linea_id: null, marca_id: null, unidades: 75 })],
      entregas: [
        { id: id("e", 110), linea_id: id("l", 110), periodo: "2027-01", unidades: 20, origen: "manual" },
        { id: id("e", 111), linea_id: id("l", 110), periodo: "2027-02", unidades: 30, origen: "manual" },
        { id: id("e", 112), linea_id: id("l", 110), periodo: "2027-03", unidades: 25, origen: "manual" },
      ],
      repartos: [reparto(110, M_LOTE, 20), reparto(112, M_LOTE, 10), reparto(112, M_SIN_AGR, 15)],
    };
    const r = await leerContextoStock(baseCompras(extra), ENTRADA);
    expect(r.data!.sinReparto).toEqual({ lineas: 2, unidades: 40 + 30 });
    expect(r.data!.sinClave).toMatchObject({ lineas: 1, unidades: 15 });
    expect((r.data!.candidatasPorGml.get(G4) ?? []).map((x) => [x.periodo, x.pendiente])).toEqual([
      ["2027-01", 20],
      ["2027-03", 10],
    ]);
  });
});
