import type { Rol } from "@/lib/auth/roles";
import { etapaDeCompra } from "./etapas";
import { avisosDeCompra, calcularFormaPago, esTipoPago, ORDEN_TIPO_PAGO, pagosApi, type LineaParaValor, type LlegadasCompra, type ParteGuardada } from "./pagos";
import { puedeDesmarcarPagado, puedeMarcarPagado } from "./permisos";
import { ESTADOS_COMPRA, ESTADOS_QUE_CUENTAN, TIPOS_PAGO, VENTANA_HOJA_PAGOS_DEFECTO, type EstadoCompra, type Mes, type Moneda, type TipoPago, type VentanaHojaPagos } from "./tipos";
import type { CodigoAvisoPago, HojaPagosApi, PagoHojaApi, SinFormaPagoHojaApi } from "./tipos-api";

/**
 * Hoja «Pagos comprometidos» (ficha 08p, §3.6 y §4.5). PURO y sin I/O:
 *  - `armarHojaPagos`: de las compras leídas, las partes SIN PAGAR de las no canceladas (con su compra, firme o sin OC emitida, y los permisos de
 *    quien pregunta) y la lista de compras sin forma de pago. Lo usa `GET /api/compras/pagos`.
 *  - `agregarHojaPagos`: los filtros de la pantalla y la agregación por moneda (un bloque por moneda, NUNCA se suman monedas), tipo y mes, con
 *    «Vencido» (sin pagar con fecha anterior a hoy), la ventana de meses desde el actual (12 por defecto) y «Más adelante». También los KPIs y
 *    el detalle proveedor › compra › parte. Una parte ya pagada (marcada desde la pantalla) no suma en nada.
 *  - `resumenSinFormaPago`: el aviso «N compras no tienen forma de pago…».
 */

// ─── Armar la respuesta de la API ───

/** Una compra tal como la necesita la hoja (la arma el servicio con lo leído). */
export type CompraParaHoja = {
  compra: {
    id: string;
    numero: string;
    numero_oc: string | null;
    estado: string;
    etapa: string | null;
    confirmada_at: string | null;
    origen: string | null;
    moneda: string;
    pagos_con_igv: boolean;
    usuario_nombre: string | null;
    /** E2: para los avisos de fecha (§5.3). */
    fecha_compra?: string | null;
    /** E2: la clave de la hoja `PAGOS` del importador, con el proveedor. */
    referencia?: string | null;
  };
  /** E2: primer y último mes de llegada vigente; sin ellas no hay avisos de llegada. */
  llegadas?: LlegadasCompra | null;
  proveedor: { id: string; nombre: string; es_intercompany: boolean };
  lineas: readonly LineaParaValor[];
  pagos: readonly ParteGuardada[];
  /** «Mis compras» (`compraEsMia`). */
  mia: boolean;
};

const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Orden FIJO de las monedas en la hoja (QA 9, ficha §4.5): PEN primero, luego USD y luego las demás alfabéticamente. Nunca por monto: el
 * bloque de cada moneda queda siempre en el mismo sitio aunque cambien las cifras o los filtros.
 */
const PRIORIDAD_MONEDA: Readonly<Record<string, number>> = { PEN: 0, USD: 1 };
export const compararMonedas = (a: string, b: string): number => (PRIORIDAD_MONEDA[a] ?? 2) - (PRIORIDAD_MONEDA[b] ?? 2) || comparar(a, b);
const estadoDe = (e: string): EstadoCompra => (ESTADOS_COMPRA as readonly string[]).includes(e) ? (e as EstadoCompra) : "confirmada";

/** `(PROVEEDOR, REFERENCIA)` como la compara el importador (`claveCompraImportacion`); `null` sin referencia. */
const claveImportar = (c: CompraParaHoja): string | null => {
  const referencia = (c.compra.referencia ?? "").trim();
  return referencia === "" ? null : `${c.proveedor.nombre.trim().toUpperCase()}|${referencia.toUpperCase()}`;
};

/**
 * `HojaPagosApi`: las partes sin pagar de las compras no canceladas y, con `pagados_desde` (E2), las PAGADAS desde esa fecha real, también de
 * las canceladas (de una cancelada nunca salen partes sin pagar ni va a `sin_forma_pago`). `firme` = estado
 * `confirmada` o `recibida` (`ESTADOS_QUE_CUENTAN`); el resto es «sin OC emitida» (08o). Una compra sin partes va a `sin_forma_pago`, con su
 * valor para pagar calculado con la casilla que tenga (falsa si nunca tuvo partes: en las locales es el costo SIN IGV).
 */
