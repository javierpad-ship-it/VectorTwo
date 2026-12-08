/**
 * Interfaz del envío de correos transaccionales (ficha 08h §12.4.2, decisión 365). PURA: solo tipos y constantes, sin red ni entorno.
 * Quien envía (el servicio de Compras) recibe un `TransporteCorreo` por parámetro: en producción el de Resend (`transporte-resend.ts`), con
 * el interruptor apagado ninguno (`transporte-apagado.ts`) y en las pruebas `tests/transporte-falso.ts`. Cambiar de proveedor (p. ej.
 * Microsoft Graph, pregunta 12-1) es agregar otro transporte sin tocar el resto.
 */

/** Un mensaje listo para salir. Direcciones ya validadas; `asunto` sin saltos de línea; `idempotencia` única por intento. */
export type MensajeCorreo = {
  de: string;
  para: string[];
  cc: string[];
  responder_a: string[];
  asunto: string;
  html: string;
  texto: string;
  idempotencia: string;
};

/** Por qué no salió: tiempo agotado (tope de 10 s), el proveedor lo rechazó, falló la red o falta configuración (clave o remitente). */
export const CODIGOS_FALLO_ENVIO = ["tiempo_agotado", "rechazado", "red", "configuracion"] as const;
export type CodigoFalloEnvio = (typeof CODIGOS_FALLO_ENVIO)[number];

/** `detalle`: mensaje corto del proveedor, sin la clave ni el cuerpo del mensaje (lo recorta a 200 quien lo registra). */
export type ResultadoEnvio = { ok: true; mensaje_id: string } | { ok: false; codigo: CodigoFalloEnvio; detalle: string };

export interface TransporteCorreo {
  enviar(m: MensajeCorreo): Promise<ResultadoEnvio>;
}

/** Tope de cada intento (un solo intento, sin reintentos automáticos: «Reenviar a SA» cubre el reintento). */
export const TOPE_ENVIO_MS = 10_000;

/** Largo máximo del `detalle` de un fallo (el mismo corte que aplica `registrar_envio_correo_sa`). */
export const MAX_DETALLE_FALLO = 200;

/** Recorta un texto de error a una línea de hasta `MAX_DETALLE_FALLO` caracteres. */
export function recortarDetalle(texto: string): string {
  const linea = texto.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
  return linea.length > MAX_DETALLE_FALLO ? `${linea.slice(0, MAX_DETALLE_FALLO - 1)}…` : linea;
}
