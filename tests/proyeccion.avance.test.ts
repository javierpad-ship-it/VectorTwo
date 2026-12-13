import { afterEach, describe, expect, it, vi } from "vitest";
import type { PostgrestError } from "@supabase/supabase-js";
import { avanceDe, ETAPAS_CALCULO, porcentajeAvance, textoAvance, TRAMOS_AVANCE } from "@/lib/proyeccion/avance";
import { crearEscritorAvance } from "@/lib/proyeccion/avance-escritor";
import { leerPorTandas } from "@/lib/proyeccion/lectura-tandas";
import type { AvanceCalculo, EtapaCalculo } from "@/lib/proyeccion/tipos-api";

/**
 * 0058: la barra de avance de «Recalcular». Las reglas puras (porcentaje, texto, lectura defensiva del jsonb), el escritor (en orden, con freno,
 * nunca hace fallar el cálculo) y el aviso por tanda de `leerPorTandas`.
 */

const DESDE = "2026-12-12T15:00:00.000Z";
const a = (etapa: EtapaCalculo, hecho: number, total: number): AvanceCalculo => ({ etapa, hecho, total, desde: DESDE });

afterEach(() => vi.restoreAllMocks());
/** Deja salir lo encolado (las escrituras de `avanzar` no se esperan). */
const drenar = () => new Promise((r) => setTimeout(r, 0));

describe("porcentajeAvance", () => {
  it("tramos: preparando 0–5, venta 5–65, cálculo 65–70, guardado 70–100", () => {
    expect(porcentajeAvance(a("preparando", 0, 1))).toBe(0);
    expect(porcentajeAvance(a("preparando", 1, 1))).toBe(5);
    expect(porcentajeAvance(a("venta", 0, 20))).toBe(5);
    expect(porcentajeAvance(a("venta", 10, 20))).toBe(35);
    expect(porcentajeAvance(a("venta", 20, 20))).toBe(65);
    expect(porcentajeAvance(a("calculo", 0, 1))).toBe(65);
    expect(porcentajeAvance(a("calculo", 1, 1))).toBe(70);
    expect(porcentajeAvance(a("guardado", 0, 12))).toBe(70);
    expect(porcentajeAvance(a("guardado", 6, 12))).toBe(85);
    expect(porcentajeAvance(a("guardado", 12, 12))).toBe(100);
  });

  it("siempre entre 0 y 100, también con valores raros (sin total, negativos, de más, NaN, etapa desconocida)", () => {
    const raros: AvanceCalculo[] = [
      a("venta", 5, 0),
      a("venta", -3, 20),
      a("guardado", 50, 12),
      a("guardado", Number.NaN, 12),
      a("venta", 3, Number.POSITIVE_INFINITY),
      { etapa: "otra" as EtapaCalculo, hecho: 1, total: 2, desde: DESDE },
    ];
    for (const x of raros) {
      const p = porcentajeAvance(x);
      expect(Number.isFinite(p)).toBe(true);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(100);
    }
    expect(porcentajeAvance(a("guardado", 50, 12))).toBe(100);
    expect(porcentajeAvance(a("venta", -3, 20))).toBe(5);
  });

  it("monótono: avanzar dentro de una etapa o pasar a la siguiente nunca baja el porcentaje", () => {
    const secuencia: AvanceCalculo[] = [a("preparando", 0, 1), a("preparando", 1, 1)];
    for (let i = 0; i <= 20; i++) secuencia.push(a("venta", i, 20));
    secuencia.push(a("calculo", 0, 1), a("calculo", 1, 1));
    for (let i = 0; i <= 37; i++) secuencia.push(a("guardado", i, 37));
    const p = secuencia.map(porcentajeAvance);
    for (let i = 1; i < p.length; i++) expect(p[i], `paso ${i}`).toBeGreaterThanOrEqual(p[i - 1]);
    expect(p[0]).toBe(0);
    expect(p[p.length - 1]).toBe(100);
  });

  it("los tramos son contiguos y crecientes en el orden de las etapas", () => {
    let fin = 0;
    for (const e of ETAPAS_CALCULO) {
      const [desde, hasta] = TRAMOS_AVANCE[e];
      expect(desde).toBe(fin);
      expect(hasta).toBeGreaterThan(desde);
      fin = hasta;
    }
    expect(fin).toBe(100);
  });
});

