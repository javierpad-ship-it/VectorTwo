import "server-only";
import { crearTransporteResend, hayClaveResend } from "./transporte-resend";
import type { TransporteCorreo } from "./transporte";

/**
 * Configuración del envío de correos (ficha 08h §12.4.2, decisión 365). Lee las variables de entorno NO secretas (la clave solo la lee
 * `transporte-resend.ts`) y dice si el envío está «configurado»:
 *
 *   CORREO_ENVIO       interruptor: `resend` lo enciende; cualquier otro valor, o ausente, = apagado (se publica apagado).
 *   CORREO_REMITENTE   `from` («Vector2 Compras <compras@dominio>»), del dominio verificado en el proveedor.
 *   URL_PUBLICA        base del enlace a la compra dentro del correo: una URL `https:` válida. OBLIGATORIA para enviar por el servicio.
 *
 * «Configurado» = `CORREO_ENVIO=resend` con clave, remitente y `URL_PUBLICA` https válida. Encendido sin alguna de las tres cuenta como
 * apagado (con aviso en el registro una vez por arranque): el automático responde `no_configurado` y «Enviar ahora», `correo_no_configurado`.
 *
 * SEGURIDAD (hallazgo M1): el enlace de un correo que sale del servidor NUNCA se arma con el origen de la petición (`request.nextUrl.origin`
 * sale de la cabecera Host, que controla quien llama: un correo legítimo de Vector2 podría llevar un enlace a otro sitio). Por eso aquí no
 * se recibe ningún origen: sin `URL_PUBLICA` no hay envío por el servicio, y la vista previa y el respaldo `mailto:` (que arma cada persona
 * en su propio correo) van SIN el enlace «Ver en Vector2»: es lo más simple y no deja ningún camino para un origen ajeno.
 */

type Entorno = Readonly<Record<string, string | undefined>>;

export type EstadoCorreo = {
  /** El interruptor está en `resend` (aunque falte algo). */
  encendido: boolean;
  /** Encendido con clave y remitente: el servidor envía solo. */
  configurado: boolean;
  /** El `from`, sin saltos de línea; `null` si falta. */
  remitente: string | null;
  /** `URL_PUBLICA` válida (`https:`, sin barra final), o `null`. */
  url_publica: string | null;
  /** Lo que falta o sobra (para el registro del servidor; nunca la clave). */
  avisos: string[];
};

const sinSaltos = (s: string): string => s.replace(/[\r\n\u0000-\u001f\u007f]+/g, " ").trim();

/** `https://host[/ruta]` sin barra final; `null` si no es una URL `https:` válida. */
export function normalizarUrlPublica(valor: string | undefined): string | null {
  const v = (valor ?? "").trim();
  if (v === "") return null;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" || u.username !== "" || u.password !== "" || u.search !== "" || u.hash !== "") return null;
    return `${u.origin}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

export function leerEstadoCorreo(env: Entorno = process.env): EstadoCorreo {
  const encendido = (env.CORREO_ENVIO ?? "").trim().toLowerCase() === "resend";
  const remitenteCrudo = sinSaltos(env.CORREO_REMITENTE ?? "");
  const remitente = remitenteCrudo === "" ? null : remitenteCrudo;
  const clave = hayClaveResend(env);
  const urlCruda = (env.URL_PUBLICA ?? "").trim();
  const url_publica = normalizarUrlPublica(urlCruda);
  const avisos: string[] = [];
  if (encendido && !clave) avisos.push("CORREO_ENVIO=resend sin la clave del servicio: el envío queda apagado.");
  if (encendido && remitente === null) avisos.push("CORREO_ENVIO=resend sin CORREO_REMITENTE: el envío queda apagado.");
  if (urlCruda !== "" && url_publica === null) avisos.push(`URL_PUBLICA no es una URL https: válida: ${encendido ? "el envío queda apagado y " : ""}el correo va sin enlace a Vector2.`);
  if (urlCruda === "") avisos.push(`Falta URL_PUBLICA: ${encendido ? "el envío queda apagado y " : ""}el correo va sin enlace a Vector2.`);
  return { encendido, configurado: encendido && clave && remitente !== null && url_publica !== null, remitente, url_publica, avisos };
}

/**
 * Lo que recibe el servicio de Compras para el correo a SA: el transporte (`null` = apagado), el remitente y la base del enlace (`null` =
 * sin `URL_PUBLICA` válida: el servicio no envía y el correo de la vista previa va sin enlace).
 */
export type ContextoCorreo = {
  transporte: TransporteCorreo | null;
  remitente: string | null;
  url_publica: string | null;
};

let avisado = false;

/** Vuelve a avisar en el próximo arranque simulado (solo las pruebas). */
export const reiniciarAvisosCorreo = (): void => {
  avisado = false;
};

/** El contexto de correo, solo de las variables de entorno (nunca de la petición). Los avisos van al registro una sola vez por arranque. */
export function contextoCorreo(env: Entorno = process.env): ContextoCorreo {
  const e = leerEstadoCorreo(env);
  if (!avisado && e.avisos.length > 0) {
    avisado = true;
    for (const a of e.avisos) console.warn(`[correo] ${a}`);
  }
  return {
    transporte: e.configurado ? crearTransporteResend({ env }) : null,
    remitente: e.remitente,
    url_publica: e.url_publica,
  };
}
