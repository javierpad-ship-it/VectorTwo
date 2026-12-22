import { ETIQUETA_ETAPA } from "./etapas";
import { esTipoPago, fechaPagoCorta, montoTexto, redondear2, simboloMoneda } from "./pagos";
import {
  agregarHojaPagos,
  celdaVacia,
  columnaDePago,
  compararMonedas,
  filtrarPagosHoja,
  FILTROS_HOJA_PAGOS_DEFECTO,
  sumarCentavos,
  type BloqueMonedaHojaPagos,
  type CeldaHojaPagos,
  type CeldasPorMes,
  type CompraHojaAgregada,
  type FiltrosHojaPagos,
  type HojaPagosAgregada,
  type ProveedorHojaAgregado,
  type ResumenSinFormaPago,
} from "./pagos-hoja";
import { MONEDAS, TIPOS_PAGO, VENTANA_HOJA_PAGOS_DEFECTO, VENTANAS_HOJA_PAGOS, type Mes, type Moneda, type TipoPago, type VentanaHojaPagos } from "./tipos";
import { ETIQUETA_TIPO_PAGO, type CodigoAvisoPago, type HojaPagosApi, type PagoApi, type PagoHojaApi } from "./tipos-api";

/**
 * Hoja «Pagos comprometidos» (`/compras/pagos`, ficha 08p §4.5): lo que la pantalla necesita además de `agregarHojaPagos` (que es la única que
 * suma). PURO: los filtros de la URL, los textos de celdas y KPIs, el rótulo de cada compra («OC —»), las tarjetas por mes del celular, el aviso
 * de compras sin forma de pago y las partes marcadas como pagadas en esta visita (que dejan de sumar al instante pero siguen en el detalle hasta
 * recargar). Las fechas van con `fechaPagoCorta` (UX 7: nada de `fechaPantalla` en `src/lib`).
 */

// ─── Filtros en la URL ───

export type ParametrosHojaPagos = {
  q: string;
  moneda: Moneda | null;
  tipos: TipoPago[];
  /** «Incluir compras sin OC emitida»: en la URL solo apagado (`sin_oc=0`), como el Flujo. */
  incluirSinOc: boolean;
  /** «Mis compras» (`mio=1`), «Todas» elegido a mano (`mio=0`) o sin elegir (`null`, rige `alcanceInicial`). Un filtro, nunca un permiso. */
  mio: boolean | null;
  /** «Incluir intercompany»: en la URL solo apagado (`intercompany=0`). */
  incluirIntercompany: boolean;
  ventana: VentanaHojaPagos;
  /** E2: «Todo en soles (referencial)» (`moneda=soles`, en lugar de una moneda). Sin tipo de cambio vigente no tiene efecto. */
  enSoles: boolean;
  /** E2: «Mostrar pagados» (`pagados=1`). */
  pagados: boolean;
};

/** El valor de `moneda` en la URL y en el selector para «Todo en soles (referencial)». */
export const MONEDA_EN_SOLES = "soles";

export const PARAMETROS_HOJA_PAGOS_VACIOS: ParametrosHojaPagos = {
  q: "",
  moneda: null,
  tipos: [],
  incluirSinOc: true,
  mio: null,
  incluirIntercompany: true,
  ventana: VENTANA_HOJA_PAGOS_DEFECTO,
  enSoles: false,
  pagados: false,
};

export function leerParametrosHojaPagos(get: (clave: string) => string | null): ParametrosHojaPagos {
  const moneda = get("moneda");
  const ventana = Number(get("ventana"));
  const mio = get("mio");
  const tipos = (get("tipo") ?? "").split(",").filter(esTipoPago);
  return {
    q: get("q") ?? "",
    moneda: (MONEDAS as readonly string[]).includes(moneda ?? "") ? (moneda as Moneda) : null,
    // En el orden del catálogo y sin repetir, para que la URL salga siempre igual.
    tipos: TIPOS_PAGO.filter((t) => tipos.includes(t)),
    incluirSinOc: get("sin_oc") !== "0",
    mio: mio === "1" ? true : mio === "0" ? false : null,
    incluirIntercompany: get("intercompany") !== "0",
    ventana: (VENTANAS_HOJA_PAGOS as readonly number[]).includes(ventana) ? (ventana as VentanaHojaPagos) : VENTANA_HOJA_PAGOS_DEFECTO,
    enSoles: moneda === MONEDA_EN_SOLES,
    pagados: get("pagados") === "1",
  };
}

