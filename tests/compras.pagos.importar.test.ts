import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { escenario, llamadasA, tablaDe } from "./compras.fake-db";
import { entrarComo, iniciarAgrupadores, PERFILES_AGR } from "./agrupadores.fake-db";
import { forzarPagos, reiniciarImportarPagos } from "./compras.pagos.importar.fake-db";

// Los módulos de la base y de las fuentes se cargan dentro de la fábrica para que sean los mismos que importa este archivo.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./compras.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteImportarPagos } = await import("./compras.pagos.importar.fake-db");
  return { supabaseAdmin: () => clienteImportarPagos() };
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
  return { cargarEstadoGml: async () => ({ error: null, ...falso.estadoGmlFalso() }) };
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
import { reiniciarCacheCatalogo } from "@/lib/compras/servicio";
import type { ReporteImportacionComprasApi } from "@/lib/compras/tipos-api";
import { filasImportacionEjemplo } from "./compras.fixture";
import * as XLSX from "xlsx";
import { construirHojaLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { cuerpoImportarCompras, leerArchivoCompras } from "@/components/compras/leer-archivo-compras";
import { CAMPOS_COMPRAS } from "@/components/compras/plantilla-compras";
import { textoResumenPagos } from "@/components/compras/vista-pagos-importacion";
import { detectarMapeo } from "@/components/importador/mapeo";
import { ENCABEZADOS_PAGOS_ARCHIVO } from "@/lib/compras/hoja-pagos-archivo";
import { hojaSinFormaExcel } from "@/lib/compras/pagos-excel";
import { leerPartePago, TEXTO_PAGOS_NO_GUARDADOS } from "@/lib/compras/pagos-importar";

/**
 * Ficha 08p, R-19 (E1): el importador crea las compras sin forma de pago y el reporte las lista en `sin_forma_de_pago` para pedirla; una
 * compra existente con partes que recibe líneas nuevas no aparece. R-30 a R-33 (E2): la hoja `PAGOS`, sobre el doble de la `0067`
 * (`compras.pagos.importar.fake-db.ts`). Servicio REAL y base en memoria; «hoy» 2026-10-15. Todo inventado.
 */

const URL_BASE = "http://localhost/api";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string };
const compraPorNumero = (n: string) => tablaDe("compras").find((c) => c.numero === n)!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T15:00:00.000Z"));
  iniciarAgrupadores();
  reiniciarImportarPagos();
  tablaDe("parametros_teoricos").push({ id: "pt-1", version: 1, igv_pct: 18, tipo_cambio_usd: 3.75 });
  entrarComo("a");
  reiniciarCaches();
  reiniciarCacheCatalogo();
  escenario.contadorNumero = 201;
});
afterEach(() => {
  vi.useRealTimers();
});

type Fila = Record<string, string>;
const fila = (proveedor: string, referencia: string, ordinal: string, unidades: string, extra: Fila = {}): Fila => ({
  ...(filasImportacionEjemplo()[0] as unknown as Fila),
  proveedor,
  referencia,
  linea_ordinal: ordinal,
  unidades,
  fecha_compra: "2026-10-14",
  llegada: "2026-12",
  entregas: "",
  recibidas: "",
  viaje: "",
  ...extra,
});
const importar = async (filas: Fila[], extra: Record<string, unknown> = {}) => {
  const r = await importarCompras(enviar("POST", "/compras/importar", { modo: "aplicar", carga_inicial: false, filas, archivo_nombre: "planilla.xlsx", ...extra }));
  const rep = (await leer<ReporteImportacionComprasApi>(r)).data;
  expect(r.status, JSON.stringify(rep)).toBe(200);
  return rep;
};

describe("R-19 · importador de la E1", () => {
  it("una compra nueva se crea sin partes y el reporte la lista en sin_forma_de_pago (en negociación)", async () => {
    entrarComo("c1");
    const rep = await importar([fila("Taller Lima Centro", "TL-1", "1", "100")]);
    expect(rep.sin_forma_de_pago).toEqual([{ compra_id: compraPorNumero("C-000201").id, numero: "C-000201", proveedor: "Taller Lima Centro", referencia: "TL-1", etapa: "negociacion" }]);
    expect(tablaDe("compra_pagos")).toEqual([]);
  });

  it("una carga inicial hace lo mismo con las confirmadas (OC emitida)", async () => {
    const rep = await importar([fila("Proveedor Norte", "N-1", "1", "300"), fila("Feria Sur", "S-1", "1", "200")], { carga_inicial: true, motivo: "Carga inicial de prueba" });
    expect(rep.sin_forma_de_pago?.map((s) => [s.numero, s.proveedor, s.referencia, s.etapa])).toEqual([
      ["C-000201", "Proveedor Norte", "N-1", "oc_emitida"],
      ["C-000202", "Feria Sur", "S-1", "oc_emitida"],
    ]);
  });

  it("una compra existente con partes que recibe líneas nuevas no aparece en la lista; sin partes, sí", async () => {
    entrarComo("c1");
    await importar([fila("Taller Lima Centro", "TL-1", "1", "100"), fila("Proveedor Norte", "N-1", "1", "50")]);
    const conPartes = compraPorNumero("C-000201");
    tablaDe("compra_pagos").push({ id: "pago-1", compra_id: conPartes.id, tipo: "contado", fecha: "2026-12-15", monto: 100, nota: null, pagado_el: null, pagado_por_id: null, pagado_por_nombre: null, pagado_registrado_at: null, created_at: "2026-10-15T10:00:00Z", updated_at: "2026-10-15T10:00:00Z" });
    const rep = await importar([fila("Taller Lima Centro", "TL-1", "2", "40"), fila("Proveedor Norte", "N-1", "2", "60")]);
    expect(rep.aplicadas.map((a) => a.numero).sort()).toEqual(["C-000201", "C-000202"]);
    expect(rep.sin_forma_de_pago?.map((s) => s.numero)).toEqual(["C-000202"]);
  });

  it("previsualizar no lista nada (aún no hay compras creadas)", async () => {
    entrarComo("c1");
    const r = await importarCompras(enviar("POST", "/compras/importar", { modo: "previsualizar", carga_inicial: false, filas: [fila("Taller Lima Centro", "TL-1", "1", "100")], archivo_nombre: "planilla.xlsx" }));
    const rep = (await leer<ReporteImportacionComprasApi>(r)).data;
    expect(rep.sin_forma_de_pago ?? []).toEqual([]);
  });
});

