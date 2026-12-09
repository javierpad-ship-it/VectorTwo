import { describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

const { leerPaginaEventos } = await import("@/lib/proyeccion/viva");
const { filtroEventos, leerCursorEventos } = await import("@/lib/proyeccion/historial-reglas");

/**
 * 07k E2a R27 (M5): la URL que arma de verdad supabase-js para la lista de eventos lleva UN SOLO parámetro `or`, también con `grupo = lotes` y cursor
 * juntos (en una rama `and(or(grupo),or(cursor))`), y el orden `created_at desc, id desc`. Un `fetch` falso captura la URL: no hay red.
 */

const ID = "11111111-2222-4333-8444-555555555555";
const CURSOR = `2026-12-09T15:00:00.123456+00:00|${ID}`;

function cliente() {
  const urls: URL[] = [];
  const fetchFalso = async (entrada: RequestInfo | URL): Promise<Response> => {
    urls.push(new URL(typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url));
    return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
  };
  const d = createClient<Database>("http://supabase.invalid", "clave-falsa", { auth: { persistSession: false }, global: { fetch: fetchFalso } });
  return { d, urls };
}

describe("R27: un solo `or` en la URL de la lista de eventos", () => {
  it("grupo lotes + cursor: un parámetro or con la rama and(or(grupo),or(cursor))", async () => {
    const { d, urls } = cliente();
    const r = await leerPaginaEventos(d, ID, { ...filtroEventos({ grupo: "lotes", cursor: leerCursorEventos(CURSOR) }), desde: null, limite: 51 });
    expect(r.respuesta).toBeNull();
    expect(urls).toHaveLength(1);
    const q = urls[0].searchParams;
    expect(urls[0].pathname).toBe("/rest/v1/proyeccion_eventos");
    expect(q.getAll("or")).toEqual([
      "(and(or(tipo.in.(lote_aprobacion,lote_cola_larga,lote_mesa),and(tipo.eq.deshacer,lote_id.not.is.null)),or(created_at.lt.2026-12-09T15:00:00.123456+00:00,and(created_at.eq.2026-12-09T15:00:00.123456+00:00,id.lt.11111111-2222-4333-8444-555555555555))))",
    ]);
    expect(q.get("proyeccion_id")).toBe(`eq.${ID}`);
    expect(q.get("order")).toBe("created_at.desc,id.desc");
    expect(q.get("limit")).toBe("51");
    expect(q.get("tipo")).toBeNull();
  });

  it("decisiones + cursor + desde: tipos con in, lote_id is null, created_at >= y un solo or (el del cursor)", async () => {
    const { d, urls } = cliente();
    await leerPaginaEventos(d, ID, { ...filtroEventos({ grupo: "decisiones", cursor: leerCursorEventos(CURSOR) }), desde: "2026-12-01T00:00:00-05:00", limite: 51 });
    const q = urls[0].searchParams;
    expect(q.getAll("or")).toHaveLength(1);
    expect(q.get("tipo")).toBe("in.(decision,decision_tienda,ia,deshacer)");
    expect(q.get("lote_id")).toBe("is.null");
    expect(q.get("created_at")).toBe("gte.2026-12-01T00:00:00-05:00");
  });

  it("sin cursor ni grupo de lotes: ningún or", async () => {
    const { d, urls } = cliente();
    await leerPaginaEventos(d, ID, { ...filtroEventos({ grupo: "fotos" }), desde: null, limite: 51 });
    expect(urls[0].searchParams.getAll("or")).toEqual([]);
    expect(urls[0].searchParams.get("tipo")).toBe("in.(foto,cambio_de_anio,paso_a_viva)");
  });
});
