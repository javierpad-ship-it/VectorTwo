import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LECTURAS_ABIERTAS_A_COMPRADOR, analizarRuta, limpiar, metodosConRequireUser } from "./api.guards.analizador";

/**
 * UX 3 · R-15 (servidor): `GET /api/responsables/mias` contra el guard REAL (no se mockea `@/lib/auth/guard`). Solo se simula quién
 * llama (`supabaseServer`) y la base (`supabaseAdmin`): `perfiles` para el guard y `responsables_genero_mundo` con un doble que aplica
 * de verdad los `eq` que pide el handler (y los anota). Cubre: 401 sin sesión, 403 de perfil inactivo o inexistente, cada rol ve solo lo
 * suyo, las inactivas no salen, sin duplicados, admin y planner reciben `[]` sin tocar la tabla (espía), 500 genérico si falla la base y
 * su registro en el analizador de guards.
 */

const C1 = "10000000-0000-4000-8000-0000000000c1";
const C2 = "10000000-0000-4000-8000-0000000000c2";
const C3 = "10000000-0000-4000-8000-0000000000c3";
const G = "10000000-0000-4000-8000-00000000000a";
const P = "10000000-0000-4000-8000-00000000000b";
const A = "10000000-0000-4000-8000-00000000000d";

const HOMBRE = "20000000-0000-4000-8000-000000000001";
const MUJER = "20000000-0000-4000-8000-000000000002";
const URBANO = "30000000-0000-4000-8000-000000000001";
const CASUAL = "30000000-0000-4000-8000-000000000002";
const FORMAL = "30000000-0000-4000-8000-000000000003";

type Fila = { genero_id: string; mundo_id: string; perfil_id: string; activo: boolean };

const estado = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  perfil: null as { id: string; email: string; nombre: string; rol: string; activo: boolean } | null,
  filas: [] as { genero_id: string; mundo_id: string; perfil_id: string; activo: boolean }[],
  falla: false,
  /** El doble devuelve todas las filas sin aplicar los `eq` (para probar la segunda barrera). */
  ignorarEq: false,
  /** Cada lectura de `responsables_genero_mundo`: los `eq` pedidos. */
  lecturas: [] as { eq: [string, unknown][]; select: string | null }[],
  otrasTablas: [] as string[],
}));

// SEG 1 (D-08): los guards REALES leen `headers()` para el chequeo de origen; fuera de una petición de Next se simula vacío (sin
// `Sec-Fetch-Site` ni `Origin`, que pasa). El rechazo por origen lo prueba tests/seg1.guard-origen.test.ts.
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: async () => ({ auth: { getUser: async () => ({ data: { user: estado.user } }) } }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    from: (tabla: string) => {
      if (tabla === "perfiles") {
        const cadena = { select: () => cadena, eq: () => cadena, maybeSingle: async () => ({ data: estado.perfil, error: null }) };
        return cadena;
      }
      if (tabla !== "responsables_genero_mundo") {
        estado.otrasTablas.push(tabla);
        throw new Error(`El handler tocó la tabla ${tabla}`);
      }
      const lectura = { eq: [] as [string, unknown][], select: null as string | null };
      estado.lecturas.push(lectura);
      const cadena = {
        select: (columnas: string) => {
          lectura.select = columnas;
          return cadena;
        },
        eq: (columna: string, valor: unknown) => {
          lectura.eq.push([columna, valor]);
          return cadena;
        },
        order: () => cadena,
        range: async (desde: number, hasta: number) => {
          if (estado.falla) return { data: null, error: { code: "57014", message: "canceling statement due to statement timeout", details: "", hint: "" } };
          const filtradas = estado.ignorarEq ? estado.filas : estado.filas.filter((f) => lectura.eq.every(([c, v]) => (f as Record<string, unknown>)[c] === v));
          return { data: filtradas.slice(desde, hasta + 1), error: null };
        },
      };
      return cadena;
    },
  }),
}));

import { GET } from "@/app/api/responsables/mias/route";
import { combinacionesActivasDe } from "@/lib/responsables/reglas";
import type { MisCombinacionesApi } from "@/lib/responsables/tipos-api";

const RAIZ = path.resolve(__dirname, "..");
const RUTA = "src/app/api/responsables/mias/route.ts";

