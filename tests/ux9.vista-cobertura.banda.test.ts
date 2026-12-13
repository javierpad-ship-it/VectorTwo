import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  alcanceCobertura,
  alternarBanda,
  BANDAS_DESCUADRE,
  calcularLineas,
  cambiosVerCobertura,
  conteoBandasGrilla,
  enlaceVerCobertura,
  FILTROS_COBERTURA_VACIOS,
  filasGrilla,
  filtrarLineas,
  filtrarPorBanda,
  hayFiltrosGrilla,
  indiceMes,
  LINEAS_PARA_ABRIR,
  leerFiltrosCobertura,
  lineasDeDescuadre,
  lineasDelAlcance,
  resumenDescuadre,
  valorBandas,
} from "@/components/inicio/vista-cobertura";
import type { Rol } from "@/lib/auth/roles";
import { bandaDe, indicador } from "@/lib/cobertura/calculo";
import type { hojasCobertura } from "@/lib/cobertura/excel";
import type { BandaImi, CoberturaApi, LineaCoberturaApi } from "@/lib/cobertura/tipos-api";
import { consultaCon } from "@/lib/url/parametros-url";
import { apiBordes, apiPantalla, BORDES_IMI, linea } from "./cobertura.pantalla.fixture";

/**
 * UX 9 · filtro por banda de IMI en la grilla de Inicio (ficha `ux9-filtro-banda-cobertura.md` §4.2 y §5, decisión 496): lectura y escritura
 * canónica de `?banda=`, el filtro sobre `imi[0]` con `bandaDe`, los conteos de las casillas, el plegado con banda y «Ver cobertura» por rol.
 *
 * Fixture (`cobertura.pantalla.fixture.ts`, dic-26 con el interruptor en el defecto): a Polos 1.8 quiebre · d Shorts 5.45 sano · b Casacas ∞
 * exceso · e Faldas 99 exceso · c Blusas «—» · f Niñas urbano 0.12 quiebre. Quiebre + exceso = 4 de 5 con IMI (el 80 % del saludo).
 */

const get = (q: string) => {
  const p = new URLSearchParams(q);
  return (k: string) => p.get(k);
};
const ids = (ls: readonly Pick<LineaCoberturaApi, "lamina_id">[]) => ls.map((l) => l.lamina_id);
const defecto = (api: CoberturaApi) => api.parametros.llegadas === "firmes_y_posibles";
const RAIZ = path.resolve(__dirname, "..");

describe("`?banda=` en la URL (§4.2, R6)", () => {
  it("lee las dos formas de la coma, normaliza el orden, quita repetidas e ignora lo desconocido", () => {
    expect(leerFiltrosCobertura(get("banda=quiebre,exceso")).bandas).toEqual(["quiebre", "exceso"]);
    expect(leerFiltrosCobertura(get("banda=quiebre%2Cexceso")).bandas).toEqual(["quiebre", "exceso"]);
    expect(leerFiltrosCobertura(get("banda=exceso,quiebre,exceso")).bandas).toEqual(["quiebre", "exceso"]);
    expect(leerFiltrosCobertura(get("banda=foo")).bandas).toEqual([]);
    expect(leerFiltrosCobertura(get("banda=")).bandas).toEqual([]);
    expect(leerFiltrosCobertura(get("")).bandas).toEqual([]);
    expect(leerFiltrosCobertura(get("banda=exceso,sano,bajo,quiebre")).bandas).toEqual(["quiebre", "bajo", "sano", "exceso"]);
    // Sin mayúsculas ni espacios: no se reconocen.
    expect(leerFiltrosCobertura(get("banda=Quiebre,%20exceso")).bandas).toEqual([]);
    expect(leerFiltrosCobertura(get("banda=foo,sano")).bandas).toEqual(["sano"]);
  });

  it("vacíos: `bandas: []`", () => {
    expect(FILTROS_COBERTURA_VACIOS.bandas).toEqual([]);
    expect(leerFiltrosCobertura(get(""))).toEqual(FILTROS_COBERTURA_VACIOS);
  });

  it("`valorBandas`: `null` sin bandas (no se escribe); si no, en orden canónico", () => {
    expect(valorBandas([])).toBeNull();
    expect(valorBandas(["exceso", "quiebre"])).toBe("quiebre,exceso");
    expect(valorBandas(["sano"])).toBe("sano");
    expect(valorBandas(["exceso", "exceso"])).toBe("exceso");
    expect(consultaCon("banda=quiebre", { banda: valorBandas([]) })).toBe("");
    expect(consultaCon("", { banda: valorBandas(["quiebre", "exceso"]) })).toBe("banda=quiebre%2Cexceso");
  });

  it("`alternarBanda`: marca o desmarca y deja el orden canónico", () => {
    expect(alternarBanda([], "exceso")).toEqual(["exceso"]);
    expect(alternarBanda(["exceso"], "quiebre")).toEqual(["quiebre", "exceso"]);
    expect(alternarBanda(["quiebre", "exceso"], "quiebre")).toEqual(["exceso"]);
    expect(alternarBanda(["exceso"], "exceso")).toEqual([]);
    expect(alternarBanda(["sano", "quiebre"], "bajo")).toEqual(["quiebre", "bajo", "sano"]);
  });

  it("ida y vuelta: lo escrito se lee igual", () => {
    for (const bs of [["quiebre"], ["bajo", "exceso"], ["quiebre", "bajo", "sano", "exceso"]] as BandaImi[][]) {
      expect(leerFiltrosCobertura(get(consultaCon("", { banda: valorBandas(bs) }))).bandas).toEqual(bs);
    }
  });
});

