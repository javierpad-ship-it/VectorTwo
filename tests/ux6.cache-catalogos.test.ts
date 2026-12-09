import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CATALOGOS,
  CLAVES_CATALOGO,
  EDAD_MAXIMA_MS,
  FRESCURA_MS,
  INVALIDACIONES,
  RUTAS_SIN_CATALOGO,
  catalogosInvalidadosPor,
  coincidePrefijo,
  crearCacheCatalogos,
  estaFresca,
  pasoEdadMaxima,
  type ClaveCatalogo,
  type Dueno,
} from "@/lib/catalogos/cache-catalogos";
import { debeVaciarPorSesion, vigilarSesion, type AuthSesion } from "@/lib/catalogos/sesion";
import { crearCatalogosApp } from "@/lib/catalogos/instancia";

/**
 * R-9 de la ficha UX 6 (`docs/modulos/ux6-carga-celular-maestros.md`, §3.3.1 y §6.1): la caché pura de catálogos con `leer`, `ahora`
 * y `enNavegador` falsos, la tabla de invalidación, la prueba exhaustiva de rutas de escritura y la instancia de la app con sus
 * suscripciones (escrituras y sesión).
 */

const A: Dueno = { perfilId: "p-a", rol: "planner" };
const A_COMPRADOR: Dueno = { perfilId: "p-a", rol: "comprador" };
const B: Dueno = { perfilId: "p-b", rol: "planner" };

type Pendiente = { url: string; resolver: (v: unknown) => void; rechazar: (e: unknown) => void };

/** `leer` falso: cada llamada queda pendiente hasta que la prueba la resuelve. */
function lectorManual() {
  const pendientes: Pendiente[] = [];
  const leer = vi.fn((url: string) => new Promise<unknown>((resolver, rechazar) => pendientes.push({ url, resolver, rechazar })));
  return { leer, pendientes };
}

/** `leer` falso que responde al instante con datos nuevos en cada llamada (marcados con el número de llamada). */
function lectorInmediato() {
  let n = 0;
  const leer = vi.fn((url: string) => {
    n++;
    return Promise.resolve(url.startsWith("/api/arbol") ? { generos: [{ id: `g${n}`, mundos: [] }], resumen: { n } } : [{ id: `m${n}`, anidado: { x: n } }]);
  });
  return { leer };
}

function reloj(inicio = 1_000_000) {
  let t = inicio;
  return { ahora: () => t, avanzar: (ms: number) => (t += ms) };
}

const listaDe = (id: string) => [{ id }];

afterEach(() => {
  vi.unstubAllGlobals();
});
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("R-9 · catálogos de la lista cerrada", () => {
  it("solo cinco claves, con su URL exacta", () => {
    expect(CATALOGOS).toEqual({
      arbol: "/api/arbol",
      arbol_inactivos: "/api/arbol?incluir_inactivos=1",
      marcas: "/api/marcas",
      agrupaciones_marca: "/api/agrupaciones-marca",
      tiendas_destino: "/api/tiendas?tipo=Tienda",
    });
    expect(CLAVES_CATALOGO).toHaveLength(5);
    expect(FRESCURA_MS).toBe(2 * 60_000);
    expect(EDAD_MAXIMA_MS).toBe(30 * 60_000);
  });

  it("`obtener` pide la URL del catálogo", async () => {
    const { leer } = lectorInmediato();
    const r = reloj();
    const c = crearCacheCatalogos({ leer, ahora: r.ahora, enNavegador: true });
    for (const clave of CLAVES_CATALOGO) await c.obtener(A, clave);
    expect(leer.mock.calls.map((x) => x[0])).toEqual(CLAVES_CATALOGO.map((k) => CATALOGOS[k]));
  });
});

describe("R-9 · dueños (regla 1)", () => {
  it("lo de A no se ve con otro perfil ni con el mismo perfil y otro rol", async () => {
    const { leer } = lectorInmediato();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    await c.obtener(A, "marcas");
    expect(c.instantanea(A, "marcas")).toBeDefined();
    expect(c.instantanea(B, "marcas")).toBeUndefined();
    expect(c.instantanea(A_COMPRADOR, "marcas")).toBeUndefined();
  });

  it("`obtener` con B tras A borra lo de A, sube la generación y avisa", async () => {
    const { leer } = lectorInmediato();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    await c.obtener(A, "marcas");
    await c.obtener(A, "arbol");
    const aviso = vi.fn();
    c.suscribir(aviso);
    await c.obtener(B, "tiendas_destino");
    expect(c.instantanea(A, "marcas")).toBeUndefined();
    expect(c.instantanea(A, "arbol")).toBeUndefined();
    expect(c.instantanea(B, "tiendas_destino")).toBeDefined();
    expect(aviso).toHaveBeenCalled();
    expect(c.dueno()).toEqual(B);
  });

  it("mismo perfil con otro rol también borra (cambio de rol sin recargar)", async () => {
    const { leer } = lectorInmediato();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    await c.obtener(A, "marcas");
    await c.obtener(A_COMPRADOR, "arbol");
    expect(c.instantanea(A, "marcas")).toBeUndefined();
    // Y lo de A_COMPRADOR no se entrega a A aunque A vuelva: A vuelve a leer.
    await c.obtener(A, "marcas");
    expect(leer).toHaveBeenCalledTimes(3);
  });

  it("una respuesta en vuelo de A que llega tras el cambio a B no se guarda, pero resuelve con sus datos", async () => {
    const { leer, pendientes } = lectorManual();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    const deA = c.obtener(A, "marcas");
    const deB = c.obtener(B, "marcas");
    expect(leer).toHaveBeenCalledTimes(2);
    pendientes[0].resolver(listaDe("de-a"));
    await expect(deA).resolves.toEqual(listaDe("de-a"));
    expect(c.instantanea(A, "marcas")).toBeUndefined();
    expect(c.instantanea(B, "marcas")).toBeUndefined();
    pendientes[1].resolver(listaDe("de-b"));
    await deB;
    expect(c.instantanea(B, "marcas")?.datos).toEqual(listaDe("de-b"));
  });
});