/** La consulta de la URL (solo lo que no es el valor por defecto). */
export function consultaHojaPagos(p: ParametrosHojaPagos): string {
  const q = new URLSearchParams();
  if (p.mio !== null) q.set("mio", p.mio ? "1" : "0");
  if (p.q.trim() !== "") q.set("q", p.q);
  if (p.enSoles) q.set("moneda", MONEDA_EN_SOLES);
  else if (p.moneda) q.set("moneda", p.moneda);
  if (p.tipos.length > 0) q.set("tipo", p.tipos.join(","));
  if (!p.incluirSinOc) q.set("sin_oc", "0");
  if (!p.incluirIntercompany) q.set("intercompany", "0");
  if (p.ventana !== VENTANA_HOJA_PAGOS_DEFECTO) q.set("ventana", String(p.ventana));
  if (p.pagados) q.set("pagados", "1");
  return q.toString();
}

/** Los filtros de `agregarHojaPagos` con el alcance efectivo (de `alcanceInicial`). */
export const filtrosDeParametros = (p: ParametrosHojaPagos, mias: boolean): FiltrosHojaPagos => ({
  ...FILTROS_HOJA_PAGOS_DEFECTO,
  q: p.q,
  moneda: p.enSoles ? null : p.moneda,
  tipos: p.tipos,
  incluir_sin_oc: p.incluirSinOc,
  mias,
  incluir_intercompany: p.incluirIntercompany,
  ventana: p.ventana,
});

/** «Quitar filtros» se habilita con algún filtro aparte de la búsqueda y del alcance (que «Quitar filtros» conserva, §4.5). */
export const hayFiltrosHojaPagos = (p: ParametrosHojaPagos): boolean =>
  p.moneda !== null || p.enSoles || p.pagados || p.tipos.length > 0 || !p.incluirSinOc || !p.incluirIntercompany || p.ventana !== VENTANA_HOJA_PAGOS_DEFECTO;

/** «Quitar filtros»: conserva la búsqueda y el alcance. */
export const quitarFiltrosHojaPagos = (p: ParametrosHojaPagos): ParametrosHojaPagos => ({ ...PARAMETROS_HOJA_PAGOS_VACIOS, q: p.q, mio: p.mio });

// ─── Partes marcadas en esta visita ───

/**
 * Las partes marcadas (o desmarcadas) desde la hoja, por id, con su estado nuevo. Se aplican sobre la lectura: una parte pagada deja de sumar
 * (`agregarHojaPagos` la excluye) y una desmarcada vuelve a sumar. Al releer la hoja se descartan (la API ya trae la verdad).
 */
export type PartesMarcadas = ReadonlyMap<string, PagoApi>;

/** La hoja con las marcas de la visita aplicadas (conserva compra y mes; los avisos, según `parteActualizada`). */
export function hojaConMarcadas(hoja: HojaPagosApi, marcadas: PartesMarcadas): HojaPagosApi {
  if (marcadas.size === 0) return hoja;
  return { ...hoja, pagos: hoja.pagos.map((p) => (marcadas.has(p.id) ? parteActualizada(p, marcadas.get(p.id)!) : p)) };
}

/**
 * La parte tal como queda tras marcarla o desmarcarla (la respuesta de la API, con la compra de la hoja). QA 8: una parte recién pagada ya no
 * lleva avisos (ni «Fecha ya pasada» ni los de la compra, que siguen en sus partes sin pagar): los avisos de la hoja son de lo que falta pagar.
 * Desmarcada, vuelve con los avisos de la lectura (que se hizo con la parte sin pagar).
 */
export const parteActualizada = (p: PagoHojaApi, nueva: PagoApi): PagoHojaApi => ({ ...p, ...nueva, avisos: nueva.pagado ? [] : p.avisos });