describe("`hayFiltrosGrilla` con bandas (§4.2)", () => {
  it("verdadera con alguna banda; acepta objetos sin `bandas` (como `[]`)", () => {
    expect(hayFiltrosGrilla({ ...FILTROS_COBERTURA_VACIOS, bandas: ["sano"] })).toBe(true);
    expect(hayFiltrosGrilla({ ...FILTROS_COBERTURA_VACIOS, bandas: [] })).toBe(false);
    expect(hayFiltrosGrilla({ genero: null, mundo: null, q: "" })).toBe(false);
    expect(hayFiltrosGrilla({ genero: "hombre", mundo: null, q: "" })).toBe(true);
    expect(hayFiltrosGrilla({ genero: null, mundo: null, q: "  " })).toBe(false);
  });
});

describe("`filtrarPorBanda` (§4.1, R2 a R5)", () => {
  it("sobre el fixture: Quiebre a y f; Exceso b (∞) y e; Sano d; Bajo ninguna; la «—» (c) fuera", () => {
    const api = apiPantalla();
    const calc = calcularLineas(api, defecto(api));
    const p = api.parametros;
    expect(ids(filtrarPorBanda(api.lineas, calc, p, ["quiebre"]))).toEqual(["a", "f"]);
    expect(ids(filtrarPorBanda(api.lineas, calc, p, ["exceso"]))).toEqual(["b", "e"]);
    expect(ids(filtrarPorBanda(api.lineas, calc, p, ["sano"]))).toEqual(["d"]);
    expect(filtrarPorBanda(api.lineas, calc, p, ["bajo"])).toEqual([]);
    expect(ids(filtrarPorBanda(api.lineas, calc, p, ["quiebre", "exceso"]))).toEqual(["a", "b", "e", "f"]);
  });

  it("R4: sin bandas, la misma lista y en el mismo orden («—» incluidas); con las cuatro, solo las líneas con IMI (= `indicador(...).total.lineas`)", () => {
    const api = apiPantalla();
    const calc = calcularLineas(api, defecto(api));
    const p = api.parametros;
    expect(filtrarPorBanda(api.lineas, calc, p, [])).toEqual(api.lineas);
    const cuatro = filtrarPorBanda(api.lineas, calc, p, ["quiebre", "bajo", "sano", "exceso"]);
    expect(ids(cuatro)).not.toContain("c");
    expect(cuatro).toHaveLength(indicador([...calc.values()], 0, p).total.lineas);
    expect(cuatro).toHaveLength(5);
  });

  it("R3: bordes con los parámetros por defecto (1.99 quiebre, 2 no, 8 sano, 8.01 exceso, ∞ exceso, «—» solo sin banda)", () => {
    const api = apiBordes();
    const calc = calcularLineas(api, defecto(api));
    const p = api.parametros;
    expect([p.banda_quiebre, p.banda_min, p.banda_max]).toEqual([2, 4, 8]);
    for (const b of BORDES_IMI) expect(calc.get(b.lamina_id)?.imi[0]).toBeCloseTo(b.imi, 9);
    const de = (bs: BandaImi[]) => ids(filtrarPorBanda(api.lineas, calc, p, bs));
    expect(de(["quiebre"])).toContain("borde-199");
    expect(de(["quiebre"])).not.toContain("borde-200");
    expect(de(["bajo"])).toEqual(["borde-200"]);
    expect(de(["sano"])).toContain("borde-800");
    expect(de(["sano"])).not.toContain("borde-801");
    expect(de(["exceso"])).toContain("borde-801");
    expect(calc.get("b")?.imi[0]).toBe("inf");
    expect(de(["exceso"])).toContain("b");
    expect(calc.get("c")?.imi[0]).toBeNull();
    for (const bs of [["quiebre"], ["bajo"], ["sano"], ["exceso"], ["quiebre", "bajo", "sano", "exceso"]] as BandaImi[][]) expect(de(bs)).not.toContain("c");
    expect(de([])).toContain("c");
  });

  it("una línea que no está en el cálculo cuenta como «—»", () => {
    const api = apiPantalla();
    const calc = new Map(calcularLineas(api, true));
    calc.delete("a");
    expect(ids(filtrarPorBanda(api.lineas, calc, api.parametros, ["quiebre"]))).toEqual(["f"]);
    expect(conteoBandasGrilla(api.lineas, calc, api.parametros).sin_imi).toBe(2);
  });

  it("R2: la banda sale de `imi[0]`, no del mes del selector (`?mes=`)", () => {
    const api = apiPantalla();
    const calc = calcularLineas(api, defecto(api));
    const p = api.parametros;
    const f = leerFiltrosCobertura(get("banda=exceso&mes=2027-02"));
    const iMes = indiceMes(api.meses, f.mes);
    expect(iMes).toBe(2);
    // En feb-27 el exceso sería otro (Shorts sube a 10): el filtro no lo sigue y se queda con el de dic-26.
    const enFeb = api.lineas.filter((l) => bandaDe(calc.get(l.lamina_id)?.imi[iMes] ?? null, p) === "exceso").map((l) => l.lamina_id);
    const filtradas = ids(filtrarPorBanda(api.lineas, calc, p, f.bandas));
    expect(filtradas).toEqual(["b", "e"]);
    expect(filtradas).toEqual(ids(filtrarPorBanda(api.lineas, calc, p, leerFiltrosCobertura(get("banda=exceso")).bandas)));
    expect(enFeb).toEqual(["d", "b", "e"]);
  });

  it("R5: sigue al interruptor de la grilla: una línea que pasa de Quiebre a Sano al sumar las compras sin OC sale de «Quiebre»", () => {
    // Polos con 1 500 u sin OC en dic-26: apagado cierra con 900 (1.8, quiebre); encendido con 2 400 (4.8, sano).
    const api = apiPantalla({
      linea: (l) => (l.lamina_id === "a" ? { ...l, llegadas: { ...l.llegadas, posibles: l.llegadas.posibles.map((x, i) => (i === 0 ? x + 1500 : x)) } } : l),
    });
    const apagado = calcularLineas(api, false);
    const encendido = calcularLineas(api, true);
    expect(bandaDe(apagado.get("a")?.imi[0] ?? null, api.parametros)).toBe("quiebre");
    expect(bandaDe(encendido.get("a")?.imi[0] ?? null, api.parametros)).toBe("sano");
    expect(ids(filtrarPorBanda(api.lineas, apagado, api.parametros, ["quiebre"]))).toEqual(["a", "f"]);
    expect(ids(filtrarPorBanda(api.lineas, encendido, api.parametros, ["quiebre"]))).toEqual(["f"]);
    expect(ids(filtrarPorBanda(api.lineas, encendido, api.parametros, ["sano"]))).toEqual(["a", "d"]);
  });

  it("va después de género, mundo y búsqueda y se combina con «y»", () => {
    const api = apiPantalla();
    const calc = calcularLineas(api, defecto(api));
    const hombre = filtrarLineas(api.lineas, { ...FILTROS_COBERTURA_VACIOS, genero: "hombre" });
    expect(ids(filtrarPorBanda(hombre, calc, api.parametros, ["quiebre", "exceso"]))).toEqual(["a", "b"]);
    const polo = filtrarLineas(api.lineas, { ...FILTROS_COBERTURA_VACIOS, q: "polo" });
    expect(ids(filtrarPorBanda(polo, calc, api.parametros, ["exceso"]))).toEqual([]);
  });
});

