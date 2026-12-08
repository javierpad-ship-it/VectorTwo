import "server-only";
import { recortarDetalle, TOPE_ENVIO_MS, type MensajeCorreo, type ResultadoEnvio, type TransporteCorreo } from "./transporte";

/**
 * Transporte de Resend (ficha 08h §12.4.2, decisión 365). ÚNICO archivo de `src/` que nombra la variable de la clave del proveedor y su URL
 * (lo vigila `tests/correo.estatico.test.ts`, R-43). Habla con la API REST por `fetch`, sin dependencia nueva:
 *
 *   POST https://api.resend.com/emails  { from, to, cc, reply_to, subject, html, text }
 *   Authorization: Bearer <clave> · Idempotency-Key: <una por intento>
 *
 * Un solo intento con tope de 10 s (`AbortController`); sin reintentos. La clave se lee en cada envío (rotarla en Railway no pide
 * redesplegar) y NUNCA aparece en el resultado: un `detalle` que la contuviera se tacha antes de devolverlo.
 *
 * Rastreo de aperturas y de clics: Resend lo configura por DOMINIO (y viene apagado); su API de envío no tiene un interruptor por mensaje, así
 * que no se manda ninguno. El HTML no lleva píxeles ni imágenes y su único enlace es el de Vector2 (§12.5.3).
 */

const URL_RESEND = "https://api.resend.com/emails";

const leerClave = (env: Readonly<Record<string, string | undefined>>): string => (env.RESEND_API_KEY ?? "").trim();

/** `true` si hay clave (sin decir cuál). `configuracion.ts` lo usa para decidir si el envío está «configurado». */
export function hayClaveResend(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return leerClave(env) !== "";
}

export type OpcionesResend = {
  /** Por defecto `fetch` global; las pruebas pasan uno falso (nunca sale nada a la red en vitest). */
  fetch?: typeof fetch;
  /** Por defecto `process.env` (leído en cada envío). */
  env?: Readonly<Record<string, string | undefined>>;
  /** Por defecto `TOPE_ENVIO_MS` (10 s). */
  tope_ms?: number;
};

const esRegistro = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Tacha la clave (y cualquier `Bearer …`) de un texto que podría volver del proveedor o de la red. */
function sinClave(texto: string, clave: string): string {
  const sinBearer = texto.replace(/Bearer\s+\S+/gi, "Bearer [oculta]");
  return clave !== "" ? sinBearer.split(clave).join("[oculta]") : sinBearer;
}

export function crearTransporteResend(opciones: OpcionesResend = {}): TransporteCorreo {
  const tope = opciones.tope_ms ?? TOPE_ENVIO_MS;
  return {
    async enviar(m: MensajeCorreo): Promise<ResultadoEnvio> {
      const clave = leerClave(opciones.env ?? process.env);
      if (clave === "") return { ok: false, codigo: "configuracion", detalle: "Falta la clave del servicio de correo." };
      const control = new AbortController();
      const reloj = setTimeout(() => control.abort(), tope);
      // El `fetch` se resuelve en cada envío (el global de ese momento, o el inyectado por la prueba).
      const pedir = opciones.fetch ?? globalThis.fetch;
      try {
        const r = await pedir(URL_RESEND, {
          method: "POST",
          headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json", "Idempotency-Key": m.idempotencia },
          body: JSON.stringify({
            from: m.de,
            to: m.para,
            ...(m.cc.length > 0 ? { cc: m.cc } : {}),
            ...(m.responder_a.length > 0 ? { reply_to: m.responder_a } : {}),
            subject: m.asunto,
            html: m.html,
            text: m.texto,
          }),
          signal: control.signal,
        });
        const cuerpo: unknown = await r.json().catch(() => null);
        if (r.ok) {
          const id = esRegistro(cuerpo) && typeof cuerpo.id === "string" ? cuerpo.id.trim() : "";
          if (id !== "") return { ok: true, mensaje_id: id.slice(0, 200) };
          return { ok: false, codigo: "rechazado", detalle: "El servicio de correo respondió sin el id del mensaje." };
        }
        const mensaje = esRegistro(cuerpo) && typeof cuerpo.message === "string" ? cuerpo.message : r.statusText;
        const codigo = r.status === 401 || r.status === 403 ? "configuracion" : "rechazado";
        return { ok: false, codigo, detalle: recortarDetalle(sinClave(`HTTP ${r.status}: ${mensaje}`, clave)) };
      } catch (e) {
        if (control.signal.aborted) return { ok: false, codigo: "tiempo_agotado", detalle: `El servicio de correo no respondió en ${Math.round(tope / 1000)} s.` };
        const texto = e instanceof Error ? e.message : String(e);
        return { ok: false, codigo: "red", detalle: recortarDetalle(sinClave(texto, clave)) };
      } finally {
        clearTimeout(reloj);
      }
    },
  };
}
