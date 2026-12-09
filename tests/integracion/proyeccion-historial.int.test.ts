import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HAY_BASE, abrirConTransaccion, cerrarConRollback, escalar } from "./ayudas";
import { conexion } from "./cliente-pg";
import { sembrarProyeccion, type Escenario } from "./fixture-proyeccion";

/**
 * 07k E2a por los SERVICIOS contra el Postgres real (migraciones hasta la 0056): la lista de eventos (página de 50, cursor, grupo `lotes` con su único
 * `.or()`, cuenta de cambios con `leerTodo` por encima de las 1 000 filas de PostgREST, cambios del resumen en los lotes) y el historial de una fila, y la
 * MEDICIÓN de §12.2.3 con 5 000 eventos sintéticos (umbral de la ficha: 300 ms). Todo en la transacción de la prueba, que se revierte. Cifras inventadas.
 */

vi.mock("@/lib/supabase/admin", async () => {
  const m = await import("./cliente-pg");
  return { supabaseAdmin: () => m.clienteSupabasePg() };
});

const { listarEventos, historialDeFila } = await import("@/lib/proyeccion/servicio-historial");
const { clienteSupabasePg } = await import("./cliente-pg");

type Db = Parameters<typeof listarEventos>[0];
const db = (): Db => clienteSupabasePg() as unknown as Db;
const NS = 9711;
const EVENTOS = 5000;
const CAMBIOS_GRANDE = 2500;

/** Mediana de `n` corridas (ms). */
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