describe("`conteoBandasGrilla` (§4.2, la cifra de cada casilla)", () => {
  it("cuenta por banda sobre `imi[0]`, con las «—» aparte", () => {
    const api = apiPantalla();
    const calc = calcularLineas(api, defecto(api));
    expect(conteoBandasGrilla(api.lineas, calc, api.parametros)).toEqual({ quiebre: 2, bajo: 0, sano: 1, exceso: 2, sin_imi: 1 });
    const b = apiBordes();
    expect(conteoBandasGrilla(b.lineas, calcularLineas(b, true), b.parametros)).toEqual({ quiebre: 3, bajo: 1, sano: 2, exceso: 3, sin_imi: 1 });
    expect(conteoBandasGrilla([], calc, api.parametros)).toEqual({ quiebre: 0, bajo: 0, sano: 0, exceso: 0, sin_imi: 0 });
  });

  it("coincide con el indicador del mismo conjunto en `meses[0]`", () => {
    const api = apiBordes();
    const calc = calcularLineas(api, true);
    const t = indicador([...calc.values()], 0, api.parametros).total;
    const c = conteoBandasGrilla(api.lineas, calc, api.parametros);
    expect({ quiebre: c.quiebre, bajo: c.bajo, sano: c.sano, exceso: c.exceso }).toEqual(t.conteo);
    expect(c.sin_imi).toBe(t.sin_imi);
  });
});