describe("R-9 · B2: sin `fijarDueno`, instantánea sin reloj", () => {
  it("del estado sin dueño a A, la primera respuesta se guarda (efectos del hijo antes que los del padre)", async () => {
    const { leer, pendientes } = lectorManual();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    expect(c.dueno()).toBeNull();
    const aviso = vi.fn();
    c.suscribir(aviso);
    const p = c.obtener(A, "arbol");
    // Ningún borrado ni aviso al adoptar el primer dueño.
    expect(aviso).not.toHaveBeenCalled();
    // Otra pantalla del mismo dueño monta mientras tanto: comparte la lectura.
    const q = c.obtener(A, "arbol");
    expect(leer).toHaveBeenCalledTimes(1);
    pendientes[0].resolver({ generos: [], resumen: {} });
    await Promise.all([p, q]);
    expect(c.instantanea(A, "arbol")?.datos).toEqual({ generos: [], resumen: {} });
    expect(aviso).toHaveBeenCalledTimes(1);
  });

  it("`instantanea` devuelve el mismo objeto sin cambios y no cambia al avanzar el reloj (30 min o más)", async () => {
    const { leer } = lectorInmediato();
    const r = reloj();
    const c = crearCacheCatalogos({ leer, ahora: r.ahora, enNavegador: true });
    await c.obtener(A, "marcas");
    const uno = c.instantanea(A, "marcas");
    expect(c.instantanea(A, "marcas")).toBe(uno);
    r.avanzar(EDAD_MAXIMA_MS + 60_000);
    expect(c.instantanea(A, "marcas")).toBe(uno);
    r.avanzar(24 * 60 * 60_000);
    expect(c.instantanea(A, "marcas")).toBe(uno);
  });

  it("`vaciar` con la pantalla montada: instantánea `undefined` y aviso a los suscriptores", async () => {
    const { leer } = lectorInmediato();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    await c.obtener(A, "marcas");
    const aviso = vi.fn();
    const soltar = c.suscribir(aviso);
    c.vaciar();
    expect(c.instantanea(A, "marcas")).toBeUndefined();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(c.dueno()).toBeNull();
    soltar();
    await c.obtener(A, "marcas");
    expect(aviso).toHaveBeenCalledTimes(1);
  });

  it("`vaciar` sin nada guardado no avisa", () => {
    const c = crearCacheCatalogos({ leer: lectorInmediato().leer, ahora: reloj().ahora, enNavegador: true });
    const aviso = vi.fn();
    c.suscribir(aviso);
    c.vaciar();
    expect(aviso).not.toHaveBeenCalled();
  });

  it("`estaFresca` y `pasoEdadMaxima` (las usa el gancho al montar, no la instantánea)", () => {
    const e = { leidoEn: 1000, vencida: false };
    expect(estaFresca(e, 1000)).toBe(true);
    expect(estaFresca(e, 1000 + FRESCURA_MS - 1)).toBe(true);
    expect(estaFresca(e, 1000 + FRESCURA_MS)).toBe(false);
    expect(estaFresca({ ...e, vencida: true }, 1000)).toBe(false);
    expect(estaFresca(e, 999)).toBe(false);
    expect(pasoEdadMaxima(e, 1000 + EDAD_MAXIMA_MS)).toBe(false);
    expect(pasoEdadMaxima(e, 1000 + EDAD_MAXIMA_MS + 1)).toBe(true);
    expect(pasoEdadMaxima(e, 999)).toBe(true);
  });
});