describe("textoAvance", () => {
  it("en castellano, con el conteo donde lo hay", () => {
    expect(textoAvance(a("preparando", 0, 1))).toBe("Preparando");
    expect(textoAvance(a("venta", 7, 20))).toBe("Leyendo la venta: 7 de 20");
    expect(textoAvance(a("calculo", 0, 1))).toBe("Calculando");
    expect(textoAvance(a("guardado", 3, 12))).toBe("Guardando: 3 de 12");
  });

  it("sin total no inventa un conteo; lo de más se acota al total", () => {
    expect(textoAvance(a("venta", 0, 0))).toBe("Leyendo la venta");
    expect(textoAvance(a("guardado", 0, 0))).toBe("Guardando");
    expect(textoAvance(a("guardado", 15, 12))).toBe("Guardando: 12 de 12");
  });
});

describe("avanceDe (lectura defensiva del jsonb)", () => {
  it("la forma esperada pasa tal cual", () => {
    expect(avanceDe({ etapa: "venta", hecho: 7, total: 20, desde: DESDE })).toEqual(a("venta", 7, 20));
  });

  it("todo lo que no tiene la forma esperada es null", () => {
    const malos: unknown[] = [
      null,
      undefined,
      "venta",
      42,
      [],
      {},
      { etapa: "otra", hecho: 1, total: 2, desde: DESDE },
      { etapa: "venta", hecho: "1", total: 2, desde: DESDE },
      { etapa: "venta", hecho: 1, total: null, desde: DESDE },
      { etapa: "venta", hecho: -1, total: 2, desde: DESDE },
      { etapa: "venta", hecho: 1, total: 2 },
      { etapa: "venta", hecho: 1, total: 2, desde: "ayer" },
      { etapa: "venta", hecho: Number.NaN, total: 2, desde: DESDE },
    ];
    for (const m of malos) expect(avanceDe(m), JSON.stringify(m) ?? String(m)).toBeNull();
  });

  it("hecho de más se acota al total", () => {
    expect(avanceDe({ etapa: "guardado", hecho: 30, total: 12, desde: DESDE })).toEqual(a("guardado", 12, 12));
  });
});

