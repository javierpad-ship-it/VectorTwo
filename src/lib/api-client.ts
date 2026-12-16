import { MENSAJE_SIN_CONEXION } from "./formato";

export { MENSAJE_SIN_CONEXION };

/**
 * Error de la API: el mensaje es el `error` de la respuesta, listo para mostrar.
 * Además guarda el `status` HTTP y el `codigo` de negocio (`{ error, codigo }`,
 * p. ej. los 409 de M6) para que la pantalla pueda ofrecer una acción distinta
 * según el caso. Sigue siendo un `Error`: `mensajeError(e)` funciona igual.
 */
export class ErrorApi extends Error {
  readonly status: number;
  readonly codigo: string | null;
  /** El cuerpo completo de la respuesta de error (algunos `409` traen listas, p. ej. `filas_sin_decidir` de M7). */
  readonly cuerpo: Record<string, unknown> | null;
  /**
   * SEG 1 (D-09): segundos que pide esperar la cabecera `Retry-After` (el `429 demasiadas_solicitudes` de los límites de frecuencia), o `null`
   * si no vino. La pantalla lo usa para no dejar reintentar antes de tiempo.
   */
  readonly esperaSegundos: number | null;

  constructor(mensaje: string, status: number, codigo: string | null = null, cuerpo: Record<string, unknown> | null = null, esperaSegundos: number | null = null) {
    super(mensaje);
    this.name = "ErrorApi";
    this.status = status;
    this.codigo = codigo;
    this.cuerpo = cuerpo;
    this.esperaSegundos = esperaSegundos;
  }
}

/** Tope de lo que se acepta de `Retry-After` (una hora): un valor absurdo no deja un botón deshabilitado para siempre. */
export const MAX_ESPERA_SEGUNDOS = 3600;

/**
 * Los segundos de una cabecera `Retry-After` (RFC 9110: un número de segundos o una fecha HTTP), acotados a `MAX_ESPERA_SEGUNDOS`; `null` si
 * falta o no se entiende. `ahora` se pasa en las pruebas.
 */
export function segundosDeRetryAfter(valor: string | null | undefined, ahora: number = Date.now()): number | null {
  if (valor === null || valor === undefined) return null;
  const t = valor.trim();
  if (t === "") return null;
  if (/^\d+$/.test(t)) return Math.min(MAX_ESPERA_SEGUNDOS, Number(t));
  // Una fecha HTTP lleva el día y el mes en letras («Wed, 16 Dec 2026 10:00:00 GMT»): «-5» o «1.5» no son ni una cosa ni la otra.
  const fecha = /[a-z]/i.test(t) ? Date.parse(t) : Number.NaN;
  if (Number.isNaN(fecha)) return null;
  return Math.min(MAX_ESPERA_SEGUNDOS, Math.max(0, Math.ceil((fecha - ahora) / 1000)));
}

/** Los segundos de espera de un `429` de la API (`Retry-After`), o `null` si el error no es un `429` o no trae la cabecera. */
export function esperaDeError(e: unknown): number | null {
  return e instanceof ErrorApi && e.status === 429 ? e.esperaSegundos : null;
}

/** El `codigo` de negocio de un error de la API; `null` si no es de la API o no trae. */
export function codigoDeError(e: unknown): string | null {
  return e instanceof ErrorApi ? e.codigo : null;
}

/** `codigo` del error cuando el navegador no llega al servidor (sin conexión, DNS, corte): `fetch` lanza un error en inglés. */
export const CODIGO_SIN_CONEXION = "sin_conexion";

/**
 * Texto para una respuesta de error que no trae `{ error }` (p. ej. un tiempo de espera agotado del proxy o una página de error en HTML).
 * Los errores de la API sí traen su mensaje en español y se muestran tal cual.
 */
export function mensajePorEstado(status: number): string {
  if (status === 401) return "Tu sesión venció. Vuelve a entrar para continuar.";
  if (status === 403) return "Tu rol no tiene permiso para hacer esto.";
  if (status === 404) return "No se encontró lo que pediste. Puede que se haya borrado o movido.";
  if (status === 408 || status === 504) return "El servidor tardó demasiado en responder. Vuelve a intentar en un momento.";
  if (status === 413) return "El archivo o los datos enviados son demasiado grandes.";
  if (status === 429) return "Demasiadas solicitudes seguidas. Espera un momento y vuelve a intentar.";
  if (status >= 500) return "El servidor tuvo un problema y no pudo responder. Vuelve a intentar en un momento.";
  return `La solicitud no se pudo completar (error ${status}).`;
}

const MENSAJES_POR_ESTADO = new Set([401, 403, 404, 408, 413, 429, 500].map(mensajePorEstado));

/**
 * ¿El mensaje es el genérico que pone este cliente porque la respuesta no traía `{ error }` (o el antiguo «Error 409»)? Quien tiene un texto
 * propio para el `codigo` lo usa en su lugar.
 */
export function esMensajeSinTextoPropio(mensaje: string): boolean {
  return /^Error \d+$/.test(mensaje) || MENSAJES_POR_ESTADO.has(mensaje) || /^La solicitud no se pudo completar \(error \d+\)\.$/.test(mensaje);
}

// ─── Aviso de escrituras (ficha UX 6, §3.3.1) ───

/** Recibe cada escritura correcta: el método en mayúsculas y la URL tal como se llamó. */
export type OyenteEscritura = (metodo: string, url: string) => void;

const oyentesEscritura = new Set<OyenteEscritura>();

