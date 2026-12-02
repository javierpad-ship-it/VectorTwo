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
const CARGA = "40000000-0000-4000-8000-000000000001";
const EMB = { aduana: "50000000-0000-4000-8000-000000000001", transito: "50000000-0000-4000-8000-000000000002" };

const llamadas = vi.hoisted(() => ({ estadosOc: [] as string[][], stockCarga: [] as string[] }));

vi.mock("@/lib/flujo/consultas", async (original) => {
  const real = await original<typeof import("@/lib/flujo/consultas")>();
  return {
    ...real,
    leerConfiguracion: async () => ({
      data: {
        gml: { estado: { marcas: [{ id: M_UNO, nombre: "Marca Uno" }, { id: M_LOTE, nombre: "Marca Lote" }] } },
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

/** Base falsa que RESPETA `.eq` e `.in` (como la de `mesa.stock.test.ts`). */
function baseCompras(): SupabaseClient<Database> {
  const tablas: Record<string, Record<string, unknown>[]> = {
    compras: COMPRAS.map((c) => ({ id: c.id, numero: c.numero, proveedor_id: c.proveedor_id, origen: c.origen, estado: c.estado, fecha_compra: c.fecha_compra, moneda: c.moneda, cancelada_at: c.cancelada_at, revision: c.revision })),
    proveedores: [{ id: "p1", nombre: "Proveedor Norte" }],
    compra_lineas: LINEAS.map((l) => ({ ...l })),
    compra_linea_entregas: ENTREGAS.map((e) => ({ ...e, periodo: `${e.periodo}-01` })),
    compra_linea_repartos: REPARTOS.map((x, i) => ({ id: `rep${i}`, ...x })),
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
  codigoGeneroDeGml: (g: string) => (g === G3 ? "INFANTIL" : "H"),
  codigoGenero: () => "H",
  nombreGml: (g: string) => ({ [G1]: "Polos", [G2]: "Casacas", [G3]: "Polos niño" })[g] ?? null,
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
    expect(c.pendientesInfantilSinSubgenero).toBe(70);
  });

  it("stockDeLamina: 330 / 300 / 400 / 22,1; con stock 30 sale 0 (no −90); nota «40 u de 1 lote sin reparto»", async () => {
    const r = await leerContextoStock(baseCompras(), ENTRADA);
    const base = { anio: 2026, gmlIds: [G1], agrupaciones: [VALOR], unidadesSiguiente: new Map([[VALOR, 560]]), puenteSinVenta: [], hayProyeccion: true, esInfantil: false };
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

  it("lámina infantil sin llegadas propias: aviso y llegadas nulas, no ceros", async () => {
    const r = await leerContextoStock(baseCompras(), ENTRADA);
    const st = stockDeLamina({ contexto: r.data!, anio: 2026, gmlIds: ["sin-compras"], agrupaciones: [VALOR], unidadesSiguiente: new Map(), ventaPuente: [], puenteSinVenta: [], hayProyeccion: true, esInfantil: true });
    expect(st?.cabecera.aviso_infantil).toBe(true);
    expect(st?.cabecera.total.llegadas_dic).toBeNull();
  });

  it("el contexto se cachea por (carga, día): la segunda lectura no vuelve a la base", async () => {
    await leerContextoStock(baseCompras(), ENTRADA);
    await leerContextoStock(baseCompras(), ENTRADA);
    expect(llamadas.stockCarga).toHaveLength(1);
  });
});
