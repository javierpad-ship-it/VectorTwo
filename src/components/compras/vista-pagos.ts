import { formaPagoSchema, type FormaPagoCuerpo } from "@/lib/compras/esquemas";
import { avisosDeFechaPago, conAvisosDeFecha, fechaPagoCorta, hayAdelantoDespuesDeOtroPago, leerMontoPago, modalidadDeTipos, montoTexto, propuestaConIgv, redondear2, simboloMoneda, valorParaPagar, type LlegadasCompra } from "@/lib/compras/pagos";
import { ANIOS_MAX_PAGO, FECHA_MIN_PAGO, MAX_PARTES_PAGO, TIPOS_PAGO, TOLERANCIA_CUADRE_PAGOS, type EtapaCompra, type FiltroFormaPago, type ModalidadPago, type Moneda, type TipoPago } from "@/lib/compras/tipos";
import { CODIGOS_AVISO_FECHA_PAGO, ETIQUETA_MODALIDAD_PAGO, ETIQUETA_TIPO_PAGO, type FormaPagoApi, type PagoApi } from "@/lib/compras/tipos-api";
import { formatearDecimal, plural } from "@/lib/formato";
import { leerNumero } from "./vista-captura";

/**
 * Forma de pago en pantalla (ficha 08p, §4.1 y §4.2). PURO y sin React: el editor (`editor-pagos.tsx`, en Nueva compra y en el `Modal` del
 * detalle), la tarjeta del detalle, los diálogos de emitir la OC y de cancelar y las pruebas usan estas funciones.
 *
 *  - El borrador del editor es una lista de FILAS (tipo, fecha, monto o %, nota). Lo que se guarda es SIEMPRE el monto: con «%», la fila
 *    calcula el monto sobre el «Valor para pagar», redondeado a 2 decimales (M5).
 *  - La modalidad la elige la persona (cinco opciones) y crea las filas vacías de sus tipos; la API la vuelve a derivar de los tipos (570).
 *  - El cuadre solo avisa (572): nada de lo que calcula el pie bloquea el guardado. Bloquean solo las validaciones de forma (§4.1).
 */

// ─── Modalidades ───

export const MODALIDADES_EDITOR: readonly ModalidadPago[] = ["adelanto", "contado", "credito", "adelanto_contado", "adelanto_credito"];

/** Los tipos de cada modalidad, en el orden adelanto · contado · crédito. */
export function tiposDeModalidad(m: ModalidadPago): TipoPago[] {
  switch (m) {
    case "adelanto":
      return ["adelanto"];
    case "contado":
      return ["contado"];
    case "credito":
      return ["credito"];
    case "adelanto_contado":
      return ["adelanto", "contado"];
    case "adelanto_credito":
      return ["adelanto", "credito"];
  }
}

/** La ayuda de cada opción grande del editor. */
export const AYUDA_MODALIDAD: Record<ModalidadPago, string> = {
  adelanto: "Todo antes de que llegue la mercadería, en una o varias partes.",
  contado: "Al recibir o al facturar, en una o varias partes.",
  credito: "Después de recibir, en una o varias cuotas.",
  adelanto_contado: "Una parte al pedir y el resto contra entrega.",
  adelanto_credito: "Una parte al pedir y el resto en cuotas después de recibir.",
};

// ─── Borrador del editor ───

export type ModoMonto = "monto" | "pct";

/** Una fila del editor. `clave` es local (la de React); `id` es el de la parte guardada (sin él, se crea). */
export type FilaPago = {
  clave: string;
  id?: string;
  tipo: TipoPago;
  /** `aaaa-mm-dd` (el `value` del `<input type="date">`). */
  fecha: string;
  /** Lo escrito en «monto»: punto decimal y coma de miles, como lo muestra la pantalla («9,440.00»); ver `leerMontoPago`. */
  monto: string;
  /** Lo escrito en «%». */
  pct: string;
  modo: ModoMonto;
  nota: string;
  /** Una parte guardada y pagada: no se cambia ni se quita (409 `pago_pagado`). */
  pagada: { el: string; por: string | null } | null;
};

export type BorradorPagos = {
  modalidad: ModalidadPago | null;
  /** La casilla «Pagos con IGV». */
  conIgv: boolean;
  filas: FilaPago[];
  /** Contador para las claves de las filas nuevas (no se reutilizan aunque se quiten filas). */
  siguiente: number;
};

// 08p E2: viven en `src/lib/compras/pagos.ts` (también las usa el importador de la hoja PAGOS); la pantalla las sigue tomando de aquí.
export { leerMontoPago, propuestaConIgv };

export function filaVacia(tipo: TipoPago, clave: string): FilaPago {
  return { clave, tipo, fecha: "", monto: "", pct: "", modo: "monto", nota: "", pagada: null };
}

