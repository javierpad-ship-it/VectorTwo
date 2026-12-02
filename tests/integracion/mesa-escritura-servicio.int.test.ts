import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HAY_BASE, abrirConTransaccion, cerrarConRollback, contar, escalar, filas, rpc, sembrarBase, type Base } from "./ayudas";
import { conexion } from "./cliente-pg";
import { iso } from "./fixture-proyeccion";

/**
 * 07j E2 por los SERVICIOS (no solo la función SQL): `simularEscritura` → `escribirTanda` → re-simular → `adoptarLaminas` → `deshacerLote`, contra el
 * Postgres real de las pruebas de integración (con `aplicar_decision_mesa` de 0046). `supabaseAdmin()` se cambia por un cliente con su misma forma
 * que corre como `service_role` dentro de la transacción de la prueba (`cliente-pg.ts`); `leerCtx` (meses publicados, tiendas y maestros de la mesa),
 * el catálogo y la matriz de crecimientos de M7 se fijan a lo mínimo (una tienda `T1`, crecimiento 0). Cifras inventadas.
 *
 * Caso F: L1 ([D7] con B2: cierre de Claudio, `Y+1` Vector2 sin cambios con un registro sin decidir y otro fijado), L2 (a mano en los dos años; una de
 * sus filas se desactiva antes de deshacer) y L3 (Vector2 en los dos años y sin cambios: adoptable).
 */

vi.mock("@/lib/supabase/admin", async () => {
  const m = await import("./cliente-pg");
  return { supabaseAdmin: () => m.clienteSupabasePg() };
});

const NODOS: { id: string; mundo_id: string; activo: boolean }[] = [];

vi.mock("@/lib/mesa/servicio", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/mesa/servicio")>();
  return {
    ...real,
    leerCtx: async () => ({
      data: {
        maestros: { nodos: NODOS },
        tiendas: {
          bloquesEscritura: { anio: 2026, base_cierre: ["T1"], nuevas_cierre: [], base_siguiente: ["T1"], aperturas_siguiente: [] },
          tiendasPorAnio: { cierre: ["T1"], siguiente: ["T1"], aperturas: [] },
        },
      },
      respuesta: null,
    }),
  };
});

/**
 * Recheck de QA (H1): `crearProyeccion({ copiar_de })` corre DE VERDAD (insertar la proyección, tomar el candado, leer las decisiones del origen
 * con `aPrevias`/`trazasIaDe`/`autoresDecisionDe`, `guardarCalculo` con `copiando`, la foto de crecimientos y el resumen). Solo se fijan lo que no
 * cabe en esta base mínima: el contexto del cálculo (meses publicados, una tienda de mismas tiendas, sin nodos: no se lee venta) y el motor
 * (`calcularProyeccion` devuelve las filas del origen tal como las devolvería con sus decisiones previas). Fuera de esa prueba, todo es lo real.
 */
const COPIA: { ctx: import("@/lib/proyeccion/contexto").ContextoCalculo | null; salida: unknown } = { ctx: null, salida: null };

vi.mock("@/lib/proyeccion/contexto", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/proyeccion/contexto")>();
  return {
    ...real,
    cargarCatalogo: async () => ({
      data: { catalogo: { nodos: new Map(), agrupacionesMarca: new Map(), ordenAgrupacionesMarca: new Map(), agrupacionesEstacionalidad: new Map() }, equivalencias: [], nodosDb: [], generos: [] },
      respuesta: null,
    }),
    cargarContextoCalculo: async (...a: Parameters<typeof real.cargarContextoCalculo>) => (COPIA.ctx ? { data: COPIA.ctx, respuesta: null } : real.cargarContextoCalculo(...a)),
    leerVentaTiendaMeses: async (...a: Parameters<typeof real.leerVentaTiendaMeses>) => (COPIA.ctx ? { data: [], respuesta: null } : real.leerVentaTiendaMeses(...a)),
  };
});

vi.mock("@/lib/proyeccion/calculo", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/proyeccion/calculo")>();
  return {
    ...real,
    calcularProyeccion: (...a: Parameters<typeof real.calcularProyeccion>) => (COPIA.salida ? (COPIA.salida as ReturnType<typeof real.calcularProyeccion>) : real.calcularProyeccion(...a)),
  };
});

vi.mock("@/lib/proyeccion/servicio-base", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/proyeccion/servicio-base")>();
  return { ...real, cargarMatriz: async (_d: unknown, p: Parameters<typeof real.fotoDe>[0]) => real.listo(real.fotoDe(p, [], [])) };
});

const { simularEscritura, adoptarLaminas } = await import("@/lib/mesa/servicio-simular");
const { escribirTanda, deshacerLote, idDeshacerTanda } = await import("@/lib/mesa/servicio-escribir");
const { leerPendientesEscritura } = await import("@/lib/mesa/servicio-pendientes");
const { db } = await import("@/lib/mesa/servicio");
const { leerDecisionesLote } = await import("@/lib/proyeccion/servicio-lectura");
const { leerFilasConAnios } = await import("@/lib/proyeccion/consultas");
const { esDecisionMesa } = await import("@/lib/proyeccion/persistencia");
const { traducirCodigoMesa } = await import("@/lib/mesa/escritura");
const { notaParaEditar, notaTrasEdicionManual } = await import("@/lib/proyeccion/nota-mesa");
const { crearProyeccion } = await import("@/lib/proyeccion/servicio");
const { aFilaModelo, aTiendaModelo } = await import("@/lib/proyeccion/persistencia");
const { leerTiendasProyeccion } = await import("@/lib/proyeccion/consultas");

type Reg = {
  id: string;
  clave: string;
  anio: number;
  fila_activa: boolean;
  propuesto: number | null;
  decidido: number | null;
  origen: string | null;
  nota: string | null;
  decision_lote_id: string | null;
  decidido_por_id: string | null;
  upd: string;
};

const Y = 2026;
const NS = 47;

type Tanda = { laminas: string[]; unidades?: { lamina_id: string; gml_id: string; huella?: string }[] };
/** La primera tanda de la vista previa (la prueba falla si no hay). */
const primera = <T extends Tanda>(ts: readonly T[]): T => {
  const t = ts[0];
  if (!t) throw new Error("la vista previa no trae tandas");
  return t;
};
/** Lo que la pantalla manda de una tanda: sus GML y la huella de cada unidad. */
const deTanda = (t: Tanda) => ({
  gml_ids: [...new Set((t.unidades ?? []).map((u) => u.gml_id))],
  huellas: (t.unidades ?? []).map((u) => ({ lamina_id: u.lamina_id, gml_id: u.gml_id, huella: u.huella ?? "" })),
});
const L1 = "it47-l1";
const L2 = "it47-l2";
const L3 = "it47-l3";