describe("plegado con banda (§4.3, R8)", () => {
  const api = apiPantalla();
  const a = linea(api, "a");
  const muchas = Array.from({ length: LINEAS_PARA_ABRIR + 1 }, (_, i) => ({ ...a, lamina_id: `a${i}`, titulo: `Polos ${i}` }));
  const calc = calcularLineas({ ...api, lineas: muchas }, true);

  it(`con banda marcada, todos los subtotales abren aunque haya más de ${LINEAS_PARA_ABRIR} líneas`, () => {
    const visibles = filtrarPorBanda(muchas, calc, api.parametros, ["quiebre"]);
    expect(visibles).toHaveLength(LINEAS_PARA_ABRIR + 1);
    const filas = filasGrilla(visibles, calc, api.meses.length, { genero: null, incluirPosibles: true, abrirPorDefecto: true });
    expect(filas.find((f) => f.nivel === "subtotal")?.abierto).toBe(true);
    expect(filas.filter((f) => f.nivel === "linea")).toHaveLength(LINEAS_PARA_ABRIR + 1);
  });

  it("lo plegado a mano sigue mandando", () => {
    const filas = filasGrilla(muchas, calc, api.meses.length, { genero: null, incluirPosibles: true, abrirPorDefecto: true, abierto: (_, d) => !d });
    expect(filas.find((f) => f.nivel === "subtotal")?.abierto).toBe(false);
    expect(filas.filter((f) => f.nivel === "linea")).toHaveLength(0);
    const conDefecto: boolean[] = [];
    filasGrilla(muchas, calc, api.meses.length, { genero: null, incluirPosibles: true, abrirPorDefecto: true, abierto: (_, d) => (conDefecto.push(d), d) });
    expect(conDefecto).toEqual([true]);
  });

  it(`sin banda, la regla de ${LINEAS_PARA_ABRIR} no cambia`, () => {
    expect(filasGrilla(muchas, calc, api.meses.length, { genero: null, incluirPosibles: true }).find((f) => f.nivel === "subtotal")?.abierto).toBe(false);
    const pocas = filasGrilla(api.lineas, calcularLineas(api, true), api.meses.length, { genero: null, incluirPosibles: true });
    expect(pocas.filter((f) => f.nivel === "subtotal").every((f) => f.abierto)).toBe(true);
  });
});