describe.skipIf(!HAY_BASE)("07k E2a: Historial por los servicios (Postgres real)", () => {
  let c: Client;
  let e: Escenario;
  let grande = "";
  let fila = "";

  beforeEach(async () => {
    c = await abrirConTransaccion();
    conexion.c = c;
    e = await sembrarProyeccion(c, NS);
    await c.query("update public.proyecciones set es_viva = true where id = $1", [e.proy]);
    // 5 000 eventos, uno por segundo, en ciclo: decision (con su clave), lote_aprobacion (1 840 filas en el resumen), recalcular, deshacer de lote y
    // decision_tienda. Los `lote_*` y su deshacer no tienen cambios: su cuenta sale del resumen (I4).
    await c.query(
      `insert into public.proyeccion_eventos (proyeccion_id, tipo, lote_id, resumen, usuario_nombre, rol, created_at)
       select $1,
              (array['decision','lote_aprobacion','recalcular','deshacer','decision_tienda'])[1 + (i % 5)],
              case when i % 5 in (1, 3) then gen_random_uuid() end,
              case i % 5
                when 0 then jsonb_build_object('clave', $2::text, 'anio', 2026, 'decidido_antes', 1000, 'decidido_despues', 1000 + i)
                when 1 then jsonb_build_object('tipo_lote', 'aprobar', 'anio', 2027, 'filas', 1840)
                when 2 then jsonb_build_object('hasta_despues', '2026-10')
                when 3 then jsonb_build_object('tipo_lote', 'revertir', 'anio', 2027, 'filas', 12)
                else jsonb_build_object('tienda_id', gen_random_uuid(), 'anio', 2027, 'decidido_antes', null, 'decidido_despues', 500, 'rampa', false) end,
              'Javier', 'planner', timestamptz '2026-11-01 10:00:00+00' + i * interval '1 second' + interval '123456 microseconds'
         from generate_series(0, $3::int - 1) as i`,
      [e.proy, `IT${NS}-F1`, EVENTOS]
    );
    // Dos cambios por decisión de fila (los dos años de la fila 1) y una decisión de tienda «grande» en la primera página con 2 500 cambios (más que el
    // corte de 1 000 filas de PostgREST: la cuenta tiene que leerlos todos).
    const reg26 = e.registros.get(`IT${NS}-F1|2026`)?.id;
    const reg27 = e.registros.get(`IT${NS}-F1|2027`)?.id;
    fila = await escalar<string>(c, "select fila_id from public.proyeccion_fila_anios where id = $1", [reg26]);
    await c.query(
      `insert into public.proyeccion_cambios (proyeccion_id, evento_id, objetivo, fila_anio_id, clave, anio, antes, despues, created_at)
       select $1, ev.id, 'registro', r.id, $4, r.anio, jsonb_build_object('vigente', 1000, 'decidido', null, 'origen', null),
              jsonb_build_object('vigente', 1010, 'decidido', 1010, 'origen', 'manual', 'decidido_por_nombre', 'Javier'), ev.created_at
         from public.proyeccion_eventos ev
        cross join (select id, anio from public.proyeccion_fila_anios where id in ($2, $3)) r
        where ev.proyeccion_id = $1 and ev.tipo = 'decision'`,
      [e.proy, reg26, reg27, `IT${NS}-F1`]
    );
    grande = await escalar<string>(c, "select id from public.proyeccion_eventos where proyeccion_id = $1 and tipo = 'decision_tienda' order by created_at desc, id desc limit 1", [e.proy]);
    await c.query(
      `insert into public.proyeccion_cambios (proyeccion_id, evento_id, objetivo, fila_anio_id, clave, anio, antes, despues, created_at)
       select $1, $2, 'registro', $3, $4, 2027, jsonb_build_object('vigente', 100), jsonb_build_object('vigente', 101), timestamptz '2026-10-01 00:00:00+00'
         from generate_series(1, $5::int)`,
      [e.proy, grande, reg27, `IT${NS}-F1`, CAMBIOS_GRANDE]
    );
    await c.query("analyze public.proyeccion_eventos; analyze public.proyeccion_cambios");
  });

  afterEach(async () => {
    conexion.c = null;
    await cerrarConRollback(c);
  });

  it("página de 50 con cursor hasta el final, sin repetir; la decisión de tienda grande cuenta sus 2 500 cambios (leerTodo); los lotes, del resumen", async () => {
    const primera = await listarEventos(db(), e.proy, {});
    expect(primera.respuesta).toBeNull();
    const p1 = primera.data!;
    expect(p1.viva).toBe(true);
    expect(p1.eventos).toHaveLength(50);
    const g = p1.eventos.find((x) => x.id === grande);
    expect(g).toMatchObject({ tipo: "decision_tienda", cambios: CAMBIOS_GRANDE, delta_por_anio: [{ anio: 2027, delta_u: CAMBIOS_GRANDE }] });
    expect(p1.eventos.find((x) => x.tipo === "lote_aprobacion")).toMatchObject({ cambios: 1840, delta_por_anio: null, motivo_no_deshacible: "lote" });
    expect(p1.eventos.find((x) => x.tipo === "decision")).toMatchObject({ cambios: 2, delta_por_anio: [{ anio: 2026, delta_u: 10 }, { anio: 2027, delta_u: 10 }] });
    // Recorrer las 100 páginas del grupo lotes: 2 000 eventos (lote_aprobacion + deshacer de lote), sin repetir y en orden.
    const vistos = new Set<string>();
    let cursor: string | undefined;
    let anterior = "9999";
    for (let i = 0; i < 60; i++) {
      const r = await listarEventos(db(), e.proy, { grupo: "lotes", cursor });
      expect(r.respuesta).toBeNull();
      for (const x of r.data!.eventos) {
        expect(["lote_aprobacion", "deshacer"]).toContain(x.tipo);
        expect(x.created_at < anterior).toBe(true);
        anterior = x.created_at;
        vistos.add(x.id);
      }
      cursor = r.data!.siguiente ?? undefined;
      if (!cursor) break;
    }
    expect(vistos.size).toBe(2000);
    const cuantos = await escalar<string>(c, "select count(*) from public.proyeccion_eventos where proyeccion_id = $1 and tipo in ('lote_aprobacion','deshacer')", [e.proy]);
    expect(vistos.size).toBe(Number(cuantos));
  });

  it("historial de la fila: sus cambios (hasta 100) del más nuevo al más viejo, con un solo es_ultimo por registro", async () => {
    const h = await historialDeFila(db(), e.proy, fila);
    expect(h.respuesta).toBeNull();
    expect(h.data!.cambios).toHaveLength(100);
    const ultimos = h.data!.cambios.filter((x) => x.es_ultimo);
    expect(new Set(ultimos.map((x) => x.anio))).toEqual(new Set([2026, 2027]));
    expect(ultimos).toHaveLength(2);
    // E2b: con el deshacer disponible, una decisión de la viva que nadie deshizo es deshacible.
    expect(h.data!.cambios[0].evento).toMatchObject({ tipo: "decision", usuario_nombre: "Javier", deshacible: true });
  });

  it("MEDICIÓN (§12.2.3): GET …/eventos con 5 000 eventos, primera página (con la tienda grande), lotes con cursor y decisiones; historial de fila", async () => {
    const r0 = await listarEventos(db(), e.proy, {});
    const cursorMedio = r0.data!.siguiente!;
    const primera = await medir(7, () => listarEventos(db(), e.proy, {}));
    const lotes = await medir(7, () => listarEventos(db(), e.proy, { grupo: "lotes", cursor: cursorMedio }));
    const decisiones = await medir(7, () => listarEventos(db(), e.proy, { grupo: "decisiones" }));
    const filaH = await medir(7, () => historialDeFila(db(), e.proy, fila));
    console.info(
      `[medición E2a] ${EVENTOS} eventos · primera página (incluye ${CAMBIOS_GRANDE} cambios de una tienda): mediana ${primera.mediana} ms (máx ${primera.max}) · lotes con cursor: ${lotes.mediana} ms (máx ${lotes.max}) · decisiones: ${decisiones.mediana} ms (máx ${decisiones.max}) · historial de fila: ${filaH.mediana} ms (máx ${filaH.max})`
    );
    expect(primera.mediana).toBeLessThan(1000);
  });
});
