import { describe, expect, it } from "vitest";
import type { PostgrestError } from "@supabase/supabase-js";
import { conReintentoLecturaLenta, PAUSA_REINTENTO_MS } from "@/lib/api/plazos";
import { leerPorTandas } from "@/lib/proyeccion/lectura-tandas";
import { calcularProyeccion } from "@/lib/proyeccion/modelo";
import { TANDA_GML } from "@/lib/proyeccion/tipos-api";
import type { VentaProyeccion } from "@/lib/proyeccion/tipos";
import { filtrarUniverso } from "@/lib/proyeccion/universo";
import { enTandas } from "@/lib/arbol/importar";
import { entrada } from "./proyeccion.fixture";

/**
 * 2026-12-12: «Recalcular» de la viva falló porque la décima tanda de `venta_proyeccion` pasó el corte de 7,5 s. Se bajó `TANDA_GML` y cada tanda
 * cortada por tiempo se reintenta UNA vez. Aquí: el reintento (cuándo sí, cuándo no, cuántas veces), el pool que lo usa y que partir la venta en
 * tandas más chicas no cambia el cálculo.
 */

const error = (code: string, message: string): PostgrestError => ({ code, message, details: "", hint: "", name: "PostgrestError" }) as PostgrestError;
/** Lo que devuelve supabase-js cuando `plazoLectura()` aborta el fetch. */
const CORTE_CLIENTE = () => error("", "TimeoutError: The operation was aborted due to timeout");
/** El corte del propio servidor (`statement_timeout`). */
const CORTE_SERVIDOR = () => error("57014", "canceling statement due to statement timeout");
type R = { data: string | null; error: PostgrestError | null };

/** Una lectura falsa que responde, en orden, lo que se le dé (y cuenta las llamadas). */
function lecturas(...respuestas: R[]) {
  const f = Object.assign(
    async () => {
      const r = respuestas[f.llamadas] ?? { data: "de más", error: null };
      f.llamadas += 1;
      return r;
    },
    { llamadas: 0 }
  );
  return f;
}
const pausas: number[] = [];
const esperar = async (ms: number) => {
  pausas.push(ms);
};

describe("conReintentoLecturaLenta", () => {
  it("una lectura cortada por el cliente se repite UNA vez, tras la pausa, y devuelve el reintento", async () => {
    pausas.length = 0;
    const leer = lecturas({ data: null, error: CORTE_CLIENTE() }, { data: "ok", error: null });
    expect(await conReintentoLecturaLenta(leer, { esperar })).toEqual({ data: "ok", error: null });
    expect(leer.llamadas).toBe(2);
    expect(pausas).toEqual([PAUSA_REINTENTO_MS]);
  });

  it("el corte del servidor (57014) también se reintenta", async () => {
    const leer = lecturas({ data: null, error: CORTE_SERVIDOR() }, { data: "ok", error: null });
    expect((await conReintentoLecturaLenta(leer, { esperar })).data).toBe("ok");
    expect(leer.llamadas).toBe(2);
  });

  it("un segundo corte es definitivo: devuelve ese error y no hay tercer intento", async () => {
    pausas.length = 0;
    const segundo = CORTE_CLIENTE();
    const leer = lecturas({ data: null, error: CORTE_SERVIDOR() }, { data: null, error: segundo }, { data: "ok", error: null });
    const r = await conReintentoLecturaLenta(leer, { esperar });
    expect(r.error).toBe(segundo);
    expect(r.data).toBeNull();
    expect(leer.llamadas).toBe(2);
    expect(pausas).toHaveLength(1);
  });

  it("otros errores no se reintentan (único, FK, red, interno) y una lectura buena tampoco", async () => {
    for (const e of [error("23505", "duplicate key"), error("23503", "fk"), error("", "FetchError: fetch failed"), error("XX000", "internal")]) {
      pausas.length = 0;
      const leer = lecturas({ data: null, error: e }, { data: "ok", error: null });
      expect((await conReintentoLecturaLenta(leer, { esperar })).error).toBe(e);
      expect(leer.llamadas).toBe(1);
      expect(pausas).toEqual([]);
    }
    const buena = lecturas({ data: "ok", error: null });
    expect((await conReintentoLecturaLenta(buena, { esperar })).data).toBe("ok");
    expect(buena.llamadas).toBe(1);
  });

  it("la pausa por defecto es la diferencia entre el corte del servidor (8 s) y el del cliente (7,5 s)", () => {
    expect(PAUSA_REINTENTO_MS).toBe(500);
  });
});

