import type { LaminaDetalleApi, LineaLlegadaApi, MesaExportarApi, StockLaminaApi } from "@/lib/mesa/tipos-api";
import { detalle, detalleAprobada, ID, PARAMETROS, Y } from "./mesa.pantalla.fixture";

/**
 * Fixture SINTÉTICO del stock y las llegadas de la pantalla de la mesa (ficha 07j §5.6, caso D; E1b): la lámina L1 de `mesa.pantalla.fixture.ts`
 * con stock y llegadas inventados (compras C-0001…, OC 9001…, embarque EMB-1, marcas Alfa y Beta). Nada real.
 */

const linea = (l: Partial<LineaLlegadaApi> & Pick<LineaLlegadaApi, "periodo" | "unidades" | "estado">): LineaLlegadaApi => ({
  por_ingresar: false,
  compra_numero: "C-0001",
  numero_oc: null,
  embarque: null,
  marca: "Alfa",
  gml: "URBANO · POLOS",
  ...l,
});

/** Mid Value: stock 900, a dic 300 (100 vencidas «por ingresar» + 200 en tránsito), 2027 en adelante 150 (borrador). Valor: stock 60, sin llegadas. */
export const LINEAS_MID = {
  dic: [
    linea({ periodo: `${Y}-10`, unidades: 100, estado: "almacen_sin_ingresar", por_ingresar: true, compra_numero: "C-0001", numero_oc: "9001", embarque: "EMB-1" }),
    linea({ periodo: `${Y}-12`, unidades: 200, estado: "transito", compra_numero: "C-0002", numero_oc: "9002", embarque: "EMB-2", marca: "Beta" }),
  ],
  siguiente: [linea({ periodo: `${Y + 1}-03`, unidades: 150, estado: "estimado", compra_numero: "C-0003" })],
};

export const STOCK: StockLaminaApi = {
  k_prima: `${Y}-11`,
  hoy: `${Y}-12-02`,
  puente: [],
  puente_sin_venta: [],
  rotulo: "Stock hoy (est.): incluye lo recibido en diciembre; no descuenta la venta de diciembre.",
  aviso_infantil: false,
  total: { stock_hoy: 960, llegadas_dic: 300, llegadas_siguiente: 150, cobertura: 6 },
  notas: ["Hay 40 u de un lote en borrador sin reparto guardado: no se reparten por agrupación."],
};

/** L1 con stock: Mid Value con llegadas y su detalle; Valor con stock y sin llegadas; el resto en cero. */
export function detalleConStock(extra: Partial<LaminaDetalleApi> = {}): LaminaDetalleApi {
  const base = detalle();
  return detalle({
    stock: { ...STOCK, total: { ...STOCK.total } },
    agrupaciones: base.agrupaciones.map((a) => {
      if (a.agrupacion_marca_id === ID.MID) return { ...a, stock_hoy: 900, llegadas_dic: 300, llegadas_siguiente: 150, cobertura: 7.7, detalle: { dic: [...LINEAS_MID.dic], siguiente: [...LINEAS_MID.siguiente] } };
      if (a.agrupacion_marca_id === ID.VALOR) return { ...a, stock_hoy: 60, llegadas_dic: 0, llegadas_siguiente: 0, cobertura: 1.7, detalle: { dic: [], siguiente: [] } };
      return { ...a, stock_hoy: 0, llegadas_dic: 0, llegadas_siguiente: 0, cobertura: null, detalle: { dic: [], siguiente: [] } };
    }),
    ...extra,
  });
}

/** Lámina infantil con el aviso: llegadas, cobertura y detalle en `null`; el stock sí se muestra. */
export function detalleInfantil(): LaminaDetalleApi {
  const d = detalleConStock({ grupo: "infantil", genero: "Niños" });
  return {
    ...d,
    // Como el servidor (servicio-stock): con el aviso infantil, la nota con el mismo texto va en `notas` (la pantalla ya no lo repite en un Alert).
    stock: { ...STOCK, aviso_infantil: true, total: { stock_hoy: 960, llegadas_dic: null, llegadas_siguiente: null, cobertura: null }, notas: [...STOCK.notas, "Las compras infantiles aún no tienen subgénero en Vector2: no aparecen llegadas."] },
    agrupaciones: d.agrupaciones.map((a) => ({ ...a, llegadas_dic: null, llegadas_siguiente: null, cobertura: null, detalle: null })),
  };
}

/** Lo que devolvería `GET /api/mesa/exportar` con L1 (con stock) y L1 aprobada (sin `detalle`, como la ruta). */
export function exportar(extra: Partial<MesaExportarApi> = {}): MesaExportarApi {
  const sinPantalla = (d: LaminaDetalleApi) => {
    const { comparacion, como_se_proyecta, corrida_guardado, puede_editar, venta_por_gml, ...resto } = d;
    void comparacion;
    void como_se_proyecta;
    void corrida_guardado;
    void puede_editar;
    void venta_por_gml;
    return { ...resto, agrupaciones: resto.agrupaciones.map((a) => ({ ...a, detalle: null })) };
  };
  const aprobada = detalleAprobada({ id: "h-ri-camisas", titulo: "Camisas RI", decision: { ...detalleAprobada().decision!, nota: "Se sigue a Claudio." } });
  return {
    anio: Y,
    grupo: "hombre",
    generado_at: `${Y}-12-02T15:00:00Z`,
    corrida: { id: ID.CORRIDA, k_prima: `${Y}-11`, origen: "motor", parametros: PARAMETROS },
    proyeccion: { id: ID.PROY, nombre: "Proyección 2026 en trabajo", calculado_at: `${Y}-11-30T15:00:00Z` },
    stock: { k_prima: STOCK.k_prima, hoy: STOCK.hoy, puente: [], puente_sin_venta: [], rotulo: STOCK.rotulo },
    agrupaciones: detalle().agrupaciones.map((a) => ({ id: a.agrupacion_marca_id, nombre: a.nombre })),
    laminas: [sinPantalla(detalleConStock()), sinPantalla(aprobada)],
    ...extra,
  };
}
