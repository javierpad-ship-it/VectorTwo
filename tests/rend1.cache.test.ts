import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./direccion.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteRend1 } = await import("./rend1.escenario");
  return { supabaseAdmin: () => clienteRend1() };
});
vi.mock("@/lib/tiendas/estado", async (original) => {
  const soporte = await import("./direccion.soporte");
  return { ...(await original<typeof import("@/lib/tiendas/estado")>()), hoyLima: () => soporte.relojDePrueba.hoy };
});

import { supabaseAdmin } from "@/lib/supabase/admin";
import { epocaMaestros, invalidarMaestros } from "@/lib/api/epoca-maestros";
import { CacheDireccion, falloDe, respuestaDeFallo, type FalloSerializable } from "@/lib/direccion/cache";
import { catalogoCacheado, contextoLectura, tamaniosCachesContexto, TTL_CONTEXTO_MS } from "@/lib/proyeccion/cache-contexto";
import { entradasCacheFilas, filasLigerasCacheadas } from "@/lib/proyeccion/cache-filas";
import { proyeccionOr404 } from "@/lib/proyeccion/servicio-base";
import { relojDePrueba } from "./direccion.soporte";
import { reiniciarRegistro } from "./proyeccion.fake-db";
import { vaciarCachesExistentes } from "./rend1.caches";
import { AHORA, HOY, VIVA, base, conteo, montarRend1 } from "./rend1.escenario";
import { PETICIONES } from "./rend1.peticiones";

/**
 * REND 1 · P4 (R2, R3, R12): la concurrencia de las cachés nuevas. Single-flight con éxito y con error (el mismo estado, cuerpo y `Retry-After`
 * para todos), una carga durante la que cambia la época o la revisión se devuelve pero no se guarda, el TTL y el TTL anidado (con `ahora`
 * inyectado o el reloj fijo) y el cambio de día en Lima. Sintético.
 */

type Db = ReturnType<typeof supabaseAdmin>;

/** Un cliente que responde `57014` (consulta cortada por tiempo) a toda lectura de `tabla` y deja pasar el resto. */
function clienteQueFallaEn(tabla: string): Db {
  const real = supabaseAdmin();
  const cadena: Record<string | symbol, unknown> = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === "then") return (ok: (r: unknown) => void) => setTimeout(() => ok({ data: null, error: { code: "57014", message: "canceling statement due to statement timeout", details: "", hint: "" } }), 5);
        return () => cadena;
      },
    }
  );
  const desde = real.from.bind(real) as (t: string) => unknown;
  return { ...real, from: (t: string) => (t === tabla ? cadena : desde(t)) } as unknown as Db;
}

const vecesQueSeLeyo = (tabla: string) => conteo().porTabla[tabla] ?? 0;

beforeEach(() => {
  vaciarCachesExistentes();
  montarRend1("planner");
  vi.setSystemTime(AHORA);
});
afterEach(() => {
  base.demoraMs = 0;
  vi.useRealTimers();
});

describe("P4 · single-flight (R3)", () => {
  it("tres lecturas simultáneas del contexto hacen una sola carga", async () => {
    const d = supabaseAdmin();
    base.demoraMs = 5;
    const r = await Promise.all([contextoLectura(d, HOY), contextoLectura(d, HOY), contextoLectura(d, HOY)]);
    expect(r.every((x) => x.respuesta === null)).toBe(true);
    expect(r[1].data).toBe(r[0].data);
    expect(r[2].data).toBe(r[0].data);
    expect(vecesQueSeLeyo("tiendas")).toBe(1);
    expect(vecesQueSeLeyo("generos")).toBe(1);
  });

  it("tres lecturas simultáneas que fallan reciben el mismo estado y el mismo cuerpo, y nada se guarda", async () => {
    const d = clienteQueFallaEn("tiendas");
    const r = await Promise.all([contextoLectura(d, HOY), contextoLectura(d, HOY), contextoLectura(d, HOY)]);
    const vistos = await Promise.all(r.map(async (x) => ({ status: x.respuesta?.status, cuerpo: await x.respuesta?.text() })));
    expect(vistos[0].status).toBe(503);
    expect(vistos[1]).toEqual(vistos[0]);
    expect(vistos[2]).toEqual(vistos[0]);
    expect(tamaniosCachesContexto().contexto).toBe(0);
  });

  it("el error compartido conserva estado, cuerpo y cabeceras, incluido el `Retry-After`", async () => {
    const cache = new CacheDireccion<string>(60_000, 2);
    let cargas = 0;
    const cargar = async () => {
      cargas += 1;
      await new Promise((ok) => setTimeout(ok, 5));
      const r = NextResponse.json({ error: "La lectura tardó demasiado.", codigo: "lectura_lenta" }, { status: 503, headers: { "Retry-After": "7" } });
      return { data: null, error: await falloDe(r) };
    };
    const r = await Promise.all([1, 2, 3].map(() => cache.obtener<FalloSerializable>("k", cargar)));
    expect(cargas).toBe(1);
    const respuestas = r.map((x) => respuestaDeFallo(x.error as FalloSerializable));
    for (const x of respuestas) {
      expect(x.status).toBe(503);
      expect(x.headers.get("Retry-After")).toBe("7");
      expect(await x.json()).toEqual({ error: "La lectura tardó demasiado.", codigo: "lectura_lenta" });
    }
    expect(cache.tamanio).toBe(0);
  });

  it("una petición posterior a una escritura no se suma a la carga de la época anterior", async () => {
    const d = supabaseAdmin();
    base.demoraMs = 10;
    const vieja = contextoLectura(d, HOY);
    await new Promise((ok) => setTimeout(ok, 1));
    invalidarMaestros();
    const nueva = contextoLectura(d, HOY);
    const [a, b] = await Promise.all([vieja, nueva]);
    expect(a.data).not.toBe(b.data);
    expect(vecesQueSeLeyo("tiendas")).toBe(2);
  });
});