/** Filas de la base de prueba: C1 (HOMBRE · URBANO activa, MUJER · CASUAL inactiva), C2, G (MUJER · CASUAL) y nada de C3, P ni A. */
const FILAS: Fila[] = [
  { genero_id: HOMBRE, mundo_id: URBANO, perfil_id: C1, activo: true },
  { genero_id: MUJER, mundo_id: CASUAL, perfil_id: C1, activo: false },
  { genero_id: HOMBRE, mundo_id: FORMAL, perfil_id: C2, activo: true },
  { genero_id: MUJER, mundo_id: URBANO, perfil_id: C2, activo: true },
  { genero_id: MUJER, mundo_id: FORMAL, perfil_id: G, activo: true },
  { genero_id: HOMBRE, mundo_id: CASUAL, perfil_id: G, activo: false },
];

function como(id: string, rol: string, activo = true) {
  estado.user = { id, email: `${id}@ejemplo.pe` };
  estado.perfil = { id, email: `${id}@ejemplo.pe`, nombre: id, rol, activo };
}

/** El handler no recibe la petición; aun así se le pasa una con `?perfil_id=` de otro para mostrar que no la mira. */
const llamar = (consulta = "") => (GET as unknown as (r: NextRequest) => Promise<Response>)(new NextRequest(`http://localhost/api/responsables/mias${consulta}`));
const cuerpo = async (r: Response) => (await r.json()) as { data?: MisCombinacionesApi; error?: string };

beforeEach(() => {
  estado.user = null;
  estado.perfil = null;
  estado.filas = FILAS.map((f) => ({ ...f }));
  estado.falla = false;
  estado.ignorarEq = false;
  estado.lecturas = [];
  estado.otrasTablas = [];
});

describe("R-15 · GET /api/responsables/mias con el guard real", () => {
  it("sin sesión responde 401 y no toca la tabla", async () => {
    const r = await llamar();
    expect(r.status).toBe(401);
    expect((await cuerpo(r)).error).toBe("No autenticado.");
    expect(estado.lecturas).toEqual([]);
  });

  it("perfil desactivado o inexistente: 403 del guard, sin tocar la tabla", async () => {
    como(C1, "comprador", false);
    expect((await llamar()).status).toBe(403);
    estado.user = { id: C1, email: "x@ejemplo.pe" };
    estado.perfil = null;
    expect((await llamar()).status).toBe(403);
    expect(estado.lecturas).toEqual([]);
  });

  it("el comprador C1 recibe solo su pareja activa: ni su fila inactiva ni las de C2 o G", async () => {
    como(C1, "comprador");
    const r = await llamar();
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect((await cuerpo(r)).data).toEqual({ combinaciones: [{ genero_id: HOMBRE, mundo_id: URBANO }] });
    // La consulta filtra en la base por el perfil de la sesión y por `activo = true`, y solo pide ids.
    expect(estado.lecturas).toHaveLength(1);
    expect(estado.lecturas[0].eq).toEqual(expect.arrayContaining([["perfil_id", C1], ["activo", true]]));
    expect(estado.lecturas[0].select).toBe("genero_id, mundo_id, perfil_id, activo");
  });

  it("la consulta de la URL se ignora: ?perfil_id=<otro> sigue devolviendo lo del que llama", async () => {
    como(C1, "comprador");
    const r = await llamar(`?perfil_id=${C2}&activo=0`);
    expect((await cuerpo(r)).data?.combinaciones).toEqual([{ genero_id: HOMBRE, mundo_id: URBANO }]);
    expect(estado.lecturas[0].eq).toEqual(expect.arrayContaining([["perfil_id", C1]]));
    expect(estado.lecturas[0].eq.some(([c, v]) => c === "perfil_id" && v === C2)).toBe(false);
    // Ni siquiera declara la petición: no hay forma de que un parámetro llegue a la consulta.
    const fuente = limpiar(readFileSync(path.join(RAIZ, RUTA), "utf8"));
    expect(fuente).toMatch(/export\s+async\s+function\s+GET\s*\(\s*\)/);
    expect(fuente).not.toMatch(/searchParams|nextUrl|request/);
  });

  it("cada rol ve solo lo suyo: C2 sus dos, el gerente G su activa, C3 nada", async () => {
    como(C2, "comprador");
    expect((await cuerpo(await llamar())).data?.combinaciones).toEqual([
      { genero_id: HOMBRE, mundo_id: FORMAL },
      { genero_id: MUJER, mundo_id: URBANO },
    ]);
    como(G, "gerente_compras");
    expect((await cuerpo(await llamar())).data?.combinaciones).toEqual([{ genero_id: MUJER, mundo_id: FORMAL }]);
    como(C3, "comprador");
    expect((await cuerpo(await llamar())).data?.combinaciones).toEqual([]);
  });

  it("aunque la base devolviera filas de otro perfil, inactivas o repetidas, la respuesta solo lleva las propias activas una vez", async () => {
    como(C1, "comprador");
    // Un doble que no aplica los `eq` y además repite una fila: la segunda barrera (`combinacionesActivasDe`) las descarta igual.
    estado.ignorarEq = true;
    estado.filas = [...FILAS, { genero_id: HOMBRE, mundo_id: URBANO, perfil_id: C1, activo: true }];
    const r = await llamar();
    expect((await cuerpo(r)).data?.combinaciones).toEqual([{ genero_id: HOMBRE, mundo_id: URBANO }]);
  });

  it("admin y planner reciben [] sin consultar la base (espía sobre el cliente), aunque tuvieran filas", async () => {
    estado.filas = [...FILAS, { genero_id: HOMBRE, mundo_id: URBANO, perfil_id: A, activo: true }, { genero_id: MUJER, mundo_id: CASUAL, perfil_id: P, activo: true }];
    for (const [id, rol] of [
      [A, "admin"],
      [P, "planner"],
    ] as const) {
      como(id, rol);
      const r = await llamar();
      expect(r.status, rol).toBe(200);
      expect((await cuerpo(r)).data, rol).toEqual({ combinaciones: [] });
    }
    expect(estado.lecturas).toEqual([]);
    expect(estado.otrasTablas).toEqual([]);
  });

  it("si la base falla responde un 500 con un mensaje genérico, sin el texto de Postgres", async () => {
    como(C1, "comprador");
    estado.falla = true;
    const silencio = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await llamar();
    silencio.mockRestore();
    expect(r.status).toBeGreaterThanOrEqual(500);
    const { error, data } = await cuerpo(r);
    expect(data).toBeUndefined();
    expect(typeof error).toBe("string");
    expect(error).not.toMatch(/statement|canceling|57014/);
  });

  it("solo toca la tabla de responsables (además del perfil del guard)", async () => {
    como(G, "gerente_compras");
    await llamar();
    expect(estado.otrasTablas).toEqual([]);
  });
});

