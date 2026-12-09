import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Rol } from "@/lib/auth/roles";
import type { CombinacionRef } from "@/lib/responsables/tipos-api";

/**
 * UX 3 · R-15 (cliente): `useMisCombinaciones` y su caché indexada por perfil (§3.4.1, decisión 409, punto I-4 de la revisión).
 * - Dos perfiles seguidos en la misma pestaña (cerrar sesión y entrar con otra no recarga): el segundo nunca recibe lo del primero.
 * - Una lectura en vuelo del perfil anterior que responde tarde no escribe en el hueco del nuevo.
 * - Si la lectura falla: «sin combinaciones», y la próxima pantalla lo reintenta.
 * - Admin y planner no piden nada.
 * El entorno de pruebas no tiene DOM: la caché se prueba sola (la misma instancia que usa el hook, con `api.get` simulado) y el hook se
 * pinta en el servidor para ver su primer estado.
 */

const HU = { genero_id: "g-hombre", mundo_id: "m-urbano" };
const MC = { genero_id: "g-mujer", mundo_id: "m-casual" };

const sesion = vi.hoisted(() => ({
  /** Lo que respondería el servidor a la cookie vigente. */
  respuesta: null as null | { combinaciones: { genero_id: string; mundo_id: string }[] } | Error,
  pedidos: [] as string[],
  /** Si se fija, la próxima respuesta espera a que se llame a `soltar`. */
  retener: false,
  soltar: [] as (() => void)[],
}));

vi.mock("@/lib/api-client", () => ({
  api: {
    get: async (url: string) => {
      sesion.pedidos.push(url);
      const respuesta = sesion.respuesta;
      if (sesion.retener) await new Promise<void>((r) => sesion.soltar.push(r));
      if (respuesta instanceof Error) throw respuesta;
      return respuesta;
    },
  },
}));

import { crearCacheMisCombinaciones } from "@/lib/responsables/mis-combinaciones";
import { cacheMisCombinaciones, descartarMisCombinaciones, useMisCombinaciones } from "@/lib/responsables/use-mis-combinaciones";

const RAIZ = path.resolve(__dirname, "..");

beforeEach(() => {
  descartarMisCombinaciones();
  sesion.respuesta = null;
  sesion.pedidos = [];
  sesion.retener = false;
  sesion.soltar = [];
});

describe("R-15 · la caché del hook, con dos perfiles seguidos en la misma pestaña", () => {
  it("lee /api/responsables/mias una vez por perfil y lo reutiliza", async () => {
    sesion.respuesta = { combinaciones: [HU] };
    expect(await cacheMisCombinaciones.obtener("c1")).toEqual([HU]);
    expect(await cacheMisCombinaciones.obtener("c1")).toEqual([HU]);
    expect(cacheMisCombinaciones.instantanea("c1")).toEqual([HU]);
    expect(sesion.pedidos).toEqual(["/api/responsables/mias"]);
  });

  it("C1 y luego C3 (sin GM) en la misma pestaña: C3 nunca ve lo de C1 y C1 deja de estar guardado", async () => {
    sesion.respuesta = { combinaciones: [HU] };
    await cacheMisCombinaciones.obtener("c1");
    // Entra C3: antes de su respuesta, lo de C1 no se le entrega (cuenta como «cargando»).
    expect(cacheMisCombinaciones.instantanea("c3")).toBeUndefined();
    sesion.respuesta = { combinaciones: [] };
    expect(await cacheMisCombinaciones.obtener("c3")).toEqual([]);
    expect(cacheMisCombinaciones.instantanea("c3")).toEqual([]);
    expect(cacheMisCombinaciones.instantanea("c1")).toBeUndefined();
    expect(sesion.pedidos).toHaveLength(2);
  });

  it("C1 y luego G: cada uno recibe lo suyo y volver a C1 vuelve a leer", async () => {
    sesion.respuesta = { combinaciones: [HU] };
    await cacheMisCombinaciones.obtener("c1");
    sesion.respuesta = { combinaciones: [MC] };
    expect(await cacheMisCombinaciones.obtener("g")).toEqual([MC]);
    sesion.respuesta = { combinaciones: [HU] };
    expect(await cacheMisCombinaciones.obtener("c1")).toEqual([HU]);
    expect(sesion.pedidos).toHaveLength(3);
  });

  it("una respuesta tardía del perfil anterior no se guarda en el hueco del nuevo", async () => {
    sesion.retener = true;
    sesion.respuesta = { combinaciones: [HU] };
    const deC1 = cacheMisCombinaciones.obtener("c1");
    await vi.waitFor(() => expect(sesion.soltar).toHaveLength(1));
    sesion.respuesta = { combinaciones: [] };
    const deC3 = cacheMisCombinaciones.obtener("c3");
    await vi.waitFor(() => expect(sesion.soltar).toHaveLength(2));
    // Responde primero la de C3 y después, tarde, la de C1.
    sesion.soltar[1]();
    await deC3;
    sesion.soltar[0]();
    await deC1;
    expect(cacheMisCombinaciones.instantanea("c3")).toEqual([]);
    expect(cacheMisCombinaciones.instantanea("c1")).toBeUndefined();
  });

  it("si la lectura falla se comporta como «sin combinaciones», y la siguiente pantalla lo reintenta", async () => {
    sesion.respuesta = new Error("El servidor tuvo un problema");
    expect(await cacheMisCombinaciones.obtener("c1")).toEqual([]);
    expect(cacheMisCombinaciones.instantanea("c1")).toEqual([]);
    sesion.respuesta = { combinaciones: [HU] };
    expect(await cacheMisCombinaciones.obtener("c1")).toEqual([HU]);
    expect(sesion.pedidos).toHaveLength(2);
  });

  it("una respuesta con otra forma cuenta como fallo (no se guarda basura)", async () => {
    sesion.respuesta = { combinaciones: [{ genero_id: 1, mundo_id: null }] as unknown as CombinacionRef[] };
    expect(await cacheMisCombinaciones.obtener("c1")).toEqual([]);
  });

  it("descartarMisCombinaciones olvida lo guardado y avisa a quien escucha", async () => {
    sesion.respuesta = { combinaciones: [HU] };
    await cacheMisCombinaciones.obtener("g");
    const aviso = vi.fn();
    const quitar = cacheMisCombinaciones.suscribir(aviso);
    descartarMisCombinaciones();
    quitar();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(cacheMisCombinaciones.instantanea("g")).toBeUndefined();
  });
});

