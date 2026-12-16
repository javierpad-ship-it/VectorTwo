import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * SEG 1 (D-08, R3, decisión 509): los cuatro guards REALES rechazan con 403 `origen_no_permitido` la petición de otro sitio ANTES de crear
 * el cliente de Supabase o tocar la base. `next/headers` se simula; `supabaseServer` y `supabaseAdmin` cuentan sus llamadas.
 */

const estado = vi.hoisted(() => ({ cabeceras: {} as Record<string, string>, llamadasServer: 0, llamadasAdmin: 0 }));

vi.mock("next/headers", () => ({ headers: async () => new Headers(estado.cabeceras) }));
vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: async () => {
    estado.llamadasServer += 1;
    return { auth: { getUser: async () => ({ data: { user: null } }) } };
  },
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => {
    estado.llamadasAdmin += 1;
    throw new Error("el guard tocó la base");
  },
}));

import { MENSAJE_ORIGEN_NO_PERMITIDO, requireAdmin, requirePlanner, requireUser, requireVerUsuarios } from "@/lib/auth/guard";

const GUARDS = { requireUser, requirePlanner, requireVerUsuarios, requireAdmin } as const;
const HOST = "vector2.up.railway.app";

async function probar(guard: keyof typeof GUARDS, cabeceras: Record<string, string>) {
  estado.cabeceras = cabeceras;
  estado.llamadasServer = 0;
  estado.llamadasAdmin = 0;
  const r = await GUARDS[guard]();
  const cuerpo = r.response ? ((await r.response.json()) as { error?: string; codigo?: string }) : null;
  return { status: r.response?.status ?? 200, cuerpo, server: estado.llamadasServer, admin: estado.llamadasAdmin };
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe.each(Object.keys(GUARDS) as (keyof typeof GUARDS)[])("%s", (guard) => {
  it.each(["cross-site", "same-site"])("sec-fetch-site: %s → 403 origen_no_permitido sin crear el cliente ni tocar la base", async (s) => {
    const r = await probar(guard, { "sec-fetch-site": s, host: HOST });
    expect(r.status).toBe(403);
    expect(r.cuerpo).toEqual({ error: MENSAJE_ORIGEN_NO_PERMITIDO, codigo: "origen_no_permitido" });
    expect(r.server).toBe(0);
    expect(r.admin).toBe(0);
  });

  it.each(["same-origin", "none"])("sec-fetch-site: %s → sigue al flujo de hoy (401 sin sesión)", async (s) => {
    const r = await probar(guard, { "sec-fetch-site": s, host: HOST });
    expect(r.status).toBe(401);
    expect(r.cuerpo?.error).toBe("No autenticado.");
    expect(r.server).toBe(1);
  });

  it.each(["https://otro.example", "null"])("sin sec-fetch-site y origin %s → 403", async (o) => {
    const r = await probar(guard, { origin: o, host: HOST });
    expect([r.status, r.cuerpo?.codigo, r.server, r.admin]).toEqual([403, "origen_no_permitido", 0, 0]);
  });

  it("origin del propio host (por host o por x-forwarded-host) → pasa al flujo de hoy", async () => {
    expect((await probar(guard, { origin: `https://${HOST}`, host: HOST })).status).toBe(401);
    expect((await probar(guard, { origin: `https://${HOST}`, host: "interno:8080", "x-forwarded-host": HOST })).status).toBe(401);
  });

  it("sin ninguna de las dos → pasa al flujo de hoy", async () => {
    const r = await probar(guard, { host: HOST });
    expect(r.status).toBe(401);
    expect(r.server).toBe(1);
  });
});

describe("log del rechazo", () => {
  it("console.warn con sec_fetch_site y el host del origen; sin cookies, sin correo y sin la URL completa", async () => {
    await probar("requireUser", { origin: "https://otro.example/x?y=1", host: HOST, cookie: "sb-x-auth-token=secreto" });
    expect(console.warn).toHaveBeenCalledWith("[origen] 403", { sec_fetch_site: null, origen_host: "otro.example" });
    const texto = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(texto).not.toContain("secreto");
    expect(texto).not.toContain("?y=1");
  });
});

describe("estática: el chequeo es lo primero de requireUser", () => {
  it("rechazoDeOrigen va antes de supabaseServer() en requireUser y lee headers() de next/headers", () => {
    const fuente = readFileSync(path.resolve(__dirname, "..", "src", "lib", "auth", "guard.ts"), "utf8");
    const cuerpo = fuente.slice(fuente.indexOf("export async function requireUser"), fuente.indexOf("export async function requirePlanner"));
    expect(cuerpo.indexOf("rechazoDeOrigen()")).toBeGreaterThan(-1);
    expect(cuerpo.indexOf("rechazoDeOrigen()")).toBeLessThan(cuerpo.indexOf("supabaseServer()"));
    expect(fuente).toMatch(/import\s*\{\s*headers\s*\}\s*from\s*"next\/headers"/);
  });
});