const nuevaClave = (b: BorradorPagos): [string, number] => [`f${b.siguiente}`, b.siguiente + 1];

/**
 * El borrador al abrir el editor: con partes guardadas, las partes tal cual (en el orden de lectura) y la casilla guardada; sin partes, ninguna
 * modalidad, ninguna fila y la casilla propuesta por la moneda.
 */
export function borradorInicial(moneda: Moneda, guardado: { pagos: readonly PagoApi[]; con_igv: boolean } | null = null): BorradorPagos {
  if (!guardado || guardado.pagos.length === 0) return { modalidad: null, conIgv: propuestaConIgv(moneda), filas: [], siguiente: 1 };
  const filas: FilaPago[] = guardado.pagos.map((p, i) => ({
    clave: `g${i + 1}`,
    id: p.id,
    tipo: p.tipo,
    fecha: p.fecha,
    monto: String(p.monto),
    pct: "",
    modo: "monto",
    nota: p.nota ?? "",
    pagada: p.pagado ? { el: p.pagado.el, por: p.pagado.por_nombre } : null,
  }));
  const m = modalidadDeTipos(filas.map((f) => f.tipo));
  return { modalidad: m === "no_admitida" ? null : m, conIgv: guardado.con_igv, filas, siguiente: filas.length + 1 };
}

/** ¿La fila tiene algo escrito? (cambiar la modalidad o bajar el contador la quitaría: se pide confirmar). */
export const filaConDatos = (f: FilaPago): boolean => f.pagada !== null || f.fecha !== "" || f.monto.trim() !== "" || f.pct.trim() !== "" || f.nota.trim() !== "";

/** Las filas que una modalidad nueva quitaría (las de tipos que ya no están). */
export const filasQueQuitaModalidad = (b: BorradorPagos, m: ModalidadPago): FilaPago[] => b.filas.filter((f) => !tiposDeModalidad(m).includes(f.tipo));

/** Por qué no se puede elegir esa modalidad: quitaría una parte pagada. `null` si se puede. */
export function razonNoModalidad(b: BorradorPagos, m: ModalidadPago): string | null {
  return filasQueQuitaModalidad(b, m).some((f) => f.pagada !== null) ? "Quitaría una parte ya pagada." : null;
}

/**
 * Elegir una modalidad: conserva las filas de sus tipos, quita las demás (nunca una pagada: entonces no cambia nada) y agrega una fila vacía
 * por cada tipo de la modalidad que todavía no tiene ninguna.
 */
export function elegirModalidad(b: BorradorPagos, m: ModalidadPago): BorradorPagos {
  if (razonNoModalidad(b, m) !== null) return b;
  const tipos = tiposDeModalidad(m);
  let siguiente = b.siguiente;
  const filas = b.filas.filter((f) => tipos.includes(f.tipo));
  for (const t of tipos) {
    if (filas.some((f) => f.tipo === t)) continue;
    filas.push(filaVacia(t, `f${siguiente}`));
    siguiente += 1;
  }
  return { ...b, modalidad: m, filas: ordenarFilasPorTipo(filas), siguiente };
}

const ORDEN: Record<TipoPago, number> = { adelanto: 0, contado: 1, credito: 2 };
/** Agrupa las filas por tipo (adelanto · contado · crédito) conservando el orden de cada tipo. */
const ordenarFilasPorTipo = (filas: FilaPago[]): FilaPago[] => [...filas].sort((a, c) => ORDEN[a.tipo] - ORDEN[c.tipo]);

export const cuantasDeTipo = (b: BorradorPagos, t: TipoPago): number => b.filas.filter((f) => f.tipo === t).length;

/** Cuántas partes admite como máximo un tipo sin pasar de 24 en total. */
export const maximoDeTipo = (b: BorradorPagos, t: TipoPago): number => MAX_PARTES_PAGO - (b.filas.length - cuantasDeTipo(b, t));

/** Las filas que bajar el contador de `t` a `n` quitaría: las últimas sin pagar de ese tipo. */
export function filasQueQuitaContador(b: BorradorPagos, t: TipoPago, n: number): FilaPago[] {
  const delTipo = b.filas.filter((f) => f.tipo === t);
  const sobran = delTipo.length - n;
  if (sobran <= 0) return [];
  return delTipo.filter((f) => f.pagada === null).slice(-sobran);
}

/**
 * «¿En cuántas cuotas?» / «¿En cuántas partes el adelanto?» (1 a 24 en total): agrega filas vacías o quita las últimas sin pagar de ese tipo.
 * Nunca baja de las pagadas ni de 1.
 */
