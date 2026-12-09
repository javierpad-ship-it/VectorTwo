import { describe, expect, it } from "vitest";
import { SIN_NOMBRE, armarHuecosApi, calcularFlujo, type NombresFlujo } from "@/lib/flujo/modelo";
import { VERSION_METODO_MIN_M8 } from "@/lib/proyeccion/tipos-api";
import { AGR_M8, EQ, NODO_M8 } from "./compras.fixture";
import { GEN, LIN, MUN } from "./intercompany.fixture";
import { DEMANDA_CASO1, cerradaDeFila, entrada } from "./flujo.soporte";
import { flujoEjemplo, huecosDesdeFlujo, ID_CATALOGO } from "./flujo.fixture";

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

  it("el fixture de pantallas (escrito aparte) arma los mismos ids paralelos: mismo largo y sin nulos (todos sus nodos tienen nombre)", () => {
    const h = huecosDesdeFlujo(flujoEjemplo());
    for (const [nombres, ids] of [
      [h.catalogo.generos, h.catalogo.ids.generos],
      [h.catalogo.mundos, h.catalogo.ids.mundos],
      [h.catalogo.lineas, h.catalogo.ids.lineas],
    ] as const) {
      expect(ids).toHaveLength(nombres.length);
      expect(ids.every((id) => typeof id === "string")).toBe(true);
    }
  });

  it("el fixture de pantallas: cada nombre tiene UN id, el de sus nodos, y nombres distintos tienen ids distintos (nombre ↔ id)", () => {
    const flujo = flujoEjemplo();
    const h = huecosDesdeFlujo(flujo);
    const nodos = Object.values(flujo.catalogo.nodos);
    for (const [campo, campoId, nombres, ids] of [
      ["genero", "genero_id", h.catalogo.generos, h.catalogo.ids.generos],
      ["mundo", "mundo_id", h.catalogo.mundos, h.catalogo.ids.mundos],
      ["linea", "linea_id", h.catalogo.lineas, h.catalogo.ids.lineas],
    ] as const) {
      // Biyección en el catálogo de Huecos: sin ids repetidos entre nombres distintos.
      expect(new Set(ids).size, campo).toBe(nombres.length);
      // Y en el catálogo del flujo del que sale: todos los nodos con ese nombre llevan ese id, y ese id no lo lleva otro nombre.
      const idPorNombre = new Map<string, string | undefined>();
      const nombrePorId = new Map<string | undefined, string>();
      for (const n of nodos) {
        const nombre = n[campo];
        const id = n[campoId];
        expect(id, `${campo} ${nombre} sin id`).toBeTruthy();
        if (idPorNombre.has(nombre)) expect(id, `${campo} ${nombre}`).toBe(idPorNombre.get(nombre));
        else idPorNombre.set(nombre, id);
        if (nombrePorId.has(id)) expect(nombre, `${campo} ${id}`).toBe(nombrePorId.get(id));
        else nombrePorId.set(id, nombre);
      }
      nombres.forEach((nombre, i) => expect(ids[i], `${campo} ${nombre}`).toBe(idPorNombre.get(nombre)));
    }
    // Los casos que estaban cruzados: URBANO y FORMAL, y MUJER y NIÑO, cada uno con el suyo.
    const id = (nombres: string[], ids: (string | null)[], nombre: string) => ids[nombres.indexOf(nombre)];
    expect(id(h.catalogo.mundos, h.catalogo.ids.mundos, "URBANO")).toBe(ID_CATALOGO.mundos.URBANO);
    expect(id(h.catalogo.mundos, h.catalogo.ids.mundos, "FORMAL")).toBe(ID_CATALOGO.mundos.FORMAL);
    expect(ID_CATALOGO.mundos.URBANO).not.toBe(ID_CATALOGO.mundos.FORMAL);
    expect(id(h.catalogo.generos, h.catalogo.ids.generos, "MUJER")).toBe(ID_CATALOGO.generos.MUJER);
    expect(id(h.catalogo.generos, h.catalogo.ids.generos, "NIÑO")).toBe(ID_CATALOGO.generos.NIÑO);
    expect(id(h.catalogo.lineas, h.catalogo.ids.lineas, "DENIM")).toBe(ID_CATALOGO.lineas.DENIM);
    expect(id(h.catalogo.lineas, h.catalogo.ids.lineas, "CAMISA")).toBe(ID_CATALOGO.lineas.CAMISA);
  });

  it("el fixture de pantallas: `mis_combinaciones` es HOMBRE · URBANO, la de «Comprador Uno» (DENIM)", () => {
    const flujo = flujoEjemplo();
    const h = huecosDesdeFlujo(flujo);
    expect(flujo.mis_combinaciones).toEqual([{ genero_id: ID_CATALOGO.generos.HOMBRE, mundo_id: ID_CATALOGO.mundos.URBANO }]);
    expect(h.mis_combinaciones).toEqual(flujo.mis_combinaciones);
    const [mia] = h.mis_combinaciones;
    const gi = h.catalogo.ids.generos.indexOf(mia.genero_id);
    const mi = h.catalogo.ids.mundos.indexOf(mia.mundo_id);
    expect([h.catalogo.generos[gi], h.catalogo.mundos[mi]]).toEqual(["HOMBRE", "URBANO"]);
    expect(h.catalogo.responsables[`${gi}|${mi}`]?.nombre).toBe("Comprador Uno");
    // La fila de DENIM (la primera del ejemplo) es de esa combinación.
    const denim = flujo.catalogo.nodos[flujo.filas[0].gml_id];
    expect([denim.linea, denim.genero_id, denim.mundo_id]).toEqual(["DENIM", mia.genero_id, mia.mundo_id]);
  });
});
