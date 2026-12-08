import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { MensajeCorreo } from "@/lib/correo/transporte";

vi.mock("server-only", () => ({}));

import { crearTransporteResend, hayClaveResend } from "@/lib/correo/transporte-resend";
import { transporteApagado } from "@/lib/correo/transporte-apagado";
import { contextoCorreo, leerEstadoCorreo, normalizarUrlPublica, reiniciarAvisosCorreo } from "@/lib/correo/configuracion";
import { crearTransporteFalso } from "./transporte-falso";

/**
 * Transporte de Resend con un `fetch` FALSO inyectado (ficha 08h §12.4.2, R-43): cabeceras, idempotencia, tope de 10 s, códigos de fallo y
 * la clave tachada. La configuración: «configurado» exige interruptor, clave y remitente. Y sin red: el `fetch` global al proveedor está
 * bloqueado por `tests/setup-sin-red.ts`. Clave y correos inventados.
 */

const CLAVE = "re_prueba_0123456789abcdef";
const ENV = { RESEND_API_KEY: CLAVE };
const mensaje = (o: Partial<MensajeCorreo> = {}): MensajeCorreo => ({
  de: "Vector2 Compras <compras@ejemplo.pe>",
  para: ["rosa@externo.pe"],
  cc: ["c1@ejemplo.pe"],
  responder_a: ["jpa@ejemplo.pe"],
  asunto: "Vector2 · Aprobación SA · C-000123",
  html: "<p>Hola</p>",
  texto: "Hola",
  idempotencia: "sa-c1-4-abc",
  ...o,
});

type Pedido = { url: string; init: RequestInit };
function fetchFalso(responder: (p: Pedido) => Response | Promise<Response>) {
  const pedidos: Pedido[] = [];
  const f = (async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const p = { url: String(url), init: init ?? {} };
    pedidos.push(p);
    return responder(p);
  }) as typeof fetch;
  return { f, pedidos };
}
const json = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

