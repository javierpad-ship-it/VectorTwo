import { formatearDecimal, formatearNumero } from "@/lib/formato";
import { ETIQUETA_MODALIDAD_PAGO, ETIQUETA_TIPO_PAGO, type FormaPagoApi, type LineaCompraApi, type Moneda, type PagoApi } from "./tipos-api";

/**
 * El correo a SA de formato fijo «SA-1» (ficha 08h §12.5, decisiones 366 y 371). PURO y determinista: sin red, sin entorno y sin reloj (la
 * fecha de la referencia entra como dato). Misma compra, revisión, destinatarios y origen ⇒ mismo asunto, texto y HTML.
 *
 *   * `destinatariosSa`: Para = los SA externos; CC fijo = quien creó la compra y quien aprobó JPA en la ronda (una vez si son la misma
 *     persona; solo perfiles activos con correo); Responder a = quien aprobó JPA.
 *   * `armarCorreoSa`: asunto (una sola línea: sin saltos ni caracteres de control, contra la inyección de cabeceras), texto y HTML con el
 *     mismo contenido y las mismas cifras (R-42). Todo valor que viene de la base se escapa en el HTML (`escaparHtml`).
 *   * `mailtoDe` y `textoParaCopiar`: el respaldo sin servicio (`MAX_MAILTO = 1800`; si no cabe, el cuerpo pide pegar el texto copiado).
 */

export const FORMATO_SA = "SA-1" as const;
/** Largo máximo del `mailto:` completo (Outlook de escritorio y el manejador de enlaces de Windows recortan cerca de 2 048). */
export const MAX_MAILTO = 1800;
/** Cuerpo del `mailto:` cuando el texto no cabe en el enlace: la pantalla lo copió al portapapeles con el mismo clic. */
export const CUERPO_PEGAR = "Pega aquí el detalle de la compra (Ctrl+V o Cmd+V): Vector2 lo copió al abrir este correo.";
/** La instrucción que siempre lleva el correo (R-32). */
export const INSTRUCCION_SA = "Responde OK para aprobar, o indica qué cambiar";

export const AVISOS_CORREO_SA = ["creador_sin_usuario", "lineas_sin_costo", "lote_sin_reparto"] as const;
export type AvisoCorreoSa = (typeof AVISOS_CORREO_SA)[number];

// ─── Formatos ───

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"] as const;

/** `aaaa-mm` → «nov-26». */
export function mesCorto(periodo: string): string {
  const m = Number(periodo.slice(5, 7));
  return `${MESES[m - 1] ?? periodo.slice(5, 7)}-${periodo.slice(2, 4)}`;
}

/** `S/ 12,000.00`, `USD 18,450.00`. */
export const dinero = (moneda: Moneda, n: number): string => `${moneda === "PEN" ? "S/" : moneda} ${formatearDecimal(n, 2)}`;

/** `3,150`. */
export const unidades = (n: number): string => formatearNumero(Math.round(n));

/** Instante ISO → `08/12/2026 09:40` en hora de Lima; el texto tal cual si no es una fecha. */
export function fechaHoraCorreo(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return `${v("day")}/${v("month")}/${v("year")} ${v("hour")}:${v("minute")}`;
}

/** Un valor de la base en una sola línea: sin saltos ni caracteres de control (texto del correo y asunto). */
export const unaLinea = (s: string): string =>
  s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s{2,}/g, " ").trim();

/** Escapa `& < > " '` (todo valor de la base que va al HTML). */
export const escaparHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** «A», «A y B», «A, B y C». */
export function unirY(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;
}

const plural = (n: number, uno: string, varios: string): string => `${formatearNumero(n)} ${n === 1 ? uno : varios}`;

// ─── Destinatarios (§12.5.1, decisión 371) ───

export type PersonaCorreo = { nombre: string; email: string };
/** Un perfil de Vector2 (creador o aprobador JPA): solo va si está activo y tiene correo. */
export type PerfilCorreo = { id: string; nombre: string | null; email: string | null; activo: boolean };
export type ExternoCorreo = { nombre: string; email: string };

export type DestinatariosSa = { para: PersonaCorreo[]; cc: PersonaCorreo[]; responder_a: PersonaCorreo[]; avisos: AvisoCorreoSa[] };

const persona = (p: PerfilCorreo | null): PersonaCorreo | null => {
  if (!p || !p.activo) return null;
  const email = (p.email ?? "").trim().toLowerCase();
  if (email === "") return null;
  const nombre = unaLinea(p.nombre ?? "");
  return { nombre: nombre === "" ? email : nombre, email };
};

