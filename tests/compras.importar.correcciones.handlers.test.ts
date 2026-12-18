import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { escenario, tablaDe } from "./compras.fake-db";
import { clienteAgrupadores, entrarComo, iniciarAgrupadores, PERFILES_AGR } from "./agrupadores.fake-db";

// Mismo montaje que `compras.importar.contacto.handlers.test.ts`: servicio REAL, base en memoria de agrupadores (que asigna VIAJE y EMBARQUE).
// Lo único propio: el estado de marcas suma las marcas parecidas de §5.0 (BRISSA, BRISA KIDS, BRISOL desactivada, CORAL MODA) y MID VALUE,
// desde una lista que la prueba puede cambiar entre la vista previa y «Aplicar» (R18).
const extra = vi.hoisted(() => ({ marcas: [] as Record<string, unknown>[], agrupaciones: [] as { id: string; nombre: string; activo: boolean }[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./compras.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteAgrupadores } = await import("./agrupadores.fake-db");
  return { supabaseAdmin: () => clienteAgrupadores() };
});
vi.mock("@/lib/proyeccion/servicio", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/servicio")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerCerradaParaFlujo: async (anio: number) => ({ data: falso.cerradaFalsa(anio), respuesta: null }) };
});
vi.mock("@/lib/marcas-barrer/servicio", async (original) => {
  const real = await original<typeof import("@/lib/marcas-barrer/servicio")>();
  const falso = await import("./compras.fake-db");
  const mio = await import("./agrupadores.fake-db");
  return {
    ...real,
    leerRepartosVigentes: async () => ({ data: falso.repartosVigentesFalsos(), respuesta: null }),
    leerRepartosPorId: async (_d: unknown, ids: string[]) => ({ data: ids.length === 0 ? [] : [mio.repartoV2(mio.estadoRepartos.sinInvierno)], respuesta: null }),
  };
});
vi.mock("@/lib/intercompany/servicio", async (original) => {
  const real = await original<typeof import("@/lib/intercompany/servicio")>();
  return { ...real, leerVigentes: async () => ({ data: { reglas: [], marcas: [] }, respuesta: null }) };
});
vi.mock("@/lib/marcas/gml/estado", async () => {
  const falso = await import("./compras.fake-db");
  return {
    cargarEstadoGml: async () => {
      const g = falso.estadoGmlFalso();
      const marcas = [...g.marcas, ...extra.marcas.map((m) => ({ ...m }))] as typeof g.marcas;
      return { error: null, ...g, marcas, estado: { ...g.estado, marcas, agrupaciones: [...g.estado.agrupaciones, ...extra.agrupaciones] } };
    },
  };
});
vi.mock("@/lib/arbol/consultas", async (original) => {
  const real = await original<typeof import("@/lib/arbol/consultas")>();
  const falso = await import("./compras.fake-db");
  return { ...real, leerEquivalencias: async () => ({ data: falso.equivalenciasDelEscenario(), error: null }) };
});
vi.mock("@/lib/responsables/consultas", async () => {
  const falso = await import("./compras.fake-db");
  return {
    leerAsignaciones: async () => ({ data: falso.escenario.asignaciones.map((a, i) => ({ id: `asig-${i}`, ...a })), error: null }),
    leerPerfiles: async () => ({ data: [], error: null }),
  };
});
vi.mock("@/lib/tiendas/consultas", async () => {
  const falso = await import("./compras.fake-db");
  return { leerTiendas: async () => ({ data: falso.tiendasFalsas(), error: null }) };
});
vi.mock("@/lib/proyeccion/contexto", async () => ({
  cargarContextoCalculo: async () => ({ data: { nodos: [], vigentes: [], agrupaciones: [], periodosClase: [], factores: [], hastaDefecto: "2026-09" }, respuesta: null }),
}));