export function fijarCantidad(b: BorradorPagos, t: TipoPago, n: number): BorradorPagos {
  const pagadas = b.filas.filter((f) => f.tipo === t && f.pagada !== null).length;
  const objetivo = Math.max(1, pagadas, Math.min(Math.trunc(n), maximoDeTipo(b, t)));
  const actual = cuantasDeTipo(b, t);
  if (objetivo === actual) return b;
  if (objetivo > actual) {
    let siguiente = b.siguiente;
    const nuevas: FilaPago[] = [];
    for (let i = actual; i < objetivo; i += 1) {
      nuevas.push(filaVacia(t, `f${siguiente}`));
      siguiente += 1;
    }
    return { ...b, filas: ordenarFilasPorTipo([...b.filas, ...nuevas]), siguiente };
  }
  const quitar = new Set(filasQueQuitaContador(b, t, objetivo).map((f) => f.clave));
  return { ...b, filas: b.filas.filter((f) => !quitar.has(f.clave)) };
}

/** «+ Agregar parte» (contado): una fila vacía más de ese tipo. */
export function agregarFila(b: BorradorPagos, t: TipoPago): BorradorPagos {
  if (b.filas.length >= MAX_PARTES_PAGO) return b;
  const [clave, siguiente] = nuevaClave(b);
  return { ...b, filas: ordenarFilasPorTipo([...b.filas, filaVacia(t, clave)]), siguiente };
}

/** «Quitar» una fila (nunca una pagada, ni la última de un tipo de la modalidad: se usa el contador o se cambia la modalidad). */
export function puedeQuitarFila(b: BorradorPagos, clave: string): boolean {
  const f = b.filas.find((x) => x.clave === clave);
  if (!f || f.pagada !== null) return false;
  return cuantasDeTipo(b, f.tipo) > 1;
}

export function quitarFila(b: BorradorPagos, clave: string): BorradorPagos {
  if (!puedeQuitarFila(b, clave)) return b;
  return { ...b, filas: b.filas.filter((f) => f.clave !== clave) };
}

/** Cambia un campo de una fila (no una pagada). */
export function cambiarFila(b: BorradorPagos, clave: string, cambios: Partial<Pick<FilaPago, "tipo" | "fecha" | "monto" | "pct" | "modo" | "nota">>): BorradorPagos {
  return { ...b, filas: b.filas.map((f) => (f.clave === clave && f.pagada === null ? { ...f, ...cambios } : f)) };
}

/**
 * Cambiar el modo de una fila entre «monto» y «%»: el valor escrito se traduce para que la fila siga diciendo lo mismo (si hay valor para
 * pagar); sin valor, «%» no se ofrece.
 */
export function cambiarModo(b: BorradorPagos, clave: string, modo: ModoMonto, valor: number | null): BorradorPagos {
  const f = b.filas.find((x) => x.clave === clave);
  if (!f || f.modo === modo || f.pagada !== null) return b;
  if (modo === "pct") {
    if (valor === null || valor <= 0) return b;
    const m = montoDeFila(f, valor);
    const pct = m === null ? "" : String(Math.round((m / valor) * 100 * 100) / 100);
    return cambiarFila(b, clave, { modo, pct });
  }
  const monto = montoDeFila(f, valor);
  return cambiarFila(b, clave, { modo, monto: monto === null ? f.monto : String(monto) });
}

/** El monto de una fila: lo escrito, o el % sobre el valor para pagar a 2 decimales. `null` si no se puede saber (vacío o mal escrito). */
export function montoDeFila(f: Pick<FilaPago, "modo" | "monto" | "pct">, valor: number | null): number | null {
  if (f.modo === "monto") {
    const m = leerMontoPago(f.monto);
    return "error" in m ? null : m.valor;
  }
  /** El % no lleva miles: ahí la coma sigue siendo decimal («12,5»), como en el resto de la captura. */
  const pct = leerNumero(f.pct);
  if (pct === null || valor === null) return null;
  return redondear2((valor * pct) / 100);
}

// ─── Pie: valor para pagar, pagos y diferencia ───

/** Lo que el pie necesita del valor de la compra. En Nueva compra sale de las líneas; en el detalle, de `forma_pago`. */
export type ValorCompra = {
  /** Costo vigente SIN IGV (Σ (unidades − canceladas) × costo de las líneas con costo); `null` si ninguna tiene. */
  costo: number | null;
  /** `igv_pct` vigente de M15; `null` si no se pudo leer. */
  igvPct: number | null;
  lineasActivas: number;
  lineasSinCosto: number;
};

export type PieEditor = {
  valor: number | null;
  total: number;
  diferencia: number | null;
  diferenciaPct: number | null;
  /** `null` sin valor comparable o sin partes; si no, si la diferencia está dentro de ±1.00. */
  cuadra: boolean | null;
  /** Sin ninguna parte: el pie no habla de cuadre, pide la forma de pago (QA 3). */
  sinPartes: boolean;
};

