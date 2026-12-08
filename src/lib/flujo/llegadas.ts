import { veSoloSusGmEnLlegadas, type Rol } from "@/lib/auth/roles";
import { pendientesPorEntrega } from "@/lib/compras/pendientes";
import type { EntregaRegistro, EstadoCompra, EtapaCompra, LineaRegistro, Mes, RecepcionRegistro } from "@/lib/compras/tipos";
import { repartirEntero } from "@/lib/proyeccion/reparto";
import { claveDeFila, sumarMes, type ClaveFila } from "./filas";
import type { EntregaCandidata, ParteSinFila, RecibidaCandidata } from "./ingresos";
import { ESTADOS_COMPRA_POSIBLES } from "./tipos";
import {
  ESTADOS_LLEGADA,
  ORDEN_ESTADO_LLEGADA,
  type CuadreLlegadasApi,
  type EstadoLlegada,
  type LlegadaApi,
  type TotalesLlegadasApi,
} from "./tipos-api";

/**
 * Llegadas de mercadería de las filas del flujo (ficha 08h §2.10, §3.2 y §4.5; T3b, adelantada antes de las etapas). PURO: sin Supabase y sin
 * reloj (`hoy` y `k'` entran como argumento).
 *
 * NO recalcula el flujo: parte de lo que `ingresosPorFila` ya ubicó en cada fila (las entregas firmes pendientes `EntregaCandidata`, las
 * posibles de la pasada aparte con los borradores y las recepciones por tramo `RecibidaCandidata`) y solo las PARTE por embarque o paquete:
 * una llegada es la entrega entera si no está en un embarque; si lo está, lo asignado a cada embarque o paquete más el resto suelto. El pendiente
 * de la fila se reparte entre las partes con `repartirEntero` y el pendiente de cada parte como peso, así que `Σ` partes = pendiente de la fila
 * exactamente y el cuadre R-21 con «En camino» y «Por confirmar» se mantiene por construcción.
 *
 * El pendiente de cada parte es el ESPEJO de `pendientesPorParte` (08e, `compras/agrupadores/movimiento.ts`): el flujo no puede importar los
 * agrupadores (ficha 08 §0.8, `tests/flujo.estatico.test.ts`), así que se repite aquí la misma regla sobre `pendientesPorEntrega` v4 (que sí se
 * comparte): las recepciones con `asignacion_id` cubren su asignación, las dirigidas a la parte suelta cubren esa parte, y lo heredado (FIFO)
 * cubre las asignaciones en el orden de 08b-1 (mes de ingreso del embarque, código del embarque, código del paquete) y la parte suelta al final.
 */

const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ─── Entrada ───

export type EmbarqueParaLlegadas = {
  id: string;
  codigo: string;
  estado: string;
  /** Mes de ingreso al stock del embarque (la columna generada de `compra_embarques`; solo para MOSTRAR: el flujo ubica por la entrega). */
  mes_ingreso: Mes;
  /** Ingreso CD. */
  fecha_llegada_estimada: string;
  fecha_ingreso_estimada: string | null;
  fecha_llegada_real: string | null;
};

/** `mes_ingreso`: el ingreso propio del paquete (nulo = hereda el del embarque). */
export type PaqueteParaLlegadas = { id: string; codigo: string; embarque_id: string; mes_ingreso: Mes | null; fecha_ingreso_estimada: string | null };

/** Una asignación ACTIVA de una entrega a un embarque (y quizá a un paquete). */
export type AsignacionParaLlegadas = { id: string; entrega_id: string; embarque_id: string; paquete_id: string | null; unidades: number };

export type AgrupadoresParaLlegadas = {
  embarques: readonly EmbarqueParaLlegadas[];
  paquetes: readonly PaqueteParaLlegadas[];
  asignaciones: readonly AsignacionParaLlegadas[];
};

