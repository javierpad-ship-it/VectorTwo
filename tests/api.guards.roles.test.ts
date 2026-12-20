import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { cuerpoDeFuncion, limpiar, primeraSentencia, rutasDeApi } from "./api.guards.analizador";

/**
 * Rutas de escritura contra los guards REALES (no se mockea `@/lib/auth/guard`):
 * solo se simula quién llama (`supabaseServer`) y su perfil (`supabaseAdmin`,
 * tabla `perfiles`). Para cada POST / PUT / PATCH / DELETE de la API:
 *   - sin sesión  -> 401;
 *   - rol comprador (solo lectura) -> 403;
 * y en ambos casos el handler no llega a tocar ninguna tabla de datos.
 *
 * Fuera de alcance: `tiendas` (tiene sus propios tests). `proyeccion` entra con sus guards reales (todas sus rutas son `requirePlanner`).
 * M8 (`/api/flujo` y `/api/compras`): toda escritura exige rol salvo las abiertas por decisión (importar, la OC y, desde 08g, crear compra y
 * editar sus borradores: el servicio frena al comprador fuera de SUS borradores con `403 solo_borrador_propio`); confirmar exige rol.
 */

const estado = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  rol: "comprador",
  tablasTocadas: [] as string[],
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
      if (tabla !== "perfiles") {
        estado.tablasTocadas.push(tabla);
        throw new Error(`El handler tocó la tabla ${tabla} antes de pasar el guard`);
      }
      const perfil = { id: "u1", email: "c@ejemplo.pe", nombre: "C", rol: estado.rol, activo: true };
      const cadena = { select: () => cadena, eq: () => cadena, maybeSingle: async () => ({ data: perfil, error: null }) };
      return cadena;
    },
    auth: {
      admin: {
        listUsers: async () => {
          estado.tablasTocadas.push("auth.admin");
          throw new Error("El handler llamó a Auth Admin antes de pasar el guard");
        },
      },
    },
  }),
}));

// M16: el servicio de cobertura se reemplaza por un stub (el bloque de abajo prueba solo el guard; el cálculo está en tests/cobertura.*).
const cobertura = vi.hoisted(() => ({ llamadas: [] as { perfilId: string; rol: string }[] }));
vi.mock("@/lib/cobertura/servicio", () => ({
  obtenerCobertura: async (u: { perfilId: string; rol: string }) => {
    cobertura.llamadas.push(u);
    return { data: { cobertura: { estado: "lista" }, serverTiming: "total;dur=1" }, respuesta: null };
  },
}));

const RAIZ = path.resolve(__dirname, "..");
const API = path.join(RAIZ, "src", "app", "api");
const ESCRITURA = ["POST", "PUT", "PATCH", "DELETE"] as const;
const EXCLUIDAS = /^tiendas\//;
const UUID = "00000000-0000-4000-8000-000000000001";

type Caso = { ruta: string; metodo: (typeof ESCRITURA)[number]; exigeRol: boolean };

/** Todas las escrituras de la API y si su guard exige rol de escritura (no basta con sesión). */
function casos(): Caso[] {
  const salida: Caso[] = [];
  for (const archivo of rutasDeApi(API)) {
    const ruta = path.relative(API, archivo).split(path.sep).join("/");
    if (EXCLUIDAS.test(ruta)) continue;
    const limpio = limpiar(readFileSync(archivo, "utf8"));
    for (const metodo of ESCRITURA) {
      const cuerpo = cuerpoDeFuncion(limpio, metodo);
      if (cuerpo === null) continue;
      const primera = primeraSentencia(cuerpo);
      // `requireUser` solo pide sesión (p. ej. previsualizar): no hay 403 para el comprador. Los delegados de catálogo escriben con guardEscritura.
      const exigeRol = primera.tipo === "delegado" || (primera.tipo === "guard" && primera.guard !== "requireUser");
      salida.push({ ruta, metodo, exigeRol });
    }
  }
  return salida;
}

const CASOS = casos();

async function llamar({ ruta, metodo }: Caso) {
  const modulo = (await import(/* @vite-ignore */ path.join(API, ruta))) as Record<string, (r: NextRequest, c: unknown) => Promise<Response>>;
  const handler = modulo[metodo];
  expect(handler, `${ruta} no exporta ${metodo}`).toBeTypeOf("function");
  const url = `http://localhost/api/${ruta.replace(/\/route\.ts$/, "").replace(/\[\w+\]/g, UUID)}`;
  const peticion = new NextRequest(url, {
    method: metodo,
    ...(metodo === "DELETE" ? {} : { body: "{}", headers: { "content-type": "application/json" } }),
  });
  const ctx = { params: Promise.resolve({ id: UUID, agrupacionId: UUID, recepcionId: UUID, lineaId: UUID, aprobadorId: UUID }) };
  return handler(peticion, ctx);
}

beforeEach(() => {
  estado.user = null;
  estado.rol = "comprador";
  estado.tablasTocadas = [];
});

describe("rutas de escritura: sesión y rol (guards reales)", () => {
  it("el recorrido encuentra las escrituras de los maestros (y deja fuera tiendas y proyección)", () => {
    expect(CASOS.length).toBeGreaterThan(40);
    expect(CASOS.some((c) => EXCLUIDAS.test(c.ruta))).toBe(false);
    expect(CASOS.some((c) => c.exigeRol)).toBe(true);
  });

  for (const caso of CASOS) {
    const nombre = `${caso.metodo} ${caso.ruta.replace(/\/route\.ts$/, "")}`;

    it(`${nombre}: sin sesión responde 401`, async () => {
      estado.user = null;
      const respuesta = await llamar(caso);
      expect(respuesta.status).toBe(401);
      expect(estado.tablasTocadas).toEqual([]);
    });

    if (caso.exigeRol) {
      it(`${nombre}: el comprador recibe 403`, async () => {
        estado.user = { id: "u1", email: "c@ejemplo.pe" };
        estado.rol = "comprador";
        const respuesta = await llamar(caso);
        expect(respuesta.status).toBe(403);
        expect(estado.tablasTocadas).toEqual([]);
      });
    }
  }
});