/**
 * Para = los SA externos (sin repetir correos); CC = {creador, aprobador JPA de la ronda}, una vez si es la misma persona y nunca uno que ya
 * esté en Para; quien reenvía NO se quita. Un creador inactivo o eliminado no va y suma `creador_sin_usuario`. Responder a = el aprobador JPA.
 */
export function destinatariosSa(a: { externos: readonly ExternoCorreo[]; creador: PerfilCorreo | null; aprobador_jpa: PerfilCorreo | null }): DestinatariosSa {
  const vistos = new Set<string>();
  const para: PersonaCorreo[] = [];
  for (const x of a.externos) {
    const email = x.email.trim().toLowerCase();
    if (email === "" || vistos.has(email)) continue;
    vistos.add(email);
    para.push({ nombre: unaLinea(x.nombre) || email, email });
  }
  const cc: PersonaCorreo[] = [];
  const creador = persona(a.creador);
  const jpa = persona(a.aprobador_jpa);
  for (const p of [creador, jpa]) {
    if (!p || vistos.has(p.email)) continue;
    vistos.add(p.email);
    cc.push(p);
  }
  return { para, cc, responder_a: jpa ? [jpa] : [], avisos: creador ? [] : ["creador_sin_usuario"] };
}

// ─── El correo (§12.5.2 a §12.5.4) ───

export type LineaCorreo = Pick<LineaCompraApi, "tipo" | "marca" | "agrupacion_marca" | "ruta" | "unidades" | "costo_unitario"> & {
  entregas: readonly { periodo: string; unidades: number }[];
  reparto: { filas: readonly { ruta: string; unidades: number }[] } | null;
};

export type CompraCorreo = {
  id: string;
  numero: string;
  revision: number;
  proveedor: { nombre: string };
  moneda: Moneda;
  totales: { unidades: number; costo: number | null };
  llegadas: { desde: string; hasta: string; entregas: number } | null;
  lineas: readonly LineaCorreo[];
  /** 08p E2 (M14): SA aprueba también el compromiso de pago. Sin partes, el correo dice «Sin forma de pago». */
  pagos?: readonly Pick<PagoApi, "tipo" | "parte" | "partes_del_tipo" | "fecha" | "monto" | "nota">[];
  forma_pago?: Pick<FormaPagoApi, "modalidad" | "con_igv" | "total_pagos"> | null;
};

export type OrigenCorreoSa = { tipo: "automatico" } | { tipo: "preparado"; por: string; at: string };

export type DatosCorreoSa = {
  compra: CompraCorreo;
  /** Nombres de los SA externos (el saludo). */
  para: readonly string[];
  /** Nombres en copia (la frase «responde a todos: así le llega a …»). */
  cc: readonly string[];
  /** Nombre de quien creó la compra (`compras.usuario_nombre`). */
  comprador: string;
  aprobacion_jpa: { nombre: string; at: string; en_sustitucion: boolean };
  /**
   * Base del enlace «Ver en Vector2»: `URL_PUBLICA` (https, validada en `configuracion.ts`). `null` = sin `URL_PUBLICA`: el correo va SIN
   * el enlace (nunca con el origen de la petición; hallazgo M1 de seguridad). El envío por el servicio la exige; la vista previa y el
   * respaldo `mailto:` pueden ir sin ella.
   */
  url_publica: string | null;
  /** Automático al aprobar JPA (la fecha es la de la aprobación) o preparado por alguien (reenvío, `mailto:`, copiar). */
  origen: OrigenCorreoSa;
};

export type CorreoSaArmado = { asunto: string; texto: string; html: string; avisos: AvisoCorreoSa[] };

type LineaArmada = {
  i: number;
  cabeza: string;
  unidades: number;
  costo_unitario: number | null;
  total: number | null;
  llegadas: { mes: string; unidades: number }[];
};

/** La forma de pago del correo: una fila por parte y el resumen («Adelanto + crédito · con IGV»). */
type PagosCorreo = { resumen: string; total: string; filas: { parte: string; fecha: string; monto: string; nota: string }[] };

const SIN_FORMA_DE_PAGO = "Sin forma de pago";