/** Una fila del flujo con lo que sus llegadas necesitan (ya filtrada por quien pregunta). */
export type FilaParaLlegadas = ClaveFila & {
  /** Entregas firmes pendientes de la fila (`FilaCalculada.entregas`). */
  firmes: readonly EntregaCandidata[];
  /** Entregas posibles (`FilaCalculada.posibles`). */
  posibles: readonly EntregaCandidata[];
  /** Recepciones por tramo (`FilaCalculada.recibidas`). */
  recibidas: readonly RecibidaCandidata[];
  /** Entregas de compras canceladas (solo si se pidieron). */
  canceladas?: readonly EntregaCandidata[];
  /** `resumen.en_camino`, `resumen.por_confirmar` y `resumen.posibles` de la fila (lo que muestra la lista). */
  en_camino: number;
  por_confirmar: number;
  posibles_total: number;
};

/** Cómo nombrar lo que la API muestra (lo arma el servicio con el catálogo). */
export type NombresLlegadas = {
  marca(id: string | null): string | null;
  agrupacion(id: string): string;
  gml(fila: ClaveFila): string;
  equivalencia(fila: ClaveFila): string | null;
  numeroOc(compraId: string): string | null;
  /** 08h: la etapa de la compra (`etapaDeCompra`); opcional para los dobles de prueba anteriores a 08h (sin ella, `null`). */
  etapa?(compraId: string): EtapaCompra | null;
};

export type EntradaLlegadas = {
  k_prima: Mes;
  /** Último mes del horizonte. */
  hasta: Mes;
  /** Hoy en Lima (`aaaa-mm-dd`): decide «Retrasado». */
  hoy: string;
  filas: readonly FilaParaLlegadas[];
  /** Las líneas, entregas y recepciones de las compras de las filas (para partir por embarque). */
  registros: { lineas: readonly LineaRegistro[]; entregas: readonly EntregaRegistro[]; recepciones: readonly RecepcionRegistro[] };
  agrupadores: AgrupadoresParaLlegadas;
  /**
   * Partes pendientes sin fila (firmes y posibles) del alcance: no entran en ninguna fila ni en el cuadre. `de_toda_la_red`: un lote sin GML que
   * no se pudo acotar al filtro pedido (ver `sinFilaEnAlcance`); se cuenta igual y se rotula aparte.
   */
  sin_fila: readonly ParteSinFilaLlegadas[];
  /** `canceladas`: con OC emitida; `desestimadas` (08h): antes de la OC. Sin `desestimadas`, vale lo que diga `canceladas`. */
  incluir: { recibidas: boolean; canceladas: boolean; desestimadas?: boolean };
  nombres: NombresLlegadas;
};

export type ResultadoLlegadas = { llegadas: LlegadaApi[]; totales: TotalesLlegadasApi; cuadre: CuadreLlegadasApi };

// ─── Estado (§2.10, R-22) ───

export type EntradaEstadoLlegada = {
  estado_compra: EstadoCompra;
  /** 08h: la etapa de la compra. Ausente o nula: un borrador se lee como `negociacion` y una cancelada como `cancelada`. */
  etapa?: EtapaCompra | null;
  /** Pendiente de la parte (0 en una recibida). */
  pendiente: number;
  /** Mes de la entrega `≤ k'`. */
  vencida: boolean;
  /** El embarque de la parte, si está en uno. */
  embarque: Pick<EmbarqueParaLlegadas, "estado" | "fecha_llegada_estimada"> | null;
  /** Hoy en Lima (`aaaa-mm-dd`). */
  hoy: string;
};

/**
 * El estado de una llegada, con la precedencia de §2.10: cancelada (desestimada si se canceló antes de la OC) > posible (antes de la OC: la
 * etapa de la compra, de negociación a aprobación SA) > recibida (pendiente 0) > vencida
 * por cerrar (mes `≤ k'` con pendiente) > en un embarque (retrasado si su Ingreso CD ya pasó, decisión 232 y la misma regla que la insignia de
 * 08f; si no, embarque planificado o en tránsito) > OC emitida sin embarque. Un embarque cancelado no da estado (no debería tener asignaciones
 * activas): la parte se lee como sin embarque.
 */
