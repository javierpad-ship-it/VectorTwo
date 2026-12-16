import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * SEG 1 (R5, R6 a, R7, D-11, decisión 509): rutas de Usuarios con Supabase simulado (cliente admin, `rpc` y `auth.admin.*`). Datos
 * sintéticos. El guard se simula (el chequeo de origen lo prueba tests/seg1.guard-origen.test.ts).
 */

const ACTOR = { id: "00000000-0000-4000-8000-000000000001", email: "admin@ejemplo.test", nombre: "Admin Uno", rol: "admin", activo: true };
const OTRO_ID = "00000000-0000-4000-8000-000000000002";
const CLAVE = "Clave-Secreta-9911";

type Perfil = { id: string; email: string; nombre: string | null; rol: string; activo: boolean; created_at: string; updated_at: string };
const perfil = (p: Partial<Perfil> = {}): Perfil => ({
  id: OTRO_ID,
  email: "otra@ejemplo.test",
  nombre: null,
  rol: "planner",
  activo: true,
  created_at: "2026-01-01T00:00:00+00:00",
  updated_at: "2026-01-01T00:00:00+00:00",
  ...p,
});

const estado = vi.hoisted(() => ({
  objetivo: null as Record<string, unknown> | null,
  todos: [] as Record<string, unknown>[],
  /** Si `deleteUser` falla, lo que devuelve `cargar` la segunda vez. */
  despuesDeFallo: null as { objetivo: Record<string, unknown> | null; todos: Record<string, unknown>[] } | null,
  lecturas: 0,
  errorRpc: null as { code: string; message: string } | null,
  errorInsert: null as { code: string; message: string } | null,
  errorUpdate: null as { message: string; code?: string } | null,
  errorDelete: null as { message: string; code?: string; status?: number } | null,
  orden: [] as string[],
}));

const updateUserById = vi.fn();
const createUser = vi.fn();
const deleteUser = vi.fn();
const rpc = vi.fn();
const insert = vi.fn();

function cadenaPerfiles() {
  const usar = () => (estado.despuesDeFallo && estado.lecturas >= 2 ? estado.despuesDeFallo : { objetivo: estado.objetivo, todos: estado.todos });
  return {
    select: () => ({
      eq: () => ({
        maybeSingle: async () => {
          estado.lecturas += 1;
          return { data: usar().objetivo, error: null };
        },
      }),
      then: (res: (v: unknown) => unknown) => res({ data: usar().todos, error: null }),
    }),
  };
}

vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    auth: { admin: { updateUserById, createUser, deleteUser } },
    rpc,
    from: (tabla: string) => {
      if (tabla === "perfiles") return cadenaPerfiles();
      if (tabla === "usuario_eventos") return { insert };
      if (tabla === "responsables_genero_mundo") return { select: () => ({ eq: async () => ({ count: 2, error: null }) }) };
      throw new Error(`tabla inesperada ${tabla}`);
    },
  }),
}));
vi.mock("@/lib/auth/guard", () => ({
  requireAdmin: async () => ({ user: { id: ACTOR.id, email: ACTOR.email }, perfil: ACTOR, rol: "admin", response: null }),
  requireVerUsuarios: async () => ({ user: { id: ACTOR.id }, perfil: ACTOR, rol: "admin", response: null }),
}));

import { DELETE, PATCH } from "@/app/api/usuarios/[id]/route";
import { POST } from "@/app/api/usuarios/route";

const json = (metodo: string, url: string, cuerpo?: object) =>
  new Request(url, { method: metodo, ...(cuerpo ? { body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } } : {}) });
const patch = (id: string, cuerpo: object) => PATCH(json("PATCH", `http://localhost/api/usuarios/${id}`, cuerpo) as never, { params: Promise.resolve({ id }) });
const borrar = (id: string) => DELETE(json("DELETE", `http://localhost/api/usuarios/${id}`) as never, { params: Promise.resolve({ id }) });
const leer = async (r: Response) => ({ status: r.status, ...((await r.json()) as { data?: unknown; error?: string; codigo?: string }) });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  Object.assign(estado, {
    objetivo: perfil(),
    todos: [ACTOR, perfil()],
    despuesDeFallo: null,
    lecturas: 0,
    errorRpc: null,
    errorInsert: null,
    errorUpdate: null,
    errorDelete: null,
    orden: [],
  });
  updateUserById.mockImplementation(async (_id: string, cambios: object) => {
    estado.orden.push(`auth:${Object.keys(cambios).join(",")}`);
    return { data: {}, error: estado.errorUpdate };
  });
  deleteUser.mockImplementation(async () => {
    estado.orden.push("auth:delete");
    return { data: {}, error: estado.errorDelete };
  });
  createUser.mockImplementation(async () => ({ data: { user: { id: OTRO_ID } }, error: null }));
  insert.mockImplementation(async () => {
    estado.orden.push("insert");
    return { error: estado.errorInsert };
  });
  rpc.mockImplementation(async (_fn: string, args: { p: { modo: string; cambios: Record<string, unknown> } }) => {
    estado.orden.push(`rpc:${args.p.modo}`);
    if (estado.errorRpc) return { data: null, error: estado.errorRpc };
    return { data: { perfil: { ...perfil(), ...args.p.cambios }, eventos: Object.keys(args.p.cambios).length }, error: null };
  });
});

