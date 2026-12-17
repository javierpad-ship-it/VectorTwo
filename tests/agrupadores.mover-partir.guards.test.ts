import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Ficha 08m (R-16, P11): «Mover OC» y «Partir ingreso» con el guard REAL. Una petición de otro sitio recibe `403 origen_no_permitido` y una
 * sin sesión `401`, en los dos casos antes de tocar la base (SEG 1, decisión 509).
 */

const estado = vi.hoisted(() => ({ cabeceras: {} as Record<string, string>, admin: 0 }));

vi.mock("next/headers", () => ({ headers: async () => new Headers(estado.cabeceras) }));
vi.mock("@/lib/supabase/server", () => ({ supabaseServer: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => {
    estado.admin += 1;
    throw new Error("la ruta tocó la base antes del guard");
  },
}));

import { POST as moverOc } from "@/app/api/compras/embarques/[id]/mover-oc/route";
import { POST as partir } from "@/app/api/compras/embarques/[id]/partir/route";

const ID = "c8020000-0000-4000-8000-000000000001";
const peticion = () => new NextRequest("http://localhost/api/x", { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
const ctx = { params: Promise.resolve({ id: ID }) } as never;
const RUTAS = { "mover-oc": moverOc, partir } as const;

beforeEach(() => {
  estado.admin = 0;
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe.each(Object.keys(RUTAS) as (keyof typeof RUTAS)[])("POST /api/compras/embarques/[id]/%s", (ruta) => {
  it("otro sitio: 403 origen_no_permitido sin tocar la base", async () => {
    estado.cabeceras = { "sec-fetch-site": "cross-site", host: "vector2.up.railway.app" };
    const r = await RUTAS[ruta](peticion(), ctx);
    expect(r.status).toBe(403);
    expect(((await r.json()) as { codigo?: string }).codigo).toBe("origen_no_permitido");
    expect(estado.admin).toBe(0);
  });

  it("sin sesión: 401 sin tocar la base", async () => {
    estado.cabeceras = { "sec-fetch-site": "same-origin", host: "vector2.up.railway.app" };
    const r = await RUTAS[ruta](peticion(), ctx);
    expect(r.status).toBe(401);
    expect(estado.admin).toBe(0);
  });
});
