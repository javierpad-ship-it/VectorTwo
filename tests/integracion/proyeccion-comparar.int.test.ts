import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HAY_BASE, abrirConTransaccion, cerrarConRollback } from "./ayudas";
import { conexion } from "./cliente-pg";
import { sembrarProyeccion, type Escenario } from "./fixture-proyeccion";

/**
 * 07k E2a · Comparar por el SERVICIO contra el Postgres real (migraciones hasta la 0056), con dos proyecciones de tamaño real (9 000 filas × 2 años cada
 * una, más de las 1 000 filas de un corte de PostgREST: el agregado lee con `leerTodo`) y la MEDICIÓN de §12.7 (A6): en frío (sin caché) y en caliente.
 * Todo en la transacción de la prueba, que se revierte. Cifras inventadas.
 */

vi.mock("@/lib/supabase/admin", async () => {
  const m = await import("./cliente-pg");
  return { supabaseAdmin: () => m.clienteSupabasePg() };
});

const { compararProyecciones, vaciarCacheComparar } = await import("@/lib/proyeccion/servicio-comparar");
const { clienteSupabasePg } = await import("./cliente-pg");

type Db = Parameters<typeof compararProyecciones>[0];
const db = (): Db => clienteSupabasePg() as unknown as Db;
const NS = 9712;
const FILAS = 9000;

async function medir(n: number, f: () => Promise<unknown>): Promise<{ mediana: number; max: number }> {
  const t: number[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    await f();
    t.push(performance.now() - t0);
  }
  t.sort((a, b) => a - b);
  return { mediana: Math.round(t[Math.floor(n / 2)]), max: Math.round(t[n - 1]) };
}

describe.skipIf(!HAY_BASE)("07k E2a: Comparar por el servicio (Postgres real)", () => {
  let c: Client;
  let e: Escenario;

  beforeEach(async () => {
    c = await abrirConTransaccion();
    conexion.c = c;
    vaciarCacheComparar();
    e = await sembrarProyeccion(c, NS);
    await c.query("update public.proyecciones set es_viva = true where id = $1", [e.proy]);
    // Las mismas 9 000 filas en las dos (B = la viva, A = la otra), con 12 meses que suman el vigente; en la viva, una de cada 100 con +12 u en diciembre.
    for (const [proy, cambia] of [
      [e.proy, true],
      [e.proyB, false],
    ] as const) {
      await c.query(
        `with f as (
           insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico)
           select $1, (select gml_id from public.proyeccion_filas where proyeccion_id = $3 limit 1), (select agrupacion_marca_id from public.proyeccion_filas where proyeccion_id = $3 limit 1),
                  'IT${NS}-X' || i, 'GML', '{}'::jsonb
             from generate_series(1, $2::int) as i
           returning id, clave)
         insert into public.proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, meses)
         select f.id, a.anio, 'mismas', 0, 1200 + case when $4 and split_part(f.clave, '-X', 2)::int % 100 = 0 then 12 else 0 end, 'avance',
                array[100,100,100,100,100,100,100,100,100,100,100, 100 + case when $4 and split_part(f.clave, '-X', 2)::int % 100 = 0 then 12 else 0 end]
           from f cross join (values (2026), (2027)) as a(anio)`,
        [proy, FILAS, e.proy, cambia]
      );
    }
    await c.query("analyze public.proyeccion_filas; analyze public.proyeccion_fila_anios");
  });

  afterEach(async () => {
    conexion.c = null;
    await cerrarConRollback(c);
  });

  it("suma lo guardado de las 9 000 filas (más de 1 000) y ve el Δ de las que cambiaron; MEDICIÓN en frío y en caliente", async () => {
    const q = { a: e.proyB, b: e.proy, nivel: "total" as const, solo_cambios: false };
    const r = await compararProyecciones(db(), q);
    expect(r.respuesta).toBeNull();
    const cambiadas = FILAS / 100;
    // Las 4 filas del escenario solo están en la viva (2026: 1 000 cada una).
    expect(r.data!.totales).toMatchObject({ total_a: FILAS * 1200, total_b: FILAS * 1200 + cambiadas * 12 + 4 * 1000, delta_u: cambiadas * 12 + 4 * 1000 });
    const soloCambios = await compararProyecciones(db(), { ...q, nivel: "gml", solo_cambios: true });
    expect(soloCambios.data!.filas).toHaveLength(1);

    const frio = await medir(5, async () => {
      vaciarCacheComparar();
      await compararProyecciones(db(), q);
    });
    const caliente = await medir(7, () => compararProyecciones(db(), { ...q, nivel: "gml" }));
    console.info(`[medición E2a] Comparar ${FILAS} filas × 2 años por lado · en frío (lee las dos): mediana ${frio.mediana} ms (máx ${frio.max}) · en caliente (caché del agregado): mediana ${caliente.mediana} ms (máx ${caliente.max})`);
    expect(frio.mediana).toBeLessThan(10_000);
  });
});