describe("transporte de Resend (fetch inyectado)", () => {
  it("un POST con Bearer, JSON e Idempotency-Key; cuerpo from/to/cc/reply_to/subject/html/text; responde el id", async () => {
    const { f, pedidos } = fetchFalso(() => json(200, { id: "msg_123" }));
    const r = await crearTransporteResend({ fetch: f, env: ENV }).enviar(mensaje());
    expect(r).toEqual({ ok: true, mensaje_id: "msg_123" });
    expect(pedidos).toHaveLength(1);
    const [p] = pedidos;
    expect(p.url).toBe("https://api.resend.com/emails");
    expect(p.init.method).toBe("POST");
    expect(p.init.headers).toEqual({ Authorization: `Bearer ${CLAVE}`, "Content-Type": "application/json", "Idempotency-Key": "sa-c1-4-abc" });
    expect(JSON.parse(String(p.init.body))).toEqual({
      from: "Vector2 Compras <compras@ejemplo.pe>",
      to: ["rosa@externo.pe"],
      cc: ["c1@ejemplo.pe"],
      reply_to: ["jpa@ejemplo.pe"],
      subject: "Vector2 · Aprobación SA · C-000123",
      html: "<p>Hola</p>",
      text: "Hola",
    });
    expect(p.init.signal).toBeInstanceOf(AbortSignal);
  });

  it("sin CC ni Responder a no manda esas claves", async () => {
    const { f, pedidos } = fetchFalso(() => json(200, { id: "m" }));
    await crearTransporteResend({ fetch: f, env: ENV }).enviar(mensaje({ cc: [], responder_a: [] }));
    expect(Object.keys(JSON.parse(String(pedidos[0].init.body)))).toEqual(["from", "to", "subject", "html", "text"]);
  });

  it("401/403 → configuracion; 422 → rechazado (con el mensaje); 200 sin id → rechazado; la clave nunca aparece en el detalle", async () => {
    const t401 = await crearTransporteResend({ fetch: fetchFalso(() => json(401, { message: `API key ${CLAVE} is invalid` })).f, env: ENV }).enviar(mensaje());
    expect(t401).toMatchObject({ ok: false, codigo: "configuracion" });
    expect(JSON.stringify(t401)).not.toContain(CLAVE);
    const t422 = await crearTransporteResend({ fetch: fetchFalso(() => json(422, { message: "Invalid `to` field" })).f, env: ENV }).enviar(mensaje());
    expect(t422).toEqual({ ok: false, codigo: "rechazado", detalle: "HTTP 422: Invalid `to` field" });
    const sinId = await crearTransporteResend({ fetch: fetchFalso(() => json(200, {})).f, env: ENV }).enviar(mensaje());
    expect(sinId).toMatchObject({ ok: false, codigo: "rechazado" });
  });

  it("un error de red → red, con la clave y cualquier Bearer tachados", async () => {
    const r = await crearTransporteResend({
      fetch: fetchFalso(() => {
        throw new Error(`fallo con Authorization: Bearer ${CLAVE} y ${CLAVE}`);
      }).f,
      env: ENV,
    }).enviar(mensaje());
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.codigo).toBe("red");
      expect(r.detalle).not.toContain(CLAVE);
      expect(r.detalle).toContain("[oculta]");
    }
  });

  it("si el proveedor no responde dentro del tope → tiempo_agotado (un solo intento, sin reintentos)", async () => {
    const { f, pedidos } = fetchFalso(
      (p) =>
        new Promise<Response>((_, rechazar) => {
          p.init.signal?.addEventListener("abort", () => rechazar(new DOMException("aborted", "AbortError")));
        }),
    );
    const r = await crearTransporteResend({ fetch: f, env: ENV, tope_ms: 20 }).enviar(mensaje());
    expect(r).toMatchObject({ ok: false, codigo: "tiempo_agotado" });
    expect(pedidos).toHaveLength(1);
  });

  it("sin clave no llama a nadie → configuracion; la clave se lee en cada envío", async () => {
    const env: Record<string, string | undefined> = {};
    const { f, pedidos } = fetchFalso(() => json(200, { id: "m" }));
    const t = crearTransporteResend({ fetch: f, env });
    expect(await t.enviar(mensaje())).toMatchObject({ ok: false, codigo: "configuracion" });
    expect(pedidos).toEqual([]);
    env.RESEND_API_KEY = CLAVE;
    expect(await t.enviar(mensaje())).toEqual({ ok: true, mensaje_id: "m" });
    expect(hayClaveResend({ RESEND_API_KEY: "  " })).toBe(false);
  });

  it("transporte apagado: siempre configuracion, sin red", async () => {
    expect(await transporteApagado.enviar(mensaje())).toMatchObject({ ok: false, codigo: "configuracion" });
  });
});

describe("sin red en las pruebas (R-43)", () => {
  it("el fetch global a resend.com está bloqueado: el transporte sin fetch inyectado responde «red» y no sale nada", async () => {
    const r = await crearTransporteResend({ env: ENV }).enviar(mensaje());
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.codigo).toBe("red");
      expect(r.detalle).toContain("transporte-falso");
    }
  });

  it("el transporte falso guarda el mensaje y responde según su modo", async () => {
    const t = crearTransporteFalso();
    expect(await t.enviar(mensaje())).toEqual({ ok: true, mensaje_id: "msg-1" });
    t.modo = "rechazado";
    expect(await t.enviar(mensaje())).toMatchObject({ ok: false, codigo: "rechazado" });
    t.modo = "lanza";
    await expect(t.enviar(mensaje())).rejects.toThrow();
    expect(t.enviados).toHaveLength(3);
  });
});