/** `2027-03-05` → `05/03/2027`, como las demás fechas del correo. */
const fechaCorreo = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function pagosDelCorreo(c: CompraCorreo): PagosCorreo | null {
  const partes = c.pagos ?? [];
  const f = c.forma_pago ?? null;
  if (partes.length === 0 || !f) return null;
  return {
    resumen: [f.modalidad === null ? null : ETIQUETA_MODALIDAD_PAGO[f.modalidad], f.con_igv ? "con IGV" : "sin IGV"].filter((x) => x !== null).join(" · "),
    total: dinero(c.moneda, f.total_pagos),
    filas: partes.map((p) => ({
      parte: p.partes_del_tipo > 1 ? `${ETIQUETA_TIPO_PAGO[p.tipo]} ${p.parte} de ${p.partes_del_tipo}` : ETIQUETA_TIPO_PAGO[p.tipo],
      fecha: fechaCorreo(p.fecha),
      monto: dinero(c.moneda, p.monto),
      nota: unaLinea(p.nota ?? ""),
    })),
  };
}

type Contenido = {
  asunto: string;
  saludo: string;
  respondeA: string;
  compra: string;
  filas: [string, string][];
  resumen: { ruta: string; unidades: number; costo: number | null }[];
  lineas: LineaArmada[];
  total: string;
  /** `null` = «Sin forma de pago». */
  pagos: PagosCorreo | null;
  enlace: string | null;
  referencia: string;
  avisos: AvisoCorreoSa[];
};

const sinDefinir = "costo sin definir";

function contenido(d: DatosCorreoSa): Contenido {
  const c = d.compra;
  const proveedor = unaLinea(c.proveedor.nombre);
  const avisos = new Set<AvisoCorreoSa>();
  const resumen = new Map<string, { unidades: number; costo: number | null }>();
  const sumar = (ruta: string, u: number, costo: number | null) => {
    const r = resumen.get(ruta) ?? { unidades: 0, costo: null };
    r.unidades += u;
    if (costo !== null) r.costo = (r.costo ?? 0) + costo;
    resumen.set(ruta, r);
  };

  let sinCosto = 0;
  const lineas: LineaArmada[] = c.lineas.map((l, k) => {
    const marca = l.marca ? unaLinea(l.marca) : null;
    const agrupacion = l.agrupacion_marca ? unaLinea(l.agrupacion_marca) : null;
    const cu = l.costo_unitario;
    if (cu === null) sinCosto += 1;
    let cabeza: string;
    if (l.tipo === "especifica") {
      const ruta = l.ruta ? unaLinea(l.ruta) : "sin línea de producto";
      cabeza = [marca ?? agrupacion ?? "Sin marca", ruta, marca !== null ? agrupacion : null].filter((x): x is string => x !== null).join(" · ");
      sumar(ruta, l.unidades, cu === null ? null : cu * l.unidades);
    } else {
      const filas = l.reparto?.filas ?? [];
      const repartoTxt =
        filas.length > 0 ? `lote en ${filas.length} GML (${filas.map((f) => `${unaLinea(f.ruta)} ${unidades(f.unidades)} u`).join("; ")})` : "lote sin reparto";
      if (filas.length === 0) avisos.add("lote_sin_reparto");
      for (const f of filas) sumar(unaLinea(f.ruta), f.unidades, cu === null ? null : cu * f.unidades);
      cabeza = [marca ?? agrupacion ?? "Sin marca", repartoTxt, marca !== null ? agrupacion : null].filter((x): x is string => x !== null).join(" · ");
    }
    const porMes = new Map<string, number>();
    for (const e of [...l.entregas].sort((a, b) => (a.periodo < b.periodo ? -1 : a.periodo > b.periodo ? 1 : 0))) porMes.set(e.periodo, (porMes.get(e.periodo) ?? 0) + e.unidades);
    return {
      i: k + 1,
      cabeza,
      unidades: l.unidades,
      costo_unitario: cu,
      total: cu === null ? null : cu * l.unidades,
      llegadas: [...porMes].map(([p, u]) => ({ mes: mesCorto(p), unidades: u })),
    };
  });
  if (sinCosto > 0) avisos.add("lineas_sin_costo");

  const totalDinero = c.totales.costo === null ? sinDefinir : dinero(c.moneda, c.totales.costo);
  const total = `${unidades(c.totales.unidades)} u · ${totalDinero}${sinCosto > 0 && c.totales.costo !== null ? ` (sin costo en ${plural(sinCosto, "línea", "líneas")})` : ""}`;
  const ll = c.llegadas;
  const llegada =
    ll === null ? "sin entregas" : ll.desde === ll.hasta ? `${mesCorto(ll.desde)} (${plural(ll.entregas, "entrega", "entregas")})` : `${mesCorto(ll.desde)} a ${mesCorto(ll.hasta)} (${plural(ll.entregas, "entrega", "entregas")})`;
  const jpa = `${unaLinea(d.aprobacion_jpa.nombre)} · ${fechaHoraCorreo(d.aprobacion_jpa.at)}${d.aprobacion_jpa.en_sustitucion ? " · en sustitución" : ""}`;
  const comprador = unaLinea(d.comprador) || "—";
  const nombresPara = d.para.map(unaLinea).filter((x) => x !== "");
  const copia = [...new Set(d.cc.map(unaLinea).filter((x) => x !== ""))];
  const origen = d.origen.tipo === "automatico" ? `enviado automáticamente al aprobar JPA el ${fechaHoraCorreo(d.aprobacion_jpa.at)}` : `preparado por ${unaLinea(d.origen.por) || "—"} el ${fechaHoraCorreo(d.origen.at)}`;
  return {
    asunto: unaLinea(`Vector2 · Aprobación SA · ${unaLinea(c.numero)} · ${proveedor} · ${totalDinero}`),
    saludo: nombresPara.length === 1 ? `Hola, ${nombresPara[0]}:` : "Hola:",
    respondeA: copia.length > 0 ? `responde a todos: así le llega a ${unirY(copia.map((x, i) => (i === 0 ? x : `a ${x}`)))}` : "",
    compra: `${unaLinea(c.numero)} · rev. ${c.revision}`,
    filas: [
      ["Proveedor", proveedor],
      ["Comprador", comprador],
      ["Aprobó JPA", jpa],
      ["Total", total],
      ["Llegada esperada", llegada],
    ],
    resumen: [...resumen].map(([ruta, r]) => ({ ruta, unidades: r.unidades, costo: r.costo })),
    lineas,
    total,
    pagos: pagosDelCorreo(c),
    enlace: d.url_publica ? `${d.url_publica.replace(/\/+$/, "")}/compras/registro?compra=${encodeURIComponent(c.id)}` : null,
    referencia: `Ref. Vector2: ${unaLinea(c.numero)} · rev. ${c.revision} · formato ${FORMATO_SA} · ${origen}`,
    avisos: [...avisos],
  };
}

