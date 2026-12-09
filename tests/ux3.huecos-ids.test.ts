import { describe, expect, it } from "vitest";
import { SIN_NOMBRE, armarHuecosApi, calcularFlujo, type NombresFlujo } from "@/lib/flujo/modelo";
import { VERSION_METODO_MIN_M8 } from "@/lib/proyeccion/tipos-api";
import { AGR_M8, EQ, NODO_M8 } from "./compras.fixture";
import { GEN, LIN, MUN } from "./intercompany.fixture";
import { DEMANDA_CASO1, cerradaDeFila, entrada } from "./flujo.soporte";
import { flujoEjemplo, huecosDesdeFlujo } from "./flujo.fixture";

/**
 * UX 3 · R-15 (último punto) y §3.4.2, decisión 410: el catálogo de `GET /api/flujo/huecos` suma `ids.generos`, `ids.mundos` e
 * `ids.lineas`, paralelos a sus nombres (mismo largo, el id de cada índice es el del nombre) y con `null` donde el nombre es `"—"` (un
 * nodo sin nombre, que no tiene id). Se prueba sobre el serializador de producción (`armarHuecosApi`).
 */

const DENIM = { gml: NODO_M8.urbano, agr: AGR_M8.reconocido };
const CAMISA = { gml: NODO_M8.camisa, eq: EQ.larga, agr: AGR_M8.reconocido };
const POLO = { gml: NODO_M8.polo, agr: AGR_M8.premium };

/** Nombres con DENIM y CAMISA; POLO a propósito NO está (su tarjeta sale con «—» y sin ids). */
const NOMBRES: NombresFlujo = {
  nodos: {
    [NODO_M8.urbano]: { genero_id: GEN.hombre, mundo_id: MUN.urbano, linea_id: LIN.denim, genero: "HOMBRE", mundo: "URBANO", linea: "DENIM", equivalencia: null, nivel: "GML" },
    [EQ.larga]: { genero_id: GEN.hombre, mundo_id: MUN.formal, linea_id: LIN.camisa, genero: "HOMBRE", mundo: "FORMAL", linea: "CAMISA", equivalencia: "MANGA LARGA", nivel: "GMLE" },
  },
  agrupaciones: { [AGR_M8.reconocido]: "RECONOCIDO", [AGR_M8.premium]: "PREMIUM" },
  responsables: {},
  marcas: {},
};

const filas = () =>
  calcularFlujo(
    entrada({
      cerrada: {
        filas: [
          ...cerradaDeFila({ ...DENIM, demanda: DEMANDA_CASO1 }),
          ...cerradaDeFila({ ...CAMISA, demanda: DEMANDA_CASO1.map(() => 300) }),
          ...cerradaDeFila({ ...POLO, demanda: DEMANDA_CASO1.map(() => 100) }),
        ],
        version_metodo: VERSION_METODO_MIN_M8,
        huella_flujo: "h",
        periodo_referencia: { desde: "2025-10", hasta: "2026-09" },
      },
    })
  ).filas;

describe("R-15 · ids del catálogo de Huecos", () => {
  const { catalogo, tarjetas } = armarHuecosApi(filas(), NOMBRES, 6);

  it("los tres arreglos de ids tienen el mismo largo que sus nombres", () => {
    expect(tarjetas).toHaveLength(3);
    expect(catalogo.ids.generos).toHaveLength(catalogo.generos.length);
    expect(catalogo.ids.mundos).toHaveLength(catalogo.mundos.length);
    expect(catalogo.ids.lineas).toHaveLength(catalogo.lineas.length);
  });

  it("el id de cada índice es el del nombre, y un nombre repetido (HOMBRE) aparece una sola vez con su id", () => {
    const par = (nombres: string[], ids: (string | null)[]) => Object.fromEntries(nombres.map((n, i) => [n, ids[i]]));
    expect(par(catalogo.generos, catalogo.ids.generos)).toEqual({ HOMBRE: GEN.hombre, [SIN_NOMBRE]: null });
    expect(par(catalogo.mundos, catalogo.ids.mundos)).toEqual({ URBANO: MUN.urbano, FORMAL: MUN.formal, [SIN_NOMBRE]: null });
    expect(par(catalogo.lineas, catalogo.ids.lineas)).toEqual({ DENIM: LIN.denim, CAMISA: LIN.camisa, [SIN_NOMBRE]: null });
    expect(catalogo.generos.filter((g) => g === "HOMBRE")).toHaveLength(1);
  });

  it("`null` exactamente donde el nombre es «—» (el nodo de POLO no está en los nombres)", () => {
    for (const [nombres, ids] of [
      [catalogo.generos, catalogo.ids.generos],
      [catalogo.mundos, catalogo.ids.mundos],
      [catalogo.lineas, catalogo.ids.lineas],
    ] as const) {
      nombres.forEach((n, i) => expect(ids[i] === null, n).toBe(n === SIN_NOMBRE));
    }
    const polo = tarjetas.find((t) => catalogo.nodos[t.nodo].gml_id === NODO_M8.polo);
    expect(polo).toBeDefined();
    const nodo = catalogo.nodos[polo!.nodo];
    expect([catalogo.ids.generos[nodo.genero], catalogo.ids.mundos[nodo.mundo], catalogo.ids.lineas[nodo.linea]]).toEqual([null, null, null]);
  });

  it("cada tarjeta resuelve su género, mundo y línea a los ids de su nodo", () => {
    for (const t of tarjetas) {
      const nodo = catalogo.nodos[t.nodo];
      const fuente = NOMBRES.nodos[nodo.equivalencia_id ?? nodo.gml_id] ?? NOMBRES.nodos[nodo.gml_id];
      expect(catalogo.ids.generos[nodo.genero]).toBe(fuente?.genero_id ?? null);
      expect(catalogo.ids.mundos[nodo.mundo]).toBe(fuente?.mundo_id ?? null);
      expect(catalogo.ids.lineas[nodo.linea]).toBe(fuente?.linea_id ?? null);
    }
  });

  it("un nodo sin `linea_id` deja la línea en null hasta que otro nodo con el mismo nombre trae el id", () => {
    const sinLinea: NombresFlujo = {
      ...NOMBRES,
      nodos: { ...NOMBRES.nodos, [NODO_M8.urbano]: { ...NOMBRES.nodos[NODO_M8.urbano], linea_id: undefined } },
    };
    const solo = armarHuecosApi(filas(), sinLinea, 6).catalogo;
    expect(solo.ids.lineas[solo.lineas.indexOf("DENIM")]).toBeNull();
    expect(solo.ids.lineas[solo.lineas.indexOf("CAMISA")]).toBe(LIN.camisa);
  });

  it("el fixture de pantallas (escrito aparte) arma los mismos ids paralelos", () => {
    const h = huecosDesdeFlujo(flujoEjemplo());
    expect(h.catalogo.ids.generos).toHaveLength(h.catalogo.generos.length);
    expect(h.catalogo.ids.lineas).toHaveLength(h.catalogo.lineas.length);
    expect(h.catalogo.ids.generos.every((id) => typeof id === "string")).toBe(true);
  });
});