/** Valor para pagar del borrador (con la casilla tal como está): `null` si falta el costo o el IGV. */
export const valorDelBorrador = (b: Pick<BorradorPagos, "conIgv">, v: ValorCompra): number | null => (v.lineasSinCosto > 0 ? null : valorParaPagar(v.costo, b.conIgv, v.igvPct));

export function calcularPie(b: BorradorPagos, v: ValorCompra): PieEditor {
  const valor = valorDelBorrador(b, v);
  if (b.filas.length === 0) return { valor, total: 0, diferencia: null, diferenciaPct: null, cuadra: null, sinPartes: true };
  const total = redondear2(b.filas.reduce((a, f) => a + (montoDeFila(f, valor) ?? 0), 0));
  if (valor === null) return { valor, total, diferencia: null, diferenciaPct: null, cuadra: null, sinPartes: false };
  const diferencia = redondear2(total - valor);
  const diferenciaPct = valor === 0 ? null : Math.round((diferencia / valor) * 1000) / 10;
  return { valor, total, diferencia, diferenciaPct, cuadra: Math.abs(diferencia) <= TOLERANCIA_CUADRE_PAGOS + 1e-9, sinPartes: false };
}

const pctTexto = (n: number | null): string => (n === null ? "" : ` (${formatearDecimal(n, 1)} %)`);

/** «Valor para pagar: S/ 9,440.00 · Pagos: S/ 9,440.00 · Diferencia: 0.00 (0.0 %)». Sin valor, solo los pagos; sin partes, «Indica la forma de pago.». */
export function textoPie(p: PieEditor, moneda: Moneda): string {
  const s = simboloMoneda(moneda);
  if (p.sinPartes) return MENSAJE_SIN_PAGOS;
  if (p.valor === null) return `Pagos: ${s} ${montoTexto(p.total)}`;
  return `Valor para pagar: ${s} ${montoTexto(p.valor)} · Pagos: ${s} ${montoTexto(p.total)} · Diferencia: ${montoTexto(p.diferencia ?? 0)}${pctTexto(p.diferenciaPct)}`;
}

/**
 * El pie compacto del celular (QA 2), en una sola línea: «Pagos S/ 9,032.00 de 9,440.00» y, aparte, «Dif -408.00» (la diferencia nunca se
 * corta: si no cabe, se acorta lo de los pagos); el detalle se abre al tocarlo. El símbolo va una vez para que quepa a 390 px.
 */
export function partesPieCompacto(p: PieEditor, moneda: Moneda): { pagos: string; dif: string | null } {
  const s = simboloMoneda(moneda);
  if (p.sinPartes) return { pagos: MENSAJE_SIN_PAGOS, dif: null };
  if (p.valor === null) return { pagos: `Pagos ${s} ${montoTexto(p.total)}`, dif: "valor sin calcular" };
  return { pagos: `Pagos ${s} ${montoTexto(p.total)} de ${montoTexto(p.valor)}`, dif: `Dif ${montoTexto(p.diferencia ?? 0)}` };
}

/** El pie compacto en un solo texto: «Pagos S/ 9,032.00 de 9,440.00 · Dif -408.00». */
export function textoPieCompacto(p: PieEditor, moneda: Moneda): string {
  const { pagos, dif } = partesPieCompacto(p, moneda);
  return dif === null ? pagos : `${pagos} · ${dif}`;
}

/** El renglón gris de debajo (M3): «Costo vigente S/ 8,000.00 + IGV 18 %» o «sin IGV»; sin costo completo, cuántas líneas faltan. */
export function textoBaseValor(conIgv: boolean, v: ValorCompra, moneda: Moneda): string {
  if (v.lineasActivas === 0) return "Valor sin calcular: la compra todavía no tiene líneas.";
  if (v.lineasSinCosto > 0) return `Valor sin calcular: ${plural(v.lineasSinCosto, "línea sin costo", "líneas sin costo")}.`;
  if (v.costo === null) return "Valor sin calcular.";
  const costo = `Costo vigente ${simboloMoneda(moneda)} ${montoTexto(v.costo)}`;
  if (!conIgv) return `${costo} sin IGV`;
  if (v.igvPct === null) return `${costo} + IGV (sin IGV vigente en Parámetros teóricos: no se puede calcular)`;
  return `${costo} + IGV ${formatearDecimal(v.igvPct, v.igvPct % 1 === 0 ? 0 : 1)} %`;
}

/** Por qué «%» no se ofrece: «Falta el costo de N líneas» (o la razón que corresponda). `null` si se puede. */
export function razonSinPorcentaje(b: Pick<BorradorPagos, "conIgv">, v: ValorCompra): string | null {
  if (valorDelBorrador(b, v) !== null) return null;
  if (v.lineasActivas === 0) return "Agrega las líneas para calcular el %.";
  if (v.lineasSinCosto > 0) return `Falta el costo de ${plural(v.lineasSinCosto, "línea", "líneas")}.`;
  return "No se puede calcular el valor para pagar.";
}

