import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  HAY_BASE,
  abrir,
  abrirConTransaccion,
  cerrarConRollback,
  contar,
  escalar,
  esperarBloqueo,
  filas,
  pendiente,
  pidDe,
  revisionCompra,
  rpc,
  rpcEnTransaccion,
  sembrarBase,
  sembrarCompra,
  type Base,
  type Json,
} from "./ayudas";
import { clienteSupabasePg, conexion } from "./cliente-pg";
import { argsCambiarEtapa, interpretarResultadoEtapa } from "@/lib/compras/etapas";
import {
  argsRegistrarEnvioSa,
  argsRegistrarRespuestaSa,
  argsReservarEnvioSa,
  errorDeCorreoSa,
  interpretarResultadoEnvioSa,
  interpretarResultadoReservaSa,
  interpretarResultadoRespuestaSa,
  TOPE_FALLOS_POR_HORA,
  validarFechaRespuesta,
  type DetalleEnvioSa,
} from "@/lib/compras/etapas-correo";
import { describirErrorDb } from "@/lib/api/errores-db";
import type { AccionEtapa } from "@/lib/compras/tipos";
import type { Db } from "@/lib/proyeccion/servicio-base";

/**
 * 08h §12 · «Aprobación de SA por correo» contra el Postgres real (con la `0054` enmendada):
 *   * R-30: el `PUT` de aprobadores con `[]` (servicio `guardarAprobadores` → `reemplazarAprobadores`) NO borra a los SA externos.
 *   * Altas y bajas de externos por el servicio; el trigger ET002 (`email_de_usuario`, `externo_solo_sa`) y el único `(paso, email)`
 *     traducidos por `describirErrorDb` (`externo_repetido`).
 *   * `argsRegistrarEnvioSa` → `registrar_envio_correo_sa` → `interpretarResultadoEnvioSa`: el automático con el actor = aprobador JPA
 *     (comprador) y la revisión de la aprobación; declarados; `sin_sa_externo`, `no_espera_sa`, `sin_permiso` y «@» rechazado.
 *     Los canales del servicio exigen un intento reservado (`intento_invalido` si no cuadra) y lo cierran con el evento.
 *   * `argsReservarEnvioSa` → `reservar_envio_correo_sa` → `interpretarResultadoReservaSa`: permisos, freno de 10 minutos por ronda
 *     (en vuelo, tras un enviado, no tras un fallido) y tope de fallos por hora; y la carrera REAL de dos «Enviar ahora» (dos conexiones).
 *   * `argsRegistrarRespuestaSa` → `registrar_respuesta_sa_correo` → `interpretarResultadoRespuestaSa`: sin envío registrado se acepta
 *     (QA n.º 1: es un aviso en pantalla, `revision_enviada` nula), fecha futura y anterior a JPA (con `validarFechaRespuesta` diciendo
 *     lo mismo), `externo_con_cuenta`, comprador `sin_permiso`, y la fila `por_correo`.
 * Cada prueba hace `rollback`, salvo la de la carrera (datos confirmados en la base clonada, con su propio `ns`). Datos inventados.
 */

const NS = 1812;
const TIPOS_ETAPA = ["uuid", "integer", "text", "text", "boolean", "jsonb"];
const TIPOS_ENVIO = ["uuid", "integer", "jsonb", "jsonb"];
const TIPOS_RESPUESTA = ["uuid", "integer", "text", "uuid", "timestamptz", "text", "jsonb"];
const TIPOS_RESERVA = ["uuid", "integer", "text", "jsonb"];
const EXTERNO = { nombre: "Rosa Externa IT", email: "rosa.it@externo.invalid" };

type Persona = { id: string; nombre: string };

