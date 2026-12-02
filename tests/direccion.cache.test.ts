import { describe, expect, it } from "vitest";
import { CacheDireccion, TTL_CACHE_DIRECCION_MS } from "@/lib/direccion/cache";

/** Ficha 07i §3.4 · `CacheDireccion.consultar`: mira sin cargar (lo usa el tablero de dirección para la alerta del seguimiento). Puro. */

describe("CacheDireccion.consultar", () => {
  it("sin nada guardado devuelve null y no llama a ningún cargador; con el valor guardado lo devuelve (congelado)", async () => {
    const c = new CacheDireccion<{ n: number }>();
    expect(c.consultar("a")).toBeNull();
    let cargas = 0;
    await c.obtener("a", async () => {
      cargas += 1;
      return { data: { n: 1 }, error: null };
    });
    const v = c.consultar("a");
    expect(v).toEqual({ n: 1 });
    expect(Object.isFrozen(v)).toBe(true);
    expect(cargas).toBe(1);
    expect(c.consultar("b")).toBeNull();
  });

  it("respeta el TTL: caducado, null (y no lo renueva)", async () => {
    let t = 1_000;
    const ahora = () => t;
    const c = new CacheDireccion<number>();
    await c.obtener("a", async () => ({ data: 7, error: null }), { ahora });
    t += TTL_CACHE_DIRECCION_MS - 1;
    expect(c.consultar("a", ahora)).toBe(7);
    t += 2;
    expect(c.consultar("a", ahora)).toBeNull();
  });

  it("no se suma a una lectura en curso ni guarda lo que falló o no era vigente", async () => {
    const c = new CacheDireccion<number>();
    let soltar: () => void = () => {};
    const enCurso = c.obtener("a", () => new Promise<{ data: number; error: null }>((r) => (soltar = () => r({ data: 3, error: null }))));
    expect(c.consultar("a")).toBeNull();
    soltar();
    await enCurso;
    expect(c.consultar("a")).toBe(3);
    await c.obtener("b", async () => ({ data: null, error: { message: "x" } }));
    await c.obtener("c", async () => ({ data: 5, error: null }), { vigente: () => false });
    expect([c.consultar("b"), c.consultar("c")]).toEqual([null, null]);
  });

  it("mirar no cuenta como uso: no cambia cuál se descarta primero", async () => {
    const c = new CacheDireccion<number>(TTL_CACHE_DIRECCION_MS, 2);
    await c.obtener("a", async () => ({ data: 1, error: null }));
    await c.obtener("b", async () => ({ data: 2, error: null }));
    expect(c.consultar("a")).toBe(1);
    await c.obtener("c", async () => ({ data: 3, error: null }));
    expect([c.consultar("a"), c.consultar("b"), c.consultar("c")]).toEqual([null, 2, 3]);
  });
});
