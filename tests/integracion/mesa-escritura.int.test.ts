import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { diffConVigente, payloadAdopcion, planLamina, traducirCodigoMesa, type RegistroEscritura } from "@/lib/mesa/escritura";
import type { FotoDecision } from "@/lib/mesa/tipos-api";
import { HAY_BASE, abrirConTransaccion, cerrarConRollback, contar, escalar, filas, rpc, sembrarBase, type Base, type Json } from "./ayudas";
import { iso } from "./fixture-proyeccion";

/**
 * 07j E2 contra Postgres real (`aplicar_decision_mesa`, 0046): el plan de `escritura.ts` decide que una lámina escrita a mano igual que lo
 * aprobado es adoptable; el payload de `payloadAdopcion` se aplica como `service_role` (solo línea de lámina, ningún `updated_at` cambia),
 * el reintento es `repetido` y los errores MD006/MD007/MD008 se traducen con `traducirCodigoMesa`. Cifras inventadas.
 */
describe.skipIf(!HAY_BASE)("aplicar_decision_mesa · adopción (Postgres real)", () => {
  let c: Client;
  let b: Base;
  let proy: string;
  let calculado: string;
  let decision: string;
  const NS = 46;
  const Y = 2026;
  const lamina = "it46-l2";
  const bloques = { anio: Y, base_cierre: ["T1"], nuevas_cierre: [], base_siguiente: ["T1"], aperturas_siguiente: [] };
  const foto = (): FotoDecision => ({
    vector: { cierre: { T1: 1000 }, siguiente: { T1: 1100 } },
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
  });

  async function registros(): Promise<RegistroEscritura[]> {
    const rs = await filas<{ id: string; fila_id: string; clave: string; agrupacion_marca_id: string; anio: number; vendido: number; propuesto: number | null; decidido: number | null; origen: string | null; decidido_por_id: string | null; decidido_por_nombre: string | null; nota: string | null; upd: string }>(
      c,
      `select a.id, f.id as fila_id, f.clave, f.agrupacion_marca_id, a.anio, a.vendido, a.propuesto, a.decidido, a.origen, a.decidido_por_id, a.decidido_por_nombre, a.nota, ${iso("a.updated_at")} as upd
         from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id where f.proyeccion_id = $1 order by f.clave, a.anio`,
      [proy]
    );
    return rs.map((r) => ({
      id: r.id, fila_id: r.fila_id, clave: r.clave, gml_id: b.gml, agrupacion_marca_id: r.agrupacion_marca_id, tienda_id: null, anio: r.anio,
      vendido: Number(r.vendido), propuesto: r.propuesto === null ? null : Number(r.propuesto), decidido: r.decidido === null ? null : Number(r.decidido),
      vigente: Number(r.decidido ?? r.propuesto ?? 0), origen: r.origen, decision_lote_id: null, decision_ia_fila_id: null,
      decidido_por_id: r.decidido_por_id, decidido_por_nombre: r.decidido_por_nombre, decidido_at: null, nota: r.nota, updated_at: r.upd,
    }));
  }

  beforeEach(async () => {
    c = await abrirConTransaccion();
    b = await sembrarBase(c, NS);
    const ag = await escalar<string>(c, "insert into public.agrupaciones_marca (codigo, nombre) values ($1, $2) returning id", [`AG${NS}`, `AGRUPACION ${NS}`]);
    proy = await escalar<string>(c, "insert into public.proyecciones (anio_en_curso, nombre, hasta_periodo, parametros, calculado_at) values (2026, 'IT MESA 46', date '2026-11-01', '{}'::jsonb, timestamptz '2026-12-01 09:00:00.464646+00') returning id");
    calculado = await escalar<string>(c, `select ${iso("calculado_at")} from public.proyecciones where id = $1`, [proy]);
    const fila = await escalar<string>(c, "insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico) values ($1, $2, $3, $4, 'GML', '{}'::jsonb) returning id", [proy, b.gml, ag, `|${b.gml}||${ag}`]);
    // Escrito a mano igual que lo aprobado (±1 u): Y = 1000 (vendido 900), Y+1 = 1101.
    await c.query(
      `insert into public.proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, meses, decidido, origen, propuesta_al_decidir, decidido_at, decidido_por_id, decidido_por_nombre, updated_at)
       values ($1, 2026, 'mismas', 900, 950, 'avance', array[90,90,90,90,90,90,90,90,90,90,0,100], 1000, 'manual', 950, now(), $2, 'IT Planner', timestamptz '2026-12-01 08:00:00.100046+00'),
              ($1, 2027, 'mismas', 0, 1050, 'avance', array[91,91,91,91,91,91,91,91,91,91,91,100], 1101, 'manual', 1050, now(), $2, 'IT Planner', timestamptz '2026-12-01 08:00:00.200046+00')`,
      [fila, b.planner]
    );
    const gm = await filas<{ genero_id: string; mundo_id: string }>(c, "select genero_id, mundo_id from public.genero_mundo_linea where id = $1", [b.gml]);
    await c.query("insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ($1, $2, $3, 'L2 IT', 'mesa')", [lamina, gm[0].genero_id, gm[0].mundo_id]);
    await c.query("insert into public.lamina_gml (lamina_id, gml_id, rol) values ($1, $2, 'propio')", [lamina, b.gml]);
    const corrida = await escalar<string>(c, "insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2026-11-01', '{}'::jsonb, 1, 'motor', '{}'::jsonb, 'c', 'm', 'it46', '{}'::jsonb) returning id");
    decision = await escalar<string>(
      c,
      `insert into public.decisiones_lamina (lamina_id, anio, version, tipo, origen, corrida_id, gml_ids, d_cierre, d_siguiente, foto, perfil_id, usuario_nombre, rol)
       values ($1, 2026, 1, 'aprobacion', 'mesa', $2, array[$3::uuid], '{"fuente":"manual","valor":1000}', '{"fuente":"manual","tiendas":1100,"aperturas":0,"valor":1100}', $4::jsonb, $5, 'IT Admin', 'admin') returning id`,
      [lamina, corrida, b.gml, JSON.stringify(foto()), b.admin]
    );
  });
  afterEach(async () => {
    await cerrarConRollback(c);
  });

  const plan = (regs: RegistroEscritura[]) =>
    planLamina({
      lamina_id: lamina, bloques, gml: [{ gml_id: b.gml, rol: "propio", destino_gml_id: null, mundo_id: "M", activo: true }], mundosMezclados: false,
      aprobacion: { id: decision, version: 1, d_cierre: { fuente: "manual", valor: 1000 }, d_siguiente: { fuente: "manual", tiendas: 1100, aperturas: 0, valor: 1100 }, tiendas: { cierre: {}, siguiente: {} }, mix: {} },
      foto: foto(), registros: regs,
    });
  const payload = (regs: RegistroEscritura[], o: { lote?: string; filas?: number; decision?: string; desfase?: boolean } = {}) => {
    const p = plan(regs);
    return payloadAdopcion({
      lote_id: o.lote ?? randomUUID(), confirmacion_id: randomUUID(), proyeccion_id: proy, anio: Y, huella_cuerpo: "a".repeat(64), calculado_at: calculado,
      perfil_id: b.planner, usuario_nombre: "IT Planner",
      laminas: [{ lamina_id: lamina, decision_lamina_id: o.decision ?? decision, valor: 1100, gml: [{ gml_id: b.gml, filas: o.filas ?? 1 }],
        lectura: regs.filter((r) => p.objetivos.has(r.id)).map((r) => ({ id: r.id, updated_at_esperado: o.desfase ? r.updated_at.replace(/\.(\d{6})/, (_m, d: string) => `.${String(Number(d) + 1).padStart(6, "0")}`) : r.updated_at })) }],
    }) as unknown as Json;
  };

  it("el plan da 0 filas distintas (±1 u) y la adopción crea solo la línea de lámina, sin cambiar ningún updated_at; el reintento es repetido", async () => {
    const regs = await registros();
    expect(diffConVigente(regs, plan(regs).objetivos)).toHaveLength(0);
    const lote = randomUUID();
    const r = await rpc(c, "aplicar_decision_mesa", [payload(regs, { lote })], ["jsonb"]);
    expect(r.error).toBeNull();
    expect(r.data?.repetido).toBe(false);
    expect(await contar(c, "proyeccion_lote_filas", "lote_id = $1 and objetivo = 'lamina' and resultado = 'adoptada'", [lote])).toBe(1);
    expect(await contar(c, "proyeccion_lote_filas", "lote_id = $1 and objetivo <> 'lamina'", [lote])).toBe(0);
    expect((await registros()).map((x) => x.updated_at)).toEqual(regs.map((x) => x.updated_at));
    const otra = await rpc(c, "aplicar_decision_mesa", [payload(regs, { lote })], ["jsonb"]);
    expect(otra.error).toBeNull();
    expect(otra.data?.repetido).toBe(true);
  });

  it("MD007 (registro cambiado desde la vista previa) se traduce a no_adoptable en la adopción; nada escrito", async () => {
    const regs = await registros();
    const lote = randomUUID();
    const r = await rpc(c, "aplicar_decision_mesa", [payload(regs, { lote, desfase: true })], ["jsonb"]);
    expect(r.error?.codigo).toBe("MD007");
    expect(traducirCodigoMesa(r.error?.codigo, r.error?.mensaje ?? "", { rol: "planner", adopcion: true })).toMatchObject({ status: 409, codigo: "no_adoptable" });
    expect(await contar(c, "proyeccion_lote_filas", "lote_id = $1", [lote])).toBe(0);
  });

  it("MD006 (otro número de filas del GML) y MD008 (decisión que no es la vigente) se traducen a 409", async () => {
    const regs = await registros();
    const r6 = await rpc(c, "aplicar_decision_mesa", [payload(regs, { filas: 2 })], ["jsonb"]);
    expect(r6.error?.codigo).toBe("MD006");
    expect(traducirCodigoMesa(r6.error?.codigo, r6.error?.mensaje ?? "", { rol: "planner" })?.codigo).toBe("filas_cambiaron");
    await c.query("insert into public.decisiones_lamina (lamina_id, anio, version, tipo, origen, corrida_id, gml_ids, nota, perfil_id, usuario_nombre, rol) select lamina_id, anio, 2, 'retiro', 'mesa', corrida_id, gml_ids, 'retirada para la prueba', perfil_id, usuario_nombre, rol from public.decisiones_lamina where id = $1", [decision]);
    const r8 = await rpc(c, "aplicar_decision_mesa", [payload(regs)], ["jsonb"]);
    expect(r8.error?.codigo).toBe("MD008");
    expect(traducirCodigoMesa(r8.error?.codigo, r8.error?.mensaje ?? "", { rol: "planner" })?.codigo).toBe("decision_no_vigente");
  });

  it("MD001 en una proyección cerrada se traduce a proyeccion_no_editable", async () => {
    const regs = await registros();
    await c.query("update public.proyecciones set estado = 'cerrada', cerrada_at = now() where id = $1", [proy]);
    const r = await rpc(c, "aplicar_decision_mesa", [payload(regs)], ["jsonb"]);
    expect(r.error?.codigo).toBe("MD001");
    expect(traducirCodigoMesa(r.error?.codigo, r.error?.mensaje ?? "", { rol: "planner" })?.codigo).toBe("proyeccion_no_editable");
  });
});
