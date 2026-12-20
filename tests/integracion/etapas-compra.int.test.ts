import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HAY_BASE, abrirConTransaccion, actor, cerrarConRollback, contar, escalar, filas, revisionCompra, rpc, sembrarBase, sembrarCompra, type Base, type Json } from "./ayudas";
import { clienteSupabasePg, conexion } from "./cliente-pg";
import {
  argsCambiarEtapa,
  errorDeEtapa,
  esEtapa,
  interpretarResultadoEtapa,
  puedeCambiarEtapa,
  ultimasAprobacionesJpa,
  type AprobadorDesignado,
  type DecisionEtapa,
  type PedidoEtapa,
  type ResultadoEtapa,
} from "@/lib/compras/etapas";
import { normalizarRol } from "@/lib/auth/roles";
import { partesPreviaOc } from "@/lib/compras/agrupadores/llegadas";
import { ocAlEmitir, argsEditarOc, interpretarResultadoOc } from "@/lib/compras/oc";
import { describirErrorDb } from "@/lib/api/errores-db";
import type { AccionEtapa, Mes, PasoAprobacion } from "@/lib/compras/tipos";
import type { Db } from "@/lib/proyeccion/servicio-base";

/**
 * 08h T2 · el contrato TypeScript ↔ SQL de las etapas contra el Postgres real (con la `0054`):
 *   * `argsCambiarEtapa` → `cambiar_etapa_compra` → `interpretarResultadoEtapa`, y que `puedeCambiarEtapa` (lo que el servicio decide ANTES de
 *     llamar) diga lo MISMO que la función en cada caso (mismo motivo, misma etapa de llegada); `errorDeEtapa` traduce cada motivo.
 *   * emitir la OC: `ocAlEmitir` + `editar_oc_compra` + `confirmar_compra` (desvío c), `sin_aprobacion` y `oc_requerida`.
 *   * `cancelar_compra` antes de la OC → `usar_desestimar`; edición en aprobación → `en_aprobacion`; ET001 traducido por `describirErrorDb`.
 *   * `reprogramar_compra_suelta` en modo `previa_oc` con las partes de `partesPreviaOc`.
 *   * los servicios de aprobadores y del resumen (`guardarAprobadores`, `listarAprobadores`, `resumenAprobaciones`) con un cliente con la forma
 *     del de Supabase que corre como `service_role` en la transacción de la prueba.
 * Cada prueba hace `rollback`. Datos inventados.
 */

const TIPOS_ETAPA = ["uuid", "integer", "text", "text", "boolean", "jsonb"];
const NS = 1808;

type Persona = { id: string; nombre: string };