describe("R-9 · frescura y lecturas", () => {
  it("dos `obtener` normales seguidos sin cambios → una llamada; dentro de 2 min no vuelve a pedir; pasados, sí", async () => {
    const { leer, pendientes } = lectorManual();
    const r = reloj();
    const c = crearCacheCatalogos({ leer, ahora: r.ahora, enNavegador: true });
    const p1 = c.obtener(A, "marcas");
    const p2 = c.obtener(A, "marcas");
    expect(leer).toHaveBeenCalledTimes(1);
    pendientes[0].resolver(listaDe("x"));
    expect(await p1).toBe(await p2);
    r.avanzar(FRESCURA_MS - 1);
    await expect(c.obtener(A, "marcas")).resolves.toEqual(listaDe("x"));
    expect(leer).toHaveBeenCalledTimes(1);
    r.avanzar(1);
    const p3 = c.obtener(A, "marcas");
    expect(leer).toHaveBeenCalledTimes(2);
    pendientes[1].resolver(listaDe("y"));
    await expect(p3).resolves.toEqual(listaDe("y"));
  });

  it("claves distintas no comparten lectura ni entrada", async () => {
    const { leer } = lectorInmediato();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    await c.obtener(A, "arbol");
    await c.obtener(A, "arbol_inactivos");
    expect(leer).toHaveBeenCalledTimes(2);
    expect(c.instantanea(A, "arbol")).not.toBe(c.instantanea(A, "arbol_inactivos"));
  });

  it("un fallo no borra lo guardado y la promesa se rechaza", async () => {
    const { leer, pendientes } = lectorManual();
    const r = reloj();
    const c = crearCacheCatalogos({ leer, ahora: r.ahora, enNavegador: true });
    const p = c.obtener(A, "marcas");
    pendientes[0].resolver(listaDe("ok"));
    await p;
    const guardada = c.instantanea(A, "marcas");
    r.avanzar(FRESCURA_MS);
    const q = c.obtener(A, "marcas");
    pendientes[1].rechazar(new Error("sin red"));
    await expect(q).rejects.toThrow("sin red");
    expect(c.instantanea(A, "marcas")).toBe(guardada);
    // Tras el fallo, la siguiente lectura vuelve a la red (la que falló no queda «en vuelo»).
    const s = c.obtener(A, "marcas");
    expect(leer).toHaveBeenCalledTimes(3);
    pendientes[2].resolver(listaDe("otra"));
    await s;
  });

  it("una respuesta con forma inesperada se rechaza y no se guarda", async () => {
    const leer = vi.fn(() => Promise.resolve({ no: "es una lista" }));
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    await expect(c.obtener(A, "marcas")).rejects.toThrow(/forma esperada/);
    expect(c.instantanea(A, "marcas")).toBeUndefined();
    const leerArbol = vi.fn(() => Promise.resolve([]));
    const d = crearCacheCatalogos({ leer: leerArbol, ahora: reloj().ahora, enNavegador: true });
    await expect(d.obtener(A, "arbol")).rejects.toThrow(/forma esperada/);
  });

  it("`borrar` quita la entrada (401/403) y una lectura de esa entrada en vuelo ya no se guarda", async () => {
    const { leer, pendientes } = lectorManual();
    const r = reloj();
    const c = crearCacheCatalogos({ leer, ahora: r.ahora, enNavegador: true });
    const p = c.obtener(A, "tiendas_destino");
    pendientes[0].resolver(listaDe("t"));
    await p;
    const aviso = vi.fn();
    c.suscribir(aviso);
    r.avanzar(FRESCURA_MS);
    const enVuelo = c.obtener(A, "tiendas_destino");
    c.borrar(A, "tiendas_destino");
    expect(c.instantanea(A, "tiendas_destino")).toBeUndefined();
    expect(aviso).toHaveBeenCalledTimes(1);
    pendientes[1].resolver(listaDe("tarde"));
    await enVuelo;
    expect(c.instantanea(A, "tiendas_destino")).toBeUndefined();
    // La siguiente lectura sí se guarda.
    const s = c.obtener(A, "tiendas_destino");
    pendientes[2].resolver(listaDe("nueva"));
    await s;
    expect(c.instantanea(A, "tiendas_destino")?.datos).toEqual(listaDe("nueva"));
  });

  it("`vaciar` descarta respuestas tardías (regla 3)", async () => {
    const { leer, pendientes } = lectorManual();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    const p = c.obtener(A, "marcas");
    c.vaciar();
    pendientes[0].resolver(listaDe("tarde"));
    await expect(p).resolves.toEqual(listaDe("tarde"));
    expect(c.instantanea(A, "marcas")).toBeUndefined();
    // Y no se reutiliza la lectura descartada.
    void c.obtener(A, "marcas");
    expect(leer).toHaveBeenCalledTimes(2);
  });

  it("seguridad M1: tras `cerrar` (salir), un `obtener` tardío del mismo dueño lee pero no repuebla; otro dueño la abre", async () => {
    const { leer } = lectorInmediato();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    await c.obtener(A, "marcas");
    const aviso = vi.fn();
    c.suscribir(aviso);
    c.cerrar();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(c.cerrada()).toBe(true);
    expect(c.dueno()).toBeNull();
    // A (también con otro rol no: es otro dueño, ver abajo) lee y recibe sus datos, pero no se guarda nada.
    await expect(c.obtener(A, "marcas")).resolves.toEqual([{ id: "m2", anidado: { x: 2 } }]);
    await c.obtener(A, "arbol", { forzar: true });
    expect(c.instantanea(A, "marcas")).toBeUndefined();
    expect(c.instantanea(A, "arbol")).toBeUndefined();
    expect(c.dueno()).toBeNull();
    expect(aviso).toHaveBeenCalledTimes(1);
    // Un dueño distinto del último la abre.
    await c.obtener(B, "marcas");
    expect(c.cerrada()).toBe(false);
    expect(c.instantanea(B, "marcas")).toBeDefined();
  });

  it("seguridad M1: una lectura en vuelo antes de `cerrar` no se guarda; `abrir` vuelve a guardar para el mismo dueño; `vaciar` no cierra", async () => {
    const { leer, pendientes } = lectorManual();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    const p = c.obtener(A, "marcas");
    c.cerrar();
    pendientes[0].resolver(listaDe("tarde"));
    await p;
    expect(c.instantanea(A, "marcas")).toBeUndefined();
    c.abrir();
    const q = c.obtener(A, "marcas");
    pendientes[1].resolver(listaDe("de-nuevo"));
    await q;
    expect(c.instantanea(A, "marcas")?.datos).toEqual(listaDe("de-nuevo"));
    c.vaciar();
    expect(c.cerrada()).toBe(false);
  });

  it("`recargar` (forzar) siempre va a la red y deja la respuesta nueva (regla 7)", async () => {
    const { leer } = lectorInmediato();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    await c.obtener(A, "marcas");
    const antes = c.instantanea(A, "marcas");
    await c.obtener(A, "marcas", { forzar: true });
    expect(leer).toHaveBeenCalledTimes(2);
    const despues = c.instantanea(A, "marcas");
    expect(despues).not.toBe(antes);
    expect(despues?.datos).toEqual([{ id: "m2", anidado: { x: 2 } }]);
    expect(despues?.vencida).toBe(false);
    // Lo recargado vale como fresco para las demás pantallas.
    await c.obtener(A, "marcas");
    expect(leer).toHaveBeenCalledTimes(2);
  });
});