export function armarHojaPagos(compras: readonly CompraParaHoja[], ctx: { hoy: string; igv_pct: number | null; usuario: { rol: Rol }; pagados_desde?: string | null }): HojaPagosApi {
  const pagadosDesde = ctx.pagados_desde ?? null;
  const pagos: PagoHojaApi[] = [];
  const sinForma: SinFormaPagoHojaApi[] = [];
  const porClave = new Map<string, number>();
  for (const c of compras) {
    const clave = claveImportar(c);
    if (clave !== null && estadoDe(c.compra.estado) !== "cancelada") porClave.set(clave, (porClave.get(clave) ?? 0) + 1);
  }
  for (const c of compras) {
    const estado = estadoDe(c.compra.estado);
    const cancelada = estado === "cancelada";
    if (cancelada && pagadosDesde === null) continue;
    const etapa = etapaDeCompra({ estado, etapa: c.compra.etapa, confirmada_at: c.compra.confirmada_at, origen: c.compra.origen });
    const moneda: Moneda = c.compra.moneda === "USD" ? "USD" : "PEN";
    const firme = ESTADOS_QUE_CUENTAN.includes(estado);
    const forma = calcularFormaPago({ partes: c.pagos, con_igv: c.compra.pagos_con_igv, igv_pct: ctx.igv_pct, lineas: c.lineas, etapa, moneda, hoy: ctx.hoy, fecha_compra: c.compra.fecha_compra, llegadas: c.llegadas });
    if (c.pagos.length === 0) {
      if (cancelada) continue;
      sinForma.push({
        compra_id: c.compra.id,
        numero: c.compra.numero,
        numero_oc: c.compra.numero_oc,
        etapa,
        firme,
        proveedor: c.proveedor.nombre,
        referencia: c.compra.referencia ?? null,
        referencia_repetida: (porClave.get(claveImportar(c) ?? "") ?? 0) > 1,
        moneda,
        valor_para_pagar: forma.valor_para_pagar,
        mia: c.mia,
      });
      continue;
    }
    const deCompra = avisosDeCompra(forma);
    const deParte = new Map<string, CodigoAvisoPago[]>();
    for (const a of forma.avisos) if (a.pago_id !== null) deParte.set(a.pago_id, [...(deParte.get(a.pago_id) ?? []), a.codigo]);
    const compra: PagoHojaApi["compra"] = {
      id: c.compra.id,
      numero: c.compra.numero,
      numero_oc: c.compra.numero_oc,
      etapa,
      firme,
      cancelada,
      moneda,
      proveedor: c.proveedor,
      registrada_por: c.compra.usuario_nombre,
      mia: c.mia,
      con_igv: c.compra.pagos_con_igv,
      cuadre: forma.cuadre,
      puede_marcar: puedeMarcarPagado(ctx.usuario.rol, { estado, etapa }),
      puede_desmarcar: puedeDesmarcarPagado(ctx.usuario.rol),
    };
    for (const p of pagosApi(c.pagos, ctx.hoy)) {
      if (p.pagado !== null) {
        if (pagadosDesde !== null && p.pagado.el >= pagadosDesde) pagos.push({ ...p, compra, mes: p.pagado.el.slice(0, 7), avisos: [] });
        continue;
      }
      if (cancelada) continue;
      const avisos: CodigoAvisoPago[] = [...(deParte.get(p.id) ?? []), ...deCompra];
      pagos.push({ ...p, compra, mes: p.fecha.slice(0, 7), avisos });
    }
  }
  pagos.sort(
    (a, b) =>
      comparar(a.fecha, b.fecha) ||
      comparar(a.compra.proveedor.nombre, b.compra.proveedor.nombre) ||
      comparar(a.compra.numero, b.compra.numero) ||
      ORDEN_TIPO_PAGO[a.tipo] - ORDEN_TIPO_PAGO[b.tipo] ||
      a.parte - b.parte,
  );
  sinForma.sort((a, b) => comparar(a.proveedor, b.proveedor) || comparar(a.numero, b.numero));
  return { hoy: ctx.hoy, pagos, sin_forma_pago: sinForma, ...(pagadosDesde === null ? {} : { pagados_desde: pagadosDesde }) };
}

