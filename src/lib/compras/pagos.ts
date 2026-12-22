import { DIAS_CREDITO_LEJOS, TIPOS_PAGO, TOLERANCIA_CUADRE_PAGOS, type EtapaCompra, type Mes, type ModalidadPago, type Moneda, type TipoPago } from "./tipos";
import {
  CODIGOS_AVISO_FECHA_PAGO,
  ESTADO_HTTP_ERROR_PAGO,
  ETIQUETA_TIPO_PAGO,
  MENSAJE_ERROR_PAGO,
  type AvisoPagoApi,
  type CodigoAvisoFechaPago,
  type CodigoAvisoPago,
  type CodigoErrorPago,
  type CuadrePago,
  type EstadoPago,
  type FormaPagoApi,
  type PagoApi,
} from "./tipos-api";

/**
 * Forma de pago de una compra (ficha 08p, §2.1, §2.6, §5.2 y §5.3). PURO y sin I/O: lo usan el servicio (lista, detalle, escrituras y la
 * hoja «Pagos comprometidos») y, por ser autocontenido, también la pantalla.
 *
 *  - La MODALIDAD no se guarda: se deriva del conjunto de tipos presentes (`modalidadDeTipos`).
 *  - Las partes se leen ordenadas por (`fecha`, tipo adelanto · contado · crédito, alta, id); «Crédito 2 de 3» es la posición en su tipo.
 *  - VALOR PARA PAGAR = Σ (unidades − canceladas) × costo de las líneas activas, por (1 + IGV de M15) si la casilla «Pagos con IGV» está
 *    marcada; redondeado a 2 decimales al final. Es distinto del «Costo» de la cabecera (unidades originales, sin IGV).
 *  - El CUADRE solo avisa (decisión 572): ±`TOLERANCIA_CUADRE_PAGOS` decide `cuadra` / `no_cuadra`; nunca bloquea nada.
 *  - Los avisos se calculan al leer y nunca se guardan.
 */

// ─── Tipos y modalidad ───

/** Orden de los tipos a igual fecha (y en las etiquetas): adelanto · contado · crédito. */
export const ORDEN_TIPO_PAGO: Record<TipoPago, number> = { adelanto: 0, contado: 1, credito: 2 };

export const esTipoPago = (v: unknown): v is TipoPago => typeof v === "string" && (TIPOS_PAGO as readonly string[]).includes(v);

/**
 * La modalidad del conjunto de tipos (§2.1, decisión 570): `null` sin partes; `"no_admitida"` para `contado` + `credito` o los tres (y para un
 * tipo fuera del catálogo).
 */
export function modalidadDeTipos(tipos: Iterable<string>): ModalidadPago | null | "no_admitida" {
  const presentes = new Set(tipos);
  if (presentes.size === 0) return null;
  if ([...presentes].some((t) => !esTipoPago(t))) return "no_admitida";
  const a = presentes.has("adelanto");
  const co = presentes.has("contado");
  const cr = presentes.has("credito");
  if (co && cr) return "no_admitida";
  if (a && co) return "adelanto_contado";
  if (a && cr) return "adelanto_credito";
  if (a) return "adelanto";
  if (co) return "contado";
  return "credito";
}

/** Cuántas partes hay de cada tipo. */
export function contarPorTipo(partes: readonly { tipo: string }[]): FormaPagoApi["partes"] {
  const c = { adelanto: 0, contado: 0, credito: 0 };
  for (const p of partes) if (esTipoPago(p.tipo)) c[p.tipo] += 1;
  return c;
}

// ─── Orden y forma de la API ───

const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const ordenTipo = (t: string) => (esTipoPago(t) ? ORDEN_TIPO_PAGO[t] : 9);

/** Ordena por (`fecha`, tipo, `created_at`, `id`): las fechas se pueden escribir en cualquier orden (R-4). No muta la entrada. */
export function ordenarPartes<T extends { tipo: string; fecha: string; created_at?: string | null; id?: string | null }>(partes: readonly T[]): T[] {
  return [...partes].sort(
    (a, b) => comparar(a.fecha.slice(0, 10), b.fecha.slice(0, 10)) || ordenTipo(a.tipo) - ordenTipo(b.tipo) || comparar(a.created_at ?? "", b.created_at ?? "") || comparar(a.id ?? "", b.id ?? ""),
  );
}