describe("«Ver cobertura» (§4.5)", () => {
  it("cambios por rol: banda=quiebre,exceso, sin género, mundo ni búsqueda; gerente `mio=0`; comprador, admin y planner sin `mio`", () => {
    const base = { genero: null, mundo: null, q: null, banda: "quiebre,exceso" };
    expect(cambiosVerCobertura("admin")).toEqual({ ...base, mio: null });
    expect(cambiosVerCobertura("planner")).toEqual({ ...base, mio: null });
    expect(cambiosVerCobertura("comprador")).toEqual({ ...base, mio: null });
    expect(cambiosVerCobertura("gerente_compras")).toEqual({ ...base, mio: "0" });
  });

  it("sobre una URL con todo: borra género, mundo, búsqueda y el `mio` que no corresponde; conserva `mes` y `cruce`", () => {
    const mun = "00000000-0000-4000-8000-000000000801";
    const actual = `mes=2027-02&genero=hombre&mundo=${mun}&q=polo&cruce=genero&mio=1&banda=sano`;
    const q = (rol: Rol) => new URLSearchParams(consultaCon(actual, cambiosVerCobertura(rol)));
    for (const rol of ["admin", "planner", "comprador", "gerente_compras"] as Rol[]) {
      const p = q(rol);
      expect(p.get("banda")).toBe("quiebre,exceso");
      expect(p.get("genero")).toBeNull();
      expect(p.get("mundo")).toBeNull();
      expect(p.get("q")).toBeNull();
      expect(p.get("mes")).toBe("2027-02");
      expect(p.get("cruce")).toBe("genero");
      expect(p.get("mio")).toBe(rol === "gerente_compras" ? "0" : null);
    }
    expect(consultaCon(actual, cambiosVerCobertura("admin"))).toBe("mes=2027-02&cruce=genero&banda=quiebre%2Cexceso");
  });

  it("`enlaceVerCobertura`: la URL de Inicio con el ancla al final", () => {
    expect(enlaceVerCobertura("admin")).toBe("/?banda=quiebre%2Cexceso#cobertura-por-linea");
    expect(enlaceVerCobertura("planner")).toBe("/?banda=quiebre%2Cexceso#cobertura-por-linea");
    expect(enlaceVerCobertura("comprador")).toBe("/?banda=quiebre%2Cexceso#cobertura-por-linea");
    expect(enlaceVerCobertura("gerente_compras")).toBe("/?banda=quiebre%2Cexceso&mio=0#cobertura-por-linea");
    expect(BANDAS_DESCUADRE).toEqual(["quiebre", "exceso"]);
  });
});

describe("R1 · coherencia con el saludo", () => {
  /** Lo que se ve tras «Ver cobertura» partiendo de una URL con la elección contraria («Todas» el comprador, «Mis GM» el gerente). */
  const trasVerCobertura = (api: CoberturaApi, rol: Rol, desde: string) => {
    const f = leerFiltrosCobertura(get(consultaCon(desde, cambiosVerCobertura(rol))));
    const { alcance } = alcanceCobertura(rol, api.mis_gm, f.mio);
    const calc = calcularLineas(api, defecto(api));
    const visibles = filtrarPorBanda(filtrarLineas(lineasDelAlcance(api.lineas, alcance), f), calc, api.parametros, f.bandas);
    return { alcance, visibles, calc };
  };

  const casos: { rol: Rol; api: CoberturaApi; desde: string; alcance: "mias" | "todas"; n: number }[] = [
    { rol: "admin", api: apiBordes(), desde: "genero=mujer&q=x", alcance: "todas", n: 6 },
    { rol: "planner", api: apiBordes(), desde: "", alcance: "todas", n: 6 },
    { rol: "gerente_compras", api: apiBordes({ mias: ["a", "d"] }), desde: "mio=1", alcance: "todas", n: 6 },
    { rol: "comprador", api: apiBordes({ mias: ["a", "b", "c", "d", "borde-801"] }), desde: "mio=0&genero=mujer", alcance: "mias", n: 3 },
  ];

  for (const c of casos) {
    it(`${c.rol}: lo visible es exactamente lo que cuenta en N + M del saludo`, () => {
      const r = resumenDescuadre(c.api, c.rol);
      expect(r).not.toBeNull();
      const { alcance, visibles, calc } = trasVerCobertura(c.api, c.rol, c.desde);
      expect(alcance).toBe(c.alcance);
      expect(visibles).toHaveLength(r!.quiebre + r!.exceso);
      expect(visibles).toHaveLength(c.n);
      const delSaludo = lineasDeDescuadre(c.rol, c.api.lineas)
        .filter((l) => {
          const b = bandaDe(calc.get(l.lamina_id)?.imi[0] ?? null, c.api.parametros);
          return b === "quiebre" || b === "exceso";
        })
        .map((l) => l.lamina_id);
      expect(new Set(ids(visibles))).toEqual(new Set(delSaludo));
    });
  }
});

describe("R7 · el Excel no depende de la banda", () => {
  it("`hojasCobertura` solo recibe el interruptor y el mes (su firma no cambia) y la pantalla no le pasa filtros", () => {
    expectTypeOf<keyof Parameters<typeof hojasCobertura>[1]>().toEqualTypeOf<"incluirPosibles" | "mes">();
    const fuente = readFileSync(path.join(RAIZ, "src/components/inicio/cobertura.tsx"), "utf8");
    expect(fuente).toMatch(/descargarLibro\(hojasCobertura\(api, \{ incluirPosibles, mes: iMes \}\)/);
  });
});