describe("R-15 · crearCacheMisCombinaciones (instancia propia)", () => {
  it("dos lecturas simultáneas del mismo perfil comparten una sola petición", async () => {
    let n = 0;
    const cache = crearCacheMisCombinaciones(async () => {
      n++;
      return [HU];
    });
    const [a, b] = await Promise.all([cache.obtener("c1"), cache.obtener("c1")]);
    expect(a).toEqual([HU]);
    expect(b).toBe(a);
    expect(n).toBe(1);
  });

  it("la instantánea es estable por referencia (lo que exige useSyncExternalStore)", async () => {
    const cache = crearCacheMisCombinaciones(async () => {
      throw new Error("x");
    });
    await cache.obtener("c1");
    expect(cache.instantanea("c1")).toBe(cache.instantanea("c1"));
  });
});

describe("R-15 · useMisCombinaciones (primer pintado)", () => {
  function Sonda({ perfil }: { perfil: { id: string; rol: Rol } | null }) {
    const r = useMisCombinaciones(perfil);
    return createElement("p", null, `${r.cargando ? "cargando" : "listo"}:${r.combinaciones.length}`);
  }
  const pintar = (perfil: { id: string; rol: Rol } | null) => renderToStaticMarkup(createElement(Sonda, { perfil }));

  it("admin, planner y sin perfil: listos, sin combinaciones y sin pedir nada", () => {
    expect(pintar({ id: "a", rol: "admin" })).toBe("<p>listo:0</p>");
    expect(pintar({ id: "p", rol: "planner" })).toBe("<p>listo:0</p>");
    expect(pintar(null)).toBe("<p>listo:0</p>");
    expect(sesion.pedidos).toEqual([]);
  });

  it("comprador y gerente: el primer pintado (servidor e hidratación) es «cargando», aunque haya algo guardado", async () => {
    sesion.respuesta = { combinaciones: [HU] };
    await cacheMisCombinaciones.obtener("c1");
    expect(pintar({ id: "c1", rol: "comprador" })).toBe("<p>cargando:0</p>");
    expect(pintar({ id: "g", rol: "gerente_compras" })).toBe("<p>cargando:0</p>");
  });

  it("el hook lee la caché con el id del perfil, solo para quien puede tener GM, y Responsables la descarta al recargar", () => {
    const hook = readFileSync(path.join(RAIZ, "src/lib/responsables/use-mis-combinaciones.ts"), "utf8");
    expect(hook).toMatch(/puedeSerResponsableGm\(perfil\.rol\) \? perfil\.id : null/);
    expect(hook).toMatch(/instantanea\(perfilId\)/);
    expect(hook).toMatch(/obtener\(perfilId\)/);
    expect(hook).toMatch(/"\/api\/responsables\/mias"/);
    const responsables = readFileSync(path.join(RAIZ, "src/lib/responsables/use-responsables.ts"), "utf8");
    expect(responsables).toMatch(/descartarMisCombinaciones\(\)/);
  });
});