export function estadoLlegada(x: EntradaEstadoLlegada): EstadoLlegada {
  if (x.estado_compra === "cancelada") return x.etapa === "desestimada" ? "desestimada" : "cancelada";
  if (ESTADOS_COMPRA_POSIBLES.includes(x.estado_compra)) {
    const e = x.etapa;
    return e === "propuesta" || e === "aprobacion_jpa" || e === "aprobacion_sa" ? e : "negociacion";
  }
  if (x.pendiente <= 0) return "recibida";
  if (x.vencida) return "vencida_por_cerrar";
  if (x.embarque && x.embarque.estado !== "cancelado") {
    if (x.embarque.fecha_llegada_estimada < x.hoy) return "retrasado";
    return x.embarque.estado === "planificado" ? "embarque_planificado" : "en_transito";
  }
  return "oc_sin_embarque";
}

/** Orden por defecto (§4.5, R-25): fecha de llegada ascendente; a igual mes, el orden del recorrido; después la compra y el id (estable). */
export function compararLlegadas(a: LlegadaApi, b: LlegadaApi): number {
  return (
    comparar(a.fecha_llegada, b.fecha_llegada) ||
    ORDEN_ESTADO_LLEGADA[a.estado] - ORDEN_ESTADO_LLEGADA[b.estado] ||
    comparar(a.numero, b.numero) ||
    comparar(a.id, b.id)
  );
}

export const ordenarLlegadas = (l: readonly LlegadaApi[]): LlegadaApi[] => [...l].sort(compararLlegadas);

// ─── Quién ve qué (decisión 297, R-25) ───

/**
 * Las filas cuyas llegadas ve el usuario: el comprador, solo las de sus GM (combinaciones género × mundo de M1b, `esDeSusGm`); gerente de
 * compras, planner y admin, todas. Regla de PRESENTACIÓN (no de seguridad): el servicio la aplica antes de armar las llegadas y el cuadre se
 * hace sobre las mismas filas, para que también le cierre al comprador. `ocultas` = filas del alcance que no ve; `sin_gm` = comprador sin GM.
 */
export function filasVisiblesPorRol<T>(filas: readonly T[], usuario: { rol: Rol; tiene_gm: boolean }, esDeSusGm: (fila: T) => boolean): { visibles: T[]; ocultas: number; sin_gm: boolean } {
  if (!veSoloSusGmEnLlegadas(usuario.rol)) return { visibles: [...filas], ocultas: 0, sin_gm: false };
  const visibles = usuario.tiene_gm ? filas.filter(esDeSusGm) : [];
  return { visibles, ocultas: filas.length - visibles.length, sin_gm: !usuario.tiene_gm };
}

// ─── Partes de una entrega ───

/** Una parte de una entrega: lo asignado a un embarque (y quizá a un paquete) o el resto suelto, con su pendiente como peso. */
export type ParteDeEntrega = { asignacion_id: string | null; embarque_id: string | null; paquete_id: string | null; pendiente: number };

const SUELTA_ENTERA: ParteDeEntrega[] = [{ asignacion_id: null, embarque_id: null, paquete_id: null, pendiente: 1 }];

function agrupar<T>(items: readonly T[], clave: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = clave(it);
    const l = m.get(k);
    if (l) l.push(it);
    else m.set(k, [it]);
  }
  return m;
}

/**
 * Las partes de cada entrega de UNA línea (espejo de `pendientesPorParte` de 08e; ver el encabezado). Una entrega sin asignaciones activas es
 * una sola parte suelta. El pendiente de cada parte solo se usa como peso para repartir el pendiente de la fila.
 */
