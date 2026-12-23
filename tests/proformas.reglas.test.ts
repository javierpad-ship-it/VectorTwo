import { describe, expect, it } from "vitest";
import { agregarProforma } from "@/lib/proformas/agregar";
import { armarFilas, lineasQueEntran, totalDeLinea } from "@/lib/proformas/armar";
import type { Cifras, FilaProformaApi, FiltrosProforma, Moneda } from "@/lib/proformas/tipos-api";
import { datosEjemplo, nombresEjemplo } from "./proformas.fake-db";
import { COMPRA, FILTROS_TODO, LINEA, PROVEEDOR, PROVEEDORES, VIAJE, VIAJES, agregadaEjemplo, filaProforma, filasProforma } from "./proformas.fixture";

/** Reglas puras de Proformas (ficha 08q §7.2, R-1 a R-13) sobre el ejemplo inventado de §7.1. */

const agregar = (filas: readonly FilaProformaApi[], f: Partial<FiltrosProforma> = {}) => agregarProforma(filas, { ...FILTROS_TODO, ...f });
const ids = (filas: readonly FilaProformaApi[]) => filas.map((f) => f.linea_id);
const armar = (cambiar: (d: ReturnType<typeof datosEjemplo>) => void = () => {}) => {
  const d = datosEjemplo();
  cambiar(d);
  return armarFilas(d, nombresEjemplo());
};
const lineaDe = (d: ReturnType<typeof datosEjemplo>, id: string) => {
  const l = d.lineas.find((x) => x.id === id);
  if (!l) throw new Error(`sin línea ${id}`);
  return l;
};
const compraDe = (d: ReturnType<typeof datosEjemplo>, id: string) => {
  const c = d.compras.find((x) => x.id === id);
  if (!c) throw new Error(`sin compra ${id}`);
  return c;
};
/** Una compra nueva por cada `n`, para no confundir compras con líneas. */
const otraCompra = (n: number, cambios: Partial<FilaProformaApi["compra"]> = {}): FilaProformaApi["compra"] => ({ ...filaProforma().compra, id: `compra-${n}`, numero: `C-${String(n).padStart(6, "0")}`, ...cambios });

describe("el ejemplo de la ficha", () => {
  it("de las filas de la base salen las 6 líneas de la API, en el orden de §5.3", () => {
    expect(armar()).toEqual(filasProforma());
  });

  it("el agregado es el de los cuadros de §7.1", () => {
    expect(agregar(filasProforma())).toEqual(agregadaEjemplo());
  });

  it("sin las compras sin OC: 3 compras, 4 líneas, 450 u, US$ 640,00 y S/ 9 840,00", () => {
    const a = agregar(filasProforma(), { incluir_sin_oc: false });
    expect(a.total).toEqual({
      compras: 3,
      proveedores: 3,
      lineas: 4,
      unidades: 450,
      importe: { USD: 640, PEN: 9840 },
      lineas_sin_costo: 0,
      sin_oc: { compras: 0, lineas: 0, unidades: 0, importe: { USD: null, PEN: null } },
    });
    expect(a.lineas_en_total).toBe(6);
  });

  it("no cambia las filas que recibe", () => {
    const filas = filasProforma().reverse();
    const copia = structuredClone(filas);
    agregar(filas);
    expect(filas).toEqual(copia);
  });
});

describe("R-1 · qué líneas entran", () => {
  it("C-000305 (cancelada) no aparece, aunque la lectura la trajera", () => {
    const filas = armar((d) => d.compras.push({ ...compraDe(d, COMPRA.c301), id: COMPRA.c305, numero: "C-000305", estado: "cancelada" }));
    expect(ids(filas)).toEqual(ids(filasProforma()));
  });

  it("L2 de C-000301 sale con 100 y una línea con todo cancelado no sale", () => {
    expect(armar().find((f) => f.linea_id === LINEA.c301_l2)?.unidades).toBe(100);
    const filas = armar((d) => (lineaDe(d, LINEA.c301_l2).unidades_canceladas = 120));
    expect(ids(filas)).not.toContain(LINEA.c301_l2);
    expect(filas).toHaveLength(5);
  });

  it("una línea cuya compra no llegó se descarta", () => {
    const d = datosEjemplo();
    expect(lineasQueEntran(d.compras.filter((c) => c.id !== COMPRA.c301), d.lineas)).toHaveLength(4);
  });
});