describe("R-9 · B3: versión por clave (regla 4)", () => {
  it("`invalidar` mientras viaja → la respuesta se guarda vencida y el siguiente `obtener` pide de nuevo", async () => {
    const { leer, pendientes } = lectorManual();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    const p = c.obtener(A, "arbol");
    c.invalidar(["arbol"]);
    pendientes[0].resolver({ generos: [], resumen: { viejo: true } });
    await p;
    expect(c.instantanea(A, "arbol")?.vencida).toBe(true);
    const q = c.obtener(A, "arbol");
    expect(leer).toHaveBeenCalledTimes(2);
    pendientes[1].resolver({ generos: [], resumen: { nuevo: true } });
    await q;
    expect(c.instantanea(A, "arbol")).toMatchObject({ vencida: false, datos: { resumen: { nuevo: true } } });
  });

  it("un `obtener` normal tras `invalidar` no reutiliza la lectura en vuelo previa", async () => {
    const { leer, pendientes } = lectorManual();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    const vieja = c.obtener(A, "marcas");
    c.invalidar(["marcas"]);
    const nueva = c.obtener(A, "marcas");
    expect(leer).toHaveBeenCalledTimes(2);
    expect(nueva).not.toBe(vieja);
    pendientes[1].resolver(listaDe("nueva"));
    await nueva;
    pendientes[0].resolver(listaDe("vieja"));
    await vieja;
    // La vieja llegó después, pero no pisa a la nueva.
    expect(c.instantanea(A, "marcas")).toMatchObject({ vencida: false, datos: listaDe("nueva") });
  });

  it("QA H2: `forzar` mientras viaja una lectura de la versión vigente (sin invalidar después) la reutiliza: una sola llamada", async () => {
    const { leer, pendientes } = lectorManual();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    const normal = c.obtener(A, "marcas");
    const forzada = c.obtener(A, "marcas", { forzar: true });
    expect(leer).toHaveBeenCalledTimes(1);
    expect(forzada).toBe(normal);
    pendientes[0].resolver(listaDe("una"));
    await forzada;
    // Se guarda fresca: la versión no subió (nadie la dejó vieja).
    expect(c.instantanea(A, "marcas")).toMatchObject({ vencida: false, datos: listaDe("una") });
  });

  it("B3 con `forzar`: una lectura empezada antes de una invalidación nunca se reutiliza (dos llamadas; queda la del `forzar`, llegue antes o después la vieja)", async () => {
    for (const viejaPrimero of [false, true]) {
      const { leer, pendientes } = lectorManual();
      const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
      const normal = c.obtener(A, "marcas");
      c.invalidar(["marcas"]);
      const forzada = c.obtener(A, "marcas", { forzar: true });
      expect(leer).toHaveBeenCalledTimes(2);
      expect(forzada).not.toBe(normal);
      if (viejaPrimero) {
        pendientes[0].resolver(listaDe("normal"));
        await normal;
        expect(c.instantanea(A, "marcas")).toMatchObject({ vencida: true, datos: listaDe("normal") });
        pendientes[1].resolver(listaDe("forzada"));
        await forzada;
      } else {
        pendientes[1].resolver(listaDe("forzada"));
        await forzada;
        pendientes[0].resolver(listaDe("normal"));
        await expect(normal).resolves.toEqual(listaDe("normal"));
      }
      expect(c.instantanea(A, "marcas")).toMatchObject({ vencida: false, datos: listaDe("forzada") });
    }
  });

  it("QA H2 (el caso del arnés): tras una escritura, la relectura de fondo y el `recargar()` de la pantalla comparten una sola lectura, en cualquier orden", async () => {
    for (const recargarPrimero of [false, true]) {
      const { leer, pendientes } = lectorManual();
      const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
      const p0 = c.obtener(A, "arbol_inactivos");
      pendientes[0].resolver({ generos: [], resumen: { v: 0 } });
      await p0;
      c.invalidar(["arbol", "arbol_inactivos"]);
      const [a, b] = recargarPrimero
        ? [c.obtener(A, "arbol_inactivos", { forzar: true }), c.obtener(A, "arbol_inactivos")]
        : [c.obtener(A, "arbol_inactivos"), c.obtener(A, "arbol_inactivos", { forzar: true })];
      expect(leer).toHaveBeenCalledTimes(2);
      expect(a).toBe(b);
      pendientes[1].resolver({ generos: [], resumen: { v: 1 } });
      await a;
      expect(c.instantanea(A, "arbol_inactivos")).toMatchObject({ vencida: false, datos: { resumen: { v: 1 } } });
    }
  });

  it("un `obtener` normal durante un `forzar` reutiliza la lectura del `forzar` (es la de la versión vigente)", async () => {
    const { leer, pendientes } = lectorManual();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    const forzada = c.obtener(A, "marcas", { forzar: true });
    const normal = c.obtener(A, "marcas");
    expect(leer).toHaveBeenCalledTimes(1);
    expect(normal).toBe(forzada);
    pendientes[0].resolver(listaDe("f"));
    await normal;
  });

  it("dos `forzar` seguidos comparten la lectura (QA H2); con una invalidación en medio, no (B3)", () => {
    const { leer } = lectorManual();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    void c.obtener(A, "marcas", { forzar: true });
    void c.obtener(A, "marcas", { forzar: true });
    expect(leer).toHaveBeenCalledTimes(1);
    c.invalidar(["marcas"]);
    void c.obtener(A, "marcas", { forzar: true });
    expect(leer).toHaveBeenCalledTimes(2);
  });

  it("`forzar` sin lectura en vuelo siempre va a la red aunque lo guardado esté fresco (regla 7)", async () => {
    const { leer } = lectorInmediato();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    await c.obtener(A, "marcas");
    await c.obtener(A, "marcas", { forzar: true });
    await c.obtener(A, "marcas", { forzar: true });
    expect(leer).toHaveBeenCalledTimes(3);
  });

  it("`invalidar` marca vencidas solo esas claves (objeto nuevo, avisa una vez) y no borra datos", async () => {
    const { leer } = lectorInmediato();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: true });
    await c.obtener(A, "arbol");
    await c.obtener(A, "marcas");
    const arbol = c.instantanea(A, "arbol");
    const marcas = c.instantanea(A, "marcas");
    const aviso = vi.fn();
    c.suscribir(aviso);
    c.invalidar(["arbol", "arbol_inactivos"]);
    expect(aviso).toHaveBeenCalledTimes(1);
    const arbolDespues = c.instantanea(A, "arbol");
    expect(arbolDespues).not.toBe(arbol);
    expect(arbolDespues?.vencida).toBe(true);
    expect(arbolDespues?.datos).toBe(arbol?.datos);
    expect(c.instantanea(A, "marcas")).toBe(marcas);
    // Invalidar de nuevo lo ya vencido no cambia nada ni avisa.
    c.invalidar(["arbol"]);
    expect(aviso).toHaveBeenCalledTimes(1);
    c.invalidar([]);
    expect(aviso).toHaveBeenCalledTimes(1);
  });
});