/**
 * «Completar con el saldo»: pone en la fila `clave` (la que tenía el foco, o la última sin pagar) lo que falta para llegar al valor para pagar,
 * en modo «monto». `null` si no se puede (sin valor, la fila no existe o está pagada, o el saldo no es positivo).
 */
export function completarConSaldo(b: BorradorPagos, clave: string | null, valor: number | null): { borrador: BorradorPagos; clave: string } | { error: string } {
  if (valor === null) return { error: "No se puede calcular el valor para pagar: falta el costo o el IGV." };
  const destino = b.filas.find((f) => f.clave === clave && f.pagada === null) ?? [...b.filas].reverse().find((f) => f.pagada === null);
  if (!destino) return { error: "No hay una parte sin pagar donde poner el saldo." };
  const otras = redondear2(b.filas.filter((f) => f.clave !== destino.clave).reduce((a, f) => a + (montoDeFila(f, valor) ?? 0), 0));
  const saldo = redondear2(valor - otras);
  if (saldo <= 0) return { error: "Las otras partes ya suman el valor para pagar: no queda saldo." };
  return { borrador: cambiarFila(b, destino.clave, { modo: "monto", monto: String(saldo), pct: "" }), clave: destino.clave };
}

// ─── Aviso del país ───

/** «Perú», «Peru», «PE»… sin distinguir mayúsculas ni tildes. */
const esPeru = (pais: string): boolean => {
  const p = pais.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  return p === "peru" || p === "pe" || p === "per";
};

/** «El proveedor es de <país>: revisa si lleva IGV.» con PEN, la casilla marcada y un país distinto de Perú (no bloquea). */
export function avisoPaisIgv(conIgv: boolean, moneda: Moneda, pais: string | null | undefined): string | null {
  if (!conIgv || moneda !== "PEN" || !pais || pais.trim() === "" || esPeru(pais)) return null;
  return `El proveedor es de ${pais.trim()}: revisa si lleva IGV.`;
}

// ─── Validación (bloquea el guardado) ───

export type ErroresFila = { fecha?: string; monto?: string };
export type ErroresPagos = { general?: string; filas: Record<string, ErroresFila> };

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const sumarAnios = (fecha: string, n: number): string => `${Number(fecha.slice(0, 4)) + n}${fecha.slice(4)}`;
const dosDecimales = (v: number): boolean => Math.abs(Math.round(v * 100) - v * 100) < 1e-6;

export const MENSAJE_SIN_PAGOS = "Indica la forma de pago.";

/**
 * Lo que bloquea guardar (§4.1): sin partes, «Indica la forma de pago.»; fecha vacía o fuera de rango; monto vacío, 0 o negativo; combinada sin
 * uno de sus dos tipos. El cuadre NO bloquea. `cuerpo` es la forma de pago lista para la API (solo montos), o `null` con errores.
 */
export function validarPagos(b: BorradorPagos, valor: number | null, hoy: string): { errores: ErroresPagos; cuerpo: FormaPagoCuerpo | null; primerError: string | null } {
  const errores: ErroresPagos = { filas: {} };
  if (b.modalidad === null || b.filas.length === 0) errores.general = MENSAJE_SIN_PAGOS;
  const tope = sumarAnios(hoy, ANIOS_MAX_PAGO);
  for (const f of b.filas) {
    if (f.pagada !== null) continue;
    const e: ErroresFila = {};
    if (!FECHA.test(f.fecha)) e.fecha = "Escribe la fecha probable de pago.";
    else if (f.fecha < FECHA_MIN_PAGO || f.fecha > tope) e.fecha = `La fecha debe estar entre ${FECHA_MIN_PAGO.slice(0, 4)} y dentro de ${ANIOS_MAX_PAGO} años.`;
    const m = montoDeFila(f, valor);
    const leido = f.modo === "monto" ? leerMontoPago(f.monto) : null;
    if (f.modo === "pct" && valor === null) e.monto = "Sin valor para pagar no se puede usar «%»: escribe el monto.";
    else if (leido && "error" in leido) e.monto = leido.error;
    else if (m === null || m <= 0) e.monto = "El monto debe ser mayor que 0.";
    else if (f.modo === "monto" && !dosDecimales(m)) e.monto = "El monto admite hasta dos decimales.";
    if (e.fecha || e.monto) errores.filas[f.clave] = e;
  }
  if (!errores.general && b.modalidad !== null) {
    const tipos = tiposDeModalidad(b.modalidad);
    if (tipos.length === 2 && tipos.some((t) => !b.filas.some((f) => f.tipo === t))) {
      errores.general = `${ETIQUETA_MODALIDAD_PAGO[b.modalidad]} necesita al menos ${tipos.map((t) => (t === "adelanto" ? "un adelanto" : t === "contado" ? "un contado" : "un crédito")).join(" y ")}.`;
    }
    if (modalidadDeTipos(b.filas.map((f) => f.tipo)) === "no_admitida") errores.general = "Esa combinación de pagos no está admitida.";
  }
  const primerError = errores.general ?? Object.values(errores.filas).map((e) => e.fecha ?? e.monto ?? null).find((x) => x !== null) ?? null;
  if (primerError !== null) return { errores, cuerpo: null, primerError };
  const cuerpo: FormaPagoCuerpo = {
    pagos_con_igv: b.conIgv,
    pagos: b.filas.map((f) => {
      const monto = montoDeFila(f, valor) ?? 0;
      const nota = f.nota.trim();
      return { ...(f.id ? { id: f.id } : {}), tipo: f.tipo, fecha: f.fecha, monto, ...(nota !== "" ? { nota } : {}) };
    }),
  };
  const v = formaPagoSchema.safeParse(cuerpo);
  if (!v.success) {
    const mensaje = v.error.issues[0]?.message ?? "Revisa la forma de pago.";
    return { errores: { ...errores, general: mensaje }, cuerpo: null, primerError: mensaje };
  }
  return { errores, cuerpo, primerError: null };
}