describe("R-2 y R-3 · monedas y redondeo", () => {
  it("3 × 1,1150 = 3,35 (mitad hacia arriba) y dos líneas así suman 6,70", () => {
    expect(totalDeLinea(3, 1.115)).toBe(3.35);
    const f = (n: number) => filaProforma({ linea_id: `l-${n}`, unidades: 3, costo_unitario: 1.115, total: 3.35 });
    expect(agregar([f(1), f(2)]).total.importe).toEqual({ USD: null, PEN: 6.7 });
  });

  it("la cuenta es entera: ni la coma flotante ni los importes grandes la mueven", () => {
    expect(totalDeLinea(1, 1.005)).toBe(1.01);
    expect(totalDeLinea(1, 0.0049)).toBe(0);
    expect(totalDeLinea(1, 0.005)).toBe(0.01);
    expect(totalDeLinea(100, 3.1525)).toBe(315.25);
    expect(totalDeLinea(1_000_000, 12_345.6789)).toBe(12_345_678_900);
  });

  it("los céntimos no se acumulan: mil líneas de 0,10 son 100,00", () => {
    const filas = Array.from({ length: 1000 }, (_, i) => filaProforma({ linea_id: `l-${i}`, unidades: 1, costo_unitario: 0.1, total: 0.1 }));
    expect(agregar(filas).total.importe.PEN).toBe(100);
  });

  it("el importe de una moneda no depende de la otra", () => {
    const soles = filasProforma().filter((f) => f.moneda === "PEN");
    const todo = agregar(filasProforma()).total.importe;
    expect(agregar(soles).total.importe).toEqual({ USD: null, PEN: todo.PEN });
  });
});

describe("R-4 · los bloques cuadran", () => {
  const suma = (cs: readonly Cifras[]) => {
    const imp = (m: Moneda, de: (c: Cifras) => { USD: number | null; PEN: number | null }) => cs.reduce((a, c) => a + Math.round((de(c)[m] ?? 0) * 100), 0);
    return {
      lineas: cs.reduce((a, c) => a + c.lineas, 0),
      unidades: cs.reduce((a, c) => a + c.unidades, 0),
      sin_costo: cs.reduce((a, c) => a + c.lineas_sin_costo, 0),
      usd: imp("USD", (c) => c.importe),
      pen: imp("PEN", (c) => c.importe),
      sin_oc: [cs.reduce((a, c) => a + c.sin_oc.lineas, 0), cs.reduce((a, c) => a + c.sin_oc.unidades, 0), imp("USD", (c) => c.sin_oc.importe), imp("PEN", (c) => c.sin_oc.importe)],
    };
  };

  it.each([true, false])("con el interruptor en %s, Σ por viaje = Σ por proveedor = en viajes + sin viaje = total", (incluir_sin_oc) => {
    const a = agregar(filasProforma(), { incluir_sin_oc });
    const total = suma([a.total]);
    expect(suma([a.en_viajes, a.sin_viaje])).toEqual(total);
    expect(suma(a.por_viaje.map((v) => v.cifras))).toEqual(total);
    expect(suma(a.por_proveedor.map((p) => p.cifras))).toEqual(total);
    for (const v of a.por_viaje) expect(suma(v.proveedores.map((p) => p.cifras))).toEqual(suma([v.cifras]));
    for (const p of a.por_proveedor) expect(suma(p.viajes.map((v) => v.cifras))).toEqual(suma([p.cifras]));
  });

  it("un proveedor en dos bloques cuenta una vez en el total", () => {
    const enViaje = filaProforma({ linea_id: "a", viaje: { ...VIAJES.v269901 }, compra: otraCompra(1) });
    const a = agregar([enViaje, filaProforma({ linea_id: "b", compra: otraCompra(2) })]);
    expect([a.en_viajes.proveedores, a.sin_viaje.proveedores, a.total.proveedores]).toEqual([1, 1, 1]);
    expect(a.total.compras).toBe(2);
  });

  it("dos proveedores con el mismo nombre no se juntan", () => {
    const f = (n: number) => filaProforma({ linea_id: `l-${n}`, compra: otraCompra(n), proveedor: { ...PROVEEDORES.hilados, id: `p-${n % 2}` } });
    expect(agregar([f(1), f(2), f(3)]).por_proveedor.map((p) => [p.proveedor.id, p.cifras.lineas])).toEqual([
      ["p-0", 1],
      ["p-1", 2],
    ]);
  });
});

