import { diasEntre } from "@/lib/compras/agrupadores/fechas";
import { fechaHoraCorreo } from "@/lib/compras/correo-sa";
import { notaValida, TOLERANCIA_RESPUESTA_MS } from "@/lib/compras/etapas-correo";
import { MAX_MOTIVO_EVENTO } from "@/lib/compras/tipos";
import type { AprobadorExternoApi, AvisoCorreoSaApi, CanalEnvioSa, CompraApi, CorreoSaApi, CorreoSaCompraApi, EnvioCorreoSaApi, RespuestaSaCuerpo, ResumenAprobacionesApi } from "@/lib/compras/tipos-api";
import { plural } from "@/lib/formato";
import { fechaHora, fechaLima } from "./formato";

/**
 * Aprobación de SA por correo en pantalla (ficha 08h §12.6). PURO: sin red ni reloj (el instante entra como dato). Los textos del aviso al
 * aprobar JPA, el estado «Correo a SA: …» de la lista y del detalle, el último envío del diálogo, la fecha y hora del OK en hora de Lima
 * (`datetime-local` sin segundos ↔ ISO con zona `-05:00`), la validación del diálogo de respuesta y el aviso de Inicio. La API decide todo:
 * aquí solo se dice lo que trae.
 */

// ─── Hora de Lima (sin horario de verano desde 1994: siempre UTC−5) ───

/** La zona de Lima en un ISO con zona (`z.iso.datetime({ offset: true })` de la API). */
export const ZONA_LIMA = "-05:00";

const LOCAL = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):([0-5]\d)$/;