/** Con qué se compara la fecha de una parte (§5.3): la fecha de la compra y sus meses de llegada, los de ahora en la pantalla. */
export type FechasCompra = { fecha_compra?: string | null; llegadas?: LlegadasCompra | null };

/** Avisos de una fila que NO bloquean (§4.1): la fecha ya pasó (sin pagar) y, E2, la fecha contra la compra y sus llegadas (§5.3). */
export function avisosFila(f: Pick<FilaPago, "tipo" | "fecha" | "pagada">, hoy: string, compra: FechasCompra = {}): string[] {
  if (f.pagada !== null || !FECHA.test(f.fecha)) return [];
  const fechaCompra = FECHA.test(compra.fecha_compra ?? "") ? compra.fecha_compra : null;
  return [
    ...(f.fecha < hoy ? ["La fecha ya pasó: se guarda igual y saldrá como vencida en Pagos comprometidos."] : []),
    ...avisosDeFechaPago(f, { fecha_compra: fechaCompra, llegadas: compra.llegadas }).map((a) => a.texto),
  ];
}

/** E2 (§5.3): un adelanto con fecha posterior a la de un contado o un crédito; `null` si no hay. Es de la compra, no de una fila. */
export function avisoAdelantoTarde(b: Pick<BorradorPagos, "filas">): string | null {
  const partes = b.filas.filter((f) => FECHA.test(f.fecha)).map((f) => ({ tipo: f.tipo, fecha: f.fecha, pagado_el: f.pagada?.el ?? null }));
  return hayAdelantoDespuesDeOtroPago(partes) ? "Hay un adelanto después de un pago de contado o de crédito: revisa las fechas." : null;
}

// ─── Rótulos de la tarjeta del detalle ───

/** «Crédito 2 de 3» o «Contado» (si es la única de su tipo). */
export const rotuloParte = (p: Pick<PagoApi, "tipo" | "parte" | "partes_del_tipo">): string =>
  p.partes_del_tipo > 1 ? `${ETIQUETA_TIPO_PAGO[p.tipo]} ${p.parte} de ${p.partes_del_tipo}` : ETIQUETA_TIPO_PAGO[p.tipo];

/** La fila del editor en su tipo, en el orden en que se escribió: «Crédito 2» (o «Crédito» si es la única). */
export function rotuloFila(b: Pick<BorradorPagos, "filas">, clave: string): string {
  const f = b.filas.find((x) => x.clave === clave);
  if (!f) return "";
  const delTipo = b.filas.filter((x) => x.tipo === f.tipo);
  return delTipo.length > 1 ? `${ETIQUETA_TIPO_PAGO[f.tipo]} ${delTipo.indexOf(f) + 1}` : ETIQUETA_TIPO_PAGO[f.tipo];
}

/** «Crédito en 3 cuotas», «Adelanto en 2 partes», «Contado», «Adelanto + contado: 1 + 1», «Adelanto + crédito: 1 + 2». «Sin forma de pago». */
export function textoModalidad(f: Pick<FormaPagoApi, "modalidad" | "partes">): string {
  const { modalidad: m, partes } = f;
  if (m === null) return "Sin forma de pago";
  if (m === "credito") return partes.credito > 1 ? `Crédito en ${partes.credito} cuotas` : "Crédito en 1 cuota";
  if (m === "adelanto") return partes.adelanto > 1 ? `Adelanto en ${partes.adelanto} partes` : "Adelanto";
  if (m === "contado") return partes.contado > 1 ? `Contado en ${partes.contado} partes` : "Contado";
  if (m === "adelanto_contado") return `Adelanto + contado: ${partes.adelanto} + ${partes.contado}`;
  return `Adelanto + crédito: ${partes.adelanto} + ${partes.credito}`;
}