describe("R-9 · nunca en el servidor (regla 2)", () => {
  it("con `enNavegador: false`, `obtener` lee y devuelve sin guardar; `instantanea` siempre `undefined`", async () => {
    const { leer } = lectorInmediato();
    const c = crearCacheCatalogos({ leer, ahora: reloj().ahora, enNavegador: false });
    const aviso = vi.fn();
    c.suscribir(aviso);
    for (const clave of CLAVES_CATALOGO) {
      const datos = await c.obtener(A, clave);
      expect(datos).toBeDefined();
      expect(c.instantanea(A, clave)).toBeUndefined();
    }
    // Cada `obtener` va a la red: nada se reutiliza.
    await c.obtener(A, "marcas");
    expect(leer).toHaveBeenCalledTimes(CLAVES_CATALOGO.length + 1);
    expect(aviso).not.toHaveBeenCalled();
    expect(c.dueno()).toBeNull();
  });

  it("en el servidor no congela ni muta lo que devuelve la API", async () => {
    const original = [{ id: "m", anidado: { x: 1 } }];
    const c = crearCacheCatalogos({ leer: () => Promise.resolve(original), ahora: reloj().ahora, enNavegador: false });
    const datos = await c.obtener(A, "marcas");
    expect(datos).toBe(original);
    expect(Object.isFrozen(original)).toBe(false);
  });

  it("la instancia de la app, importada sin `window`, no guarda nada ni crea el cliente de Auth", async () => {
    expect(typeof window).toBe("undefined");
    const auth = vi.fn<() => AuthSesion>();
    const app = crearCatalogosApp({
      leer: () => Promise.resolve([]),
      ahora: () => 0,
      enNavegador: typeof window !== "undefined",
      suscribirEscrituras: () => () => {},
      suscribirRechazos: () => () => {},
      auth,
    });
    await app.cache.obtener(A, "marcas");
    expect(app.cache.instantanea(A, "marcas")).toBeUndefined();
    expect(auth).not.toHaveBeenCalled();
    app.detener();
  });

  it("la instancia real (`cacheCatalogos`) en node tampoco guarda", async () => {
    const fetchFalso = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ data: [{ id: "m" }] }), { status: 200 })));
    vi.stubGlobal("fetch", fetchFalso);
    const { cacheCatalogos } = await import("@/lib/catalogos/instancia");
    await expect(cacheCatalogos.obtener(A, "marcas")).resolves.toEqual([{ id: "m" }]);
    expect(cacheCatalogos.instantanea(A, "marcas")).toBeUndefined();
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });
});

