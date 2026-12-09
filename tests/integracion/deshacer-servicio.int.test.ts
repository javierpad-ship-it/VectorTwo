import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HAY_BASE, abrirConTransaccion, cerrarConRollback, escalar, filas, sembrarBase, uid, type Base } from "./ayudas";
import { conexion } from "./cliente-pg";

/**
 * 07k E2b (tarea B2) por el SERVICIO contra el Postgres real con la 0057: `deshacerEvento` lee con el cliente con forma de Supabase (`cliente-pg.ts`),
 * planifica con `deshacer-reglas.ts` y escribe con la `deshacer_evento_proyeccion` DE VERDAD (no un espejo): comprueba que el payload que arma el
 * servidor cumple el contrato de la función (lista fija de `set`, `decision` si y solo si `restaura`, toda la tienda en el payload, `finales` que la
 * función vuelve a sumar —DE009—, Σ meses —DE007—) y que los triggers de la 0055 dejan los cambios del deshacer con su evento (lo que permite rehacer).
 * El catálogo y la matriz de crecimientos de M7 se fijan a lo mínimo. Todo en la transacción de la prueba, que se revierte. Cifras inventadas.
 */

vi.mock("@/lib/supabase/admin", async () => {
  const m = await import("./cliente-pg");
  return { supabaseAdmin: () => m.clienteSupabasePg() };
});
vi.mock("@/lib/proyeccion/contexto", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/proyeccion/contexto")>();
  return {
    ...real,
    cargarCatalogo: async () => ({
      data: { catalogo: { nodos: new Map(), agrupacionesMarca: new Map(), ordenAgrupacionesMarca: new Map(), agrupacionesEstacionalidad: new Map() }, equivalencias: [], nodosDb: [], generos: [] },
      respuesta: null,
    }),
  };
});
vi.mock("@/lib/proyeccion/servicio-base", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/proyeccion/servicio-base")>();
  return { ...real, cargarMatriz: async (_d: unknown, p: Parameters<typeof real.fotoDe>[0]) => real.listo(real.fotoDe(p, [], [])) };
});

/** `refrescarResumen` (los conteos del resumen, un `update` de `proyecciones` que no es del deshacer) se cuenta: el deshacer no escribe nada directo. */
const refrescos: string[] = [];
vi.mock("@/lib/proyeccion/servicio-edicion", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/proyeccion/servicio-edicion")>();
  return { ...real, refrescarResumen: async (_d: unknown, p: { id: string }) => void refrescos.push(p.id) };
});

const { deshacerEvento } = await import("@/lib/proyeccion/servicio-deshacer");
const { clienteSupabasePg } = await import("./cliente-pg");

type Db = Parameters<typeof deshacerEvento>[0];
const db = (): Db => clienteSupabasePg() as unknown as Db;
const NS = 9771;
const Y = 2026;
const reparto = (t: number) => Array.from({ length: 12 }, (_, i) => Math.floor(t / 12) + (i < t % 12 ? 1 : 0));

type Reg = { id: string; anio: number; decidido: number | null; origen: string | null; propuesto: number | null; nota: string | null; suma: number };