describe("leerPorTandas", () => {
  const sinPausa = { esperar: async () => {} };

  it("devuelve una lectura por tanda en el orden de entrada aunque terminen desordenadas, con a lo sumo `paralelo` a la vez", async () => {
    let enCurso = 0;
    let maximo = 0;
    const demora = [30, 5, 20, 1, 10];
    const r = await leerPorTandas([0, 1, 2, 3, 4], 2, async (i) => {
      enCurso += 1;
      maximo = Math.max(maximo, enCurso);
      await new Promise((ok) => setTimeout(ok, demora[i]));
      enCurso -= 1;
      return { data: `t${i}`, error: null };
    });
    expect(r).toEqual({ data: ["t0", "t1", "t2", "t3", "t4"], fallo: null });
    expect(maximo).toBe(2);
  });

  it("una tanda cortada una vez se reintenta y su reintento ocupa su lugar (es el que entra en la comparación de cargas)", async () => {
    const intentos = new Map<number, number>();
    const r = await leerPorTandas(
      [0, 1, 2],
      2,
      async (i) => {
        const n = (intentos.get(i) ?? 0) + 1;
        intentos.set(i, n);
        if (i === 1 && n === 1) return { data: null, error: CORTE_CLIENTE() };
        return { data: `t${i}-intento${n}`, error: null };
      },
      sinPausa
    );
    expect(r).toEqual({ data: ["t0-intento1", "t1-intento2", "t2-intento1"], fallo: null });
    expect([...intentos].sort()).toEqual([[0, 1], [1, 2], [2, 1]]);
  });

  it("dos cortes en la misma tanda: falla con el error de tiempo y no empieza tandas nuevas", async () => {
    const leidas: number[] = [];
    const r = await leerPorTandas(
      [0, 1, 2, 3, 4, 5],
      1,
      async (i) => {
        leidas.push(i);
        return i === 1 ? { data: null, error: CORTE_CLIENTE() } : { data: `t${i}`, error: null };
      },
      sinPausa
    );
    expect(r.fallo).toMatchObject({ tipo: "db", error: { message: expect.stringMatching(/^TimeoutError/) } });
    expect(leidas).toEqual([0, 1, 1]);
  });

  it("otro error falla sin reintento; datos inválidos (sin error) fallan como `invalida`, también sin reintento", async () => {
    const leidas: number[] = [];
    const conError = await leerPorTandas([0, 1, 2], 1, async (i) => {
      leidas.push(i);
      return i === 0 ? { data: null, error: error("XX000", "internal") } : { data: "x", error: null };
    }, sinPausa);
    expect(conError.fallo).toMatchObject({ tipo: "db", error: { code: "XX000" } });
    expect(leidas).toEqual([0]);

    leidas.length = 0;
    const invalida = await leerPorTandas([0, 1, 2], 1, async (i) => {
      leidas.push(i);
      return { data: i === 1 ? null : "x", error: null };
    }, sinPausa);
    expect(invalida).toEqual({ data: null, fallo: { tipo: "invalida" } });
    expect(leidas).toEqual([0, 1]);
  });

  it("sin tandas, sin lecturas", async () => {
    expect(await leerPorTandas([], 2, async () => ({ data: "x", error: null }))).toEqual({ data: [], fallo: null });
  });
});

/**
 * `venta_proyeccion` agrupa y ordena cada clave con `order by` dentro de `jsonb_agg` (nulos al final, como el `asc` de Postgres). Aquí se imita una
 * llamada por tanda sobre la venta del fixture y se concatenan los documentos, como hace el servicio.
 */
