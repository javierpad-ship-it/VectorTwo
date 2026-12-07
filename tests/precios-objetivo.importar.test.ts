import { describe, expect, it } from "vitest";
import { huellaDeCambios, normalizarClave, planificarImportacion, textoFilas, type ContextoImportacion } from "@/lib/precios-objetivo/importar";
import type { FilaImportacionPrecios } from "@/lib/precios-objetivo/esquemas";
import type { FilaPrecioDb } from "@/lib/precios-objetivo/reglas";

/** I5 / R10 / R11 · el planificador de la importación (puro). GML y agrupaciones sintéticos. */

const G = { hombre: "g-h", mujer: "g-m" };
const M = { urbano: "m-u", casual: "m-c" };
const L = { denim: "l-d", blusas: "l-b", polos: "l-p" };
const N = { denim: "n-d", blusas: "n-b", polos: "n-p" };
const A = { ultra: "a-ul", reconocido: "a-re", mid: "a-mv" };

const ctxBase = (definiciones: FilaPrecioDb[] = []): ContextoImportacion => ({
  generos: [
    { id: G.hombre, codigo: "H", nombre: "HOMBRE", activo: true },
    { id: G.mujer, codigo: "M", nombre: "MUJER", activo: true },
  ],
  mundos: [
    { id: M.urbano, codigo: "URB", nombre: "URBANO", activo: true },
    { id: M.casual, codigo: "CAS", nombre: "CASUAL", activo: true },
  ],
  lineas: [
    { id: L.denim, codigo: "DEN", nombre: "DENIM", activo: true },
    { id: L.blusas, codigo: "BLU", nombre: "BLUSAS", activo: true },
    { id: L.polos, codigo: "POL", nombre: "POLOS", activo: false },
  ],
  nodos: [
    { id: N.denim, genero_id: G.hombre, mundo_id: M.urbano, linea_id: L.denim, activo: true },
    { id: N.blusas, genero_id: G.mujer, mundo_id: M.casual, linea_id: L.blusas, activo: true },
    { id: N.polos, genero_id: G.hombre, mundo_id: M.urbano, linea_id: L.polos, activo: true },
  ],
  agrupaciones: [
    { id: A.ultra, codigo: "ULTRA_LOW", nombre: "ULTRA LOW", activo: true },
    { id: A.reconocido, codigo: "RECONOCIDO", nombre: "RECONOCIDO", activo: true },
    { id: A.mid, codigo: "MID_VALUE", nombre: "MID VALUE", activo: false },
  ],
  definiciones,
});

const def = (gml: string, agr: string, o: Partial<FilaPrecioDb> = {}): FilaPrecioDb => ({
  id: `p-${gml}-${agr}`,
  genero_mundo_linea_id: gml,
  agrupacion_marca_id: agr,
  pvp_maximo: 99.9,
  pvp_minimo: 49.9,
  marcaje: 2.5,
  nota: null,
  revision: 3,
  activo: true,
  updated_by_id: null,
  updated_by_nombre: null,
  created_at: "",
  updated_at: "",
  ...o,
});

const fila = (o: Partial<FilaImportacionPrecios> = {}): FilaImportacionPrecios => ({
  genero: "HOMBRE",
  mundo: "URBANO",
  linea: "DENIM",
  agrupacion_marca: "RECONOCIDO",
  pvp_maximo: "99.90",
  pvp_minimo: "49.90",
  marcaje: "2.5",
  nota: "",
  ...o,
});

describe("normalización y textos", () => {
  it("nombre o código, sin mayúsculas ni tildes ni espacios de más", () => {
    expect(normalizarClave("  Niñas  urbanas ")).toBe("NINAS URBANAS");
    expect(normalizarClave("Agrupación")).toBe("AGRUPACION");
  });
  it("textoFilas", () => {
    expect(textoFilas([40, 12])).toBe("filas 12 y 40");
    expect(textoFilas([7, 3, 12])).toBe("filas 3, 7 y 12");
  });
});