/** `2026-12-08T10:32` (lo que da un `datetime-local` sin segundos, en hora de Lima) → `2026-12-08T10:32:00-05:00`; `null` si no es válido. */
export function limaLocalAIso(local: string): string | null {
  const m = LOCAL.exec(local.trim());
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00${ZONA_LIMA}`;
  const d = new Date(iso);
  // Un 31 de febrero no existe: `Date` lo corre a marzo; se rechaza comparando el día de vuelta en Lima.
  if (Number.isNaN(d.getTime()) || isoALimaLocal(iso) !== `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`) return null;
  return iso;
}

/** Un instante → `aaaa-mm-ddThh:mm` en hora de Lima (el valor de un `datetime-local`, para `max` y `min`). Vacío si no es una fecha. */
export function isoALimaLocal(iso: string | number | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return `${v("year")}-${v("month")}-${v("day")}T${v("hour")}:${v("minute")}`;
}

/** «08/12 09:40»: día/mes y hora en hora de Lima (el último envío, §12.6). El texto tal cual si no es una fecha. */
export function fechaHoraCortaLima(iso: string): string {
  const local = isoALimaLocal(iso);
  if (local === "") return iso;
  return `${local.slice(8, 10)}/${local.slice(5, 7)} ${local.slice(11, 16)}`;
}

// ─── Estado «Correo a SA: …» (lista y detalle) ───

export type EstadoCorreoSa = { codigo: "sin_enviar" | "fallido" | "enviado"; texto: string; tono: "alerta" | "neutro" };

const haceDias = (at: string, hoy: string | undefined): string => {
  if (!hoy) return "";
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  const dias = diasEntre(fechaLima(d), hoy);
  return dias <= 0 ? " hoy" : ` hace ${plural(dias, "día", "días")}`;
};

/**
 * La línea de la lista (§12.6): «Correo a SA: enviado hace 2 días», «Correo a SA: falló» (alerta) o «Correo a SA: sin enviar». `null` si la
 * compra no espera a un SA externo (la API manda `correo_sa` solo en «Aprobación JPA» con algún SA externo). Siempre texto.
 */
export function estadoCorreoSa(c: CorreoSaCompraApi | null | undefined, hoy: string | undefined): EstadoCorreoSa | null {
  if (!c) return null;
  if (c.envios === 0 || c.resultado === null || c.at === null) return { codigo: "sin_enviar", texto: "Correo a SA: sin enviar", tono: "neutro" };
  if (c.resultado === "fallido") return { codigo: "fallido", texto: "Correo a SA: falló", tono: "alerta" };
  return { codigo: "enviado", texto: `Correo a SA: enviado${haceDias(c.at, hoy)}`, tono: "neutro" };
}

const COMO: Record<CanalEnvioSa, string> = {
  automatico: "automáticamente al aprobar JPA",
  reenvio: "por el servicio de correo",
  mailto: "desde su correo",
  copiar: "desde su correo (texto copiado)",
};

/**
 * El estado del correo en el detalle de la compra: «Enviado a SA hace 2 días (por Pablo Ríos, desde su correo · rev. 8)», «Último envío
 * fallido (…)» o «Sin enviar: …». Si la compra cambió después del correo, lo agrega (no bloquea).
 */
export function textoCorreoSaDetalle(c: CorreoSaCompraApi | null | undefined, hoy: string | undefined, revisionActual: number): { texto: string; tono: "alerta" | "aviso" | "neutro" } | null {
  const e = estadoCorreoSa(c, hoy);
  if (!c || !e) return null;
  if (e.codigo === "sin_enviar") return { texto: "Correo a SA: sin enviar. Nadie le envió todavía esta compra a SA en esta ronda.", tono: "aviso" };
  const quien = c.por ? `por ${c.por}, ` : "";
  const como = c.canal ? COMO[c.canal] : "";
  const rev = c.revision !== null ? ` · rev. ${c.revision}` : "";
  const cambio = avisoRevisionDistinta(c.revision, revisionActual);
  const sufijo = cambio ? ` ${cambio}` : "";
  if (e.codigo === "fallido") return { texto: `Correo a SA: último envío fallido (${quien}${como}, ${fechaHoraCortaLima(c.at ?? "")}${rev}). Reenvíalo o envíalo desde tu correo.${sufijo}`, tono: "alerta" };
  return { texto: `Correo a SA: enviado${haceDias(c.at ?? "", hoy)} (${quien}${como}${rev}).${sufijo}`, tono: cambio ? "aviso" : "neutro" };
}

/** «La compra cambió después del último correo (rev. 8 → 9): conviene reenviarlo.»; `null` si es la misma revisión o no se sabe. */
export function avisoRevisionDistinta(revisionEnviada: number | null, revisionActual: number): string | null {
  if (revisionEnviada === null || revisionEnviada === revisionActual) return null;
  return `La compra cambió después del último correo (rev. ${revisionEnviada} → ${revisionActual}): conviene reenviarlo.`;
}

/** El texto del botón del detalle: «Reenviar a SA…» si ya hubo algún envío en la ronda; «Enviar a SA por correo…» si no. */
export const textoBotonEnviarSa = (c: Pick<CompraApi, "correo_sa">): string => ((c.correo_sa?.envios ?? 0) > 0 ? "Reenviar a SA…" : "Enviar a SA por correo…");

// ─── Diálogo «Enviar a SA» ───

/** Avisos de la vista previa (no bloquean). */
export const TEXTO_AVISO_CORREO_SA: Record<AvisoCorreoSaApi, string> = {
  creador_sin_usuario: "Quien creó la compra ya no tiene un usuario activo con correo: no va en copia.",
  lineas_sin_costo: "Hay líneas sin costo unitario: el correo las muestra «sin costo» y el total no las suma.",
  lote_sin_reparto: "Hay lotes sin reparto: el correo los muestra sin el detalle por GML.",
};

/** «Enviado automáticamente al aprobar JPA el 08/12 09:40 (rev. 8)» o «… falló el …»: el último envío de la ronda, en hora de Lima. */
export function textoUltimoEnvio(u: CorreoSaApi["ultimo_envio"]): string | null {
  if (!u) return null;
  const rev = u.revision !== null ? ` (rev. ${u.revision})` : "";
  const cuando = fechaHoraCortaLima(u.at);
  if (u.resultado === "fallido") return `${u.canal === "automatico" ? "El envío automático" : "El reenvío"} falló el ${cuando}${rev}.`;
  switch (u.canal) {
    case "automatico":
      return `Enviado automáticamente al aprobar JPA el ${cuando}${rev}.`;
    case "reenvio":
      return `Reenviado por el servicio${u.por ? ` por ${u.por}` : ""} el ${cuando}${rev}.`;
    case "mailto":
    case "copiar":
      return `Enviado${u.por ? ` por ${u.por}` : ""} desde su correo (declarado) el ${cuando}${rev}.`;
  }
}

/** «Sofía Aranda <sofia@…>» de un destinatario (para la lista Para/CC del diálogo). */
export const textoDestinatario = (d: { nombre: string; email: string }): string => (d.nombre ? `${d.nombre} <${d.email}>` : d.email);

/** Lo que el diálogo dice tras «Abrir en mi correo» o «Copiar todo», antes de «¿Ya lo enviaste?». */
export function textoTrasRespaldo(via: "mailto" | "copiar", cabe: boolean, copiado: boolean): string {
  if (via === "copiar") return copiado ? "Copiado: pégalo en un correo nuevo (Para, CC, asunto y texto van en lo copiado)." : "Tu navegador no dejó copiar: selecciona el texto en la pestaña «Texto» y cópialo a mano.";
  if (cabe) return "Se abrió tu correo con el mensaje armado: revísalo y envíalo.";
  return copiado
    ? "Se abrió tu correo y Vector2 copió el texto completo: pégalo en el cuerpo (Ctrl+V) en lugar de «Pega aquí…» y envíalo."
    : "Se abrió tu correo, pero tu navegador no dejó copiar el texto: selecciónalo en la pestaña «Texto» y cópialo a mano.";
}

// ─── Aviso al aprobar como JPA (§12.6) ───

export type AccionAvisoSa = "enviar_sa" | "respaldo_sa";
export type AvisoAprobacionJpa = { tono: "exito" | "aviso" | "info"; texto: string; acciones: { id: AccionAvisoSa; texto: string }[] };

/**
 * El aviso del panel después de aprobar como JPA, según `envio_correo_sa.resultado`: `enviado` (éxito con el mensaje de la API), `fallido`
 * (aviso, no error: la aprobación quedó; con «Reenviar a SA…» y «Abrir en mi correo…» para quien puede enviarlo), `no_configurado` (info con
 * «Enviar a SA por correo…») y `sin_sa_externo` o sin dato (lo de siempre). El `mensaje` de un fallo es una razón en minúscula.
 */
export function avisoAprobacionJpa(numero: string, envio: EnvioCorreoSaApi | undefined, puedeEnviar: boolean): AvisoAprobacionJpa {
  const quedo = `${numero} quedó en Aprobación JPA`;
  switch (envio?.resultado) {
    case "enviado":
      return { tono: "exito", texto: `${quedo}. ${envio.mensaje}`, acciones: [] };
    case "fallido":
      return puedeEnviar
        ? {
            tono: "aviso",
            texto: `${quedo}, pero el correo a SA no salió (${envio.mensaje}). Usa «Reenviar a SA» o envíalo desde tu correo.`,
            acciones: [
              { id: "enviar_sa", texto: "Reenviar a SA…" },
              { id: "respaldo_sa", texto: "Abrir en mi correo…" },
            ],
          }
        : { tono: "aviso", texto: `${quedo}, pero el correo a SA no salió (${envio.mensaje}). Avisa al planner o al gerente de compras para que lo reenvíe.`, acciones: [] };
    case "no_configurado":
      return puedeEnviar
        ? { tono: "info", texto: `${quedo}. El envío automático está apagado: usa «Enviar a SA por correo…» para mandarlo desde tu correo.`, acciones: [{ id: "enviar_sa", texto: "Enviar a SA por correo…" }] }
        : { tono: "info", texto: `${quedo}. El envío automático está apagado: avisa al planner o al gerente de compras para que le envíe el correo a SA.`, acciones: [] };
    default:
      return { tono: "exito", texto: `${quedo}: espera la aprobación de SA. Queda en el historial.`, acciones: [] };
  }
}

/**
 * Pedido de Javier («cuando yo pongo ok se envía automático el correo»): después de aprobar como JPA, el diálogo de envío que se abre solo
 * para quien puede enviarlo. Envío automático apagado (`no_configurado`) → el diálogo normal (vista previa y «Abrir en mi correo»); fallido
 * → directo en el respaldo («envíalo desde tu correo»). Enviado, sin SA externo o sin permiso → nada (el aviso basta). Nunca abre el
 * `mailto:` por su cuenta: eso lo decide la persona con un clic.
 */
export function dialogoTrasAprobarJpa(c: { envio_correo_sa?: EnvioCorreoSaApi; puede: { enviar_sa_correo?: boolean } }): { tipo: "correoSa"; modo: "normal" | "respaldo" } | null {
  if (c.puede.enviar_sa_correo !== true) return null;
  if (c.envio_correo_sa?.resultado === "no_configurado") return { tipo: "correoSa", modo: "normal" };
  if (c.envio_correo_sa?.resultado === "fallido") return { tipo: "correoSa", modo: "respaldo" };
  return null;
}

/**
 * El `srcDoc` de la vista previa (QA n.º 6): el HTML del correo, tal cual lo arma (y escapa) el servidor, más una hoja de estilo SOLO para
 * el iframe, para que a 390 px no obligue a desplazar en horizontal: tablas al 100 % del ancho, celdas que envuelven y letra algo menor en
 * pantallas angostas. El correo que sale no la lleva (R-42: sin `<style>`); el texto es constante (nada de la compra entra aquí) y el
 * iframe sigue con `sandbox` vacío.
 */
export const ESTILO_VISTA_PREVIA =
  "<style>html,body{max-width:100%;overflow-x:hidden}table{width:100%!important;max-width:100%!important}td,th{white-space:normal!important;overflow-wrap:anywhere}" +
  "@media (max-width:480px){body{font-size:12px}td,th{padding:4px!important;font-size:11px!important}h2{font-size:14px!important}}</style>";

export function htmlVistaPrevia(html: string): string {
  const i = html.indexOf("</head>");
  return i >= 0 ? `${html.slice(0, i)}${ESTILO_VISTA_PREVIA}${html.slice(i)}` : `${ESTILO_VISTA_PREVIA}${html}`;
}

/** El aviso tras «Enviar ahora» en el diálogo: éxito con el mensaje; un fallo no cierra el diálogo (lo dice el propio diálogo). */
export const textoEnvioHecho = (numero: string, envio: EnvioCorreoSaApi): string => `${numero}: ${envio.mensaje}`;

/** El aviso tras «Sí, registrar envío». */
export const textoEnvioDeclarado = (numero: string): string => `${numero}: queda registrado que el correo a SA se envió desde tu correo. Queda en el historial.`;

// ─── Diálogo «Registrar aprobación / devolución de SA (por correo)» ───

export type RespuestaSa = RespuestaSaCuerpo["respuesta"];

export type ValoresRespuestaSa = { respuesta: RespuestaSa; aprobador_id: string; fecha: string; nota: string };
export type ErroresRespuestaSa = Partial<Record<"aprobador_id" | "fecha" | "nota", string>>;

const truncarMinuto = (ms: number): number => Math.floor(ms / 60_000) * 60_000;

/**
 * El cuerpo de `POST …/etapa/sa-correo`, o los errores por campo (las mismas reglas que la API, que manda): aprobador elegido, fecha y hora
 * del correo de SA (no posterior a ahora, con la tolerancia de 5 min de la API; no anterior a la aprobación JPA de la ronda), nota de 1 a 300.
 */
export function cuerpoRespuestaSa(
  c: Pick<CompraApi, "revision" | "etapa_desde">,
  v: ValoresRespuestaSa,
  ahoraMs: number,
): { cuerpo: RespuestaSaCuerpo | null; errores: ErroresRespuestaSa } {
  const errores: ErroresRespuestaSa = {};
  if (v.aprobador_id === "") errores.aprobador_id = "Elige quién respondió.";
  const iso = v.fecha.trim() === "" ? null : limaLocalAIso(v.fecha);
  if (v.fecha.trim() === "") errores.fecha = "Escribe la fecha y la hora del correo de SA.";
  else if (iso === null) errores.fecha = "La fecha y la hora no son válidas.";
  else {
    const ms = Date.parse(iso);
    const desde = c.etapa_desde ? truncarMinuto(Date.parse(c.etapa_desde)) : Number.NaN;
    if (ms > ahoraMs + TOLERANCIA_RESPUESTA_MS) errores.fecha = "La fecha no puede ser posterior a ahora.";
    else if (!Number.isNaN(desde) && ms < desde) errores.fecha = `Es anterior a la aprobación JPA de esta ronda (${fechaHora(new Date(desde).toISOString())}): ese OK no corresponde a esta versión.`;
  }
  const nota = v.nota.trim();
  if (nota === "") errores.nota = v.respuesta === "aprobar" ? "Escribe la nota o la evidencia del OK." : "Escribe qué pidió cambiar SA.";
  else if (!notaValida(nota)) errores.nota = `La nota no puede superar ${MAX_MOTIVO_EVENTO} caracteres.`;
  if (Object.keys(errores).length > 0 || iso === null) return { cuerpo: null, errores };
  return { cuerpo: { revision: c.revision, respuesta: v.respuesta, aprobador_id: v.aprobador_id, respuesta_at: iso, nota }, errores };
}

/**
 * El error del campo de fecha a partir del rechazo `fecha_respuesta_invalida` de la API (`causa` y `limite` en el cuerpo): «Tiene que ser
 * desde el 2026-12-08 09:40 (hora de Lima): es cuando JPA aprobó esta ronda» o «No puede ser posterior al …». `null` si no es de fecha.
 */
export function errorFechaDeApi(codigo: string | null, detalle: Record<string, unknown> | null | undefined): string | null {
  if (codigo !== "fecha_respuesta_invalida") return null;
  const causa = typeof detalle?.causa === "string" ? detalle.causa : "futura";
  const limite = typeof detalle?.limite === "string" ? detalle.limite : null;
  if (causa === "futura") return limite ? `No puede ser posterior al ${fechaHora(limite)} (hora de Lima).` : "La fecha no puede ser posterior a ahora.";
  return limite ? `Tiene que ser desde el ${fechaHora(limite)} (hora de Lima): es cuando JPA aprobó esta ronda.` : "Es anterior a la aprobación JPA de esta ronda.";
}

/** «Quedará: Aprobó SA: Sofía Aranda (por correo, 08/12/2026 10:32) · registró: tú» (lo que dirá el historial). */
export function vistaPreviaRespuestaSa(respuesta: RespuestaSa, aprobador: string | null, fecha: string): string {
  const iso = limaLocalAIso(fecha);
  const cuando = iso ? `, ${fechaHoraCorreo(iso)}` : "";
  return `Quedará: ${respuesta === "aprobar" ? "Aprobó" : "Devolvió"} SA: ${aprobador ?? "…"} (por correo${cuando}) · registró: tú`;
}

/**
 * Los avisos del diálogo de respuesta. NINGUNO bloquea (QA n.º 1: el correo pudo salir por fuera de Vector2): sin envío en la ronda (el
 * diálogo ofrece además «Enviar a SA por correo…», opcional), último envío fallido y revisión distinta de la del último correo.
 */
export function avisosRespuestaSa(c: Pick<CompraApi, "correo_sa" | "revision">): { sinEnvio: boolean; textos: string[] } {
  const k = c.correo_sa;
  if (!k || k.envios === 0 || k.resultado === null) {
    return { sinEnvio: true, textos: ["No hay registro de un correo a SA en esta ronda; si se envió por fuera, dilo en la nota."] };
  }
  const textos: string[] = [];
  if (k.resultado === "fallido") textos.push("El último correo a SA falló: comprueba que SA respondió a esta compra.");
  if (k.revision !== null && k.revision !== c.revision) textos.push(`La compra cambió después del último correo (rev. ${k.revision} → ${c.revision}).`);
  return { sinEnvio: false, textos };
}

/** Los SA externos que se pueden elegir (activos), por nombre. */
export const externosElegibles = (xs: readonly AprobadorExternoApi[] | null | undefined): AprobadorExternoApi[] =>
  [...(xs ?? [])].filter((x) => x.activo).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

/** El aviso tras registrar la respuesta. */
export function textoRespuestaHecha(numero: string, respuesta: RespuestaSa, aprobador: string): string {
  return respuesta === "aprobar"
    ? `${numero} quedó en Aprobación SA (aprobó ${aprobador}, por correo): lista para emitir la OC. Queda en el historial.`
    : `${numero} volvió a Negociación (devolvió ${aprobador}, por correo), con lo que pidió cambiar en el historial.`;
}

// ─── Inicio (gestores) ───

/** Enlace del aviso de Inicio: la lista en «Aprobación JPA», con todos los viajes y en «Todas» (`mio=0`, UX 3 §3.2.2 punto 5). */
export const HREF_SA_POR_CORREO = "/compras/registro?mio=0&etapa=aprobacion_jpa&viaje=todos";

/** «3 compras esperan la respuesta de SA por correo (1 con el correo fallido, 1 sin enviar)»; `null` con 0. */
export function textoSaPorCorreoInicio(r: Pick<ResumenAprobacionesApi, "sa_por_correo"> | null | undefined): string | null {
  const s = r?.sa_por_correo;
  if (!s || s.esperando <= 0) return null;
  const detalle = [s.fallidos > 0 ? `${s.fallidos} con el correo fallido` : null, s.sin_enviar > 0 ? `${s.sin_enviar} sin enviar` : null].filter((x): x is string => x !== null);
  return `${plural(s.esperando, "compra espera", "compras esperan")} la respuesta de SA por correo${detalle.length > 0 ? ` (${detalle.join(", ")})` : ""}`;
}

// ─── Administración → Aprobadores ───

/** «Envío automático: encendido (remitente …)» o «apagado: …» (solo el admin recibe `envio_automatico`). */
export function textoEnvioAutomatico(e: { encendido: boolean; remitente: string | null } | undefined): { texto: string; tono: "exito" | "neutro" } | null {
  if (!e) return null;
  if (e.encendido) return { texto: `Envío automático: encendido${e.remitente ? ` (remitente ${e.remitente})` : ""}. Al aprobar JPA, Vector2 le envía el correo a SA solo, con copia al comprador y a quien aprobó JPA.`, tono: "exito" };
  return {
    texto: "Envío automático: apagado. Al aprobar JPA, «Enviar a SA por correo…» arma el correo y lo abre en tu Outlook (o en tu programa de correo) para que lo envíes tú.",
    tono: "neutro",
  };
}

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Validación del alta de un SA externo (la API manda): nombre de 2 a 120 y un correo con forma de correo. */
export function errorExternoSa(nombre: string, email: string): Partial<Record<"nombre" | "email", string>> {
  const e: Partial<Record<"nombre" | "email", string>> = {};
  const n = nombre.trim();
  if (n.length < 2) e.nombre = "Escribe el nombre (al menos 2 caracteres).";
  else if (n.length > 120) e.nombre = "El nombre no puede superar 120 caracteres.";
  const m = email.trim();
  if (m === "") e.email = "Escribe el correo.";
  else if (m.length > 254 || !CORREO.test(m)) e.email = "Ese correo no es válido.";
  return e;
}

/** «Quitar a Sofía Aranda…»: lo que confirma el admin al quitar un SA externo. */
export function textoConfirmarQuitarExterno(x: Pick<AprobadorExternoApi, "nombre">, quedanSa: number): string {
  const base = `${x.nombre} deja de aprobar como SA por correo: ya no recibe el correo al aprobar JPA. Las aprobaciones que ya dio siguen en el historial.`;
  return quedanSa > 0 ? base : `${base}\n\nNo queda nadie más en SA: las compras se quedarán en «Aprobación JPA» hasta que designes a otra persona (o apruebes en sustitución).`;
}