// ─── E2: «Todo en soles (referencial)» ───

/** El tipo de cambio de la hoja (`tc_usd`): S/ por US$ y la versión de Parámetros teóricos de la que sale. */
export type TcUsd = NonNullable<HojaPagosApi["tc_usd"]>;

/** Una parte convertida lleva lo que de verdad se gira: su moneda y su monto. */
type ParteConvertida = PagoHojaApi & { original?: { moneda: Moneda; monto: number } };
export const montoOriginal = (p: PagoHojaApi): { moneda: Moneda; monto: number } | null => (p as ParteConvertida).original ?? null;

/** La hoja con cada parte en dólares convertida a soles (redondeada a centavos): así queda un solo bloque. Las partes en soles no cambian. */
export function hojaEnSoles(hoja: HojaPagosApi, tc: Pick<TcUsd, "valor">): HojaPagosApi {
  return {
    ...hoja,
    pagos: hoja.pagos.map((p): ParteConvertida =>
      p.compra.moneda === "USD" ? { ...p, monto: redondear2(p.monto * tc.valor), original: { moneda: "USD", monto: p.monto }, compra: { ...p.compra, moneda: "PEN" } } : p,
    ),
  };
}

export const TITULO_EN_SOLES = "Todo en soles (referencial)";
/** «al TC teórico S/ 3.50 por US$ (versión 4), referencial» (§4.5). */
export const textoTc = (tc: TcUsd): string => `al TC teórico S/ ${tc.valor.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} por US$ (versión ${tc.version}), referencial`;

/** La parte tal como está en la compra (moneda y monto reales): marcar y desmarcar mandan ESA, nunca la convertida. */
export const parteOriginal = (hoja: HojaPagosApi, marcadas: PartesMarcadas, id: string): PagoHojaApi | null => hojaConMarcadas(hoja, marcadas).pagos.find((p) => p.id === id) ?? null;

// ─── Textos de celdas y KPIs ───

/** `12000.4` → `12,000` (las celdas del cuadro van sin decimales; los KPIs y el detalle, con dos). */
export const montoEntero = (n: number): string => n.toLocaleString("es-PE", { maximumFractionDigits: 0 });

/** Una celda: el total y, si hay, lo sin OC emitida («4,000 sin OC emitida»). `null` si no hay partes. */
export function textoCelda(c: CeldaHojaPagos): { total: string; sinOc: string | null; completo: string } | null {
  if (c.partes === 0) return null;
  const total = montoEntero(c.total);
  const sinOc = c.partes_sin_oc > 0 ? `${montoEntero(c.sin_oc)} sin OC emitida` : null;
  return { total, sinOc, completo: sinOc ? `${total} (${sinOc})` : total };
}

/** Un monto con su moneda y dos decimales: «S/ 12,000.00». */
export const montoConMoneda = (n: number, m: Moneda): string => `${simboloMoneda(m)} ${montoTexto(n)}`;

/** Un KPI: la cifra y la nota «5 partes, de ellas 2 sin OC emitida (S/ 4,000.00)» (decisión 561: «de ellas» sobre el total). */
export function textoKpi(c: CeldaHojaPagos, m: Moneda): { cifra: string; nota: string } {
  const cifra = montoConMoneda(c.total, m);
  if (c.partes === 0) return { cifra, nota: "Ninguna parte" };
  const partes = c.partes === 1 ? "1 parte" : `${c.partes} partes`;
  if (c.partes_sin_oc === 0) return { cifra, nota: partes };
  const deEllas = c.partes === 1 ? "sin OC emitida" : `de ellas ${c.partes_sin_oc} sin OC emitida`;
  return { cifra, nota: `${partes}, ${deEllas} (${montoConMoneda(c.sin_oc, m)})` };
}

export const TITULOS_KPI_PAGOS = {
  vencido: "Vencido sin marcar como pagado",
  este_mes: "Este mes",
  proximos_3_meses: "Próximos 3 meses",
  total_comprometido: "Total comprometido",
} as const;