// ─── E2: la hoja PAGOS (R-30 a R-33) ───

const TALLER = "Taller Lima Centro";
/** Una fila de la hoja PAGOS (celdas de texto). */
const pago = (referencia: string, tipo: string, fecha: string, monto: string, extra: Fila = {}): Fila => ({ proveedor: TALLER, referencia, con_igv: "", tipo, fecha, monto, nota: "", pagado_el: "", ...extra });
const enviarImportar = (cuerpo: Record<string, unknown>) => importarCompras(enviar("POST", "/compras/importar", { carga_inicial: false, archivo_nombre: "pagos.xlsx", ...cuerpo }));
const previsualizar = async (cuerpo: Record<string, unknown>) => (await leer<ReporteImportacionComprasApi>(await enviarImportar({ modo: "previsualizar", ...cuerpo }))).data;
const partesDe = (numero: string) => tablaDe("compra_pagos").filter((p) => p.compra_id === compraPorNumero(numero).id);
const codigos = (r: ReporteImportacionComprasApi) => (r.pagos?.avisos ?? []).map((a) => [a.fila, a.codigo]);
const resultados = (r: ReporteImportacionComprasApi) => (r.pagos?.compras ?? []).map((c) => c.resultado);
const eventosPagos = (numero: string) => tablaDe("compra_eventos").filter((e) => e.compra_id === compraPorNumero(numero).id && e.accion === "definir_pagos");

/** Previsualiza y aplica el mismo cuerpo: la vista previa no escribe y las dos dicen lo mismo de cada compra y con los mismos avisos. */
async function previaYAplicar(cuerpo: Record<string, unknown>): Promise<ReporteImportacionComprasApi> {
  const antes = JSON.stringify([tablaDe("compras"), tablaDe("compra_pagos"), tablaDe("compra_eventos")]);
  const previa = await previsualizar(cuerpo);
  expect(JSON.stringify([tablaDe("compras"), tablaDe("compra_pagos"), tablaDe("compra_eventos")])).toBe(antes);
  const r = await enviarImportar({ modo: "aplicar", ...cuerpo });
  expect(r.status).toBe(200);
  const rep = (await leer<ReporteImportacionComprasApi>(r)).data;
  const sinIds = (x: ReporteImportacionComprasApi) => ({ ...x.pagos, compras: x.pagos?.compras.map((c) => ({ ...c, compra: null })) });
  expect(sinIds(rep)).toEqual(sinIds(previa));
  expect(rep.compras_a_crear.map((c) => [c.clave, c.forma_pago])).toEqual(previa.compras_a_crear.map((c) => [c.clave, c.forma_pago]));
  return rep;
}
/** Una compra de 100 u × S/ 10.00 (S/ 1,000; con IGV, S/ 1,180) sin forma de pago: `C-000201`, con OC emitida o en negociación de C1. */
async function sembrarCompra(op: { con_oc: boolean }): Promise<void> {
  const quien = escenario.usuario;
  entrarComo(op.con_oc ? "a" : "c1");
  await importar([fila(TALLER, "TL-1", "1", "100", { costo_unitario: "10" })], op.con_oc ? { carga_inicial: true, motivo: "Carga inicial de prueba" } : {});
  escenario.usuario = quien;
  escenario.llamadas.length = 0;
}

