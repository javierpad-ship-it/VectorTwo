import { describe, expect, it } from "vitest";
import {
  agrupacionEfectivaId,
  conAgrupacionDeMarca,
  conservarAgrupacionesPorMarca,
  marcasSinAgrupacion,
  nombresAgrupacionPorMarca,
  peticionMarcasNuevas,
  repartoPorAgrupacion,
  SIN_AGRUPACIONES_POR_MARCA,
  textoFaltanAgrupacion,
} from "../src/app/(app)/planificacion/venta-stock/marcas-nuevas-vista";

// Marcas y agrupaciones ficticias.
const MARCAS = [
  { nombre: "ZORRO AZUL", comodin: false },
  { nombre: "PATO LOCO", comodin: false },
  { nombre: "VARIOS", comodin: true },
  { nombre: "LUNA FINA", comodin: false },
];
const AGRUPACIONES = [
  { id: "a-alta", nombre: "ALTA GAMA" },
  { id: "a-mid", nombre: "MID VALUE" },
  { id: "a-baja", nombre: "BAJO PRECIO" },
];

describe("agrupación efectiva por marca", () => {
  it("la propia gana a la general; sin ninguna, vacía", () => {
    const porMarca = new Map([["ZORRO AZUL", "a-alta"]]);
    expect(agrupacionEfectivaId("ZORRO AZUL", "a-baja", porMarca)).toBe("a-alta");
    expect(agrupacionEfectivaId("PATO LOCO", "a-baja", porMarca)).toBe("a-baja");
    expect(agrupacionEfectivaId("PATO LOCO", "", porMarca)).toBe("");
  });

  it("faltan las no comodín sin propia ni general, en orden del informe", () => {
    const porMarca = new Map([["PATO LOCO", "a-alta"]]);
    expect(marcasSinAgrupacion(MARCAS, "", porMarca)).toEqual(["ZORRO AZUL", "LUNA FINA"]);
    expect(marcasSinAgrupacion(MARCAS, "a-baja", porMarca)).toEqual([]);
  });

  it("no exige la general si todas las no comodín tienen propia", () => {
    const porMarca = new Map([
      ["ZORRO AZUL", "a-alta"],
      ["PATO LOCO", "a-baja"],
      ["LUNA FINA", "a-mid"],
    ]);
    expect(marcasSinAgrupacion(MARCAS, "", porMarca)).toEqual([]);
  });

  it("solo comodines: no falta nada", () => {
    expect(marcasSinAgrupacion([{ nombre: "OTROS", comodin: true }], "", SIN_AGRUPACIONES_POR_MARCA)).toEqual([]);
  });
});

describe("textoFaltanAgrupacion", () => {
  it("null si no falta ninguna", () => {
    expect(textoFaltanAgrupacion([])).toBeNull();
  });

  it("singular y plural con los nombres", () => {
    expect(textoFaltanAgrupacion(["ZORRO AZUL"])).toBe(
      "Falta la agrupación de 1 marca nueva (ZORRO AZUL): elígela en su fila o elige una agrupación por defecto para poder cargar."
    );
    expect(textoFaltanAgrupacion(["ZORRO AZUL", "LUNA FINA"])).toContain("de 2 marcas nuevas (ZORRO AZUL, LUNA FINA)");
  });

  it("resume a partir de la sexta", () => {
    const texto = textoFaltanAgrupacion(["M1", "M2", "M3", "M4", "M5", "M6", "M7"]);
    expect(texto).toContain("de 7 marcas nuevas (M1, M2, M3, M4, M5 y 2 más)");
  });
});