export const AYUDAS_KPI_PAGOS: Record<keyof typeof TITULOS_KPI_PAGOS, string> = {
  vencido: "Partes con fecha probable anterior a hoy que nadie marcó como pagadas.",
  este_mes: "Lo que falta pagar del mes actual, de hoy en adelante.",
  proximos_3_meses: "Los tres meses siguientes al actual.",
  total_comprometido: "Todo lo que falta pagar: lo vencido, la ventana y lo que cae más adelante.",
};

// ─── Columnas ───

export type ClaveColumnaPagos = "pagado" | "vencido" | "mas_adelante" | Mes;

/** `2026-12` → `dic-26`. */
export function mesCortoPago(mes: Mes): string {
  const r = fechaPagoCorta(`${mes}-01`);
  return r.slice(3);
}

/** La celda de una columna. */
export function celdaDeColumna(c: CeldasPorMes, clave: ClaveColumnaPagos, meses: readonly Mes[]): CeldaHojaPagos {
  if (clave === "pagado") return c.pagado ?? cero();
  if (clave === "vencido") return c.vencido;
  if (clave === "mas_adelante") return c.mas_adelante;
  return c.meses[meses.indexOf(clave)];
}

export const TITULO_PAGADOS = "Pagado (últimos 12 meses)";

export const tituloColumna = (clave: ClaveColumnaPagos): string => (clave === "pagado" ? TITULO_PAGADOS : clave === "vencido" ? "Vencido" : clave === "mas_adelante" ? "Más adelante" : mesCortoPago(clave));

/** Las columnas de cifras: «Pagado» (E2, solo con «Mostrar pagados»), Vencido, un mes por columna y Más adelante. */
export const clavesColumnas = (meses: readonly Mes[], conPagados = false): ClaveColumnaPagos[] => [...(conPagados ? (["pagado"] as const) : []), "vencido", ...meses, "mas_adelante"];

/** La columna donde cae una parte: una pagada, en «Pagado» si se muestra; si no (marcada en esta visita), en la de su fecha probable. */
export function columnaDeParte(p: Pick<PagoApi, "fecha"> & { pagado?: PagoApi["pagado"] }, hoy: string, meses: readonly Mes[], conPagados = false): ClaveColumnaPagos {
  if (conPagados && p.pagado) return "pagado";
  const c = columnaDePago({ fecha: p.fecha, pagado: null }, hoy, meses);
  if (c === "vencido" || c === "mas_adelante") return c;
  return meses[c ?? 0];
}

// ─── Compras y partes ───

/** «C-000202 · OC 4601», «C-000203 · OC —» o «C-000201 · sin OC emitida · negociación» (M4: «OC —» si no tiene número). */
export function rotuloCompraHoja(c: Pick<PagoHojaApi["compra"], "numero" | "numero_oc" | "firme" | "etapa"> & { cancelada?: boolean }): string {
  const oc = `OC ${c.numero_oc ?? "—"}`;
  if (c.cancelada) return `${c.numero} · ${oc} · Compra cancelada`;
  if (c.firme) return `${c.numero} · ${oc}`;
  return `${c.numero}${c.numero_oc ? ` · ${oc}` : ""} · sin OC emitida · ${ETIQUETA_ETAPA[c.etapa].toLocaleLowerCase("es")}`;
}

export const hrefCompraHoja = (compraId: string): string => `/compras/registro?compra=${encodeURIComponent(compraId)}`;

/** «Crédito 2 de 3» o «Contado». */
export const rotuloParteHoja = (p: Pick<PagoApi, "tipo" | "parte" | "partes_del_tipo">): string =>
  p.partes_del_tipo > 1 ? `${ETIQUETA_TIPO_PAGO[p.tipo]} ${p.parte} de ${p.partes_del_tipo}` : ETIQUETA_TIPO_PAGO[p.tipo];

export const ETIQUETA_AVISO_PAGO: Record<CodigoAvisoPago, string> = {
  pago_en_pasado: "Fecha ya pasada",
  pagos_no_cuadran: "Pagos no cuadran",
  costo_incompleto: "Costo incompleto",
  igv_no_disponible: "Sin IGV vigente",
  pago_antes_de_compra: "Antes de la compra",
  adelanto_despues_de_llegada: "Adelanto después de la llegada",
  contado_lejos_de_llegada: "Contado lejos de la llegada",
  credito_lejos_de_llegada: "Crédito lejos de la llegada",
  adelanto_despues_de_credito: "Adelanto después de otro pago",
};