describe("Caso principal · archivo SOLO con la hoja PAGOS", () => {
  it("completa una compra con OC emitida que ya existe, con partes ya pagadas y otras por pagar, sin ninguna fila en COMPRAS", async () => {
    await sembrarCompra({ con_oc: true });
    entrarComo("pl");
    const rep = await previaYAplicar({
      filas: [],
      pagos: [pago("TL-1", "ADELANTO", "20/09/2026", "480.00", { con_igv: "SI", pagado_el: "21/09/2026", nota: "Transferencia" }), pago(" tl-1 ", "CUOTA", "2027-01-30", "700")],
    });
    expect(rep.pagos).toEqual({
      filas: 2,
      totales: { pagos_definidos: 0, pagos_completados: 1, pagos_sin_cambios: 0, pagos_distintos: 0, pagos_omitidos: 0 },
      avisos: [],
      compras: [
        {
          clave: "TALLER LIMA CENTRO|TL-1",
          proveedor: TALLER,
          referencia: "TL-1",
          compra: { id: compraPorNumero("C-000201").id, numero: "C-000201" },
          moneda: "PEN",
          filas: [1, 2],
          resultado: "pagos_completados",
          forma_pago: { modalidad: "adelanto_credito", partes: { adelanto: 1, contado: 0, credito: 1 }, con_igv: true, total: 1180, valor_para_pagar: 1180, cuadre: "cuadra" },
          con_igv_propuesto: false,
          partes_pagadas: 1,
        },
      ],
    });
    expect(rep.compras_a_crear).toEqual([]);
    expect(rep.totales).toEqual({ recibidas: 0, procesadas: 0, omitidas: 0, nuevas: 0, iguales: 0, cambiadas: 0 });
    // R-33: quien marca es quien importa.
    expect(partesDe("C-000201").map((p) => [p.tipo, p.fecha, p.monto, p.nota, p.pagado_el, p.pagado_por_nombre])).toEqual([
      ["adelanto", "2026-09-20", 480, "Transferencia", "2026-09-21", PERFILES_AGR.pl.nombre],
      ["credito", "2027-01-30", 700, null, null, null],
    ]);
    // R-31: el motivo del evento.
    expect(eventosPagos("C-000201").map((e) => e.motivo)).toEqual(["Importado de pagos.xlsx"]);
    expect(compraPorNumero("C-000201")).toMatchObject({ pagos_con_igv: true, pagos_revision: 1 });
    expect(llamadasA("importar_compra")).toHaveLength(0);
    expect(llamadasA("completar_pagos_compra")).toHaveLength(1);
  });

  it("reimportar el mismo archivo no hace nada; con otro monto, pagos_distintos sin escribir", async () => {
    await sembrarCompra({ con_oc: true });
    const pagos = [pago("TL-1", "CONTADO", "2026-12-15", "1180", { pagado_el: "2026-10-10" })];
    await previaYAplicar({ filas: [], pagos });
    escenario.llamadas.length = 0;
    expect(resultados(await previaYAplicar({ filas: [], pagos }))).toEqual(["pagos_sin_cambios"]);
    const otra = await previaYAplicar({ filas: [], pagos: [{ ...pagos[0], monto: "1100" }] });
    expect(resultados(otra)).toEqual(["pagos_distintos"]);
    expect(codigos(otra)).toEqual([[1, "pagos_distintos"]]);
    expect(otra.pagos?.avisos[0].texto).toContain("Edítala en el detalle");
    expect(llamadasA("completar_pagos_compra")).toHaveLength(0);
    expect(partesDe("C-000201").map((p) => p.monto)).toEqual([1180]);
  });

  it("sin filas de compras ni de pagos: 400 «No hay filas que importar.»", async () => {
    for (const cuerpo of [{ filas: [] }, { filas: [], pagos: [] }, {}]) {
      const r = await enviarImportar({ modo: "previsualizar", ...cuerpo });
      expect(r.status).toBe(400);
      expect((await leer(r)).error).toContain("No hay filas que importar.");
    }
  });
});