/** Una fila de `compra_pagos` tal como la lee el servicio (lo mínimo que se usa). */
export type ParteGuardada = {
  id: string;
  tipo: string;
  fecha: string;
  monto: number | string;
  nota: string | null;
  pagado_el: string | null;
  pagado_por_nombre: string | null;
  pagado_registrado_at: string | null;
  created_at: string;
};

/** `vencido` = sin pagar con fecha anterior a hoy (Lima). */
export const estadoDePago = (p: { fecha: string; pagado_el: string | null }, hoy: string): EstadoPago =>
  p.pagado_el !== null ? "pagado" : p.fecha.slice(0, 10) < hoy ? "vencido" : "por_pagar";

/** Las partes guardadas en la forma de la API, ordenadas, con su posición dentro del tipo y su estado. */
export function pagosApi(partes: readonly ParteGuardada[], hoy: string): PagoApi[] {
  const ordenadas = ordenarPartes(partes);
  const total = contarPorTipo(ordenadas);
  const visto = { adelanto: 0, contado: 0, credito: 0 };
  return ordenadas.map((p) => {
    const tipo: TipoPago = esTipoPago(p.tipo) ? p.tipo : "credito";
    visto[tipo] += 1;
    const fecha = p.fecha.slice(0, 10);
    const pagadoEl = p.pagado_el === null ? null : p.pagado_el.slice(0, 10);
    return {
      id: p.id,
      tipo,
      parte: visto[tipo],
      partes_del_tipo: total[tipo],
      fecha,
      monto: redondear2(Number(p.monto)),
      nota: p.nota,
      pagado: pagadoEl === null ? null : { el: pagadoEl, por_nombre: p.pagado_por_nombre, registrado_at: p.pagado_registrado_at ?? "" },
      estado: estadoDePago({ fecha, pagado_el: pagadoEl }, hoy),
    };
  });
}

// ─── Lo que escribe la persona (el editor y la hoja PAGOS del importador) ───

/** La propuesta de la casilla «Pagos con IGV» (§2.3): las compras en soles, con IGV; las de dólares, sin él. */
export const propuestaConIgv = (moneda: Moneda): boolean => moneda === "PEN";

/**
 * Un monto escrito en el editor de pagos (QA 1 de la 08p) o en `MONTO` de la hoja `PAGOS`: el punto es el decimal y la coma, el separador de
 * miles, igual que como la pantalla muestra los montos («9,440.00»). «9,440», «9,440.00», «9440» y «9440.5» valen lo que dicen; los espacios se
 * ignoran. Una coma que no separa grupos de tres cifras («9,44», «94,40», «9,4400», «1,2,3», «1.234,56») es ambigua: se rechaza con un mensaje y
 * NUNCA se reinterpreta como decimal. `valor: null` = vacío. No usa `leerNumero` de la captura de líneas, donde la coma sí es decimal.
 */
export function leerMontoPago(texto: string): { valor: number | null } | { error: string } {
  const t = texto.replace(/\s/g, "");
  if (t === "") return { valor: null };
  if (t.includes(",")) {
    if (!/^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) return { error: `«${t}» no es un monto claro: usa punto para los decimales y coma solo para los miles (p. ej. 9,440.00).` };
    return { valor: Number(t.replace(/,/g, "")) };
  }
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(t)) return { error: "Escribe el monto en números (p. ej. 9,440.00)." };
  return { valor: Number(t) };
}

// ─── Valor para pagar y cuadre ───

/** Redondeo a 2 decimales sin el error de coma flotante de `x.xx5`. */
export function redondear2(n: number): number {
  return Math.round((n + Math.sign(n) * Number.EPSILON) * 100) / 100;
}

const redondear1 = (n: number): number => Math.round((n + Math.sign(n) * Number.EPSILON) * 10) / 10;

/** Lo que el valor para pagar mira de una línea. */
export type LineaParaValor = { activo: boolean; unidades: number; unidades_canceladas: number; costo_unitario: number | string | null };

export type CostoVigente = {
  /** Σ (unidades − canceladas) × costo de las líneas ACTIVAS con costo; `null` si ninguna tiene costo (o no hay activas). */
  costo: number | null;
  lineas_activas: number;
  lineas_sin_costo: number;
};