describe("R-9 · congelado fuera de producción", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("los datos guardados están congelados a fondo (pruebas y desarrollo)", async () => {
    const c = crearCacheCatalogos({ leer: () => Promise.resolve([{ id: "m", agrupacion_marca: { id: "a" } }]), ahora: reloj().ahora, enNavegador: true });
    const datos = await c.obtener(A, "marcas");
    const e = c.instantanea(A, "marcas");
    expect(e?.datos).toBe(datos);
    expect(Object.isFrozen(e?.datos)).toBe(true);
    expect(Object.isFrozen(e?.datos[0])).toBe(true);
    expect(Object.isFrozen(e?.datos[0].agrupacion_marca)).toBe(true);
    expect(() => {
      (e?.datos as { id: string }[]).push({ id: "otra" });
    }).toThrow();
  });

  it("en producción no se congela", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const c = crearCacheCatalogos({ leer: () => Promise.resolve([{ id: "m" }]), ahora: reloj().ahora, enNavegador: true });
    await c.obtener(A, "marcas");
    expect(Object.isFrozen(c.instantanea(A, "marcas")?.datos)).toBe(false);
  });
});

describe("R-9 · invalidación al escribir (regla 6)", () => {
  const ARBOL: ClaveCatalogo[] = ["arbol", "arbol_inactivos"];
  const MARCAS: ClaveCatalogo[] = ["marcas", "agrupaciones_marca"];

  it.each([
    ["/api/arbol", ARBOL],
    ["/api/arbol/nodos/123", ARBOL],
    ["/api/arbol/importar", ARBOL],
    ["/api/generos", ARBOL],
    ["/api/generos/1", ARBOL],
    ["/api/mundos/1", ARBOL],
    ["/api/lineas", ARBOL],
    ["/api/equivalencias/9", ARBOL],
    ["/api/agrupaciones-estacionalidad/importar", ARBOL],
    ["/api/estacionalidad/asignar", ARBOL],
    ["/api/estacionalidad/importar", ARBOL],
    ["/api/marcas", MARCAS],
    ["/api/marcas/123", MARCAS],
    ["/api/marcas/gml-especial/asignar", MARCAS],
    ["/api/agrupaciones-marca/1", MARCAS],
    ["/api/ventas/marcas-nuevas", MARCAS],
    ["/api/tiendas", ["tiendas_destino"]],
    ["/api/tiendas/1?x=1", ["tiendas_destino"]],
    ["/api/tiendas/ubicaciones-ignoradas/3", ["tiendas_destino"]],
  ] as const)("POST %s invalida %j", (url, claves) => {
    expect(catalogosInvalidadosPor("POST", url)).toEqual(claves);
    expect(catalogosInvalidadosPor("patch", url)).toEqual(claves);
    expect(catalogosInvalidadosPor("DELETE", url)).toEqual(claves);
  });

  it("`GET` nunca invalida", () => {
    for (const { prefijo } of INVALIDACIONES) expect(catalogosInvalidadosPor("GET", prefijo)).toEqual([]);
    expect(catalogosInvalidadosPor("get", "/api/marcas")).toEqual([]);
  });

  it("límite de segmento: `/api/marcas-barrer/x` no toca marcas; tampoco `/api/arboles` ni `/api/tiendas-x`", () => {
    expect(catalogosInvalidadosPor("POST", "/api/marcas-barrer/x")).toEqual([]);
    expect(catalogosInvalidadosPor("POST", "/api/marcas-barrer/x/repartos")).toEqual([]);
    expect(catalogosInvalidadosPor("POST", "/api/arboles")).toEqual([]);
    expect(catalogosInvalidadosPor("POST", "/api/tiendas-x")).toEqual([]);
    expect(catalogosInvalidadosPor("POST", "/api/ventas/cargas")).toEqual([]);
    expect(catalogosInvalidadosPor("POST", "/api/compras")).toEqual([]);
  });

  it("acepta búsqueda, ancla y URL absoluta", () => {
    expect(catalogosInvalidadosPor("PATCH", "/api/marcas?x=1")).toEqual(MARCAS);
    expect(catalogosInvalidadosPor("PATCH", "/api/marcas#a")).toEqual(MARCAS);
    expect(catalogosInvalidadosPor("PATCH", "https://vector.example/api/lineas/1")).toEqual(ARBOL);
    expect(coincidePrefijo("/api/marcas?pestana=gml", "/api/marcas")).toBe(true);
  });

  it("ningún prefijo de `RUTAS_SIN_CATALOGO` invalida nada, cada uno tiene motivo y no se pisa con la tabla", () => {
    for (const { prefijo, motivo } of RUTAS_SIN_CATALOGO) {
      expect(motivo.trim().length, prefijo).toBeGreaterThan(10);
      expect(catalogosInvalidadosPor("POST", prefijo), prefijo).toEqual([]);
      for (const inv of INVALIDACIONES) {
        expect(coincidePrefijo(prefijo, inv.prefijo) || coincidePrefijo(inv.prefijo, prefijo), `${prefijo} y ${inv.prefijo}`).toBe(false);
      }
    }
    for (const { motivo } of INVALIDACIONES) expect(motivo.trim().length).toBeGreaterThan(10);
  });
});

