import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorApi, MAX_ESPERA_SEGUNDOS, api, esperaDeError, segundosDeRetryAfter } from "@/lib/api-client";
import { CODIGOS_RECHAZO_ORIGEN, mensajeFallaFoto } from "@/lib/fotos/cliente";
import { MENSAJE_ERROR_FOTO } from "@/lib/fotos/tipos-api";
import type { PasoGMApi } from "@/lib/ia/tipos-api";
import {
  ESPERA_LIMITE_DEFECTO_MS,
  ESPERA_LIMITE_MAX_MS,
  REINTENTOS_LIMITE,
  conducirPasos,
  esperaPorLimite,
  type ItemPaso,
} from "@/app/(app)/planificacion/proyeccion/use-propuesta-ia";

/**
 * SEG 1 · lo que ve el cliente de los rechazos nuevos del servidor (ficha `docs/modulos/seg1-correcciones-diagnostico.md` §3.3, §3.7 y §4.4):
 * - el `429 demasiadas_solicitudes` trae `Retry-After`; `ErrorApi` lo guarda y la pantalla lo usa (Mi cuenta deja el botón en espera; el
 *   bucle de pasos de la IA espera y vuelve a llamar unas pocas veces en vez de cortar la corrida);
 * - el cliente de fotos dice `origen_no_permitido` (los guards) igual que `origen_invalido` (la subida).
 */

const fuente = (r: string) => readFileSync(path.join(process.cwd(), r), "utf8");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Retry-After en el cliente", () => {
  it("segundos, fecha HTTP, vacío o basura; con tope", () => {
    expect(segundosDeRetryAfter("42")).toBe(42);
    expect(segundosDeRetryAfter(" 0 ")).toBe(0);
    expect(segundosDeRetryAfter("999999")).toBe(MAX_ESPERA_SEGUNDOS);
    const ahora = Date.parse("2026-12-16T10:00:00Z");
    expect(segundosDeRetryAfter("Wed, 16 Dec 2026 10:01:30 GMT", ahora)).toBe(90);
    expect(segundosDeRetryAfter("Wed, 16 Dec 2026 09:00:00 GMT", ahora)).toBe(0);
    for (const v of [null, undefined, "", "pronto", "-5", "1.5"]) expect(segundosDeRetryAfter(v), String(v)).toBeNull();
  });

  it("un 429 de la API llega como ErrorApi con el texto del servidor, su código y la espera", async () => {
    const cuerpo = { error: "Hiciste muchas solicitudes de este tipo en poco tiempo. Espera 37 segundos y vuelve a intentarlo.", codigo: "demasiadas_solicitudes" };
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify(cuerpo), { status: 429, headers: { "Retry-After": "37" } })));
    const e = await api.post("/api/cuenta/clave", {}).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorApi);
    expect(e).toMatchObject({ status: 429, codigo: "demasiadas_solicitudes", message: cuerpo.error, esperaSegundos: 37 });
    expect(esperaDeError(e)).toBe(37);
  });

  it("sin Retry-After, o en otro estado, no hay espera", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify({ error: "Demasiados intentos seguidos.", codigo: "demasiadas_solicitudes" }), { status: 429 })));
    expect(esperaDeError(await api.post("/x", {}).catch((x: unknown) => x))).toBeNull();
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify({ error: "No.", codigo: "origen_no_permitido" }), { status: 403, headers: { "Retry-After": "5" } })));
    const e = await api.get("/x").catch((x: unknown) => x);
    expect(e).toMatchObject({ status: 403, codigo: "origen_no_permitido", esperaSegundos: null });
    expect(esperaDeError(e)).toBeNull();
    expect(esperaDeError(new Error("x"))).toBeNull();
  });
});

describe("el bucle de pasos de la IA ante el límite de frecuencia", () => {
  const plan: ItemPaso[] = [{ gm_clave: "a.b" }];
  const hecho = { siguiente: "hecho", estado: "hecho" } as unknown as PasoGMApi;
  const limite = (seg: number | null) => new ErrorApi("Hiciste muchas solicitudes de este tipo en poco tiempo.", 429, "demasiadas_solicitudes", null, seg);
  const opciones = (...rs: (PasoGMApi | Error)[]) => {
    const cola = [...rs];
    const esperas: number[] = [];
    return {
      esperas,
      o: {
        items: plan,
        urlPaso: () => "/p",
        cuerpoPaso: () => ({}),
        llamar: async <T,>() => {
          const r = cola.shift();
          if (!r) throw new Error("sin respuesta preparada");
          if (r instanceof Error) throw r;
          return r as T;
        },
        esperar: async (ms: number) => void esperas.push(ms),
        detenida: () => false,
        alPaso: () => undefined,
      },
    };
  };

  it("espera lo que pide Retry-After (acotado) y vuelve a llamar", async () => {
    const t = opciones(limite(12), limite(null), hecho);
    expect(await conducirPasos(t.o)).toEqual({ fin: "completo" });
    expect(t.esperas).toEqual([12_000, ESPERA_LIMITE_DEFECTO_MS]);
    expect(esperaPorLimite(99_999)).toBe(ESPERA_LIMITE_MAX_MS);
    expect(esperaPorLimite(0)).toBe(500);
  });

  it("tras REINTENTOS_LIMITE seguidos se rinde y muestra el texto del servidor", async () => {
    const t = opciones(...Array.from({ length: REINTENTOS_LIMITE + 1 }, () => limite(1)));
    const r = await conducirPasos(t.o);
    expect(r).toMatchObject({ fin: "error", error: { codigo: "demasiadas_solicitudes", mensaje: "Hiciste muchas solicitudes de este tipo en poco tiempo." } });
    expect(t.esperas).toHaveLength(REINTENTOS_LIMITE);
  });
});

describe("fotos: origen_no_permitido se dice igual que origen_invalido", () => {
  it("los dos códigos dan el texto de la subida; los demás, el del servidor", () => {
    expect([...CODIGOS_RECHAZO_ORIGEN]).toEqual(["origen_invalido", "origen_no_permitido"]);
    expect(mensajeFallaFoto("origen_no_permitido", "La petición llega desde otro sitio y no se acepta.")).toBe(MENSAJE_ERROR_FOTO.origen_invalido);
    expect(mensajeFallaFoto("origen_invalido", "x")).toBe(MENSAJE_ERROR_FOTO.origen_invalido);
    expect(mensajeFallaFoto("max_fotos", "La línea ya tiene 3 fotos.")).toBe("La línea ya tiene 3 fotos.");
    expect(mensajeFallaFoto(null, "Sin conexión.")).toBe("Sin conexión.");
  });

  it("el cliente de fotos lo usa para subir, quitar y traer", () => {
    const c = fuente("src/lib/fotos/use-fotos.ts");
    expect(c).toContain("if (e instanceof Error) return mensajeFallaFoto(codigoDeError(e), e.message);");
  });
});
