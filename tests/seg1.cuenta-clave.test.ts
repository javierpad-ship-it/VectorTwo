import { beforeEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * SEG 1 (§3.6, R6 b-d, R8, decisión 509): `POST /api/cuenta/clave` («Mi cuenta»). Se simulan el guard, el cliente de sesión
 * (`supabaseServer`), el cliente admin y `@supabase/supabase-js` (el cliente DESECHABLE de `verificarClave`, que corre de verdad).
 */

const PERFIL = { id: "00000000-0000-4000-8000-000000000003", email: "planner@ejemplo.test", nombre: "Pía Planner", rol: "planner", activo: true };
const ACTUAL = "Actual-Clave-123";
const NUEVA = "Nueva-Clave-456";

const s = vi.hoisted(() => ({
  orden: [] as string[],
  errorLogin: null as { message: string; code?: string; status?: number } | null,
  errorSalirDesechable: null as { message: string; code?: string } | null,
  errorUpdate: null as { message: string; code?: string; status?: number } | null,
  errorInsert: null as { code: string; message: string } | null,
  opcionesDesechable: [] as unknown[],
}));

const signInWithPassword = vi.fn();
const signOutDesechable = vi.fn();
const updateUser = vi.fn();
const signOutSesion = vi.fn();
const updateUserById = vi.fn();
const insert = vi.fn();

vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, _key: string, opciones: unknown) => {
    s.opcionesDesechable.push(opciones);
    return { auth: { signInWithPassword, signOut: signOutDesechable } };
  },
}));
vi.mock("@/lib/supabase/server", () => ({ supabaseServer: async () => ({ auth: { updateUser, signOut: signOutSesion } }) }));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    auth: { admin: { updateUserById } },
    from: (tabla: string) => {
      if (tabla !== "usuario_eventos") throw new Error(`tabla inesperada ${tabla}`);
      return { insert };
    },
  }),
}));
vi.mock("@/lib/auth/guard", () => ({
  requireUser: async () => ({ user: { id: PERFIL.id, email: PERFIL.email }, perfil: PERFIL, rol: "planner", response: null }),
}));

import { POST } from "@/app/api/cuenta/clave/route";

const pedir = (cuerpo: object) =>
  POST(new Request("http://localhost/api/cuenta/clave", { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } }) as never);
const leer = async (r: Response) => ({ status: r.status, ...((await r.json()) as { data?: unknown; error?: string; codigo?: string }) });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ci-ficticio.supabase.invalid");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-ficticia");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  Object.assign(s, { orden: [], errorLogin: null, errorSalirDesechable: null, errorUpdate: null, errorInsert: null, opcionesDesechable: [] });
  signInWithPassword.mockImplementation(async () => {
    s.orden.push("verificar");
    return s.errorLogin ? { data: { user: null, session: null }, error: s.errorLogin } : { data: { user: {}, session: { access_token: "t" } }, error: null };
  });
  signOutDesechable.mockImplementation(async () => {
    s.orden.push("revocar_prueba");
    return { error: s.errorSalirDesechable };
  });
  updateUser.mockImplementation(async () => {
    s.orden.push("updateUser");
    return { data: { user: {} }, error: s.errorUpdate };
  });
  insert.mockImplementation(async () => {
    s.orden.push("evento");
    return { error: s.errorInsert };
  });
});