describe("I5 · orden de clasificación de cada fila", () => {
  it("1 · tres valores vacíos = sin_valores (aunque el GML no exista o traiga nota): no es error ni se resuelve", () => {
    const p = planificarImportacion([fila({ linea: "NO EXISTE", pvp_maximo: " ", pvp_minimo: "", marcaje: "", nota: "x" })], ctxBase());
    expect(p.filas).toEqual([{ fila_archivo: 1, clave: null, accion: "sin_valores", avisos: [] }]);
    expect(p.resumen).toEqual({ crear: 0, editar: 0, reactivar: 0, sin_cambios: 0, sin_valores: 1, errores: 0 });
  });

  it("2 · el formato va antes que la resolución: una fila incompleta de un GML inexistente es fila_incompleta", () => {
    const p = planificarImportacion([fila({ linea: "DENIMS", marcaje: "" })], ctxBase());
    expect(p.filas[0]).toMatchObject({ accion: "error", motivo: "fila_incompleta", mensaje: "Faltan valores: llena PVP máximo, PVP mínimo y marcaje, o deja los tres vacíos." });
  });

  it("2 · errores de formato en su orden: inválido, mínimo > máximo, marcaje, PVP, nota", () => {
    const casos: [Partial<FilaImportacionPrecios>, string][] = [
      [{ pvp_maximo: "abc" }, "numero_invalido"],
      [{ pvp_minimo: "-5" }, "numero_invalido"],
      [{ marcaje: "1,2,3" }, "numero_invalido"],
      [{ pvp_minimo: "120", marcaje: "30" }, "minimo_mayor_que_maximo"],
      [{ marcaje: "25", pvp_maximo: "0", pvp_minimo: "0" }, "marcaje_fuera_de_rango"],
      [{ marcaje: "0.0004" }, "marcaje_fuera_de_rango"],
      [{ pvp_maximo: "100000", pvp_minimo: "100000" }, "pvp_fuera_de_rango"],
      [{ pvp_maximo: "0.004", pvp_minimo: "0" }, "pvp_fuera_de_rango"],
      [{ nota: "x".repeat(201) }, "nota_larga"],
    ];
    const p = planificarImportacion(
      casos.map(([o]) => fila(o)),
      ctxBase()
    );
    expect(p.filas.map((f) => f.motivo)).toEqual(casos.map(([, m]) => m));
    expect(p.filas[0].mensaje).toBe("«abc» no es un número válido en PVP máximo.");
    expect(p.resumen.errores).toBe(casos.length);
  });

  it("3 · gml_desconocido y agrupacion_desconocida solo si no existen; inactivos se encuentran (también por código)", () => {
    const p = planificarImportacion(
      [fila({ linea: "DENIMS" }), fila({ agrupacion_marca: "LUJO" }), fila({ linea: "pol" }), fila({ agrupacion_marca: "mid value" }), fila({ genero: "" })],
      ctxBase()
    );
    expect(p.filas.map((f) => [f.motivo, f.mensaje])).toEqual([
      ["gml_desconocido", "No existe el GML HOMBRE · URBANO · DENIMS."],
      ["agrupacion_desconocida", "No existe la agrupación de marca LUJO."],
      ["gml_no_vigente", "El GML no está vigente y la fila trae cambios."],
      ["agrupacion_inactiva", "La agrupación de marca está inactiva y la fila trae cambios."],
      ["gml_desconocido", "Falta GENERO, MUNDO o LINEA."],
    ]);
  });

  it("4 · combinación repetida: error duplicada en TODAS sus filas (también si una tiene otro error de formato, que conserva el suyo)", () => {
    const p = planificarImportacion([fila(), fila({ genero: "h", mundo: "urb", linea: "den", agrupacion_marca: "reconocido" }), fila({ agrupacion_marca: "ULTRA LOW" }), fila({ pvp_maximo: "x" })], ctxBase());
    expect(p.filas.map((f) => [f.accion, f.motivo ?? null])).toEqual([
      ["error", "duplicada"],
      ["error", "duplicada"],
      ["crear", null],
      ["error", "numero_invalido"],
    ]);
    expect(p.filas[0].mensaje).toBe("La combinación está repetida en el archivo (filas 1, 2 y 4).");
  });

  it("5 · igual a lo guardado = sin_cambios aunque la combinación ya no esté vigente (R10 d); 6 · con cambios, error de vigencia (R10 e)", () => {
    const ctx = ctxBase([def(N.polos, A.reconocido), def(N.denim, A.mid)]);
    const iguales = planificarImportacion([fila({ linea: "POLOS" }), fila({ agrupacion_marca: "MID VALUE" })], ctx);
    expect(iguales.filas.map((f) => [f.accion, f.motivo ?? null])).toEqual([
      ["sin_cambios", null],
      ["sin_cambios", null],
    ]);
    const cambios = planificarImportacion([fila({ linea: "POLOS", pvp_maximo: "109.9" }), fila({ agrupacion_marca: "MID_VALUE", marcaje: "2.6" })], ctx);
    expect(cambios.filas.map((f) => [f.accion, f.motivo ?? null])).toEqual([
      ["error", "gml_no_vigente"],
      ["error", "agrupacion_inactiva"],
    ]);
  });

  it("7 · crear, editar y reactivar (una quitada con los mismos valores se reactiva); importar nunca quita (R10 j)", () => {
    const ctx = ctxBase([def(N.denim, A.reconocido), def(N.blusas, A.reconocido, { activo: false, revision: 5 })]);
    const p = planificarImportacion(
      [
        fila({ pvp_maximo: "S/ 109.90" }),
        fila({ genero: "MUJER", mundo: "CASUAL", linea: "BLUSAS" }),
        fila({ agrupacion_marca: "ultra low", marcaje: "0,8", nota: "  solo outlet " }),
      ],
      ctx
    );
    expect(p.filas.map((f) => f.accion)).toEqual(["editar", "reactivar", "crear"]);
    expect(p.filas[0]).toMatchObject({ antes: { pvp_maximo: 99.9, activo: true }, despues: { pvp_maximo: 109.9, activo: true } });
    expect(p.filas[2]).toMatchObject({ avisos: ["marcaje_menor_que_uno"], despues: { marcaje: 0.8, nota: "solo outlet" } });
    expect(p.cambios).toEqual([
      { gml_id: N.denim, agrupacion_marca_id: A.reconocido, revision_esperada: 3, pvp_maximo: 109.9, pvp_minimo: 49.9, marcaje: 2.5, nota: null },
      { gml_id: N.blusas, agrupacion_marca_id: A.reconocido, revision_esperada: 5, pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5, nota: null },
      { gml_id: N.denim, agrupacion_marca_id: A.ultra, revision_esperada: null, pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 0.8, nota: "solo outlet" },
    ]);
    expect(p.resumen).toEqual({ crear: 1, editar: 1, reactivar: 1, sin_cambios: 0, sin_valores: 0, errores: 0 });
  });

  it("una nota distinta es un cambio; la nota vacía y la nula son iguales", () => {
    const ctx = ctxBase([def(N.denim, A.reconocido, { nota: "competencia" })]);
    const p = planificarImportacion([fila({ nota: "competencia " })], ctx);
    expect(p.filas[0].accion).toBe("sin_cambios");
    expect(planificarImportacion([fila({ nota: "" })], ctx).filas[0].accion).toBe("editar");
    expect(planificarImportacion([fila()], ctxBase([def(N.denim, A.reconocido)])).filas[0].accion).toBe("sin_cambios");
  });

  it("Excel con números de fórmula: 2.4999999 se lee 2.5 (sin cambios frente a 2.500)", () => {
    const p = planificarImportacion([fila({ marcaje: "2.4999999", pvp_maximo: "99.899999" })], ctxBase([def(N.denim, A.reconocido)]));
    expect(p.filas[0].accion).toBe("sin_cambios");
  });
});

