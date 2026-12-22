import { ETIQUETA_ETAPA } from "./etapas";
import { esTipoPago, fechaPagoCorta, montoTexto, simboloMoneda } from "./pagos";
import {
  agregarHojaPagos,
  columnaDePago,
  compararMonedas,
  filtrarPagosHoja,
  FILTROS_HOJA_PAGOS_DEFECTO,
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
};

export const PARAMETROS_HOJA_PAGOS_VACIOS: ParametrosHojaPagos = {
  q: "",
  moneda: null,
  tipos: [],
  incluirSinOc: true,
  mio: null,
  incluirIntercompany: true,
  ventana: VENTANA_HOJA_PAGOS_DEFECTO,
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
  };
}

/** La consulta de la URL (solo lo que no es el valor por defecto). */
export function consultaHojaPagos(p: ParametrosHojaPagos): string {
  const q = new URLSearchParams();
  if (p.mio !== null) q.set("mio", p.mio ? "1" : "0");
  if (p.q.trim() !== "") q.set("q", p.q);
  if (p.moneda) q.set("moneda", p.moneda);
  if (p.tipos.length > 0) q.set("tipo", p.tipos.join(","));
  if (!p.incluirSinOc) q.set("sin_oc", "0");
  if (!p.incluirIntercompany) q.set("intercompany", "0");
  if (p.ventana !== VENTANA_HOJA_PAGOS_DEFECTO) q.set("ventana", String(p.ventana));
  return q.toString();
}

/** Los filtros de `agregarHojaPagos` con el alcance efectivo (de `alcanceInicial`). */
export const filtrosDeParametros = (p: ParametrosHojaPagos, mias: boolean): FiltrosHojaPagos => ({
  ...FILTROS_HOJA_PAGOS_DEFECTO,
  q: p.q,
  moneda: p.moneda,
  tipos: p.tipos,
  incluir_sin_oc: p.incluirSinOc,
  mias,
  incluir_intercompany: p.incluirIntercompany,
  ventana: p.ventana,
});

/** «Quitar filtros» se habilita con algún filtro aparte de la búsqueda y del alcance (que «Quitar filtros» conserva, §4.5). */
export const hayFiltrosHojaPagos = (p: ParametrosHojaPagos): boolean =>
  p.moneda !== null || p.tipos.length > 0 || !p.incluirSinOc || !p.incluirIntercompany || p.ventana !== VENTANA_HOJA_PAGOS_DEFECTO;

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

export type ClaveColumnaPagos = "vencido" | "mas_adelante" | Mes;

/** `2026-12` → `dic-26`. */
export function mesCortoPago(mes: Mes): string {
  const r = fechaPagoCorta(`${mes}-01`);
  return r.slice(3);
}

/** La celda de una columna. */
export function celdaDeColumna(c: CeldasPorMes, clave: ClaveColumnaPagos, meses: readonly Mes[]): CeldaHojaPagos {
  if (clave === "vencido") return c.vencido;
  if (clave === "mas_adelante") return c.mas_adelante;
  return c.meses[meses.indexOf(clave)];
}

export const tituloColumna = (clave: ClaveColumnaPagos): string => (clave === "vencido" ? "Vencido" : clave === "mas_adelante" ? "Más adelante" : mesCortoPago(clave));

/** La columna donde cae una parte (también una ya pagada en esta visita: la de su fecha probable). */
export function columnaDeParte(p: Pick<PagoApi, "fecha">, hoy: string, meses: readonly Mes[]): ClaveColumnaPagos {
  const c = columnaDePago({ fecha: p.fecha, pagado: null }, hoy, meses);
  if (c === "vencido" || c === "mas_adelante") return c;
  return meses[c ?? 0];
}

// ─── Compras y partes ───

/** «C-000202 · OC 4601», «C-000203 · OC —» o «C-000201 · sin OC emitida · negociación» (M4: «OC —» si no tiene número). */
export function rotuloCompraHoja(c: Pick<PagoHojaApi["compra"], "numero" | "numero_oc" | "firme" | "etapa">): string {
  const oc = `OC ${c.numero_oc ?? "—"}`;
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

// ─── Detalle con las partes marcadas en la visita ───

/**
 * El detalle proveedor › compra › parte de un bloque, con las partes pagadas EN ESTA VISITA de vuelta en su compra (como «Pagado el …», sin
 * sumar): siguen a la vista hasta recargar, con [Desmarcar] si se puede. Una compra (o un proveedor) que quedó sin nada por pagar aparece con
 * sus celdas en cero. Las partes que no pasan los filtros (sin contar el «pagado») no vuelven.
 */
export function detalleConMarcadas(
  bloque: BloqueMonedaHojaPagos,
  hoja: HojaPagosApi,
  marcadas: PartesMarcadas,
  filtros: FiltrosHojaPagos,
  meses: readonly Mes[],
): ProveedorHojaAgregado[] {
  const pagadas = filtrarPagosHojaSinPagado(
    hoja.pagos.filter((p) => marcadas.get(p.id)?.pagado && p.compra.moneda === bloque.moneda),
    filtros,
  );
  if (pagadas.length === 0) return bloque.proveedores;
  const vacias = () => celdasCero(meses.length);
  const proveedores = bloque.proveedores.map((pr) => ({ ...pr, compras: pr.compras.map((c) => ({ ...c, partes: [...c.partes] })) }));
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
    c.partes.push(p);
    c.partes.sort((a, b) => a.fecha.localeCompare(b.fecha) || TIPOS_PAGO.indexOf(a.tipo) - TIPOS_PAGO.indexOf(b.tipo));
  }
  return proveedores;
}