export const textoAvisosParte = (avisos: readonly CodigoAvisoPago[]): string => avisos.map((a) => ETIQUETA_AVISO_PAGO[a]).join(" · ");

/** El estado de una parte en la hoja: «Vencido», «Por pagar» o «Pagado el 20-dic-26». */
export function estadoParteHoja(p: Pick<PagoApi, "pagado" | "fecha">, hoy: string): { texto: string; tono: "aviso" | "neutro" | "exito" } {
  if (p.pagado) return { texto: `Pagado el ${fechaPagoCorta(p.pagado.el)}`, tono: "exito" };
  if (p.fecha < hoy) return { texto: "Vencido", tono: "aviso" };
  return { texto: "Por pagar", tono: "neutro" };
}

/** «Marcó Ana Planner» (quien marcó la parte como pagada); `null` si no se sabe. */
export const textoQuienMarco = (p: Pick<PagoApi, "pagado">): string | null => (p.pagado?.por_nombre ? `Marcó ${p.pagado.por_nombre}` : null);

// ─── Detalle con las partes marcadas en la visita ───

/** Suma una parte pagada a la celda «Pagado» (nunca es «sin OC emitida»: ya se pagó). */
function sumarPagado(celdas: CeldasPorMes, p: PagoHojaApi): void {
  const c = celdas.pagado ?? cero();
  celdas.pagado = { ...c, total: sumarCentavos(c.total, p.monto), partes: c.partes + 1 };
}

/**
 * El detalle proveedor › compra › parte de un bloque, con las partes pagadas que toca mostrar de vuelta en su compra (las marcadas EN ESTA
 * VISITA y, con «Mostrar pagados», las de los últimos 12 meses), sin sumar en lo comprometido. Una compra (o un proveedor) sin nada por pagar
 * aparece con sus celdas en cero. `conCelda` (E2): suma además la celda «Pagado» de cada proveedor y cada compra.
 */
function detalleConPagadas(bloque: BloqueMonedaHojaPagos, pagadas: readonly PagoHojaApi[], nMeses: number, conCelda: boolean): ProveedorHojaAgregado[] {
  if (pagadas.length === 0) return bloque.proveedores;
  const vacias = () => celdasCero(nMeses);
  const proveedores = bloque.proveedores.map((pr) => ({ ...pr, celdas: { ...pr.celdas }, compras: pr.compras.map((c) => ({ ...c, celdas: { ...c.celdas }, partes: [...c.partes] })) }));
  for (const p of pagadas) {
    let pr = proveedores.find((x) => x.proveedor.id === p.compra.proveedor.id);
    if (!pr) {
      pr = { proveedor: p.compra.proveedor, celdas: vacias(), compras: [] };
      proveedores.push(pr);
    }
    let c: CompraHojaAgregada | undefined = pr.compras.find((x) => x.compra.id === p.compra.id);
    if (!c) {
      c = { compra: p.compra, celdas: vacias(), partes: [] };
      pr.compras.push(c);
    }
    if (conCelda) {
      sumarPagado(pr.celdas, p);
      sumarPagado(c.celdas, p);
    }
    c.partes.push(p);
    c.partes.sort((a, b) => a.fecha.localeCompare(b.fecha) || TIPOS_PAGO.indexOf(a.tipo) - TIPOS_PAGO.indexOf(b.tipo));
  }
  return proveedores;
}

/** `filtrarPagosHoja` sin mirar el «pagado» ni si la compra se canceló después: qué partes ya pagadas pasan los demás filtros. */
function filtrarPagadas(pagos: readonly PagoHojaApi[], filtros: FiltrosHojaPagos): PagoHojaApi[] {
  const ids = new Set(filtrarPagosHoja(pagos.map((p) => ({ ...p, pagado: null, compra: { ...p.compra, firme: p.compra.firme || p.compra.cancelada, cancelada: false } })), filtros).map((p) => p.id));
  return pagos.filter((p) => ids.has(p.id));
}