export function partesDeLinea(
  linea: Pick<LineaRegistro, "unidades" | "unidades_canceladas">,
  entregas: readonly EntregaRegistro[],
  recepciones: readonly RecepcionRegistro[],
  asignacionesDeEntrega: ReadonlyMap<string, readonly AsignacionParaLlegadas[]>,
  agrupadores: { embarque: ReadonlyMap<string, EmbarqueParaLlegadas>; paquete: ReadonlyMap<string, PaqueteParaLlegadas> },
): Map<string, ParteDeEntrega[]> {
  const salida = new Map<string, ParteDeEntrega[]>();
  if (!entregas.some((e) => (asignacionesDeEntrega.get(e.id) ?? []).length > 0)) {
    for (const e of entregas) salida.set(e.id, SUELTA_ENTERA);
    return salida;
  }
  const res = pendientesPorEntrega(linea, entregas, recepciones);
  const recepcion = new Map(recepciones.map((r) => [r.id, r]));
  for (const fe of res.entregas) {
    const asigs = [...(asignacionesDeEntrega.get(fe.id) ?? [])].sort((a, b) => {
      const ea = agrupadores.embarque.get(a.embarque_id);
      const eb = agrupadores.embarque.get(b.embarque_id);
      const ka = [ea?.mes_ingreso ?? "", ea?.codigo ?? "", agrupadores.paquete.get(a.paquete_id ?? "")?.codigo ?? "", a.id];
      const kb = [eb?.mes_ingreso ?? "", eb?.codigo ?? "", agrupadores.paquete.get(b.paquete_id ?? "")?.codigo ?? "", b.id];
      for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return comparar(ka[i], kb[i]);
      return 0;
    });
    if (asigs.length === 0) {
      salida.set(fe.id, SUELTA_ENTERA);
      continue;
    }
    const deEntrega = new Set(asigs.map((a) => a.id));
    const dirigidoA = new Map<string, number>();
    let dirigidoSuelto = 0;
    let heredado = 0;
    for (const x of res.asignaciones) {
      if (x.entrega_id !== fe.id) continue;
      const r = recepcion.get(x.recepcion_id);
      if (r?.entrega_id === fe.id && r.asignacion_id && deEntrega.has(r.asignacion_id)) dirigidoA.set(r.asignacion_id, (dirigidoA.get(r.asignacion_id) ?? 0) + x.unidades);
      else if (r?.entrega_id === fe.id && !r.asignacion_id) dirigidoSuelto += x.unidades;
      else heredado += x.unidades;
    }
    const recibidas = new Map<string, number>();
    for (const a of asigs) {
      const exacto = Math.min(a.unidades, dirigidoA.get(a.id) ?? 0);
      heredado += (dirigidoA.get(a.id) ?? 0) - exacto;
      recibidas.set(a.id, exacto);
    }
    const capacidadSuelta = Math.max(0, fe.unidades - asigs.reduce((s, a) => s + a.unidades, 0));
    const exactoSuelto = Math.min(capacidadSuelta, dirigidoSuelto);
    heredado += dirigidoSuelto - exactoSuelto;
    for (const a of asigs) {
      const ya = recibidas.get(a.id) ?? 0;
      const toma = Math.min(a.unidades - ya, heredado);
      recibidas.set(a.id, ya + toma);
      heredado -= toma;
    }
    const recibidasSuelta = exactoSuelto + Math.min(capacidadSuelta - exactoSuelto, heredado);
    const partes: ParteDeEntrega[] = asigs.map((a) => ({ asignacion_id: a.id, embarque_id: a.embarque_id, paquete_id: a.paquete_id, pendiente: Math.max(0, a.unidades - (recibidas.get(a.id) ?? 0)) }));
    if (capacidadSuelta > 0) partes.push({ asignacion_id: null, embarque_id: null, paquete_id: null, pendiente: Math.max(0, capacidadSuelta - recibidasSuelta) });
    salida.set(fe.id, partes);
  }
  return salida;
}