/** `filtrarPagosHoja` sin mirar el «pagado»: para saber si una parte marcada en la visita pasa los filtros. */
function filtrarPagosHojaSinPagado(pagos: readonly PagoHojaApi[], filtros: FiltrosHojaPagos): PagoHojaApi[] {
  const ids = new Set(filtrarPagosHoja(pagos.map((p) => ({ ...p, pagado: null })), filtros).map((p) => p.id));
  return pagos.filter((p) => ids.has(p.id));
}

/** La hoja agregada y lista para pintar: la agregación (la única que suma) y, por bloque, el detalle con las partes marcadas en la visita. */
export function vistaHojaPagos(hoja: HojaPagosApi, marcadas: PartesMarcadas, filtros: FiltrosHojaPagos): HojaPagosAgregada & { detalle: Map<Moneda, ProveedorHojaAgregado[]> } {
  const conMarcas = hojaConMarcadas(hoja, marcadas);
  const agregada = agregarHojaPagos(conMarcas, filtros);
  const detalle = new Map<Moneda, ProveedorHojaAgregado[]>();
  for (const b of agregada.bloques) detalle.set(b.moneda, detalleConMarcadas(b, conMarcas, marcadas, filtros, agregada.meses));
  // Una moneda cuyas partes visibles quedaron TODAS pagadas en la visita no tiene bloque: se arma uno vacío para que sigan a la vista.
  const sinBloque = filtrarPagosHojaSinPagado(
    conMarcas.pagos.filter((p) => marcadas.get(p.id)?.pagado),
    filtros,
  ).filter((p) => !agregada.bloques.some((b) => b.moneda === p.compra.moneda));
  for (const moneda of new Set(sinBloque.map((p) => p.compra.moneda))) {
    const bloque: BloqueMonedaHojaPagos = {
      moneda,
      kpis: { vencido: cero(), este_mes: cero(), proximos_3_meses: cero(), total_comprometido: cero() },
      filas: (filtros.tipos.length > 0 ? TIPOS_PAGO.filter((t) => filtros.tipos.includes(t)) : [...TIPOS_PAGO]).map((tipo) => ({ tipo, ...celdasCero(agregada.meses.length) })),
      total: celdasCero(agregada.meses.length),
      proveedores: [],
    };
    agregada.bloques.push(bloque);
    detalle.set(moneda, detalleConMarcadas(bloque, conMarcas, marcadas, filtros, agregada.meses));
  }
  // QA 9: el bloque armado aquí también va en el orden fijo de monedas (PEN, USD, las demás).
  agregada.bloques.sort((a, b) => compararMonedas(a.moneda, b.moneda));
  return { ...agregada, detalle };
}

const cero = (): CeldaHojaPagos => ({ total: 0, sin_oc: 0, partes: 0, partes_sin_oc: 0 });
const celdasCero = (n: number): CeldasPorMes => ({ vencido: cero(), meses: [...Array(n).keys()].map(cero), mas_adelante: cero(), total: cero() });

// ─── Celular: una tarjeta por mes ───

export const MAX_PROVEEDORES_TARJETA = 5;

export type TarjetaMesPagos = {
  clave: ClaveColumnaPagos;
  titulo: string;
  /** `aaaa-mm` de la tarjeta (para su color); `null` en Vencido y Más adelante. */
  mes: Mes | null;
  celda: CeldaHojaPagos;
  porTipo: { tipo: TipoPago; celda: CeldaHojaPagos }[];
  /** Los proveedores con algo en esa columna, de más a menos (hasta 5). */
  proveedores: { proveedor: ProveedorHojaAgregado["proveedor"]; celda: CeldaHojaPagos }[];
  /** Cuántos proveedores más («+N»). */
  mas: number;
};

/** Las tarjetas del celular (§4.5): primero «Vencido», luego los meses de la ventana y «Más adelante»; solo las que tienen algo. */
export function tarjetasMesPagos(bloque: BloqueMonedaHojaPagos, meses: readonly Mes[]): TarjetaMesPagos[] {
  const claves: ClaveColumnaPagos[] = ["vencido", ...meses, "mas_adelante"];
  const tarjetas: TarjetaMesPagos[] = [];
  for (const clave of claves) {
    const celda = celdaDeColumna(bloque.total, clave, meses);
    if (!celda || celda.partes === 0) continue;
    const conAlgo = bloque.proveedores
      .map((p) => ({ proveedor: p.proveedor, celda: celdaDeColumna(p.celdas, clave, meses) }))
      .filter((p) => p.celda.partes > 0)
      .sort((a, b) => b.celda.total - a.celda.total || a.proveedor.nombre.localeCompare(b.proveedor.nombre, "es"));
    tarjetas.push({
      clave,
      titulo: tituloColumna(clave),
      mes: clave === "vencido" || clave === "mas_adelante" ? null : clave,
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

export function textoFiltrosHojaPagos(p: ParametrosHojaPagos, mias: boolean): string {
  const xs: string[] = [];
  if (mias) xs.push("Mis compras");
  if (p.q.trim() !== "") xs.push(`Búsqueda «${p.q.trim()}»`);
  xs.push(`Moneda: ${p.moneda ?? "todas"}`);
  xs.push(`Tipo: ${p.tipos.length > 0 ? p.tipos.map((t) => ETIQUETA_TIPO_PAGO[t]).join(", ") : "todos"}`);
  xs.push(p.incluirSinOc ? "Con compras sin OC emitida" : "Solo con OC emitida");
  xs.push(p.incluirIntercompany ? "Con intercompany" : "Sin intercompany");
  xs.push(`Ventana: ${p.ventana} meses`);
  return xs.join(" · ");
}
