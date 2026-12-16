import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  HAY_BASE,
  abrir,
  abrirConTransaccion,
  cerrarConRollback,
  comoRol,
  contar,
  errorDe,
  esperarBloqueo,
  filas,
  pendiente,
  pidDe,
  rpc,
  rpcEnTransaccion,
  uid,
  type ErrorBase,
  type ResultadoRpc,
} from "./ayudas";

/**
 * SEG 1 · ficha `docs/modulos/seg1-correcciones-diagnostico.md` §6.2 y regla R4 (migración `0059_auditoria_usuarios.sql`), contra Postgres real:
 *
 *   * **Último admin con dos conexiones** (trigger `perfiles_conserva_admin`, candado de aviso de transacción): con exactamente dos admins
 *     activos (A y B), «A degrada a B» y «B degrada a A» a la vez. Exactamente una confirma; la otra espera el candado y, al confirmar la
 *     primera, recibe `check_violation` con `perfiles_conserva_admin`; al final queda un admin activo. Lo mismo con «desactivar» y con
 *     `delete from auth.users` (el stub local), que borra el perfil en cascada, como cuando GoTrue elimina un usuario.
 *   * **`guardar_perfil_usuario` deja su evento en `usuario_eventos`** en la misma transacción: el ganador deja el suyo, el perdedor ninguno
 *     (su transacción se deshace entera). Más los casos de §6.2 de la función y de la tabla (crear, editar con dos cambios y un mismo
 *     `solicitud_id`, `email` en `editar` → `UE002`, catálogo y claves de `antes`/`despues`, inmutabilidad).
 *
 * PREPARACIÓN (como el humo de la 0059): antes de los casos del último admin se desactivan TODOS los demás admins activos de la base (la
 * semilla y los que otras pruebas confirmaron en el clon), para que A y B sean los únicos. Estas pruebas CONFIRMAN datos (dos conexiones
 * tienen que verlos), en el clon que borra `global-setup.ts`; aun así, `afterAll` reactiva a los admins desactivados, para no cambiarle el
 * escenario a otro archivo que corra después. Datos inventados (`@example.invalid`).
 */

const NS = 159;
const TIPOS = ["jsonb"];
const MENSAJE_ULTIMO_ADMIN = /perfiles_conserva_admin/;
const CHECK_VIOLATION = "23514";

type Admins = { a: string; b: string; emailA: string; emailB: string };

/** Payload de `guardar_perfil_usuario` en modo editar: `quien` (admin) le cambia `cambios` a `objetivo`. */
function editar(objetivo: string, quien: { id: string; email: string }, cambios: Record<string, unknown>, solicitud = randomUUID()) {
  return { modo: "editar", objetivo_id: objetivo, solicitud_id: solicitud, actor: { id: quien.id, email: quien.email, nombre: "Admin IT", rol: "admin" }, cambios };
}

function esUltimoAdmin(e: ErrorBase | null): boolean {
  return e !== null && e.codigo === CHECK_VIOLATION && MENSAJE_ULTIMO_ADMIN.test(e.mensaje);
}