describe("PATCH con contraseña (R6 a, R7)", () => {
  it("sobre otro: updateUserById(id, { password }), evento cambiar_clave justo después, sin rpc; 200 { data: perfil }", async () => {
    const r = await leer(await patch(OTRO_ID, { password: CLAVE }));
    expect(r.status).toBe(200);
    expect(r.data).toEqual(perfil());
    expect(updateUserById).toHaveBeenCalledTimes(1);
    expect(updateUserById).toHaveBeenCalledWith(OTRO_ID, { password: CLAVE });
    expect(rpc).not.toHaveBeenCalled();
    expect(estado.orden).toEqual(["auth:password", "insert"]);
    const [filas] = insert.mock.calls[0] as [Record<string, unknown>[]];
    expect(filas).toEqual([
      expect.objectContaining({
        accion: "cambiar_clave",
        objetivo_id: OTRO_ID,
        objetivo_email: "otra@ejemplo.test",
        actor_id: ACTOR.id,
        actor_email: ACTOR.email,
        actor_nombre: ACTOR.nombre,
        actor_rol: "admin",
        antes: null,
        despues: null,
      }),
    ]);
    expect(filas[0].solicitud_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each([{ rol: "comprador" }, { nombre: "Ana" }, { activo: false }])("con %o: 400 clave_sola y Auth no se toca", async (otro) => {
    const r = await leer(await patch(OTRO_ID, { password: CLAVE, ...otro }));
    expect([r.status, r.codigo, r.error]).toEqual([400, "clave_sola", "La contraseña se cambia sola, sin otros cambios en la misma solicitud."]);
    expect(updateUserById).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sobre uno mismo: 409 usar_mi_cuenta y Auth no se toca", async () => {
    estado.objetivo = ACTOR;
    const r = await leer(await patch(ACTOR.id, { password: CLAVE }));
    expect([r.status, r.codigo, r.error]).toEqual([409, "usar_mi_cuenta", "Tu propia contraseña se cambia en Mi cuenta."]);
    expect(updateUserById).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("si el evento no se puede escribir: 200, la contraseña quedó cambiada y un console.error sin correos", async () => {
    estado.errorInsert = { code: "XX000", message: "fallo" };
    const r = await leer(await patch(OTRO_ID, { password: CLAVE }));
    expect(r.status).toBe(200);
    expect(updateUserById).toHaveBeenCalledWith(OTRO_ID, { password: CLAVE });
    expect(console.error).toHaveBeenCalledWith("[usuarios] evento no registrado", expect.objectContaining({ accion: "cambiar_clave", objetivo_id: OTRO_ID }));
    const log = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(log).not.toContain("@ejemplo.test");
    expect(log).not.toContain(CLAVE);
  });

  it("si Auth falla, no hay evento", async () => {
    estado.errorUpdate = { message: "Password is known to be weak", code: "weak_password" };
    const r = await leer(await patch(OTRO_ID, { password: CLAVE }));
    expect([r.status, r.codigo]).toEqual([400, "clave_debil"]);
    expect(insert).not.toHaveBeenCalled();
  });
});

describe("PATCH de perfil (R5, D-11)", () => {
  it("rpc se llama con { p: { modo, objetivo_id, solicitud_id, actor, cambios } } y responde el perfil guardado", async () => {
    const r = await leer(await patch(OTRO_ID, { rol: "comprador", nombre: "  Ana  " }));
    expect(r.status).toBe(200);
    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0] as [string, { p: Record<string, unknown> }];
    expect(fn).toBe("guardar_perfil_usuario");
    expect(Object.keys(args)).toEqual(["p"]);
    expect(args.p).toEqual({
      modo: "editar",
      objetivo_id: OTRO_ID,
      solicitud_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      actor: { id: ACTOR.id, email: ACTOR.email, nombre: ACTOR.nombre, rol: "admin" },
      cambios: { nombre: "Ana", rol: "comprador" },
    });
    expect(updateUserById).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
    expect(r.data).toMatchObject({ id: OTRO_ID, rol: "comprador", nombre: "Ana" });
  });

  it("desactivar: primero el bloqueo de Auth y después el rpc", async () => {
    const r = await patch(OTRO_ID, { activo: false });
    expect(r.status).toBe(200);
    expect(estado.orden).toEqual(["auth:ban_duration", "rpc:editar"]);
    expect(updateUserById).toHaveBeenCalledWith(OTRO_ID, { ban_duration: "876000h" });
  });

  it("si el rpc responde perfiles_conserva_admin: 409 ultimo_admin y el bloqueo se revierte", async () => {
    estado.objetivo = perfil({ rol: "admin" });
    estado.todos = [ACTOR, perfil({ rol: "admin" })];
    estado.errorRpc = { code: "23514", message: "perfiles_conserva_admin: el sistema debe conservar al menos un administrador activo" };
    const r = await leer(await patch(OTRO_ID, { activo: false }));
    expect([r.status, r.codigo, r.error]).toEqual([409, "ultimo_admin", "El sistema debe conservar al menos un administrador activo."]);
    expect(updateUserById).toHaveBeenCalledTimes(2);
    expect(updateUserById).toHaveBeenLastCalledWith(OTRO_ID, { ban_duration: "none" });
  });

  it("si el rpc responde UE001: 404", async () => {
    estado.errorRpc = { code: "UE001", message: "objetivo_no_encontrado" };
    const r = await leer(await patch(OTRO_ID, { rol: "comprador" }));
    expect([r.status, r.error]).toEqual([404, "Usuario no encontrado."]);
  });

  it("la regla de TS sigue siendo la primera barrera (mensaje bueno, sin tocar Auth ni la base)", async () => {
    estado.objetivo = ACTOR;
    const r = await leer(await patch(ACTOR.id, { rol: "planner" }));
    expect([r.status, r.error]).toEqual([409, "No puedes quitarte el rol de administrador."]);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("POST /api/usuarios (crear)", () => {
  it("crea en Auth y después rpc crear con el evento; 201 { data: perfil }", async () => {
    const r = await leer(
      await POST(json("POST", "http://localhost/api/usuarios", { email: "Nueva@Ejemplo.test", password: CLAVE, nombre: "Nueva", rol: "planner" }) as never)
    );
    expect(r.status).toBe(201);
    const [, args] = rpc.mock.calls[0] as [string, { p: Record<string, unknown> }];
    expect(args.p).toMatchObject({ modo: "crear", objetivo_id: OTRO_ID, cambios: { email: "nueva@ejemplo.test", nombre: "Nueva", rol: "planner" } });
    expect(JSON.stringify(args)).not.toContain(CLAVE);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("si el rpc falla, deshace el usuario de Auth", async () => {
    estado.errorRpc = { code: "23505", message: 'duplicate key value violates unique constraint "perfiles_email_key"' };
    const r = await POST(json("POST", "http://localhost/api/usuarios", { email: "a@ejemplo.test", password: CLAVE, rol: "planner" }) as never);
    expect(r.status).toBe(409);
    expect(deleteUser).toHaveBeenCalledWith(OTRO_ID);
  });

  it("una contraseña de 73 caracteres → 400 sin tocar Auth", async () => {
    const r = await POST(json("POST", "http://localhost/api/usuarios", { email: "a@ejemplo.test", password: "a".repeat(73), rol: "planner" }) as never);
    expect(r.status).toBe(400);
    expect(createUser).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/usuarios/[id] (D-11)", () => {
  it("si sale bien: evento eliminar con la foto del perfil leída antes de borrar", async () => {
    const r = await leer(await borrar(OTRO_ID));
    expect(r.status).toBe(200);
    expect(r.data).toEqual({ id: OTRO_ID, combinaciones_liberadas: 2 });
    expect(estado.orden).toEqual(["auth:delete", "insert"]);
    const [filas] = insert.mock.calls[0] as [Record<string, unknown>[]];
    expect(filas[0]).toMatchObject({ accion: "eliminar", objetivo_id: OTRO_ID, antes: { email: "otra@ejemplo.test", nombre: null, rol: "planner", activo: true }, despues: null });
  });

  it("deleteUser fallido y estado nuevo sin otro admin: 409 con el mensaje de la regla", async () => {
    const otroAdmin = perfil({ rol: "admin" });
    estado.objetivo = otroAdmin;
    estado.todos = [ACTOR, otroAdmin];
    // Entretanto el actor dejó de ser admin activo (otro lo degradó): borrar al objetivo dejaría el sistema sin admin.
    estado.despuesDeFallo = { objetivo: otroAdmin, todos: [{ ...ACTOR, rol: "planner" }, otroAdmin] };
    estado.errorDelete = { message: "Database error deleting user", status: 500 };
    const r = await leer(await borrar(OTRO_ID));
    expect([r.status, r.error]).toEqual([409, "El sistema debe conservar al menos un administrador activo."]);
    expect(insert).not.toHaveBeenCalled();
  });

  it("deleteUser fallido sin motivo nuevo: el error traducido de Auth", async () => {
    estado.errorDelete = { message: "connection refused", status: 500 };
    const r = await borrar(OTRO_ID);
    expect(r.status).toBe(500);
    expect(insert).not.toHaveBeenCalled();
  });
});

describe("R9: ningún cuerpo enviado a usuario_eventos contiene la contraseña", () => {
  it("en los cambios de contraseña y en el borrado", async () => {
    await patch(OTRO_ID, { password: CLAVE });
    await borrar(OTRO_ID);
    const enviado = JSON.stringify(insert.mock.calls);
    expect(insert).toHaveBeenCalledTimes(2);
    expect(enviado).not.toContain(CLAVE);
    expect(enviado).not.toMatch(/password|clave_actual|clave_nueva|token/i);
  });
});
