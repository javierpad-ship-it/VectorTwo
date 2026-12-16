/* eslint-disable @typescript-eslint/no-require-imports */
// Supabase ficticio: solo auth/v1/user y perfiles; el resto de REST devuelve [] y los RPC null. Sin datos reales.
const http = require("http");
const ROLES = { "00000000-0000-4000-8000-000000000001": "admin", "00000000-0000-4000-8000-000000000002": "planner", "00000000-0000-4000-8000-000000000003": "comprador", "00000000-0000-4000-8000-000000000004": "gerente_compras" };
const NOMBRES = { admin: "Ana Admin", planner: "Pablo Planner", comprador: "Carla Compradora", gerente_compras: "Gabriel Gerente" };
function idDeToken(req) {
  const a = req.headers.authorization || "";
  try { return JSON.parse(Buffer.from(a.split(".")[1], "base64url").toString()).sub; } catch { return null; }
}
const log = [];
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const send = (code, obj, extra = {}) => { res.writeHead(code, { "content-type": "application/json", "content-range": "0-0/0", ...extra }); res.end(JSON.stringify(obj)); };
    if (u.pathname === "/__log") return send(200, log);
    log.push(`${req.method} ${u.pathname}${u.search}`.slice(0, 300));
    if (u.pathname === "/auth/v1/user") {
      const id = idDeToken(req);
      if (!id || !ROLES[id]) return send(401, { message: "invalid" });
      return send(200, { id, aud: "authenticated", role: "authenticated", email: `${ROLES[id]}@ejemplo.test`, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" });
    }
    if (u.pathname === "/rest/v1/perfiles") {
      const m = /eq\.([0-9a-f-]+)/.exec(u.searchParams.get("id") || "");
      const filas = Object.entries(ROLES).filter(([id]) => !m || id === m[1]).map(([id, rol]) => ({ id, email: `${rol}@ejemplo.test`, nombre: NOMBRES[rol], rol, activo: true, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }));
      const objeto = (req.headers.accept || "").includes("vnd.pgrst.object");
      return send(200, objeto ? filas[0] ?? null : filas);
    }
    if (u.pathname.startsWith("/rest/v1/rpc/")) return send(200, null);
    if (u.pathname.startsWith("/rest/v1/")) return send(200, []);
    if (u.pathname.startsWith("/auth/v1/token")) return send(400, { error: "invalid_grant", error_description: "Invalid login credentials", code: "invalid_credentials" });
    send(404, { message: "no" });
  });
}).listen(54399, "127.0.0.1", () => console.log("mock supabase en 54399"));