/** §2.6: con saldo cerrado, al proveedor se le paga lo recibido (unidades vigentes, no las originales). */
export function costoVigente(lineas: readonly LineaParaValor[]): CostoVigente {
  const activas = lineas.filter((l) => l.activo);
  const conCosto = activas.filter((l) => l.costo_unitario !== null && l.costo_unitario !== "" && Number.isFinite(Number(l.costo_unitario)));
  const costo = conCosto.length === 0 ? null : conCosto.reduce((a, l) => a + Math.max(0, l.unidades - l.unidades_canceladas) * Number(l.costo_unitario), 0);
  return { costo, lineas_activas: activas.length, lineas_sin_costo: activas.length - conCosto.length };
}

/** `costo × (1 + igv/100)` si `conIgv` (sin IGV vigente: `null`), o el costo; a 2 decimales al final. */
export function valorParaPagar(costo: number | null, conIgv: boolean, igvPct: number | null): number | null {
  if (costo === null) return null;
  if (!conIgv) return redondear2(costo);
  if (igvPct === null) return null;
  return redondear2(costo * (1 + igvPct / 100));
}

/** Lo que `calcularFormaPago` necesita de una compra. */
export type EntradaFormaPago = {
  partes: readonly { id: string; tipo: string; fecha: string; monto: number | string; pagado_el: string | null }[];
  con_igv: boolean;
  /** `parametros_teoricos.igv_pct` vigente (M15); `null` si no hay versión. */
  igv_pct: number | null;
  lineas: readonly LineaParaValor[];
  etapa: EtapaCompra;
  moneda: Moneda;
  hoy: string;
  /** E2: `compras.fecha_compra`, para `pago_antes_de_compra`. Sin ella no hay ese aviso. */
  fecha_compra?: string | null;
  /** E2: primer y último mes de entrega vigente (`llegadasDeCompra`). `null` o ausente = sin avisos de llegada. */
  llegadas?: LlegadasCompra | null;
};

/** Primer (`L1`) y último (`Ln`) mes de llegada, `aaaa-mm`. */
export type LlegadasCompra = { desde: Mes; hasta: Mes };

/** §5.3: los meses de las entregas ACTIVAS de las líneas ACTIVAS (quien llama ya filtró las líneas); `null` sin entregas. */
export function llegadasDeCompra(entregas: Iterable<{ periodo: string; activo?: boolean }>): LlegadasCompra | null {
  let desde: Mes | null = null;
  let hasta: Mes | null = null;
  for (const e of entregas) {
    if (e.activo === false) continue;
    const mes = e.periodo.slice(0, 7);
    if (desde === null || mes < desde) desde = mes;
    if (hasta === null || mes > hasta) hasta = mes;
  }
  return desde === null || hasta === null ? null : { desde, hasta };
}

/**
 * La forma de pago resumida de una compra (§3.1 y §5.2). Cuadre, en este orden: sin partes `sin_forma_pago`; sin líneas activas
 * `sin_lineas`; alguna línea activa sin costo `sin_costo`; casilla marcada sin IGV vigente `sin_igv`; |Σ montos − valor| ≤ 1.00 `cuadra`;
 * si no, `no_cuadra`. Sin forma de pago igual calcula `costo_vigente` y `valor_para_pagar` (la hoja los muestra en su aviso).
 */
export function calcularFormaPago(e: EntradaFormaPago): FormaPagoApi {
  const partes = e.partes;
  const tipos = partes.map((p) => p.tipo);
  const m = modalidadDeTipos(tipos);
  const modalidad = m === "no_admitida" ? null : m;
  const total = redondear2(partes.reduce((a, p) => a + Number(p.monto), 0));
  const c = costoVigente(e.lineas);
  const valor = valorParaPagar(c.costo, e.con_igv, e.igv_pct);
  const cuadre: CuadrePago =
    partes.length === 0
      ? "sin_forma_pago"
      : c.lineas_activas === 0
        ? "sin_lineas"
        : c.lineas_sin_costo > 0
          ? "sin_costo"
          : e.con_igv && e.igv_pct === null
            ? "sin_igv"
            : Math.abs(total - (valor ?? 0)) <= TOLERANCIA_CUADRE_PAGOS + 1e-9
              ? "cuadra"
              : "no_cuadra";
  const compara = cuadre === "cuadra" || cuadre === "no_cuadra";
  const diferencia = compara && valor !== null ? redondear2(total - valor) : null;
  const diferenciaPct = diferencia !== null && valor !== null && valor !== 0 ? redondear1((diferencia / valor) * 100) : null;
  const forma: Omit<FormaPagoApi, "avisos"> = {
    modalidad,
    partes: contarPorTipo(partes),
    con_igv: e.con_igv,
    igv_pct: e.igv_pct,
    total_pagos: total,
    costo_vigente: c.costo === null ? null : redondear2(c.costo),
    valor_para_pagar: valor,
    valor_completo: c.lineas_activas > 0 && c.lineas_sin_costo === 0,
    lineas_sin_costo: c.lineas_sin_costo,
    cuadre,
    diferencia,
    diferencia_pct: diferenciaPct,
  };
  return { ...forma, avisos: avisosFormaPago(forma, e) };
}