/**
 * Reparte `unidades` de una entrega en una fila entre sus partes, con el pendiente de cada parte como peso (`repartirEntero`: la suma es exacta).
 * Si ninguna parte tiene pendiente (datos incoherentes), todo va a la parte suelta o, si no la hay, a la primera. Devuelve solo las partes con
 * unidades.
 */
export function repartirEnPartes(unidades: number, partes: readonly ParteDeEntrega[]): { parte: ParteDeEntrega; unidades: number }[] {
  if (partes.length === 0 || unidades <= 0) return [];
  if (partes.length === 1) return [{ parte: partes[0], unidades }];
  let pesos = partes.map((p) => p.pendiente);
  if (pesos.every((w) => w <= 0)) {
    const suelta = partes.findIndex((p) => p.asignacion_id === null);
    pesos = partes.map((_, i) => (i === (suelta >= 0 ? suelta : 0) ? 1 : 0));
  }
  const repartidas = repartirEntero(unidades, pesos) ?? [];
  return partes.map((parte, i) => ({ parte, unidades: repartidas[i] ?? 0 })).filter((x) => x.unidades > 0);
}

// ─── Armar las llegadas ───

const totalesVacios = (): TotalesLlegadasApi => ({
  por_estado: Object.fromEntries(ESTADOS_LLEGADA.map((e) => [e, 0])) as Record<EstadoLlegada, number>,
  firme_pendiente: 0,
  recibidas_sin_publicar: 0,
  posibles: 0,
  en_camino: 0,
  por_confirmar: 0,
  fuera_horizonte: { firmes: 0, posibles: 0 },
  sin_fila: { firmes: 0, posibles: 0, lotes: 0 },
});

/** Totales y cuadre vacíos (una fila oculta para el comprador, o sin llegadas). */
export const llegadasVacias = (): ResultadoLlegadas => ({ llegadas: [], totales: totalesVacios(), cuadre: { en_camino_totales: 0, por_confirmar_totales: 0, posibles_totales: 0, cuadra: true } });

// ─── Sin fila: qué partes entran según quién pregunta y qué filtró ───

export type ParteSinFilaLlegadas = ParteSinFila & { firme: boolean; de_toda_la_red?: boolean };

/** Lo que se sabe del lote de una parte sin GML: el alcance guardado de su línea (`barrer_marca`; vacío = toda la red). */
export type AlcanceLote = { generos?: readonly string[]; mundos?: readonly string[]; lineas?: readonly string[] };

/** El filtro de nodo pedido (árbol de la lista y/o `grupo`), ya reducido a ids de género, mundo y línea. Vacío = sin filtro. */
export type FiltroNodoLlegadas = { genero_id?: string; mundo_id?: string; linea_id?: string };

/**
 * Si una parte SIN GML (un lote sin reparto guardado) entra en la sección «Sin fila» y cómo (hallazgos de qa y seguridad sobre 3ef1344):
 *   - quien ve solo sus GM (`veSoloSusGmEnLlegadas`, el comprador): NUNCA. Un lote sin reparto no tiene GM, así que no se puede afirmar que
 *     sea suyo; antes se contaba en cualquier grupo y le mostraba unidades de otros GM (decisión 297).
 *   - los demás, sin filtro de nodo: entra (es la vista de toda la red).
 *   - los demás, con filtro de nodo: entra si el alcance del lote lo admite. Si el alcance nombra géneros, mundos o líneas y alguno excluye al
 *     filtro, el lote no puede caer ahí y no entra. Si el alcance no restringe lo filtrado, no se sabe dónde caerá: entra rotulado
 *     «de toda la red» (`de_toda_la_red`), para no esconder unidades por llegar pero sin sumarlas como propias del grupo sin avisar.
 * Devuelve `null` si no entra.
 */