describe("configuración del envío (§12.4.2)", () => {
  const completo = { CORREO_ENVIO: "resend", RESEND_API_KEY: CLAVE, CORREO_REMITENTE: "Vector2 Compras <compras@ejemplo.pe>", URL_PUBLICA: "https://vector2.ejemplo.pe/" };
  let aviso: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    reiniciarAvisosCorreo();
    aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => aviso.mockRestore());

  it("configurado solo con interruptor, clave, remitente y URL_PUBLICA https; cualquiera que falte lo deja apagado con aviso (sin la clave en el aviso)", () => {
    expect(leerEstadoCorreo(completo)).toEqual({ encendido: true, configurado: true, remitente: completo.CORREO_REMITENTE, url_publica: "https://vector2.ejemplo.pe", avisos: [] });
    for (const falta of ["CORREO_ENVIO", "RESEND_API_KEY", "CORREO_REMITENTE", "URL_PUBLICA"] as const) {
      const e = leerEstadoCorreo({ ...completo, [falta]: "" });
      expect(e.configurado, falta).toBe(false);
      expect(JSON.stringify(e)).not.toContain(CLAVE);
    }
    expect(leerEstadoCorreo({ ...completo, CORREO_ENVIO: "RESEND " }).configurado).toBe(true);
    expect(leerEstadoCorreo({ ...completo, CORREO_ENVIO: "smtp" }).encendido).toBe(false);
    expect(leerEstadoCorreo({ ...completo, RESEND_API_KEY: "" }).avisos.join(" ")).toContain("sin la clave");
    expect(leerEstadoCorreo({ ...completo, CORREO_REMITENTE: "A\r\nBcc: x@y.pe" }).remitente).toBe("A Bcc: x@y.pe");
    // Hallazgo M1: una URL_PUBLICA que no es https deja el envío apagado (nunca se cae al origen de la petición).
    const http = leerEstadoCorreo({ ...completo, URL_PUBLICA: "http://vector2.ejemplo.pe" });
    expect(http).toMatchObject({ encendido: true, configurado: false, url_publica: null });
    expect(http.avisos.join(" ")).toContain("el envío queda apagado");
    expect(leerEstadoCorreo({ ...completo, URL_PUBLICA: "" }).avisos.join(" ")).toContain("Falta URL_PUBLICA");
  });

  it("URL_PUBLICA solo https, sin credenciales, query ni hash; sin barra final", () => {
    expect(normalizarUrlPublica("https://vector2.ejemplo.pe/app/")).toBe("https://vector2.ejemplo.pe/app");
    expect(normalizarUrlPublica("http://vector2.ejemplo.pe")).toBeNull();
    expect(normalizarUrlPublica("https://u:p@vector2.ejemplo.pe")).toBeNull();
    expect(normalizarUrlPublica("https://vector2.ejemplo.pe/?x=1")).toBeNull();
    expect(normalizarUrlPublica("javascript:alert(1)")).toBeNull();
    expect(normalizarUrlPublica(undefined)).toBeNull();
  });

  it("contextoCorreo: solo del entorno (no recibe ningún origen); transporte solo si está configurado; sin URL_PUBLICA, url_publica nula y sin transporte; avisa una sola vez", () => {
    expect(contextoCorreo.length).toBe(0);
    const c = contextoCorreo(completo);
    expect(c.transporte).not.toBeNull();
    expect(c).toMatchObject({ remitente: completo.CORREO_REMITENTE, url_publica: "https://vector2.ejemplo.pe" });
    const apagado = contextoCorreo({});
    expect(apagado).toEqual({ transporte: null, remitente: null, url_publica: null });
    const sinUrl = contextoCorreo({ ...completo, URL_PUBLICA: "http://host-ajeno.example" });
    expect(sinUrl).toMatchObject({ transporte: null, url_publica: null });
    contextoCorreo({});
    expect(aviso).toHaveBeenCalledTimes(1);
  });

  it("las rutas del correo a SA no usan el origen de la petición (hallazgo M1)", () => {
    for (const ruta of ["src/app/api/compras/[id]/etapa/route.ts", "src/app/api/compras/[id]/correo-sa/route.ts", "src/app/api/compras/[id]/correo-sa/enviar/route.ts"]) {
      const f = readFileSync(ruta, "utf8");
      expect(f, ruta).toContain("contextoCorreo()");
      expect(f, ruta).not.toMatch(/nextUrl\.origin|headers\.get\(["']host/);
    }
  });
});
