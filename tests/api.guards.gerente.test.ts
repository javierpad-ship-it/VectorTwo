import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { cuerpoDeFuncion, limpiar, METODOS, primeraSentencia, rutasDeApi } from "./api.guards.analizador";

/**
 * 00b R-3 y R-4: el rol «Gerente de compras» contra los guards REALES (no se mockea `@/lib/auth/guard`). Solo se simula quién llama
 * (`supabaseServer`) y su perfil (`supabaseAdmin`, tabla `perfiles`); cualquier otra tabla, `rpc`, Storage o Auth Admin cuenta como «pasó
 * el guard». Para TODOS los handlers de la API (también los `GET`):
 *   - el gerente pasa el guard exactamente donde lo pasa el planner (decisión 275: `requirePlanner` lo admite);
 *   - toda ruta con `requireAdmin` le responde 403 sin tocar datos (decisiones 277, 280 y 281), salvo `GET /api/usuarios`, que abre con
 *     `requireVerUsuarios` y lo deja pasar (al planner no).
 */

const estado = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  rol: "gerente_compras",
  tablasTocadas: [] as string[],
}));

// SEG 1 (D-08): los guards REALES leen `headers()` para el chequeo de origen; fuera de una petición de Next se simula vacío (sin
// `Sec-Fetch-Site` ni `Origin`, que pasa). El rechazo por origen lo prueba tests/seg1.guard-origen.test.ts.
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: async () => ({ auth: { getUser: async () => ({ data: { user: estado.user } }) } }),
}));

vi.mock("@/lib/supabase/admin", () => {
  const marcar = (que: string) => {
    estado.tablasTocadas.push(que);
    throw new Error(`El handler tocó ${que}`);
  };
  return {
    supabaseAdmin: () => ({
      from: (tabla: string) => {
        if (tabla !== "perfiles" || estado.tablasTocadas.length > 0) return marcar(tabla);
        const perfil = { id: "u1", email: "g@ejemplo.pe", nombre: "G", rol: estado.rol, activo: true };
        // El guard lee el perfil una vez; una segunda lectura de `perfiles` ya es el handler.
        const cadena = {
          select: () => cadena,
          eq: () => cadena,
          maybeSingle: async () => {
            estado.tablasTocadas.push("guard:perfiles");
            return { data: perfil, error: null };
          },
        };
        return cadena;
      },
      rpc: (fn: string) => marcar(`rpc:${fn}`),
      get storage() {
        return marcar("storage");
      },
      auth: {
        admin: new Proxy({}, { get: (_t, prop) => () => marcar(`auth.admin.${String(prop)}`) }),
      },
    }),
  };
});

const RAIZ = path.resolve(__dirname, "..");
const API = path.join(RAIZ, "src", "app", "api");
const UUID = "00000000-0000-4000-8000-000000000001";
const PARAMS: Record<string, string> = {
  id: UUID,
  agrupacionId: UUID,
  confirmacionId: UUID,
  corridaId: UUID,
  filaId: UUID,
  fotoId: UUID,
  lineaId: UUID,
  loteId: UUID,
  marcaId: UUID,
  pagoId: UUID,
  recepcionId: UUID,
  tiendaId: UUID,
  anio: "2026",
  clave: "x",
  pliegue: "1",
};
const MENSAJES_GUARD = new Set(["No autenticado.", "Tu rol es de solo lectura.", "Requiere permisos de administrador.", "Tu rol no puede ver usuarios."]);

type Caso = { ruta: string; metodo: string; guard: string };

function casos(): Caso[] {
  const salida: Caso[] = [];
  for (const archivo of rutasDeApi(API)) {
    const ruta = path.relative(API, archivo).split(path.sep).join("/");
    const limpio = limpiar(readFileSync(archivo, "utf8"));
    for (const metodo of METODOS) {
      const cuerpo = cuerpoDeFuncion(limpio, metodo);
      if (cuerpo === null) continue;
      const primera = primeraSentencia(cuerpo);
      salida.push({ ruta, metodo, guard: primera.tipo === "guard" ? primera.guard : primera.tipo === "delegado" ? `delegado:${primera.funcion}` : "sin_guard" });
    }
  }
  return salida;
}