describe("R-9 · exhaustiva: toda ruta de escritura de la API está clasificada", () => {
  const RAIZ = path.resolve(__dirname, "..");
  const DIR_API = path.join(RAIZ, "src/app/api");

  function rutas(dir: string): string[] {
    const salida: string[] = [];
    for (const nombre of readdirSync(dir).sort()) {
      const p = path.join(dir, nombre);
      if (statSync(p).isDirectory()) salida.push(...rutas(p));
      else if (nombre === "route.ts") salida.push(p);
    }
    return salida;
  }

  /** `src/app/api/marcas/[id]/route.ts` → `/api/marcas/x` (los segmentos dinámicos valen como un segmento cualquiera). */
  const urlDe = (archivo: string) =>
    "/api/" +
    path
      .relative(DIR_API, path.dirname(archivo))
      .split(path.sep)
      .map((s) => (s.startsWith("[") ? "x" : s))
      .join("/");

  const METODO_ESCRITURA = /export\s+(?:async\s+function|const|function)\s+(POST|PUT|PATCH|DELETE)\b|export\s*\{[^}]*\b(POST|PUT|PATCH|DELETE)\b[^}]*\}/;

  const escrituras = rutas(DIR_API)
    .filter((f) => METODO_ESCRITURA.test(readFileSync(f, "utf8")))
    .map(urlDe);

  it("encuentra las rutas de escritura (más de cien)", () => {
    expect(escrituras.length).toBeGreaterThan(100);
  });

  it("cada una cae en la tabla de invalidación o en `RUTAS_SIN_CATALOGO`", () => {
    const sinClasificar = escrituras.filter(
      (url) => !INVALIDACIONES.some((i) => coincidePrefijo(url, i.prefijo)) && !RUTAS_SIN_CATALOGO.some((r) => coincidePrefijo(url, r.prefijo))
    );
    expect(sinClasificar, "Ruta de escritura nueva: decide si invalida un catálogo (INVALIDACIONES) o no (RUTAS_SIN_CATALOGO, con motivo)").toEqual([]);
  });

  it("ninguna cae en las dos listas", () => {
    const dobles = escrituras.filter(
      (url) => INVALIDACIONES.some((i) => coincidePrefijo(url, i.prefijo)) && RUTAS_SIN_CATALOGO.some((r) => coincidePrefijo(url, r.prefijo))
    );
    expect(dobles).toEqual([]);
  });

  it("ninguna entrada de las dos listas sobra (cada prefijo cubre al menos una ruta de escritura)", () => {
    for (const { prefijo } of [...INVALIDACIONES, ...RUTAS_SIN_CATALOGO]) {
      expect(escrituras.some((url) => coincidePrefijo(url, prefijo)), prefijo).toBe(true);
    }
  });
});

