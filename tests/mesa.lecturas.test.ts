import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { leerEstadoLaminas, leerValoresCorrida, leerVersionesLamina, leerVinculos } from "@/lib/mesa/consultas";

/** Ficha 07j R39: lecturas de más de 1 000 filas (Supabase corta en 1 000) y el listado sin `foto`. Base falsa mínima. */

type Llamada = { tabla: string; columnas: string; rangos: [number, number][] };

function baseFalsa(filas: Record<string, unknown[]>, rpc: Record<string, unknown> = {}) {
  const llamadas: Llamada[] = [];
  const db = {
    from(tabla: string) {
      const ll: Llamada = { tabla, columnas: "", rangos: [] };
      llamadas.push(ll);
      const cadena = {
        select(c: string) {
          ll.columnas = c;
          return cadena;
        },
        eq: () => cadena,
        in: () => cadena,
        order: () => cadena,
        range(d: number, h: number) {
          ll.rangos.push([d, h]);
          return Promise.resolve({ data: (filas[tabla] ?? []).slice(d, h + 1), error: null });
        },
      };
      return cadena;
    },
    rpc(nombre: string) {
      return { abortSignal: () => Promise.resolve({ data: rpc[nombre] ?? null, error: null }) };
    },
  };
  return { db: db as unknown as SupabaseClient<Database>, llamadas };
}

describe("R39 · más de 1 000 filas", () => {
  it("leerVinculos pagina hasta el final (2 500 vínculos en tres páginas)", async () => {
    const vinculos = Array.from({ length: 2500 }, (_, i) => ({ id: `v${i}`, lamina_id: `l${i % 300}`, gml_id: `g${i}`, rol: "propio", destino_gml_id: null, activo: true }));
    const { db, llamadas } = baseFalsa({ lamina_gml: vinculos });
    const r = await leerVinculos(db);
    expect(r.data).toHaveLength(2500);
    expect(llamadas.flatMap((l) => l.rangos)).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it("leerVersionesLamina pagina y no pide la foto", async () => {
    const versiones = Array.from({ length: 1200 }, (_, i) => ({ id: `d${i}`, version: 1200 - i }));
    const { db, llamadas } = baseFalsa({ decisiones_lamina: versiones });
    const r = await leerVersionesLamina(db, "polos-alfa", 2026);
    expect(r.data).toHaveLength(1200);
    expect(llamadas[0].columnas.split(",").map((c) => c.trim())).not.toContain("foto");
  });

  it("mesa_leer_corrida: 2 500 valores en forma compacta se leen enteros (jsonb, sin corte de filas)", async () => {
    const gml = Array.from({ length: 500 }, (_, i) => `g${i}`);
    const tiendas = ["t1", "t2", "t3", "t4", "t5"];
    const v = gml.flatMap((_, ig) => tiendas.map((_, it) => [ig, it, "antigua", "todo_el_ano", [null, 1, 2, 3], 3, 2, 1.1, 1.05, 4, 5, 100.5, 60.25, ["anualizada"]]));
    const { db } = baseFalsa({}, { mesa_leer_corrida: { corrida: { id: "c1", origen: "motor" }, gml, tiendas, v } });
    const r = await leerValoresCorrida(db, { corrida_id: "c1", gml_ids: null, lamina_ids: null });
    expect(r.data?.motor).toHaveLength(2500);
    expect(r.data?.motor[0]).toMatchObject({ gml_id: "g0", tienda_id: "t1", historia: [null, 1, 2, 3], cierre: 4, siguiente: 5, avisos: ["anualizada"] });
  });

  it("mesa_estado_laminas: 1 500 láminas, sin foto en la respuesta", async () => {
    const laminas = Array.from({ length: 1500 }, (_, i) => ({ lamina_id: `l${i}`, ultima: { version: 1, tiendas: {}, mix: {}, eqmix: {} }, aprobacion: null, ultimo_ajuste: null, ajustes_posteriores: false }));
    const { db } = baseFalsa({}, { mesa_estado_laminas: { anio: 2026, laminas } });
    const r = await leerEstadoLaminas(db, { anio: 2026, lamina_ids: null });
    expect(r.data).toHaveLength(1500);
    expect(JSON.stringify(r.data)).not.toContain("foto");
  });

  it("una respuesta sin la forma esperada se trata como dato ausente, no como error crudo", async () => {
    const { db } = baseFalsa({}, { mesa_estado_laminas: { raro: true } });
    expect(await leerEstadoLaminas(db, { anio: 2026, lamina_ids: null })).toEqual({ data: null, error: null });
  });
});
