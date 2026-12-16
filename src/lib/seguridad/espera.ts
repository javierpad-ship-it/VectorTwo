/**
 * SEG 1 (QA, hallazgo 5): cómo se dice una espera del límite de frecuencia. Pura y sin dependencias: la usan el servidor (la frase del
 * `429 demasiadas_solicitudes`) y el cliente (el aviso de espera de la IA).
 *
 * Hasta 90 segundos, en segundos («1 segundo», «37 segundos»); por encima, en minutos redondeados hacia arriba y con «unos» delante, porque la
 * cifra es aproximada («unos 2 minutos», «unos 13 minutos»): 754 segundos crudos no le dicen nada a nadie.
 */
export const UMBRAL_MINUTOS_SEGUNDOS = 90;

/** «37 segundos», «1 segundo» o «unos 13 minutos». Los segundos se redondean hacia arriba (al menos 1), como `Retry-After`. */
export function textoEspera(segundos: number): string {
  const s = Math.max(1, Math.ceil(Number.isFinite(segundos) ? segundos : 1));
  if (s <= UMBRAL_MINUTOS_SEGUNDOS) return `${s} ${s === 1 ? "segundo" : "segundos"}`;
  return `unos ${Math.ceil(s / 60)} minutos`;
}

/** Lo mismo a partir de milisegundos. */
export function textoEsperaMs(ms: number): string {
  return textoEspera(ms / 1000);
}