describe("R-30 · compra nueva con hoja PAGOS", () => {
  const compras = [fila(TALLER, "TL-1", "1", "100", { costo_unitario: "10" })];

  it("se crea con su forma de pago en una sola llamada; con PEN y CON_IGV vacío propone con IGV; CUOTA es crédito", async () => {
    entrarComo("c1");
    const rep = await previaYAplicar({ filas: compras, pagos: [pago("TL-1", "cuota", "2027-01-15", "590"), pago("TL-1", "Crédito", "2027-02-15", "590")] });
    expect(rep.compras_a_crear[0].forma_pago).toMatchObject({ modalidad: "credito", partes: { credito: 2 }, con_igv: true, total: 1180, cuadre: "cuadra" });
    expect(rep.pagos?.compras[0]).toMatchObject({ resultado: "pagos_definidos", con_igv_propuesto: true, compra: { numero: "C-000201" } });
    expect(rep.sin_forma_de_pago).toEqual([]);
    expect(llamadasA("importar_compra_con_pagos")).toHaveLength(1);
    expect(llamadasA("importar_compra")).toHaveLength(0);
    expect(partesDe("C-000201")).toHaveLength(2);
  });

  it("sin filas en PAGOS se importa como siempre y queda en sin_forma_de_pago, con forma_pago null", async () => {
    entrarComo("c1");
    const rep = await previaYAplicar({ filas: compras });
    expect(rep.compras_a_crear[0].forma_pago).toBeNull();
    expect(rep.sin_forma_de_pago?.map((s) => s.numero)).toEqual(["C-000201"]);
    expect(rep.pagos).toMatchObject({ filas: 0, compras: [], avisos: [] });
    expect(llamadasA("importar_compra")).toHaveLength(1);
  });

  it.each([
    ["una FECHA que no existe", [pago("TL-1", "CONTADO", "31/02/2027", "1180")], "«31/02/2027» no es válida"],
    ["un MONTO con coma decimal", [pago("TL-1", "CONTADO", "2026-12-15", "1,5")], "«1,5» no es un monto claro"],
    ["un MONTO a la europea", [pago("TL-1", "CONTADO", "2026-12-15", "1.234,56")], "«1.234,56» no es un monto claro"],
    ["un MONTO con punto de miles", [pago("TL-1", "CONTADO", "2026-12-15", "1.234")], "hasta dos decimales"],
    ["un MONTO 0", [pago("TL-1", "CONTADO", "2026-12-15", "0")], "mayor que 0"],
    ["un MONTO vacío", [pago("TL-1", "CONTADO", "2026-12-15", "")], "Falta el MONTO"],
    ["un TIPO desconocido", [pago("TL-1", "LETRA", "2026-12-15", "1180")], "«LETRA» no existe"],
    ["un CON_IGV que no se entiende", [pago("TL-1", "CONTADO", "2026-12-15", "1180", { con_igv: "18%" })], "usa SI o NO"],
    ["un PAGADO_EL futuro", [pago("TL-1", "CONTADO", "2026-12-15", "1180", { pagado_el: "2026-10-16" })], "fecha futura"],
    ["una nota larga", [pago("TL-1", "CONTADO", "2026-12-15", "1180", { nota: "x".repeat(121) })], "120"],
  ])("%s: pago_invalido con su fila, y la compra entra SIN pagos", async (_caso, pagos, texto) => {
    entrarComo("c1");
    const rep = await previaYAplicar({ filas: compras, pagos: [pago("TL-1", "CONTADO", "2026-12-01", "10"), ...pagos] });
    expect(codigos(rep)).toEqual([[2, "pago_invalido"]]);
    expect(rep.pagos?.avisos[0].texto).toContain(texto);
    expect(rep.compras_a_crear[0].forma_pago).toBeNull();
    expect(rep.aplicadas).toHaveLength(1);
    expect(rep.sin_forma_de_pago).toHaveLength(1);
    expect(partesDe("C-000201")).toEqual([]);
  });

  it("CON_IGV contradictorio y más de 24 partes también dejan la compra sin pagos", async () => {
    entrarComo("c1");
    const igv = await previsualizar({ filas: compras, pagos: [pago("TL-1", "CREDITO", "2026-12-15", "1", { con_igv: "SI" }), pago("TL-1", "CREDITO", "2026-12-16", "1", { con_igv: "no" })] });
    expect(codigos(igv)).toEqual([[2, "pago_invalido"]]);
    const muchas = await previsualizar({ filas: compras, pagos: Array.from({ length: 26 }, (_, i) => pago("TL-1", "CREDITO", "2027-01-15", String(i + 1))) });
    expect(codigos(muchas)).toEqual([[25, "pago_invalido"]]);
    expect(resultados(muchas)).toEqual(["pagos_omitidos"]);
  });

  it("contado + crédito: modalidad_no_admitida, y la compra entra sin pagos", async () => {
    entrarComo("c1");
    const rep = await previaYAplicar({ filas: compras, pagos: [pago("TL-1", "CONTADO", "2026-12-15", "580"), pago("TL-1", "CREDITO", "2027-01-15", "600")] });
    expect(codigos(rep)).toEqual([[1, "modalidad_no_admitida"]]);
    expect(rep.aplicadas).toHaveLength(1);
    expect(partesDe("C-000201")).toEqual([]);
  });

  it("una carga inicial que no cuadra se importa con aviso pagos_no_cuadran, y admite PAGADO_EL (nace con la OC emitida)", async () => {
    const rep = await previaYAplicar({ carga_inicial: true, motivo: "Carga inicial de prueba", filas: compras, pagos: [pago("TL-1", "CONTADO", "2026-10-01", "1,000.00", { pagado_el: "2026-10-02" })] });
    expect(codigos(rep)).toEqual([[1, "pagos_no_cuadran"]]);
    expect(rep.compras_a_crear[0].forma_pago).toMatchObject({ cuadre: "no_cuadra", total: 1000, valor_para_pagar: 1180 });
    expect(partesDe("C-000201")[0]).toMatchObject({ pagado_el: "2026-10-02", pagado_por_nombre: PERFILES_AGR.a.nombre });
    expect(eventosPagos("C-000201")[0].motivo).toBe("Carga inicial de prueba");
  });
});