describe.skipIf(!HAY_BASE)("08h §12 · correo a SA contra Postgres", () => {
  let c: Client;
  let b: Base;
  let gente: { admin: Persona; planner: Persona; c1: Persona; c2: Persona };
  let externoId: string;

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
    const kEsperado = await escalar<string>(c, "select to_char(date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month', 'YYYY-MM-DD')");
    if ((await contar(c, "cargas_venta_stock", "periodo = $1::date and estado = 'publicada'", [kEsperado])) === 0) {
      await c.query("insert into public.cargas_venta_stock (periodo, estado, publicada_at) values ($1::date, 'publicada', now())", [kEsperado]);
    }
    // JPA: comprador 2; SA: planner (usuario) y un externo.
    await c.query("insert into public.compra_aprobadores (paso, perfil_id) values ('jpa', $1), ('sa', $2)", [b.comprador2, b.planner]);
    externoId = await escalar<string>(c, "insert into public.compra_aprobadores (paso, nombre, email) values ('sa', $1, $2) returning id", [EXTERNO.nombre, EXTERNO.email]);
  });
  afterEach(async () => {
    conexion.c = null;
    conexion.escrituras = false;
    await cerrarConRollback(c);
  });

  const periodoFuturo = async () =>
    escalar<string>(c, "select to_char(date_trunc('month', (now() at time zone 'America/Lima')::date) + interval '2 month', 'YYYY-MM-DD')");

  async function cambiar(compra: string, quien: Persona, accion: AccionEtapa) {
    const a = argsCambiarEtapa(compra, { accion, revision: await revisionCompra(c, compra), motivo: null, sustitucion: false }, { perfil_id: quien.id, nombre: quien.nombre });
    const r = await rpc(c, "cambiar_etapa_compra", [a.p_compra, a.p_revision, a.p_accion, a.p_motivo, a.p_sustitucion, a.p_actor as Json], TIPOS_ETAPA);
    expect(r.error).toBeNull();
    return interpretarResultadoEtapa(r.data);
  }

  /** Una compra de comprador 1 aprobada por JPA (comprador 2): `{ compra, revision }` con la revisión que dejó la aprobación. */
  async function enJpa(n: number) {
    const s = await sembrarCompra(c, b, { n, referencia: `SA-${n}`, estado: "borrador", perfil: b.comprador1, periodo: await periodoFuturo() });
    expect(await cambiar(s.compra, gente.c1, "proponer")).toMatchObject({ ok: true });
    const r = await cambiar(s.compra, gente.c2, "aprobar_jpa");
    expect(r).toMatchObject({ ok: true, etapa: "aprobacion_jpa" });
    if (!r.ok) throw new Error("no se aprobó JPA");
    return { compra: s.compra, revision: r.revision };
  }

  const detalle = (o: Partial<DetalleEnvioSa> = {}): DetalleEnvioSa => ({
    canal: "automatico",
    resultado: "enviado",
    formato: "SA-1",
    para: [EXTERNO.nombre],
    cc: ["IT Comprador 1", "IT Comprador 2"],
    mensaje_id: "msg_it_1",
    lineas: 1,
    total: { unidades: 100, costo: 3000, moneda: "PEN" },
    huella: "a".repeat(64),
    ...o,
  });

  /** Un intento «enviando» puesto a mano (como dueño), para probar el registro sin pasar por la reserva. */
  async function intentoDirecto(compra: string, revision: number, canal: "automatico" | "reenvio", perfil: string): Promise<string> {
    return escalar<string>(c, "insert into public.compra_correo_sa_intentos (compra_id, canal, revision, perfil_id) values ($1, $2, $3, $4) returning id", [compra, canal, revision, perfil]);
  }

  async function reservar(compra: string, revision: number, canal: "automatico" | "reenvio", quien: Persona) {
    const a = argsReservarEnvioSa(compra, revision, canal, { perfil_id: quien.id, nombre: quien.nombre });
    const r = await rpc(c, "reservar_envio_correo_sa", [a.p_compra, a.p_revision, a.p_canal, a.p_actor as Json], TIPOS_RESERVA);
    expect(r.error).toBeNull();
    return { raw: r.data as Record<string, unknown>, r: interpretarResultadoReservaSa(r.data) };
  }

  /** Registra un envío; en los canales del servicio, si el detalle no trae intento, pone uno «enviando» que cuadre. */
  async function registrarEnvio(compra: string, revision: number, d0: DetalleEnvioSa, quien: Persona) {
    const servicio = d0.canal === "automatico" || d0.canal === "reenvio";
    const d = servicio && d0.intento === undefined ? { ...d0, intento: await intentoDirecto(compra, revision, d0.canal as "automatico" | "reenvio", quien.id) } : d0;
    const a = argsRegistrarEnvioSa(compra, revision, d, { perfil_id: quien.id, nombre: quien.nombre });
    const r = await rpc(c, "registrar_envio_correo_sa", [a.p_compra, a.p_revision, a.p_detalle as unknown as Json, a.p_actor as Json], TIPOS_ENVIO);
    expect(r.error).toBeNull();
    return interpretarResultadoEnvioSa(r.data);
  }

  async function registrarRespuesta(compra: string, quien: Persona, o: { respuesta?: "aprobar" | "devolver"; aprobador?: string; at?: string; nota?: string; revision?: number } = {}) {
    const a = argsRegistrarRespuestaSa(
      compra,
      { revision: o.revision ?? (await revisionCompra(c, compra)), respuesta: o.respuesta ?? "aprobar", aprobador_id: o.aprobador ?? externoId, respuesta_at: o.at ?? new Date().toISOString(), nota: o.nota ?? "OK por correo" },
      { perfil_id: quien.id, nombre: quien.nombre },
    );
    const r = await rpc(c, "registrar_respuesta_sa_correo", [a.p_compra, a.p_revision, a.p_respuesta, a.p_aprobador, a.p_respuesta_at, a.p_nota, a.p_actor as Json], TIPOS_RESPUESTA);
    expect(r.error).toBeNull();
    return { raw: r.data, r: interpretarResultadoRespuestaSa(r.data) };
  }

  it("R-30: el PUT de SA con [] (servicio) quita a los usuarios y conserva al externo; con otra lista tampoco lo toca", async () => {
    const { guardarAprobadores } = await import("@/lib/compras/servicio");
    const d = clienteSupabasePg() as unknown as Db;
    const admin = { id: b.admin, nombre: "IT Admin", rol: "admin" as const };
    conexion.escrituras = true;
    const g = await guardarAprobadores(d, admin, { paso: "sa", perfil_ids: [] });
    expect(g.respuesta).toBeNull();
    expect(g.data?.sa).toEqual([]);
    expect(g.data?.externos_sa.map((x) => x.id)).toEqual([externoId]);
    expect(await contar(c, "compra_aprobadores", "paso = 'sa' and perfil_id is null")).toBe(1);
    expect((await guardarAprobadores(d, admin, { paso: "sa", perfil_ids: [b.admin] })).data?.externos_sa).toHaveLength(1);
    expect(await contar(c, "compra_aprobadores", "id = $1", [externoId])).toBe(1);
  });

  it("altas y bajas de externos por el servicio: 409 email_de_usuario (ET002), 409 externo_repetido, baja solo de filas externas", async () => {
    const { agregarExternoSa, quitarExternoSa, listarAprobadores } = await import("@/lib/compras/servicio");
    const d = clienteSupabasePg() as unknown as Db;
    const admin = { id: b.admin, nombre: "IT Admin", rol: "admin" as const };
    conexion.escrituras = true;
    const alta = await agregarExternoSa(d, admin, { paso: "sa", nombre: "Luis Externo IT", email: "luis.it@externo.invalid" });
    expect(alta.respuesta).toBeNull();
    expect(alta.data?.externos_sa.map((x) => x.email).sort()).toEqual(["luis.it@externo.invalid", EXTERNO.email]);
    // El correo de un perfil (en otra caja): el trigger ET002 lo frena y describirErrorDb lo traduce.
    const email = await escalar<string>(c, "select email from public.perfiles where id = $1", [b.planner]);
    const deUsuario = await agregarExternoSa(d, admin, { paso: "sa", nombre: "Planner", email: email.toLowerCase() });
    expect(deUsuario.respuesta?.status).toBe(409);
    expect(await deUsuario.respuesta?.json()).toMatchObject({ codigo: "email_de_usuario" });
    const repetido = await agregarExternoSa(d, admin, { paso: "sa", nombre: "Otra", email: EXTERNO.email });
    expect(await repetido.respuesta?.json()).toMatchObject({ codigo: "externo_repetido" });
    // La baja con el id de una designación de usuario no borra nada (404).
    const idPlanner = await escalar<string>(c, "select id from public.compra_aprobadores where perfil_id = $1", [b.planner]);
    const mal = await quitarExternoSa(d, admin, idPlanner);
    expect(mal.respuesta?.status).toBe(404);
    expect(await contar(c, "compra_aprobadores", "id = $1", [idPlanner])).toBe(1);
    const baja = await quitarExternoSa(d, admin, externoId);
    expect(baja.respuesta).toBeNull();
    expect(baja.data?.externos_sa.map((x) => x.email)).toEqual(["luis.it@externo.invalid"]);
    conexion.escrituras = false;
    // El planner los ve por nombre, sin correo.
    const vista = await listarAprobadores(d, { id: b.planner, nombre: "IT Planner", rol: "planner" });
    expect(vista.data?.externos_sa).toEqual([expect.objectContaining({ nombre: "Luis Externo IT", externo: true })]);
    expect(JSON.stringify(vista.data?.externos_sa)).not.toContain("@");
  });

  it("ET002 y el único (paso, email) directos en la base, traducidos por describirErrorDb", async () => {
    const insertar = async (sql: string, params: unknown[]) => {
      await c.query("savepoint x");
      try {
        await c.query(sql, params);
        await c.query("release savepoint x");
        return null;
      } catch (e) {
        await c.query("rollback to savepoint x");
        const x = e as { code?: string; message?: string; detail?: string };
        return describirErrorDb(x.code ?? "", x.message ?? "", x.detail ?? null);
      }
    };
    expect(await insertar("insert into public.compra_aprobadores (paso, nombre, email) values ('jpa', 'Xavier', 'x.it@externo.invalid')", [])).toMatchObject({ status: 400, codigo: "externo_solo_sa" });
    const email = await escalar<string>(c, "select lower(email) from public.perfiles where id = $1", [b.comprador1]);
    expect(await insertar("insert into public.compra_aprobadores (paso, nombre, email) values ('sa', 'Xavier', $1)", [email])).toMatchObject({ status: 409, codigo: "email_de_usuario" });
    expect(await insertar("insert into public.compra_aprobadores (paso, nombre, email) values ('sa', 'Yolanda', $1)", [EXTERNO.email])).toMatchObject({ status: 409, codigo: "externo_repetido" });
  });

  it("registrar_envio_correo_sa: el automático con el actor JPA (comprador) y la revisión de la aprobación; sin nombres con «@»; otro actor o revisión → sin_permiso", async () => {
    const s = await enJpa(1);
    // Otro actor (el creador) o la revisión equivocada: sin_permiso.
    expect(await registrarEnvio(s.compra, s.revision, detalle(), gente.c1)).toMatchObject({ ok: false, motivo: "sin_permiso" });
    expect(await registrarEnvio(s.compra, s.revision - 1, detalle(), gente.c2)).toMatchObject({ ok: false, motivo: "sin_permiso" });
    // El aprobador JPA con la revisión de su aprobación: ok, sin subir la revisión.
    const ok = await registrarEnvio(s.compra, s.revision, detalle(), gente.c2);
    expect(ok).toMatchObject({ ok: true, revision: s.revision });
    expect(await revisionCompra(c, s.compra)).toBe(s.revision);
    const [ev] = await filas<{ despues: Record<string, unknown>; usuario_nombre: string }>(c, "select despues, usuario_nombre from public.compra_eventos where compra_id = $1 and accion = 'enviar_sa_correo'", [s.compra]);
    expect(ev.despues).toMatchObject({ canal: "automatico", resultado: "enviado", para: [EXTERNO.nombre], revision: s.revision, mensaje_id: "msg_it_1" });
    expect(JSON.stringify(ev.despues)).not.toContain("@");
    // Un fallido con su error.
    expect(await registrarEnvio(s.compra, s.revision, detalle({ resultado: "fallido", mensaje_id: undefined, error: { codigo: "tiempo_agotado", detalle: "no respondió" } }), gente.c2)).toMatchObject({ ok: true });
    // La base rechaza un «@» en para/cc (lo evita `nombreParaRegistro`, aquí se salta a propósito).
    const intentoCrudo = await intentoDirecto(s.compra, s.revision, "automatico", b.comprador2);
    const crudo = await rpc(c, "registrar_envio_correo_sa", [s.compra, s.revision, { ...detalle(), para: [EXTERNO.email], intento: intentoCrudo } as unknown as Json, { perfil_id: b.comprador2, nombre: "IT Comprador 2" }], TIPOS_ENVIO);
    expect(crudo.data).toMatchObject({ ok: false, motivo: "datos_invalidos" });
    // Con argsRegistrarEnvioSa el mismo correo llega como nombre.
    expect(await registrarEnvio(s.compra, s.revision, detalle({ para: [EXTERNO.email] }), gente.c2)).toMatchObject({ ok: true });
  });

  it("registrar_envio_correo_sa declarado: gestor con revisión vigente; el comprador sin_permiso; fuera de JPA no_espera_sa; sin externo sin_sa_externo; revisión vieja compra_cambio", async () => {
    const s = await enJpa(2);
    const decl = detalle({ canal: "mailto", resultado: "declarado", mensaje_id: undefined, huella: undefined });
    expect(await registrarEnvio(s.compra, s.revision, decl, gente.c2)).toMatchObject({ ok: false, motivo: "sin_permiso" });
    expect(await registrarEnvio(s.compra, s.revision - 1, decl, gente.planner)).toMatchObject({ ok: false, motivo: "compra_cambio" });
    expect(await registrarEnvio(s.compra, s.revision, decl, gente.planner)).toMatchObject({ ok: true });
    const neg = await sembrarCompra(c, b, { n: 3, referencia: "SA-3", estado: "borrador", perfil: b.comprador1, periodo: await periodoFuturo() });
    const fuera = await registrarEnvio(neg.compra, await revisionCompra(c, neg.compra), decl, gente.planner);
    expect(fuera).toMatchObject({ ok: false, motivo: "no_espera_sa", etapa: "negociacion" });
    expect(errorDeCorreoSa(fuera.ok ? "desconocido" : fuera.motivo, { etapa: fuera.ok ? null : fuera.etapa }).mensaje).toContain("«Negociación»");
    await c.query("delete from public.compra_aprobadores where id = $1", [externoId]);
    expect(await registrarEnvio(s.compra, s.revision, decl, gente.planner)).toMatchObject({ ok: false, motivo: "sin_sa_externo" });
  });

  it("registrar_respuesta_sa_correo: comprador → sin_permiso; fecha futura y anterior a JPA (TS dice lo mismo); externo con cuenta; el planner aprueba con fila por_correo", async () => {
    const s = await enJpa(4);
    expect(await registrarEnvio(s.compra, s.revision, detalle(), gente.c2)).toMatchObject({ ok: true });
    expect((await registrarRespuesta(s.compra, gente.c2)).r).toMatchObject({ ok: false, motivo: "sin_permiso" });

    const [cp] = await filas<{ etapa_desde: string; ahora: string }>(c, "select (select etapa_desde from public.compras where id = $1)::text as etapa_desde, now()::text as ahora", [s.compra]);
    const ahora = Date.parse(cp.ahora);
    const ctx = { ahora_ms: ahora, etapa_desde: cp.etapa_desde };
    const futura = new Date(ahora + 10 * 60_000).toISOString();
    expect(validarFechaRespuesta(futura, ctx)?.causa).toBe("futura");
    expect((await registrarRespuesta(s.compra, gente.planner, { at: futura })).r).toMatchObject({ ok: false, motivo: "fecha_respuesta_invalida", fecha: { causa: "futura" } });
    const antes = new Date(Date.parse(cp.etapa_desde) - 2 * 60_000).toISOString();
    expect(validarFechaRespuesta(antes, ctx)?.causa).toBe("anterior_a_jpa");
    const rAntes = await registrarRespuesta(s.compra, gente.planner, { at: antes });
    expect(rAntes.r).toMatchObject({ ok: false, motivo: "fecha_respuesta_invalida", fecha: { causa: "anterior_a_jpa" } });
    if (!rAntes.r.ok) expect(rAntes.r.fecha?.limite).toBeTruthy();

    // Nota vacía; aprobador que no es externo (la designación del planner).
    expect((await registrarRespuesta(s.compra, gente.planner, { nota: "  " })).r).toMatchObject({ ok: false, motivo: "motivo_requerido" });
    const idPlanner = await escalar<string>(c, "select id from public.compra_aprobadores where perfil_id = $1", [b.planner]);
    expect((await registrarRespuesta(s.compra, gente.planner, { aprobador: idPlanner })).r).toMatchObject({ ok: false, motivo: "no_es_aprobador" });

    // Cuatro ojos: si un perfil pasa a tener el correo del externo → externo_con_cuenta.
    const emailAdmin = await escalar<string>(c, "select email from public.perfiles where id = $1", [b.admin]);
    await c.query("update public.perfiles set email = $1 where id = $2", [EXTERNO.email, b.admin]);
    expect((await registrarRespuesta(s.compra, gente.planner)).r).toMatchObject({ ok: false, motivo: "externo_con_cuenta" });
    await c.query("update public.perfiles set email = $1 where id = $2", [emailAdmin, b.admin]);

    // El planner anota el OK: la compra pasa a «Aprobación SA» con la fila por_correo.
    const ok = await registrarRespuesta(s.compra, gente.planner, { nota: "  OK de Rosa  " });
    expect(ok.r).toMatchObject({ ok: true, etapa: "aprobacion_sa", revision: s.revision + 1, revision_enviada: s.revision });
    const [fila] = await filas<{ accion: string; por_correo: boolean; aprobador_nombre: string; motivo: string; perfil_id: string; respuesta_at: string | null }>(
      c,
      "select accion, por_correo, aprobador_nombre, motivo, perfil_id, respuesta_at::text from public.compra_etapa_cambios where compra_id = $1 order by revision desc limit 1",
      [s.compra],
    );
    expect(fila).toMatchObject({ accion: "aprobar_sa", por_correo: true, aprobador_nombre: EXTERNO.nombre, motivo: "OK de Rosa", perfil_id: b.planner });
    expect(fila.respuesta_at).not.toBeNull();
    // Otra vez con la misma revisión: compra_cambio.
    expect((await registrarRespuesta(s.compra, gente.planner, { revision: s.revision })).r).toMatchObject({ ok: false, motivo: "compra_cambio" });
  });

  it("devolver por correo reinicia la ronda: la compra vuelve a «Negociación» y un envío de la ronda anterior no sirve para la siguiente", async () => {
    const s = await enJpa(5);
    expect(await registrarEnvio(s.compra, s.revision, detalle(), gente.c2)).toMatchObject({ ok: true });
    const dev = await registrarRespuesta(s.compra, gente.admin, { respuesta: "devolver", nota: "Bajar 50 u" });
    expect(dev.r).toMatchObject({ ok: true, etapa: "negociacion" });
    expect(await cambiar(s.compra, gente.c1, "proponer")).toMatchObject({ ok: true });
    expect(await cambiar(s.compra, gente.c2, "aprobar_jpa")).toMatchObject({ ok: true });
    // En la transacción de la prueba `now()` no avanza (el envío y la nueva ronda tendrían el mismo instante; `compra_eventos` es
    // inmutable): la nueva ronda se fecha un minuto después, como pasaría en la vida real.
    await c.query("update public.compras set etapa_desde = now() + interval '1 minute' where id = $1", [s.compra]);
    // Sin envío en esta ronda el OK se anota igual (QA n.º 1), sin revisión enviada; antes de la nueva aprobación JPA, no.
    const despues = await escalar<string>(c, "select to_char((now() + interval '2 minutes') at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')");
    expect((await registrarRespuesta(s.compra, gente.planner)).r).toMatchObject({ ok: false, motivo: "fecha_respuesta_invalida", fecha: { causa: "anterior_a_jpa" } });
    expect((await registrarRespuesta(s.compra, gente.planner, { at: despues })).r).toMatchObject({ ok: true, etapa: "aprobacion_sa", revision_enviada: null });
  });

  it("QA n.º 1: el OK sin ningún envío registrado se acepta (la pantalla avisa); revision_enviada nula y la fila por_correo", async () => {
    const s = await enJpa(6);
    expect(await contar(c, "compra_eventos", "compra_id = $1 and accion = 'enviar_sa_correo'", [s.compra])).toBe(0);
    const ok = await registrarRespuesta(s.compra, gente.planner, { nota: "Lo mandé desde el celular" });
    expect(ok.r).toMatchObject({ ok: true, etapa: "aprobacion_sa", revision: s.revision + 1, revision_enviada: null });
    expect(JSON.stringify(ok.raw)).not.toMatch(/sin_envio_sa|anterior_al_envio/);
  });

  it("registrar_envio_correo_sa del servicio: sin intento → datos_invalidos; intento de otra compra, canal, revisión, perfil o ya cerrado → intento_invalido; el ok lo cierra con su evento", async () => {
    const s = await enJpa(7);
    const otra = await enJpa(8);
    const sinIntento = argsRegistrarEnvioSa(s.compra, s.revision, detalle(), { perfil_id: b.comprador2, nombre: "IT Comprador 2" });
    const r0 = await rpc(c, "registrar_envio_correo_sa", [sinIntento.p_compra, sinIntento.p_revision, sinIntento.p_detalle as unknown as Json, sinIntento.p_actor as Json], TIPOS_ENVIO);
    expect(r0.data).toMatchObject({ ok: false, motivo: "datos_invalidos" });
    for (const malo of [
      await intentoDirecto(otra.compra, otra.revision, "automatico", b.comprador2),
      await intentoDirecto(s.compra, s.revision, "reenvio", b.comprador2),
      await intentoDirecto(s.compra, s.revision + 1, "automatico", b.comprador2),
      await intentoDirecto(s.compra, s.revision, "automatico", b.planner),
      "00000000-0000-4000-8000-00000000dead",
    ]) {
      const r = await registrarEnvio(s.compra, s.revision, detalle({ intento: malo }), gente.c2);
      expect(r, malo).toMatchObject({ ok: false, motivo: "intento_invalido" });
      expect(errorDeCorreoSa("intento_invalido").status).toBe(500);
    }
    const bueno = await intentoDirecto(s.compra, s.revision, "automatico", b.comprador2);
    const ok = await registrarEnvio(s.compra, s.revision, detalle({ intento: bueno }), gente.c2);
    expect(ok).toMatchObject({ ok: true });
    const [fila] = await filas<{ estado: string; evento_id: string | null; cerrado: boolean }>(c, "select estado, evento_id, cerrado_at is not null as cerrado from public.compra_correo_sa_intentos where id = $1", [bueno]);
    expect(fila).toMatchObject({ estado: "enviado", cerrado: true, evento_id: ok.ok ? ok.evento_id : "x" });
    const [ev] = await filas<{ despues: Record<string, unknown> }>(c, "select despues from public.compra_eventos where id = $1", [fila.evento_id]);
    expect(ev.despues).toMatchObject({ intento: bueno, canal: "automatico", resultado: "enviado" });
    // Ya cerrado: no sirve otra vez.
    expect(await registrarEnvio(s.compra, s.revision, detalle({ intento: bueno }), gente.c2)).toMatchObject({ ok: false, motivo: "intento_invalido" });
    // «No se pudo preparar el correo» queda como fallido con su texto.
    const prep = await intentoDirecto(s.compra, s.revision, "automatico", b.comprador2);
    expect(await registrarEnvio(s.compra, s.revision, detalle({ intento: prep, resultado: "fallido", mensaje_id: undefined, error: { codigo: "preparacion", detalle: "x" } }), gente.c2)).toMatchObject({ ok: true });
    expect(await escalar<string>(c, "select estado from public.compra_correo_sa_intentos where id = $1", [prep])).toBe("fallido");
  });

  it("reservar_envio_correo_sa: permisos como el registro; freno de 10 minutos por ronda (en vuelo y tras enviado, no tras fallido); tope de fallos por hora", async () => {
    const s = await enJpa(9);
    // Automático: solo el aprobador JPA con la revisión de su aprobación; reenvío: gestores activos con la revisión vigente.
    expect((await reservar(s.compra, s.revision, "automatico", gente.c1)).r).toMatchObject({ ok: false, motivo: "sin_permiso" });
    expect((await reservar(s.compra, s.revision, "reenvio", gente.c2)).r).toMatchObject({ ok: false, motivo: "sin_permiso" });
    expect((await reservar(s.compra, s.revision - 1, "reenvio", gente.planner)).r).toMatchObject({ ok: false, motivo: "compra_cambio" });
    const neg = await sembrarCompra(c, b, { n: 19, referencia: "SA-19", estado: "borrador", perfil: b.comprador1, periodo: await periodoFuturo() });
    expect((await reservar(neg.compra, await revisionCompra(c, neg.compra), "reenvio", gente.planner)).r).toMatchObject({ ok: false, motivo: "no_espera_sa", etapa: "negociacion" });

    // La primera reserva sale; mientras está en vuelo, otra (cualquier canal) se frena.
    const r1 = await reservar(s.compra, s.revision, "automatico", gente.c2);
    expect(r1.r.ok).toBe(true);
    expect(r1.raw).toMatchObject({ compra_id: s.compra, revision: s.revision, canal: "automatico" });
    const id1 = r1.r.ok ? r1.r.intento_id : "";
    expect(await escalar<string>(c, "select estado from public.compra_correo_sa_intentos where id = $1", [id1])).toBe("enviando");
    const frenada = await reservar(s.compra, s.revision, "reenvio", gente.planner);
    expect(frenada.r).toMatchObject({ ok: false, motivo: "reenvio_muy_seguido" });
    expect(frenada.raw).toMatchObject({ detalle: { hasta: expect.any(String) } });
    // Tras un fallido se puede reintentar enseguida…
    expect(await registrarEnvio(s.compra, s.revision, detalle({ intento: id1, resultado: "fallido", mensaje_id: undefined, error: { codigo: "tiempo_agotado", detalle: "x" } }), gente.c2)).toMatchObject({ ok: true });
    const r2 = await reservar(s.compra, s.revision, "reenvio", gente.planner);
    expect(r2.r.ok).toBe(true);
    // …tras un enviado, no hasta pasados 10 minutos.
    expect(await registrarEnvio(s.compra, s.revision, detalle({ canal: "reenvio", intento: r2.r.ok ? r2.r.intento_id : "" }), gente.planner)).toMatchObject({ ok: true });
    expect((await reservar(s.compra, s.revision, "reenvio", gente.admin)).r).toMatchObject({ ok: false, motivo: "reenvio_muy_seguido" });
    await c.query("update public.compra_correo_sa_intentos set created_at = now() - interval '11 minutes' where compra_id = $1", [s.compra]);
    const r3 = await reservar(s.compra, s.revision, "reenvio", gente.admin);
    expect(r3.r.ok).toBe(true);

    // Tope: con 5 fallidos en la última hora, no se reserva más hasta que el primero cumpla la hora.
    await c.query("update public.compra_correo_sa_intentos set created_at = now() - interval '2 hours' where compra_id = $1", [s.compra]);
    await c.query("delete from public.compra_correo_sa_intentos where id = $1", [r3.r.ok ? r3.r.intento_id : ""]);
    for (let i = 0; i < TOPE_FALLOS_POR_HORA; i++) {
      const r = await reservar(s.compra, s.revision, "reenvio", gente.planner);
      expect(r.r.ok, `intento ${i + 1}`).toBe(true);
      expect(await registrarEnvio(s.compra, s.revision, detalle({ canal: "reenvio", intento: r.r.ok ? r.r.intento_id : "", resultado: "fallido", mensaje_id: undefined, error: { codigo: "rechazado", detalle: "x" } }), gente.planner)).toMatchObject({ ok: true });
    }
    const tope = await reservar(s.compra, s.revision, "reenvio", gente.planner);
    expect(tope.r).toMatchObject({ ok: false, motivo: "demasiados_fallos" });
    expect(tope.raw).toMatchObject({ detalle: { fallos: TOPE_FALLOS_POR_HORA, hasta: expect.any(String) } });
    expect(errorDeCorreoSa("demasiados_fallos").status).toBe(429);
    await c.query("update public.compra_correo_sa_intentos set created_at = now() - interval '61 minutes' where compra_id = $1 and estado = 'fallido'", [s.compra]);
    expect((await reservar(s.compra, s.revision, "reenvio", gente.planner)).r.ok).toBe(true);

    // Sin SA externo no hay a quién enviar.
    await c.query("delete from public.compra_aprobadores where id = $1", [externoId]);
    await c.query("update public.compra_correo_sa_intentos set created_at = now() - interval '2 hours' where compra_id = $1", [s.compra]);
    expect((await reservar(s.compra, s.revision, "reenvio", gente.planner)).r).toMatchObject({ ok: false, motivo: "sin_sa_externo" });
  });
});