// ─── Agregación de la pantalla ───

export type FiltrosHojaPagos = {
  /** Proveedor, compra (`C-000202`) u OC. */
  q: string;
  /** `null` = todas (un bloque por moneda). */
  moneda: Moneda | null;
  /** Vacío = los tres tipos. */
  tipos: readonly TipoPago[];
  /** «Incluir compras sin OC emitida» (encendido por defecto, como el Flujo y la 08o). */
  incluir_sin_oc: boolean;
  /** «Mis compras». */
  mias: boolean;
  /** «Incluir intercompany» (encendido). */
  incluir_intercompany: boolean;
  /** Meses desde el actual: 6, 12 o 18. */
  ventana: VentanaHojaPagos;
};

export const FILTROS_HOJA_PAGOS_DEFECTO: FiltrosHojaPagos = {
  q: "",
  moneda: null,
  tipos: [],
  incluir_sin_oc: true,
  mias: false,
  incluir_intercompany: true,
  ventana: VENTANA_HOJA_PAGOS_DEFECTO,
};

/** Una celda: el total, cuánto de eso es sin OC emitida y cuántas partes hay detrás. */
export type CeldaHojaPagos = { total: number; sin_oc: number; partes: number; partes_sin_oc: number };

/** Las columnas del cuadro: Vencido, un mes por columna de la ventana, Más adelante y Total. */
export type CeldasPorMes = {
  /** E2 («Mostrar pagados»): lo pagado en los últimos 12 meses. Informativo: nunca está en `total` ni en los KPIs. Ausente si no se muestra. */
  pagado?: CeldaHojaPagos;
  vencido: CeldaHojaPagos;
  meses: CeldaHojaPagos[];
  mas_adelante: CeldaHojaPagos;
  total: CeldaHojaPagos;
};

export type FilaTipoHojaPagos = CeldasPorMes & { tipo: TipoPago };
export type CompraHojaAgregada = { compra: PagoHojaApi["compra"]; celdas: CeldasPorMes; partes: PagoHojaApi[] };
export type ProveedorHojaAgregado = { proveedor: PagoHojaApi["compra"]["proveedor"]; celdas: CeldasPorMes; compras: CompraHojaAgregada[] };

export type KpisHojaPagos = {
  /** Sin pagar con fecha anterior a hoy («Vencido sin marcar como pagado»). */
  vencido: CeldaHojaPagos;
  /** Lo que falta pagar del mes actual, de hoy en adelante. */
  este_mes: CeldaHojaPagos;
  /** Los tres meses siguientes al actual. */
  proximos_3_meses: CeldaHojaPagos;
  /** Todo lo sin pagar (también lo vencido y lo que cae fuera de la ventana). */
  total_comprometido: CeldaHojaPagos;
};

export type BloqueMonedaHojaPagos = {
  moneda: Moneda;
  kpis: KpisHojaPagos;
  /** Una fila por tipo (los tres, o los del filtro), en el orden adelanto · contado · crédito. */
  filas: FilaTipoHojaPagos[];
  /** La fila «Total». */
  total: CeldasPorMes;
  /** Proveedores (de más a menos comprometido) › compras › partes, con las mismas columnas. */
  proveedores: ProveedorHojaAgregado[];
};

export type HojaPagosAgregada = {
  hoy: string;
  mes_actual: Mes;
  /** Las columnas de mes de la ventana (`aaaa-mm`), desde el actual. */
  meses: Mes[];
  /** Un bloque por moneda con algo comprometido, primero el de más monto. */
  bloques: BloqueMonedaHojaPagos[];
  /** Las partes que pasaron los filtros (las sin pagar; las ya marcadas no). */
  partes: PagoHojaApi[];
};