const CASOS = casos();
const nombreDe = (c: Pick<Caso, "ruta" | "metodo">) => `${c.metodo} ${c.ruta.replace(/\/route\.ts$/, "")}`;

type Resultado = { rechazado: boolean; status: number | null; tablas: string[] };

/** Llama al handler con `rol` y dice si lo frenó el guard (401/403 con un mensaje de guard y sin tocar nada más que el perfil). */
async function llamar(caso: Pick<Caso, "ruta" | "metodo">, rol: string): Promise<Resultado> {
  estado.user = { id: "u1", email: "g@ejemplo.pe" };
  estado.rol = rol;
  estado.tablasTocadas = [];
  const modulo = (await import(/* @vite-ignore */ path.join(API, caso.ruta))) as Record<string, (r: NextRequest, c: unknown) => Promise<Response>>;
  const handler = modulo[caso.metodo];
  expect(handler, `${caso.ruta} no exporta ${caso.metodo}`).toBeTypeOf("function");
  const url = `http://localhost/api/${caso.ruta.replace(/\/route\.ts$/, "").replace(/\[(\w+)\]/g, (_m, p: string) => PARAMS[p] ?? UUID)}`;
  const conCuerpo = !["GET", "HEAD", "DELETE", "OPTIONS"].includes(caso.metodo);
  const peticion = new NextRequest(url, { method: caso.metodo, ...(conCuerpo ? { body: "{}", headers: { "content-type": "application/json" } } : {}) });
  const ctx = { params: Promise.resolve({ ...PARAMS }) };

  let respuesta: Response | null = null;
  try {
    const espera = new Promise<null>((r) => setTimeout(() => r(null), 3000));
    const llamada = handler(peticion, ctx).catch(() => null);
    respuesta = await Promise.race([llamada, espera]);
  } catch {
    respuesta = null;
  }
  const tablas = estado.tablasTocadas.filter((t) => t !== "guard:perfiles");
  if (!respuesta) return { rechazado: false, status: null, tablas };
  let mensaje: unknown = null;
  if (respuesta.status === 401 || respuesta.status === 403) {
    try {
      mensaje = ((await respuesta.clone().json()) as { error?: unknown }).error;
    } catch {
      mensaje = null;
    }
  }
  const rechazado = (respuesta.status === 401 || respuesta.status === 403) && typeof mensaje === "string" && MENSAJES_GUARD.has(mensaje) && tablas.length === 0;
  return { rechazado, status: respuesta.status, tablas };
}

beforeEach(() => {
  estado.user = null;
  estado.rol = "gerente_compras";
  estado.tablasTocadas = [];
});