describe("R-31 · compra existente", () => {
  it("sin partes y con líneas nuevas: líneas y pagos en una sola transacción; el cuadre cuenta las líneas de antes y las nuevas", async () => {
    await sembrarCompra({ con_oc: false });
    entrarComo("c1");
    const rep = await previaYAplicar({ filas: [fila(TALLER, "TL-1", "2", "50", { costo_unitario: "10" })], pagos: [pago("TL-1", "CONTADO", "2026-12-15", "1770")] });
    expect(resultados(rep)).toEqual(["pagos_completados"]);
    expect(rep.compras_a_crear[0].forma_pago).toMatchObject({ total: 1770, valor_para_pagar: 1770, cuadre: "cuadra" });
    expect(eventosPagos("C-000201")[0].motivo).toBe("Importado de pagos.xlsx");
    expect(llamadasA("importar_compra_con_pagos")).toHaveLength(1);
  });

  it("con partes y líneas nuevas: las líneas entran, los pagos no se tocan y el reporte muestra la forma de pago guardada", async () => {
    await sembrarCompra({ con_oc: false });
    entrarComo("c1");
    await previaYAplicar({ filas: [], pagos: [pago("TL-1", "CONTADO", "2026-12-15", "1180")] });
    escenario.llamadas.length = 0;
    const rep = await previaYAplicar({ filas: [fila(TALLER, "TL-1", "2", "50", { costo_unitario: "10" })], pagos: [pago("TL-1", "CREDITO", "2027-01-15", "1770")] });
    expect(resultados(rep)).toEqual(["pagos_distintos"]);
    expect(rep.compras_a_crear[0].forma_pago).toMatchObject({ modalidad: "contado", total: 1180, valor_para_pagar: 1770, cuadre: "no_cuadra" });
    expect(rep.aplicadas).toHaveLength(1);
    expect(llamadasA("importar_compra")).toHaveLength(1);
    expect(partesDe("C-000201").map((p) => p.tipo)).toEqual(["contado"]);
  });

  it("con la OC emitida y líneas nuevas en el archivo: las líneas dan compra_con_oc y los pagos se completan igual", async () => {
    await sembrarCompra({ con_oc: true });
    entrarComo("pl");
    const rep = await previaYAplicar({ filas: [fila(TALLER, "TL-1", "2", "50", { costo_unitario: "10" })], pagos: [pago("TL-1", "CONTADO", "2026-12-15", "1180")] });
    expect(rep.omitidas.map((o) => o.motivo)).toEqual(["compra_con_oc"]);
    expect(resultados(rep)).toEqual(["pagos_completados"]);
    expect(llamadasA("importar_compra_con_pagos")).toHaveLength(0);
    expect(partesDe("C-000201")).toHaveLength(1);
  });

  it("CON_IGV vacío: con partes usa la casilla guardada (no la moneda) y no da un «distintos» falso", async () => {
    await sembrarCompra({ con_oc: true });
    const pagos = [pago("TL-1", "CONTADO", "2026-12-15", "1000", { con_igv: "NO" })];
    await previaYAplicar({ filas: [], pagos });
    const rep = await previaYAplicar({ filas: [], pagos: [{ ...pagos[0], con_igv: "" }] });
    expect(resultados(rep)).toEqual(["pagos_sin_cambios"]);
    expect(rep.pagos?.compras[0]).toMatchObject({ con_igv_propuesto: false, forma_pago: { con_igv: false } });
    expect(resultados(await previsualizar({ filas: [], pagos: [{ ...pagos[0], con_igv: "SI" }] }))).toEqual(["pagos_distintos"]);
  });
});

describe("R-32 · filas que no se pueden escribir en ninguna compra", () => {
  it("huérfanas: pago_sin_compra por fila, con su motivo; sin referencia: pago_invalido; las filas vacías no cuentan", async () => {
    await sembrarCompra({ con_oc: true });
    compraPorNumero("C-000201").estado = "cancelada";
    const vacia = Object.fromEntries(Object.keys(pago("", "", "", "")).map((k) => [k, ""]));
    const rep = await previaYAplicar({
      filas: [fila(TALLER, "TL-8", "1", "0")],
      pagos: [pago("NO-EXISTE", "CONTADO", "2026-12-15", "10"), vacia, pago("TL-1", "CONTADO", "2026-12-15", "10"), pago("X", "CONTADO", "2026-12-15", "10", { proveedor: "Nadie" }), pago("", "CONTADO", "2026-12-15", "10"), pago("TL-8", "CONTADO", "2026-12-15", "10")],
    });
    expect(rep.pagos?.filas).toBe(5);
    expect(codigos(rep)).toEqual([[1, "pago_sin_compra"], [3, "pago_sin_compra"], [4, "pago_sin_compra"], [5, "pago_invalido"], [6, "pago_sin_compra"]]);
    const textos = rep.pagos!.avisos.map((a) => a.texto);
    expect(textos[0]).toContain("No hay ninguna compra");
    expect(textos[1]).toContain("cancelada");
    expect(textos[2]).toContain("no está en Proveedores");
    expect(textos[3]).toContain("Falta REFERENCIA");
    expect(textos[4]).toContain("hoja COMPRAS");
    expect(tablaDe("compra_pagos")).toEqual([]);
    // Las filas de PAGOS nunca entran en `omitidas`, que lleva los números de fila de COMPRAS.
    expect(rep.omitidas.map((o) => o.fila)).toEqual([1]);
  });

  it("si (PROVEEDOR, REFERENCIA) coincide con más de una compra viva no elige ninguna: compra_ambigua y nada escrito", async () => {
    await sembrarCompra({ con_oc: true });
    tablaDe("compras").push({ ...compraPorNumero("C-000201"), id: "f4000000-0000-4000-8000-000000000001", numero: "C-000299", referencia: "tl-1" });
    const rep = await previaYAplicar({ filas: [], pagos: [pago("TL-1", "CONTADO", "2026-12-15", "1180")] });
    expect(codigos(rep)).toEqual([[1, "compra_ambigua"]]);
    expect(rep.pagos?.avisos[0].texto).toContain("C-000201, C-000299");
    expect(rep.pagos?.compras[0]).toMatchObject({ compra: null, resultado: "pagos_omitidos" });
    expect(llamadasA("completar_pagos_compra")).toHaveLength(0);
    expect(tablaDe("compra_pagos")).toEqual([]);
  });
});