export type TonoEstadoParte = "neutro" | "aviso" | "exito";

/** El estado de una parte en la tarjeta: «Por pagar», «Vencido» (ámbar) o «Pagado el 12-ene-27» (verde), con quién la marcó en la ayuda. */
export function estadoParte(p: Pick<PagoApi, "estado" | "pagado">): { texto: string; tono: TonoEstadoParte; ayuda: string | null } {
  if (p.pagado) return { texto: `Pagado el ${fechaPagoCorta(p.pagado.el)}`, tono: "exito", ayuda: p.pagado.por_nombre ? `Marcado por ${p.pagado.por_nombre}` : null };
  if (p.estado === "vencido") return { texto: "Vencido", tono: "aviso", ayuda: "La fecha probable ya pasó y no está marcado como pagado." };
  return { texto: "Por pagar", tono: "neutro", ayuda: null };
}

/** La línea del cuadre de la tarjeta (rotulada aparte del «Costo» de la cabecera, M3); sin forma de pago, `null`. */
export function textoCuadreTarjeta(f: FormaPagoApi, moneda: Moneda): { principal: string; base: string; tono: "exito" | "aviso" | "neutro" } | null {
  if (f.cuadre === "sin_forma_pago") return null;
  const s = simboloMoneda(moneda);
  const base = textoBaseValor(
    f.con_igv,
    { costo: f.costo_vigente, igvPct: f.igv_pct, lineasActivas: f.cuadre === "sin_lineas" ? 0 : Math.max(1, f.lineas_sin_costo), lineasSinCosto: f.lineas_sin_costo },
    moneda,
  );
  if (f.valor_para_pagar === null || f.diferencia === null) return { principal: `Pagos: ${s} ${montoTexto(f.total_pagos)}`, base, tono: "neutro" };
  return {
    principal: `Valor para pagar: ${s} ${montoTexto(f.valor_para_pagar)} · Pagos: ${s} ${montoTexto(f.total_pagos)} · Diferencia: ${montoTexto(f.diferencia)}${pctTexto(f.diferencia_pct)}`,
    base,
    tono: f.cuadre === "cuadra" ? "exito" : "aviso",
  };
}

/** El valor de la compra para el editor del detalle, desde `forma_pago` (el servidor ya lo calculó con las líneas vigentes). */
export function valorDeFormaPago(f: FormaPagoApi, lineasActivas: number): ValorCompra {
  return { costo: f.costo_vigente, igvPct: f.igv_pct, lineasActivas, lineasSinCosto: f.lineas_sin_costo };
}

/** El valor de una compra nueva desde sus líneas (sin canceladas): Σ unidades × costo; las líneas sin costo se cuentan aparte. */
export function valorDeLineasNuevas(lineas: readonly { unidades: number | null; costo: number | null }[], igvPct: number | null): ValorCompra {
  let costo: number | null = null;
  let sinCosto = 0;
  for (const l of lineas) {
    if (l.costo === null) {
      sinCosto += 1;
      continue;
    }
    costo = (costo ?? 0) + l.costo * (l.unidades ?? 0);
  }
  return { costo, igvPct, lineasActivas: lineas.length, lineasSinCosto: sinCosto };
}

// ─── Sin forma de pago, cancelar y emitir ───

export const TEXTO_SIN_FORMA_PAGO = "Esta compra no tiene forma de pago. Complétala para que cuente en Pagos comprometidos.";

/** 08p (§4.5): el chip «Sin forma de pago» del Registro (fila y tarjeta del celular): no canceladas sin ninguna parte. */
export const muestraChipSinFormaPago = (c: { estado: string; forma_pago?: { cuadre: string } | null }): boolean =>
  c.estado !== "cancelada" && c.forma_pago?.cuadre === "sin_forma_pago";
/** 08p E2 (§4.3): el filtro «Forma de pago» del Registro y los chips de la fila dicen lo mismo. */
export const ETIQUETA_FILTRO_FORMA_PAGO: Record<FiltroFormaPago, string> = { sin: "Sin forma de pago", no_cuadra: "Pagos no cuadran", con_avisos: "Revisar fechas de pago" };