type Campo = string | number | null | undefined;
const comparar = (claves: readonly string[]) => (a: Record<string, unknown>, b: Record<string, unknown>) => {
  for (const c of claves) {
    const x = a[c] as Campo;
    const y = b[c] as Campo;
    if (x === y) continue;
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    return x < y ? -1 : 1;
  }
  return 0;
};
const ORDEN = {
  filas: ["gml_id", "equivalencia_id", "agrupacion_marca_id", "clave", "periodo"],
  por_tienda: ["tienda_id", "gml_id", "equivalencia_id", "agrupacion_marca_id", "periodo"],
  equivalencias: ["gml_id", "equivalencia_id"],
  detalle_w12: ["gml_id", "equivalencia_id", "agrupacion_marca_id", "marca_id", "agrupacion_talla_id"],
  disponibilidad: ["gml_id", "equivalencia_id", "agrupacion_marca_id", "periodo"],
} as const;

function leidaPorTandas(venta: VentaProyeccion, nodos: readonly string[], tamano: number): VentaProyeccion {
  const docs = enTandas([...nodos], tamano).map((tanda) => {
    const en = new Set(tanda);
    const parte = <K extends keyof typeof ORDEN>(k: K) =>
      (venta[k] as unknown as Record<string, unknown>[]).filter((f) => en.has(f.gml_id as string)).sort(comparar(ORDEN[k])) as unknown as VentaProyeccion[K];
    return { filas: parte("filas"), por_tienda: parte("por_tienda"), equivalencias: parte("equivalencias"), detalle_w12: parte("detalle_w12"), disponibilidad: parte("disponibilidad"), cargas: venta.cargas };
  });
  return {
    filas: docs.flatMap((v) => v.filas),
    por_tienda: docs.flatMap((v) => v.por_tienda),
    equivalencias: docs.flatMap((v) => v.equivalencias),
    detalle_w12: docs.flatMap((v) => v.detalle_w12),
    disponibilidad: docs.flatMap((v) => v.disponibilidad),
    cargas: docs[0]?.cargas ?? {},
  };
}

describe("tandas más chicas no cambian el cálculo", () => {
  it(`TANDA_GML = ${TANDA_GML}: la lectura del cálculo cabe con margen en el corte de 7,5 s`, () => {
    // 590 nodos el 2026-12-12: 20 tandas en vez de 10, dos a la vez (≈ 30 s de pared con ~3 s por tanda).
    expect(TANDA_GML).toBe(30);
    expect(Math.ceil(590 / TANDA_GML)).toBe(20);
  });

  it("con tandas de 1, 2, 3 o todos los nodos el resultado es idéntico (aunque el orden global de `por_tienda` cambie)", () => {
    const e = entrada();
    // `ctx.nodos` llega ordenado por id (`leerNodos` ordena por `id`, el mismo orden de la función).
    const nodos = e.nodos.map((n) => n.gml_id).sort();
    expect(nodos.length).toBeGreaterThan(2);
    const salidas = [1, 2, 3, nodos.length].map((tamano) => {
      const venta = leidaPorTandas(e.venta, nodos, tamano);
      return { venta, salida: JSON.stringify(calcularProyeccion({ ...e, venta: filtrarUniverso(venta, e.anio, e.k) })) };
    });
    // La prueba no es vacía: partir en tandas SÍ cambia el orden global de `por_tienda` (ordena primero por tienda)…
    const ordenPorTienda = (v: VentaProyeccion) => v.por_tienda.map((f) => `${f.tienda_id}|${f.gml_id}|${f.periodo}`).join(",");
    expect(ordenPorTienda(salidas[0].venta)).not.toBe(ordenPorTienda(salidas[3].venta));
    // …pero no el de las demás claves, que empiezan por el nodo…
    for (const s of salidas) {
      expect(s.venta.filas).toEqual(salidas[3].venta.filas);
      expect(s.venta.disponibilidad).toEqual(salidas[3].venta.disponibilidad);
      expect(s.venta.detalle_w12).toEqual(salidas[3].venta.detalle_w12);
      expect(s.venta.equivalencias).toEqual(salidas[3].venta.equivalencias);
    }
    // …y el cálculo sale byte a byte igual.
    for (const s of salidas) expect(s.salida).toBe(salidas[3].salida);
  });
});