describe("R-33 · PAGADO_EL y permisos", () => {
  const conPagado = [pago("TL-1", "CONTADO", "2026-12-15", "1180", { pagado_el: "2026-10-10" })];

  it("el comprador no importa pagos ya hechos: pagado_no_admitido y la compra no se toca", async () => {
    await sembrarCompra({ con_oc: true });
    entrarComo("c1");
    const rep = await previaYAplicar({ filas: [], pagos: conPagado });
    expect(codigos(rep)).toEqual([[1, "pagado_no_admitido"]]);
    expect(partesDe("C-000201")).toEqual([]);
    expect(llamadasA("completar_pagos_compra")).toHaveLength(0);
  });

  it("en negociación tampoco, ni un planner; y una compra nueva entra sin pagos", async () => {
    await sembrarCompra({ con_oc: false });
    entrarComo("pl");
    expect(codigos(await previaYAplicar({ filas: [], pagos: conPagado }))).toEqual([[1, "pagado_no_admitido"]]);
    const nueva = await previaYAplicar({ filas: [fila(TALLER, "TL-2", "1", "100")], pagos: [{ ...conPagado[0], referencia: "TL-2" }] });
    expect(codigos(nueva)).toEqual([[1, "pagado_no_admitido"]]);
    expect(nueva.aplicadas).toHaveLength(1);
    expect(tablaDe("compra_pagos")).toEqual([]);
  });

  it("el comprador completa su borrador, pero no el de otro ni una compra con OC (pagos_sin_permiso)", async () => {
    await sembrarCompra({ con_oc: false });
    const pagos = [pago("TL-1", "CONTADO", "2026-12-15", "1180")];
    entrarComo("c2");
    expect(codigos(await previaYAplicar({ filas: [], pagos }))).toEqual([[1, "pagos_sin_permiso"]]);
    expect(partesDe("C-000201")).toEqual([]);
    entrarComo("c1");
    expect(resultados(await previaYAplicar({ filas: [], pagos }))).toEqual(["pagos_completados"]);
    expect(llamadasA("completar_pagos_compra")[0].args.p_actor).toMatchObject({ perfil_id: PERFILES_AGR.c1.id, restringido: true });
  });
});

describe("Fechas fuera de rango: el motivo es el rango, no el formato", () => {
  const leida = (extra: Record<string, string>) => leerPartePago({ ...pago("TL-1", "CONTADO", "2026-12-15", "1000"), ...extra } as unknown as Parameters<typeof leerPartePago>[0], "2026-10-15");

  // La serie 36494 es el 30/11/1999 y la 10000, un día de 1927.
  it.each(["2060-01-01", "2160-01-01", "2019-12-31", "1999-12-31", "31/12/1999", "01/01/0026", "36494", "10000"])("FECHA %s", (fecha) => {
    expect(leida({ fecha })).toEqual({ ok: false, errores: ["La fecha probable de pago debe estar entre 2020 y dentro de 5 años."] });
  });

  it("PAGADO_EL igual", () => {
    for (const pagado_el of ["2019-12-31", "1999-12-31", "31/12/1999", "36494"]) expect(leida({ pagado_el }), pagado_el).toEqual({ ok: false, errores: ["El PAGADO_EL no puede ser anterior a 2020."] });
    for (const pagado_el of ["2060-01-01", "2160-01-01"]) expect(leida({ pagado_el }), pagado_el).toEqual({ ok: false, errores: ["El PAGADO_EL no puede ser una fecha futura."] });
  });

  it("lo que no es un día real sigue siendo un problema de formato", () => {
    for (const fecha of ["31/02/1999", "1999", "mañana", "2026-13-01"]) expect(leida({ fecha }), fecha).toEqual({ ok: false, errores: [expect.stringContaining("no es válida: usa día/mes/año o aaaa-mm-dd.")] });
  });
});