describe("Sesión: vaciar al salir o al entrar con otra cuenta", () => {
  it("`debeVaciarPorSesion`", () => {
    expect(debeVaciarPorSesion("SIGNED_OUT", null, null)).toBe(true);
    expect(debeVaciarPorSesion("SIGNED_OUT", "p-a", "p-a")).toBe(true);
    expect(debeVaciarPorSesion("SIGNED_IN", "p-b", "p-a")).toBe(true);
    expect(debeVaciarPorSesion("SIGNED_IN", "p-a", "p-a")).toBe(false);
    expect(debeVaciarPorSesion("TOKEN_REFRESHED", "p-a", "p-a")).toBe(false);
    expect(debeVaciarPorSesion("INITIAL_SESSION", null, "p-a")).toBe(true);
    // Sin dueño no hay nada que soltar (salvo `SIGNED_OUT`, que siempre vacía y descarta lo que esté en vuelo).
    expect(debeVaciarPorSesion("SIGNED_IN", "p-b", null)).toBe(false);
  });

  it("`vigilarSesion` vacía según el evento y suelta la suscripción", () => {
    let oyente: ((evento: string, sesion: { user: { id: string } } | null) => void) | null = null;
    const unsubscribe = vi.fn();
    const auth: AuthSesion = {
      onAuthStateChange(o) {
        oyente = o;
        return { data: { subscription: { unsubscribe } } };
      },
    };
    const vaciar = vi.fn();
    const soltar = vigilarSesion(auth, () => "p-a", vaciar);
    oyente!("SIGNED_IN", { user: { id: "p-a" } });
    expect(vaciar).not.toHaveBeenCalled();
    oyente!("SIGNED_IN", { user: { id: "p-b" } });
    oyente!("SIGNED_OUT", null);
    expect(vaciar).toHaveBeenCalledTimes(2);
    soltar();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("`vigilarSesion` con `cerrar` y `abrir` (M1): `SIGNED_OUT` cierra en vez de vaciar; `SIGNED_IN` abre, tras vaciar si es otra cuenta", () => {
    let oyente: ((evento: string, sesion: { user: { id: string } } | null) => void) | null = null;
    const auth: AuthSesion = {
      onAuthStateChange(o) {
        oyente = o;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    };
    const orden: string[] = [];
    vigilarSesion(auth, () => "p-a", () => orden.push("vaciar"), { cerrar: () => orden.push("cerrar"), abrir: () => orden.push("abrir") });
    oyente!("SIGNED_OUT", null);
    oyente!("SIGNED_IN", { user: { id: "p-b" } });
    oyente!("SIGNED_IN", { user: { id: "p-a" } });
    oyente!("TOKEN_REFRESHED", { user: { id: "p-a" } });
    expect(orden).toEqual(["cerrar", "vaciar", "abrir", "abrir"]);
  });
});

describe("Instancia de la app: escrituras y sesión", () => {
  function montar(enNavegador = true) {
    const oyentes = new Set<(m: string, u: string) => void>();
    const oyentesRechazo = new Set<(status: number, m: string, u: string) => void>();
    let oyenteSesion: ((evento: string, sesion: { user: { id: string } } | null) => void) | null = null;
    const auth = vi.fn<() => AuthSesion>(() => ({
      onAuthStateChange(o) {
        oyenteSesion = o;
        return { data: { subscription: { unsubscribe: () => (oyenteSesion = null) } } };
      },
    }));
    const { leer } = lectorInmediato();
    const app = crearCatalogosApp({
      leer,
      ahora: () => 1000,
      enNavegador,
      suscribirEscrituras: (o) => {
        oyentes.add(o);
        return () => oyentes.delete(o);
      },
      suscribirRechazos: (o) => {
        oyentesRechazo.add(o);
        return () => oyentesRechazo.delete(o);
      },
      auth,
    });
    const escribir = (m: string, u: string) => {
      for (const o of oyentes) o(m, u);
    };
    const rechazar = (status: number, m: string, u: string) => {
      for (const o of oyentesRechazo) o(status, m, u);
    };
    return { app, escribir, rechazar, auth, leer, oyentes, oyentesRechazo, sesion: () => oyenteSesion };
  }

  it("una escritura correcta deja vencidos los catálogos que toca, y solo esos", async () => {
    const { app, escribir } = montar();
    await app.cache.obtener(A, "arbol");
    await app.cache.obtener(A, "marcas");
    await app.cache.obtener(A, "tiendas_destino");
    escribir("POST", "/api/estacionalidad/asignar");
    expect(app.cache.instantanea(A, "arbol")?.vencida).toBe(true);
    expect(app.cache.instantanea(A, "marcas")?.vencida).toBe(false);
    escribir("POST", "/api/ventas/marcas-nuevas");
    expect(app.cache.instantanea(A, "marcas")?.vencida).toBe(true);
    escribir("POST", "/api/compras");
    expect(app.cache.instantanea(A, "tiendas_destino")?.vencida).toBe(false);
  });

  it("la vigilancia de la sesión se engancha con la primera lectura, una sola vez, y vacía al salir o con otra cuenta", async () => {
    const { app, auth, sesion } = montar();
    expect(auth).not.toHaveBeenCalled();
    await app.cache.obtener(A, "marcas");
    await app.cache.obtener(A, "arbol");
    expect(auth).toHaveBeenCalledTimes(1);
    sesion()!("TOKEN_REFRESHED", { user: { id: A.perfilId } });
    expect(app.cache.instantanea(A, "marcas")).toBeDefined();
    sesion()!("SIGNED_IN", { user: { id: B.perfilId } });
    expect(app.cache.instantanea(A, "marcas")).toBeUndefined();
    await app.cache.obtener(A, "marcas");
    sesion()!("SIGNED_OUT", null);
    expect(app.cache.instantanea(A, "marcas")).toBeUndefined();
    expect(app.cache.dueno()).toBeNull();
  });

  it("`vaciar` y `detener`", async () => {
    const { app, oyentes, oyentesRechazo, sesion } = montar();
    await app.cache.obtener(A, "marcas");
    app.vaciar();
    expect(app.cache.instantanea(A, "marcas")).toBeUndefined();
    app.detener();
    expect(oyentes.size).toBe(0);
    expect(oyentesRechazo.size).toBe(0);
    expect(sesion()).toBeNull();
  });

  it("seguridad M2: un 401 o un 403 de cualquier ruta vacía la caché entera", async () => {
    for (const status of [401, 403]) {
      const { app, rechazar } = montar();
      await app.cache.obtener(A, "marcas");
      await app.cache.obtener(A, "arbol");
      rechazar(status, "GET", "/api/compras/aprobadores");
      expect(app.cache.instantanea(A, "marcas")).toBeUndefined();
      expect(app.cache.instantanea(A, "arbol")).toBeUndefined();
      expect(app.cache.dueno()).toBeNull();
    }
  });

  it("seguridad M1: `cerrar` (salir) engancha la vigilancia; el dueño que salió ya no guarda; `SIGNED_IN` la abre", async () => {
    const { app, auth, sesion } = montar();
    app.cerrar();
    expect(auth).toHaveBeenCalledTimes(1);
    await app.cache.obtener(A, "marcas");
    // Sin dueño anterior, cerrada para todos hasta el próximo `SIGNED_IN`.
    expect(app.cache.instantanea(A, "marcas")).toBeUndefined();
    sesion()!("SIGNED_IN", { user: { id: A.perfilId } });
    expect(app.cache.cerrada()).toBe(false);
    await app.cache.obtener(A, "marcas");
    expect(app.cache.instantanea(A, "marcas")).toBeDefined();
    sesion()!("SIGNED_OUT", null);
    expect(app.cache.cerrada()).toBe(true);
    await app.cache.obtener(A, "marcas");
    expect(app.cache.instantanea(A, "marcas")).toBeUndefined();
  });

  it("una respuesta del usuario anterior que llega tras salir no se guarda", async () => {
    const pend = lectorManual();
    let oyenteSesion: ((evento: string, sesion: { user: { id: string } } | null) => void) | null = null;
    const app = crearCatalogosApp({
      leer: pend.leer,
      ahora: () => 1000,
      enNavegador: true,
      suscribirEscrituras: () => () => {},
      suscribirRechazos: () => () => {},
      auth: () => ({
        onAuthStateChange(o) {
          oyenteSesion = o;
          return { data: { subscription: { unsubscribe: () => {} } } };
        },
      }),
    });
    const p = app.cache.obtener(A, "marcas");
    await tick();
    oyenteSesion!("SIGNED_OUT", null);
    pend.pendientes[0].resolver(listaDe("de-a"));
    await p;
    expect(app.cache.instantanea(A, "marcas")).toBeUndefined();
  });
});
