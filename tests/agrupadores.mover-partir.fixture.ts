import type { NodoAlcance, RepartoParaLinea } from "@/lib/compras/reparto";
import type { CompraRegistro, EntregaRegistro, LineaRegistro, Mes, RecepcionRegistro, RepartoRegistro } from "@/lib/compras/tipos";
import type { AsignacionRegistro, EmbarqueRegistro, PaqueteRegistro, ViajeRegistro } from "@/lib/compras/agrupadores/tipos";
import { periodoLlegada, type ContextoMovimiento } from "@/lib/compras/agrupadores/movimiento";
import { MARCA_M8, NODO_M8, REPARTO_BETA_V2 } from "./compras.fixture";

/**
 * Casos sintéticos de la ficha 08m (§5.1): mover OCs enteras a otro embarque y partir el ingreso. PURO (un `ContextoMovimiento` armado a mano,
 * sin base). `k' = nov-2026`; hoy 16-dic-2026. Todo inventado: «Proveedor Norte», «Feria Sur», «Taller Lima Centro»; cifras redondas.
 *
 * Agrupadores: viaje 261001 (abierto) y 260901 (cerrado); embarques 270101 (en tránsito, ene-27, paquete P270101 sin ingreso propio), 270201
 * (planificado, viaje cerrado, feb-27, paquete P270201 con ingreso propio el 03-mar-27), 270102 (local, ene-27), 261102 (en tránsito, nov-26,
 * vencido, paquete P261102 con un cierre sin mover stock), 261105 (en tránsito, nov-26, sin viaje), 261103 (cancelado), 261104 (recibido) y
 * 261201 (planificado, dic-26, vacío: el destino de M15).
 *
 * Compras: C-000201 · OC 4501 (l1 DENIM 700: ene 600 = 400 en 270101 + 200 en P270101, feb 100 en 270201; l2 lote BETA 1 000 en ene, 270101),
 * C-000202 · OC 4502 (POLO 300 en ene, 270101, con 100 recibidas heredadas en dic-26), C-000203 · OC 4503 (CAMISA 500 en nov, 261102: 200 en
 * P261102 cerradas y 300 sin paquete), C-000204 (sin OC, borrador, CASACA 120 en ene, 270101), C-000205 · OC 4505 (JOGGER 200 en feb, 270201) y
 * C-000206 (sin OC, PANTALÓN 400 en nov, 261105, con una recepción dirigida de 150 a su asignación).
 */