/** Los chips de aviso de la forma de pago de una compra (como los filtros del Registro: nunca en una cancelada). `ayuda`: qué pasa. */
export function chipsFormaPago(c: { estado: string; forma_pago?: FormaPagoApi | null }): { id: FiltroFormaPago; texto: string; ayuda: string }[] {
  const f = c.forma_pago;
  if (!f || c.estado === "cancelada") return [];
  const chip = (id: FiltroFormaPago, ayuda: string) => ({ id, texto: ETIQUETA_FILTRO_FORMA_PAGO[id], ayuda });
  if (muestraChipSinFormaPago(c)) return [chip("sin", AYUDA_CHIP_SIN_FORMA_PAGO)];
  const textos = (codigos: readonly string[]) => [...new Set(f.avisos.filter((a) => codigos.includes(a.codigo)).map((a) => a.texto))].join(" ");
  return [
    ...(f.cuadre === "no_cuadra" ? [chip("no_cuadra", textos(["pagos_no_cuadran"]) || "Los pagos no suman el valor de la compra.")] : []),
    ...(conAvisosDeFecha(f) ? [chip("con_avisos", textos(CODIGOS_AVISO_FECHA_PAGO))] : []),
  ];
}

/** La modalidad corta de la columna «Forma de pago» del Registro: «Crédito 3», «Adel. + créd. 1+2», «Adel. + cont.», «Contado». `null` sin partes. */
export function textoModalidadCorta(f: Pick<FormaPagoApi, "modalidad" | "partes"> | null | undefined): string | null {
  if (!f || f.modalidad === null) return null;
  const { adelanto, contado, credito } = f.partes;
  const n = (x: number) => (x > 1 ? ` ${x}` : "");
  switch (f.modalidad) {
    case "adelanto":
      return `Adelanto${n(adelanto)}`;
    case "contado":
      return `Contado${n(contado)}`;
    case "credito":
      return `Crédito${n(credito)}`;
    case "adelanto_contado":
      return `Adel. + cont.${adelanto + contado > 2 ? ` ${adelanto}+${contado}` : ""}`;
    case "adelanto_credito":
      return `Adel. + créd. ${adelanto}+${credito}`;
  }
}

export const AYUDA_CHIP_SIN_FORMA_PAGO = "No tiene forma de pago: no cuenta en Pagos comprometidos. Ábrela para completarla.";

/** Cuándo frena (§4.2): en negociación, al proponer; en propuesta o aprobación, al emitir la OC; con OC emitida, nunca. */
export function textoCuandoFrena(etapa: EtapaCompra): string | null {
  if (etapa === "negociacion") return "Sin ella no se puede proponer.";
  if (etapa === "propuesta" || etapa === "aprobacion_jpa" || etapa === "aprobacion_sa") return "Sin ella no se puede emitir la OC.";
  return null;
}

/** Cuántas partes pagadas tiene la compra (M12: con lo que ya trae el detalle). */
export const pagosMarcados = (pagos: readonly Pick<PagoApi, "pagado">[] | undefined): number => (pagos ?? []).filter((p) => p.pagado !== null).length;

/** «Tiene 2 pagos marcados como pagados: quedan en el historial.» (R-27). `null` sin pagadas. No bloquea. */
export function textoPagosAlCancelar(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? "Tiene 1 pago marcado como pagado: queda en el historial." : `Tiene ${n} pagos marcados como pagados: quedan en el historial.`;
}

/** El resumen de la forma de pago en el diálogo de emitir la OC: modalidad y cada parte con su fecha y su monto. */
export function resumenFormaPagoEmitir(f: FormaPagoApi, pagos: readonly PagoApi[], moneda: Moneda): { titulo: string; partes: string[]; aviso: string | null } {
  const s = simboloMoneda(moneda);
  const aviso = f.avisos.find((a) => a.codigo === "pagos_no_cuadran" || a.codigo === "costo_incompleto" || a.codigo === "igv_no_disponible")?.texto ?? null;
  return {
    titulo: `${textoModalidad(f)} · Pagos con IGV: ${f.con_igv ? "sí" : "no"}`,
    partes: pagos.map((p) => `${rotuloParte(p)} · ${fechaPagoCorta(p.fecha)} · ${s} ${montoTexto(p.monto)}`),
    aviso,
  };
}

/** Los tipos en su orden (para listas). */
export const TIPOS_EN_ORDEN: readonly TipoPago[] = TIPOS_PAGO;

/** Los códigos de error que significan «lo que ves ya no es lo que hay»: se relee y se avisa (§4.2). */
export const CODIGOS_PAGO_QUE_RELEEN: ReadonlySet<string> = new Set(["pagos_cambio", "pago_cambio", "pago_pagado", "ya_pagado", "no_pagado", "en_aprobacion", "pago_no_encontrado"]);

export const TEXTO_PAGOS_CAMBIARON = "Alguien cambió la forma de pago mientras la mirabas: la volvimos a leer.";