describe("crearEscritorAvance", () => {
  /** Un escritor con reloj manual y una base falsa que guarda lo escrito (y puede tardar o fallar). */
  function montar(o: { fallar?: (x: AvanceCalculo) => "error" | "lanza" | null; tarda?: boolean } = {}) {
    let ahora = 0;
    const escritas: AvanceCalculo[] = [];
    const pendientes: (() => void)[] = [];
    const escribir = async (x: AvanceCalculo) => {
      if (o.tarda) await new Promise<void>((r) => pendientes.push(r));
      const f = o.fallar?.(x) ?? null;
      if (f === "lanza") throw new Error("se cayó la red");
      escritas.push(x);
      return { error: f === "error" ? { message: "falló" } : null };
    };
    const e = crearEscritorAvance(escribir, DESDE, { intervaloMs: 1000, reloj: () => ahora });
    return {
      e,
      escritas,
      pendientes,
      avanzarReloj: (ms: number) => {
        ahora += ms;
      },
    };
  }

  it("cada cambio de etapa se escribe; dentro de la etapa, a lo sumo una vez por segundo (y con el valor más nuevo)", async () => {
    const { e, escritas, avanzarReloj } = montar();
    await e.etapa("preparando", 0, 1);
    await e.etapa("venta", 0, 20);
    e.avanzar(1, 20); // dentro del segundo: no se escribe
    avanzarReloj(400);
    e.avanzar(2, 20); // tampoco
    avanzarReloj(700);
    e.avanzar(3, 20); // 1,1 s desde la última: se escribe con 3
    avanzarReloj(100);
    e.avanzar(4, 20); // no
    await e.etapa("calculo", 0, 1); // siempre
    await e.etapa("guardado", 0, 5);
    avanzarReloj(5000);
    e.avanzar(5, 5);
    await drenar();
    await e.cerrar();
    expect(escritas.map((x) => `${x.etapa} ${x.hecho}/${x.total}`)).toEqual(["preparando 0/1", "venta 0/20", "venta 3/20", "calculo 0/1", "guardado 0/5", "guardado 5/5"]);
    expect(escritas.every((x) => x.desde === DESDE)).toBe(true);
  });

  it("en orden: con escrituras lentas, una sola en vuelo y llegan en el orden en que se pidieron", async () => {
    const { e, escritas, pendientes, avanzarReloj } = montar({ tarda: true });
    const p1 = e.etapa("preparando", 0, 1);
    const p2 = e.etapa("venta", 0, 4);
    avanzarReloj(2000);
    e.avanzar(1, 4);
    // Solo la primera está en vuelo.
    await Promise.resolve();
    expect(pendientes).toHaveLength(1);
    while (escritas.length < 3) {
      await drenar();
      pendientes.shift()?.();
    }
    await Promise.all([p1, p2]);
    expect(escritas.map((x) => `${x.etapa} ${x.hecho}`)).toEqual(["preparando 0", "venta 0", "venta 1"]);
    await e.cerrar();
  });

  it("un fallo al escribir (devuelto o lanzado) nunca se propaga: se registra y se sigue", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => {});
    const { e, escritas } = montar({ fallar: (x) => (x.etapa === "venta" ? "lanza" : x.etapa === "calculo" ? "error" : null) });
    await expect(e.etapa("preparando")).resolves.toBeUndefined();
    await expect(e.etapa("venta", 0, 3)).resolves.toBeUndefined();
    await expect(e.etapa("calculo")).resolves.toBeUndefined();
    await expect(e.etapa("guardado", 0, 2)).resolves.toBeUndefined();
    await expect(e.cerrar()).resolves.toBeUndefined();
    expect(consola).toHaveBeenCalledTimes(2);
    expect(escritas.map((x) => x.etapa)).toEqual(["preparando", "calculo", "guardado"]);
  });

  it("cerrar espera la escritura en vuelo y descarta lo que no salió; después no escribe nada", async () => {
    const { e, escritas, pendientes, avanzarReloj } = montar({ tarda: true });
    void e.etapa("preparando");
    void e.etapa("venta", 0, 2); // encolada detrás
    await Promise.resolve();
    const cierre = e.cerrar();
    pendientes.shift()?.();
    await cierre;
    expect(escritas.map((x) => x.etapa)).toEqual(["preparando"]);
    avanzarReloj(5000);
    e.avanzar(2, 2);
    await e.etapa("guardado", 0, 1);
    await drenar();
    expect(pendientes).toHaveLength(0);
    expect(escritas.map((x) => x.etapa)).toEqual(["preparando"]);
  });

  it("no repite un avance igual al último escrito", async () => {
    const { e, escritas, avanzarReloj } = montar();
    await e.etapa("venta", 0, 4);
    avanzarReloj(2000);
    e.avanzar(0, 4);
    avanzarReloj(2000);
    e.avanzar(1, 4);
    avanzarReloj(2000);
    e.avanzar(1, 4);
    await drenar();
    await e.cerrar();
    expect(escritas.map((x) => x.hecho)).toEqual([0, 1]);
  });
});

describe("leerPorTandas · alAvanzar", () => {
  const sinError = null as PostgrestError | null;

  it("avisa una vez por tanda terminada, con cuántas van y el total, hasta total de total", async () => {
    const avisos: [number, number][] = [];
    const r = await leerPorTandas([1, 2, 3, 4, 5], 2, async (n) => ({ data: n * 10, error: sinError }), { alAvanzar: (h, t) => avisos.push([h, t]) });
    expect(r.fallo).toBeNull();
    expect(r.data).toEqual([10, 20, 30, 40, 50]);
    expect(avisos).toEqual([
      [1, 5],
      [2, 5],
      [3, 5],
      [4, 5],
      [5, 5],
    ]);
  });

  it("un aviso que lanza no cambia la lectura", async () => {
    const r = await leerPorTandas([1, 2, 3], 2, async (n) => ({ data: n, error: sinError }), {
      alAvanzar: () => {
        throw new Error("la barra se cayó");
      },
    });
    expect(r).toEqual({ data: [1, 2, 3], fallo: null });
  });
});