describe.skipIf(!HAY_BASE)("08h T2 · etapas de compra contra Postgres", () => {
  let c: Client;
  let b: Base;
  let kp: Mes;
  let gente: { admin: Persona; planner: Persona; c1: Persona; c2: Persona };

  beforeEach(async () => {
    c = await abrirConTransaccion();
    conexion.c = c;
    b = await sembrarBase(c, NS);
    gente = {
      admin: { id: b.admin, nombre: "IT Admin" },
      planner: { id: b.planner, nombre: "IT Planner" },
      c1: { id: b.comprador1, nombre: "IT Comprador 1" },
      c2: { id: b.comprador2, nombre: "IT Comprador 2" },
    };
    // k' = el mes anterior al de hoy en Lima (publicado dentro de la transacción si no lo está)
    const kEsperado = await escalar<string>(c, "select to_char(date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month', 'YYYY-MM-DD')");
    if ((await contar(c, "cargas_venta_stock", "periodo = $1::date and estado = 'publicada'", [kEsperado])) === 0) {
      await c.query("insert into public.cargas_venta_stock (periodo, estado, publicada_at) values ($1::date, 'publicada', now())", [kEsperado]);
    }
    kp = await escalar<string>(c, "select to_char(public.flujo_k_prima(), 'YYYY-MM')");
    // JPA: comprador 2; SA: planner (y el admin, que no está designado, aprueba solo en sustitución)
    await c.query("insert into public.compra_aprobadores (paso, perfil_id) values ('jpa', $1), ('sa', $2)", [b.comprador2, b.planner]);
  });
  afterEach(async () => {
    conexion.c = null;
    conexion.escrituras = false;
    await cerrarConRollback(c);
  });

  /** Un mes `aaaa-mm` desplazado `o` meses de k'. */
  const mesDesde = (o: number): Mes => {
    const [a, m] = kp.split("-").map(Number);
    const t = a * 12 + (m - 1) + o;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
  };

  /** Una compra de comprador 1 en negociación con una línea de 100 u que llega en k'+2. */
  const borrador = async (n: number, o: { periodo?: Mes; perfil?: string } = {}) =>
    sembrarCompra(c, b, { n, referencia: `ET-${n}`, estado: "borrador", perfil: o.perfil ?? b.comprador1, periodo: `${o.periodo ?? mesDesde(2)}-01` });

  /** Lo que el servicio sabe antes de llamar (lo mismo que lee `cambiarEtapa`): la compra, sus líneas y entregas, los aprobadores y k'. */
  async function decisionTs(compra: string, quien: Persona, pedido: PedidoEtapa): Promise<DecisionEtapa> {
    const [cp] = await filas<{ estado: string; etapa: string; perfil_id: string | null; revision: number }>(c, "select estado, etapa, perfil_id, revision from public.compras where id = $1", [compra]);
    const entregas = await filas<{ linea_id: string; periodo: string }>(
      c,
      "select e.linea_id, to_char(e.periodo, 'YYYY-MM') as periodo from public.compra_linea_entregas e join public.compra_lineas l on l.id = e.linea_id where l.compra_id = $1 and l.activo and e.activo",
      [compra],
    );
    const lineas = await contar(c, "compra_lineas", "compra_id = $1 and activo", [compra]);
    const aprob = await filas<{ paso: string; perfil_id: string; activo: boolean }>(c, "select a.paso, a.perfil_id, p.activo from public.compra_aprobadores a join public.perfiles p on p.id = a.perfil_id");
    const aprobadores: AprobadorDesignado[] = aprob.map((a) => ({ paso: a.paso as PasoAprobacion, perfil_id: a.perfil_id, perfil_activo: a.activo }));
    const jpa = await filas<{ compra_id: string; perfil_id: string | null; revision: number; created_at: string }>(
      c,
      "select compra_id, perfil_id, revision, created_at::text from public.compra_etapa_cambios where accion = 'aprobar_jpa' and compra_id = $1",
      [compra],
    );
    const [pf] = await filas<{ rol: string; activo: boolean }>(c, "select rol, activo from public.perfiles where id = $1", [quien.id]);
    if (!esEtapa(cp.etapa)) throw new Error(`etapa desconocida ${cp.etapa}`);
    return puedeCambiarEtapa(
      { estado: cp.estado as "borrador", etapa: cp.etapa, perfil_id: cp.perfil_id, revision: cp.revision, lineas_activas: lineas, entregas, partes_pago: 1 },
      { id: quien.id, rol: normalizarRol(pf.rol), activo: pf.activo },
      pedido,
      { aprobadores, ultima_aprobacion_jpa: ultimasAprobacionesJpa(jpa).get(compra) ?? null, k_prima: kp },
    );
  }

  /** Llama `cambiar_etapa_compra` con los argumentos que arma el servicio y lo lee como el servicio. */
  async function cambiar(compra: string, quien: Persona, accion: AccionEtapa, o: { motivo?: string | null; sustitucion?: boolean; revision?: number } = {}): Promise<{ ts: DecisionEtapa; sql: ResultadoEtapa }> {
    const pedido: PedidoEtapa = { accion, revision: o.revision ?? (await revisionCompra(c, compra)), motivo: o.motivo ?? null, sustitucion: o.sustitucion ?? false };
    const ts = await decisionTs(compra, quien, pedido);
    const a = argsCambiarEtapa(compra, pedido, { perfil_id: quien.id, nombre: quien.nombre });
    const r = await rpc(c, "cambiar_etapa_compra", [a.p_compra, a.p_revision, a.p_accion, a.p_motivo, a.p_sustitucion, a.p_actor as Json], TIPOS_ETAPA);
    expect(r.error).toBeNull();
    return { ts, sql: interpretarResultadoEtapa(r.data) };
  }

  /** TS y SQL coinciden: o los dos aceptan con la misma etapa de llegada, o los dos rechazan con el mismo motivo. */
  function mismo(x: { ts: DecisionEtapa; sql: ResultadoEtapa }): void {
    if (x.ts.ok) {
      expect(x.sql, JSON.stringify(x)).toMatchObject({ ok: true, etapa: x.ts.hacia, en_sustitucion: x.ts.en_sustitucion });
    } else {
      expect(x.sql, JSON.stringify(x)).toMatchObject({ ok: false, motivo: x.ts.motivo });
    }
  }

  const etapaDe = (compra: string) => escalar<string>(c, "select etapa from public.compras where id = $1", [compra]);

  it("el recorrido completo: proponer → JPA → SA → emitir la OC; TS y SQL dicen lo mismo en cada paso y en cada rechazo", async () => {
    const s = await borrador(1);
    expect(await etapaDe(s.compra)).toBe("negociacion");

    // comprador 2 (designado JPA, compra ajena) no propone: solo_compra_propia
    let x = await cambiar(s.compra, gente.c2, "proponer");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "solo_compra_propia" });
    expect(errorDeEtapa("solo_compra_propia").status).toBe(403);
    // aprobar en negociación: transicion_invalida (con la etapa en el detalle)
    x = await cambiar(s.compra, gente.c2, "aprobar_jpa");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "transicion_invalida", detalle: { etapa: "negociacion", accion: "aprobar_jpa" } });
    // revisión vieja
    x = await cambiar(s.compra, gente.c1, "proponer", { revision: 99 });
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "compra_cambio" });

    // el dueño propone
    x = await cambiar(s.compra, gente.c1, "proponer");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: true, etapa: "propuesta", etapa_anterior: "negociacion" });

    // el planner (gestor, no designado JPA) no aprueba JPA: no_es_aprobador; el admin sin motivo en sustitución: motivo_requerido
    x = await cambiar(s.compra, gente.planner, "aprobar_jpa");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "no_es_aprobador" });
    x = await cambiar(s.compra, gente.admin, "aprobar_jpa", { sustitucion: true });
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "motivo_requerido" });
    // un comprador con `sustitucion`: sin_permiso; sustitución en devolver: datos_invalidos (desvío e)
    x = await cambiar(s.compra, gente.c2, "aprobar_jpa", { sustitucion: true, motivo: "x" });
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "sin_permiso" });
    x = await cambiar(s.compra, gente.admin, "devolver", { sustitucion: true, motivo: "x" });
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "datos_invalidos" });

    // comprador 2 aprueba JPA (designado)
    x = await cambiar(s.compra, gente.c2, "aprobar_jpa");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: true, etapa: "aprobacion_jpa", en_sustitucion: false });

    // cuatro ojos: comprador 2 también como SA (lo designamos) → mismo_aprobador
    await c.query("insert into public.compra_aprobadores (paso, perfil_id) values ('sa', $1)", [b.comprador2]);
    x = await cambiar(s.compra, gente.c2, "aprobar_sa");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "mismo_aprobador" });

    // el planner (designado SA) aprueba
    x = await cambiar(s.compra, gente.planner, "aprobar_sa");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: true, etapa: "aprobacion_sa" });

    // en aprobación no se edita la cabecera: en_aprobacion
    const ed = await rpc(c, "editar_compra", [s.compra, await revisionCompra(c, s.compra), { nota: "x" }, null, actor(b.planner, "IT Planner"), null], ["uuid", "integer", "jsonb", "text", "jsonb", "text"]);
    expect(ed.error).toBeNull();
    expect(ed.data).toMatchObject({ ok: false, motivo: "en_aprobacion" });

    // emitir la OC sin número: oc_requerida; con el número del diálogo, se guarda antes (desvío c) y se emite
    const rev = await revisionCompra(c, s.compra);
    const confirmar = (revision: number) =>
      rpc(c, "confirmar_compra", [s.compra, revision, [], null, [], actor(b.planner, "IT Planner"), null], ["uuid", "integer", "jsonb", "text", "jsonb", "jsonb", "text"]);
    expect((await confirmar(rev)).data).toMatchObject({ ok: false, motivo: "oc_requerida" });
    const plan = ocAlEmitir(null, " OC-IT-1 ");
    expect(plan).toEqual({ falta: false, guardar: { antes: null, numero_oc: "OC-IT-1", motivo: null } });
    const g = plan.guardar;
    if (!g) throw new Error("sin plan de OC");
    const oc = argsEditarOc({ compra_id: s.compra, antes: g.antes, numero_oc: g.numero_oc, motivo: g.motivo, actor: { perfil_id: b.planner, nombre: "IT Planner" } });
    const roc = await rpc(c, "editar_oc_compra", [oc.p_compra, oc.p_antes, oc.p_numero_oc, oc.p_motivo, oc.p_actor as Json], ["uuid", "text", "text", "text", "jsonb"]);
    expect(interpretarResultadoOc(roc.data)).toMatchObject({ ok: true });
    expect(await revisionCompra(c, s.compra)).toBe(rev); // editar_oc_compra no sube la revisión
    const emitida = await confirmar(rev);
    expect(emitida.data).toMatchObject({ ok: true });
    expect(await etapaDe(s.compra)).toBe("oc_emitida");
    const acciones = await filas<{ accion: string; hacia: string }>(c, "select accion, hacia from public.compra_etapa_cambios where compra_id = $1 order by revision, created_at, id", [s.compra]);
    expect(acciones.map((a) => a.accion)).toEqual(["proponer", "aprobar_jpa", "aprobar_sa", "emitir_oc"]);

    // ya con OC: cancelar sí; desestimar ya no (transicion_invalida)
    x = await cambiar(s.compra, gente.c1, "desestimar", { motivo: "x" });
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "transicion_invalida" });
  });

  it("devolver, desestimar y la sustitución del admin; el aprobador designado no desestima (R-29); cancelar antes de la OC → usar_desestimar", async () => {
    const s = await borrador(2);
    mismo(await cambiar(s.compra, gente.c1, "proponer"));
    // devolver sin motivo: motivo_requerido; con motivo, el designado JPA (comprador 2, compra ajena) devuelve
    let x = await cambiar(s.compra, gente.c2, "devolver");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "motivo_requerido" });
    x = await cambiar(s.compra, gente.c2, "devolver", { motivo: "Precio fuera de objetivo" });
    mismo(x);
    expect(x.sql).toMatchObject({ ok: true, etapa: "negociacion" });

    // R-29: comprador 2 (designado) no desestima una ajena: sin_permiso (por_aprobador)
    mismo(await cambiar(s.compra, gente.c1, "proponer"));
    x = await cambiar(s.compra, gente.c2, "desestimar", { motivo: "No va" });
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "sin_permiso" });
    expect(x.ts).toMatchObject({ ok: false, motivo: "sin_permiso", por_aprobador: true });
    expect(errorDeEtapa("sin_permiso", { por_aprobador: true }).mensaje).toContain("no desestimarla");

    // el admin aprueba JPA en sustitución, con motivo
    x = await cambiar(s.compra, gente.admin, "aprobar_jpa", { sustitucion: true, motivo: "JPA de vacaciones" });
    mismo(x);
    expect(x.sql).toMatchObject({ ok: true, etapa: "aprobacion_jpa", en_sustitucion: true });
    expect(await escalar<boolean>(c, "select en_sustitucion from public.compra_etapa_cambios where compra_id = $1 and accion = 'aprobar_jpa'", [s.compra])).toBe(true);

    // cancelar antes de la OC: usar_desestimar
    const can = await rpc(c, "cancelar_compra", [s.compra, await revisionCompra(c, s.compra), "No va", actor(b.planner, "IT Planner")], ["uuid", "integer", "text", "jsonb"]);
    expect(can.data).toMatchObject({ ok: false, motivo: "usar_desestimar" });

    // el dueño desestima: terminal, la compra queda cancelada
    x = await cambiar(s.compra, gente.c1, "desestimar", { motivo: "El proveedor desistió" });
    mismo(x);
    expect(x.sql).toMatchObject({ ok: true, etapa: "desestimada" });
    expect(await escalar<string>(c, "select estado from public.compras where id = $1", [s.compra])).toBe("cancelada");
    x = await cambiar(s.compra, gente.c1, "proponer");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "transicion_invalida" });
  });

  it("proponer con una llegada vencida (≤ k') o sin líneas: TS y SQL coinciden y el mensaje lista los meses", async () => {
    const vencida = await borrador(3, { periodo: kp });
    const x = await cambiar(vencida.compra, gente.c1, "proponer");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "llegada_vencida", detalle: { k_prima: kp, entregas: [{ linea_id: vencida.linea, periodo: kp }] } });
    if (x.sql.ok) throw new Error("debía rechazar");
    const e = errorDeEtapa(x.sql.motivo, { accion: "proponer", detalle: x.sql.detalle });
    expect(e.status).toBe(409);
    expect(e.mensaje).toContain("mes ya publicado");

    const sinLineas = await borrador(4);
    await c.query("update public.compra_lineas set activo = false where id = $1", [sinLineas.linea]);
    const y = await cambiar(sinLineas.compra, gente.c1, "proponer");
    mismo(y);
    expect(y.sql).toMatchObject({ ok: false, motivo: "sin_lineas" });
  });

  it("un aprobador desactivado: aprobador_inactivo en TS y en SQL", async () => {
    const s = await borrador(5);
    mismo(await cambiar(s.compra, gente.c1, "proponer"));
    await c.query("update public.perfiles set activo = false where id = $1", [b.comprador2]);
    const x = await cambiar(s.compra, gente.c2, "aprobar_jpa");
    mismo(x);
    expect(x.sql).toMatchObject({ ok: false, motivo: "aprobador_inactivo" });
  });

  it("el trigger ET001 frena un alta que no nace en borrador sin ser carga inicial, y describirErrorDb lo traduce (409)", async () => {
    await c.query("savepoint et");
    let codigo = "";
    let mensaje = "";
    try {
      await c.query("insert into public.compras (proveedor_id, origen, estado, fecha_compra, confirmada_at) values ($1, 'comprador', 'confirmada', date '2026-09-10', now())", [b.proveedor]);
    } catch (e) {
      const x = e as { code?: string; message?: string };
      codigo = x.code ?? "";
      mensaje = x.message ?? "";
    }
    await c.query("rollback to savepoint et");
    expect(codigo).toBe("ET001");
    const d = describirErrorDb(codigo, mensaje);
    expect(d.status).toBe(409);
    expect(d.mensaje.length).toBeGreaterThan(0);
  });

  it("reprogramar_compra_suelta en modo previa_oc con las partes de partesPreviaOc: mueve la parte suelta sin cambiar la etapa; no_previa_oc, solo_compra_propia, sigue_vencida, sin_suelto", async () => {
    const s = await borrador(6);
    mismo(await cambiar(s.compra, gente.c1, "proponer"));
    const hacia = mesDesde(3);
    const sel = partesPreviaOc([s.entrega], [{ entrega_id: s.entrega, linea_id: s.linea, periodo: mesDesde(2), suelto: 100 }]);
    if (!sel.ok) throw new Error("partes");
    const plan = async (periodo: Mes, extra: Record<string, unknown> = {}) => ({
      modo: "previa_oc",
      compra_id: s.compra,
      revision: await revisionCompra(c, s.compra),
      periodo,
      motivo: "El proveedor adelanta",
      causa: "produccion",
      k_prima: kp,
      movimientos: sel.partes,
      repartos: [],
      entregas: [{ linea_id: s.linea, periodo, unidades: 100 }],
      ...extra,
    });
    const repro = async (p: Record<string, unknown>, quien: Persona) => rpc(c, "reprogramar_compra_suelta", [p as Json, actor(quien.id, quien.nombre)], ["jsonb", "jsonb"]);

    expect((await repro(await plan(hacia), gente.c2)).data).toMatchObject({ ok: false, motivo: "solo_compra_propia" });
    expect((await repro(await plan(kp), gente.c1)).data).toMatchObject({ ok: false, motivo: "sigue_vencida" });
    const ok = await repro(await plan(hacia), gente.c1);
    expect(ok.error).toBeNull();
    expect(ok.data).toMatchObject({ ok: true, modo: "previa_oc", etapa: "propuesta", hacia, unidades: 100 });
    expect(await etapaDe(s.compra)).toBe("propuesta");
    expect(await escalar<string>(c, "select to_char(periodo, 'YYYY-MM') from public.compra_linea_entregas where linea_id = $1", [s.linea])).toBe(hacia);

    // entera en un embarque: sin_suelto (lo frena antes partesPreviaOc con suelto 0, y la función bajo candado)
    const [ent] = await filas<{ id: string }>(c, "select id from public.compra_linea_entregas where linea_id = $1", [s.linea]);
    const emb = await rpc(c, "guardar_embarque", [{ nombre: "IT ET", tipo: "importacion", fecha_llegada_estimada: `${mesDesde(4)}-15` }, null, actor(b.admin, "IT Admin")], ["jsonb", "integer", "jsonb"]);
    await c.query("insert into public.compra_entrega_asignaciones (entrega_id, embarque_id, unidades) values ($1, $2, 100)", [ent.id, emb.data?.embarque_id]);
    expect(partesPreviaOc([ent.id], [{ entrega_id: ent.id, linea_id: s.linea, periodo: hacia, suelto: 0 }])).toMatchObject({ ok: false, motivo: "sin_suelto" });
    const otra = await repro({ ...(await plan(mesDesde(4))), movimientos: [{ linea_id: s.linea, entrega_id: ent.id, unidades: 100 }] }, gente.c1);
    expect(otra.data).toMatchObject({ ok: false, motivo: "sin_suelto" });

    // con la OC emitida: no_previa_oc
    const conOc = await sembrarCompra(c, b, { n: 7, referencia: "ET-7", estado: "confirmada", periodo: `${mesDesde(2)}-01` });
    const r = await repro({ ...(await plan(hacia)), compra_id: conOc.compra, revision: await revisionCompra(c, conOc.compra), movimientos: [{ linea_id: conOc.linea, entrega_id: conOc.entrega, unidades: 100 }] }, gente.planner);
    expect(r.data).toMatchObject({ ok: false, motivo: "no_previa_oc" });
  });

  it("servicios de aprobadores y del resumen sobre la base real: guardar (reemplaza el paso), 404/409, listar (candidatos solo al admin) y resumen R-18", async () => {
    const { guardarAprobadores, listarAprobadores, resumenAprobaciones } = await import("@/lib/compras/servicio");
    const d = clienteSupabasePg() as unknown as Db;
    const admin = { id: b.admin, nombre: "IT Admin", rol: "admin" as const };
    const planner = { id: b.planner, nombre: "IT Planner", rol: "planner" as const };

    conexion.escrituras = true;
    // JPA pasa de [comprador 2] a [comprador 1, admin]
    const g = await guardarAprobadores(d, admin, { paso: "jpa", perfil_ids: [b.comprador1, b.admin] });
    expect(g.respuesta).toBeNull();
    expect(g.data?.jpa.map((a) => a.perfil_id).sort()).toEqual([b.comprador1, b.admin].sort());
    expect(g.data?.sa.map((a) => a.perfil_id)).toEqual([b.planner]);
    expect(await contar(c, "compra_aprobadores", "paso = 'jpa' and perfil_id = $1", [b.comprador2])).toBe(0);
    // repetir el mismo conjunto no duplica
    expect((await guardarAprobadores(d, admin, { paso: "jpa", perfil_ids: [b.comprador1, b.admin] })).respuesta).toBeNull();
    expect(await contar(c, "compra_aprobadores", "paso = 'jpa'")).toBe(2);
    // un perfil que no existe: 404; uno desactivado (nuevo en el paso): 409; nada cambia
    const inexistente = "00000000-0000-4000-8000-999999999999";
    expect((await guardarAprobadores(d, admin, { paso: "sa", perfil_ids: [inexistente] })).respuesta?.status).toBe(404);
    await c.query("update public.perfiles set activo = false where id = $1", [b.comprador2]);
    expect((await guardarAprobadores(d, admin, { paso: "sa", perfil_ids: [b.planner, b.comprador2] })).respuesta?.status).toBe(409);
    expect(await contar(c, "compra_aprobadores", "paso = 'sa'")).toBe(1);
    // vaciar el paso
    expect((await guardarAprobadores(d, admin, { paso: "sa", perfil_ids: [] })).data?.sa).toEqual([]);
    conexion.escrituras = false;

    const vistaPlanner = await listarAprobadores(d, planner);
    expect(vistaPlanner.data?.candidatos).toEqual([]);
    // seguridad B1: el correo de los aprobadores solo viaja al admin
    expect(vistaPlanner.data?.jpa.length).toBe(2);
    expect(vistaPlanner.data?.jpa.every((a) => !("email" in a) && typeof a.nombre === "string")).toBe(true);
    const vistaAdmin = await listarAprobadores(d, admin);
    expect(vistaAdmin.data?.jpa.every((a) => typeof a.email === "string" && a.email.includes("@"))).toBe(true);
    expect(vistaAdmin.data?.candidatos.some((p) => p.id === b.admin)).toBe(true);
    expect(vistaAdmin.data?.candidatos.some((p) => p.id === b.comprador2)).toBe(false); // desactivado

    // resumen: una compra en propuesta espera a los JPA (comprador 1 y admin); por_etapa cuenta todas
    await c.query("update public.perfiles set activo = true where id = $1", [b.comprador2]);
    const s = await borrador(8, { perfil: b.comprador2 });
    mismo(await cambiar(s.compra, gente.c2, "proponer"));
    const rC1 = await resumenAprobaciones(d, { id: b.comprador1, nombre: "IT Comprador 1", rol: "comprador" });
    expect(rC1.respuesta).toBeNull();
    expect(rC1.data?.mias.jpa).toBe(await contar(c, "compras", "estado = 'borrador' and etapa = 'propuesta'"));
    expect(rC1.data?.por_emitir).toBe(0);
    expect(rC1.data?.por_etapa.propuesta).toBe(await contar(c, "compras", "etapa = 'propuesta'"));
    expect(rC1.data?.por_etapa.oc_emitida).toBe(await contar(c, "compras", "etapa = 'oc_emitida'"));
    const rPl = await resumenAprobaciones(d, planner);
    expect(rPl.data?.mias).toEqual({ jpa: 0, sa: 0 });
    expect(rPl.data?.por_emitir).toBe(await contar(c, "compras", "estado = 'borrador' and etapa = 'aprobacion_sa'"));
  });
  it("servicio cambiarEtapa / cancelarCompra sobre la base real: los rechazos se deciden antes de escribir y se traducen a HTTP", async () => {
    // (El éxito relee la compra con `leerCompra`, que usa selects embebidos que este cliente no traduce: el éxito de la función ya está
    // cubierto arriba al nivel RPC y por las pruebas de handlers con la base falsa.)
    const { cambiarEtapa, cancelarCompra } = await import("@/lib/compras/servicio");
    const { cambiarEtapaSchema } = await import("@/lib/compras/esquemas");
    const d = clienteSupabasePg() as unknown as Db;
    const c1 = { id: b.comprador1, nombre: "IT Comprador 1", rol: "comprador" as const };
    const c2 = { id: b.comprador2, nombre: "IT Comprador 2", rol: "comprador" as const };
    const cuerpo = async (compra: string, x: Record<string, unknown>) => cambiarEtapaSchema.parse({ revision: await revisionCompra(c, compra), ...x });
    const s = await borrador(9);

    // un comprador con una ajena: 403 solo_compra_propia, sin llamar a la función (no hay fila nueva)
    const ajena = await cambiarEtapa(d, c2, s.compra, await cuerpo(s.compra, { accion: "proponer" }));
    expect(ajena.respuesta?.status).toBe(403);
    expect(await ajena.respuesta?.json()).toMatchObject({ codigo: "solo_compra_propia" });
    expect(await contar(c, "compra_etapa_cambios", "compra_id = $1", [s.compra])).toBe(0);

    mismo(await cambiar(s.compra, gente.c1, "proponer"));

    // el aprobador JPA (comprador 2) no desestima: 403 con el mensaje de R-29
    const r29 = await cambiarEtapa(d, c2, s.compra, await cuerpo(s.compra, { accion: "desestimar", motivo: "No va" }));
    expect(r29.respuesta?.status).toBe(403);
    expect(await r29.respuesta?.json()).toMatchObject({ codigo: "sin_permiso", error: expect.stringContaining("no desestimarla") });

    // aprobar SA en propuesta: 409 transicion_invalida con la etapa en el mensaje
    const salto = await cambiarEtapa(d, { id: b.planner, nombre: "IT Planner", rol: "planner" }, s.compra, await cuerpo(s.compra, { accion: "aprobar_sa" }));
    expect(salto.respuesta?.status).toBe(409);
    expect(await salto.respuesta?.json()).toMatchObject({ codigo: "transicion_invalida", error: expect.stringContaining("«Propuesta»") });

    // revisión vieja: 409 compra_cambio
    const vieja = await cambiarEtapa(d, c2, s.compra, cambiarEtapaSchema.parse({ revision: 0, accion: "aprobar_jpa" }));
    expect(vieja.respuesta?.status).toBe(409);
    expect(await vieja.respuesta?.json()).toMatchObject({ codigo: "compra_cambio" });

    // cancelar antes de la OC: 409 usar_desestimar
    const can = await cancelarCompra(d, c1, s.compra, { revision: await revisionCompra(c, s.compra), motivo: "No va" });
    expect(can.respuesta?.status).toBe(409);
    expect(await can.respuesta?.json()).toMatchObject({ codigo: "usar_desestimar" });
    expect(await etapaDe(s.compra)).toBe("propuesta");
  });
});
