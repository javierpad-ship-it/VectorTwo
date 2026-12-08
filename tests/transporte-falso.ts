import type { CodigoFalloEnvio, MensajeCorreo, ResultadoEnvio, TransporteCorreo } from "@/lib/correo/transporte";

/**
 * Transporte de correo FALSO (ficha 08h §12, R-43): guarda los mensajes en memoria y responde lo que diga `modo`. Ninguna prueba habla con
 * el proveedor real; `tests/setup-sin-red.ts` además corta cualquier `fetch` a su dominio.
 */
export type TransporteFalso = TransporteCorreo & {
  enviados: MensajeCorreo[];
  modo: "ok" | CodigoFalloEnvio | "lanza";
  reiniciar(): void;
};

export function crearTransporteFalso(): TransporteFalso {
  const t: TransporteFalso = {
    enviados: [],
    modo: "ok",
    reiniciar() {
      t.enviados = [];
      t.modo = "ok";
    },
    async enviar(m: MensajeCorreo): Promise<ResultadoEnvio> {
      t.enviados.push(m);
      if (t.modo === "ok") return { ok: true, mensaje_id: `msg-${t.enviados.length}` };
      if (t.modo === "lanza") throw new Error("se cayó el transporte");
      return { ok: false, codigo: t.modo, detalle: `falla simulada: ${t.modo}` };
    },
  };
  return t;
}
