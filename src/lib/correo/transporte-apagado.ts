import type { TransporteCorreo } from "./transporte";

/**
 * Transporte con el envío apagado (`CORREO_ENVIO` ausente o distinto de `resend`, o sin clave o remitente): nunca sale nada. El servicio de
 * Compras ni siquiera lo llama cuando sabe que está apagado (responde `no_configurado` o `correo_no_configurado`); existe para que quien
 * tenga un `TransporteCorreo` en la mano nunca envíe por accidente.
 */
export const transporteApagado: TransporteCorreo = {
  async enviar() {
    return { ok: false, codigo: "configuracion", detalle: "El envío automático de correos está apagado." };
  },
};