describe("P4 · lo leído durante una escritura no se guarda (R2)", () => {
  it("si la época cambia durante una carga demorada, la carga responde pero no guarda", async () => {
    const d = supabaseAdmin();
    base.demoraMs = 10;
    const carga = contextoLectura(d, HOY);
    await new Promise((ok) => setTimeout(ok, 1));
    invalidarMaestros();
    const r = await carga;
    expect(r.respuesta).toBeNull();
    expect(r.data).not.toBeNull();
    expect(tamaniosCachesContexto()).toEqual({ nivel: 0, catalogo: 0, estadoGml: 0, contexto: 0 });
    // Con la época nueva sí se guarda.
    base.demoraMs = 0;
    await contextoLectura(d, HOY);
    expect(tamaniosCachesContexto().contexto).toBe(1);
    expect(epocaMaestros()).toBe(1);
  });

  it("si la revisión de la proyección cambia durante la lectura de las filas, se devuelven pero no se guardan", async () => {
    const d = supabaseAdmin();
    const p = await proyeccionOr404(d, VIVA);
    if (p.respuesta) throw new Error("sin viva");
    base.demoraMs = 10;
    const carga = filasLigerasCacheadas(d, p.data, { revision: 7 });
    await new Promise((ok) => setTimeout(ok, 1));
    const rev = (base.tablas.proyeccion_revision ?? []).find((x) => x.proyeccion_id === VIVA);
    if (!rev) throw new Error("sin revisión");
    rev.revision = 8;
    const r = await carga;
    expect(r.respuesta).toBeNull();
    expect(r.data?.length).toBeGreaterThan(1000);
    expect(entradasCacheFilas()).toBe(0);
    base.demoraMs = 0;
    await filasLigerasCacheadas(d, p.data, { revision: 8 });
    expect(entradasCacheFilas()).toBe(1);
  });
});

describe("P4 · TTL (R12)", () => {
  it("lo guardado vence con el TTL (con `ahora` inyectado)", async () => {
    const cache = new CacheDireccion<number>(60_000, 2);
    let t = 1_000;
    let cargas = 0;
    const leer = () => cache.obtener<never>("k", async () => ({ data: ++cargas, error: null }), { ahora: () => t });
    expect((await leer()).data).toBe(1);
    t += 59_999;
    expect((await leer()).data).toBe(1);
    t += 1;
    expect((await leer()).data).toBe(2);
  });

  it("anidado: un valor armado con una fuente guardada vence con ella (expira = min)", async () => {
    const fuente = new CacheDireccion<string>(60_000, 2);
    const derivado = new CacheDireccion<string>(60_000, 2);
    let t = 0;
    let cargasDerivado = 0;
    const ahora = () => t;
    const leerDerivado = () =>
      derivado.obtener<never>(
        "d",
        async () => {
          cargasDerivado += 1;
          const f = await fuente.obtener<never>("f", async () => ({ data: "fuente", error: null }), { ahora });
          return { data: `derivado de ${f.data}`, error: null, expira: f.expira };
        },
        { ahora }
      );
    await fuente.obtener<never>("f", async () => ({ data: "fuente", error: null }), { ahora });
    t = 30_000;
    const r = await leerDerivado();
    // La fuente vence en 60 s; el derivado, armado a los 30 s, vence con ella (no a los 90 s).
    expect(r.expira).toBe(60_000);
    t = 59_999;
    await leerDerivado();
    expect(cargasDerivado).toBe(1);
    t = 60_000;
    await leerDerivado();
    expect(cargasDerivado).toBe(2);
    // `expiraAntesDe` también acota.
    const otro = new CacheDireccion<number>(60_000, 2);
    expect((await otro.obtener<never>("x", async () => ({ data: 1, error: null }), { ahora: () => 0, expiraAntesDe: 5_000 })).expira).toBe(5_000);
  });

  it("el contexto vence con el catálogo con que se armó", async () => {
    const d = supabaseAdmin();
    const t0 = AHORA.getTime();
    expect((await catalogoCacheado(d)).respuesta).toBeNull();
    vi.setSystemTime(t0 + 30_000);
    expect((await contextoLectura(d, HOY)).respuesta).toBeNull();
    reiniciarRegistro();
    vi.setSystemTime(t0 + TTL_CONTEXTO_MS - 1);
    await contextoLectura(d, HOY);
    expect(vecesQueSeLeyo("tiendas")).toBe(0);
    // A los 60 s del catálogo (30 s después de armar el contexto) el contexto se vuelve a leer.
    vi.setSystemTime(t0 + TTL_CONTEXTO_MS);
    await contextoLectura(d, HOY);
    expect(vecesQueSeLeyo("tiendas")).toBe(1);
    expect(vecesQueSeLeyo("generos")).toBe(1);
  });
});

describe("P4 · cambio de día en Lima", () => {
  it("al cambiar el día, el contexto se vuelve a leer (y no antes)", async () => {
    expect((await PETICIONES["GET /api/proyeccion"]()).status).toBe(200);
    reiniciarRegistro();
    expect((await PETICIONES["GET /api/proyeccion"]()).status).toBe(200);
    expect(vecesQueSeLeyo("tiendas")).toBe(0);
    relojDePrueba.hoy = "2026-12-06";
    expect((await PETICIONES["GET /api/proyeccion"]()).status).toBe(200);
    expect(vecesQueSeLeyo("tiendas")).toBe(1);
    // El catálogo no depende del día: sigue guardado.
    expect(vecesQueSeLeyo("generos")).toBe(0);
  });
});