/** `aaaa-mm` + `n` meses. */
export function sumarMeses(mes: Mes, n: number): Mes {
  const [a, m] = mes.split("-").map(Number);
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** Los `ventana` meses desde el de `hoy`. */
export const mesesDeVentana = (hoy: string, ventana: number): Mes[] => [...Array(ventana).keys()].map((i) => sumarMeses(hoy.slice(0, 7), i));

/** Dónde cae una parte SIN PAGAR: `vencido` (fecha < hoy), el índice de su mes en la ventana o `mas_adelante`. `null` si está pagada. */
export function columnaDePago(p: Pick<PagoHojaApi, "fecha" | "pagado">, hoy: string, meses: readonly Mes[]): "vencido" | "mas_adelante" | number | null {
  if (p.pagado !== null) return null;
  if (p.fecha < hoy) return "vencido";
  const i = meses.indexOf(p.fecha.slice(0, 7));
  if (i >= 0) return i;
  return "mas_adelante";
}

/** Las partes que pasan los filtros (sin las ya pagadas ni, E2, las de una compra cancelada: una desmarcada ya no se debe). */
export function filtrarPagosHoja(pagos: readonly PagoHojaApi[], f: FiltrosHojaPagos): PagoHojaApi[] {
  const q = f.q.trim().toLocaleLowerCase("es");
  const tipos = new Set(f.tipos.filter(esTipoPago));
  return pagos.filter((p) => {
    if (p.pagado !== null || p.compra.cancelada) return false;
    if (f.moneda !== null && p.compra.moneda !== f.moneda) return false;
    if (tipos.size > 0 && !tipos.has(p.tipo)) return false;
    if (!f.incluir_sin_oc && !p.compra.firme) return false;
    if (f.mias && !p.compra.mia) return false;
    if (!f.incluir_intercompany && p.compra.proveedor.es_intercompany) return false;
    if (q !== "") {
      const texto = `${p.compra.proveedor.nombre} ${p.compra.numero} ${p.compra.numero_oc ?? ""}`.toLocaleLowerCase("es");
      if (!texto.includes(q)) return false;
    }
    return true;
  });
}

export const celdaVacia = (): CeldaHojaPagos => ({ total: 0, sin_oc: 0, partes: 0, partes_sin_oc: 0 });
const celdasVacias = (n: number): CeldasPorMes => ({ vencido: celdaVacia(), meses: [...Array(n).keys()].map(celdaVacia), mas_adelante: celdaVacia(), total: celdaVacia() });
/** Suma en centavos para no arrastrar error de coma flotante. */
export const sumarCentavos = (a: number, b: number) => Math.round(a * 100 + b * 100) / 100;

function sumarEn(c: CeldaHojaPagos, p: PagoHojaApi): void {
  c.total = sumarCentavos(c.total, p.monto);
  c.partes += 1;
  if (!p.compra.firme) {
    c.sin_oc = sumarCentavos(c.sin_oc, p.monto);
    c.partes_sin_oc += 1;
  }
}

function acumular(celdas: CeldasPorMes, p: PagoHojaApi, columna: "vencido" | "mas_adelante" | number): void {
  if (columna === "vencido") sumarEn(celdas.vencido, p);
  else if (columna === "mas_adelante") sumarEn(celdas.mas_adelante, p);
  else sumarEn(celdas.meses[columna], p);
  sumarEn(celdas.total, p);
}

/**
 * La hoja agregada con los filtros (R-20 a R-24): un bloque por moneda (nunca se suman), las filas por tipo, el total y el detalle por proveedor,
 * con las columnas Vencido · meses de la ventana · Más adelante · Total y los cuatro KPIs. Lo sin OC emitida va dentro de cada celda (`sin_oc`).
 */
export function agregarHojaPagos(hoja: Pick<HojaPagosApi, "hoy" | "pagos">, filtros: FiltrosHojaPagos = FILTROS_HOJA_PAGOS_DEFECTO): HojaPagosAgregada {
  const { hoy } = hoja;
  const mesActual = hoy.slice(0, 7);
  const meses = mesesDeVentana(hoy, filtros.ventana);
  const proximos = new Set([1, 2, 3].map((n) => sumarMeses(mesActual, n)));
  const partes = filtrarPagosHoja(hoja.pagos, filtros);
  const tipos: TipoPago[] = filtros.tipos.length > 0 ? TIPOS_PAGO.filter((t) => filtros.tipos.includes(t)) : [...TIPOS_PAGO];

  type Trabajo = { bloque: BloqueMonedaHojaPagos; porTipo: Map<TipoPago, FilaTipoHojaPagos>; porProveedor: Map<string, ProveedorHojaAgregado & { porCompra: Map<string, CompraHojaAgregada> }> };
  const porMoneda = new Map<Moneda, Trabajo>();
  for (const p of partes) {
    const columna = columnaDePago(p, hoy, meses);
    if (columna === null) continue;
    let t = porMoneda.get(p.compra.moneda);
    if (!t) {
      const porTipo = new Map(tipos.map((tipo): [TipoPago, FilaTipoHojaPagos] => [tipo, { tipo, ...celdasVacias(meses.length) }]));
      t = {
        bloque: {
          moneda: p.compra.moneda,
          kpis: { vencido: celdaVacia(), este_mes: celdaVacia(), proximos_3_meses: celdaVacia(), total_comprometido: celdaVacia() },
          filas: [...porTipo.values()],
          total: celdasVacias(meses.length),
          proveedores: [],
        },
        porTipo,
        porProveedor: new Map(),
      };
      porMoneda.set(p.compra.moneda, t);
    }
    const { bloque } = t;
    const fila = t.porTipo.get(p.tipo);
    if (fila) acumular(fila, p, columna);
    acumular(bloque.total, p, columna);

    const mes = p.fecha.slice(0, 7);
    if (columna === "vencido") sumarEn(bloque.kpis.vencido, p);
    else if (mes === mesActual) sumarEn(bloque.kpis.este_mes, p);
    else if (proximos.has(mes)) sumarEn(bloque.kpis.proximos_3_meses, p);
    sumarEn(bloque.kpis.total_comprometido, p);

    let prov = t.porProveedor.get(p.compra.proveedor.id);
    if (!prov) {
      prov = { proveedor: p.compra.proveedor, celdas: celdasVacias(meses.length), compras: [], porCompra: new Map() };
      t.porProveedor.set(p.compra.proveedor.id, prov);
    }
    acumular(prov.celdas, p, columna);
    let compra = prov.porCompra.get(p.compra.id);
    if (!compra) {
      compra = { compra: p.compra, celdas: celdasVacias(meses.length), partes: [] };
      prov.porCompra.set(p.compra.id, compra);
    }
    acumular(compra.celdas, p, columna);
    compra.partes.push(p);
  }

  const bloques = [...porMoneda.values()].map(({ bloque, porProveedor }) => ({
    ...bloque,
    proveedores: [...porProveedor.values()]
      .map(({ porCompra, ...prov }) => ({ ...prov, compras: [...porCompra.values()].sort((a, b) => b.celdas.total.total - a.celdas.total.total || comparar(a.compra.numero, b.compra.numero)) }))
      .sort((a, b) => b.celdas.total.total - a.celdas.total.total || comparar(a.proveedor.nombre, b.proveedor.nombre)),
  }));
  bloques.sort((a, b) => compararMonedas(a.moneda, b.moneda));
  return { hoy, mes_actual: mesActual, meses, bloques, partes };
}

/** El aviso «N compras no tienen forma de pago…»: cuántas, cuántas con OC emitida (con su valor por moneda) y cuántas sin OC emitida. */
export type ResumenSinFormaPago = {
  total: number;
  firmes: number;
  sin_oc: number;
  /** Valor de las firmes por moneda (costo sin IGV en las que nunca tuvieron partes); las que no tienen valor calculable no suman. */
  valor_firmes: { moneda: Moneda; valor: number }[];
};

export function resumenSinFormaPago(lista: readonly Pick<SinFormaPagoHojaApi, "firme" | "moneda" | "valor_para_pagar" | "mia">[], f: Pick<FiltrosHojaPagos, "mias" | "moneda"> = { mias: false, moneda: null }): ResumenSinFormaPago {
  const filtradas = lista.filter((s) => (!f.mias || s.mia) && (f.moneda === null || s.moneda === f.moneda));
  const firmes = filtradas.filter((s) => s.firme);
  const porMoneda = new Map<Moneda, number>();
  for (const s of firmes) if (s.valor_para_pagar !== null) porMoneda.set(s.moneda, sumarCentavos(porMoneda.get(s.moneda) ?? 0, s.valor_para_pagar));
  return {
    total: filtradas.length,
    firmes: firmes.length,
    sin_oc: filtradas.length - firmes.length,
    valor_firmes: [...porMoneda.entries()].map(([moneda, valor]) => ({ moneda, valor })).sort((a, b) => compararMonedas(a.moneda, b.moneda)),
  };
}