describe("R-5 · sin costo no es cero", () => {
  it("L2 de C-000303: 30 u, sin importe y contada aparte; el bloque sin ningún costo da null", () => {
    const l2 = filasProforma().filter((f) => f.linea_id === LINEA.c303_l2);
    const { total } = agregar(l2);
    expect(total).toMatchObject({ unidades: 30, lineas: 1, lineas_sin_costo: 1, importe: { USD: null, PEN: null } });
    expect(totalDeLinea(30, null)).toBeNull();
  });

  it("un costo 0 sí es 0", () => {
    const filas = armar((d) => (lineaDe(d, LINEA.c304_l1).costo_unitario = 0));
    const l = filas.filter((f) => f.linea_id === LINEA.c304_l1);
    expect(l[0]).toMatchObject({ costo_unitario: 0, total: 0 });
    expect(agregar(l).total).toMatchObject({ lineas_sin_costo: 0, importe: { USD: null, PEN: 0 } });
  });
});

describe("R-6 · sin OC, separado", () => {
  it("C-000302 cuenta con OC aunque no tenga número; una recibida también; cualquier etapa previa, no", () => {
    const porCompra = (filas: FilaProformaApi[], id: string) => filas.find((f) => f.compra.id === id)?.compra;
    expect(porCompra(armar(), COMPRA.c302)).toMatchObject({ numero_oc: null, con_oc: true, etapa: "oc_emitida" });
    expect(porCompra(armar((d) => (compraDe(d, COMPRA.c304).estado = "recibida")), COMPRA.c304)).toMatchObject({ con_oc: true });
    for (const etapa of ["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa"]) {
      expect(porCompra(armar((d) => (compraDe(d, COMPRA.c303).etapa = etapa)), COMPRA.c303)).toMatchObject({ etapa, con_oc: false });
    }
  });

  it("un borrador con número de OC sigue sin OC emitida", () => {
    const filas = armar((d) => (compraDe(d, COMPRA.c303).numero_oc = "9999"));
    expect(filas.find((f) => f.compra.id === COMPRA.c303)?.compra).toMatchObject({ numero_oc: "9999", con_oc: false });
  });
});