/** Lo que cambia la vista además de los filtros (E2): el TC para verlo todo en soles y si se muestran los pagados. */
export type OpcionesVistaHojaPagos = { enSoles?: Pick<TcUsd, "valor"> | null; pagados?: boolean };

export type VistaHojaPagos = HojaPagosAgregada & { detalle: Map<Moneda, ProveedorHojaAgregado[]>; conPagados: boolean };

/**
 * La hoja agregada y lista para pintar: la agregación (la única que suma) y, por bloque, el detalle con las partes pagadas que toca mostrar. Las
 * marcas de la visita se aplican ANTES de convertir a soles (la API responde en la moneda de la compra).
 */
export function vistaHojaPagos(hoja: HojaPagosApi, marcadas: PartesMarcadas, filtros: FiltrosHojaPagos, opciones: OpcionesVistaHojaPagos = {}): VistaHojaPagos {
  const conMarcas = hojaConMarcadas(hoja, marcadas);
  const base = opciones.enSoles ? hojaEnSoles(conMarcas, opciones.enSoles) : conMarcas;
  const conPagados = opciones.pagados === true;
  const agregada = agregarHojaPagos(base, filtros);
  const pagadas = filtrarPagadas(
    base.pagos.filter((p) => p.pagado !== null && (conPagados || marcadas.has(p.id))),
    filtros,
  );
  // Una moneda cuyas partes visibles están TODAS pagadas no tiene bloque: se arma uno vacío para que sigan a la vista.
  for (const moneda of new Set(pagadas.map((p) => p.compra.moneda))) {
    if (agregada.bloques.some((b) => b.moneda === moneda)) continue;
    agregada.bloques.push({
      moneda,
      kpis: { vencido: cero(), este_mes: cero(), proximos_3_meses: cero(), total_comprometido: cero() },
      filas: (filtros.tipos.length > 0 ? TIPOS_PAGO.filter((t) => filtros.tipos.includes(t)) : [...TIPOS_PAGO]).map((tipo) => ({ tipo, ...celdasCero(agregada.meses.length) })),
      total: celdasCero(agregada.meses.length),
      proveedores: [],
    });
  }
  // QA 9: el bloque armado aquí también va en el orden fijo de monedas (PEN, USD, las demás).
  agregada.bloques.sort((a, b) => compararMonedas(a.moneda, b.moneda));
  const detalle = new Map<Moneda, ProveedorHojaAgregado[]>();
  for (const b of agregada.bloques) {
    const suyas = pagadas.filter((p) => p.compra.moneda === b.moneda);
    if (conPagados) {
      for (const p of suyas) {
        sumarPagado(b.total, p);
        const fila = b.filas.find((f) => f.tipo === p.tipo);
        if (fila) sumarPagado(fila, p);
      }
    }
    detalle.set(b.moneda, detalleConPagadas(b, suyas, agregada.meses.length, conPagados));
  }
  return { ...agregada, detalle, conPagados };
}

const cero = celdaVacia;
const celdasCero = (n: number): CeldasPorMes => ({ vencido: cero(), meses: [...Array(n).keys()].map(cero), mas_adelante: cero(), total: cero() });

// ─── Celular: una tarjeta por mes ───

export const MAX_PROVEEDORES_TARJETA = 5;

export type TarjetaMesPagos = {
  clave: ClaveColumnaPagos;
  titulo: string;
  /** `aaaa-mm` de la tarjeta (para su color); `null` en Vencido, Más adelante y Pagado. */
  mes: Mes | null;
  celda: CeldaHojaPagos;
  porTipo: { tipo: TipoPago; celda: CeldaHojaPagos }[];
  /** Los proveedores con algo en esa columna, de más a menos (hasta 5). */
  proveedores: { proveedor: ProveedorHojaAgregado["proveedor"]; celda: CeldaHojaPagos }[];
  /** Cuántos proveedores más («+N»). */
  mas: number;
};