describe.skipIf(!HAY_BASE)("escritura de la mesa por los servicios · caso F (Postgres real)", () => {
  let c: Client;
  let b: Base;
  let proy: string;
  const gml: Record<"g1" | "g2" | "g3", string> = { g1: "", g2: "", g3: "" };
  const clave: Record<"a" | "b" | "c" | "d" | "e", string> = { a: "", b: "", c: "", d: "", e: "" };
  const decision: Record<string, string> = {};
  const actor = () => ({ id: b.planner, nombre: "IT Planner", rol: "planner" as const });

  async function registros(): Promise<Reg[]> {
    const rs = await filas<Omit<Reg, "propuesto" | "decidido"> & { propuesto: string | null; decidido: string | null }>(
      c,
      `select a.id, f.clave, a.anio, f.activo as fila_activa, a.propuesto, a.decidido, a.origen, a.nota, a.decision_lote_id, a.decidido_por_id, ${iso("a.updated_at")} as upd
         from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id where f.proyeccion_id = $1 order by f.clave, a.anio`,
      [proy]
    );
    return rs.map((r) => ({ ...r, propuesto: r.propuesto === null ? null : Number(r.propuesto), decidido: r.decidido === null ? null : Number(r.decidido) }));
  }
  const vigente = (r: Reg): number => r.decidido ?? r.propuesto ?? 0;
  const de = (rs: Reg[], k: keyof typeof clave, anio: number): Reg => {
    const r = rs.find((x) => x.clave === clave[k] && x.anio === anio);
    if (!r) throw new Error(`sin registro ${k}#${anio}`);
    return r;
  };

  /** Fila base con su `Y` (vendido hasta noviembre, el resto en diciembre) y su `Y+1` (bloque `mismas`, repartido en 12). */
  async function fila(g: string, ag: string, y: { vendido: number; propuesto: number }, y1: { propuesto: number; decidido?: number }): Promise<string> {
    const cl = `|${g}||${ag}`;
    const id = await escalar<string>(
      c,
      "insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico, curva, curva_origen) values ($1, $2, $3, $4, 'GML', '{}'::jsonb, $5::jsonb, '[]'::jsonb) returning id",
      [proy, g, ag, cl, JSON.stringify(Array.from({ length: 12 }, () => 1))]
    );
    const mesesY = Array.from({ length: 12 }, (_, i) => (i < 11 ? 0 : y.propuesto - y.vendido));
    mesesY[0] = y.vendido;
    const reparto = (t: number) => Array.from({ length: 12 }, (_, i) => Math.floor(t / 12) + (i < t % 12 ? 1 : 0));
    await c.query(
      `insert into public.proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, meses) values ($1, 2026, 'mismas', $2, $3, 'avance', $4)`,
      [id, y.vendido, y.propuesto, mesesY]
    );
    const v1 = y1.decidido ?? y1.propuesto;
    await c.query(
      `insert into public.proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, meses, decidido, origen, propuesta_al_decidir, decidido_at, decidido_por_id, decidido_por_nombre, nota)
       values ($1, 2027, 'mismas', 0, $2, 'avance', $3, $4, $5, $6, $7, $8, $9, $10)`,
      y1.decidido === undefined
        ? [id, y1.propuesto, reparto(v1), null, null, null, null, null, null, null]
        : [id, y1.propuesto, reparto(v1), y1.decidido, "manual", y1.propuesto, "2026-11-20T10:00:00.000Z", b.planner, "IT Planner", "fijada a mano antes de la mesa"]
    );
    return cl;
  }

  async function lamina(id: string, g: string, d_cierre: object, d_siguiente: object, gmlIds: string[] = [g]): Promise<void> {
    const gm = await filas<{ genero_id: string; mundo_id: string }>(c, "select genero_id, mundo_id from public.genero_mundo_linea where id = $1", [g]);
    await c.query("insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ($1, $2, $3, $4, 'mesa')", [id, gm[0].genero_id, gm[0].mundo_id, id.toUpperCase()]);
    await c.query("insert into public.lamina_gml (lamina_id, gml_id, rol) values ($1, $2, 'propio')", [id, g]);
    const corrida = await escalar<string>(
      c,
      "insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2026-11-01', '{}'::jsonb, 1, 'motor', '{}'::jsonb, 'c', 'm', $1, '{}'::jsonb) returning id",
      [`it47-${id}`]
    );
    const foto = {
      vector: { cierre: { T1: 1000 }, siguiente: { T1: 1000 } },
      pesos_gml: null,
      pesos_origen: null,
      mix_efectivo: {},
      mix_origen: "mesa",
      mix_normalizado: false,
      mix_por_gml: null,
      eqmix_efectivo: null,
      fuentes_vistas: { cierre: { claudio: null, vector2: null, luis: null }, siguiente: { claudio: null, vector2: null, luis: null }, aperturas: {} },
      k_prima: "2026-11",
      huella_corrida: "h",
    };
    decision[id] = await escalar<string>(
      c,
      `insert into public.decisiones_lamina (lamina_id, anio, version, tipo, origen, corrida_id, gml_ids, d_cierre, d_siguiente, foto, perfil_id, usuario_nombre, rol)
       values ($1, 2026, 1, 'aprobacion', 'mesa', $2, $3::uuid[], $4::jsonb, $5::jsonb, $6::jsonb, $7, 'IT Admin', 'admin') returning id`,
      [id, corrida, gmlIds, JSON.stringify(d_cierre), JSON.stringify(d_siguiente), JSON.stringify(foto), b.admin]
    );
    const nodo = await filas<{ mundo_id: string }>(c, "select mundo_id from public.genero_mundo_linea where id = $1", [g]);
    NODOS.push({ id: g, mundo_id: nodo[0].mundo_id, activo: true });
  }

  beforeEach(async () => {
    c = await abrirConTransaccion();
    await c.query("set time zone 'UTC'");
    conexion.c = c;
    NODOS.length = 0;
    b = await sembrarBase(c, NS);
    gml.g1 = b.gml;
    for (const [k, sufijo] of [["g2", "b"], ["g3", "c"]] as const) {
      await c.query("insert into public.lineas (codigo, nombre, temporada) values ($1, $2, 'Todo el año')", [`Lit${NS}${sufijo}`, `LINEA it${NS}${sufijo}`]);
      gml[k] = await escalar<string>(
        c,
        "insert into public.genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion) select g.genero_id, g.mundo_id, l.id, 'GML' from public.genero_mundo_linea g, public.lineas l where g.id = $1 and l.codigo = $2 returning id",
        [b.gml, `Lit${NS}${sufijo}`]
      );
    }
    const ag1 = await escalar<string>(c, "insert into public.agrupaciones_marca (codigo, nombre) values ($1, $2) returning id", [`AG${NS}A`, `AGRUPACION ${NS} A`]);
    const ag2 = await escalar<string>(c, "insert into public.agrupaciones_marca (codigo, nombre) values ($1, $2) returning id", [`AG${NS}B`, `AGRUPACION ${NS} B`]);
    proy = await escalar<string>(
      c,
      "insert into public.proyecciones (anio_en_curso, nombre, hasta_periodo, parametros, calculado_at) values (2026, 'IT MESA 47', date '2026-11-01', '{}'::jsonb, timestamptz '2026-12-01 09:00:00.474747+00') returning id"
    );
    // Crecimiento 0 y curva plana: el `propuesto` de `Y+1` que rehace B2 es el vigente de `Y` (así lo restaurado por «Deshacer» es lo sembrado).
    // L1 · G1: Y de Claudio (1 200) y Y+1 de Vector2 sin cambios (Σ = 650 + 400 = 1 050), A sin decidir y B fijada a mano.
    clave.a = await fila(gml.g1, ag1, { vendido: 500, propuesto: 650 }, { propuesto: 650 });
    clave.b = await fila(gml.g1, ag2, { vendido: 300, propuesto: 350 }, { propuesto: 350, decidido: 400 });
    // L2 · G2: a mano en los dos años (Y = 500, Y+1 = 600).
    clave.c = await fila(gml.g2, ag1, { vendido: 200, propuesto: 300 }, { propuesto: 300 });
    clave.d = await fila(gml.g2, ag2, { vendido: 100, propuesto: 150 }, { propuesto: 150 });
    // L3 · G3: Vector2 en los dos años, igual a lo de hoy (adoptable).
    clave.e = await fila(gml.g3, ag1, { vendido: 400, propuesto: 450 }, { propuesto: 450 });
    await lamina(L1, gml.g1, { fuente: "claudio", valor: 1200 }, { fuente: "vector2", tiendas: 1050, aperturas: 0, valor: 1050 });
    await lamina(L2, gml.g2, { fuente: "manual", valor: 500 }, { fuente: "manual", tiendas: 600, aperturas: 0, valor: 600 });
    await lamina(L3, gml.g3, { fuente: "vector2", valor: 450 }, { fuente: "vector2", tiendas: 450, aperturas: 0, valor: 450 });
  });
  afterEach(async () => {
    conexion.c = null;
    await cerrarConRollback(c);
  });

  const propias = (ls: { lamina_id: string }[]) => ls.filter((l) => [L1, L2, L3].includes(l.lamina_id));

  it("escribe (D7 con B2 fija el Y+1 sin decidir), re-simula con 0 filas distintas, adopta, y «Deshacer» devuelve todo con una fila desactivada", async () => {
    const antes = await registros();
    const pend0 = await leerPendientesEscritura(db(), proy);
    expect(pend0.respuesta).toBeNull();
    expect(propias(pend0.data?.laminas ?? []).map((l) => l.lamina_id)).toEqual([L1, L2, L3]);

    // ─── Simular ───
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: "pendientes", incluir_deriva: [] }, actor());
    expect(sim.respuesta).toBeNull();
    const plan = sim.data;
    if (!plan) throw new Error("sin plan");
    const porId = new Map(plan.laminas.map((l) => [l.lamina_id, l]));
    expect(porId.get(L1)?.clase).toBe("nueva");
    expect(porId.get(L2)?.clase).toBe("nueva");
    expect(porId.get(L3)?.clase).toBe("adoptable");
    const bloqueY1 = porId.get(L1)?.bloques.find((x) => x.clave === `${Y + 1}:base`);
    expect(bloqueY1).toMatchObject({ escribe: true, fija_vigente: true, antes: 1050, despues: 1050 });
    expect(plan.tandas).toHaveLength(1);
    const tanda = primera(plan.tandas);
    expect([...tanda.laminas].sort()).toEqual([L1, L2]);

    // ─── Escribir la tanda ───
    const loteId = randomUUID();
    const esc = await escribirTanda(
      {
        lote_id: loteId,
        confirmacion_id: randomUUID(),
        proyeccion_id: proy,
        huella_simulacion: plan.huella_simulacion,
        laminas: tanda.laminas.map((id) => ({ lamina_id: id, decision_id: porId.get(id)?.decision_id ?? "", sobrescribir_manual: "propias" as const })),
        ...deTanda(tanda),
        incluir_deriva: [],
        confirmo: true,
        nota: null,
      },
      actor()
    );
    expect(esc.respuesta).toBeNull();
    expect(esc.data?.status).toBe(201);
    expect(await contar(c, "proyeccion_lote_filas", "lote_id = $1 and objetivo = 'lamina' and resultado = 'escrita'", [loteId])).toBe(2);

    // R22 / R37: Y de L1 = 1 200; la base de Y+1 sigue en 1 050 (A fijada en su vigente 650, B en sus 400) aunque B2 movió los `propuesto` a 800/400.
    const tras = await registros();
    expect(vigente(de(tras, "a", Y)) + vigente(de(tras, "b", Y))).toBe(1200);
    expect(de(tras, "a", Y + 1)).toMatchObject({ decidido: 650, origen: "manual", decision_lote_id: loteId, propuesto: 800 });
    expect(de(tras, "b", Y + 1)).toMatchObject({ decidido: 400, origen: "manual", decision_lote_id: null, propuesto: 400 });
    expect(vigente(de(tras, "a", Y + 1)) + vigente(de(tras, "b", Y + 1))).toBe(1050);
    expect(vigente(de(tras, "c", Y)) + vigente(de(tras, "d", Y))).toBe(500);
    expect(vigente(de(tras, "c", Y + 1)) + vigente(de(tras, "d", Y + 1))).toBe(600);
    // La línea del Y+1 de B (B2, sin objetivo) va sin `valor_esperado`.
    expect(await contar(c, "proyeccion_lote_filas", "lote_id = $1 and objetivo = 'fila_anio' and fila_clave = $2 and anio = $3 and valor_esperado is null", [loteId, clave.b, Y + 1])).toBe(1);

    // 8a: el registro escrito por la mesa trae su lámina; nunca como «en bloque».
    const filasPy = await leerFilasConAnios(db(), proy, { columnas: "decision", soloActivas: true });
    expect(filasPy.error).toBeNull();
    const dec = await leerDecisionesLote(db(), filasPy.data);
    expect(dec.respuesta).toBeNull();
    const decA = dec.data?.get(de(tras, "a", Y).id);
    expect(decA && esDecisionMesa(decA) ? { lote: decA.lote_id, lamina: decA.lamina_id, titulo: decA.lamina_titulo, version: decA.version } : null).toEqual({ lote: loteId, lamina: L1, titulo: L1.toUpperCase(), version: 1 });

    // ─── Re-simular: 0 filas distintas, nada que escribir ───
    const sim2 = await simularEscritura({ proyeccion_id: proy, laminas: "pendientes", incluir_deriva: [] }, actor());
    expect(sim2.respuesta).toBeNull();
    const por2 = new Map((sim2.data?.laminas ?? []).map((l) => [l.lamina_id, l]));
    expect(por2.get(L1)).toMatchObject({ clase: "sin_cambios", filas_distintas: 0, escrita_con_version: 1 });
    expect(por2.get(L2)).toMatchObject({ clase: "sin_cambios", filas_distintas: 0, escrita_con_version: 1 });
    expect(sim2.data?.tandas).toHaveLength(0);

    // ─── Adoptar L3 ([D7] en los dos años): el contador de pendientes baja a 0 ───
    const huellaAdopcion = sim2.data?.huella_adopcion;
    expect(huellaAdopcion).toBeTruthy();
    const ad = await adoptarLaminas({ lote_id: randomUUID(), confirmacion_id: randomUUID(), proyeccion_id: proy, huella_simulacion: huellaAdopcion ?? "", laminas: [{ lamina_id: L3, decision_id: decision[L3] }] }, actor());
    expect(ad.respuesta).toBeNull();
    expect(ad.data?.status).toBe(201);
    const pend1 = await leerPendientesEscritura(db(), proy);
    expect(propias(pend1.data?.laminas ?? [])).toEqual([]);

    // ─── Desactivar una fila de L2 y deshacer el lote ───
    await c.query("update public.proyeccion_filas set activo = false where proyeccion_id = $1 and clave = $2", [proy, clave.d]);
    const vista = await deshacerLote(loteId, { lote_id: randomUUID(), confirmacion_id: randomUUID(), simular: true }, actor());
    expect(vista.respuesta).toBeNull();
    expect(vista.data?.resultado).toMatchObject({ simulado: true, cambiadas_despues: 0, filas_inactivas: 2 });
    const revId = randomUUID();
    const rev = await deshacerLote(loteId, { lote_id: revId, confirmacion_id: randomUUID(), simular: false }, actor());
    expect(rev.respuesta).toBeNull();
    expect(rev.data?.status).toBe(201);
    expect(await contar(c, "proyeccion_lote_filas", "lote_id = $1 and resultado = 'fila_inactiva' and fila_clave = $2 and fila_id is not null", [revId, clave.d])).toBe(2);
    expect(await contar(c, "proyeccion_lote_filas", "lote_id = $1 and resultado = 'cambiada_despues'", [revId])).toBe(0);

    // Todo vuelve (salvo la fila desactivada, que se queda como la dejó la escritura): decisión, origen, nota, lote y vigente, también el Y+1 de A
    // (propuesto rehecho por B2 desde el Y restaurado) y el de B (fijada a mano, intacta).
    const final = await registros();
    for (const r0 of antes) {
      const r1 = final.find((x) => x.id === r0.id);
      if (!r1) throw new Error("registro perdido");
      if (r0.clave === clave.d) {
        expect(r1.decision_lote_id).toBe(loteId);
        continue;
      }
      expect({ k: `${r0.clave}#${r0.anio}`, decidido: r1.decidido, origen: r1.origen, nota: r1.nota, lote: r1.decision_lote_id, por: r1.decidido_por_id, vigente: vigente(r1), propuesto: r1.propuesto }).toEqual({
        k: `${r0.clave}#${r0.anio}`,
        decidido: r0.decidido,
        origen: r0.origen,
        nota: r0.nota,
        lote: r0.decision_lote_id,
        por: r0.decidido_por_id,
        vigente: vigente(r0),
        propuesto: r0.propuesto,
      });
    }
    // Tras deshacer, L1 y L2 vuelven a estar pendientes (L3 sigue adoptada).
    const pend2 = await leerPendientesEscritura(db(), proy);
    expect(propias(pend2.data?.laminas ?? []).map((l) => l.lamina_id)).toEqual([L1, L2]);
  });

  /** Escribe la tanda de una simulación con `incluir_deriva` dado (y, si se pide, el `lote_id` y el `confirmacion_id` de la escritura). */
  async function escribir(plan: NonNullable<Awaited<ReturnType<typeof simularEscritura>>["data"]>, incluir: string[], ids: { lote?: string; confirmacion?: string; quien?: { id: string; nombre: string; rol: "admin" | "planner" } } = {}) {
    const tanda = primera(plan.tandas);
    const porId = new Map(plan.laminas.map((l) => [l.lamina_id, l]));
    return escribirTanda(
      {
        lote_id: ids.lote ?? randomUUID(),
        confirmacion_id: ids.confirmacion ?? randomUUID(),
        proyeccion_id: proy,
        huella_simulacion: plan.huella_simulacion,
        laminas: tanda.laminas.map((id) => ({ lamina_id: id, decision_id: porId.get(id)?.decision_id ?? "", sobrescribir_manual: "propias" as const })),
        ...deTanda(tanda),
        incluir_deriva: incluir,
        confirmo: true,
        nota: null,
      },
      ids.quien ?? actor()
    );
  }

  it("«Deriva» solo va a las tandas si se marca (incluir_deriva) y la escritura la rechaza si no viene marcada", async () => {
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim.data) throw new Error("sin plan");
    expect((await escribir(sim.data, [])).data?.status).toBe(201);
    // Después de escribirla, alguien cambia en Por línea el Y+1 de C: L2 queda en «Deriva».
    await c.query(
      "update public.proyeccion_fila_anios a set decidido = 450, origen = 'manual', decision_lote_id = null, decidido_por_id = $3, decidido_por_nombre = 'IT Planner' from public.proyeccion_filas f where f.id = a.fila_id and f.proyeccion_id = $1 and f.clave = $2 and a.anio = 2027",
      [proy, clave.c, b.planner]
    );
    const sinMarcar = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    expect(sinMarcar.data?.laminas.find((l) => l.lamina_id === L2)?.clase).toBe("deriva");
    expect(sinMarcar.data?.tandas).toHaveLength(0);
    const marcada = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [L2] }, actor());
    if (!marcada.data) throw new Error("sin plan");
    expect(marcada.data.tandas).toHaveLength(1);
    expect(primera(marcada.data.tandas).laminas).toEqual([L2]);
    const rechazo = await escribir(marcada.data, []);
    expect(rechazo.respuesta?.status).toBe(409);
    expect(await rechazo.respuesta?.json()).toMatchObject({ codigo: "simulacion_distinta" });
    const ok = await escribir(marcada.data, [L2]);
    expect(ok.data?.status).toBe(201);
    const rs = await registros();
    expect(vigente(de(rs, "c", Y + 1)) + vigente(de(rs, "d", Y + 1))).toBe(600);
  });

  /**
   * L2 pasa a tener dos GML (G2 y G5), aprobada así (versión 2) con los pesos entre GML en la foto (sin pesos, el reparto entre GML sale de lo
   * vigente de hoy y una escritura a medias lo movería). Devuelve el id de G5.
   */
  async function l2ConDosGml(): Promise<string> {
    await c.query("insert into public.lineas (codigo, nombre, temporada) values ($1, $2, 'Todo el año')", [`Lit${NS}e`, `LINEA it${NS}e`]);
    const g5 = await escalar<string>(
      c,
      "insert into public.genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion) select g.genero_id, g.mundo_id, l.id, 'GML' from public.genero_mundo_linea g, public.lineas l where g.id = $1 and l.codigo = $2 returning id",
      [b.gml, `Lit${NS}e`]
    );
    const ag = await escalar<string>(c, "select agrupacion_marca_id from public.proyeccion_filas where proyeccion_id = $1 and clave = $2", [proy, clave.c]);
    await fila(g5, ag, { vendido: 100, propuesto: 200 }, { propuesto: 200 });
    NODOS.push({ id: g5, mundo_id: NODOS[0].mundo_id, activo: true });
    await c.query("insert into public.lamina_gml (lamina_id, gml_id, rol) values ($1, $2, 'propio')", [L2, g5]);
    decision[L2] = await escalar<string>(
      c,
      "insert into public.decisiones_lamina (lamina_id, anio, version, tipo, origen, corrida_id, gml_ids, d_cierre, d_siguiente, foto, perfil_id, usuario_nombre, rol) select lamina_id, anio, 2, tipo, origen, corrida_id, array[$2::uuid, $3::uuid], d_cierre, d_siguiente, jsonb_set(foto, '{pesos_gml}', $4::jsonb), perfil_id, usuario_nombre, rol from public.decisiones_lamina where id = $1 returning id",
      [decision[L2], gml.g2, g5, JSON.stringify({ [`${Y}:base`]: { [gml.g2]: 0.6, [g5]: 0.4 }, [`${Y + 1}:base`]: { [gml.g2]: 0.6, [g5]: 0.4 } })]
    );
    return g5;
  }

  it("una lámina escrita a medias (solo uno de sus GML) queda pendiente, no en «Deriva», y la tanda que la completa la deja escrita", async () => {
    const g5 = await l2ConDosGml();
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim.data) throw new Error("sin plan");
    expect(deTanda(primera(sim.data.tandas)).gml_ids.sort()).toEqual([gml.g2, g5].sort());
    // Tanda 1: solo G2 (lo que pasa si la tanda de G5 falla con un 409 o no llega).
    const t0 = primera(sim.data.tandas);
    const soloG2 = { ...sim.data, tandas: [{ ...t0, unidades: (t0.unidades ?? []).filter((u) => u.gml_id === gml.g2) }] };
    const t1 = await escribir(soloG2, []);
    expect(t1.data?.status).toBe(201);
    expect(await contar(c, "proyeccion_lote_filas", "objetivo = 'lamina' and resultado = 'escrita_parcial' and decision_lamina_id = $1", [decision[L2]])).toBe(1);
    const pend = await leerPendientesEscritura(db(), proy);
    expect(propias(pend.data?.laminas ?? []).find((l) => l.lamina_id === L2)).toMatchObject({ estado_escritura: "sin_escribir" });
    const sim2 = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim2.data) throw new Error("sin plan");
    expect(sim2.data.laminas.find((l) => l.lamina_id === L2)?.clase).toBe("nueva");
    expect(deTanda(primera(sim2.data.tandas)).gml_ids).toEqual([g5]);
    // Tanda 2: G5; ahora sí, escrita.
    const t2 = await escribir(sim2.data, []);
    expect(t2.data?.status).toBe(201);
    const pend2 = await leerPendientesEscritura(db(), proy);
    expect(propias(pend2.data?.laminas ?? []).map((l) => l.lamina_id)).not.toContain(L2);
    const sim3 = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    expect(sim3.data?.laminas.find((l) => l.lamina_id === L2)).toMatchObject({ clase: "sin_cambios", filas_distintas: 0, escrita_con_version: 2 });
  });

  it("una lámina cuya composición cambió desde la aprobación sale «lamina_desactualizada» y la escritura no la acepta", async () => {
    await c.query("insert into public.lineas (codigo, nombre, temporada) values ($1, $2, 'Todo el año')", [`Lit${NS}d`, `LINEA it${NS}d`]);
    const g4 = await escalar<string>(
      c,
      "insert into public.genero_mundo_linea (genero_id, mundo_id, linea_id, nivel_planificacion) select g.genero_id, g.mundo_id, l.id, 'GML' from public.genero_mundo_linea g, public.lineas l where g.id = $1 and l.codigo = $2 returning id",
      [b.gml, `Lit${NS}d`]
    );
    await c.query("insert into public.lamina_gml (lamina_id, gml_id, rol) values ($1, $2, 'propio')", [L1, g4]);
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: [L1], incluir_deriva: [] }, actor());
    const l1 = sim.data?.laminas.find((l) => l.lamina_id === L1);
    expect(l1).toMatchObject({ clase: "rechazada", rechazo: { codigo: "lamina_desactualizada" } });
    expect(sim.data?.tandas).toHaveLength(0);
    const r = await escribirTanda(
      {
        lote_id: randomUUID(),
        confirmacion_id: randomUUID(),
        proyeccion_id: proy,
        huella_simulacion: "0".repeat(64),
        laminas: [{ lamina_id: L1, decision_id: decision[L1], sobrescribir_manual: "propias" }],
        gml_ids: [gml.g1],
        huellas: [{ lamina_id: L1, gml_id: gml.g1, huella: "0".repeat(64) }],
        incluir_deriva: [],
        confirmo: true,
        nota: null,
      },
      actor()
    );
    expect(r.respuesta?.status).toBe(409);
    expect(await r.respuesta?.json()).toMatchObject({ codigo: "lamina_desactualizada" });
    expect(await contar(c, "proyeccion_lotes", "proyeccion_id = $1", [proy])).toBe(0);
  });
  // ─── QA final de E2 ───

  const admin = () => ({ id: b.admin, nombre: "IT Admin", rol: "admin" as const });
  const reparto12 = (t: number) => Array.from({ length: 12 }, (_, i) => Math.floor(t / 12) + (i < t % 12 ? 1 : 0));

  /** Lo que deja una edición a mano en Por línea sobre el `Y+1` de C (sin lote, decidida por `por`, con la nota y la fecha dadas). */
  async function editarAMano(por: string, nombre: string, nota: string | null, decidido_at: string, valor = 450) {
    await c.query(
      `update public.proyeccion_fila_anios a set decidido = $8, origen = 'manual', decision_lote_id = null, decision_ia_fila_id = null, decidido_por_id = $3,
              decidido_por_nombre = $4, nota = $5, decidido_at = $6::timestamptz, meses = $7
         from public.proyeccion_filas f where f.id = a.fila_id and f.proyeccion_id = $1 and f.clave = $2 and a.anio = 2027`,
      [proy, clave.c, por, nombre, nota, decidido_at, reparto12(valor), valor]
    );
  }

  it("QA final [D4]: admin escribe, admin edita en Por línea (la nota de la mesa no sobrevive y, aunque sobreviviera, no es «copiada»), planner simula → omitida_manual_ajeno; si la manda igual → 403 y la base MD009", async () => {
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, admin());
    if (!sim.data) throw new Error("sin plan");
    expect((await escribir(sim.data, [], { quien: admin() })).data?.status).toBe(201);
    const escrita = de(await registros(), "c", Y + 1);
    expect(escrita.nota?.startsWith("Mesa de decisión")).toBe(true);
    expect(escrita.decidido_por_id).toBe(b.admin);

    // Por línea: la pantalla ya no precarga la nota de la mesa y el servidor la borra si llega igual (pantalla vieja).
    expect(notaParaEditar(escrita.nota)).toBe("");
    expect(notaTrasEdicionManual({ anterior: escrita.nota, pedida: escrita.nota, volver: false, soloCrecimiento: false })).toBeNull();
    // Peor caso (fila editada antes de esta corrección, que conservó la nota): la clasificación no depende de la nota en una proyección que no es copia.
    await editarAMano(b.admin, "IT Admin", escrita.nota, new Date().toISOString());

    const vista = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [L2] }, actor());
    expect(vista.respuesta).toBeNull();
    const l2 = vista.data?.laminas.find((l) => l.lamina_id === L2);
    expect(l2).toMatchObject({ clase: "deriva", omitida_manual_ajeno: true, manual: { propias: 0, mesa_copiada: 0, ajenas: [{ nombre: "IT Admin", filas: 1, unidades: 450 }] } });
    expect(vista.data?.tandas).toHaveLength(0);

    // La manda igual con «Sobrescribir»: 403 antes de tocar la base.
    const r = await escribirTanda(
      {
        lote_id: randomUUID(),
        confirmacion_id: randomUUID(),
        proyeccion_id: proy,
        huella_simulacion: vista.data?.huella_simulacion ?? "0".repeat(64),
        laminas: [{ lamina_id: L2, decision_id: decision[L2], sobrescribir_manual: "todas" }],
        gml_ids: [gml.g2],
        huellas: [{ lamina_id: L2, gml_id: gml.g2, huella: "0".repeat(64) }],
        incluir_deriva: [L2],
        confirmo: true,
        nota: null,
      },
      actor()
    );
    expect(r.respuesta?.status).toBe(403);
    expect(await r.respuesta?.json()).toMatchObject({ codigo: "manual_ajeno_requiere_admin" });

    // Y si el payload llega a la base igual (segunda defensa): MD009 para el planner, que la API traduce a 403; nada escrito.
    const editada = de(await registros(), "c", Y + 1);
    const lote = randomUUID();
    const calculado = await escalar<string>(c, `select ${iso("calculado_at")} from public.proyecciones where id = $1`, [proy]);
    const payload = {
      lote: { id: lote, confirmacion_id: randomUUID(), proyeccion_id: proy, tipo: "mesa", anio: Y, huella_cuerpo: "b".repeat(64), calculado_at_esperado: calculado, perfil_id: b.planner, usuario_nombre: "IT Planner" },
      laminas: [{ lamina_id: L2, resultado: "escrita", decision_lamina_id: decision[L2], valor: 600 }],
      registros: [
        {
          id: editada.id,
          lamina_id: L2,
          fila_clave: clave.c,
          anio: Y + 1,
          updated_at_esperado: editada.upd,
          objetivo: true,
          set: { decidido: 400, origen: "manual", nota: "pisada", propuesta_al_decidir: 300, decidido_por_id: b.planner, decidido_por_nombre: "IT Planner", decidido_at: new Date().toISOString(), decision_lote_id: lote, decision_ia_fila_id: null, meses: reparto12(400) },
          valor_esperado: 400,
        },
      ],
      tiendas: [],
    };
    const md = await rpc(c, "aplicar_decision_mesa", [payload], ["jsonb"]);
    expect(md.error?.codigo).toBe("MD009");
    expect(traducirCodigoMesa(md.error?.codigo, md.error?.mensaje ?? "", { rol: "planner" })).toMatchObject({ status: 403, codigo: "manual_ajeno_requiere_admin" });
    expect(await contar(c, "proyeccion_lotes", "id = $1", [lote])).toBe(0);
    expect(de(await registros(), "c", Y + 1).decidido).toBe(450);
  });

  it("QA final I9: en una proyección COPIADA, lo escrito por la mesa en el origen antes de copiar es «mesa_copiada»; editado a mano después de copiar, ajeno", async () => {
    const origen = await escalar<string>(
      c,
      "insert into public.proyecciones (anio_en_curso, nombre, hasta_periodo, parametros, calculado_at) values (2026, 'IT MESA 47 ORIGEN', date '2026-11-01', '{}'::jsonb, timestamptz '2026-11-30 09:00:00+00') returning id"
    );
    await c.query("update public.proyecciones set copiada_de_id = $2, created_at = timestamptz '2026-11-30 12:00:00+00' where id = $1", [proy, origen]);
    // Copiada del origen: la nota de la mesa, decidida por quien aprobó L2 (el admin) ANTES de crear la copia (420: no es lo que le toca).
    await editarAMano(b.admin, "IT Admin", "Mesa de decisión 2027 · IT47-L2 · aprobada por IT Admin", "2026-11-28T10:00:00.000000Z", 420);
    const antes = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    expect(antes.data?.laminas.find((l) => l.lamina_id === L2)).toMatchObject({ clase: "nueva", omitida_manual_ajeno: false, manual: { mesa_copiada: 1, ajenas: [] } });
    // La misma fila fijada a mano DESPUÉS de crear la copia (conservando la nota): ajena.
    await editarAMano(b.admin, "IT Admin", "Mesa de decisión 2027 · IT47-L2 · aprobada por IT Admin", "2026-12-01T10:00:00.000000Z", 420);
    const despues = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    expect(despues.data?.laminas.find((l) => l.lamina_id === L2)).toMatchObject({ omitida_manual_ajeno: true, manual: { mesa_copiada: 0, ajenas: [{ nombre: "IT Admin", filas: 1 }] } });
  });

  it("QA final: «Deshacer» deshace la escritura entera (sus dos tandas, en orden inverso), la lámina vuelve a pendiente y el reintento es repetido", async () => {
    const g5 = await l2ConDosGml();
    const antes = await registros();
    const confirmacion = randomUUID();
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim.data) throw new Error("sin plan");
    const t0 = primera(sim.data.tandas);
    const soloG2 = { ...sim.data, tandas: [{ ...t0, unidades: (t0.unidades ?? []).filter((u) => u.gml_id === gml.g2) }] };
    const lote1 = randomUUID();
    expect((await escribir(soloG2, [], { lote: lote1, confirmacion })).data?.status).toBe(201);
    const sim2 = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim2.data) throw new Error("sin plan");
    const lote2 = randomUUID();
    expect((await escribir(sim2.data, [], { lote: lote2, confirmacion })).data?.status).toBe(201);
    expect(propias((await leerPendientesEscritura(db(), proy)).data?.laminas ?? []).map((l) => l.lamina_id)).not.toContain(L2);

    // Pedir «Deshacer» con la tanda MÁS ANTIGUA también deshace la otra: la vista previa suma las dos.
    const vista = await deshacerLote(lote1, { lote_id: randomUUID(), confirmacion_id: randomUUID(), simular: true }, actor());
    expect(vista.respuesta).toBeNull();
    expect(vista.data?.resultado).toMatchObject({ simulado: true, tandas: 2, cambiadas_despues: 0, filas_inactivas: 0 });

    const revId = randomUUID();
    const cuerpo = { lote_id: revId, confirmacion_id: randomUUID(), simular: false };
    const rev = await deshacerLote(lote1, cuerpo, actor());
    expect(rev.respuesta).toBeNull();
    expect(rev.data?.status).toBe(201);
    expect(rev.data?.resultado).toMatchObject({ tipo: "revertir_mesa", tandas: 2, repetido: false });
    // En orden inverso: la tanda 2 (la más reciente) con el `lote_id` del cuerpo y antes que la 1.
    const revs = await filas<{ id: string; deshace_lote_id: string }>(c, "select id, deshace_lote_id from public.proyeccion_lotes where tipo = 'revertir_mesa' and proyeccion_id = $1 order by created_at, id", [proy]);
    expect(revs.map((x) => x.deshace_lote_id).sort()).toEqual([lote1, lote2].sort());
    expect(revs.find((x) => x.deshace_lote_id === lote2)?.id).toBe(revId);

    // Todo vuelve (las dos tandas) y L2 queda pendiente (sin escribir), no en «Deriva».
    const final = await registros();
    for (const r0 of antes) {
      const r1 = final.find((x) => x.id === r0.id);
      expect({ k: `${r0.clave}#${r0.anio}`, decidido: r1?.decidido, lote: r1?.decision_lote_id, nota: r1?.nota }).toEqual({ k: `${r0.clave}#${r0.anio}`, decidido: r0.decidido, lote: r0.decision_lote_id, nota: r0.nota });
    }
    expect(propias((await leerPendientesEscritura(db(), proy)).data?.laminas ?? []).find((l) => l.lamina_id === L2)).toMatchObject({ estado_escritura: "sin_escribir" });
    const sim3 = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    expect(sim3.data?.laminas.find((l) => l.lamina_id === L2)?.clase).toBe("nueva");
    expect(deTanda(primera(sim3.data?.tandas ?? [])).gml_ids.sort()).toEqual([gml.g2, g5].sort());

    // El reintento con el mismo cuerpo: lo guardado (200); con otro cuerpo, ya no hay nada que deshacer.
    const otra = await deshacerLote(lote2, cuerpo, actor());
    expect(otra.data?.status).toBe(200);
    expect(otra.data?.resultado).toMatchObject({ tandas: 2, repetido: true });
    const nada = await deshacerLote(lote2, { lote_id: randomUUID(), confirmacion_id: randomUUID(), simular: false }, actor());
    expect(nada.respuesta?.status).toBe(409);
    expect(await nada.respuesta?.json()).toMatchObject({ codigo: "no_revertible" });
  });

  /** El contexto mínimo con que `crearProyeccion` llega a `guardarCalculo`: meses publicados de 2025-01 a 2026-11 y una tienda de mismas tiendas. */
  function contextoCopia(): import("@/lib/proyeccion/contexto").ContextoCalculo {
    const publicados = Array.from({ length: 23 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
    const ctx = {
      tiendasDb: [],
      tiendas: [{ id: randomUUID(), codigo: "T1", nombre: "TIENDA IT47", tipo: "Tienda", activo: true, fecha_apertura: "2015-01-01", fecha_cierre: null, zona: null, venta_esperada: null, referente_id: null }],
      cargas: Object.fromEntries(publicados.map((m) => [m, `carga-${m}`])),
      cargasLista: [],
      publicados,
      catalogo: { nodos: new Map(), agrupacionesMarca: new Map(), ordenAgrupacionesMarca: new Map(), agrupacionesEstacionalidad: new Map() },
      nodos: [],
      agrupaciones: [],
      vigentesFilas: [],
      vigentes: [],
      periodos: [],
      periodosClase: [],
      factoresDb: [],
      factores: [],
      configFlujo: {},
      huellaFlujo: null,
      generosMatriz: [],
      huellaCargas: "",
      huellasComposicion: { invierno: "", verano: "", todo_el_ano: "" },
      hoy: "2026-12-02",
      ultimoCerrado: "2026-11",
      hastaDefecto: "2026-11",
    };
    return ctx as unknown as import("@/lib/proyeccion/contexto").ContextoCalculo;
  }

  /** `crearProyeccion({ copiar_de: proy })` real; el motor devuelve las filas y tiendas del origen con sus decisiones (lo que haría con las previas). */
  async function copiarProyeccion(nombre: string, quien: { id: string; nombre: string }): Promise<string> {
    const f = await leerFilasConAnios(db(), proy, { columnas: "completas", soloActivas: true });
    const t = await leerTiendasProyeccion(db(), proy);
    if (f.error || t.error) throw new Error("no se pudo leer el origen");
    COPIA.ctx = contextoCopia();
    COPIA.salida = { filas: f.data.map((x) => aFilaModelo(x, 11, Y)), tiendas: t.data.filter((x) => x.activo).map(aTiendaModelo), bloques: {}, resumen: {} };
    conexion.escrituras = true;
    try {
      const r = await crearProyeccion({ nombre, copiar_de: proy }, quien);
      if (r.respuesta) throw new Error(`crearProyeccion falló: ${r.respuesta.status} ${JSON.stringify(await r.respuesta.json())}`);
      return r.data.id;
    } finally {
      conexion.escrituras = false;
      COPIA.ctx = null;
      COPIA.salida = null;
    }
  }

  /** Una versión nueva de una lámina copiando la anterior (`decision[lam]`) con la firma y las cifras dadas. */
  async function nuevaAprobacion(lam: string, version: number, perfil: string | null, cierre: number, siguiente: number): Promise<void> {
    decision[lam] = await escalar<string>(
      c,
      `insert into public.decisiones_lamina (lamina_id, anio, version, tipo, origen, corrida_id, gml_ids, d_cierre, d_siguiente, foto, perfil_id, usuario_nombre, rol)
       select lamina_id, anio, $2, tipo, origen, corrida_id, gml_ids, jsonb_build_object('fuente', 'manual', 'valor', $4::int),
              jsonb_build_object('fuente', 'manual', 'tiendas', $5::int, 'aperturas', 0, 'valor', $5::int), foto, $3::uuid,
              case when $3::uuid is null then 'perfil borrado' else usuario_nombre end, rol
         from public.decisiones_lamina where id = $1 returning id`,
      [decision[lam], version, perfil, cierre, siguiente]
    );
  }

  async function otroPlanner(): Promise<{ id: string; nombre: string; rol: "planner" }> {
    const id = randomUUID();
    await c.query("insert into auth.users (id, email) values ($1, 'it47p2@example.invalid')", [id]);
    await c.query("insert into public.perfiles (id, email, nombre, rol, activo) values ($1, 'it47p2@example.invalid', 'IT Planner 2', 'planner', true)", [id]);
    return { id, nombre: "IT Planner 2", rol: "planner" };
  }

  /** Escribe la primera tanda de la vista previa en `proyeccionId` y devuelve `manual_sobrescritas` del lote; todo se deshace (savepoint). */
  async function escribirYVolver(proyeccionId: string, vista: NonNullable<Awaited<ReturnType<typeof simularEscritura>>["data"]>, quien: { id: string; nombre: string; rol: "admin" | "planner" }) {
    await c.query("savepoint it47_escribir");
    // Tras escribir, `refrescarResumen` de M7 actualiza los conteos de la copia (una proyección con resumen): esa escritura sí es directa.
    conexion.escrituras = true;
    try {
      const tanda = primera(vista.tandas);
      const w = await escribirTanda(
        {
          lote_id: randomUUID(),
          confirmacion_id: randomUUID(),
          proyeccion_id: proyeccionId,
          huella_simulacion: vista.huella_simulacion,
          laminas: tanda.laminas.map((id) => ({ lamina_id: id, decision_id: decision[id] ?? "", sobrescribir_manual: "propias" as const })),
          ...deTanda(tanda),
          incluir_deriva: [],
          confirmo: true,
          nota: null,
        },
        quien
      );
      if (w.respuesta) return { status: w.respuesta.status, manual: null };
      const manual = await escalar<{ propias: number; ajenas: number; mesa_copiada: number }>(
        c,
        "select resumen #> '{mesa,manual_sobrescritas}' from public.proyeccion_lotes where proyeccion_id = $1 and tipo = 'mesa'",
        [proyeccionId]
      );
      return { status: w.data?.status ?? 0, manual };
    } finally {
      conexion.escrituras = false;
      await c.query("rollback to savepoint it47_escribir");
    }
  }

  /** La fila C de `Y+1` en una proyección, con su firma completa. */
  async function filaC(proyeccionId: string) {
    const r = await filas<{ decidido: string | null; decidido_por_id: string | null; decidido_por_nombre: string | null; nota: string | null; decision_lote_id: string | null; decidido_at: string | null }>(
      c,
      `select a.decidido, a.decidido_por_id, a.decidido_por_nombre, a.nota, a.decision_lote_id, ${iso("a.decidido_at")} as decidido_at
         from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id where f.proyeccion_id = $1 and f.clave = $2 and a.anio = $3`,
      [proyeccionId, clave.c, Y + 1]
    );
    return r[0];
  }

  /** `crearProyeccion` real y, como en producción la copia es OTRA petición, su `created_at` al instante real (ver la nota). */
  async function copiaDeA(): Promise<string> {
    const proyB = await copiarProyeccion("IT MESA 47 COPIA", { id: b.planner, nombre: "IT Planner" });
    // `now()` de Postgres queda congelado al inicio de la transacción de la prueba (antes de escribir A); en producción la copia es otra petición
    // y su `created_at` es posterior a lo escrito. Se lleva al instante real (solo el instante: lo copiado es lo que dejó el servicio).
    await c.query("update public.proyecciones set created_at = clock_timestamp() where id = $1", [proyB]);
    expect(await escalar<string>(c, "select copiada_de_id from public.proyecciones where id = $1", [proyB])).toBe(proy);
    return proyB;
  }

  it("recheck H1: copia REAL (crearProyeccion con copiar_de) conserva la firma: un planner ve lo copiado «mesa_copiada» y la base lo escribe; una edición a mano posterior en la copia es ajena", async () => {
    // A: el planner escribe L2 con la mesa (la firma de la fila es la de quien aprobó, el admin).
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim.data) throw new Error("sin plan");
    expect((await escribir(sim.data, [])).data?.status).toBe(201);
    const enA = await filaC(proy);
    expect(enA).toMatchObject({ decidido_por_id: b.admin, decidido_por_nombre: "IT Admin" });
    expect(enA.decision_lote_id).not.toBeNull();

    const proyB = await copiaDeA();
    // La copia conserva la firma completa (antes `decidido_por_id` quedaba nulo y mesa_copiada era inalcanzable), sin el lote.
    expect(await filaC(proyB)).toEqual({ ...enA, decision_lote_id: null });

    // Una aprobación nueva de L2 (otra cifra): lo copiado ya no es lo que le toca. El planner simula en B.
    await nuevaAprobacion(L2, 2, b.admin, 550, 700);
    const vista = await simularEscritura({ proyeccion_id: proyB, laminas: [L2], incluir_deriva: [] }, actor());
    expect(vista.respuesta).toBeNull();
    if (!vista.data) throw new Error("sin plan");
    const l2 = vista.data.laminas.find((l) => l.lamina_id === L2);
    expect(l2?.manual.mesa_copiada).toBeGreaterThan(0);
    expect(l2).toMatchObject({ clase: "nueva", omitida_manual_ajeno: false, manual: { propias: 0, ajenas: [] } });
    expect(vista.data.tandas.flatMap((t) => t.laminas)).toContain(L2);
    // La base lo acepta (segunda defensa): sin «Sobrescribir», con mesa_copiada y sin ajenas.
    const w = await escribirYVolver(proyB, vista.data, actor());
    expect(w.status).toBe(201);
    expect(w.manual?.ajenas).toBe(0);
    expect(w.manual?.mesa_copiada).toBe(l2?.manual.mesa_copiada);

    // Una edición a mano en B DESPUÉS de crearla (misma firma y nota): ajena para el planner (omitida).
    await c.query(
      `update public.proyeccion_fila_anios a set decidido = 420, meses = $3, decidido_at = clock_timestamp()
         from public.proyeccion_filas f where f.id = a.fila_id and f.proyeccion_id = $1 and f.clave = $2 and a.anio = 2027`,
      [proyB, clave.c, reparto12(420)]
    );
    const despues = await simularEscritura({ proyeccion_id: proyB, laminas: [L2], incluir_deriva: [] }, actor());
    const l2b = despues.data?.laminas.find((l) => l.lamina_id === L2);
    expect(l2b).toMatchObject({ omitida_manual_ajeno: true, manual: { ajenas: [{ nombre: "IT Admin", filas: 1 }] } });
    expect(l2b?.manual.mesa_copiada).toBe((l2?.manual.mesa_copiada ?? 0) - 1);
  });

  it("recheck H1: lo firmó quien ESCRIBIÓ (la aprobación sin perfil): en la copia lo reconoce el lote mesa del origen, en TypeScript y en la base", async () => {
    // La aprobación vigente quedó sin perfil (su autor se borró: FK set null): la mesa firma con quien escribe, el planner.
    await nuevaAprobacion(L2, 2, null, 500, 600);
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim.data) throw new Error("sin plan");
    expect((await escribir(sim.data, [])).data?.status).toBe(201);
    expect(await filaC(proy)).toMatchObject({ decidido_por_id: b.planner });

    const proyB = await copiaDeA();
    expect(await filaC(proyB)).toMatchObject({ decidido_por_id: b.planner, decision_lote_id: null });
    await nuevaAprobacion(L2, 3, b.admin, 550, 700);
    // Otro planner (ni aprobó ni escribió): el planner que escribió no es autor de ninguna aprobación, pero escribió L2 en el origen.
    const planner2 = await otroPlanner();
    const vista = await simularEscritura({ proyeccion_id: proyB, laminas: [L2], incluir_deriva: [] }, planner2);
    if (!vista.data) throw new Error("sin plan");
    const l2 = vista.data.laminas.find((l) => l.lamina_id === L2);
    expect(l2?.manual.mesa_copiada).toBeGreaterThan(0);
    expect(l2).toMatchObject({ omitida_manual_ajeno: false, manual: { ajenas: [] } });
    const w = await escribirYVolver(proyB, vista.data, planner2);
    expect(w.status).toBe(201);
    expect(w.manual).toMatchObject({ ajenas: 0, mesa_copiada: l2?.manual.mesa_copiada });

    // Si ese lote del origen se hubiera deshecho ANTES de copiar, ya no: es ajena (la copia sería de lo de antes de la mesa).
    const lote = await escalar<string>(c, "select id from public.proyeccion_lotes where proyeccion_id = $1 and tipo = 'mesa'", [proy]);
    await c.query(
      `insert into public.proyeccion_lotes (id, confirmacion_id, proyeccion_id, tipo, deshace_lote_id, anio, huella_cuerpo, calculado_at_proyeccion, resumen, perfil_id, created_at)
       values ($1, $1, $2, 'revertir_mesa', $3, 2026, $4, now(), '{}'::jsonb, $5, (select created_at + interval '1 microsecond' from public.proyeccion_lotes where id = $3))`,
      [randomUUID(), proy, lote, "d".repeat(64), b.planner]
    );
    const sinLote = await simularEscritura({ proyeccion_id: proyB, laminas: [L2], incluir_deriva: [] }, planner2);
    expect(sinLote.data?.laminas.find((l) => l.lamina_id === L2)).toMatchObject({ omitida_manual_ajeno: true, manual: { mesa_copiada: 0 } });
  });

  it("recheck H2: no se deshace una escritura vieja si otra POSTERIOR (otra confirmación) completó la misma lámina; primero la más reciente", async () => {
    const g5 = await l2ConDosGml();
    const antes = await registros();
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim.data) throw new Error("sin plan");
    const t0 = primera(sim.data.tandas);
    const soloG2 = { ...sim.data, tandas: [{ ...t0, unidades: (t0.unidades ?? []).filter((u) => u.gml_id === gml.g2) }] };
    const vieja = randomUUID();
    expect((await escribir(soloG2, [], { lote: vieja, confirmacion: randomUUID() })).data?.status).toBe(201);
    // Otra escritura (otra confirmación) completa L2 con g5: su línea queda `escrita`.
    const sim2 = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim2.data) throw new Error("sin plan");
    expect(deTanda(primera(sim2.data.tandas)).gml_ids).toEqual([g5]);
    const nueva = randomUUID();
    expect((await escribir(sim2.data, [], { lote: nueva, confirmacion: randomUUID() })).data?.status).toBe(201);

    // Deshacer la vieja (vista previa y de verdad): 409 con motivo claro, nada escrito.
    for (const simular of [true, false]) {
      const r = await deshacerLote(vieja, { lote_id: randomUUID(), confirmacion_id: randomUUID(), simular }, actor());
      expect(r.respuesta?.status).toBe(409);
      expect(await r.respuesta?.json()).toMatchObject({ codigo: "escritura_posterior_sin_deshacer", laminas: [L2] });
    }
    expect(await contar(c, "proyeccion_lotes", "proyeccion_id = $1 and tipo = 'revertir_mesa'", [proy])).toBe(0);
    // La base lo repite (segunda defensa): MD005 escritura_posterior_sin_deshacer → la misma respuesta.
    expect(traducirCodigoMesa("MD005", "no_revertible: escritura_posterior_sin_deshacer", { rol: "planner" })).toMatchObject({ status: 409, codigo: "escritura_posterior_sin_deshacer" });

    // Primero la más reciente y después la vieja: todo vuelve.
    expect((await deshacerLote(nueva, { lote_id: randomUUID(), confirmacion_id: randomUUID(), simular: false }, actor())).data?.status).toBe(201);
    expect((await deshacerLote(vieja, { lote_id: randomUUID(), confirmacion_id: randomUUID(), simular: false }, actor())).data?.status).toBe(201);
    const final = await registros();
    for (const r0 of antes) expect(final.find((x) => x.id === r0.id)?.decidido).toBe(r0.decidido);
  });

  it("recheck H2 (base): deshacer la escritura vieja por la función SQL con la posterior viva → MD005 escritura_posterior_sin_deshacer", async () => {
    await l2ConDosGml();
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim.data) throw new Error("sin plan");
    const t0 = primera(sim.data.tandas);
    const vieja = randomUUID();
    expect((await escribir({ ...sim.data, tandas: [{ ...t0, unidades: (t0.unidades ?? []).filter((u) => u.gml_id === gml.g2) }] }, [], { lote: vieja })).data?.status).toBe(201);
    const sim2 = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim2.data) throw new Error("sin plan");
    expect((await escribir(sim2.data, [])).data?.status).toBe(201);
    const calculado = await escalar<string>(c, `select ${iso("calculado_at")} from public.proyecciones where id = $1`, [proy]);
    const rev = randomUUID();
    const md = await rpc(
      c,
      "aplicar_decision_mesa",
      [{ lote: { id: rev, confirmacion_id: randomUUID(), proyeccion_id: proy, tipo: "revertir_mesa", deshace_lote_id: vieja, anio: Y, huella_cuerpo: "c".repeat(64), calculado_at_esperado: calculado, perfil_id: b.planner, usuario_nombre: "IT Planner" }, laminas: [], registros: [], tiendas: [] }],
      ["jsonb"]
    );
    expect(md.error).toMatchObject({ codigo: "MD005" });
    expect(md.error?.mensaje).toMatch(/^no_revertible: escritura_posterior_sin_deshacer/);
    expect(await contar(c, "proyeccion_lotes", "id = $1", [rev])).toBe(0);
  });

  it("recheck H4: al reanudar un deshacer cortado, tandas y lotes cuentan también las tandas ya deshechas de la escritura", async () => {
    await l2ConDosGml();
    const confirmacion = randomUUID();
    const sim = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim.data) throw new Error("sin plan");
    const t0 = primera(sim.data.tandas);
    const lote1 = randomUUID();
    expect((await escribir({ ...sim.data, tandas: [{ ...t0, unidades: (t0.unidades ?? []).filter((u) => u.gml_id === gml.g2) }] }, [], { lote: lote1, confirmacion })).data?.status).toBe(201);
    const sim2 = await simularEscritura({ proyeccion_id: proy, laminas: [L2], incluir_deriva: [] }, actor());
    if (!sim2.data) throw new Error("sin plan");
    const lote2 = randomUUID();
    expect((await escribir(sim2.data, [], { lote: lote2, confirmacion })).data?.status).toBe(201);

    // Un fallo al deshacer la tanda 1 (la más antigua) corta el deshacer tras la tanda 2.
    await c.query(`create function pg_temp.corta_deshacer() returns trigger language plpgsql as $f$ begin if new.deshace_lote_id = '${lote1}'::uuid then raise exception 'corte de la prueba' using errcode = '57014'; end if; return new; end $f$`);
    await c.query("create trigger it47_corta before insert on public.proyeccion_lotes for each row execute function pg_temp.corta_deshacer()");
    const cortado = await deshacerLote(lote1, { lote_id: randomUUID(), confirmacion_id: randomUUID(), simular: false }, actor());
    expect(cortado.respuesta?.status).toBe(409);
    expect(await cortado.respuesta?.json()).toMatchObject({ tandas_deshechas: 1, tandas: 2 });
    await c.query("drop trigger it47_corta on public.proyeccion_lotes");

    // Reanudar (otro cuerpo): deshace la tanda 1 y el resultado cuenta las dos (la 2, ya deshecha, con su respuesta guardada).
    const reanudado = await deshacerLote(lote1, { lote_id: randomUUID(), confirmacion_id: randomUUID(), simular: false }, actor());
    expect(reanudado.respuesta).toBeNull();
    expect(reanudado.data?.status).toBe(201);
    const res = reanudado.data?.resultado as { tandas: number; repetido: boolean; lotes: { deshace_lote_id?: string }[] };
    expect(res).toMatchObject({ tandas: 2, repetido: false });
    expect(res.lotes).toHaveLength(2);
    expect(res.lotes.map((l) => l.deshace_lote_id)).toEqual([lote2, lote1]);
  });

  it("QA final: el id del deshacer de cada tanda es determinista y con forma de UUID", () => {
    const a = idDeshacerTanda("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222");
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(idDeshacerTanda("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222")).toBe(a);
    expect(idDeshacerTanda("11111111-1111-4111-8111-111111111111", "33333333-3333-4333-8333-333333333333")).not.toBe(a);
  });
});
