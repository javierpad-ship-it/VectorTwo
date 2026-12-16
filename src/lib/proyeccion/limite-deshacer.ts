import { textoEspera } from "@/lib/seguridad/espera";
import { crearLimitadorFrecuencia, segundosDeEspera } from "@/lib/seguridad/frecuencia";

/**
 * Seguridad 07k E2b, H2: tope de solicitudes a `POST /api/proyeccion/eventos/[eventoId]/deshacer` por perfil. Cuenta las dos ramas (simular y
 * confirmar), porque las dos arman el plan entero (leen el evento, sus cambios y la tienda) y confirmar, además, escribe.
 *
 * 30 por minuto: un deshacer normal gasta dos o tres (la vista previa al abrir el modal, la confirmación y, si alguien tocó algo entretanto, la nueva
 * simulación automática), así que caben unos diez deshacer por minuto, más de lo que una persona hace a mano. Un bucle o un script lo encuentran
 * enseguida y quedan en una consulta cada dos segundos como mucho.
 */
export const TOPE_DESHACER_POR_MINUTO = 30;
export const VENTANA_DESHACER_MS = 60_000;

/** Una sola instancia por proceso: la comparten todas las peticiones de la ruta. */
export const limitadorDeshacer = crearLimitadorFrecuencia({ maximo: TOPE_DESHACER_POR_MINUTO, ventanaMs: VENTANA_DESHACER_MS });

/** La frase del `429 demasiadas_solicitudes`, con la espera dicha como en los demás límites (`textoEspera`: aquí siempre en segundos, ≤ 60). */
export function mensajeDemasiadasSolicitudesDeshacer(reintentarEnMs: number): string {
  return `Has hecho demasiadas solicitudes de deshacer en poco tiempo. Espera ${textoEspera(segundosDeEspera(reintentarEnMs))} y vuelve a intentarlo.`;
}
