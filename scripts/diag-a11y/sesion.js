// Cookie de sesión ficticia para @supabase/ssr contra el mock.
const IDS = { admin: "00000000-0000-4000-8000-000000000001", planner: "00000000-0000-4000-8000-000000000002", comprador: "00000000-0000-4000-8000-000000000003", gerente_compras: "00000000-0000-4000-8000-000000000004" };
function cookieDe(rol) {
  const id = IDS[rol];
  const exp = Math.floor(Date.now() / 1000) + 3600 * 24;
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const access_token = `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub: id, exp, role: "authenticated", aud: "authenticated", email: `${rol}@ejemplo.test` })}.firma`;
  const sesion = { access_token, refresh_token: "r", token_type: "bearer", expires_in: 86400, expires_at: exp, user: { id, aud: "authenticated", role: "authenticated", email: `${rol}@ejemplo.test`, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
  return { name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(sesion)).toString("base64url"), domain: "127.0.0.1", path: "/", httpOnly: false, secure: false, sameSite: "Lax" };
}
module.exports = { cookieDe, IDS };