// ─── Avisos (§5.3) ───

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

/** `2026-12-01` → `01-dic-26` (como escribe la ficha las fechas de pago: «15-mar-27 → 30-mar-27»). */
export function fechaPagoCorta(fecha: string): string {
  const [a, mm, d] = fecha.slice(0, 10).split("-").map(Number);
  return `${String(d).padStart(2, "0")}-${MESES_CORTOS[mm - 1] ?? "?"}-${String(a % 100).padStart(2, "0")}`;
}

/** `12000` → `12,000.00`. */
export const montoTexto = (n: number): string => n.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `S/` o `US$`. */
export const simboloMoneda = (m: Moneda): string => (m === "USD" ? "US$" : "S/");

/** Texto del aviso `pago_en_pasado` de una parte: distinto con y sin OC emitida. */
export function textoPagoEnPasado(fecha: string, etapa: EtapaCompra): string {
  return etapa === "oc_emitida"
    ? "La fecha probable ya pasó: márcala como pagada o cámbiala."
    : `La compra aún no tiene OC emitida y su pago del ${fechaPagoCorta(fecha)} ya pasó: cambia la fecha o avanza la compra.`;
}

const MS_POR_DIA = 86_400_000;
const isoDeMs = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** `aaaa-mm` → «mar-27». */
const mesPagoCorto = (mes: Mes): string => fechaPagoCorta(`${mes}-01`).slice(3);

/** Primer día del mes `aaaa-mm` movido `n` meses. */
function primerDiaMovido(mes: Mes, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  return isoDeMs(Date.UTC(a, m - 1 + n, 1));
}

/** El último día del mes `aaaa-mm` movido `n` meses, más `dias`. */
function ultimoDiaMovido(mes: Mes, n: number, dias = 0): string {
  const [a, m] = mes.split("-").map(Number);
  return isoDeMs(Date.UTC(a, m + n, 0) + dias * MS_POR_DIA);
}

/**
 * E2 (§5.3): los avisos de la fecha probable de UNA parte contra la fecha de la compra y los meses de llegada VIGENTES. Pura y sin `id`: la usa
 * la lectura y también puede usarla el editor mientras la persona escribe. Un crédito ANTES de la llegada no avisa (en importación suele
 * contarse desde el zarpe). Si se mueve un embarque, las fechas no cambian: cambia lo que sale aquí.
 */
export function avisosDeFechaPago(
  parte: { tipo: string; fecha: string },
  c: { fecha_compra?: string | null; llegadas?: LlegadasCompra | null },
): { codigo: CodigoAvisoFechaPago; texto: string }[] {
  const fecha = parte.fecha.slice(0, 10);
  const avisos: { codigo: CodigoAvisoFechaPago; texto: string }[] = [];
  if (c.fecha_compra && fecha < c.fecha_compra.slice(0, 10)) avisos.push({ codigo: "pago_antes_de_compra", texto: "Es anterior a la fecha de la compra." });
  const l = c.llegadas;
  if (!l) return avisos;
  if (parte.tipo === "adelanto" && fecha > ultimoDiaMovido(l.desde, 0)) {
    avisos.push({ codigo: "adelanto_despues_de_llegada", texto: `Un adelanto se paga antes de que llegue la mercadería (llega en ${mesPagoCorto(l.desde)}).` });
  }
  if (parte.tipo === "contado" && (fecha < primerDiaMovido(l.desde, -1) || fecha > ultimoDiaMovido(l.hasta, 1))) {
    const cuando = l.desde === l.hasta ? `en ${mesPagoCorto(l.desde)}` : `entre ${mesPagoCorto(l.desde)} y ${mesPagoCorto(l.hasta)}`;
    avisos.push({ codigo: "contado_lejos_de_llegada", texto: `El contado se paga al recibir: la mercadería llega ${cuando}.` });
  }
  if (parte.tipo === "credito" && fecha > ultimoDiaMovido(l.hasta, 0, DIAS_CREDITO_LEJOS)) {
    avisos.push({ codigo: "credito_lejos_de_llegada", texto: `Queda a más de ${DIAS_CREDITO_LEJOS} días de la última llegada.` });
  }
  return avisos;
}