describe("peticionMarcasNuevas", () => {
  it("manda todas en nombres, la general si hay y por_marca solo con las propias no comodín", () => {
    const porMarca = new Map([
      ["ZORRO AZUL", "a-alta"],
      ["VARIOS", "a-baja"], // un comodín nunca viaja en por_marca
    ]);
    expect(peticionMarcasNuevas(MARCAS, "a-baja", porMarca)).toEqual({
      nombres: ["ZORRO AZUL", "PATO LOCO", "VARIOS", "LUNA FINA"],
      agrupacion_marca_id: "a-baja",
      por_marca: [{ nombre: "ZORRO AZUL", agrupacion_marca_id: "a-alta" }],
    });
  });

  it("sin general no manda agrupacion_marca_id (nunca cadena vacía); sin propias no manda por_marca", () => {
    const sinGeneral = peticionMarcasNuevas(MARCAS, "", new Map([["LUNA FINA", "a-mid"]]));
    expect(sinGeneral).not.toHaveProperty("agrupacion_marca_id");
    expect(sinGeneral.por_marca).toEqual([{ nombre: "LUNA FINA", agrupacion_marca_id: "a-mid" }]);
    expect(peticionMarcasNuevas(MARCAS, "a-alta", SIN_AGRUPACIONES_POR_MARCA)).toEqual({
      nombres: ["ZORRO AZUL", "PATO LOCO", "VARIOS", "LUNA FINA"],
      agrupacion_marca_id: "a-alta",
    });
  });
});

describe("nombres para la descarga y reparto", () => {
  const porMarca = new Map([
    ["ZORRO AZUL", "a-alta"],
    ["LUNA FINA", "a-desaparecida"],
    ["VARIOS", "a-alta"],
  ]);

  it("nombre de marca → nombre de su agrupación propia, sin comodines ni ids desconocidos", () => {
    expect([...nombresAgrupacionPorMarca(MARCAS, porMarca, AGRUPACIONES)]).toEqual([["ZORRO AZUL", "ALTA GAMA"]]);
  });

  it("cuenta cuántas quedan en cada agrupación (comodines en MID VALUE)", () => {
    expect(repartoPorAgrupacion(MARCAS, "a-baja", new Map([["ZORRO AZUL", "a-alta"]]), AGRUPACIONES)).toEqual([
      { agrupacion: "BAJO PRECIO", marcas: 2 },
      { agrupacion: "ALTA GAMA", marcas: 1 },
      { agrupacion: "MID VALUE", marcas: 1 },
    ]);
  });

  it("las marcas sin agrupación no cuentan en el reparto", () => {
    expect(repartoPorAgrupacion(MARCAS, "", SIN_AGRUPACIONES_POR_MARCA, AGRUPACIONES)).toEqual([{ agrupacion: "MID VALUE", marcas: 1 }]);
  });
});

describe("cambios del mapa", () => {
  it("elegir y volver a «Por defecto» no muta el mapa anterior", () => {
    const antes = new Map([["PATO LOCO", "a-alta"]]);
    const con = conAgrupacionDeMarca(antes, "ZORRO AZUL", "a-baja");
    expect([...con]).toEqual([
      ["PATO LOCO", "a-alta"],
      ["ZORRO AZUL", "a-baja"],
    ]);
    expect(antes.size).toBe(1);
    expect([...conAgrupacionDeMarca(con, "PATO LOCO", "")]).toEqual([["ZORRO AZUL", "a-baja"]]);
  });

  it("al recalcular conserva lo elegido de las marcas que siguen y poda el resto", () => {
    const porMarca = new Map([
      ["ZORRO AZUL", "a-alta"],
      ["PATO LOCO", "a-baja"],
    ]);
    // Mismo informe: devuelve el mismo mapa (sin repintar).
    expect(conservarAgrupacionesPorMarca(porMarca, MARCAS, AGRUPACIONES)).toBe(porMarca);
    // PATO LOCO ya no es nueva y ALTA GAMA dejó de estar disponible.
    const otras = [{ nombre: "PATO LOCO", comodin: false }];
    expect([...conservarAgrupacionesPorMarca(porMarca, otras, AGRUPACIONES)]).toEqual([["PATO LOCO", "a-baja"]]);
    expect([...conservarAgrupacionesPorMarca(porMarca, MARCAS, [AGRUPACIONES[2]])]).toEqual([["PATO LOCO", "a-baja"]]);
  });
});