import { POST as importarCompras } from "@/app/api/compras/importar/route";
import { reiniciarCaches } from "@/lib/flujo/cache";
import { importarCompras as importarComprasServicio, reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import { ganchosAgrupadoresCompras, usuarioDe } from "@/lib/compras/agrupadores/servicio";
import { importarComprasConAgrupadoresSchema } from "@/lib/compras/agrupadores/esquemas";
import type { CorreccionImportar } from "@/lib/compras/esquemas";
import type { ReporteImportacionComprasApi } from "@/lib/compras/tipos-api";
import { compararAplicadoConPrevisto } from "@/components/compras/vista-importar";
import { PROVEEDOR, filasImportacionEjemplo } from "./compras.fixture";
import { EMBARQUE_AGR, VIAJE_AGR } from "./agrupadores.fixture";
import { AGR_08N, MARCA_08N } from "./fixtures/compras-08n";

/**
 * 08n por la ruta del importador (`POST /api/compras/importar`), de punta a punta con la base falsa: corregir marca, viaje y embarque en
 * pantalla (R4, R5), aplicar vuelve a validar (R18), nada se crea al aplicar y la nota de la compra va como hoy (R19), las resoluciones de
 * proveedor de la 08k conviven con las correcciones (R20) y el gancho de agrupadores recibe las filas ya corregidas con el catálogo leído una
 * sola vez (R22, R11). Todo inventado.
 */

const enviar = (cuerpo: unknown) =>
  new NextRequest("http://localhost/api/compras/importar", { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const llamadas = (n: string) => escenario.llamadas.filter((l) => l.nombre === n);
const argsImportar = () => llamadas("importar_compra").map((l) => (l.args as { p_compra: Record<string, unknown> }).p_compra);

type Fila = Record<string, string>;
const fila = (referencia: string, ordinal: string, extraFila: Fila = {}): Fila => ({
  ...(filasImportacionEjemplo()[0] as unknown as Fila),
  proveedor: "Proveedor Norte",
  referencia,
  linea_ordinal: ordinal,
  unidades: "100",
  fecha_compra: "2026-07-06",
  llegada: "2026-12",
  entregas: "",
  recibidas: "",
  ...extraFila,
});

const importar = async (modo: "previsualizar" | "aplicar", filas: Fila[], correcciones: CorreccionImportar[] = [], extraCuerpo: Record<string, unknown> = {}) => {
  const r = await importarCompras(enviar({ modo, carga_inicial: true, motivo: "Carga inicial de prueba", filas, correcciones, archivo_nombre: "compras.xlsx", ...extraCuerpo }));
  const cuerpo = (await r.json()) as { data: ReporteImportacionComprasApi; error?: string; codigo?: string };
  return { r, rep: cuerpo.data, cuerpo };
};
const omitida = (rep: ReporteImportacionComprasApi, n: number) => rep.omitidas.find((o) => o.fila === n);
const linea = (rep: ReporteImportacionComprasApi, n: number) => rep.lineas.find((l) => l.fila === n);

const marcaFila = (id: string, nombre: string, codigo: string, agrupacion: string, activo = true) => ({
  id,
  codigo,
  nombre,
  activo,
  agrupacion_marca_id: agrupacion,
  conjunto_marca_id: null,
  tratamiento_especial: false,
  modalidad_tratamiento: null,
  resto_al_barrer: false,
  nota_tratamiento: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  agrupacion_marca: null,
});
const MARCA_NUEVA_X = "b0000000-0000-4000-8000-000000000099";

const aBrissa: CorreccionImportar = { campo: "marca", donde: { valor: "BRISA" }, marca_id: MARCA_08N.brissa };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T15:00:00.000Z"));
  iniciarAgrupadores();
  entrarComo("a");
  extra.agrupaciones = [{ id: AGR_08N.midValue, nombre: "MID VALUE", activo: true }];
  extra.marcas = [
    marcaFila(MARCA_08N.brissa, "BRISSA", "BRISSA", AGR_08N.valor),
    marcaFila(MARCA_08N.brisaKids, "BRISA KIDS", "BRISA_KIDS", AGR_08N.midValue),
    marcaFila(MARCA_08N.brisol, "BRISOL", "BRISOL", AGR_08N.valor, false),
    marcaFila(MARCA_08N.coralModa, "CORAL MODA", "CORAL", AGR_08N.valor),
  ];
  reiniciarCaches();
  reiniciarCacheCatalogo();
  escenario.contadorNumero = 301;
});
afterEach(() => {
  vi.useRealTimers();
});

describe("R4 · corregir la marca en pantalla, por la ruta", () => {
  it("sin corrección: las filas BRISA salen con marca_desconocida y un grupo por corregir con BRISSA y BRISA KIDS entre las parecidas", async () => {
    const filas = [fila("PO-N", "1", { marca: "BRISA" }), fila("PO-N", "2", { marca: "brisa " }), fila("PO-N", "3")];
    const { r, rep } = await importar("previsualizar", filas);
    expect(r.status, JSON.stringify(rep)).toBe(200);
    expect(rep.omitidas.map((o) => [o.fila, o.motivo])).toEqual([
      [1, "marca_desconocida"],
      [2, "marca_desconocida"],
    ]);
    const grupo = rep.por_corregir?.find((g) => g.clave === "marca|BRISA");
    expect(grupo).toMatchObject({ campo: "marca", filas: [1, 2], motivo: "marca_desconocida", donde: { valor: "BRISA" } });
    if (grupo?.campo !== "marca") throw new Error("grupo de marca");
    expect(grupo.parecidas.map((p) => p.nombre)).toEqual(expect.arrayContaining(["BRISSA", "BRISA KIDS"]));
    expect(rep.correcciones).toEqual({ aplicadas: [], descartadas: [] });
    expect(rep.celdas_corregidas).toEqual([]);
  });

  it("con la corrección BRISA → BRISSA las dos filas entran; el reporte dice qué se corrigió y las celdas a reescribir; aplicar importa", async () => {
    const filas = [fila("PO-N", "1", { marca: "BRISA" }), fila("PO-N", "2", { marca: "brisa " }), fila("PO-N", "3")];
    const { rep } = await importar("previsualizar", filas, [aBrissa]);
    expect(rep.omitidas).toEqual([]);
    expect(rep.totales).toMatchObject({ recibidas: 3, nuevas: 3, omitidas: 0 });
    expect(rep.por_corregir).toEqual([]);
    expect(rep.correcciones?.aplicadas).toEqual([{ clave: "marca|BRISA", campo: "marca", antes: "BRISA", despues: "BRISSA", filas: 2 }]);
    expect(rep.celdas_corregidas).toEqual([
      { fila: 1, campo: "marca", valor: "BRISSA" },
      { fila: 2, campo: "marca", valor: "BRISSA" },
    ]);
    expect(linea(rep, 1)?.corregida).toEqual(["marca"]);
    expect(linea(rep, 3)?.corregida).toBeUndefined();

    const ap = await importar("aplicar", filas, [aBrissa]);
    expect(ap.r.status, JSON.stringify(ap.rep)).toBe(200);
    expect(ap.rep.aplicadas.map((a) => a.lineas)).toEqual([3]);
    expect(ap.rep.correcciones?.aplicadas).toHaveLength(1);
    const lineas = (argsImportar()[0].lineas ?? []) as { marca_id: string | null }[];
    expect(lineas.map((l) => l.marca_id)).toEqual([MARCA_08N.brissa, MARCA_08N.brissa, expect.any(String)]);
  });

  it("una corrección hacia una marca desactivada no se aplica: la fila sale con correccion_invalida y queda descartada", async () => {
    const { rep } = await importar("previsualizar", [fila("PO-N", "1", { marca: "BRISA" })], [{ ...aBrissa, marca_id: MARCA_08N.brisol }]);
    expect(omitida(rep, 1)?.motivo).toBe("correccion_invalida");
    expect(rep.correcciones?.descartadas).toEqual([{ clave: "marca|BRISA", campo: "marca", detalle: expect.stringContaining("BRISOL") }]);
    expect(rep.celdas_corregidas).toEqual([]);
  });

  it("un cuerpo con dos correcciones del mismo valor → 400 con el texto de pantalla", async () => {
    const { r, cuerpo } = await importar("previsualizar", [fila("PO-N", "1", { marca: "BRISA" })], [aBrissa, { ...aBrissa, donde: { valor: " brisa" } }]);
    expect(r.status).toBe(400);
    // `leerCuerpo` antepone la ruta del campo, como en todo 400 de esquema.
    expect(cuerpo.error).toBe('correcciones.1: Hay dos correcciones de marca para "BRISA": deja una sola.');
  });
});

describe("R5 · corregir viaje y embarque en pantalla, por la ruta", () => {
  const filas = () => [fila("PO-N", "1", { viaje: "VJ-X", embarque: "EMB-X" }), fila("PO-N", "2", { viaje: "VJ-X", embarque: "EMB-X" })];
  const correcciones: CorreccionImportar[] = [
    { campo: "viaje", donde: { valor: "VJ-X" }, viaje_id: VIAJE_AGR.v261001 },
    { campo: "embarque", donde: { valor: "EMB-X", mes: "2026-12" }, embarque_id: EMBARQUE_AGR.e261201, paquete_id: null },
  ];

  it("sin correcciones: grupos de viaje y de embarque (con el mes de las filas y el embarque de diciembre entre los candidatos)", async () => {
    const { r, rep } = await importar("previsualizar", filas());
    expect(r.status, JSON.stringify(rep)).toBe(200);
    expect(rep.omitidas.map((o) => o.fila)).toEqual([1, 2]);
    const claves = (rep.por_corregir ?? []).map((g) => g.clave).sort();
    expect(claves).toEqual(["embarque|EMB-X|2026-12", "viaje|VJ-X"]);
    const embarque = rep.por_corregir?.find((g) => g.campo === "embarque");
    if (embarque?.campo !== "embarque") throw new Error("grupo de embarque");
    expect(embarque.mes).toBe("2026-12");
    expect(embarque.candidatos.map((c) => c.codigo)).toContain("261201");
    expect(embarque.candidatos.map((c) => c.codigo)).not.toContain("261101");
  });

  it("con las correcciones entran, el gancho asigna el viaje y el embarque elegidos al aplicar y no se crea ningún agrupador (R19)", async () => {
    const { rep } = await importar("previsualizar", filas(), correcciones);
    expect(rep.omitidas).toEqual([]);
    expect(rep.celdas_corregidas).toEqual([
      { fila: 1, campo: "viaje", valor: "261001" },
      { fila: 1, campo: "embarque", valor: "261201" },
      { fila: 2, campo: "viaje", valor: "261001" },
      { fila: 2, campo: "embarque", valor: "261201" },
    ]);
    expect(rep.agrupadores?.map((a) => [a.fila, a.viaje?.codigo, a.embarque?.codigo])).toEqual([
      [1, "261001", "261201"],
      [2, "261001", "261201"],
    ]);

    const embarquesAntes = tablaDe("compra_embarques").length;
    const viajesAntes = tablaDe("compra_viajes").length;
    const ap = await importar("aplicar", filas(), correcciones);
    expect(ap.rep.aplicadas.map((a) => a.lineas)).toEqual([2]);
    expect(llamadas("guardar_viaje")).toEqual([]);
    expect(llamadas("guardar_embarque")).toEqual([]);
    expect(llamadas("guardar_paquete")).toEqual([]);
    expect(tablaDe("compra_embarques")).toHaveLength(embarquesAntes);
    expect(tablaDe("compra_viajes")).toHaveLength(viajesAntes);
    // Solo `importar_compra` y las funciones de agrupador, en el orden de siempre.
    const orden = escenario.llamadas.map((l) => l.nombre).filter((n) => ["importar_compra", "asignar_viaje_compras", "aplicar_movimiento_agrupador"].includes(n));
    expect(orden[0]).toBe("importar_compra");
    expect(orden).toContain("aplicar_movimiento_agrupador");
  });
});

describe("R18 · aplicar vuelve a validar", () => {
  it("la marca elegida se desactiva entre la vista previa y «Aplicar»: esas filas salen con correccion_invalida, su compra no se importa y la otra sí", async () => {
    const filas = [fila("PO-A", "1"), fila("PO-B", "1", { marca: "BRISA" }), fila("PO-B", "2", { marca: "BRISA" })];
    const previa = await importar("previsualizar", filas, [aBrissa]);
    expect(previa.rep.omitidas).toEqual([]);

    extra.marcas = extra.marcas.map((m) => (m.id === MARCA_08N.brissa ? { ...m, activo: false } : m));
    reiniciarCacheCatalogo();
    const ap = await importar("aplicar", filas, [aBrissa]);
    expect(ap.r.status, JSON.stringify(ap.rep)).toBe(200);
    expect(ap.rep.omitidas.map((o) => [o.fila, o.motivo])).toEqual([
      [2, "correccion_invalida"],
      [3, "correccion_invalida"],
    ]);
    expect(argsImportar().map((c) => c.referencia)).toEqual(["PO-A"]);
    expect(ap.rep.correcciones?.descartadas.map((d) => d.clave)).toEqual(["marca|BRISA"]);
    expect(compararAplicadoConPrevisto(previa.rep, ap.rep).join(" ")).toMatch(/Quedaron fuera 2 filas/);
  });

  it("lo inverso: una fila sin corregir cuya marca se crea entre la vista previa y «Aplicar» entra", async () => {
    const filas = [fila("PO-A", "1", { marca: "MARCA NUEVA X" })];
    const previa = await importar("previsualizar", filas);
    expect(omitida(previa.rep, 1)?.motivo).toBe("marca_desconocida");

    extra.marcas.push(marcaFila(MARCA_NUEVA_X, "MARCA NUEVA X", "MARCA_NUEVA_X", AGR_08N.valor));
    reiniciarCacheCatalogo();
    const ap = await importar("aplicar", filas);
    expect(ap.rep.omitidas).toEqual([]);
    expect(ap.rep.aplicadas.map((a) => a.lineas)).toEqual([1]);
  });
});

describe("R19 · nada se crea al aplicar y la nota de la compra va como hoy", () => {
  it("con una corrección de marca, `p_compra.nota` es la misma que con el archivo ya corregido", async () => {
    const conCorreccion = [fila("PO-N", "1", { marca: "BRISA", nota: "Nota de la línea" })];
    await importar("aplicar", conCorreccion, [aBrissa]);
    const notaCorregida = argsImportar()[0]?.nota;

    iniciarAgrupadores();
    entrarComo("a");
    reiniciarCaches();
    reiniciarCacheCatalogo();
    escenario.contadorNumero = 301;
    await importar("aplicar", [fila("PO-N", "1", { marca: "BRISSA", nota: "Nota de la línea" })]);
    expect(argsImportar()[0]?.nota).toBe(notaCorregida);
    expect(String(notaCorregida ?? "")).not.toMatch(/BRISA|correg/i);
  });
});

describe("R20 · la 08k no cambia: resoluciones de proveedor y correcciones a la vez", () => {
  it("«Proveedor Nrte» resuelto a Proveedor Norte y BRISA corregida a BRISSA: cada una hace lo suyo", async () => {
    const filas = [fila("PO-R", "1", { proveedor: "Proveedor Nrte", marca: "BRISA" })];
    const resoluciones_proveedor = [{ nombre: "Proveedor Nrte", proveedor_id: PROVEEDOR.norte }];
    const sinNada = await importar("previsualizar", filas);
    expect(omitida(sinNada.rep, 1)?.motivo).toBe("marca_desconocida");
    // Solo con la resolución, la marca sigue por corregir; solo con la corrección, el proveedor sigue por resolver.
    const soloResolucion = await importar("previsualizar", filas, [], { resoluciones_proveedor });
    expect(omitida(soloResolucion.rep, 1)?.motivo).toBe("marca_desconocida");
    const soloCorreccion = await importar("previsualizar", filas, [aBrissa]);
    expect(omitida(soloCorreccion.rep, 1)?.motivo).toBe("proveedor_no_registrado");

    const { rep } = await importar("previsualizar", filas, [aBrissa], { resoluciones_proveedor });
    expect(rep.omitidas).toEqual([]);
    expect(rep.celdas_corregidas).toEqual(
      expect.arrayContaining([
        { fila: 1, campo: "proveedor", valor: "Proveedor Norte" },
        { fila: 1, campo: "marca", valor: "BRISSA" },
      ])
    );
    const ap = await importar("aplicar", filas, [aBrissa], { resoluciones_proveedor });
    expect(argsImportar().map((c) => c.proveedor_id)).toEqual([PROVEEDOR.norte]);
    expect(ap.rep.aplicadas).toHaveLength(1);
  });
});

describe("R22 y R11 · el gancho recibe las filas corregidas y el catálogo de agrupadores se lee una sola vez", () => {
  const usuario = () => usuarioDe(PERFILES_AGR.a, "admin");
  const cuerpo = (filas: Fila[], correcciones: CorreccionImportar[]) =>
    importarComprasConAgrupadoresSchema.parse({ modo: "previsualizar", carga_inicial: true, motivo: "Carga inicial de prueba", filas, correcciones, archivo_nombre: "compras.xlsx" });

  it("con una corrección de embarque, `evaluar` recibe EMBARQUE ya reescrito y el catálogo que leyó el servicio (una lectura)", async () => {
    const ganchos = ganchosAgrupadoresCompras(clienteAgrupadores() as never, usuario());
    const catalogo = vi.spyOn(ganchos, "catalogo");
    const evaluar = vi.spyOn(ganchos, "evaluar");
    const filas = [fila("PO-N", "1", { embarque: "EMB-X" })];
    const r = await importarComprasServicio(
      clienteAgrupadores() as never,
      usuario(),
      cuerpo(filas, [{ campo: "embarque", donde: { valor: "EMB-X", mes: "2026-12" }, embarque_id: EMBARQUE_AGR.e261201, paquete_id: null }]),
      undefined,
      ganchos,
    );
    expect(r.respuesta).toBeNull();
    expect(catalogo).toHaveBeenCalledTimes(1);
    expect(evaluar).toHaveBeenCalledTimes(1);
    const entrada = evaluar.mock.calls[0][0];
    expect(entrada.filas[0].embarque).toBe("261201");
    expect(entrada.catalogo).not.toBeNull();
    expect(entrada.catalogo?.embarques.map((e) => e.codigo)).toContain("261201");
  });

  it("sin columnas de agrupador ni correcciones de viaje o embarque, el catálogo no se lee", async () => {
    const ganchos = ganchosAgrupadoresCompras(clienteAgrupadores() as never, usuario());
    const catalogo = vi.spyOn(ganchos, "catalogo");
    const r = await importarComprasServicio(clienteAgrupadores() as never, usuario(), cuerpo([fila("PO-N", "1", { marca: "BRISA" })], [aBrissa]), undefined, ganchos);
    expect(r.respuesta).toBeNull();
    expect(catalogo).not.toHaveBeenCalled();
  });
});