describe("POST /api/cuenta/clave", () => {
  it("contraseña actual correcta: verifica con el desechable, revoca esa sesión, UNA llamada a updateUser y después el evento", async () => {
    const r = await leer(await pedir({ clave_actual: ACTUAL, clave_nueva: NUEVA }));
    expect(r.status).toBe(200);
    expect(r.data).toEqual({ cambiada: true });
    expect(s.orden).toEqual(["verificar", "revocar_prueba", "updateUser", "evento"]);
    expect(signInWithPassword).toHaveBeenCalledWith({ email: PERFIL.email, password: ACTUAL });
    expect(signOutDesechable).toHaveBeenCalledWith({ scope: "local" });
    expect(updateUser).toHaveBeenCalledTimes(1);
    expect(updateUser).toHaveBeenCalledWith({ password: NUEVA });
    expect(updateUserById).not.toHaveBeenCalled();
    expect(signOutSesion).not.toHaveBeenCalled();
    expect(s.opcionesDesechable).toEqual([{ auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }]);
    const [filas] = insert.mock.calls[0] as [Record<string, unknown>[]];
    expect(filas).toEqual([
      expect.objectContaining({ accion: "cambiar_clave_propia", objetivo_id: PERFIL.id, actor_id: PERFIL.id, actor_rol: "planner", antes: null, despues: null }),
    ]);
    expect(JSON.stringify(insert.mock.calls)).not.toMatch(new RegExp(`${ACTUAL}|${NUEVA}`));
  });

  it("contraseña actual errónea: 400 clave_actual_incorrecta y updateUser no se llama", async () => {
    s.errorLogin = { message: "Invalid login credentials", code: "invalid_credentials", status: 400 };
    const r = await leer(await pedir({ clave_actual: "otra-cosa", clave_nueva: NUEVA }));
    expect([r.status, r.codigo, r.error]).toEqual([400, "clave_actual_incorrecta", "La contraseña actual no es correcta."]);
    expect(updateUser).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("si Auth limita la verificación: 429 demasiadas_solicitudes", async () => {
    s.errorLogin = { message: "Request rate limit reached", code: "over_request_rate_limit", status: 429 };
    const r = await leer(await pedir({ clave_actual: ACTUAL, clave_nueva: NUEVA }));
    expect([r.status, r.codigo]).toEqual([429, "demasiadas_solicitudes"]);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("otro fallo de la verificación: 500 genérico, sin correo en el log", async () => {
    s.errorLogin = { message: "fallo raro de red", status: 500 };
    const r = await leer(await pedir({ clave_actual: ACTUAL, clave_nueva: NUEVA }));
    expect(r.status).toBe(500);
    expect(updateUser).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("@ejemplo.test");
  });

  it("si la revocación de la sesión de prueba falla, se registra sin correo y el cambio sigue", async () => {
    s.errorSalirDesechable = { message: "x", code: "unexpected_failure" };
    const r = await pedir({ clave_actual: ACTUAL, clave_nueva: NUEVA });
    expect(r.status).toBe(200);
    expect(updateUser).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith("[cuenta] no se pudo revocar la sesión de verificación", expect.anything());
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("@ejemplo.test");
  });

  it("updateUser con weak_password → 400; con reauthentication_needed → 409 reautenticacion_requerida; los dos sin evento", async () => {
    s.errorUpdate = { message: "Password is known to be weak and easy to guess", code: "weak_password", status: 422 };
    const debil = await leer(await pedir({ clave_actual: ACTUAL, clave_nueva: NUEVA }));
    expect([debil.status, debil.error]).toEqual([400, "La contraseña no cumple los requisitos."]);
    s.errorUpdate = { message: "Password update requires reauthentication", code: "reauthentication_needed", status: 400 };
    const reauth = await leer(await pedir({ clave_actual: ACTUAL, clave_nueva: NUEVA }));
    expect([reauth.status, reauth.codigo]).toEqual([409, "reautenticacion_requerida"]);
    expect(reauth.error).not.toBe("La contraseña no cumple los requisitos.");
    expect(insert).not.toHaveBeenCalled();
  });

  it("sesión ausente al cambiar: 401", async () => {
    s.errorUpdate = { message: "Auth session missing!", status: 400, code: "session_not_found" };
    const r = await leer(await pedir({ clave_actual: ACTUAL, clave_nueva: NUEVA }));
    expect([r.status, r.codigo]).toEqual([401, "sesion_vencida"]);
  });

  it("si el evento no se puede escribir: 200 y console.error sin correos", async () => {
    s.errorInsert = { code: "XX000", message: "fallo" };
    const r = await pedir({ clave_actual: ACTUAL, clave_nueva: NUEVA });
    expect(r.status).toBe(200);
    expect(console.error).toHaveBeenCalledWith("[usuarios] evento no registrado", expect.objectContaining({ accion: "cambiar_clave_propia", objetivo_id: PERFIL.id }));
  });

  it("cuerpo con cerrar_otras → 400 (estricto); sin tocar Auth", async () => {
    const r = await pedir({ clave_actual: ACTUAL, clave_nueva: NUEVA, cerrar_otras: true });
    expect(r.status).toBe(400);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it.each([7, 73])("clave_nueva de %i caracteres → 400", async (n) => {
    const r = await pedir({ clave_actual: ACTUAL, clave_nueva: "x".repeat(n) });
    expect(r.status).toBe(400);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("R8: la sexta solicitud en 15 minutos responde 429 con Retry-After, antes de leer el cuerpo o verificar", async () => {
    for (let i = 0; i < 5; i += 1) expect((await pedir({ clave_actual: ACTUAL, clave_nueva: "x" })).status).toBe(400);
    const sexta = await pedir({ clave_actual: ACTUAL, clave_nueva: NUEVA });
    const cuerpo = (await sexta.json()) as { codigo: string; error: string };
    expect(sexta.status).toBe(429);
    expect(cuerpo.codigo).toBe("demasiadas_solicitudes");
    expect(Number(sexta.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(signInWithPassword).not.toHaveBeenCalled();
  });
});

describe("estática (R6 c y d)", () => {
  const RAIZ = path.resolve(__dirname, "..");
  const archivos = (dir: string): string[] =>
    readdirSync(path.join(RAIZ, dir)).flatMap((n) => {
      const rel = `${dir}/${n}`;
      return statSync(path.join(RAIZ, rel)).isDirectory() ? archivos(rel) : /\.(ts|tsx)$/.test(n) ? [rel] : [];
    });
  const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const SRC = archivos("src").filter((a) => a !== "src/lib/supabase/database.types.ts");

  it(".auth.updateUser( solo aparece en src/app/api/cuenta/clave/route.ts", () => {
    const con = SRC.filter((a) => sinComentarios(readFileSync(path.join(RAIZ, a), "utf8")).includes(".auth.updateUser("));
    expect(con).toEqual(["src/app/api/cuenta/clave/route.ts"]);
  });

  it("la ruta de Mi cuenta no llama a admin.updateUserById ni a signOut", () => {
    const codigo = sinComentarios(readFileSync(path.join(RAIZ, "src/app/api/cuenta/clave/route.ts"), "utf8"));
    expect(codigo).not.toContain("updateUserById");
    expect(codigo).not.toContain("signOut");
  });

  it('scope: "global" no aparece en src/', () => {
    const con = SRC.filter((a) => /scope\s*:\s*["']global["']/.test(readFileSync(path.join(RAIZ, a), "utf8")));
    expect(con).toEqual([]);
  });
});