/** `adelanto_despues_de_credito`: algún adelanto posterior a algún contado o crédito, si al menos uno de los dos sigue sin pagar. */
export const hayAdelantoDespuesDeOtroPago = (partes: readonly { tipo: string; fecha: string; pagado_el?: string | null }[]): boolean =>
  partes.some(
    (a) => a.tipo === "adelanto" && partes.some((o) => o.tipo !== "adelanto" && a.fecha.slice(0, 10) > o.fecha.slice(0, 10) && ((a.pagado_el ?? null) === null || (o.pagado_el ?? null) === null)),
  );

/** `true` si algún aviso es de fecha: «Revisar fechas de pago» en Registro y `forma_pago=con_avisos`. */
export const conAvisosDeFecha = (f: Pick<FormaPagoApi, "avisos">): boolean => f.avisos.some((a) => (CODIGOS_AVISO_FECHA_PAGO as readonly string[]).includes(a.codigo));

/**
 * Los avisos de una forma de pago ya calculada: los de fecha de cada parte SIN PAGAR (una pagada ya no se puede cambiar) y los de la compra
 * (adelanto después de otro pago y cuadre).
 */
export function avisosFormaPago(
  f: Omit<FormaPagoApi, "avisos">,
  e: Pick<EntradaFormaPago, "partes" | "etapa" | "moneda" | "hoy" | "fecha_compra" | "llegadas">,
): AvisoPagoApi[] {
  const avisos: AvisoPagoApi[] = [];
  // Una compra desestimada ya no espera ningún pago: no se le pide marcar ni cambiar fechas.
  if (e.etapa !== "desestimada") {
    for (const p of ordenarPartes(e.partes)) {
      if (p.pagado_el !== null) continue;
      if (estadoDePago(p, e.hoy) === "vencido") avisos.push({ codigo: "pago_en_pasado", pago_id: p.id, texto: textoPagoEnPasado(p.fecha, e.etapa) });
      for (const a of avisosDeFechaPago(p, e)) avisos.push({ codigo: a.codigo, pago_id: p.id, texto: a.texto });
    }
    if (hayAdelantoDespuesDeOtroPago(e.partes)) {
      avisos.push({ codigo: "adelanto_despues_de_credito", pago_id: null, texto: "Hay un adelanto después de un pago de contado o de crédito." });
    }
  }
  const s = simboloMoneda(e.moneda);
  if (f.cuadre === "no_cuadra" && f.valor_para_pagar !== null && f.diferencia !== null) {
    const igv = f.con_igv ? `con IGV ${f.igv_pct ?? 0} %` : "sin IGV";
    const pct = f.diferencia_pct === null ? "" : ` (${f.diferencia_pct.toLocaleString("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %)`;
    avisos.push({
      codigo: "pagos_no_cuadran",
      pago_id: null,
      texto: `Los pagos suman ${s} ${montoTexto(f.total_pagos)} y el valor para pagar es ${s} ${montoTexto(f.valor_para_pagar)} (${igv}): diferencia ${montoTexto(f.diferencia)}${pct}.`,
    });
  }
  if (f.cuadre === "sin_costo") {
    const n = f.lineas_sin_costo;
    avisos.push({ codigo: "costo_incompleto", pago_id: null, texto: `${n} ${n === 1 ? "línea" : "líneas"} sin costo: no se puede comprobar que los pagos cuadren.` });
  }
  if (f.cuadre === "sin_igv") {
    avisos.push({ codigo: "igv_no_disponible", pago_id: null, texto: "No hay IGV vigente en Parámetros teóricos: no se puede comprobar que los pagos cuadren." });
  }
  return avisos;
}

/** Los códigos de aviso de la compra (sin los de parte), para la hoja. */
export const avisosDeCompra = (f: FormaPagoApi): CodigoAvisoPago[] => [...new Set(f.avisos.filter((a) => a.pago_id === null).map((a) => a.codigo))];