const precio = (moneda: Moneda, n: number | null): string => (n === null ? sinDefinir : dinero(moneda, n));
const lineaCosto = (moneda: Moneda, l: LineaArmada): string =>
  l.costo_unitario === null ? `${unidades(l.unidades)} u × ${sinDefinir}` : `${unidades(l.unidades)} u × ${dinero(moneda, l.costo_unitario)} = ${dinero(moneda, l.total ?? 0)}`;
const llegaTxt = (l: LineaArmada): string => (l.llegadas.length === 0 ? "" : ` · llega ${l.llegadas.map((x) => `${x.mes} ${unidades(x.unidades)} u`).join(", ")}`);

function armarTexto(k: Contenido, numero: string, moneda: Moneda): string {
  const t: string[] = [];
  t.push(k.saludo, "");
  t.push(`Te enviamos para tu aprobación la compra ${numero}, que JPA ya aprobó.`);
  t.push(`${INSTRUCCION_SA}${k.respondeA !== "" ? ` (${k.respondeA})` : ""}.`, "");
  t.push(`COMPRA ${k.compra}`);
  for (const [r, v] of k.filas) t.push(`${r}: ${v}`);
  t.push("");
  if (k.resumen.length >= 2) {
    t.push(`RESUMEN POR GML (${k.resumen.length})`);
    for (const r of k.resumen) t.push(`- ${r.ruta}: ${unidades(r.unidades)} u · ${precio(moneda, r.costo)}`);
    t.push("");
  }
  t.push(`DETALLE POR LÍNEA (${k.lineas.length})`);
  for (const l of k.lineas) {
    t.push(`${l.i}. ${l.cabeza}`);
    t.push(`   ${lineaCosto(moneda, l)}${llegaTxt(l)}`);
  }
  t.push("");
  t.push(`Total de la compra: ${k.total}`, "");
  if (k.pagos === null) t.push(SIN_FORMA_DE_PAGO, "");
  else {
    t.push(`FORMA DE PAGO: ${k.pagos.resumen}`);
    for (const p of k.pagos.filas) t.push(`- ${p.parte} · ${p.fecha} · ${p.monto}${p.nota === "" ? "" : ` · ${p.nota}`}`);
    t.push(`Total de pagos: ${k.pagos.total}`, "");
  }
  if (k.enlace !== null) t.push(`Ver en Vector2 (para el equipo; pide usuario): ${k.enlace}`, "");
  t.push(k.referencia);
  return t.join("\n");
}