describe("Carreras y fallos al aplicar (la base manda)", () => {
  const pagos = [pago("TL-1", "CONTADO", "2026-12-15", "1000")];
  const aplicar = async (cuerpo: Record<string, unknown>) => (await leer<ReporteImportacionComprasApi>(await enviarImportar({ modo: "aplicar", ...cuerpo }))).data;

  it("CP003 inesperado en una compra nueva: la compra entra igual sin pagos, con pago_no_aplicado y sin el detalle de la base", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    entrarComo("c1");
    forzarPagos.importar_compra_con_pagos = () => ({ data: null, error: { code: "CP003", message: "pagos_invalidos", details: "detalle interno", hint: null } as never });
    const rep = await aplicar({ filas: [fila(TALLER, "TL-1", "1", "100", { costo_unitario: "10" })], pagos });
    expect(rep.aplicadas).toHaveLength(1);
    // Ni el aviso del cuadre queda: esa forma de pago no se escribió.
    expect(codigos(rep)).toEqual([[1, "pago_no_aplicado"]]);
    expect(rep.compras_a_crear[0].forma_pago).toBeNull();
    expect(rep.sin_forma_de_pago).toHaveLength(1);
    expect(JSON.stringify(rep)).not.toContain("detalle interno");
    vi.restoreAllMocks();
  });

  it("otra persona definió los pagos entre medio: se informa y no se toca nada", async () => {
    await sembrarCompra({ con_oc: true });
    forzarPagos.completar_pagos_compra = () => ({ data: { ok: false, motivo: "pagos_cambio" }, error: null });
    const cambio = await aplicar({ filas: [], pagos });
    expect(codigos(cambio)).toEqual([[1, "pago_no_aplicado"]]);
    expect(resultados(cambio)).toEqual(["pagos_omitidos"]);
    expect(cambio.pagos?.avisos[0].texto).toBe("Otra persona acaba de guardar la forma de pago de esta compra y no la cambiamos. Vuelve a previsualizar el archivo para ver cómo quedó.");
    forzarPagos.completar_pagos_compra = () => ({ data: { ok: true, compra_id: "x", pagos: "distintos", pagos_revision: 1 }, error: null });
    expect(codigos(await aplicar({ filas: [], pagos }))).toEqual([[1, "pagos_distintos"]]);
  });

  it("dos personas aplican el mismo archivo a la vez: la segunda entiende qué pasó y, al volver a previsualizar, ve que ya quedó igual", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await sembrarCompra({ con_oc: true });
    // La primera guarda entre la lectura de la segunda y su candado: la `pagos_revision` que lleva la segunda ya no es la vigente.
    forzarPagos.completar_pagos_compra = () => {
      delete forzarPagos.completar_pagos_compra;
      const c = compraPorNumero("C-000201");
      c.pagos_revision = Number(c.pagos_revision ?? 0) + 1;
      c.pagos_con_igv = true;
      tablaDe("compra_pagos").push({ id: "pago-otra", compra_id: c.id, tipo: "contado", fecha: "2026-12-15", monto: 1000, nota: null, pagado_el: null, pagado_por_id: null, pagado_por_nombre: null, pagado_registrado_at: null, created_at: "2026-10-15T10:00:00Z", updated_at: "2026-10-15T10:00:00Z" });
      return null;
    };
    const segunda = await aplicar({ filas: [], pagos });
    expect(codigos(segunda)).toEqual([[1, "pago_no_aplicado"]]);
    expect(segunda.pagos?.avisos[0].texto).toContain("Otra persona acaba de guardar la forma de pago de esta compra");
    expect(segunda.pagos?.avisos[0].texto).toContain("Vuelve a previsualizar");
    expect(log).not.toHaveBeenCalled();
    expect(partesDe("C-000201")).toHaveLength(1);
    expect(resultados(await previsualizar({ filas: [], pagos }))).toEqual(["pagos_sin_cambios"]);
    vi.restoreAllMocks();
  });

  it.each([
    ["compra_cancelada", "se canceló mientras importabas"],
    ["solo_borrador_propio", "ya no es un borrador tuyo"],
    ["sin_permiso", "Tu usuario ya no puede cambiar la forma de pago"],
    ["motivo_requerido", "complétala en el detalle de la compra"],
    ["no_encontrada", "ya no existe en Vector2"],
    ["datos_invalidos", "escribe SI o NO en CON_IGV"],
  ])("el motivo %s de la base se dice en español y no se registra como inesperado", async (motivo, texto) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await sembrarCompra({ con_oc: true });
    forzarPagos.completar_pagos_compra = () => ({ data: { ok: false, motivo }, error: null });
    const rep = await aplicar({ filas: [], pagos });
    expect(codigos(rep)).toEqual([[1, "pago_no_aplicado"]]);
    expect(rep.pagos?.avisos[0].texto).toContain(texto);
    expect(JSON.stringify(rep)).not.toContain(motivo);
    expect(log).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("un motivo que no se conoce sí queda en el log, y la respuesta no lo muestra", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await sembrarCompra({ con_oc: true });
    forzarPagos.completar_pagos_compra = () => ({ data: { ok: false, motivo: "toString" }, error: null });
    const rep = await aplicar({ filas: [], pagos });
    expect(rep.pagos?.avisos[0].texto).toBe(TEXTO_PAGOS_NO_GUARDADOS);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("respuesta inesperada de la base (toString)"));
    vi.restoreAllMocks();
  });

  it("un fallo de la base al completar corta y lo dice, sin exponer el error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await sembrarCompra({ con_oc: true });
    forzarPagos.completar_pagos_compra = () => ({ data: null, error: { code: "XX000", message: "fallo interno", details: null, hint: null } });
    const rep = await aplicar({ filas: [], pagos });
    expect(codigos(rep)).toEqual([[1, "pago_no_aplicado"]]);
    expect(JSON.stringify(rep)).not.toContain("fallo interno");
    vi.restoreAllMocks();
  });

  it("si la compra no se aplica, su forma de pago tampoco, y se dice", async () => {
    entrarComo("c1");
    escenario.claveExistente = () => true;
    const rep = await aplicar({ filas: [fila(TALLER, "TL-1", "1", "100", { costo_unitario: "10" })], pagos });
    expect(rep.no_aplicadas).toHaveLength(1);
    expect(codigos(rep)).toEqual([[1, "pago_no_aplicado"]]);
    expect(rep.pagos?.avisos[0].texto).toContain("La compra no se aplicó");
    expect(tablaDe("compra_pagos")).toEqual([]);
  });
});