/**
 * Se suscribe a las escrituras correctas de esta pestaña (la caché de catálogos deja vencido lo que la escritura toca). Devuelve la
 * función para soltar la suscripción. Este módulo no importa nada de quien escucha: las dependencias van en una sola dirección.
 */
export function suscribirEscrituras(oyente: OyenteEscritura): () => void {
  oyentesEscritura.add(oyente);
  return () => {
    oyentesEscritura.delete(oyente);
  };
}

/**
 * Avisa de una escritura que respondió `ok`. La llaman `llamar()` de este módulo y los dos clientes con `fetch` propio
 * (`src/lib/ventas/cliente-api.ts` y `planificacion/venta-stock/api-mapeos.ts`). Un `GET` no avisa. Un oyente que falla no
 * cambia el resultado de la escritura, que ya se hizo.
 */
export function notificarEscritura(metodo: string, url: string): void {
  const m = metodo.toUpperCase();
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return;
  for (const oyente of [...oyentesEscritura]) {
    try {
      oyente(m, url);
    } catch (e) {
      console.error(e);
    }
  }
}

/** Recibe cada respuesta 401 o 403 de `llamar()`: el estado, el método en mayúsculas y la URL. */
export type OyenteRechazo = (status: number, metodo: string, url: string) => void;

const oyentesRechazo = new Set<OyenteRechazo>();

/**
 * Seguridad M2: se suscribe a las respuestas 401 (sin sesión) y 403 (sin permiso) de cualquier ruta (la caché de catálogos se vacía
 * entera). Devuelve la función para soltar la suscripción. Como `suscribirEscrituras`, este módulo no importa nada de quien escucha.
 */
export function suscribirRechazos(oyente: OyenteRechazo): () => void {
  oyentesRechazo.add(oyente);
  return () => {
    oyentesRechazo.delete(oyente);
  };
}

function notificarRechazo(status: number, metodo: string, url: string): void {
  for (const oyente of [...oyentesRechazo]) {
    try {
      oyente(status, metodo, url);
    } catch (e) {
      console.error(e);
    }
  }
}

/** Un aborto pedido por quien llama (`AbortController`) no es un fallo de red: se deja pasar tal cual. */
const esAborto = (e: unknown): boolean => typeof e === "object" && e !== null && "name" in e && ((e as { name?: unknown }).name === "AbortError" || (e as { name?: unknown }).name === "TimeoutError");

/**
 * Envoltorio de fetch para hablar con /api desde el navegador. Toda respuesta
 * de la API es `{ data }` o `{ error }`; acá se desempaqueta y los errores se
 * lanzan como `ErrorApi` con el mensaje listo para mostrar. Si no hay conexión,
 * el error lleva `status` 0 y `codigo` `sin_conexion`; si el servidor responde
 * sin mensaje, uno en español según el estado (`mensajePorEstado`).
 */
async function llamar<T>(url: string, init?: RequestInit, esJson = true): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      // En un envío multipart NO se fija `Content-Type`: el navegador lo arma con el `boundary` de las partes.
      headers: { ...(esJson ? { "Content-Type": "application/json" } : {}), ...(init?.headers ?? {}) },
      cache: "no-store",
    });
  } catch (e) {
    if (esAborto(e)) throw e;
    throw new ErrorApi(MENSAJE_SIN_CONEXION, 0, CODIGO_SIN_CONEXION);
  }

  let cuerpo: { data?: T; error?: string; codigo?: string; [extra: string]: unknown } = {};
  try {
    const leido: unknown = await res.json();
    if (typeof leido === "object" && leido !== null) cuerpo = leido as typeof cuerpo;
  } catch (e) {
    // Sin cuerpo o no es JSON: el error, si lo hay, se describe por el estado.
    if (esAborto(e)) throw e;
  }

  const metodo = (init?.method ?? "GET").toUpperCase();
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) notificarRechazo(res.status, metodo, url);
    const mensaje = typeof cuerpo.error === "string" && cuerpo.error.trim() !== "" ? cuerpo.error : mensajePorEstado(res.status);
    // `headers` puede faltar en una respuesta simulada de las pruebas.
    const espera = res.status === 429 ? segundosDeRetryAfter(res.headers?.get?.("retry-after")) : null;
    throw new ErrorApi(mensaje, res.status, typeof cuerpo.codigo === "string" ? cuerpo.codigo : null, cuerpo, espera);
  }
  if (metodo !== "GET") notificarEscritura(metodo, url);
  return cuerpo.data as T;
}

export const api = {
  get: <T>(url: string) => llamar<T>(url),
  /** `opciones.signal` permite cancelar la petición (p. ej. una consulta obsoleta). */
  post: <T>(url: string, body: unknown, opciones?: { signal?: AbortSignal }) =>
    llamar<T>(url, { method: "POST", body: JSON.stringify(body), signal: opciones?.signal }),
  put: <T>(url: string, body: unknown) =>
    llamar<T>(url, { method: "PUT", body: JSON.stringify(body) }),
  patch: <T>(url: string, body: unknown) =>
    llamar<T>(url, { method: "PATCH", body: JSON.stringify(body) }),
  delete: <T>(url: string) => llamar<T>(url, { method: "DELETE" }),
  /** Subida `multipart/form-data` (fotos de líneas, 08c): `POST` sin `Content-Type` propio; el navegador pone el `boundary` y el `content-length`. */
  subir: <T>(url: string, cuerpo: FormData, opciones?: { signal?: AbortSignal }) =>
    llamar<T>(url, { method: "POST", body: cuerpo, signal: opciones?.signal }, false),
};