/**
 * Las tarjetas del celular (§4.5): primero «Vencido», luego los meses de la ventana y «Más adelante»; solo las que tienen algo. Con «Mostrar
 * pagados» (E2), al final va «Pagado», con los proveedores del detalle (`proveedores`: también los que ya no deben nada).
 */
export function tarjetasMesPagos(bloque: BloqueMonedaHojaPagos, meses: readonly Mes[], proveedores: readonly ProveedorHojaAgregado[] = bloque.proveedores): TarjetaMesPagos[] {
  const claves: ClaveColumnaPagos[] = [...clavesColumnas(meses), "pagado"];
  const tarjetas: TarjetaMesPagos[] = [];
  for (const clave of claves) {
    const celda = celdaDeColumna(bloque.total, clave, meses);
    if (!celda || celda.partes === 0) continue;
    const conAlgo = proveedores
      .map((p) => ({ proveedor: p.proveedor, celda: celdaDeColumna(p.celdas, clave, meses) }))
      .filter((p) => p.celda.partes > 0)
      .sort((a, b) => b.celda.total - a.celda.total || a.proveedor.nombre.localeCompare(b.proveedor.nombre, "es"));
    tarjetas.push({
      clave,
      titulo: tituloColumna(clave),
      mes: clave === "pagado" || clave === "vencido" || clave === "mas_adelante" ? null : clave,
      celda,
      porTipo: bloque.filas.map((f) => ({ tipo: f.tipo, celda: celdaDeColumna(f, clave, meses) })).filter((t) => t.celda.partes > 0),
      proveedores: conAlgo.slice(0, MAX_PROVEEDORES_TARJETA),
      mas: Math.max(0, conAlgo.length - MAX_PROVEEDORES_TARJETA),
    });
  }
  return tarjetas;
}

// ─── Aviso de compras sin forma de pago ───

export const HREF_REGISTRO_SIN_FORMA_PAGO = "/compras/registro?forma_pago=sin";

/**
 * «N compras no tienen forma de pago y no están en este cuadro: X con OC emitida (S/ … y US$ …, costo sin IGV) y Y sin OC emitida.»; `null` si
 * no hay ninguna. El valor es el de la API (en las que nunca tuvieron partes, el costo sin IGV) y solo de las firmes.
 */
export function textoAvisoSinFormaPago(r: ResumenSinFormaPago): string | null {
  if (r.total === 0) return null;
  const cabeza = r.total === 1 ? "1 compra no tiene forma de pago y no está en este cuadro" : `${r.total} compras no tienen forma de pago y no están en este cuadro`;
  const valor = r.valor_firmes.length > 0 ? ` (${r.valor_firmes.map((v) => montoConMoneda(v.valor, v.moneda)).join(" y ")}, costo sin IGV)` : "";
  const partes = [r.firmes > 0 ? `${r.firmes} con OC emitida${valor}` : null, r.sin_oc > 0 ? `${r.sin_oc} sin OC emitida` : null].filter(Boolean);
  return `${cabeza}: ${partes.join(" y ")}.`;
}

// ─── Filtros en palabras (primera fila del Excel) ───

export function textoFiltrosHojaPagos(p: ParametrosHojaPagos, mias: boolean, tc: TcUsd | null = null): string {
  const xs: string[] = [];
  if (mias) xs.push("Mis compras");
  if (p.q.trim() !== "") xs.push(`Búsqueda «${p.q.trim()}»`);
  xs.push(p.enSoles && tc ? `${TITULO_EN_SOLES}, ${textoTc(tc)}` : `Moneda: ${p.moneda ?? "todas"}`);
  xs.push(`Tipo: ${p.tipos.length > 0 ? p.tipos.map((t) => ETIQUETA_TIPO_PAGO[t]).join(", ") : "todos"}`);
  xs.push(p.incluirSinOc ? "Con compras sin OC emitida" : "Solo con OC emitida");
  xs.push(p.incluirIntercompany ? "Con intercompany" : "Sin intercompany");
  xs.push(`Ventana: ${p.ventana} meses`);
  if (p.pagados) xs.push("Con lo pagado en los últimos 12 meses");
  return xs.join(" · ");
}