/**
 * La carrera de dos «Enviar ahora» (Seg B1 + QA n.º 2) con dos conexiones y datos CONFIRMADOS: A reserva y deja su transacción abierta;
 * B espera el candado de la compra (se comprueba en `pg_stat_activity`); al confirmar A, B ve la reserva y recibe `reenvio_muy_seguido`.
 * Así solo una de las dos llega a llamar a Resend. El externo de SA se borra al final (los aprobadores son globales).
 */
describe.skipIf(!HAY_BASE)("08h §12 · reserva del correo a SA con dos conexiones", () => {
  it("dos reservas a la vez de la MISMA compra: una sale, la otra espera el candado y se frena; una sola fila de intento", async () => {
    const S = await abrir();
    const A = await abrir();
    const B = await abrir();
    const M = await abrir();
    const ns = 1813;
    let externo: string | null = null;
    try {
      await S.query("begin");
      const base = await sembrarBase(S, ns);
      const s = await sembrarCompra(S, base, { n: 1, referencia: "SA-CARRERA", estado: "borrador", perfil: base.comprador1 });
      await S.query("update public.compras set etapa = 'aprobacion_jpa', etapa_desde = now() - interval '1 minute' where id = $1", [s.compra]);
      externo = await escalar<string>(S, "insert into public.compra_aprobadores (paso, nombre, email) values ('sa', 'Externa Carrera', $1) returning id", [`carrera${ns}@externo.invalid`]);
      await S.query("commit");
      const revision = await revisionCompra(S, s.compra);
      const args = (perfil: string, nombre: string) => {
        const a = argsReservarEnvioSa(s.compra, revision, "reenvio", { perfil_id: perfil, nombre });
        return [a.p_compra, a.p_revision, a.p_canal, a.p_actor as Json];
      };

      const pidB = await pidDe(B);
      const rA = await rpcEnTransaccion(A, "reservar_envio_correo_sa", args(base.planner, "IT Planner"), TIPOS_RESERVA, false);
      expect(interpretarResultadoReservaSa(rA.data).ok).toBe(true);
      const pB = rpcEnTransaccion(B, "reservar_envio_correo_sa", args(base.admin, "IT Admin"), TIPOS_RESERVA);
      const estadoB = pendiente(pB);
      await esperarBloqueo(M, pidB);
      expect(estadoB.esPendiente()).toBe(true);
      await A.query("commit");
      const rB = await pB;
      expect(rB.error).toBeNull();
      expect(interpretarResultadoReservaSa(rB.data)).toMatchObject({ ok: false, motivo: "reenvio_muy_seguido" });
      expect(await contar(S, "compra_correo_sa_intentos", "compra_id = $1", [s.compra])).toBe(1);
    } finally {
      for (const x of [A, B]) await x.query("rollback").catch(() => undefined);
      if (externo) await S.query("delete from public.compra_aprobadores where id = $1", [externo]).catch(() => undefined);
      for (const x of [S, A, B, M]) await x.end().catch(() => undefined);
    }
  });
});
