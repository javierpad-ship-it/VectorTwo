import "server-only";
import { crearTransporteResend, hayClaveResend } from "./transporte-resend";
import type { TransporteCorreo } from "./transporte";

/**
 * Configuración del envío de correos (ficha 08h §12.4.2, decisión 365). Lee las variables de entorno NO secretas (la clave solo la lee
 * `transporte-resend.ts`) y dice si el envío está «configurado»:
 *
 *   CORREO_ENVIO       interruptor: `resend` lo enciende; cualquier otro valor, o ausente, = apagado (se publica apagado).
 *   CORREO_REMITENTE   `from` («Vector2 Compras <compras@dominio>»), del dominio verificado en el proveedor.
 *   URL_PUBLICA        base del enlace a la compra dentro del correo (`https:`). Si falta o no es `https:`, se usa el origen de la petición y
 *                      queda un aviso en el registro una vez por arranque.
 *
 * «Configurado» = `CORREO_ENVIO=resend` con clave y remitente no vacíos. Encendido sin clave o sin remitente cuenta como apagado (con aviso).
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
  if (urlCruda !== "" && url_publica === null) avisos.push("URL_PUBLICA no es una URL https: válida: se usa el origen de la petición.");
  if (urlCruda === "") avisos.push("Falta URL_PUBLICA: el enlace del correo usa el origen de la petición.");
  return { encendido, configurado: encendido && clave && remitente !== null, remitente, url_publica, avisos };
}

/** Lo que recibe el servicio de Compras para el correo a SA: el transporte (`null` = apagado), el remitente y la base del enlace. */
export type ContextoCorreo = {
  transporte: TransporteCorreo | null;
  remitente: string | null;
  url_publica: string;
};

let avisado = false;

/** Vuelve a avisar en el próximo arranque simulado (solo las pruebas). */
export const reiniciarAvisosCorreo = (): void => {
  avisado = false;
};

/**
 * El contexto de correo de una petición. `origen` es `request.nextUrl.origin`, el respaldo del enlace si no hay `URL_PUBLICA`. Los avisos
 * van al registro una sola vez por arranque.
 */
export function contextoCorreo(origen: string, env: Entorno = process.env): ContextoCorreo {
  const e = leerEstadoCorreo(env);
  if (!avisado && e.avisos.length > 0) {
    avisado = true;
    for (const a of e.avisos) console.warn(`[correo] ${a}`);
  }
  return {
    transporte: e.configurado ? crearTransporteResend({ env }) : null,
    remitente: e.remitente,
    url_publica: e.url_publica ?? origen.replace(/\/+$/, ""),
  };
}