const TD = 'style="padding:6px 8px;border-bottom:1px solid #e5e7eb;vertical-align:top"';
const TD_NUM = 'style="padding:6px 8px;border-bottom:1px solid #e5e7eb;vertical-align:top;text-align:right;white-space:nowrap"';
const TH = 'style="padding:6px 8px;border-bottom:2px solid #d1d5db;text-align:left;font-weight:600"';
const TH_NUM = 'style="padding:6px 8px;border-bottom:2px solid #d1d5db;text-align:right;font-weight:600"';
const H2 = 'style="font-size:15px;font-weight:600;margin:20px 0 8px 0"';
const TABLA = 'style="width:100%;border-collapse:collapse;font-size:13px"';

function armarHtml(k: Contenido, numero: string, moneda: Moneda): string {
  const e = escaparHtml;
  const h: string[] = [];
  h.push('<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>', e(k.asunto), "</title></head>");
  h.push('<body style="margin:0;padding:0;background:#ffffff">');
  h.push(
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;margin:0 auto;font-family:-apple-system,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;color:#1f2937;background:#ffffff"><tr><td style="padding:16px">',
  );
  h.push(`<p style="margin:0 0 12px 0">${e(k.saludo)}</p>`);
  h.push(`<p style="margin:0 0 12px 0">Te enviamos para tu aprobación la compra ${e(numero)}, que JPA ya aprobó.</p>`);
  h.push(`<div style="border:1px solid #93c5fd;background:#eff6ff;padding:10px 12px;margin:0 0 4px 0"><strong>${e(INSTRUCCION_SA)}</strong></div>`);
  if (k.respondeA !== "") h.push(`<p style="margin:0 0 12px 0;font-size:12px;color:#4b5563">${e(`R${k.respondeA.slice(1)}`)}</p>`);
  h.push(`<h2 ${H2}>Compra ${e(k.compra)}</h2>`);
  h.push(`<table role="presentation" ${TABLA}>`);
  for (const [r, v] of k.filas) h.push(`<tr><td ${TD} width="35%"><strong>${e(r)}</strong></td><td ${TD}>${e(v)}</td></tr>`);
  h.push("</table>");
  if (k.resumen.length >= 2) {
    h.push(`<h2 ${H2}>Resumen por GML (${k.resumen.length})</h2>`);
    h.push(`<table role="presentation" ${TABLA}><tr><th ${TH}>GML</th><th ${TH_NUM}>Unidades</th><th ${TH_NUM}>Costo</th></tr>`);
    for (const r of k.resumen) h.push(`<tr><td ${TD}>${e(r.ruta)}</td><td ${TD_NUM}>${e(unidades(r.unidades))} u</td><td ${TD_NUM}>${e(precio(moneda, r.costo))}</td></tr>`);
    h.push("</table>");
  }
  h.push(`<h2 ${H2}>Detalle por línea (${k.lineas.length})</h2>`);
  h.push(
    `<table role="presentation" ${TABLA}><tr><th ${TH}>#</th><th ${TH}>Línea</th><th ${TH_NUM}>Unidades</th><th ${TH_NUM}>Costo u.</th><th ${TH_NUM}>Total</th><th ${TH}>Llegada</th></tr>`,
  );
  for (const l of k.lineas) {
    const llegadas = l.llegadas.map((x) => `${e(x.mes)} ${e(unidades(x.unidades))} u`).join("<br>");
    h.push(
      `<tr><td ${TD}>${l.i}</td><td ${TD}>${e(l.cabeza)}</td><td ${TD_NUM}>${e(unidades(l.unidades))} u</td><td ${TD_NUM}>${e(precio(moneda, l.costo_unitario))}</td><td ${TD_NUM}>${e(precio(moneda, l.total))}</td><td ${TD}>${llegadas}</td></tr>`,
    );
  }
  h.push(`<tr><td ${TD} colspan="6"><strong>Total de la compra: ${e(k.total)}</strong></td></tr>`);
  h.push("</table>");
  h.push(`<h2 ${H2}>Forma de pago</h2>`);
  if (k.pagos === null) h.push(`<p style="margin:0 0 12px 0">${e(SIN_FORMA_DE_PAGO)}</p>`);
  else {
    h.push(`<p style="margin:0 0 8px 0;font-size:13px">${e(k.pagos.resumen)}</p>`);
    h.push(`<table role="presentation" ${TABLA}><tr><th ${TH}>Parte</th><th ${TH}>Fecha probable</th><th ${TH_NUM}>Monto</th><th ${TH}>Nota</th></tr>`);
    for (const p of k.pagos.filas) h.push(`<tr><td ${TD}>${e(p.parte)}</td><td ${TD}>${e(p.fecha)}</td><td ${TD_NUM}>${e(p.monto)}</td><td ${TD}>${e(p.nota)}</td></tr>`);
    h.push(`<tr><td ${TD} colspan="4"><strong>Total de pagos: ${e(k.pagos.total)}</strong></td></tr>`);
    h.push("</table>");
  }
  if (k.enlace !== null) h.push(`<p style="margin:20px 0 8px 0"><a href="${e(k.enlace)}" style="color:#1d4ed8">Ver en Vector2 (para el equipo; pide usuario)</a></p>`);
  h.push(`<p style="margin:${k.enlace !== null ? "0" : "20px 0 0 0"};font-size:12px;color:#6b7280">${e(k.referencia)}</p>`);
  h.push("</td></tr></table></body></html>");
  return h.join("");
}