describe.skipIf(!HAY_BASE)("07k E2b: deshacerEvento por el servicio con la función SQL real", () => {
  let c: Client;
  let b: Base;
  let proy = "";
  let ag = "";
  const actor = () => ({ id: b.planner, nombre: "IT Planner", rol: "planner" });

  async function registrosDe(filaId: string): Promise<Reg[]> {
    const rs = await filas<{ id: string; anio: number; decidido: string | null; origen: string | null; propuesto: string | null; nota: string | null; suma: string }>(
      c,
      "select id, anio, decidido, origen, propuesto, nota, (select coalesce(sum(x), 0) from unnest(meses) x) as suma from public.proyeccion_fila_anios where fila_id = $1 order by anio",
      [filaId]
    );
    return rs.map((r) => ({ ...r, decidido: r.decidido === null ? null : Number(r.decidido), propuesto: r.propuesto === null ? null : Number(r.propuesto), suma: Number(r.suma) }));
  }
  const evento = (tipo: string, resumen: object = {}) =>
    escalar<string>(c, "insert into public.proyeccion_eventos (proyeccion_id, tipo, resumen, perfil_id, usuario_nombre, rol) values ($1, $2, $3::jsonb, $4, 'IT Planner', 'planner') returning id::text", [
      proy,
      tipo,
      JSON.stringify(resumen),
      b.planner,
    ]);

  beforeEach(async () => {
    refrescos.length = 0;
    c = await abrirConTransaccion();
    conexion.c = c;
    b = await sembrarBase(c, NS);
    ag = await escalar<string>(c, "insert into public.agrupaciones_marca (codigo, nombre) values ($1, $2) returning id", [`AG${NS}`, `AGRUPACION ${NS}`]);
    proy = await escalar<string>(
      c,
      "insert into public.proyecciones (anio_en_curso, nombre, hasta_periodo, parametros, resumen, calculado_at) values ($1, $2, date '2026-09-01', '{}'::jsonb, '{}'::jsonb, timestamptz '2026-11-01 09:00:00.654321+00') returning id",
      [Y, `IT PROY ${NS}`]
    );
    await c.query("update public.proyecciones set es_viva = true where id = $1", [proy]);
  });
  afterEach(async () => {
    conexion.c = null;
    await cerrarConRollback(c);
  });

  it("fila base: simular, deshacer (la función acepta el payload; Σ meses = vigente) y rehacer con los cambios que dejó el trigger", async () => {
    const fila = await escalar<string>(
      c,
      "insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico, curva, curva_origen) values ($1, $2, $3, $4, 'GML', '{}'::jsonb, $5::jsonb, '[]'::jsonb) returning id",
      [proy, b.gml, ag, `|${b.gml}||${ag}`, JSON.stringify(Array.from({ length: 12 }, () => 1))]
    );
    await c.query("insert into public.proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, meses) values ($1, 2026, 'mismas', 600, 1200, 'avance', $2)", [fila, reparto(1200)]);
    await c.query("insert into public.proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, meses) values ($1, 2027, 'mismas', 0, 1300, 'avance', $2)", [fila, reparto(1300)]);
    const [, r27] = await registrosDe(fila);

    // La decisión como la escribe `decidirFila`: evento antes, registro con su `evento_id` (el trigger deja el cambio).
    const ev = await evento("decision", { clave: `|${b.gml}||${ag}`, anio: 2027, decidido_antes: null, decidido_despues: 1500 });
    await c.query(
      "update public.proyeccion_fila_anios set decidido = 1500, origen = 'manual', propuesta_al_decidir = 1300, nota = 'a mano', decidido_at = now(), decidido_por_id = $2, decidido_por_nombre = 'IT Planner', meses = $3, evento_id = $4 where id = $1",
      [r27.id, b.planner, reparto(1500), ev]
    );
    expect(Number(await escalar(c, "select count(*) from public.proyeccion_cambios where evento_id = $1", [ev]))).toBe(1);

    const sim = await deshacerEvento(db(), ev, { simular: true }, actor());
    expect(sim.respuesta).toBeNull();
    if (!sim.data || sim.data.status !== 200) throw new Error("se esperaba la vista previa");
    expect(sim.data.cuerpo.restaurables).toHaveLength(1);
    expect(sim.data.cuerpo.restaurables[0].registros[0].vuelve_a).toMatchObject({ decidido: null, origen: null, vigente: 1300 });

    const w = await deshacerEvento(db(), ev, { simular: false, huella: sim.data.cuerpo.huella, nota: "prueba" }, actor());
    if (w.respuesta) throw new Error(`deshacer falló: ${w.respuesta.status} ${await w.respuesta.text()}`);
    if (!w.data || w.data.status !== 201) throw new Error("se esperaba 201");
    expect(w.data.cuerpo.repetida).toBe(false);
    expect(refrescos).toEqual([proy]);
    const tras = (await registrosDe(fila))[1];
    expect(tras).toMatchObject({ decidido: null, origen: null, nota: null, propuesto: 1300, suma: 1300 });
    const des = w.data.cuerpo.evento.id;
    expect(await escalar(c, "select deshace_evento_id::text from public.proyeccion_eventos where id = $1", [des])).toBe(ev);
    expect(Number(await escalar(c, "select count(*) from public.proyeccion_cambios where evento_id = $1", [des]))).toBe(1);
    expect(w.data.cuerpo.deshecho).toMatchObject({ id: ev, deshecho_por: { id: des } });

    // Reintento con la misma huella: repetida (la ruta lo detecta antes de planificar).
    const otra = await deshacerEvento(db(), ev, { simular: false, huella: sim.data.cuerpo.huella }, actor());
    expect(otra.data).toMatchObject({ status: 201, cuerpo: { repetida: true, evento: { id: des } } });
    expect(refrescos).toHaveLength(1);

    // Rehacer: deshacer el deshacer vuelve la decisión.
    const sim2 = await deshacerEvento(db(), des, { simular: true }, actor());
    if (!sim2.data || sim2.data.status !== 200) throw new Error(`se esperaba la vista previa del rehacer: ${sim2.respuesta ? await sim2.respuesta.text() : ""}`);
    expect(sim2.data.cuerpo.es_rehacer).toBe(true);
    const w2 = await deshacerEvento(db(), des, { simular: false, huella: sim2.data.cuerpo.huella }, actor());
    if (w2.respuesta) throw new Error(`rehacer falló: ${w2.respuesta.status} ${await w2.respuesta.text()}`);
    expect((await registrosDe(fila))[1]).toMatchObject({ decidido: 1500, origen: "manual", nota: "a mano", suma: 1500 });
  });

  /** Una tienda nueva en 2027 (total sin decidir, propuesta 1 000) con dos filas de 600 y 400. */
  async function tiendaConFilas(): Promise<{ tienda: string; filasT: string[] }> {
    const tienda = uid(NS, 500);
    await c.query("insert into public.tiendas (id, codigo, nombre, tipo, fecha_apertura) values ($1, $2, $3, 'Tienda', date '2027-03-15')", [tienda, `IT${NS}T1`, `TIENDA IT ${NS}`]);
    await c.query(
      "insert into public.proyeccion_tiendas (proyeccion_id, tienda_id, anio, bloque, subbloque, fecha_usada, vendido, propuesto, metodo) values ($1, $2, 2027, 'nuevas', 'aperturas', date '2027-03-15', 0, 1000, 'apertura')",
      [proy, tienda]
    );
    const filasT: string[] = [];
    for (const [k, propuesto] of [
      [1, 600],
      [2, 400],
    ] as const) {
      const ag2 = k === 1 ? ag : await escalar<string>(c, "insert into public.agrupaciones_marca (codigo, nombre) values ($1, $2) returning id", [`AG${NS}B`, `AGRUPACION ${NS} B`]);
      const f = await escalar<string>(
        c,
        "insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, tienda_id, clave, nivel_proyectado, historico, curva, curva_origen) values ($1, $2, $3, $4, $5, 'GML', '{}'::jsonb, $6::jsonb, '[]'::jsonb) returning id",
        [proy, b.gml, ag2, tienda, `${tienda}|${b.gml}||${ag2}`, JSON.stringify(Array.from({ length: 12 }, () => 1))]
      );
      await c.query("insert into public.proyeccion_fila_anios (fila_id, anio, bloque, subbloque, vendido, propuesto, metodo, meses) values ($1, 2027, 'nuevas', 'aperturas', 0, $2, 'apertura', $3)", [f, propuesto, reparto(propuesto)]);
      filasT.push(f);
    }
    return { tienda, filasT };
  }

  it("tienda (reescalar): el total vuelve y las filas escaladas se reescalan; la función vuelve a sumar la tienda (finales, DE009)", async () => {
    const { tienda, filasT } = await tiendaConFilas();
    const antes = await Promise.all(filasT.map(registrosDe));

    // `decidirTienda` 1 500: el total con su evento y las filas escaladas (×1,5) con el mismo evento (el trigger solo registra el total).
    const ev = await evento("decision_tienda", { tienda_id: tienda, anio: 2027, decidido_antes: null, decidido_despues: 1500, rampa: false });
    await c.query(
      "update public.proyeccion_tiendas set decidido = 1500, origen = 'manual', propuesta_al_decidir = 1000, decidido_at = now(), decidido_por_id = $2, decidido_por_nombre = 'IT Planner', evento_id = $3 where proyeccion_id = $1 and tienda_id = $4",
      [proy, b.planner, ev, tienda]
    );
    for (const [i, f] of filasT.entries()) {
      const v = i === 0 ? 900 : 600;
      await c.query("update public.proyeccion_fila_anios set decidido = $2, origen = 'escalada', propuesta_al_decidir = propuesto, decidido_at = now(), meses = $3, evento_id = $4 where fila_id = $1", [f, v, reparto(v), ev]);
    }

    const sim = await deshacerEvento(db(), ev, { simular: true }, actor());
    if (!sim.data || sim.data.status !== 200) throw new Error(`se esperaba la vista previa: ${sim.respuesta ? await sim.respuesta.text() : ""}`);
    expect(sim.data.cuerpo.restaurables[0]).toMatchObject({ forma: "reescalar", tienda_id: tienda, anio: 2027 });
    const w = await deshacerEvento(db(), ev, { simular: false, huella: sim.data.cuerpo.huella }, actor());
    if (w.respuesta) throw new Error(`deshacer falló: ${w.respuesta.status} ${await w.respuesta.text()}`);
    const total = await filas<{ decidido: string | null; origen: string | null }>(c, "select decidido, origen from public.proyeccion_tiendas where proyeccion_id = $1 and tienda_id = $2", [proy, tienda]);
    expect(total[0]).toEqual({ decidido: null, origen: null });
    const despues = await Promise.all(filasT.map(registrosDe));
    for (const [i, regs] of despues.entries()) expect(regs[0]).toMatchObject({ decidido: antes[i][0].decidido, origen: antes[i][0].origen, suma: antes[i][0].propuesto });
  });

  it("tienda (mover): deshacer una fila fijada que movió el total devuelve fila y total; la otra fila no se toca (D3 y finales en la función)", async () => {
    const { tienda, filasT } = await tiendaConFilas();
    // Antes: total 1 500 decidido y las dos filas escaladas (900 y 600), sin evento propio (el estado de partida).
    await c.query(
      "update public.proyeccion_tiendas set decidido = 1500, origen = 'manual', propuesta_al_decidir = 1000, decidido_at = now(), decidido_por_id = $2, decidido_por_nombre = 'IT Planner' where proyeccion_id = $1 and tienda_id = $3",
      [proy, b.planner, tienda]
    );
    for (const [i, f] of filasT.entries()) {
      const v = i === 0 ? 900 : 600;
      await c.query("update public.proyeccion_fila_anios set decidido = $2, origen = 'escalada', propuesta_al_decidir = propuesto, decidido_at = now(), meses = $3 where fila_id = $1", [f, v, reparto(v)]);
    }
    const otraAntes = await registrosDe(filasT[1]);
    // `decidirFila` en la fila 1: la fija en 1 000 y el total pasa a 1 600 («solo se mueve lo modificado»).
    const ev = await evento("decision", { clave: "x", anio: 2027, decidido_antes: 900, decidido_despues: 1000 });
    await c.query(
      "update public.proyeccion_fila_anios set decidido = 1000, origen = 'manual', decidido_por_id = $2, decidido_por_nombre = 'IT Planner', meses = $3, evento_id = $4 where fila_id = $1",
      [filasT[0], b.planner, reparto(1000), ev]
    );
    await c.query("update public.proyeccion_tiendas set decidido = 1600, nota = 'ajustado desde la línea', evento_id = $2 where proyeccion_id = $1 and tienda_id = $3", [proy, ev, tienda]);

    const sim = await deshacerEvento(db(), ev, { simular: true }, actor());
    if (!sim.data || sim.data.status !== 200) throw new Error(`se esperaba la vista previa: ${sim.respuesta ? await sim.respuesta.text() : ""}`);
    expect(sim.data.cuerpo.restaurables[0]).toMatchObject({ forma: "mover", reescala_filas: 0 });
    const w = await deshacerEvento(db(), ev, { simular: false, huella: sim.data.cuerpo.huella }, actor());
    if (w.respuesta) throw new Error(`deshacer falló: ${w.respuesta.status} ${await w.respuesta.text()}`);
    const total = await filas<{ decidido: string | null; origen: string | null; nota: string | null }>(c, "select decidido, origen, nota from public.proyeccion_tiendas where proyeccion_id = $1 and tienda_id = $2", [proy, tienda]);
    expect(total[0]).toEqual({ decidido: 1500, origen: "manual", nota: null });
    expect((await registrosDe(filasT[0]))[0]).toMatchObject({ decidido: 900, origen: "escalada", suma: 900 });
    expect(await registrosDe(filasT[1])).toEqual(otraAntes);
  });
});
