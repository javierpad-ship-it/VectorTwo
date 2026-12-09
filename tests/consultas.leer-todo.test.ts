import { describe, expect, it } from "vitest";
import type { PostgrestError } from "@supabase/supabase-js";
import { PAGINAS_SIMULTANEAS, TAMANO_PAGINA, leerTodo, leerTodoEnParalelo } from "@/lib/arbol/consultas";

/**
 * `leerTodo` pagina con `range(desde, hasta)` hasta que una página viene corta.
 * Se prueba con un "cliente" falso que sirve un arreglo en memoria y anota qué
 * rangos le pidieron.
 */

type Fila = { id: number };

function errorPg(message: string): PostgrestError {
  return { name: "PostgrestError", message, details: "", hint: "", code: "XX000" } as PostgrestError;
}

/** Fuente falsa de `total` filas; opcionalmente falla en la página `fallaEn` (0-based). */
function fuente(total: number, fallaEn?: number) {
  const filas: Fila[] = Array.from({ length: total }, (_, i) => ({ id: i + 1 }));
  const rangos: Array<[number, number]> = [];
  const pagina = (desde: number, hasta: number) => {
    rangos.push([desde, hasta]);
    const indice = rangos.length - 1;
    if (fallaEn === indice) return Promise.resolve({ data: null, error: errorPg(`falla en página ${indice + 1}`) });
    return Promise.resolve({ data: filas.slice(desde, hasta + 1), error: null });
  };
  return { pagina, rangos };
}

describe("leerTodo", () => {
  it("usa páginas de 1000", () => {
    expect(TAMANO_PAGINA).toBe(1000);
  });

  it("2 345 filas → 3 páginas, en orden y sin perder ni repetir ninguna", async () => {
    const { pagina, rangos } = fuente(2345);
    const { data, error } = await leerTodo(pagina);
    expect(error).toBeNull();
    expect(data).toHaveLength(2345);
    expect(data[0]).toEqual({ id: 1 });
    expect(data[2344]).toEqual({ id: 2345 });
    expect(new Set(data.map((f) => f.id)).size).toBe(2345);
    expect(rangos).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("1 000 filas exactas → 2 páginas (la segunda, vacía, confirma el final)", async () => {
    const { pagina, rangos } = fuente(1000);
    const { data, error } = await leerTodo(pagina);
    expect(error).toBeNull();
    expect(data).toHaveLength(1000);
    expect(rangos).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it("0 filas → 1 página y arreglo vacío", async () => {
    const { pagina, rangos } = fuente(0);
    const { data, error } = await leerTodo(pagina);
    expect(error).toBeNull();
    expect(data).toEqual([]);
    expect(rangos).toEqual([[0, 999]]);
  });

  it("999 filas → 1 página (vino corta)", async () => {
    const { pagina, rangos } = fuente(999);
    const { data } = await leerTodo(pagina);
    expect(data).toHaveLength(999);
    expect(rangos).toHaveLength(1);
  });

  it("error en la 2.ª página → devuelve el error, no sigue pidiendo y conserva lo leído hasta ahí", async () => {
    const { pagina, rangos } = fuente(2345, 1);
    const { data, error } = await leerTodo(pagina);
    expect(error?.message).toBe("falla en página 2");
    expect(data).toHaveLength(1000);
    expect(rangos).toHaveLength(2);
  });

  it("`data: null` sin error se trata como página vacía", async () => {
    const { data, error } = await leerTodo<Fila>(() => Promise.resolve({ data: null, error: null }));
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});

describe("leerTodoEnParalelo (QA 07k E2a H2)", () => {
  /** Fuente con demora variable por página (las tardías primero) y conteo de cuántas hay en vuelo a la vez. */
  function fuenteParalela(total: number, o: { cuenta?: number; fallaCuenta?: boolean; fallaDesde?: number } = {}) {
    const filas: Fila[] = Array.from({ length: total }, (_, i) => ({ id: i + 1 }));
    const rangos: Array<[number, number]> = [];
    let enVuelo = 0;
    let maxVuelo = 0;
    const contar = () =>
      Promise.resolve(o.fallaCuenta ? { count: null, error: errorPg("falla la cuenta") } : { count: o.cuenta ?? total, error: null });
    const pagina = async (desde: number, hasta: number) => {
      rangos.push([desde, hasta]);
      enVuelo++;
      maxVuelo = Math.max(maxVuelo, enVuelo);
      await new Promise((r) => setTimeout(r, Math.max(0, 5 - desde / TAMANO_PAGINA)));
      enVuelo--;
      if (o.fallaDesde === desde) return { data: null, error: errorPg(`falla en ${desde}`) };
      return { data: filas.slice(desde, hasta + 1), error: null };
    };
    return { contar, pagina, rangos, maxVuelo: () => maxVuelo };
  }

  it("una sola página: la cuenta va en la misma ronda y no pide más", async () => {
    const f = fuenteParalela(42);
    const { data, error } = await leerTodoEnParalelo(f.contar, f.pagina);
    expect(error).toBeNull();
    expect(data).toHaveLength(42);
    expect(f.rangos).toEqual([[0, 999]]);
  });

  it("30 500 filas: 31 páginas, a lo sumo PAGINAS_SIMULTANEAS a la vez, unidas en su orden aunque lleguen desordenadas", async () => {
    const f = fuenteParalela(30500);
    const { data, error } = await leerTodoEnParalelo(f.contar, f.pagina);
    expect(error).toBeNull();
    expect(data.map((x) => x.id)).toEqual(Array.from({ length: 30500 }, (_, i) => i + 1));
    expect(f.rangos).toHaveLength(31);
    expect(f.maxVuelo()).toBeGreaterThan(1);
    expect(f.maxVuelo()).toBeLessThanOrEqual(PAGINAS_SIMULTANEAS);
  });

  it("1 000 exactas: la página vacía de después confirma el final, como `leerTodo`", async () => {
    const f = fuenteParalela(1000);
    const { data } = await leerTodoEnParalelo(f.contar, f.pagina);
    expect(data).toHaveLength(1000);
    expect(f.rangos).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it("si entraron filas después de contar (la última llega llena), sigue en serie hasta una página corta", async () => {
    const f = fuenteParalela(3500, { cuenta: 2000 });
    const { data, error } = await leerTodoEnParalelo(f.contar, f.pagina);
    expect(error).toBeNull();
    expect(data).toHaveLength(3500);
    expect(new Set(data.map((x) => x.id)).size).toBe(3500);
  });

  it("errores: el de la cuenta (con más de una página) y el de una página se devuelven", async () => {
    const a = fuenteParalela(2500, { fallaCuenta: true });
    expect((await leerTodoEnParalelo(a.contar, a.pagina)).error?.message).toBe("falla la cuenta");
    const corta = fuenteParalela(10, { fallaCuenta: true });
    expect((await leerTodoEnParalelo(corta.contar, corta.pagina)).error).toBeNull();
    const b = fuenteParalela(2500, { fallaDesde: 2000 });
    expect((await leerTodoEnParalelo(b.contar, b.pagina)).error?.message).toBe("falla en 2000");
  });
});