/** Las rutas de los agrupadores de compras (ficha 08b): el comprador las escribe, salvo cerrar, reabrir y cancelar. */
const esDeAgrupadores = (ruta: string) => /^compras\/(viajes|embarques|paquetes|agrupadores|viaje-activo)\//.test(ruta);
/**
 * Proveedores y fotos de línea (ficha 08c): su propio bloque más abajo. Solo `…/lineas/[lineaId]/fotos…` y `…/ficha`: las rutas de la captura
 * manual (08g: `[id]/lineas/route.ts` y `[id]/lineas/[lineaId]/route.ts`) van en el bloque M8.
 */
const esDe08c = (ruta: string) => /^compras\/(proveedores|fotos|\[id\]\/lineas\/\[lineaId\]\/(fotos|ficha))(\/|$)/.test(ruta);
const nombreDe = (c: Caso) => `${c.metodo} ${c.ruta.replace(/\/route\.ts$/, "")}`;

describe("M8: las escrituras de /api/flujo y /api/compras exigen rol de escritura (el comprador recibe 403)", () => {
  const m8 = CASOS.filter((c) => /^(flujo|compras)\//.test(c.ruta) && !esDeAgrupadores(c.ruta) && !esDe08c(c.ruta));

  it("están las escrituras de 0.13.0, 08b-1b, 08g, 08e, 08h y 08p (sin «Aceptar sugerencia», R-23); todas exigen rol salvo importar (decide el rol dentro), la OC (decisión 121), las cinco de captura y edición (D-08g-1), reprogramar lo vencido (08e, R-25), cambiar de etapa (08h) y guardar la forma de pago y marcar pagado (08p); confirmar, cerrar, deshacer un cierre y designar aprobadores y desmarcar pagado exigen rol", () => {
    const nombre = (c: Caso) => `${c.metodo} ${c.ruta.replace(/\/route\.ts$/, "")}`;
    expect(m8.map(nombre).sort()).toEqual(
      [
        "DELETE compras/[id]/recepciones/[recepcionId]",
        "POST compras/[id]/cancelar",
        "POST compras/[id]/recibir",
        "POST compras/importar",
        "PUT compras/[id]/oc",
        "PUT flujo/parametros",
        "POST compras/llegadas/cerrar",
        "POST compras/llegadas/cierres/[id]/deshacer",
        "POST compras/llegadas/reprogramar",
        "POST compras",
        "PATCH compras/[id]",
        "POST compras/[id]/lineas",
        "PATCH compras/[id]/lineas/[lineaId]",
        "DELETE compras/[id]/lineas/[lineaId]",
        "POST compras/[id]/confirmar",
        "POST compras/[id]/etapa",
        "PUT compras/aprobadores",
        // 08h §12: correo a SA (requirePlanner) y aprobadores externos (requireAdmin).
        "POST compras/[id]/correo-sa",
        "POST compras/[id]/correo-sa/enviar",
        "POST compras/[id]/etapa/sa-correo",
        "POST compras/aprobadores/externos",
        "DELETE compras/aprobadores/externos/[aprobadorId]",
        // 08p: forma de pago (los cuatro roles, decisiones 575 y 576) y desmarcar pagado (requirePlanner).
        "PUT compras/[id]/pagos",
        "POST compras/[id]/pagos/[pagoId]/pagado",
        "POST compras/[id]/pagos/[pagoId]/desmarcar",
      ].sort()
    );
    expect(m8.filter((c) => !c.exigeRol).map(nombre).sort()).toEqual(
      [
        "POST compras/importar",
        "PUT compras/[id]/oc",
        "POST compras",
        "PATCH compras/[id]",
        "POST compras/[id]/lineas",
        "PATCH compras/[id]/lineas/[lineaId]",
        "DELETE compras/[id]/lineas/[lineaId]",
        "POST compras/llegadas/reprogramar",
        "POST compras/[id]/etapa",
        "PUT compras/[id]/pagos",
        "POST compras/[id]/pagos/[pagoId]/pagado",
      ].sort()
    );
    expect(m8.find((c) => c.ruta === "compras/[id]/confirmar/route.ts")?.exigeRol).toBe(true);
    expect(m8.find((c) => c.ruta === "compras/[id]/pagos/[pagoId]/desmarcar/route.ts")?.exigeRol).toBe(true);
    expect(m8.find((c) => c.ruta === "compras/aprobadores/route.ts" && c.metodo === "PUT")?.exigeRol).toBe(true);
    expect(m8.find((c) => c.ruta === "compras/llegadas/cerrar/route.ts")?.exigeRol).toBe(true);
    expect(m8.find((c) => c.ruta === "compras/llegadas/cierres/[id]/deshacer/route.ts")?.exigeRol).toBe(true);
  });

  describe("08e (R-25): la alerta de llegadas vencidas es de admin y planner", () => {
    it("GET compras/llegadas/resumen: sin sesión 401 y el comprador 403, sin tocar tablas", async () => {
      const modulo = (await import(/* @vite-ignore */ path.join(API, "compras/llegadas/resumen/route.ts"))) as { GET: () => Promise<Response> };
      estado.user = null;
      expect((await modulo.GET()).status).toBe(401);
      estado.user = { id: "u1", email: "c@ejemplo.pe" };
      estado.rol = "comprador";
      expect((await modulo.GET()).status).toBe(403);
      expect(estado.tablasTocadas).toEqual([]);
    });
  });

  describe("08h: etapas y aprobadores", () => {
    const casoDe = (ruta: string, metodo: string) => {
      const c = CASOS.find((x) => x.ruta === ruta && x.metodo === metodo);
      if (!c) throw new Error(`no está ${metodo} ${ruta}`);
      return c;
    };

    it("POST compras/[id]/etapa: sin sesión 401; los cuatro roles pasan el guard y se frenan en el cuerpo (400) sin tocar datos", async () => {
      const caso = casoDe("compras/[id]/etapa/route.ts", "POST");
      estado.user = null;
      expect((await llamar(caso)).status).toBe(401);
      estado.user = { id: "u1", email: "c@ejemplo.pe" };
      for (const rol of ["comprador", "gerente_compras", "planner", "admin"]) {
        estado.rol = rol;
        expect((await llamar(caso)).status, rol).toBe(400);
        expect(estado.tablasTocadas, rol).toEqual([]);
      }
    });

    it("PUT compras/aprobadores: solo el admin (comprador, planner y gerente de compras 403, sin tocar tablas); el admin se frena en el cuerpo", async () => {
      const caso = casoDe("compras/aprobadores/route.ts", "PUT");
      estado.user = { id: "u1", email: "c@ejemplo.pe" };
      for (const rol of ["comprador", "planner", "gerente_compras"]) {
        estado.rol = rol;
        expect((await llamar(caso)).status, rol).toBe(403);
        expect(estado.tablasTocadas, rol).toEqual([]);
      }
      estado.rol = "admin";
      expect((await llamar(caso)).status).toBe(400);
      expect(estado.tablasTocadas).toEqual([]);
    });

    it("08h §12: el correo a SA y la respuesta por correo son de gestores (requirePlanner: el comprador 403; planner, gerente y admin se frenan en el cuerpo); los externos, solo del admin", async () => {
      estado.user = { id: "u1", email: "c@ejemplo.pe" };
      for (const r of ["compras/[id]/correo-sa/route.ts", "compras/[id]/correo-sa/enviar/route.ts", "compras/[id]/etapa/sa-correo/route.ts"]) {
        const caso = casoDe(r, "POST");
        expect(caso.exigeRol, r).toBe(true);
        estado.rol = "comprador";
        expect((await llamar(caso)).status, r).toBe(403);
        for (const rol of ["planner", "gerente_compras", "admin"]) {
          estado.rol = rol;
          expect((await llamar(caso)).status, `${r} ${rol}`).toBe(400);
        }
      }
      const externos = casoDe("compras/aprobadores/externos/route.ts", "POST");
      for (const rol of ["comprador", "planner", "gerente_compras"]) {
        estado.rol = rol;
        expect((await llamar(externos)).status, rol).toBe(403);
        expect((await llamar(casoDe("compras/aprobadores/externos/[aprobadorId]/route.ts", "DELETE"))).status, rol).toBe(403);
      }
      estado.rol = "admin";
      expect((await llamar(externos)).status).toBe(400);
      expect(estado.tablasTocadas).toEqual([]);
    });

    it("GET compras/[id]/correo-sa (vista previa con los correos de Para y CC): sin sesión 401 y el comprador 403, sin tocar tablas (B1, R-34)", async () => {
      const modulo = (await import(/* @vite-ignore */ path.join(API, "compras/[id]/correo-sa/route.ts"))) as { GET: (r: Request, c: { params: Promise<{ id: string }> }) => Promise<Response> };
      const ctx = { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000001" }) };
      const pedido = new Request("http://localhost/api/compras/x/correo-sa");
      estado.user = null;
      expect((await modulo.GET(pedido, ctx)).status).toBe(401);
      estado.user = { id: "u1", email: "c@ejemplo.pe" };
      estado.rol = "comprador";
      expect((await modulo.GET(pedido, ctx)).status).toBe(403);
      expect(estado.tablasTocadas).toEqual([]);
    });

    it("GET compras/aprobadores y GET compras/aprobaciones/resumen: sin sesión 401", async () => {
      estado.user = null;
      for (const r of ["compras/aprobadores/route.ts", "compras/aprobaciones/resumen/route.ts"]) {
        const modulo = (await import(/* @vite-ignore */ path.join(API, r))) as { GET: () => Promise<Response> };
        expect((await modulo.GET()).status, r).toBe(401);
      }
      expect(estado.tablasTocadas).toEqual([]);
    });
  });

  describe("08g: captura manual (crear, editar cabecera, agregar, editar y quitar línea; confirmar)", () => {
    const CAPTURA = [
      ["compras/route.ts", "POST"],
      ["compras/[id]/route.ts", "PATCH"],
      ["compras/[id]/lineas/route.ts", "POST"],
      ["compras/[id]/lineas/[lineaId]/route.ts", "PATCH"],
      ["compras/[id]/lineas/[lineaId]/route.ts", "DELETE"],
    ] as const;
    const casoDe = (ruta: string, metodo: string) => {
      const c = CASOS.find((x) => x.ruta === ruta && x.metodo === metodo);
      if (!c) throw new Error(`no está ${metodo} ${ruta}`);
      return c;
    };
    const confirmar = () => casoDe("compras/[id]/confirmar/route.ts", "POST");

    it("sin sesión, las seis responden 401 y no tocan ninguna tabla de datos", async () => {
      estado.user = null;
      for (const [ruta, metodo] of CAPTURA) expect((await llamar(casoDe(ruta, metodo))).status, `${metodo} ${ruta}`).toBe(401);
      expect((await llamar(confirmar())).status).toBe(401);
      expect(estado.tablasTocadas).toEqual([]);
    });

    it("el comprador recibe 403 al confirmar, sin tocar tablas", async () => {
      estado.user = { id: "u1", email: "c@ejemplo.pe" };
      estado.rol = "comprador";
      expect((await llamar(confirmar())).status).toBe(403);
      expect(estado.tablasTocadas).toEqual([]);
    });

    it("el comprador pasa el guard de las cinco abiertas y se frena en el cuerpo (400 con cuerpo vacío o sin revisión) sin tocar ninguna tabla de datos", async () => {
      estado.user = { id: "u1", email: "c@ejemplo.pe" };
      estado.rol = "comprador";
      for (const [ruta, metodo] of CAPTURA) expect((await llamar(casoDe(ruta, metodo))).status, `${metodo} ${ruta}`).toBe(400);
      expect(estado.tablasTocadas).toEqual([]);
    });

    it("admin y planner pasan el guard de las seis (también confirmar): con cuerpo vacío, 400 antes de leer datos", async () => {
      estado.user = { id: "u1", email: "c@ejemplo.pe" };
      for (const rol of ["planner", "admin"]) {
        estado.rol = rol;
        for (const [ruta, metodo] of CAPTURA) expect((await llamar(casoDe(ruta, metodo))).status, `${rol} ${metodo} ${ruta}`).toBe(400);
        expect((await llamar(confirmar())).status, `${rol} confirmar`).toBe(400);
        expect(estado.tablasTocadas, rol).toEqual([]);
      }
    });
  });

  it("PUT compras/[id]/oc (decisión 121): sin sesión 401; los tres roles pasan el guard (se frenan en el cuerpo, 400) y no tocan datos", async () => {
    const caso = CASOS.find((c) => c.ruta === "compras/[id]/oc/route.ts" && c.metodo === "PUT");
    expect(caso).toBeDefined();
    if (!caso) return;
    estado.user = null;
    expect((await llamar(caso)).status).toBe(401);
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    for (const rol of ["comprador", "planner", "admin"]) {
      estado.rol = rol;
      expect((await llamar(caso)).status, rol).toBe(400);
      expect(estado.tablasTocadas).toEqual([]);
    }
  });

  it("POST compras/importar: el comprador pasa el guard (el rol lo decide puedeImportar con el cuerpo), sin sesión 401, y no toca datos antes de leer el cuerpo", async () => {
    const caso = CASOS.find((c) => c.ruta === "compras/importar/route.ts" && c.metodo === "POST");
    expect(caso).toBeDefined();
    if (!caso) return;
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    for (const rol of ["comprador", "planner", "admin"]) {
      estado.rol = rol;
      // cuerpo vacío: pasa el guard y se frena en la validación del cuerpo (400), nunca en un 403 de rol
      const respuesta = await llamar(caso);
      expect(respuesta.status, rol).toBe(400);
      expect(estado.tablasTocadas).toEqual([]);
    }
  });
});

describe("08c: proveedores y fotos de línea: los tres roles escriben; desactivar y eliminar son del planner; limpiar fotos, del admin", () => {
  const c08 = CASOS.filter((c) => esDe08c(c.ruta));

  it("están las nueve escrituras de E1 y solo las de planner o admin exigen rol", () => {
    expect(c08.map(nombreDe).sort()).toEqual(
      [
        "POST compras/proveedores",
        "PATCH compras/proveedores/[id]",
        "DELETE compras/proveedores/[id]",
        "POST compras/proveedores/[id]/activo",
        "POST compras/[id]/lineas/[lineaId]/fotos",
        "DELETE compras/[id]/lineas/[lineaId]/fotos/[fotoId]",
        "POST compras/[id]/lineas/[lineaId]/fotos/traer",
        "PATCH compras/[id]/lineas/[lineaId]/ficha",
        "POST compras/fotos/limpiar",
      ].sort(),
    );
    expect(c08.filter((c) => c.exigeRol).map(nombreDe).sort()).toEqual(["DELETE compras/proveedores/[id]", "POST compras/fotos/limpiar", "POST compras/proveedores/[id]/activo"].sort());
  });

  it("POST compras/fotos/limpiar es de requireAdmin: el planner también recibe 403 y no toca datos", async () => {
    const caso = CASOS.find((c) => c.ruta === "compras/fotos/limpiar/route.ts" && c.metodo === "POST");
    expect(caso).toBeDefined();
    if (!caso) return;
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    for (const rol of ["comprador", "planner"]) {
      estado.rol = rol;
      expect((await llamar(caso)).status, rol).toBe(403);
      expect(estado.tablasTocadas).toEqual([]);
    }
  });
});

describe("08b: agrupadores de compras (decisiones 92 y 95): el comprador escribe; solo cerrar, reabrir y cancelar son de admin y planner", () => {
  const agr = CASOS.filter((c) => esDeAgrupadores(c.ruta));

  it("están las veinticuatro escrituras de 08b-1, 08b-1b, 08f y 08m", () => {
    expect(agr.map(nombreDe).sort()).toEqual(
      [
        "POST compras/viajes",
        "PATCH compras/viajes/[id]",
        "POST compras/viajes/[id]/estado",
        "POST compras/viajes/[id]/compras",
        "POST compras/embarques",
        "PATCH compras/embarques/[id]",
        "POST compras/embarques/[id]/estado",
        "POST compras/embarques/[id]/paquetes",
        "POST compras/embarques/[id]/asignar",
        "POST compras/embarques/[id]/quitar",
        "POST compras/embarques/[id]/paquete",
        "POST compras/embarques/[id]/fecha",
        "POST compras/embarques/[id]/fechas",
        "POST compras/embarques/[id]/pasar-pendientes",
        "POST compras/embarques/[id]/mover-oc",
        "POST compras/embarques/[id]/partir",
        "POST compras/embarques/[id]/validacion",
        "DELETE compras/embarques/[id]/validacion",
        "PATCH compras/paquetes/[id]",
        "POST compras/paquetes/[id]/estado",
        "POST compras/paquetes/[id]/mover",
        "POST compras/paquetes/[id]/ingreso",
        "POST compras/agrupadores/importar",
        "PUT compras/viaje-activo",
      ].sort(),
    );
  });

  it("solo exigen rol de planner el estado del viaje y el del paquete, y validar o quitar la validación de un embarque (08f; la acción de estado de un embarque se decide con el cuerpo: el comprador recibe 403 al cancelar)", () => {
    expect(agr.filter((c) => c.exigeRol).map(nombreDe).sort()).toEqual(
      ["POST compras/paquetes/[id]/estado", "POST compras/viajes/[id]/estado", "POST compras/embarques/[id]/validacion", "DELETE compras/embarques/[id]/validacion"].sort(),
    );
  });
});

/**
 * 08f §4.3 (R-10): validar un embarque y quitar su validación son de admin y planner (`requirePlanner` real). El comprador recibe 403 y sin
 * sesión, 401, aun con un cuerpo y una consulta VÁLIDOS: ninguno de los dos llega a tocar una tabla de datos ni a llamar a la base.
 */
describe("08f: POST y DELETE …/embarques/[id]/validacion (guard requirePlanner real)", () => {
  const RUTA = "compras/embarques/[id]/validacion/route.ts";
  type Handler = (r: NextRequest, c: unknown) => Promise<Response>;
  const cargar = async () => (await import(/* @vite-ignore */ path.join(API, RUTA))) as { POST: Handler; DELETE: Handler };
  const url = `http://localhost/api/compras/embarques/${UUID}/validacion`;
  const ctx = { params: Promise.resolve({ id: UUID }) };
  const validar = async () =>
    (await cargar()).POST(new NextRequest(url, { method: "POST", body: JSON.stringify({ revision: 3, huella: "a".repeat(32), nota: "Coincide con Por recibir" }), headers: { "content-type": "application/json" } }), ctx);
  const quitar = async () => (await cargar()).DELETE(new NextRequest(`${url}?validacion=${UUID}`, { method: "DELETE" }), ctx);

  it("los dos métodos abren con requirePlanner como primera sentencia", () => {
    const limpio = limpiar(readFileSync(path.join(API, RUTA), "utf8"));
    for (const metodo of ["POST", "DELETE"]) expect(primeraSentencia(cuerpoDeFuncion(limpio, metodo) ?? ""), metodo).toMatchObject({ tipo: "guard", guard: "requirePlanner" });
  });

  it("sin sesión: 401 en los dos, sin tocar ninguna tabla de datos", async () => {
    estado.user = null;
    expect((await validar()).status).toBe(401);
    expect((await quitar()).status).toBe(401);
    expect(estado.tablasTocadas).toEqual([]);
  });

  it("el comprador: 403 en los dos, sin tocar ninguna tabla de datos", async () => {
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    estado.rol = "comprador";
    expect((await validar()).status).toBe(403);
    expect((await quitar()).status).toBe(403);
    expect(estado.tablasTocadas).toEqual([]);
  });
});

/**
 * 07f: «Ver por tienda» (`GET …/crecimientos/por-tienda`) es una lectura con `requirePlanner`, como el resto de la API de proyección: el comprador recibe 403 y sin sesión
 * recibe 401. Aquí van los guards REALES: ni el 401 ni el 403 tocan ninguna tabla de datos.
 */
describe("07f: GET …/crecimientos/por-tienda (guard requirePlanner real)", () => {
  const RUTA = "proyeccion/proyecciones/[id]/crecimientos/por-tienda/route.ts";
  const consultar = async (consulta = "") => {
    const modulo = (await import(/* @vite-ignore */ path.join(API, RUTA))) as { GET: (r: NextRequest, c: unknown) => Promise<Response> };
    const url = `http://localhost/api/${RUTA.replace(/\/route\.ts$/, "").replace(/\[\w+\]/g, UUID)}${consulta}`;
    return modulo.GET(new NextRequest(url), { params: Promise.resolve({ id: UUID }) });
  };

  it("abre con requirePlanner como primera sentencia", () => {
    const cuerpo = cuerpoDeFuncion(limpiar(readFileSync(path.join(API, RUTA), "utf8")), "GET");
    expect(cuerpo).not.toBeNull();
    expect(primeraSentencia(cuerpo ?? "")).toMatchObject({ tipo: "guard", guard: "requirePlanner" });
  });

  it("sin sesión responde 401 y no toca ninguna tabla de datos", async () => {
    estado.user = null;
    expect((await consultar(`?gm=resto`)).status).toBe(401);
    expect(estado.tablasTocadas).toEqual([]);
  });

  it("la lista de conjuntos (sin gm, corrección 2026-11-05) tiene el mismo guard: sin sesión 401 y el comprador 403, sin tocar datos", async () => {
    estado.user = null;
    expect((await consultar()).status).toBe(401);
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    estado.rol = "comprador";
    expect((await consultar()).status).toBe(403);
    expect(estado.tablasTocadas).toEqual([]);
  });

  it("el comprador recibe 403 y no toca ninguna tabla de datos", async () => {
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    estado.rol = "comprador";
    expect((await consultar(`?gm=resto`)).status).toBe(403);
    expect(estado.tablasTocadas).toEqual([]);
  });

  it("admin y planner pasan el guard (nunca 401 ni 403): con un gm mal formado, 400 antes de leer datos", async () => {
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    for (const rol of ["admin", "planner"]) {
      estado.rol = rol;
      const respuesta = await consultar("?gm=mal");
      expect(respuesta.status, rol).toBe(400);
      expect(estado.tablasTocadas, rol).toEqual([]);
    }
  });
});

/**
 * M14: el tablero de aprobación de dirección (`/api/direccion/*`). Las cinco lecturas son de `requirePlanner` (el comprador no ve Planificación, decisión 113)
 * y aprobar es de `requireAdmin` (el planner tampoco aprueba). Con los guards REALES: ni el 401 ni el 403 tocan ninguna tabla de datos.
 */
describe("M14: /api/direccion (guards reales)", () => {
  const LECTURAS = ["opciones", "tablero", "bloqueos", "aprobaciones", "estado"] as const;
  const modulo = async (ruta: string) => (await import(/* @vite-ignore */ path.join(API, "direccion", ruta, "route.ts"))) as Record<string, (r: NextRequest) => Promise<Response>>;
  const leer = async (ruta: string, consulta = "") => (await modulo(ruta)).GET(new NextRequest(`http://localhost/api/direccion/${ruta}${consulta}`));
  const aprobar = async () => (await modulo("aprobaciones")).POST(new NextRequest("http://localhost/api/direccion/aprobaciones", { method: "POST", body: "{}", headers: { "content-type": "application/json" } }));

  it("están las seis rutas: cinco `GET` con `requirePlanner` y el `POST` de aprobaciones con `requireAdmin`, como primera sentencia", () => {
    for (const ruta of LECTURAS) {
      const cuerpo = cuerpoDeFuncion(limpiar(readFileSync(path.join(API, "direccion", ruta, "route.ts"), "utf8")), "GET");
      expect(cuerpo, ruta).not.toBeNull();
      expect(primeraSentencia(cuerpo ?? ""), ruta).toMatchObject({ tipo: "guard", guard: "requirePlanner" });
    }
    const post = cuerpoDeFuncion(limpiar(readFileSync(path.join(API, "direccion", "aprobaciones", "route.ts"), "utf8")), "POST");
    expect(primeraSentencia(post ?? "")).toMatchObject({ tipo: "guard", guard: "requireAdmin" });
    expect(CASOS.filter((c) => c.ruta.startsWith("direccion/")).map(nombreDe)).toEqual(["POST direccion/aprobaciones"]);
  });

  it("sin sesión, las seis responden 401 y no tocan ninguna tabla de datos", async () => {
    estado.user = null;
    for (const ruta of LECTURAS) expect((await leer(ruta, `?proyeccion_id=${UUID}`)).status, ruta).toBe(401);
    expect((await aprobar()).status).toBe(401);
    expect(estado.tablasTocadas).toEqual([]);
  });

  it("el comprador recibe 403 en las seis; el planner, 403 al aprobar; ninguno toca datos", async () => {
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    estado.rol = "comprador";
    for (const ruta of LECTURAS) expect((await leer(ruta, `?proyeccion_id=${UUID}`)).status, ruta).toBe(403);
    expect((await aprobar()).status).toBe(403);
    estado.rol = "planner";
    expect((await aprobar()).status).toBe(403);
    expect(estado.tablasTocadas).toEqual([]);
  });

  it("admin y planner pasan el guard de las lecturas (nunca 401 ni 403): con la consulta mal formada, 400 antes de leer datos; el admin pasa el de aprobar", async () => {
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    for (const rol of ["admin", "planner"]) {
      estado.rol = rol;
      for (const ruta of ["tablero", "bloqueos", "aprobaciones", "estado"] as const) {
        const respuesta = await leer(ruta, "?proyeccion_id=no-es-uuid");
        expect(respuesta.status, `${rol} ${ruta}`).toBe(400);
      }
      expect(estado.tablasTocadas, rol).toEqual([]);
    }
    estado.rol = "admin";
    // Cuerpo vacío: pasa el guard y se frena en la validación.
    expect((await aprobar()).status).toBe(400);
    expect(estado.tablasTocadas).toEqual([]);
  });
});

/**
 * 07i: el seguimiento mensual (`/api/seguimiento/*`). Las cinco lecturas y el `POST` de revisiones son de `requirePlanner` (el comprador no ve
 * Planificación). Con los guards REALES: ni el 401 ni el 403 tocan ninguna tabla de datos; con la consulta o el cuerpo mal formados, 400 antes de leer.
 */
describe("07i: /api/seguimiento (guards reales)", () => {
  const LECTURAS = ["", "opciones", "detalle", "resumen", "revisiones"] as const;
  const archivo = (ruta: string) => path.join(API, "seguimiento", ruta, "route.ts");
  const modulo = async (ruta: string) => (await import(/* @vite-ignore */ archivo(ruta))) as Record<string, (r: NextRequest) => Promise<Response>>;
  const leer = async (ruta: string, consulta = "") => (await modulo(ruta)).GET(new NextRequest(`http://localhost/api/seguimiento${ruta ? `/${ruta}` : ""}${consulta}`));
  const revisar = async (cuerpo = "{}") =>
    (await modulo("revisiones")).POST(new NextRequest("http://localhost/api/seguimiento/revisiones", { method: "POST", body: cuerpo, headers: { "content-type": "application/json" } }));

  it("seis handlers con `requirePlanner` como primera sentencia; el `POST` de revisiones está en el recorrido de escrituras", () => {
    for (const ruta of LECTURAS) {
      const cuerpo = cuerpoDeFuncion(limpiar(readFileSync(archivo(ruta), "utf8")), "GET");
      expect(primeraSentencia(cuerpo ?? ""), ruta).toMatchObject({ tipo: "guard", guard: "requirePlanner" });
    }
    const post = cuerpoDeFuncion(limpiar(readFileSync(archivo("revisiones"), "utf8")), "POST");
    expect(primeraSentencia(post ?? "")).toMatchObject({ tipo: "guard", guard: "requirePlanner" });
    expect(CASOS.filter((c) => c.ruta.startsWith("seguimiento/")).map((c) => `${c.metodo} ${c.ruta}`)).toEqual(["POST seguimiento/revisiones/route.ts"]);
  });

  it("sin sesión, 401; el comprador, 403; ninguno toca datos", async () => {
    estado.user = null;
    for (const ruta of LECTURAS) expect((await leer(ruta, `?referencia=${UUID}&gml_id=${UUID}`)).status, ruta).toBe(401);
    expect((await revisar()).status).toBe(401);
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    estado.rol = "comprador";
    for (const ruta of LECTURAS) expect((await leer(ruta, `?referencia=${UUID}&gml_id=${UUID}`)).status, ruta).toBe(403);
    expect((await revisar()).status).toBe(403);
    expect(estado.tablasTocadas).toEqual([]);
  });

  it("admin y planner pasan el guard: consulta o cuerpo mal formados → 400 antes de leer datos", async () => {
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    for (const rol of ["admin", "planner"]) {
      estado.rol = rol;
      expect((await leer("", "?segmento=otra-cosa")).status, rol).toBe(400);
      expect((await leer("detalle", "?gml_id=no-es-uuid")).status, rol).toBe(400);
      expect((await leer("revisiones", "")).status, rol).toBe(400);
      expect((await revisar()).status, rol).toBe(400);
      expect(estado.tablasTocadas, rol).toEqual([]);
    }
  });
});

/**
 * 07j: la mesa de decisión (`/api/mesa/*`). Leer y decidir, `requirePlanner` (el comprador no ve Planificación); importar, `requireAdmin` (el
 * planner recibe 403). Con los guards REALES: ni el 401 ni el 403 tocan ninguna tabla de datos; consulta o cuerpo mal formados, 400 antes de leer.
 */
describe("07j: /api/mesa (guards reales)", () => {
  const SLUG = "polos-alfa";
  const archivo = (ruta: string) => path.join(API, "mesa", ruta, "route.ts");
  type Handler = (r: NextRequest, c: { params: Promise<{ id: string }> }) => Promise<Response>;
  const modulo = async (ruta: string) => (await import(/* @vite-ignore */ archivo(ruta))) as Record<string, Handler>;
  const ctx = { params: Promise.resolve({ id: SLUG }) };
  const url = (ruta: string, consulta = "") => `http://localhost/api/mesa${ruta ? `/${ruta.replace("[id]", SLUG)}` : ""}${consulta}`;
  const leer = async (ruta: string, consulta = "") => (await modulo(ruta)).GET(new NextRequest(url(ruta, consulta)), ctx);
  const enviar = async (ruta: string, metodo: "POST" | "PATCH", cuerpo = "{}") =>
    (await modulo(ruta))[metodo](new NextRequest(url(ruta), { method: metodo, body: cuerpo, headers: { "content-type": "application/json" } }), ctx);

  const LECTURAS = ["", "opciones", "estado", "laminas/[id]", "laminas/[id]/versiones", "escrituras", "pendientes", "exportar"] as const;
  const DECIDIR = [
    ["corridas", "POST"],
    ["laminas/[id]", "PATCH"],
    ["laminas/[id]/ajustes", "POST"],
    ["laminas/[id]/aprobar", "POST"],
    ["laminas/[id]/retirar", "POST"],
    ["laminas/[id]/lamina-propia", "POST"],
    ["escritura/simular", "POST"],
    ["escritura/adoptar", "POST"],
    ["escritura", "POST"],
  ] as const;
  // «Deshacer» lleva el id del lote en la ruta (no el de la lámina).
  const LOTE = "11111111-1111-4111-8111-111111111111";
  const deshacer = async (cuerpo = "{}") =>
    (await import(/* @vite-ignore */ archivo("lotes/[loteId]/deshacer"))).POST(
      new NextRequest(`http://localhost/api/mesa/lotes/${LOTE}/deshacer`, { method: "POST", body: cuerpo, headers: { "content-type": "application/json" } }),
      { params: Promise.resolve({ loteId: LOTE }) }
    ) as Promise<Response>;
  // E1c (R52): catálogo, deshacer e importador son solo admin; «Darle lámina propia» va con DECIDIR (admin y planner; el comprador recibe 403).
  const IMPORTAR = ["importar", "importar/previsualizar", "catalogo", "catalogo/previsualizar", "catalogo/deshacer"] as const;

  it("las escrituras de la mesa están en el recorrido y exigen rol", () => {
    const mesa = CASOS.filter((c) => c.ruta.startsWith("mesa/")).map((c) => `${c.metodo} ${c.ruta}`).sort();
    expect(mesa).toEqual(
      [
        "POST mesa/corridas/route.ts",
        "POST mesa/importar/previsualizar/route.ts",
        "POST mesa/importar/route.ts",
        "POST mesa/catalogo/route.ts",
        "POST mesa/catalogo/previsualizar/route.ts",
        "POST mesa/catalogo/deshacer/route.ts",
        "POST mesa/laminas/[id]/lamina-propia/route.ts",
        "PATCH mesa/laminas/[id]/route.ts",
        "POST mesa/laminas/[id]/ajustes/route.ts",
        "POST mesa/laminas/[id]/aprobar/route.ts",
        "POST mesa/laminas/[id]/retirar/route.ts",
        "POST mesa/escritura/simular/route.ts",
        "POST mesa/escritura/adoptar/route.ts",
        "POST mesa/escritura/route.ts",
        "POST mesa/lotes/[loteId]/deshacer/route.ts",
      ].sort()
    );
    expect(CASOS.filter((c) => c.ruta.startsWith("mesa/")).every((c) => c.exigeRol)).toBe(true);
  });

  it("sin sesión, 401; el comprador, 403 en todo; ninguno toca datos", async () => {
    estado.user = null;
    for (const r of LECTURAS) expect((await leer(r)).status, r).toBe(401);
    for (const [r, m] of DECIDIR) expect((await enviar(r, m)).status, r).toBe(401);
    for (const r of IMPORTAR) expect((await enviar(r, "POST")).status, r).toBe(401);
    expect((await deshacer()).status, "deshacer").toBe(401);
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    estado.rol = "comprador";
    for (const r of LECTURAS) expect((await leer(r)).status, r).toBe(403);
    for (const [r, m] of DECIDIR) expect((await enviar(r, m)).status, r).toBe(403);
    for (const r of IMPORTAR) expect((await enviar(r, "POST")).status, r).toBe(403);
    expect((await deshacer()).status, "deshacer").toBe(403);
    expect(estado.tablasTocadas).toEqual([]);
  });

  it("importar es solo admin: el planner recibe 403 sin tocar datos", async () => {
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    estado.rol = "planner";
    for (const r of IMPORTAR) expect((await enviar(r, "POST")).status, r).toBe(403);
    expect(estado.tablasTocadas).toEqual([]);
  });

  it("admin y planner pasan el guard: consulta o cuerpo mal formados → 400 antes de leer datos", async () => {
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    for (const rol of ["admin", "planner"]) {
      estado.rol = rol;
      expect((await leer("", "?grupo=otro")).status, rol).toBe(400);
      expect((await leer("exportar", "?grupo=otro")).status, rol).toBe(400);
      expect((await leer("opciones", "?anio=hola")).status, rol).toBe(400);
      expect((await leer("laminas/[id]", "?comparar=otra")).status, rol).toBe(400);
      for (const [r, m] of DECIDIR) expect((await enviar(r, m)).status, `${rol} ${r}`).toBe(400);
      expect((await leer("escrituras", "?proyeccion=otra")).status, `${rol} escrituras`).toBe(400);
      expect((await leer("pendientes", "?proyeccion=otra")).status, `${rol} pendientes`).toBe(400);
      expect((await deshacer()).status, `${rol} deshacer`).toBe(400);
      expect(estado.tablasTocadas, rol).toEqual([]);
    }
    estado.rol = "admin";
    for (const r of IMPORTAR) expect((await enviar(r, "POST", r.startsWith("catalogo") ? '{"umbral":50}' : "{}")).status, r).toBe(400);
    expect(estado.tablasTocadas).toEqual([]);
  });
});

/**
 * M16: la cobertura de líneas de Inicio (`GET /api/cobertura`, ficha 16 §3.1, decisión 310). `requireUser`: los cuatro roles la ven (si se apaga
 * `COMPRADOR_VE_CIFRAS_PLAN`, el servicio recorta las cifras del plan). Con el guard REAL: sin sesión, 401 sin tocar datos; un parámetro cualquiera, 400 antes de calcular.
 */
describe("M16: /api/cobertura (guard real)", () => {
  const archivo = path.join(API, "cobertura", "route.ts");
  const leer = async (consulta = "") =>
    ((await import(/* @vite-ignore */ archivo)) as Record<string, (r: NextRequest) => Promise<Response>>).GET(new NextRequest(`http://localhost/api/cobertura${consulta}`));

  beforeEach(() => {
    cobertura.llamadas = [];
  });

  it("un solo `GET` con `requireUser` como primera sentencia y sin escrituras", () => {
    const cuerpo = cuerpoDeFuncion(limpiar(readFileSync(archivo, "utf8")), "GET");
    expect(primeraSentencia(cuerpo ?? "")).toMatchObject({ tipo: "guard", guard: "requireUser" });
    expect(CASOS.filter((c) => c.ruta.startsWith("cobertura/"))).toEqual([]);
  });

  it("sin sesión, 401 sin tocar datos ni calcular", async () => {
    estado.user = null;
    expect((await leer()).status).toBe(401);
    expect(estado.tablasTocadas).toEqual([]);
    expect(cobertura.llamadas).toEqual([]);
  });

  it("los cuatro roles reciben 200 con el `Server-Timing`; el servicio recibe el rol y el perfil de quien llama", async () => {
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    for (const rol of ["admin", "planner", "gerente_compras", "comprador"]) {
      estado.rol = rol;
      const r = await leer();
      expect(r.status, rol).toBe(200);
      expect(r.headers.get("Server-Timing"), rol).toBe("total;dur=1");
      expect(await r.json(), rol).toEqual({ data: { estado: "lista" } });
    }
    expect(cobertura.llamadas).toEqual(["admin", "planner", "gerente_compras", "comprador"].map((rol) => ({ perfilId: "u1", rol })));
    expect(estado.tablasTocadas).toEqual([]);
  });

  it("con un parámetro cualquiera, 400 antes de calcular", async () => {
    estado.user = { id: "u1", email: "c@ejemplo.pe" };
    const r = await leer("?anio=2027");
    expect(r.status).toBe(400);
    expect(cobertura.llamadas).toEqual([]);
  });
});
