import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * 00b R-6 (lado de la API): cuando escribe el gerente de compras, el actor que llega al servicio de la mesa y al del seguimiento lleva su
 * rol REAL (`gerente_compras`), nunca `planner` (la conversión `rol === "admin" ? "admin" : "planner"` salió de `mesa/rutas.ts` y de
 * `seguimiento/revisiones/route.ts`). Guards reales; se simulan la sesión, el perfil, `leerCuerpo` (para no armar un cuerpo válido) y los
 * servicios, que solo capturan el actor.
 */

const estado = vi.hoisted(() => ({
  rol: "gerente_compras",
  actores: [] as { id: string; nombre: string; rol: string }[],
}));

// SEG 1 (D-08): los guards REALES leen `headers()` para el chequeo de origen; fuera de una petición de Next se simula vacío (sin
// `Sec-Fetch-Site` ni `Origin`, que pasa). El rechazo por origen lo prueba tests/seg1.guard-origen.test.ts.
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "g1", email: "g@ejemplo.pe" } } }) } }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    from: (tabla: string) => {
      if (tabla !== "perfiles") throw new Error(`tocó ${tabla}`);
      const perfil = { id: "g1", email: "g@ejemplo.pe", nombre: "GERARDO", rol: estado.rol, activo: true };
      const cadena = { select: () => cadena, eq: () => cadena, maybeSingle: async () => ({ data: perfil, error: null }) };
      return cadena;
    },
  }),
}));

vi.mock("@/lib/api/respuestas", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/api/respuestas")>();
  return { ...real, leerCuerpo: async () => ({ datos: {}, respuesta: null }) };
});

vi.mock("@/lib/seguimiento/servicio", () => ({
  leerRevisiones: async () => ({ data: [], respuesta: null }),
  revisar: async (_d: unknown, actor: { id: string; nombre: string; rol: string }) => {
    estado.actores.push(actor);
    return { data: { ok: true }, respuesta: null };
  },
}));

vi.mock("@/lib/mesa/servicio", () => ({
  guardarAjustes: async (_id: string, _d: unknown, actor: { id: string; nombre: string; rol: string }) => {
    estado.actores.push(actor);
    return { data: { ok: true }, respuesta: null };
  },
}));

const post = (url: string) => new NextRequest(url, { method: "POST", body: "{}", headers: { "content-type": "application/json" } });

beforeEach(() => {
  estado.actores = [];
});

describe("00b R-6: el actor lleva el rol real", () => {
  for (const rol of ["gerente_compras", "planner", "admin"] as const) {
    it(`POST /api/seguimiento/revisiones con ${rol}: el actor de la revisión dice ${rol}`, async () => {
      estado.rol = rol;
      const { POST } = await import("@/app/api/seguimiento/revisiones/route");
      const r = await POST(post("http://localhost/api/seguimiento/revisiones"));
      expect(r.status).toBe(201);
      expect(estado.actores).toEqual([{ id: "g1", nombre: "GERARDO", rol }]);
    });

    it(`POST /api/mesa/laminas/[id]/ajustes con ${rol}: el actor de la mesa dice ${rol}`, async () => {
      estado.rol = rol;
      const { POST } = await import("@/app/api/mesa/laminas/[id]/ajustes/route");
      const r = await POST(post("http://localhost/api/mesa/laminas/l-uno/ajustes"), { params: Promise.resolve({ id: "l-uno" }) });
      expect(r.status).toBe(201);
      expect(estado.actores).toEqual([{ id: "g1", nombre: "GERARDO", rol }]);
    });
  }

  it("el comprador no llega al servicio (403 del guard)", async () => {
    estado.rol = "comprador";
    const { POST } = await import("@/app/api/seguimiento/revisiones/route");
    const r = await POST(post("http://localhost/api/seguimiento/revisiones"));
    expect(r.status).toBe(403);
    expect(estado.actores).toEqual([]);
  });
});