describe("00b R-3: el gerente de compras contra los guards reales de toda la API", () => {
  it("el recorrido ve las rutas de los tres guards de rol y la de usuarios", () => {
    expect(CASOS.length).toBeGreaterThan(250);
    expect(CASOS.filter((c) => c.guard === "requirePlanner").length).toBeGreaterThan(130);
    expect(CASOS.filter((c) => c.guard === "requireAdmin").length).toBeGreaterThan(10);
    expect(CASOS.filter((c) => c.guard === "requireVerUsuarios").map(nombreDe)).toEqual(["GET usuarios"]);
    expect(CASOS.filter((c) => c.guard === "sin_guard")).toEqual([]);
  });

  it("toda ruta con requirePlanner deja pasar al gerente (nunca 401 ni 403 del guard)", async () => {
    const frenadas: string[] = [];
    for (const caso of CASOS.filter((c) => c.guard === "requirePlanner")) {
      const r = await llamar(caso, "gerente_compras");
      if (r.rechazado) frenadas.push(`${nombreDe(caso)} → ${r.status}`);
    }
    expect(frenadas).toEqual([]);
  }, 120_000);

  it("toda ruta con requireAdmin le responde 403 sin tocar datos (GET /api/usuarios ya no es requireAdmin)", async () => {
    const pasaron: string[] = [];
    for (const caso of CASOS.filter((c) => c.guard === "requireAdmin")) {
      const r = await llamar(caso, "gerente_compras");
      if (!r.rechazado || r.status !== 403 || r.tablas.length > 0) pasaron.push(`${nombreDe(caso)} → ${r.status} ${r.tablas.join(",")}`);
    }
    expect(pasaron).toEqual([]);
    // Las que la ficha nombra (decisiones 277, 280 y 281) están entre ellas.
    const admin = new Set(CASOS.filter((c) => c.guard === "requireAdmin").map(nombreDe));
    for (const n of ["POST usuarios", "PATCH usuarios/[id]", "DELETE usuarios/[id]", "POST direccion/aprobaciones", "POST compras/fotos/limpiar", "POST mesa/importar"]) {
      expect(admin.has(n), n).toBe(true);
    }
  }, 120_000);

  it("en cada handler de la API el gerente pasa el guard exactamente donde lo pasa el planner, salvo GET /api/usuarios (solo el gerente)", async () => {
    const distintas: string[] = [];
    let frenadosAlPlanner = 0;
    for (const caso of CASOS) {
      const planner = await llamar(caso, "planner");
      if (planner.rechazado) frenadosAlPlanner++;
      const gerente = await llamar(caso, "gerente_compras");
      const esperado = nombreDe(caso) === "GET usuarios" ? planner.rechazado && !gerente.rechazado : planner.rechazado === gerente.rechazado;
      if (!esperado) distintas.push(`${nombreDe(caso)}: planner ${planner.rechazado ? "frenado" : "pasa"} (${planner.status}), gerente ${gerente.rechazado ? "frenado" : "pasa"} (${gerente.status})`);
    }
    expect(distintas).toEqual([]);
    // El recorrido distingue de verdad: al planner lo frenan al menos las de requireAdmin y la de usuarios (y las delegadas de catálogo con
    // `guardEscritura: requireAdmin`).
    expect(frenadosAlPlanner).toBeGreaterThanOrEqual(CASOS.filter((c) => c.guard === "requireAdmin" || c.guard === "requireVerUsuarios").length);
  }, 240_000);
});

describe("00b R-4: /api/usuarios con el gerente", () => {
  it("GET pasa el guard (requireVerUsuarios) y llega a leer perfiles; el planner y el comprador reciben 403", async () => {
    const g = await llamar({ ruta: "usuarios/route.ts", metodo: "GET" }, "gerente_compras");
    expect(g.rechazado).toBe(false);
    expect(g.tablas).toEqual(["perfiles"]);
    for (const rol of ["planner", "comprador"]) {
      const r = await llamar({ ruta: "usuarios/route.ts", metodo: "GET" }, rol);
      expect(r.rechazado, rol).toBe(true);
      expect(r.status).toBe(403);
    }
    const a = await llamar({ ruta: "usuarios/route.ts", metodo: "GET" }, "admin");
    expect(a.rechazado).toBe(false);
  });

  it("POST, PATCH y DELETE: 403 «Requiere permisos de administrador.» sin tocar perfiles ni Auth", async () => {
    for (const caso of [
      { ruta: "usuarios/route.ts", metodo: "POST" },
      { ruta: "usuarios/[id]/route.ts", metodo: "PATCH" },
      { ruta: "usuarios/[id]/route.ts", metodo: "DELETE" },
    ]) {
      const r = await llamar(caso, "gerente_compras");
      expect(r.status, nombreDe(caso)).toBe(403);
      expect(r.rechazado, nombreDe(caso)).toBe(true);
      expect(r.tablas).toEqual([]);
    }
  });

  it("sin sesión, GET /api/usuarios responde 401", async () => {
    estado.user = null;
    const modulo = await import("@/app/api/usuarios/route");
    const r = await modulo.GET();
    expect(r.status).toBe(401);
  });
});

describe("00b R-6: la decisión de dirección rechaza al gerente en la API", () => {
  it("POST /api/direccion/aprobaciones: 403 sin tocar datos; el tablero (GET) sí lo deja pasar", async () => {
    const post = await llamar({ ruta: "direccion/aprobaciones/route.ts", metodo: "POST" }, "gerente_compras");
    expect(post.status).toBe(403);
    expect(post.rechazado).toBe(true);
    const tablero = await llamar({ ruta: "direccion/tablero/route.ts", metodo: "GET" }, "gerente_compras");
    expect(tablero.rechazado).toBe(false);
  });
});