const id = (grupo: string, n: number) => `c8${grupo}0000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const K_PRIMA_M: Mes = "2026-11";

export const VIAJE_M = { v261001: id("01", 1), v260901: id("01", 2) };
export const EMBARQUE_M = {
  e270101: id("02", 1),
  e270201: id("02", 2),
  e270102: id("02", 3),
  e261102: id("02", 4),
  e261105: id("02", 5),
  e261103: id("02", 6),
  e261104: id("02", 7),
  e261201: id("02", 8),
};
export const PAQUETE_M = { p270101: id("03", 1), p270201: id("03", 2), p261102: id("03", 3) };
export const COMPRA_M = { c201: id("04", 201), c202: id("04", 202), c203: id("04", 203), c204: id("04", 204), c205: id("04", 205), c206: id("04", 206) };
export const LINEA_M = { l1: id("05", 1), l2: id("05", 2), polo: id("05", 3), camisa: id("05", 4), casaca: id("05", 5), jogger: id("05", 6), pantalon: id("05", 7) };
export const ENTREGA_M = {
  l1Ene: id("06", 1),
  l1Feb: id("06", 2),
  l2Ene: id("06", 3),
  poloEne: id("06", 4),
  camisaNov: id("06", 5),
  casacaEne: id("06", 6),
  joggerFeb: id("06", 7),
  pantalonNov: id("06", 8),
};
export const ASIGNACION_M = {
  /** l1 ene · 270101 sin paquete · 400. */
  l1Ene270101: id("07", 1),
  /** l1 ene · P270101 · 200. */
  l1EneP270101: id("07", 2),
  /** l1 feb · 270201 sin paquete · 100. */
  l1Feb270201: id("07", 3),
  /** l2 (lote BETA) ene · 270101 · 1 000. */
  l2Ene270101: id("07", 4),
  /** POLO ene · 270101 · 300 (100 recibidas, estimadas). */
  poloEne270101: id("07", 5),
  /** CAMISA nov · P261102 · 200 (cerradas sin mover stock). */
  camisaNovP261102: id("07", 6),
  /** CAMISA nov · 261102 sin paquete · 300. */
  camisaNov261102: id("07", 7),
  /** CASACA (borrador) ene · 270101 · 120. */
  casacaEne270101: id("07", 8),
  /** JOGGER feb · 270201 · 200. */
  joggerFeb270201: id("07", 9),
  /** PANTALÓN nov · 261105 · 400 (150 recibidas por una recepción dirigida). */
  pantalonNov261105: id("07", 10),
};
const RECEPCION_M = { poloDic: id("08", 1), camisaCierre: id("08", 2), pantalonCierre: id("08", 3) };

const embarque = (p: Partial<EmbarqueRegistro> & Pick<EmbarqueRegistro, "id" | "codigo" | "nombre" | "fecha_llegada_estimada">): EmbarqueRegistro => {
  const base: EmbarqueRegistro = {
    tipo: "importacion",
    viaje_id: VIAJE_M.v261001,
    responsable_id: null,
    referencia_logistica: null,
    puerto_embarque: null,
    fecha_salida_estimada: null,
    fecha_puerto_estimada: null,
    fecha_inicio_operativo_estimada: null,
    hora_inicio_operativo: null,
    fecha_ingreso_estimada: null,
    fecha_llegada_real: null,
    periodo_llegada: "",
    hito_confirmado: null,
    origen: null,
    estado: "planificado",
    nota: null,
    revision: 3,
    ...p,
  };
  return { ...base, periodo_llegada: periodoLlegada(base.fecha_llegada_real, base.fecha_ingreso_estimada, base.fecha_llegada_estimada) };
};

const compra = (p: Partial<CompraRegistro> & Pick<CompraRegistro, "id" | "numero">): CompraRegistro => ({
  proveedor_id: id("09", 1),
  proveedor_nombre: "Proveedor Norte",
  origen: "comprador",
  estado: "confirmada",
  fecha_compra: "2026-09-10",
  moneda: "USD",
  cancelada_at: null,
  revision: 2,
  numero_oc: null,
  ...p,
});

const linea = (p: Partial<LineaRegistro> & Pick<LineaRegistro, "id" | "compra_id" | "unidades">): LineaRegistro => ({
  tipo: "especifica",
  genero_mundo_linea_id: null,
  equivalencia_id: null,
  marca_id: null,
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

const entrega = (i: string, l: string, periodo: Mes, unidades: number): EntregaRegistro => ({ id: i, linea_id: l, periodo, unidades, origen: "manual" });

/** Reparto v2 de BETA (verano 50/30/20 · invierno 30/40/30); `sin` quita una temporada (M12, `reparto_sin_vector`). */
export function repartoBetaV2(sin: "verano" | "invierno" | null = null): RepartoParaLinea {
  const nodos = [NODO_M8.urbano, NODO_M8.polo, NODO_M8.sandalia];
  const vector = { verano: [50, 30, 20], invierno: [30, 40, 30] } as const;
  const fila = (temporada: "verano" | "invierno") => vector[temporada].map((pct, i) => ({ gml_id: nodos[i], equivalencia_id: null, temporada, participacion: pct / 100 }));
  return {
    reparto_id: REPARTO_BETA_V2,
    version: 2,
    modo: "por_temporada",
    error_reparto_pp: 8,
    temporadas_usadas: { verano: { desde_mes: 10, hasta_mes: 3 }, invierno: { desde_mes: 4, hasta_mes: 9 } },
    filas: [...(sin === "verano" ? [] : fila("verano")), ...(sin === "invierno" ? [] : fila("invierno"))],
  };
}

const repartoL2Ene: RepartoRegistro[] = [
  [NODO_M8.urbano, 500],
  [NODO_M8.polo, 300],
  [NODO_M8.sandalia, 200],
].map(([gml, unidades]) => ({
  linea_id: LINEA_M.l2,
  entrega_id: ENTREGA_M.l2Ene,
  marca_id: MARCA_M8.beta,
  genero_mundo_linea_id: gml as string,
  equivalencia_id: null,
  unidades: unidades as number,
  reparto_id: REPARTO_BETA_V2,
  reparto_version: 2,
  temporada: "verano",
  error_reparto_pp: 8,
}));

export const ETIQUETAS_M = new Map([
  [LINEA_M.l1, "DENIM"],
  [LINEA_M.l2, "BETA"],
  [LINEA_M.polo, "POLO"],
  [LINEA_M.camisa, "CAMISA"],
  [LINEA_M.casaca, "CASACA"],
  [LINEA_M.jogger, "JOGGER"],
  [LINEA_M.pantalon, "PANTALÓN"],
]);

export const viajesM = (): ViajeRegistro[] => [
  { id: VIAJE_M.v261001, codigo: "261001", nombre: "Feria Sur · oct-2026", destino: null, fecha_inicio: "2026-10-05", fecha_fin: null, responsable_id: null, estado: "abierto", nota: null, revision: 1 },
  { id: VIAJE_M.v260901, codigo: "260901", nombre: "Viaje cerrado · sep-2026", destino: null, fecha_inicio: "2026-09-01", fecha_fin: "2026-09-20", responsable_id: null, estado: "cerrado", nota: null, revision: 1 },
];

export const embarquesM = (): EmbarqueRegistro[] => [
  embarque({ id: EMBARQUE_M.e270101, codigo: "270101", nombre: "Contenedor Norte", estado: "en_transito", fecha_salida_estimada: "2026-12-01", fecha_llegada_estimada: "2027-01-20", origen: "California", puerto_embarque: "Puerto Sur" }),
  embarque({ id: EMBARQUE_M.e270201, codigo: "270201", nombre: "Contenedor Sur", viaje_id: VIAJE_M.v260901, fecha_llegada_estimada: "2027-02-12" }),
  embarque({ id: EMBARQUE_M.e270102, codigo: "270102", nombre: "Camión Lima", tipo: "local", viaje_id: null, fecha_llegada_estimada: "2027-01-15" }),
  embarque({ id: EMBARQUE_M.e261102, codigo: "261102", nombre: "Contenedor Este", estado: "en_transito", fecha_llegada_estimada: "2026-11-15" }),
  embarque({ id: EMBARQUE_M.e261105, codigo: "261105", nombre: "Contenedor Oeste", viaje_id: null, estado: "en_transito", fecha_llegada_estimada: "2026-11-10" }),
  embarque({ id: EMBARQUE_M.e261103, codigo: "261103", nombre: "Cancelado", estado: "cancelado", fecha_llegada_estimada: "2026-11-20" }),
  embarque({ id: EMBARQUE_M.e261104, codigo: "261104", nombre: "Recibido", estado: "recibido", fecha_llegada_estimada: "2026-11-25", fecha_llegada_real: "2026-11-25" }),
  embarque({ id: EMBARQUE_M.e261201, codigo: "261201", nombre: "Camión dic", tipo: "local", viaje_id: null, fecha_llegada_estimada: "2026-12-18" }),
];

export const paquetesM = (): PaqueteRegistro[] => [
  { id: PAQUETE_M.p270101, embarque_id: EMBARQUE_M.e270101, codigo: "P270101", nombre: "Cajas grandes", responsable_id: null, estado: "abierto", nota: null, fecha_ingreso_estimada: null, periodo_ingreso: null },
  { id: PAQUETE_M.p270201, embarque_id: EMBARQUE_M.e270201, codigo: "P270201", nombre: "Tanda única", responsable_id: null, estado: "abierto", nota: null, fecha_ingreso_estimada: "2027-03-03", periodo_ingreso: "2027-03" },
  { id: PAQUETE_M.p261102, embarque_id: EMBARQUE_M.e261102, codigo: "P261102", nombre: "Cerrado sin mover stock", responsable_id: null, estado: "abierto", nota: null, fecha_ingreso_estimada: null, periodo_ingreso: null },
];

export const comprasM = (): CompraRegistro[] => [
  compra({ id: COMPRA_M.c201, numero: "C-000201", numero_oc: "4501" }),
  compra({ id: COMPRA_M.c202, numero: "C-000202", numero_oc: "4502", proveedor_nombre: "Feria Sur" }),
  compra({ id: COMPRA_M.c203, numero: "C-000203", numero_oc: "4503", proveedor_nombre: "Taller Lima Centro" }),
  compra({ id: COMPRA_M.c204, numero: "C-000204", estado: "borrador", proveedor_nombre: "Taller Lima Centro" }),
  compra({ id: COMPRA_M.c205, numero: "C-000205", numero_oc: "4505", proveedor_nombre: "Feria Sur" }),
  compra({ id: COMPRA_M.c206, numero: "C-000206" }),
];

export const lineasM = (): LineaRegistro[] => [
  linea({ id: LINEA_M.l1, compra_id: COMPRA_M.c201, genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades: 700 }),
  linea({ id: LINEA_M.l2, compra_id: COMPRA_M.c201, tipo: "barrer_marca", marca_id: MARCA_M8.beta, unidades: 1000 }),
  linea({ id: LINEA_M.polo, compra_id: COMPRA_M.c202, genero_mundo_linea_id: NODO_M8.polo, unidades: 300, unidades_recibidas: 100 }),
  linea({ id: LINEA_M.camisa, compra_id: COMPRA_M.c203, genero_mundo_linea_id: NODO_M8.camisa, unidades: 500, unidades_recibidas: 200 }),
  linea({ id: LINEA_M.casaca, compra_id: COMPRA_M.c204, unidades: 120 }),
  linea({ id: LINEA_M.jogger, compra_id: COMPRA_M.c205, unidades: 200 }),
  linea({ id: LINEA_M.pantalon, compra_id: COMPRA_M.c206, unidades: 400, unidades_recibidas: 150 }),
];

export const entregasM = (): EntregaRegistro[] => [
  entrega(ENTREGA_M.l1Ene, LINEA_M.l1, "2027-01", 600),
  entrega(ENTREGA_M.l1Feb, LINEA_M.l1, "2027-02", 100),
  entrega(ENTREGA_M.l2Ene, LINEA_M.l2, "2027-01", 1000),
  entrega(ENTREGA_M.poloEne, LINEA_M.polo, "2027-01", 300),
  entrega(ENTREGA_M.camisaNov, LINEA_M.camisa, "2026-11", 500),
  entrega(ENTREGA_M.casacaEne, LINEA_M.casaca, "2027-01", 120),
  entrega(ENTREGA_M.joggerFeb, LINEA_M.jogger, "2027-02", 200),
  entrega(ENTREGA_M.pantalonNov, LINEA_M.pantalon, "2026-11", 400),
];

export const asignacionesM = (): AsignacionRegistro[] => [
  { id: ASIGNACION_M.l1Ene270101, entrega_id: ENTREGA_M.l1Ene, embarque_id: EMBARQUE_M.e270101, paquete_id: null, unidades: 400 },
  { id: ASIGNACION_M.l1EneP270101, entrega_id: ENTREGA_M.l1Ene, embarque_id: EMBARQUE_M.e270101, paquete_id: PAQUETE_M.p270101, unidades: 200 },
  { id: ASIGNACION_M.l1Feb270201, entrega_id: ENTREGA_M.l1Feb, embarque_id: EMBARQUE_M.e270201, paquete_id: null, unidades: 100 },
  { id: ASIGNACION_M.l2Ene270101, entrega_id: ENTREGA_M.l2Ene, embarque_id: EMBARQUE_M.e270101, paquete_id: null, unidades: 1000 },
  { id: ASIGNACION_M.poloEne270101, entrega_id: ENTREGA_M.poloEne, embarque_id: EMBARQUE_M.e270101, paquete_id: null, unidades: 300 },
  { id: ASIGNACION_M.camisaNovP261102, entrega_id: ENTREGA_M.camisaNov, embarque_id: EMBARQUE_M.e261102, paquete_id: PAQUETE_M.p261102, unidades: 200 },
  { id: ASIGNACION_M.camisaNov261102, entrega_id: ENTREGA_M.camisaNov, embarque_id: EMBARQUE_M.e261102, paquete_id: null, unidades: 300 },
  { id: ASIGNACION_M.casacaEne270101, entrega_id: ENTREGA_M.casacaEne, embarque_id: EMBARQUE_M.e270101, paquete_id: null, unidades: 120 },
  { id: ASIGNACION_M.joggerFeb270201, entrega_id: ENTREGA_M.joggerFeb, embarque_id: EMBARQUE_M.e270201, paquete_id: null, unidades: 200 },
  { id: ASIGNACION_M.pantalonNov261105, entrega_id: ENTREGA_M.pantalonNov, embarque_id: EMBARQUE_M.e261105, paquete_id: null, unidades: 400 },
];

export const recepcionesM = (): RecepcionRegistro[] => [
  // POLO: recepción manual heredada (FIFO) de 100 u en dic-26.
  { id: RECEPCION_M.poloDic, linea_id: LINEA_M.polo, recibida_periodo: "2026-12", unidades: 100, fecha_recepcion: "2026-12-05", origen: "manual" },
  // CAMISA: cierre sin mover stock de las 200 u de P261102 (dirigido a esa asignación).
  { id: RECEPCION_M.camisaCierre, linea_id: LINEA_M.camisa, recibida_periodo: "2026-11", unidades: 200, fecha_recepcion: "2026-11-28", origen: "cierre", entrega_id: ENTREGA_M.camisaNov, asignacion_id: ASIGNACION_M.camisaNovP261102, cierre_id: id("0a", 1) },
  // PANTALÓN: cierre parcial de 150 u dirigido a su asignación en 261105 (P12).
  { id: RECEPCION_M.pantalonCierre, linea_id: LINEA_M.pantalon, recibida_periodo: "2026-11", unidades: 150, fecha_recepcion: "2026-11-28", origen: "cierre", entrega_id: ENTREGA_M.pantalonNov, asignacion_id: ASIGNACION_M.pantalonNov261105, cierre_id: id("0a", 2) },
];

/** El contexto completo de §5.1 (lo que leería el servicio con todas las semillas). */
export function ctxM(cambios: Partial<ContextoMovimiento> = {}): ContextoMovimiento {
  return {
    k_prima: K_PRIMA_M,
    viajes: viajesM(),
    embarques: embarquesM(),
    paquetes: paquetesM(),
    asignaciones: asignacionesM(),
    compras: comprasM(),
    lineas: lineasM(),
    entregas: entregasM(),
    repartos: repartoL2Ene,
    recepciones: recepcionesM(),
    viaje_de_compra: {
      [COMPRA_M.c201]: VIAJE_M.v261001,
      [COMPRA_M.c202]: VIAJE_M.v261001,
      [COMPRA_M.c203]: VIAJE_M.v261001,
      [COMPRA_M.c204]: null,
      [COMPRA_M.c205]: VIAJE_M.v261001,
      [COMPRA_M.c206]: null,
    },
    repartos_por_id: new Map([[REPARTO_BETA_V2, repartoBetaV2()]]),
    nodos: new Map<string, NodoAlcance>(),
    recepciones_vinculadas: new Map([
      [ASIGNACION_M.camisaNovP261102, 200],
      [ASIGNACION_M.pantalonNov261105, 150],
    ]),
    etiquetas_linea: ETIQUETAS_M,
    ...cambios,
  };
}