/** Asunto, texto y HTML del correo SA-1 (deterministas) y sus avisos (`lineas_sin_costo`, `lote_sin_reparto`). */
export function armarCorreoSa(d: DatosCorreoSa): CorreoSaArmado {
  const k = contenido(d);
  const numero = unaLinea(d.compra.numero);
  return { asunto: k.asunto, texto: armarTexto(k, numero, d.compra.moneda), html: armarHtml(k, numero, d.compra.moneda), avisos: k.avisos };
}

// ─── Respaldo sin servicio (§12.5.5) ───

// La arroba va literal (RFC 6068 la admite y algunos clientes no decodifican `%40` en la dirección); todo lo demás, codificado.
const direcciones = (xs: readonly string[]): string => xs.map((x) => encodeURIComponent(x.trim()).replace(/%40/g, "@")).join(",");
const cuerpoMailto = (texto: string): string => encodeURIComponent(texto.replace(/\r?\n/g, "\r\n"));

function armarMailto(para: readonly string[], cc: readonly string[], asunto: string, cuerpo: string): string {
  const params = [cc.length > 0 ? `cc=${direcciones(cc)}` : null, `subject=${encodeURIComponent(unaLinea(asunto))}`, `body=${cuerpoMailto(cuerpo)}`].filter((x): x is string => x !== null);
  return `mailto:${direcciones(para)}?${params.join("&")}`;
}

/** El `mailto:` con el texto completo si mide ≤ `MAX_MAILTO`; si no, con el cuerpo «Pega aquí…» (la pantalla copia el texto con el mismo clic). */
export function mailtoDe(a: { para: readonly string[]; cc: readonly string[]; asunto: string; texto: string }): { mailto: string; cabe_en_enlace: boolean } {
  const completo = armarMailto(a.para, a.cc, a.asunto, a.texto);
  if (completo.length <= MAX_MAILTO) return { mailto: completo, cabe_en_enlace: true };
  return { mailto: armarMailto(a.para, a.cc, a.asunto, CUERPO_PEGAR), cabe_en_enlace: false };
}

/** «Para: … / CC: … / Asunto: … / (línea en blanco) / texto»: lo que copia «Copiar todo». */
export function textoParaCopiar(a: { para: readonly string[]; cc: readonly string[]; asunto: string; texto: string }): string {
  return [`Para: ${a.para.join(", ")}`, `CC: ${a.cc.join(", ")}`, `Asunto: ${unaLinea(a.asunto)}`, "", a.texto].join("\n");
}

/** R-39: la compra cambió de revisión después del último correo (no bloquea; la pantalla avisa «rev. 8 → 9»). */
export function avisoCorreoDesactualizado(revisionEnviada: number | null | undefined, revisionCompra: number): { de: number; a: number } | null {
  if (revisionEnviada === null || revisionEnviada === undefined || revisionEnviada === revisionCompra) return null;
  return { de: revisionEnviada, a: revisionCompra };
}