describe("R-7 · viaje y los otros filtros", () => {
  const con = (f: Partial<FiltrosProforma>) => ids(agregar(filasProforma(), f).filas);

  it("C-000304 sale con «sin_viaje» y con todos, nunca con un id", () => {
    expect(con({ viaje: "sin_viaje" })).toEqual([LINEA.c304_l1]);
    expect(con({})).toContain(LINEA.c304_l1);
    expect(con({ viaje: VIAJE.v269901 })).toEqual([LINEA.c301_l1, LINEA.c301_l2, LINEA.c303_l1, LINEA.c303_l2]);
    expect(con({ viaje: "un-viaje-que-no-existe" })).toEqual([]);
  });

  it("proveedor y fechas de compra, inclusive", () => {
    expect(con({ proveedor_id: PROVEEDOR.norte })).toEqual([LINEA.c301_l1, LINEA.c301_l2]);
    expect(con({ desde: "2026-11-20", hasta: "2026-12-10" })).toEqual([LINEA.c302_l1, LINEA.c303_l1, LINEA.c303_l2]);
    expect(con({ desde: "2026-12-11" })).toEqual([]);
    expect(con({ hasta: "2026-10-05" })).toEqual([LINEA.c301_l1, LINEA.c301_l2]);
  });

  it("la búsqueda mira proveedor, compra, OC, marca, descripción y modelo, sin tildes ni mayúsculas", () => {
    expect(con({ q: "  HILÁDOS " })).toEqual([LINEA.c304_l1]);
    expect(con({ q: "c-000302" })).toEqual([LINEA.c302_l1]);
    expect(con({ q: "OC 4601" })).toEqual([LINEA.c301_l1, LINEA.c301_l2]);
    expect(con({ q: "delta beta" })).toEqual([LINEA.c302_l1, LINEA.c303_l1, LINEA.c303_l2]);
    expect(con({ q: "norte beta" })).toEqual([]);
    const ficha = filaProforma({ descripcion: "Casaca de algodón", modelo: "MX-12" });
    expect(agregar([ficha], { q: "algodon" }).filas).toHaveLength(1);
    expect(agregar([ficha], { q: "mx-12" }).filas).toHaveLength(1);
    // El mundo no es un campo de búsqueda.
    expect(agregar([ficha], { q: "casual" }).filas).toHaveLength(0);
  });

  it("sin nada filtrado que mostrar, todo queda en cero y sin importes", () => {
    const a = agregar(filasProforma(), { q: "nada de esto" });
    expect(a).toMatchObject({ filas: [], lineas_en_total: 6, por_viaje: [], por_proveedor: [], columnas: { foto: false, descripcion_modelo: false } });
    expect(a.total).toMatchObject({ compras: 0, proveedores: 0, lineas: 0, unidades: 0, importe: { USD: null, PEN: null } });
  });
});

describe("R-8 · llegadas", () => {
  it("en orden y con unidades; con canceladas, solo los meses", () => {
    const filas = armar((d) => d.entregas.reverse());
    const de = (id: string) => filas.find((f) => f.linea_id === id)?.entregas;
    expect(de(LINEA.c301_l1)).toEqual([
      { periodo: "2026-11", unidades: 60 },
      { periodo: "2026-12", unidades: 40 },
    ]);
    expect(de(LINEA.c301_l2)).toEqual([{ periodo: "2026-11", unidades: null }]);
  });

  it("dos entregas del mismo mes salen juntas", () => {
    const filas = armar((d) => {
      for (const e of d.entregas) if (e.linea_id === LINEA.c301_l1) e.periodo = "2026-11-01";
    });
    expect(filas.find((f) => f.linea_id === LINEA.c301_l1)?.entregas).toEqual([{ periodo: "2026-11", unidades: 100 }]);
  });
});

describe("R-9 · aviso del costo, por compra", () => {
  const enSoles = (n: number, pais: string | null) => filaProforma({ linea_id: `s-${n}`, compra: otraCompra(n), proveedor: { id: `p-${n}`, nombre: `Proveedor ${n}`, pais } });
  const avisos = (extra: FilaProformaApi[]) => agregar([...filasProforma(), ...extra]).avisos;

  it("el ejemplo da 1 y 0; con una compra más en soles y sin país, 1 y 1", () => {
    expect(avisos([])).toMatchObject({ compras_exterior_en_soles: 1, compras_en_soles_sin_pais: 0 });
    expect(avisos([enSoles(1, null)])).toMatchObject({ compras_exterior_en_soles: 1, compras_en_soles_sin_pais: 1 });
    expect(avisos([enSoles(1, "  ")])).toMatchObject({ compras_en_soles_sin_pais: 1 });
  });

  it("«PERÚ» y «Peru» no cuentan; otra línea de la misma compra tampoco suma", () => {
    expect(avisos([enSoles(1, "PERÚ"), enSoles(2, "Peru"), enSoles(3, " perú ")])).toMatchObject({ compras_exterior_en_soles: 1, compras_en_soles_sin_pais: 0 });
    expect(avisos([enSoles(1, "Chile"), { ...enSoles(1, "Chile"), linea_id: "s-1b" }])).toMatchObject({ compras_exterior_en_soles: 2 });
  });

  it("en dólares no hay aviso, tenga o no país", () => {
    expect(agregar([{ ...enSoles(1, null), moneda: "USD" }, { ...enSoles(2, "Chile"), moneda: "USD" }]).avisos).toEqual({
      compras_carga_inicial: 0,
      compras_exterior_en_soles: 0,
      compras_en_soles_sin_pais: 0,
    });
  });
});