describe("De punta a punta: del Excel de «Pagos comprometidos» a la forma de pago guardada", () => {
  it("se copia PROVEEDOR y REFERENCIA de SIN_FORMA_DE_PAGO, se sube un Excel solo con PAGOS y las compras quedan completas, con lo ya pagado", async () => {
    // Un proveedor cuyo nombre Excel leería como una fórmula: la neutralización no puede romper la clave.
    tablaDe("proveedores").find((p) => p.nombre === TALLER)!.nombre = "=Taller Lima Centro";
    entrarComo("a");
    await importar([fila("=Taller Lima Centro", "-TL/1", "1", "100", { costo_unitario: "10" }), fila("Proveedor Norte", "N-1", "1", "50", { costo_unitario: "20" })], { carga_inicial: true, motivo: "Carga inicial de prueba" });

    // 1. La hoja que descarga la persona, escrita y leída de vuelta como Excel.
    const falta = (numero: string, proveedor: string, referencia: string) => ({ compra_id: numero, numero, numero_oc: null, etapa: "oc_emitida" as const, firme: true, proveedor, referencia, referencia_repetida: false, moneda: "PEN" as const, valor_para_pagar: 1000, mia: true });
    const descarga = hojaSinFormaExcel([falta("C-000201", "=Taller Lima Centro", "-TL/1"), falta("C-000202", "Proveedor Norte", "N-1")], { hoy: "2026-10-15", mias: false, moneda: null });
    const ida = XLSX.read(XLSX.write({ SheetNames: ["S"], Sheets: { S: construirHojaLibro(XLSX, descarga) } }, { bookType: "xlsx", type: "array" }), { type: "array" }).Sheets.S;
    const claves = [3, 4].map((r) => [String(ida[`A${r}`].v), String(ida[`B${r}`].v)]);
    expect(claves).toEqual([["'=Taller Lima Centro", "'-TL/1"], ["Proveedor Norte", "N-1"]]);

    // 2. Pegadas en la hoja PAGOS, con fechas y montos de Excel. La última fila trae un monto que no se entiende.
    const fecha = (iso: string) => ({ t: "n", v: Date.parse(`${iso}T00:00:00Z`) / 86_400_000 + 25_569, z: "dd/mm/yyyy" });
    const monto = (v: number) => ({ t: "n", v, z: '"S/" #,##0.00' });
    const hoja = XLSX.utils.aoa_to_sheet([
      [...ENCABEZADOS_PAGOS_ARCHIVO],
      [...claves[0], "NO", "ADELANTO", fecha("2026-09-20"), monto(300), "", fecha("2026-09-21")],
      [...claves[0], "", "CREDITO", fecha("2027-01-31"), monto(700), "", null],
      [...claves[1], "NO", "CONTADO", fecha("2026-12-15"), "S/ 1,000", "", null],
    ] as unknown[][]);
    const archivo = new File([XLSX.write({ SheetNames: ["PAGOS"], Sheets: { PAGOS: hoja } }, { bookType: "xlsx", type: "array" }) as ArrayBuffer], "completar.xlsx");
    const leido = await leerArchivoCompras(archivo);
    const cuerpo = (modo: "previsualizar" | "aplicar") => cuerpoImportarCompras({ modo, archivo: leido, mapeo: detectarMapeo(leido.columnas, CAMPOS_COMPRAS), cargaInicial: false, motivo: "" });

    // 3. Lo que envía la pantalla, contra la ruta de verdad.
    entrarComo("pl");
    const previa = await previsualizar(cuerpo("previsualizar") as unknown as Record<string, unknown>);
    expect(resultados(previa)).toEqual(["pagos_completados", "pagos_omitidos"]);
    // La fila del aviso es la de Excel.
    expect(codigos(previa)).toEqual([[4, "pago_invalido"]]);
    expect(textoResumenPagos(previa.pagos!, false)).toBe("Se completará la forma de pago de 1 compra. Entran 2 partes de pago: 1 ya pagada y 1 por pagar.");
    const r = await enviarImportar(cuerpo("aplicar") as unknown as Record<string, unknown>);
    expect(r.status).toBe(200);
    expect(partesDe("C-000201").map((p) => [p.tipo, p.fecha, p.monto, p.pagado_el])).toEqual([["adelanto", "2026-09-20", 300, "2026-09-21"], ["credito", "2027-01-31", 700, null]]);
    expect(partesDe("C-000202")).toEqual([]);
    expect(eventosPagos("C-000201").map((e) => e.motivo)).toEqual(["Importado de completar.xlsx"]);
  });
});