export function sinFilaEnAlcance(
  alcance: AlcanceLote | null,
  filtro: FiltroNodoLlegadas,
  veSoloSusGm: boolean,
): { de_toda_la_red: boolean } | null {
  if (veSoloSusGm) return null;
  const pares: [string | undefined, readonly string[] | undefined][] = [
    [filtro.genero_id, alcance?.generos],
    [filtro.mundo_id, alcance?.mundos],
    [filtro.linea_id, alcance?.lineas],
  ];
  const filtrado = pares.filter(([f]) => f !== undefined);
  if (filtrado.length === 0) return { de_toda_la_red: false };
  for (const [f, lista] of filtrado) if (lista && lista.length > 0 && !lista.includes(f as string)) return null;
  // El alcance admite el filtro; solo es «del grupo» con certeza si lo nombra en TODOS los niveles filtrados.
  const nombrado = filtrado.every(([f, lista]) => lista !== undefined && lista.length > 0 && lista.includes(f as string));
  return { de_toda_la_red: !nombrado };
}

/** Mes de ingreso con que el flujo ubica una entrega pendiente: la vencida, en `k'+1` (ingresos.ts). */
const mesDeIngreso = (periodo: Mes, kPrima: Mes): Mes => (periodo <= kPrima ? sumarMes(kPrima, 1) : periodo);

/**
 * Las llegadas de las filas dadas con sus totales y su cuadre (R-21). Dentro del horizonte (mes de ingreso `≤ hasta`) y sobre las mismas filas:
 * `Σ` firmes pendientes + recibidas en mes sin publicar = `Σ en_camino`; `Σ` vencidas por cerrar = `Σ por_confirmar`; `Σ` posibles =
 * `Σ posibles_total`. Lo que ingresa después de `hasta` va a `fuera_horizonte` y lo sin fila a `sin_fila`: ninguno entra en las igualdades.
 * Las recibidas en meses publicados y las canceladas solo se DEVUELVEN si `incluir` las pide (nunca entran en el cuadre). Orden por defecto.
 */