describe("R-10 · orden estable", () => {
  it("dos lecturas en distinto orden dan lo mismo", () => {
    const esperado = agregadaEjemplo();
    const f = filasProforma();
    for (const orden of [[...f].reverse(), [f[3], f[0], f[5], f[1], f[4], f[2]]]) expect(agregar(orden)).toEqual(esperado);
  });

  it("a igualdad de todo lo demás manda el id de la línea, y lo que no tiene línea va al final", () => {
    const igual = (id: string) => filaProforma({ linea_id: id });
    const lote = filaProforma({ linea_id: "0", tipo: "barrer_marca", genero: null, mundo: null, linea: null });
    expect(ids(agregar([lote, igual("c"), igual("a"), igual("b")]).filas)).toEqual(["a", "b", "c", "0"]);
  });
});

describe("R-12 y R-13 · columnas y nota de la fuente, según lo filtrado", () => {
  it("con una sola foto o una sola ficha aparece su columna; si el filtro la deja fuera, no", () => {
    const filas = filasProforma();
    filas[0] = { ...filas[0], foto_url: "/api/compras/fotos/f1/miniatura" };
    filas[1] = { ...filas[1], modelo: "MX-12" };
    expect(agregar(filas).columnas).toEqual({ foto: true, descripcion_modelo: true });
    expect(agregar(filas, { proveedor_id: PROVEEDOR.norte }).columnas).toEqual({ foto: false, descripcion_modelo: true });
    expect(agregar(filas, { viaje: "sin_viaje" }).columnas).toEqual({ foto: false, descripcion_modelo: false });
  });

  it("1 de 4 compras viene de la carga inicial; filtrando Proveedor Norte, ninguna", () => {
    const a = agregar(filasProforma());
    expect([a.avisos.compras_carga_inicial, a.total.compras]).toEqual([1, 4]);
    expect(agregar(filasProforma(), { proveedor_id: PROVEEDOR.norte }).avisos.compras_carga_inicial).toBe(0);
  });
});

describe("cómo se arma cada fila", () => {
  it("la foto es la activa más antigua", () => {
    const filas = armar((d) =>
      d.fotos.push(
        { id: "f-2", linea_id: LINEA.c304_l1, created_at: "2026-12-02T10:00:00+00:00" },
        { id: "f-1", linea_id: LINEA.c304_l1, created_at: "2026-12-01T10:00:00+00:00" }
      )
    );
    expect(filas.find((f) => f.linea_id === LINEA.c304_l1)?.foto_url).toBe("/api/compras/fotos/f-1/miniatura");
  });

  it("comprada por agrupación: sin marca y con esa agrupación; un texto en blanco es ausente", () => {
    const filas = armar((d) => {
      const l = lineaDe(d, LINEA.c304_l1);
      l.agrupacion_marca_id = d.marcas[1].agrupacion_marca_id;
      l.marca_id = null;
      l.descripcion = "  ";
    });
    expect(filas.find((f) => f.linea_id === LINEA.c304_l1)).toMatchObject({ marca: null, agrupacion_marca: "PREMIUM", descripcion: null });
  });
});