describe.skipIf(!HAY_BASE)("usuarios: auditoría y último admin (Postgres real, §6.2 y R4)", () => {
  let S: Client; // siembra y consultas (autocommit)
  let X: Client; // primera transacción
  let Y: Client; // segunda transacción (la que espera el candado)
  let M: Client; // monitor de pg_stat_activity
  /** Admins activos que había antes y que esta prueba desactivó: se reactivan al final. */
  let desactivados: string[] = [];
  let ronda = 0;

  beforeAll(async () => {
    if (!HAY_BASE) return;
    S = await abrir();
  });

  afterAll(async () => {
    if (!S) return;
    // Primero se devuelven los admins de antes (reactivar no pasa por el candado: no quita ningún admin) y después se apagan los de esta prueba.
    if (desactivados.length > 0) await S.query("update public.perfiles set activo = true where id = any($1::uuid[])", [desactivados]);
    await S.query("update public.perfiles set activo = false where email like $1 and rol = 'admin' and activo", [`it${NS}-%@example.invalid`]);
    await S.end();
  });

  beforeEach(async () => {
    X = await abrir();
    Y = await abrir();
    M = await abrir();
  });

  afterEach(async () => {
    for (const c of [X, Y]) {
      try {
        await c.query("rollback");
      } catch {
        // sin transacción abierta
      }
    }
    for (const c of [X, Y, M]) await c.end();
  });

  /**
   * Dos admins activos nuevos (A y B) y TODOS los demás admins activos desactivados: A y B quedan como los únicos. Cada ronda usa ids
   * propios, así las pruebas no dependen del orden. Confirma (autocommit).
   */
  async function dosAdminsUnicos(): Promise<Admins> {
    ronda += 1;
    const a = uid(NS, ronda * 10 + 1);
    const b = uid(NS, ronda * 10 + 2);
    const emailA = `it${NS}-${ronda}a@example.invalid`;
    const emailB = `it${NS}-${ronda}b@example.invalid`;
    await S.query("insert into auth.users (id, email) values ($1, $2), ($3, $4)", [a, emailA, b, emailB]);
    await S.query("insert into public.perfiles (id, email, nombre, rol, activo) values ($1, $2, 'Admin A IT', 'admin', true), ($3, $4, 'Admin B IT', 'admin', true)", [
      a,
      emailA,
      b,
      emailB,
    ]);
    // Cada fila pasa por el trigger: siempre quedan A y B, así que ninguna se rechaza.
    const r = await S.query<{ id: string }>("update public.perfiles set activo = false where rol = 'admin' and activo and id <> all($1::uuid[]) returning id", [[a, b]]);
    const propios = new RegExp(`^it${NS}-`);
    const ajenos = r.rows.map((x) => x.id);
    // Los admins de rondas anteriores de este archivo no se reactivan al final; los de antes, sí.
    const emails = ajenos.length ? await filas<{ id: string; email: string }>(S, "select id, email from public.perfiles where id = any($1::uuid[])", [ajenos]) : [];
    desactivados.push(...emails.filter((x) => !propios.test(x.email)).map((x) => x.id));
    desactivados = [...new Set(desactivados)];
    expect(await contar(S, "perfiles", "rol = 'admin' and activo")).toBe(2);
    return { a, b, emailA, emailB };
  }

  async function adminsActivos(): Promise<string[]> {
    return (await filas<{ id: string }>(S, "select id from public.perfiles where rol = 'admin' and activo order by id")).map((x) => x.id);
  }

  /** Ejecuta `sql` en `c` dentro de una transacción propia; con `confirmar=false` la deja abierta (como `rpcEnTransaccion`). */
  async function sqlEnTransaccion(c: Client, sql: string, params: unknown[], confirmar = true): Promise<{ ok: boolean; error: ErrorBase | null }> {
    await c.query("begin");
    try {
      await c.query(sql, params);
      if (confirmar) await c.query("commit");
      return { ok: true, error: null };
    } catch (e) {
      await c.query("rollback");
      return { ok: false, error: errorDe(e) };
    }
  }

  // ─── Concurrencia del último admin ───

  for (const caso of [
    { nombre: "degradar (cambiar el rol a planner)", cambios: { rol: "planner" }, accion: "cambiar_rol" },
    { nombre: "desactivar", cambios: { activo: false }, accion: "desactivar" },
  ] as const) {
    it(`${caso.nombre}: A le hace el cambio a B y B a A a la vez; B espera el candado, A confirma y B recibe perfiles_conserva_admin`, async () => {
      const { a, b, emailA, emailB } = await dosAdminsUnicos();
      const solX = randomUUID();
      const solY = randomUUID();
      const pidY = await pidDe(Y);

      // X: A le hace el cambio a B y deja la transacción abierta (tiene el candado de aviso).
      const rX = await rpcEnTransaccion(X, "guardar_perfil_usuario", [editar(b, { id: a, email: emailA }, caso.cambios, solX)], TIPOS, false);
      expect(rX.error).toBeNull();
      expect(rX.data?.eventos).toBe(1);

      // Y: B le hace el mismo cambio a A. Bloquea en el candado (no en la fila: son filas distintas).
      const pY = rpcEnTransaccion(Y, "guardar_perfil_usuario", [editar(a, { id: b, email: emailB }, caso.cambios, solY)], TIPOS);
      const estadoY = pendiente(pY);
      await esperarBloqueo(M, pidY);
      expect(estadoY.esPendiente()).toBe(true);

      await X.query("commit");
      const rY: ResultadoRpc = await pY;
      expect(rY.data).toBeNull();
      expect(esUltimoAdmin(rY.error), JSON.stringify(rY.error)).toBe(true);

      // Queda exactamente un admin activo: A.
      expect(await adminsActivos()).toEqual([a]);
      // El evento del cambio que se aplicó está; el del rechazado, no (su transacción se deshizo entera).
      const evX = await filas<{ accion: string; objetivo_id: string; actor_id: string; antes: unknown; despues: unknown }>(
        S,
        "select accion, objetivo_id, actor_id, antes, despues from public.usuario_eventos where solicitud_id = $1",
        [solX]
      );
      expect(evX).toHaveLength(1);
      expect(evX[0]).toMatchObject({ accion: caso.accion, objetivo_id: b, actor_id: a });
      expect(evX[0].antes).toEqual(caso.accion === "cambiar_rol" ? { rol: "admin" } : { activo: true });
      expect(evX[0].despues).toEqual(caso.cambios);
      expect(await contar(S, "usuario_eventos", "solicitud_id = $1", [solY])).toBe(0);
    });
  }

  it("degradar: los dos a la vez de verdad (sin orden fijado): exactamente uno confirma y queda un admin activo", async () => {
    const { a, b, emailA, emailB } = await dosAdminsUnicos();
    const solX = randomUUID();
    const solY = randomUUID();
    const [rX, rY] = await Promise.all([
      rpcEnTransaccion(X, "guardar_perfil_usuario", [editar(b, { id: a, email: emailA }, { rol: "comprador" }, solX)], TIPOS),
      rpcEnTransaccion(Y, "guardar_perfil_usuario", [editar(a, { id: b, email: emailB }, { rol: "comprador" }, solY)], TIPOS),
    ]);
    const resultados = [rX, rY];
    expect(resultados.filter((r) => r.error === null)).toHaveLength(1);
    const perdedor = resultados.find((r) => r.error !== null)!;
    expect(esUltimoAdmin(perdedor.error), JSON.stringify(perdedor.error)).toBe(true);
    const activos = await adminsActivos();
    expect(activos).toHaveLength(1);
    expect([a, b]).toContain(activos[0]);
    // Un solo evento entre las dos solicitudes: el del ganador.
    expect(await contar(S, "usuario_eventos", "solicitud_id = any($1::uuid[])", [[solX, solY]])).toBe(1);
  });

  it("delete from auth.users (lo que hace GoTrue al eliminar): el perfil cae en cascada, el trigger la alcanza y la segunda eliminación se rechaza", async () => {
    const { a, b } = await dosAdminsUnicos();
    const pidY = await pidDe(Y);

    const rX = await sqlEnTransaccion(X, "delete from auth.users where id = $1", [b], false);
    expect(rX.error).toBeNull();

    const pY = sqlEnTransaccion(Y, "delete from auth.users where id = $1", [a]);
    const estadoY = pendiente(pY);
    await esperarBloqueo(M, pidY);
    expect(estadoY.esPendiente()).toBe(true);

    await X.query("commit");
    const rY = await pY;
    expect(rY.ok).toBe(false);
    expect(esUltimoAdmin(rY.error), JSON.stringify(rY.error)).toBe(true);

    expect(await adminsActivos()).toEqual([a]);
    expect(await contar(S, "perfiles", "id = $1", [b])).toBe(0);
    // El rechazo deshizo el borrado entero: A sigue también en auth.users.
    expect(Number((await filas<{ n: string }>(S, "select count(*) as n from auth.users where id = $1", [a]))[0].n)).toBe(1);
  });

  it("mezcla: A desactiva a B mientras B se borra a A por Auth: uno de los dos se rechaza y queda un admin activo", async () => {
    const { a, b, emailA } = await dosAdminsUnicos();
    const pidY = await pidDe(Y);
    const sol = randomUUID();
    const rX = await rpcEnTransaccion(X, "guardar_perfil_usuario", [editar(b, { id: a, email: emailA }, { activo: false }, sol)], TIPOS, false);
    expect(rX.error).toBeNull();
    const pY = sqlEnTransaccion(Y, "delete from auth.users where id = $1", [a]);
    await esperarBloqueo(M, pidY);
    await X.query("commit");
    const rY = await pY;
    expect(esUltimoAdmin(rY.error), JSON.stringify(rY.error)).toBe(true);
    expect(await adminsActivos()).toEqual([a]);
    expect(await contar(S, "usuario_eventos", "solicitud_id = $1 and accion = 'desactivar'", [sol])).toBe(1);
  });

  it("con un único admin activo, ni degradarlo, ni desactivarlo, ni borrarlo por Auth: todo se rechaza y no queda evento", async () => {
    const { a, b, emailA } = await dosAdminsUnicos();
    // B deja de ser admin (pasa: queda A).
    const r = await rpcEnTransaccion(X, "guardar_perfil_usuario", [editar(b, { id: a, email: emailA }, { rol: "planner" })], TIPOS);
    expect(r.error).toBeNull();
    expect(await adminsActivos()).toEqual([a]);

    const c = await abrirConTransaccion();
    try {
      for (const cambios of [{ rol: "planner" }, { activo: false }, { rol: "comprador", activo: false }]) {
        const sol = randomUUID();
        const x = await rpc(c, "guardar_perfil_usuario", [editar(a, { id: a, email: emailA }, cambios, sol)], TIPOS);
        expect(esUltimoAdmin(x.error), JSON.stringify(cambios)).toBe(true);
        expect(await contar(c, "usuario_eventos", "solicitud_id = $1", [sol])).toBe(0);
      }
      const borrar = await comoRol(c, null, "delete from auth.users where id = $1", [a]);
      expect(esUltimoAdmin(borrar.error), JSON.stringify(borrar.error)).toBe(true);
      // Otros cambios del único admin (su nombre) no pasan por el candado y se aplican.
      const nombre = await rpc(c, "guardar_perfil_usuario", [editar(a, { id: a, email: emailA }, { nombre: "Único admin IT" })], TIPOS);
      expect(nombre.error).toBeNull();
      expect(nombre.data?.eventos).toBe(1);
    } finally {
      await cerrarConRollback(c);
    }
  });

  // ─── guardar_perfil_usuario y usuario_eventos (una transacción con rollback) ───

  describe("guardar_perfil_usuario y usuario_eventos", () => {
    let c: Client;
    const actorId = uid(NS, 9001);
    const actorEmail = `it${NS}-actor@example.invalid`;
    const quien = { id: actorId, email: actorEmail };

    beforeEach(async () => {
      c = await abrirConTransaccion();
      await c.query("insert into auth.users (id, email) values ($1, $2)", [actorId, actorEmail]);
      await c.query("insert into public.perfiles (id, email, nombre, rol, activo) values ($1, $2, 'Actor IT', 'admin', true)", [actorId, actorEmail]);
    });
    afterEach(async () => {
      await cerrarConRollback(c);
    });

    it("crear deja el perfil activo y un evento crear con email, nombre, rol y activo", async () => {
      const id = uid(NS, 9002);
      const sol = randomUUID();
      await c.query("insert into auth.users (id, email) values ($1, $2)", [id, `it${NS}-nuevo@example.invalid`]);
      const r = await rpc(
        c,
        "guardar_perfil_usuario",
        [{ modo: "crear", objetivo_id: id, solicitud_id: sol, actor: { id: actorId, email: actorEmail, nombre: "Actor IT", rol: "admin" }, cambios: { email: `it${NS}-nuevo@example.invalid`, nombre: "Nuevo IT", rol: "comprador" } }],
        TIPOS
      );
      expect(r.error).toBeNull();
      expect(r.data?.eventos).toBe(1);
      expect(await contar(c, "perfiles", "id = $1 and activo and rol = 'comprador'", [id])).toBe(1);
      const ev = await filas(c, "select accion, objetivo_id, actor_id, actor_rol, antes, despues from public.usuario_eventos where solicitud_id = $1", [sol]);
      expect(ev).toEqual([
        { accion: "crear", objetivo_id: id, actor_id: actorId, actor_rol: "admin", antes: null, despues: { email: `it${NS}-nuevo@example.invalid`, nombre: "Nuevo IT", rol: "comprador", activo: true } },
      ]);
    });

    it("editar rol y activo deja dos eventos con el mismo solicitud_id; sin cambios efectivos no escribe nada", async () => {
      const id = uid(NS, 9003);
      await c.query("insert into auth.users (id, email) values ($1, $2)", [id, `it${NS}-p@example.invalid`]);
      await c.query("insert into public.perfiles (id, email, nombre, rol, activo) values ($1, $2, 'P IT', 'planner', true)", [id, `it${NS}-p@example.invalid`]);
      const sol = randomUUID();
      const r = await rpc(c, "guardar_perfil_usuario", [editar(id, quien, { rol: "comprador", activo: false }, sol)], TIPOS);
      expect(r.error).toBeNull();
      expect(r.data?.eventos).toBe(2);
      const ev = await filas<{ accion: string }>(c, "select accion from public.usuario_eventos where solicitud_id = $1 order by accion", [sol]);
      expect(ev.map((e) => e.accion)).toEqual(["cambiar_rol", "desactivar"]);
      const igual = randomUUID();
      const r2 = await rpc(c, "guardar_perfil_usuario", [editar(id, quien, { rol: "comprador", activo: false }, igual)], TIPOS);
      expect(r2.data?.eventos).toBe(0);
      expect(await contar(c, "usuario_eventos", "solicitud_id = $1", [igual])).toBe(0);
    });

    it("editar con email en cambios responde UE002 y no cambia nada", async () => {
      const sol = randomUUID();
      const r = await rpc(c, "guardar_perfil_usuario", [editar(actorId, quien, { email: "otro@example.invalid", nombre: "X" }, sol)], TIPOS);
      expect(r.error?.codigo).toBe("UE002");
      expect(await contar(c, "perfiles", "id = $1 and email = $2 and nombre = 'Actor IT'", [actorId, actorEmail])).toBe(1);
      expect(await contar(c, "usuario_eventos", "solicitud_id = $1", [sol])).toBe(0);
    });

    it("un error del trigger del último admin no deja ni el cambio de nombre ni sus eventos (todo en una transacción)", async () => {
      // El actor es el único admin activo dentro de esta transacción.
      await c.query("update public.perfiles set activo = false where rol = 'admin' and activo and id <> $1", [actorId]);
      const sol = randomUUID();
      const r = await rpc(c, "guardar_perfil_usuario", [editar(actorId, quien, { nombre: "Cambiado IT", rol: "planner" }, sol)], TIPOS);
      expect(esUltimoAdmin(r.error), JSON.stringify(r.error)).toBe(true);
      expect(await contar(c, "perfiles", "id = $1 and nombre = 'Actor IT' and rol = 'admin'", [actorId])).toBe(1);
      expect(await contar(c, "usuario_eventos", "solicitud_id = $1", [sol])).toBe(0);
    });

    it("usuario_eventos: una clave password en antes o una acción fuera del catálogo se rechazan; update, delete y truncate también, aun para service_role", async () => {
      const fila = (accion: string, antes: unknown) => [randomUUID(), accion, actorId, actorEmail, actorId, actorEmail, "admin", antes === undefined ? null : JSON.stringify(antes)];
      const insertar = "insert into public.usuario_eventos (solicitud_id, accion, objetivo_id, objetivo_email, actor_id, actor_email, actor_rol, antes) values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)";
      const ok = await comoRol(c, "service_role", insertar, fila("cambiar_clave", undefined));
      expect(ok.error).toBeNull();
      for (const [accion, antes, texto] of [
        ["editar_nombre", { nombre: "x", password: "secreta" }, /claves fuera/],
        ["cerrar_sesiones", undefined, /catalogo/],
        ["editar_nombre", ["nombre"], /no es un objeto/],
      ] as const) {
        const r = await comoRol(c, "service_role", insertar, fila(accion, antes));
        expect(r.error?.codigo, accion).toBe(CHECK_VIOLATION);
        expect(r.error?.mensaje).toMatch(/^usuario_eventos_invalido:/);
        expect(r.error?.mensaje).toMatch(texto);
      }
      // Un evento confirmado en esta transacción, para que update y delete tengan fila sobre la que actuar.
      await c.query(insertar, fila("cambiar_clave", undefined));
      for (const sql of ["update public.usuario_eventos set actor_nombre = 'x'", "delete from public.usuario_eventos", "truncate table public.usuario_eventos"]) {
        const r = await comoRol(c, null, sql);
        expect(r.error?.codigo, sql).toBe("23001");
      }
      for (const rol of ["anon", "authenticated"]) {
        const r = await comoRol(c, rol, "select count(*) from public.usuario_eventos");
        expect(r.error?.codigo, rol).toBe("42501");
      }
    });
  });
});