// ─── Resumen del evento `editar_pagos` (§3.2: «Pagos: Crédito 1 de 2 · 15-mar-27 → 30-mar-27», «Pagos con IGV: no → sí») ───

type ParteResumen = { id?: string | null; tipo: string; fecha: string; monto: number | string; nota?: string | null; created_at?: string | null };

function rotulos(partes: readonly ParteResumen[]): Map<string, string> {
  const ordenadas = ordenarPartes(partes.map((p, i) => ({ ...p, clave: p.id ?? `nueva:${i}`, created_at: p.created_at ?? (p.id ? "" : `~${String(i).padStart(4, "0")}`) })));
  const total = contarPorTipo(ordenadas);
  const visto = { adelanto: 0, contado: 0, credito: 0 };
  const salida = new Map<string, string>();
  for (const p of ordenadas) {
    const tipo: TipoPago = esTipoPago(p.tipo) ? p.tipo : "credito";
    visto[tipo] += 1;
    salida.set(p.clave, total[tipo] > 1 ? `${ETIQUETA_TIPO_PAGO[tipo]} ${visto[tipo]} de ${total[tipo]}` : ETIQUETA_TIPO_PAGO[tipo]);
  }
  return salida;
}

/**
 * El `p_resumen` de `guardar_pagos_compra` cuando ya había partes: qué cambió, en una línea de hasta 300 caracteres. `null` si antes no había
 * partes (la base escribe «Forma de pago definida: …»). Sin cambios visibles (solo notas) dice «Pagos: notas».
 */
export function resumenEdicionPagos(
  antes: { con_igv: boolean; partes: readonly (ParteResumen & { id: string })[] },
  despues: { con_igv: boolean; partes: readonly ParteResumen[] },
): string | null {
  if (antes.partes.length === 0) return null;
  const rotAntes = rotulos(antes.partes);
  const rotDespues = rotulos(despues.partes);
  const cambios: string[] = [];
  if (antes.con_igv !== despues.con_igv) cambios.push(`Pagos con IGV: ${antes.con_igv ? "sí" : "no"} → ${despues.con_igv ? "sí" : "no"}`);
  const porId = new Map(antes.partes.map((p) => [p.id, p]));
  const siguen = new Set<string>();
  let notas = false;
  despues.partes.forEach((p, i) => {
    const previa = p.id ? porId.get(p.id) : undefined;
    const rotulo = rotDespues.get(p.id ?? `nueva:${i}`) ?? ETIQUETA_TIPO_PAGO[esTipoPago(p.tipo) ? p.tipo : "credito"];
    if (!previa) {
      cambios.push(`+ ${rotulo} · ${fechaPagoCorta(p.fecha)} · ${montoTexto(Number(p.monto))}`);
      return;
    }
    siguen.add(previa.id);
    const partes: string[] = [];
    if (previa.tipo !== p.tipo) partes.push(`${ETIQUETA_TIPO_PAGO[esTipoPago(previa.tipo) ? previa.tipo : "credito"]} → ${ETIQUETA_TIPO_PAGO[esTipoPago(p.tipo) ? p.tipo : "credito"]}`);
    if (previa.fecha.slice(0, 10) !== p.fecha.slice(0, 10)) partes.push(`${fechaPagoCorta(previa.fecha)} → ${fechaPagoCorta(p.fecha)}`);
    if (redondear2(Number(previa.monto)) !== redondear2(Number(p.monto))) partes.push(`${montoTexto(Number(previa.monto))} → ${montoTexto(Number(p.monto))}`);
    if (partes.length > 0) cambios.push(`${rotulo} · ${partes.join(" · ")}`);
    else if ((previa.nota ?? null) !== (p.nota ?? null)) notas = true;
  });
  for (const p of antes.partes) {
    if (!siguen.has(p.id)) cambios.push(`− ${rotAntes.get(p.id) ?? p.tipo} · ${fechaPagoCorta(p.fecha)} · ${montoTexto(Number(p.monto))}`);
  }
  if (cambios.length === 0) cambios.push(notas ? "notas" : "sin cambios");
  const texto = `Pagos: ${cambios.join("; ")}`;
  return texto.length > 300 ? `${texto.slice(0, 299)}…` : texto;
}

// ─── Errores de las funciones de la `0065` ───