describe("R-15 · la ruta figura en el analizador de guards", () => {
  const texto = readFileSync(path.join(RAIZ, RUTA), "utf8");

  it("su único handler (GET) abre con requireUser y no hay violaciones", () => {
    expect(analizarRuta(RUTA, texto)).toEqual([]);
    expect(metodosConRequireUser(texto)).toEqual(["GET"]);
  });

  it("está registrada en LECTURAS_ABIERTAS_A_COMPRADOR (el comprador la lee por diseño)", () => {
    expect(LECTURAS_ABIERTAS_A_COMPRADOR.has(`${RUTA}#GET`)).toBe(true);
  });

  it("los datos salen con supabaseAdmin y nunca con supabaseServer", () => {
    const limpio = limpiar(texto);
    expect(limpio).toMatch(/supabaseAdmin\(\)/);
    expect(limpio).not.toMatch(/supabaseServer/);
  });
});

describe("R-15 · combinacionesActivasDe (regla pura)", () => {
  it("solo las del perfil, solo las activas, sin repetir y en orden determinista", () => {
    const filas: Fila[] = [
      { genero_id: MUJER, mundo_id: URBANO, perfil_id: C1, activo: true },
      { genero_id: HOMBRE, mundo_id: URBANO, perfil_id: C1, activo: true },
      { genero_id: HOMBRE, mundo_id: URBANO, perfil_id: C1, activo: true },
      { genero_id: HOMBRE, mundo_id: CASUAL, perfil_id: C1, activo: false },
      { genero_id: HOMBRE, mundo_id: FORMAL, perfil_id: C2, activo: true },
    ];
    expect(combinacionesActivasDe(filas, C1)).toEqual([
      { genero_id: HOMBRE, mundo_id: URBANO },
      { genero_id: MUJER, mundo_id: URBANO },
    ]);
    expect(combinacionesActivasDe(filas, C3)).toEqual([]);
    expect(combinacionesActivasDe([], C1)).toEqual([]);
  });
});