export function armarLlegadas(e: EntradaLlegadas): ResultadoLlegadas {
  const embarque = new Map(e.agrupadores.embarques.map((x) => [x.id, x]));
  const paquete = new Map(e.agrupadores.paquetes.map((x) => [x.id, x]));
  const asignacion = new Map(e.agrupadores.asignaciones.map((x) => [x.id, x]));
  const asignacionesDeEntrega = agrupar(e.agrupadores.asignaciones, (a) => a.entrega_id);
  const linea = new Map(e.registros.lineas.map((l) => [l.id, l]));
  const entregasDeLinea = agrupar(e.registros.entregas, (x) => x.linea_id);
  const recepcionesDeLinea = agrupar(e.registros.recepciones, (x) => x.linea_id);
  const partesMemo = new Map<string, Map<string, ParteDeEntrega[]>>();
  const partesDe = (lineaId: string, entregaId: string): readonly ParteDeEntrega[] => {
    let m = partesMemo.get(lineaId);
    if (!m) {
      const l = linea.get(lineaId);
      m = l ? partesDeLinea(l, entregasDeLinea.get(lineaId) ?? [], recepcionesDeLinea.get(lineaId) ?? [], asignacionesDeEntrega, { embarque, paquete }) : new Map();
      partesMemo.set(lineaId, m);
    }
    return m.get(entregaId) ?? SUELTA_ENTERA;
  };

  const totales = totalesVacios();
  const porId = new Map<string, LlegadaApi>();
  const agregar = (ll: LlegadaApi, visible: boolean) => {
    if (!visible) return;
    const previa = porId.get(ll.id);
    if (previa) {
      previa.unidades += ll.unidades;
      previa.pendiente += ll.pendiente;
      if ((ll.fecha_llegada_dia ?? "") > (previa.fecha_llegada_dia ?? "")) previa.fecha_llegada_dia = ll.fecha_llegada_dia;
    } else porId.set(ll.id, ll);
  };

  const ubicacion = (parte: ParteDeEntrega | null, periodoEntrega: Mes) => {
    const emb = parte?.embarque_id ? embarque.get(parte.embarque_id) : undefined;
    const paq = parte?.paquete_id ? paquete.get(parte.paquete_id) : undefined;
    if (!emb) return { embarque: null, emb: null, paquete: null, fecha_llegada: periodoEntrega, fecha_llegada_dia: null };
    return {
      emb,
      embarque: { id: emb.id, codigo: emb.codigo, estado: emb.estado },
      paquete: paq ? { id: paq.id, codigo: paq.codigo } : null,
      fecha_llegada: paq?.mes_ingreso ?? emb.mes_ingreso,
      fecha_llegada_dia: paq?.fecha_ingreso_estimada ?? emb.fecha_llegada_real ?? emb.fecha_ingreso_estimada ?? emb.fecha_llegada_estimada,
    };
  };

  for (const fila of e.filas) {
    const clave = claveDeFila(fila);
    const base = (c: { compra_id: string; compra_numero: string; linea_id: string; entrega_id: string; tipo: LlegadaApi["tipo"]; proveedor_nombre: string; marca_original_id: string | null; tallas: string }) => ({
      compra_id: c.compra_id,
      numero: c.compra_numero,
      numero_oc: e.nombres.numeroOc(c.compra_id),
      proveedor: c.proveedor_nombre,
      etapa: e.nombres.etapa?.(c.compra_id) ?? null,
      linea_id: c.linea_id,
      entrega_id: c.entrega_id,
      tipo: c.tipo,
      marca: e.nombres.marca(c.marca_original_id),
      agrupacion_marca: e.nombres.agrupacion(fila.agrupacion_marca_id),
      gml: e.nombres.gml(fila),
      equivalencia: e.nombres.equivalencia(fila),
      gml_id: fila.gml_id,
      equivalencia_id: fila.equivalencia_id,
      agrupacion_marca_id: fila.agrupacion_marca_id,
      tallas: c.tallas,
    });

    // Firmes pendientes y posibles: cada entrega de la fila, partida por embarque.
    const pendientes = (lista: readonly EntregaCandidata[], clase: "firme" | "posible" | "cancelada") => {
      for (const c of lista) {
        const fuera = mesDeIngreso(c.periodo, e.k_prima) > e.hasta;
        const unidadesFila = clase === "cancelada" ? c.unidades : c.pendiente;
        for (const { parte, unidades } of repartirEnPartes(unidadesFila, partesDe(c.linea_id, c.entrega_id))) {
          const u = ubicacion(parte, c.periodo);
          const estado = estadoLlegada({ estado_compra: c.estado, etapa: e.nombres.etapa?.(c.compra_id) ?? null, pendiente: clase === "cancelada" ? 0 : unidades, vencida: c.vencida, embarque: u.emb, hoy: e.hoy });
          const ll: LlegadaApi = {
            id: `${clase}|${c.entrega_id}|${clave}|${c.marca_original_id ?? ""}|${parte.asignacion_id ?? "suelta"}`,
            ...base(c),
            llegada_esperada: c.periodo,
            fecha_llegada: u.fecha_llegada,
            fecha_llegada_dia: u.fecha_llegada_dia,
            unidades,
            pendiente: clase === "cancelada" ? 0 : unidades,
            firme: clase === "firme",
            estado,
            embarque: u.embarque,
            paquete: u.paquete,
            vencida: clase !== "cancelada" && c.vencida,
            fuera_horizonte: fuera,
            recibida: null,
          };
          if (clase === "firme") {
            if (fuera) totales.fuera_horizonte.firmes += unidades;
            else {
              totales.firme_pendiente += unidades;
              if (estado === "vencida_por_cerrar") totales.por_confirmar += unidades;
            }
          } else if (clase === "posible") {
            if (fuera) totales.fuera_horizonte.posibles += unidades;
            else totales.posibles += unidades;
          }
          agregar(ll, clase !== "cancelada" || (estado === "desestimada" ? (e.incluir.desestimadas ?? e.incluir.canceladas) : e.incluir.canceladas));
        }
      }
    };
    pendientes(fila.firmes, "firme");
    pendientes(fila.posibles, "posible");
    if (e.incluir.canceladas && fila.canceladas) pendientes(fila.canceladas, "cancelada");

    // Recibidas: por tramo de recepción; las de un mes sin publicar suman en «En camino» y se ven siempre.
    for (const r of fila.recibidas) {
      const sinPublicar = r.recibida_periodo > e.k_prima;
      const fuera = sinPublicar && r.recibida_periodo > e.hasta;
      const asig = r.asignacion_id ? asignacion.get(r.asignacion_id) : undefined;
      const emb = asig ? embarque.get(asig.embarque_id) : undefined;
      const paq = asig?.paquete_id ? paquete.get(asig.paquete_id) : undefined;
      const ll: LlegadaApi = {
        id: `recibida|${r.entrega_id}|${clave}|${r.marca_original_id ?? ""}|${r.recibida_periodo}|${r.cerrada ? "c" : "r"}|${r.asignacion_id ?? "suelta"}`,
        ...base(r),
        llegada_esperada: r.periodo_entrega,
        fecha_llegada: r.recibida_periodo,
        fecha_llegada_dia: r.fecha_recepcion || null,
        unidades: r.unidades,
        pendiente: 0,
        firme: !ESTADOS_COMPRA_POSIBLES.includes(r.estado) && r.estado !== "cancelada",
        estado: estadoLlegada({ estado_compra: r.estado, etapa: e.nombres.etapa?.(r.compra_id) ?? null, pendiente: 0, vencida: false, embarque: null, hoy: e.hoy }),
        embarque: emb ? { id: emb.id, codigo: emb.codigo, estado: emb.estado } : null,
        paquete: paq ? { id: paq.id, codigo: paq.codigo } : null,
        vencida: false,
        fuera_horizonte: fuera,
        recibida: { periodo: r.recibida_periodo, cerrada: r.cerrada, mes_sin_publicar: sinPublicar },
      };
      if (sinPublicar) {
        if (fuera) totales.fuera_horizonte.firmes += r.unidades;
        else totales.recibidas_sin_publicar += r.unidades;
      }
      agregar(ll, sinPublicar || e.incluir.recibidas);
    }
  }

  // Sin fila: aparte, solo totales.
  const lotes = new Set<string>();
  const lotesRed = new Set<string>();
  const red = { firmes: 0, posibles: 0, lotes: 0 };
  for (const p of e.sin_fila) {
    if (p.firme) totales.sin_fila.firmes += p.unidades;
    else totales.sin_fila.posibles += p.unidades;
    lotes.add(p.linea_id);
    if (p.de_toda_la_red) {
      if (p.firme) red.firmes += p.unidades;
      else red.posibles += p.unidades;
      lotesRed.add(p.linea_id);
    }
  }
  totales.sin_fila.lotes = lotes.size;
  if (lotesRed.size > 0) totales.sin_fila.de_toda_la_red = { ...red, lotes: lotesRed.size };

  totales.en_camino = totales.firme_pendiente + totales.recibidas_sin_publicar;
  const llegadas = ordenarLlegadas([...porId.values()]);
  for (const ll of llegadas) totales.por_estado[ll.estado] += ll.unidades;

  const suma = (f: (x: FilaParaLlegadas) => number) => e.filas.reduce((a, x) => a + f(x), 0);
  const en_camino_totales = suma((x) => x.en_camino);
  const por_confirmar_totales = suma((x) => x.por_confirmar);
  const posibles_totales = suma((x) => x.posibles_total);
  return {
    llegadas,
    totales,
    cuadre: {
      en_camino_totales,
      por_confirmar_totales,
      posibles_totales,
      cuadra: totales.en_camino === en_camino_totales && totales.por_confirmar === por_confirmar_totales && totales.posibles === posibles_totales,
    },
  };
}
