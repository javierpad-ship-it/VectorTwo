import "server-only";
import { leerAgrupadoresDeCompras } from "@/lib/compras/consultas";
import { pendientesPorEntrega } from "@/lib/compras/pendientes";
import { HITOS_CONFIRMABLES, type HitoConfirmable } from "@/lib/compras/agrupadores/tipos";
import type { EstadoCompra } from "@/lib/compras/tipos";
import { CacheDireccion } from "@/lib/direccion/cache";
import { leerConfiguracion, leerRegistrosCompras, leerStockFlujo } from "@/lib/flujo/consultas";
import { ingresosPorFila, type ResolverMarcas } from "@/lib/flujo/ingresos";
import { stockDelFlujo, stockPorFila } from "@/lib/flujo/stock";
import { construirConfigFlujo } from "@/lib/marcas/gml/flujo";
import { error as errorRespuesta } from "@/lib/api/respuestas";
import { falla, fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { leerNumerosOc } from "./consultas";
import { avisoInfantil, estadoLogistico, esGeneroInfantilSinSubgenero, mesesPuente, stockLamina, type CandidataLlegada, type HechoAgrupacion, type StockAgrupacion } from "./stock";
import type { StockLaminaApi } from "./tipos-api";

/**
 * Lecturas del stock y las llegadas de la mesa (ficha 07j §5.6, E1b). Solo servidor. Reutiliza el flujo de M8 sin cambiar su comportamiento:
 * `leerStockFlujo` + `stockPorFila` (stock de CD + tiendas activas del cierre de `k'`, con la misma ubicación por fila que el flujo) y
 * `leerRegistrosCompras` + `ingresosPorFila` con `estados = borrador, confirmada y recibida` (B4). El número de OC lo lee `consultas.ts`; los
 * embarques, `leerAgrupadoresDeCompras` de Compras (si falla, las líneas quedan sin embarque y «por embarcar»).
 *
 * El resultado es el MISMO para todas las láminas (se filtra por GML después): se cachea 60 s por (carga de `k'`, día), así abrir láminas seguidas
 * o exportar no relee las compras. Confirmar un ingreso se ve, como mucho, un minuto después.
 */

/** Estados de compra que ve la mesa: los borradores entran como «estimado» (spec §6.2). */
export const ESTADOS_MESA: readonly EstadoCompra[] = ["borrador", "confirmada", "recibida"];
/** Sin tope de horizonte: la mesa reparte en «a dic» y «después» por su cuenta. */
const SIN_TOPE = "9999-12";

export type ContextoStock = {
  /** Mes del stock publicado (`aaaa-mm`). */
  kPrima: string;
  hoy: string;
  puente: string[];
  stockPorGml: Map<string, HechoAgrupacion[]>;
  recepcionesPorGml: Map<string, (HechoAgrupacion & { periodo: string })[]>;
  candidatasPorGml: Map<string, CandidataLlegada[]>;
  /** Lotes sin reparto guardado (un lote en borrador sin reparto incluido): no se reparten, se informan. */
  sinReparto: { lineas: number; unidades: number };
  /** Líneas cuya marca o agrupación no se resuelve (`sin_clave` de M8) y stock que el reparto no ubica. */
  sinClave: { lineas: number; unidades: number; stock: number };
  /** Unidades pendientes de líneas infantiles sin subgénero (supuesto de Q4, `esGeneroInfantilSinSubgenero`). */
  pendientesInfantilSinSubgenero: number;
};

export type EntradaContextoStock = {
  hoy: string;
  kPrimaHoy: string;
  cargas: Readonly<Record<string, string>>;
  /** GML → código de su género (para el aviso infantil). */
  codigoGeneroDeGml: (gmlId: string) => string | null;
  codigoGenero: (generoId: string) => string | null;
  nombreGml: (gmlId: string) => string | null;
};

const sinDatos = (contexto: string): Salida<never> => {
  console.error(`[${contexto}]: respuesta sin la forma esperada`);
  return falla(errorRespuesta("No se pudo leer el stock y las llegadas. Vuelve a intentarlo.", 500));
};

const cacheStock = new CacheDireccion<ContextoStock>(60_000, 4);

export function vaciarCacheStockMesa(): void {
  cacheStock.vaciar();
}

function empujar<T>(m: Map<string, T[]>, k: string, v: T): void {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
}

/** El contexto de stock y llegadas de hoy; `null` si el mes `k'` no tiene carga (no debería pasar: `k'` sale de las cargas publicadas). */
export async function leerContextoStock(d: Db, e: EntradaContextoStock): Promise<Salida<ContextoStock | null>> {
  const cargaId = e.cargas[e.kPrimaHoy];
  if (!cargaId) return listo(null);
  const clave = `${cargaId}|${e.hoy}`;
  let fallo: Salida<never> | null = null;
  const r = await cacheStock.obtener<true>(clave, async () => {
    const x = await cargar(d, e, cargaId);
    if (x.respuesta) {
      fallo = x;
      return { data: null, error: true };
    }
    return { data: x.data, error: null };
  });
  if (r.error || !r.data) return fallo ?? listo(null);
  return listo(r.data);
}

async function cargar(d: Db, e: EntradaContextoStock, cargaId: string): Promise<Salida<ContextoStock>> {
  const [configuracion, stockJson, registros, ocs, agrupadores] = await Promise.all([
    leerConfiguracion(d),
    leerStockFlujo(d, cargaId),
    leerRegistrosCompras(d, { estados: ESTADOS_MESA }),
    leerNumerosOc(d, ESTADOS_MESA),
    leerAgrupadoresDeCompras(d),
  ]);
  if (configuracion.error) return fallaDb(configuracion.error, "mesa: leer la configuración de marcas");
  if (!configuracion.data) return sinDatos("mesa: leer la configuración de marcas");
  if (stockJson.error) return fallaDb(stockJson.error, "mesa: leer el stock publicado");
  if (!stockJson.data) return sinDatos("mesa: leer el stock publicado");
  if (registros.error) return fallaDb(registros.error, "mesa: leer las compras");
  if (!registros.data) return sinDatos("mesa: leer las compras");
  if (ocs.error) return fallaDb(ocs.error, "mesa: leer los números de OC");
  if (agrupadores.error) console.error("[mesa] embarques no disponibles: las llegadas quedan sin embarque");

  const c = configuracion.data;
  const config = construirConfigFlujo(c.gml.estado, c.equivalencias.map((x) => ({ id: x.id, genero_mundo_linea_id: x.genero_mundo_linea_id })));
  const unidadDe = (id: string) => config.unidadDe.get(id) ?? id;
  const resolver: ResolverMarcas = { unidadDeMarca: unidadDe, agrupacionDeMarca: (id) => config.marcas.get(unidadDe(id))?.agrupacion_marca_id ?? null };
  const nombreMarca = new Map(c.gml.estado.marcas.map((m) => [m.id, m.nombre]));
  const marcaDe = (id: string | null): string | null => (id ? (nombreMarca.get(id) ?? null) : null);

  // Stock de `k'` por GML × agrupación (CD + tiendas activas, sin negativos).
  const mes = stockPorFila(stockJson.data, config);
  const stockPorGml = new Map<string, HechoAgrupacion[]>();
  for (const f of mes.filas.values()) empujar(stockPorGml, f.gml_id, { gml_id: f.gml_id, agrupacion_marca_id: f.agrupacion_marca_id, unidades: stockDelFlujo(f) });

  // Ingresos con borradores (B4).
  const reg = registros.data;
  const ing = ingresosPorFila({ ...reg, kPrima: e.kPrimaHoy, hasta: SIN_TOPE, resolver, estados: ESTADOS_MESA });

  // Embarques de cada entrega.
  const embarques = new Map(agrupadores.data.embarques.map((x) => [x.id, x]));
  const asignaciones = new Map<string, { embarque_id: string; unidades: number }[]>();
  for (const a of agrupadores.data.asignaciones) empujar(asignaciones, a.entrega_id, { embarque_id: a.embarque_id, unidades: a.unidades });
  const unidadesEntrega = new Map(reg.entregas.map((x) => [x.id, x.unidades]));
  const hito = (h: string | null): HitoConfirmable | null => HITOS_CONFIRMABLES.find((x) => x === h) ?? null;

  const recepcionesPorGml = new Map<string, (HechoAgrupacion & { periodo: string })[]>();
  const candidatasPorGml = new Map<string, CandidataLlegada[]>();
  for (const f of ing.filas.values()) {
    for (const [periodo, u] of f.recepciones_por_mes) empujar(recepcionesPorGml, f.gml_id, { gml_id: f.gml_id, agrupacion_marca_id: f.agrupacion_marca_id, unidades: u, periodo });
    for (const cand of f.candidatas) {
      const asig = asignaciones.get(cand.entrega_id) ?? [];
      const embs = asig.flatMap((a) => embarques.get(a.embarque_id) ?? []);
      const asignadas = asig.reduce((s, a) => s + a.unidades, 0);
      const codigos = [...new Set(embs.map((x) => x.codigo))].sort();
      empujar(candidatasPorGml, f.gml_id, {
        gml_id: f.gml_id,
        agrupacion_marca_id: f.agrupacion_marca_id,
        periodo: cand.periodo,
        vencida: cand.vencida,
        pendiente: cand.pendiente,
        compra_numero: cand.compra_numero,
        numero_oc: ocs.data.get(cand.compra_id) ?? null,
        embarque: codigos.length ? codigos.join(", ") : null,
        marca: marcaDe(cand.marca_parte_id) ?? marcaDe(cand.marca_id),
        gml: e.nombreGml(f.gml_id),
        estado: estadoLogistico({
          estadoCompra: cand.estado,
          embarques: embs.map((x) => ({ hito_confirmado: hito(x.hito_confirmado), recibido: x.estado === "recibido" })),
          sinAsignar: asignadas < (unidadesEntrega.get(cand.entrega_id) ?? 0),
        }),
      });
    }
  }

  // Pendiente de líneas enteras (lotes sin reparto, sin clave, infantiles sin subgénero).
  const compras = new Map(reg.compras.map((x) => [x.id, x]));
  const entregasDe = new Map<string, typeof reg.entregas[number][]>();
  for (const x of reg.entregas) empujar(entregasDe, x.linea_id, x);
  const recepcionesDe = new Map<string, typeof reg.recepciones[number][]>();
  for (const x of reg.recepciones) empujar(recepcionesDe, x.linea_id, x);
  const lineaPorId = new Map(reg.lineas.map((x) => [x.id, x]));
  const pendienteDe = (lineaId: string): number => {
    const l = lineaPorId.get(lineaId);
    if (!l) return 0;
    return pendientesPorEntrega(l, entregasDe.get(l.id) ?? [], recepcionesDe.get(l.id) ?? []).entregas.reduce((s, x) => s + Math.max(0, x.pendiente), 0);
  };
  const sinReparto = { lineas: ing.sin_reparto.length, unidades: ing.sin_reparto.reduce((s, id) => s + pendienteDe(id), 0) };
  const sinClave = { lineas: ing.sin_clave.length, unidades: ing.sin_clave.reduce((s, id) => s + pendienteDe(id), 0), stock: Math.max(0, mes.sin_clave.stock) };
  let infantil = 0;
  for (const l of reg.lineas) {
    const compra = compras.get(l.compra_id);
    if (!compra || !ESTADOS_MESA.includes(compra.estado) || !l.activo) continue;
    const codigos = l.genero_mundo_linea_id ? [e.codigoGeneroDeGml(l.genero_mundo_linea_id)] : (l.alcance.generos ?? []).map(e.codigoGenero);
    if (codigos.some(esGeneroInfantilSinSubgenero)) infantil += Math.max(0, l.unidades - l.unidades_recibidas - l.unidades_canceladas);
  }

  return listo({
    kPrima: e.kPrimaHoy,
    hoy: e.hoy,
    puente: mesesPuente(e.kPrimaHoy, e.hoy),
    stockPorGml,
    recepcionesPorGml,
    candidatasPorGml,
    sinReparto,
    sinClave,
    pendientesInfantilSinSubgenero: infantil,
  });
}

// ─── Una lámina ───

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (m: string): string => `${MESES[Number(m.slice(5, 7)) - 1] ?? m.slice(5, 7)} de ${m.slice(0, 4)}`;
const u = (n: number): string => `${n.toLocaleString("es-PE")} u`;

/**
 * Nota de los meses puente cuya venta no se descuenta (§5.6), o `null` si no hay. Sin proyección en trabajo, porque no hay de dónde leerla; con
 * proyección, porque ningún registro suyo trae esos meses (no son de `Y` ni de `Y+1`).
 */
export function notaPuente(meses: readonly string[], hayProyeccion: boolean, anio: number): string | null {
  if (meses.length === 0) return null;
  const lista = meses.map(nombreMes).join(", ");
  return hayProyeccion
    ? `La venta proyectada de ${lista} aún no se descuenta: la proyección de ${anio} no trae esos meses.`
    : `No se descuenta la venta proyectada de ${lista}: no hay proyección en trabajo del año que la traiga.`;
}

/** El rótulo de la columna (§5.6): el mes en curso suma lo recibido pero no descuenta su venta. */
export const rotuloStock = (hoy: string): string => `Stock hoy (est.): incluye lo recibido en ${nombreMes(hoy.slice(0, 7))}; no descuenta la venta de ${nombreMes(hoy.slice(0, 7))}.`;

/**
 * Stock y llegadas de una lámina (§5.6) con el contexto de hoy: por agrupación (para `AgrupacionLaminaApi`) y la cabecera `StockLaminaApi`.
 * `null` si no hay contexto (sin stock publicado que leer): los campos quedan nulos.
 */
export function stockDeLamina(a: {
  contexto: ContextoStock | null;
  anio: number;
  gmlIds: readonly string[];
  agrupaciones: readonly string[];
  unidadesSiguiente: ReadonlyMap<string, number>;
  ventaPuente: readonly HechoAgrupacion[];
  /** Meses puente cuya venta no se pudo descontar. */
  puenteSinVenta: readonly string[];
  /** Hay proyección en trabajo del año (cambia el motivo de la nota de `puenteSinVenta`). */
  hayProyeccion: boolean;
  esInfantil: boolean;
}): { cabecera: StockLaminaApi; porAgrupacion: Map<string, StockAgrupacion> } | null {
  const c = a.contexto;
  if (!c) return null;
  const gml = new Set(a.gmlIds);
  const de = <T>(m: ReadonlyMap<string, readonly T[]>): T[] => a.gmlIds.flatMap((g) => m.get(g) ?? []);
  const candidatas = de(c.candidatasPorGml);
  const infantil = avisoInfantil({ esInfantil: a.esInfantil, candidatasDeLaLamina: candidatas.length, pendientesInfantilSinSubgenero: c.pendientesInfantilSinSubgenero });
  const r = stockLamina({
    anio: a.anio,
    kPrima: c.kPrima,
    hoy: c.hoy,
    gmlIds: gml,
    agrupaciones: a.agrupaciones,
    stock: de(c.stockPorGml),
    recepciones: de(c.recepcionesPorGml),
    ventaPuente: a.ventaPuente,
    candidatas,
    unidadesSiguiente: a.unidadesSiguiente,
    avisoInfantil: infantil,
  });
  const notas: string[] = [];
  const nota = notaPuente(a.puenteSinVenta, a.hayProyeccion, a.anio);
  if (nota) notas.push(nota);
  if (c.sinReparto.lineas > 0) {
    const lotes = c.sinReparto.lineas === 1 ? "1 lote" : `${c.sinReparto.lineas} lotes`;
    notas.push(`${u(c.sinReparto.unidades)} de ${lotes} sin reparto guardado (en todas las compras): no se reparten por agrupación y no están en estas llegadas.`);
  }
  if (c.sinClave.lineas > 0 || c.sinClave.stock > 0) notas.push(`Unidades sin agrupación de marca resoluble (no se reparten): ${u(c.sinClave.unidades)} por llegar y ${u(c.sinClave.stock)} de stock, en toda la cadena.`);
  if (r.fuera_de_tabla.stock_hoy > 0 || r.fuera_de_tabla.llegadas > 0) notas.push(`De agrupaciones inactivas (fuera de la tabla): ${u(r.fuera_de_tabla.stock_hoy)} de stock y ${u(r.fuera_de_tabla.llegadas)} por llegar.`);
  if (infantil) notas.push("Las compras infantiles aún no tienen subgénero en Vector2: no aparecen llegadas.");
  return {
    cabecera: { k_prima: c.kPrima, hoy: c.hoy, puente: [...c.puente], puente_sin_venta: [...a.puenteSinVenta], rotulo: rotuloStock(c.hoy), aviso_infantil: infantil, total: r.total, notas },
    porAgrupacion: r.porAgrupacion,
  };
}