describe("R11 · ida y vuelta del Excel exportado", () => {
  it("todas las combinaciones (definidas, sin definir, quitadas con valores vacíos y fuera de vigencia) vuelven sin errores: solo sin_cambios y sin_valores", () => {
    const ctx = ctxBase([def(N.denim, A.reconocido), def(N.blusas, A.ultra, { activo: false }), def(N.polos, A.reconocido, { nota: "outlet" })]);
    const exportado = [
      fila(),
      fila({ agrupacion_marca: "ULTRA LOW", pvp_maximo: "", pvp_minimo: "", marcaje: "" }),
      fila({ genero: "MUJER", mundo: "CASUAL", linea: "BLUSAS", agrupacion_marca: "ULTRA LOW", pvp_maximo: "", pvp_minimo: "", marcaje: "" }),
      fila({ genero: "MUJER", mundo: "CASUAL", linea: "BLUSAS", pvp_maximo: "", pvp_minimo: "", marcaje: "" }),
      fila({ linea: "POLOS", pvp_maximo: "99.9", pvp_minimo: "49.9", marcaje: "2.500", nota: "outlet" }),
    ];
    const p = planificarImportacion(exportado, ctx);
    expect(p.resumen).toEqual({ crear: 0, editar: 0, reactivar: 0, sin_cambios: 2, sin_valores: 3, errores: 0 });
    expect(p.cambios).toEqual([]);
  });
});

describe("huella", () => {
  it("md5 de (clave, revisión) ordenadas: no depende del orden de las filas y cambia con la revisión o el conjunto", () => {
    const a = { gml_id: "g1", agrupacion_marca_id: "a1", revision_esperada: 2 };
    const b = { gml_id: "g2", agrupacion_marca_id: "a1", revision_esperada: null };
    expect(huellaDeCambios([a, b])).toMatch(/^[0-9a-f]{32}$/);
    expect(huellaDeCambios([a, b])).toBe(huellaDeCambios([b, a]));
    expect(huellaDeCambios([a, b])).not.toBe(huellaDeCambios([{ ...a, revision_esperada: 3 }, b]));
    expect(huellaDeCambios([a])).not.toBe(huellaDeCambios([a, b]));
  });

  it("la huella es la de las filas que cambian (las sin_cambios no entran)", () => {
    const ctx = ctxBase([def(N.denim, A.reconocido)]);
    const p = planificarImportacion([fila(), fila({ agrupacion_marca: "ULTRA LOW" })], ctx);
    expect(p.huella).toBe(huellaDeCambios([{ gml_id: N.denim, agrupacion_marca_id: A.ultra, revision_esperada: null }]));
  });
});