/** `detalle` se esparce en la respuesta: `{ error, codigo, detalle: { … } }` (`pago_pagado` → `detalle.pago_id`; `en_aprobacion` → `detalle.etapa`). */
export type ErrorPago = { status: number; codigo: CodigoErrorPago; mensaje: string; detalle?: Record<string, unknown> };

/** Motivos `{ ok: false, motivo }` de `guardar_pagos_compra`, `marcar_pago_compra`, `desmarcar_pago_compra` y `crear_compra_con_pagos`. */
const MOTIVOS_PAGO: Record<string, CodigoErrorPago> = {
  sin_permiso: "sin_permiso",
  datos_invalidos: "datos_invalidos",
  no_encontrada: "compra_no_encontrada",
  compra_cancelada: "compra_cancelada",
  solo_borrador_propio: "solo_borrador_propio",
  pagos_cambio: "pagos_cambio",
  en_aprobacion: "en_aprobacion",
  motivo_requerido: "motivo_requerido",
  pago_no_encontrado: "pago_no_encontrado",
  sin_oc_emitida: "sin_oc_emitida",
  pago_cambio: "pago_cambio",
  ya_pagado: "ya_pagado",
  no_pagado: "no_pagado",
  fecha_invalida: "fecha_invalida",
  modalidad_no_admitida: "modalidad_no_admitida",
  sin_forma_de_pago: "sin_forma_de_pago",
};

/** El `{ status, codigo, mensaje }` de un código de pagos (con texto propio si se pasa). */
export function errorDePago(codigo: CodigoErrorPago, mensaje?: string, detalle?: Record<string, unknown>): ErrorPago {
  return { status: ESTADO_HTTP_ERROR_PAGO[codigo], codigo, mensaje: mensaje ?? MENSAJE_ERROR_PAGO[codigo], ...(detalle ? { detalle } : {}) };
}

/** Un motivo de la base → error de la API; `null` si el motivo no es de pagos (quien llama lo traduce con su propia tabla). */
export function errorDeMotivoPago(motivo: string): ErrorPago | null {
  const codigo = MOTIVOS_PAGO[motivo];
  return codigo ? errorDePago(codigo) : null;
}

/**
 * Las excepciones de `compra_escribir_pagos` (se propagan por `guardar_pagos_compra` y `crear_compra_con_pagos` y deshacen todo):
 * `CP001 pago_pagado` (detail = id de la parte), `CP002 pagado_no_admitido` (detail = posición) y `CP003 pagos_invalidos` (detail = razón).
 * `null` si el error no es de pagos.
 *
 * QA 4: la respuesta lleva SIEMPRE el mensaje propio de la API; el `detail` de la base nunca se pega al texto (es interno y en el idioma de la
 * migración). Lo único que pasa es el `pago_id` de `CP001` (el id de la parte, que la propia compra ya expone), como dato aparte y nunca
 * dentro del mensaje. Quien llama registra el `detail` de CP002 y CP003 en el log.
 */
export function errorDePagoDb(code: string | null | undefined, details?: string | null): ErrorPago | null {
  if (code === "CP001") return errorDePago("pago_pagado", undefined, details ? { detalle: { pago_id: details } } : undefined);
  if (code === "CP002") return errorDePago("pagado_no_admitido");
  if (code === "CP003") return errorDePago("pagos_invalidos");
  return null;
}

const esRegistro = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

export type ResultadoFuncionPago =
  | { ok: true; compra_id: string; pagos_revision: number; accion: string | null; pago_id: string | null }
  | { ok: false; motivo: string; detalle: Record<string, unknown> | null };

/** Lee el `jsonb` de `guardar_pagos_compra`, `marcar_pago_compra` o `desmarcar_pago_compra` sin confiar en su forma. */
export function interpretarResultadoPago(data: unknown): ResultadoFuncionPago {
  if (!esRegistro(data)) return { ok: false, motivo: "desconocido", detalle: null };
  if (data.ok === true && typeof data.compra_id === "string" && typeof data.pagos_revision === "number") {
    return {
      ok: true,
      compra_id: data.compra_id,
      pagos_revision: data.pagos_revision,
      accion: typeof data.accion === "string" ? data.accion : null,
      pago_id: typeof data.pago_id === "string" ? data.pago_id : null,
    };
  }
  return { ok: false, motivo: typeof data.motivo === "string" ? data.motivo : "desconocido", detalle: esRegistro(data.detalle) ? data.detalle : null };
}
